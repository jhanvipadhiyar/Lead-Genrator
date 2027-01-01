import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createActivityForLead,
  createArchitectForUser,
  createAutomationForUser,
  createLeadForUser,
  createSearchRunForUser,
  deleteArchitectForUser,
  deleteAutomationForUser,
  deleteLeadForUser,
  getAutomationByIdForUser,
  getDashboardSummaryForUser,
  getOrCreateUser,
  incrementSearchRunSavedCount,
  listActivitiesForLead,
  listArchitectsForUser,
  listAutomationsForUser,
  listLeadsForUser,
  listSearchRunsForUser,
  updateArchitectForUser,
  updateAutomationForUser,
  updateLeadForUser,
} from './src/db/repository.ts';
import {
  discoverArchitectsFromWeb,
  discoverLeadsFromWeb,
  draftArchitectOutreach,
  extractLeadFromUrl,
  qualifyLeadWithAi,
} from './src/lib/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

function isValidId(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function nextRunDateForCadence(cadence: string): Date | null {
  const now = new Date();
  if (cadence === 'daily') {
    return new Date(now.getTime() + 24 * 60 * 60 * 1000);
  }
  if (cadence === 'weekly') {
    return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  }
  return null;
}

function normalizeUrlForCompare(raw: string): string {
  return raw.trim().toLowerCase().replace(/\/+$/, '');
}

async function resolveAppUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const displayName =
    typeof req.user!.name === 'string' ? req.user!.name : '';
  const photoUrl =
    typeof req.user!.picture === 'string' ? req.user!.picture : '';
  return getOrCreateUser(uid, email, displayName, photoUrl);
}

// ---------- Validation schemas ----------

const leadCreateSchema = z.object({
  title: z.string().trim().min(1).max(300),
  companyOrProject: z.string().trim().max(250).optional().default(''),
  location: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().max(120).optional().default('Ahmedabad'),
  category: z.string().trim().max(120).optional().default('Aluminium Windows'),
  requirementSummary: z.string().trim().max(3000).optional().default(''),
  estimatedScale: z.string().trim().max(200).optional().default(''),
  estimatedValueInr: z.number().int().min(0).max(10000000000).optional().default(0),
  contactName: z.string().trim().max(200).optional().default(''),
  contactPhone: z.string().trim().max(80).optional().default(''),
  contactEmail: z.string().trim().max(200).optional().default(''),
  sourceUrl: z.string().trim().max(1000).optional().default(''),
  sourceTitle: z.string().trim().max(300).optional().default(''),
  sourceType: z.string().trim().max(80).optional().default('Manual'),
  relevanceScore: z.number().int().min(0).max(100).optional().default(50),
  scoreRationale: z.string().trim().max(1000).optional().default(''),
  aiQualification: z.enum(['High', 'Medium', 'Low']).optional().default('Medium'),
  stage: z
    .enum(['New', 'Qualified', 'Contacted', 'Proposal', 'Won', 'Archived'])
    .optional()
    .default('New'),
  nextFollowUpDate: z.string().trim().max(40).optional().default(''),
  notes: z.string().trim().max(4000).optional().default(''),
  discoveredFromRunId: z.number().int().positive().nullable().optional().default(null),
});

const leadUpdateSchema = leadCreateSchema.partial();

const architectCreateSchema = z.object({
  firmName: z.string().trim().min(1).max(250),
  principalName: z.string().trim().max(200).optional().default(''),
  specialty: z.string().trim().max(150).optional().default('Architecture'),
  city: z.string().trim().max(120).optional().default('Ahmedabad'),
  area: z.string().trim().max(150).optional().default(''),
  website: z.string().trim().max(1000).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  phone: z.string().trim().max(80).optional().default(''),
  portfolioSummary: z.string().trim().max(2500).optional().default(''),
  notableProjects: z.string().trim().max(1500).optional().default(''),
  partnershipTier: z
    .enum(['Target', 'Reached Out', 'Active Partner', 'Dormant'])
    .optional()
    .default('Target'),
  fitScore: z.number().int().min(0).max(100).optional().default(60),
  sourceUrl: z.string().trim().max(1000).optional().default(''),
  notes: z.string().trim().max(4000).optional().default(''),
});

const architectUpdateSchema = architectCreateSchema.partial();

