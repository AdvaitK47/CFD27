import {
  buildSeasonFixtures,
  dayToDateString,
  executeSql,
  getCalendarAnchors,
  getPhaseForDay,
  getRivalryIntensity,
  getTutorialStateInDb,
  isTradeWindowOpenDay,
  loadAllStateFromDb,
  persistDb,
  pruneExcessAuctionPoolPlayersInDb,
  queryAll,
  queryOne,
  reconcileTeamCaptainInDb,
  recomputeAndSaveTeamCountsInDb,
  setTutorialStateInDb,
} from '../db/database';
import { isMegaAuctionSeason, MIN_SQUAD_TARGET, roundCr } from './auctionEngine';
import { pickBestPlayingXI, sortPlayingXIByBattingOrder } from './battingOrder';
import {
  evaluateCaptainStatus,
  getCaptainFanBaselineShift,
  isPlayerCalmOrBigEgo,
} from './captainEngine';
import {
  getOrangeCapLeaderboard,
  getPurpleCapLeaderboard,
  getTournamentMVPLeader,
} from './capsEngine';
import { getAnnualOperationsGrant } from './financeEngine';
import { deriveMoraleStatus } from './moraleEngine';
import { simulateT20Match, type PlayerMatchUpdate } from './matchSimulator';
import { buildChampionsTabloidIssue } from './pressEngine';
import {
  applySeasonProgression,
  evaluatePlayerRetirement,
  generateRegenForRetiredPlayer,
  selectUncappedPromotions,
} from './progressionEngine';
import {
  evaluateMegaRetentionPlan,
  evaluateMiniRetentionPlan,
  pickAiMegaRetentions,
} from './retentionEngine';
import {
  expireStaleScoutReportsForSeasonEndInDb,
  processCompletedScoutAssignmentsForDay,
  progressAcademyProspectsInDb,
} from './scoutingEngine';
import { findNearestAvailableJerseyNumber } from './squadEngine';
import { evaluateCounterOfferForAi, evaluateTradeOffer } from './tradeEngine';
import {
  pickAiRetentionCuts,
  pickSmartAiTradeProposalForUser,
  resolveShopListingsForDay,
  runDailyAiVsAiTrades,
} from './aiTradeEngine';
import type {
  ChampionCelebrationData,
  Fixture,
  InboxMessage,
  MatchScorecard,
  PitchCondition,
  Player,
  RetiredPlayerEntry,
  SeasonRolloverSummary,
  SeasonState,
  TacticalMentality,
  Team,
  TransferOffer,
} from '../types/game';

export interface AroundLeagueResult {
  match_id: string;
  stage: string;
  home_short: string;
  away_short: string;
  home_score: string;
  away_score: string;
  winner: string;
}

export interface MatchDayPostResult {
  fixture: Fixture;
  scorecard: MatchScorecard;
  userClubName: string;
  userWon: boolean;
  userPlayerUpdates: PlayerMatchUpdate[];
  youthBreakouts: PlayerMatchUpdate[];
  newInjuries: PlayerMatchUpdate[];
  dramaTriggers: {
    player_id: string;
    name: string;
    club: string;
    morale: number;
    fan_likeness: number;
  }[];
  fanDelta: number;
  boardDelta: number;
  directorDelta: number;
  aiResults: AroundLeagueResult[];
}

export type AdvanceDockMode =
  | 'retention'
  | 'auction'
  | 'match'
  | 'inbox'
  | 'season_end'
  | 'advance';

export interface AdvanceDockState {
  mode: AdvanceDockMode;
  label: string;
  milestoneText: string;
  urgentInboxCount: number;
}

export interface SmartAdvanceResult {
  daysSimulated: number;
  day: number;
  phase: string;
  stopReason:
  | 'retention'
  | 'auction'
  | 'match'
  | 'inbox'
  | 'tutorial'
  | 'season_complete'
  | 'idle';
  pendingUserMatch: Fixture | null;
  aiResults: AroundLeagueResult[];
  acceptedCounterTrade: {
    incomingPlayerIds: string[];
    outgoingPlayerIds: string[];
    counterpartyClub: string;
    cashCr: number;
  } | null;
}

/**
 * Ensures a club keeps a full 11/11 healthy Playing XI (<=4 OS, >=1 WK) sorted by proper cricket batting order
 * whenever a starter is released or traded away.
 */
export function ensureFullPlayingXIInDb(teamName: string) {
  const { players } = loadAllStateFromDb();
  const squad = players.filter((p) => p.club === teamName);
  const fit = squad.filter((p) => p.injuredMatchesLeft <= 0);
  const currentXI = fit.filter((p) => p.inPlayingXI);

  if (currentXI.length >= 11) return;

  const chosen = [...currentXI];
  let osCount = chosen.filter((p) => p.is_overseas).length;
  const benchPool = fit
    .filter((p) => !chosen.some((c) => c.player_id === p.player_id))
    .sort((a, b) => b.overall * 10 + b.form - (a.overall * 10 + a.form));

  if (!chosen.some((p) => p.role === 'Wicketkeeper')) {
    const wk = benchPool.find(
      (p) => p.role === 'Wicketkeeper' && (!p.is_overseas || osCount < 4)
    );
    if (wk) {
      chosen.push(wk);
      if (wk.is_overseas) osCount++;
    }
  }

  for (const p of benchPool) {
    if (chosen.length >= 11) break;
    if (chosen.some((c) => c.player_id === p.player_id)) continue;
    if (p.is_overseas && osCount >= 4) continue;
    chosen.push(p);
    if (p.is_overseas) osCount++;
  }

  const ordered = sortPlayingXIByBattingOrder(chosen.slice(0, 11));
  executeSql('UPDATE players SET in_playing_xi = 0, xi_order = 99 WHERE club = ?', [
    teamName,
  ]);
  ordered.forEach((p, idx) => {
    executeSql('UPDATE players SET in_playing_xi = 1, xi_order = ? WHERE player_id = ?', [
      idx + 1,
      p.player_id,
    ]);
  });
  reconcileTeamCaptainInDb(teamName);
}

function resolveJerseyNumberForClubInDb(
  clubName: string,
  preferredNum: number,
  excludePlayerId?: string
): number {
  const rows = queryAll<{ player_id: string; jersey_number: number }>(
    'SELECT player_id, jersey_number FROM players WHERE club = ?',
    [clubName]
  );
  const taken = new Set<number>();
  for (const r of rows) {
    if (excludePlayerId && r.player_id === excludePlayerId) continue;
    taken.add(Number(r.jersey_number));
  }
  return findNearestAvailableJerseyNumber(preferredNum, taken);
}

/**
 * Sets or swaps a player's jersey number (1–99) within their franchise.
 */
export function updatePlayerJerseyInDb(
  playerId: string,
  newNumber: number
): { ok: boolean; swappedWith?: string; message: string } {
  const num = Math.floor(Number(newNumber));
  if (!Number.isInteger(num) || num < 1 || num > 99) {
    return { ok: false, message: 'Jersey number must be between 1 and 99.' };
  }

  const player = queryOne<{
    player_id: string;
    name: string;
    club: string;
    jersey_number: number;
  }>('SELECT player_id, name, club, jersey_number FROM players WHERE player_id = ?', [
    playerId,
  ]);
  if (!player) return { ok: false, message: 'Player not found.' };

  const oldNum = Number(player.jersey_number);
  if (oldNum === num) {
    return { ok: true, message: `${player.name} already wears #${num}.` };
  }

  const conflict = queryOne<{ player_id: string; name: string }>(
    'SELECT player_id, name FROM players WHERE club = ? AND jersey_number = ? AND player_id != ?',
    [player.club, num, playerId]
  );

  if (conflict) {
    executeSql('UPDATE players SET jersey_number = ? WHERE player_id = ?', [
      oldNum,
      conflict.player_id,
    ]);
    executeSql('UPDATE players SET jersey_number = ? WHERE player_id = ?', [num, playerId]);
    return {
      ok: true,
      swappedWith: conflict.name,
      message: `Swapped squad numbers: ${player.name} #${num} ↔ ${conflict.name} #${oldNum}.`,
    };
  }

  executeSql('UPDATE players SET jersey_number = ? WHERE player_id = ?', [num, playerId]);
  return { ok: true, message: `${player.name} now wears #${num}.` };
}

export function releasePlayerInDb(
  playerId: string,
  minSquadAllowed = 12
): { ok: boolean; message?: string } {
  const player = queryOne<{
    player_id: string;
    name: string;
    club: string;
    current_salary_cr: number;
    fan_likeness: number;
    recently_acquired: number;
  }>(
    'SELECT player_id, name, club, current_salary_cr, fan_likeness, recently_acquired FROM players WHERE player_id = ?',
    [playerId]
  );
  if (!player || player.club === 'Auction Pool') {
    return { ok: false, message: 'Player is not contracted to a club.' };
  }
  if (Number(player.recently_acquired) === 1) {
    return {
      ok: false,
      message: `${player.name} is a New Signing — locked until next season.`,
    };
  }

  const team = queryOne<{
    team_id: string;
    team_name: string;
    remaining_purse_cr: number;
    auction_salary_cap_cr: number;
    current_squad_size: number;
    fan_confidence: number;
  }>('SELECT * FROM teams WHERE team_name = ?', [player.club]);

  if (!team) return { ok: false, message: 'Owning franchise not found.' };

  if (Number(team.current_squad_size) <= minSquadAllowed) {
    return {
      ok: false,
      message: `Cannot release ${player.name}: minimum ${minSquadAllowed} players must be retained.`,
    };
  }

  const newPurse = Math.min(
    Number(team.auction_salary_cap_cr),
    Number((Number(team.remaining_purse_cr) + Number(player.current_salary_cr)).toFixed(2))
  );

  const fanHit =
    Number(player.fan_likeness) >= 85 ? 5 : Number(player.fan_likeness) >= 75 ? 2 : 0;
  const nextFanConf = Math.max(20, Number(team.fan_confidence ?? 78) - fanHit);

  executeSql(
    `UPDATE players SET club = 'Auction Pool', current_salary_cr = 0, contract_years = 0, wants_to_leave = 0, transfer_request_rejected = 0, is_transfer_listed = 0, in_playing_xi = 0, xi_order = 99 WHERE player_id = ?`,
    [playerId]
  );

  executeSql(
    'UPDATE teams SET remaining_purse_cr = ?, fan_confidence = ? WHERE team_name = ?',
    [newPurse, nextFanConf, team.team_name]
  );

  recomputeAndSaveTeamCountsInDb(team.team_name);
  ensureFullPlayingXIInDb(team.team_name);

  return {
    ok: true,
    message: `${player.name} released (+₹${Number(player.current_salary_cr).toFixed(2)} Cr purse).`,
  };
}

/**
 * Settles a mutual transfer between clubA and clubB.
 * IPL Salary Cap Invariant: Contracts move at their existing salary (no external club transfer fees),
 * and recomputeAndSaveTeamCountsInDb ensures Total Squad Salaries + Remaining Purse === Season Salary Cap.
 */
export function executeMutualTradeInDb({
  clubA,
  clubB,
  aPlayersOutIds,
  bPlayersOutIds,
}: {
  clubA: string;
  clubB: string;
  aPlayersOutIds: string[];
  bPlayersOutIds: string[];
  cashFromAToBCr?: number;
}) {
  const teamA = queryOne<Team>('SELECT * FROM teams WHERE team_name = ?', [clubA]);
  const teamB = queryOne<Team>('SELECT * FROM teams WHERE team_name = ?', [clubB]);
  const seasonRow = queryOne<{ season_number: number }>(
    'SELECT season_number FROM season_state WHERE id = 1'
  );
  const currentSeasonNum = Number(seasonRow?.season_number ?? 1);
  if (!teamA || !teamB) return;

  for (const pid of aPlayersOutIds) {
    const p = queryOne<{ current_salary_cr: number; jersey_number: number }>(
      'SELECT current_salary_cr, jersey_number FROM players WHERE player_id = ?',
      [pid]
    );
    if (!p) continue;
    const nextJersey = resolveJerseyNumberForClubInDb(clubB, Number(p.jersey_number), pid);
    executeSql(
      'UPDATE players SET club = ?, jersey_number = ?, in_playing_xi = 0, xi_order = 99, wants_to_leave = 0, transfer_request_rejected = 0, is_transfer_listed = 0, recently_acquired = 1, acquired_season = ? WHERE player_id = ?',
      [clubB, nextJersey, currentSeasonNum, pid]
    );
  }

  for (const pid of bPlayersOutIds) {
    const p = queryOne<{ current_salary_cr: number; jersey_number: number }>(
      'SELECT current_salary_cr, jersey_number FROM players WHERE player_id = ?',
      [pid]
    );
    if (!p) continue;
    const nextJersey = resolveJerseyNumberForClubInDb(clubA, Number(p.jersey_number), pid);
    executeSql(
      'UPDATE players SET club = ?, jersey_number = ?, in_playing_xi = 0, xi_order = 99, wants_to_leave = 0, transfer_request_rejected = 0, is_transfer_listed = 0, recently_acquired = 1, acquired_season = ? WHERE player_id = ?',
      [clubA, nextJersey, currentSeasonNum, pid]
    );
  }

  recomputeAndSaveTeamCountsInDb(clubA);
  recomputeAndSaveTeamCountsInDb(clubB);
  ensureFullPlayingXIInDb(clubA);
  ensureFullPlayingXIInDb(clubB);
}

export function executeTradeInDb({
  buyingClub,
  sellingClub,
  targetPlayerId,
  offeredPlayerIds,
  cashCr,
}: {
  buyingClub: string;
  sellingClub: string;
  targetPlayerId: string;
  offeredPlayerIds: string[];
  cashCr: number;
}) {
  executeMutualTradeInDb({
    clubA: buyingClub,
    clubB: sellingClub,
    aPlayersOutIds: offeredPlayerIds,
    bPlayersOutIds: [targetPlayerId],
    cashFromAToBCr: cashCr,
  });
}

/**
 * Single-Day Retention Deadline Submission (Nov 17).
 * Releases user's unselected players AND runs simultaneous AI retention cuts.
 * Supports both Mini Auction (min 12 retained) and Mega Auction (Season 2, 6, 10, ... max 6 retained: <=5 Capped, <=2 Uncapped + official slab salaries).
 */
