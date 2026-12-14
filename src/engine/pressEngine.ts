import { formatDisplayDate } from '../db/database';
import { generateCricketDailyCopy } from './newsQuoteGenerator';
import { getPlayerJerseyNumber } from './squadEngine';
import type {
  Coach,
  CricketDailyIssue,
  InboxMessage,
  ManagerProfile,
  Player,
  SeasonState,
  Team,
} from '../types/game';

function buildTickerItems(
  teams: Team[],
  inbox: InboxMessage[],
  extraLine?: string
): string[] {
  const items: string[] = [];
  if (extraLine) items.push(extraLine);

  const recentNews = inbox
    .filter((m) => m.category === 'RELEASE_NEWS' || m.category === 'BOARD')
    .slice(0, 3);
  for (const m of recentNews) {
    items.push(`${m.title}: ${m.body.split('\n')[0]}`);
  }

  const topPurses = [...teams]
    .sort((a, b) => b.remaining_purse_cr - a.remaining_purse_cr)
    .slice(0, 4)
    .map((t) => `${t.short_code} Purse ₹${t.remaining_purse_cr.toFixed(2)}Cr`);
  items.push(`PURSE WATCH: ${topPurses.join(' • ')}`);

  return items;
}

export function buildReleaseTabloidIssue({
  player,
  team,
  manager,
  headCoach,
  season,
  teams,
  inbox,
  issueNumber,
}: {
  player: Player;
  team: Team;
  manager: ManagerProfile;
  headCoach?: Coach;
  season: SeasonState;
  teams: Team[];
  inbox: InboxMessage[];
  issueNumber: number;
}): CricketDailyIssue {
  const copy = generateCricketDailyCopy({
    eventType: 'Release',
    player,
    primaryTeam: team,
    manager,
    headCoach: headCoach ?? null,
    issueNumber,
  });

  return {
    id: `press-rel-${player.player_id}-${Date.now()}`,
    issue_number: issueNumber,
    date_display: formatDisplayDate(season.current_date),
    headline: `${team.team_name.toUpperCase()} RELEASE ${player.name.toUpperCase()} (₹${player.current_salary_cr.toFixed(2)} CR FREED)`,
    sub_headline: copy.subHeadline,
    banner_tag: 'RELEASE WIRE',
    is_shock: false,
    player_name: player.name,
    jersey_number: getPlayerJerseyNumber(player),
    club_name: team.team_name,
    club_short: team.short_code,
    primary_color: team.primary_color,
    secondary_color: team.secondary_color,
    player_quote: copy.playerQuote,
    interviewee_name: copy.intervieweeName,
    interviewee_role: copy.intervieweeRole,
    interview_quote: copy.interviewQuote,
    ticker_items: buildTickerItems(
      teams,
      inbox,
      `${team.short_code} released ${player.name} (+₹${player.current_salary_cr.toFixed(2)} Cr Purse)`
    ),
  };
}

