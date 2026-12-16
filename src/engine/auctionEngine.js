// @ts-nocheck
import { hasRoleTag } from './roleTags.js';
import { getBowlingType, isBowlingOption } from './squadBalance.js';

export const MIN_SQUAD_TARGET = 18;
export const MIN_SLOT_RESERVE_CR = 0.3;

export const AUCTION_SETS_META = [
  { key: 'marquee', title: 'Set 1: Marquee Players', shortLabel: 'Marquee' },
  { key: 'capped_bat', title: 'Set 2: Capped Batsmen', shortLabel: 'Capped BAT' },
  { key: 'capped_ar', title: 'Set 3: Capped All-Rounders', shortLabel: 'Capped AR' },
  { key: 'capped_wk', title: 'Set 4: Capped Wicketkeepers', shortLabel: 'Capped WK' },
  { key: 'capped_pace', title: 'Set 5: Capped Pacers', shortLabel: 'Capped Pace' },
  { key: 'capped_spin', title: 'Set 6: Capped Spinners', shortLabel: 'Capped Spin' },
  { key: 'uncapped_bat', title: 'Set 7: Uncapped Batsmen', shortLabel: 'Uncapped BAT' },
  { key: 'uncapped_ar', title: 'Set 8: Uncapped All-Rounders', shortLabel: 'Uncapped AR' },
  { key: 'uncapped_wk', title: 'Set 9: Uncapped Wicketkeepers', shortLabel: 'Uncapped WK' },
  { key: 'uncapped_pace', title: 'Set 10: Uncapped Pacers', shortLabel: 'Uncapped Pace' },
  { key: 'uncapped_spin', title: 'Set 11: Uncapped Spinners', shortLabel: 'Uncapped Spin' },
  { key: 'accelerated', title: 'Set 12: Accelerated Unsold Round', shortLabel: 'Accelerated' },
];

export function roundCr(val) {
  return Math.round(Number(val || 0) * 100) / 100;
}

export function isMegaAuctionSeason(seasonNumber) {
  const s = Number(seasonNumber || 1);
  // First Mega Auction ahead of Season 2, then every 4 seasons (Season 2, 6, 10, ...)
  return s >= 2 && (s - 2) % 4 === 0;
}

/**
 * Official IPL bid increments:
 * < ₹1.00 Cr: +₹0.05 Cr
 * ₹1.00 - ₹1.99 Cr: +₹0.10 Cr
 * ₹2.00 - ₹4.99 Cr: +₹0.20 Cr
 * ₹5.00 Cr+: +₹0.25 Cr
 */
export function getNextBidIncrement(currentBidCr, hasBidAlready = true, basePriceCr = 0.3) {
  if (!hasBidAlready) {
    return roundCr(Math.max(0.3, Number(basePriceCr || 0.3)));
  }
  const cur = roundCr(currentBidCr);
  let step = 0.25;
  if (cur < 1.0) step = 0.05;
  else if (cur < 2.0) step = 0.1;
  else if (cur < 5.0) step = 0.2;
  return roundCr(cur + step);
}

/**
 * Computes the strict league-legal ceiling a team can bid for `player`
 * without violating 25 max squad, 8 max OS, or ₹0.30 Cr reserve per remaining slot under 18.
 */
export function getBidLegalityForTeam(team, player, nextRequiredBidCr) {
  if (!team || !player) {
    return { canBid: false, maxSpendable: 0, reason: 'Invalid club or player' };
  }
  if (Number(team.current_squad_size) >= Number(team.max_squad_size || 25)) {
    return {
      canBid: false,
      maxSpendable: 0,
      reason: `Squad full (${team.current_squad_size}/${team.max_squad_size || 25})`,
    };
  }
  if (player.is_overseas && Number(team.overseas_players) >= Number(team.max_overseas || 8)) {
    return {
      canBid: false,
      maxSpendable: 0,
      reason: `Overseas limit reached (${team.overseas_players}/${team.max_overseas || 8})`,
    };
  }

  const remainingMandatoryAfterThis = Math.max(
    0,
    MIN_SQUAD_TARGET - Number(team.current_squad_size) - 1
  );
  const reservedCr = roundCr(remainingMandatoryAfterThis * MIN_SLOT_RESERVE_CR);
  const maxSpendable = roundCr(Math.max(0, Number(team.remaining_purse_cr) - reservedCr));

  if (nextRequiredBidCr > maxSpendable) {
    if (remainingMandatoryAfterThis > 0) {
      return {
        canBid: false,
        maxSpendable,
        reason: `Must reserve ₹${reservedCr.toFixed(2)} Cr for ${remainingMandatoryAfterThis} min-18 slots (max ₹${maxSpendable.toFixed(2)} Cr)`,
      };
    }
    return {
      canBid: false,
      maxSpendable,
      reason: `Insufficient purse (₹${Number(team.remaining_purse_cr).toFixed(2)} Cr left)`,
    };
  }

  return { canBid: true, maxSpendable, reason: null };
}

function comparePoolPriority(a, b) {
  if (Number(b.overall) !== Number(a.overall)) {
    return Number(b.overall) - Number(a.overall);
  }
  const potDiff = Number(b.potential || b.overall) - Number(a.potential || a.overall);
  if (potDiff !== 0) return potDiff;
  return Number(b.base_price_cr || 0.3) - Number(a.base_price_cr || 0.3);
}

/**
 * Slices SQLite Auction Pool players (club = 'Auction Pool' && !is_retired)
 * into official IPL-ordered Sets 1..11, skipping any empty set.
 * Set 12 (Accelerated) is dynamically populated once Sets 1..11 complete.
 */
