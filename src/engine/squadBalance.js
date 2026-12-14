// @ts-nocheck

const SPIN_KEYWORDS = [
  'spin',
  'leg',
  'off-spin',
  'off spin',
  'left-arm spin',
  'wrist',
  'mystery',
  'chinaman',
  'googly',
  'ortho',
  'carrom',
  'flight',
  'turn',
];

/**
 * Returns true if a player is a viable T20 bowling option
 * (pure Bowler, All-Rounder, or bowl >= 55).
 */
export function isBowlingOption(player) {
  if (!player) return false;
  if (player.role === 'Bowler' || player.role === 'All-Rounder') return true;
  return Number(player.bowl || 0) >= 55;
}

/**
 * Classifies a bowling option as 'SPIN' or 'PACE', or null if not a bowling option.
 */
export function getBowlingType(player) {
  if (!isBowlingOption(player)) return null;
  const hay = `${player.sub_role || ''} ${player.archetype || ''} ${
    player.special_attribute || ''
  }`.toLowerCase();

  for (const kw of SPIN_KEYWORDS) {
    if (hay.includes(kw)) return 'SPIN';
  }
  return 'PACE';
}

/**
 * Evaluates a Playing XI's Squad Balance, Pace/Spin mix, and Archetype Synergy.
 */
export function evaluateSquadBalance(playingXI) {
  let anchors = 0;
  let powerplayAttackers = 0;
  let powerHitters = 0;
  let radicals = 0;
  let pureBowlers = 0;
  let bowlingOptions = 0;
  let pacers = 0;
  let spinners = 0;
  let powerplayBowlers = 0;
  let middleSpinners = 0;
  let deathBowlers = 0;

  for (const p of playingXI) {
    const arch = String(p.archetype || '').trim();

    switch (arch) {
      case 'Anchor':
        anchors++;
        break;
      case 'Powerplay Attacker':
        powerplayAttackers++;
        break;
      case 'Power Hitter / Finisher':
        powerHitters++;
        break;
      case 'Radical 360':
        radicals++;
        break;
      case 'Powerplay Bowler':
        powerplayBowlers++;
        break;
      case 'Middle-Overs Spinner':
        middleSpinners++;
        break;
      case 'Death Bowler':
        deathBowlers++;
        break;
      case 'All-Phase Pace':
        powerplayBowlers++;
        deathBowlers++;
        break;
      case 'Pace All-Rounder':
        powerplayBowlers++;
        if (Number(p.bowl || 0) >= 78) deathBowlers++;
        break;
      case 'Spin All-Rounder':
        middleSpinners++;
        break;
      default:
        break;
    }

    if (p.role === 'Bowler') {
      pureBowlers++;
    }

    const bowlType = getBowlingType(p);
    if (bowlType === 'SPIN') {
      bowlingOptions++;
      spinners++;
      if (arch !== 'Middle-Overs Spinner' && arch !== 'Spin All-Rounder') {
        middleSpinners++;
      }
    } else if (bowlType === 'PACE') {
      bowlingOptions++;
      pacers++;
    }
  }

  let batSynergyBonus = 0;
  let bowlSynergyBonus = 0;
  const warnings = [];
  const strengths = [];

  // --- Batting Synergy ---
  const explosiveCount = radicals + powerplayAttackers;
  if (anchors >= 1 && powerHitters >= 2 && explosiveCount >= 1) {
    batSynergyBonus += 0.06;
    strengths.push('Ideal Batting Mix (+6% synergy: Anchor + 2 Finishers + Attackers)');
  } else {
    if (anchors === 0) {
      batSynergyBonus -= 0.04;
      warnings.push('No Anchor batter — higher middle-over collapse risk');
    }
    if (powerHitters < 2) {
      batSynergyBonus -= 0.04;
      warnings.push('Thin Power Hitter / Finisher depth — overs 16–20 scoring penalty');
    }
    if (explosiveCount === 0) {
      warnings.push('Lacks a Radical 360 / Powerplay Attacker');
    }
  }

  // --- T20 Bowling Balance Rules (>=3 Pure Bowlers + >=6 Bowling Options + >=3 Pacers + >=2 Spinners) ---
  if (pureBowlers < 3) {
    bowlSynergyBonus -= pureBowlers <= 1 ? 0.12 : 0.08;
    warnings.push(
      `Only ${pureBowlers}/3 pure Bowlers — All-Rounders cannot replace having at least 3 specialist Bowlers`
    );
  }

  if (bowlingOptions >= 6) {
    bowlSynergyBonus += 0.04;
    if (pureBowlers >= 3 && pacers >= 3 && spinners >= 2) {
      bowlSynergyBonus += 0.02;
      strengths.push(
        `Ideal Bowling Balance (+6% synergy: ${pureBowlers} pure Bowlers, ${bowlingOptions} total options, ${pacers} Pacers, ${spinners} Spinners)`
      );
    } else if (pureBowlers >= 3) {
      strengths.push(`Bowling depth: ${bowlingOptions} options (+4% T20 flexibility)`);
    }
  } else if (bowlingOptions === 5) {
    warnings.push('5 bowling options — at least 6 recommended with All-Rounders for T20 cover');
  } else {
    bowlSynergyBonus -= 0.12;
    warnings.push(
      `Under-bowled XI (${bowlingOptions}/6) — minimum 6 bowling options recommended (-12%)`
    );
  }

  if (pacers < 3) {
    bowlSynergyBonus -= 0.05;
    warnings.push(`Pace attack thin: ${pacers}/3 Pacers (min 3 recommended)`);
  }
  if (spinners < 2) {
    bowlSynergyBonus -= 0.05;
    warnings.push(`Spin attack thin: ${spinners}/2 Spinners (min 2 recommended)`);
  }

  if (deathBowlers === 0) {
    bowlSynergyBonus -= 0.04;
    warnings.push('No specialist Death Bowler — higher overs 16–20 run risk');
  }
  if (powerplayBowlers === 0) {
    warnings.push('No specialist Powerplay Bowler');
  }

  const bowlingDepthScore =
    bowlingOptions >= 6
      ? 8
      : bowlingOptions === 5
      ? 4
      : -18;

  const pureBowlerScore = pureBowlers >= 3 ? 6 : -(3 - pureBowlers) * 11;

  const rawScore =
    64 +
    (anchors >= 1 ? 5 : -5) +
    (powerHitters >= 2 ? 5 : -5) +
    (explosiveCount >= 1 ? 3 : 0) +
    pureBowlerScore +
    bowlingDepthScore +
    (pacers >= 3 ? 4 : -6) +
    (spinners >= 2 ? 4 : -6) +
    (deathBowlers >= 1 ? 3 : -4) +
    (powerplayBowlers >= 1 ? 2 : -2);

  return {
    anchors,
    powerplayAttackers,
    powerHitters,
    radicals,
    pureBowlers,
    bowlingOptions,
    pacers,
    spinners,
    powerplayBowlers,
    middleSpinners,
    deathBowlers,
    batSynergyBonus: Number(batSynergyBonus.toFixed(3)),
    bowlSynergyBonus: Number(bowlSynergyBonus.toFixed(3)),
    balanceScore: Math.max(20, Math.min(100, rawScore)),
    warnings,
    strengths,
  };
}
