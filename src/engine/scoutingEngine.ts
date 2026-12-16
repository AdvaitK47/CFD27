import {
  dayToDateString,
  executeSql,
  loadAllStateFromDb,
  pruneExcessAuctionPoolPlayersInDb,
  queryOne,
} from '../db/database';
import { getScoutAssignmentCost, isScoutRole } from './financeEngine';
import { formatRoleTags, hasRoleTag, parseRoleTags } from './roleTags';
import type {
  Coach,
  Player,
  PlayerRole,
  ScoutAssignment,
  ScoutMissionType,
  ScoutProspect,
  Team,
} from '../types/game';

export const INDIA_REGIONS = ['India'] as const;

const INDIA_NAME_POOL_KEYS = [
  'Mumbai & West India',
  'Delhi & North India',
  'Chennai & South India',
  'Karnataka & Deccan',
  'Punjab & Haryana',
  'Bengal & East India',
] as const;

export const OVERSEAS_COUNTRIES = [
  'Australia',
  'England',
  'South Africa',
  'New Zealand',
  'West Indies',
  'Sri Lanka',
  'Afghanistan',
  'Bangladesh',
] as const;

export const ALL_SCOUT_REGIONS = [...INDIA_REGIONS, ...OVERSEAS_COUNTRIES] as const;

export const TARGET_SCOUT_PROFILES = [
  'Powerplay Attacker',
  'Anchor',
  'Finisher',
  'Wicketkeeper',
  'Medium Pacer',
  'Fast Bowler',
  'Off Spinner',
  'Leg Spinner',
  'All Rounder',
] as const;

