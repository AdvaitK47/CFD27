import type { Coach, Player, Team } from '../types/game';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getAverageCoachQuality(teamCoaches: Coach[], role: Player['role']): number {
  const head = teamCoaches.find((c) => c.role === 'Head Coach');
  const roleMap: Record<Player['role'], Coach['role'][]> = {
    Batsman: ['Batting Coach'],
    Wicketkeeper: ['Batting Coach', 'Fielding Coach'],
    Bowler: ['Bowling Coach'],
    'All-Rounder': ['Batting Coach', 'Bowling Coach'],
  };
  const relevant = teamCoaches.filter((c) => roleMap[role].includes(c.role));
  const pool = [...(head ? [head] : []), ...relevant];
  if (pool.length === 0) return 3.0;
  return pool.reduce((sum, c) => sum + c.quality_num, 0) / pool.length;
}

export function getRetirementProbability(player: Player): number {
  if (player.age > 40) return 1.0;
  if (player.age < 35) return 0;

  const baseByAge: Record<number, number> = {
    35: 0.08,
    36: 0.14,
    37: 0.22,
    38: 0.32,
    39: 0.45,
    40: 0.62,
  };
  let prob = baseByAge[player.age] ?? 0.62;

  if (player.overall >= 86) {
    prob -= 0.25;
  } else if (player.overall >= 80) {
    prob -= 0.10;
  } else if (player.overall >= 74) {
    prob += 0.15;
  } else {
    prob += 0.30;
  }

  if (player.form < 6.0) {
    prob += 0.12;
  }

  if (player.hidden_note === 'Legend' && player.overall >= 82) {
    prob -= 0.08;
  }

  const floor =
    player.overall >= 86
      ? player.age >= 39
        ? 0.15
        : 0.04
      : 0.02;

  return Math.max(floor, Math.min(0.95, Number(prob.toFixed(3))));
}

export function evaluatePlayerRetirement(
  player: Player,
  rng: () => number = Math.random
): boolean {
  if (player.age > 40) return true;
  if (player.age < 35) return false;
  return rng() < getRetirementProbability(player);
}

/**
 * Computes one season of player aging, youth growth, and end-of-season OVR decline
 * driven by Age (32+/33+), Poor Form, and Low Morale.
 * - Young players aged 17-24 grow toward potential ONLY when given match appearances.
 * - Age-based decline (32+, steeper at 33+/35+) scales with aging_decay_multiplier and softens in elite form.
 * - Poor season form (< 6.0) triggers -1 to -2 OVR regression (youths are slightly more resilient).
 * - Low morale (< 42 or unhappy transfer state) triggers -1 to -2 OVR regression.
 * - Combined single-season decline is capped cleanly (-3 to -4 max) with a 45 OVR floor.
 */