export function buildInitialAuctionSets(allPlayers) {
  const pool = allPlayers
    .filter((p) => p.club === 'Auction Pool' && !p.is_retired)
    .sort(comparePoolPriority);

  const usedIds = new Set();

  // Set 1 — Marquee Players: top 8–12 highest-rated players (overall >= 83)
  const marqueeCandidates = pool.filter((p) => Number(p.overall) >= 83).slice(0, 12);
  for (const p of marqueeCandidates) usedIds.add(p.player_id);

  const rest = pool.filter((p) => !usedIds.has(p.player_id));
  const isCapped = (p) =>
    (typeof p.is_capped === 'boolean' ? p.is_capped : Number(p.overall) >= 76) &&
    !p.scouted_prospect;

  const buckets = {
    marquee: marqueeCandidates,
    capped_bat: rest.filter((p) => isCapped(p) && p.role === 'Batsman'),
    capped_ar: rest.filter((p) => isCapped(p) && p.role === 'All-Rounder'),
    capped_wk: rest.filter((p) => isCapped(p) && p.role === 'Wicketkeeper'),
    capped_pace: rest.filter(
      (p) => isCapped(p) && p.role === 'Bowler' && getBowlingType(p) !== 'SPIN'
    ),
    capped_spin: rest.filter(
      (p) => isCapped(p) && p.role === 'Bowler' && getBowlingType(p) === 'SPIN'
    ),
    uncapped_bat: rest.filter((p) => !isCapped(p) && p.role === 'Batsman'),
    uncapped_ar: rest.filter((p) => !isCapped(p) && p.role === 'All-Rounder'),
    uncapped_wk: rest.filter((p) => !isCapped(p) && p.role === 'Wicketkeeper'),
    uncapped_pace: rest.filter(
      (p) => !isCapped(p) && p.role === 'Bowler' && getBowlingType(p) !== 'SPIN'
    ),
    uncapped_spin: rest.filter(
      (p) => !isCapped(p) && p.role === 'Bowler' && getBowlingType(p) === 'SPIN'
    ),
  };

  const sets = [];
  for (const meta of AUCTION_SETS_META) {
    if (meta.key === 'accelerated') continue;
    const players = buckets[meta.key] || [];
    if (players.length > 0) {
      sets.push({
        key: meta.key,
        title: meta.title,
        shortLabel: meta.shortLabel,
        players,
      });
    }
  }

  return sets;
}

/**
 * Builds Set 12 (Accelerated Unsold Round) from unsold players:
 * Brings back key unsold players (overall >= 72 or scouted gems with potential >= 75).
 * If any franchise is still under 18 players and key pool is small, includes remaining affordable bargains.
 */
export function buildAcceleratedSetPlayers(unsoldPlayers, teams) {
  const anyUnder18 = teams.some((t) => Number(t.current_squad_size) < MIN_SQUAD_TARGET);
  const keyUnsold = unsoldPlayers
    .filter(
      (p) =>
        p.club === 'Auction Pool' &&
        !p.is_retired &&
        (Number(p.overall) >= 72 || (p.scouted_prospect && Number(p.potential || p.overall) >= 75))
    )
    .sort(comparePoolPriority);

  if (anyUnder18) {
    const keyIds = new Set(keyUnsold.map((p) => p.player_id));
    const fillers = unsoldPlayers
      .filter(
        (p) =>
          p.club === 'Auction Pool' &&
          !p.is_retired &&
          !keyIds.has(p.player_id) &&
          Number(p.overall) >= 60
      )
      .sort(comparePoolPriority)
      .slice(0, 35);
    return [...keyUnsold, ...fillers];
  }

  return keyUnsold;
}