const REGIONAL_NAMES: Record<string, { first: string[]; last: string[] }> = {
  'Mumbai & West India': {
    first: ['Aarav', 'Prathamesh', 'Siddhesh', 'Omkar', 'Tanush', 'Yash', 'Rudra', 'Mihir', 'Dev', 'Vedant'],
    last: ['Sawant', 'Kulkarni', 'Deshmukh', 'Jadhav', 'Patil', 'Bhosale', 'Gokhale', 'Panchal', 'Solanki', 'More'],
  },
  'Delhi & North India': {
    first: ['Arjun', 'Raghav', 'Kabir', 'Kunal', 'Vansh', 'Harsh', 'Ayush', 'Parth', 'Nikhil', 'Samar'],
    last: ['Bhatia', 'Malhotra', 'Chauhan', 'Tyagi', 'Sehgal', 'Rawat', 'Tiwari', 'Verma', 'Bisht', 'Khanna'],
  },
  'Chennai & South India': {
    first: ['Karthik', 'Pranav', 'Vishnu', 'Surya', 'Adithya', 'Rohan', 'Nitin', 'Harish', 'Sai', 'Dinesh'],
    last: ['Subramanian', 'Natarajan', 'Sundaram', 'Venkataraman', 'Krishnamurthy', 'Raghavan', 'Anand', 'Murali', 'Prakash', 'Sridhar'],
  },
  'Karnataka & Deccan': {
    first: ['Samarth', 'Darshan', 'Pranav', 'Nihal', 'Akash', 'Tejas', 'Chinmay', 'Shreyas', 'Kiran', 'Anirudh'],
    last: ['Gowda', 'Hegde', 'Kamat', 'Rao', 'Naidu', 'Reddy', 'Bhat', 'Shetty', 'Murthy', 'Kamble'],
  },
  'Punjab & Haryana': {
    first: ['Harpreet', 'Gurbaz', 'Simran', 'Manjot', 'Yuvraj', 'Armaan', 'Sahil', 'Jaskaran', 'Prabh', 'Anmol'],
    last: ['Gill', 'Sandhu', 'Sidhu', 'Dhillon', 'Brar', 'Hooda', 'Sangwan', 'Bains', 'Grewal', 'Mann'],
  },
  'Bengal & East India': {
    first: ['Subham', 'Aniket', 'Ritwik', 'Soumya', 'Debjit', 'Abhimanyu', 'Sayan', 'Arka', 'Ayan', 'Rishabh'],
    last: ['Chatterjee', 'Banerjee', 'Sengupta', 'Das', 'Mondal', 'Roy', 'Bose', 'Dutta', 'Porel', 'Ghosh'],
  },
  Australia: {
    first: ['Lachlan', 'Cooper', 'Hamish', 'Riley', 'Callum', 'Xavier', 'Noah', 'Oliver', 'Darcy', 'Brodie'],
    last: ['Connolly', 'Beardman', 'Dixon', 'Sutherland', 'Kellaway', 'McSweeney', 'Hardie', 'Bartlett', 'Morris', 'Fraser'],
  },
  England: {
    first: ['Rehan', 'Jacob', 'Tom', 'Sonny', 'Jamie', 'Harry', 'Ben', 'George', 'Eddie', 'Dan'],
    last: ['Bethell', 'Banton', 'Mousley', 'Cox', 'Rew', 'Hull', 'Turner', 'Potts', 'Pennington', 'Lawes'],
  },
  'South Africa': {
    first: ['Kwena', 'Dewald', 'Tristan', 'Lhuan-dre', 'Matthew', 'Marco', 'Nandre', 'Corbin', 'Jason', 'Rubin'],
    last: ['Maphaka', 'Brevis', 'Stubbs', 'Pretorius', 'Breetzke', 'Hermann', 'Bosch', 'Burger', 'Coetzee', 'Van Wyk'],
  },
  'New Zealand': {
    first: ['Rachin', 'Zak', 'Muhammad', 'Will', 'Finn', 'Dean', 'Tim', 'Nathan', 'Ben', 'Henry'],
    last: ['Foulkes', 'O’Rourke', 'Sears', 'Foxcroft', 'Clarkson', 'Hay', 'Mariu', 'Pringle', 'Ashok', 'Gibson'],
  },
  'West Indies': {
    first: ['Jewel', 'Shamar', 'Keacy', 'Alick', 'Matthew', 'Jayden', 'Ramon', 'Kevin', 'Nyeem', 'Teddy'],
    last: ['Andrew', 'Springer', 'Carty', 'Athanaze', 'Forde', 'Seales', 'Simmonds', 'Wickham', 'Young', 'Bishop'],
  },
  'Sri Lanka': {
    first: ['Dunith', 'Matheesha', 'Shevon', 'Pavan', 'Chamindu', 'Nuwan', 'Vishen', 'Milan', 'Dinura', 'Kamil'],
    last: ['Wellalage', 'Daniel', 'Rathnayake', 'Wickramasinghe', 'Halambage', 'Thushara', 'Mishara', 'Kalupahana', 'Liyanage', 'Madushka'],
  },
  Afghanistan: {
    first: ['Allah', 'Sediqullah', 'Bilal', 'Nangeyalia', 'Zubaid', 'Noor', 'Ijaz', 'Khalil', 'Izharulhaq', 'Fareed'],
    last: ['Ghazanfar', 'Atal', 'Sami', 'Kharote', 'Akbari', 'Gurbaz', 'Zadran', 'Ahmadzai', 'Naveed', 'Shinwari'],
  },
  Bangladesh: {
    first: ['Tanzim', 'Towhid', 'Rishad', 'Parvez', 'Jishan', 'Nahid', 'Mahfuzur', 'Ariful', 'Shohag', 'Shamim'],
    last: ['Hridoy', 'Hossain', 'Hasan', 'Emon', 'Alam', 'Rana', 'Rabbi', 'Islam', 'Patwari', 'Sarkar'],
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function mapProfileToRoleAndArchetype(
  profile: string,
  rng: () => number
): { role: PlayerRole; sub_role: string; archetype: string } {
  switch (profile) {
    case 'Powerplay Attacker':
      return pick(
        [
          { role: 'Batsman' as const, sub_role: 'Powerplay Attacker', archetype: 'Powerplay Attacker' },
          { role: 'Batsman' as const, sub_role: 'Powerplay Attacker', archetype: 'Powerplay Attacker, Anchor' },
          { role: 'Wicketkeeper' as const, sub_role: 'Powerplay Attacker', archetype: 'Wicketkeeper, Powerplay Attacker' },
          { role: 'All-Rounder' as const, sub_role: 'Off Spinner', archetype: 'All Rounder, Powerplay Attacker, Off Spinner' },
        ],
        rng
      );
    case 'Anchor':
      return pick(
        [
          { role: 'Batsman' as const, sub_role: 'Anchor', archetype: 'Anchor' },
          { role: 'Batsman' as const, sub_role: 'Anchor', archetype: 'Anchor, Finisher' },
          { role: 'Batsman' as const, sub_role: 'Anchor', archetype: 'Powerplay Attacker, Anchor' },
          { role: 'Wicketkeeper' as const, sub_role: 'Anchor', archetype: 'Wicketkeeper, Anchor' },
        ],
        rng
      );
    case 'Finisher':
      return pick(
        [
          { role: 'Batsman' as const, sub_role: 'Finisher', archetype: 'Finisher' },
          { role: 'Batsman' as const, sub_role: 'Finisher', archetype: 'Anchor, Finisher' },
          { role: 'Wicketkeeper' as const, sub_role: 'Finisher', archetype: 'Wicketkeeper, Finisher' },
          { role: 'All-Rounder' as const, sub_role: 'Medium Pacer', archetype: 'All Rounder, Finisher, Medium Pacer' },
          { role: 'All-Rounder' as const, sub_role: 'Off Spinner', archetype: 'All Rounder, Finisher, Off Spinner' },
        ],
        rng
      );
    case 'Wicketkeeper':
      return pick(
        [
          { role: 'Wicketkeeper' as const, sub_role: 'Powerplay Attacker', archetype: 'Wicketkeeper, Powerplay Attacker' },
          { role: 'Wicketkeeper' as const, sub_role: 'Anchor', archetype: 'Wicketkeeper, Anchor' },
          { role: 'Wicketkeeper' as const, sub_role: 'Finisher', archetype: 'Wicketkeeper, Finisher' },
          { role: 'Wicketkeeper' as const, sub_role: 'Anchor', archetype: 'Wicketkeeper, Anchor, Finisher' },
          { role: 'Wicketkeeper' as const, sub_role: 'Powerplay Attacker', archetype: 'Wicketkeeper, Powerplay Attacker, Finisher' },
        ],
        rng
      );
    case 'Medium Pacer':
      return pick(
        [
          { role: 'Bowler' as const, sub_role: 'Medium Pacer', archetype: 'Medium Pacer' },
          { role: 'All-Rounder' as const, sub_role: 'Medium Pacer', archetype: 'All Rounder, Finisher, Medium Pacer' },
          { role: 'All-Rounder' as const, sub_role: 'Medium Pacer', archetype: 'All Rounder, Anchor, Medium Pacer' },
        ],
        rng
      );
    case 'Fast Bowler':
      return pick(
        [
          { role: 'Bowler' as const, sub_role: 'Fast Bowler', archetype: 'Fast Bowler' },
          { role: 'All-Rounder' as const, sub_role: 'Fast Bowler', archetype: 'All Rounder, Fast Bowler' },
          { role: 'All-Rounder' as const, sub_role: 'Fast Bowler', archetype: 'All Rounder, Finisher, Fast Bowler' },
        ],
        rng
      );
    case 'Off Spinner':
      return pick(
        [
          { role: 'Bowler' as const, sub_role: 'Off Spinner', archetype: 'Off Spinner' },
          { role: 'All-Rounder' as const, sub_role: 'Off Spinner', archetype: 'All Rounder, Off Spinner' },
          { role: 'All-Rounder' as const, sub_role: 'Off Spinner', archetype: 'All Rounder, Finisher, Off Spinner' },
        ],
        rng
      );
    case 'Leg Spinner':
      return pick(
        [
          { role: 'Bowler' as const, sub_role: 'Leg Spinner', archetype: 'Leg Spinner' },
          { role: 'All-Rounder' as const, sub_role: 'Leg Spinner', archetype: 'All Rounder, Leg Spinner' },
          { role: 'Bowler' as const, sub_role: 'Leg Spinner', archetype: 'Leg Spinner, Finisher' },
        ],
        rng
      );
    case 'All Rounder':
      return pick(
        [
          { role: 'All-Rounder' as const, sub_role: 'Medium Pacer', archetype: 'All Rounder, Finisher, Medium Pacer' },
          { role: 'All-Rounder' as const, sub_role: 'Off Spinner', archetype: 'All Rounder, Finisher, Off Spinner' },
          { role: 'All-Rounder' as const, sub_role: 'Medium Pacer', archetype: 'All Rounder, Powerplay Attacker, Medium Pacer' },
          { role: 'All-Rounder' as const, sub_role: 'Fast Bowler', archetype: 'All Rounder, Anchor, Fast Bowler' },
          { role: 'All-Rounder' as const, sub_role: 'Leg Spinner', archetype: 'All Rounder, Leg Spinner' },
        ],
        rng
      );
    default: {
      const normalized = formatRoleTags(parseRoleTags(profile));
      return { role: 'Batsman', sub_role: normalized || 'Anchor', archetype: normalized || 'Anchor' };
    }
  }
}

export function getYouthRunwayLabel(age: number, overall: number, potential: number): string {
  if (overall <= 60 || potential <= 67) return 'Low Ceiling';
  if (age <= 19) return '6–8 Yr Runway';
  if (age <= 21) return '4–5 Yr Runway';
  return '1–3 Yr Runway';
}

function generateScoutNameForRegion(
  region: string,
  usedNames: Set<string>,
  rng: () => number
): { name: string; nationality: string; is_overseas: boolean } {
  const isIndia = region === 'India';
  const poolKey = isIndia ? pick(INDIA_NAME_POOL_KEYS, rng) : region;
  const book = REGIONAL_NAMES[poolKey] ?? REGIONAL_NAMES['Mumbai & West India'];

  for (let attempt = 0; attempt < 20; attempt++) {
    const first = pick(book.first, rng);
    const last = pick(book.last, rng);
    const fullName = `${first} ${last}`;
    if (!usedNames.has(fullName)) {
      usedNames.add(fullName);
      return {
        name: fullName,
        nationality: isIndia ? 'India' : region,
        is_overseas: !isIndia,
      };
    }
  }
  const fallback = `${pick(book.first, rng)} ${pick(book.last, rng)} Jr`;
  usedNames.add(fallback);
  return {
    name: fallback,
    nationality: isIndia ? 'India' : region,
    is_overseas: !isIndia,
  };
}

export function generateProspectsForAssignment({
  assignment,
  scout,
  youthAcademyLvl,
  analyticsLvl,
  existingNames,
  rng = Math.random,
}: {
  assignment: ScoutAssignment;
  scout: Coach;
  youthAcademyLvl: number;
  analyticsLvl: number;
  existingNames: Set<string>;
  rng?: () => number;
}): ScoutProspect[] {
  const count = 4 + Math.floor(rng() * 4); // 4 to 7 prospects
  const matchRate = 0.65 + (clamp(scout.experience_num, 1, 5) - 1) * 0.0375; // 65% to 80%

  const baseDudByQuality: Record<number, number> = {
    1: 0.74,
    2: 0.68,
    3: 0.58,
    4: 0.40,
    5: 0.25,
  };
  const dudRate = clamp(
    (baseDudByQuality[clamp(scout.quality_num, 1, 5)] ?? 0.55) - (youthAcademyLvl - 1) * 0.015,
    0.22,
    0.75
  );

  // Build explicit dud mask guaranteeing at least 1 dud per report & proportional mix
  const isDudList: boolean[] = Array.from({ length: count }, () => rng() < dudRate);
  if (!isDudList.some(Boolean)) {
    isDudList[count - 1] = true;
  }
  // Ensure even high-dud reports by low scouts match realistic distribution
  if (scout.quality_num <= 2 && isDudList.filter(Boolean).length < Math.ceil(count * 0.6)) {
    isDudList[0] = true;
    isDudList[1] = true;
  }

  const results: ScoutProspect[] = [];

  for (let i = 0; i < count; i++) {
    const isDud = isDudList[i];
    const { name, nationality, is_overseas } = generateScoutNameForRegion(
      assignment.region,
      existingNames,
      rng
    );

    const requestedProfile =
      rng() < matchRate ? assignment.target_role : pick(TARGET_SCOUT_PROFILES, rng);
    const { role, sub_role, archetype } = mapProfileToRoleAndArchetype(
      requestedProfile,
      rng
    );

    const age = 17 + Math.floor(rng() * 8); // Strictly 17 to 24
    let overall = 55;
    let potential = 63;
    let verdict = 'Below Standard';
    let aiInterest = 0;

    if (isDud) {
      overall = 50 + Math.floor(rng() * 11); // 50–60
      potential = clamp(overall + 4 + Math.floor(rng() * 7), 56, 67);
      verdict = 'Below Standard';
      aiInterest = 0;
    } else if (age <= 19) {
      // Good Young Teens (17-19): 65-70 OVR, 82-93 ceiling, 6-8 yr runway
      overall = 65 + Math.floor(rng() * 6);
      const qBonus = clamp(scout.quality_num - 3, -1, 2);
      potential = clamp(82 + Math.floor(rng() * 11) + qBonus, 82, 93);
      verdict = potential >= 88 ? 'Hidden Gem' : 'Raw Teenager';
      aiInterest =
        overall >= 67 || potential >= 88 ? 2 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 2);
    } else if (age <= 21) {
      // Good Mid-Youth (20-21): 68-72 OVR, 80-89 ceiling, 4-5 yr runway
      overall = 68 + Math.floor(rng() * 5);
      const qBonus = clamp(scout.quality_num - 3, -1, 2);
      potential = clamp(80 + Math.floor(rng() * 9) + qBonus, 80, 89);
      verdict = potential >= 85 ? 'Hidden Gem' : 'Promising Prospect';
      aiInterest = potential >= 84 || overall >= 71 ? 2 + Math.floor(rng() * 2) : 1;
    } else {
      // Good Mature Youth (22-24): 70-75 OVR, 77-84 ceiling, 1-3 yr runway
      overall = 70 + Math.floor(rng() * 6);
      potential = clamp(
        Math.max(overall + 2, 77 + Math.floor(rng() * 8)),
        77,
        84
      );
      verdict = 'Ready-Made Depth';
      aiInterest = overall >= 72 ? 2 + Math.floor(rng() * 3) : Math.floor(rng() * 2);
    }

    // Uncertainty range based on Scout Judgement (quality_num) + Analytics Lab
    let potentialDisplay = `${potential}`;
    if (scout.quality_num <= 3) {
      const lo = clamp(potential - (6 + Math.floor(rng() * 3)), 50, 94);
      const hi = clamp(potential + (5 + Math.floor(rng() * 3)), lo + 4, 98);
      potentialDisplay = `${lo}–${hi}`;
    } else if (scout.quality_num === 4 || analyticsLvl < 4) {
      const lo = clamp(potential - 2, 50, 96);
      const hi = clamp(potential + 2, lo + 2, 99);
      potentialDisplay = `${lo}–${hi}`;
    } else {
      potentialDisplay = `${potential} (Verified)`;
    }

    // Technical attributes derived cleanly from role & overall
    let bat = 45;
    let bowl = 30;
    const field = clamp(overall - 2 + Math.floor(rng() * 10), 50, 92);
    const aggression =
      hasRoleTag(archetype, 'Powerplay Attacker') || hasRoleTag(archetype, 'Finisher')
        ? clamp(78 + Math.floor(rng() * 15), 74, 95)
        : clamp(58 + Math.floor(rng() * 22), 52, 85);

    if (role === 'Batsman' || role === 'Wicketkeeper') {
      bat = clamp(overall + 2 + Math.floor(rng() * 5), 45, 95);
      bowl = clamp(18 + Math.floor(rng() * 22), 12, 45);
    } else if (role === 'Bowler') {
      bat = clamp(24 + Math.floor(rng() * 28), 15, 58);
      bowl = clamp(overall + 2 + Math.floor(rng() * 5), 45, 95);
    } else {
      bat = clamp(overall - 2 + Math.floor(rng() * 6), 45, 90);
      bowl = clamp(overall - 2 + Math.floor(rng() * 6), 45, 90);
    }

    const attributes = ['Team Player', 'Workhorse', 'Big Match Player', 'Aggressive', 'Leader'];
    const specials = [
      'Clean Striker',
      'Yorker Specialist',
      'Boundary Hitter',
      'Wrist Spin Variation',
      'Express Seam',
      'Agile Outfielder',
    ];

    results.push({
      prospect_id: `PROS-${assignment.assignment_id}-${i + 1}`,
      assignment_id: assignment.assignment_id,
      club: assignment.club,
      name,
      nationality,
      is_overseas,
      age,
      role,
      sub_role,
      archetype,
      overall,
      bat,
      bowl,
      field,
      aggression,
      potential,
      potential_display: potentialDisplay,
      attribute: pick(attributes, rng),
      special_attribute: isDud ? '' : pick(specials, rng),
      scout_verdict: verdict,
      ai_interest_count: clamp(aiInterest, 0, 5),
      status: 'UNREVIEWED',
    });
  }

  return results;
}

export const AUCTION_SCOUT_DURATION_DAYS = 20;
export const YOUTH_SCOUT_DURATION_DAYS = 90;

export function analyzeAuctionTeamNeeds(
  userTeam: Team,
  userSquad: Player[]
): {
  needOpener: boolean;
  needAnchor: boolean;
  needFinisher: boolean;
  needWK: boolean;
  needPace: boolean;
  needSpin: boolean;
  needAllRounder: boolean;
  openOsSlots: number;
  summaryNeeds: string[];
} {
  const openerCount = userSquad.filter((p) => hasRoleTag(p, 'Powerplay Attacker')).length;
  const anchorCount = userSquad.filter((p) => hasRoleTag(p, 'Anchor')).length;
  const finisherCount = userSquad.filter((p) => hasRoleTag(p, 'Finisher')).length;
  const wkCount = userSquad.filter(
    (p) => p.role === 'Wicketkeeper' || hasRoleTag(p, 'Wicketkeeper')
  ).length;
  const paceCount = userSquad.filter(
    (p) => hasRoleTag(p, 'Fast Bowler') || hasRoleTag(p, 'Medium Pacer')
  ).length;
  const spinCount = userSquad.filter(
    (p) => hasRoleTag(p, 'Off Spinner') || hasRoleTag(p, 'Leg Spinner')
  ).length;
  const arCount = userSquad.filter((p) => p.role === 'All-Rounder').length;

  const needOpener = openerCount < 3;
  const needAnchor = anchorCount < 2;
  const needFinisher = finisherCount < 3;
  const needWK = wkCount < 2;
  const needPace = paceCount < 6;
  const needSpin = spinCount < 4;
  const needAllRounder = arCount < 4;

  const summaryNeeds: string[] = [];
  if (needWK) summaryNeeds.push('Wicketkeeper');
  if (needOpener) summaryNeeds.push('Powerplay Attacker');
  if (needFinisher) summaryNeeds.push('Finisher');
  if (needPace) summaryNeeds.push('Pace Bowler');
  if (needSpin) summaryNeeds.push('Spinner');
  if (needAllRounder) summaryNeeds.push('All-Rounder');
  if (needAnchor) summaryNeeds.push('Anchor');

  return {
    needOpener,
    needAnchor,
    needFinisher,
    needWK,
    needPace,
    needSpin,
    needAllRounder,
    openOsSlots: Number(userTeam.overseas_slots_available ?? 0),
    summaryNeeds,
  };
}

export function findExistingAuctionScoutTargets({
  scout,
  userTeam,
  userSquad,
  poolPlayers,
  alreadyDiscoveredIds,
  analyticsLvl,
  rng = Math.random,
}: {
  assignment?: Pick<ScoutAssignment, 'region' | 'target_role'>;
  scout: Pick<Coach, 'quality_num' | 'experience_num'>;
  userTeam: Team;
  userSquad: Player[];
  poolPlayers: Player[];
  alreadyDiscoveredIds: Set<string>;
  analyticsLvl: number;
  rng?: () => number;
}): { player: Player; fitReason: string; score: number }[] {
  const needs = analyzeAuctionTeamNeeds(userTeam, userSquad);
  const candidates = poolPlayers.filter(
    (p) =>
      p.club === 'Auction Pool' &&
      !p.is_retired &&
      !alreadyDiscoveredIds.has(p.player_id)
  );
  if (candidates.length === 0) return [];

  const qual = clamp(Number(scout.quality_num || 3), 1, 5);
  const exp = clamp(Number(scout.experience_num || 3), 1, 5);
  const combinedSkill = qual + exp; // 2..10

  // Max 15 players per report; scaled directly by Scout's Judgement + Experience (+1 at high Analytics)
  const desiredCount = clamp(
    6 + Math.round((combinedSkill - 2) * 0.9) + (analyticsLvl >= 4 ? 1 : 0),
    6,
    15
  );
  const targetCount = Math.min(15, candidates.length, desiredCount);

  // At least 60% must be strong OVR / high-potential players; better scouts hit even higher
  const strongShare = clamp(0.62 + (qual - 1) * 0.045 + (exp - 1) * 0.025, 0.6, 0.88);
  const minStrongNeeded = Math.min(targetCount, Math.ceil(targetCount * strongShare));

  const isStrongOvrOrPot = (p: Player): boolean => {
    const ovr = Number(p.overall || 70);
    const pot = Number(p.potential ?? ovr);
    return ovr >= 76 || (p.age <= 24 && pot >= 80) || (ovr >= 73 && pot >= 79);
  };

  const evalEntry = (p: Player) => {
    const ovr = Number(p.overall || 70);
    const pot = Number(p.potential ?? ovr);
    const isYoung = p.age <= 24;
    const isHighPotYoungster = isYoung && pot > 82;
    const isCapped = Boolean(p.is_capped);

    // Judgement drives OVR/potential recognition; Experience drives team-need spotting & sleeper detection
    let score = ovr * (1.8 + qual * 0.14);
    if (ovr >= 82) score += 16 + qual * 2;
    else if (ovr >= 76) score += 9 + qual;
    else if (ovr < 65 && !isHighPotYoungster) score -= 22;

    if (isHighPotYoungster) {
      score += 20 + (pot - 82) * (2.5 + qual * 0.4);
    } else if (isYoung && pot >= 80) {
      score += (pot - 76) * (1.2 + qual * 0.25);
    }

    const needMatches: string[] = [];
    const needBonus = 11 + exp * 2.2;
    if (needs.needWK && (p.role === 'Wicketkeeper' || hasRoleTag(p, 'Wicketkeeper'))) {
      score += needBonus + 3;
      needMatches.push('Wicketkeeper Cover');
    }
    if (needs.needOpener && hasRoleTag(p, 'Powerplay Attacker')) {
      score += needBonus;
      needMatches.push('Powerplay Attacker');
    }
    if (needs.needFinisher && hasRoleTag(p, 'Finisher')) {
      score += needBonus;
      needMatches.push('Finisher Depth');
    }
    if (
      needs.needPace &&
      (hasRoleTag(p, 'Fast Bowler') || hasRoleTag(p, 'Medium Pacer'))
    ) {
      score += needBonus;
      needMatches.push('Pace Attack');
    }
    if (
      needs.needSpin &&
      (hasRoleTag(p, 'Off Spinner') || hasRoleTag(p, 'Leg Spinner'))
    ) {
      score += needBonus;
      needMatches.push('Spin Option');
    }
    if (needs.needAllRounder && p.role === 'All-Rounder') {
      score += needBonus - 1;
      needMatches.push('All-Rounder Balance');
    }
    if (needs.needAnchor && hasRoleTag(p, 'Anchor')) {
      score += needBonus - 2;
      needMatches.push('Middle-Order Anchor');
    }

    if (p.is_overseas && needs.openOsSlots <= 0) {
      score -= 14;
    }

    const noiseSpan = Math.max(2, 13 - combinedSkill);
    score += (rng() - 0.5) * noiseSpan;

    let fitReason = '';
    if (isHighPotYoungster && needMatches.length > 0) {
      fitReason = `Team Fit + High-Pot U24 (${p.age}y)`;
    } else if (isHighPotYoungster) {
      fitReason = `High-Pot Youngster (${p.age}y)`;
    } else if (needMatches.length > 0) {
      fitReason = `Team Fit: ${needMatches[0]}`;
    } else if (ovr >= 82) {
      fitReason = `High-Rated Star (${ovr})`;
    } else if (!isCapped && ovr >= 72) {
      fitReason = `Uncapped Gem`;
    } else {
      fitReason = `${p.is_overseas ? 'OS' : 'Domestic'} ${p.role} Depth`;
    }

    return {
      player: p,
      fitReason,
      score,
      strong: isStrongOvrOrPot(p),
      isYoung,
      isHighPotYoungster,
      isCapped,
    };
  };

  const evaluated = candidates
    .map(evalEntry)
    .sort((a, b) => b.score - a.score || b.player.overall - a.player.overall);

  const selected: typeof evaluated = [];
  const pickedIds = new Set<string>();

  const takeFrom = (predicate: (e: (typeof evaluated)[number]) => boolean, maxToTake = 1) => {
    let taken = 0;
    for (const item of evaluated) {
      if (selected.length >= targetCount || taken >= maxToTake) break;
      if (pickedIds.has(item.player.player_id)) continue;
      if (predicate(item)) {
        selected.push(item);
        pickedIds.add(item.player.player_id);
        taken++;
      }
    }
  };

  // Seed diverse representation across High-Potential Youngsters (POT > 82), Team Needs, OS & Domestic, Capped & Uncapped
  takeFrom((e) => e.isHighPotYoungster, Math.max(2, Math.floor(targetCount * 0.25)));
  takeFrom((e) => e.strong && e.fitReason.startsWith('Team Fit:'), Math.max(2, Math.floor(targetCount * 0.35)));
  if (needs.openOsSlots > 0) {
    takeFrom((e) => e.strong && e.player.is_overseas, Math.max(1, Math.floor(targetCount * 0.2)));
  }
  takeFrom((e) => e.strong && !e.player.is_overseas, Math.max(1, Math.floor(targetCount * 0.2)));

  // Guarantee at least 60%+ strong OVR/potential players
  for (const item of evaluated) {
    const curStrong = selected.filter((s) => s.strong).length;
    if (curStrong >= minStrongNeeded || selected.length >= targetCount) break;
    if (!pickedIds.has(item.player.player_id) && item.strong) {
      selected.push(item);
      pickedIds.add(item.player.player_id);
    }
  }

  // Ensure uncapped + youngster presence in remaining slots, then fill to targetCount (max 15)
  takeFrom((e) => !e.isCapped && e.player.overall >= 68, 2);
  takeFrom((e) => e.isYoung && e.player.overall >= 66, 2);

  for (const item of evaluated) {
    if (selected.length >= targetCount) break;
    if (!pickedIds.has(item.player.player_id)) {
      selected.push(item);
      pickedIds.add(item.player.player_id);
    }
  }

  selected.sort((a, b) => b.player.overall - a.player.overall || b.score - a.score);
  return selected.map(({ player, fitReason, score }) => ({ player, fitReason, score }));
}

export function dispatchScoutAssignmentInDb({
  staffId,
  region,
  targetRole,
  missionType = 'YOUTH',
}: {
  staffId: string;
  region: string;
  targetRole: string;
  missionType?: ScoutMissionType;
}): { ok: boolean; message: string } {
  const state = loadAllStateFromDb();
  const userTeam = state.teams.find((t) => t.team_id === state.manager.club_id);
  if (!userTeam) return { ok: false, message: 'Club not found.' };

  if (missionType === 'AUCTION' && state.season?.auction_completed) {
    return {
      ok: false,
      message: 'This season’s Auction is already complete. Existing-player scouting opens again next cycle.',
    };
  }

  const scout = state.coaches.find(
    (c) => c.staff_id === staffId && c.team === userTeam.team_name && isScoutRole(c.role)
  );
  if (!scout) {
    return { ok: false, message: 'Scout must belong to your staff before dispatching.' };
  }

  const alreadyBusy = state.scoutAssignments.some(
    (a) => a.staff_id === staffId && a.status === 'ACTIVE'
  );
  if (alreadyBusy) {
    return { ok: false, message: `${scout.name} is already on an active scouting assignment.` };
  }

  const missionCost = getScoutAssignmentCost(region, missionType);
  if (userTeam.club_wealth_cr < missionCost) {
    return {
      ok: false,
      message: `Insufficient Ops Budget to dispatch scout to ${region} (need ₹${missionCost.toFixed(
        2
      )} Cr; available ₹${userTeam.club_wealth_cr.toFixed(2)} Cr).`,
    };
  }

  const nextWealth = Number((userTeam.club_wealth_cr - missionCost).toFixed(2));
  executeSql('UPDATE teams SET club_wealth_cr = ? WHERE team_id = ?', [
    nextWealth,
    userTeam.team_id,
  ]);

  const durationDays =
    missionType === 'AUCTION' ? AUCTION_SCOUT_DURATION_DAYS : YOUTH_SCOUT_DURATION_DAYS;
  const startDay = Number(state.season.current_day);
  const returnDay = startDay + durationDays;
  const startDate = dayToDateString(startDay, state.season.season_number);
  const returnDate = dayToDateString(returnDay, state.season.season_number);
  const assignmentId = `SCOUT-${scout.staff_id}-${startDay}-${Date.now()}`;

  executeSql(
    `INSERT INTO scout_assignments (assignment_id, staff_id, club, region, target_role, mission_type, start_day, start_date, return_day, return_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
    [
      assignmentId,
      scout.staff_id,
      userTeam.team_name,
      region,
      targetRole,
      missionType,
      startDay,
      startDate,
      returnDay,
      returnDate,
    ]
  );

  return {
    ok: true,
    message:
      missionType === 'AUCTION'
        ? `Dispatched ${scout.name} to scout Auction Pool (${region}, ${targetRole}, -₹${missionCost.toFixed(
            2
          )} Cr). Report due in ${durationDays} days (${returnDate}).`
        : `Dispatched ${scout.name} to ${region} (${targetRole}, -₹${missionCost.toFixed(
            2
          )} Cr Ops Budget). Report due in ${durationDays} days (${returnDate}).`,
  };
}

export function processCompletedScoutAssignmentsForDay({
  day,
  userClubName,
  rng = Math.random,
}: {
  day: number;
  userClubName: string;
  rng?: () => number;
}): boolean {
  const state = loadAllStateFromDb();
  const dueAssignments = state.scoutAssignments.filter(
    (a) => a.club === userClubName && a.status === 'ACTIVE' && day >= a.return_day
  );
  if (dueAssignments.length === 0) return false;

  const userTeam = state.teams.find((t) => t.team_name === userClubName);
  const userSquad = state.players.filter((p) => p.club === userClubName && !p.is_retired);
  const existingNames = new Set(state.players.map((p) => p.name));
  const alreadyDiscoveredIds = new Set(
    (state.scoutedAuctionPlayers ?? []).map((sp) => sp.player_id)
  );
  let reportArrived = false;

  for (const a of dueAssignments) {
    const scout = state.coaches.find((c) => c.staff_id === a.staff_id);
    if (!scout) {
      executeSql("UPDATE scout_assignments SET status = 'COMPLETED' WHERE assignment_id = ?", [
        a.assignment_id,
      ]);
      continue;
    }

    if (a.mission_type === 'AUCTION') {
      executeSql("UPDATE scout_assignments SET status = 'COMPLETED' WHERE assignment_id = ?", [
        a.assignment_id,
      ]);

      if (!userTeam || state.season?.auction_completed) {
        continue;
      }

      const findings = findExistingAuctionScoutTargets({
        assignment: a,
        scout,
        userTeam,
        userSquad,
        poolPlayers: state.players,
        alreadyDiscoveredIds,
        analyticsLvl: userTeam.analytics_facility_lvl ?? 2,
        rng,
      });

      for (const { player: p, fitReason } of findings) {
        alreadyDiscoveredIds.add(p.player_id);
        const potSnap = p.potential !== null && p.potential !== undefined ? Number(p.potential) : p.overall;
        executeSql(
          `INSERT INTO scouted_auction_players (player_id, assignment_id, club_id, scout_name, fit_reason, potential_snapshot, discovered_day, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'DISCOVERED')
           ON CONFLICT(player_id) DO UPDATE SET
             assignment_id = excluded.assignment_id,
             club_id = excluded.club_id,
             scout_name = excluded.scout_name,
             fit_reason = excluded.fit_reason,
             potential_snapshot = excluded.potential_snapshot,
             discovered_day = excluded.discovered_day,
             status = 'DISCOVERED'`,
          [
            p.player_id,
            a.assignment_id,
            userTeam.team_id,
            scout.name,
            fitReason,
            potSnap,
            day,
          ]
        );
      }

      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
        [
          `auction-scout-${a.assignment_id}-${day}`,
          day,
          `Auction Scout Report Ready: ${scout.name} (${findings.length} Fits Found)`,
          findings.length > 0
            ? `${scout.name} completed the 20-day Auction Pool search (${a.region} • ${a.target_role}).\nDiscovered potential ratings and team-need fits for ${findings.length} players (${findings
                .slice(0, 4)
                .map((f) => `${f.player.name} ${f.player.overall} OVR`)
                .join(', ')}${findings.length > 4 ? '...' : ''}).\n\nReview them in Scouting → Existing Auction Targets to Target or Leave them before Auction Day!`
            : `${scout.name} completed the 20-day Auction Pool search (${a.region} • ${a.target_role}), but no new undiscovered matching targets remained in the Auction Pool.`,
          'SCOUT_REPORT',
          JSON.stringify({ assignment_id: a.assignment_id, mission_type: 'AUCTION' }),
        ]
      );

      reportArrived = true;
      continue;
    }

    const prospects = generateProspectsForAssignment({
      assignment: a,
      scout,
      youthAcademyLvl: userTeam?.youth_academy_lvl ?? 2,
      analyticsLvl: userTeam?.analytics_facility_lvl ?? 2,
      existingNames,
      rng,
    });

    executeSql("UPDATE scout_assignments SET status = 'COMPLETED' WHERE assignment_id = ?", [
      a.assignment_id,
    ]);

    for (const pr of prospects) {
      executeSql(
        `INSERT INTO scout_prospects VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          pr.prospect_id,
          pr.assignment_id,
          pr.club,
          pr.name,
          pr.nationality,
          pr.is_overseas ? 1 : 0,
          pr.age,
          pr.role,
          pr.sub_role,
          pr.archetype,
          pr.overall,
          pr.bat,
          pr.bowl,
          pr.field,
          pr.aggression,
          pr.potential,
          pr.potential_display,
          pr.attribute,
          pr.special_attribute,
          pr.scout_verdict,
          pr.ai_interest_count,
          pr.status,
        ]
      );
    }

    const gemsCount = prospects.filter((p) => p.overall >= 65).length;
    executeSql(
      'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
      [
        `scout-rep-${a.assignment_id}-${day}`,
        day,
        `Scout Report Ready: ${scout.name} Returns from ${a.region}`,
        `${scout.name} completed the 90-day assignment in ${a.region} (${a.target_role}).\nFound ${prospects.length} U24 prospects (${gemsCount} notable prospects, ${prospects.length - gemsCount} below standard). Review them in the Scouting tab — enroll gems in your Youth Academy as Net Practisers, register prospects for the Player Auction, or discard duds before the season ends.`,
        'SCOUT_REPORT',
        JSON.stringify({ assignment_id: a.assignment_id }),
      ]
    );

    reportArrived = true;
  }

  return reportArrived;
}

