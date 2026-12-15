// @ts-nocheck
import { pickBestPlayingXI, sortPlayingXIByBattingOrder } from './battingOrder.js';
import { getCaptainWinPenaltyPct, isPlayerLeader, pickDefaultCaptain } from './captainEngine';
import { hasRoleTag } from './roleTags.js';
import {
  evaluateSquadBalance,
  getBowlingType,
  isBowlingOption,
} from './squadBalance.js';

export { evaluateSquadBalance, getBowlingType, isBowlingOption };

/**
 * Deterministically derives realistic T20 pitch conditions from venue & match ID.
 */
export function getPitchForMatch(homeTeam, matchId) {
  const ground = String(homeTeam?.home_ground || '').toLowerCase();
  const seed = String(matchId || '')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  if (/chinnaswamy|wankhede|uppal|eden/.test(ground)) {
    const opts = ['Batting Paradise', 'Batting Paradise', 'Pace & Bounce', 'Balanced'];
    return opts[seed % opts.length];
  }
  if (/chepauk|ekana|sawai/.test(ground)) {
    const opts = ['Spin Track', 'Spin Track', 'Balanced', 'Batting Paradise'];
    return opts[seed % opts.length];
  }
  if (/mullanpur|motera|kotla/.test(ground)) {
    const opts = ['Pace & Bounce', 'Balanced', 'Batting Paradise', 'Spin Track'];
    return opts[seed % opts.length];
  }
  const all = ['Balanced', 'Batting Paradise', 'Pace & Bounce', 'Spin Track'];
  return all[seed % all.length];
}

function getEffectivePlayerRatings(player, rng = null) {
  const penalty = player.wantsToLeave && player.transferRequestRejected ? 0.75 : 1.0;
  const moraleAdj = (player.morale - 60) * 0.12;
  const formAdj = (player.form - 7.0) * 2.5;

  // Youth Matchday Fairness & Breakout Modifier:
  // High-potential youth (<= 24 with potential > overall) gain a baseline potential floor uplift
  // so developing youth never unfairly drags down win probability, plus a matchday breakout spike.
  let youthBatBowlBoost = 0;
  let youthFieldBoost = 0;
  if (
    Number(player.age) <= 24 &&
    player.potential !== null &&
    player.potential !== undefined &&
    Number(player.potential) > Number(player.overall)
  ) {
    const gap = Math.max(0, Number(player.potential) - Number(player.overall));
    youthBatBowlBoost = Math.min(8, gap * 0.42);
    youthFieldBoost = Math.min(4, gap * 0.2);

    if (typeof rng === 'function') {
      const breakoutChance = Math.min(
        0.44,
        0.18 + gap * 0.015 + (player.hidden_note === 'Wonderkid' ? 0.1 : 0)
      );
      if (rng() < breakoutChance) {
        const breakoutSpike = 6 + Math.min(12, gap * 0.65) * (0.45 + 0.55 * rng());
        youthBatBowlBoost += breakoutSpike;
      }
    }
  }

  return {
    bat: Math.min(
      99,
      Math.max(10, (player.bat + moraleAdj + formAdj + youthBatBowlBoost) * penalty)
    ),
    bowl: Math.min(
      99,
      Math.max(10, (player.bowl + moraleAdj + formAdj + youthBatBowlBoost) * penalty)
    ),
    field: Math.min(
      99,
      Math.max(15, (player.field + moraleAdj * 0.5 + youthFieldBoost) * penalty)
    ),
    aggression: Math.min(
      99,
      Math.max(25, (player.aggression + (youthBatBowlBoost > 8 ? 5 : 0)) * penalty)
    ),
  };
}

export function selectMatchXI(squad) {
  const fit = squad.filter((p) => p.injuredMatchesLeft <= 0);
  const xi = fit.filter((p) => p.inPlayingXI);
  if (xi.length === 11) {
    // Respect manual xiOrder if set (1..11), otherwise sort by proper cricket batting order
    const hasManualOrder = xi.every((p) => p.xiOrder >= 1 && p.xiOrder <= 11);
    if (hasManualOrder) {
      return [...xi].sort((a, b) => a.xiOrder - b.xiOrder);
    }
    return sortPlayingXIByBattingOrder(xi);
  }

  const chosen = [...xi];
  let osCount = chosen.filter((p) => p.is_overseas).length;
  const pool = [...fit]
    .filter((p) => !chosen.some((c) => c.player_id === p.player_id))
    .sort((a, b) => b.overall - a.overall);

  if (!chosen.some((p) => p.role === 'Wicketkeeper')) {
    const wk = pool.find(
      (p) => p.role === 'Wicketkeeper' && (!p.is_overseas || osCount < 4)
    );
    if (wk) {
      chosen.push(wk);
      if (wk.is_overseas) osCount++;
    }
  }

  for (const p of pool) {
    if (chosen.length >= 11) break;
    if (chosen.some((c) => c.player_id === p.player_id)) continue;
    if (p.is_overseas && osCount >= 4) continue;
    chosen.push(p);
    if (p.is_overseas) osCount++;
  }
  if (chosen.length < 11) {
    return pickBestPlayingXI(squad);
  }
  return sortPlayingXIByBattingOrder(chosen.slice(0, 11));
}

