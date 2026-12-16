import type { Player, Team } from '../types/game';

export const CAPPED_RETENTION_SLABS_CR = [18, 14, 11, 18, 14] as const;
export const UNCAPPED_RETENTION_SLAB_CR = 4;
export const MAX_MEGA_RETENTIONS = 6;
export const MAX_MEGA_CAPPED_RETENTIONS = 5;
export const MAX_MEGA_UNCAPPED_RETENTIONS = 2;

export function isPlayerCapped(player: Pick<Player, 'is_capped' | 'is_overseas' | 'hidden_note' | 'overall'>): boolean {
  if (typeof player.is_capped === 'boolean') return player.is_capped;
  return Boolean(player.is_overseas) || player.hidden_note === 'Legend' || Number(player.overall) >= 80;
}

/**
 * Minimum Mega Auction retention slab (in ₹ Cr) demanded by a player's base OVR.
 * - 90+ OVR stars demand an ₹18 Cr marquee slot (Slot 1 or Slot 4).
 * - 86–89 OVR stars demand at least ₹14 Cr (rejects being pushed down to ₹11 Cr Slot 3).
 * - <= 85 OVR capped players accept ₹11 Cr+.
 * - Uncapped players slot at fixed ₹4 Cr.
 */
export function getRequiredRetentionSlabCr(player: Player): number {
  if (!isPlayerCapped(player)) return UNCAPPED_RETENTION_SLAB_CR;
  const ovr = Number(player.overall || 70);
  if (ovr >= 91) return 18;
  if (ovr >= 86) return 14;
  return 11;
}

export interface RetentionWillingnessResult {
  willing: boolean;
  reason: string | null;
}

/**
 * Evaluates whether a player is willing to stay at the club for Mini Auction retention
 * based on morale, transfer unhappiness, recent game time, and club affinity.
 * (Not applied in Mega Auctions where clubs already reset down to max 6 stars.)
 */
export function evaluateRetentionWillingness(
  player: Player,
  lastSeasonMatches?: number
): RetentionWillingnessResult {
  if (player.recently_acquired) {
    return { willing: true, reason: null };
  }
  if (player.wantsToLeave) {
    return {
      willing: false,
      reason: 'Demanded a transfer/release — insists on entering the Mini Auction.',
    };
  }
  if (Number(player.morale) < 45) {
    return {
      willing: false,
      reason: `Low morale (${player.morale}%) — wants a fresh start in the Mini Auction.`,
    };
  }
  if (
    lastSeasonMatches !== undefined &&
    lastSeasonMatches <= 3 &&
    Number(player.overall) >= 76 &&
    Number(player.injuredMatchesLeft || 0) === 0
  ) {
    return {
      willing: false,
      reason: `Unhappy with limited game time (${lastSeasonMatches} matches last season) — opts for Mini Auction.`,
    };
  }
  if (
    Number(player.fan_likeness) < 35 ||
    (Number(player.fan_likeness) < 48 && player.attribute === 'Mercenary')
  ) {
    return {
      willing: false,
      reason: `Low club affinity (${player.fan_likeness}% Fan Likeness) — wants to test the Mini Auction.`,
    };
  }
  return { willing: true, reason: null };
}

export interface MiniRetentionPlanEvaluation {
  ok: boolean;
  error: string | null;
  unwillingIds: Set<string>;
}

/**
 * Validates Mini Auction retention list: minimum 12 retained and cannot force-retain players
 * who refuse to stay (due to morale, lack of game time, transfer request, or low fan likeness).
 */
export function evaluateMiniRetentionPlan(
  retainedPlayers: Player[],
  matchesPlayedById?: Map<string, number>,
  hasPrevSeasonStats = false
): MiniRetentionPlanEvaluation {
  const unwillingIds = new Set<string>();
  let firstError: string | null = null;

  for (const player of retainedPlayers) {
    const lastMatches = hasPrevSeasonStats
      ? matchesPlayedById?.get(player.player_id) ?? 0
      : matchesPlayedById?.get(player.player_id);
    const w = evaluateRetentionWillingness(player, lastMatches);
    if (!w.willing) {
      unwillingIds.add(player.player_id);
      if (!firstError) {
        firstError = `${player.name}: ${w.reason}`;
      }
    }
  }

  if (retainedPlayers.length < 12) {
    firstError = `Minimum 12 players must be retained on Mini Retention Deadline Day (currently ${retainedPlayers.length}).`;
  }

  return {
    ok: firstError === null,
    error: firstError,
    unwillingIds,
  };
}

