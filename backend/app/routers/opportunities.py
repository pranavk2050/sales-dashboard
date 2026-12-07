from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from ..auth import CurrentUser, get_current_user
from ..change_tracking import generate_manual_key, log_opportunity_changes
from ..db import (
    get_connection,
    get_open_alert_opp_ids,
    get_opportunity,
    insert_change_log,
    insert_lost_from_opportunity,
    insert_opportunity_manual,
    mark_opportunity_outcome,
    mark_opportunity_proposal_submitted,
    rename_opportunity,
    update_opportunity_fields,
)

OUTCOMES = ("lost", "abandoned", "won")

router = APIRouter()


@router.get("/api/opportunities")
def list_opportunities(
    customer: Optional[str] = None,
    quarter: Optional[str] = None,
    min_value: Optional[float] = None,
    max_value: Optional[float] = None,
    q: Optional[str] = None,
    overdue: Optional[bool] = None,
    sort_by: str = Query("timeline", pattern="^(timeline|value)$"),
    sort_dir: str = Query("asc", pattern="^(asc|desc)$"),
):
    clauses = ["is_lost = 0"]
    params: list = []

    if customer:
        clauses.append("customer LIKE ?")
        params.append(f"%{customer}%")
    if quarter:
        clauses.append("expected_quarter = ?")
        params.append(quarter)
    if min_value is not None:
        clauses.append("tentative_value_cr >= ?")
        params.append(min_value)
    if max_value is not None:
        clauses.append("tentative_value_cr <= ?")
        params.append(max_value)
    if q:
        clauses.append("present_status LIKE ?")
        params.append(f"%{q}%")
    if overdue is True:
        clauses.append("timeline IS NOT NULL AND timeline < ?")
        params.append(date.today().isoformat())

    sort_col = "timeline" if sort_by == "timeline" else "tentative_value_cr"
    sort_dir_sql = "ASC" if sort_dir == "asc" else "DESC"
    sql = f"""
        SELECT * FROM opportunities_snapshot
        WHERE {" AND ".join(clauses)}
        ORDER BY {sort_col} IS NULL, {sort_col} {sort_dir_sql}
    """

    conn = get_connection()
    try:
        rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
        open_alert_ids = get_open_alert_opp_ids(conn)
    finally:
        conn.close()

    today = date.today()
    for row in rows:
        row["is_overdue"] = False
        row["due_within_7_days"] = False
        row["days_overdue"] = None
        if row["timeline"]:
            delta = (today - date.fromisoformat(row["timeline"])).days
            if delta > 0:
                row["is_overdue"] = True
                row["days_overdue"] = delta
            elif -7 <= delta <= 0:
                row["due_within_7_days"] = True
        row["has_open_alert"] = row["opp_lead_no"] in open_alert_ids

    return rows


class OpportunityFields(BaseModel):
    sl_no: Optional[int] = None
    customer: Optional[str] = None
    enquiry_description: Optional[str] = None
    tentative_value_cr: Optional[float] = None
    opportunity_multiplier: Optional[str] = None
    progress: Optional[int] = None
    expected_quarter: Optional[str] = None
    expected_fy: Optional[str] = None
    present_status: Optional[str] = None
    timeline: Optional[date] = None
    delivery_team: Optional[str] = None
    sales_team: Optional[str] = None
    proposal_submitted_date: Optional[date] = None
    quote_due_date: Optional[date] = None


class OpportunityCreate(OpportunityFields):
    opp_lead_no: Optional[str] = None
    outcome: Optional[str] = None       # None = live; else lost | abandoned | won
    outcome_reason: Optional[str] = None


class OpportunityUpdate(OpportunityFields):
    pass


class MarkOutcomeBody(BaseModel):
    outcome: str
    reason: Optional[str] = None


class RenameBody(BaseModel):
    new_opp_lead_no: str


def _stringify_dates(fields: dict) -> dict:
    for key in ("timeline", "proposal_submitted_date", "quote_due_date"):
        if key in fields and fields[key] is not None:
            fields[key] = fields[key].isoformat()
    return fields