export function buildTradeTabloidIssue({
  userTeam,
  counterpartyTeam,
  incomingPlayers,
  outgoingPlayers,
  isShockMove,
  cashCr,
  manager,
  userHeadCoach,
  season,
  teams,
  inbox,
  issueNumber,
}: {
  userTeam: Team;
  counterpartyTeam: Team;
  incomingPlayers: Player[];
  outgoingPlayers: Player[];
  isShockMove: boolean;
  cashCr: number;
  manager: ManagerProfile;
  userHeadCoach?: Coach;
  season: SeasonState;
  teams: Team[];
  inbox: InboxMessage[];
  issueNumber: number;
}): CricketDailyIssue {
  const isIncomingCase = incomingPlayers.length > 0;
  const starIn = [...incomingPlayers].sort((a, b) => b.overall - a.overall)[0];
  const starOut = [...outgoingPlayers].sort((a, b) => b.overall - a.overall)[0];

  const featuredPlayer = isIncomingCase ? starIn : starOut;
  const absCash = Math.abs(cashCr);

  let headline = '';
  let eventType: 'Standard Trade' | 'Shock Rival Trade' | 'Cash Sale' = isShockMove
    ? 'Shock Rival Trade'
    : 'Standard Trade';
  let tickerHighlight = '';

  if (isIncomingCase && starIn) {
    if (outgoingPlayers.length > 0 && absCash > 0) {
      headline = `${userTeam.team_name.toUpperCase()} LAND ${starIn.name.toUpperCase()} IN SWAP + ₹${absCash.toFixed(1)} CR CASH`;
    } else if (outgoingPlayers.length > 0) {
      headline = `${userTeam.team_name.toUpperCase()} LAND ${starIn.name.toUpperCase()} IN BLOCKBUSTER SWAP WITH ${counterpartyTeam.team_name.toUpperCase()}`;
    } else {
      const dealAmount = absCash > 0 ? absCash : starIn.current_salary_cr;
      headline = `${userTeam.team_name.toUpperCase()} SIGN ${starIn.name.toUpperCase()} IN ₹${dealAmount.toFixed(2)} CR ALL-CASH DEAL`;
    }
    tickerHighlight = `DONE DEAL: ${starIn.name} (${starIn.overall} OVR) joins ${userTeam.short_code} from ${counterpartyTeam.short_code}`;
  } else if (starOut) {
    // Case B: All-Cash Sale (User receives cash, 0 incoming players)
    const saleAmount = absCash > 0 ? absCash : starOut.current_salary_cr;
    eventType = 'Cash Sale';
    headline = `${userTeam.team_name.toUpperCase()} CASH IN: ${starOut.name.toUpperCase()} DEPARTS IN ₹${saleAmount.toFixed(2)} CR ALL-CASH DEAL`;
    tickerHighlight = `ALL-CASH SALE: ${userTeam.short_code} cash in ₹${saleAmount.toFixed(2)} Cr as ${starOut.name} joins ${counterpartyTeam.short_code}`;
  }

  const copy = generateCricketDailyCopy({
    eventType,
    player: featuredPlayer,
    primaryTeam: userTeam,
    secondaryTeam: counterpartyTeam,
    manager,
    headCoach: userHeadCoach ?? null,
    issueNumber,
    cashCr: absCash > 0 ? absCash : featuredPlayer.current_salary_cr,
  });

  return {
    id: `press-trd-${featuredPlayer.player_id}-${Date.now()}`,
    issue_number: issueNumber,
    date_display: formatDisplayDate(season.current_date),
    headline,
    sub_headline: copy.subHeadline,
    banner_tag: isShockMove
      ? 'SHOCK BLOCKBUSTER!'
      : isIncomingCase
      ? 'OFFICIAL SIGNING'
      : 'ALL-CASH SALE',
    is_shock: isShockMove,
    player_name: featuredPlayer.name,
    jersey_number: getPlayerJerseyNumber(featuredPlayer),
    club_name: userTeam.team_name,
    club_short: userTeam.short_code,
    primary_color: userTeam.primary_color,
    secondary_color: userTeam.secondary_color,
    player_quote: copy.playerQuote,
    interviewee_name: copy.intervieweeName,
    interviewee_role: copy.intervieweeRole,
    interview_quote: copy.interviewQuote,
    ticker_items: buildTickerItems(teams, inbox, tickerHighlight),
  };
}