export interface RetentionSlabAssignment {
  playerId: string;
  isCapped: boolean;
  slotIndex: number; // 1-based within capped or uncapped
  slotLabel: string;
  slabCr: number;
  demandedCr: number;
  accepted: boolean;
  rejectionReason: string | null;
}

export interface MegaRetentionPlanEvaluation {
  ok: boolean;
  error: string | null;
  totalCount: number;
  cappedCount: number;
  uncappedCount: number;
  totalRetainedSalaryCr: number;
  assignments: Map<string, RetentionSlabAssignment>;
}

/**
 * Allocates official IPL Mega Auction slabs ([18, 14, 11, 18, 14] for max 5 Capped + 4 Cr for max 2 Uncapped)
 * across retained players, enforcing limits and OVR-based slab demands.
 * (Willingness/game-time/morale refusals apply to Mini Auctions, not Mega Auctions where clubs keep max 6.)
 */
export function evaluateMegaRetentionPlan(
  retainedPlayers: Player[],
  _matchesPlayedById?: Map<string, number>
): MegaRetentionPlanEvaluation {
  const capped = retainedPlayers.filter((p) => isPlayerCapped(p));
  const uncapped = retainedPlayers.filter((p) => !isPlayerCapped(p));
  const assignments = new Map<string, RetentionSlabAssignment>();

  const totalCount = retainedPlayers.length;
  const cappedCount = capped.length;
  const uncappedCount = uncapped.length;

  const activeCappedIndices = Array.from(
    { length: Math.min(capped.length, CAPPED_RETENTION_SLABS_CR.length) },
    (_, i) => i
  ).sort((a, b) => CAPPED_RETENTION_SLABS_CR[b] - CAPPED_RETENTION_SLABS_CR[a] || a - b);

  const cappedSorted = [...capped].sort(
    (a, b) =>
      Number(b.overall) - Number(a.overall) ||
      Number(b.current_salary_cr) - Number(a.current_salary_cr)
  );

  let totalRetainedSalaryCr = 0;
  let firstError: string | null = null;

  if (totalCount > MAX_MEGA_RETENTIONS) {
    firstError = `Mega Auction rules allow maximum ${MAX_MEGA_RETENTIONS} retained players (currently ${totalCount}).`;
  } else if (cappedCount > MAX_MEGA_CAPPED_RETENTIONS) {
    firstError = `Maximum ${MAX_MEGA_CAPPED_RETENTIONS} Capped players can be retained (currently ${cappedCount}).`;
  } else if (uncappedCount > MAX_MEGA_UNCAPPED_RETENTIONS) {
    firstError = `Maximum ${MAX_MEGA_UNCAPPED_RETENTIONS} Uncapped players can be retained (currently ${uncappedCount}).`;
  }

  cappedSorted.forEach((player, idx) => {
    const slotIdx = idx < activeCappedIndices.length ? activeCappedIndices[idx] : idx;
    const slabCr =
      slotIdx < CAPPED_RETENTION_SLABS_CR.length ? CAPPED_RETENTION_SLABS_CR[slotIdx] : 14;
    const demandedCr = getRequiredRetentionSlabCr(player);

    let rejectionReason: string | null = null;
    if (slabCr < demandedCr) {
      rejectionReason = `${player.overall} OVR star demands at least ₹${demandedCr} Cr — rejects ₹${slabCr} Cr Slot ${
        slotIdx + 1
      }.`;
    }

    if (!firstError && rejectionReason) {
      firstError = `${player.name}: ${rejectionReason}`;
    }

    totalRetainedSalaryCr += slabCr;
    assignments.set(player.player_id, {
      playerId: player.player_id,
      isCapped: true,
      slotIndex: slotIdx + 1,
      slotLabel: `Capped #${slotIdx + 1} (₹${slabCr} Cr)`,
      slabCr,
      demandedCr,
      accepted: rejectionReason === null,
      rejectionReason,
    });
  });

  uncapped
    .sort((a, b) => Number(b.overall) - Number(a.overall))
    .forEach((player, idx) => {
      const slabCr = UNCAPPED_RETENTION_SLAB_CR;
      totalRetainedSalaryCr += slabCr;
      assignments.set(player.player_id, {
        playerId: player.player_id,
        isCapped: false,
        slotIndex: idx + 1,
        slotLabel: `Uncapped #${idx + 1} (₹${slabCr} Cr)`,
        slabCr,
        demandedCr: UNCAPPED_RETENTION_SLAB_CR,
        accepted: true,
        rejectionReason: null,
      });
    });

  return {
    ok: firstError === null,
    error: firstError,
    totalCount,
    cappedCount,
    uncappedCount,
    totalRetainedSalaryCr: Math.round(totalRetainedSalaryCr * 100) / 100,
    assignments,
  };
}

