import type { Player, SquadBalanceReport } from '../types/game';

export function isBowlingOption(player: Player): boolean;
export function getBowlingType(player: Player): 'PACE' | 'SPIN' | null;
export function evaluateSquadBalance(playingXI: Player[]): SquadBalanceReport;
