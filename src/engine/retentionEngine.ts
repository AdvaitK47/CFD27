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
 * Evaluates whether a player is willing to stay at the club for Mega Auction retention
 * based on morale, transfer unhappiness, recent game time, and club affinity.
 */
export function evaluateRetentionWillingness(
  player: Player,
  lastSeasonMatches?: number
): RetentionWillingnessResult {
  if (player.wantsToLeave) {
    return {
      willing: false,
      reason: 'Demanded a transfer/release — insists on entering the Mega Auction.',
    };
  }
  if (Number(player.morale) < 45) {
    return {
      willing: false,
      reason: `Low morale (${player.morale}%) — wants a fresh start in the Mega Auction.`,
    };
  }
  if (
    lastSeasonMatches !== undefined &&
    lastSeasonMatches <= 3 &&
    Number(player.overall) >= 76 &&
    !player.recently_acquired &&
    Number(player.injuredMatchesLeft || 0) === 0
  ) {
    return {
      willing: false,
      reason: `Unhappy with limited game time (${lastSeasonMatches} matches last season) — opts for Mega Auction.`,
    };
  }
  if (
    Number(player.fan_likeness) < 35 ||
    (Number(player.fan_likeness) < 48 && player.attribute === 'Mercenary')
  ) {
    return {
      willing: false,
      reason: `Low club affinity (${player.fan_likeness}% Fan Likeness) — wants to test the Mega Auction.`,
    };
  }
  return { willing: true, reason: null };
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
 * across the user's or AI's retained players, checking limits, OVR demands, and morale refusals.
 */
export function evaluateMegaRetentionPlan(
  retainedPlayers: Player[],
  matchesPlayedById?: Map<string, number>
): MegaRetentionPlanEvaluation {
  const capped = retainedPlayers.filter((p) => isPlayerCapped(p));
  const uncapped = retainedPlayers.filter((p) => !isPlayerCapped(p));
  const assignments = new Map<string, RetentionSlabAssignment>();

  const totalCount = retainedPlayers.length;
  const cappedCount = capped.length;
  const uncappedCount = uncapped.length;

  // Build sorted available Capped slab indices [0..cappedCount-1] from highest slab to lowest
  // Order of official slabs: Slot 1 = 18, Slot 2 = 14, Slot 3 = 11, Slot 4 = 18, Slot 5 = 14
  const activeCappedIndices = Array.from(
    { length: Math.min(capped.length, CAPPED_RETENTION_SLABS_CR.length) },
    (_, i) => i
  ).sort((a, b) => CAPPED_RETENTION_SLABS_CR[b] - CAPPED_RETENTION_SLABS_CR[a] || a - b);

  // Pair highest-OVR / highest-demand capped players with the highest available slab slots first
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
    const willingness = evaluateRetentionWillingness(
      player,
      matchesPlayedById?.get(player.player_id)
    );

    let rejectionReason: string | null = null;
    if (!willingness.willing) {
      rejectionReason = willingness.reason;
    } else if (slabCr < demandedCr) {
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
      const willingness = evaluateRetentionWillingness(
        player,
        matchesPlayedById?.get(player.player_id)
      );
      const rejectionReason = willingness.willing ? null : willingness.reason;
      if (!firstError && rejectionReason) {
        firstError = `${player.name}: ${rejectionReason}`;
      }
      totalRetainedSalaryCr += slabCr;
      assignments.set(player.player_id, {
        playerId: player.player_id,
        isCapped: false,
        slotIndex: idx + 1,
        slotLabel: `Uncapped #${idx + 1} (₹${slabCr} Cr)`,
        slabCr,
        demandedCr: UNCAPPED_RETENTION_SLAB_CR,
        accepted: rejectionReason === null,
        rejectionReason,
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
 * Evaluates whether a candidate is genuinely worth a Mega Auction retention slot
 * at the marginal slab cost added to the team's retained total.
 * Ensures AI teams do not waste ₹11–18 Cr or fill 6/6 slots with random/average players.
 */
function isWorthyMegaRetention(
  player: Player,
  isCapped: boolean,
  marginalCostCr: number
): boolean {
  if (player.recently_acquired) return true;
  const ovr = Number(player.overall || 0);
  const age = Number(player.age || 25);
  const pot = Number(player.potential || 0);
  const isYouth = age <= 24;
  const isEliteYouth = isYouth && (ovr >= 82 || pot >= 87);
  const isHighUpsideYouth = isYouth && (ovr >= 78 || pot >= 85);

  if (!isCapped) {
    // ₹4 Cr Uncapped slot: retain genuine young gems or strong emerging uncapped starters
    if (isYouth) {
      return ovr >= 75 || (pot >= 86 && ovr >= 72);
    }
    return (age <= 25 && ovr >= 77) || (age <= 28 && ovr >= 80);
  }

  // Capped Mega Retention slabs (₹11 / ₹14 / ₹18 Cr marginal cost)
  if (marginalCostCr >= 17) {
    return ovr >= 86 || (isYouth && ovr >= 83 && pot >= 88);
  }
  if (marginalCostCr >= 13) {
    return ovr >= 84 || (isYouth && ovr >= 81 && pot >= 87);
  }
  return ovr >= 82 || (isHighUpsideYouth && ovr >= 80 && pot >= 86) || isEliteYouth;
}

/**
 * Computes candidate priority score for Mega Auction retention.
 * Prioritizes 85+ superstars and high-upside youth (<=24), while avoiding random bench players.
 */
function scoreMegaCandidate(player: Player): {
  capped: boolean;
  ovr: number;
  isYouth: boolean;
  pot: number;
  score: number;
} {
  const capped = isPlayerCapped(player);
  const ovr = Number(player.overall || 0);
  const age = Number(player.age || 25);
  const pot = Number(player.potential || 0);
  const isYouth = age <= 24;

  let score = ovr * 10;
  if (player.recently_acquired) score += 500;
  if (ovr >= 85) score += 32;
  if (isYouth) {
    if (ovr >= 85) score += 35;
    else if (ovr >= 81 || pot >= 87) score += 26;
    else if (pot >= 85 && ovr >= 73) score += 16;
  }
  if (age <= 29) score += 5;
  if (age >= 35) {
    score -= player.hidden_note === 'Legend' && ovr >= 86 ? 6 : 18;
  }
  if (player.hidden_note === 'Legend' && ovr >= 85) score += 6;
  if (!capped && ((isYouth && pot >= 85 && ovr >= 74) || ovr >= 78)) {
    score += 12;
  }
  return { capped, ovr, isYouth, pot, score };
}

/**
 * Selects realistic Mega Auction retentions for an AI franchise (0–6 total, <=5 Capped, <=2 Uncapped),
 * evaluating valid combinations so teams retain ONLY their best stars (85+ OVR) and top youth
 * without accidentally skipping 86+ stars due to greedy slot-order ordering or padding to 6/6.
 */
export function pickAiMegaRetentions(
  team: Team,
  squad: Player[],
  matchesPlayedById?: Map<string, number>
): { retainedIds: Set<string>; plan: MegaRetentionPlanEvaluation } {
  const cap = Number(team.auction_salary_cap_cr || 135);
  const minAuctionPurseTarget = Math.max(52, cap * 0.4);

  const ranked = squad
    .filter((p) => {
      const w = evaluateRetentionWillingness(p, matchesPlayedById?.get(p.player_id));
      return w.willing || p.recently_acquired;
    })
    .map((p) => ({ player: p, ...scoreMegaCandidate(p) }))
    .filter((item) => {
      if (item.player.recently_acquired) return true;
      if (!item.capped) {
        return item.isYouth
          ? item.ovr >= 75 || (item.pot >= 86 && item.ovr >= 72)
          : (item.player.age <= 25 && item.ovr >= 77) || (item.player.age <= 28 && item.ovr >= 80);
      }
      // Capped minimum eligibility: 82+ OVR or high-potential youth >= 79 OVR (actual slab worthiness verified below)
      return item.ovr >= 82 || (item.isYouth && item.ovr >= 79 && item.pot >= 86);
    })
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

    // Verify each player justifies the exact slab they were assigned in this combination
    for (const it of items) {
      const assign = plan.assignments.get(it.player.player_id);
      if (!assign || !assign.accepted) return;
      if (!isWorthyMegaRetention(it.player, it.capped, assign.slabCr)) return;
    }

    const hasNonCore = items.some(
      (it) =>
        !it.player.recently_acquired &&
        it.ovr < 85 &&
        !(it.isYouth && (it.ovr >= 82 || it.pot >= 87))
    );
    const purseFloor = hasNonCore ? minAuctionPurseTarget : Math.max(46, cap * 0.34);
    if (cap - plan.totalRetainedSalaryCr < purseFloor && items.length >= 3) return;

    // Reward player value cleanly while factoring slab opportunity cost (so teams don't fill 6/6 unless worth it)
    let objective = 0;
    for (const it of items) {
      const assign = plan.assignments.get(it.player.player_id)!;
      objective += it.score - assign.slabCr * 6.5;
    }
    if (objective > bestObjective) {
      bestObjective = objective;
      bestChosen = playersList;
      bestPlan = plan;
    }
  };

  // Enumerate all subsets from optionalPool combined with mandatory new signings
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

  // Fallback if mandatory signings exceed purse/caps on their own
  if (bestChosen.length === 0 && mandatory.length > 0) {
    bestChosen = mandatory.slice(0, MAX_MEGA_RETENTIONS).map((it) => it.player);
    bestPlan = evaluateMegaRetentionPlan(bestChosen, matchesPlayedById);
  }

  return {
    retainedIds: new Set(bestChosen.map((p) => p.player_id)),
    plan: bestPlan,
  };
}
