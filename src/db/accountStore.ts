import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { loadDbSnapshotFromIndexedDB, saveDbSnapshotToIndexedDB } from './database';
import type {
  CareerSaveSummary,
  DirectorAvatarId,
  DirectorOutfitId,
  UserAccount,
} from '../types/game';

const GUEST_META_STORAGE_KEY = 'cfd_guest_career_meta_v1';
const GUEST_BLOB_STORAGE_KEY = 'cfd_guest_career_blob_v1';

interface CloudSavePayload {
  db_version?: number;
  snapshot_b64: string;
  compression?: 'gzip' | 'raw';
  director_gender: 'Male' | 'Female';
  avatar_id: DirectorAvatarId;
  outfit_id: DirectorOutfitId;
  team_name: string;
  team_short_code: string;
  current_day: number;
  current_date: string;
  phase: string;
  director_rating: number;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressBytes(bytes: Uint8Array): Promise<{ b64: string; compression: 'gzip' | 'raw' }> {
  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
      const buf = await new Response(stream).arrayBuffer();
      return { b64: uint8ToBase64(new Uint8Array(buf)), compression: 'gzip' };
    } catch {
      // Fallback to raw base64
    }
  }
  return { b64: uint8ToBase64(bytes), compression: 'raw' };
}

async function decompressBytes(b64: string, compression?: string): Promise<Uint8Array> {
  const raw = base64ToUint8(b64);
  if (compression === 'gzip' && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  return raw;
}

function mapSupabaseUser(u: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
  created_at?: string;
}): UserAccount {
  const email = String(u.email ?? '');
  const metaName = String(u.user_metadata?.username ?? '').trim();
  const fallbackName = email.includes('@') ? email.split('@')[0] : 'Director';
  return {
    user_id: u.id,
    username: metaName || fallbackName,
    email,
    created_at: String(u.created_at ?? new Date().toISOString()),
  };
}

// ============================================================================
// Supabase Auth & Cloud `career_saves`
// ============================================================================

export async function createUserAccount(args: {
  username: string;
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  user?: UserAccount;
  needsEmailVerification?: boolean;
  message: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      message: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  const username = args.username.trim();
  const email = args.email.trim().toLowerCase();
  const password = args.password;

  if (username.length < 3) {
    return { ok: false, message: 'Username must be at least 3 characters.' };
  }
  if (!email.includes('@') || email.length < 5) {
    return { ok: false, message: 'Please enter a valid email address.' };
  }
  if (password.length < 6) {
    return { ok: false, message: 'Password must be at least 6 characters.' };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { username },
    },
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  if (!data.user) {
    return { ok: false, message: 'Sign-up did not return a user record.' };
  }

  const user = mapSupabaseUser(data.user);
  if (!data.session) {
    return {
      ok: true,
      needsEmailVerification: true,
      message:
        'Account created! Check your email inbox for the confirmation link, then sign in on Login.',
    };
  }

  return { ok: true, user, message: 'Account created and signed in.' };
}

export async function loginUserAccount(args: {
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  user?: UserAccount;
  saves?: CareerSaveSummary[];
  message: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      message: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  const email = args.email.trim().toLowerCase();
  if (!email || !email.includes('@') || !args.password) {
    return { ok: false, message: 'Enter a valid email address and password.' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: args.password,
  });

  if (error || !data.user) {
    return {
      ok: false,
      message: error?.message ?? 'Invalid email or password.',
    };
  }

  const user = mapSupabaseUser(data.user);
  const saves = await listCareerSavesForUser(user.user_id);
  return { ok: true, user, saves, message: `Welcome back, ${user.username}!` };
}

export async function restoreRememberedUser(): Promise<{
  user: UserAccount;
  saves: CareerSaveSummary[];
} | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.user) return null;
    const user = mapSupabaseUser(data.session.user);
    const saves = await listCareerSavesForUser(user.user_id);
    return { user, saves };
  } catch {
    return null;
  }
}

export async function signOutUserAccount(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // Ignore
  }
}

