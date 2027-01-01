import { useState } from 'react';
import { Check, Loader2, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatShortDate } from '../lib/format.ts';
import type { Automation, AutomationCadence } from '../types/app.ts';

interface AutomationsViewProps {
  automations: Automation[];
  loading: boolean;
  onDataChanged: () => void;
}

export function AutomationsView({
  automations,
  loading,
  onDataChanged,
}: AutomationsViewProps) {
  const [name, setName] = useState('Ahmedabad Aluminium & Glass Tenders');
  const [query, setQuery] = useState(
    'Aluminium windows, curtain wall facade, and toughened glass tenders or commercial projects',
  );
  const [city, setCity] = useState('Ahmedabad');
  const [targetType, setTargetType] = useState<'leads' | 'architects'>('leads');
  const [cadence, setCadence] = useState<AutomationCadence>('weekly');
  const [categories, setCategories] = useState('Aluminium Windows, Curtain Wall, Public Tenders');
  const [creating, setCreating] = useState(false);
  const [runningId, setRunningId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setMessage(null);
    try {
      const res = await authFetch('/api/automations', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          query: query.trim(),
          city: city.trim() || 'Ahmedabad',
          targetType,
          cadence,
          categories: categories.trim(),
          isActive: true,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Could not create search monitor.');
      setMessage(`Saved recurring monitor "${name.trim()}".`);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (auto: Automation) => {
    const res = await authFetch(`/api/automations/${auto.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !auto.isActive }),
    });
    if (res.ok) onDataChanged();
  };

  const handleDelete = async (id: number) => {
    const res = await authFetch(`/api/automations/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setMessage('Monitor deleted.');
      onDataChanged();
    }
  };

  const handleRunNow = async (auto: Automation) => {
    setRunningId(auto.id);
    setError(null);
    setMessage(null);
    try {
      const res = await authFetch(`/api/automations/${auto.id}/run`, {
        method: 'POST',
      });
      const json = (await res.json()) as {
        error?: string;
        foundCount?: number;
        savedCount?: number;
      };
      if (!res.ok) throw new Error(json.error || 'Monitor run failed.');
      setMessage(
        `"${auto.name}" finished: ${json.foundCount ?? 0} found, ${json.savedCount ?? 0} high-fit records saved automatically.`,
      );
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Run failed.');
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="space-y-6">
      {message && (
        <div
          role="status"
          className="px-4 py-3 text-sm text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{message}</span>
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

      {/* Create Recurring Search Monitor */}
      <section className="bg-white border border-[#E4E7EC] rounded-md p-6">
        <h2 className="font-display text-lg font-semibold text-[#0F172A] mb-1">
          Create Saved Search Monitor
        </h2>
        <p className="text-sm text-[#64748B] mb-5">
          Save repeatable discovery queries so you can trigger fresh scans in one click and automatically save qualified results (score 60+ for leads, 65+ for architects) while skipping duplicates.
        </p>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#334155] mb-1">Monitor name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Target type</label>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as 'leads' | 'architects')}
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
              >
                <option value="leads">Project Leads</option>
                <option value="architects">Architects / Designers</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">Cadence</label>
              <select
                value={cadence}
                onChange={(e) => setCadence(e.target.value as AutomationCadence)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="manual">Manual only</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-6">
              <label className="block text-xs font-medium text-[#334155] mb-1">Search query</label>
              <input
                type="text"
                required
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#334155] mb-1">City</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#334155] mb-1">
                Categories / Specialty
              </label>
              <input
                type="text"
                value={categories}
                onChange={(e) => setCategories(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium rounded-md cursor-pointer disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>Save Monitor</span>
            </button>
          </div>
        </form>
      </section>

      {/* Active Monitors List */}
      <section className="bg-white border border-[#E4E7EC] rounded-md overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E7EC]">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Saved Monitors ({automations.length})
          </h2>
        </div>
        {loading && automations.length === 0 ? (
          <div className="h-32 animate-pulse" />
        ) : automations.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No recurring search monitors configured yet. Create your first Ahmedabad monitor above.
          </div>
        ) : (
          <div className="divide-y divide-[#E4E7EC]">
            {automations.map((auto) => (
              <div
                key={auto.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mb-1">
                    <span className="capitalize">
                      {auto.targetType === 'architects' ? 'Architects' : 'Project Leads'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{auto.city}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{auto.cadence}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-medium ${auto.isActive ? 'text-[#15803D]' : 'text-[#64748B]'}`}
                    >
                      {auto.isActive ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">{auto.name}</h3>
                  <p className="text-xs text-[#475569] mt-0.5 truncate max-w-2xl">{auto.query}</p>
                  <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums">
                    Last run: {auto.lastRunAt ? formatShortDate(auto.lastRunAt) : 'Never'}
                    {auto.nextRunAt ? ` · Next due: ${formatShortDate(auto.nextRunAt)}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={runningId !== null}
                    onClick={() => handleRunNow(auto)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
                  >
                    {runningId === auto.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{runningId === auto.id ? 'Running...' : 'Run Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(auto)}
                    aria-label={auto.isActive ? 'Pause monitor' : 'Resume monitor'}
                    className="inline-flex items-center gap-1 px-3 py-2 border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-medium text-[#334155] rounded-md cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>{auto.isActive ? 'Pause' : 'Resume'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(auto.id)}
                    aria-label="Delete monitor"
                    className="p-2 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
