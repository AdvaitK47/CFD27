import type { Player } from '../types/game';

export function getBattingOrderTier(player: Player): number;
export function sortPlayingXIByBattingOrder(players: Player[]): Player[];
export function autoPickBestXI(squad: Player[]): Player[];
export function pickBestPlayingXI(squad: Player[]): Player[];