export function getYouthAcademyCapacity(youthAcademyLvl: number): number {
  const table = [0, 3, 4, 5, 6, 8];
  const lvl = Math.max(1, Math.min(5, Number(youthAcademyLvl) || 1));
  return table[lvl] ?? 4;
}

export function nominateProspectToAuctionInDb(prospectId: string): {
  ok: boolean;
  message: string;
} {
  const row = queryOne<Record<string, unknown>>(
    'SELECT * FROM scout_prospects WHERE prospect_id = ?',
    [prospectId]
  );
  if (!row) return { ok: false, message: 'Prospect record not found.' };
  if (row.status === 'ADDED_TO_AUCTION') {
    return { ok: false, message: `${row.name} is already in the Auction Pool.` };
  }
  if (row.status === 'PROMOTED') {
    return { ok: false, message: `${row.name} was already promoted to the senior squad.` };
  }

  const state = loadAllStateFromDb();
  const seasonNum = Number(state.season?.season_number ?? 1);
  const auctionDone = Boolean(state.season?.auction_completed);

  const newPlayerId = `YTH-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
  const ovr = Number(row.overall);
  const pot = Number(row.potential);
  const age = Number(row.age);
  const basePrice = ovr >= 80 ? 1.0 : ovr >= 72 ? 0.5 : 0.3;
  const hiddenNote = age <= 20 && pot >= 86 ? 'Wonderkid' : 'Normal';
  const jerseyNum = 1 + Math.floor(Math.random() * 98);
  const isCapped = Number(row.is_overseas) || ovr >= 80 ? 1 : 0;

  executeSql(
    `INSERT INTO players VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      newPlayerId,
      row.name,
      row.role,
      row.sub_role,
      row.archetype,
      row.nationality,
      Number(row.is_overseas),
      age,
      'Auction Pool',
      ovr,
      Number(row.bat),
      Number(row.bowl),
      Number(row.field),
      Number(row.aggression),
      pot,
      row.attribute,
      row.special_attribute,
      'Good',
      75,
      7.2,
      58,
      0.0,
      basePrice,
      0,
      'Fit',
      hiddenNote,
      0.85,
      0,
      0,
      0,
      1,
      0,
      99,
      jerseyNum === 69 ? 70 : jerseyNum,
      0,
      0,
      0,
      0,
      0,
      1,
      isCapped,
      0,
      0,
    ]
  );

  executeSql(
    "UPDATE scout_prospects SET status = 'ADDED_TO_AUCTION' WHERE prospect_id = ?",
    [prospectId]
  );
  pruneExcessAuctionPoolPlayersInDb(350);

  const aiInterest = Number(row.ai_interest_count || 0);
  const poolTargetText = auctionDone
    ? `Season ${seasonNum + 1} Auction Pool`
    : 'upcoming Auction Pool';
  return {
    ok: true,
    message: `${row.name} (OVR ${ovr}, Age ${age}) registered for the ${poolTargetText} at ₹${basePrice.toFixed(
      2
    )} Cr base price.${
      aiInterest >= 2 ? ` (${aiInterest} rival scouts also tracking)` : ''
    }`,
  };
}

