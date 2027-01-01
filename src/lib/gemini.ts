import { GoogleGenAI } from '@google/genai';
import type {
  CandidateArchitect,
  CandidateLead,
  GroundedSource,
  QualificationTier,
} from '../types/app.ts';

function getGeminiClient() {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractGroundedSources(steps: unknown): GroundedSource[] {
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];
  if (!Array.isArray(steps)) return sources;

  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'model_output') {
      const content = (step as { content?: unknown }).content;
      if (!Array.isArray(content)) continue;
      for (const block of content) {
        if (block && typeof block === 'object' && (block as { type?: string }).type === 'text') {
          const annotations = (block as { annotations?: unknown }).annotations;
          if (!Array.isArray(annotations)) continue;
          for (const ann of annotations) {
            if (
              ann &&
              typeof ann === 'object' &&
              (ann as { type?: string }).type === 'url_citation' &&
              typeof (ann as { url?: unknown }).url === 'string'
            ) {
              const url = (ann as { url: string }).url.trim();
              const title =
                typeof (ann as { title?: unknown }).title === 'string'
                  ? (ann as { title: string }).title.trim()
                  : undefined;
              if (url && !seen.has(url) && /^https?:\/\//i.test(url)) {
                seen.add(url);
                sources.push({ url, title });
              }
            }
          }
        }
      }
    }
  }
  return sources;
}