export function buildDramaTabloidIssue({
  player,
  team,
  manager,
  headCoach,
  season,
  teams,
  inbox,
  issueNumber,
}: {
  player: Player;
  team: Team;
  manager: ManagerProfile;
  headCoach?: Coach;
  season: SeasonState;
  teams: Team[];
  inbox: InboxMessage[];
  issueNumber: number;
}): CricketDailyIssue {
  const copy = generateCricketDailyCopy({
    eventType: 'Transfer Request',
    player,
    primaryTeam: team,
    manager,
    headCoach: headCoach ?? null,
    issueNumber,
  });

  return {
    id: `press-drm-${player.player_id}-${Date.now()}`,
    issue_number: issueNumber,
    date_display: formatDisplayDate(season.current_date),
    headline: `DRESSING ROOM STORM: ${player.name.toUpperCase()} HANDS IN TRANSFER REQUEST`,
    sub_headline: copy.subHeadline,
    banner_tag: 'DRESSING ROOM CRISIS',
    is_shock: false,
    player_name: player.name,
    jersey_number: getPlayerJerseyNumber(player),
    club_name: team.team_name,
    club_short: team.short_code,
    primary_color: team.primary_color,
    secondary_color: team.secondary_color,
    player_quote: copy.playerQuote,
    interviewee_name: copy.intervieweeName,
    interviewee_role: copy.intervieweeRole,
    interview_quote: copy.interviewQuote,
    ticker_items: buildTickerItems(
      teams,
      inbox,
      `CRISIS: ${player.name} submits formal Trade/Release Request at ${team.short_code}`
    ),
  };
}

export function buildRetirementTabloidIssue({
  player,
  team,
  manager,
  headCoach,
  season,
  teams,
  inbox,
  issueNumber,
}: {
  player: Player;
  team: Team;
  manager: ManagerProfile;
  headCoach?: Coach;
  season: SeasonState;
  teams: Team[];
  inbox: InboxMessage[];
  issueNumber: number;
}): CricketDailyIssue {
  const isLegend = player.hidden_note === 'Legend';
  const useCoach = Boolean(headCoach) && issueNumber % 2 === 1;
  const intervieweeName = useCoach && headCoach ? headCoach.name : manager.name;
  const intervieweeRole =
    useCoach && headCoach
      ? `Head Coach (${team.short_code})`
      : `Director of Cricket (${team.short_code})`;

  const headline = isLegend
    ? `END OF AN ERA: ${team.team_name.toUpperCase()} ICON ${player.name.toUpperCase()} RETIRES AT ${player.age}`
    : `FAREWELL TO A WARRIOR: ${player.name.toUpperCase()} HANGS UP BOOTS AFTER ${team.short_code} STINT`;

  const subHeadline = isLegend
    ? `Teammates and ${team.team_name} supporters pay emotional tribute as a generational franchise great steps away at ${player.overall} OVR.`
    : `${team.team_name} thank ${player.name} (${player.overall} OVR) for years of service as the veteran calls time on an accomplished T20 career.`;

  const playerQuote = isLegend
    ? `"Wearing ${team.team_name} colours in front of these supporters has been the greatest honour of my life. It feels like the right moment to pass the torch to the next generation."`
    : `"I gave everything I had every single time I stepped onto the park for ${team.short_code}. Grateful to the dressing room and fans for unforgettable memories."`;

  const interviewQuote = isLegend
    ? `"You simply cannot replace a legend like ${player.name}. Their standards set the benchmark for every youngster walking into ${team.short_code}."`
    : `"${player.name} leaves behind enormous respect inside our dressing room and frees ₹${player.current_salary_cr.toFixed(
        1
      )} Cr as we plan the next cycle."`;

  return {
    id: `press-ret-${player.player_id}-${Date.now()}`,
    issue_number: issueNumber,
    date_display: formatDisplayDate(season.current_date),
    headline,
    sub_headline: subHeadline,
    banner_tag: 'FAREWELL TRIBUTE',
    is_shock: false,
    is_farewell: true,
    player_name: player.name,
    jersey_number: getPlayerJerseyNumber(player),
    club_name: team.team_name,
    club_short: team.short_code,
    primary_color: team.primary_color,
    secondary_color: team.secondary_color,
    player_quote: playerQuote,
    interviewee_name: intervieweeName,
    interviewee_role: intervieweeRole,
    interview_quote: interviewQuote,
    ticker_items: buildTickerItems(
      teams,
      inbox,
      `FAREWELL TRIBUTE: ${player.name} (${player.age}y, ${player.overall} OVR) retires from ${team.team_name}`
    ),
  };
}

