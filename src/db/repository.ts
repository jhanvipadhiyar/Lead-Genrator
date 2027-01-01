import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  architects,
  automations,
  leadActivities,
  leads,
  searchRuns,
  users,
} from './schema.ts';

const DB_ERROR_MSG = 'Database operation failed. Please try again later.';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  photoUrl?: string,
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? '',
        photoUrl: photoUrl ?? '',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? '',
          photoUrl: photoUrl ?? '',
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function getDashboardSummaryForUser(userId: number) {
  try {
    const [userLeads, userArchitects, userRuns, userAutomations] = await Promise.all([
      db.select().from(leads).where(eq(leads.userId, userId)).orderBy(desc(leads.createdAt)),
      db.select().from(architects).where(eq(architects.userId, userId)),
      db
        .select()
        .from(searchRuns)
        .where(eq(searchRuns.userId, userId))
        .orderBy(desc(searchRuns.createdAt))
        .limit(8),
      db.select().from(automations).where(eq(automations.userId, userId)),
    ]);

    const stageCounts: Record<string, number> = {
      New: 0,
      Qualified: 0,
      Contacted: 0,
      Proposal: 0,
      Won: 0,
      Archived: 0,
    };

    let pipelineValueInr = 0;
    let qualifiedLeads = 0;
    let openLeads = 0;
    let wonLeads = 0;

    for (const lead of userLeads) {
      stageCounts[lead.stage] = (stageCounts[lead.stage] ?? 0) + 1;
      if (lead.stage !== 'Archived') {
        openLeads += 1;
        if (lead.stage !== 'Won') {
          pipelineValueInr += Number(lead.estimatedValueInr) || 0;
        }
      }
      if (lead.stage === 'Won') wonLeads += 1;
      if (lead.aiQualification === 'High' && lead.stage !== 'Archived') {
        qualifiedLeads += 1;
      }
    }

    const activePartners = userArchitects.filter(
      (a) => a.partnershipTier === 'Active Partner',
    ).length;
    const activeAutomations = userAutomations.filter((a) => a.isActive).length;

    const upcomingFollowUps = userLeads
      .filter((l) => l.nextFollowUpDate && l.stage !== 'Archived' && l.stage !== 'Won')
      .sort((a, b) => a.nextFollowUpDate.localeCompare(b.nextFollowUpDate))
      .slice(0, 5);

    return {
      totalLeads: userLeads.length,
      openLeads,
      qualifiedLeads,
      wonLeads,
      pipelineValueInr,
      totalArchitects: userArchitects.length,
      activePartners,
      totalSearchRuns: userRuns.length,
      activeAutomations,
      stageCounts,
      recentLeads: userLeads.slice(0, 6),
      upcomingFollowUps,
      recentRuns: userRuns.slice(0, 5),
    };
  } catch (error) {
    console.error('Database dashboard summary failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function listLeadsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(leads)
      .where(eq(leads.userId, userId))
      .orderBy(desc(leads.relevanceScore), desc(leads.createdAt));
  } catch (error) {
    console.error('Database listLeads failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function createLeadForUser(
  userId: number,
  data: Omit<typeof leads.$inferInsert, 'userId' | 'id' | 'createdAt' | 'updatedAt'>,
) {
  try {
    const [created] = await db
      .insert(leads)
      .values({
        ...data,
        userId,
        updatedAt: new Date(),
      })
      .returning();

    await db.insert(leadActivities).values({
      userId,
      leadId: created.id,
      type: data.discoveredFromRunId ? 'discovery' : 'note',
      content: data.discoveredFromRunId
        ? `Saved from live web discovery${data.sourceTitle ? ` (${data.sourceTitle})` : ''}.`
        : 'Lead added manually to CRM pipeline.',
    });

    return created;
  } catch (error) {
    console.error('Database createLead failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function updateLeadForUser(
  userId: number,
  leadId: number,
  data: Partial<Omit<typeof leads.$inferInsert, 'id' | 'userId' | 'createdAt'>>,
) {
  try {
    const [existing] = await db
      .select()
      .from(leads)
      .where(and(eq(leads.id, leadId), eq(leads.userId, userId)));

    if (!existing) return null;

    const [updated] = await db
      .update(leads)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(and(eq(leads.id, leadId), eq(leads.userId, userId)))
      .returning();

    if (data.stage && data.stage !== existing.stage) {
      await db.insert(leadActivities).values({
        userId,
        leadId,
        type: 'stage_change',
        content: `Stage moved from ${existing.stage} to ${data.stage}.`,
      });
    }

    return updated;
  } catch (error) {
    console.error('Database updateLead failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function deleteLeadForUser(userId: number, leadId: number) {
  try {
    const [deleted] = await db
      .delete(leads)
      .where(and(eq(leads.id, leadId), eq(leads.userId, userId)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    console.error('Database deleteLead failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function listActivitiesForLead(userId: number, leadId: number) {
  try {
    return await db
      .select()
      .from(leadActivities)
      .where(and(eq(leadActivities.userId, userId), eq(leadActivities.leadId, leadId)))
      .orderBy(desc(leadActivities.createdAt));
  } catch (error) {
    console.error('Database listActivities failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function createActivityForLead(
  userId: number,
  leadId: number,
  type: string,
  content: string,
) {
  try {
    const [existing] = await db
      .select({ id: leads.id })
      .from(leads)
      .where(and(eq(leads.id, leadId), eq(leads.userId, userId)));
    if (!existing) return null;

    const [created] = await db
      .insert(leadActivities)
      .values({ userId, leadId, type, content })
      .returning();
    return created;
  } catch (error) {
    console.error('Database createActivity failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function listArchitectsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(architects)
      .where(eq(architects.userId, userId))
      .orderBy(desc(architects.fitScore), desc(architects.createdAt));
  } catch (error) {
    console.error('Database listArchitects failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function createArchitectForUser(
  userId: number,
  data: Omit<typeof architects.$inferInsert, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
) {
  try {
    const [created] = await db
      .insert(architects)
      .values({ ...data, userId, updatedAt: new Date() })
      .returning();
    return created;
  } catch (error) {
    console.error('Database createArchitect failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function updateArchitectForUser(
  userId: number,
  id: number,
  data: Partial<Omit<typeof architects.$inferInsert, 'id' | 'userId' | 'createdAt'>>,
) {
  try {
    const [updated] = await db
      .update(architects)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(architects.id, id), eq(architects.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Database updateArchitect failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function deleteArchitectForUser(userId: number, id: number) {
  try {
    const [deleted] = await db
      .delete(architects)
      .where(and(eq(architects.id, id), eq(architects.userId, userId)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    console.error('Database deleteArchitect failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function createSearchRunForUser(
  userId: number,
  data: Omit<typeof searchRuns.$inferInsert, 'id' | 'userId' | 'createdAt'>,
) {
  try {
    const [created] = await db
      .insert(searchRuns)
      .values({ ...data, userId })
      .returning();
    return created;
  } catch (error) {
    console.error('Database createSearchRun failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function incrementSearchRunSavedCount(userId: number, runId: number) {
  try {
    const [existing] = await db
      .select({ id: searchRuns.id, savedCount: searchRuns.savedCount })
      .from(searchRuns)
      .where(and(eq(searchRuns.id, runId), eq(searchRuns.userId, userId)));
    if (!existing) return;
    await db
      .update(searchRuns)
      .set({ savedCount: existing.savedCount + 1 })
      .where(and(eq(searchRuns.id, runId), eq(searchRuns.userId, userId)));
  } catch (error) {
    console.error('Database incrementSearchRunSavedCount failed:', error);
  }
}

export async function listSearchRunsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(searchRuns)
      .where(eq(searchRuns.userId, userId))
      .orderBy(desc(searchRuns.createdAt))
      .limit(25);
  } catch (error) {
    console.error('Database listSearchRuns failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function listAutomationsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(automations)
      .where(eq(automations.userId, userId))
      .orderBy(desc(automations.createdAt));
  } catch (error) {
    console.error('Database listAutomations failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function createAutomationForUser(
  userId: number,
  data: Omit<typeof automations.$inferInsert, 'id' | 'userId' | 'createdAt'>,
) {
  try {
    const [created] = await db
      .insert(automations)
      .values({ ...data, userId })
      .returning();
    return created;
  } catch (error) {
    console.error('Database createAutomation failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function updateAutomationForUser(
  userId: number,
  id: number,
  data: Partial<Omit<typeof automations.$inferInsert, 'id' | 'userId' | 'createdAt'>>,
) {
  try {
    const [updated] = await db
      .update(automations)
      .set(data)
      .where(and(eq(automations.id, id), eq(automations.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Database updateAutomation failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function deleteAutomationForUser(userId: number, id: number) {
  try {
    const [deleted] = await db
      .delete(automations)
      .where(and(eq(automations.id, id), eq(automations.userId, userId)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    console.error('Database deleteAutomation failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}

export async function getAutomationByIdForUser(userId: number, id: number) {
  try {
    const [row] = await db
      .select()
      .from(automations)
      .where(and(eq(automations.id, id), eq(automations.userId, userId)));
    return row ?? null;
  } catch (error) {
    console.error('Database getAutomationById failed:', error);
    throw new Error(DB_ERROR_MSG, { cause: error });
  }
}