function clampScore(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 50;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeTier(value: unknown, score: number): QualificationTier {
  if (value === 'High' || value === 'Medium' || value === 'Low') return value;
  if (score >= 75) return 'High';
  if (score >= 45) return 'Medium';
  return 'Low';
}

function sanitizeJsonString(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  try {
    return JSON.parse(sanitizeJsonString(raw, '')) as T;
  } catch {
    return fallback;
  }
}

export interface LeadDiscoveryInput {
  query: string;
  city: string;
  categories: string[];
}

export interface LeadDiscoveryOutput {
  summary: string;
  sources: GroundedSource[];
  candidates: CandidateLead[];
}

export async function discoverLeadsFromWeb(
  input: LeadDiscoveryInput,
): Promise<LeadDiscoveryOutput> {
  const ai = getGeminiClient();
  const categoryClause =
    input.categories.length > 0 ? input.categories.join(', ') : 'aluminium windows, curtain wall, architectural glass, facade glazing, toughened glass partitions';

  const searchPrompt = [
    `Search the live public web for real, current commercial or residential projects, public tenders, procurement notices, builder developments, renovation inquiries, or active B2B demand related to: ${input.query}.`,
    `Target city/region: ${input.city}.`,
    `Relevant product categories: ${categoryClause}.`,
    `Prioritize actual public tenders (GeM, eProcure, municipal/state tender portals, TenderDetail, TendersInfo), real estate/commercial projects under construction or announced (e.g., IT parks, hospitals, hotels, malls, luxury residences, corporate offices), trade inquiry pages, and news announcements.`,
    `Do NOT invent fictional companies, fake phone numbers, fake emails, or placeholder URLs. For every opportunity you find, report ONLY factual details grounded in search results, including exact project/company name, locality in ${input.city}, requirement details, scale/area if published, public contact details ONLY if published, source page title, and exact source URL.`,
    `Find up to 8 distinct, high-signal opportunities or tenders.`,
  ].join('\n');

  const research = await ai.interactions.create({
    model: 'gemini-helium',
    input: searchPrompt,
    system_instruction:
      'You are an architectural fenestration market researcher specializing in aluminium systems, facade engineering, and architectural glass demand in India. Only report verifiable public findings backed by live Google Search results.',
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const researchText = research.output_text?.trim() ?? '';
  const sources = extractGroundedSources(research.steps);

  if (!researchText) {
    return {
      summary: 'No matching public results were returned for this query.',
      sources,
      candidates: [],
    };
  }

  const allowedSourcesBlock = sources
    .map((s, idx) => `${idx + 1}. ${s.title ? `${s.title} — ` : ''}${s.url}`)
    .join('\n');

  const extraction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      `Convert the following grounded web research into structured, qualified lead records for an architectural aluminium & glass business targeting ${input.city}.`,
      `STRICT RULES:`,
      `- Only include opportunities explicitly supported by the research notes below.`,
      `- Do NOT fabricate phone numbers, emails, names, or URLs. Leave unknown contact fields as "".`,
      `- For sourceUrl, pick the best matching exact URL from the VERIFIED SOURCES list below when available; if no URL matches, use "".`,
      `- Score relevanceScore from 0 to 100 based on direct fit for aluminium/glass supply or fabrication, recency/active stage, commercial scale, and location match with ${input.city}.`,
      `- aiQualification: "High" (75-100), "Medium" (45-74), or "Low" (0-44).`,
      `- estimatedValueInr: conservative integer estimate in INR only if scale/scope allows a reasonable estimate (0 if unknown).`,
      `- Write a concise 2-sentence executive summary of the findings in summary.`,
      ``,
      `VERIFIED SOURCES:`,
      allowedSourcesBlock || '(none returned)',
      ``,
      `RESEARCH NOTES:`,
      researchText,
    ].join('\n'),
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          leads: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                companyOrProject: { type: 'string' },
                location: { type: 'string' },
                city: { type: 'string' },
                category: { type: 'string' },
                requirementSummary: { type: 'string' },
                estimatedScale: { type: 'string' },
                estimatedValueInr: { type: 'integer' },
                contactName: { type: 'string' },
                contactPhone: { type: 'string' },
                contactEmail: { type: 'string' },
                sourceUrl: { type: 'string' },
                sourceTitle: { type: 'string' },
                sourceType: { type: 'string' },
                relevanceScore: { type: 'integer' },
                scoreRationale: { type: 'string' },
                aiQualification: { type: 'string' },
              },
              required: [
                'title',
                'companyOrProject',
                'location',
                'city',
                'category',
                'requirementSummary',
                'estimatedScale',
                'estimatedValueInr',
                'contactName',
                'contactPhone',
                'contactEmail',
                'sourceUrl',
                'sourceTitle',
                'sourceType',
                'relevanceScore',
                'scoreRationale',
                'aiQualification',
              ],
            },
          },
        },
        required: ['summary', 'leads'],
      },
    },
    store: false,
  });

  const parsed = safeParseJson<{ summary?: string; leads?: Array<Record<string, unknown>> }>(
    extraction.output_text,
    { summary: '', leads: [] },
  );

  const validSourceSet = new Set(sources.map((s) => s.url));
  const candidates: CandidateLead[] = (parsed.leads ?? [])
    .filter((item) => typeof item.title === 'string' && item.title.trim().length > 0)
    .map((item) => {
      const score = clampScore(item.relevanceScore);
      const rawUrl = typeof item.sourceUrl === 'string' ? item.sourceUrl.trim() : '';
      const verifiedUrl =
        rawUrl && validSourceSet.has(rawUrl)
          ? rawUrl
          : /^https?:\/\//i.test(rawUrl) && validSourceSet.size === 0
            ? rawUrl
            : '';
      const matchedSource = sources.find((s) => s.url === verifiedUrl);
      return {
        title: String(item.title ?? '').trim(),
        companyOrProject: String(item.companyOrProject ?? '').trim(),
        location: String(item.location ?? '').trim(),
        city: String(item.city ?? input.city).trim() || input.city,
        category: String(item.category ?? 'Aluminium & Glass').trim() || 'Aluminium & Glass',
        requirementSummary: String(item.requirementSummary ?? '').trim(),
        estimatedScale: String(item.estimatedScale ?? '').trim(),
        estimatedValueInr: Math.max(0, Math.round(Number(item.estimatedValueInr) || 0)),
        contactName: String(item.contactName ?? '').trim(),
        contactPhone: String(item.contactPhone ?? '').trim(),
        contactEmail: String(item.contactEmail ?? '').trim(),
        sourceUrl: verifiedUrl,
        sourceTitle: String(item.sourceTitle ?? matchedSource?.title ?? '').trim(),
        sourceType: String(item.sourceType ?? 'Web Result').trim() || 'Web Result',
        relevanceScore: score,
        scoreRationale: String(item.scoreRationale ?? '').trim(),
        aiQualification: normalizeTier(item.aiQualification, score),
      };
    });

  return {
    summary:
      parsed.summary?.trim() ||
      `Discovered ${candidates.length} opportunities from ${sources.length} public web sources.`,
    sources,
    candidates,
  };
}