@router.post("/api/opportunities", status_code=201)
def create_opportunity(body: OpportunityCreate, current_user: CurrentUser = Depends(get_current_user)):
    now_iso = datetime.now(timezone.utc).isoformat()
    outcome = body.outcome
    if outcome is not None and outcome not in OUTCOMES:
        raise HTTPException(status_code=400, detail=f"Invalid outcome '{outcome}'")
    fields = _stringify_dates(body.model_dump(exclude={"opp_lead_no", "outcome", "outcome_reason"}))

    conn = get_connection()
    try:
        if body.opp_lead_no:
            if get_opportunity(conn, body.opp_lead_no) is not None:
                raise HTTPException(status_code=409, detail=f"Opp/Lead No. '{body.opp_lead_no}' already exists")
            opp_id, has_synthetic_id = body.opp_lead_no, False
        else:
            opp_id, has_synthetic_id = generate_manual_key("MANUAL"), True

        insert_opportunity_manual(conn, opp_id, has_synthetic_id, fields, now_iso)
        log_opportunity_changes(conn, opp_id, None, fields, now_iso, current_user.display_name)

        # Created directly into a terminal bucket (Lost/Abandoned/Won) from the Add form.
        if outcome is not None:
            mark_opportunity_outcome(conn, opp_id, outcome, now_iso)
            insert_lost_from_opportunity(
                conn, get_opportunity(conn, opp_id), body.outcome_reason or "", now_iso, outcome_type=outcome
            )
            insert_change_log(conn, opp_id, f"marked_{outcome}", "live", outcome, now_iso, current_user.display_name)

        conn.commit()
        row = get_opportunity(conn, opp_id)
    finally:
        conn.close()
    return dict(row)


@router.patch("/api/opportunities/{opp_id}")
def update_opportunity(opp_id: str, body: OpportunityUpdate, current_user: CurrentUser = Depends(get_current_user)):
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = get_connection()
    try:
        old_row = get_opportunity(conn, opp_id)
        if old_row is None:
            raise HTTPException(status_code=404, detail="Opportunity not found")

        fields = _stringify_dates(body.model_dump(exclude_unset=True))
        log_opportunity_changes(conn, opp_id, old_row, fields, now_iso, current_user.display_name)
        update_opportunity_fields(conn, opp_id, fields, now_iso)
        conn.commit()
        row = get_opportunity(conn, opp_id)
    finally:
        conn.close()
    return dict(row)


@router.post("/api/opportunities/{opp_id}/rename")
def rename_opportunity_endpoint(opp_id: str, body: RenameBody, current_user: CurrentUser = Depends(get_current_user)):
    now_iso = datetime.now(timezone.utc).isoformat()
    new_id = body.new_opp_lead_no.strip()
    if not new_id:
        raise HTTPException(status_code=400, detail="Opp/Lead No. cannot be blank")

    conn = get_connection()
    try:
        old_row = get_opportunity(conn, opp_id)
        if old_row is None:
            raise HTTPException(status_code=404, detail="Opportunity not found")
        if new_id != opp_id and get_opportunity(conn, new_id) is not None:
            raise HTTPException(status_code=409, detail=f"Opp/Lead No. '{new_id}' already exists")

        if new_id != opp_id:
            rename_opportunity(conn, opp_id, new_id, now_iso)
            insert_change_log(conn, new_id, "opp_lead_no", opp_id, new_id, now_iso, current_user.display_name)
            conn.commit()
        row = get_opportunity(conn, new_id)
    finally:
        conn.close()
    return dict(row)


@router.post("/api/opportunities/{opp_id}/mark-outcome")
def mark_outcome(opp_id: str, body: MarkOutcomeBody, current_user: CurrentUser = Depends(get_current_user)):
    if body.outcome not in OUTCOMES:
        raise HTTPException(status_code=400, detail=f"Invalid outcome '{body.outcome}'")
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = get_connection()
    try:
        row = get_opportunity(conn, opp_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Opportunity not found")
        mark_opportunity_outcome(conn, opp_id, body.outcome, now_iso)
        insert_lost_from_opportunity(conn, row, body.reason or "", now_iso, outcome_type=body.outcome)
        insert_change_log(conn, opp_id, f"marked_{body.outcome}", "live", body.outcome, now_iso, current_user.display_name)
        conn.commit()
    finally:
        conn.close()
    return {"status": "ok"}


@router.post("/api/opportunities/{opp_id}/mark-proposal-submitted")
def mark_proposal_submitted(opp_id: str, current_user: CurrentUser = Depends(get_current_user)):
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = get_connection()
    try:
        row = get_opportunity(conn, opp_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Opportunity not found")
        mark_opportunity_proposal_submitted(conn, opp_id, now_iso)
        if row["proposal_submitted_date"] is None:
            insert_change_log(
                conn, opp_id, "proposal_submitted_date", None, now_iso[:10], now_iso, current_user.display_name
            )
        conn.commit()
        updated = get_opportunity(conn, opp_id)
    finally:
        conn.close()
    return dict(updated)