/**
 * Qualifying youth / high-upside criteria for Mega Auction AI retention:
 * Good OVR (80+ Capped, or 77+ Uncapped) AND high potential (85+).
 */
function isQualifyingMegaYouth(player: Player, isCapped: boolean): boolean {
  const age = Number(player.age || 25);
  const ovr = Number(player.overall || 0);
  const pot = Number(player.potential || 0);
  if (age > 24 || pot < 85) return false;
  return isCapped ? ovr >= 80 : ovr >= 77;
}

/**
 * Qualifying fan-favorite criteria for Mega Auction AI retention:
 * High fan likeness (84+) alongside solid playing quality (OVR >= 78).
 */
function isQualifyingFanFavorite(player: Player): boolean {
  return Number(player.fan_likeness || 0) >= 84 && Number(player.overall || 0) >= 78;
}

/**
 * Evaluates whether a candidate is genuinely worth a Mega Auction retention slot
 * at the assigned slab cost:
 * 1) 85+ OVR stars
 * 2) Good OVR (80+ / 77+ uncapped) with 85+ potential
 * 3) High fan-likeness club icons (84+ fan likeness, 78+ OVR)
 */
function isWorthyMegaRetention(
  player: Player,
  isCapped: boolean,
  slabCr: number
): boolean {
  if (player.recently_acquired) return true;
  const ovr = Number(player.overall || 0);
  if (ovr >= 85) return true;

  const qualifiesYouth = isQualifyingMegaYouth(player, isCapped);
  const qualifiesFan = isQualifyingFanFavorite(player);
  if (!qualifiesYouth && !qualifiesFan) return false;

  if (!isCapped) return true; // ₹4 Cr Uncapped slot

  if (slabCr >= 17) {
    return qualifiesYouth && ovr >= 83 && Number(player.potential || 0) >= 88;
  }
  if (slabCr >= 13) {
    return (
      (qualifiesYouth && ovr >= 81 && Number(player.potential || 0) >= 87) ||
      (qualifiesFan && ovr >= 83 && Number(player.fan_likeness || 0) >= 88)
    );
  }
  // ₹11 Cr slot: 80+ high-potential youth OR 78+ fan favorite icon
  return (qualifiesYouth && ovr >= 80) || qualifiesFan;
}

/**
 * Computes strict three-tier candidate priority for Mega Auction AI retention:
 * Tier 1: Highest OVR players 85+ (strictly ordered by OVR descending).
 * Tier 2: Good OVR (80+ / 77+ uncapped) & 85+ potential players.
 * Tier 3: High fan-likeness players (84+ fan likeness, 78+ OVR).
 */
function scoreMegaCandidate(player: Player): {
  capped: boolean;
  ovr: number;
  isYouth: boolean;
  isFanFav: boolean;
  pot: number;
  tier: 0 | 1 | 2 | 3;
  score: number;
} {
  const capped = isPlayerCapped(player);
  const ovr = Number(player.overall || 0);
  const age = Number(player.age || 25);
  const pot = Number(player.potential || 0);
  const fan = Number(player.fan_likeness || 0);
  const isYouth = isQualifyingMegaYouth(player, capped);
  const isFanFav = isQualifyingFanFavorite(player);

  if (player.recently_acquired) {
    return { capped, ovr, isYouth, isFanFav, pot, tier: 0, score: 1_000_000 + ovr * 100 };
  }
  if (ovr >= 85) {
    // Tier 1: Strictly highest OVR first above 85
    return {
      capped,
      ovr,
      isYouth,
      isFanFav,
      pot,
      tier: 1,
      score: 100_000 + ovr * 1_000 + fan + (age <= 26 ? 40 : 0) - Math.max(0, age - 30),
    };
  }
  if (isYouth) {
    // Tier 2: 80+ (or 77+ uncapped) & 85+ potential
    return {
      capped,
      ovr,
      isYouth,
      isFanFav,
      pot,
      tier: 2,
      score: 10_000 + ovr * 100 + pot * 10 + fan,
    };
  }
  if (isFanFav) {
    // Tier 3: Most fan-likeness stars below 85 OVR
    return {
      capped,
      ovr,
      isYouth,
      isFanFav,
      pot,
      tier: 3,
      score: 1_000 + fan * 25 + ovr * 10,
    };
  }
  return { capped, ovr, isYouth, isFanFav, pot, tier: 3, score: 0 };
}