export async function extractLeadFromUrl(
  url: string,
  cityHint: string,
): Promise<{ candidate: CandidateLead | null; summary: string; sources: GroundedSource[] }> {
  const ai = getGeminiClient();
  const analysis = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      `Read and analyze this public webpage URL for architectural aluminium, fenestration, window, curtain wall, facade, or glass requirements: ${url}`,
      `Extract exact factual details published on the page: project/tender title, organization/company, locality/city (default hint: ${cityHint}), category, detailed scope/requirements, scale/area if mentioned, estimated INR value only if explicitly mentioned or clearly inferable from tender value (else 0), and published contact name/phone/email if present.`,
      `Do NOT fabricate any missing contacts or details. Assess relevanceScore (0-100) for an aluminium & glass contractor and explain why.`,
    ].join('\n'),
    system_instruction:
      'You extract factual commercial tender and project requirements from public webpages. Never invent contact details or facts not present in the source.',
    tools: [{ type: 'url_context' }],
    store: false,
  });

  const analysisText = analysis.output_text?.trim() ?? '';
  if (!analysisText) {
    return {
      candidate: null,
      summary: 'Unable to extract readable content from that URL.',
      sources: [{ url }],
    };
  }

  const structured = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      `Convert this webpage extraction into one structured lead JSON object. Use "" for any field not explicitly present.`,
      `Source URL: ${url}`,
      `Analysis:\n${analysisText}`,
    ].join('\n'),
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          isRelevant: { type: 'boolean' },
          title: { type: 'string' },
          companyOrProject: { type: 'string' },
          location: { type: 'string' },
          city: { type: 'string' },
          category: { type: 'string' },
          requirementSummary: { type: 'string' },
          estimatedScale: { type: 'string' },
          estimatedValueInr: { type: 'integer' },
          contactName: { type: 'string' },
          contactPhone: { type: 'string' },
          contactEmail: { type: 'string' },
          sourceTitle: { type: 'string' },
          sourceType: { type: 'string' },
          relevanceScore: { type: 'integer' },
          scoreRationale: { type: 'string' },
          aiQualification: { type: 'string' },
        },
        required: [
          'summary',
          'isRelevant',
          'title',
          'companyOrProject',
          'location',
          'city',
          'category',
          'requirementSummary',
          'estimatedScale',
          'estimatedValueInr',
          'contactName',
          'contactPhone',
          'contactEmail',
          'sourceTitle',
          'sourceType',
          'relevanceScore',
          'scoreRationale',
          'aiQualification',
        ],
      },
    },
    store: false,
  });

  const item = safeParseJson<Record<string, unknown>>(structured.output_text, {});
  const score = clampScore(item.relevanceScore);
  const title = String(item.title ?? '').trim();

  if (!title) {
    return {
      candidate: null,
      summary: String(item.summary ?? 'No clear project or tender requirement found at this URL.'),
      sources: [{ url }],
    };
  }

  return {
    summary: String(item.summary ?? 'Extracted requirement details from the public URL.'),
    sources: [{ url, title: String(item.sourceTitle ?? '').trim() || undefined }],
    candidate: {
      title,
      companyOrProject: String(item.companyOrProject ?? '').trim(),
      location: String(item.location ?? '').trim(),
      city: String(item.city ?? cityHint).trim() || cityHint,
      category: String(item.category ?? 'Aluminium & Glass').trim() || 'Aluminium & Glass',
      requirementSummary: String(item.requirementSummary ?? '').trim(),
      estimatedScale: String(item.estimatedScale ?? '').trim(),
      estimatedValueInr: Math.max(0, Math.round(Number(item.estimatedValueInr) || 0)),
      contactName: String(item.contactName ?? '').trim(),
      contactPhone: String(item.contactPhone ?? '').trim(),
      contactEmail: String(item.contactEmail ?? '').trim(),
      sourceUrl: url,
      sourceTitle: String(item.sourceTitle ?? '').trim(),
      sourceType: String(item.sourceType ?? 'Public Page').trim() || 'Public Page',
      relevanceScore: score,
      scoreRationale: String(item.scoreRationale ?? '').trim(),
      aiQualification: normalizeTier(item.aiQualification, score),
    },
  };
}