export function progressPlayerOneSeason(
  player: Player,
  team: Team | undefined,
  teamCoaches: Coach[],
  rng: () => number = Math.random,
  academyNetCount = 0,
  matchesPlayed = 6
): Player {
  const nextAge = player.age + 1;
  let growthDelta = 0;

  const trainingLvl = team?.training_facility_lvl ?? 3;
  const coachQuality = getAverageCoachQuality(teamCoaches, player.role);
  const netSparringBonus = academyNetCount >= 2 ? 0.35 : academyNetCount === 1 ? 0.15 : 0;

  // Game-time requirement: youth players benched for 0 appearances stall with 0 OVR growth
  const hasMatchExposure = matchesPlayed > 0;

  if (
    hasMatchExposure &&
    player.age <= 21 &&
    player.potential !== null &&
    player.overall < player.potential
  ) {
    const gap = player.potential - player.overall;
    const facilityBoost = (trainingLvl - 1) * 0.4; // 0 to +1.6
    const coachBoost = (coachQuality - 2.5) * 0.45; // -0.67 to +1.12
    const wonderkidBoost = player.hidden_note === 'Wonderkid' ? 0.9 : 0;
    const rawGrowth =
      1.5 + facilityBoost + coachBoost + wonderkidBoost + netSparringBonus + rng() * 1.0;
    const matchCap = matchesPlayed < 5 ? 1 : 4;
    growthDelta = Math.min(gap, Math.max(1, Math.min(matchCap, Math.round(rawGrowth))));
  } else if (
    hasMatchExposure &&
    player.age >= 22 &&
    player.age <= 24 &&
    player.potential !== null &&
    player.overall < player.potential
  ) {
    const gap = player.potential - player.overall;
    const facilityBoost = (trainingLvl - 1) * 0.28;
    const coachBoost = (coachQuality - 2.5) * 0.3;
    const rawGrowth = 0.9 + facilityBoost + coachBoost + netSparringBonus + rng() * 0.8;
    const matchCap = matchesPlayed < 5 ? 1 : 2;
    growthDelta = Math.min(gap, Math.max(1, Math.min(matchCap, Math.round(rawGrowth))));
  } else if (
    hasMatchExposure &&
    player.age === 25 &&
    player.potential !== null &&
    player.overall < player.potential
  ) {
    const lateBloomerBonus = player.hidden_note === 'Late Bloomer' ? 0.35 : 0;
    const chance = 0.25 + trainingLvl * 0.06 + lateBloomerBonus;
    if (rng() < chance) {
      growthDelta = 1;
    }
  }

  // 1. Age-Based Decline (progressively steeper at 33+, softened by elite form >= 8.2)
  let ageDecline = 0;
  if (player.age >= 32) {
    const eliteFormSoftener = player.form >= 8.2 ? 0.65 : player.form >= 7.7 ? 0.3 : 0;
    const ageRamp =
      player.age >= 36
        ? 2.4 + (player.age - 35) * 0.35 + rng() * 0.9
        : player.age >= 34
        ? 1.9 + rng() * 0.85
        : player.age === 33
        ? 1.25 + rng() * 0.8
        : 0.55 + rng() * 0.7;

    const scaledAge = Math.max(0, ageRamp * player.aging_decay_multiplier - eliteFormSoftener);

    if (player.hidden_note === 'Legend' || player.aging_decay_multiplier <= 0.35) {
      // Legends decline slowly (0–1 OVR, or rare 0–2 past 36 without elite form)
      ageDecline = Math.min(player.age >= 36 ? 2 : 1, Math.round(scaledAge));
    } else if (player.hidden_note === 'Fitness Freak' || player.aging_decay_multiplier <= 0.5) {
      ageDecline = Math.min(2, Math.round(scaledAge));
    } else {
      const minDrop = player.age >= 33 && player.form < 8.2 ? 1 : 0;
      ageDecline = Math.min(3, Math.max(minDrop, Math.round(scaledAge)));
    }
  }

  // 2. Poor Form Decline (-1 to -2 OVR; youth/high-potential players are more resilient)
  let formDecline = 0;
  const isResilientYouth =
    player.age <= 23 ||
    player.hidden_note === 'Wonderkid' ||
    (player.potential !== null && player.potential >= 86 && player.age <= 24);
  if (player.form < 6.0) {
    const slumpSeverity = 6.0 - player.form; // e.g., 0.1 to 2.5
    const formProb = isResilientYouth
      ? Math.min(0.65, 0.2 + slumpSeverity * 0.28)
      : Math.min(0.95, 0.42 + slumpSeverity * 0.35 + (player.age >= 31 ? 0.12 : 0));
    if (rng() < formProb) {
      const severeSlump = player.form < 5.2 && !isResilientYouth && rng() < 0.45;
      formDecline = severeSlump ? 2 : 1;
    }
  }

  // 3. Low Morale Decline (-1 to -2 OVR when unhappy with game time / benching / team morale)
  let moraleDecline = 0;
  const moraleLow =
    player.morale < 42 ||
    (player.wantsToLeave && player.transferRequestRejected) ||
    (matchesPlayed === 0 && player.age >= 24 && player.morale < 52);
  if (moraleLow) {
    const severity = Math.max(0, 45 - player.morale) / 45;
    const moraleProb =
      (isResilientYouth ? 0.6 : 1.0) *
      Math.min(
        0.95,
        0.38 + severity * 0.45 + (player.wantsToLeave && player.transferRequestRejected ? 0.2 : 0)
      );
    if (rng() < moraleProb) {
      const severeUnhappy =
        !isResilientYouth && (player.morale < 25 || player.transferRequestRejected) && rng() < 0.45;
      moraleDecline = severeUnhappy ? 2 : 1;
    }
  }

  // Stack growth and declines with sensible single-season cap
  const maxSingleDrop =
    player.age >= 35 || player.aging_decay_multiplier >= 1.25 ? 4 : 3;
  const totalDecline = Math.min(maxSingleDrop, ageDecline + formDecline + moraleDecline);
  const ovrDelta = growthDelta - totalDecline;

  const nextOverall = clamp(player.overall + ovrDelta, 45, 99);

  // Adjust primary attributes proportionally to overall delta
  let batDelta = 0;
  let bowlDelta = 0;
  let fieldDelta = Math.round(ovrDelta * 0.6);

  if (player.role === 'Batsman' || player.role === 'Wicketkeeper') {
    batDelta = ovrDelta;
  } else if (player.role === 'Bowler') {
    bowlDelta = ovrDelta;
  } else {
    batDelta = ovrDelta;
    bowlDelta = ovrDelta;
  }

  // Injury risk for aging Injury Prone players (mitigated by Medical Facility)
  let nextInjury = player.injury_status;
  if (player.age >= 32 && (player.hidden_note === 'Injury Prone' || player.aging_decay_multiplier >= 1.3)) {
    const medicalLvl = team?.medical_facility_lvl ?? 3;
    const injuryProb = Math.max(0.08, 0.32 - medicalLvl * 0.04);
    if (rng() < injuryProb) {
      nextInjury = 'Injured (2 wks)';
    }
  }

  return {
    ...player,
    age: nextAge,
    overall: nextOverall,
    bat: clamp(player.bat + batDelta, 10, 99),
    bowl: clamp(player.bowl + bowlDelta, 10, 99),
    field: clamp(player.field + fieldDelta, 20, 99),
    injury_status: nextInjury,
  };
}