export async function listCareerSavesForUser(userId: string): Promise<CareerSaveSummary[]> {
  if (!supabase) return [];

  // Select lightweight metadata columns + JSONB metadata fields ONLY (skip snapshot_b64 egress!)
  const { data, error } = await supabase
    .from('career_saves')
    .select(
      'id, user_id, director_name, franchise_id, season, updated_at, director_gender:save_data->>director_gender, avatar_id:save_data->>avatar_id, outfit_id:save_data->>outfit_id, team_name:save_data->>team_name, team_short_code:save_data->>team_short_code, current_day:save_data->>current_day, current_date:save_data->>current_date, phase:save_data->>phase, director_rating:save_data->>director_rating'
    )
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error || !data) {
    return [];
  }

  return (data as Array<Record<string, unknown>>).map((r) => ({
    save_id: String(r.id),
    user_id: String(r.user_id),
    director_name: String(r.director_name ?? 'Director'),
    director_gender: (String(r.director_gender) === 'Female' ? 'Female' : 'Male') as
      | 'Male'
      | 'Female',
    avatar_id: String(r.avatar_id || 'm1') as DirectorAvatarId,
    outfit_id: String(r.outfit_id || 'black_suit_red_tie') as DirectorOutfitId,
    team_id: String(r.franchise_id ?? 'T01'),
    team_name: String(r.team_name || r.franchise_id || ''),
    team_short_code: String(r.team_short_code || 'CFD'),
    season_number: Number(r.season ?? 1),
    current_day: Number(r.current_day ?? 1),
    current_date: String(r.current_date ?? ''),
    phase: String(r.phase ?? ''),
    director_rating: Number(r.director_rating ?? 50),
    last_saved_at: String(r.updated_at ?? ''),
  }));
}

export async function upsertCareerSaveForUser(args: {
  saveId: string;
  userId: string;
  dbVersion?: number;
  meta: Omit<CareerSaveSummary, 'save_id' | 'user_id' | 'last_saved_at'>;
  snapshotBlob: Uint8Array;
}): Promise<CareerSaveSummary> {
  const updated_at = new Date().toISOString();
  const { saveId, userId, meta, snapshotBlob, dbVersion } = args;

  if (!supabase) {
    throw new Error('Supabase client is not initialized.');
  }

  const { b64, compression } = await compressBytes(snapshotBlob);
  const save_data: CloudSavePayload = {
    db_version: dbVersion,
    snapshot_b64: b64,
    compression,
    director_gender: meta.director_gender,
    avatar_id: meta.avatar_id,
    outfit_id: meta.outfit_id,
    team_name: meta.team_name,
    team_short_code: meta.team_short_code,
    current_day: meta.current_day,
    current_date: meta.current_date,
    phase: meta.phase,
    director_rating: meta.director_rating,
  };

  const { error } = await supabase.from('career_saves').upsert(
    {
      id: saveId,
      user_id: userId,
      director_name: meta.director_name,
      franchise_id: meta.team_id,
      season: meta.season_number,
      save_data,
      updated_at,
    },
    { onConflict: 'id' }
  );

  if (error) {
    throw new Error(error.message);
  }

  return {
    save_id: saveId,
    user_id: userId,
    ...meta,
    last_saved_at: updated_at,
  };
}

export async function loadCareerSaveBlobForUser(
  saveId: string,
  userId: string
): Promise<Uint8Array | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('career_saves')
    .select('save_data')
    .eq('id', saveId)
    .eq('user_id', userId)
    .single();

  if (error || !data?.save_data) return null;
  const payload = data.save_data as CloudSavePayload;
  if (!payload.snapshot_b64) return null;
  return await decompressBytes(payload.snapshot_b64, payload.compression);
}

export async function deleteCareerSaveForUser(saveId: string, userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('career_saves').delete().eq('id', saveId).eq('user_id', userId);
}

// ============================================================================
// Guest Mode Local Storage Persistence (100% Local, Zero DB Calls)
// ============================================================================

export async function saveGuestCareerToLocal(args: {
  meta: Omit<CareerSaveSummary, 'save_id' | 'user_id' | 'last_saved_at'>;
  snapshotBlob: Uint8Array;
}): Promise<CareerSaveSummary> {
  const last_saved_at = new Date().toISOString();
  const summary: CareerSaveSummary = {
    save_id: 'guest_local',
    user_id: 'guest',
    ...args.meta,
    last_saved_at,
  };
  try {
    window.localStorage.setItem(GUEST_META_STORAGE_KEY, JSON.stringify(summary));
  } catch {
    // Ignore
  }

  try {
    const b64 = uint8ToBase64(args.snapshotBlob);
    window.localStorage.setItem(GUEST_BLOB_STORAGE_KEY, b64);
  } catch {
    await saveDbSnapshotToIndexedDB(args.snapshotBlob);
  }
  return summary;
}

export function getGuestCareerSummary(): CareerSaveSummary | null {
  try {
    const raw = window.localStorage.getItem(GUEST_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CareerSaveSummary;
    if (!parsed?.team_id || !parsed?.director_name) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function loadGuestCareerBlob(): Promise<Uint8Array | null> {
  try {
    const b64 = window.localStorage.getItem(GUEST_BLOB_STORAGE_KEY);
    if (b64) return base64ToUint8(b64);
  } catch {
    // Fallback below
  }
  return await loadDbSnapshotFromIndexedDB();
}

export function clearGuestCareerLocal(): void {
  try {
    window.localStorage.removeItem(GUEST_META_STORAGE_KEY);
    window.localStorage.removeItem(GUEST_BLOB_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
