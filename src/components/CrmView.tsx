import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  csvEscape,
  formatInr,
  formatShortDate,
  getDomain,
  qualificationColorClass,
  stageColorClass,
} from '../lib/format.ts';
import type { Lead, LeadStage } from '../types/app.ts';

const STAGE_TABS: Array<'All' | LeadStage> = [
  'All',
  'New',
  'Qualified',
  'Contacted',
  'Proposal',
  'Won',
  'Archived',
];

const BOARD_STAGES: LeadStage[] = ['New', 'Qualified', 'Contacted', 'Proposal', 'Won'];

interface CrmViewProps {
  leads: Lead[];
  loading: boolean;
  onOpenLead: (lead: Lead) => void;
  onLeadCreated: (lead: Lead) => void;
  onLeadUpdated: (lead: Lead) => void;
  onNavigateDiscovery: () => void;
}

export function CrmView({
  leads,
  loading,
  onOpenLead,
  onLeadCreated,
  onLeadUpdated,
  onNavigateDiscovery,
}: CrmViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [stageFilter, setStageFilter] = useState<'All' | LeadStage>('All');
  const [qualFilter, setQualFilter] = useState<'All' | 'High' | 'Medium' | 'Low'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'score' | 'recent' | 'value'>('score');

  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [newLead, setNewLead] = useState({
    title: '',
    companyOrProject: '',
    location: '',
    city: 'Ahmedabad',
    category: 'Aluminium Windows',
    requirementSummary: '',
    estimatedScale: '',
    estimatedValueInr: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    sourceUrl: '',
    stage: 'New' as LeadStage,
  });

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = leads.filter((l) => {
      if (stageFilter !== 'All' && l.stage !== stageFilter) return false;
      if (qualFilter !== 'All' && l.aiQualification !== qualFilter) return false;
      if (q) {
        const hay = [
          l.title,
          l.companyOrProject,
          l.city,
          l.location,
          l.category,
          l.requirementSummary,
          l.contactName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'score') return b.relevanceScore - a.relevanceScore;
      if (sortBy === 'value') return b.estimatedValueInr - a.estimatedValueInr;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [leads, stageFilter, qualFilter, searchQuery, sortBy]);

  const exportCsv = () => {
    const headers = [
      'Title',
      'Company/Project',
      'City',
      'Location',
      'Category',
      'Stage',
      'Qualification',
      'Score',
      'Est. Value (INR)',
      'Contact Name',
      'Phone',
      'Email',
      'Source URL',
      'Follow-Up Date',
    ];
    const rows = filtered.map((l) =>
      [
        l.title,
        l.companyOrProject,
        l.city,
        l.location,
        l.category,
        l.stage,
        l.aiQualification,
        l.relevanceScore,
        l.estimatedValueInr,
        l.contactName,
        l.contactPhone,
        l.contactEmail,
        l.sourceUrl,
        l.nextFollowUpDate,
      ]
        .map(csvEscape)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fenestra-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleQuickStageChange = async (leadId: number, stage: LeadStage) => {
    try {
      const res = await authFetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { lead?: Lead };
      if (json.lead) onLeadUpdated(json.lead);
    } catch {
      // handled cleanly by keeping existing stage
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setCreating(true);
    try {
      const res = await authFetch('/api/leads', {
        method: 'POST',
        body: JSON.stringify({
          title: newLead.title.trim(),
          companyOrProject: newLead.companyOrProject.trim(),
          location: newLead.location.trim(),
          city: newLead.city.trim() || 'Ahmedabad',
          category: newLead.category.trim(),
          requirementSummary: newLead.requirementSummary.trim(),
          estimatedScale: newLead.estimatedScale.trim(),
          estimatedValueInr: Math.max(0, Math.round(Number(newLead.estimatedValueInr) || 0)),
          contactName: newLead.contactName.trim(),
          contactPhone: newLead.contactPhone.trim(),
          contactEmail: newLead.contactEmail.trim(),
          sourceUrl: newLead.sourceUrl.trim(),
          sourceType: 'Manual',
          stage: newLead.stage,
          relevanceScore: 70,
          aiQualification: 'Medium',
        }),
      });
      const json = (await res.json()) as { lead?: Lead; error?: string };
      if (!res.ok || !json.lead) {
        throw new Error(json.error || 'Could not create lead.');
      }
      onLeadCreated(json.lead);
      setShowAddModal(false);
      setNewLead({
        title: '',
        companyOrProject: '',
        location: '',
        city: 'Ahmedabad',
        category: 'Aluminium Windows',
        requirementSummary: '',
        estimatedScale: '',
        estimatedValueInr: '',
        contactName: '',
        contactPhone: '',
        contactEmail: '',
        sourceUrl: '',
        stage: 'New',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create lead.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section className="bg-white border border-[#E4E7EC] rounded-md p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects, companies, cities, or categories..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={qualFilter}
              onChange={(e) =>
                setQualFilter(e.target.value as 'All' | 'High' | 'Medium' | 'Low')
              }
              className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#334155]"
              aria-label="Filter by AI qualification"
            >
              <option value="All">All Fit Tiers</option>
              <option value="High">High Fit</option>
              <option value="Medium">Medium Fit</option>
              <option value="Low">Low Fit</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'score' | 'recent' | 'value')}
              className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-md text-[#334155]"
              aria-label="Sort leads"
            >
              <option value="score">Sort: Highest Score</option>
              <option value="recent">Sort: Most Recent</option>
              <option value="value">Sort: Highest Value</option>
            </select>

            <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] rounded-md">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                className={`p-1.5 rounded transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('board')}
                aria-label="Board view"
                className={`p-1.5 rounded transition-colors cursor-pointer ${
                  viewMode === 'board'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-50 text-xs font-medium text-[#334155] rounded-md cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Lead</span>
            </button>
          </div>
        </div>

        {/* Stage filter bar */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 border-t border-[#E4E7EC] pt-3">
          {STAGE_TABS.map((stage) => {
            const count =
              stage === 'All'
                ? leads.length
                : leads.filter((l) => l.stage === stage).length;
            const active = stageFilter === stage;
            return (
              <button
                key={stage}
                type="button"
                onClick={() => setStageFilter(stage)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                {stage} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Content */}
      {loading && leads.length === 0 ? (
        <div className="h-64 bg-white border border-[#E4E7EC] rounded-md animate-pulse" />
      ) : leads.length === 0 ? (
        <section className="bg-white border border-[#E4E7EC] rounded-md p-12 text-center">
          <h3 className="font-display text-base font-semibold text-[#0F172A] mb-2">
            No leads saved in your CRM yet
          </h3>
          <p className="text-sm text-[#64748B] max-w-md mx-auto mb-6">
            Start by running a live web discovery search for aluminium and glass requirements in
            Ahmedabad, or add an opportunity manually.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onNavigateDiscovery}
              className="px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium rounded-md cursor-pointer"
            >
              Run Lead Discovery
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-medium rounded-md cursor-pointer"
            >
              Add Manually
            </button>
          </div>
        </section>
      ) : viewMode === 'table' ? (
        <section className="bg-white border border-[#E4E7EC] rounded-md overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#64748B]">
              No leads match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-left text-xs text-[#64748B]">
                    <th className="py-2.5 px-5 font-medium">Opportunity</th>
                    <th className="py-2.5 px-3 font-medium">Location</th>
                    <th className="py-2.5 px-3 font-medium">Category</th>
                    <th className="py-2.5 px-3 font-medium">Stage</th>
                    <th className="py-2.5 px-3 font-medium text-right">Score</th>
                    <th className="py-2.5 px-3 font-medium text-right">Est. Value</th>
                    <th className="py-2.5 px-3 font-medium">Follow-Up</th>
                    <th className="py-2.5 px-5 font-medium text-right">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {filtered.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => onOpenLead(lead)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5">
                        <p className="font-medium text-[#0F172A] truncate max-w-[260px]">
                          {lead.title}
                        </p>
                        {lead.companyOrProject && (
                          <p className="text-xs text-[#64748B] truncate max-w-[260px]">
                            {lead.companyOrProject}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#475569] whitespace-nowrap">
                        {lead.city || lead.location || '—'}
                      </td>
                      <td className="py-3 px-3 text-[#475569] whitespace-nowrap text-xs">
                        {lead.category}
                      </td>
                      <td
                        className="py-3 px-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={lead.stage}
                          onChange={(e) =>
                            handleQuickStageChange(lead.id, e.target.value as LeadStage)
                          }
                          aria-label={`Change stage for ${lead.title}`}
                          className={`text-xs font-medium bg-transparent border border-transparent hover:border-[#CBD5E1] rounded px-1.5 py-1 focus:outline-none focus:border-[#1D4ED8] cursor-pointer ${stageColorClass(lead.stage)}`}
                        >
                          {STAGE_TABS.filter((s): s is LeadStage => s !== 'All').map((s) => (
                            <option key={s} value={s} className="text-[#0F172A]">
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${qualificationColorClass(lead.aiQualification)}`}
                      >
                        {lead.relevanceScore}/100
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatInr(lead.estimatedValueInr)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                        {lead.nextFollowUpDate ? formatShortDate(lead.nextFollowUpDate) : '—'}
                      </td>
                      <td
                        className="py-3 px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {lead.sourceUrl ? (
                          <a
                            href={lead.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-[#1D4ED8] hover:underline"
                          >
                            <span>{getDomain(lead.sourceUrl)}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">{lead.sourceType}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        /* Kanban Board View */
        <section className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 overflow-x-auto pb-2">
          {BOARD_STAGES.map((stage) => {
            const colLeads = filtered.filter((l) => l.stage === stage);
            return (
              <div
                key={stage}
                className="bg-[#F1F5F9] border border-[#E4E7EC] rounded-md p-3 flex flex-col min-h-[340px]"
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <h3 className="text-xs font-semibold text-[#334155]">{stage}</h3>
                  <span className="font-mono text-xs text-[#64748B] tabular-nums">
                    {colLeads.length}
                  </span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {colLeads.map((lead) => (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => onOpenLead(lead)}
                      className="w-full text-left bg-white border border-[#E4E7EC] hover:border-[#CBD5E1] rounded-md p-3.5 transition-colors cursor-pointer"
                    >
                      <p className="text-xs text-[#64748B] mb-1 truncate">{lead.category}</p>
                      <p className="text-sm font-medium text-[#0F172A] leading-snug line-clamp-2 mb-2">
                        {lead.title}
                      </p>
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-[#F1F5F9]">
                        <span
                          className={`font-mono font-semibold tabular-nums ${qualificationColorClass(lead.aiQualification)}`}
                        >
                          {lead.relevanceScore}/100
                        </span>
                        <span className="font-mono text-[#475569] tabular-nums">
                          {formatInr(lead.estimatedValueInr)}
                        </span>
                      </div>
                    </button>
                  ))}
                  {colLeads.length === 0 && (
                    <p className="text-xs text-[#94A3B8] text-center py-8">No leads</p>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Manual Add Lead Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddModal(false);
          }}
        >
          <div className="bg-white border border-[#E4E7EC] rounded-md w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Add Lead Manually
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="p-6 space-y-4">
              {formError && (
                <div className="px-3 py-2 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Project or requirement title *
                </label>
                <input
                  required
                  type="text"
                  value={newLead.title}
                  onChange={(e) => setNewLead((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g., Curtain wall & sliding windows for Sindhu Bhavan commercial tower"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Company / Developer
                  </label>
                  <input
                    type="text"
                    value={newLead.companyOrProject}
                    onChange={(e) =>
                      setNewLead((p) => ({ ...p, companyOrProject: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Category</label>
                  <select
                    value={newLead.category}
                    onChange={(e) => setNewLead((p) => ({ ...p, category: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option>Aluminium Windows</option>
                    <option>Curtain Wall</option>
                    <option>Toughened Glass</option>
                    <option>Facade Glazing</option>
                    <option>Glass Partitions</option>
                    <option>Skylights &amp; Canopies</option>
                    <option>Glass Railings</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">City</label>
                  <input
                    type="text"
                    value={newLead.city}
                    onChange={(e) => setNewLead((p) => ({ ...p, city: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Locality / Area
                  </label>
                  <input
                    type="text"
                    value={newLead.location}
                    onChange={(e) => setNewLead((p) => ({ ...p, location: e.target.value }))}
                    placeholder="e.g., SG Highway"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Estimated Value (INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newLead.estimatedValueInr}
                    onChange={(e) =>
                      setNewLead((p) => ({ ...p, estimatedValueInr: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Stage</label>
                  <select
                    value={newLead.stage}
                    onChange={(e) =>
                      setNewLead((p) => ({ ...p, stage: e.target.value as LeadStage }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                  >
                    {BOARD_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Requirement Summary
                </label>
                <textarea
                  rows={3}
                  value={newLead.requirementSummary}
                  onChange={(e) =>
                    setNewLead((p) => ({ ...p, requirementSummary: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Contact</label>
                  <input
                    type="text"
                    value={newLead.contactName}
                    onChange={(e) => setNewLead((p) => ({ ...p, contactName: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Phone</label>
                  <input
                    type="text"
                    value={newLead.contactPhone}
                    onChange={(e) => setNewLead((p) => ({ ...p, contactPhone: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Email</label>
                  <input
                    type="email"
                    value={newLead.contactEmail}
                    onChange={(e) => setNewLead((p) => ({ ...p, contactEmail: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Source URL (optional)
                </label>
                <input
                  type="url"
                  value={newLead.sourceUrl}
                  onChange={(e) => setNewLead((p) => ({ ...p, sourceUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E7EC]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium rounded-md cursor-pointer disabled:opacity-60"
                >
                  {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Lead</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
