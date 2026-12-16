import initSqlJs from 'sql.js';
import { pickBestPlayingXI } from '../engine/battingOrder.js';
import { pickDefaultCaptain } from '../engine/captainEngine';
import { formatRoleTags, parseRoleTags } from '../engine/roleTags.js';

export const DB_VERSION = 15;
const IDB_NAME = 'cfd_sqlite_db';
const IDB_STORE = 'snapshots';
const IDB_KEY = `active_career_v${DB_VERSION}`;
const OLD_IDB_KEYS = ['active_career_v14', 'active_career_v13', 'active_career_v12', 'active_career_v11', 'active_career_v10', 'active_career_v9', 'active_career_v8', 'active_career_v7', 'active_career_v6', 'active_career_v5', 'active_career_v4', 'active_career_v3', 'active_career_v2', 'active_career_v1'];

export const RIVALRY_PAIRS = [
  ['Mumbai Paltan', 'Chennai Lions', 95],
  ['Bengaluru Royals', 'Kolkata Knights', 90],
  ['Bengaluru Royals', 'Chennai Lions', 85],
  ['Mumbai Paltan', 'Bengaluru Royals', 80],
  ['Mumbai Paltan', 'Gujarat Giants', 75],
  ['Lucknow Nawabs', 'Bengaluru Royals', 70],
  ['Delhi Dukes', 'Punjab Sardars', 65],
  ['Royal Rajasthan', 'Gujarat Giants', 65],
  ['Sporting Hyderabad', 'Bengaluru Royals', 65],
];

let SQLInstance = null;
let dbInstance = null;

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadDbSnapshotFromIndexedDB() {
  try {
    const idb = await openIDB();
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(IDB_KEY);
      getReq.onsuccess = () => resolve(getReq.result || null);
      getReq.onerror = () => reject(getReq.error);
    });
  } catch (err) {
    console.warn('IndexedDB read error:', err);
    return null;
  }
}