export function buildAuctionTabloidIssue({
  userTeam,
  userSignings,
  topLeagueBuys,
  fallbackUserStar,
  isMegaAuction,
  manager,
  userHeadCoach,
  season,
  teams,
  inbox,
  issueNumber,
}: {
  userTeam: Team;
  userSignings: { player: Player; priceCr: number }[];
  topLeagueBuys: { player: Player; clubName: string; priceCr: number }[];
  fallbackUserStar: Player;
  isMegaAuction: boolean;
  manager: ManagerProfile;
  userHeadCoach?: Coach;
  season: SeasonState;
  teams: Team[];
  inbox: InboxMessage[];
  issueNumber: number;
}): CricketDailyIssue {
  const sortedUser = [...userSignings].sort(
    (a, b) => b.priceCr - a.priceCr || b.player.overall - a.player.overall
  );
  const headlineSigning = sortedUser[0] ?? null;
  const featuredPlayer = headlineSigning?.player ?? fallbackUserStar;
  const useCoach = Boolean(userHeadCoach) && issueNumber % 2 === 1;
  const intervieweeName = useCoach && userHeadCoach ? userHeadCoach.name : manager.name;
  const intervieweeRole =
    useCoach && userHeadCoach
      ? `Head Coach (${userTeam.short_code})`
      : `Director of Cricket (${userTeam.short_code})`;

  const auctionTitle = isMegaAuction ? 'MEGA AUCTION' : 'PLAYER AUCTION';

  const headline = headlineSigning
    ? `${userTeam.team_name.toUpperCase()} WIN BIDDING WAR FOR ${headlineSigning.player.name.toUpperCase()} AT ₹${headlineSigning.priceCr.toFixed(
        2
      )} CR`
    : `${userTeam.team_name.toUpperCase()} LOCK IN DISCIPLINED CORE AS ${auctionTitle} WRAPS UP`;

  const subHeadline = headlineSigning
    ? `${userTeam.short_code} supporters celebrate after securing ${
        headlineSigning.player.archetype
      } ${headlineSigning.player.name} (${headlineSigning.player.overall} OVR) among ${
        userSignings.length
      } new Auction signings.`
    : `${userTeam.team_name} held firm on their retained core at the ${auctionTitle} with ₹${userTeam.remaining_purse_cr.toFixed(
        2
      )} Cr still in reserve ahead of the Trade Window.`;

  const playerQuote = headlineSigning
    ? `"Hearing the hammer fall in ${userTeam.team_name}'s favour gave me chills. I can't wait to walk out at ${userTeam.home_ground} in ${userTeam.short_code} colours!"`
    : `"Our dressing room already trusts the balance we built before the gavel dropped — we're focused on hitting the ground running on Match 1."`;

  const interviewQuote = headlineSigning
    ? `"We walked into the Auction Hall with a clear target list and ${headlineSigning.player.name} was right at the top. Bringing in ${userSignings.length} new faces sharpens our XI for the title push."`
    : `"Staying disciplined when rival paddles went wild protected our structure. We enter the Post-Auction window balanced across pace, spin, and finishing depth."`;

  const topBuyStrings = topLeagueBuys
    .slice(0, 4)
    .map((b) => `${b.player.name} -> ${b.clubName} (₹${b.priceCr.toFixed(2)}Cr)`);

  return {
    id: `press-auc-s${season.season_number}-${Date.now()}`,
    issue_number: issueNumber,
    date_display: formatDisplayDate(season.current_date),
    headline,
    sub_headline: subHeadline,
    banner_tag: isMegaAuction ? 'MEGA AUCTION SPECIAL' : 'AUCTION SPECIAL',
    is_shock: Boolean(headlineSigning && headlineSigning.priceCr >= 12),
    player_name: featuredPlayer.name,
    jersey_number: getPlayerJerseyNumber(featuredPlayer),
    club_name: userTeam.team_name,
    club_short: userTeam.short_code,
    primary_color: userTeam.primary_color,
    secondary_color: userTeam.secondary_color,
    player_quote: playerQuote,
    interviewee_name: intervieweeName,
    interviewee_role: intervieweeRole,
    interview_quote: interviewQuote,
    ticker_items: buildTickerItems(
      teams,
      inbox,
      topBuyStrings.length > 0
        ? `TOP AUCTION BUYS: ${topBuyStrings.join(' • ')}`
        : `${userTeam.short_code} complete ${auctionTitle} (${userSignings.length} signings)`
    ),
  };
}

