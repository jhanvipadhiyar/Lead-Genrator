import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  Search,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatInr,
  formatShortDate,
  getDomain,
  qualificationColorClass,
} from '../lib/format.ts';
import type { CandidateLead, GroundedSource, SearchRun } from '../types/app.ts';

const CATEGORIES = [
  'Aluminium Windows',
  'Curtain Wall',
  'Toughened Glass',
  'Facade Glazing',
  'Glass Partitions',
  'Skylights & Canopies',
  'Glass Railings',
  'Public Tenders',
];

const QUICK_PRESETS = [
  {
    label: 'Ahmedabad Tenders & Commercial',
    query:
      'Aluminium windows, curtain wall facade, and architectural glass requirements or tenders',
    city: 'Ahmedabad',
  },
  {
    label: 'SG Highway IT & Offices',
    query:
      'Upcoming commercial office buildings IT parks curtain wall and glass facade projects',
    city: 'Ahmedabad',
  },
  {
    label: 'GIFT City Projects',
    query:
      'High-rise commercial towers facade glazing aluminium fenestration projects under construction',
    city: 'Gandhinagar',
  },
  {
    label: 'Surat Hospitals & Hotels',
    query:
      'New hospital hotel and commercial complex construction requiring aluminium glass work',
    city: 'Surat',
  },
];

interface DiscoveryViewProps {
  initialPrefill?: { query: string; city: string } | null;
  onConsumePrefill?: () => void;
  runs: SearchRun[];
  onDataChanged: () => void;
}