export function submitRetentionListInDb(userReleasePlayerIds: string[]): {
  ok: boolean;
  message: string;
  userReleased: Player[];
  headlinePlayer: Player | null;
  headlineTeam: Team | null;
  totalPurseFreed: number;
  aiSummaryLines: string[];
  isMegaAuction: boolean;
} {
  const { teams, players, manager, season, seasonPlayerStats } = loadAllStateFromDb();
  const seasonNum = Number(season.season_number);
  const isMegaAuction = isMegaAuctionSeason(seasonNum);
  const prevSeason = Math.max(1, seasonNum - 1);
  const prevSeasonHasStats =
    seasonNum > 1 && seasonPlayerStats.some((s) => s.season_number === prevSeason);
  const matchesPlayedById = new Map<string, number>();
  for (const s of seasonPlayerStats) {
    if (s.season_number === prevSeason) {
      matchesPlayedById.set(s.player_id, (matchesPlayedById.get(s.player_id) ?? 0) + s.matches);
    }
  }

  const userTeam = teams.find((t) => t.team_id === manager.club_id) ?? teams[0];
  const userSquad = players.filter((p) => p.club === userTeam.team_name);
  const releaseSet = new Set(userReleasePlayerIds);
  const userReleased = userSquad.filter(
    (p) => releaseSet.has(p.player_id) && !p.recently_acquired
  );
  const retainedPlayers = userSquad.filter(
    (p) => !userReleased.some((r) => r.player_id === p.player_id)
  );
  const retainedCount = retainedPlayers.length;

  const userMiniPlan = !isMegaAuction
    ? evaluateMiniRetentionPlan(retainedPlayers, matchesPlayedById, prevSeasonHasStats)
    : null;

  if (!isMegaAuction && userMiniPlan && !userMiniPlan.ok) {
    return {
      ok: false,
      message:
        userMiniPlan.error ||
        `Minimum 12 players must be retained (currently retaining ${retainedCount}).`,
      userReleased: [],
      headlinePlayer: null,
      headlineTeam: null,
      totalPurseFreed: 0,
      aiSummaryLines: [],
      isMegaAuction,
    };
  }

  const userMegaPlan = isMegaAuction
    ? evaluateMegaRetentionPlan(retainedPlayers, matchesPlayedById)
    : null;

  if (isMegaAuction && userMegaPlan && !userMegaPlan.ok) {
    return {
      ok: false,
      message: userMegaPlan.error || 'Mega Auction retention limits or player demands violated.',
      userReleased: [],
      headlinePlayer: null,
      headlineTeam: null,
      totalPurseFreed: 0,
      aiSummaryLines: [],
      isMegaAuction,
    };
  }

  let totalPurseFreed = 0;
  for (const p of userReleased) {
    const res = releasePlayerInDb(p.player_id, isMegaAuction ? 0 : 12);
    if (res.ok) {
      totalPurseFreed += p.current_salary_cr;
    }
  }

  if (isMegaAuction && userMegaPlan) {
    for (const p of retainedPlayers) {
      const assign = userMegaPlan.assignments.get(p.player_id);
      if (assign) {
        executeSql('UPDATE players SET current_salary_cr = ? WHERE player_id = ?', [
          assign.slabCr,
          p.player_id,
        ]);
      }
    }
    recomputeAndSaveTeamCountsInDb(userTeam.team_name);
  }

  // Simultaneous AI Retentions across all 9 AI clubs
  const aiSummaryLines: string[] = [];
  let topReleasedOverall: { player: Player; team: Team } | null = null;

  for (const team of teams) {
    if (team.team_name === userTeam.team_name) continue;
    const squad = loadAllStateFromDb().players.filter((p) => p.club === team.team_name);

    if (isMegaAuction) {
      const aiPick = pickAiMegaRetentions(team, squad, matchesPlayedById);
      let cutCount = 0;
      let clubFreed = 0;
      const cutNames: string[] = [];

      for (const p of squad) {
        if (!aiPick.retainedIds.has(p.player_id) && !p.recently_acquired) {
          const res = releasePlayerInDb(p.player_id, 0);
          if (res.ok) {
            cutCount++;
            clubFreed += p.current_salary_cr;
            cutNames.push(p.name);
            if (!topReleasedOverall || p.overall > topReleasedOverall.player.overall) {
              topReleasedOverall = { player: p, team };
            }
          }
        } else {
          const assign = aiPick.plan.assignments.get(p.player_id);
          if (assign) {
            executeSql('UPDATE players SET current_salary_cr = ? WHERE player_id = ?', [
              assign.slabCr,
              p.player_id,
            ]);
          }
        }
      }
      recomputeAndSaveTeamCountsInDb(team.team_name);
      if (cutCount > 0) {
        aiSummaryLines.push(
          `${team.short_code} retained ${aiPick.retainedIds.size} (${aiPick.plan.cappedCount} Capped, ${aiPick.plan.uncappedCount} Uncapped) & released ${cutCount} players`
        );
      }
      continue;
    }

    if (squad.length <= 15) continue;

    const candidates = pickAiRetentionCuts(
      team,
      squad,
      false,
      teams,
      matchesPlayedById,
      prevSeasonHasStats
    );
    let cutCount = 0;
    let clubFreed = 0;
    const cutNames: string[] = [];

    for (const pick of candidates) {
      const res = releasePlayerInDb(pick.player_id, 15);
      if (res.ok) {
        cutCount++;
        clubFreed += pick.current_salary_cr;
        cutNames.push(pick.name);
        if (!topReleasedOverall || pick.overall > topReleasedOverall.player.overall) {
          topReleasedOverall = { player: pick, team };
        }
      }
    }

    if (cutCount > 0) {
      aiSummaryLines.push(
        `${team.short_code} released ${cutNames.length > 5 ? `${cutCount} players` : cutNames.join(', ')
        } (+₹${clubFreed.toFixed(1)} Cr)`
      );
    }
  }

  // On Mega Auction seasons, strictly enforce Total Retained Salaries + Remaining Purse === Season Salary Cap
  if (isMegaAuction) {
    const refreshed = loadAllStateFromDb();
    for (const team of refreshed.teams) {
      recomputeAndSaveTeamCountsInDb(team.team_name);
    }
    const updatedUser = loadAllStateFromDb().teams.find((t) => t.team_id === userTeam.team_id);
    if (updatedUser) {
      totalPurseFreed = roundCr(
        Math.max(0, Number(updatedUser.remaining_purse_cr) - Number(userTeam.remaining_purse_cr || 0))
      );
    }
  }

  executeSql('UPDATE season_state SET retention_submitted = 1 WHERE id = 1');

  const tutAfterRetention = getTutorialStateInDb();
  if (tutAfterRetention.step === 'retention_day') {
    setTutorialStateInDb('wait_for_scouting', Number(season.current_day));
  }

  const headlineUserStar =
    [...userReleased].sort((a, b) => b.overall - a.overall)[0] ?? null;
  const headlinePlayer = headlineUserStar ?? topReleasedOverall?.player ?? null;
  const headlineTeam = headlineUserStar
    ? userTeam
    : topReleasedOverall?.team ?? userTeam;

  const day = Number(season.current_day);
  const capDisplay = Number(userTeam.auction_salary_cap_cr || 130).toFixed(0);
  executeSql(
    'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
    [
      `retention-done-s${season.season_number}-${Date.now()}`,
      day,
      `${isMegaAuction ? 'Mega ' : ''}Retention Deadline Complete (${formatDateTitle(
        day,
        season.season_number
      )})`,
      `${userTeam.team_name} retained ${retainedCount} players${isMegaAuction && userMegaPlan
        ? ` (${userMegaPlan.cappedCount} Capped, ${userMegaPlan.uncappedCount} Uncapped • ₹${userMegaPlan.totalRetainedSalaryCr.toFixed(
          1
        )} Cr slabs under ₹${capDisplay} Cr Mega cap)`
        : ` and freed ₹${totalPurseFreed.toFixed(2)} Cr`
      } ahead of Auction Day.${aiSummaryLines.length > 0
        ? `\n\nLeague Retentions:\n• ${aiSummaryLines.join('\n• ')}`
        : ''
      }`,
      'RELEASE_NEWS',
    ]
  );

  return {
    ok: true,
    message: `Retained ${retainedCount} players${isMegaAuction
      ? ` (Mega Auction ₹${capDisplay} Cr cap & slabs applied).`
      : ` and freed ₹${totalPurseFreed.toFixed(2)} Cr.`
      }`,
    userReleased,
    headlinePlayer,
    headlineTeam,
    totalPurseFreed,
    aiSummaryLines,
    isMegaAuction,
  };
}

function formatDateTitle(day: number, seasonNumber: number): string {
  return dayToDateString(day, seasonNumber);
}

/**
 * Generates an incoming AI trade proposal during open Trade Windows.
 */
function maybeCreateAiTradeOfferForUser(
  day: number,
  seasonNumber: number,
  userClubName: string,
  forceTutorial = false
): boolean {
  const proposal = pickSmartAiTradeProposalForUser({
    day,
    userClubName,
    evaluateTradeOffer,
    forceTutorial,
  });
  if (!proposal) return false;

  const { sender, userTeam, target, offered, cashOffer } = proposal;
  const expiresDay = day + 4;
  const expiresDate = dayToDateString(expiresDay, seasonNumber);
  const offerId = `offer-${day}-${sender.team_id}-${Date.now()}`;

  executeSql(
    `INSERT INTO transfer_offers (offer_id, day, from_club, to_club, offered_player_ids, requested_player_id, cash_cr, status, ai_reason, expires_day, expires_on_date, extensions_used, snoozed, counter_json) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, 0, NULL)`,
    [
      offerId,
      day,
      sender.team_name,
      userTeam.team_name,
      JSON.stringify([offered.player_id]),
      target.player_id,
      cashOffer,
      `${sender.team_name} want to bolster their ${target.role} core.`,
      expiresDay,
      expiresDate,
    ]
  );

  executeSql(
    'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
    [
      `msg-${offerId}`,
      day,
      `Incoming Trade Proposal from ${sender.team_name}`,
      `${sender.team_name} have offered ${offered.name} (${offered.role}, OVR ${offered.overall}, ₹${offered.current_salary_cr.toFixed(
        2
      )} Cr) in exchange for your ${target.role} ${target.name} (OVR ${target.overall}, ₹${target.current_salary_cr.toFixed(
        2
      )} Cr).\nExpires on ${expiresDate} (4 days).`,
      'TRADE_OFFER',
      JSON.stringify({ offer_id: offerId }),
    ]
  );

  return true;
}

/**
 * User action: pitch a contracted player to rival clubs during an open Trade Window.
 * Resolves over 1-3 simulated days into Incoming Trade Offers or a Scout Note.
 */
export function shopPlayerToClubsInDb({
  playerId,
  mode,
}: {
  playerId: string;
  mode: 'swap_or_cash' | 'cash_only';
}): { ok: boolean; message: string } {
  const state = loadAllStateFromDb();
  const { season, manager, teams, players, playerListings } = state;
  if (!isTradeWindowOpenDay(season.current_day, season.season_number)) {
    return {
      ok: false,
      message: 'Trade Windows are open Jul 1 – Dec 9 (excl. Nov 17) and Dec 17 – Feb 10.',
    };
  }

  const userTeam = teams.find((t) => t.team_id === manager.club_id);
  const player = players.find((p) => p.player_id === playerId && p.club === userTeam?.team_name);
  if (!userTeam || !player) {
    return { ok: false, message: 'Player not found in your squad.' };
  }
  if (player.recently_acquired) {
    return {
      ok: false,
      message: `${player.name} is a New Signing — locked until next season.`,
    };
  }
  const userSquad = players.filter((p) => p.club === userTeam.team_name);
  if (userSquad.length <= 15) {
    return {
      ok: false,
      message: `Cannot shop ${player.name}: minimum 15 players required.`,
    };
  }

  const existing = (playerListings || []).find(
    (l) => !l.resolved && l.player_id === playerId
  );
  if (existing) {
    return {
      ok: false,
      message: `${player.name} is already pitched to rival clubs (replies arriving shortly).`,
    };
  }

  const delayDays = 1 + Math.floor(Math.random() * 3); // 1-3 days
  const resolveDay = Number(season.current_day) + delayDays;
  const listingId = `shop-${playerId}-${season.current_day}-${Date.now()}`;

  executeSql(
    'INSERT INTO player_listings (listing_id, player_id, club_name, mode, day_listed, resolve_day, resolved) VALUES (?, ?, ?, ?, ?, ?, 0)',
    [listingId, playerId, userTeam.team_name, mode, season.current_day, resolveDay]
  );
  executeSql('UPDATE players SET is_transfer_listed = 1 WHERE player_id = ?', [playerId]);

  return {
    ok: true,
    message: `Circulated ${player.name} to rival franchises (${mode === 'cash_only' ? 'All-Cash Only' : 'Swaps or Cash'
      }). Expect responses in 1–3 simulated days.`,
  };
}

/**
 * Ask for More Time (+3 Days) on an incoming trade offer.
 * Max 2 extensions; 3rd attempt causes AI to lose patience & withdraw.
 */
export function askMoreTimeOnOfferInDb(offerId: string): {
  ok: boolean;
  withdrawn: boolean;
  message: string;
} {
  const { transferOffers, players, season } = loadAllStateFromDb();
  const offer = transferOffers.find((o) => o.offer_id === offerId);
  if (!offer || offer.status !== 'pending') {
    return { ok: false, withdrawn: false, message: 'Offer is no longer pending.' };
  }

  const target = players.find((p) => p.player_id === offer.requested_player_id);
  const targetName = target?.name ?? 'target player';

  if (offer.extensions_used >= 2) {
    executeSql("UPDATE transfer_offers SET status = 'withdrawn', snoozed = 0 WHERE offer_id = ?", [
      offerId,
    ]);
    executeSql(
      "UPDATE inbox_messages SET is_read = 1 WHERE category = 'TRADE_OFFER' AND action_payload LIKE ?",
      [`%${offerId}%`]
    );
    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
      [
        `withdraw-${offerId}-${Date.now()}`,
        season.current_day,
        `${offer.from_club} Withdrew Trade Offer`,
        `${offer.from_club} lost patience after repeated delays and pulled their offer for ${targetName} off the table.`,
        'BOARD',
      ]
    );
    return {
      ok: true,
      withdrawn: true,
      message: `${offer.from_club} lost patience and withdrew their offer!`,
    };
  }

  const nextExpiresDay = offer.expires_day + 3;
  const nextExpiresDate = dayToDateString(nextExpiresDay, season.season_number);
  const nextExt = offer.extensions_used + 1;

  executeSql(
    'UPDATE transfer_offers SET expires_day = ?, expires_on_date = ?, extensions_used = ?, snoozed = 1 WHERE offer_id = ?',
    [nextExpiresDay, nextExpiresDate, nextExt, offerId]
  );
  executeSql(
    "UPDATE inbox_messages SET is_read = 1 WHERE category = 'TRADE_OFFER' AND action_payload LIKE ?",
    [`%${offerId}%`]
  );

  return {
    ok: true,
    withdrawn: false,
    message: `Deadline extended by +3 days to ${nextExpiresDate} (${nextExt}/2 extensions used). Offer held until 1 day before expiry.`,
  };
}