export function buildChampionsTabloidIssue({
  winnerTeam,
  runnerUpTeam,
  finalScoreline,
  finalMargin,
  momName,
  momSummary,
  orangeCapPlayer,
  orangeCapRuns,
  purpleCapPlayer,
  purpleCapWickets,
  mvpPlayer,
  manager,
  winnerCoach,
  season,
  teams,
  inbox,
  issueNumber,
}: {
  winnerTeam: Team;
  runnerUpTeam: Team;
  finalScoreline: string;
  finalMargin: string;
  momName: string;
  momSummary: string;
  orangeCapPlayer: string;
  orangeCapRuns: number;
  purpleCapPlayer: string;
  purpleCapWickets: number;
  mvpPlayer: string;
  manager: ManagerProfile;
  winnerCoach?: Coach | null;
  season: SeasonState;
  teams: Team[];
  inbox: InboxMessage[];
  issueNumber: number;
}): CricketDailyIssue {
  const starPlayerName = mvpPlayer || momName || orangeCapPlayer || winnerTeam.team_name;
  const intervieweeName =
    winnerTeam.team_id === manager.club_id
      ? manager.name
      : winnerCoach?.name ?? `${winnerTeam.short_code} Skipper`;
  const intervieweeRole =
    winnerTeam.team_id === manager.club_id
      ? `Director of Cricket • ${winnerTeam.short_code}`
      : `Head Coach • ${winnerTeam.short_code}`;

  return {
    id: `press-champ-s${season.season_number}-${Date.now()}`,
    issue_number: issueNumber,
    date_display: formatDisplayDate(season.current_date),
    headline: `${winnerTeam.team_name.toUpperCase()} LIFT IPL SEASON ${season.season_number} TROPHY!`,
    sub_headline: `Title #${winnerTeam.titles_won} sealed after defeating ${runnerUpTeam.team_name} (${finalMargin}) • ${finalScoreline}`,
    banner_tag: 'IPL CHAMPIONS SPECIAL',
    is_shock: true,
    player_name: starPlayerName,
    jersey_number: 1,
    club_name: winnerTeam.team_name,
    club_short: winnerTeam.short_code,
    primary_color: winnerTeam.primary_color,
    secondary_color: winnerTeam.secondary_color,
    player_quote: `"Every drill, every selection call, and every over under pressure led to this night. Winning the championship for ${winnerTeam.team_name} feels unreal!" — ${momName} (${momSummary})`,
    interviewee_name: intervieweeName,
    interviewee_role: intervieweeRole,
    interview_quote: `"We stayed calm through the playoffs and peaked when it mattered most. Bringing Title #${winnerTeam.titles_won} home to ${winnerTeam.home_ground} is a moment our supporters will never forget."`,
    ticker_items: buildTickerItems(
      teams,
      inbox,
      `CHAMPIONS: ${winnerTeam.short_code} beat ${runnerUpTeam.short_code} (${finalMargin}) • Orange Cap: ${orangeCapPlayer} (${orangeCapRuns}) • Purple Cap: ${purpleCapPlayer} (${purpleCapWickets}w)`
    ),
  };
}