export function computeTeamMatchProfile(
  team,
  xi,
  coaches,
  isHome,
  pitchCondition = 'Balanced',
  mentality = 'Balanced',
  squad = xi,
  rng = null
) {
  const balance = evaluateSquadBalance(xi);

  const headQ = coaches.find((c) => c.role === 'Head Coach')?.quality_num ?? 3;
  const batQ = coaches.find((c) => c.role === 'Batting Coach')?.quality_num ?? 3;
  const bowlQ = coaches.find((c) => c.role === 'Bowling Coach')?.quality_num ?? 3;
  const fieldQ = coaches.find((c) => c.role === 'Fielding Coach')?.quality_num ?? 3;

  const coachBatBonus = (headQ - 3) * 1.4 + (batQ - 3) * 1.8;
  const coachBowlBonus = (headQ - 3) * 1.4 + (bowlQ - 3) * 1.8;
  const coachFieldBonus = (fieldQ - 3) * 1.5;

  const effList = xi.map((p) => ({ player: p, eff: getEffectivePlayerRatings(p, rng) }));

  const topBatters = [...effList].sort((a, b) => b.eff.bat - a.eff.bat).slice(0, 7);
  const avgBat =
    topBatters.reduce((s, x) => s + x.eff.bat, 0) / Math.max(1, topBatters.length) +
    coachBatBonus;

  const topBowlers = [...effList].sort((a, b) => b.eff.bowl - a.eff.bowl).slice(0, 5);
  const avgBowl =
    topBowlers.reduce((s, x) => s + x.eff.bowl, 0) / Math.max(1, topBowlers.length) +
    coachBowlBonus;

  const avgField =
    effList.reduce((s, x) => s + x.eff.field, 0) / Math.max(1, effList.length) +
    coachFieldBonus;

  const avgMorale = xi.reduce((s, p) => s + p.morale, 0) / Math.max(1, xi.length);
  const avgForm = xi.reduce((s, p) => s + p.form, 0) / Math.max(1, xi.length);

  // Pitch Fit Bonus
  let pitchBatMod = 0;
  let pitchBowlMod = 0;
  let pitchFitLabel = 'Neutral Pitch Fit';
  let pitchFitBonus = 0;

  if (pitchCondition === 'Batting Paradise') {
    pitchBatMod = 0.04;
    if (balance.powerHitters + balance.radicals >= 3) {
      pitchFitBonus = 3;
      pitchFitLabel = '+3% Power Batters Fit';
    }
  } else if (pitchCondition === 'Spin Track') {
    pitchBatMod = -0.02;
    if (balance.middleSpinners >= 2) {
      pitchBowlMod = 0.05;
      pitchFitBonus = 5;
      pitchFitLabel = `+5% Spin Attack Fit (${balance.middleSpinners} spinners)`;
    } else if (balance.middleSpinners === 0) {
      pitchBowlMod = -0.03;
      pitchFitBonus = -3;
      pitchFitLabel = '-3% Missing Spinners on Spin Track';
    }
  } else if (pitchCondition === 'Pace & Bounce') {
    if (balance.powerplayBowlers >= 2) {
      pitchBowlMod = 0.04;
      pitchFitBonus = 4;
      pitchFitLabel = `+4% Pace Attack Fit (${balance.powerplayBowlers} pacers)`;
    }
  }

  // Tactical Mentality
  let mentalityBatMod = 0;
  let mentalityWicketMod = 0;
  if (mentality === 'Aggressive') {
    mentalityBatMod = 0.05;
    mentalityWicketMod = 1.1;
  } else if (mentality === 'Controlled') {
    mentalityBatMod = -0.02;
    mentalityWicketMod = -0.9;
  }

  const homeBoost = isHome ? 0.02 : 0;
  const effectiveBat =
    avgBat * (1 + balance.batSynergyBonus + homeBoost + pitchBatMod + mentalityBatMod);
  const effectiveBowl = avgBowl * (1 + balance.bowlSynergyBonus + homeBoost + pitchBowlMod);

  const captainId = team?.captain_player_id;
  const appointedCaptain =
    captainId === 'NONE'
      ? null
      : (captainId ? xi.find((p) => p.player_id === captainId) : null) ??
      pickDefaultCaptain(xi);
  const captainHasLeadership = appointedCaptain ? isPlayerLeader(appointedCaptain) : false;
  const captainPenaltyPct = getCaptainWinPenaltyPct(appointedCaptain);

  return {
    team,
    xi,
    balance,
    effList,
    batRating: Math.max(1, Math.min(100, Math.round(effectiveBat))),
    bowlRating: Math.max(1, Math.min(100, Math.round(effectiveBowl))),
    fieldRating: Math.max(1, Math.min(100, Math.round(avgField))),
    moraleAvg: Math.max(0, Math.min(100, Math.round(avgMorale))),
    formAvg: Number(Math.max(1, Math.min(10, avgForm)).toFixed(2)),
    pitchFitBonus,
    pitchFitLabel,
    mentality,
    mentalityWicketMod,
    captainHasLeadership,
    captainPenaltyPct,
    captainId: appointedCaptain?.player_id ?? null,
  };
}

function getBowlerPitchMultipliers(player, pitchCondition) {
  const bType = getBowlingType(player);
  const isFast = hasRoleTag(player, 'Fast Bowler');
  const isLeg = hasRoleTag(player, 'Leg Spinner');
  if (!bType) return { wicketMult: 0.75, econMult: 1.12 };

  if (pitchCondition === 'Spin Track') {
    if (bType === 'SPIN') {
      // Wrist/leg spin and finger/off spin both thrive on turning tracks
      return isLeg
        ? { wicketMult: 1.34, econMult: 0.85 }
        : { wicketMult: 1.3, econMult: 0.84 };
    }
    return hasRoleTag(player, 'Medium Pacer')
      ? { wicketMult: 0.88, econMult: 1.04 }
      : { wicketMult: 0.8, econMult: 1.09 };
  }

  if (pitchCondition === 'Pace & Bounce') {
    if (bType === 'PACE') {
      return isFast
        ? { wicketMult: 1.32, econMult: 0.86 }
        : { wicketMult: 1.24, econMult: 0.88 };
    }
    return { wicketMult: 0.78, econMult: 1.1 };
  }

  if (pitchCondition === 'Batting Paradise') {
    return (isFast && Number(player?.bowl || 0) >= 85) || isLeg
      ? { wicketMult: 0.94, econMult: 1.04 }
      : { wicketMult: 0.88, econMult: 1.1 };
  }

  // Balanced surface
  return { wicketMult: 1.0, econMult: 1.0 };
}

function computeBatterMatchStrength(entry, pitchCondition, bowlingProfile) {
  const p = entry.player;
  const effBat = entry.eff.bat;
  const form = Number(p.form ?? 7.0);
  const morale = Number(p.morale ?? 70);
  const agg = Number(entry.eff.aggression ?? 75);

  const formMult = Math.max(0.78, Math.min(1.22, 1 + (form - 7.0) * 0.065));
  const moraleMult = Math.max(0.82, Math.min(1.12, 1 + (morale - 65) * 0.003));
  const unhappinessMult = p.wantsToLeave && p.transferRequestRejected ? 0.72 : 1.0;

  let pitchMult = 1.0;
  if (pitchCondition === 'Batting Paradise') {
    pitchMult =
      agg >= 82 || hasRoleTag(p, 'Powerplay Attacker') || hasRoleTag(p, 'Finisher')
        ? 1.08
        : 1.04;
  } else if (pitchCondition === 'Spin Track') {
    const oppSpinners = bowlingProfile?.balance?.middleSpinners ?? 1;
    const isTechnical = hasRoleTag(p, 'Anchor') || Number(p.bat) >= 85;
    pitchMult = isTechnical ? 1.04 : oppSpinners >= 2 ? 0.91 : 0.96;
  } else if (pitchCondition === 'Pace & Bounce') {
    const oppPacers = bowlingProfile?.balance?.powerplayBowlers ?? 1;
    pitchMult = Number(p.bat) >= 85 ? 1.03 : oppPacers >= 2 ? 0.92 : 0.96;
  }

  const baseSkill = Math.pow(Math.max(25, effBat) / 74, 1.35);
  return Math.max(0.2, baseSkill * formMult * moraleMult * unhappinessMult * pitchMult);
}

