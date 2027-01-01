import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatShortDate,
  getDomain,
  qualificationColorClass,
} from '../lib/format.ts';
import type { Lead, LeadActivity, LeadStage } from '../types/app.ts';

const STAGES: LeadStage[] = ['New', 'Qualified', 'Contacted', 'Proposal', 'Won', 'Archived'];

interface LeadDetailDrawerProps {
  lead: Lead | null;
  onClose: () => void;
  onLeadUpdated: (updated: Lead) => void;
  onLeadDeleted: (id: number) => void;
}

export function LeadDetailDrawer({
  lead,
  onClose,
  onLeadUpdated,
  onLeadDeleted,
}: LeadDetailDrawerProps) {
  const [stage, setStage] = useState<string>('New');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [estimatedValueInr, setEstimatedValueInr] = useState('0');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  const [activities, setActivities] = useState<LeadActivity[]>([]);
  const [activityType, setActivityType] = useState<'note' | 'call' | 'email' | 'meeting'>('note');
  const [activityText, setActivityText] = useState('');

  const [saving, setSaving] = useState(false);
  const [qualifying, setQualifying] = useState(false);
  const [logging, setLogging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [outreachDraft, setOutreachDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!lead) return;
    setStage(lead.stage);
    setContactName(lead.contactName);
    setContactPhone(lead.contactPhone);
    setContactEmail(lead.contactEmail);
    setEstimatedValueInr(String(lead.estimatedValueInr || 0));
    setNextFollowUpDate(lead.nextFollowUpDate || '');
    setNotes(lead.notes || '');
    setOutreachDraft('');
    setConfirmDelete(false);
    setFeedback(null);
    setError(null);

    let cancelled = false;
    authFetch(`/api/leads/${lead.id}/activities`)
      .then((res) => res.json())
      .then((data: { activities?: LeadActivity[] }) => {
        if (!cancelled) setActivities(data.activities ?? []);
      })
      .catch(() => {
        if (!cancelled) setActivities([]);
      });
    return () => {
      cancelled = true;
    };
  }, [lead]);

  if (!lead) return null;

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          stage,
          contactName: contactName.trim(),
          contactPhone: contactPhone.trim(),
          contactEmail: contactEmail.trim(),
          estimatedValueInr: Math.max(0, Math.round(Number(estimatedValueInr) || 0)),
          nextFollowUpDate,
          notes,
        }),
      });
      const json = (await res.json()) as { lead?: Lead; error?: string };
      if (!res.ok || !json.lead) {
        throw new Error(json.error || 'Could not update lead.');
      }
      onLeadUpdated(json.lead);
      setFeedback('Changes saved to CRM.');
      const actRes = await authFetch(`/api/leads/${lead.id}/activities`);
      if (actRes.ok) {
        const actData = (await actRes.json()) as { activities?: LeadActivity[] };
        setActivities(actData.activities ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleQualify = async () => {
    setQualifying(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/leads/${lead.id}/qualify`, {
        method: 'POST',
      });
      const json = (await res.json()) as {
        lead?: Lead;
        outreachDraft?: string;
        error?: string;
      };
      if (!res.ok || !json.lead) {
        throw new Error(json.error || 'AI qualification failed.');
      }
      onLeadUpdated(json.lead);
      setEstimatedValueInr(String(json.lead.estimatedValueInr || 0));
      setOutreachDraft(json.outreachDraft ?? '');
      setFeedback('Lead re-qualified and outreach draft generated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Qualification failed.');
    } finally {
      setQualifying(false);
    }
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityText.trim()) return;
    setLogging(true);
    setError(null);
    try {
      const res = await authFetch(`/api/leads/${lead.id}/activities`, {
        method: 'POST',
        body: JSON.stringify({
          type: activityType,
          content: activityText.trim(),
        }),
      });
      const json = (await res.json()) as { activity?: LeadActivity; error?: string };
      if (!res.ok || !json.activity) {
        throw new Error(json.error || 'Failed to log activity.');
      }
      setActivities((prev) => [json.activity!, ...prev]);
      setActivityText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log activity.');
    } finally {
      setLogging(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/leads/${lead.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Could not delete lead.');
      onLeadDeleted(lead.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(outreachDraft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/40"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white h-full border-l border-[#E4E7EC] flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mb-1">
              <span>{lead.category}</span>
              <span aria-hidden="true">·</span>
              <span>{lead.location ? `${lead.location}, ${lead.city}` : lead.city}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${qualificationColorClass(lead.aiQualification)}`}>
                {lead.aiQualification} Fit ({lead.relevanceScore}/100)
              </span>
            </div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A] leading-snug">
              {lead.title}
            </h2>
            {lead.companyOrProject && (
              <p className="text-sm text-[#475569] mt-0.5">{lead.companyOrProject}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lead details"
            className="p-2 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div
              role="alert"
              className="px-4 py-2.5 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
            >
              {error}
            </div>
          )}
          {feedback && (
            <div
              role="status"
              className="px-4 py-2.5 text-sm text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md"
            >
              {feedback}
            </div>
          )}

          {/* Requirement Summary & Source */}
          <section className="space-y-2 pb-5 border-b border-[#E4E7EC]">
            <h3 className="text-xs font-medium text-[#64748B]">Extracted Requirement</h3>
            <p className="text-sm leading-relaxed text-[#334155]">
              {lead.requirementSummary || 'No detailed summary recorded.'}
            </p>
            {lead.estimatedScale && (
              <p className="text-xs text-[#475569]">
                <span className="font-medium text-[#0F172A]">Scale:</span> {lead.estimatedScale}
              </p>
            )}
            {lead.scoreRationale && (
              <p className="text-xs text-[#475569]">
                <span className="font-medium text-[#0F172A]">Fit rationale:</span>{' '}
                {lead.scoreRationale}
              </p>
            )}
            {lead.sourceUrl && (
              <div className="pt-1">
                <a
                  href={lead.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline"
                >
                  <span>
                    Source: {lead.sourceTitle || getDomain(lead.sourceUrl)}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </section>

          {/* AI Qualification & Outreach Draft */}
          <section className="space-y-3 pb-5 border-b border-[#E4E7EC]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-medium text-[#64748B]">
                  AI Qualification &amp; Outreach
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Refresh relevance scoring and draft a concise outreach email.
                </p>
              </div>
              <button
                type="button"
                onClick={handleQualify}
                disabled={qualifying}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-60 text-xs font-medium text-[#0F172A] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                {qualifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{qualifying ? 'Analyzing...' : 'Re-qualify & Draft'}</span>
              </button>
            </div>
            {outreachDraft && (
              <div className="bg-[#F8FAFC] border border-[#E4E7EC] rounded-md p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#334155]">Draft Outreach Email</span>
                  <button
                    type="button"
                    onClick={handleCopyDraft}
                    className="inline-flex items-center gap-1 text-xs text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#334155]">
                  {outreachDraft}
                </pre>
              </div>
            )}
          </section>

          {/* Editable CRM Fields */}
          <section className="space-y-4 pb-5 border-b border-[#E4E7EC]">
            <h3 className="text-xs font-medium text-[#64748B]">CRM Pipeline Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Stage</label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Estimated Value (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={estimatedValueInr}
                  onChange={(e) => setEstimatedValueInr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Next Follow-Up Date
                </label>
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Contact Name
                </label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Procurement or architect name"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Phone</label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Email</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="contact@company.com"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Internal Notes</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Specifications, aluminium series, glass thickness, quotation deadlines..."
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#B91C1C] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Lead</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#B91C1C]">Confirm delete?</span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="px-2.5 py-1 bg-[#B91C1C] text-white text-xs font-medium rounded cursor-pointer disabled:opacity-60"
                  >
                    {deleting ? 'Deleting...' : 'Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1 text-xs text-[#475569] hover:text-[#0F172A] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </section>

          {/* Activity Log */}
          <section className="space-y-4">
            <h3 className="text-xs font-medium text-[#64748B]">Activity Timeline</h3>
            <form onSubmit={handleAddActivity} className="flex flex-col sm:flex-row gap-2">
              <select
                value={activityType}
                onChange={(e) =>
                  setActivityType(e.target.value as 'note' | 'call' | 'email' | 'meeting')
                }
                className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#0F172A]"
              >
                <option value="note">Note</option>
                <option value="call">Call</option>
                <option value="email">Email</option>
                <option value="meeting">Meeting</option>
              </select>
              <input
                type="text"
                value={activityText}
                onChange={(e) => setActivityText(e.target.value)}
                placeholder="Log a call summary, site visit, or follow-up update..."
                className="flex-1 px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
              <button
                type="submit"
                disabled={logging || !activityText.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 text-white text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Log</span>
              </button>
            </form>

            {activities.length === 0 ? (
              <p className="text-xs text-[#64748B]">No activity logged yet.</p>
            ) : (
              <div className="divide-y divide-[#E4E7EC] border-t border-[#E4E7EC]">
                {activities.map((act) => (
                  <div key={act.id} className="py-3">
                    <div className="flex items-center justify-between text-xs text-[#64748B] mb-0.5">
                      <span className="capitalize font-medium text-[#334155]">
                        {act.type.replace('_', ' ')}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatShortDate(act.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#475569]">{act.content}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
