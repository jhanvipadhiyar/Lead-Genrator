import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { getDomain } from '../lib/format.ts';
import type { Architect, CandidateArchitect, PartnershipTier } from '../types/app.ts';

const TIERS: PartnershipTier[] = ['Target', 'Reached Out', 'Active Partner', 'Dormant'];

interface ArchitectsViewProps {
  architects: Architect[];
  loading: boolean;
  onDataChanged: () => void;
}

export function ArchitectsView({
  architects,
  loading,
  onDataChanged,
}: ArchitectsViewProps) {
  const [tierFilter, setTierFilter] = useState<'All' | PartnershipTier>('All');
  const [searchFilter, setSearchFilter] = useState('');

  // Live discovery state
  const [discoverQuery, setDiscoverQuery] = useState(
    'Leading commercial architects, luxury interior designers, and facade consultants',
  );
  const [discoverCity, setDiscoverCity] = useState('Ahmedabad');
  const [discoverSpecialty, setDiscoverSpecialty] = useState('Architecture & Interior Design');
  const [discovering, setDiscovering] = useState(false);
  const [candidates, setCandidates] = useState<CandidateArchitect[]>([]);
  const [discoverySummary, setDiscoverySummary] = useState('');
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Selected firm drawer
  const [selectedFirm, setSelectedFirm] = useState<Architect | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [outreachDraft, setOutreachDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [firmNotes, setFirmNotes] = useState('');
  const [firmTier, setFirmTier] = useState<PartnershipTier>('Target');
  const [savingFirm, setSavingFirm] = useState(false);

  // Manual add modal
  const [showAdd, setShowAdd] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newFirm, setNewFirm] = useState({
    firmName: '',
    principalName: '',
    specialty: 'Architecture',
    city: 'Ahmedabad',
    area: '',
    website: '',
    email: '',
    phone: '',
    portfolioSummary: '',
    notableProjects: '',
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const filteredFirms = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return architects.filter((a) => {
      if (tierFilter !== 'All' && a.partnershipTier !== tierFilter) return false;
      if (q) {
        const hay = [a.firmName, a.principalName, a.specialty, a.city, a.area, a.notableProjects]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [architects, tierFilter, searchFilter]);

  const handleDiscover = async (e: React.FormEvent) => {
    e.preventDefault();
    setDiscovering(true);
    setError(null);
    setCandidates([]);
    setDiscoverySummary('');
    try {
      const res = await authFetch('/api/discover/architects', {
        method: 'POST',
        body: JSON.stringify({
          query: discoverQuery.trim(),
          city: discoverCity.trim(),
          specialty: discoverSpecialty.trim(),
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        summary?: string;
        candidates?: CandidateArchitect[];
      };
      if (!res.ok) throw new Error(json.error || 'Firm discovery failed.');
      setDiscoverySummary(json.summary ?? '');
      setCandidates(json.candidates ?? []);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Firm discovery failed.');
    } finally {
      setDiscovering(false);
    }
  };

  const saveCandidate = async (candidate: CandidateArchitect, index: number) => {
    if (candidate.alreadySaved) return;
    setSavingIdx(index);
    setError(null);
    try {
      const res = await authFetch('/api/architects', {
        method: 'POST',
        body: JSON.stringify({
          ...candidate,
          partnershipTier: 'Target',
        }),
      });
      if (!res.ok) throw new Error('Could not save firm.');
      setCandidates((prev) =>
        prev.map((c, idx) => (idx === index ? { ...c, alreadySaved: true } : c)),
      );
      showToast(`Added "${candidate.firmName}" to your network.`);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingIdx(null);
    }
  };

  const openFirm = (firm: Architect) => {
    setSelectedFirm(firm);
    setFirmNotes(firm.notes || '');
    setFirmTier((firm.partnershipTier as PartnershipTier) || 'Target');
    setOutreachDraft('');
    setCopied(false);
  };

  const handleUpdateFirm = async () => {
    if (!selectedFirm) return;
    setSavingFirm(true);
    try {
      const res = await authFetch(`/api/architects/${selectedFirm.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ partnershipTier: firmTier, notes: firmNotes }),
      });
      if (!res.ok) throw new Error('Could not update firm.');
      const json = (await res.json()) as { architect?: Architect };
      if (json.architect) setSelectedFirm(json.architect);
      showToast('Partner record updated.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingFirm(false);
    }
  };

  const handleDeleteFirm = async (id: number) => {
    try {
      const res = await authFetch(`/api/architects/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      setSelectedFirm(null);
      showToast('Firm removed from network.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleDraftOutreach = async () => {
    if (!selectedFirm) return;
    setDrafting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/architects/${selectedFirm.id}/outreach`, {
        method: 'POST',
      });
      const json = (await res.json()) as { outreachDraft?: string; error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not draft email.');
      setOutreachDraft(json.outreachDraft ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Draft failed.');
    } finally {
      setDrafting(false);
    }
  };

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await authFetch('/api/architects', {
        method: 'POST',
        body: JSON.stringify({
          ...newFirm,
          partnershipTier: 'Target',
          fitScore: 70,
        }),
      });
      if (!res.ok) throw new Error('Could not create firm.');
      setShowAdd(false);
      setNewFirm({
        firmName: '',
        principalName: '',
        specialty: 'Architecture',
        city: 'Ahmedabad',
        area: '',
        website: '',
        email: '',
        phone: '',
        portfolioSummary: '',
        notableProjects: '',
      });
      showToast('Firm added to your network.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleQuickTier = async (id: number, partnershipTier: PartnershipTier) => {
    const res = await authFetch(`/api/architects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ partnershipTier }),
    });
    if (res.ok) onDataChanged();
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          role="status"
          className="px-4 py-3 text-sm text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="px-4 py-3 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
        >
          {error}
        </div>
      )}

      {/* Discover Firms Panel */}
      <section className="bg-white border border-[#E4E7EC] rounded-md p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E4E7EC] mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Discover Architects &amp; Interior Designers
            </h2>
            <p className="text-sm text-[#64748B] mt-0.5">
              Identify real design studios, facade consultants, and builders who specify architectural aluminium and glass.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] rounded-md cursor-pointer whitespace-nowrap self-start"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Firm</span>
          </button>
        </div>

        <form onSubmit={handleDiscover} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-[#334155] mb-1">Search focus</label>
            <input
              type="text"
              required
              value={discoverQuery}
              onChange={(e) => setDiscoverQuery(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#334155] mb-1">City</label>
            <input
              type="text"
              required
              value={discoverCity}
              onChange={(e) => setDiscoverCity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-[#334155] mb-1">Specialty</label>
            <select
              value={discoverSpecialty}
              onChange={(e) => setDiscoverSpecialty(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
            >
              <option>Architecture &amp; Interior Design</option>
              <option>Commercial Architecture</option>
              <option>Facade Consultancy</option>
              <option>Luxury Residential Interiors</option>
              <option>Builder / Real Estate Developer</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={discovering}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-medium rounded-md cursor-pointer whitespace-nowrap"
            >
              {discovering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>{discovering ? 'Searching...' : 'Discover'}</span>
            </button>
          </div>
        </form>

        {/* Discovered Candidates */}
        {(discoverySummary || candidates.length > 0) && (
          <div className="mt-6 pt-5 border-t border-[#E4E7EC] space-y-4">
            <p className="text-sm text-[#334155]">{discoverySummary}</p>
            <div className="divide-y divide-[#E4E7EC] border border-[#E4E7EC] rounded-md">
              {candidates.map((firm, idx) => (
                <div
                  key={`${firm.firmName}-${idx}`}
                  className="p-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mb-1">
                      <span>{firm.specialty}</span>
                      <span aria-hidden="true">·</span>
                      <span>{firm.area ? `${firm.area}, ${firm.city}` : firm.city}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[#0F172A] font-medium">
                        Fit {firm.fitScore}/100
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      {firm.firmName}
                      {firm.principalName ? ` — ${firm.principalName}` : ''}
                    </h3>
                    {firm.portfolioSummary && (
                      <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                        {firm.portfolioSummary}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-[#475569]">
                      {firm.phone && <span className="font-mono tabular-nums">{firm.phone}</span>}
                      {firm.email && <span>{firm.email}</span>}
                      {(firm.website || firm.sourceUrl) && (
                        <a
                          href={firm.website || firm.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                        >
                          <span>{getDomain(firm.website || firm.sourceUrl)}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={firm.alreadySaved || savingIdx === idx}
                    onClick={() => saveCandidate(firm, idx)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md shrink-0 whitespace-nowrap cursor-pointer ${
                      firm.alreadySaved
                        ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] cursor-default'
                        : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white disabled:opacity-60'
                    }`}
                  >
                    {firm.alreadySaved ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>In Network</span>
                      </>
                    ) : savingIdx === idx ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>Save Partner</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Saved Network Directory */}
      <section className="bg-white border border-[#E4E7EC] rounded-md overflow-hidden">
        <div className="p-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(['All', ...TIERS] as const).map((tier) => {
              const count =
                tier === 'All'
                  ? architects.length
                  : architects.filter((a) => a.partnershipTier === tier).length;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTierFilter(tier)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap tabular-nums ${
                    tierFilter === tier
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {tier} ({count})
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Filter saved firms..."
            className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-md w-full sm:w-56 focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        {loading && architects.length === 0 ? (
          <div className="h-40 animate-pulse" />
        ) : filteredFirms.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-[#475569] mb-1">
              {architects.length === 0
                ? 'No partner firms saved yet'
                : 'No firms match this filter'}
            </p>
            <p className="text-xs text-[#64748B]">
              Use the discovery bar above to find active architecture and interior design studios in your city.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-left text-xs text-[#64748B]">
                  <th className="py-2.5 px-5 font-medium">Firm / Principal</th>
                  <th className="py-2.5 px-3 font-medium">Specialty</th>
                  <th className="py-2.5 px-3 font-medium">Location</th>
                  <th className="py-2.5 px-3 font-medium">Partnership Stage</th>
                  <th className="py-2.5 px-3 font-medium text-right">Fit</th>
                  <th className="py-2.5 px-5 font-medium text-right">Website</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {filteredFirms.map((firm) => (
                  <tr
                    key={firm.id}
                    onClick={() => openFirm(firm)}
                    className="hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="py-3 px-5">
                      <p className="font-medium text-[#0F172A]">{firm.firmName}</p>
                      {firm.principalName && (
                        <p className="text-xs text-[#64748B]">{firm.principalName}</p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#475569] whitespace-nowrap">
                      {firm.specialty}
                    </td>
                    <td className="py-3 px-3 text-[#475569] whitespace-nowrap">
                      {firm.area ? `${firm.area}, ${firm.city}` : firm.city}
                    </td>
                    <td
                      className="py-3 px-3 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={firm.partnershipTier}
                        onChange={(e) =>
                          handleQuickTier(firm.id, e.target.value as PartnershipTier)
                        }
                        className={`text-xs font-medium bg-transparent border border-transparent hover:border-[#CBD5E1] rounded px-1.5 py-1 cursor-pointer ${
                          firm.partnershipTier === 'Active Partner'
                            ? 'text-[#15803D]'
                            : firm.partnershipTier === 'Reached Out'
                              ? 'text-[#B45309]'
                              : 'text-[#334155]'
                        }`}
                      >
                        {TIERS.map((t) => (
                          <option key={t} value={t} className="text-[#0F172A]">
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums">
                      {firm.fitScore}/100
                    </td>
                    <td
                      className="py-3 px-5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {firm.website || firm.sourceUrl ? (
                        <a
                          href={firm.website || firm.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-[#1D4ED8] hover:underline"
                        >
                          <span>{getDomain(firm.website || firm.sourceUrl)}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-xs text-[#94A3B8]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Firm Detail Drawer */}
      {selectedFirm && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/40"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedFirm(null);
          }}
        >
          <div className="w-full max-w-xl bg-white h-full border-l border-[#E4E7EC] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#64748B] mb-1">
                  {selectedFirm.specialty} · {selectedFirm.city} · Fit {selectedFirm.fitScore}/100
                </p>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  {selectedFirm.firmName}
                </h2>
                {selectedFirm.principalName && (
                  <p className="text-sm text-[#475569]">{selectedFirm.principalName}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedFirm(null)}
                className="p-2 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {selectedFirm.portfolioSummary && (
                <div>
                  <h3 className="text-xs font-medium text-[#64748B] mb-1">Portfolio Focus</h3>
                  <p className="text-sm text-[#334155] leading-relaxed">
                    {selectedFirm.portfolioSummary}
                  </p>
                </div>
              )}
              {selectedFirm.notableProjects && (
                <div>
                  <h3 className="text-xs font-medium text-[#64748B] mb-1">Notable Projects</h3>
                  <p className="text-sm text-[#334155]">{selectedFirm.notableProjects}</p>
                </div>
              )}
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#475569]">
                {selectedFirm.phone && (
                  <span className="font-mono tabular-nums">{selectedFirm.phone}</span>
                )}
                {selectedFirm.email && <span>{selectedFirm.email}</span>}
                {(selectedFirm.website || selectedFirm.sourceUrl) && (
                  <a
                    href={selectedFirm.website || selectedFirm.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                  >
                    <span>Visit Website</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-medium text-[#64748B]">Partnership Outreach</h3>
                  <button
                    type="button"
                    onClick={handleDraftOutreach}
                    disabled={drafting}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] rounded-md cursor-pointer disabled:opacity-60"
                  >
                    {drafting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Mail className="w-3.5 h-3.5" />
                    )}
                    <span>{drafting ? 'Drafting...' : 'Draft Intro Email'}</span>
                  </button>
                </div>
                {outreachDraft && (
                  <div className="bg-[#F8FAFC] border border-[#E4E7EC] rounded-md p-4 space-y-2">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(outreachDraft);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        }}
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
              </div>

              <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Partnership Tier
                  </label>
                  <select
                    value={firmTier}
                    onChange={(e) => setFirmTier(e.target.value as PartnershipTier)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
                  >
                    {TIERS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Notes</label>
                  <textarea
                    rows={4}
                    value={firmNotes}
                    onChange={(e) => setFirmNotes(e.target.value)}
                    placeholder="Meeting history, preferred aluminium brands, upcoming tenders..."
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => handleDeleteFirm(selectedFirm.id)}
                    className="inline-flex items-center gap-1 text-xs text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Firm</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUpdateFirm}
                    disabled={savingFirm}
                    className="px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium rounded-md cursor-pointer disabled:opacity-60"
                  >
                    {savingFirm ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Firm Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAdd(false);
          }}
        >
          <div className="bg-white border border-[#E4E7EC] rounded-md w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Add Architecture / Design Firm
              </h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleManualCreate} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Firm name *
                  </label>
                  <input
                    required
                    type="text"
                    value={newFirm.firmName}
                    onChange={(e) => setNewFirm((p) => ({ ...p, firmName: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Principal / Contact
                  </label>
                  <input
                    type="text"
                    value={newFirm.principalName}
                    onChange={(e) => setNewFirm((p) => ({ ...p, principalName: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Specialty</label>
                  <input
                    type="text"
                    value={newFirm.specialty}
                    onChange={(e) => setNewFirm((p) => ({ ...p, specialty: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">City</label>
                  <input
                    type="text"
                    value={newFirm.city}
                    onChange={(e) => setNewFirm((p) => ({ ...p, city: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Area</label>
                  <input
                    type="text"
                    value={newFirm.area}
                    onChange={(e) => setNewFirm((p) => ({ ...p, area: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Phone</label>
                  <input
                    type="text"
                    value={newFirm.phone}
                    onChange={(e) => setNewFirm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Email</label>
                  <input
                    type="email"
                    value={newFirm.email}
                    onChange={(e) => setNewFirm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">Website</label>
                  <input
                    type="url"
                    value={newFirm.website}
                    onChange={(e) => setNewFirm((p) => ({ ...p, website: e.target.value }))}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Portfolio Summary
                  </label>
                  <textarea
                    rows={2}
                    value={newFirm.portfolioSummary}
                    onChange={(e) =>
                      setNewFirm((p) => ({ ...p, portfolioSummary: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-xs text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium rounded-md cursor-pointer disabled:opacity-60"
                >
                  {creating ? 'Saving...' : 'Save Firm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