const discoverLeadsSchema = z.object({
  query: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(100).default('Ahmedabad'),
  categories: z.array(z.string().trim().max(80)).max(12).optional().default([]),
});

const analyzeUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .url()
    .refine((u) => /^https?:\/\//i.test(u), 'URL must start with http:// or https://'),
  city: z.string().trim().max(100).optional().default('Ahmedabad'),
});

const discoverArchitectsSchema = z.object({
  query: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(100).default('Ahmedabad'),
  specialty: z.string().trim().max(120).optional().default('Architecture & Interior Design'),
});

const automationCreateSchema = z.object({
  name: z.string().trim().min(2).max(180),
  query: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(100).default('Ahmedabad'),
  targetType: z.enum(['leads', 'architects']).default('leads'),
  categories: z.string().trim().max(500).optional().default(''),
  cadence: z.enum(['daily', 'weekly', 'manual']).default('weekly'),
  isActive: z.boolean().optional().default(true),
});

const automationUpdateSchema = automationCreateSchema.partial();

// ---------- API Routes ----------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveAppUser(req);
    const summary = await getDashboardSummaryForUser(user.id);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        photoUrl: user.photoUrl,
      },
      summary,
    });
  } catch (error) {
    console.error('GET /api/dashboard error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

// Leads CRM CRUD
app.get('/api/leads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveAppUser(req);
    const rows = await listLeadsForUser(user.id);
    res.json({ leads: rows });
  } catch (error) {
    console.error('GET /api/leads error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/leads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = leadCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lead payload', details: parsed.error.flatten() });
      return;
    }
    const user = await resolveAppUser(req);
    const created = await createLeadForUser(user.id, parsed.data);
    if (parsed.data.discoveredFromRunId) {
      await incrementSearchRunSavedCount(user.id, parsed.data.discoveredFromRunId);
    }
    res.status(201).json({ lead: created });
  } catch (error) {
    console.error('POST /api/leads error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.patch('/api/leads/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const leadId = isValidId(req.params['id'] ?? '');
    if (!leadId) {
      res.status(400).json({ error: 'Invalid lead ID' });
      return;
    }
    const parsed = leadUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload' });
      return;
    }
    const user = await resolveAppUser(req);
    const updated = await updateLeadForUser(user.id, leadId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Lead not found' });
      return;
    }
    res.json({ lead: updated });
  } catch (error) {
    console.error('PATCH /api/leads/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.delete('/api/leads/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const leadId = isValidId(req.params['id'] ?? '');
    if (!leadId) {
      res.status(400).json({ error: 'Invalid lead ID' });
      return;
    }
    const user = await resolveAppUser(req);
    const deleted = await deleteLeadForUser(user.id, leadId);
    if (!deleted) {
      res.status(404).json({ error: 'Lead not found' });
      return;
    }
    res.json({ deleted: true, id: leadId });
  } catch (error) {
    console.error('DELETE /api/leads/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.get('/api/leads/:id/activities', requireAuth, async (req: AuthRequest, res) => {
  try {
    const leadId = isValidId(req.params['id'] ?? '');
    if (!leadId) {
      res.status(400).json({ error: 'Invalid lead ID' });
      return;
    }
    const user = await resolveAppUser(req);
    const rows = await listActivitiesForLead(user.id, leadId);
    res.json({ activities: rows });
  } catch (error) {
    console.error('GET /api/leads/:id/activities error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/leads/:id/activities', requireAuth, async (req: AuthRequest, res) => {
  try {
    const leadId = isValidId(req.params['id'] ?? '');
    if (!leadId) {
      res.status(400).json({ error: 'Invalid lead ID' });
      return;
    }
    const bodySchema = z.object({
      type: z.enum(['note', 'call', 'email', 'meeting']).default('note'),
      content: z.string().trim().min(1).max(2000),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid activity note' });
      return;
    }
    const user = await resolveAppUser(req);
    const created = await createActivityForLead(
      user.id,
      leadId,
      parsed.data.type,
      parsed.data.content,
    );
    if (!created) {
      res.status(404).json({ error: 'Lead not found' });
      return;
    }
    res.status(201).json({ activity: created });
  } catch (error) {
    console.error('POST /api/leads/:id/activities error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/leads/:id/qualify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const leadId = isValidId(req.params['id'] ?? '');
    if (!leadId) {
      res.status(400).json({ error: 'Invalid lead ID' });
      return;
    }
    const user = await resolveAppUser(req);
    const allLeads = await listLeadsForUser(user.id);
    const target = allLeads.find((l) => l.id === leadId);
    if (!target) {
      res.status(404).json({ error: 'Lead not found' });
      return;
    }

    const aiResult = await qualifyLeadWithAi({
      title: target.title,
      companyOrProject: target.companyOrProject,
      city: target.city,
      category: target.category,
      requirementSummary: target.requirementSummary,
      estimatedScale: target.estimatedScale,
    });

    const updated = await updateLeadForUser(user.id, leadId, {
      relevanceScore: aiResult.relevanceScore,
      aiQualification: aiResult.aiQualification,
      scoreRationale: aiResult.scoreRationale,
      estimatedValueInr:
        target.estimatedValueInr > 0 ? target.estimatedValueInr : aiResult.estimatedValueInr,
    });

    res.json({
      lead: updated,
      outreachDraft: aiResult.outreachDraft,
    });
  } catch (error) {
    console.error('POST /api/leads/:id/qualify error:', error);
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : 'AI qualification failed. Please check your configuration.',
    });
  }
});

// Live Web Discovery & URL Context Analysis
app.post('/api/discover/leads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = discoverLeadsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid search query and city.' });
      return;
    }
    const user = await resolveAppUser(req);
    const [result, existingLeads] = await Promise.all([
      discoverLeadsFromWeb(parsed.data),
      listLeadsForUser(user.id),
    ]);

    const existingUrlSet = new Set(
      existingLeads
        .map((l) => normalizeUrlForCompare(l.sourceUrl))
        .filter((u) => u.length > 0),
    );
    const existingTitleSet = new Set(
      existingLeads.map((l) => l.title.trim().toLowerCase()),
    );

    const run = await createSearchRunForUser(user.id, {
      query: parsed.data.query,
      city: parsed.data.city,
      targetType: 'leads',
      categories: parsed.data.categories.join(', '),
      resultsFound: result.candidates.length,
      savedCount: 0,
      summary: result.summary,
      sourcesJson: JSON.stringify(result.sources),
      status: 'completed',
    });

    const candidates = result.candidates.map((c) => ({
      ...c,
      alreadySaved:
        (c.sourceUrl ? existingUrlSet.has(normalizeUrlForCompare(c.sourceUrl)) : false) ||
        existingTitleSet.has(c.title.trim().toLowerCase()),
    }));

    res.json({
      run,
      summary: result.summary,
      sources: result.sources,
      candidates,
    });
  } catch (error) {
    console.error('POST /api/discover/leads error:', error);
    res.status(502).json({
      error:
        error instanceof Error
          ? error.message
          : 'Live web discovery failed. Please try again.',
    });
  }
});

