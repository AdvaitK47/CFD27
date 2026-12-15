import Papa from 'papaparse';
import { formatRoleTags, parseRoleTags } from './roleTags';
import type { Coach, MoraleStatus, Player, PlayerRole, StaffRole, Team } from '../types/game';

function toNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  const parsed = Number.parseFloat(String(value ?? '').trim());
  return Number.isNaN(parsed) ? fallback : parsed;
}

function toInt(value: unknown, fallback = 0): number {
  const parsed = Number.parseInt(String(value ?? '').trim(), 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function toStr(value: unknown): string {
  return String(value ?? '').trim();
}

function parseMoraleStatus(raw: string, moraleVal: number): MoraleStatus {
  const normalized = raw.toLowerCase();
  if (normalized === 'high') return 'High';
  if (normalized === 'good') return 'Good';
  if (normalized === 'neutral') return 'Neutral';
  if (normalized === 'low') return 'Low';
  if (moraleVal >= 75) return 'High';
  if (moraleVal >= 55) return 'Good';
  if (moraleVal >= 35) return 'Neutral';
  return 'Low';
}

async function fetchCsvRows(url: string): Promise<Record<string, string>[]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: ${response.status} ${response.statusText}`);
  }
  const text = await response.text();
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      complete: (results) => {
        if (results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(results.errors[0].message));
          return;
        }
        resolve(results.data);
      },
      error: (err: Error) => reject(err),
    });
  });
}

export async function loadInitialGameData(): Promise<{
  teams: Team[];
  players: Player[];
  coaches: Coach[];
}> {
  const [teamRows, playerRows, coachRows] = await Promise.all([
    fetchCsvRows('/data/teams-v3.csv'),
    fetchCsvRows('/data/players-v5.csv'),
    fetchCsvRows('/data/coaches-v4.csv'),
  ]);

  const coaches: Coach[] = coachRows.map((row) => ({
    staff_id: toStr(row.staff_id),
    name: toStr(row.name),
    team: toStr(row.team),
    role: toStr(row.role) as StaffRole,
    nationality: toStr(row.nationality),
    quality_rating: toStr(row.quality_rating),
    quality_num: toInt(row.quality_num, 3),
    experience_rating: toStr(row.experience_rating),
    experience_num: toInt(row.experience_num, 3),
    salary_cr: toNum(row.salary_cr, 1.5),
    tactical_style: toStr(row.tactical_style),
    special_bonus: toStr(row.special_bonus),
    former_player_dept: toStr(row.former_player_dept) || 'Ex-Player & Scout',
  }));

  const payrollByTeam = new Map<string, number>();
  for (const c of coaches) {
    if (c.team !== 'Free Agent') {
      payrollByTeam.set(c.team, (payrollByTeam.get(c.team) ?? 0) + c.salary_cr);
    }
  }

  const playerSalaryByTeam = new Map<string, number>();
  for (const row of playerRows) {
    const clubName = toStr(row.club);
    if (clubName && clubName !== 'Auction Pool' && clubName !== 'Retired') {
      playerSalaryByTeam.set(
        clubName,
        (playerSalaryByTeam.get(clubName) ?? 0) + toNum(row.current_salary_cr, 0)
      );
    }
  }

  const teams: Team[] = teamRows.map((row) => {
    const teamName = toStr(row.team_name);
    const fanBase = toInt(row.fan_base_rating, 75);
    const clubRep = toInt(row.club_reputation, 75);
    const rawWealth = toNum(row.club_wealth_cr, 400);
    // Keep annual operations budget tight (~₹16–22 Cr/yr) instead of ₹340–480 Cr slush funds
    const normalizedOpsBudget =
      rawWealth > 100
        ? Number(
            (16.0 + ((Math.max(340, Math.min(480, rawWealth)) - 340) / 140) * 6.0).toFixed(2)
          )
        : rawWealth;
    const initialPayroll = payrollByTeam.get(teamName) ?? 12.0;
    const normalizedStaffCap = Number((initialPayroll + 6.0).toFixed(2));
    const salaryCap = toNum(row.auction_salary_cap_cr, 130);
    const clubPlayerSalary = playerSalaryByTeam.get(teamName) ?? 0;
    const exactRemainingPurse = Number(
      Math.max(0, salaryCap - clubPlayerSalary).toFixed(2)
    );

    return {
      team_id: toStr(row.team_id),
      team_name: teamName,
      short_code: toStr(row.short_code),
      home_ground: toStr(row.home_ground),
      primary_color: toStr(row.primary_color) || '#0F172A',
      secondary_color: toStr(row.secondary_color) || '#CBD5E1',
      titles_won: toInt(row.titles_won),
      auction_salary_cap_cr: salaryCap,
      remaining_purse_cr: exactRemainingPurse,
      current_squad_size: toInt(row.current_squad_size),
      overseas_players: toInt(row.overseas_players),
      club_wealth_cr: normalizedOpsBudget,
      staff_facilities_budget_cr: normalizedStaffCap,
      training_facility_lvl: toInt(row.training_facility_lvl, 1),
      youth_academy_lvl: toInt(row.youth_academy_lvl, 1),
      analytics_facility_lvl: toInt(row.analytics_facility_lvl, 1),
      medical_facility_lvl: toInt(row.medical_facility_lvl, 1),
      fan_base_rating: fanBase,
      club_reputation: clubRep,
      max_squad_size: toInt(row.max_squad_size, 25),
      max_overseas: toInt(row.max_overseas, 8),
      slots_available: toInt(row.slots_available),
      overseas_slots_available: toInt(row.overseas_slots_available),
      wins: 0,
      losses: 0,
      points: 0,
      runs_for: 0,
      overs_for: 0,
      runs_against: 0,
      overs_against: 0,
      fan_confidence: Math.min(95, Math.max(60, Math.round(fanBase * 0.86))),
      board_confidence: Math.min(95, Math.max(60, Math.round(clubRep * 0.88))),
      captain_player_id: '',
      regular_captain_player_id: '',
    };
  });

  const players: Player[] = playerRows
    .filter((row) => toStr(row.nationality).toLowerCase() !== 'pakistan')
    .map((row) => {
      const potStr = toStr(row.potential);
      const potential = potStr === '' || potStr === '-' ? null : toInt(potStr);
      const morale = toInt(row.morale, 70);
      const fanLikeness = toInt(row.fan_likeness, 70);
      const wantsToLeave = morale < 25 && fanLikeness < 25;

      const rawJersey = toInt(row.jersey_number, 0);
      const isOverseas = toStr(row.is_overseas).toLowerCase() === 'yes';
      const age = toInt(row.age, 25);
      const overall = toInt(row.overall, 70);
      const basePrice = toNum(row.base_price_cr, 0.5);
      const hiddenNote = toStr(row.hidden_note) || '-';
      const explicitCapped = toStr((row as Record<string, string>).is_capped).toLowerCase();
      const isCapped =
        explicitCapped === 'yes' || explicitCapped === 'true' || explicitCapped === '1'
          ? true
          : explicitCapped === 'no' || explicitCapped === 'false' || explicitCapped === '0'
          ? false
          : isOverseas || hiddenNote === 'Legend' || overall >= 80 || (age >= 30 && basePrice >= 1.0);

      const rawRole = toStr(row.role) as PlayerRole;
      const rawSubRole = toStr(row.sub_role);
      const rawArch = toStr(row.archetype) || 'Anchor';
      const normalizedArch =
        formatRoleTags(parseRoleTags({ role: rawRole, sub_role: rawSubRole, archetype: rawArch })) ||
        'Anchor';
      const normalizedSub =
        formatRoleTags(parseRoleTags({ sub_role: rawSubRole, archetype: rawSubRole }))
          .split(',')[0]
          ?.trim() ||
        normalizedArch.split(',')[0]?.trim() ||
        'Anchor';

      return {
        player_id: toStr(row.player_id),
        name: toStr(row.name),
        role: rawRole,
        sub_role: normalizedSub,
        archetype: normalizedArch,
        nationality: toStr(row.nationality),
        is_overseas: isOverseas,
        age,
        club: toStr(row.club),
        overall,
        bat: toInt(row.bat, 50),
        bowl: toInt(row.bowl, 50),
        field: toInt(row.field, 60),
        aggression: toInt(row.aggression, 65),
        potential,
        attribute: toStr(row.attribute) || 'Team Player',
        special_attribute: toStr(row.special_attribute),
        morale_status: parseMoraleStatus(toStr(row.morale_status), morale),
        morale,
        form: toNum(row.form, 6.5),
        fan_likeness: fanLikeness,
        current_salary_cr: toNum(row.current_salary_cr, 0),
        base_price_cr: basePrice,
        contract_years: toInt(row.contract_years, 1),
        injury_status: toStr(row.injury_status) || 'Fit',
        hidden_note: hiddenNote,
        aging_decay_multiplier: toNum(row.aging_decay_multiplier, 1.0),
        wantsToLeave,
        transferRequestRejected: false,
        isTransferListed: false,
        isScouted: false,
        inPlayingXI: false,
        xiOrder: 99,
        jersey_number: rawJersey >= 1 && rawJersey <= 99 ? rawJersey : 18,
        injuredMatchesLeft: 0,
        recently_acquired: false,
        acquired_season: 0,
        is_retired: false,
        retired_season: 0,
        scouted_prospect: false,
        is_capped: isCapped,
        captain_matches: 0,
        captain_wins: 0,
      };
    });

  return { teams, players, coaches };
}