/**
 * User submits a Counter-Offer inside NegotiateOfferModal.
 * AI replies in 1-2 simulated days with Accepted, Revised Counter-Offer, or Walked Away.
 */
export function submitCounterOfferInDb({
  offerId,
  aiPlayersOutIds,
  userPlayersOutIds,
  cashFromAiCr,
}: {
  offerId: string;
  aiPlayersOutIds: string[];
  userPlayersOutIds: string[];
  cashFromAiCr: number;
}): { ok: boolean; message: string } {
  const { transferOffers, season } = loadAllStateFromDb();
  const offer = transferOffers.find((o) => o.offer_id === offerId);
  if (!offer || offer.status !== 'pending') {
    return { ok: false, message: 'Original offer is no longer active.' };
  }

  const replyDay = Number(season.current_day) + (Math.random() < 0.5 ? 1 : 2);
  const counterPayload = {
    aiPlayersOutIds,
    userPlayersOutIds,
    cashFromAiCr,
    replyDay,
  };

  executeSql(
    "UPDATE transfer_offers SET status = 'countered', snoozed = 0, counter_json = ? WHERE offer_id = ?",
    [JSON.stringify(counterPayload), offerId]
  );
  executeSql(
    "UPDATE inbox_messages SET is_read = 1 WHERE category = 'TRADE_OFFER' AND action_payload LIKE ?",
    [`%${offerId}%`]
  );
  executeSql(
    'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 1, NULL)',
    [
      `counter-sent-${offerId}-${Date.now()}`,
      season.current_day,
      `Counter-Offer Sent to ${offer.from_club}`,
      `You sent revised terms to ${offer.from_club}. Expect their boardroom response in 1–2 days.`,
      'BOARD',
    ]
  );

  return {
    ok: true,
    message: `Counter-offer sent to ${offer.from_club}! Expect a reply in 1–2 days.`,
  };
}

/**
 * Processes countered offers ready to reply, expiring/snoozed pending offers on each day.
 * Returns true if an urgent Inbox item surfaced requiring user attention.
 */
function processDailyTransferEvents(
  day: number,
  seasonNumber: number,
  userClubName: string
): {
  urgentTriggered: boolean;
  acceptedCounterTrade: SmartAdvanceResult['acceptedCounterTrade'];
} {
  let urgentTriggered = resolveShopListingsForDay({
    day,
    seasonNumber,
    userClubName,
    dayToDateString,
  });
  let acceptedCounterTrade: SmartAdvanceResult['acceptedCounterTrade'] = null;

  const { teams, players, transferOffers } = loadAllStateFromDb();
  const userTeam = teams.find((t) => t.team_name === userClubName);
  if (!userTeam) return { urgentTriggered: false, acceptedCounterTrade: null };

  // 1. Resolve countered offers due today
  for (const off of transferOffers) {
    if (off.status !== 'countered' || !off.counter_json) continue;
    const replyDay = Number(off.counter_json.replyDay ?? 9999);
    if (day < replyDay) continue;

    const aiTeam = teams.find((t) => t.team_name === off.from_club);
    if (!aiTeam) {
      executeSql("UPDATE transfer_offers SET status = 'rejected' WHERE offer_id = ?", [
        off.offer_id,
      ]);
      continue;
    }

    const aiOutIds = (off.counter_json.aiPlayersOutIds as string[]) ?? [];
    const userOutIds = (off.counter_json.userPlayersOutIds as string[]) ?? [];
    const cashFromAiCr = Number(off.counter_json.cashFromAiCr ?? 0);

    const aiOutPlayers = players.filter((p) => aiOutIds.includes(p.player_id));
    const userOutPlayers = players.filter((p) => userOutIds.includes(p.player_id));
    const aiSquad = players.filter((p) => p.club === aiTeam.team_name);
    const userSquad = players.filter((p) => p.club === userTeam.team_name);
    const rivalry = getRivalryIntensity(aiTeam.team_name, userTeam.team_name);

    const evalRes = evaluateCounterOfferForAi({
      aiTeam,
      userTeam,
      aiPlayersOut: aiOutPlayers,
      userPlayersOut: userOutPlayers,
      cashFromAiCr,
      rivalryIntensity: rivalry,
      aiSquad,
      userSquad,
    });

    const stillOwned =
      aiOutPlayers.every((p) => p.club === aiTeam.team_name) &&
      userOutPlayers.every((p) => p.club === userTeam.team_name);

    if (!evalRes.legalityOk || !stillOwned || !isTradeWindowOpenDay(day, seasonNumber)) {
      executeSql("UPDATE transfer_offers SET status = 'rejected' WHERE offer_id = ?", [
        off.offer_id,
      ]);
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
        [
          `ctr-walk-${off.offer_id}-${day}`,
          day,
          `${aiTeam.team_name} Walked Away from Counter`,
          `${aiTeam.team_name} ended negotiations: ${evalRes.legalityError ?? 'Trade terms or window no longer viable.'
          }`,
          'BOARD',
        ]
      );
      urgentTriggered = true;
      continue;
    }

    if (evalRes.aiScore >= 60 || (evalRes.aiScore >= 50 && Math.random() < 0.45)) {
      // ACCEPTED!
      executeMutualTradeInDb({
        clubA: aiTeam.team_name,
        clubB: userTeam.team_name,
        aPlayersOutIds: aiOutIds,
        bPlayersOutIds: userOutIds,
        cashFromAToBCr: cashFromAiCr,
      });
      executeSql(
        "UPDATE transfer_offers SET status = 'accepted', ai_reason = ? WHERE offer_id = ?",
        ['Counter-offer accepted by rival board.', off.offer_id]
      );
      const aiNames = aiOutPlayers.map((p) => p.name).join(', ') || 'Cash';
      const userNames = userOutPlayers.map((p) => p.name).join(', ') || 'Cash';
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
        [
          `ctr-acc-${off.offer_id}-${day}`,
          day,
          `Counter-Offer ACCEPTED by ${aiTeam.team_name}!`,
          `${aiTeam.team_name} agreed to your counter! ${aiNames} joined ${userTeam.team_name} for ${userNames}${cashFromAiCr !== 0
            ? ` (${cashFromAiCr > 0 ? '+' : '-'}₹${Math.abs(cashFromAiCr).toFixed(1)} Cr)`
            : ''
          }.`,
          'BOARD',
        ]
      );
      if (aiOutIds.length > 0 || userOutIds.length > 0) {
        acceptedCounterTrade = {
          incomingPlayerIds: aiOutIds,
          outgoingPlayerIds: userOutIds,
          counterpartyClub: aiTeam.team_name,
          cashCr: Math.abs(cashFromAiCr),
        };
      }
      urgentTriggered = true;
    } else if (evalRes.aiScore >= 36 && aiOutPlayers.length > 0 && userOutPlayers.length > 0) {
      // REVISED COUNTER-OFFER!
      executeSql("UPDATE transfer_offers SET status = 'rejected' WHERE offer_id = ?", [
        off.offer_id,
      ]);
      const compromisedCash = Number(
        Math.max(
          -userTeam.remaining_purse_cr * 0.5,
          Math.min(aiTeam.remaining_purse_cr - 0.5, cashFromAiCr - 1.5)
        ).toFixed(1)
      );
      const revId = `rev-${off.offer_id}-${day}`;
      const revExpDay = day + 4;
      const revExpDate = dayToDateString(revExpDay, seasonNumber);

      executeSql(
        `INSERT INTO transfer_offers (offer_id, day, from_club, to_club, offered_player_ids, requested_player_id, cash_cr, status, ai_reason, expires_day, expires_on_date, extensions_used, snoozed, counter_json) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, 0, ?)`,
        [
          revId,
          day,
          aiTeam.team_name,
          userTeam.team_name,
          JSON.stringify(aiOutIds),
          userOutIds[0],
          compromisedCash,
          `Revised Counter from ${aiTeam.team_name} trimming cash demand.`,
          revExpDay,
          revExpDate,
          JSON.stringify({
            aiPlayersOutIds: aiOutIds,
            userPlayersOutIds: userOutIds,
            cashFromAiCr: compromisedCash,
          }),
        ]
      );

      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
        [
          `msg-${revId}`,
          day,
          `Revised Counter-Offer from ${aiTeam.team_name}`,
          `${aiTeam.team_name} countered back: ${aiOutPlayers
            .map((p) => p.name)
            .join(', ')} ${compromisedCash >= 0
              ? `+ ₹${compromisedCash.toFixed(1)} Cr`
              : `for ${userOutPlayers.map((p) => p.name).join(', ')} + ₹${Math.abs(
                compromisedCash
              ).toFixed(1)} Cr cash`
          } (for ${userOutPlayers.map((p) => p.name).join(', ')}). Expires ${revExpDate}.`,
          'TRADE_OFFER',
          JSON.stringify({ offer_id: revId }),
        ]
      );
      urgentTriggered = true;
    } else {
      // WALKED AWAY!
      executeSql("UPDATE transfer_offers SET status = 'rejected' WHERE offer_id = ?", [
        off.offer_id,
      ]);
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
        [
          `ctr-walk-${off.offer_id}-${day}`,
          day,
          `${aiTeam.team_name} Walked Away`,
          `${aiTeam.team_name} rejected your counter-offer ("${evalRes.reasons[0] ?? 'Asking price is too steep.'
          }") and closed talks.`,
          'BOARD',
        ]
      );
      urgentTriggered = true;
    }
  }

  // 2. Wake up snoozed pending offers 1 day before expiry, or expire past deadline
  const refreshedOffers = loadAllStateFromDb().transferOffers;
  for (const off of refreshedOffers) {
    if (off.status !== 'pending' || off.to_club !== userClubName) continue;
    const reqPlayer = players.find((p) => p.player_id === off.requested_player_id);
    if (day > off.expires_day) {
      executeSql("UPDATE transfer_offers SET status = 'expired', snoozed = 0 WHERE offer_id = ?", [
        off.offer_id,
      ]);
      executeSql(
        "UPDATE inbox_messages SET is_read = 1 WHERE category = 'TRADE_OFFER' AND action_payload LIKE ?",
        [`%${off.offer_id}%`]
      );
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
        [
          `exp-${off.offer_id}-${day}`,
          day,
          `Trade Offer Expired (${off.from_club})`,
          `${off.from_club}'s proposal for ${reqPlayer?.name ?? 'your player'} lapsed on ${off.expires_on_date}.`,
          'BOARD',
        ]
      );
      urgentTriggered = true;
    } else if (off.snoozed && day >= off.expires_day - 1) {
      executeSql('UPDATE transfer_offers SET snoozed = 0 WHERE offer_id = ?', [off.offer_id]);
      executeSql(
        "UPDATE inbox_messages SET is_read = 0 WHERE category = 'TRADE_OFFER' AND action_payload LIKE ?",
        [`%${off.offer_id}%`]
      );
      urgentTriggered = true;
    }
  }

  return { urgentTriggered, acceptedCounterTrade };
}

export async function quickFillEmptySlotsAndEnterSeason(): Promise<{
  filledCount: number;
  summary: string;
}> {
  const { teams, players, season } = loadAllStateFromDb();
  const a = getCalendarAnchors(season.season_number);
  const pool = players
    .filter((p) => p.club === 'Auction Pool')
    .sort((a, b) => {
      const hypeA = a.overall + (a.scouted_prospect && (a.potential ?? 0) >= 84 ? 6 : 0);
      const hypeB = b.overall + (b.scouted_prospect && (b.potential ?? 0) >= 84 ? 6 : 0);
      return hypeB - hypeA;
    });
  const taken = new Set<string>();
  let totalAdded = 0;

  for (const team of teams) {
    const squad = players.filter((p) => p.club === team.team_name);
    let count = squad.length;
    let os = squad.filter((p) => p.is_overseas).length;
    let purse = team.remaining_purse_cr;

    while (count < 18 && purse >= 0.4) {
      const pick = pool.find(
        (p) =>
          !taken.has(p.player_id) &&
          (os < team.max_overseas || !p.is_overseas) &&
          Math.min(p.base_price_cr, purse) <= purse
      );
      if (!pick) break;
      const salary = Math.min(purse, Math.max(0.4, pick.base_price_cr));
      const jerseyNum = resolveJerseyNumberForClubInDb(
        team.team_name,
        pick.jersey_number,
        pick.player_id
      );
      taken.add(pick.player_id);
      executeSql(
        'UPDATE players SET club = ?, jersey_number = ?, current_salary_cr = ?, contract_years = 1, recently_acquired = 1, acquired_season = ? WHERE player_id = ?',
        [team.team_name, jerseyNum, Number(salary.toFixed(2)), season.season_number, pick.player_id]
      );
      purse = Number((purse - salary).toFixed(2));
      count++;
      if (pick.is_overseas) os++;
      totalAdded++;
    }

    executeSql('UPDATE teams SET remaining_purse_cr = ? WHERE team_name = ?', [
      purse,
      team.team_name,
    ]);
    recomputeAndSaveTeamCountsInDb(team.team_name);
    ensureFullPlayingXIInDb(team.team_name);
  }

  const nextDay = Math.max(Number(season.current_day), a.POST_TRADE_START_DAY);
  const nextDate = dayToDateString(nextDay, season.season_number);
  executeSql(
    'UPDATE season_state SET current_day = ?, current_date = ?, phase = ?, auction_completed = 1 WHERE id = 1',
    [nextDay, nextDate, getPhaseForDay(nextDay, season.season_number)]
  );
  executeSql('DELETE FROM auction_targets');
  executeSql('DELETE FROM scouted_auction_players');
  executeSql(
    "UPDATE scout_assignments SET status = 'COMPLETED' WHERE mission_type = 'AUCTION' AND status = 'ACTIVE'"
  );

  executeSql(
    'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
    [
      `auction-fill-${Date.now()}`,
      nextDay,
      'Auction Quick-Fill Complete — Post-Auction Trade Window Open!',
      `All franchise rosters met minimum 18-player depth (${totalAdded} Auction Pool signings completed). Post-Auction Trade Window runs Dec 17 – Feb 10 before IPL Season kicks off on March 10!`,
      'BOARD',
    ]
  );

  await persistDb();
  return {
    filledCount: totalAdded,
    summary: `Signed ${totalAdded} Auction Pool players. Post-Auction Trade Window is now open!`,
  };
}