function buildDynamicBatterScores({
  battingOrder,
  batterCount,
  wickets,
  batterPool,
  totalRuns,
  pitchCondition,
  bowlingProfile,
  rng,
}) {
  const slice = battingOrder.slice(0, batterCount);
  const strengths = slice.map((x) =>
    computeBatterMatchStrength(x, pitchCondition, bowlingProfile)
  );
  const shapeRoll = rng();
  const shape =
    shapeRoll < 0.38
      ? 'SINGLE_STAR'
      : shapeRoll < 0.63
        ? 'TWIN_FIFTY'
        : shapeRoll < 0.85
          ? 'BALANCED'
          : 'COLLAPSE_RECOVERY';

  const pickWeightedIndex = (candidates, scoreFn) => {
    if (candidates.length === 0) return 0;
    const weights = candidates.map((idx) => Math.max(0.05, scoreFn(slice[idx], idx)));
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    let roll = rng() * sum;
    for (let i = 0; i < candidates.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  };

  const heroIndexes = new Set();
  if (shape === 'SINGLE_STAR') {
    const topPool = slice
      .map((_, i) => i)
      .filter((i) => i <= Math.min(3, slice.length - 1));
    heroIndexes.add(pickWeightedIndex(topPool, (_, idx) => Math.pow(strengths[idx], 2.1)));
  } else if (shape === 'TWIN_FIFTY') {
    const topPool = slice
      .map((_, i) => i)
      .filter((i) => i <= Math.min(4, slice.length - 1));
    const h1 = pickWeightedIndex(topPool, (_, idx) => Math.pow(strengths[idx], 1.9));
    heroIndexes.add(h1);
    const remPool = topPool.filter((i) => i !== h1);
    if (remPool.length > 0) {
      heroIndexes.add(pickWeightedIndex(remPool, (_, idx) => Math.pow(strengths[idx], 1.8)));
    }
  } else if (shape === 'COLLAPSE_RECOVERY') {
    const midPool = slice
      .map((_, i) => i)
      .filter((i) => i >= Math.min(2, slice.length - 1) && i <= Math.min(6, slice.length - 1));
    heroIndexes.add(
      pickWeightedIndex(
        midPool.length > 0 ? midPool : slice.map((_, i) => i),
        (_, idx) => Math.pow(strengths[idx], 1.85)
      )
    );
  }

  // Track cheap dismissals (ducks and single digits) driven by batter form, morale, rating & pitch
  const lockedRuns = new Map();
  let remainingPool = batterPool;
  let activeWeights = new Array(slice.length).fill(0);

  for (let idx = 0; idx < slice.length; idx++) {
    const x = slice[idx];
    const isOut = idx < wickets;
    const isHero = heroIndexes.has(idx);
    const strength = strengths[idx];

    if (isOut && !isHero) {
      const form = Number(x.player.form ?? 7.0);
      const morale = Number(x.player.morale ?? 70);
      const formRisk = Math.max(0.55, Math.min(1.65, 1 + (7.0 - form) * 0.22));
      const moraleRisk = Math.max(0.65, Math.min(1.5, 1 + (65 - morale) * 0.01));
      const pitchHazard =
        pitchCondition === 'Batting Paradise'
          ? 0.72
          : pitchCondition === 'Pace & Bounce' && idx <= 2
            ? 1.2
            : pitchCondition === 'Spin Track' && idx >= 2 && idx <= 5
              ? 1.15
              : 1.0;
      const skillShield = Math.max(0.55, Math.min(1.45, 78 / Math.max(35, x.eff.bat)));
      const riskMult = formRisk * moraleRisk * pitchHazard * skillShield;

      const baseDuck = idx >= 7 ? 0.22 : shape === 'COLLAPSE_RECOVERY' && idx <= 2 ? 0.19 : 0.1;
      const baseCheap = idx >= 7 ? 0.3 : shape === 'COLLAPSE_RECOVERY' && idx <= 2 ? 0.3 : 0.18;
      const duckChance = Math.min(0.45, baseDuck * riskMult);
      const cheapOutChance = Math.min(0.45, baseCheap * riskMult);

      const roll = rng();
      if (roll < duckChance && slice.length - lockedRuns.size > 1) {
        lockedRuns.set(idx, 0);
        continue;
      }
      if (roll < duckChance + cheapOutChance && remainingPool > 35 && slice.length - lockedRuns.size > 1) {
        const lowR = 1 + Math.floor(rng() * 9);
        lockedRuns.set(idx, lowR);
        remainingPool = Math.max(10, remainingPool - lowR);
        continue;
      }
    }

    const orderFactor = Math.max(0.14, 1.35 - idx * 0.13);

    if (shape === 'SINGLE_STAR') {
      if (isHero) {
        const centuryBlitz = totalRuns >= 195 && strength >= 1.15 && rng() < 0.32;
        activeWeights[idx] =
          (centuryBlitz ? 3.3 + rng() * 1.0 : 2.25 + rng() * 0.95) *
          Math.max(0.85, Math.min(1.35, strength));
      } else {
        activeWeights[idx] = strength * orderFactor * (0.52 + rng() * 0.72);
      }
    } else if (shape === 'TWIN_FIFTY') {
      if (isHero) {
        activeWeights[idx] = (2.05 + rng() * 0.85) * Math.max(0.85, Math.min(1.3, strength));
      } else {
        activeWeights[idx] = strength * orderFactor * (0.48 + rng() * 0.7);
      }
    } else if (shape === 'COLLAPSE_RECOVERY') {
      if (isHero) {
        activeWeights[idx] = (2.4 + rng() * 1.0) * Math.max(0.85, Math.min(1.3, strength));
      } else if (idx <= 2) {
        activeWeights[idx] = strength * (0.28 + rng() * 0.38);
      } else {
        activeWeights[idx] = strength * (0.55 + rng() * 0.72);
      }
    } else {
      // BALANCED team effort driven cleanly by batter strength (bat + morale + form + pitch)
      activeWeights[idx] = strength * orderFactor * (0.7 + rng() * 0.6);
    }

    if (idx >= 7 && !isHero) {
      activeWeights[idx] *= 0.42;
    }
  }

  const totalW = activeWeights.reduce((s, w) => s + w, 0);
  const runsByIdx = new Array(slice.length).fill(0);

  if (totalW <= 0) {
    // Fallback if everyone happened to roll cheap out
    const anchorIdx = 0;
    lockedRuns.delete(anchorIdx);
    runsByIdx[anchorIdx] = batterPool;
  } else {
    let assigned = 0;
    for (let idx = 0; idx < slice.length; idx++) {
      if (lockedRuns.has(idx)) {
        runsByIdx[idx] = lockedRuns.get(idx);
        assigned += runsByIdx[idx];
      } else {
        const raw = Math.round((activeWeights[idx] / totalW) * remainingPool);
        runsByIdx[idx] = Math.max(idx >= wickets && raw === 0 ? 1 : 0, raw);
        assigned += runsByIdx[idx];
      }
    }

    // Reconcile rounding difference cleanly onto the highest-scoring batter
    const diff = batterPool - assigned;
    if (diff !== 0) {
      let topIdx = 0;
      for (let i = 1; i < runsByIdx.length; i++) {
        if (runsByIdx[i] > runsByIdx[topIdx]) topIdx = i;
      }
      runsByIdx[topIdx] = Math.max(0, runsByIdx[topIdx] + diff);
    }

    // Prevent extreme outliers (>56% of team batter pool in low-wicket chases) by spreading excess
    const maxSingleCap = Math.max(88, Math.round(batterPool * 0.56));
    let excess = 0;
    for (let i = 0; i < runsByIdx.length; i++) {
      if (runsByIdx[i] > maxSingleCap) {
        excess += runsByIdx[i] - maxSingleCap;
        runsByIdx[i] = maxSingleCap;
      }
    }
    if (excess > 0) {
      const recipients = runsByIdx
        .map((val, i) => ({ val, i }))
        .filter((x) => !lockedRuns.has(x.i) && x.val < maxSingleCap);
      let rPtr = 0;
      while (excess > 0 && recipients.length > 0) {
        const targetIdx = recipients[rPtr % recipients.length].i;
        if (runsByIdx[targetIdx] < maxSingleCap) {
          runsByIdx[targetIdx]++;
          excess--;
        }
        rPtr++;
        if (rPtr > 500) break;
      }
    }
  }

  const paceBoost = Math.max(-10, Math.min(22, (totalRuns - 175) * 0.28));

  return slice.map((x, idx) => {
    const r = runsByIdx[idx];
    const isOut = idx < wickets;

    if (r === 0) {
      return {
        player_id: x.player.player_id,
        name: x.player.name,
        runs: 0,
        balls: 1 + Math.floor(rng() * 3),
        fours: 0,
        sixes: 0,
        out: isOut,
        dismissal: isOut ? 'out' : 'not out',
      };
    }

    const cameoBoost = idx >= 4 && r >= 10 && r <= 40 ? 22 : 0;
    const milestoneBoost = r >= 80 ? 24 : r >= 60 ? 15 : 0;
    const rawSr =
      126 +
      (x.eff.aggression - 65) * 0.85 +
      paceBoost +
      cameoBoost +
      milestoneBoost +
      (rng() - 0.5) * 32;
    const sr = Math.max(88, Math.min(245, r >= 85 ? Math.max(145, rawSr) : rawSr));

    const minPossibleBalls = Math.max(1, Math.ceil(r / 6));
    const balls = Math.max(minPossibleBalls, Math.round((r / sr) * 100));

    const boundaryShare = Math.min(
      0.86,
      Math.max(0.32, 0.52 + (x.eff.aggression - 70) * 0.004 + (sr - 135) * 0.002)
    );
    const targetBoundaryRuns = Math.floor(r * boundaryShare);
    const sixBias = Math.min(0.6, Math.max(0.18, 0.3 + (x.eff.aggression - 70) * 0.005));
    let sixes = Math.min(
      Math.floor(r / 6),
      balls,
      Math.round((targetBoundaryRuns * sixBias) / 6)
    );
    let fours = Math.min(
      Math.floor((r - sixes * 6) / 4),
      Math.max(0, balls - sixes),
      Math.round((targetBoundaryRuns - sixes * 6) / 4)
    );

    if (sixes < 0) sixes = 0;
    if (fours < 0) fours = 0;

    return {
      player_id: x.player.player_id,
      name: x.player.name,
      runs: r,
      balls,
      fours,
      sixes,
      out: isOut,
      dismissal: isOut ? 'out' : 'not out',
    };
  });
}

function simulateInnings(
  battingProfile,
  bowlingProfile,
  targetRuns,
  pitchCondition,
  rng,
  silentLuckProbShift = 0
) {
  const batAdv = (battingProfile.batRating - bowlingProfile.bowlRating) * 0.65;
  const fieldClamp = (bowlingProfile.fieldRating - 80) * 0.2;
  const deathLeak = bowlingProfile.balance.deathBowlers === 0 ? 12 + rng() * 8 : 0;
  const collapseRisk =
    battingProfile.balance.anchors === 0 && rng() < 0.22 ? -(10 + rng() * 10) : 0;
  const pitchRunShift =
    pitchCondition === 'Batting Paradise'
      ? 12
      : pitchCondition === 'Spin Track'
        ? -4
        : pitchCondition === 'Pace & Bounce'
          ? -1
          : 2;

  // Leader = 0% penalty, Calm / Big Ego = mild ~5% hit, other non-Leader / unassigned = ~30% win hit
  const batPenPct = battingProfile.captainPenaltyPct ?? (battingProfile.captainHasLeadership === false ? 30 : 0);
  const bowlPenPct = bowlingProfile.captainPenaltyPct ?? (bowlingProfile.captainHasLeadership === false ? 30 : 0);
  const captainBatShift = -(batPenPct / 30) * 0.21;
  const captainBowlShift = (bowlPenPct / 30) * 0.21;

  // High-scoring modern T20 distribution:
  // ~65% in 180-220, ~10-12% 221+, very rare low scores (<155 ~7%, <130 ~2%)
  const edge =
    batAdv * 0.58 + -fieldClamp * 0.35 + deathLeak * 0.28 + collapseRisk * 0.25 + pitchRunShift * 0.45;
  const probShift =
    Math.max(-0.16, Math.min(0.16, edge * 0.0065)) +
    captainBatShift +
    captainBowlShift +
    silentLuckProbShift;
  const u = Math.max(0.001, Math.min(0.999, rng() - probShift));

  let expectedRuns;
  if (u < 0.13) {
    expectedRuns = 221 + Math.round(rng() * 35); // 221 - 256 (~13% raw -> ~10% after chases)
  } else if (u < 0.81) {
    expectedRuns = 180 + Math.round(rng() * 40); // 180 - 220 (~68% raw -> ~65% after chases)
  } else if (u < 0.945) {
    expectedRuns = 158 + Math.round(rng() * 21); // 158 - 179 (~13.5%)
  } else if (u < 0.985) {
    expectedRuns = 135 + Math.round(rng() * 22); // 135 - 157 (~4%)
  } else {
    expectedRuns = 102 + Math.round(rng() * 31); // 102 - 133 (~1.5%)
  }

  let runs = Math.max(100, Math.min(262, Math.round(expectedRuns)));

  const baseWickets =
    runs >= 220
      ? 2.0 + rng() * 2.8
      : runs >= 180
        ? 3.0 + rng() * 3.2
        : runs >= 155
          ? 4.2 + rng() * 3.4
          : runs >= 130
            ? 5.4 + rng() * 3.1
            : 6.4 + rng() * 2.6;

  // All-out (10 wickets) is strictly rare (~2-3% overall, concentrated in rare collapses)
  const allOutTriggered =
    (runs < 130 && rng() < 0.26) ||
    (runs < 155 && rng() < 0.1) ||
    (runs < 180 && rng() < 0.025) ||
    (runs >= 180 && rng() < 0.008);

  let wickets = allOutTriggered
    ? 10
    : Math.max(
      1,
      Math.min(9, Math.round(baseWickets + (battingProfile.mentalityWicketMod || 0)))
    );
  let overs = 20.0;

  if (wickets === 10) {
    const maxBalls = runs < 130 ? 108 : runs < 155 ? 117 : 119;
    const minBalls = runs < 130 ? 74 : 98;
    const balls = Math.floor(minBalls + rng() * Math.max(4, maxBalls - minBalls));
    overs = Math.floor(balls / 6) + (balls % 6) / 10;
  }

  if (targetRuns !== null) {
    if (runs > targetRuns) {
      const marginRuns = Math.min(6, 1 + Math.floor(rng() * 6));
      runs = Math.min(268, targetRuns + marginRuns);
      wickets = Math.max(rng() < 0.05 ? 0 : 1, Math.min(7, wickets - 1));
      const baseChaseBalls =
        targetRuns <= 135
          ? 76 + rng() * 22
          : targetRuns <= 165
            ? 96 + rng() * 18
            : 108 + rng() * 12;
      const chaseBalls = Math.max(70, Math.min(120, Math.round(baseChaseBalls)));
      overs =
        chaseBalls === 120
          ? 20.0
          : Math.floor(chaseBalls / 6) + (chaseBalls % 6) / 10;
    } else if (runs === targetRuns) {
      if (rng() < 0.52) {
        runs = targetRuns + 1;
        wickets = Math.min(8, wickets);
      } else {
        runs = targetRuns - 1;
      }
    }
  }

  // Respect the manager's XI order if available; sort AI/fallback cleanly
  const battingOrder = [...battingProfile.effList];
  const batterCount = Math.min(11, Math.max(2, wickets + 2));
  const extras = Math.floor(5 + rng() * 8);
  const batterPool = Math.max(40, runs - extras);

  const batters = buildDynamicBatterScores({
    battingOrder,
    batterCount,
    wickets,
    batterPool,
    totalRuns: runs,
    pitchCondition,
    bowlingProfile,
    rng,
  });

  const scoreBowlerForConditions = (entry) => {
    const pm = getBowlerPitchMultipliers(entry.player, pitchCondition);
    const form = Number(entry.player.form ?? 7.0);
    const morale = Number(entry.player.morale ?? 70);
    const formBoost = (form - 7.0) * 3.0;
    const moraleBoost = (morale - 65) * 0.14;
    const unhappinessPenalty =
      entry.player.wantsToLeave && entry.player.transferRequestRejected ? -18 : 0;
    return (entry.eff.bowl + formBoost + moraleBoost + unhappinessPenalty) * pm.wicketMult;
  };

  const eligibleBowlers = [...bowlingProfile.effList]
    .filter((x) => isBowlingOption(x.player))
    .sort((a, b) => scoreBowlerForConditions(b) - scoreBowlerForConditions(a));
  const fallbackPool = [...bowlingProfile.effList].sort(
    (a, b) => scoreBowlerForConditions(b) - scoreBowlerForConditions(a)
  );
  const bowlingPool = eligibleBowlers.length >= 5 ? eligibleBowlers : fallbackPool;

  const targetBowlerCount =
    eligibleBowlers.length >= 7 && rng() < 0.32
      ? 7
      : eligibleBowlers.length >= 6 && rng() < 0.76
        ? 6
        : Math.min(5, bowlingPool.length);

  const bowlingOrder = bowlingPool.slice(0, Math.max(1, targetBowlerCount));
  const totalWholeOvers = Math.min(20, Math.floor(overs) + (overs % 1 > 0 ? 1 : 0));

  // Distribute overs across 5-7 bowlers prioritizing higher match-day skill/form/morale/pitch fit
  const overAlloc = new Array(bowlingOrder.length).fill(1);
  let remainingOvers = Math.max(0, totalWholeOvers - bowlingOrder.length);
  let ptr = 0;
  let allocGuard = 0;
  while (remainingOvers > 0 && allocGuard < 100) {
    if (overAlloc[ptr] < 4) {
      overAlloc[ptr]++;
      remainingOvers--;
    }
    ptr = (ptr + 1) % bowlingOrder.length;
    allocGuard++;
  }

  // Compute per-bowler wicket-taking and economy multipliers from bowl skill, morale, form, pitch & overs
  const bowlerFactors = bowlingOrder.map((x, idx) => {
    const ov = Math.min(4, Math.max(1, overAlloc[idx]));
    const p = x.player;
    const pm = getBowlerPitchMultipliers(p, pitchCondition);
    const form = Number(p.form ?? 7.0);
    const morale = Number(p.morale ?? 70);
    const arch = String(p.archetype || '');
    const unhappiness = p.wantsToLeave && p.transferRequestRejected ? 0.65 : 1.0;

    const oversFactor = Math.pow(ov / 4, 1.15);
    const skillFactor = Math.pow(Math.max(30, x.eff.bowl) / 72, 1.75);
    const formFactor = Math.max(0.68, Math.min(1.28, 1 + (form - 7.0) * 0.085));
    const moraleFactor = Math.max(0.75, Math.min(1.15, 1 + (morale - 65) * 0.0045));
    const phaseBonus =
      hasRoleTag(p, 'Fast Bowler') || hasRoleTag(p, 'Leg Spinner') ? 1.07 : 1.0;

    const wicketWeight = Math.max(
      0.05,
      oversFactor *
      skillFactor *
      formFactor *
      moraleFactor *
      pm.wicketMult *
      phaseBonus *
      unhappiness *
      (0.75 + rng() * 0.5)
    );

    const econSkillMult = Math.max(0.78, Math.min(1.22, 1 - (x.eff.bowl - 76) * 0.0065));
    const econFormMult = Math.max(0.84, Math.min(1.16, 1 - (form - 7.0) * 0.03));
    const econMoraleMult = Math.max(0.88, Math.min(1.12, 1 - (morale - 65) * 0.002));
    const runShareWeight = Math.max(
      0.1,
      ov *
      econSkillMult *
      econFormMult *
      econMoraleMult *
      pm.econMult *
      (unhappiness < 1 ? 1.18 : 1.0) *
      (0.85 + rng() * 0.3)
    );

    return { ov, wicketWeight, runShareWeight };
  });

  // Allocate wickets via weighted draw (cap at 5 wickets per bowler; best performers on matching pitch strike most)
  const wicketsPerBowler = new Array(bowlingOrder.length).fill(0);
  let wRemain = wickets;
  let wGuard = 0;
  while (wRemain > 0 && wGuard < 60) {
    const eligibleIdx = [];
    let totalWicketWeight = 0;
    for (let i = 0; i < bowlingOrder.length; i++) {
      if (wicketsPerBowler[i] < 5) {
        eligibleIdx.push(i);
        totalWicketWeight += bowlerFactors[i].wicketWeight;
      }
    }
    if (eligibleIdx.length === 0 || totalWicketWeight <= 0) break;
    let roll = rng() * totalWicketWeight;
    let chosen = eligibleIdx[eligibleIdx.length - 1];
    for (const i of eligibleIdx) {
      roll -= bowlerFactors[i].wicketWeight;
      if (roll <= 0) {
        chosen = i;
        break;
      }
    }
    wicketsPerBowler[chosen]++;
    wRemain--;
    wGuard++;
  }

  // Slight correlation: wicket-taking spells tighten runs slightly, wicketless spells leak slightly
  const adjustedRunWeights = bowlerFactors.map((f, idx) => {
    const wk = wicketsPerBowler[idx];
    const wicketTightener = wk >= 3 ? 0.88 : wk >= 2 ? 0.94 : wk === 0 ? 1.06 : 1.0;
    return f.runShareWeight * wicketTightener;
  });
  const totalRunWeight = adjustedRunWeights.reduce((s, w) => s + w, 0) || 1;
  const bowlerTargetRuns = Math.max(
    bowlingOrder.length * 4,
    runs - Math.min(4, Math.floor(extras * 0.35))
  );

  const bowlers = bowlingOrder.map((x, idx) => {
    const ov = bowlerFactors[idx].ov;
    const wk = wicketsPerBowler[idx];
    const rawRuns = Math.round((adjustedRunWeights[idx] / totalRunWeight) * bowlerTargetRuns);
    const conceded = Math.max(ov * 3, rawRuns);
    return {
      player_id: x.player.player_id,
      name: x.player.name,
      overs: ov,
      runs: conceded,
      wickets: wk,
      economy: Number((conceded / Math.max(1, ov)).toFixed(2)),
    };
  });

  // Reconcile bowler conceded runs sum cleanly to bowlerTargetRuns
  const bowlerRunSum = bowlers.reduce((s, b) => s + b.runs, 0);
  const bDiff = bowlerTargetRuns - bowlerRunSum;
  if (bDiff !== 0 && bowlers.length > 0) {
    let adjustIdx = 0;
    for (let i = 1; i < bowlers.length; i++) {
      if (bowlers[i].runs > bowlers[adjustIdx].runs) adjustIdx = i;
    }
    bowlers[adjustIdx].runs = Math.max(
      bowlers[adjustIdx].overs * 3,
      bowlers[adjustIdx].runs + bDiff
    );
    bowlers[adjustIdx].economy = Number(
      (bowlers[adjustIdx].runs / Math.max(1, bowlers[adjustIdx].overs)).toFixed(2)
    );
  }

  const topBatters = [...batters].sort((a, b) => b.runs - a.runs).slice(0, 3);
  const topBowlers = [...bowlers]
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 3);

  const oversDecimalForNRR =
    wickets === 10 ? 20.0 : Math.floor(overs) + ((overs * 10) % 10) / 6;

  return {
    summary: {
      team_name: battingProfile.team.team_name,
      short_code: battingProfile.team.short_code,
      runs,
      wickets,
      overs: oversDecimalForNRR,
      overs_display: overs.toFixed(1),
      top_batters: topBatters,
      top_bowlers: topBowlers,
      all_batters: batters,
      all_bowlers: bowlers,
    },
    allBatters: batters,
    allBowlers: bowlers,
  };
}