export function keepProspectInAcademyInDb(prospectId: string): {
  ok: boolean;
  message: string;
} {
  const state = loadAllStateFromDb();
  const userTeam = state.teams.find((t) => t.team_id === state.manager.club_id);
  if (!userTeam) return { ok: false, message: 'Club not found.' };

  const prospect = state.scoutProspects.find((p) => p.prospect_id === prospectId);
  if (!prospect) return { ok: false, message: 'Prospect record not found.' };
  if (prospect.status === 'IN_ACADEMY') {
    return { ok: false, message: `${prospect.name} is already training in your Youth Academy.` };
  }
  if (prospect.status !== 'UNREVIEWED') {
    return { ok: false, message: `${prospect.name} is no longer available to enroll.` };
  }

  const currentAcademy = state.scoutProspects.filter(
    (p) => p.club === userTeam.team_name && p.status === 'IN_ACADEMY'
  );
  const cap = getYouthAcademyCapacity(userTeam.youth_academy_lvl);
  if (currentAcademy.length >= cap) {
    return {
      ok: false,
      message: `Youth Academy Net Practisers full (${currentAcademy.length}/${cap} at Academy Level ${userTeam.youth_academy_lvl}). Upgrade Youth Academy or register/release a net player first.`,
    };
  }

  executeSql("UPDATE scout_prospects SET status = 'IN_ACADEMY' WHERE prospect_id = ?", [
    prospectId,
  ]);
  return {
    ok: true,
    message: `${prospect.name} (${prospect.age}y, ${prospect.overall} OVR) retained in your Youth Academy as a Net Practiser (${currentAcademy.length + 1}/${cap}).`,
  };
}