app.post('/api/discover/url', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = analyzeUrlSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid public http(s) URL.' });
      return;
    }
    const user = await resolveAppUser(req);
    const result = await extractLeadFromUrl(parsed.data.url, parsed.data.city);

    const run = await createSearchRunForUser(user.id, {
      query: `URL Analysis: ${parsed.data.url}`,
      city: parsed.data.city,
      targetType: 'leads',
      categories: 'URL Context',
      resultsFound: result.candidate ? 1 : 0,
      savedCount: 0,
      summary: result.summary,
      sourcesJson: JSON.stringify(result.sources),
      status: 'completed',
    });

    res.json({
      run,
      summary: result.summary,
      sources: result.sources,
      candidates: result.candidate ? [result.candidate] : [],
    });
  } catch (error) {
    console.error('POST /api/discover/url error:', error);
    res.status(502).json({
      error:
        error instanceof Error
          ? error.message
          : 'Could not extract content from that URL.',
    });
  }
});

app.post('/api/discover/architects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = discoverArchitectsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid search query and city.' });
      return;
    }
    const user = await resolveAppUser(req);
    const [result, existingFirms] = await Promise.all([
      discoverArchitectsFromWeb(parsed.data),
      listArchitectsForUser(user.id),
    ]);

    const existingNames = new Set(
      existingFirms.map((f) => f.firmName.trim().toLowerCase()),
    );

    const run = await createSearchRunForUser(user.id, {
      query: parsed.data.query,
      city: parsed.data.city,
      targetType: 'architects',
      categories: parsed.data.specialty,
      resultsFound: result.candidates.length,
      savedCount: 0,
      summary: result.summary,
      sourcesJson: JSON.stringify(result.sources),
      status: 'completed',
    });

    const candidates = result.candidates.map((c) => ({
      ...c,
      alreadySaved: existingNames.has(c.firmName.trim().toLowerCase()),
    }));

    res.json({
      run,
      summary: result.summary,
      sources: result.sources,
      candidates,
    });
  } catch (error) {
    console.error('POST /api/discover/architects error:', error);
    res.status(502).json({
      error:
        error instanceof Error
          ? error.message
          : 'Architect network discovery failed. Please try again.',
    });
  }
});