export function simulateT20Match({
  fixture,
  homeTeam,
  awayTeam,
  homeSquad,
  awaySquad,
  homeCoaches,
  awayCoaches,
  userClubName = '',
  userOrderedXI = null,
  userMentality = 'Balanced',
  pitchCondition = null,
  rng = Math.random,
}) {
  const pitch = pitchCondition || getPitchForMatch(homeTeam, fixture.match_id);

  const homeXI =
    userOrderedXI && homeTeam.team_name === userClubName
      ? userOrderedXI
      : selectMatchXI(homeSquad);
  const awayXI =
    userOrderedXI && awayTeam.team_name === userClubName
      ? userOrderedXI
      : selectMatchXI(awaySquad);

  const homeMentality =
    homeTeam.team_name === userClubName ? userMentality : 'Balanced';
  const awayMentality =
    awayTeam.team_name === userClubName ? userMentality : 'Balanced';

  const homeProfile = computeTeamMatchProfile(
    homeTeam,
    homeXI,
    homeCoaches,
    true,
    pitch,
    homeMentality,
    homeSquad,
    rng
  );
  const awayProfile = computeTeamMatchProfile(
    awayTeam,
    awayXI,
    awayCoaches,
    false,
    pitch,
    awayMentality,
    awaySquad,
    rng
  );

  const homeBatsFirst = rng() < 0.5;
  const firstBat = homeBatsFirst ? homeProfile : awayProfile;
  const firstBowl = homeBatsFirst ? awayProfile : homeProfile;

  // Silent 8% "on any given day" T20 luck swing (never exposed in UI)
  let firstBatLuckShift = 0;
  let secondBatLuckShift = 0;
  if (rng() < 0.08) {
    const firstIsUnderdog =
      firstBat.batRating + firstBat.bowlRating < firstBowl.batRating + firstBowl.bowlRating;
    const swingFavorFirst = firstIsUnderdog ? rng() < 0.72 : rng() < 0.28;
    if (swingFavorFirst) {
      firstBatLuckShift = 0.34;
      secondBatLuckShift = -0.32;
    } else {
      firstBatLuckShift = -0.32;
      secondBatLuckShift = 0.34;
    }
  }

  const inn1 = simulateInnings(firstBat, firstBowl, null, pitch, rng, firstBatLuckShift);
  const inn2 = simulateInnings(
    firstBowl,
    firstBat,
    inn1.summary.runs,
    pitch,
    rng,
    secondBatLuckShift
  );

  const homeSummary = homeBatsFirst ? inn1.summary : inn2.summary;
  const awaySummary = homeBatsFirst ? inn2.summary : inn1.summary;

  const winnerTeam = homeSummary.runs > awaySummary.runs ? homeTeam : awayTeam;

  let resultText = '';
  if (winnerTeam.team_name === firstBat.team.team_name) {
    const margin = inn1.summary.runs - inn2.summary.runs;
    resultText = `${winnerTeam.team_name} won by ${margin} runs`;
  } else {
    const wMargin = Math.max(1, 10 - inn2.summary.wickets);
    resultText = `${winnerTeam.team_name} won by ${wMargin} wickets`;
  }

  const winningBatters =
    winnerTeam.team_name === firstBat.team.team_name
      ? inn1.allBatters
      : inn2.allBatters;
  const winningBowlers =
    winnerTeam.team_name === firstBat.team.team_name
      ? inn2.allBowlers
      : inn1.allBowlers;

  const scoreByPlayer = new Map();
  for (const b of winningBatters) {
    scoreByPlayer.set(b.player_id, {
      id: b.player_id,
      name: b.name,
      pts: b.runs * 1.1,
      text: `${b.runs}(${b.balls})`,
    });
  }
  for (const bw of winningBowlers) {
    const prev = scoreByPlayer.get(bw.player_id);
    const bPts = bw.wickets * 24 - bw.economy * 1.5;
    const bText = `${bw.wickets}/${bw.runs}`;
    if (prev) {
      prev.pts += bPts;
      prev.text = `${prev.text} & ${bText}`;
    } else {
      scoreByPlayer.set(bw.player_id, {
        id: bw.player_id,
        name: bw.name,
        pts: bPts,
        text: bText,
      });
    }
  }

  const mom = [...scoreByPlayer.values()].sort((a, b) => b.pts - a.pts)[0] ?? {
    id: winnerTeam.team_id,
    name: winningBatters[0]?.name ?? winnerTeam.short_code,
    text: 'Match-winning display',
  };

  const whySummary = [
    `Pitch Condition: ${pitch} — venue conditions influenced pace, spin, and boundary scoring.`,
    `Effective Match Ratings: ${homeTeam.short_code} BAT ${homeProfile.batRating} / BOWL ${homeProfile.bowlRating} vs ${awayTeam.short_code} BAT ${awayProfile.batRating} / BOWL ${awayProfile.bowlRating}.`,
    `Dressing Room Factor: ${homeTeam.short_code} Morale ${homeProfile.moraleAvg}% (Form ${homeProfile.formAvg}) vs ${awayTeam.short_code} Morale ${awayProfile.moraleAvg}% (Form ${awayProfile.formAvg}).`,
  ];

  const scorecard = {
    match_id: fixture.match_id,
    venue: homeTeam.home_ground,
    stage: fixture.stage,
    pitch,
    innings1: inn1.summary,
    innings2: inn2.summary,
    result_text: resultText,
    mom_player_id: mom.id,
    mom_name: mom.name,
    mom_summary: mom.text,
    why_summary: whySummary,
    home_comparison: {
      team_name: homeTeam.team_name,
      bat_rating: homeProfile.batRating,
      bowl_rating: homeProfile.bowlRating,
      morale_avg: homeProfile.moraleAvg,
      balance_score: homeProfile.balance.balanceScore,
      balance_notes: [
        ...homeProfile.balance.strengths,
        ...homeProfile.balance.warnings,
      ],
    },
    away_comparison: {
      team_name: awayTeam.team_name,
      bat_rating: awayProfile.batRating,
      bowl_rating: awayProfile.bowlRating,
      morale_avg: awayProfile.moraleAvg,
      balance_score: awayProfile.balance.balanceScore,
      balance_notes: [
        ...awayProfile.balance.strengths,
        ...awayProfile.balance.warnings,
      ],
    },
  };

  const batterMap = new Map(
    [...inn1.allBatters, ...inn2.allBatters].map((b) => [b.player_id, b])
  );
  const bowlerMap = new Map(
    [...inn1.allBowlers, ...inn2.allBowlers].map((b) => [b.player_id, b])
  );

  const playerUpdates = [];
  const dramaTriggers = [];
  const allMatchPlayers = [...homeXI, ...awayXI];

  for (const p of allMatchPlayers) {
    const won = p.club === winnerTeam.team_name;
    const batPerf = batterMap.get(p.player_id);
    const bowlPerf = bowlerMap.get(p.player_id);

    let perfBoost = 0;
    if (batPerf && batPerf.runs >= 45) perfBoost += 0.45;
    else if (batPerf && batPerf.runs < 12) perfBoost -= 0.25;
    if (bowlPerf && bowlPerf.wickets >= 2) perfBoost += 0.45;
    else if (bowlPerf && bowlPerf.wickets === 0 && bowlPerf.economy >= 10) perfBoost -= 0.2;

    const nextForm = Number(
      Math.max(3.5, Math.min(9.9, p.form + (won ? 0.18 : -0.15) + perfBoost * 0.5)).toFixed(2)
    );
    const formDelta = Number((nextForm - p.form).toFixed(2));
    let nextMorale;
    if (won) {
      if (p.wantsToLeave) {
        // Players demanding an exit do not reset to happy on team wins
        nextMorale = p.morale;
      } else if (p.morale < 81) {
        // Winning resets morale into the 81-86% band rather than slowly creeping +3/+5 every match
        const perfBonus = perfBoost > 0.2 ? 2 : perfBoost > 0 ? 1 : 0;
        const winFloor = 81 + Math.min(5, Math.floor(rng() * 4) + perfBonus);
        nextMorale = winFloor;
      } else {
        // Already 81%+: settle in the 80s instead of climbing relentlessly toward 100%
        nextMorale = p.morale;
      }
    } else {
      const lossDelta = -4 + Math.round(perfBoost * 3);
      nextMorale = Math.max(0, Math.min(100, p.morale + lossDelta));
    }
    const fanDelta = (won ? 2 : -2) + (p.player_id === mom.id ? 5 : Math.round(perfBoost * 3));

    const actualMoraleDelta = nextMorale - p.morale;
    const nextFan = Math.max(0, Math.min(100, p.fan_likeness + fanDelta));

    const medicalLvl =
      p.club === homeTeam.team_name
        ? homeTeam.medical_facility_lvl
        : awayTeam.medical_facility_lvl;
    const injChance =
      0.025 * (p.hidden_note === 'Injury Prone' ? 1.5 : 1.0) * (1 - (medicalLvl - 3) * 0.08);
    let nextInjStatus = p.injury_status;
    let nextInjMatches = p.injuredMatchesLeft;
    let newInjury = false;
    if (rng() < Math.max(0.01, injChance)) {
      const weeks = 2 + Math.floor(rng() * 3);
      nextInjMatches = weeks;
      nextInjStatus = `Injured (${weeks} matches)`;
      newInjury = true;
    }

    const wantsToLeave = p.wantsToLeave || (nextMorale < 25 && nextFan < 25);
    if (wantsToLeave && !p.wantsToLeave) {
      dramaTriggers.push({
        player_id: p.player_id,
        name: p.name,
        club: p.club,
        morale: nextMorale,
        fan_likeness: nextFan,
      });
    }

    // Game-time-driven mid-season progression across ALL 10 clubs (benched players stall)
    let ovrDelta = 0;
    const isYouthGrower =
      Number(p.age) <= 24 &&
      p.potential !== null &&
      p.potential !== undefined &&
      Number(p.overall) < Number(p.potential);
    const primeCeiling = Math.min(94, Math.max(Number(p.potential ?? 0), Number(p.overall) + 3));
    const isPrimeGrower =
      Number(p.age) >= 25 && Number(p.age) <= 30 && Number(p.overall) < primeCeiling;

    if (isYouthGrower) {
      const gap = Number(p.potential) - Number(p.overall);
      const isMom = p.player_id === mom.id;
      const batGood = batPerf && batPerf.runs >= 25;
      const batGreat = batPerf && batPerf.runs >= 48;
      const bowlGood = bowlPerf && bowlPerf.wickets >= 1 && bowlPerf.economy <= 8.0;
      const bowlGreat = bowlPerf && bowlPerf.wickets >= 3;
      const solidAppearance =
        Boolean(batGood || bowlGood || isMom || (won && nextForm >= 7.6));

      if (solidAppearance) {
        const potRate =
          (Number(p.potential) >= 88
            ? 0.28
            : Number(p.potential) >= 84
              ? 0.2
              : 0.12) +
          (p.hidden_note === 'Wonderkid' ? 0.08 : 0) +
          (nextForm >= 7.8 ? 0.06 : 0) +
          (batGreat || bowlGreat ? 0.26 : batGood || bowlGood ? 0.12 : 0) +
          (isMom ? 0.35 : 0);

        if (rng() < Math.min(0.88, potRate)) {
          ovrDelta =
            isMom && gap >= 2 && Number(p.potential) >= 86 && rng() < 0.35 ? 2 : 1;
          ovrDelta = Math.min(gap, ovrDelta);
        }
      }
    } else if (isPrimeGrower) {
      const isMom = p.player_id === mom.id;
      const batStar = batPerf && batPerf.runs >= 58;
      const bowlStar = bowlPerf && bowlPerf.wickets >= 3 && bowlPerf.economy <= 7.8;
      if ((isMom || batStar || bowlStar) && nextForm >= 8.0) {
        const rate = 0.14 + (isMom ? 0.16 : 0) + (nextForm >= 8.6 ? 0.1 : 0);
        if (rng() < rate) {
          ovrDelta = 1;
        }
      }
    }

    const nextOverall = Math.min(99, p.overall + ovrDelta);
    let nextBat = p.bat;
    let nextBowl = p.bowl;
    const nextField = Math.min(99, p.field + (ovrDelta > 0 ? Math.max(1, Math.round(ovrDelta * 0.6)) : 0));
    if (ovrDelta > 0) {
      if (p.role === 'Batsman' || p.role === 'Wicketkeeper') {
        nextBat = Math.min(99, p.bat + ovrDelta);
      } else if (p.role === 'Bowler') {
        nextBowl = Math.min(99, p.bowl + ovrDelta);
      } else {
        nextBat = Math.min(99, p.bat + ovrDelta);
        nextBowl = Math.min(99, p.bowl + ovrDelta);
      }
    }

    playerUpdates.push({
      player_id: p.player_id,
      name: p.name,
      club: p.club,
      form: nextForm,
      formDelta,
      morale: nextMorale,
      moraleDelta: actualMoraleDelta,
      fan_likeness: nextFan,
      injury_status: nextInjStatus,
      injured_matches_left: nextInjMatches,
      newInjury,
      wants_to_leave: wantsToLeave ? 1 : 0,
      ovrDelta,
      oldOverall: p.overall,
      nextOverall,
      nextBat,
      nextBowl,
      nextField,
    });
  }

  const xiIds = new Set(allMatchPlayers.map((p) => p.player_id));
  const recoveryUpdates = [];
  for (const p of [...homeSquad, ...awaySquad]) {
    if (!xiIds.has(p.player_id) && p.injuredMatchesLeft > 0) {
      const rem = p.injuredMatchesLeft - 1;
      recoveryUpdates.push({
        player_id: p.player_id,
        injured_matches_left: rem,
        injury_status: rem === 0 ? 'Fit' : `Injured (${rem} matches)`,
      });
    }
  }

  return {
    homeScoreDisplay: `${homeSummary.runs}/${homeSummary.wickets} (${homeSummary.overs_display})`,
    awayScoreDisplay: `${awaySummary.runs}/${awaySummary.wickets} (${awaySummary.overs_display})`,
    homeSummary,
    awaySummary,
    winner: winnerTeam.team_name,
    loser: winnerTeam.team_name === homeTeam.team_name ? awayTeam.team_name : homeTeam.team_name,
    homeCaptainId: homeProfile.captainId,
    awayCaptainId: awayProfile.captainId,
    scorecard,
    playerUpdates,
    recoveryUpdates,
    dramaTriggers,
  };
}
