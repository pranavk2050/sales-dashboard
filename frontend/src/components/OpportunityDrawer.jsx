import { useEffect, useState } from 'react'
import { createOpportunity, markOpportunityOutcome, markProposalSubmitted, renameOpportunity, updateOpportunity } from '../lib/api'

const OUTCOME_LABELS = { lost: 'Lost', abandoned: 'Abandoned', won: 'Won' }
import { expectedLabel, formatCr, formatDate, FY_OPTIONS, QUARTER_OPTIONS } from '../lib/format'
import HistoryTimeline from './HistoryTimeline'
import OppLeadId from './OppLeadId'
import QuoteBadge from './QuoteBadge'
import TimelineBadge from './TimelineBadge'

function Field({ label, children }) {
  return (
    <div>
      <div className="text-xs text-gray-500 uppercase tracking-wide">{label}</div>
      <div className="text-sm text-gray-900 mt-0.5">{children}</div>
    </div>
  )
}

function Input({ label, ...props }) {
  return (
    <div>
      <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">{label}</div>
      <input {...props} className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm" />
    </div>
  )
}

function Select({ label, options, value, onChange }) {
  return (
    <div>
      <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">{label}</div>
      <select value={value} onChange={onChange} className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm bg-white">
        <option value="">—</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    </div>
  )
}

function toDraft(o) {
  return {
    opp_lead_no: o?.opp_lead_no ?? '',
    customer: o?.customer ?? '',
    enquiry_description: o?.enquiry_description ?? '',
    tentative_value_cr: o?.tentative_value_cr ?? '',
    opportunity_multiplier: o?.opportunity_multiplier ?? '',
    progress: o?.progress ?? '',
    expected_quarter: o?.expected_quarter ?? '',
    expected_fy: o?.expected_fy ?? '',
    present_status: o?.present_status ?? '',
    timeline: o?.timeline ?? '',
    delivery_team: o?.delivery_team ?? '',
    sales_team: o?.sales_team ?? '',
    proposal_submitted_date: o?.proposal_submitted_date ?? '',
    quote_due_date: o?.quote_due_date ?? '',
  }
}

function draftToPayload(draft) {
  return {
    customer: draft.customer || null,
    enquiry_description: draft.enquiry_description || null,
    tentative_value_cr: draft.tentative_value_cr === '' ? null : Number(draft.tentative_value_cr),
    opportunity_multiplier: draft.opportunity_multiplier || null,
    progress: draft.progress === '' ? null : Number(draft.progress),
    expected_quarter: draft.expected_quarter || null,
    expected_fy: draft.expected_fy || null,
    present_status: draft.present_status || null,
    timeline: draft.timeline || null,
    delivery_team: draft.delivery_team || null,
    sales_team: draft.sales_team || null,
    proposal_submitted_date: draft.proposal_submitted_date || null,
    quote_due_date: draft.quote_due_date || null,
  }
}