export function DiscoveryView({
  initialPrefill,
  onConsumePrefill,
  runs,
  onDataChanged,
}: DiscoveryViewProps) {
  const [mode, setMode] = useState<'search' | 'url'>('search');
  const [query, setQuery] = useState(
    'Aluminium windows, curtain wall facade, and architectural glass requirements or tenders',
  );
  const [city, setCity] = useState('Ahmedabad');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'Aluminium Windows',
    'Curtain Wall',
    'Toughened Glass',
    'Public Tenders',
  ]);
  const [urlInput, setUrlInput] = useState('');
  const [running, setRunning] = useState(false);
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string>('');
  const [sources, setSources] = useState<GroundedSource[]>([]);
  const [candidates, setCandidates] = useState<CandidateLead[]>([]);
  const [activeRunId, setActiveRunId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (initialPrefill) {
      setMode('search');
      setQuery(initialPrefill.query);
      setCity(initialPrefill.city);
      onConsumePrefill?.();
    }
  }, [initialPrefill, onConsumePrefill]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat],
    );
  };

  const runDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRunning(true);
    setSummary('');
    setSources([]);
    setCandidates([]);
    setActiveRunId(null);

    try {
      const endpoint = mode === 'search' ? '/api/discover/leads' : '/api/discover/url';
      const payload =
        mode === 'search'
          ? { query: query.trim(), city: city.trim(), categories: selectedCategories }
          : { url: urlInput.trim(), city: city.trim() || 'Ahmedabad' };

      const res = await authFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        error?: string;
        run?: SearchRun;
        summary?: string;
        sources?: GroundedSource[];
        candidates?: CandidateLead[];
      };
      if (!res.ok) {
        throw new Error(json.error || 'Discovery request failed.');
      }

      setActiveRunId(json.run?.id ?? null);
      setSummary(json.summary ?? '');
      setSources(json.sources ?? []);
      setCandidates(json.candidates ?? []);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discovery failed.');
    } finally {
      setRunning(false);
    }
  };

  const saveCandidate = async (candidate: CandidateLead, index: number) => {
    if (candidate.alreadySaved) return;
    setSavingIdx(index);
    setError(null);
    try {
      const res = await authFetch('/api/leads', {
        method: 'POST',
        body: JSON.stringify({
          title: candidate.title,
          companyOrProject: candidate.companyOrProject,
          location: candidate.location,
          city: candidate.city || city,
          category: candidate.category,
          requirementSummary: candidate.requirementSummary,
          estimatedScale: candidate.estimatedScale,
          estimatedValueInr: candidate.estimatedValueInr,
          contactName: candidate.contactName,
          contactPhone: candidate.contactPhone,
          contactEmail: candidate.contactEmail,
          sourceUrl: candidate.sourceUrl,
          sourceTitle: candidate.sourceTitle,
          sourceType: candidate.sourceType,
          relevanceScore: candidate.relevanceScore,
          scoreRationale: candidate.scoreRationale,
          aiQualification: candidate.aiQualification,
          stage: candidate.aiQualification === 'High' ? 'Qualified' : 'New',
          discoveredFromRunId: activeRunId,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not save lead.');

      setCandidates((prev) =>
        prev.map((c, idx) => (idx === index ? { ...c, alreadySaved: true } : c)),
      );
      showToast(`Saved "${candidate.title}" to CRM.`);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lead.');
    } finally {
      setSavingIdx(null);
    }
  };

  const saveAllQualified = async () => {
    const eligible = candidates
      .map((c, index) => ({ c, index }))
      .filter(({ c }) => !c.alreadySaved && c.relevanceScore >= 65);
    if (eligible.length === 0) return;

    setSavingBatch(true);
    setError(null);
    let saved = 0;
    try {
      for (const { c, index } of eligible) {
        const res = await authFetch('/api/leads', {
          method: 'POST',
          body: JSON.stringify({
            title: c.title,
            companyOrProject: c.companyOrProject,
            location: c.location,
            city: c.city || city,
            category: c.category,
            requirementSummary: c.requirementSummary,
            estimatedScale: c.estimatedScale,
            estimatedValueInr: c.estimatedValueInr,
            contactName: c.contactName,
            contactPhone: c.contactPhone,
            contactEmail: c.contactEmail,
            sourceUrl: c.sourceUrl,
            sourceTitle: c.sourceTitle,
            sourceType: c.sourceType,
            relevanceScore: c.relevanceScore,
            scoreRationale: c.scoreRationale,
            aiQualification: c.aiQualification,
            stage: c.aiQualification === 'High' ? 'Qualified' : 'New',
            discoveredFromRunId: activeRunId,
          }),
        });
        if (res.ok) {
          saved += 1;
          setCandidates((prev) =>
            prev.map((item, idx) => (idx === index ? { ...item, alreadySaved: true } : item)),
          );
        }
      }
      if (saved > 0) {
        showToast(`Saved ${saved} qualified lead${saved === 1 ? '' : 's'} to CRM.`);
        onDataChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch save failed.');
    } finally {
      setSavingBatch(false);
    }
  };

  const unsavedQualifiedCount = candidates.filter(
    (c) => !c.alreadySaved && c.relevanceScore >= 65,
  ).length;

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

      {/* Search / URL Extraction Panel */}
      <section className="bg-white border border-[#E4E7EC] rounded-md p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E4E7EC] mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Live Web Discovery
            </h2>
            <p className="text-sm text-[#64748B] mt-0.5">
              Search public web listings, tenders, and project announcements—or analyze a specific public page URL.
            </p>
          </div>
          <div className="inline-flex items-center p-1 bg-[#F1F5F9] rounded-md self-start">
            <button
              type="button"
              onClick={() => setMode('search')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'search'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Web Search
            </button>
            <button
              type="button"
              onClick={() => setMode('url')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'url'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Analyze URL
            </button>
          </div>
        </div>

        <form onSubmit={runDiscovery} className="space-y-5">
          {mode === 'search' ? (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8">
                  <label
                    htmlFor="discovery-query"
                    className="block text-xs font-medium text-[#334155] mb-1.5"
                  >
                    Requirement query
                  </label>
                  <input
                    id="discovery-query"
                    type="text"
                    required
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="e.g., Aluminium windows, curtain wall tenders, glass facade projects"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8]"
                  />
                </div>
                <div className="lg:col-span-4">
                  <label
                    htmlFor="discovery-city"
                    className="block text-xs font-medium text-[#334155] mb-1.5"
                  >
                    Target city or region
                  </label>
                  <input
                    id="discovery-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Ahmedabad"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#334155] mb-2">Focus categories</p>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => {
                    const active = selectedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                            : 'bg-white border-[#E4E7EC] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  <span className="text-[#64748B]">Quick searches:</span>
                  {QUICK_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setQuery(preset.query);
                        setCity(preset.city);
                      }}
                      className="text-[#475569] hover:text-[#1D4ED8] underline underline-offset-2 cursor-pointer whitespace-nowrap"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={running || !query.trim() || !city.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {running ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Researching live web...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>Run Live Discovery</span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-7">
                <label
                  htmlFor="extract-url"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Public tender, project, or news URL
                </label>
                <input
                  id="extract-url"
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8]"
                />
              </div>
              <div className="lg:col-span-2">
                <label
                  htmlFor="extract-city"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  City hint
                </label>
                <input
                  id="extract-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ahmedabad"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#0F172A] focus:outline-none focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8]"
                />
              </div>
              <div className="lg:col-span-3">
                <button
                  type="submit"
                  disabled={running || !urlInput.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  {running ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Extracting...</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-4 h-4" />
                      <span>Extract &amp; Qualify</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </form>

        {error && (
          <div
            role="alert"
            className="mt-5 px-4 py-3 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
          >
            {error}
          </div>
        )}
      </section>

      {/* Running Progress Indicator */}
      {running && (
        <section className="bg-white border border-[#E4E7EC] rounded-md p-6">
          <div className="flex items-center gap-3 text-sm text-[#0F172A] font-medium">
            <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
            <span>
              {mode === 'search'
                ? `Searching public web sources for ${city}, verifying URLs, and scoring relevance...`
                : 'Fetching webpage context, extracting requirements, and scoring qualification fit...'}
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-2 pl-7">
            This usually takes 8 to 20 seconds because results are grounded against live web pages.
          </p>
        </section>
      )}

      {/* Results Section */}
      {!running && (summary || candidates.length > 0) && (
        <section className="space-y-4">
          <div className="bg-white border border-[#E4E7EC] rounded-md p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="text-xs font-medium text-[#64748B] mb-1">
                  Research summary · {candidates.length} opportunities · {sources.length} verified sources
                </p>
                <p className="text-sm leading-relaxed text-[#0F172A]">{summary}</p>
              </div>
              {unsavedQualifiedCount > 0 && (
                <button
                  type="button"
                  onClick={saveAllQualified}
                  disabled={savingBatch}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {savingBatch ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <BookmarkPlus className="w-3.5 h-3.5" />
                  )}
                  <span>Save All Qualified ({unsavedQualifiedCount})</span>
                </button>
              )}
            </div>

            {sources.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#E4E7EC]">
                <p className="text-xs font-medium text-[#64748B] mb-2">Grounded web sources</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#1D4ED8] hover:underline"
                    >
                      <Globe className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[260px]">
                        {src.title || getDomain(src.url)}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {candidates.length === 0 ? (
            <div className="bg-white border border-[#E4E7EC] rounded-md p-8 text-center">
              <p className="text-sm text-[#475569]">
                No structured opportunities matched your criteria. Try broadening the query or checking another locality.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-[#E4E7EC] rounded-md divide-y divide-[#E4E7EC]">
              {candidates.map((lead, index) => (
                <article
                  key={`${lead.title}-${index}`}
                  className="p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-6"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B]">
                      <span>{lead.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{lead.location ? `${lead.location}, ${lead.city}` : lead.city}</span>
                      <span aria-hidden="true">·</span>
                      <span>{lead.sourceType}</span>
                      {lead.estimatedScale && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{lead.estimatedScale}</span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display text-base font-semibold text-[#0F172A]">
                      {lead.title}
                    </h3>
                    {lead.companyOrProject && (
                      <p className="text-sm font-medium text-[#334155]">{lead.companyOrProject}</p>
                    )}

                    <p className="text-sm leading-relaxed text-[#475569] max-w-3xl">
                      {lead.requirementSummary}
                    </p>

                    {lead.scoreRationale && (
                      <p className="text-xs text-[#64748B] max-w-3xl">
                        <span className="font-medium text-[#334155]">Qualification rationale:</span>{' '}
                        {lead.scoreRationale}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[#475569]">
                      {lead.contactName && <span>Contact: {lead.contactName}</span>}
                      {lead.contactPhone && (
                        <span className="font-mono tabular-nums">{lead.contactPhone}</span>
                      )}
                      {lead.contactEmail && <span>{lead.contactEmail}</span>}
                      {lead.sourceUrl && (
                        <a
                          href={lead.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                        >
                          <span>{lead.sourceTitle || getDomain(lead.sourceUrl)}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 lg:w-44">
                    <div className="text-left lg:text-right">
                      <p className="font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                        {lead.relevanceScore}/100
                      </p>
                      <p
                        className={`text-xs font-medium ${qualificationColorClass(lead.aiQualification)}`}
                      >
                        {lead.aiQualification} Fit
                      </p>
                      {lead.estimatedValueInr > 0 && (
                        <p className="font-mono text-xs text-[#64748B] tabular-nums mt-0.5">
                          Est. {formatInr(lead.estimatedValueInr)}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={lead.alreadySaved || savingIdx === index}
                      onClick={() => saveCandidate(lead, index)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        lead.alreadySaved
                          ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] cursor-default'
                          : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white disabled:opacity-60'
                      }`}
                    >
                      {lead.alreadySaved ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Saved in CRM</span>
                        </>
                      ) : savingIdx === index ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          <span>Save to CRM</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Search History */}
      <section className="bg-white border border-[#E4E7EC] rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E7EC]">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Discovery History
          </h2>
        </div>
        {runs.filter((r) => r.targetType === 'leads').length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Your past web discovery runs and extracted source logs will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F8FAFC] text-left text-xs text-[#64748B]">
                  <th className="py-2.5 px-5 font-medium">Query</th>
                  <th className="py-2.5 px-3 font-medium">City</th>
                  <th className="py-2.5 px-3 font-medium text-right">Found</th>
                  <th className="py-2.5 px-3 font-medium text-right">Saved</th>
                  <th className="py-2.5 px-5 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {runs
                  .filter((r) => r.targetType === 'leads')
                  .slice(0, 10)
                  .map((run) => (
                    <tr key={run.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5">
                        <p className="font-medium text-[#0F172A] truncate max-w-[360px]">
                          {run.query}
                        </p>
                        {run.summary && (
                          <p className="text-xs text-[#64748B] truncate max-w-[360px]">
                            {run.summary}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#475569] whitespace-nowrap">{run.city}</td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                        {run.resultsFound}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                        {run.savedCount}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                        {formatShortDate(run.createdAt)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
