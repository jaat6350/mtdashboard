import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { scoutAccounts, scoutActivities } from './schema.ts';
import type { ScoutAccount, ScoutActivity } from '../types/mt.ts';

export const MASTER_USERNAME = 'Youroyyy';
export const MASTER_DEFAULT_PASSWORD = 'Aditya123j90';

export async function ensureMasterScoutSeeded(): Promise<ScoutAccount> {
  try {
    const existing = await db
      .select()
      .from(scoutAccounts)
      .where(eq(scoutAccounts.username, MASTER_USERNAME))
      .limit(1);

    if (existing.length > 0) {
      const row = existing[0];
      return {
        id: row.id,
        username: row.username,
        password: row.password,
        displayName: row.displayName,
        role: 'lead_scout',
        isMaster: true,
        status: 'active',
        notes: row.notes,
        lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
        createdBy: row.createdBy,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    }

    const inserted = await db
      .insert(scoutAccounts)
      .values({
        username: MASTER_USERNAME,
        password: MASTER_DEFAULT_PASSWORD,
        displayName: 'Youroyyy (Lead Scout)',
        role: 'lead_scout',
        isMaster: true,
        status: 'active',
        notes: 'Master administrator & Head of Roblox Intelligence Scouting',
        createdBy: 'system',
      })
      .returning();

    const master = inserted[0];
    await recordScoutActivity(
      MASTER_USERNAME,
      'login',
      'Master Scout terminal initialized for Youroyyy',
      { isBootstrap: true }
    );

    return {
      id: master.id,
      username: master.username,
      password: master.password,
      displayName: master.displayName,
      role: 'lead_scout',
      isMaster: true,
      status: 'active',
      notes: master.notes,
      lastLoginAt: null,
      createdBy: master.createdBy,
      createdAt: master.createdAt.toISOString(),
      updatedAt: master.updatedAt.toISOString(),
    };
  } catch (error) {
    console.error('Failed to ensure master scout in DB:', error);
    // Return fallback master representation
    return {
      id: 1,
      username: MASTER_USERNAME,
      password: MASTER_DEFAULT_PASSWORD,
      displayName: 'Youroyyy (Lead Scout)',
      role: 'lead_scout',
      isMaster: true,
      status: 'active',
      notes: 'Master administrator & Head of Roblox Intelligence Scouting',
      lastLoginAt: null,
      createdBy: 'system',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function authenticateScout(
  usernameInput: string,
  passwordInput: string
): Promise<{ success: boolean; scout?: ScoutAccount; error?: string }> {
  const trimmedUser = usernameInput.trim();
  const trimmedPass = passwordInput.trim();

  if (!trimmedUser || !trimmedPass) {
    return { success: false, error: 'Username and password are required.' };
  }

  try {
    await ensureMasterScoutSeeded();

    const rows = await db
      .select()
      .from(scoutAccounts)
      .where(sql`LOWER(${scoutAccounts.username}) = LOWER(${trimmedUser})`)
      .limit(1);

    if (rows.length === 0) {
      return { success: false, error: 'Invalid scout username or password.' };
    }

    const scout = rows[0];

    if (scout.status === 'suspended') {
      return { success: false, error: 'This scout terminal account is suspended. Contact Youroyyy.' };
    }

    // Direct match check
    if (scout.password !== trimmedPass) {
      return { success: false, error: 'Invalid scout username or password.' };
    }

    const now = new Date();
    await db
      .update(scoutAccounts)
      .set({ lastLoginAt: now, updatedAt: now })
      .where(eq(scoutAccounts.id, scout.id));

    await recordScoutActivity(
      scout.username,
      'login',
      `Scout ${scout.displayName} logged in to MT Studio terminal`,
      { scoutId: scout.id, role: scout.role }
    );

    return {
      success: true,
      scout: {
        id: scout.id,
        username: scout.username,
        password: scout.password,
        displayName: scout.displayName,
        role: scout.role as ScoutAccount['role'],
        isMaster: scout.isMaster,
        status: scout.status as 'active' | 'suspended',
        notes: scout.notes,
        lastLoginAt: now.toISOString(),
        createdBy: scout.createdBy,
        createdAt: scout.createdAt.toISOString(),
        updatedAt: now.toISOString(),
      },
    };
  } catch (err) {
    console.error('Scout authentication DB error:', err);
    // Offline/fallback check
    if (
      trimmedUser.toLowerCase() === MASTER_USERNAME.toLowerCase() &&
      trimmedPass === MASTER_DEFAULT_PASSWORD
    ) {
      return {
        success: true,
        scout: {
          id: 1,
          username: MASTER_USERNAME,
          password: MASTER_DEFAULT_PASSWORD,
          displayName: 'Youroyyy (Lead Scout)',
          role: 'lead_scout',
          isMaster: true,
          status: 'active',
          notes: 'Master administrator',
          lastLoginAt: new Date().toISOString(),
          createdBy: 'system',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      };
    }
    return { success: false, error: 'Authentication service temporarily unavailable. Please retry.' };
  }
}

export async function getAllScouts(): Promise<ScoutAccount[]> {
  try {
    await ensureMasterScoutSeeded();
    const rows = await db
      .select()
      .from(scoutAccounts)
      .orderBy(desc(scoutAccounts.isMaster), scoutAccounts.id);

    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      password: r.password,
      displayName: r.displayName,
      role: r.role as ScoutAccount['role'],
      isMaster: r.isMaster,
      status: r.status as 'active' | 'suspended',
      notes: r.notes,
      lastLoginAt: r.lastLoginAt ? r.lastLoginAt.toISOString() : null,
      createdBy: r.createdBy,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  } catch (err) {
    console.error('Failed to get scouts:', err);
    return [
      {
        id: 1,
        username: MASTER_USERNAME,
        password: MASTER_DEFAULT_PASSWORD,
        displayName: 'Youroyyy (Lead Scout)',
        role: 'lead_scout',
        isMaster: true,
        status: 'active',
        notes: 'Master administrator',
        lastLoginAt: null,
        createdBy: 'system',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
  }
}

export async function createScoutAccount(params: {
  username: string;
  password: string;
  displayName: string;
  role?: 'scout' | 'senior_scout' | 'analyst';
  notes?: string;
  createdBy?: string;
}): Promise<ScoutAccount> {
  const username = params.username.trim();
  const password = params.password.trim();
  const displayName = params.displayName.trim() || username;
  const role = params.role ?? 'scout';
  const notes = params.notes?.trim() || null;
  const createdBy = params.createdBy || MASTER_USERNAME;

  if (!username) throw new Error('Username is required');
  if (!password) throw new Error('Password is required');
  if (username.length < 3) throw new Error('Username must be at least 3 characters');
  if (password.length < 4) throw new Error('Password must be at least 4 characters');

  // Check unique username
  const existing = await db
    .select({ id: scoutAccounts.id })
    .from(scoutAccounts)
    .where(sql`LOWER(${scoutAccounts.username}) = LOWER(${username})`)
    .limit(1);

  if (existing.length > 0) {
    throw new Error(`Username "${username}" is already taken by another scout.`);
  }

  const inserted = await db
    .insert(scoutAccounts)
    .values({
      username,
      password,
      displayName,
      role,
      isMaster: false,
      status: 'active',
      notes,
      createdBy,
    })
    .returning();

  const newScout = inserted[0];

  await recordScoutActivity(
    createdBy,
    'create_scout',
    `Created scout account "${username}" (${displayName}) with role ${role}`,
    { createdScoutId: newScout.id, username, role }
  );

  return {
    id: newScout.id,
    username: newScout.username,
    password: newScout.password,
    displayName: newScout.displayName,
    role: newScout.role as ScoutAccount['role'],
    isMaster: false,
    status: 'active',
    notes: newScout.notes,
    lastLoginAt: null,
    createdBy: newScout.createdBy,
    createdAt: newScout.createdAt.toISOString(),
    updatedAt: newScout.updatedAt.toISOString(),
  };
}

export async function updateScoutAccount(
  id: number,
  params: {
    username?: string;
    password?: string;
    displayName?: string;
    role?: 'lead_scout' | 'scout' | 'senior_scout' | 'analyst';
    status?: 'active' | 'suspended';
    notes?: string;
    updatedBy?: string;
  }
): Promise<ScoutAccount> {
  const rows = await db.select().from(scoutAccounts).where(eq(scoutAccounts.id, id)).limit(1);
  if (rows.length === 0) throw new Error('Scout account not found');

  const existing = rows[0];
  const updatedBy = params.updatedBy || MASTER_USERNAME;

  // If changing username, ensure uniqueness
  if (params.username && params.username.trim().toLowerCase() !== existing.username.toLowerCase()) {
    const conflict = await db
      .select({ id: scoutAccounts.id })
      .from(scoutAccounts)
      .where(sql`LOWER(${scoutAccounts.username}) = LOWER(${params.username.trim()})`)
      .limit(1);
    if (conflict.length > 0) {
      throw new Error(`Username "${params.username}" is already taken.`);
    }
  }

  const now = new Date();
  const updated = await db
    .update(scoutAccounts)
    .set({
      username: params.username ? params.username.trim() : existing.username,
      password: params.password ? params.password.trim() : existing.password,
      displayName: params.displayName ? params.displayName.trim() : existing.displayName,
      role: params.role && !existing.isMaster ? params.role : existing.role,
      status: params.status && !existing.isMaster ? params.status : existing.status,
      notes: params.notes !== undefined ? params.notes.trim() : existing.notes,
      updatedAt: now,
    })
    .where(eq(scoutAccounts.id, id))
    .returning();

  const r = updated[0];

  await recordScoutActivity(
    updatedBy,
    'edit_scout',
    `Updated scout account "${r.username}" (${r.displayName})`,
    { scoutId: r.id, changes: params }
  );

  return {
    id: r.id,
    username: r.username,
    password: r.password,
    displayName: r.displayName,
    role: r.role as ScoutAccount['role'],
    isMaster: r.isMaster,
    status: r.status as 'active' | 'suspended',
    notes: r.notes,
    lastLoginAt: r.lastLoginAt ? r.lastLoginAt.toISOString() : null,
    createdBy: r.createdBy,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function deleteScoutAccount(id: number, requestedBy = MASTER_USERNAME): Promise<void> {
  const rows = await db.select().from(scoutAccounts).where(eq(scoutAccounts.id, id)).limit(1);
  if (rows.length === 0) throw new Error('Scout account not found');

  const scout = rows[0];
  if (scout.isMaster || scout.username.toLowerCase() === MASTER_USERNAME.toLowerCase()) {
    throw new Error('The master Lead Scout account (Youroyyy) cannot be deleted.');
  }

  await db.delete(scoutAccounts).where(eq(scoutAccounts.id, id));

  await recordScoutActivity(
    requestedBy,
    'delete_scout',
    `Deleted scout account "${scout.username}" (${scout.displayName})`,
    { deletedScoutId: id, username: scout.username }
  );
}

export async function recordScoutActivity(
  username: string,
  actionType: ScoutActivity['actionType'],
  actionSummary: string,
  details?: Record<string, unknown>
): Promise<void> {
  try {
    // Optionally look up scoutId
    let scoutId: number | null = null;
    const scout = await db
      .select({ id: scoutAccounts.id })
      .from(scoutAccounts)
      .where(sql`LOWER(${scoutAccounts.username}) = LOWER(${username.trim()})`)
      .limit(1);

    if (scout.length > 0) {
      scoutId = scout[0].id;
    }

    await db.insert(scoutActivities).values({
      scoutId,
      username: username.trim(),
      actionType,
      actionSummary,
      details: details ?? {},
      createdAt: new Date(),
    });
  } catch (err) {
    console.warn('Could not persist scout activity to DB:', err instanceof Error ? err.message : err);
  }
}

export async function getScoutActivities(
  limit = 200,
  filterUsername?: string,
  filterAction?: string
): Promise<ScoutActivity[]> {
  try {
    let query = db.select().from(scoutActivities);

    if (filterUsername && filterUsername !== 'all') {
      query = query.where(sql`LOWER(${scoutActivities.username}) = LOWER(${filterUsername.trim()})`) as any;
    }

    if (filterAction && filterAction !== 'all') {
      query = query.where(eq(scoutActivities.actionType, filterAction)) as any;
    }

    const rows = await query.orderBy(desc(scoutActivities.createdAt)).limit(limit);

    return rows.map((r) => ({
      id: r.id,
      scoutId: r.scoutId,
      username: r.username,
      actionType: r.actionType as ScoutActivity['actionType'],
      actionSummary: r.actionSummary,
      details: (r.details ?? {}) as Record<string, unknown>,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (err) {
    console.error('Failed to get scout activities:', err);
    return [];
  }
}
