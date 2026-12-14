import type { InboxMessage, MoraleStatus, Player, Team } from '../types/game';

export function deriveMoraleStatus(morale: number): MoraleStatus {
  if (morale >= 75) return 'High';
  if (morale >= 55) return 'Good';
  if (morale >= 35) return 'Neutral';
  return 'Low';
}

/**
 * Evaluates Morale + Fan Likeness Drama Flag.
 * If BOTH morale < 25 AND fan_likeness < 25, flags wantsToLeave = true.
 */
export function evaluatePlayerDrama(player: Player): Player {
  const clampedMorale = Math.max(0, Math.min(100, player.morale));
  const clampedFan = Math.max(0, Math.min(100, player.fan_likeness));
  const shouldWantToLeave = clampedMorale < 25 && clampedFan < 25;

  return {
    ...player,
    morale: clampedMorale,
    fan_likeness: clampedFan,
    morale_status: deriveMoraleStatus(clampedMorale),
    wantsToLeave: player.wantsToLeave || shouldWantToLeave,
  };
}

/**
 * Effective match performance modifier.
 * If manager rejects a transfer/release request and keeps the player,
 * apply -25% effective performance modifier (0.75x).
 */
export function getEffectivePerformanceModifier(player: Player): number {
  if (player.wantsToLeave && player.transferRequestRejected) {
    return 0.75;
  }
  return 1.0;
}

export function getEffectiveOverall(player: Player): number {
  return Math.round(player.overall * getEffectivePerformanceModifier(player));
}

export function createTransferRequestMessage(
  player: Player,
  team: Team,
  day = 1
): InboxMessage {
  return {
    id: `tr-${player.player_id}-${Date.now()}`,
    day,
    category: 'TRANSFER_REQUEST',
    title: `Trade / Release Request: ${player.name}`,
    body: `${player.name} (${player.role}, OVR ${player.overall}) has formally submitted a Trade/Release Request after morale dropped to ${player.morale} and fan approval fell to ${player.fan_likeness}. Approving releases them back to the Auction Pool and frees ₹${player.current_salary_cr.toFixed(2)} Cr in purse. Rejecting keeps them under contract, but imposes a -25% effective match performance penalty.`,
    is_read: false,
    action_payload: {
      player_id: player.player_id,
      team_id: team.team_id,
      status: 'pending',
    },
  };
}