export interface ArchitectDiscoveryOutput {
  summary: string;
  sources: GroundedSource[];
  candidates: CandidateArchitect[];
}

export async function discoverArchitectsFromWeb(input: {
  query: string;
  city: string;
  specialty: string;
}): Promise<ArchitectDiscoveryOutput> {
  const ai = getGeminiClient();

  const searchPrompt = [
    `Search the live public web for established architecture firms, interior design studios, facade consultants, or real estate developers active in ${input.city}.`,
    `Focus query: ${input.query}`,
    `Preferred specialty: ${input.specialty || 'Architecture, Interior Design, Facade Consultancy'}`,
    `Look for real firms whose projects regularly involve aluminium windows, curtain walls, glazing facades, glass partitions, luxury residences, commercial offices, or hospitality interiors.`,
    `Report ONLY real firms grounded in search results with factual details: firm name, principal architect/founder name if published, specialty, locality/area in ${input.city}, official website URL, published email/phone ONLY if explicitly found, portfolio focus, notable projects, and source URL.`,
    `Find up to 8 real firms.`,
  ].join('\n');

  const research = await ai.interactions.create({
    model: 'gemini-helium',
    input: searchPrompt,
    system_instruction:
      'You research real architecture and interior design practices for B2B fenestration partnership outreach. Only report verifiable firms backed by live Google Search results.',
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const researchText = research.output_text?.trim() ?? '';
  const sources = extractGroundedSources(research.steps);

  if (!researchText) {
    return {
      summary: 'No matching architecture or design firms were found for this search.',
      sources,
      candidates: [],
    };
  }

  const allowedSourcesBlock = sources
    .map((s, idx) => `${idx + 1}. ${s.title ? `${s.title} — ` : ''}${s.url}`)
    .join('\n');

  const extraction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      `Convert these grounded search notes into structured firm profiles for partnership outreach in ${input.city}.`,
      `STRICT RULES: Do NOT fabricate emails, phone numbers, principals, or URLs. Leave missing fields as "".`,
      `Use verified URLs from VERIFIED SOURCES below for sourceUrl whenever possible.`,
      `Score fitScore (0-100) based on likelihood of specifying architectural aluminium windows, curtain walls, facade systems, or glass interiors.`,
      ``,
      `VERIFIED SOURCES:`,
      allowedSourcesBlock || '(none returned)',
      ``,
      `RESEARCH NOTES:`,
      researchText,
    ].join('\n'),
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          firms: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                firmName: { type: 'string' },
                principalName: { type: 'string' },
                specialty: { type: 'string' },
                city: { type: 'string' },
                area: { type: 'string' },
                website: { type: 'string' },
                email: { type: 'string' },
                phone: { type: 'string' },
                portfolioSummary: { type: 'string' },
                notableProjects: { type: 'string' },
                fitScore: { type: 'integer' },
                sourceUrl: { type: 'string' },
              },
              required: [
                'firmName',
                'principalName',
                'specialty',
                'city',
                'area',
                'website',
                'email',
                'phone',
                'portfolioSummary',
                'notableProjects',
                'fitScore',
                'sourceUrl',
              ],
            },
          },
        },
        required: ['summary', 'firms'],
      },
    },
    store: false,
  });

  const parsed = safeParseJson<{ summary?: string; firms?: Array<Record<string, unknown>> }>(
    extraction.output_text,
    { summary: '', firms: [] },
  );

  const validSourceSet = new Set(sources.map((s) => s.url));
  const candidates: CandidateArchitect[] = (parsed.firms ?? [])
    .filter((f) => typeof f.firmName === 'string' && f.firmName.trim().length > 0)
    .map((f) => {
      const rawUrl = typeof f.sourceUrl === 'string' ? f.sourceUrl.trim() : '';
      const verifiedUrl = rawUrl && validSourceSet.has(rawUrl) ? rawUrl : '';
      const rawWebsite = typeof f.website === 'string' ? f.website.trim() : '';
      const website = /^https?:\/\//i.test(rawWebsite) ? rawWebsite : '';
      return {
        firmName: String(f.firmName ?? '').trim(),
        principalName: String(f.principalName ?? '').trim(),
        specialty: String(f.specialty ?? 'Architecture').trim() || 'Architecture',
        city: String(f.city ?? input.city).trim() || input.city,
        area: String(f.area ?? '').trim(),
        website,
        email: String(f.email ?? '').trim(),
        phone: String(f.phone ?? '').trim(),
        portfolioSummary: String(f.portfolioSummary ?? '').trim(),
        notableProjects: String(f.notableProjects ?? '').trim(),
        fitScore: clampScore(f.fitScore),
        sourceUrl: verifiedUrl || website,
      };
    });

  return {
    summary:
      parsed.summary?.trim() ||
      `Identified ${candidates.length} active firms from ${sources.length} public web sources.`,
    sources,
    candidates,
  };
}

