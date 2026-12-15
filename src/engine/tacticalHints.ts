import { evaluateCaptainStatus } from './captainEngine';
import { hasRoleTag } from './roleTags';
import { getBowlingType, isBowlingOption } from './squadBalance';
import type { Player } from '../types/game';

export interface TacticalHint {
  id: string;
  category: 'Captaincy' | 'Batting Order' | 'Bowling & Phases' | 'Squad Rules';
  severity: 'danger' | 'warning' | 'ok';
  title: string;
  detail: string;
}

/**
 * Generates real-time actionable tactical hints from the active squad & ordered Playing XI.
 */
export function generateTacticalHints(params: {
  squad: Player[];
  xiPlayers: Player[];
  captain: Player | null;
}): TacticalHint[] {
  const { squad, xiPlayers, captain } = params;
  const hints: TacticalHint[] = [];
  const xiIds = new Set(xiPlayers.map((p) => p.player_id));

  // 1. Captaincy & Leadership
  const captainEval = evaluateCaptainStatus(captain, squad);
  if (!captain) {
    hints.push({
      id: 'cap-missing',
      category: 'Captaincy',
      severity: 'danger',
      title: 'No Team Captain Assigned',
      detail:
        'Open Squad -> All Players and appoint a natural Leader as Captain (C) to avoid a ~30% matchday tactical penalty.',
    });
  } else if (!captainEval.isLeader) {
    const rec = captainEval.recommendedLeaders.slice(0, 2).map((p) => `${p.name} (${p.overall})`);
    if (captainEval.winChancePenaltyPct <= 5) {
      hints.push({
        id: 'cap-calm-ego',
        category: 'Captaincy',
        severity: 'warning',
        title: `${captain.name} (${captain.attribute}) — Minor Captaincy Dip (~5%)`,
        detail: `Calm and Big Ego captains only take a small ~5% tactical penalty. Reach a 60%+ win rate across 5+ matches as Captain to earn the Leader trait next season.${
          rec.length > 0 ? ` Natural Leaders available: ${rec.join(' or ')}.` : ''
        }`,
      });
    } else {
      hints.push({
        id: 'cap-non-leader',
        category: 'Captaincy',
        severity: 'danger',
        title: `${captain.name} Lacks Leadership Trait`,
        detail: `Appointing a ${captain.attribute} captain cuts tactical efficiency and winning chances by ~30%.${
          rec.length > 0 ? ` Consider assigning ${rec.join(' or ')} from Squad.` : ''
        }`,
      });
    }
  }

  if (captain && captainEval.fanTier !== 'positive') {
    hints.push({
      id: 'cap-fan-likeness',
      category: 'Captaincy',
      severity: captainEval.fanTier === 'backlash' ? 'danger' : 'warning',
      title: `Supporter Concern Over Captain (${captain.fan_likeness}% Likeness)`,
      detail:
        captainEval.fanTier === 'backlash'
          ? 'Fans strongly disapprove of this captaincy choice — expect drops in Fan Confidence after matches.'
          : 'Mixed supporter reception around captaincy — winning matches or appointing a fan-favorite Leader helps.',
    });
  }

  // 2. Squad Rules & Wicketkeeper Check
  if (xiPlayers.length < 11) {
    hints.push({
      id: 'xi-incomplete',
      category: 'Squad Rules',
      severity: 'danger',
      title: `Playing XI Incomplete (${xiPlayers.length}/11)`,
      detail: 'Drag bench players into your Playing XI until all 11 matchday slots are filled.',
    });
  }

  const osCount = xiPlayers.filter((p) => p.is_overseas).length;
  if (osCount > 4) {
    hints.push({
      id: 'xi-overseas',
      category: 'Squad Rules',
      severity: 'danger',
      title: `Overseas Limit Exceeded (${osCount}/4)`,
      detail: 'Swap out overseas starters for domestic options before Match Day.',
    });
  }

  const wkCount = xiPlayers.filter((p) => p.role === 'Wicketkeeper').length;
  if (wkCount === 0) {
    hints.push({
      id: 'xi-no-wk',
      category: 'Squad Rules',
      severity: 'danger',
      title: 'No Wicketkeeper in Playing XI',
      detail: 'Every legal T20 Playing XI requires at least 1 Wicketkeeper.',
    });
  }

  // 3. Batting Order & Role Fit Checks
  const topTwo = xiPlayers.slice(0, 2);
  const hasTopOrderOpener = topTwo.some((p) => hasRoleTag(p, 'Powerplay Attacker'));
  if (xiPlayers.length >= 2 && !hasTopOrderOpener) {
    const benchOpeners = squad.filter(
      (p) =>
        !xiIds.has(p.player_id) &&
        p.injuredMatchesLeft === 0 &&
        hasRoleTag(p, 'Powerplay Attacker')
    );
    hints.push({
      id: 'bat-no-opener',
      category: 'Batting Order',
      severity: 'warning',
      title: 'Missing Powerplay Attacker in Slots 1–2',
      detail:
        benchOpeners.length > 0
          ? `Use Auto-Order XI or bring in ${benchOpeners[0].name} (${benchOpeners[0].overall}) to maximize overs 1–6 scoring.`
          : 'Slot a Powerplay Attacker into #1–#2 to capitalize on fielding restrictions.',
    });
  }

  const finishersInTopTwo = topTwo.filter(
    (p) => hasRoleTag(p, 'Finisher') && !hasRoleTag(p, 'Powerplay Attacker') && !hasRoleTag(p, 'Anchor')
  );
  if (finishersInTopTwo.length > 0) {
    hints.push({
      id: 'bat-finisher-high',
      category: 'Batting Order',
      severity: 'warning',
      title: `Finisher Batting Too High (${finishersInTopTwo[0].name})`,
      detail:
        'A Finisher is slotted in the Top 2. Run Auto-Order XI to drop them to Slots 5–7 for overs 16–20 impact.',
    });
  }

  const bowlersBattingHigh = xiPlayers
    .slice(0, 7)
    .filter((p) => p.role === 'Bowler');
  if (bowlersBattingHigh.length > 0) {
    hints.push({
      id: 'bat-bowler-high',
      category: 'Batting Order',
      severity: 'warning',
      title: `Specialist Bowler in Top 7 (${bowlersBattingHigh[0].name})`,
      detail:
        'Pure bowlers belong in Slots 8–11. Click Auto-Order XI so batters and all-rounders protect the top 7.',
    });
  }

  const finisherCount = xiPlayers.filter((p) => hasRoleTag(p, 'Finisher')).length;
  if (finisherCount < 2) {
    hints.push({
      id: 'bat-thin-finishers',
      category: 'Batting Order',
      severity: 'warning',
      title: `Thin Death-Batting Depth (${finisherCount}/2 Finishers)`,
      detail:
        'Fewer than 2 Finishers in the XI risks stalling in overs 16–20. Consider adding a Finisher or All Rounder.',
    });
  }

  const hasAnchor = xiPlayers.some((p) => hasRoleTag(p, 'Anchor'));
  if (!hasAnchor) {
    hints.push({
      id: 'bat-no-anchor',
      category: 'Batting Order',
      severity: 'warning',
      title: 'No Anchor Batter in Playing XI',
      detail: 'Adding an Anchor in Slots 3–4 reduces middle-overs collapse risk on tricky pitches.',
    });
  }

  // 4. Bowling & Phase Coverage
  const pureBowlers = xiPlayers.filter((p) => p.role === 'Bowler');
  const bowlingOptions = xiPlayers.filter((p) => isBowlingOption(p));
  const pacers = bowlingOptions.filter((p) => getBowlingType(p) === 'PACE');
  const spinners = bowlingOptions.filter((p) => getBowlingType(p) === 'SPIN');
  const deathBowlers = xiPlayers.filter(
    (p) =>
      (hasRoleTag(p, 'Fast Bowler') && p.bowl >= 78) ||
      (hasRoleTag(p, 'Medium Pacer') && p.bowl >= 80)
  );
  const ppBowlers = xiPlayers.filter(
    (p) =>
      hasRoleTag(p, 'Fast Bowler') ||
      (hasRoleTag(p, 'Medium Pacer') && p.bowl >= 74)
  );

  if (pureBowlers.length < 3) {
    hints.push({
      id: 'bowl-pure-short',
      category: 'Bowling & Phases',
      severity: pureBowlers.length <= 1 ? 'danger' : 'warning',
      title: `Too Few Pure Bowlers (${pureBowlers.length}/3 Specialist Bowlers)`,
      detail:
        'All-Rounders add valuable options, but your Playing XI needs at least 3 pure Bowlers (BOWL) for a balanced T20 attack.',
    });
  }

  if (bowlingOptions.length < 5) {
    hints.push({
      id: 'bowl-short',
      category: 'Bowling & Phases',
      severity: 'danger',
      title: `Under-Bowled XI (${bowlingOptions.length}/6 Options)`,
      detail: 'At least 6 bowling options are recommended with All-Rounders to cover a bad day.',
    });
  } else if (bowlingOptions.length === 5) {
    hints.push({
      id: 'bowl-five',
      category: 'Bowling & Phases',
      severity: 'warning',
      title: '5 Bowling Options — Add at Least a 6th Option',
      detail: 'Having 6 or more bowling options via All-Rounders protects against expensive overs without sacrificing batting.',
    });
  }

  if (pacers.length < 3) {
    hints.push({
      id: 'bowl-pace',
      category: 'Bowling & Phases',
      severity: 'warning',
      title: `Pace Attack Thin (${pacers.length}/3 Pacers)`,
      detail: 'Include at least 3 seamers (pure pacers + pace all-rounders) for powerplay & death control.',
    });
  }

  if (spinners.length < 2) {
    hints.push({
      id: 'bowl-spin',
      category: 'Bowling & Phases',
      severity: 'warning',
      title: `Spin Attack Thin (${spinners.length}/2 Spinners)`,
      detail: 'Include at least 2 spin options (pure spinners + spin all-rounders) to squeeze overs 7–15.',
    });
  }

  if (deathBowlers.length === 0) {
    hints.push({
      id: 'bowl-death',
      category: 'Bowling & Phases',
      severity: 'warning',
      title: 'No Specialist Death Bowler',
      detail: 'Select a Death Bowler or All-Phase Pace option to defend totals in overs 17–20.',
    });
  }

  if (ppBowlers.length === 0) {
    hints.push({
      id: 'bowl-pp',
      category: 'Bowling & Phases',
      severity: 'warning',
      title: 'Missing New-Ball Powerplay Bowler',
      detail: 'Add a Powerplay Bowler or All-Phase Pace bowler to hunt early wickets.',
    });
  }

  // 5. Positive reinforcement if great bowling balance (must include >=3 pure Bowlers and >=6 options)
  if (
    pureBowlers.length >= 3 &&
    bowlingOptions.length >= 6 &&
    pacers.length >= 3 &&
    spinners.length >= 2
  ) {
    hints.push({
      id: 'bowl-ideal',
      category: 'Bowling & Phases',
      severity: 'ok',
      title: `Ideal Bowling Balance (${pureBowlers.length} Pure Bowlers, ${bowlingOptions.length} Options: ${pacers.length} Pace, ${spinners.length} Spin)`,
      detail: 'Your attack has specialist depth and full flexibility across Powerplay, Middle, and Death overs.',
    });
  }

  return hints;
}