/**
 * Clears all lingering UNREVIEWED scout-report prospects at season end so players cannot sit
 * in the Scout Report for more than one season:
 * - If rival clubs scouted them (ai_interest_count >= 1) AND they have strong potential (80+),
 *   they are automatically registered for the upcoming Player Auction.
 * - Bad/low-potential or untracked prospects vanish cleanly.
 */
export function expireStaleScoutReportsForSeasonEndInDb(): {
  autoRegistered: { name: string; overall: number; potential: number }[];
  vanishedCount: number;
} {
  const { scoutProspects } = loadAllStateFromDb();
  const unreviewed = scoutProspects.filter((p) => p.status === 'UNREVIEWED');
  const autoRegistered: { name: string; overall: number; potential: number }[] = [];
  let vanishedCount = 0;

  for (const pr of unreviewed) {
    const hasRivalInterest = Number(pr.ai_interest_count || 0) >= 1;
    const hasStrongPotential = Number(pr.potential || 0) >= 80;
    if (hasRivalInterest && hasStrongPotential) {
      const res = nominateProspectToAuctionInDb(pr.prospect_id);
      if (res.ok) {
        autoRegistered.push({
          name: pr.name,
          overall: pr.overall,
          potential: pr.potential,
        });
        continue;
      }
    }
    executeSql("UPDATE scout_prospects SET status = 'DISCARDED' WHERE prospect_id = ?", [
      pr.prospect_id,
    ]);
    vanishedCount++;
  }

  return { autoRegistered, vanishedCount };
}

