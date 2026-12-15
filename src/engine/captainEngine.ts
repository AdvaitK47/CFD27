import type { Player } from '../types/game';

export interface CaptainEvaluation {
  captain: Player | null;
  isLeader: boolean;
  isCalmOrBigEgo: boolean;
  fanLikeness: number;
  fanTier: 'positive' | 'mixed' | 'backlash';
  fanBaselineShift: number;
  perMatchFanDelta: number;
  winChancePenaltyPct: number;
  recommendedLeaders: Player[];
  hints: {
    severity: 'ok' | 'warning' | 'danger';
    text: string;
  }[];
}

export function isPlayerLeader(player: Pick<Player, 'attribute'> | null | undefined): boolean {
  return String(player?.attribute ?? '').trim().toLowerCase() === 'leader';
}

export function isPlayerCalmOrBigEgo(player: Pick<Player, 'attribute'> | null | undefined): boolean {
  const attr = String(player?.attribute ?? '').trim().toLowerCase();
  return attr === 'calm' || attr === 'big ego';
}

export function getCaptainWinPenaltyPct(player: Pick<Player, 'attribute'> | null | undefined): number {
  if (!player) return 30;
  if (isPlayerLeader(player)) return 0;
  if (isPlayerCalmOrBigEgo(player)) return 5;
  return 30;
}

/**
 * Picks the club's default captain strictly from active Playing XI players first:
 * 1) Leader trait, 2) Calm / Big Ego (~5% minor penalty), 3) Highest OVR & Fan Likeness.
 * Falls back to full squad only if no Playing XI has been selected yet.
 */
export function pickDefaultCaptain(squad: Player[]): Player | null {
  if (!squad || squad.length === 0) return null;
  const fitXI = squad.filter((p) => p.inPlayingXI && Number(p.injuredMatchesLeft || 0) === 0);
  const xi = fitXI.length > 0 ? fitXI : squad.filter((p) => p.inPlayingXI);
  const basePool = xi.length > 0 ? xi : squad;

  const rankTier = (p: Player): number => {
    if (isPlayerLeader(p)) return 2;
    if (isPlayerCalmOrBigEgo(p)) return 1;
    return 0;
  };

  return (
    [...basePool].sort((a, b) => {
      const tDiff = rankTier(b) - rankTier(a);
      if (tDiff !== 0) return tDiff;
      if (b.overall !== a.overall) return b.overall - a.overall;
      return b.fan_likeness - a.fan_likeness;
    })[0] ?? null
  );
}

export function getCaptainFanBaselineShift(player: Player | null): number {
  if (!player) return 0;
  if (player.fan_likeness < 50) return -14;
  if (player.fan_likeness < 70) return -6;
  if (player.fan_likeness >= 88) return 2;
  return 0;
}

export function evaluateCaptainStatus(
  captain: Player | null,
  squad: Player[]
): CaptainEvaluation {
  const recommendedLeaders = squad
    .filter((p) => isPlayerLeader(p) && p.inPlayingXI && Number(p.injuredMatchesLeft || 0) === 0)
    .concat(
      squad.filter(
        (p) => isPlayerLeader(p) && (!p.inPlayingXI || Number(p.injuredMatchesLeft || 0) > 0)
      )
    )
    .sort((a, b) => {
      if (a.inPlayingXI !== b.inPlayingXI) return a.inPlayingXI ? -1 : 1;
      return b.overall - a.overall || b.fan_likeness - a.fan_likeness;
    });

  if (!captain) {
    return {
      captain: null,
      isLeader: false,
      isCalmOrBigEgo: false,
      fanLikeness: 70,
      fanTier: 'positive',
      fanBaselineShift: 0,
      perMatchFanDelta: 0,
      winChancePenaltyPct: 30,
      recommendedLeaders,
      hints: [
        {
          severity: 'danger',
          text: 'No captain assigned — appoint a Leader in your Playing XI to avoid a ~30% match win penalty.',
        },
      ],
    };
  }

  const isLeader = isPlayerLeader(captain);
  const calmOrEgo = isPlayerCalmOrBigEgo(captain);
  const winChancePenaltyPct = getCaptainWinPenaltyPct(captain);
  const fanLikeness = captain.fan_likeness;
  const fanTier: CaptainEvaluation['fanTier'] =
    fanLikeness < 50 ? 'backlash' : fanLikeness < 70 ? 'mixed' : 'positive';
  const perMatchFanDelta = fanLikeness < 50 ? -2 : fanLikeness < 70 ? -1 : 0;

  const hints: CaptainEvaluation['hints'] = [];
  if (isLeader) {
    hints.push({
      severity: 'ok',
      text: `${captain.name} possesses the Leader trait — full tactical command on the field.`,
    });
  } else if (calmOrEgo) {
    hints.push({
      severity: 'warning',
      text: `Tactical Hint: ${captain.name} (${captain.attribute}) incurs only a mild ~5% win-chance penalty. Achieve ≥60% win rate across 5+ matches as Captain to unlock the Leader trait next season!`,
    });
  } else {
    const recText =
      recommendedLeaders.length > 0
        ? ` Recommended Leader${recommendedLeaders.length > 1 ? 's' : ''}: ${recommendedLeaders
            .slice(0, 3)
            .map((r) => `${r.name} (${r.overall})`)
            .join(', ')}.`
        : ' Consider signing or trading for a Leader to restore full match control.';
    hints.push({
      severity: 'danger',
      text: `Tactical Hint: ${captain.name} is NOT a natural Leader (${captain.attribute}). Selecting a non-Leader captain hurts tactical rotation and cuts winning chances by ~30%!${recText}`,
    });
  }

  if (fanTier === 'backlash') {
    hints.push({
      severity: 'danger',
      text: `Fan Warning: Supporters dislike ${captain.name} as captain (Fan Likeness ${fanLikeness}%). Fan Confidence drops sharply while they hold the armband.`,
    });
  } else if (fanTier === 'mixed') {
    hints.push({
      severity: 'warning',
      text: `Fan Reception: ${captain.name} has lukewarm supporter backing (Fan Likeness ${fanLikeness}%), putting mild downward pressure on Fan Confidence.`,
    });
  } else {
    hints.push({
      severity: 'ok',
      text: `Fan Approval: Supporters back ${captain.name} (${fanLikeness}% Fan Likeness).`,
    });
  }

  return {
    captain,
    isLeader,
    isCalmOrBigEgo: calmOrEgo,
    fanLikeness,
    fanTier,
    fanBaselineShift: getCaptainFanBaselineShift(captain),
    perMatchFanDelta,
    winChancePenaltyPct,
    recommendedLeaders,
    hints,
  };
}