export async function saveDbSnapshotToIndexedDB(uint8Array) {
  try {
    const idb = await openIDB();
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(uint8Array, IDB_KEY);
      for (const oldKey of OLD_IDB_KEYS) {
        store.delete(oldKey);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB write error:', err);
  }
}

export async function clearDbInIndexedDB() {
  try {
    const idb = await openIDB();
    await new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(IDB_KEY);
      for (const oldKey of OLD_IDB_KEYS) {
        store.delete(oldKey);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB clear error:', err);
  }
}

export async function ensureSqlJs() {
  if (!SQLInstance) {
    SQLInstance = await initSqlJs({
      locateFile: (file) =>
        typeof window !== 'undefined' && typeof window.document !== 'undefined'
          ? `/${file}`
          : `public/${file}`,
    });
  }
  return SQLInstance;
}

let customPersistCallback = null;

export function setPersistCallback(fn) {
  customPersistCallback = fn;
}

export function exportCurrentDbSnapshot() {
  if (!dbInstance) return null;
  return dbInstance.export();
}

export async function persistDb(syncCloud = false) {
  if (!dbInstance) return;
  const exported = dbInstance.export();
  await saveDbSnapshotToIndexedDB(exported);
  if (customPersistCallback) {
    await customPersistCallback(exported, syncCloud);
  }
}

export function getDb() {
  if (!dbInstance) {
    throw new Error('SQLite database not initialized yet.');
  }
  return dbInstance;
}

export function queryAll(sql, params = []) {
  const db = getDb();
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

export function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function executeSql(sql, params = []) {
  const db = getDb();
  db.run(sql, params);
}

export function dayToDateString(dayNumber, seasonNumber = 1) {
  const baseYear = 2025 + Math.max(1, Number(seasonNumber) || 1);
  const base = new Date(Date.UTC(baseYear, 10, 1)); // November 1 of Season Year = Day 1
  base.setUTCDate(base.getUTCDate() + (dayNumber - 1));
  return base.toISOString().slice(0, 10);
}

export function getCalendarAnchors(seasonNumber = 1) {
  const s = Math.max(1, Number(seasonNumber) || 1);
  const baseYear = 2025 + s;
  const startUtc = Date.UTC(baseYear, 10, 1); // November 1
  const toDay = (yearOffset, month1to12, dayOfMonth) =>
    Math.round(
      (Date.UTC(baseYear + yearOffset, month1to12 - 1, dayOfMonth) - startUtc) / 86400000
    ) + 1;

  return {
    seasonStartYear: baseYear,
    PRE_TRADE_START_DAY: 1, // Nov 1
    RETENTION_DAY: toDay(0, 11, 17), // Nov 17
    PRE_TRADE_WARN_DAY: toDay(0, 12, 7), // Dec 7
    PRE_TRADE_END_DAY: toDay(0, 12, 9), // Dec 9
    AUCTION_DAY: toDay(0, 12, 16), // Dec 16
    POST_TRADE_START_DAY: toDay(0, 12, 17), // Dec 17
    POST_TRADE_WARN_DAY: toDay(1, 2, 8), // Feb 8
    POST_TRADE_END_DAY: toDay(1, 2, 10), // Feb 10
    SEASON_START_DAY: toDay(1, 3, 10), // Mar 10
    LEAGUE_END_DAY: toDay(1, 5, 7), // May 7
    Q1_DAY: toDay(1, 5, 9), // May 9
    EL_DAY: toDay(1, 5, 10), // May 10
    Q2_DAY: toDay(1, 5, 12), // May 12
    FINAL_DAY: toDay(1, 5, 15), // May 15
  };
}

export function isTradeWindowOpenDay(day, seasonNumber = 1) {
  const a = getCalendarAnchors(seasonNumber);
  if (day === a.RETENTION_DAY) return false;
  return (
    (day >= a.PRE_TRADE_START_DAY && day <= a.PRE_TRADE_END_DAY) ||
    (day >= a.POST_TRADE_START_DAY && day <= a.POST_TRADE_END_DAY)
  );
}

export function formatDisplayDate(isoDate, includeWeekday = false) {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    ...(includeWeekday ? { weekday: 'long' } : {}),
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getPhaseForDay(day, seasonNumber = 1) {
  const a = getCalendarAnchors(seasonNumber);
  if (day === a.RETENTION_DAY) return 'Retention Deadline Day';
  if (day <= a.PRE_TRADE_END_DAY) return 'Pre-Auction Trade Window';
  if (day < a.AUCTION_DAY) return 'Pre-Auction Prep';
  if (day === a.AUCTION_DAY) return 'Player Auction Day';
  if (day <= a.POST_TRADE_END_DAY) return 'Post-Auction Trade Window';
  if (day < a.SEASON_START_DAY) return 'Pre-Season Camp';
  if (day <= a.LEAGUE_END_DAY) return 'League Season';
  if (day <= a.FINAL_DAY) return 'Playoffs';
  return 'Season Complete';
}

function createSchema(db) {
  db.run(`
    CREATE TABLE IF NOT EXISTS db_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
      team_id TEXT PRIMARY KEY,
      team_name TEXT UNIQUE NOT NULL,
      short_code TEXT NOT NULL,
      home_ground TEXT NOT NULL,
      primary_color TEXT NOT NULL,
      secondary_color TEXT NOT NULL,
      titles_won INTEGER DEFAULT 0,
      auction_salary_cap_cr REAL DEFAULT 130.0,
      remaining_purse_cr REAL DEFAULT 0.0,
      current_squad_size INTEGER DEFAULT 0,
      overseas_players INTEGER DEFAULT 0,
      club_wealth_cr REAL DEFAULT 0.0,
      staff_facilities_budget_cr REAL DEFAULT 0.0,
      training_facility_lvl INTEGER DEFAULT 1,
      youth_academy_lvl INTEGER DEFAULT 1,
      analytics_facility_lvl INTEGER DEFAULT 1,
      medical_facility_lvl INTEGER DEFAULT 1,
      fan_base_rating INTEGER DEFAULT 75,
      club_reputation INTEGER DEFAULT 75,
      max_squad_size INTEGER DEFAULT 25,
      max_overseas INTEGER DEFAULT 8,
      slots_available INTEGER DEFAULT 0,
      overseas_slots_available INTEGER DEFAULT 0,
      wins INTEGER DEFAULT 0,
      losses INTEGER DEFAULT 0,
      points INTEGER DEFAULT 0,
      runs_for INTEGER DEFAULT 0,
      overs_for REAL DEFAULT 0.0,
      runs_against INTEGER DEFAULT 0,
      overs_against REAL DEFAULT 0.0,
      fan_confidence INTEGER DEFAULT 78,
      board_confidence INTEGER DEFAULT 80,
      captain_player_id TEXT DEFAULT '',
      regular_captain_player_id TEXT DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_teams_team_id ON teams(team_id);
    CREATE INDEX IF NOT EXISTS idx_teams_team_name ON teams(team_name);

    CREATE TABLE IF NOT EXISTS players (
      player_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      sub_role TEXT NOT NULL,
      archetype TEXT NOT NULL,
      nationality TEXT NOT NULL,
      is_overseas INTEGER DEFAULT 0,
      age INTEGER NOT NULL,
      club TEXT NOT NULL,
      overall INTEGER NOT NULL,
      bat INTEGER NOT NULL,
      bowl INTEGER NOT NULL,
      field INTEGER NOT NULL,
      aggression INTEGER NOT NULL,
      potential INTEGER,
      attribute TEXT NOT NULL,
      special_attribute TEXT NOT NULL,
      morale_status TEXT NOT NULL,
      morale INTEGER NOT NULL,
      form REAL NOT NULL,
      fan_likeness INTEGER NOT NULL,
      current_salary_cr REAL NOT NULL,
      base_price_cr REAL NOT NULL,
      contract_years INTEGER NOT NULL,
      injury_status TEXT NOT NULL,
      hidden_note TEXT NOT NULL,
      aging_decay_multiplier REAL DEFAULT 1.0,
      wants_to_leave INTEGER DEFAULT 0,
      transfer_request_rejected INTEGER DEFAULT 0,
      is_transfer_listed INTEGER DEFAULT 0,
      is_scouted INTEGER DEFAULT 0,
      in_playing_xi INTEGER DEFAULT 0,
      xi_order INTEGER DEFAULT 99,
      jersey_number INTEGER NOT NULL DEFAULT 1,
      injured_matches_left INTEGER DEFAULT 0,
      recently_acquired INTEGER DEFAULT 0,
      acquired_season INTEGER DEFAULT 0,
      is_retired INTEGER DEFAULT 0,
      retired_season INTEGER DEFAULT 0,
      scouted_prospect INTEGER DEFAULT 0,
      is_capped INTEGER DEFAULT 1,
      captain_matches INTEGER DEFAULT 0,
      captain_wins INTEGER DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_players_club ON players(club);
    CREATE INDEX IF NOT EXISTS idx_players_role ON players(role);
    CREATE INDEX IF NOT EXISTS idx_players_overall ON players(overall);
    CREATE INDEX IF NOT EXISTS idx_players_is_overseas ON players(is_overseas);
    CREATE INDEX IF NOT EXISTS idx_players_wants_to_leave ON players(wants_to_leave);

    CREATE TABLE IF NOT EXISTS coaches (
      staff_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      team TEXT NOT NULL,
      role TEXT NOT NULL,
      nationality TEXT NOT NULL,
      quality_rating TEXT NOT NULL,
      quality_num INTEGER NOT NULL,
      experience_rating TEXT NOT NULL,
      experience_num INTEGER NOT NULL,
      salary_cr REAL NOT NULL,
      tactical_style TEXT NOT NULL,
      special_bonus TEXT NOT NULL,
      former_player_dept TEXT NOT NULL DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_coaches_team ON coaches(team);
    CREATE INDEX IF NOT EXISTS idx_coaches_role ON coaches(role);

    CREATE TABLE IF NOT EXISTS rivalries (
      team_a TEXT NOT NULL,
      team_b TEXT NOT NULL,
      intensity INTEGER NOT NULL,
      PRIMARY KEY (team_a, team_b)
    );

    CREATE TABLE IF NOT EXISTS manager_profile (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      gender TEXT NOT NULL,
      avatar_id TEXT NOT NULL DEFAULT 'm1',
      outfit_id TEXT NOT NULL DEFAULT 'black_suit_red_tie',
      club_id TEXT NOT NULL,
      reputation INTEGER DEFAULT 75,
      director_rating INTEGER DEFAULT 50,
      director_level INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS season_state (
      id INTEGER PRIMARY KEY,
      season_number INTEGER NOT NULL,
      current_day INTEGER NOT NULL,
      current_date TEXT NOT NULL,
      phase TEXT NOT NULL,
      retention_submitted INTEGER DEFAULT 0,
      auction_completed INTEGER DEFAULT 0,
      pre_trade_warned INTEGER DEFAULT 0,
      post_trade_warned INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS fixtures (
      match_id TEXT PRIMARY KEY,
      day INTEGER NOT NULL,
      home_team TEXT NOT NULL,
      away_team TEXT NOT NULL,
      stage TEXT NOT NULL,
      played INTEGER DEFAULT 0,
      home_score TEXT DEFAULT '',
      away_score TEXT DEFAULT '',
      winner TEXT DEFAULT '',
      scorecard_json TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_fixtures_day ON fixtures(day);

    CREATE TABLE IF NOT EXISTS transfer_offers (
      offer_id TEXT PRIMARY KEY,
      day INTEGER NOT NULL,
      from_club TEXT NOT NULL,
      to_club TEXT NOT NULL,
      offered_player_ids TEXT NOT NULL,
      requested_player_id TEXT NOT NULL,
      cash_cr REAL DEFAULT 0.0,
      status TEXT NOT NULL,
      ai_reason TEXT NOT NULL,
      expires_day INTEGER NOT NULL DEFAULT 999,
      expires_on_date TEXT NOT NULL DEFAULT '',
      extensions_used INTEGER DEFAULT 0,
      snoozed INTEGER DEFAULT 0,
      counter_json TEXT
    );

    CREATE TABLE IF NOT EXISTS inbox_messages (
      id TEXT PRIMARY KEY,
      day INTEGER NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      action_payload TEXT
    );

    CREATE TABLE IF NOT EXISTS player_listings (
      listing_id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      club_name TEXT NOT NULL,
      mode TEXT NOT NULL,
      day_listed INTEGER NOT NULL,
      resolve_day INTEGER NOT NULL,
      resolved INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS scout_assignments (
      assignment_id TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL,
      club TEXT NOT NULL,
      region TEXT NOT NULL,
      target_role TEXT NOT NULL,
      mission_type TEXT NOT NULL DEFAULT 'YOUTH',
      start_day INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      return_day INTEGER NOT NULL,
      return_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS scouted_auction_players (
      player_id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL,
      club_id TEXT NOT NULL,
      scout_name TEXT NOT NULL,
      fit_reason TEXT DEFAULT '',
      potential_snapshot INTEGER,
      discovered_day INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'DISCOVERED'
    );

    CREATE TABLE IF NOT EXISTS scout_prospects (
      prospect_id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL,
      club TEXT NOT NULL,
      name TEXT NOT NULL,
      nationality TEXT NOT NULL,
      is_overseas INTEGER DEFAULT 0,
      age INTEGER NOT NULL,
      role TEXT NOT NULL,
      sub_role TEXT NOT NULL,
      archetype TEXT NOT NULL,
      overall INTEGER NOT NULL,
      bat INTEGER NOT NULL,
      bowl INTEGER NOT NULL,
      field INTEGER NOT NULL,
      aggression INTEGER NOT NULL,
      potential INTEGER NOT NULL,
      potential_display TEXT NOT NULL,
      attribute TEXT NOT NULL,
      special_attribute TEXT NOT NULL,
      scout_verdict TEXT NOT NULL,
      ai_interest_count INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'UNREVIEWED'
    );

    CREATE TABLE IF NOT EXISTS season_player_stats (
      season_number INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      player_name TEXT NOT NULL,
      club TEXT NOT NULL,
      short_code TEXT NOT NULL,
      matches INTEGER DEFAULT 0,
      innings_bat INTEGER DEFAULT 0,
      runs INTEGER DEFAULT 0,
      balls_faced INTEGER DEFAULT 0,
      fours INTEGER DEFAULT 0,
      sixes INTEGER DEFAULT 0,
      highest_score INTEGER DEFAULT 0,
      wickets INTEGER DEFAULT 0,
      overs_bowled REAL DEFAULT 0.0,
      runs_conceded INTEGER DEFAULT 0,
      best_wickets INTEGER DEFAULT 0,
      best_runs_conceded INTEGER DEFAULT 0,
      PRIMARY KEY (season_number, player_id)
    );
    CREATE INDEX IF NOT EXISTS idx_sps_season_runs ON season_player_stats(season_number, runs DESC);
    CREATE INDEX IF NOT EXISTS idx_sps_season_wickets ON season_player_stats(season_number, wickets DESC);

    CREATE TABLE IF NOT EXISTS season_history (
      season_number INTEGER PRIMARY KEY,
      champion_team TEXT NOT NULL,
      champion_code TEXT NOT NULL,
      runner_up_team TEXT NOT NULL,
      runner_up_code TEXT NOT NULL,
      final_margin TEXT NOT NULL,
      final_scoreline TEXT NOT NULL,
      orange_cap_player TEXT NOT NULL,
      orange_cap_team TEXT NOT NULL,
      orange_cap_code TEXT NOT NULL,
      orange_cap_runs INTEGER DEFAULT 0,
      purple_cap_player TEXT NOT NULL,
      purple_cap_team TEXT NOT NULL,
      purple_cap_code TEXT NOT NULL,
      purple_cap_wickets INTEGER DEFAULT 0,
      mvp_player TEXT NOT NULL,
      mvp_team TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auction_targets (
      player_id TEXT PRIMARY KEY,
      club_id TEXT NOT NULL,
      max_bid_cr REAL NOT NULL,
      note TEXT DEFAULT '',
      created_season INTEGER DEFAULT 1
    );
  `);
}

function generateFourteenRounds(teamNames) {
  const n = teamNames.length;
  const arr = [...teamNames];
  const baseRounds = [];

  for (let r = 0; r < n - 1; r++) {
    const matches = [];
    for (let i = 0; i < n / 2; i++) {
      const t1 = arr[i];
      const t2 = arr[n - 1 - i];
      const flip = (r + i) % 2 === 1;
      matches.push(flip ? [t2, t1] : [t1, t2]);
    }
    baseRounds.push(matches);
    const last = arr.pop();
    arr.splice(1, 0, last);
  }

  // 9 base rounds (45 matches) + 5 reversed rounds from rounds 0..4 (25 matches) = 70 matches (14 per team)
  const extraRounds = baseRounds.slice(0, 5).map((matches) =>
    matches.map(([home, away]) => [away, home])
  );

  return [...baseRounds, ...extraRounds];
}

export function buildSeasonFixtures(teams, seasonNumber = 1) {
  const a = getCalendarAnchors(seasonNumber);
  const teamNames = teams.map((t) => t.team_name);
  const rounds = generateFourteenRounds(teamNames);
  const fixtures = [];
  let matchIdx = 1;
  const spanDays = Math.max(26, a.LEAGUE_END_DAY - a.SEASON_START_DAY - 2);

  rounds.forEach((matches, roundIdx) => {
    const baseDay = a.SEASON_START_DAY + Math.round((roundIdx / 13) * spanDays);
    matches.forEach(([home, away], mIdx) => {
      const dayOffset = mIdx < 2 ? 0 : mIdx < 4 ? 1 : 2;
      fixtures.push({
        match_id: `M${String(matchIdx++).padStart(3, '0')}`,
        day: baseDay + dayOffset,
        home_team: home,
        away_team: away,
        stage: 'League',
        played: 0,
        home_score: '',
        away_score: '',
        winner: '',
        scorecard_json: null,
      });
    });
  });

  fixtures.push(
    {
      match_id: 'PO-Q1',
      day: a.Q1_DAY,
      home_team: 'TBD (1st)',
      away_team: 'TBD (2nd)',
      stage: 'Qualifier 1',
      played: 0,
      home_score: '',
      away_score: '',
      winner: '',
      scorecard_json: null,
    },
    {
      match_id: 'PO-EL',
      day: a.EL_DAY,
      home_team: 'TBD (3rd)',
      away_team: 'TBD (4th)',
      stage: 'Eliminator',
      played: 0,
      home_score: '',
      away_score: '',
      winner: '',
      scorecard_json: null,
    },
    {
      match_id: 'PO-Q2',
      day: a.Q2_DAY,
      home_team: 'TBD (Loser Q1)',
      away_team: 'TBD (Winner Elim)',
      stage: 'Qualifier 2',
      played: 0,
      home_score: '',
      away_score: '',
      winner: '',
      scorecard_json: null,
    },
    {
      match_id: 'PO-FIN',
      day: a.FINAL_DAY,
      home_team: 'TBD (Winner Q1)',
      away_team: 'TBD (Winner Q2)',
      stage: 'Final',
      played: 0,
      home_score: '',
      away_score: '',
      winner: '',
      scorecard_json: null,
    }
  );

  return fixtures;
}

function migrateAndAcceptCandidate(candidate) {
  // Non-destructive column guard for players lock fields
  const colsStmt = candidate.prepare('PRAGMA table_info(players)');
  const colNames = new Set();
  while (colsStmt.step()) {
    colNames.add(String(colsStmt.getAsObject().name));
  }
  colsStmt.free();
  if (!colNames.has('recently_acquired')) {
    candidate.run('ALTER TABLE players ADD COLUMN recently_acquired INTEGER DEFAULT 0');
  }
  if (!colNames.has('acquired_season')) {
    candidate.run('ALTER TABLE players ADD COLUMN acquired_season INTEGER DEFAULT 0');
  }
  if (!colNames.has('is_retired')) {
    candidate.run('ALTER TABLE players ADD COLUMN is_retired INTEGER DEFAULT 0');
  }
  if (!colNames.has('retired_season')) {
    candidate.run('ALTER TABLE players ADD COLUMN retired_season INTEGER DEFAULT 0');
  }
  if (!colNames.has('scouted_prospect')) {
    candidate.run('ALTER TABLE players ADD COLUMN scouted_prospect INTEGER DEFAULT 0');
  }
  if (!colNames.has('is_capped')) {
    candidate.run('ALTER TABLE players ADD COLUMN is_capped INTEGER DEFAULT 1');
    candidate.run(
      "UPDATE players SET is_capped = CASE WHEN is_overseas = 1 OR hidden_note = 'Legend' OR overall >= 80 OR (age >= 30 AND base_price_cr >= 1.0) THEN 1 ELSE 0 END"
    );
  }
  if (!colNames.has('captain_matches')) {
    candidate.run('ALTER TABLE players ADD COLUMN captain_matches INTEGER DEFAULT 0');
  }
  if (!colNames.has('captain_wins')) {
    candidate.run('ALTER TABLE players ADD COLUMN captain_wins INTEGER DEFAULT 0');
  }

  // One-time non-destructive migration from legacy single archetypes to the 8 canonical multi-valued roles
  const metaStmt = candidate.prepare("SELECT value FROM db_meta WHERE key = 'roles_v2_migrated'");
  const hasRolesV2 = metaStmt.step();
  metaStmt.free();
  if (!hasRolesV2) {
    const pStmt = candidate.prepare('SELECT player_id, role, sub_role, archetype FROM players');
    const updates = [];
    while (pStmt.step()) {
      const row = pStmt.getAsObject();
      const norm = formatRoleTags(parseRoleTags(row)) || 'Anchor';
      const primary =
        formatRoleTags(parseRoleTags({ sub_role: row.sub_role, archetype: row.sub_role || row.archetype }))
          .split(',')[0]
          ?.trim() || 'Anchor';
      updates.push([norm, primary, row.player_id]);
    }
    pStmt.free();
    for (const [norm, primary, pid] of updates) {
      candidate.run('UPDATE players SET archetype = ?, sub_role = ? WHERE player_id = ?', [
        norm,
        primary,
        pid,
      ]);
    }
    candidate.run("INSERT OR REPLACE INTO db_meta (key, value) VALUES ('roles_v2_migrated', '1')");
  }

  // Non-destructive migration adding Wicketkeeper canonical tag to WK players/prospects
  const wkMetaStmt = candidate.prepare("SELECT value FROM db_meta WHERE key = 'roles_v3_wk_migrated'");
  const hasRolesV3 = wkMetaStmt.step();
  wkMetaStmt.free();
  if (!hasRolesV3) {
    const wkStmt = candidate.prepare("SELECT player_id, role, sub_role, archetype FROM players WHERE role = 'Wicketkeeper'");
    const wkUpdates = [];
    while (wkStmt.step()) {
      const row = wkStmt.getAsObject();
      const existing = parseRoleTags({ sub_role: row.sub_role, archetype: row.archetype }).filter((t) => t !== 'Wicketkeeper');
      const norm = formatRoleTags(['Wicketkeeper', ...existing]) || 'Wicketkeeper, Anchor';
      wkUpdates.push([norm, row.player_id]);
    }
    wkStmt.free();
    for (const [norm, pid] of wkUpdates) {
      candidate.run('UPDATE players SET archetype = ? WHERE player_id = ?', [norm, pid]);
    }

    try {
      const spStmt = candidate.prepare("SELECT prospect_id, role, sub_role, archetype FROM scout_prospects WHERE role = 'Wicketkeeper'");
      const spUpdates = [];
      while (spStmt.step()) {
        const row = spStmt.getAsObject();
        const existing = parseRoleTags({ sub_role: row.sub_role, archetype: row.archetype }).filter((t) => t !== 'Wicketkeeper');
        const norm = formatRoleTags(['Wicketkeeper', ...existing]) || 'Wicketkeeper, Anchor';
        spUpdates.push([norm, row.prospect_id]);
      }
      spStmt.free();
      for (const [norm, spId] of spUpdates) {
        candidate.run('UPDATE scout_prospects SET archetype = ? WHERE prospect_id = ?', [norm, spId]);
      }
    } catch {
      // Ignore if scout_prospects doesn't exist yet on older snapshots
    }
    candidate.run("INSERT OR REPLACE INTO db_meta (key, value) VALUES ('roles_v3_wk_migrated', '1')");
  }

  // Non-destructive migration ensuring All-Rounders carry explicit bowling tag & sub_role
  const arMetaStmt = candidate.prepare("SELECT value FROM db_meta WHERE key = 'roles_v4_ar_bowl_migrated'");
  const hasRolesV4 = arMetaStmt.step();
  arMetaStmt.free();
  if (!hasRolesV4) {
    const bowlTags = ['Medium Pacer', 'Fast Bowler', 'Off Spinner', 'Leg Spinner'];
    const arBowlOverrides = new Map([
      ['Shivam Dubey', 'Medium Pacer'],
      ['Jacob Bethelle', 'Off Spinner'],
      ['Vihaan Malhotrra', 'Off Spinner'],
      ['Kanishk Chouhaan', 'Off Spinner'],
      ['Rahul Tewatiya', 'Leg Spinner'],
      ['Musheer Khaun', 'Off Spinner'],
      ['Deepak Hoodaa', 'Off Spinner'],
    ]);
    const arStmt = candidate.prepare("SELECT player_id, name, role, sub_role, archetype FROM players WHERE role = 'All-Rounder'");
    const arUpdates = [];
    while (arStmt.step()) {
      const row = arStmt.getAsObject();
      let tags = parseRoleTags({ sub_role: row.sub_role, archetype: row.archetype });
      const forced = arBowlOverrides.get(row.name);
      if (forced) {
        tags = tags.filter((t) => !bowlTags.includes(t));
        tags.push(forced);
      }
      const bowlTag = tags.find((t) => bowlTags.includes(t)) || 'Medium Pacer';
      if (!tags.includes(bowlTag)) tags.push(bowlTag);
      if (!tags.includes('All Rounder')) tags.unshift('All Rounder');
      arUpdates.push([formatRoleTags(tags), bowlTag, row.player_id]);
    }
    arStmt.free();
    for (const [normArch, bowlSub, pid] of arUpdates) {
      candidate.run('UPDATE players SET archetype = ?, sub_role = ? WHERE player_id = ?', [
        normArch,
        bowlSub,
        pid,
      ]);
    }
    candidate.run("INSERT OR REPLACE INTO db_meta (key, value) VALUES ('roles_v4_ar_bowl_migrated', '1')");
  }

  const coachColsStmt = candidate.prepare('PRAGMA table_info(coaches)');
  const coachColNames = new Set();
  while (coachColsStmt.step()) {
    coachColNames.add(String(coachColsStmt.getAsObject().name));
  }
  coachColsStmt.free();
  if (!coachColNames.has('former_player_dept')) {
    candidate.run("ALTER TABLE coaches ADD COLUMN former_player_dept TEXT NOT NULL DEFAULT ''");
  }

  const teamColsStmt = candidate.prepare('PRAGMA table_info(teams)');
  const teamColNames = new Set();
  while (teamColsStmt.step()) {
    teamColNames.add(String(teamColsStmt.getAsObject().name));
  }
  teamColsStmt.free();
  if (!teamColNames.has('captain_player_id')) {
    candidate.run("ALTER TABLE teams ADD COLUMN captain_player_id TEXT DEFAULT ''");
  }
  if (!teamColNames.has('regular_captain_player_id')) {
    candidate.run("ALTER TABLE teams ADD COLUMN regular_captain_player_id TEXT DEFAULT ''");
    candidate.run(
      "UPDATE teams SET regular_captain_player_id = captain_player_id WHERE COALESCE(regular_captain_player_id, '') = ''"
    );
  }

  const mgrColsStmt = candidate.prepare('PRAGMA table_info(manager_profile)');
  const mgrColNames = new Set();
  while (mgrColsStmt.step()) {
    mgrColNames.add(String(mgrColsStmt.getAsObject().name));
  }
  mgrColsStmt.free();
  if (!mgrColNames.has('avatar_id')) {
    candidate.run("ALTER TABLE manager_profile ADD COLUMN avatar_id TEXT NOT NULL DEFAULT 'm1'");
  }
  if (!mgrColNames.has('outfit_id')) {
    candidate.run(
      "ALTER TABLE manager_profile ADD COLUMN outfit_id TEXT NOT NULL DEFAULT 'black_suit_red_tie'"
    );
  }

  candidate.run(`
    CREATE TABLE IF NOT EXISTS player_listings (
      listing_id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      club_name TEXT NOT NULL,
      mode TEXT NOT NULL,
      day_listed INTEGER NOT NULL,
      resolve_day INTEGER NOT NULL,
      resolved INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS scout_assignments (
      assignment_id TEXT PRIMARY KEY,
      staff_id TEXT NOT NULL,
      club TEXT NOT NULL,
      region TEXT NOT NULL,
      target_role TEXT NOT NULL,
      mission_type TEXT NOT NULL DEFAULT 'YOUTH',
      start_day INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      return_day INTEGER NOT NULL,
      return_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS scouted_auction_players (
      player_id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL,
      club_id TEXT NOT NULL,
      scout_name TEXT NOT NULL,
      fit_reason TEXT DEFAULT '',
      potential_snapshot INTEGER,
      discovered_day INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'DISCOVERED'
    );

    CREATE TABLE IF NOT EXISTS scout_prospects (
      prospect_id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL,
      club TEXT NOT NULL,
      name TEXT NOT NULL,
      nationality TEXT NOT NULL,
      is_overseas INTEGER DEFAULT 0,
      age INTEGER NOT NULL,
      role TEXT NOT NULL,
      sub_role TEXT NOT NULL,
      archetype TEXT NOT NULL,
      overall INTEGER NOT NULL,
      bat INTEGER NOT NULL,
      bowl INTEGER NOT NULL,
      field INTEGER NOT NULL,
      aggression INTEGER NOT NULL,
      potential INTEGER NOT NULL,
      potential_display TEXT NOT NULL,
      attribute TEXT NOT NULL,
      special_attribute TEXT NOT NULL,
      scout_verdict TEXT NOT NULL,
      ai_interest_count INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'UNREVIEWED'
    );

    CREATE TABLE IF NOT EXISTS season_player_stats (
      season_number INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      player_name TEXT NOT NULL,
      club TEXT NOT NULL,
      short_code TEXT NOT NULL,
      matches INTEGER DEFAULT 0,
      innings_bat INTEGER DEFAULT 0,
      runs INTEGER DEFAULT 0,
      balls_faced INTEGER DEFAULT 0,
      fours INTEGER DEFAULT 0,
      sixes INTEGER DEFAULT 0,
      highest_score INTEGER DEFAULT 0,
      wickets INTEGER DEFAULT 0,
      overs_bowled REAL DEFAULT 0.0,
      runs_conceded INTEGER DEFAULT 0,
      best_wickets INTEGER DEFAULT 0,
      best_runs_conceded INTEGER DEFAULT 0,
      PRIMARY KEY (season_number, player_id)
    );
    CREATE INDEX IF NOT EXISTS idx_sps_season_runs ON season_player_stats(season_number, runs DESC);
    CREATE INDEX IF NOT EXISTS idx_sps_season_wickets ON season_player_stats(season_number, wickets DESC);

    CREATE TABLE IF NOT EXISTS season_history (
      season_number INTEGER PRIMARY KEY,
      champion_team TEXT NOT NULL,
      champion_code TEXT NOT NULL,
      runner_up_team TEXT NOT NULL,
      runner_up_code TEXT NOT NULL,
      final_margin TEXT NOT NULL,
      final_scoreline TEXT NOT NULL,
      orange_cap_player TEXT NOT NULL,
      orange_cap_team TEXT NOT NULL,
      orange_cap_code TEXT NOT NULL,
      orange_cap_runs INTEGER DEFAULT 0,
      purple_cap_player TEXT NOT NULL,
      purple_cap_team TEXT NOT NULL,
      purple_cap_code TEXT NOT NULL,
      purple_cap_wickets INTEGER DEFAULT 0,
      mvp_player TEXT NOT NULL,
      mvp_team TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auction_targets (
      player_id TEXT PRIMARY KEY,
      club_id TEXT NOT NULL,
      max_bid_cr REAL NOT NULL,
      note TEXT DEFAULT '',
      created_season INTEGER DEFAULT 1
    );
  `);

  const saColsStmt = candidate.prepare('PRAGMA table_info(scout_assignments)');
  const saColNames = new Set();
  while (saColsStmt.step()) {
    saColNames.add(String(saColsStmt.getAsObject().name));
  }
  saColsStmt.free();
  if (!saColNames.has('mission_type')) {
    candidate.run("ALTER TABLE scout_assignments ADD COLUMN mission_type TEXT NOT NULL DEFAULT 'YOUTH'");
  }

  pruneExcessPlayersOnDb(candidate, 350);
  dbInstance = candidate;
}

function pruneExcessPlayersOnDb(db, maxActivePlayers = 350) {
  if (!db) return 0;
  const cntStmt = db.prepare('SELECT COUNT(*) AS cnt FROM players WHERE COALESCE(is_retired, 0) = 0');
  let activeCount = 0;
  if (cntStmt.step()) {
    activeCount = Number(cntStmt.getAsObject().cnt || 0);
  }
  cntStmt.free();
  if (activeCount <= maxActivePlayers) return 0;

  const excess = activeCount - maxActivePlayers;
  const pickStmt = db.prepare(
    `SELECT player_id FROM players
     WHERE club = 'Auction Pool' AND COALESCE(is_retired, 0) = 0
     ORDER BY overall ASC,
              COALESCE(potential, overall) ASC,
              CASE WHEN hidden_note IN ('Legend', 'Wonderkid') THEN 1 ELSE 0 END ASC,
              COALESCE(scouted_prospect, 0) ASC,
              age DESC,
              player_id ASC
     LIMIT ?`
  );
  pickStmt.bind([excess]);
  const victims = [];
  while (pickStmt.step()) {
    victims.push(String(pickStmt.getAsObject().player_id));
  }
  pickStmt.free();

  for (const pid of victims) {
    db.run('DELETE FROM players WHERE player_id = ?', [pid]);
  }
  return victims.length;
}

export function pruneExcessAuctionPoolPlayersInDb(maxActivePlayers = 350) {
  if (!dbInstance) return 0;
  return pruneExcessPlayersOnDb(dbInstance, maxActivePlayers);
}

export async function initDatabaseFromBlob(snapshot) {
  if (!snapshot || snapshot.length === 0) return false;
  const SQL = await ensureSqlJs();
  try {
    const candidate = new SQL.Database(snapshot);
    const stmt = candidate.prepare("SELECT value FROM db_meta WHERE key = 'db_version'");
    let version = 0;
    if (stmt.step()) {
      version = parseInt(stmt.getAsObject().value, 10) || 0;
    }
    stmt.free();

    if (version !== DB_VERSION) {
      candidate.close();
      return false;
    }

    migrateAndAcceptCandidate(candidate);
    return true;
  } catch {
    return false;
  }
}

export async function initDatabaseFromSaved() {
  const snapshot = await loadDbSnapshotFromIndexedDB();
  if (!snapshot) return false;
  const ok = await initDatabaseFromBlob(snapshot);
  if (!ok) {
    await clearDbInIndexedDB();
  }
  return ok;
}

export async function createNewCareerDatabase({
  teams,
  players,
  coaches,
  managerName,
  managerGender,
  avatarId = managerGender === 'Female' ? 'f1' : 'm1',
  outfitId = 'black_suit_red_tie',
  userTeamId,
}) {
  const SQL = await ensureSqlJs();
  dbInstance = new SQL.Database();
  createSchema(dbInstance);

  const clonedPlayers = players
    .filter((p) => p.nationality.toLowerCase() !== 'pakistan')
    .map((p) => ({ ...p }));

  const defaultCaptainByTeam = new Map();
  for (const team of teams) {
    const teamSquad = clonedPlayers.filter((p) => p.club === team.team_name);
    const orderedXI = pickBestPlayingXI(teamSquad);
    const orderMap = new Map(orderedXI.map((p, idx) => [p.player_id, idx + 1]));
    for (const p of teamSquad) {
      const ord = orderMap.get(p.player_id);
      p.inPlayingXI = Boolean(ord);
      p.xiOrder = ord ?? 99;
    }
    const defCap = pickDefaultCaptain(teamSquad);
    defaultCaptainByTeam.set(team.team_name, defCap?.player_id ?? '');
  }

  const fixtures = buildSeasonFixtures(teams, 1);
  const userTeam = teams.find((t) => t.team_id === userTeamId) || teams[0];

  dbInstance.run('BEGIN TRANSACTION');
  try {
    dbInstance.run("INSERT INTO db_meta (key, value) VALUES ('db_version', ?)", [
      String(DB_VERSION),
    ]);

    const insertTeam = dbInstance.prepare(`
      INSERT INTO teams VALUES (
        ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,
        0,0,0,0,0.0,0,0.0,?,?,?,?
      )
    `);
    for (const t of teams) {
      const teamPayroll = coaches
        .filter((c) => c.team === t.team_name)
        .reduce((sum, c) => sum + Number(c.salary_cr || 0), 0);
      const normalizedWealth =
        t.club_wealth_cr > 100
          ? Number(
              (
                16.0 +
                ((Math.max(340, Math.min(480, t.club_wealth_cr)) - 340) / 140) * 6.0
              ).toFixed(2)
            )
          : t.club_wealth_cr;
      const normalizedStaffCap =
        t.staff_facilities_budget_cr > 28
          ? Number((teamPayroll + 6.0).toFixed(2))
          : t.staff_facilities_budget_cr;

      insertTeam.run([
        t.team_id,
        t.team_name,
        t.short_code,
        t.home_ground,
        t.primary_color,
        t.secondary_color,
        t.titles_won,
        t.auction_salary_cap_cr,
        t.remaining_purse_cr,
        t.current_squad_size,
        t.overseas_players,
        normalizedWealth,
        normalizedStaffCap,
        t.training_facility_lvl,
        t.youth_academy_lvl,
        t.analytics_facility_lvl,
        t.medical_facility_lvl,
        t.fan_base_rating,
        t.club_reputation,
        t.max_squad_size,
        t.max_overseas,
        t.slots_available,
        t.overseas_slots_available,
        t.fan_confidence,
        t.board_confidence,
        defaultCaptainByTeam.get(t.team_name) || '',
        defaultCaptainByTeam.get(t.team_name) || '',
      ]);
    }
    insertTeam.free();

    const insertPlayer = dbInstance.prepare(`
      INSERT INTO players VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `);
    for (const p of clonedPlayers) {
      insertPlayer.run([
        p.player_id,
        p.name,
        p.role,
        p.sub_role,
        p.archetype,
        p.nationality,
        p.is_overseas ? 1 : 0,
        p.age,
        p.club,
        p.overall,
        p.bat,
        p.bowl,
        p.field,
        p.aggression,
        p.potential,
        p.attribute,
        p.special_attribute,
        p.morale_status,
        p.morale,
        p.form,
        p.fan_likeness,
        p.current_salary_cr,
        p.base_price_cr,
        p.contract_years,
        p.injury_status,
        p.hidden_note,
        p.aging_decay_multiplier,
        p.wantsToLeave ? 1 : 0,
        p.transferRequestRejected ? 1 : 0,
        p.isTransferListed ? 1 : 0,
        p.isScouted ? 1 : 0,
        p.inPlayingXI ? 1 : 0,
        p.xiOrder ?? 99,
        p.jersey_number ?? 18,
        0,
        p.recently_acquired ? 1 : 0,
        p.acquired_season ?? 0,
        p.is_retired ? 1 : 0,
        p.retired_season ?? 0,
        p.scouted_prospect ? 1 : 0,
        p.is_capped ? 1 : 0,
        0,
        0,
      ]);
    }
    insertPlayer.free();

    const insertCoach = dbInstance.prepare(`
      INSERT INTO coaches VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    `);
    for (const c of coaches) {
      insertCoach.run([
        c.staff_id,
        c.name,
        c.team,
        c.role,
        c.nationality,
        c.quality_rating,
        c.quality_num,
        c.experience_rating,
        c.experience_num,
        c.salary_cr,
        c.tactical_style,
        c.special_bonus,
        c.former_player_dept || '',
      ]);
    }
    insertCoach.free();

    const pairMap = new Map();
    for (const [a, b, val] of RIVALRY_PAIRS) {
      pairMap.set(`${a}|${b}`, val);
      pairMap.set(`${b}|${a}`, val);
    }
    const insertRivalry = dbInstance.prepare(
      'INSERT INTO rivalries (team_a, team_b, intensity) VALUES (?, ?, ?)'
    );
    for (const ta of teams) {
      for (const tb of teams) {
        if (ta.team_name === tb.team_name) continue;
        const intensity = pairMap.get(`${ta.team_name}|${tb.team_name}`) ?? 20;
        insertRivalry.run([ta.team_name, tb.team_name, intensity]);
      }
    }
    insertRivalry.free();

    dbInstance.run(
      'INSERT INTO manager_profile (id, name, gender, avatar_id, outfit_id, club_id, reputation, director_rating, director_level) VALUES (1, ?, ?, ?, ?, ?, ?, 50, 1)',
      [
        managerName.trim() || 'Director',
        managerGender,
        avatarId,
        outfitId,
        userTeam.team_id,
        userTeam.club_reputation,
      ]
    );

    const startDate = dayToDateString(1, 1);
    dbInstance.run(
      'INSERT INTO season_state (id, season_number, current_day, current_date, phase, retention_submitted, auction_completed, pre_trade_warned, post_trade_warned) VALUES (1, 1, 1, ?, ?, 0, 0, 0, 0)',
      [startDate, 'Pre-Auction Trade Window']
    );

    const insertFixture = dbInstance.prepare(
      'INSERT INTO fixtures VALUES (?,?,?,?,?,?,?,?,?,?)'
    );
    for (const f of fixtures) {
      insertFixture.run([
        f.match_id,
        f.day,
        f.home_team,
        f.away_team,
        f.stage,
        f.played,
        f.home_score,
        f.away_score,
        f.winner,
        f.scorecard_json,
      ]);
    }
    insertFixture.free();

    dbInstance.run(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, 1, ?, ?, ?, 0, NULL)',
      [
        `welcome-${Date.now()}`,
        `Welcome to ${userTeam.team_name}, ${managerName.trim() || 'Director'}!`,
        `You take charge of the ${userTeam.current_squad_size}-man ${userTeam.team_name} squad (${userTeam.overseas_players} OS, ₹${userTeam.remaining_purse_cr.toFixed(2)} Cr Purse left) on Nov 1, 2026.\n\n• Pre-Auction Trade Window: Nov 1 – Dec 9, 2026\n• Retention Deadline Day: November 17, 2026\n• Player Auction Day: December 16, 2026\n• Post-Auction Trade Window: Dec 17, 2026 – Feb 10, 2027\n• IPL Season & Playoffs: March 10 – May 15, 2027`,
        'BOARD',
      ]
    );

    dbInstance.run("INSERT OR REPLACE INTO db_meta (key, value) VALUES ('tutorial_step', 'ask')");
    dbInstance.run("INSERT OR REPLACE INTO db_meta (key, value) VALUES ('tutorial_anchor_day', '0')");

    pruneExcessPlayersOnDb(dbInstance, 350);
    dbInstance.run('COMMIT');
  } catch (err) {
    dbInstance.run('ROLLBACK');
    throw err;
  }

  await persistDb();
}

export function mapTeamRow(r) {
  return {
    ...r,
    titles_won: Number(r.titles_won),
    auction_salary_cap_cr: Number(r.auction_salary_cap_cr),
    remaining_purse_cr: Number(r.remaining_purse_cr),
    current_squad_size: Number(r.current_squad_size),
    overseas_players: Number(r.overseas_players),
    club_wealth_cr: Number(r.club_wealth_cr),
    staff_facilities_budget_cr: Number(r.staff_facilities_budget_cr),
    training_facility_lvl: Number(r.training_facility_lvl),
    youth_academy_lvl: Number(r.youth_academy_lvl),
    analytics_facility_lvl: Number(r.analytics_facility_lvl),
    medical_facility_lvl: Number(r.medical_facility_lvl),
    fan_base_rating: Number(r.fan_base_rating),
    club_reputation: Number(r.club_reputation),
    max_squad_size: Number(r.max_squad_size),
    max_overseas: Number(r.max_overseas),
    slots_available: Number(r.slots_available),
    overseas_slots_available: Number(r.overseas_slots_available),
    wins: Number(r.wins || 0),
    losses: Number(r.losses || 0),
    points: Number(r.points || 0),
    runs_for: Number(r.runs_for || 0),
    overs_for: Number(r.overs_for || 0),
    runs_against: Number(r.runs_against || 0),
    overs_against: Number(r.overs_against || 0),
    fan_confidence: Number(r.fan_confidence ?? 78),
    board_confidence: Number(r.board_confidence ?? 80),
    captain_player_id: String(r.captain_player_id || ''),
    regular_captain_player_id: String(r.regular_captain_player_id || r.captain_player_id || ''),
  };
}

export function mapPlayerRow(r) {
  const normalizedArch =
    formatRoleTags(
      parseRoleTags({
        role: r.role,
        sub_role: r.sub_role,
        archetype: r.archetype,
      })
    ) || 'Anchor';
  return {
    ...r,
    archetype: normalizedArch,
    is_overseas: Boolean(r.is_overseas),
    age: Number(r.age),
    overall: Number(r.overall),
    bat: Number(r.bat),
    bowl: Number(r.bowl),
    field: Number(r.field),
    aggression: Number(r.aggression),
    potential: r.potential === null || r.potential === undefined ? null : Number(r.potential),
    morale: Number(r.morale),
    form: Number(r.form),
    fan_likeness: Number(r.fan_likeness),
    current_salary_cr: Number(r.current_salary_cr),
    base_price_cr: Number(r.base_price_cr),
    contract_years: Number(r.contract_years),
    aging_decay_multiplier: Number(r.aging_decay_multiplier),
    wantsToLeave: Boolean(r.wants_to_leave),
    transferRequestRejected: Boolean(r.transfer_request_rejected),
    isTransferListed: Boolean(r.is_transfer_listed),
    isScouted: Boolean(r.is_scouted),
    inPlayingXI: Boolean(r.in_playing_xi),
    xiOrder: Number(r.xi_order ?? 99),
    jersey_number: Number(r.jersey_number ?? 18),
    injuredMatchesLeft: Number(r.injured_matches_left || 0),
    recently_acquired: Boolean(r.recently_acquired),
    acquired_season: Number(r.acquired_season || 0),
    is_retired: Boolean(r.is_retired),
    retired_season: Number(r.retired_season || 0),
    scouted_prospect: Boolean(r.scouted_prospect),
    is_capped:
      r.is_capped === undefined || r.is_capped === null
        ? Boolean(r.is_overseas) ||
          String(r.hidden_note || '') === 'Legend' ||
          Number(r.overall) >= 80
        : Boolean(Number(r.is_capped)),
    captain_matches: Number(r.captain_matches || 0),
    captain_wins: Number(r.captain_wins || 0),
  };
}

export function loadAllStateFromDb() {
  const teams = queryAll('SELECT * FROM teams ORDER BY team_id ASC').map(mapTeamRow);
  const players = queryAll(
    'SELECT * FROM players WHERE COALESCE(is_retired, 0) = 0 ORDER BY overall DESC, player_id ASC'
  ).map(mapPlayerRow);
  const coaches = queryAll('SELECT * FROM coaches ORDER BY quality_num DESC, staff_id ASC').map((c) => ({
    ...c,
    quality_num: Number(c.quality_num),
    experience_num: Number(c.experience_num),
    salary_cr: Number(c.salary_cr),
    former_player_dept: String(c.former_player_dept || ''),
  }));
  const rivalries = queryAll('SELECT * FROM rivalries');
  const rawManager = queryOne('SELECT * FROM manager_profile WHERE id = 1');
  const manager = rawManager
    ? {
        ...rawManager,
        avatar_id: String(
          rawManager.avatar_id || (rawManager.gender === 'Female' ? 'f1' : 'm1')
        ),
        outfit_id: String(rawManager.outfit_id || 'black_suit_red_tie'),
        reputation: Number(rawManager.reputation ?? 75),
        director_rating: Number(rawManager.director_rating ?? 50),
        director_level: Number(rawManager.director_level ?? 1),
      }
    : null;
  const rawSeason = queryOne('SELECT * FROM season_state WHERE id = 1');
  const season = rawSeason
    ? {
        ...rawSeason,
        season_number: Number(rawSeason.season_number ?? 1),
        current_day: Number(rawSeason.current_day ?? 1),
        retention_submitted: Boolean(rawSeason.retention_submitted),
        auction_completed: Boolean(rawSeason.auction_completed),
        pre_trade_warned: Boolean(rawSeason.pre_trade_warned),
        post_trade_warned: Boolean(rawSeason.post_trade_warned),
      }
    : null;
  const fixtures = queryAll('SELECT * FROM fixtures ORDER BY day ASC, match_id ASC').map((f) => ({
    ...f,
    day: Number(f.day),
    played: Boolean(f.played),
  }));
  const transferOffers = queryAll('SELECT * FROM transfer_offers ORDER BY day DESC, offer_id DESC').map((o) => ({
    ...o,
    day: Number(o.day),
    cash_cr: Number(o.cash_cr),
    offered_player_ids: JSON.parse(o.offered_player_ids || '[]'),
    expires_day: Number(o.expires_day ?? 999),
    expires_on_date: String(o.expires_on_date ?? ''),
    extensions_used: Number(o.extensions_used ?? 0),
    snoozed: Boolean(o.snoozed),
    counter_json: o.counter_json ? JSON.parse(o.counter_json) : null,
  }));
  const inbox = queryAll('SELECT * FROM inbox_messages ORDER BY day DESC, rowid DESC').map((m) => ({
    ...m,
    day: Number(m.day),
    is_read: Boolean(m.is_read),
    action_payload: m.action_payload ? JSON.parse(m.action_payload) : null,
  }));
  let playerListings = [];
  try {
    playerListings = queryAll('SELECT * FROM player_listings ORDER BY day_listed DESC').map((l) => ({
      ...l,
      day_listed: Number(l.day_listed),
      resolve_day: Number(l.resolve_day),
      resolved: Boolean(l.resolved),
    }));
  } catch {
    playerListings = [];
  }

  let scoutAssignments = [];
  let scoutProspects = [];
  let scoutedAuctionPlayers = [];
  try {
    scoutAssignments = queryAll(
      'SELECT * FROM scout_assignments ORDER BY start_day DESC, assignment_id DESC'
    ).map((a) => ({
      ...a,
      mission_type: a.mission_type === 'AUCTION' ? 'AUCTION' : 'YOUTH',
      start_day: Number(a.start_day),
      return_day: Number(a.return_day),
    }));
    scoutProspects = queryAll(
      'SELECT * FROM scout_prospects ORDER BY overall DESC, potential DESC, prospect_id ASC'
    ).map((p) => ({
      ...p,
      is_overseas: Boolean(p.is_overseas),
      age: Number(p.age),
      overall: Number(p.overall),
      bat: Number(p.bat),
      bowl: Number(p.bowl),
      field: Number(p.field),
      aggression: Number(p.aggression),
      potential: Number(p.potential),
      ai_interest_count: Number(p.ai_interest_count || 0),
    }));
    scoutedAuctionPlayers = queryAll(
      'SELECT * FROM scouted_auction_players ORDER BY discovered_day DESC, player_id ASC'
    ).map((sp) => ({
      player_id: String(sp.player_id),
      assignment_id: String(sp.assignment_id),
      club_id: String(sp.club_id),
      scout_name: String(sp.scout_name),
      fit_reason: String(sp.fit_reason || ''),
      potential_snapshot:
        sp.potential_snapshot === null || sp.potential_snapshot === undefined
          ? null
          : Number(sp.potential_snapshot),
      discovered_day: Number(sp.discovered_day || 1),
      status: sp.status === 'DISMISSED' ? 'DISMISSED' : 'DISCOVERED',
    }));
  } catch {
    scoutAssignments = [];
    scoutProspects = [];
    scoutedAuctionPlayers = [];
  }

  let seasonPlayerStats = [];
  let seasonHistory = [];
  try {
    seasonPlayerStats = queryAll(
      'SELECT * FROM season_player_stats ORDER BY season_number DESC, runs DESC, wickets DESC'
    ).map((s) => ({
      season_number: Number(s.season_number),
      player_id: String(s.player_id),
      player_name: String(s.player_name),
      club: String(s.club),
      short_code: String(s.short_code),
      matches: Number(s.matches || 0),
      innings_bat: Number(s.innings_bat || 0),
      runs: Number(s.runs || 0),
      balls_faced: Number(s.balls_faced || 0),
      fours: Number(s.fours || 0),
      sixes: Number(s.sixes || 0),
      highest_score: Number(s.highest_score || 0),
      wickets: Number(s.wickets || 0),
      overs_bowled: Number(s.overs_bowled || 0),
      runs_conceded: Number(s.runs_conceded || 0),
      best_wickets: Number(s.best_wickets || 0),
      best_runs_conceded: Number(s.best_runs_conceded || 0),
    }));
  } catch {
    seasonPlayerStats = [];
  }

  try {
    seasonHistory = queryAll(
      'SELECT * FROM season_history ORDER BY season_number DESC'
    ).map((h) => ({
      season_number: Number(h.season_number),
      champion_team: String(h.champion_team),
      champion_code: String(h.champion_code),
      runner_up_team: String(h.runner_up_team),
      runner_up_code: String(h.runner_up_code),
      final_margin: String(h.final_margin),
      final_scoreline: String(h.final_scoreline),
      orange_cap_player: String(h.orange_cap_player),
      orange_cap_team: String(h.orange_cap_team),
      orange_cap_code: String(h.orange_cap_code),
      orange_cap_runs: Number(h.orange_cap_runs || 0),
      purple_cap_player: String(h.purple_cap_player),
      purple_cap_team: String(h.purple_cap_team),
      purple_cap_code: String(h.purple_cap_code),
      purple_cap_wickets: Number(h.purple_cap_wickets || 0),
      mvp_player: String(h.mvp_player),
      mvp_team: String(h.mvp_team),
    }));
  } catch {
    seasonHistory = [];
  }

  let auctionTargets = [];
  try {
    auctionTargets = queryAll('SELECT * FROM auction_targets').map((t) => ({
      player_id: String(t.player_id),
      club_id: String(t.club_id),
      max_bid_cr: Math.round(Number(t.max_bid_cr || 0) * 100) / 100,
      note: String(t.note || ''),
      created_season: Number(t.created_season || 1),
    }));
  } catch {
    auctionTargets = [];
  }

  const tutorialStepRow = queryOne("SELECT value FROM db_meta WHERE key = 'tutorial_step'");
  const tutorialAnchorRow = queryOne("SELECT value FROM db_meta WHERE key = 'tutorial_anchor_day'");
  const tutorialStep = tutorialStepRow?.value ? String(tutorialStepRow.value) : 'completed';
  const tutorialAnchorDay = Number(tutorialAnchorRow?.value ?? 0);

  return {
    teams,
    players,
    coaches,
    rivalries,
    manager,
    season,
    fixtures,
    transferOffers,
    inbox,
    playerListings,
    scoutAssignments,
    scoutProspects,
    seasonPlayerStats,
    seasonHistory,
    auctionTargets,
    scoutedAuctionPlayers,
    tutorialStep,
    tutorialAnchorDay,
  };
}

export function getTutorialStateInDb() {
  const stepRow = queryOne("SELECT value FROM db_meta WHERE key = 'tutorial_step'");
  const anchorRow = queryOne("SELECT value FROM db_meta WHERE key = 'tutorial_anchor_day'");
  return {
    step: stepRow?.value ? String(stepRow.value) : 'completed',
    anchorDay: Number(anchorRow?.value ?? 0),
  };
}

export function setTutorialStateInDb(step, anchorDay) {
  executeSql("INSERT OR REPLACE INTO db_meta (key, value) VALUES ('tutorial_step', ?)", [
    String(step),
  ]);
  if (anchorDay !== undefined && anchorDay !== null) {
    executeSql("INSERT OR REPLACE INTO db_meta (key, value) VALUES ('tutorial_anchor_day', ?)", [
      String(Number(anchorDay)),
    ]);
  }
}

export function upsertAuctionTargetInDb({ playerId, clubId, maxBidCr, note = '', seasonNumber = 1 }) {
  const cleanBid = Math.round(Math.max(0.3, Number(maxBidCr || 0.3)) * 100) / 100;
  executeSql(
    `INSERT INTO auction_targets (player_id, club_id, max_bid_cr, note, created_season)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(player_id) DO UPDATE SET
       club_id = excluded.club_id,
       max_bid_cr = excluded.max_bid_cr,
       note = excluded.note,
       created_season = excluded.created_season`,
    [playerId, clubId, cleanBid, String(note || '').slice(0, 120), Number(seasonNumber || 1)]
  );
}

export function removeAuctionTargetInDb(playerId) {
  executeSql('DELETE FROM auction_targets WHERE player_id = ?', [playerId]);
}

export function dismissScoutedAuctionPlayerInDb(playerId) {
  executeSql("UPDATE scouted_auction_players SET status = 'DISMISSED' WHERE player_id = ?", [
    playerId,
  ]);
}

function resolveTeamCaptains(team, clubPlayers) {
  const xiPlayers = clubPlayers.filter((p) => p.inPlayingXI);
  const fitXi = xiPlayers.filter((p) => Number(p.injuredMatchesLeft || 0) === 0);
  const validPool = fitXi.length > 0 ? fitXi : xiPlayers.length > 0 ? xiPlayers : clubPlayers;
  const isFitForRole = (p) =>
    xiPlayers.length === 0 || (p.inPlayingXI && Number(p.injuredMatchesLeft || 0) === 0);

  let captainId = String(team.captain_player_id || '');
  let regularCaptainId = String(team.regular_captain_player_id || team.captain_player_id || '');

  if (captainId === 'NONE') {
    return { captainId: 'NONE', regularCaptainId: 'NONE', activePlayer: null };
  }

  const regPlayer = regularCaptainId ? clubPlayers.find((p) => p.player_id === regularCaptainId) : null;
  if (!regPlayer) {
    // Regular captain left the club (released/traded/retired) — appoint a new regular & active XI captain
    const replacement = pickDefaultCaptain(validPool);
    const nextId = replacement?.player_id ?? '';
    return { captainId: nextId, regularCaptainId: nextId, activePlayer: replacement };
  }

  if (isFitForRole(regPlayer)) {
    // Original/regular captain is back in the fit Playing XI — automatically restore captaincy to him
    return {
      captainId: regPlayer.player_id,
      regularCaptainId: regPlayer.player_id,
      activePlayer: regPlayer,
    };
  }

  // Regular captain is rested/injured on bench; keep regularCaptainId preserved and pick a Leader stand-in from XI
  const currCap = captainId ? clubPlayers.find((p) => p.player_id === captainId) : null;
  if (currCap && isFitForRole(currCap)) {
    return {
      captainId: currCap.player_id,
      regularCaptainId: regPlayer.player_id,
      activePlayer: currCap,
    };
  }
  const standIn = pickDefaultCaptain(validPool);
  return {
    captainId: standIn?.player_id ?? '',
    regularCaptainId: regPlayer.player_id,
    activePlayer: standIn,
  };
}

export function reconcileTeamCaptainInDb(teamName) {
  const team = queryOne('SELECT * FROM teams WHERE team_name = ?', [teamName]);
  if (!team) return null;
  const clubPlayers = queryAll(
    'SELECT * FROM players WHERE club = ? AND COALESCE(is_retired, 0) = 0',
    [teamName]
  ).map(mapPlayerRow);
  const { captainId, regularCaptainId, activePlayer } = resolveTeamCaptains(team, clubPlayers);
  if (
    captainId !== String(team.captain_player_id || '') ||
    regularCaptainId !== String(team.regular_captain_player_id || '')
  ) {
    executeSql(
      'UPDATE teams SET captain_player_id = ?, regular_captain_player_id = ? WHERE team_name = ?',
      [captainId, regularCaptainId, teamName]
    );
  }
  return activePlayer;
}

export function recomputeAndSaveTeamCountsInDb(teamName) {
  const team = queryOne('SELECT * FROM teams WHERE team_name = ?', [teamName]);
  if (!team) return;
  const clubPlayers = queryAll(
    'SELECT * FROM players WHERE club = ? AND COALESCE(is_retired, 0) = 0',
    [teamName]
  ).map(mapPlayerRow);
  const total = clubPlayers.length;
  const os = clubPlayers.filter((p) => p.is_overseas).length;
  const slots = Math.max(0, Number(team.max_squad_size) - total);
  const osSlots = Math.max(0, Number(team.max_overseas) - os);
  const totalSalaries =
    Math.round(
      clubPlayers.reduce((sum, p) => sum + Number(p.current_salary_cr || 0), 0) * 100
    ) / 100;
  const salaryCap = Number(team.auction_salary_cap_cr || 130);
  const exactRemainingPurse =
    Math.round(Math.max(0, salaryCap - totalSalaries) * 100) / 100;

  const { captainId, regularCaptainId } = resolveTeamCaptains(team, clubPlayers);

  executeSql(
    `UPDATE teams SET remaining_purse_cr = ?, current_squad_size = ?, overseas_players = ?, slots_available = ?, overseas_slots_available = ?, captain_player_id = ?, regular_captain_player_id = ? WHERE team_name = ?`,
    [exactRemainingPurse, total, os, slots, osSlots, captainId, regularCaptainId, teamName]
  );
  pruneExcessAuctionPoolPlayersInDb(350);
}

export function getRivalryIntensity(teamA, teamB) {
  if (!teamA || !teamB || teamA === teamB) return 0;
  const row = queryOne('SELECT intensity FROM rivalries WHERE team_a = ? AND team_b = ?', [
    teamA,
    teamB,
  ]);
  return row ? Number(row.intensity) : 20;
}