export default function OpportunityDrawer({ opportunity, creating, initialEditing, onClose, onSaved }) {
  const isOpen = creating || !!opportunity
  const [current, setCurrent] = useState(creating ? null : opportunity)
  const [isEditing, setIsEditing] = useState(!!creating || !!initialEditing)
  const [draft, setDraft] = useState(toDraft(creating ? null : opportunity))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [markingOutcome, setMarkingOutcome] = useState(null) // 'lost' | 'abandoned' | 'won' | null
  const [outcomeReason, setOutcomeReason] = useState('')
  const [markingProposalSubmitted, setMarkingProposalSubmitted] = useState(false)
  const [createStatus, setCreateStatus] = useState('')       // '' = live; else terminal outcome
  const [createReason, setCreateReason] = useState('')

  useEffect(() => {
    setCurrent(creating ? null : opportunity)
    setDraft(toDraft(creating ? null : opportunity))
    setIsEditing(!!creating || !!initialEditing)
    setMarkingOutcome(null)
    setOutcomeReason('')
    setMarkingProposalSubmitted(false)
    setCreateStatus('')
    setCreateReason('')
    setError(null)
  }, [opportunity, creating, initialEditing])

  if (!isOpen) return null

  const setField = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }))

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      if (creating) {
        await createOpportunity({
          opp_lead_no: draft.opp_lead_no || undefined,
          ...draftToPayload(draft),
          outcome: createStatus || undefined,
          outcome_reason: createStatus ? (createReason || undefined) : undefined,
        })
        onSaved()
        onClose()
      } else {
        // If the Opp/Lead No. was changed, rename (cascades the key) before patching other fields.
        let targetId = current.opp_lead_no
        const newId = draft.opp_lead_no.trim()
        if (newId && newId !== current.opp_lead_no) {
          await renameOpportunity(current.opp_lead_no, newId)
          targetId = newId
        }
        const updated = await updateOpportunity(targetId, draftToPayload(draft))
        setCurrent(updated)
        setDraft(toDraft(updated))
        setIsEditing(false)
        onSaved()
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleMarkOutcome = async () => {
    setSaving(true)
    setError(null)
    try {
      await markOpportunityOutcome(current.opp_lead_no, { outcome: markingOutcome, reason: outcomeReason })
      onSaved()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleMarkProposalSubmitted = async () => {
    setSaving(true)
    setError(null)
    try {
      const updated = await markProposalSubmitted(current.opp_lead_no)
      setCurrent(updated)
      setDraft(toDraft(updated))
      onSaved()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
      setMarkingProposalSubmitted(false)
    }
  }

  const o = current

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white h-full shadow-xl overflow-y-auto p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            {!creating && (
              <div className="text-xs text-gray-500">
                <OppLeadId oppLeadNo={o.opp_lead_no} hasSyntheticId={o.has_synthetic_id} />
              </div>
            )}
            <h2 className="text-lg font-semibold text-gray-900">
              {creating ? 'Add opportunity' : (o.customer ?? '—')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 text-xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {error && <div className="mb-4 text-sm text-red-600">{error}</div>}

        {isEditing ? (
          <div className="space-y-4">
            <Input
              label={creating ? 'Opp/Lead No. (optional)' : 'Opp/Lead No.'}
              value={draft.opp_lead_no}
              onChange={setField('opp_lead_no')}
              placeholder={creating ? 'Leave blank to auto-assign' : ''}
            />
            {!creating && current?.has_synthetic_id === 1 && (
              <div className="-mt-2 text-xs text-gray-400">No real ID yet — enter the actual Opp/Lead No. to replace the placeholder.</div>
            )}
            <Input label="Customer" value={draft.customer} onChange={setField('customer')} />
            <Input label="Enquiry description" value={draft.enquiry_description} onChange={setField('enquiry_description')} />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Tentative value (Cr)" type="number" step="0.01" value={draft.tentative_value_cr} onChange={setField('tentative_value_cr')} />
              <Input label="Opportunity" value={draft.opportunity_multiplier} onChange={setField('opportunity_multiplier')} placeholder="e.g. 10X" />
              <Input label="Progress" type="number" value={draft.progress} onChange={setField('progress')} />
              <Select label="Expected quarter" options={QUARTER_OPTIONS} value={draft.expected_quarter} onChange={setField('expected_quarter')} />
              <Select label="Expected FY" options={FY_OPTIONS} value={draft.expected_fy} onChange={setField('expected_fy')} />
              <Input label="Timeline" type="date" value={draft.timeline} onChange={setField('timeline')} />
              <Input
                label="Quote due date"
                type="date"
                value={draft.quote_due_date}
                onChange={setField('quote_due_date')}
              />
              <Input
                label="Proposal submitted"
                type="date"
                value={draft.proposal_submitted_date}
                onChange={setField('proposal_submitted_date')}
              />
            </div>
            <Input label="Present status" value={draft.present_status} onChange={setField('present_status')} />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Delivery team" value={draft.delivery_team} onChange={setField('delivery_team')} />
              <Input label="Sales team" value={draft.sales_team} onChange={setField('sales_team')} />
            </div>

            {creating && (
              <div className="pt-2 border-t border-gray-100 space-y-3">
                <div>
                  <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Status</div>
                  <select
                    value={createStatus}
                    onChange={(e) => setCreateStatus(e.target.value)}
                    className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm bg-white"
                  >
                    <option value="">Live (active pipeline)</option>
                    <option value="lost">Lost</option>
                    <option value="abandoned">Abandoned</option>
                    <option value="won">Won</option>
                  </select>
                </div>
                {createStatus && (
                  <Input
                    label={`Reason / notes (${OUTCOME_LABELS[createStatus]})`}
                    value={createReason}
                    onChange={(e) => setCreateReason(e.target.value)}
                  />
                )}
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="text-sm px-3 py-1.5 rounded bg-blue-600 text-white disabled:opacity-40 hover:bg-blue-700"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              {!creating && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false)
                    setDraft(toDraft(current))
                  }}
                  className="text-sm px-3 py-1.5 rounded border border-gray-300 hover:bg-gray-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <Field label="SL No.">{o.sl_no ?? '—'}</Field>
              <Field label="Opportunity">{o.opportunity_multiplier ?? '—'}</Field>
              <Field label="Tentative value">{formatCr(o.tentative_value_cr)}</Field>
              <Field label="Progress">{o.progress ?? '—'}</Field>
              <Field label="Expected">{expectedLabel(o.expected_quarter, o.expected_fy)}</Field>
              <Field label="Timeline">
                <TimelineBadge
                  timeline={o.timeline}
                  isOverdue={o.is_overdue}
                  dueWithin7Days={o.due_within_7_days}
                  daysOverdue={o.days_overdue}
                />
              </Field>
              <Field label="Quote"><QuoteBadge opportunity={o} /></Field>
              <Field label="Quote due date">{o.quote_due_date ? formatDate(o.quote_due_date) : '—'}</Field>
              <Field label="Proposal submitted">{o.proposal_submitted_date ? formatDate(o.proposal_submitted_date) : '—'}</Field>
            </div>

            <div className="mt-4">
              <Field label="Enquiry description">{o.enquiry_description ?? '—'}</Field>
            </div>
            <div className="mt-4">
              <Field label="Present status">{o.present_status ?? '—'}</Field>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-2 gap-4">
              <Field label="Delivery team involved">{o.delivery_team ?? '—'}</Field>
              <Field label="Sales team involved">{o.sales_team ?? '—'}</Field>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100 flex gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="text-sm px-3 py-1.5 rounded border border-gray-300 hover:bg-gray-50"
              >
                Edit
              </button>
              {!markingOutcome && (
                <>
                  <button
                    type="button"
                    onClick={() => setMarkingOutcome('lost')}
                    className="text-sm px-3 py-1.5 rounded border border-red-300 text-red-700 hover:bg-red-50"
                  >
                    Mark as Lost
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarkingOutcome('abandoned')}
                    className="text-sm px-3 py-1.5 rounded border border-amber-300 text-amber-700 hover:bg-amber-50"
                  >
                    Mark as Abandoned
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarkingOutcome('won')}
                    className="text-sm px-3 py-1.5 rounded border border-green-300 text-green-700 hover:bg-green-50"
                  >
                    Mark as Won
                  </button>
                </>
              )}
              {!o.proposal_submitted_date && !markingProposalSubmitted && (
                <button
                  type="button"
                  onClick={() => setMarkingProposalSubmitted(true)}
                  className="text-sm px-3 py-1.5 rounded border border-blue-300 text-blue-700 hover:bg-blue-50"
                >
                  Mark as Proposal Submitted
                </button>
              )}
            </div>

            {markingProposalSubmitted && (
              <div className="mt-3 p-3 bg-blue-50 rounded border border-blue-100">
                <div className="text-sm text-gray-700">Record today's date as the proposal submission date?</div>
                <div className="flex gap-2 mt-2">
                  <button
                    type="button"
                    onClick={handleMarkProposalSubmitted}
                    disabled={saving}
                    className="text-sm px-3 py-1.5 rounded bg-blue-600 text-white disabled:opacity-40 hover:bg-blue-700"
                  >
                    {saving ? 'Saving…' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarkingProposalSubmitted(false)}
                    className="text-sm px-3 py-1.5 rounded border border-gray-300 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {markingOutcome && (
              <div className="mt-3 p-3 bg-gray-50 rounded border border-gray-200">
                <div className="text-sm text-gray-700 mb-2">
                  Mark this opportunity as <span className="font-medium">{OUTCOME_LABELS[markingOutcome]}</span> and move it to the {OUTCOME_LABELS[markingOutcome]} tab.
                </div>
                <textarea
                  value={outcomeReason}
                  onChange={(e) => setOutcomeReason(e.target.value)}
                  placeholder={`Reason / notes (optional)`}
                  rows={2}
                  className="w-full border border-gray-300 rounded px-2 py-1.5 text-sm"
                />
                <div className="flex gap-2 mt-2">
                  <button
                    type="button"
                    onClick={handleMarkOutcome}
                    disabled={saving}
                    className="text-sm px-3 py-1.5 rounded bg-blue-600 text-white disabled:opacity-40 hover:bg-blue-700"
                  >
                    {saving ? 'Saving…' : `Confirm ${OUTCOME_LABELS[markingOutcome]}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarkingOutcome(null)}
                    className="text-sm px-3 py-1.5 rounded border border-gray-300 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-gray-100">
              <h3 className="text-xs text-gray-500 uppercase tracking-wide mb-3">History</h3>
              <HistoryTimeline oppId={o.opp_lead_no} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