function applyAuctionSaleSql(
  playerId: string,
  winningClub: string,
  finalBidCr: number,
  seasonNumber: number
): boolean {
  const player = queryOne<{
    player_id: string;
    club: string;
    jersey_number: number;
    is_overseas: number;
  }>(
    'SELECT player_id, club, jersey_number, is_overseas FROM players WHERE player_id = ?',
    [playerId]
  );
  if (!player || player.club !== 'Auction Pool') return false;

  const team = queryOne<{
    team_name: string;
    remaining_purse_cr: number;
    current_squad_size: number;
    overseas_players: number;
    max_squad_size: number;
    max_overseas: number;
  }>('SELECT * FROM teams WHERE team_name = ?', [winningClub]);
  if (!team) return false;
  if (Number(team.current_squad_size) >= Number(team.max_squad_size || 25)) return false;
  if (Number(player.is_overseas) === 1 && Number(team.overseas_players) >= Number(team.max_overseas || 8)) {
    return false;
  }

  const price = roundCr(Math.max(0.3, finalBidCr));
  if (price > Number(team.remaining_purse_cr) + 0.001) return false;

  const jerseyNum = resolveJerseyNumberForClubInDb(
    winningClub,
    Number(player.jersey_number || 18),
    playerId
  );

  executeSql(
    `UPDATE players
     SET club = ?,
         jersey_number = ?,
         current_salary_cr = ?,
         contract_years = 3,
         recently_acquired = 1,
         acquired_season = ?,
         wants_to_leave = 0,
         transfer_request_rejected = 0,
         is_transfer_listed = 0,
         in_playing_xi = 0,
         xi_order = 99
     WHERE player_id = ?`,
    [winningClub, jerseyNum, price, seasonNumber, playerId]
  );

  const nextPurse = roundCr(Math.max(0, Number(team.remaining_purse_cr) - price));
  executeSql('UPDATE teams SET remaining_purse_cr = ? WHERE team_name = ?', [
    nextPurse,
    winningClub,
  ]);
  recomputeAndSaveTeamCountsInDb(winningClub);
  return true;
}

export function signAuctionLotImmediateSql({
  playerId,
  winningClub,
  finalBidCr,
  seasonNumber,
}: {
  playerId: string;
  winningClub: string;
  finalBidCr: number;
  seasonNumber: number;
}): boolean {
  return applyAuctionSaleSql(playerId, winningClub, finalBidCr, seasonNumber);
}

export async function flushAuctionDb(): Promise<void> {
  await persistDb();
}

export async function signAuctionLotInDb({
  playerId,
  winningClub,
  finalBidCr,
}: {
  playerId: string;
  winningClub: string;
  finalBidCr: number;
}): Promise<{ ok: boolean }> {
  const { season } = loadAllStateFromDb();
  let ok = false;
  dbRunTransaction(() => {
    ok = applyAuctionSaleSql(
      playerId,
      winningClub,
      finalBidCr,
      Number(season.season_number)
    );
  });
  if (ok) {
    await persistDb();
  }
  return { ok };
}

export async function signAuctionBatchInDb(
  sales: { playerId: string; winningClub: string; finalBidCr: number }[]
): Promise<{ signedCount: number }> {
  if (sales.length === 0) return { signedCount: 0 };
  const { season } = loadAllStateFromDb();
  const sNum = Number(season.season_number);
  let signedCount = 0;

  dbRunTransaction(() => {
    for (const s of sales) {
      if (applyAuctionSaleSql(s.playerId, s.winningClub, s.finalBidCr, sNum)) {
        signedCount++;
      }
    }
  });

  await persistDb();
  return { signedCount };
}

export async function finalizeLiveAuctionInDb({
  totalSigned,
  userClubName,
  userSignedCount,
}: {
  totalSigned: number;
  userClubName: string;
  userSignedCount: number;
}): Promise<{
  emergencySigned: number;
  summary: string;
}> {
  const { teams, players, season } = loadAllStateFromDb();
  const seasonNum = Number(season.season_number);
  const a = getCalendarAnchors(seasonNum);
  const isMega = isMegaAuctionSeason(seasonNum);
  let emergencySigned = 0;

  dbRunTransaction(() => {
    // Safety minimum 18-player completion from remaining unsold Auction Pool
    const unsoldPool = players
      .filter((p) => p.club === 'Auction Pool' && !p.is_retired)
      .sort((x, y) => Number(x.base_price_cr) - Number(y.base_price_cr) || Number(y.overall) - Number(x.overall));
    const takenIds = new Set<string>();

    for (const t of teams) {
      const fresh = loadAllStateFromDb();
      const teamRow = fresh.teams.find((x) => x.team_id === t.team_id) ?? t;
      let squadCount = Number(teamRow.current_squad_size);
      let osCount = Number(teamRow.overseas_players);
      let purse = Number(teamRow.remaining_purse_cr);

      while (squadCount < MIN_SQUAD_TARGET && purse >= 0.3) {
        const pick = unsoldPool.find(
          (p) =>
            !takenIds.has(p.player_id) &&
            (!p.is_overseas || osCount < teamRow.max_overseas) &&
            Math.max(0.3, Math.min(Number(p.base_price_cr || 0.3), purse)) <= purse
        );
        if (!pick) break;
        const pay = roundCr(Math.min(purse, Math.max(0.3, Number(pick.base_price_cr || 0.3))));
        takenIds.add(pick.player_id);
        if (applyAuctionSaleSql(pick.player_id, teamRow.team_name, pay, seasonNum)) {
          squadCount++;
          if (pick.is_overseas) osCount++;
          purse = roundCr(purse - pay);
          emergencySigned++;
        } else {
          break;
        }
      }
    }

    // Re-pick & auto-order Playing XIs for all 10 clubs so marquee signings slot in properly
    const updatedPlayers = loadAllStateFromDb().players;
    for (const t of teams) {
      const squad = updatedPlayers.filter((p) => p.club === t.team_name);
      const orderedXI = pickBestPlayingXI(squad);
      executeSql('UPDATE players SET in_playing_xi = 0, xi_order = 99 WHERE club = ?', [
        t.team_name,
      ]);
      orderedXI.forEach((p, idx) => {
        executeSql('UPDATE players SET in_playing_xi = 1, xi_order = ? WHERE player_id = ?', [
          idx + 1,
          p.player_id,
        ]);
      });
      reconcileTeamCaptainInDb(t.team_name);
    }

    const nextDay = Math.max(Number(season.current_day), a.POST_TRADE_START_DAY);
    const nextDate = dayToDateString(nextDay, seasonNum);
    executeSql(
      'UPDATE season_state SET current_day = ?, current_date = ?, phase = ?, auction_completed = 1 WHERE id = 1',
      [nextDay, nextDate, getPhaseForDay(nextDay, seasonNum)]
    );
    executeSql('DELETE FROM auction_targets');
    executeSql('DELETE FROM scouted_auction_players');
    executeSql(
      "UPDATE scout_assignments SET status = 'COMPLETED' WHERE mission_type = 'AUCTION' AND status = 'ACTIVE'"
    );

    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
      [
        `auction-done-s${seasonNum}-${Date.now()}`,
        nextDay,
        `${isMega ? 'Mega' : 'Mini'} Auction Complete — Post-Auction Trade Window Open!`,
        `The gavel has fallen on the Season ${seasonNum} ${isMega ? 'Mega' : 'Mini'
        } Auction (${totalSigned + emergencySigned} total signings across 10 franchises; ${userClubName} signed ${userSignedCount}).\n\nAll 10 Playing XIs have been updated. The Post-Auction Trade Window is now open through Feb 10 before the season starts on March 10!`,
        'BOARD',
      ]
    );
  });

  await persistDb();
  return {
    emergencySigned,
    summary: `Auction complete (${totalSigned + emergencySigned} signings). Post-Auction Trade Window is open!`,
  };
}

function getSortedStandings(teams: Team[]) {
  return [...teams].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const nrrA =
      (a.overs_for > 0 ? a.runs_for / a.overs_for : 0) -
      (a.overs_against > 0 ? a.runs_against / a.overs_against : 0);
    const nrrB =
      (b.overs_for > 0 ? b.runs_for / b.overs_for : 0) -
      (b.overs_against > 0 ? b.runs_against / b.overs_against : 0);
    return nrrB - nrrA;
  });
}

function populatePlayoffMatchesIfReady(day: number) {
  const { teams, fixtures } = loadAllStateFromDb();
  const leagueFixtures = fixtures.filter((f) => f.stage === 'League');
  const allLeagueDone = leagueFixtures.every((f) => f.played);
  if (!allLeagueDone) return;

  const standings = getSortedStandings(teams);
  const q1 = fixtures.find((f) => f.match_id === 'PO-Q1');
  const el = fixtures.find((f) => f.match_id === 'PO-EL');
  const q2 = fixtures.find((f) => f.match_id === 'PO-Q2');
  const fin = fixtures.find((f) => f.match_id === 'PO-FIN');

  if (q1 && q1.home_team.startsWith('TBD') && standings.length >= 4) {
    executeSql('UPDATE fixtures SET home_team = ?, away_team = ? WHERE match_id = ?', [
      standings[0].team_name,
      standings[1].team_name,
      'PO-Q1',
    ]);
    executeSql('UPDATE fixtures SET home_team = ?, away_team = ? WHERE match_id = ?', [
      standings[2].team_name,
      standings[3].team_name,
      'PO-EL',
    ]);
    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
      [
        `playoffs-seeded-${day}`,
        day,
        'Playoffs Bracket Confirmed!',
        `Top 4 Standings locked:\n1. ${standings[0].team_name} vs 2. ${standings[1].team_name} (Qualifier 1)\n3. ${standings[2].team_name} vs 4. ${standings[3].team_name} (Eliminator)`,
        'BOARD',
      ]
    );
  }

  if (q1?.played && el?.played && q2 && q2.home_team.startsWith('TBD')) {
    const q1Loser = q1.winner === q1.home_team ? q1.away_team : q1.home_team;
    executeSql('UPDATE fixtures SET home_team = ?, away_team = ? WHERE match_id = ?', [
      q1Loser,
      el.winner,
      'PO-Q2',
    ]);
  }

  if (q1?.played && q2?.played && fin && fin.home_team.startsWith('TBD')) {
    executeSql('UPDATE fixtures SET home_team = ?, away_team = ? WHERE match_id = ?', [
      q1.winner,
      q2.winner,
      'PO-FIN',
    ]);
  }
}