export function applySeasonProgression(
  players: Player[],
  teams: Team[],
  coaches: Coach[],
  rng: () => number = Math.random,
  academyNetCountsByClub?: Map<string, number>,
  matchesPlayedById?: Map<string, number>
): Player[] {
  const teamByName = new Map(teams.map((t) => [t.team_name, t]));
  const coachesByTeam = new Map<string, Coach[]>();
  for (const c of coaches) {
    const arr = coachesByTeam.get(c.team) ?? [];
    arr.push(c);
    coachesByTeam.set(c.team, arr);
  }

  return players.map((p) => {
    if (p.club === 'Auction Pool') {
      if (p.age >= 32) {
        return progressPlayerOneSeason(
          { ...p, form: 7.0, morale: 70 },
          undefined,
          [],
          rng,
          0,
          0
        );
      }
      return { ...p, age: p.age + 1 };
    }
    const matchesPlayed = matchesPlayedById ? (matchesPlayedById.get(p.player_id) ?? 0) : 6;
    return progressPlayerOneSeason(
      p,
      teamByName.get(p.club),
      coachesByTeam.get(p.club) ?? [],
      rng,
      academyNetCountsByClub?.get(p.club) ?? 0,
      matchesPlayed
    );
  });
}

/**
 * Generates a subtle, non-spoiler scout/assistant observation without exposing raw hidden_note.
 * Availability/depth scales with analytics_facility_lvl and Chief Scout quality.
 */
export function getScoutObservation(
  player: Player,
  analyticsLevel: number,
  chiefScoutQuality: number
): string | null {
  if (analyticsLevel < 2 && chiefScoutQuality < 3) {
    return null;
  }

  switch (player.hidden_note) {
    case 'Legend':
      return 'Backroom Note: Elite conditioning and timeless temperament suggest sustained peak longevity.';
    case 'Fitness Freak':
      return 'Medical Note: Exceptional VO2 max and recovery metrics indicate unusually slow physical decline.';
    case 'Injury Prone':
      return 'Medical Note: Recurrent workload flags on joints; monitor overs and back-to-back fixtures carefully.';
    case 'Wonderkid':
      return 'Scout Report: Rapid skill absorption in nets — ceiling appears higher than peers in this age group.';
    case 'Late Bloomer':
      return 'Scout Report: Biomechanics maturing steadily; could hit peak output closer to late 20s.';
    default:
      if (player.age <= 23 && player.potential !== null && player.potential >= 84) {
        return 'Scout Report: High-upside domestic prospect with clear top-tier projection.';
      }
      return null;
  }
}
