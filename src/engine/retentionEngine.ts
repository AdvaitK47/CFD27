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
  if (ovr >= 90) return 18;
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
 * Selects realistic Mega Auction retentions for an AI franchise (<=6 total, <=5 Capped, <=2 Uncapped),
 * respecting OVR-slab demands, player morale/game-time refusals, overseas balance, and leaving healthy auction purse.
 */
export function pickAiMegaRetentions(
  team: Team,
  squad: Player[],
  matchesPlayedById?: Map<string, number>
): { retainedIds: Set<string>; plan: MegaRetentionPlanEvaluation } {
  const cap = Number(team.auction_salary_cap_cr || 135);
  const minAuctionPurseTarget = Math.max(48, cap * 0.36);

  const eligible = squad
    .filter((p) => {
      const w = evaluateRetentionWillingness(p, matchesPlayedById?.get(p.player_id));
      return w.willing || p.recently_acquired;
    })
    .map((p) => {
      const capped = isPlayerCapped(p);
      let score = Number(p.overall) * 2.2;
      if (p.recently_acquired) score += 90;
      if (p.hidden_note === 'Legend') score += 12;
      if (p.hidden_note === 'Wonderkid' || (p.age <= 24 && (p.potential ?? 0) >= 86)) score += 16;
      if (!capped && Number(p.overall) >= 75) score += 14; // ₹4 Cr uncapped steal value
      if (p.age <= 28) score += 7;
      if (p.age >= 35 && p.hidden_note !== 'Legend') score -= 18;
      if (Number(p.overall) < 75 && !p.recently_acquired && (!p.potential || p.potential < 84)) {
        score -= 22;
      }
      return { player: p, capped, score };
    })
    .sort((a, b) => b.score - a.score);

  const chosen: Player[] = [];
  let osCount = 0;

  // Greedily pick high-value players only if the Mega Retention plan stays 100% legal and leaves auction purse
  for (const item of eligible) {
    if (chosen.length >= MAX_MEGA_RETENTIONS) break;
    if (item.player.is_overseas && osCount >= 4) continue;
    // Skip mediocre capped veterans (OVR < 79) so AI doesn't waste ₹11-14 Cr slabs on benchwarmer OVR
    if (item.capped && Number(item.player.overall) < 79 && !item.player.recently_acquired) continue;

    const trial = [...chosen, item.player];
    const evalTrial = evaluateMegaRetentionPlan(trial, matchesPlayedById);
    if (!evalTrial.ok) continue;
    if (cap - evalTrial.totalRetainedSalaryCr < minAuctionPurseTarget && chosen.length >= 2) {
      continue;
    }

    chosen.push(item.player);
    if (item.player.is_overseas) osCount++;
  }

  return {
    retainedIds: new Set(chosen.map((p) => p.player_id)),
    plan: evaluateMegaRetentionPlan(chosen, matchesPlayedById),
  };
}