app.get('/api/search-runs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveAppUser(req);
    const runs = await listSearchRunsForUser(user.id);
    res.json({ runs });
  } catch (error) {
    console.error('GET /api/search-runs error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

// Architects & Interior Designers CRUD
app.get('/api/architects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveAppUser(req);
    const rows = await listArchitectsForUser(user.id);
    res.json({ architects: rows });
  } catch (error) {
    console.error('GET /api/architects error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/architects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = architectCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid firm payload' });
      return;
    }
    const user = await resolveAppUser(req);
    const created = await createArchitectForUser(user.id, parsed.data);
    res.status(201).json({ architect: created });
  } catch (error) {
    console.error('POST /api/architects error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.patch('/api/architects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = isValidId(req.params['id'] ?? '');
    if (!id) {
      res.status(400).json({ error: 'Invalid firm ID' });
      return;
    }
    const parsed = architectUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload' });
      return;
    }
    const user = await resolveAppUser(req);
    const updated = await updateArchitectForUser(user.id, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Firm not found' });
      return;
    }
    res.json({ architect: updated });
  } catch (error) {
    console.error('PATCH /api/architects/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.delete('/api/architects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = isValidId(req.params['id'] ?? '');
    if (!id) {
      res.status(400).json({ error: 'Invalid firm ID' });
      return;
    }
    const user = await resolveAppUser(req);
    const deleted = await deleteArchitectForUser(user.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Firm not found' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (error) {
    console.error('DELETE /api/architects/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/architects/:id/outreach', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = isValidId(req.params['id'] ?? '');
    if (!id) {
      res.status(400).json({ error: 'Invalid firm ID' });
      return;
    }
    const user = await resolveAppUser(req);
    const allFirms = await listArchitectsForUser(user.id);
    const firm = allFirms.find((f) => f.id === id);
    if (!firm) {
      res.status(404).json({ error: 'Firm not found' });
      return;
    }
    const draft = await draftArchitectOutreach({
      firmName: firm.firmName,
      principalName: firm.principalName,
      specialty: firm.specialty,
      city: firm.city,
      portfolioSummary: firm.portfolioSummary,
      notableProjects: firm.notableProjects,
    });
    res.json(draft);
  } catch (error) {
    console.error('POST /api/architects/:id/outreach error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Failed to generate outreach draft.',
    });
  }
});