function upsertMatchPlayerStatsInDb({
  seasonNumber,
  scorecard,
  playerUpdates,
  homeTeam,
  awayTeam,
}: {
  seasonNumber: number;
  scorecard: MatchScorecard;
  playerUpdates: PlayerMatchUpdate[];
  homeTeam: Team;
  awayTeam: Team;
}) {
  const shortByClub = new Map<string, string>([
    [homeTeam.team_name, homeTeam.short_code],
    [awayTeam.team_name, awayTeam.short_code],
  ]);

  const batMap = new Map(
    [
      ...(scorecard.innings1.all_batters ?? scorecard.innings1.top_batters ?? []),
      ...(scorecard.innings2.all_batters ?? scorecard.innings2.top_batters ?? []),
    ].map((b) => [b.player_id, b])
  );
  const bowlMap = new Map(
    [
      ...(scorecard.innings1.all_bowlers ?? scorecard.innings1.top_bowlers ?? []),
      ...(scorecard.innings2.all_bowlers ?? scorecard.innings2.top_bowlers ?? []),
    ].map((b) => [b.player_id, b])
  );

  for (const p of playerUpdates) {
    const existing = queryOne<Record<string, unknown>>(
      'SELECT * FROM season_player_stats WHERE season_number = ? AND player_id = ?',
      [seasonNumber, p.player_id]
    );
    const batPerf = batMap.get(p.player_id);
    const bowlPerf = bowlMap.get(p.player_id);

    const matches = Number(existing?.matches ?? 0) + 1;
    const inningsBat = Number(existing?.innings_bat ?? 0) + (batPerf ? 1 : 0);
    const runs = Number(existing?.runs ?? 0) + (batPerf ? batPerf.runs : 0);
    const ballsFaced = Number(existing?.balls_faced ?? 0) + (batPerf ? batPerf.balls : 0);
    const fours = Number(existing?.fours ?? 0) + (batPerf ? batPerf.fours : 0);
    const sixes = Number(existing?.sixes ?? 0) + (batPerf ? batPerf.sixes : 0);
    const highestScore = Math.max(
      Number(existing?.highest_score ?? 0),
      batPerf ? batPerf.runs : 0
    );

    const wickets = Number(existing?.wickets ?? 0) + (bowlPerf ? bowlPerf.wickets : 0);
    const oversBowled = Number(
      (Number(existing?.overs_bowled ?? 0) + (bowlPerf ? bowlPerf.overs : 0)).toFixed(1)
    );
    const runsConceded =
      Number(existing?.runs_conceded ?? 0) + (bowlPerf ? bowlPerf.runs : 0);

    let bestWickets = Number(existing?.best_wickets ?? 0);
    let bestRunsConceded = Number(existing?.best_runs_conceded ?? 999);
    if (bowlPerf) {
      if (
        !existing ||
        Number(existing.overs_bowled ?? 0) === 0 ||
        bowlPerf.wickets > bestWickets ||
        (bowlPerf.wickets === bestWickets && bowlPerf.runs < bestRunsConceded)
      ) {
        bestWickets = bowlPerf.wickets;
        bestRunsConceded = bowlPerf.runs;
      }
    } else if (!existing) {
      bestRunsConceded = 0;
    }

    const shortCode =
      shortByClub.get(p.club) ?? String(existing?.short_code ?? p.club.slice(0, 3).toUpperCase());

    executeSql(
      `INSERT OR REPLACE INTO season_player_stats (
        season_number, player_id, player_name, club, short_code,
        matches, innings_bat, runs, balls_faced, fours, sixes, highest_score,
        wickets, overs_bowled, runs_conceded, best_wickets, best_runs_conceded
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        seasonNumber,
        p.player_id,
        p.name,
        p.club,
        shortCode,
        matches,
        inningsBat,
        runs,
        ballsFaced,
        fours,
        sixes,
        highestScore,
        wickets,
        oversBowled,
        runsConceded,
        bestWickets,
        bestRunsConceded,
      ]
    );
  }
}

export function buildChampionCelebrationFromDb(
  targetSeasonNumber?: number
): ChampionCelebrationData | null {
  const state = loadAllStateFromDb();
  const sNum = targetSeasonNumber ?? Number(state.season.season_number);
  const hist = state.seasonHistory.find((h) => h.season_number === sNum);
  const fin = state.fixtures.find((f) => f.match_id === 'PO-FIN');
  if (!hist && (!fin || !fin.played)) return null;

  const champName = hist?.champion_team ?? fin?.winner ?? '';
  const runnerName =
    hist?.runner_up_team ??
    (fin ? (fin.winner === fin.home_team ? fin.away_team : fin.home_team) : '');
  const championTeam = state.teams.find((t) => t.team_name === champName);
  const runnerUpTeam = state.teams.find((t) => t.team_name === runnerName);
  if (!championTeam || !runnerUpTeam) return null;

  const userTeam = state.teams.find((t) => t.team_id === state.manager.club_id) ?? state.teams[0];
  let parsedScorecard: MatchScorecard | null = null;
  if (fin?.scorecard_json) {
    try {
      parsedScorecard = JSON.parse(fin.scorecard_json) as MatchScorecard;
    } catch {
      parsedScorecard = null;
    }
  }

  const orangeLeader = getOrangeCapLeaderboard(state.seasonPlayerStats, sNum, 1)[0] ?? null;
  const purpleLeader = getPurpleCapLeaderboard(state.seasonPlayerStats, sNum, 1)[0] ?? null;
  const mvpLeader = getTournamentMVPLeader(state.seasonPlayerStats, sNum);

  const orangeCap = orangeLeader
    ? {
      player_id: orangeLeader.player_id,
      player_name: orangeLeader.player_name,
      club: orangeLeader.club,
      short_code: orangeLeader.short_code,
      runs: orangeLeader.runs,
      strikeRate: orangeLeader.strikeRate,
    }
    : hist
      ? {
        player_id: '',
        player_name: hist.orange_cap_player,
        club: hist.orange_cap_team,
        short_code: hist.orange_cap_code,
        runs: hist.orange_cap_runs,
        strikeRate: 0,
      }
      : null;

  const purpleCap = purpleLeader
    ? {
      player_id: purpleLeader.player_id,
      player_name: purpleLeader.player_name,
      club: purpleLeader.club,
      short_code: purpleLeader.short_code,
      wickets: purpleLeader.wickets,
      economy: purpleLeader.economy,
    }
    : hist
      ? {
        player_id: '',
        player_name: hist.purple_cap_player,
        club: hist.purple_cap_team,
        short_code: hist.purple_cap_code,
        wickets: hist.purple_cap_wickets,
        economy: 0,
      }
      : null;

  const mvp = mvpLeader
    ? {
      player_id: mvpLeader.player_id,
      player_name: mvpLeader.player_name,
      club: mvpLeader.club,
      short_code: mvpLeader.short_code,
      runs: mvpLeader.runs,
      wickets: mvpLeader.wickets,
      points: mvpLeader.mvpPoints,
    }
    : hist
      ? {
        player_id: '',
        player_name: hist.mvp_player,
        club: hist.mvp_team,
        short_code:
          state.teams.find((t) => t.team_name === hist.mvp_team)?.short_code ?? '',
        runs: 0,
        wickets: 0,
        points: 0,
      }
      : null;

  return {
    seasonNumber: sNum,
    championTeam,
    runnerUpTeam,
    titlesWonAfter: championTeam.titles_won,
    isUserChampion: championTeam.team_id === userTeam.team_id,
    userInFinal:
      championTeam.team_id === userTeam.team_id || runnerUpTeam.team_id === userTeam.team_id,
    finalMargin:
      hist?.final_margin ?? parsedScorecard?.result_text ?? `${championTeam.team_name} won`,
    finalScoreline:
      hist?.final_scoreline ??
      (fin ? `${fin.home_team} ${fin.home_score} vs ${fin.away_team} ${fin.away_score}` : ''),
    momName: parsedScorecard?.mom_name ?? championTeam.short_code,
    momSummary: parsedScorecard?.mom_summary ?? 'Championship-winning Final performance',
    orangeCap,
    purpleCap,
    mvp,
  };
}

function runSingleFixtureAndSave({
  fx,
  userClubName,
  userOrderedXI = null,
  userMentality = 'Balanced',
  pitchCondition = null,
}: {
  fx: Fixture;
  userClubName: string;
  userOrderedXI?: Player[] | null;
  userMentality?: TacticalMentality;
  pitchCondition?: PitchCondition | null;
}) {
  const { teams, players, coaches, season } = loadAllStateFromDb();
  const seasonNumber = Number(season?.season_number ?? 1);
  const homeTeam = teams.find((t) => t.team_name === fx.home_team)!;
  const awayTeam = teams.find((t) => t.team_name === fx.away_team)!;
  const homeSquad = players.filter((p) => p.club === homeTeam.team_name);
  const awaySquad = players.filter((p) => p.club === awayTeam.team_name);
  const homeCoaches = coaches.filter((c) => c.team === homeTeam.team_name);
  const awayCoaches = coaches.filter((c) => c.team === awayTeam.team_name);

  const sim = simulateT20Match({
    fixture: fx,
    homeTeam,
    awayTeam,
    homeSquad,
    awaySquad,
    homeCoaches,
    awayCoaches,
    userClubName,
    userOrderedXI,
    userMentality,
    pitchCondition,
  });

  executeSql(
    `UPDATE fixtures SET played = 1, home_score = ?, away_score = ?, winner = ?, scorecard_json = ? WHERE match_id = ?`,
    [
      sim.homeScoreDisplay,
      sim.awayScoreDisplay,
      sim.winner,
      JSON.stringify(sim.scorecard),
      fx.match_id,
    ]
  );

  const homeWon = sim.winner === homeTeam.team_name;
  if (fx.stage === 'League') {
    executeSql(
      `UPDATE teams SET wins = wins + ?, losses = losses + ?, points = points + ?, runs_for = runs_for + ?, overs_for = overs_for + ?, runs_against = runs_against + ?, overs_against = overs_against + ?, fan_confidence = MIN(100, MAX(15, fan_confidence + ?)), board_confidence = MIN(100, MAX(15, board_confidence + ?)) WHERE team_name = ?`,
      [
        homeWon ? 1 : 0,
        homeWon ? 0 : 1,
        homeWon ? 2 : 0,
        sim.homeSummary.runs,
        sim.homeSummary.overs,
        sim.awaySummary.runs,
        sim.awaySummary.overs,
        homeWon ? 3 : -2,
        homeWon ? 3 : -2,
        homeTeam.team_name,
      ]
    );
    executeSql(
      `UPDATE teams SET wins = wins + ?, losses = losses + ?, points = points + ?, runs_for = runs_for + ?, overs_for = overs_for + ?, runs_against = runs_against + ?, overs_against = overs_against + ?, fan_confidence = MIN(100, MAX(15, fan_confidence + ?)), board_confidence = MIN(100, MAX(15, board_confidence + ?)) WHERE team_name = ?`,
      [
        homeWon ? 0 : 1,
        homeWon ? 1 : 0,
        homeWon ? 0 : 2,
        sim.awaySummary.runs,
        sim.awaySummary.overs,
        sim.homeSummary.runs,
        sim.homeSummary.overs,
        homeWon ? -2 : 3,
        homeWon ? -2 : 3,
        awayTeam.team_name,
      ]
    );
  }

  let directorDelta = 0;
  let fanDelta = 0;
  let boardDelta = 0;
  const isUserMatch =
    homeTeam.team_name === userClubName || awayTeam.team_name === userClubName;
  if (isUserMatch) {
    const userWon = sim.winner === userClubName;
    fanDelta = userWon ? 3 : -2;
    boardDelta = userWon ? 3 : -2;
    directorDelta = userWon ? 2 : -1;

    const mgr = queryOne<{ director_rating: number }>(
      'SELECT director_rating FROM manager_profile WHERE id = 1'
    );
    const nextRating = Math.max(
      20,
      Math.min(99, Number(mgr?.director_rating ?? 50) + directorDelta)
    );
    const nextLevel = Math.max(1, 1 + Math.floor((nextRating - 50) / 10));
    executeSql(
      'UPDATE manager_profile SET director_rating = ?, director_level = ? WHERE id = 1',
      [nextRating, nextLevel]
    );
  }

  // Track captaincy record (matches & wins) and apply supporter-approval drag if fan likeness < 70
  for (const [club, clubSquad, capId, teamWon] of [
    [homeTeam, homeSquad, sim.homeCaptainId, homeWon],
    [awayTeam, awaySquad, sim.awayCaptainId, !homeWon],
  ] as const) {
    const cap =
      (capId ? clubSquad.find((p) => p.player_id === capId) : null) ??
      clubSquad.find((p) => p.player_id === club.captain_player_id) ??
      null;
    if (cap) {
      executeSql(
        'UPDATE players SET captain_matches = COALESCE(captain_matches, 0) + 1, captain_wins = COALESCE(captain_wins, 0) + ? WHERE player_id = ?',
        [teamWon ? 1 : 0, cap.player_id]
      );
    }
    const capEval = evaluateCaptainStatus(cap, clubSquad);
    if (capEval.perMatchFanDelta < 0) {
      executeSql(
        'UPDATE teams SET fan_confidence = MIN(100, MAX(15, fan_confidence + ?)) WHERE team_id = ?',
        [capEval.perMatchFanDelta, club.team_id]
      );
      if (club.team_name === userClubName) {
        fanDelta += capEval.perMatchFanDelta;
      }
    }
  }

  for (const u of sim.playerUpdates) {
    if (u.ovrDelta > 0) {
      executeSql(
        `UPDATE players SET form = ?, morale = ?, morale_status = ?, fan_likeness = ?, injury_status = ?, injured_matches_left = ?, wants_to_leave = ?, overall = ?, bat = ?, bowl = ?, field = ? WHERE player_id = ?`,
        [
          u.form,
          u.morale,
          deriveMoraleStatus(u.morale),
          u.fan_likeness,
          u.injury_status,
          u.injured_matches_left,
          u.wants_to_leave,
          u.nextOverall,
          u.nextBat,
          u.nextBowl,
          u.nextField,
          u.player_id,
        ]
      );

      if (u.club === userClubName) {
        executeSql(
          'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
          [
            `yb-${u.player_id}-${fx.day}-${seasonNumber}`,
            fx.day,
            `Youth Breakthrough: ${u.name} (+${u.ovrDelta} OVR)`,
            `Live match exposure paid off! ${u.name} impressed against ${homeTeam.team_name === userClubName ? awayTeam.team_name : homeTeam.team_name
            } and improved mid-season from ${u.oldOverall} to ${u.nextOverall} OVR.`,
            'GENERAL',
            null,
          ]
        );
      }
    } else {
      executeSql(
        `UPDATE players SET form = ?, morale = ?, morale_status = ?, fan_likeness = ?, injury_status = ?, injured_matches_left = ?, wants_to_leave = ? WHERE player_id = ?`,
        [
          u.form,
          u.morale,
          deriveMoraleStatus(u.morale),
          u.fan_likeness,
          u.injury_status,
          u.injured_matches_left,
          u.wants_to_leave,
          u.player_id,
        ]
      );
    }
  }

  for (const r of sim.recoveryUpdates) {
    executeSql(
      'UPDATE players SET injured_matches_left = ?, injury_status = ? WHERE player_id = ?',
      [r.injured_matches_left, r.injury_status, r.player_id]
    );
  }

  // If any match injury occurred (especially to a captain), remove from active XI and reassign XI captain if needed
  const newlyInjured = sim.playerUpdates.filter((u) => u.injured_matches_left > 0);
  if (newlyInjured.length > 0) {
    for (const u of newlyInjured) {
      executeSql('UPDATE players SET in_playing_xi = 0, xi_order = 99 WHERE player_id = ?', [
        u.player_id,
      ]);
    }
    reconcileTeamCaptainInDb(homeTeam.team_name);
    reconcileTeamCaptainInDb(awayTeam.team_name);
  }

  // Record cumulative Orange Cap, Purple Cap & MVP batting/bowling stats for all 22 XI players
  upsertMatchPlayerStatsInDb({
    seasonNumber,
    scorecard: sim.scorecard,
    playerUpdates: sim.playerUpdates,
    homeTeam,
    awayTeam,
  });

  for (const tr of sim.dramaTriggers) {
    if (tr.club === userClubName) {
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
        [
          `tr-${tr.player_id}-${fx.day}`,
          fx.day,
          `Urgent Transfer Request: ${tr.name}`,
          `${tr.name} has formally requested a release/trade after morale dropped to ${tr.morale} and fan approval fell to ${tr.fan_likeness}. Keeping them against their will triggers a -25% performance penalty.`,
          'TRANSFER_REQUEST',
          JSON.stringify({ player_id: tr.player_id, status: 'pending' }),
        ]
      );
    }
  }

  if (isUserMatch) {
    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
      [
        `match-${fx.match_id}-${fx.day}`,
        fx.day,
        `${fx.stage} Result: ${sim.scorecard.result_text}`,
        `${homeTeam.short_code} ${sim.homeScoreDisplay} vs ${awayTeam.short_code} ${sim.awayScoreDisplay}. Player of the Match: ${sim.scorecard.mom_name} (${sim.scorecard.mom_summary}).`,
        'MATCH',
        JSON.stringify({ matchId: fx.match_id }),
      ]
    );
  }

  if (fx.stage === 'Final') {
    executeSql('UPDATE teams SET titles_won = titles_won + 1 WHERE team_name = ?', [
      sim.winner,
    ]);
    if (sim.winner === userClubName) {
      executeSql(
        'UPDATE teams SET fan_confidence = MIN(100, fan_confidence + 15), board_confidence = MIN(100, board_confidence + 18), club_wealth_cr = ROUND(club_wealth_cr + 25.0, 2) WHERE team_name = ?',
        [userClubName]
      );
      const mgrNow = queryOne<{ director_rating: number }>(
        'SELECT director_rating FROM manager_profile WHERE id = 1'
      );
      const champRating = Math.min(99, Number(mgrNow?.director_rating ?? 50) + 8);
      const champLevel = Math.max(1, 1 + Math.floor((champRating - 50) / 10));
      executeSql(
        'UPDATE manager_profile SET director_rating = ?, director_level = ? WHERE id = 1',
        [champRating, champLevel]
      );
    }

    const postFinalState = loadAllStateFromDb();
    const winnerTeamAfter =
      postFinalState.teams.find((t) => t.team_name === sim.winner) ?? homeTeam;
    const runnerUpTeam =
      postFinalState.teams.find((t) => t.team_name === sim.loser) ?? awayTeam;
    const orangeWinner =
      getOrangeCapLeaderboard(postFinalState.seasonPlayerStats, seasonNumber, 1)[0] ?? null;
    const purpleWinner =
      getPurpleCapLeaderboard(postFinalState.seasonPlayerStats, seasonNumber, 1)[0] ?? null;
    const mvpWinner = getTournamentMVPLeader(postFinalState.seasonPlayerStats, seasonNumber);

    const finalScoreline = `${homeTeam.short_code} ${sim.homeScoreDisplay} vs ${awayTeam.short_code} ${sim.awayScoreDisplay}`;
    const finalMargin = sim.scorecard.result_text;

    executeSql(
      `INSERT OR REPLACE INTO season_history (
        season_number, champion_team, champion_code, runner_up_team, runner_up_code,
        final_margin, final_scoreline,
        orange_cap_player, orange_cap_team, orange_cap_code, orange_cap_runs,
        purple_cap_player, purple_cap_team, purple_cap_code, purple_cap_wickets,
        mvp_player, mvp_team
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        seasonNumber,
        winnerTeamAfter.team_name,
        winnerTeamAfter.short_code,
        runnerUpTeam.team_name,
        runnerUpTeam.short_code,
        finalMargin,
        finalScoreline,
        orangeWinner?.player_name ?? sim.scorecard.mom_name,
        orangeWinner?.club ?? winnerTeamAfter.team_name,
        orangeWinner?.short_code ?? winnerTeamAfter.short_code,
        orangeWinner?.runs ?? 0,
        purpleWinner?.player_name ?? '',
        purpleWinner?.club ?? winnerTeamAfter.team_name,
        purpleWinner?.short_code ?? winnerTeamAfter.short_code,
        purpleWinner?.wickets ?? 0,
        mvpWinner?.player_name ?? sim.scorecard.mom_name,
        mvpWinner?.club ?? winnerTeamAfter.team_name,
      ]
    );

    const winnerCoach = postFinalState.coaches.find(
      (c) => c.team === winnerTeamAfter.team_name && c.role === 'Head Coach'
    );
    const pressCount = postFinalState.inbox.filter((m) => m.category === 'PRESS').length + 1;
    const championsIssue = buildChampionsTabloidIssue({
      winnerTeam: winnerTeamAfter,
      runnerUpTeam,
      finalScoreline,
      finalMargin,
      momName: sim.scorecard.mom_name,
      momSummary: sim.scorecard.mom_summary,
      orangeCapPlayer: orangeWinner?.player_name ?? sim.scorecard.mom_name,
      orangeCapRuns: orangeWinner?.runs ?? 0,
      purpleCapPlayer: purpleWinner?.player_name ?? '',
      purpleCapWickets: purpleWinner?.wickets ?? 0,
      mvpPlayer: mvpWinner?.player_name ?? sim.scorecard.mom_name,
      manager: postFinalState.manager,
      winnerCoach: winnerCoach ?? null,
      season: postFinalState.season,
      teams: postFinalState.teams,
      inbox: postFinalState.inbox,
      issueNumber: pressCount,
    });
    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [
        championsIssue.id,
        fx.day,
        `CRICKET DAILY #${championsIssue.issue_number}: ${championsIssue.headline}`,
        `${championsIssue.sub_headline}\n\n"${championsIssue.interview_quote}" — ${championsIssue.interviewee_name}`,
        'PRESS',
        JSON.stringify({ issue: championsIssue }),
      ]
    );

    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
      [
        `champ-s${seasonNumber}-${fx.day}`,
        fx.day,
        `CHAMPIONS: ${sim.winner} win the Season ${seasonNumber} IPL Title!`,
        `${sim.scorecard.result_text}! ${sim.scorecard.mom_name} (${sim.scorecard.mom_summary}) starred in the Final.\n• Orange Cap: ${orangeWinner?.player_name ?? '-'} (${orangeWinner?.runs ?? 0} runs)\n• Purple Cap: ${purpleWinner?.player_name ?? '-'} (${purpleWinner?.wickets ?? 0} wkts)${sim.winner === userClubName ? '\n\nChampionship Bonus: +₹25.00 Cr Ops Budget credited!' : ''
        }`,
        'BOARD',
      ]
    );
    executeSql("UPDATE season_state SET phase = 'Season Complete' WHERE id = 1");
  }

  return {
    sim,
    homeTeam,
    awayTeam,
    fanDelta,
    boardDelta,
    directorDelta,
  };
}

