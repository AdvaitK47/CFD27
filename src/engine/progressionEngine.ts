import type {
  CappedPromotionEntry,
  Coach,
  Player,
  RetiredRegenEntry,
  SeasonPlayerStat,
  Team,
} from '../types/game';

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
 * Evaluates a player's just-completed season statistical output (-1.2 poor to +1.5 elite).
 * Returns null if the player did not play enough matches for stat-based evaluation.
 */
export function evaluateLastSeasonPerformance(
  player: Player,
  stat?: SeasonPlayerStat
): number | null {
  if (!stat || stat.matches < 3) return null;

  let batScore: number | null = null;
  if (
    (player.role === 'Batsman' || player.role === 'Wicketkeeper' || player.role === 'All-Rounder') &&
    stat.innings_bat >= 3
  ) {
    const avg = stat.runs / Math.max(1, stat.innings_bat);
    const sr = stat.balls_faced > 0 ? (stat.runs / stat.balls_faced) * 100 : 120;
    if (stat.runs >= 475 || (stat.innings_bat >= 6 && avg >= 38 && sr >= 136)) {
      batScore = 1.25;
    } else if (stat.runs >= 320 || (stat.innings_bat >= 5 && avg >= 28 && sr >= 124)) {
      batScore = 0.7;
    } else if (stat.innings_bat >= 5 && (avg < 16 || (avg < 21 && sr < 112))) {
      batScore = avg < 12 ? -1.05 : -0.7;
    } else {
      batScore = 0.05;
    }
  }

  let bowlScore: number | null = null;
  if (
    (player.role === 'Bowler' || player.role === 'All-Rounder') &&
    stat.overs_bowled >= 6
  ) {
    const econ = stat.runs_conceded / Math.max(1, stat.overs_bowled);
    const wktRate = stat.wickets / Math.max(1, stat.matches);
    if (stat.wickets >= 17 || (stat.matches >= 6 && wktRate >= 1.3 && econ <= 7.8)) {
      bowlScore = 1.25;
    } else if (stat.wickets >= 12 || (stat.matches >= 6 && (wktRate >= 0.9 || econ <= 7.6))) {
      bowlScore = 0.7;
    } else if (stat.matches >= 6 && (econ >= 10.2 || (stat.wickets <= 3 && econ >= 9.0))) {
      bowlScore = econ >= 11.0 ? -1.05 : -0.7;
    } else {
      bowlScore = 0.05;
    }
  }

  let combined = 0;
  if (batScore !== null && bowlScore !== null) {
    combined = (batScore + bowlScore) * 0.62;
  } else if (batScore !== null) {
    combined = batScore;
  } else if (bowlScore !== null) {
    combined = bowlScore;
  } else {
    return null;
  }

  if (player.form >= 8.0) combined += 0.25;
  else if (player.form <= 5.8) combined -= 0.3;

  return Number(Math.max(-1.3, Math.min(1.5, combined)).toFixed(2));
}

/**
 * Computes one season of player aging, youth growth, and performance-based OVR changes:
 * - Young players (17-24) grow massively toward potential when playing well (+1 to +5 OVR).
 * - Prime players (25-31) grow (+1 to +2 OVR) from strong seasons and drop (-1 to -2) after bad seasons.
 * - Older players (32+) can earn a small +1 performance boost/offset at most, while facing age decay.
 * - Poor stats, poor form (< 6.0), and low morale trigger -1 to -3 OVR regression.
 */
