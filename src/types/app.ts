export type LeadStage = 'New' | 'Qualified' | 'Contacted' | 'Proposal' | 'Won' | 'Archived';
export type QualificationTier = 'High' | 'Medium' | 'Low';
export type PartnershipTier = 'Target' | 'Reached Out' | 'Active Partner' | 'Dormant';
export type AutomationCadence = 'daily' | 'weekly' | 'manual';

export interface GroundedSource {
  url: string;
  title?: string;
}

export interface Lead {
  id: number;
  userId: number;
  discoveredFromRunId: number | null;
  title: string;
  companyOrProject: string;
  location: string;
  city: string;
  category: string;
  requirementSummary: string;
  estimatedScale: string;
  estimatedValueInr: number;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceType: string;
  relevanceScore: number;
  scoreRationale: string;
  aiQualification: QualificationTier | string;
  stage: LeadStage | string;
  nextFollowUpDate: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LeadActivity {
  id: number;
  leadId: number;
  type: string;
  content: string;
  createdAt: string;
}

export interface Architect {
  id: number;
  userId: number;
  firmName: string;
  principalName: string;
  specialty: string;
  city: string;
  area: string;
  website: string;
  email: string;
  phone: string;
  portfolioSummary: string;
  notableProjects: string;
  partnershipTier: PartnershipTier | string;
  fitScore: number;
  sourceUrl: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SearchRun {
  id: number;
  query: string;
  city: string;
  targetType: 'leads' | 'architects' | string;
  categories: string;
  resultsFound: number;
  savedCount: number;
  summary: string;
  sourcesJson: string;
  status: string;
  createdAt: string;
}

export interface Automation {
  id: number;
  name: string;
  query: string;
  city: string;
  targetType: 'leads' | 'architects' | string;
  categories: string;
  cadence: AutomationCadence | string;
  isActive: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  createdAt: string;
}

export interface CandidateLead {
  title: string;
  companyOrProject: string;
  location: string;
  city: string;
  category: string;
  requirementSummary: string;
  estimatedScale: string;
  estimatedValueInr: number;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceType: string;
  relevanceScore: number;
  scoreRationale: string;
  aiQualification: QualificationTier;
  alreadySaved?: boolean;
}

export interface CandidateArchitect {
  firmName: string;
  principalName: string;
  specialty: string;
  city: string;
  area: string;
  website: string;
  email: string;
  phone: string;
  portfolioSummary: string;
  notableProjects: string;
  fitScore: number;
  sourceUrl: string;
  alreadySaved?: boolean;
}

export interface DashboardSummary {
  totalLeads: number;
  openLeads: number;
  qualifiedLeads: number;
  wonLeads: number;
  pipelineValueInr: number;
  totalArchitects: number;
  activePartners: number;
  totalSearchRuns: number;
  activeAutomations: number;
  stageCounts: Record<string, number>;
  recentLeads: Lead[];
  upcomingFollowUps: Lead[];
  recentRuns: SearchRun[];
}