/**
 * Selects realistic Mega Auction retentions for an AI franchise (0–6 total, <=5 Capped, <=2 Uncapped):
 * Priority 1: Highest OVR players 85+.
 * Priority 2: Good OVR (80+ / 77+ uncapped) & 85+ potential players.
 * Priority 3: High fan-likeness players (84+ fan likeness, 78+ OVR).
 */
export function pickAiMegaRetentions(
  team: Team,
  squad: Player[],
  matchesPlayedById?: Map<string, number>
): { retainedIds: Set<string>; plan: MegaRetentionPlanEvaluation } {
  const cap = Number(team.auction_salary_cap_cr || 135);
  const minAuctionPurseTarget = Math.max(46, cap * 0.34);

  const ranked = squad
    .map((p) => ({ player: p, ...scoreMegaCandidate(p) }))
    .filter(
      (item) =>
        item.player.recently_acquired ||
        item.ovr >= 85 ||
        item.isYouth ||
        item.isFanFav
    )
    .sort((a, b) => b.score - a.score || b.ovr - a.ovr);

  const mandatory = ranked.filter((item) => item.player.recently_acquired);
  const optionalPool = ranked.filter((item) => !item.player.recently_acquired).slice(0, 10);

  let bestChosen: Player[] = [];
  let bestPlan = evaluateMegaRetentionPlan([], matchesPlayedById);
  let bestObjective = -Infinity;

  const tryEvaluate = (items: typeof ranked) => {
    if (items.length > MAX_MEGA_RETENTIONS) return;
    let cappedCount = 0;
    let uncappedCount = 0;
    let osCount = 0;
    for (const it of items) {
      if (it.capped) cappedCount++;
      else uncappedCount++;
      if (it.player.is_overseas) osCount++;
    }
    if (cappedCount > MAX_MEGA_CAPPED_RETENTIONS) return;
    if (uncappedCount > MAX_MEGA_UNCAPPED_RETENTIONS) return;
    if (osCount > 4) return;

    const playersList = items.map((it) => it.player);
    const plan = evaluateMegaRetentionPlan(playersList, matchesPlayedById);
    if (!plan.ok) return;

    for (const it of items) {
      const assign = plan.assignments.get(it.player.player_id);
      if (!assign || !assign.accepted) return;
      if (!isWorthyMegaRetention(it.player, it.capped, assign.slabCr)) return;
    }

    if (cap - plan.totalRetainedSalaryCr < minAuctionPurseTarget && items.length >= 3) return;

    // Maximize Tier 1 (85+ highest OVR) first, then Tier 2 (qualifying youth), with only tiny slab tie-breaker
    let objective = 0;
    for (const it of items) {
      const assign = plan.assignments.get(it.player.player_id)!;
      objective += it.score - assign.slabCr * 0.05;
    }
    if (objective > bestObjective) {
      bestObjective = objective;
      bestChosen = playersList;
      bestPlan = plan;
    }
  };

  const maxOptSlots = Math.max(0, MAX_MEGA_RETENTIONS - mandatory.length);
  const dfs = (idx: number, picked: typeof ranked) => {
    tryEvaluate([...mandatory, ...picked]);
    if (picked.length >= maxOptSlots || idx >= optionalPool.length) return;
    for (let i = idx; i < optionalPool.length; i++) {
      picked.push(optionalPool[i]);
      dfs(i + 1, picked);
      picked.pop();
    }
  };
  dfs(0, []);

  if (bestChosen.length === 0 && mandatory.length > 0) {
    bestChosen = mandatory.slice(0, MAX_MEGA_RETENTIONS).map((it) => it.player);
    bestPlan = evaluateMegaRetentionPlan(bestChosen, matchesPlayedById);
  }

  return {
    retainedIds: new Set(bestChosen.map((p) => p.player_id)),
    plan: bestPlan,
  };
}