export function progressPlayerOneSeason(
  player: Player,
  team: Team | undefined,
  teamCoaches: Coach[],
  rng: () => number = Math.random,
  academyNetCount = 0,
  matchesPlayed = 6,
  seasonStat?: SeasonPlayerStat
): Player {
  const nextAge = player.age + 1;
  let growthDelta = 0;

  const trainingLvl = team?.training_facility_lvl ?? 3;
  const coachQuality = getAverageCoachQuality(teamCoaches, player.role);
  const netSparringBonus = academyNetCount >= 2 ? 0.35 : academyNetCount === 1 ? 0.15 : 0;

  const perfScore = evaluateLastSeasonPerformance(player, seasonStat);
  const playedWell = (perfScore !== null && perfScore >= 0.55) || (perfScore === null && player.form >= 7.8 && matchesPlayed >= 5);
  const playedElite = (perfScore !== null && perfScore >= 1.05) || (perfScore === null && player.form >= 8.4 && matchesPlayed >= 6);
  const playedBadly = (perfScore !== null && perfScore <= -0.55) || (player.form < 5.9 && matchesPlayed >= 4);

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
    const perfBoost = playedElite ? 1.5 : playedWell ? 0.85 : playedBadly ? -1.1 : 0;
    const rawGrowth =
      1.6 + facilityBoost + coachBoost + wonderkidBoost + netSparringBonus + perfBoost + rng() * 1.1;
    const matchCap = matchesPlayed < 4 ? 1 : playedElite ? 5 : 4;
    growthDelta = playedBadly
      ? Math.max(0, Math.min(1, Math.round(rawGrowth)))
      : Math.min(gap, Math.max(1, Math.min(matchCap, Math.round(rawGrowth))));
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
    const perfBoost = playedElite ? 1.2 : playedWell ? 0.65 : playedBadly ? -0.9 : 0;
    const rawGrowth =
      1.0 + facilityBoost + coachBoost + netSparringBonus + perfBoost + rng() * 0.9;
    const matchCap = matchesPlayed < 4 ? 1 : playedElite ? 3 : 2;
    growthDelta = playedBadly
      ? Math.max(0, Math.min(1, Math.round(rawGrowth)))
      : Math.min(gap, Math.max(1, Math.min(matchCap, Math.round(rawGrowth))));
  } else if (hasMatchExposure && player.age >= 25 && player.age <= 31) {
    // Prime-age players grow ONLY when they deliver genuinely strong or elite seasons
    const ceiling = Math.max(Number(player.potential ?? player.overall + 3), player.overall + 2, 93);
    const gap = Math.max(0, Math.min(ceiling, 95) - player.overall);
    if (gap > 0) {
      if (playedElite) {
        growthDelta = Math.min(gap, rng() < 0.55 && player.overall < 90 ? 2 : 1);
      } else if (playedWell && rng() < 0.85) {
        growthDelta = 1;
      }
    }
  } else if (hasMatchExposure && player.age >= 32 && player.age <= 36) {
    // Older players (32+) rarely gain +1 only on an elite season; primarily their performance shields them from decay
    if (playedElite && player.overall < 93 && rng() < 0.35) {
      growthDelta = 1;
    }
  }

  // 1. Rapid Age-Based Decline at 32+ (performing well shields them; otherwise they fall rapidly)
  let ageDecline = 0;
  if (player.age >= 32) {
    const isSlowDecay =
      player.hidden_note === 'Legend' ||
      player.hidden_note === 'Fitness Freak' ||
      player.aging_decay_multiplier <= 0.5;

    if (playedElite) {
      // Performing at an elite level holds off age decline almost completely
      ageDecline = player.age >= 37 && !isSlowDecay ? 1 : 0;
    } else if (playedWell) {
      // Strong season softens decline significantly
      if (isSlowDecay) {
        ageDecline = player.age >= 37 ? 1 : 0;
      } else {
        ageDecline = player.age >= 36 ? 2 : player.age >= 34 ? 1 : 0;
      }
    } else {
      // Non-performing veterans decline rapidly with age
      const baseDrop =
        player.age >= 36
          ? 3.8 + (player.age - 36) * 0.45 + rng() * 1.2 // 4-5 OVR
          : player.age >= 34
          ? 2.9 + rng() * 1.1 // 3-4 OVR
          : player.age === 33
          ? 2.1 + rng() * 0.9 // 2-3 OVR
          : 1.3 + rng() * 0.8; // 1-2 OVR at 32

      if (isSlowDecay) {
        const legendFactor = player.hidden_note === 'Legend' ? 0.58 : 0.65;
        ageDecline = Math.max(1, Math.min(4, Math.round(baseDrop * legendFactor)));
      } else {
        const mult = Math.max(1.0, Number(player.aging_decay_multiplier || 1.0));
        ageDecline = Math.max(1, Math.min(5, Math.round(baseDrop * mult)));
      }
    }
  }

  // 2. Poor / Mediocre Season Performance & Poor Form Decline (-1 to -3 OVR)
  let formDecline = 0;
  const isResilientYouth =
    player.age <= 22 ||
    player.hidden_note === 'Wonderkid' ||
    (player.potential !== null && player.potential >= 86 && player.age <= 24);
  const subParSeason =
    playedBadly ||
    player.form < 6.5 ||
    (perfScore !== null && perfScore <= -0.25) ||
    (matchesPlayed <= 1 && player.age >= 25 && !playedWell);

  if (subParSeason) {
    const perfDropSeverity = perfScore !== null && perfScore < 0 ? Math.abs(perfScore) : 0;
    const slumpSeverity = Math.max(0, 6.5 - player.form) + perfDropSeverity;
    const formProb = playedBadly
      ? isResilientYouth
        ? 0.55
        : 1.0
      : isResilientYouth
      ? Math.min(0.45, 0.15 + slumpSeverity * 0.2)
      : Math.min(0.9, 0.48 + slumpSeverity * 0.25 + (player.age >= 28 ? 0.12 : 0));

    if (rng() < formProb) {
      const severeSlump =
        !isResilientYouth &&
        (playedBadly &&
          ((perfScore !== null && perfScore <= -0.85) || player.form < 5.5 || player.age >= 29));
      const extremeSlump =
        !isResilientYouth &&
        player.age >= 28 &&
        ((perfScore !== null && perfScore <= -1.0) || player.form < 5.0);
      formDecline = extremeSlump && rng() < 0.6 ? 3 : severeSlump ? 2 : 1;
    }
  }

  // 3. Low Morale Decline (-1 to -2 OVR when unhappy with game time / benching / team morale)
  let moraleDecline = 0;
  const moraleLow =
    player.morale < 45 ||
    (player.wantsToLeave && player.transferRequestRejected) ||
    (matchesPlayed === 0 && player.age >= 24 && player.morale < 56);
  if (moraleLow) {
    const severity = Math.max(0, 48 - player.morale) / 48;
    const moraleProb =
      (isResilientYouth ? 0.55 : 1.0) *
      Math.min(
        0.95,
        0.42 + severity * 0.45 + (player.wantsToLeave && player.transferRequestRejected ? 0.2 : 0)
      );
    if (rng() < moraleProb) {
      const severeUnhappy =
        !isResilientYouth && (player.morale < 25 || player.transferRequestRejected) && rng() < 0.45;
      moraleDecline = severeUnhappy ? 2 : 1;
    }
  }

  // Stack growth and declines with realistic cap allowing rapid veteran drops
  const maxSingleDrop =
    player.age >= 36 ? 6 : player.age >= 34 || player.aging_decay_multiplier >= 1.25 ? 5 : 4;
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
  matchesPlayedById?: Map<string, number>,
  statsById?: Map<string, SeasonPlayerStat>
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
    const stat = statsById?.get(p.player_id);
    const matchesPlayed = stat
      ? stat.matches
      : matchesPlayedById
      ? matchesPlayedById.get(p.player_id) ?? 0
      : 6;
    return progressPlayerOneSeason(
      p,
      teamByName.get(p.club),
      coachesByTeam.get(p.club) ?? [],
      rng,
      academyNetCountsByClub?.get(p.club) ?? 0,
      matchesPlayed,
      stat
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

const INDIAN_FIRST_BY_LETTER: Record<string, string[]> = {
  A: ['Aarav', 'Aditya', 'Arjun', 'Anshul', 'Ayush'],
  B: ['Bhavesh', 'Bikram', 'Brijesh'],
  C: ['Chirag', 'Chaitanya', 'Chetan'],
  D: ['Devansh', 'Darshan', 'Dhruv'],
  E: ['Eshan', 'Ekansh', 'Eklavya'],
  F: ['Faizan', 'Farhan', 'Feroz'],
  G: ['Gaurav', 'Gautam', 'Girish'],
  H: ['Harsh', 'Hardik', 'Hrithik'],
  I: ['Ishaan', 'Indrajit', 'Imran'],
  J: ['Jatin', 'Jayesh', 'Jitesh'],
  K: ['Kabir', 'Karthik', 'Kunal', 'Krish'],
  L: ['Lakshya', 'Lalit', 'Lokesh'],
  M: ['Manav', 'Mihir', 'Mayank', 'Madhav'],
  N: ['Nikhil', 'Naman', 'Nitin', 'Neeraj'],
  O: ['Omkar', 'Ojas', 'Onkar'],
  P: ['Pranav', 'Parth', 'Prashant', 'Piyush'],
  Q: ['Qasim', 'Qadir'],
  R: ['Raghav', 'Reyansh', 'Rohan', 'Ritik'],
  S: ['Shaurya', 'Siddharth', 'Shubham', 'Samar'],
  T: ['Tanmay', 'Tarun', 'Tejas', 'Tushar'],
  U: ['Uday', 'Utkarsh', 'Ujjwal'],
  V: ['Varun', 'Vedant', 'Vivaan', 'Vikram'],
  W: ['Waseem', 'Wazir'],
  X: ['Xavier', 'Xander'],
  Y: ['Yash', 'Yuvraj', 'Yogesh'],
  Z: ['Zaid', 'Zeeshan', 'Zahir'],
};

const INDIAN_LAST_BY_LETTER: Record<string, string[]> = {
  A: ['Agarwal', 'Ahuja', 'Arora', 'Anand'],
  B: ['Bhatia', 'Bansal', 'Bhattacharya', 'Bisht'],
  C: ['Chauhan', 'Choudhary', 'Chatterjee', 'Chopra'],
  D: ['Deshmukh', 'Dubey', 'Dwivedi', 'Desai'],
  E: ['Ekbote', 'Easwaran'],
  F: ['Farooqui', 'Fernandes'],
  G: ['Gill', 'Goyal', 'Gupta', 'Garg'],
  H: ['Hegde', 'Hooda', 'Hussain'],
  I: ['Iyer', 'Iyengar', 'Iqbal'],
  J: ['Joshi', 'Jaiswal', 'Jadhav', 'Jain'],
  K: ['Kulkarni', 'Khanna', 'Kashyap', 'Kapoor'],
  L: ['Lohia', 'Lakra', 'Lamba'],
  M: ['Malhotra', 'Mehta', 'Mishra', 'Mahajan'],
  N: ['Nair', 'Naidu', 'Narang', 'Negi'],
  O: ['Oberoi', 'Ojha'],
  P: ['Patel', 'Pandey', 'Pawar', 'Prasad'],
  Q: ['Qureshi', 'Qazi'],
  R: ['Rathore', 'Rao', 'Rawat', 'Raina'],
  S: ['Sharma', 'Singh', 'Saxena', 'Sethi', 'Sen'],
  T: ['Tiwari', 'Thakur', 'Tripathi', 'Tandon'],
  U: ['Upadhyay', 'Uppal'],
  V: ['Verma', 'Vashisht', 'Vyas', 'Virk'],
  W: ['Wadhwa', 'Walia', 'Wagle'],
  X: ['Xavier', 'Xalxo'],
  Y: ['Yadav', 'Yagnik'],
  Z: ['Zaveri', 'Zaidi'],
};

const OVERSEAS_FIRST_BY_LETTER: Record<string, string[]> = {
  A: ['Alex', 'Adam', 'Aaron', 'Aiden'],
  B: ['Ben', 'Blake', 'Brandon', 'Callum'],
  C: ['Callum', 'Cameron', 'Connor', 'Chris'],
  D: ['Daniel', 'Dylan', 'David', 'Devon'],
  E: ['Ethan', 'Evan', 'Eli'],
  F: ['Finn', 'Felix', 'Fraser'],
  G: ['George', 'Gareth', 'Grant'],
  H: ['Harry', 'Henry', 'Hayden'],
  I: ['Ian', 'Isaac', 'Ivan'],
  J: ['Jack', 'Jake', 'Josh', 'James'],
  K: ['Kane', 'Kyle', 'Kieran'],
  L: ['Liam', 'Lucas', 'Luke', 'Logan'],
  M: ['Matt', 'Marcus', 'Mason', 'Mitchell'],
  N: ['Nathan', 'Noah', 'Nick'],
  O: ['Oliver', 'Owen', 'Oscar'],
  P: ['Peter', 'Paul', 'Patrick', 'Philip'],
  Q: ['Quentin', 'Quinn'],
  R: ['Ryan', 'Riley', 'Reece', 'Ross'],
  S: ['Sam', 'Scott', 'Sean', 'Shane'],
  T: ['Tom', 'Tyler', 'Travis', 'Tim'],
  U: ['Ulrich', 'Umar'],
  V: ['Victor', 'Vance', 'Vincent'],
  W: ['Will', 'Wyatt', 'Wesley'],
  X: ['Xavier', 'Xander'],
  Y: ['Yusuf', 'Yannick'],
  Z: ['Zac', 'Zander', 'Zane'],
};

const OVERSEAS_LAST_BY_LETTER: Record<string, string[]> = {
  A: ['Abbott', 'Adams', 'Anderson', 'Allen'],
  B: ['Brooks', 'Baker', 'Bennett', 'Baird'],
  C: ['Carter', 'Clark', 'Cooper', 'Collins'],
  D: ['Davies', 'Dawson', 'Dunn', 'Douglas'],
  E: ['Evans', 'Edwards', 'Ellis'],
  F: ['Fisher', 'Foster', 'Fleming'],
  G: ['Green', 'Grant', 'Gibson', 'Graham'],
  H: ['Harris', 'Hayes', 'Henderson', 'Hunter'],
  I: ['Ingram', 'Irving'],
  J: ['Jackson', 'James', 'Jenkins', 'Jones'],
  K: ['Kelly', 'King', 'Knight', 'Kerr'],
  L: ['Lewis', 'Lawson', 'Lambert', 'Lloyd'],
  M: ['Miller', 'Morgan', 'Mitchell', 'Marshall'],
  N: ['Nelson', 'Newton', 'Nichols'],
  O: ['OConnor', 'Oliver', 'Owen'],
  P: ['Parker', 'Phillips', 'Price', 'Perry'],
  Q: ['Quinn', 'Quinton'],
  R: ['Robinson', 'Reid', 'Reynolds', 'Ross'],
  S: ['Smith', 'Scott', 'Stewart', 'Stevens'],
  T: ['Taylor', 'Thomas', 'Thompson', 'Turner'],
  U: ['Underwood', 'Upton'],
  V: ['Vaughan', 'Vance', 'Vernon'],
  W: ['Walker', 'Watson', 'White', 'Wilson'],
  X: ['Xavier', 'Xenos'],
  Y: ['Young', 'Yates'],
  Z: ['Zampa', 'Zimmer'],
};

function normalizeInitial(ch: string | undefined): string {
  const c = String(ch || 'A').toUpperCase();
  return /^[A-Z]$/.test(c) ? c : 'A';
}

/**
 * Generates an 18-20 year old regen for a retiring player:
 * - Same first-name & last-name initials as the retired player
 * - Mirrors primary role, sub-role, archetype, nationality & overseas status
 * - Mirrors peak potential tier so stars regenerate into future top prospects
 */
export function generateRegenForRetiredPlayer(
  retired: Player,
  nextSeason: number,
  existingNames: Set<string>,
  rng: () => number = Math.random
): { player: Player; summary: RetiredRegenEntry } {
  const parts = String(retired.name || 'A Player').trim().split(/\s+/);
  const firstInitial = normalizeInitial(parts[0]?.[0]);
  const lastInitial = normalizeInitial(parts[parts.length - 1]?.[0] ?? firstInitial);

  const firstPool = retired.is_overseas
    ? OVERSEAS_FIRST_BY_LETTER[firstInitial] ?? ['Alex']
    : INDIAN_FIRST_BY_LETTER[firstInitial] ?? ['Aarav'];
  const lastPool = retired.is_overseas
    ? OVERSEAS_LAST_BY_LETTER[lastInitial] ?? ['Anderson']
    : INDIAN_LAST_BY_LETTER[lastInitial] ?? ['Agarwal'];

  let regenName = `${firstPool[0]} ${lastPool[0]}`;
  for (let attempt = 0; attempt < 12; attempt++) {
    const f = firstPool[Math.floor(rng() * firstPool.length)];
    const l = lastPool[Math.floor(rng() * lastPool.length)];
    const candidate = `${f} ${l}`;
    if (!existingNames.has(candidate.toLowerCase())) {
      regenName = candidate;
      break;
    }
    regenName = candidate;
  }
  existingNames.add(regenName.toLowerCase());

  const age = 18 + Math.floor(rng() * 3); // 18-20
  const peakTier = Math.max(
    Number(retired.overall || 72),
    Number(retired.potential ?? retired.overall ?? 75),
    retired.hidden_note === 'Legend' ? 89 : 76
  );
  const startOvr = 77 + Math.floor(rng() * 4); // Strictly 77–80 OVR
  const potential = clamp(
    Math.max(startOvr + 6, Math.round(peakTier + (rng() * 3 - 1))),
    startOvr + 6,
    95
  );

  let bat = startOvr;
  let bowl = 25;
  if (retired.role === 'Batsman' || retired.role === 'Wicketkeeper') {
    bat = clamp(startOvr + Math.floor(rng() * 4), 76, 83);
    bowl = retired.role === 'Wicketkeeper' ? 12 + Math.floor(rng() * 10) : 18 + Math.floor(rng() * 18);
  } else if (retired.role === 'Bowler') {
    bat = 18 + Math.floor(rng() * 20);
    bowl = clamp(startOvr + Math.floor(rng() * 4), 76, 83);
  } else {
    bat = clamp(startOvr - 2 + Math.floor(rng() * 5), 74, 82);
    bowl = clamp(startOvr - 2 + Math.floor(rng() * 5), 74, 82);
  }
  const field = clamp(startOvr - 2 + Math.floor(rng() * 7), 72, 85);
  const aggression = clamp(Number(retired.aggression || 75) + Math.floor(rng() * 11 - 5), 55, 95);
  const rawJersey = 1 + Math.floor(rng() * 98);

  const regenPlayer: Player = {
    player_id: `REGEN-S${nextSeason}-${retired.player_id}`,
    name: regenName,
    role: retired.role,
    sub_role: retired.sub_role,
    archetype:
      retired.role === 'Wicketkeeper' && !String(retired.archetype || '').includes('Wicketkeeper')
        ? ['Wicketkeeper', ...String(retired.archetype || '').split(',').map((s) => s.trim()).filter(Boolean)].join(', ')
        : retired.archetype,
    nationality: retired.nationality,
    is_overseas: retired.is_overseas,
    age,
    club: 'Auction Pool',
    overall: startOvr,
    bat,
    bowl,
    field,
    aggression,
    potential,
    attribute: retired.attribute === 'Legend' ? 'Ambitious' : retired.attribute || 'Ambitious',
    special_attribute: retired.special_attribute || 'Next-Gen Prodigy',
    morale_status: 'High',
    morale: 78,
    form: 7.4,
    fan_likeness: Math.min(72, Math.max(50, Math.round(startOvr * 0.8))),
    current_salary_cr: 0,
    base_price_cr: startOvr >= 80 ? 1.0 : 0.75,
    contract_years: 0,
    injury_status: 'Fit',
    hidden_note: potential >= 87 ? 'Wonderkid' : '-',
    aging_decay_multiplier: 0.9,
    wantsToLeave: false,
    transferRequestRejected: false,
    isTransferListed: false,
    isScouted: false,
    inPlayingXI: false,
    xiOrder: 99,
    jersey_number: rawJersey === 69 ? 70 : rawJersey,
    injuredMatchesLeft: 0,
    recently_acquired: false,
    acquired_season: 0,
    is_retired: false,
    retired_season: 0,
    scouted_prospect: false,
    is_capped: false,
  };

  return {
    player: regenPlayer,
    summary: {
      player_id: regenPlayer.player_id,
      name: regenName,
      role: retired.role,
      archetype: retired.archetype,
      age,
      overall: startOvr,
      potential,
      replacesName: retired.name,
    },
  };
}

/**
 * End-of-season Uncapped -> Capped promotion:
 * - Any uncapped player who reaches 80+ OVR (or is overseas) is ALWAYS capped for their country.
 * - Additionally promotes 15%-25% of standout 75-79 OVR domestic performers (international call-ups).
 */
export function selectUncappedPromotions(
  players: Player[],
  seasonStats: SeasonPlayerStat[],
  finishedSeason: number,
  rng: () => number = Math.random
): CappedPromotionEntry[] {
  const statsByPlayer = new Map<string, SeasonPlayerStat>();
  for (const s of seasonStats) {
    if (s.season_number === finishedSeason) {
      statsByPlayer.set(s.player_id, s);
    }
  }

  const allUncapped = players.filter((p) => !p.is_retired && !p.is_capped);
  if (allUncapped.length === 0) return [];

  const mandatory80Plus = allUncapped.filter(
    (p) => Number(p.overall) >= 80 || p.is_overseas
  );
  const mandatoryIds = new Set(mandatory80Plus.map((p) => p.player_id));

  const eligible = allUncapped
    .filter((p) => !mandatoryIds.has(p.player_id) && !p.is_overseas)
    .map((p) => {
      const st = statsByPlayer.get(p.player_id);
      const runs = st?.runs ?? 0;
      const wickets = st?.wickets ?? 0;
      const matches = st?.matches ?? 0;
      const qualified =
        Number(p.overall) >= 78 ||
        (Number(p.overall) >= 75 && (runs >= 220 || wickets >= 11 || matches >= 9));
      const score =
        Number(p.overall) * 2.1 +
        runs / 25 +
        wickets * 1.6 +
        (Number(p.age) <= 25 ? 6 : 0) +
        rng() * 6;
      return { player: p, qualified, score };
    })
    .filter((x) => x.qualified)
    .sort((a, b) => b.score - a.score);

  const callUps =
    eligible.length > 0
      ? eligible.slice(
          0,
          Math.max(1, Math.min(eligible.length, Math.round(eligible.length * (0.16 + rng() * 0.08))))
        ).map(({ player }) => player)
      : [];

  return [...mandatory80Plus, ...callUps].map((player) => ({
    player_id: player.player_id,
    name: player.name,
    club: player.club,
    overall: player.overall,
  }));
}