function simulateAiOnlyFixturesForDay(
  day: number,
  userClubName: string,
  excludeMatchId?: string
): AroundLeagueResult[] {
  populatePlayoffMatchesIfReady(day);
  const { fixtures } = loadAllStateFromDb();
  const aiFixtures = fixtures.filter(
    (f) =>
      f.day <= day &&
      !f.played &&
      !f.home_team.startsWith('TBD') &&
      f.match_id !== excludeMatchId &&
      f.home_team !== userClubName &&
      f.away_team !== userClubName
  );

  const results: AroundLeagueResult[] = [];
  for (const fx of aiFixtures) {
    const res = runSingleFixtureAndSave({ fx, userClubName });
    results.push({
      match_id: fx.match_id,
      stage: fx.stage,
      home_short: res.homeTeam.short_code,
      away_short: res.awayTeam.short_code,
      home_score: res.sim.homeScoreDisplay,
      away_score: res.sim.awayScoreDisplay,
      winner: res.sim.winner,
    });
  }
  populatePlayoffMatchesIfReady(day);
  return results;
}

export async function playUserMatchDayInDb({
  matchId,
  orderedXIIds,
  mentality,
  pitchCondition,
}: {
  matchId: string;
  orderedXIIds: string[];
  mentality: TacticalMentality;
  pitchCondition: PitchCondition;
}): Promise<MatchDayPostResult> {
  const { manager, teams, players, fixtures, season } = loadAllStateFromDb();
  const userTeam = teams.find((t) => t.team_id === manager.club_id) ?? teams[0];
  const fx = fixtures.find((f) => f.match_id === matchId)!;

  executeSql('UPDATE players SET in_playing_xi = 0, xi_order = 99 WHERE club = ?', [
    userTeam.team_name,
  ]);
  orderedXIIds.forEach((pid, idx) => {
    executeSql('UPDATE players SET in_playing_xi = 1, xi_order = ? WHERE player_id = ?', [
      idx + 1,
      pid,
    ]);
  });
  reconcileTeamCaptainInDb(userTeam.team_name);

  const orderedXI = orderedXIIds
    .map((id) => players.find((p) => p.player_id === id))
    .filter((p): p is Player => Boolean(p));

  const mainRes = runSingleFixtureAndSave({
    fx,
    userClubName: userTeam.team_name,
    userOrderedXI: orderedXI,
    userMentality: mentality,
    pitchCondition,
  });

  const aiResults = simulateAiOnlyFixturesForDay(
    Number(season.current_day),
    userTeam.team_name,
    fx.match_id
  );

  await persistDb();

  const updatedFixture = queryOne<Fixture>('SELECT * FROM fixtures WHERE match_id = ?', [
    fx.match_id,
  ])!;

  const userUpdates = mainRes.sim.playerUpdates.filter(
    (u) => u.club === userTeam.team_name
  );

  return {
    fixture: {
      ...updatedFixture,
      day: Number(updatedFixture.day),
      played: Boolean(updatedFixture.played),
    },
    scorecard: mainRes.sim.scorecard,
    userClubName: userTeam.team_name,
    userWon: mainRes.sim.winner === userTeam.team_name,
    userPlayerUpdates: userUpdates,
    youthBreakouts: userUpdates.filter((u) => u.ovrDelta > 0),
    newInjuries: userUpdates.filter((u) => u.newInjury),
    dramaTriggers: mainRes.sim.dramaTriggers.filter((d) => d.club === userTeam.team_name),
    fanDelta: mainRes.fanDelta,
    boardDelta: mainRes.boardDelta,
    directorDelta: mainRes.directorDelta,
    aiResults,
  };
}

/**
 * Computes what the smart bottom-right dock button should show & do right now.
 */
export function getAdvanceDockState({
  season,
  teams,
  managerClubId,
  fixtures,
  inbox,
  transferOffers,
}: {
  season: SeasonState | null;
  teams: Team[];
  managerClubId: string;
  fixtures: Fixture[];
  inbox: InboxMessage[];
  transferOffers: TransferOffer[];
}): AdvanceDockState {
  if (!season) {
    return { mode: 'advance', label: 'Advance >>', milestoneText: '', urgentInboxCount: 0 };
  }

  const userTeam = teams.find((t) => t.team_id === managerClubId) ?? teams[0];
  const a = getCalendarAnchors(season.season_number);
  const day = Number(season.current_day);

  // Urgent actionable Inbox count:
  // 1) Pending incoming TRADE_OFFER not snoozed
  // 2) Pending TRANSFER_REQUEST
  // 3) Unread BOARD warnings/counter replies that arrived cleanly
  const urgentOfferIds = new Set(
    transferOffers
      .filter((o) => o.to_club === userTeam?.team_name && o.status === 'pending' && !o.snoozed)
      .map((o) => o.offer_id)
  );
  const urgentMsgs = inbox.filter((m) => {
    if (m.category === 'TRADE_OFFER') {
      const oid = String(m.action_payload?.offer_id ?? '');
      return urgentOfferIds.has(oid);
    }
    if (m.category === 'TRANSFER_REQUEST') {
      return m.action_payload?.status === 'pending' && !m.action_payload?.resolved;
    }
    if (m.category === 'SCOUT_REPORT' && !m.is_read) {
      return true;
    }
    if (!m.is_read && (m.title.includes('Closing Soon') || m.title.includes('Counter-Offer') || m.title.includes('Walked Away') || m.title.includes('Withdrew'))) {
      return true;
    }
    return false;
  });

  // Compute Next Milestone micro-label
  const nextUserMatch = fixtures.find(
    (f) =>
      !f.played &&
      !f.home_team.startsWith('TBD') &&
      (f.home_team === userTeam?.team_name || f.away_team === userTeam?.team_name)
  );
  let milestoneText = '';
  if (day < a.RETENTION_DAY) {
    milestoneText = `Next: Retention Day (Nov 17)`;
  } else if (day === a.RETENTION_DAY && !season.retention_submitted) {
    milestoneText = 'Submit Final Squad Retentions';
  } else if (day < a.AUCTION_DAY) {
    milestoneText = 'Next: Player Auction (Dec 16)';
  } else if (day === a.AUCTION_DAY && !season.auction_completed) {
    milestoneText = 'Auction Day Scheduled';
  } else if (day <= a.POST_TRADE_END_DAY) {
    milestoneText = 'Trade Window Closes Feb 10';
  } else if (nextUserMatch) {
    const oppName =
      nextUserMatch.home_team === userTeam?.team_name
        ? nextUserMatch.away_team
        : nextUserMatch.home_team;
    const oppShort = teams.find((t) => t.team_name === oppName)?.short_code ?? oppName;
    milestoneText = `Next: Match vs ${oppShort} (${dayToDateString(
      nextUserMatch.day,
      season.season_number
    ).slice(5)})`;
  } else {
    milestoneText = `Next: Playoffs / Season End`;
  }

  // Priority checks for dynamic button transformation
  if (day === a.RETENTION_DAY && !season.retention_submitted) {
    return {
      mode: 'retention',
      label: 'Retention Day >>',
      milestoneText,
      urgentInboxCount: urgentMsgs.length,
    };
  }

  if (day === a.AUCTION_DAY && !season.auction_completed) {
    return {
      mode: 'auction',
      label: 'Auction Day >>',
      milestoneText,
      urgentInboxCount: urgentMsgs.length,
    };
  }

  const todayUserMatch = fixtures.find(
    (f) =>
      f.day <= day &&
      !f.played &&
      !f.home_team.startsWith('TBD') &&
      (f.home_team === userTeam?.team_name || f.away_team === userTeam?.team_name)
  );
  if (todayUserMatch) {
    return {
      mode: 'match',
      label: 'Match Day >>',
      milestoneText,
      urgentInboxCount: urgentMsgs.length,
    };
  }

  if (urgentMsgs.length > 0) {
    return {
      mode: 'inbox',
      label: `Inbox (${urgentMsgs.length}) >>`,
      milestoneText: 'Action required in Inbox',
      urgentInboxCount: urgentMsgs.length,
    };
  }

  const finalFx = fixtures.find((f) => f.match_id === 'PO-FIN');
  if (finalFx?.played || season.phase === 'Season Complete') {
    return {
      mode: 'season_end',
      label: `Start Season ${season.season_number + 1} >>`,
      milestoneText: 'Season Complete — Run Aging & Rollover',
      urgentInboxCount: 0,
    };
  }

  return {
    mode: 'advance',
    label: 'Advance >>',
    milestoneText,
    urgentInboxCount: 0,
  };
}

export interface SingleDayStepResult {
  day: number;
  date: string;
  phase: string;
  stopReason:
  | 'none'
  | 'retention'
  | 'auction'
  | 'match'
  | 'inbox'
  | 'tutorial'
  | 'season_complete';
  pendingUserMatch: Fixture | null;
  aiResults: AroundLeagueResult[];
  acceptedCounterTrade: {
    incomingPlayerIds: string[];
    outgoingPlayerIds: string[];
    counterpartyClub: string;
    cashCr: number;
  } | null;
}

/**
 * Advances the calendar by 1 day (or detects an already-blocking User event on current_day).
 * Used both by the paced sliding Bottom Calendar Drawer and synchronous smartAdvanceInDb.
 */
