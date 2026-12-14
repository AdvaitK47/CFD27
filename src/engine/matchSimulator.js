// @ts-nocheck
import { pickBestPlayingXI, sortPlayingXIByBattingOrder } from './battingOrder.js';
import { isPlayerLeader, pickDefaultCaptain } from './captainEngine';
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
        (captainId ? squad.find((p) => p.player_id === captainId) : null) ??
        pickDefaultCaptain(xi);
  const captainHasLeadership = appointedCaptain ? isPlayerLeader(appointedCaptain) : false;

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
  };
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
  const fieldClamp = (bowlingProfile.fieldRating - 75) * 0.22;
  const deathLeak = bowlingProfile.balance.deathBowlers === 0 ? 12 + rng() * 8 : 0;
  const collapseRisk =
    battingProfile.balance.anchors === 0 && rng() < 0.28 ? -(10 + rng() * 12) : 0;
  const pitchRunShift =
    pitchCondition === 'Batting Paradise'
      ? 10
      : pitchCondition === 'Spin Track'
        ? -7
        : pitchCondition === 'Pace & Bounce'
          ? -3
          : 0;

  // Non-Leader captain hurts tactical field placement, bowling changes & composure (~30% win hit)
  const captainBatShift = battingProfile.captainHasLeadership === false ? -0.21 : 0;
  const captainBowlShift = bowlingProfile.captainHasLeadership === false ? 0.21 : 0;

  // Compute aggregate strength & condition shift mapped onto authentic T20 score bands:
  // 220-260 (~5%), 190-219 (~30%), 170-189 (~25%), 140-169 (~20%), 110-139 (~15%), 70-109 (~5%)
  const edge =
    batAdv * 0.6 + -fieldClamp * 0.45 + deathLeak * 0.3 + collapseRisk * 0.3 + pitchRunShift * 0.55;
  const probShift =
    Math.max(-0.22, Math.min(0.22, edge * 0.008)) +
    captainBatShift +
    captainBowlShift +
    silentLuckProbShift;
  const u = Math.max(0.001, Math.min(0.999, rng() - probShift));

  let expectedRuns;
  if (u < 0.05) {
    expectedRuns = 220 + Math.round(rng() * 40); // 220 - 260 (5%)
  } else if (u < 0.35) {
    expectedRuns = 190 + Math.round(rng() * 29); // 190 - 219 (30%)
  } else if (u < 0.60) {
    expectedRuns = 170 + Math.round(rng() * 19); // 170 - 189 (25%)
  } else if (u < 0.80) {
    expectedRuns = 140 + Math.round(Math.pow(rng(), 1.35) * 29); // 140 - 169 (20%)
  } else if (u < 0.95) {
    expectedRuns = 110 + Math.round(rng() * 29); // 110 - 139 (15%)
  } else if (u < 0.992) {
    expectedRuns = 91 + Math.round(rng() * 18); // 91 - 109 (~3%)
  } else {
    expectedRuns = 70 + Math.round(rng() * 20); // 70 - 90 (~2%)
  }

  let runs = Math.max(70, Math.min(260, Math.round(expectedRuns)));

  const baseWickets =
    runs >= 220
      ? 2.8 + rng() * 2.5
      : runs >= 190
        ? 4.0 + rng() * 2.8
        : runs >= 170
          ? 4.8 + rng() * 3.0
          : runs >= 140
            ? 5.8 + rng() * 3.2
            : runs >= 110
              ? 7.2 + rng() * 2.8
              : 8.6 + rng() * 1.4;

  let wickets = Math.max(
    2,
    Math.min(10, Math.round(baseWickets + (battingProfile.mentalityWicketMod || 0)))
  );
  let overs = 20.0;

  if (wickets === 10) {
    const maxBalls = runs < 110 ? 105 : runs < 140 ? 117 : 119;
    const minBalls = runs < 110 ? 68 : 96;
    const balls = Math.floor(minBalls + rng() * Math.max(4, maxBalls - minBalls));
    overs = Math.floor(balls / 6) + (balls % 6) / 10;
  }

  if (targetRuns !== null) {
    if (runs > targetRuns) {
      const marginRuns = Math.min(6, 1 + Math.floor(rng() * 6));
      runs = Math.min(266, targetRuns + marginRuns);
      wickets = Math.max(1, Math.min(8, wickets - 1));
      const baseChaseBalls =
        targetRuns <= 115 ? 72 + rng() * 24 : targetRuns <= 150 ? 94 + rng() * 20 : 108 + rng() * 12;
      const chaseBalls = Math.max(66, Math.min(120, Math.round(baseChaseBalls)));
      overs =
        chaseBalls === 120
          ? 20.0
          : Math.floor(chaseBalls / 6) + (chaseBalls % 6) / 10;
    } else if (runs === targetRuns) {
      if (rng() < 0.52) {
        runs = targetRuns + 1;
        wickets = Math.min(9, wickets);
      } else {
        runs = targetRuns - 1;
      }
    }
  }

  // Respect the manager's XI order if available; sort AI/fallback cleanly
  const battingOrder = [...battingProfile.effList];
  const batterCount = Math.min(11, Math.max(7, wickets + 2));
  const batterWeights = battingOrder.slice(0, batterCount).map((x, idx) => {
    const orderFactor = Math.max(0.12, 1.4 - idx * 0.14);
    return Math.max(0.08, (x.eff.bat / 80) * orderFactor * (0.55 + rng() * 0.9));
  });
  const totalW = batterWeights.reduce((s, w) => s + w, 0) || 1;

  const extras = Math.floor(6 + rng() * 8);
  const batterPool = Math.max(40, runs - extras);
  const batters = battingOrder.slice(0, batterCount).map((x, idx) => {
    const r = Math.max(1, Math.round((batterWeights[idx] / totalW) * batterPool));
    const sr = 115 + (x.eff.aggression - 65) * 0.9 + (rng() - 0.5) * 35;
    const balls = Math.max(2, Math.round((r / Math.max(95, sr)) * 100));
    const sixes = Math.min(
      Math.floor(r / 6),
      Math.round((r * (x.eff.aggression / 100)) / 18)
    );
    const fours = Math.min(
      Math.floor((r - sixes * 6) / 4),
      Math.round((r - sixes * 6) / 9)
    );
    const isOut = idx < wickets;
    return {
      player_id: x.player.player_id,
      name: x.player.name,
      runs: r,
      balls,
      fours: Math.max(0, fours),
      sixes: Math.max(0, sixes),
      out: isOut,
      dismissal: isOut ? 'out' : 'not out',
    };
  });

  const eligibleBowlers = [...bowlingProfile.effList]
    .filter((x) => isBowlingOption(x.player))
    .sort((a, b) => b.eff.bowl - a.eff.bowl);
  const fallbackPool = [...bowlingProfile.effList].sort((a, b) => b.eff.bowl - a.eff.bowl);
  const bowlingPool = eligibleBowlers.length >= 5 ? eligibleBowlers : fallbackPool;

  const targetBowlerCount =
    eligibleBowlers.length >= 7 && rng() < 0.35
      ? 7
      : eligibleBowlers.length >= 6 && rng() < 0.78
        ? 6
        : Math.min(5, bowlingPool.length);

  const bowlingOrder = bowlingPool.slice(0, Math.max(1, targetBowlerCount));
  const totalWholeOvers = Math.min(20, Math.floor(overs) + (overs % 1 > 0 ? 1 : 0));

  // Distribute overs cleanly across 5-7 bowlers (max 4 overs each, summing to totalWholeOvers)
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

  const bowlers = bowlingOrder.map((x, idx) => {
    const ov = overAlloc[idx];
    const ovShare = ov / Math.max(1, totalWholeOvers);
    const conceded = Math.max(4, Math.round(runs * ovShare * (0.78 + rng() * 0.44)));
    return {
      player_id: x.player.player_id,
      name: x.player.name,
      overs: Math.min(4, Math.max(1, ov)),
      runs: conceded,
      wickets: 0,
      economy: 0,
    };
  });

  let wRemain = wickets;
  let guard = 0;
  while (wRemain > 0 && guard < 40) {
    const idx = Math.floor(rng() * bowlers.length);
    if (bowlers[idx].wickets < 4) {
      bowlers[idx].wickets++;
      wRemain--;
    }
    guard++;
  }
  for (const b of bowlers) {
    b.economy = Number((b.runs / Math.max(1, b.overs)).toFixed(2));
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
    const moraleDelta = (won ? 3 : -4) + Math.round(perfBoost * 4);
    const fanDelta = (won ? 2 : -2) + (p.player_id === mom.id ? 5 : Math.round(perfBoost * 3));

    const nextMorale = Math.max(0, Math.min(100, p.morale + moraleDelta));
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

    // Game-time-driven mid-season youth progression (only XI starters qualify; benched youth stall)
    let ovrDelta = 0;
    if (
      Number(p.age) <= 24 &&
      p.potential !== null &&
      p.potential !== undefined &&
      Number(p.overall) < Number(p.potential)
    ) {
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
    scorecard,
    playerUpdates,
    recoveryUpdates,
    dramaTriggers,
  };
}
