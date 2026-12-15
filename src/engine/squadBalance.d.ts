import type { Player } from '../types/game';

export interface DetailedSquadBalance {
  anchors: number;
  powerplayAttackers: number;
  powerHitters: number;
  radicals: number;
  allRounders: number;
  fastBowlers: number;
  mediumPacers: number;
  offSpinners: number;
  legSpinners: number;
  pureBowlers: number;
  bowlingOptions: number;
  pacers: number;
  spinners: number;
  powerplayBowlers: number;
  middleSpinners: number;
  deathBowlers: number;
  batSynergyBonus: number;
  bowlSynergyBonus: number;
  balanceScore: number;
  warnings: string[];
  strengths: string[];
}

export declare function isBowlingOption(player: Player): boolean;

export declare function getBowlingType(player: Player): 'PACE' | 'SPIN' | null;

export declare function evaluateSquadBalance(playingXI: Player[]): DetailedSquadBalance;