export async function stepSingleCalendarDayInDb(
  skipPersistIfNoStop = false,
  checkExistingToday = false
): Promise<SingleDayStepResult> {
  const state = loadAllStateFromDb();
  const { season, manager, teams, fixtures } = state;
  const userTeam = teams.find((t) => t.team_id === manager.club_id) ?? teams[0];
  const seasonNum = Number(season.season_number);
  const a = getCalendarAnchors(seasonNum);
  const currDay = Number(season.current_day);

  if (checkExistingToday) {
    if (currDay === a.RETENTION_DAY && !season.retention_submitted) {
      return {
        day: currDay,
        date: season.current_date,
        phase: season.phase,
        stopReason: 'retention',
        pendingUserMatch: null,
        aiResults: [],
        acceptedCounterTrade: null,
      };
    }
    if (currDay === a.AUCTION_DAY && !season.auction_completed) {
      return {
        day: currDay,
        date: season.current_date,
        phase: season.phase,
        stopReason: 'auction',
        pendingUserMatch: null,
        aiResults: [],
        acceptedCounterTrade: null,
      };
    }
    const existingUserMatch = fixtures.find(
      (f) =>
        f.day <= currDay &&
        !f.played &&
        !f.home_team.startsWith('TBD') &&
        (f.home_team === userTeam.team_name || f.away_team === userTeam.team_name)
    );
    if (existingUserMatch) {
      return {
        day: currDay,
        date: season.current_date,
        phase: season.phase,
        stopReason: 'match',
        pendingUserMatch: existingUserMatch,
        aiResults: [],
        acceptedCounterTrade: null,
      };
    }
  }

  const finalFx = fixtures.find((f) => f.match_id === 'PO-FIN');
  if (finalFx?.played || currDay > a.FINAL_DAY) {
    executeSql("UPDATE season_state SET phase = 'Season Complete' WHERE id = 1");
    await persistDb();
    return {
      day: currDay,
      date: season.current_date,
      phase: 'Season Complete',
      stopReason: 'season_complete',
      pendingUserMatch: null,
      aiResults: [],
      acceptedCounterTrade: null,
    };
  }

  const nextDay = currDay + 1;
  const nextDate = dayToDateString(nextDay, seasonNum);
  const nextPhase = getPhaseForDay(nextDay, seasonNum);

  executeSql(
    'UPDATE season_state SET current_day = ?, current_date = ?, phase = ? WHERE id = 1',
    [nextDay, nextDate, nextPhase]
  );

  // 1. Transfer & counter-offer events + Scout report completions
  const tut = getTutorialStateInDb();
  const transferTick = processDailyTransferEvents(nextDay, seasonNum, userTeam.team_name);
  const scoutArrived = processCompletedScoutAssignmentsForDay({
    day: nextDay,
    userClubName: userTeam.team_name,
  });
  let stopForInbox = transferTick.urgentTriggered || scoutArrived;
  const acceptedCounterTrade = transferTick.acceptedCounterTrade;

  // Tutorial Beat 4: After scout report completes, open Auction tab & guide user through scout report -> auction
  if (tut.step === 'wait_for_scout_report' && scoutArrived) {
    const hasAuctionDiscovery = loadAllStateFromDb().scoutedAuctionPlayers.some(
      (sp) => sp.status === 'DISCOVERED' && sp.discovered_day === nextDay
    );
    if (hasAuctionDiscovery) {
      setTutorialStateInDb('scout_report_review', nextDay);
      stopForInbox = true;
    }
  }

  // 2. Trade Windows (periodic AI offer + 48h closing warnings)
  const suppressRandomOffersForTutorial =
    tut.step === 'home_advance_retention' ||
    tut.step === 'wait_for_scouting' ||
    tut.step === 'wait_for_transfers';

  if (isTradeWindowOpenDay(nextDay, seasonNum)) {
    if (
      tut.step === 'wait_for_transfers' &&
      nextDay >= Math.max(currDay + 1, (tut.anchorDay || currDay) + 2)
    ) {
      maybeCreateAiTradeOfferForUser(nextDay, seasonNum, userTeam.team_name, true);
      setTutorialStateInDb('inbox_trade_offer', nextDay);
      stopForInbox = true;
    } else if (nextDay === a.PRE_TRADE_WARN_DAY && !season.pre_trade_warned) {
      executeSql('UPDATE season_state SET pre_trade_warned = 1 WHERE id = 1');
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
        [
          `warn-pre-${seasonNum}`,
          nextDay,
          'Pre-Auction Trade Window Closing Soon (48 Hours)',
          `Only 2 days remain before the Pre-Auction Trade Window closes on Dec 9 (${seasonNum + 2025}). Finalize any pending swaps before Player Auction Day!`,
          'BOARD',
        ]
      );
      stopForInbox = true;
    } else if (nextDay === a.POST_TRADE_WARN_DAY && !season.post_trade_warned) {
      executeSql('UPDATE season_state SET post_trade_warned = 1 WHERE id = 1');
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
        [
          `warn-post-${seasonNum}`,
          nextDay,
          'Post-Auction Trade Window Closing Soon (48 Hours)',
          `Only 2 days remain before rosters lock on Feb 10 (${seasonNum + 2026}) ahead of the IPL season!`,
          'BOARD',
        ]
      );
      stopForInbox = true;
    } else if (
      !suppressRandomOffersForTutorial &&
      (nextDay % 21 === 0 || (nextDay <= a.PRE_TRADE_END_DAY && nextDay % 12 === 0))
    ) {
      const created = maybeCreateAiTradeOfferForUser(
        nextDay,
        seasonNum,
        userTeam.team_name
      );
      if (created) stopForInbox = true;
    }

    // Autonomous background AI-vs-AI trades + clear-out releases (silent, never blocks Advance >>)
    runDailyAiVsAiTrades({
      day: nextDay,
      seasonNumber: seasonNum,
      userClubName: userTeam.team_name,
      executeMutualTradeInDb,
      releasePlayerInDb,
    });
  }

  // Tutorial Beat 2: 3 days after Retention Day -> unlock Scouting & pause calendar
  if (tut.step === 'wait_for_scouting' && nextDay >= (tut.anchorDay || a.RETENTION_DAY) + 3) {
    setTutorialStateInDb('scouting_intro', nextDay);
    await persistDb();
    return {
      day: nextDay,
      date: nextDate,
      phase: nextPhase,
      stopReason: 'tutorial',
      pendingUserMatch: null,
      aiResults: [],
      acceptedCounterTrade,
    };
  }

  // 3. Retention Deadline Day (Nov 17)
  if (nextDay === a.RETENTION_DAY && !season.retention_submitted) {
    if (tut.step === 'home_advance_retention') {
      setTutorialStateInDb('retention_day', nextDay);
    }
    await persistDb();
    return {
      day: nextDay,
      date: nextDate,
      phase: nextPhase,
      stopReason: 'retention',
      pendingUserMatch: null,
      aiResults: [],
      acceptedCounterTrade,
    };
  }

  // 4. Player Auction Day (Dec 16)
  if (nextDay === a.AUCTION_DAY && !season.auction_completed) {
    if (tut.step !== 'completed' && tut.step !== 'ask') {
      setTutorialStateInDb('auction_tour', nextDay);
    }
    await persistDb();
    return {
      day: nextDay,
      date: nextDate,
      phase: nextPhase,
      stopReason: 'auction',
      pendingUserMatch: null,
      aiResults: [],
      acceptedCounterTrade,
    };
  }

  // 5. IPL League Season & Playoffs (March 10 – May 15)
  let dayAi: AroundLeagueResult[] = [];
  if (nextDay >= a.SEASON_START_DAY && nextDay <= a.FINAL_DAY) {
    populatePlayoffMatchesIfReady(nextDay);
    const updatedFixtures = loadAllStateFromDb().fixtures;
    const userMatch =
      updatedFixtures.find(
        (f) =>
          f.day <= nextDay &&
          !f.played &&
          !f.home_team.startsWith('TBD') &&
          (f.home_team === userTeam.team_name || f.away_team === userTeam.team_name)
      ) ?? null;

    if (userMatch) {
      await persistDb();
      return {
        day: nextDay,
        date: nextDate,
        phase: nextPhase,
        stopReason: 'match',
        pendingUserMatch: userMatch,
        aiResults: [],
        acceptedCounterTrade,
      };
    }

    dayAi = simulateAiOnlyFixturesForDay(nextDay, userTeam.team_name);
    const finAfter = loadAllStateFromDb().fixtures.find((f) => f.match_id === 'PO-FIN');
    if (finAfter?.played || nextDay >= a.FINAL_DAY) {
      executeSql("UPDATE season_state SET phase = 'Season Complete' WHERE id = 1");
      await persistDb();
      return {
        day: nextDay,
        date: nextDate,
        phase: 'Season Complete',
        stopReason: 'season_complete',
        pendingUserMatch: null,
        aiResults: dayAi,
        acceptedCounterTrade,
      };
    }
  }

  if (stopForInbox) {
    await persistDb();
    return {
      day: nextDay,
      date: nextDate,
      phase: nextPhase,
      stopReason: 'inbox',
      pendingUserMatch: null,
      aiResults: dayAi,
      acceptedCounterTrade,
    };
  }

  if (!skipPersistIfNoStop) {
    await persistDb();
  }

  return {
    day: nextDay,
    date: nextDate,
    phase: nextPhase,
    stopReason: 'none',
    pendingUserMatch: null,
    aiResults: dayAi,
    acceptedCounterTrade,
  };
}

/**
 * Smart Event-Driven Calendar Advance (synchronous multi-day skip):
 * Used by headless scripts or instant fallback; shares exact stepSingleCalendarDayInDb logic.
 */
export async function smartAdvanceInDb(): Promise<SmartAdvanceResult> {
  let daysSimulated = 0;
  let safety = 0;
  let lastAiResults: AroundLeagueResult[] = [];
  let acceptedCounterTrade: SmartAdvanceResult['acceptedCounterTrade'] = null;

  while (safety < 380) {
    safety++;
    const step = await stepSingleCalendarDayInDb(true, daysSimulated === 0);
    if (step.stopReason !== 'none') {
      if (step.acceptedCounterTrade) acceptedCounterTrade = step.acceptedCounterTrade;
      if (step.aiResults.length > 0) lastAiResults = step.aiResults;
      await persistDb();
      return {
        daysSimulated: daysSimulated + (daysSimulated === 0 && step.day > 1 ? 0 : 1),
        day: step.day,
        phase: step.phase,
        stopReason: step.stopReason,
        pendingUserMatch: step.pendingUserMatch,
        aiResults: lastAiResults,
        acceptedCounterTrade,
      };
    }
    daysSimulated++;
    if (step.aiResults.length > 0) lastAiResults = step.aiResults;
  }

  await persistDb();
  const finalState = loadAllStateFromDb();
  return {
    daysSimulated,
    day: Number(finalState.season.current_day),
    phase: finalState.season.phase,
    stopReason: 'idle',
    pendingUserMatch: null,
    aiResults: lastAiResults,
    acceptedCounterTrade,
  };
}

/**
 * End-of-Season Rollover:
 * Applies youth growth (potential + training facility + coach quality) and Legend/veteran aging decay,
 * resets standings, carries over active scouting assignments, generates next season's schedule, and rolls to Nov 1.
 */