function hashFraction(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Quantizes any raw Cr valuation onto clean valid IPL bid steps from basePriceCr.
 */
function snapToValidBidCeiling(rawCr, basePriceCr) {
  if (rawCr < basePriceCr) return 0;
  let b = roundCr(basePriceCr);
  let safety = 0;
  while (safety < 240) {
    safety++;
    const next = getNextBidIncrement(b, true, basePriceCr);
    if (next > rawCr + 1e-6) break;
    b = next;
  }
  return roundCr(b);
}

/**
 * Computes realistic market price anchor range in ₹ Cr from overall, age, potential, and scout flags.
 */
function getBaseAuctionMarketCr(player, isTrackingScout, seasonNumber) {
  const ovr = Number(player.overall || 70);
  const age = Number(player.age || 25);
  const pot = Number(player.potential || ovr);
  const f = hashFraction(`${player.player_id}-mkt-s${seasonNumber}`);

  let market = 0;
  if (ovr >= 88) {
    // 88–92 OVR: ₹14.0 – ₹24.0 Cr
    const t = Math.min(1, Math.max(0, (ovr - 88) / 4));
    market = 14.0 + t * 7.5 + f * 2.5;
  } else if (ovr >= 84) {
    // 84–87 OVR: ₹9.0 – ₹16.0 Cr
    const t = (ovr - 84) / 3;
    market = 9.0 + t * 5.0 + f * 2.0;
  } else if (ovr >= 80) {
    // 80–83 OVR: ₹5.0 – ₹10.5 Cr
    const t = (ovr - 80) / 3;
    market = 5.0 + t * 4.0 + f * 1.5;
  } else if (ovr >= 76) {
    // 76–79 OVR: ₹2.0 – ₹5.5 Cr
    const t = (ovr - 76) / 3;
    market = 2.0 + t * 2.5 + f * 1.0;
  } else if (ovr >= 72) {
    // 72–75 OVR: ₹0.75 – ₹2.5 Cr (or ₹3.5 – ₹6.5 Cr for elite U21 wonderkids)
    if (age <= 21 && pot >= 86) {
      market = 3.5 + Math.min(1, (pot - 86) / 6) * 2.0 + f * 1.0;
    } else {
      const t = (ovr - 72) / 3;
      market = 0.75 + t * 1.25 + f * 0.5;
    }
  } else if (ovr >= 65) {
    // 65–71 OVR: ₹0.30 – ₹1.25 Cr (or ₹1.5 – ₹4.0 Cr if scouted gem tracked by AI)
    if (player.scouted_prospect && pot >= 85 && isTrackingScout) {
      market = 1.5 + Math.min(1, (pot - 85) / 7) * 1.8 + f * 0.7;
    } else {
      const t = (ovr - 65) / 6;
      market = 0.3 + t * 0.65 + f * 0.3;
    }
  } else {
    // < 65 OVR trash youth duds: normally 0
    market = 0;
  }

  if (age >= 35 && player.hidden_note !== 'Legend' && ovr < 84) {
    market *= 0.72;
  }
  return roundCr(market);
}

/**
 * Audits an AI club's current squad gaps, starter OVR baselines, open slots, and OS slots.
 */
export function auditClubNeeds(team, squad = []) {
  const squadSize = squad.length;
  const osCount = squad.filter((p) => p.is_overseas).length;
  const openSlots = Math.max(0, Number(team.max_squad_size || 25) - squadSize);
  const minRequiredSlots = Math.max(0, MIN_SQUAD_TARGET - squadSize);
  const openOSSlots = Math.max(0, Number(team.max_overseas || 8) - osCount);

  const wks = squad.filter((p) => p.role === 'Wicketkeeper').sort((a, b) => b.overall - a.overall);
  const openers = squad
    .filter((p) => hasRoleTag(p, 'Powerplay Attacker'))
    .sort((a, b) => b.overall - a.overall);
  const finishers = squad
    .filter((p) => hasRoleTag(p, 'Finisher'))
    .sort((a, b) => b.overall - a.overall);
  const pacers = squad
    .filter((p) => getBowlingType(p) === 'PACE')
    .sort((a, b) => b.overall - a.overall);
  const deathPacers = squad
    .filter((p) => hasRoleTag(p, 'Fast Bowler') || (hasRoleTag(p, 'Medium Pacer') && p.bowl >= 80))
    .sort((a, b) => b.overall - a.overall);
  const spinners = squad
    .filter((p) => getBowlingType(p) === 'SPIN')
    .sort((a, b) => b.overall - a.overall);
  const allRounders = squad
    .filter((p) => p.role === 'All-Rounder' || hasRoleTag(p, 'All Rounder'))
    .sort((a, b) => b.overall - a.overall);
  const bowlingOptions = squad.filter((p) => isBowlingOption(p));
  const youthCore = squad.filter((p) => Number(p.age || 25) <= 23 && Number(p.potential || p.overall) >= 82);

  const needWK = wks.length < 2;
  const needOpener = openers.length < 2;
  const needFinisher = finishers.length < 2;
  const needPacer = pacers.length < 3 || deathPacers.length < 2;
  const needSpinner = spinners.length < 2;
  const needAllRounder = bowlingOptions.length < 6 || allRounders.length < 3;
  const needYouth =
    youthCore.length < 2 ||
    Number(team.youth_academy_lvl || 2) >= 4 ||
    squadSize <= 17;

  const needsList = [];
  if (needWK) needsList.push('WK');
  if (needPacer) needsList.push(openOSSlots >= 2 ? 'OS Pacer' : 'Pacer');
  if (needSpinner) needsList.push('Spinner');
  if (needFinisher) needsList.push('Finisher');
  if (needOpener) needsList.push('Opener');
  if (needAllRounder) needsList.push('AR');
  if (needYouth) needsList.push('Youth');

  const starterBaseline = {
    WK: wks[0]?.overall ?? 74,
    Opener: openers[1]?.overall ?? openers[0]?.overall ?? 76,
    Finisher: finishers[0]?.overall ?? 75,
    Pacer: pacers[2]?.overall ?? pacers[1]?.overall ?? pacers[0]?.overall ?? 76,
    Spinner: spinners[1]?.overall ?? spinners[0]?.overall ?? 75,
    AR: allRounders[1]?.overall ?? allRounders[0]?.overall ?? 75,
    Default:
      squad.length > 0
        ? Math.round(
            [...squad]
              .sort((a, b) => b.overall - a.overall)
              .slice(0, 11)
              .reduce((s, p) => s + Number(p.overall || 75), 0) /
              Math.min(11, squad.length)
          )
        : 76,
  };

  return {
    openSlots,
    minRequiredSlots,
    openOSSlots,
    needWK,
    needOpener,
    needFinisher,
    needPacer,
    needSpinner,
    needAllRounder,
    needYouth,
    needsList,
    starterBaseline,
  };
}

function getCandidateRoleTags(player) {
  const tags = [];
  if (player.role === 'Wicketkeeper') tags.push('WK');
  const bt = getBowlingType(player);
  if (bt === 'PACE') tags.push('Pacer');
  if (bt === 'SPIN') tags.push('Spinner');
  if (hasRoleTag(player, 'Powerplay Attacker')) {
    tags.push('Opener');
  }
  if (hasRoleTag(player, 'Finisher')) tags.push('Finisher');
  if (player.role === 'All-Rounder' || hasRoleTag(player, 'All Rounder')) tags.push('AR');
  if (Number(player.age || 25) <= 23 && Number(player.potential || 0) >= 84) {
    tags.push('Youth');
  }
  return tags;
}

function scoreTargetFitForClub(player, needs, clubSeedScore) {
  const tags = getCandidateRoleTags(player);
  const ovr = Number(player.overall || 70);
  const pot = Number(player.potential || ovr);
  let fit = ovr;
  let fillsPrimaryNeed = false;

  if (tags.includes('WK') && needs.needWK && ovr >= needs.starterBaseline.WK - 1) {
    fit += 14;
    fillsPrimaryNeed = true;
  }
  if (tags.includes('Pacer') && needs.needPacer && ovr >= needs.starterBaseline.Pacer - 1) {
    fit += 13;
    fillsPrimaryNeed = true;
  }
  if (tags.includes('Spinner') && needs.needSpinner && ovr >= needs.starterBaseline.Spinner - 1) {
    fit += 13;
    fillsPrimaryNeed = true;
  }
  if (tags.includes('Finisher') && needs.needFinisher && ovr >= needs.starterBaseline.Finisher - 1) {
    fit += 11;
    fillsPrimaryNeed = true;
  }
  if (tags.includes('Opener') && needs.needOpener && ovr >= needs.starterBaseline.Opener - 1) {
    fit += 10;
    fillsPrimaryNeed = true;
  }
  if (tags.includes('AR') && needs.needAllRounder && ovr >= needs.starterBaseline.AR - 1) {
    fit += 10;
    fillsPrimaryNeed = true;
  }
  if (ovr >= needs.starterBaseline.Default + 2) {
    fit += 8;
  }
  if (Number(player.age || 25) <= 23 && pot >= 85) {
    fit += 5;
  }

  return { fit: fit + clubSeedScore, tags, fillsPrimaryNeed };
}

/**
 * Recomputes freePurse, freeOSSlots, and Auction Focus label from a club's remaining shortlist.
 */
export function refreshClubPlanReserves(plan, team, unauctionedIds) {
  const squadSize = Number(team.current_squad_size || 0);
  const osCount = Number(team.overseas_players || 0);
  const openSlots = Math.max(0, Number(team.max_squad_size || 25) - squadSize);
  const openOSSlots = Math.max(0, Number(team.max_overseas || 8) - osCount);
  const minRequiredSlots = Math.max(0, MIN_SQUAD_TARGET - squadSize);
  const mandatoryFloor = roundCr(minRequiredSlots * MIN_SLOT_RESERVE_CR);
  const totalAvailable = roundCr(Math.max(0, Number(team.remaining_purse_cr || 0) - mandatoryFloor));

  const activeTargets = plan.targets.filter((t) => unauctionedIds.has(t.player_id));
  const reservedTargets = activeTargets.filter((t) => t.tier === 'A' || t.tier === 'B');
  const rawReservedPurse = reservedTargets.reduce((s, t) => s + Number(t.reservedPurse || 0), 0);
  const reservedPurseTotal = roundCr(Math.min(totalAvailable, rawReservedPurse));
  const freePurse = roundCr(Math.max(0, totalAvailable - reservedPurseTotal));

  const reservedOSSlots = activeTargets.filter((t) => t.tier === 'A' && t.is_overseas).length;
  const freeOSSlots = Math.max(0, openOSSlots - reservedOSSlots);

  let focusLabel = 'Value & Depth Hunting';
  if (openSlots <= 0) {
    focusLabel = 'Squad Complete (25/25)';
  } else if (reservedPurseTotal >= 10 && freePurse < 6 && reservedTargets.length > 0) {
    focusLabel = 'Holding Purse for Later Sets';
  } else if (plan.needs.needsList.length > 0) {
    focusLabel = `Needs: ${plan.needs.needsList.slice(0, 3).join(', ')}`;
  }

  return {
    ...plan,
    openSlots,
    minRequiredSlots,
    openOSSlots,
    mandatoryFloor,
    reservedPurseTotal,
    reservedOSSlots,
    freePurse,
    freeOSSlots,
    focusLabel,
  };
}

/**
 * Pre-Auction AI Strategy Planner:
 * Scans ALL upcoming players across Sets 1 to 11 before Lot 1 and builds a ranked
 * Tier A / Tier B / Tier C shortlist per AI club with reserved purse & OS slots.
 */
export function buildAuctionPlansForAllAIClubs(
  teams,
  auctionSets,
  {
    squadsByClub = new Map(),
    userClubName = '',
    scoutInterestMap = new Map(),
    seasonNumber = 1,
  } = {}
) {
  const poolEntries = [];
  const unauctionedIds = new Set();

  auctionSets.forEach((setObj, sIdx) => {
    for (const p of setObj.players || []) {
      unauctionedIds.add(p.player_id);
      const spKey = `${p.name}__${p.age}`;
      const scoutCount = p.scouted_prospect ? scoutInterestMap.get(spKey) ?? 0 : 0;
      poolEntries.push({
        player: p,
        setKey: setObj.key,
        setIdx: sIdx,
        estPrice: getBaseAuctionMarketCr(p, scoutCount > 0, seasonNumber),
        scoutCount,
      });
    }
  });

  const aiTeams = teams.filter((t) => t.team_name !== userClubName);
  const plans = new Map();

  for (const team of aiTeams) {
    const squad = squadsByClub.get(team.team_name) || [];
    const needs = auditClubNeeds(team, squad);
    const minReqAfterOne = Math.max(0, MIN_SQUAD_TARGET - squad.length - 1);
    const spendable = roundCr(
      Math.max(0, Number(team.remaining_purse_cr || 0) - minReqAfterOne * MIN_SLOT_RESERVE_CR)
    );
    const reserveBudgetCeiling = roundCr(spendable * 0.78);

    const tierATargets = [];
    const tierBTargets = [];
    const tierCTargets = [];
    const pickedIds = new Set();
    let plannedReservedSum = 0;
    let plannedOSCount = 0;
    const filledTargetTags = new Set();

    // Tier A (2–4 primary targets across ALL sets 1..11, including Set 4 WK, Set 5 Pace, Set 6 Spin)
    const maxTierA = Math.min(4, Math.max(2, needs.openSlots >= 5 ? 4 : 2));
    const tierACands = poolEntries
      .filter(({ player, estPrice }) => {
        if (Number(player.overall || 0) < 77) return false;
        if (player.is_overseas && needs.openOSSlots <= 0) return false;
        const base = roundCr(Math.max(0.3, Number(player.base_price_cr || 0.3)));
        if (base > spendable || estPrice > spendable * 0.78) return false;
        return true;
      })
      .map((entry) => {
        const seedJitter = hashFraction(`${team.team_id}-${entry.player.player_id}-planA`) * 4.5;
        const scored = scoreTargetFitForClub(entry.player, needs, seedJitter);
        return { entry, ...scored };
      })
      .filter((x) => x.fillsPrimaryNeed || Number(x.entry.player.overall) >= needs.starterBaseline.Default + 1)
      .sort((a, b) => b.fit - a.fit);

    for (const item of tierACands) {
      if (tierATargets.length >= maxTierA) break;
      const { player, setKey, estPrice } = item.entry;
      if (player.is_overseas && plannedOSCount >= needs.openOSSlots) continue;
      // Avoid picking two Tier A stars for the exact same narrow role while still under 2 targets
      const primaryTag = item.tags.find((tg) => tg !== 'Youth') || 'Core';
      if (filledTargetTags.has(primaryTag) && tierATargets.length < maxTierA - 1) continue;

      const desiredReserve = roundCr(Math.max(Number(player.base_price_cr || 0.5), Math.min(estPrice * 1.05, spendable * 0.52)));
      if (plannedReservedSum + desiredReserve > reserveBudgetCeiling && tierATargets.length >= 1) {
        continue;
      }

      const cappedReserve = roundCr(Math.min(desiredReserve, Math.max(0.5, reserveBudgetCeiling - plannedReservedSum)));
      if (cappedReserve < Number(player.base_price_cr || 0.3)) continue;

      pickedIds.add(player.player_id);
      plannedReservedSum = roundCr(plannedReservedSum + cappedReserve);
      if (player.is_overseas) plannedOSCount++;
      filledTargetTags.add(primaryTag);

      tierATargets.push({
        player_id: player.player_id,
        name: player.name,
        role: player.role,
        archetype: player.archetype,
        is_overseas: Boolean(player.is_overseas),
        overall: Number(player.overall),
        potential: Number(player.potential || player.overall),
        setKey,
        tier: 'A',
        reservedPurse: cappedReserve,
        needsTag: primaryTag,
      });
    }

    // Tier B (2–4 High-Potential Youth & Scouted Academy Gems from Uncapped Sets 7–11)
    const maxTierB = Math.min(4, Math.max(2, needs.needYouth ? 3 : 2));
    const tierBCands = poolEntries
      .filter(({ player, setKey, estPrice }) => {
        if (pickedIds.has(player.player_id)) return false;
        if (Number(player.age || 25) > 23) return false;
        const pot = Number(player.potential || 0);
        const qualifiesYouth = pot >= 84 || (player.scouted_prospect && pot >= 83);
        if (!qualifiesYouth) return false;
        if (!setKey.startsWith('uncapped_') && Number(player.overall) >= 78) return false;
        if (player.is_overseas && plannedOSCount >= needs.openOSSlots) return false;
        return estPrice <= spendable * 0.45;
      })
      .map((entry) => {
        const pot = Number(entry.player.potential || entry.player.overall);
        const academyBonus = entry.player.scouted_prospect ? 8 + entry.scoutCount * 2 : 0;
        const jitter = hashFraction(`${team.team_id}-${entry.player.player_id}-planB`) * 5;
        return { entry, score: pot + academyBonus + jitter };
      })
      .sort((a, b) => b.score - a.score);

    for (const item of tierBCands) {
      if (tierBTargets.length >= maxTierB) break;
      const { player, setKey, estPrice } = item.entry;
      const desiredReserve = roundCr(Math.max(0.5, Math.min(4.5, Math.max(estPrice * 1.1, 1.5))));
      if (plannedReservedSum + desiredReserve > Math.max(reserveBudgetCeiling, spendable * 0.86)) {
        continue;
      }

      pickedIds.add(player.player_id);
      plannedReservedSum = roundCr(plannedReservedSum + desiredReserve);
      tierBTargets.push({
        player_id: player.player_id,
        name: player.name,
        role: player.role,
        archetype: player.archetype,
        is_overseas: Boolean(player.is_overseas),
        overall: Number(player.overall),
        potential: Number(player.potential || player.overall),
        setKey,
        tier: 'B',
        reservedPurse: desiredReserve,
        needsTag: 'Youth',
      });
    }

    // Tier C (Up to 6 Backup / Value Targets 74–81 OVR)
    const tierCCands = poolEntries
      .filter(({ player, estPrice }) => {
        if (pickedIds.has(player.player_id)) return false;
        const ovr = Number(player.overall || 70);
        if (ovr < 74 || ovr > 82) return false;
        if (player.is_overseas && needs.openOSSlots <= 0) return false;
        return estPrice <= spendable * 0.5;
      })
      .map((entry) => {
        const seedJitter = hashFraction(`${team.team_id}-${entry.player.player_id}-planC`) * 3.5;
        return { entry, ...scoreTargetFitForClub(entry.player, needs, seedJitter) };
      })
      .sort((a, b) => b.fit - a.fit)
      .slice(0, 6);

    for (const item of tierCCands) {
      const { player, setKey } = item.entry;
      tierCTargets.push({
        player_id: player.player_id,
        name: player.name,
        role: player.role,
        archetype: player.archetype,
        is_overseas: Boolean(player.is_overseas),
        overall: Number(player.overall),
        potential: Number(player.potential || player.overall),
        setKey,
        tier: 'C',
        reservedPurse: 0,
        needsTag: item.tags[0] || player.role,
      });
    }

    const basePlan = {
      teamName: team.team_name,
      shortCode: team.short_code,
      needs,
      targets: [...tierATargets, ...tierBTargets, ...tierCTargets],
    };
    plans.set(team.team_name, refreshClubPlanReserves(basePlan, team, unauctionedIds));
  }

  return plans;
}

/**
 * Dynamic Post-Lot Plan Update:
 * Removes processed lot, releases leftover or missed target reserves back to freePurse/freeOSSlots,
 * drops redundant filled-role targets for winner, and promotes replacements for losers.
 */
export function updateAuctionPlansAfterLot(
  plansByClub,
  {
    player,
    sold,
    winner,
    teams,
    squadsByClub,
    unauctionedPlayers = [],
    seasonNumber = 1,
  }
) {
  if (!plansByClub || plansByClub.size === 0 || !player) return plansByClub;

  const nextPlans = new Map();
  const teamByName = new Map(teams.map((t) => [t.team_name, t]));
  const unauctionedIds = new Set(unauctionedPlayers.map((p) => p.player_id));
  unauctionedIds.delete(player.player_id);

  for (const [clubName, prevPlan] of plansByClub.entries()) {
    const team = teamByName.get(clubName);
    if (!team) continue;

    const squad = squadsByClub.get(clubName) || [];
    const updatedNeeds = auditClubNeeds(team, squad);
    const hadTarget = prevPlan.targets.find((t) => t.player_id === player.player_id);
    let nextTargets = prevPlan.targets.filter((t) => t.player_id !== player.player_id);

    if (sold && winner === clubName) {
      // Winner: drop redundant same-role backup targets if that gap is now satisfied
      nextTargets = nextTargets.filter((t) => {
        if (t.needsTag === 'WK' && !updatedNeeds.needWK && t.tier !== 'B') return false;
        if (t.needsTag === 'Spinner' && !updatedNeeds.needSpinner && t.tier === 'C') return false;
        if (t.needsTag === 'Pacer' && !updatedNeeds.needPacer && t.tier === 'C') return false;
        if (t.is_overseas && updatedNeeds.openOSSlots <= 0) return false;
        return true;
      });
    } else if (hadTarget && (hadTarget.tier === 'A' || hadTarget.tier === 'B')) {
      // Lost target (or went unsold): promote best remaining unauctioned replacement in upcoming sets
      const existingIds = new Set(nextTargets.map((t) => t.player_id));
      const spendable = roundCr(
        Math.max(
          0,
          Number(team.remaining_purse_cr || 0) -
            Math.max(0, MIN_SQUAD_TARGET - squad.length - 1) * MIN_SLOT_RESERVE_CR
        )
      );

      const replacement = unauctionedPlayers
        .filter((cand) => {
          if (cand.player_id === player.player_id || existingIds.has(cand.player_id)) return false;
          if (cand.is_overseas && updatedNeeds.openOSSlots <= 0) return false;
          const est = getBaseAuctionMarketCr(cand, Boolean(cand.scouted_prospect), seasonNumber);
          if (est > spendable * 0.78) return false;
          if (hadTarget.tier === 'B') {
            return Number(cand.age || 25) <= 23 && Number(cand.potential || 0) >= 83;
          }
          return Number(cand.overall || 0) >= 75 && getCandidateRoleTags(cand).includes(hadTarget.needsTag);
        })
        .sort((a, b) => Number(b.overall || 0) - Number(a.overall || 0))[0];

      if (replacement) {
        const est = getBaseAuctionMarketCr(replacement, Boolean(replacement.scouted_prospect), seasonNumber);
        const capReserve = roundCr(
          Math.min(
            spendable * 0.55,
            Math.max(Number(replacement.base_price_cr || 0.3), hadTarget.tier === 'B' ? Math.min(4.0, est) : est)
          )
        );
        if (capReserve >= Number(replacement.base_price_cr || 0.3)) {
          nextTargets.push({
            player_id: replacement.player_id,
            name: replacement.name,
            role: replacement.role,
            archetype: replacement.archetype,
            is_overseas: Boolean(replacement.is_overseas),
            overall: Number(replacement.overall),
            potential: Number(replacement.potential || replacement.overall),
            setKey: 'promoted',
            tier: hadTarget.tier,
            reservedPurse: capReserve,
            needsTag: hadTarget.needsTag,
          });
        }
      }
    }

    const updatedPlan = refreshClubPlanReserves(
      {
        ...prevPlan,
        needs: updatedNeeds,
        targets: nextTargets,
      },
      team,
      unauctionedIds
    );
    nextPlans.set(clubName, updatedPlan);
  }

  return nextPlans;
}

export function getClubTargetBadgeForPlayer(plan, playerId) {
  if (!plan || !playerId) return null;
  const entry = plan.targets.find((t) => t.player_id === playerId);
  if (!entry) return null;
  if (entry.tier === 'A') return 'Priority Target';
  if (entry.tier === 'B') return 'Youth Target';
  return null;
}

/**
 * Step 1 — Realistic AI Max Bid Valuation for a single club + player,
 * obeying Pre-Auction Plan reserves (Wait & Pass discipline) when `clubPlan` is active.
 */
export function computeAIMaxBid(
  club,
  player,
  {
    clubSquad = [],
    isTrackingScout = false,
    isAcceleratedRound = false,
    seasonNumber = 1,
    clubPlan = null,
    setKey = '',
  } = {}
) {
  if (!club || !player) return 0;
  const maxSquad = Number(club.max_squad_size || 25);
  const maxOs = Number(club.max_overseas || 8);
  const squadSize = Number(club.current_squad_size || clubSquad.length || 0);
  const osCount = Number(club.overseas_players || 0);

  if (squadSize >= maxSquad) return 0;
  const isOS = player.is_overseas === true || player.is_overseas === 'Yes' || player.is_overseas === 1;
  if (isOS && osCount >= maxOs) return 0;

  const basePrice = roundCr(Math.max(0.3, Number(player.base_price_cr || 0.3)));
  const remainingMandatoryAfter = Math.max(0, MIN_SQUAD_TARGET - squadSize - 1);
  const reservedCr = roundCr(remainingMandatoryAfter * MIN_SLOT_RESERVE_CR);
  const maxSafeSpend = roundCr(Math.max(0, Number(club.remaining_purse_cr || 0) - reservedCr));
  if (maxSafeSpend < basePrice) return 0;

  const ovr = Number(player.overall || 70);
  const pBowlType = getBowlingType(player);
  const needToReach18 = Math.max(0, MIN_SQUAD_TARGET - squadSize);

  // Determine Wait & Pass plan discipline
  const planTarget = clubPlan?.targets?.find((t) => t.player_id === player.player_id) ?? null;
  const isPriorityTarget = planTarget?.tier === 'A' || planTarget?.tier === 'B';
  const isValueTarget = planTarget?.tier === 'C';
  const isLateAuction =
    isAcceleratedRound || setKey === 'uncapped_pace' || setKey === 'uncapped_spin';

  let planBudgetCap = maxSafeSpend;
  if (clubPlan) {
    // Pass on non-target OS players when all remaining OS slots are saved for later-set Tier A targets
    if (isOS && !isPriorityTarget && !(isLateAuction && needToReach18 > 0)) {
      if (Number(clubPlan.freeOSSlots ?? 0) <= 0) {
        return 0;
      }
    }

    if (isPriorityTarget) {
      // Unlock target's reservedPurse + club's freePurse
      planBudgetCap = Math.min(
        maxSafeSpend,
        roundCr(Number(planTarget.reservedPurse || 0) + Number(clubPlan.freePurse || 0))
      );
      // Ensure at least reservedPurse is accessible if purse allows
      planBudgetCap = Math.max(
        Math.min(maxSafeSpend, Number(planTarget.reservedPurse || 0)),
        planBudgetCap
      );
    } else if (isLateAuction && (needToReach18 > 0 || Number(clubPlan.freePurse || 0) > 8)) {
      // Late-auction relaxation so clubs don't end short of 18 players or with huge wasted purse
      planBudgetCap = maxSafeSpend;
    } else {
      // Non-target / Tier C player capped strictly at freePurse
      planBudgetCap = Math.min(maxSafeSpend, roundCr(Number(clubPlan.freePurse || 0)));
    }

    if (planBudgetCap < basePrice) return 0;
  }

  // < 65 OVR duds: 0 normally, tiny 10% chance of ₹0.30 Cr if desperate for 18th player
  if (ovr < 65) {
    if (needToReach18 > 0) {
      const dudRoll = hashFraction(`${player.player_id}-${club.team_id}-dud`);
      if (isAcceleratedRound || dudRoll < 0.1) {
        return snapToValidBidCeiling(Math.min(basePrice, planBudgetCap), basePrice);
      }
    }
    return 0;
  }

  const marketAnchor = getBaseAuctionMarketCr(
    player,
    isTrackingScout || planTarget?.tier === 'B',
    seasonNumber
  );

  // Positional & Pace/Spin Role Need Multiplier
  const wkCount = clubSquad.filter((p) => p.role === 'Wicketkeeper').length;
  const pacers = clubSquad.filter((p) => getBowlingType(p) === 'PACE').length;
  const spinners = clubSquad.filter((p) => getBowlingType(p) === 'SPIN').length;
  const openers = clubSquad.filter((p) => hasRoleTag(p, 'Powerplay Attacker')).length;
  const finishers = clubSquad.filter((p) => hasRoleTag(p, 'Finisher')).length;
  const deathCount = clubSquad.filter(
    (p) => (hasRoleTag(p, 'Fast Bowler') && p.bowl >= 78) || (hasRoleTag(p, 'Medium Pacer') && p.bowl >= 80)
  ).length;

  const sameRole = clubSquad.filter((p) => p.role === player.role);
  const roleAvg =
    sameRole.length > 0
      ? sameRole.reduce((s, p) => s + Number(p.overall || 70), 0) / sameRole.length
      : 72;
  const sameArchetypeCount = clubSquad.filter((p) => p.archetype === player.archetype).length;

  const isHighNeed =
    (player.role === 'Wicketkeeper' && wkCount < 2) ||
    (pBowlType === 'SPIN' && spinners < 2) ||
    (pBowlType === 'PACE' && pacers < 3) ||
    ((hasRoleTag(player, 'Fast Bowler') || hasRoleTag(player, 'Medium Pacer')) &&
      deathCount < 2) ||
    (hasRoleTag(player, 'Powerplay Attacker') && openers < 2) ||
    (hasRoleTag(player, 'Finisher') && finishers < 2) ||
    isTrackingScout;

  let roleMultiplier = 1.0;
  if (isPriorityTarget) {
    roleMultiplier = planTarget.tier === 'B' && isTrackingScout ? 1.32 : 1.25;
  } else if (isHighNeed) {
    roleMultiplier = isValueTarget ? 1.15 : 1.1;
  } else if (sameRole.length >= 6 || (sameArchetypeCount >= 3 && ovr <= roleAvg)) {
    roleMultiplier = 0.65;
  }

  // Wait & Pass restraint: on non-targets in early/mid sets, only bargain-hunt at ~65-80% market value
  let restraintMultiplier = 1.0;
  if (clubPlan && !isPriorityTarget && !(isLateAuction && needToReach18 > 0)) {
    restraintMultiplier = isValueTarget
      ? 0.85
      : 0.65 + hashFraction(`${club.team_id}-${player.player_id}-bargain`) * 0.15;
  }

  const variance = 0.88 + hashFraction(`${player.player_id}-${club.team_id}-s${seasonNumber}`) * 0.26;
  let rawMax = marketAnchor * roleMultiplier * restraintMultiplier * variance;

  if (isAcceleratedRound && needToReach18 > 0) {
    rawMax = Math.max(rawMax, basePrice);
  }

  const finalCap = snapToValidBidCeiling(Math.min(rawMax, planBudgetCap), basePrice);
  return finalCap >= basePrice ? finalCap : 0;
}

function getTrackingClubNames(player, aiTeams, scoutInterestCount) {
  const tracking = new Set();
  if (player.scouted_prospect && Number(player.overall) >= 65 && scoutInterestCount > 0) {
    const ranked = [...aiTeams].sort(
      (a, b) =>
        hashFraction(`${player.player_id}-${b.team_id}-track`) -
        hashFraction(`${player.player_id}-${a.team_id}-track`)
    );
    for (let i = 0; i < Math.min(scoutInterestCount, ranked.length); i++) {
      tracking.add(ranked[i].team_name);
    }
  }
  return tracking;
}

/**
 * Computes how much each AI club is willing to pay for `player`,
 * accounting for Pre-Auction Plan reserves, roster needs, pace/spin/WK balance, and scout targets.
 */
export function computeAiValuationsForPlayer({
  player,
  teams,
  squadsByClub,
  userClubName,
  scoutInterestCount = 0,
  isAcceleratedRound = false,
  seasonNumber = 1,
  plansByClub = null,
  setKey = '',
}) {
  const aiTeams = teams.filter((t) => t.team_name !== userClubName);
  const trackingClubs = getTrackingClubNames(player, aiTeams, scoutInterestCount);
  const valuations = {};

  for (const team of aiTeams) {
    valuations[team.team_name] = computeAIMaxBid(team, player, {
      clubSquad: squadsByClub.get(team.team_name) || [],
      isTrackingScout: trackingClubs.has(team.team_name),
      isAcceleratedRound,
      seasonNumber,
      clubPlan: plansByClub?.get(team.team_name) ?? null,
      setKey,
    });
  }

  return valuations;
}

/**
 * Selects the next AI franchise to raise the bid above currentBidCr, or null if bidding stops.
 */
export function pickNextAiBid({
  valuations,
  currentBidCr,
  highestBidder,
  basePriceCr,
  excludedClub = null,
}) {
  const nextBid = getNextBidIncrement(currentBidCr, Boolean(highestBidder), basePriceCr);
  const eligible = [];

  for (const [clubName, maxBid] of Object.entries(valuations)) {
    if (clubName === highestBidder) continue;
    if (excludedClub && clubName === excludedClub) continue;
    if (Number(maxBid) >= nextBid) {
      const margin = Number(maxBid) - nextBid;
      const jitter = hashFraction(`${clubName}-${nextBid}`) * 0.65;
      eligible.push({ clubName, bidCr: nextBid, score: margin + jitter });
    }
  }

  if (eligible.length === 0) return null;
  eligible.sort((a, b) => b.score - a.score);
  return { teamName: eligible[0].clubName, bidCr: eligible[0].bidCr };
}

/**
 * Step 2 — Second-Price AI-vs-AI Bidding Resolution with Pre-Auction Plan Wait & Pass support.
 */
export function resolveLotWithAI(
  player,
  currentBid = 0,
  currentHighestBidder = null,
  allTeams = [],
  {
    squadsByClub = new Map(),
    userClubName = '',
    scoutInterestCount = 0,
    isAcceleratedRound = false,
    seasonNumber = 1,
    plansByClub = null,
    setKey = '',
    userTargetMaxBidCr = 0,
  } = {}
) {
  const basePrice = roundCr(Math.max(0.3, Number(player.base_price_cr || 0.3)));
  const hasBid = Boolean(currentHighestBidder);
  const minNextBid = hasBid
    ? getNextBidIncrement(currentBid, true, basePrice)
    : basePrice;

  const aiTeams = allTeams.filter((t) => t.team_name !== userClubName);
  const trackingClubs = getTrackingClubNames(player, aiTeams, scoutInterestCount);

  const contenders = [];

  if (Number(userTargetMaxBidCr) > 0 && userClubName) {
    const userTeam = allTeams.find((t) => t.team_name === userClubName);
    if (userTeam) {
      const checkBid = currentHighestBidder === userClubName ? basePrice : minNextBid;
      const legality = getBidLegalityForTeam(userTeam, player, checkBid);
      const userCap = snapToValidBidCeiling(
        Math.min(roundCr(Number(userTargetMaxBidCr)), legality.maxSpendable),
        basePrice
      );
      if (currentHighestBidder === userClubName) {
        contenders.push({
          teamName: userClubName,
          maxBid: Math.max(roundCr(currentBid), userCap),
        });
      } else if (legality.canBid && userCap >= minNextBid) {
        contenders.push({
          teamName: userClubName,
          maxBid: userCap,
        });
      }
    }
  }

  for (const club of aiTeams) {
    const rawMax = computeAIMaxBid(club, player, {
      clubSquad: squadsByClub.get(club.team_name) || [],
      isTrackingScout: trackingClubs.has(club.team_name),
      isAcceleratedRound,
      seasonNumber,
      clubPlan: plansByClub?.get(club.team_name) ?? null,
      setKey,
    });

    if (club.team_name === currentHighestBidder) {
      contenders.push({
        teamName: club.team_name,
        maxBid: Math.max(roundCr(currentBid), rawMax),
      });
    } else if (rawMax >= minNextBid) {
      contenders.push({
        teamName: club.team_name,
        maxBid: rawMax,
      });
    }
  }

  contenders.sort((a, b) => {
    if (b.maxBid !== a.maxBid) return b.maxBid - a.maxBid;
    return (
      hashFraction(`${player.player_id}-${b.teamName}-tie`) -
      hashFraction(`${player.player_id}-${a.teamName}-tie`)
    );
  });

  if (contenders.length === 0) {
    if (hasBid && currentHighestBidder === userClubName) {
      return {
        sold: true,
        winner: userClubName,
        priceCr: roundCr(currentBid),
        bidLog: [{ clubName: userClubName, amountCr: roundCr(currentBid) }],
      };
    }
    return { sold: false, winner: null, priceCr: 0, bidLog: [] };
  }

  if (contenders.length === 1) {
    const sole = contenders[0];
    const finalPrice =
      hasBid && currentHighestBidder === sole.teamName
        ? roundCr(currentBid)
        : minNextBid;
    return {
      sold: true,
      winner: sole.teamName,
      priceCr: finalPrice,
      bidLog: [{ clubName: sole.teamName, amountCr: finalPrice }],
    };
  }

  // 2+ interested AI clubs -> Second-Price bidding war between club[0] and runner-up club[1]
  const winner = contenders[0];
  const runnerUp = contenders[1];
  const stepOverRunnerUp = getNextBidIncrement(runnerUp.maxBid, true, basePrice);
  const rawWinnerPrice = Math.min(winner.maxBid, Math.max(minNextBid, stepOverRunnerUp));
  const finalPrice = snapToValidBidCeiling(rawWinnerPrice, basePrice);

  const bidLog = [
    { clubName: runnerUp.teamName, amountCr: runnerUp.maxBid },
    { clubName: winner.teamName, amountCr: finalPrice },
  ];

  return {
    sold: true,
    winner: winner.teamName,
    priceCr: finalPrice,
    bidLog,
  };
}

/**
 * Resolves a single lot immediately from current state (delegates cleanly to resolveLotWithAI).
 */
export function resolveLotInstant({
  player,
  teams,
  squadsByClub,
  userClubName,
  scoutInterestCount = 0,
  isAcceleratedRound = false,
  seasonNumber = 1,
  initialBidCr = 0,
  initialHighestBidder = null,
  excludeUser = true,
}) {
  return resolveLotWithAI(player, initialBidCr, initialHighestBidder, teams, {
    squadsByClub,
    userClubName: excludeUser ? userClubName : '',
    scoutInterestCount,
    isAcceleratedRound,
    seasonNumber,
  });
}