export function progressAcademyProspectsInDb({
  teams,
  coaches,
  rng = Math.random,
}: {
  teams: Team[];
  coaches: Coach[];
  rng?: () => number;
}): {
  grownCount: number;
  names: string[];
  graduatedToAuction: { name: string; overall: number; basePriceCr: number }[];
} {
  const { scoutProspects } = loadAllStateFromDb();
  const academyList = scoutProspects.filter((p) => p.status === 'IN_ACADEMY');
  if (academyList.length === 0) {
    return { grownCount: 0, names: [], graduatedToAuction: [] };
  }

  const teamByName = new Map(teams.map((t) => [t.team_name, t]));
  let grownCount = 0;
  const names: string[] = [];
  const graduatedToAuction: { name: string; overall: number; basePriceCr: number }[] = [];

  for (const pr of academyList) {
    const team = teamByName.get(pr.club);
    const academyLvl = team?.youth_academy_lvl ?? 2;
    const trainingLvl = team?.training_facility_lvl ?? 2;
    const clubCoaches = coaches.filter((c) => c.team === pr.club);
    const headQ = clubCoaches.find((c) => c.role === 'Head Coach')?.quality_num ?? 3;

    const nextAge = pr.age + 1;
    let delta = 0;
    const gap = Math.max(0, pr.potential - pr.overall);
    if (gap > 0 && pr.age <= 25) {
      const academyBoost = (academyLvl - 1) * 0.45 + (trainingLvl - 1) * 0.3;
      const coachBoost = (headQ - 3) * 0.35;
      if (pr.age <= 21) {
        const raw = 2.4 + academyBoost + coachBoost + rng() * 1.1;
        delta = Math.min(gap, Math.max(2, Math.min(5, Math.round(raw))));
      } else if (pr.age <= 24) {
        const raw = 1.4 + academyBoost * 0.7 + coachBoost * 0.6 + rng() * 0.9;
        delta = Math.min(gap, Math.max(1, Math.min(3, Math.round(raw))));
      } else if (rng() < 0.45) {
        delta = 1;
      }
    }

    const nextOvr = Math.min(99, pr.overall + delta);
    let nextBat = pr.bat;
    let nextBowl = pr.bowl;
    let nextField = pr.field;
    if (delta > 0) {
      grownCount++;
      names.push(`${pr.name} (${pr.overall}->${nextOvr})`);
      if (pr.role === 'Batsman' || pr.role === 'Wicketkeeper') {
        nextBat = Math.min(99, pr.bat + delta + 1);
      } else if (pr.role === 'Bowler') {
        nextBowl = Math.min(99, pr.bowl + delta + 1);
      } else {
        nextBat = Math.min(99, pr.bat + delta);
        nextBowl = Math.min(99, pr.bowl + delta);
      }
      nextField = Math.min(99, pr.field + Math.max(0, Math.round(delta * 0.6)));
    }

    const nextVerdict =
      nextOvr >= 72
        ? 'Ready-Made Depth'
        : pr.potential >= 84
        ? 'Hidden Gem'
        : nextOvr >= 64
        ? 'Promising Prospect'
        : pr.scout_verdict;

    executeSql(
      'UPDATE scout_prospects SET age = ?, overall = ?, bat = ?, bowl = ?, field = ?, scout_verdict = ? WHERE prospect_id = ?',
      [nextAge, nextOvr, nextBat, nextBowl, nextField, nextVerdict, pr.prospect_id]
    );

    if (nextOvr >= 80) {
      const regRes = nominateProspectToAuctionInDb(pr.prospect_id);
      if (regRes.ok) {
        graduatedToAuction.push({
          name: pr.name,
          overall: nextOvr,
          basePriceCr: nextOvr >= 80 ? 1.0 : 0.5,
        });
      }
    }
  }

  return { grownCount, names, graduatedToAuction };
}

export function discardScoutProspectInDb(prospectId: string): {
  ok: boolean;
  message: string;
} {
  executeSql("UPDATE scout_prospects SET status = 'DISCARDED' WHERE prospect_id = ?", [
    prospectId,
  ]);
  return { ok: true, message: 'Prospect removed from scouting shortlist.' };
}
