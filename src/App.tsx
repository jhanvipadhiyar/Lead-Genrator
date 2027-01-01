import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Briefcase,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { DiscoveryView } from './components/DiscoveryView.tsx';
import { CrmView } from './components/CrmView.tsx';
import { ArchitectsView } from './components/ArchitectsView.tsx';
import { AutomationsView } from './components/AutomationsView.tsx';
import { LeadDetailDrawer } from './components/LeadDetailDrawer.tsx';
import type {
  Architect,
  Automation,
  DashboardSummary,
  Lead,
  SearchRun,
} from './types/app.ts';

type TabKey = 'dashboard' | 'discovery' | 'crm' | 'architects' | 'automations';

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'discovery', label: 'Lead Discovery', icon: Search },
  { key: 'crm', label: 'CRM Pipeline', icon: Briefcase },
  { key: 'architects', label: 'Architects', icon: Users },
  { key: 'automations', label: 'Monitors', icon: RefreshCw },
];

const TAB_TITLES: Record<TabKey, string> = {
  dashboard: 'Overview',
  discovery: 'Lead Discovery',
  crm: 'CRM Pipeline',
  architects: 'Architect & Interior Network',
  automations: 'Saved Search Monitors',
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [architects, setArchitects] = useState<Architect[]>([]);
  const [runs, setRuns] = useState<SearchRun[]>([]);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [discoveryPrefill, setDiscoveryPrefill] = useState<{
    query: string;
    city: string;
  } | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const refreshAllData = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [dashRes, leadsRes, archRes, runsRes, autoRes] = await Promise.all([
        authFetch('/api/dashboard'),
        authFetch('/api/leads'),
        authFetch('/api/architects'),
        authFetch('/api/search-runs'),
        authFetch('/api/automations'),
      ]);

      if (!dashRes.ok || !leadsRes.ok || !archRes.ok || !runsRes.ok || !autoRes.ok) {
        const errBody = (await dashRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Could not load workspace data.');
      }

      const [dashJson, leadsJson, archJson, runsJson, autoJson] = await Promise.all([
        dashRes.json() as Promise<{ summary: DashboardSummary }>,
        leadsRes.json() as Promise<{ leads: Lead[] }>,
        archRes.json() as Promise<{ architects: Architect[] }>,
        runsRes.json() as Promise<{ runs: SearchRun[] }>,
        autoRes.json() as Promise<{ automations: Automation[] }>,
      ]);

      setSummary(dashJson.summary);
      setLeads(leadsJson.leads);
      setArchitects(archJson.architects);
      setRuns(runsJson.runs);
      setAutomations(autoJson.automations);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Unable to connect to the workspace server.',
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      refreshAllData();
    } else {
      setSummary(null);
      setLeads([]);
      setArchitects([]);
      setRuns([]);
      setAutomations([]);
      setSelectedLead(null);
    }
  }, [user, refreshAllData]);

  const handleLaunchDiscovery = (prefill?: { query: string; city: string }) => {
    if (prefill) setDiscoveryPrefill(prefill);
    setActiveTab('discovery');
    setMobileNavOpen(false);
  };

  const handleLeadUpdated = (updated: Lead) => {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setSelectedLead((prev) => (prev?.id === updated.id ? updated : prev));
    refreshAllData();
  };

  const handleLeadCreated = (created: Lead) => {
    setLeads((prev) => [created, ...prev]);
    refreshAllData();
  };

  const handleLeadDeleted = (id: number) => {
    setLeads((prev) => prev.filter((l) => l.id !== id));
    setSelectedLead(null);
    refreshAllData();
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
        <div className="text-sm text-[#64748B]">Loading workspace...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex">
      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[240px] bg-white border-r border-[#E4E7EC] flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 shrink-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-[#E4E7EC] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-[#0F172A] flex items-center justify-center">
                <Layers className="w-3.5 h-3.5 text-white" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight text-[#0F172A]">
                Fenestra
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden p-1 text-[#64748B] hover:text-[#0F172A]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setActiveTab(key);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E4E7EC] space-y-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || user.email || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#E4E7EC] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#E2E8F0] flex items-center justify-center text-xs font-semibold text-[#334155] shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#0F172A] truncate">
                {user.displayName || 'Workspace Account'}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] border border-[#E4E7EC] rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-16 bg-white border-b border-[#E4E7EC] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] hidden sm:inline">Workspace</span>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-[#0F172A] truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              handleLaunchDiscovery({
                query:
                  'Aluminium windows, curtain wall facade, and architectural glass requirements or tenders',
                city: 'Ahmedabad',
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span>New Discovery</span>
          </button>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {dataError && (
            <div
              role="alert"
              className="mb-6 px-4 py-3 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md flex items-center justify-between gap-4"
            >
              <span>{dataError}</span>
              <button
                type="button"
                onClick={refreshAllData}
                className="text-xs font-medium underline cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              summary={summary}
              loading={loadingData}
              onLaunchDiscovery={handleLaunchDiscovery}
              onOpenLead={setSelectedLead}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'discovery' && (
            <DiscoveryView
              initialPrefill={discoveryPrefill}
              onConsumePrefill={() => setDiscoveryPrefill(null)}
              runs={runs}
              onDataChanged={refreshAllData}
            />
          )}

          {activeTab === 'crm' && (
            <CrmView
              leads={leads}
              loading={loadingData}
              onOpenLead={setSelectedLead}
              onLeadCreated={handleLeadCreated}
              onLeadUpdated={handleLeadUpdated}
              onNavigateDiscovery={() => handleLaunchDiscovery()}
            />
          )}

          {activeTab === 'architects' && (
            <ArchitectsView
              architects={architects}
              loading={loadingData}
              onDataChanged={refreshAllData}
            />
          )}

          {activeTab === 'automations' && (
            <AutomationsView
              automations={automations}
              loading={loadingData}
              onDataChanged={refreshAllData}
            />
          )}
        </main>
      </div>

      {/* Lead Detail Slide-Over Drawer */}
      <LeadDetailDrawer
        lead={selectedLead}
        onClose={() => setSelectedLead(null)}
        onLeadUpdated={handleLeadUpdated}
        onLeadDeleted={handleLeadDeleted}
      />
    </div>
  );
}
