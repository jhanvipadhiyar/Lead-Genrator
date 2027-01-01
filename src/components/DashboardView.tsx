import { useState } from 'react';
import { ArrowRight, ExternalLink, Search } from 'lucide-react';
import {
  formatInr,
  formatShortDate,
  getDomain,
  qualificationColorClass,
  stageColorClass,
} from '../lib/format.ts';
import type { DashboardSummary, Lead } from '../types/app.ts';

const BANNER_IMG = '/src/assets/images/discovery_glass_banner_1798797109477.jpg';

const ORDERED_STAGES = ['New', 'Qualified', 'Contacted', 'Proposal', 'Won'] as const;

interface DashboardViewProps {
  summary: DashboardSummary | null;
  loading: boolean;
  onLaunchDiscovery: (prefill?: { query: string; city: string }) => void;
  onOpenLead: (lead: Lead) => void;
  onNavigate: (tab: 'discovery' | 'crm' | 'architects' | 'automations') => void;
}

export function DashboardView({
  summary,
  loading,
  onLaunchDiscovery,
  onOpenLead,
  onNavigate,
}: DashboardViewProps) {
  const [bannerError, setBannerError] = useState(false);

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 border border-[#E4E7EC] bg-white rounded-md divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="p-5 animate-pulse">
              <div className="h-3 w-20 bg-[#E4E7EC] rounded mb-3" />
              <div className="h-7 w-16 bg-[#E4E7EC] rounded" />
            </div>
          ))}
        </div>
        <div className="h-64 bg-white border border-[#E4E7EC] rounded-md animate-pulse" />
      </div>
    );
  }

  const data = summary ?? {
    totalLeads: 0,
    openLeads: 0,
    qualifiedLeads: 0,
    wonLeads: 0,
    pipelineValueInr: 0,
    totalArchitects: 0,
    activePartners: 0,
    totalSearchRuns: 0,
    activeAutomations: 0,
    stageCounts: {},
    recentLeads: [],
    upcomingFollowUps: [],
    recentRuns: [],
  };

  const maxStageCount = Math.max(
    1,
    ...ORDERED_STAGES.map((stage) => data.stageCounts[stage] ?? 0),
  );

  return (
    <div className="space-y-6">
      {/* Primary KPI Strip (single elevation, hairline dividers) */}
      <section className="grid grid-cols-2 lg:grid-cols-5 border border-[#E4E7EC] bg-white rounded-md divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-xs text-[#64748B] mb-1.5">Open Leads</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {data.openLeads}
          </p>
          <p className="text-xs text-[#64748B] mt-1 tabular-nums">
            {data.totalLeads} total saved
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B] mb-1.5">High-Fit Qualified</p>
          <p className="font-mono text-2xl font-semibold text-[#15803D] tabular-nums">
            {data.qualifiedLeads}
          </p>
          <p className="text-xs text-[#64748B] mt-1">Score 75 or above</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B] mb-1.5">Active Pipeline</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {data.pipelineValueInr > 0 ? formatInr(data.pipelineValueInr) : '₹0'}
          </p>
          <p className="text-xs text-[#64748B] mt-1 tabular-nums">
            {data.wonLeads} deals won
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#64748B] mb-1.5">Architect Network</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {data.totalArchitects}
          </p>
          <p className="text-xs text-[#64748B] mt-1 tabular-nums">
            {data.activePartners} active partners
          </p>
        </div>
        <div className="p-5 col-span-2 lg:col-span-1">
          <p className="text-xs text-[#64748B] mb-1.5">Saved Monitors</p>
          <p className="font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {data.activeAutomations}
          </p>
          <p className="text-xs text-[#64748B] mt-1 tabular-nums">
            {data.totalSearchRuns} recent runs
          </p>
        </div>
      </section>

      {/* Flagship Milestone Launch Banner (shown prominently when workspace is empty or new) */}
      {data.totalLeads === 0 ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch bg-white border border-[#E4E7EC] rounded-md overflow-hidden">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#1D4ED8] mb-2">
              Start with your first milestone
            </p>
            <h2
              className="font-display text-2xl font-semibold tracking-tight text-[#0F172A] mb-3"
              style={{ textWrap: 'balance' }}
            >
              Find live aluminium and glass requirements in Ahmedabad
            </h2>
            <p className="text-sm leading-relaxed text-[#475569] mb-6 max-w-xl">
              Run a real web search across public tenders, builder projects, and commercial
              announcements in Ahmedabad. Fenestra extracts structured scope details, attaches
              source URLs, scores relevance, and saves qualified leads directly into PostgreSQL.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onLaunchDiscovery({
                    query:
                      'Aluminium windows, curtain wall facade, and architectural glass requirements or tenders',
                    city: 'Ahmedabad',
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                <span>Search Ahmedabad Requirements</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('architects')}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#E4E7EC] hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Discover Architects</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 relative min-h-[220px] bg-[#E2E8F0]">
            {!bannerError ? (
              <img
                src={BANNER_IMG}
                alt="Slimline black aluminium sliding glass doors opening to a sunlit courtyard"
                referrerPolicy="no-referrer"
                onError={() => setBannerError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#CBD5E1] to-[#E2E8F0]" />
            )}
          </div>
        </section>
      ) : (
        /* Compact Action Bar when populated */
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 bg-white border border-[#E4E7EC] rounded-md">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Expand lead coverage across commercial projects and tenders
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Run a fresh live web scan or inspect a public tender URL directly.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('automations')}
              className="px-3.5 py-2 border border-[#E4E7EC] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Manage Monitors
            </button>
            <button
              type="button"
              onClick={() =>
                onLaunchDiscovery({
                  query:
                    'Aluminium windows, curtain wall facade, and architectural glass requirements or tenders',
                  city: 'Ahmedabad',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-medium text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Run Discovery</span>
            </button>
          </div>
        </section>
      )}

      {/* Middle 2-Column Split: Pipeline Stages + Priority Follow-Ups */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-md p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Pipeline Stage Breakdown
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('crm')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open CRM
            </button>
          </div>
          <div className="space-y-4">
            {ORDERED_STAGES.map((stage) => {
              const count = data.stageCounts[stage] ?? 0;
              const widthPct = Math.round((count / maxStageCount) * 100);
              return (
                <div key={stage} className="grid grid-cols-12 items-center gap-3">
                  <span className="col-span-3 text-sm text-[#334155] truncate">{stage}</span>
                  <div className="col-span-7 h-2.5 bg-[#F1F5F9] rounded-sm overflow-hidden">
                    <div
                      className={`h-full rounded-sm transition-all duration-300 ${
                        stage === 'Won'
                          ? 'bg-[#15803D]'
                          : stage === 'Proposal'
                            ? 'bg-[#1D4ED8]'
                            : stage === 'Qualified'
                              ? 'bg-[#0F766E]'
                              : stage === 'Contacted'
                                ? 'bg-[#D97706]'
                                : 'bg-[#64748B]'
                      }`}
                      style={{ width: `${count > 0 ? Math.max(4, widthPct) : 0}%` }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-mono text-sm font-medium text-[#0F172A] tabular-nums">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-md p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Upcoming Follow-Ups
            </h2>
            <span className="text-xs text-[#64748B] tabular-nums">
              {data.upcomingFollowUps.length} scheduled
            </span>
          </div>
          {data.upcomingFollowUps.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
              <p className="text-sm text-[#475569] mb-1">No follow-ups scheduled yet</p>
              <p className="text-xs text-[#64748B]">
                Assign a follow-up date on any CRM lead to track it here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC]">
              {data.upcomingFollowUps.map((lead) => (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => onOpenLead(lead)}
                  className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-[#F8FAFC] -mx-2 px-2 rounded transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{lead.title}</p>
                    <p className="text-xs text-[#64748B] truncate">
                      {lead.companyOrProject || lead.city} · {lead.stage}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#475569] whitespace-nowrap shrink-0 tabular-nums">
                    {formatShortDate(lead.nextFollowUpDate)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Bottom 2-Column Split: Recent Saved Leads + Recent Discovery Runs */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-[#E4E7EC] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Recently Saved Opportunities
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('crm')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer whitespace-nowrap"
            >
              View all
            </button>
          </div>
          {data.recentLeads.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-[#475569] mb-1">Your CRM pipeline is empty</p>
              <p className="text-xs text-[#64748B]">
                Run a discovery search or add a lead manually to start tracking opportunities.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E4E7EC] text-left text-xs font-medium text-[#64748B] bg-[#F8FAFC]">
                    <th className="py-2.5 px-5 font-medium">Project / Requirement</th>
                    <th className="py-2.5 px-3 font-medium">Location</th>
                    <th className="py-2.5 px-3 font-medium">Stage</th>
                    <th className="py-2.5 px-3 font-medium text-right">Fit</th>
                    <th className="py-2.5 px-5 font-medium text-right">Est. Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {data.recentLeads.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => onOpenLead(lead)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5">
                        <p className="font-medium text-[#0F172A] truncate max-w-[280px]">
                          {lead.title}
                        </p>
                        <p className="text-xs text-[#64748B] truncate max-w-[280px]">
                          {lead.category}
                          {lead.sourceUrl ? ` · ${getDomain(lead.sourceUrl)}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-[#475569] whitespace-nowrap">
                        {lead.city || lead.location || '—'}
                      </td>
                      <td
                        className={`py-3 px-3 text-xs font-medium whitespace-nowrap ${stageColorClass(lead.stage)}`}
                      >
                        {lead.stage}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${qualificationColorClass(lead.aiQualification)}`}
                      >
                        {lead.relevanceScore}/100
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatInr(lead.estimatedValueInr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E4E7EC] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E4E7EC] flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Recent Discovery Runs
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('discovery')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer whitespace-nowrap"
            >
              New search
            </button>
          </div>
          {data.recentRuns.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[#475569] mb-1">No searches run yet</p>
              <p className="text-xs text-[#64748B]">
                Each live web discovery run logs its findings and citations here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E7EC]">
              {data.recentRuns.map((run) => (
                <div key={run.id} className="px-6 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-[#0F172A] line-clamp-1">
                      {run.query}
                    </p>
                    <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] shrink-0 mt-0.5" />
                  </div>
                  <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                    {run.city} · {run.resultsFound} found · {run.savedCount} saved ·{' '}
                    {formatShortDate(run.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
