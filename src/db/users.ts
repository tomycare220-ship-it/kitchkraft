import { and, desc, eq } from 'drizzle-orm';
import { sqlDb } from './index.ts';
import { gameScores, savedBlueprints, users } from './schema.ts';

export async function getOrCreateSqlUser(
  uid: string,
  email: string,
  displayName = '',
  photoUrl = ''
) {
  try {
    const result = await sqlDb
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        photoUrl,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          photoUrl,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('SQL user upsert failed:', error);
    throw new Error('Could not synchronize user account right now.', { cause: error });
  }
}

export async function listUserBlueprints(uid: string) {
  try {
    const rows = await sqlDb
      .select({
        id: savedBlueprints.id,
        title: savedBlueprints.title,
        machineCategory: savedBlueprints.machineCategory,
        notes: savedBlueprints.notes,
        aiModel: savedBlueprints.aiModel,
        createdAt: savedBlueprints.createdAt,
      })
      .from(savedBlueprints)
      .innerJoin(users, eq(savedBlueprints.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(savedBlueprints.createdAt));
    return rows;
  } catch (error) {
    console.error('Failed to query user blueprints:', error);
    throw new Error('Could not load saved project blueprints.', { cause: error });
  }
}

export async function createUserBlueprint(
  userId: number,
  payload: { title: string; machineCategory: string; notes: string; aiModel: string }
) {
  try {
    const [created] = await sqlDb
      .insert(savedBlueprints)
      .values({
        userId,
        title: payload.title.trim().slice(0, 140),
        machineCategory: payload.machineCategory.trim().slice(0, 80) || 'Commercial Kitchen',
        notes: payload.notes.trim().slice(0, 4000),
        aiModel: payload.aiModel.trim().slice(0, 64) || 'gemini-4-hydrogen',
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Failed to insert blueprint:', error);
    throw new Error('Could not save project blueprint.', { cause: error });
  }
}

export async function deleteUserBlueprint(userId: number, blueprintId: number) {
  try {
    const deleted = await sqlDb
      .delete(savedBlueprints)
      .where(and(eq(savedBlueprints.id, blueprintId), eq(savedBlueprints.userId, userId)))
      .returning();
    return deleted.length > 0;
  } catch (error) {
    console.error('Failed to delete blueprint:', error);
    throw new Error('Could not delete project blueprint.', { cause: error });
  }
}

export async function recordGameScore(payload: {
  userId: number | null;
  playerName: string;
  score: number;
  waveReached: number;
  ordersServed: number;
}) {
  try {
    const [created] = await sqlDb
      .insert(gameScores)
      .values({
        userId: payload.userId,
        playerName: payload.playerName.trim().slice(0, 48) || 'Kitchen Chef',
        score: Math.max(0, Math.round(payload.score)),
        waveReached: Math.max(1, Math.round(payload.waveReached)),
        ordersServed: Math.max(0, Math.round(payload.ordersServed)),
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Failed to insert game score:', error);
    throw new Error('Could not record game score.', { cause: error });
  }
}

export async function listTopGameScores(limitCount = 10) {
  try {
    return await sqlDb
      .select({
        id: gameScores.id,
        playerName: gameScores.playerName,
        score: gameScores.score,
        waveReached: gameScores.waveReached,
        ordersServed: gameScores.ordersServed,
        createdAt: gameScores.createdAt,
      })
      .from(gameScores)
      .orderBy(desc(gameScores.score))
      .limit(Math.min(Math.max(limitCount, 1), 25));
  } catch (error) {
    console.error('Failed to fetch top game scores:', error);
    throw new Error('Could not load leaderboard scores.', { cause: error });
  }
}