// Automations (Saved Recurring Searches)
app.get('/api/automations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveAppUser(req);
    const rows = await listAutomationsForUser(user.id);
    res.json({ automations: rows });
  } catch (error) {
    console.error('GET /api/automations error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/automations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = automationCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid automation payload' });
      return;
    }
    const user = await resolveAppUser(req);
    const created = await createAutomationForUser(user.id, {
      ...parsed.data,
      lastRunAt: null,
      nextRunAt: parsed.data.isActive ? nextRunDateForCadence(parsed.data.cadence) : null,
    });
    res.status(201).json({ automation: created });
  } catch (error) {
    console.error('POST /api/automations error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.patch('/api/automations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = isValidId(req.params['id'] ?? '');
    if (!id) {
      res.status(400).json({ error: 'Invalid automation ID' });
      return;
    }
    const parsed = automationUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid automation update payload' });
      return;
    }
    const user = await resolveAppUser(req);
    const updated = await updateAutomationForUser(user.id, id, {
      ...parsed.data,
      ...(parsed.data.cadence !== undefined
        ? { nextRunAt: nextRunDateForCadence(parsed.data.cadence) }
        : {}),
    });
    if (!updated) {
      res.status(404).json({ error: 'Automation not found' });
      return;
    }
    res.json({ automation: updated });
  } catch (error) {
    console.error('PATCH /api/automations/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.delete('/api/automations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = isValidId(req.params['id'] ?? '');
    if (!id) {
      res.status(400).json({ error: 'Invalid automation ID' });
      return;
    }
    const user = await resolveAppUser(req);
    const deleted = await deleteAutomationForUser(user.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Automation not found' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (error) {
    console.error('DELETE /api/automations/:id error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/automations/:id/run', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = isValidId(req.params['id'] ?? '');
    if (!id) {
      res.status(400).json({ error: 'Invalid automation ID' });
      return;
    }
    const user = await resolveAppUser(req);
    const auto = await getAutomationByIdForUser(user.id, id);
    if (!auto) {
      res.status(404).json({ error: 'Automation not found' });
      return;
    }

    const categories = auto.categories
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (auto.targetType === 'architects') {
      const result = await discoverArchitectsFromWeb({
        query: auto.query,
        city: auto.city,
        specialty: auto.categories || 'Architecture & Interior Design',
      });
      const existing = await listArchitectsForUser(user.id);
      const existingNames = new Set(existing.map((f) => f.firmName.trim().toLowerCase()));
      let savedCount = 0;
      for (const c of result.candidates) {
        if (c.fitScore >= 65 && !existingNames.has(c.firmName.trim().toLowerCase())) {
          await createArchitectForUser(user.id, {
            ...c,
            partnershipTier: 'Target',
            notes: `Discovered automatically by "${auto.name}".`,
          });
          savedCount += 1;
        }
      }
      const run = await createSearchRunForUser(user.id, {
        query: auto.query,
        city: auto.city,
        targetType: 'architects',
        categories: auto.categories,
        resultsFound: result.candidates.length,
        savedCount,
        summary: result.summary,
        sourcesJson: JSON.stringify(result.sources),
        status: 'completed',
      });
      const updated = await updateAutomationForUser(user.id, id, {
        lastRunAt: new Date(),
        nextRunAt: auto.isActive ? nextRunDateForCadence(auto.cadence) : null,
      });
      res.json({
        automation: updated,
        run,
        summary: result.summary,
        foundCount: result.candidates.length,
        savedCount,
      });
      return;
    }

    const result = await discoverLeadsFromWeb({
      query: auto.query,
      city: auto.city,
      categories,
    });
    const existing = await listLeadsForUser(user.id);
    const existingUrls = new Set(
      existing.map((l) => normalizeUrlForCompare(l.sourceUrl)).filter(Boolean),
    );
    const existingTitles = new Set(existing.map((l) => l.title.trim().toLowerCase()));

    const run = await createSearchRunForUser(user.id, {
      query: auto.query,
      city: auto.city,
      targetType: 'leads',
      categories: auto.categories,
      resultsFound: result.candidates.length,
      savedCount: 0,
      summary: result.summary,
      sourcesJson: JSON.stringify(result.sources),
      status: 'completed',
    });

    let savedCount = 0;
    for (const c of result.candidates) {
      const dupUrl = c.sourceUrl ? existingUrls.has(normalizeUrlForCompare(c.sourceUrl)) : false;
      const dupTitle = existingTitles.has(c.title.trim().toLowerCase());
      if (c.relevanceScore >= 60 && !dupUrl && !dupTitle) {
        await createLeadForUser(user.id, {
          ...c,
          stage: c.aiQualification === 'High' ? 'Qualified' : 'New',
          nextFollowUpDate: '',
          notes: `Discovered automatically by "${auto.name}".`,
          discoveredFromRunId: run.id,
        });
        savedCount += 1;
        await incrementSearchRunSavedCount(user.id, run.id);
      }
    }

    const updated = await updateAutomationForUser(user.id, id, {
      lastRunAt: new Date(),
      nextRunAt: auto.isActive ? nextRunDateForCadence(auto.cadence) : null,
    });

    res.json({
      automation: updated,
      run,
      summary: result.summary,
      foundCount: result.candidates.length,
      savedCount,
    });
  } catch (error) {
    console.error('POST /api/automations/:id/run error:', error);
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Automation run failed.',
    });
  }
});

// ---------- Vite Dev / Static Production Serving ----------

const isProd = process.env['NODE_ENV'] === 'production';

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Fenestra server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