export async function qualifyLeadWithAi(lead: {
  title: string;
  companyOrProject: string;
  city: string;
  category: string;
  requirementSummary: string;
  estimatedScale: string;
}): Promise<{
  relevanceScore: number;
  aiQualification: QualificationTier;
  scoreRationale: string;
  estimatedValueInr: number;
  outreachDraft: string;
}> {
  const ai = getGeminiClient();
  const result = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      `Analyze this architectural aluminium & glass sales lead and draft a crisp, professional B2B outreach email (under 140 words) suitable for India's commercial/residential market.`,
      `Title: ${lead.title}`,
      `Company/Project: ${lead.companyOrProject}`,
      `City: ${lead.city}`,
      `Category: ${lead.category}`,
      `Scale: ${lead.estimatedScale || 'Not specified'}`,
      `Requirement Summary: ${lead.requirementSummary || 'Not specified'}`,
      `Return relevanceScore (0-100), aiQualification ("High" | "Medium" | "Low"), concise scoreRationale, conservative estimatedValueInr (0 if insufficient info), and outreachDraft (plain text email with Subject line).`,
    ].join('\n'),
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          relevanceScore: { type: 'integer' },
          aiQualification: { type: 'string' },
          scoreRationale: { type: 'string' },
          estimatedValueInr: { type: 'integer' },
          outreachDraft: { type: 'string' },
        },
        required: [
          'relevanceScore',
          'aiQualification',
          'scoreRationale',
          'estimatedValueInr',
          'outreachDraft',
        ],
      },
    },
    store: false,
  });

  const parsed = safeParseJson<Record<string, unknown>>(result.output_text, {});
  const score = clampScore(parsed.relevanceScore);
  return {
    relevanceScore: score,
    aiQualification: normalizeTier(parsed.aiQualification, score),
    scoreRationale: String(parsed.scoreRationale ?? '').trim(),
    estimatedValueInr: Math.max(0, Math.round(Number(parsed.estimatedValueInr) || 0)),
    outreachDraft: String(parsed.outreachDraft ?? '').trim(),
  };
}

export async function draftArchitectOutreach(firm: {
  firmName: string;
  principalName: string;
  specialty: string;
  city: string;
  portfolioSummary: string;
  notableProjects: string;
}): Promise<{ outreachDraft: string }> {
  const ai = getGeminiClient();
  const result = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      `Draft a concise, respectful B2B partnership introduction email (under 135 words) from an architectural aluminium systems and glass fabrication partner to this firm.`,
      `Firm: ${firm.firmName}`,
      `Principal: ${firm.principalName || 'Principal Architect'}`,
      `Specialty: ${firm.specialty}`,
      `City: ${firm.city}`,
      `Portfolio Focus: ${firm.portfolioSummary || 'Modern architecture & interiors'}`,
      `Notable Projects: ${firm.notableProjects || 'Not specified'}`,
      `Include a natural Subject line. Keep the tone grounded, professional, and free of sales hype.`,
    ].join('\n'),
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  return {
    outreachDraft: result.output_text?.trim() ?? '',
  };
}