export async function startNextSeasonInDb(): Promise<{
  newSeason: number;
  growthCount: number;
  declineCount: number;
  rolloverSummary: SeasonRolloverSummary;
  farewellPlayer: Player | null;
  farewellTeam: Team | null;
}> {
  const { teams, players, coaches, season, manager, scoutProspects, seasonPlayerStats } =
    loadAllStateFromDb();
  const userTeam = teams.find((t) => t.team_id === manager.club_id) ?? teams[0];
  const currentSeasonNum = Number(season.season_number);

  const academyNetCountsByClub = new Map<string, number>();
  for (const sp of scoutProspects) {
    if (sp.status === 'IN_ACADEMY') {
      academyNetCountsByClub.set(sp.club, (academyNetCountsByClub.get(sp.club) ?? 0) + 1);
    }
  }

  // 1. Evaluate End-of-Season Retirements for EVERY active player
  const retiredIds = new Set<string>();
  const retiredEntries: { entry: RetiredPlayerEntry; rawPlayer: Player }[] = [];
  const salaryRefundByClub = new Map<string, number>();

  for (const p of players) {
    if (evaluatePlayerRetirement(p)) {
      retiredIds.add(p.player_id);
      retiredEntries.push({
        entry: {
          player_id: p.player_id,
          name: p.name,
          age: p.age,
          overall: p.overall,
          role: p.role,
          club: p.club,
          hidden_note: p.hidden_note,
          salary_freed_cr: p.current_salary_cr,
        },
        rawPlayer: p,
      });
      if (p.club !== 'Auction Pool' && p.current_salary_cr > 0) {
        salaryRefundByClub.set(
          p.club,
          (salaryRefundByClub.get(p.club) ?? 0) + p.current_salary_cr
        );
      }
    }
  }

  const matchesPlayedById = new Map<string, number>();
  const statsById = new Map<string, (typeof seasonPlayerStats)[number]>();
  for (const st of seasonPlayerStats) {
    if (st.season_number === currentSeasonNum) {
      matchesPlayedById.set(st.player_id, st.matches);
      statsById.set(st.player_id, st);
    }
  }

  const remainingPlayers = players.filter((p) => !retiredIds.has(p.player_id));
  const progressed = applySeasonProgression(
    remainingPlayers,
    teams,
    coaches,
    Math.random,
    academyNetCountsByClub,
    matchesPlayedById,
    statsById
  );

  let growthCount = 0;
  let declineCount = 0;

  // Generate 18-20yo matching-initial regens for every retired player
  const existingNames = new Set(players.map((p) => p.name.toLowerCase()));
  const regens = retiredEntries.map((r) =>
    generateRegenForRetiredPlayer(r.rawPlayer, currentSeasonNum + 1, existingNames)
  );
  const regensCreated = regens.map((r) => r.summary);

  // Promote 15%-25% of grown / standout uncapped players to Capped status
  const cappedPromotions = selectUncappedPromotions(
    progressed,
    seasonPlayerStats,
    currentSeasonNum
  );
  const promotedIdSet = new Set(cappedPromotions.map((cp) => cp.player_id));

  const userRetirements = retiredEntries
    .filter((r) => r.entry.club === userTeam.team_name)
    .map((r) => r.entry)
    .sort((a, b) => b.overall - a.overall);

  const notableLeagueRetirements = retiredEntries
    .filter(
      (r) =>
        r.entry.club !== userTeam.team_name &&
        (r.entry.hidden_note === 'Legend' || r.entry.overall >= 80 || r.entry.age > 40)
    )
    .map((r) => r.entry)
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 12);

  // Check if a Legend or 83+ OVR player from user's club retired for Farewell Tribute tabloid
  const farewellCandidate =
    retiredEntries
      .filter(
        (r) =>
          r.entry.club === userTeam.team_name &&
          (r.entry.hidden_note === 'Legend' || r.entry.overall >= 83)
      )
      .sort((a, b) => b.rawPlayer.overall - a.rawPlayer.overall)[0] ?? null;

  // Promote Calm / Big Ego captains who achieved >= 60% win rate (min 5 matches captained) to Leader
  const captainPromotions: { name: string; club: string; fromAttr: string; wins: number; matches: number }[] = [];
  const captainPromoIdSet = new Set<string>();
  for (const p of remainingPlayers) {
    const cm = Number(p.captain_matches || 0);
    const cw = Number(p.captain_wins || 0);
    if (isPlayerCalmOrBigEgo(p) && cm >= 5 && cw / cm >= 0.6) {
      captainPromoIdSet.add(p.player_id);
      captainPromotions.push({
        name: p.name,
        club: p.club,
        fromAttr: p.attribute,
        wins: cw,
        matches: cm,
      });
    }
  }

  dbRunTransaction(() => {
    for (const r of retiredEntries) {
      executeSql(
        `UPDATE players SET is_retired = 1, retired_season = ?, club = 'Retired', current_salary_cr = 0, contract_years = 0, in_playing_xi = 0, xi_order = 99, captain_matches = 0, captain_wins = 0 WHERE player_id = ?`,
        [currentSeasonNum, r.entry.player_id]
      );
    }

    for (let i = 0; i < progressed.length; i++) {
      const nextP = progressed[i];
      const oldP = remainingPlayers[i];
      if (nextP.overall > oldP.overall) growthCount++;
      if (nextP.overall < oldP.overall) declineCount++;
      const nextIsCapped =
        nextP.is_capped ||
        Number(nextP.overall) >= 80 ||
        nextP.is_overseas ||
        promotedIdSet.has(nextP.player_id)
          ? 1
          : 0;
      const nextAttribute = captainPromoIdSet.has(nextP.player_id) ? 'Leader' : nextP.attribute;

      executeSql(
        `UPDATE players SET age = ?, overall = ?, bat = ?, bowl = ?, field = ?, injury_status = ?, form = 7.2, recently_acquired = 0, is_capped = ?, attribute = ?, captain_matches = 0, captain_wins = 0 WHERE player_id = ?`,
        [
          nextP.age,
          nextP.overall,
          nextP.bat,
          nextP.bowl,
          nextP.field,
          nextP.injury_status,
          nextIsCapped,
          nextAttribute,
          nextP.player_id,
        ]
      );
    }

    // Insert retired-player youth regens directly into upcoming Auction Pool
    for (const { player: rp } of regens) {
      executeSql(
        'INSERT INTO players VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          rp.player_id,
          rp.name,
          rp.role,
          rp.sub_role,
          rp.archetype,
          rp.nationality,
          rp.is_overseas ? 1 : 0,
          rp.age,
          'Auction Pool',
          rp.overall,
          rp.bat,
          rp.bowl,
          rp.field,
          rp.aggression,
          rp.potential,
          rp.attribute,
          rp.special_attribute,
          rp.morale_status,
          rp.morale,
          rp.form,
          rp.fan_likeness,
          0.0,
          rp.base_price_cr,
          0,
          rp.injury_status,
          rp.hidden_note,
          rp.aging_decay_multiplier,
          0,
          0,
          0,
          0,
          0,
          99,
          rp.jersey_number,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          0,
        ]
      );
    }

    // Keep total active player pool capped at <= 350 by removing lowest-rated unwanted Auction Pool players
    pruneExcessAuctionPoolPlayersInDb(350);

    const finalChampion =
      loadAllStateFromDb().fixtures.find((f) => f.match_id === 'PO-FIN')?.winner ?? '';
    let userOpsGrant = 20.0;
    let newLeagueSalaryCap = roundCr(130 + currentSeasonNum * 5);
    const CAP_INFLATION_CR = 5.0;

    for (const t of teams) {
      const nextSalaryCap = roundCr(Number(t.auction_salary_cap_cr || 130) + CAP_INFLATION_CR);
      newLeagueSalaryCap = nextSalaryCap;
      const grant = getAnnualOperationsGrant(t, t.team_name === finalChampion);
      if (t.team_id === userTeam.team_id) userOpsGrant = grant;
      const nextWealth = Number((Number(t.club_wealth_cr) + grant).toFixed(2));
      const clubPayroll = coaches
        .filter((c) => c.team === t.team_name)
        .reduce((s, c) => s + Number(c.salary_cr || 0), 0);
      const nextStaffCap = Number((clubPayroll + 6.0).toFixed(2));

      executeSql(
        'UPDATE teams SET auction_salary_cap_cr = ?, club_wealth_cr = ?, staff_facilities_budget_cr = ?, wins = 0, losses = 0, points = 0, runs_for = 0, overs_for = 0.0, runs_against = 0, overs_against = 0.0 WHERE team_id = ?',
        [nextSalaryCap, nextWealth, nextStaffCap, t.team_id]
      );
      // Strictly enforces Total Squad Salaries + Remaining Purse === nextSalaryCap (+₹5 Cr cap inflation + retired salaries)
      recomputeAndSaveTeamCountsInDb(t.team_name);
      const squad = loadAllStateFromDb().players.filter((p) => p.club === t.team_name);
      const orderedXI = pickBestPlayingXI(squad);
      executeSql('UPDATE players SET in_playing_xi = 0, xi_order = 99 WHERE club = ?', [
        t.team_name,
      ]);
      orderedXI.forEach((p, idx) => {
        executeSql('UPDATE players SET in_playing_xi = 1, xi_order = ? WHERE player_id = ?', [
          idx + 1,
          p.player_id,
        ]);
      });
      reconcileTeamCaptainInDb(t.team_name);
    }

    const nextSeason = currentSeasonNum + 1;
    const nextDate = dayToDateString(1, nextSeason);
    executeSql(
      "UPDATE season_state SET season_number = ?, current_day = 1, current_date = ?, phase = 'Pre-Auction Trade Window', retention_submitted = 0, auction_completed = 0, pre_trade_warned = 0, post_trade_warned = 0 WHERE id = 1",
      [nextSeason, nextDate]
    );

    // Preserve just-completed season stats for Mega Auction game-time willingness checks while pruning older seasons
    executeSql('DELETE FROM season_player_stats WHERE season_number < ?', [currentSeasonNum]);
    // Clear all previous-season inbox messages, auction strategy targets, existing scout discoveries, and stale offers at every season rollover
    executeSql('DELETE FROM inbox_messages');
    executeSql('DELETE FROM auction_targets');
    executeSql('DELETE FROM scouted_auction_players');
    executeSql(
      "UPDATE transfer_offers SET status = 'expired', snoozed = 0 WHERE status IN ('pending', 'countered')"
    );

    executeSql('DELETE FROM fixtures');
    const newFixtures = buildSeasonFixtures(teams, nextSeason);
    for (const f of newFixtures as Array<Record<string, unknown>>) {
      executeSql('INSERT INTO fixtures VALUES (?,?,?,?,?,?,?,?,?,?)', [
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

    // Expire prior-season UNREVIEWED scout reports before Nov 1 reports arrive
    const expiredScoutSummary = expireStaleScoutReportsForSeasonEndInDb();

    // Carry over active 90-day Youth Scout assignments across the May 15 -> Nov 1 jump
    const activeScouts = loadAllStateFromDb().scoutAssignments.filter(
      (a) => a.status === 'ACTIVE'
    );
    const nextSeasonStartMs = Date.parse(`${nextDate}T00:00:00Z`);
    for (const sa of activeScouts) {
      if (sa.return_date <= nextDate) {
        executeSql('UPDATE scout_assignments SET return_day = 1 WHERE assignment_id = ?', [
          sa.assignment_id,
        ]);
      } else {
        const retMs = Date.parse(`${sa.return_date}T00:00:00Z`);
        const remDays = Math.max(2, Math.round((retMs - nextSeasonStartMs) / 86400000) + 1);
        const dur = sa.mission_type === 'AUCTION' ? 20 : 90;
        executeSql(
          'UPDATE scout_assignments SET start_day = ?, return_day = ? WHERE assignment_id = ?',
          [remDays - dur, remDays, sa.assignment_id]
        );
      }
    }
    processCompletedScoutAssignmentsForDay({
      day: 1,
      userClubName: userTeam.team_name,
    });

    const academyProg = progressAcademyProspectsInDb({ teams, coaches });

    if (
      expiredScoutSummary.autoRegistered.length > 0 ||
      expiredScoutSummary.vanishedCount > 0
    ) {
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, 1, ?, ?, ?, 0, NULL)',
        [
          `scout-expiry-s${nextSeason}-${Date.now()}`,
          `Scout Report Cleared (${expiredScoutSummary.autoRegistered.length} Entered Auction, ${expiredScoutSummary.vanishedCount} Expired)`,
          `Unreviewed scout reports from Season ${currentSeasonNum} have closed:\n• ${
            expiredScoutSummary.autoRegistered.length > 0
              ? `Scouted by rivals (80+ POT) & registered for Auction: ${expiredScoutSummary.autoRegistered
                  .map((p) => `${p.name} (${p.overall} OVR / ${p.potential} POT)`)
                  .join(', ')}.`
              : 'No unreviewed prospects met rival-interest & 80+ potential thresholds for automatic Auction entry.'
          }\n• ${expiredScoutSummary.vanishedCount} low-potential or untracked prospects vanished from your scout list.`,
          'SCOUT_REPORT',
        ]
      );
    }

    for (let gi = 0; gi < academyProg.graduatedToAuction.length; gi++) {
      const grad = academyProg.graduatedToAuction[gi];
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, 1, ?, ?, ?, 0, NULL)',
        [
          `aca-grad-s${nextSeason}-${gi}-${Date.now()}`,
          `Academy Notice: ${grad.name} (${grad.overall} OVR) Registers for Auction`,
          `Boss,\n\nI've reached ${grad.overall} OVR in your Youth Academy, and I feel ready to test myself against the best. I no longer want to remain in the Youth Academy and have registered myself for the upcoming Player Auction (₹${grad.basePriceCr.toFixed(
            2
          )} Cr base price).\n\nHope to see ${userTeam.short_code} bid for me on Auction Day!\n\n— ${grad.name}`,
          'SCOUT_REPORT',
        ]
      );
    }

    if (retiredEntries.length > 0) {
      const retLines = [
        ...userRetirements.map(
          (r) =>
            `${r.name} (${r.age}y, ${r.overall} OVR — +₹${r.salary_freed_cr.toFixed(
              1
            )} Cr freed)`
        ),
        ...notableLeagueRetirements
          .slice(0, 6)
          .map((r) => `${r.name} (${r.age}y, ${r.overall} OVR — ${r.club})`),
      ];
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, 1, ?, ?, ?, 0, NULL)',
        [
          `ret-wire-s${currentSeasonNum}-${Date.now()}`,
          `Retirement Wire: ${retiredEntries.length} Veterans Hang Up Their Boots`,
          `End-of-Season Retirements (${currentSeasonNum}):\n• ${retLines.length > 0 ? retLines.join('\n• ') : `${retiredEntries.length} veterans retired.`
          }`,
          'RELEASE_NEWS',
        ]
      );
    }

    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, 1, ?, ?, ?, 0, NULL)',
      [
        `new-season-${nextSeason}-${Date.now()}`,
        `Welcome to Season ${nextSeason} (Nov 1, ${2025 + nextSeason})`,
        `Annual Purse Inflation: League Salary Cap rose +₹5.00 Cr to ₹${newLeagueSalaryCap.toFixed(
          0
        )} Cr${isMegaAuctionSeason(nextSeason) ? ' (MEGA AUCTION SEASON!)' : ''
        }.\nAnnual Operations Grant Credited: +₹${userOpsGrant.toFixed(
          2
        )} Cr added for facility upgrades, scouting & staff contracts.\n\nAnnual Player Development, Aging & Retirements complete:\n• ${growthCount} players improved toward their potential.\n• ${declineCount} veterans declined.\n• ${retiredEntries.length} players retired (${userRetirements.length} from your club).${cappedPromotions.length > 0
          ? `\n• International Call-Ups (${cappedPromotions.length} Uncapped → Capped): ${cappedPromotions
            .slice(0, 5)
            .map((cp) => `${cp.name} (${cp.club})`)
            .join(', ')}.`
          : ''
        }${academyProg.grownCount > 0
          ? `\n• Youth Academy Net Practisers developed (${academyProg.grownCount} grew): ${academyProg.names
            .slice(0, 4)
            .join(', ')}.`
          : ''
        }${captainPromotions.length > 0
          ? `\n• Captaincy Leadership Earned (60%+ Win Rate → Leader): ${captainPromotions
            .map((cp) => `${cp.name} (${cp.club}: ${cp.wins}W/${cp.matches}M)`)
            .join(', ')}.`
          : ''
        }\n\nPre-Auction Trade Window is open through Dec 9!`,
        'BOARD',
      ]
    );
  });

  await persistDb();
  const finalUserTeam = loadAllStateFromDb().teams.find((t) => t.team_id === userTeam.team_id);
  const opsGrantCredited = finalUserTeam
    ? Number(
      Math.max(
        0,
        finalUserTeam.club_wealth_cr - userTeam.club_wealth_cr
      ).toFixed(2)
    )
    : 20.0;
  const rolloverSummary: SeasonRolloverSummary = {
    newSeason: currentSeasonNum + 1,
    growthCount,
    declineCount,
    opsGrantCr: opsGrantCredited || getAnnualOperationsGrant(userTeam, false),
    newSalaryCapCr: finalUserTeam?.auction_salary_cap_cr ?? roundCr(130 + currentSeasonNum * 5),
    capInflationCr: 5.0,
    userRetirements,
    notableLeagueRetirements,
    totalRetirements: retiredEntries.length,
    regensCreated,
    cappedPromotions,
  };

  return {
    newSeason: currentSeasonNum + 1,
    growthCount,
    declineCount,
    rolloverSummary,
    farewellPlayer: farewellCandidate?.rawPlayer ?? null,
    farewellTeam: farewellCandidate ? userTeam : null,
  };
}

export function setTeamCaptainInDb(playerId: string): {
  ok: boolean;
  message: string;
} {
  const state = loadAllStateFromDb();
  const userTeam = state.teams.find((t) => t.team_id === state.manager.club_id);
  if (!userTeam) return { ok: false, message: 'Club not found.' };

  const squad = state.players.filter((p) => p.club === userTeam.team_name);
  const oldCap = squad.find((p) => p.player_id === userTeam.captain_player_id) ?? null;

  if (!playerId || playerId === 'NONE') {
    const fanShift = -getCaptainFanBaselineShift(oldCap);
    executeSql(
      'UPDATE teams SET captain_player_id = ?, regular_captain_player_id = ?, fan_confidence = MIN(100, MAX(15, fan_confidence + ?)) WHERE team_id = ?',
      ['NONE', 'NONE', fanShift, userTeam.team_id]
    );
    return {
      ok: true,
      message:
        'Captaincy removed. Appoint a Leader in your Playing XI before Match Day to avoid a ~30% win chance penalty.',
    };
  }

  const newCap = squad.find((p) => p.player_id === playerId);
  if (!newCap) {
    return { ok: false, message: 'Selected player does not belong to your franchise.' };
  }
  if (!newCap.inPlayingXI || Number(newCap.injuredMatchesLeft || 0) > 0) {
    return {
      ok: false,
      message: `${newCap.name} is not in your active Playing XI. Select them into the Playing XI first before appointing Captain (C).`,
    };
  }

  const fanShift = getCaptainFanBaselineShift(newCap) - getCaptainFanBaselineShift(oldCap);

  executeSql(
    'UPDATE teams SET captain_player_id = ?, regular_captain_player_id = ?, fan_confidence = MIN(100, MAX(15, fan_confidence + ?)) WHERE team_id = ?',
    [newCap.player_id, newCap.player_id, fanShift, userTeam.team_id]
  );

  const evalRes = evaluateCaptainStatus(newCap, squad);
  const warningNote =
    evalRes.winChancePenaltyPct === 5
      ? ` Note: ${newCap.attribute} trait carries a mild ~5% win-chance dip (60%+ win rate unlocks Leader next season).`
      : evalRes.winChancePenaltyPct > 0
      ? ' Warning: Not a natural Leader — expect ~30% win chance penalty.'
      : '';
  const fanNote =
    evalRes.fanTier === 'backlash'
      ? ` Fan backlash! (${newCap.fan_likeness}% fan likeness).`
      : '';

  return {
    ok: true,
    message: `${newCap.name} appointed Team Captain (C).${warningNote}${fanNote}`,
  };
}

function dbRunTransaction(fn: () => void) {
  executeSql('BEGIN TRANSACTION');
  try {
    fn();
    executeSql('COMMIT');
  } catch (err) {
    executeSql('ROLLBACK');
    throw err;
  }
}
