import type { Coach, FacilityKey, Player, Team } from '../types/game';

export const MAX_FACILITY_LEVEL = 5;

export const FACILITY_META: Record<
  FacilityKey,
  { label: string; shortLabel: string; description: string }
> = {
  training_facility_lvl: {
    label: 'Training Ground',
    shortLabel: 'Training',
    description: 'Accelerates annual youth growth and net-session attribute gains.',
  },
  youth_academy_lvl: {
    label: 'Youth Academy',
    shortLabel: 'Youth Academy',
    description: 'Improves U23 talent intake quality and potential realization.',
  },
  analytics_facility_lvl: {
    label: 'Analytics Lab',
    shortLabel: 'Analytics',
    description: 'Unlocks deeper scouting reports, hidden traits, and tactical insights.',
  },
  medical_facility_lvl: {
    label: 'Medical Center',
    shortLabel: 'Medical',
    description: 'Reduces injury duration and lowers workload risk for veterans.',
  },
};

/**
 * Upgrade cost in Club Operations Budget (₹ Cr) to move from currentLevel -> currentLevel + 1.
 * Calibrated around tight ~₹20 Cr annual club grants so maxing everything requires multi-season planning.
 */
export function getFacilityUpgradeCost(currentLevel: number): number | null {
  if (currentLevel >= MAX_FACILITY_LEVEL) return null;
  const costsByCurrentLevel: Record<number, number> = {
    1: 6.0,
    2: 10.0,
    3: 15.0,
    4: 22.0,
  };
  return costsByCurrentLevel[currentLevel] ?? 25.0;
}

export function getContractTerminationFee(staff: Pick<Coach, 'salary_cr'>): number {
  return Number(Math.max(0.5, staff.salary_cr * 0.5).toFixed(2));
}

export function getStaffSigningFee(candidate: Pick<Coach, 'salary_cr'>): number {
  return Number(Math.max(0.5, candidate.salary_cr * 0.5).toFixed(2));
}

export function getScoutAssignmentCost(
  region: string,
  missionType: 'YOUTH' | 'AUCTION' = 'YOUTH'
): number {
  if (missionType === 'AUCTION') {
    return region === 'India' ? 0.75 : 1.25;
  }
  return region === 'India' ? 1.5 : 2.75;
}

export function getAnnualOperationsGrant(team: Team, isChampion = false): number {
  const base = 17.0;
  const commercialBonus = Math.round(team.fan_base_rating * 0.04); // +3 to +4 Cr
  const champBonus = isChampion ? 2.5 : 0;
  return Number((base + commercialBonus + champBonus).toFixed(2));
}

export function canAffordFacilityUpgrade(team: Team, facility: FacilityKey): {
  ok: boolean;
  cost: number | null;
  reason?: string;
} {
  const currentLvl = team[facility];
  const cost = getFacilityUpgradeCost(currentLvl);
  if (cost === null) {
    return { ok: false, cost: null, reason: 'Already at Max Level (5/5)' };
  }
  if (team.club_wealth_cr < cost) {
    return { ok: false, cost, reason: `Insufficient Club Wealth (need ₹${cost.toFixed(1)} Cr)` };
  }
  return { ok: true, cost };
}

export function upgradeTeamFacility(team: Team, facility: FacilityKey): Team {
  const check = canAffordFacilityUpgrade(team, facility);
  if (!check.ok || check.cost === null) return team;

  return {
    ...team,
    club_wealth_cr: Number((team.club_wealth_cr - check.cost).toFixed(2)),
    [facility]: team[facility] + 1,
  };
}

/**
 * Staff payroll is funded strictly by staff_facilities_budget_cr.
 */
export function getTeamStaffPayroll(teamName: string, coaches: Coach[]): number {
  return Number(
    coaches
      .filter((c) => c.team === teamName)
      .reduce((sum, c) => sum + c.salary_cr, 0)
      .toFixed(2)
  );
}

export function getRemainingStaffBudget(team: Team, coaches: Coach[]): number {
  const payroll = getTeamStaffPayroll(team.team_name, coaches);
  return Number((team.staff_facilities_budget_cr - payroll).toFixed(2));
}

export function isScoutRole(role: Coach['role'] | string): boolean {
  return role === 'Chief Scout' || role === 'Youth Scout';
}

/**
 * Total simultaneous scouts allowed per club:
 * Youth Academy Lvl 1-2 = 2 scouts, Lvl 3 = 3, Lvl 4 = 4, Lvl 5 = 5 max.
 */
export function getMaxScoutsForTeam(youthAcademyLvl: number): number {
  if (youthAcademyLvl >= 5) return 5;
  if (youthAcademyLvl === 4) return 4;
  if (youthAcademyLvl === 3) return 3;
  return 2;
}

export function canHireStaffMember(
  team: Team,
  coaches: Coach[],
  candidate: Coach,
  replacingCoach?: Coach
): { ok: boolean; netCost: number; signingFee: number; remainingAfter: number; reason?: string } {
  const remaining = getRemainingStaffBudget(team, coaches);
  const freedSalary = replacingCoach ? replacingCoach.salary_cr : 0;
  const netCost = Number((candidate.salary_cr - freedSalary).toFixed(2));
  const remainingAfter = Number((remaining - netCost).toFixed(2));
  const signingFee = getStaffSigningFee(candidate);

  if (isScoutRole(candidate.role) && (!replacingCoach || !isScoutRole(replacingCoach.role))) {
    const activeScouts = coaches.filter(
      (c) => c.team === team.team_name && isScoutRole(c.role)
    ).length;
    const maxScouts = getMaxScoutsForTeam(team.youth_academy_lvl);
    if (activeScouts >= maxScouts) {
      return {
        ok: false,
        netCost,
        signingFee,
        remainingAfter,
        reason: `Scout cap reached (${activeScouts}/${maxScouts} at Youth Academy Lvl ${team.youth_academy_lvl}). Upgrade Youth Academy or terminate a scout.`,
      };
    }
  }

  if (remainingAfter < 0) {
    return {
      ok: false,
      netCost,
      signingFee,
      remainingAfter,
      reason: `Exceeds Staff Payroll Budget by ₹${Math.abs(remainingAfter).toFixed(2)} Cr`,
    };
  }

  if (team.club_wealth_cr < signingFee) {
    return {
      ok: false,
      netCost,
      signingFee,
      remainingAfter,
      reason: `Insufficient Ops Budget for ₹${signingFee.toFixed(2)} Cr signing fee`,
    };
  }

  return { ok: true, netCost, signingFee, remainingAfter };
}

/**
 * Recomputes squad counts and slot availability from actual players.
 * Keeps remaining_purse_cr strictly separate from club_wealth_cr and staff_facilities_budget_cr.
 */
export function recalculateTeamSquadCounts(team: Team, allPlayers: Player[]): Team {
  const squad = allPlayers.filter((p) => p.club === team.team_name);
  const overseasCount = squad.filter((p) => p.is_overseas).length;
  return {
    ...team,
    current_squad_size: squad.length,
    overseas_players: overseasCount,
    slots_available: Math.max(0, team.max_squad_size - squad.length),
    overseas_slots_available: Math.max(0, team.max_overseas - overseasCount),
  };
}
