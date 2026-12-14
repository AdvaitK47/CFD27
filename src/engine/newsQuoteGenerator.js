// @ts-nocheck

const recentPlayerIds = [];
const recentStaffIds = [];
const recentSubIds = [];

function recordAndPick(candidateGroups, historyArr) {
  let pool = [];
  for (const group of candidateGroups) {
    const unused = group.filter((c) => !historyArr.includes(c.id));
    if (unused.length > 0) {
      pool = unused;
      break;
    }
  }
  if (pool.length === 0) {
    pool = candidateGroups.find((g) => g.length > 0) || [];
  }
  const pick = pool[Math.floor(Math.random() * pool.length)];
  historyArr.push(pick.id);
  if (historyArr.length > 10) {
    historyArr.shift();
  }
  return pick;
}

function getPlayerContext(player) {
  if (player.morale < 30 || player.wantsToLeave) return 'unhappy';
  if (player.hidden_note === 'Legend' || player.fan_likeness >= 86) return 'legend';
  if (player.attribute === 'Big Ego') return 'ego';
  if (player.age <= 24 || player.hidden_note === 'Wonderkid') return 'youngster';
  if (player.age >= 32 || player.attribute === 'Calm') return 'veteran';
  return 'standard';
}

const PLAYER_QUOTES = [
  // Release - Legend / Fan Favorite
  { id: 'pq-rel-leg-1', event: 'Release', ctx: ['legend'], fn: (p, t) => `"Leaving ${t.team_name} breaks my heart a little, honestly. Those nights under the lights at ${t.home_ground} will stay with me forever."` },
  { id: 'pq-rel-leg-2', event: 'Release', ctx: ['legend'], fn: (p, t) => `"I thought I'd finish my career in ${t.short_code} colors, but franchise cricket moves fast. Thank you to every single supporter who chanted my name."` },
  { id: 'pq-rel-leg-3', event: 'Release', ctx: ['legend'], fn: (p, t) => `"Management chose a different direction, and while it stings, I still have plenty of match-winning overs and runs left in me."` },

  // Release - Big Ego
  { id: 'pq-rel-ego-1', event: 'Release', ctx: ['ego'], fn: (p, t) => `"${t.team_name} are going to realize very quickly what they just let walk into the Auction Pool. Somebody is about to get a bargain."` },
  { id: 'pq-rel-ego-2', event: 'Release', ctx: ['ego'], fn: (p, t) => `"Big players show up on big stages. If ${t.short_code} couldn't build around me, nine other franchises certainly will."` },

  // Release - Youngster
  { id: 'pq-rel-yng-1', event: 'Release', ctx: ['youngster'], fn: (p, t) => `"Grateful to ${t.team_name} for the dressing room lessons, now I'm hungry to find a XI where I can play every match and prove myself."` },
  { id: 'pq-rel-yng-2', event: 'Release', ctx: ['youngster'], fn: (p, t) => `"Being released is fuel for the nets. Next time I walk out against ${t.short_code}, I want to make a real statement."` },

  // Release - Unhappy
  { id: 'pq-rel-unh-1', event: 'Release', ctx: ['unhappy'], fn: (p, t) => `"Honestly, it's a relief. The dressing room vibe wasn't working for anyone, and a clean break is the best outcome for both sides."` },
  { id: 'pq-rel-unh-2', event: 'Release', ctx: ['unhappy'], fn: (p, t) => `"I needed a fresh environment to enjoy my cricket again. Time to hit reset and look ahead to Auction Day."` },

  // Release - Veteran / Standard
  { id: 'pq-rel-vet-1', event: 'Release', ctx: ['veteran', 'standard'], fn: (p, t) => `"Purely a salary-cap decision — no hard feelings toward ${t.team_name}. Looking forward to seeing where the hammer falls next."` },
  { id: 'pq-rel-vet-2', event: 'Release', ctx: ['veteran', 'standard'], fn: (p, t) => `"Top-tier T20 rosters require tough purse calls. Wishing the ${t.short_code} boys a great campaign ahead."` },
  { id: 'pq-rel-std-3', event: 'Release', ctx: ['standard', 'veteran'], fn: (p, t) => `"I'm sharpening my white-ball game every morning. Whoever picks me up gets a hungry competitor ready for 20 overs of pressure."` },
  { id: 'pq-rel-std-4', event: 'Release', ctx: ['standard', 'youngster'], fn: (p, t) => `"Every chapter ends for a reason. I'm backing my ${p.archetype} skills to spark a bidding war when the auction gavel drops."` },
  { id: 'pq-rel-std-5', event: 'Release', ctx: ['standard', 'veteran'], fn: (p, t) => `"My suitcase is packed and my bat is knocked in. Leaving ${t.short_code} just opens the door to a new challenge."` },

  // Standard Trade
  { id: 'pq-trd-1', event: 'Standard Trade', ctx: ['legend', 'veteran'], fn: (p, t) => `"Joining ${t.team_name} is a massive honor. The ambition in this camp matches my hunger to lift another trophy."` },
  { id: 'pq-trd-2', event: 'Standard Trade', ctx: ['ego'], fn: (p, t) => `"${t.team_name} wanted a match-winner who owns the crunch overs, and that's exactly why I'm here."` },
  { id: 'pq-trd-3', event: 'Standard Trade', ctx: ['youngster'], fn: (p, t) => `"Walking into the ${t.short_code} dressing room at my age is a dream. Can't wait to learn from the seniors and win games."` },
  { id: 'pq-trd-4', event: 'Standard Trade', ctx: ['unhappy'], fn: (p, t) => `"Getting this trade across the line to ${t.team_name} gives me a massive lift. I feel valued again."` },
  { id: 'pq-trd-5', event: 'Standard Trade', ctx: ['standard', 'veteran'], fn: (p, t) => `"Really excited to wear the ${t.short_code} kit and feed off the electric atmosphere at ${t.home_ground}."` },
  { id: 'pq-trd-6', event: 'Standard Trade', ctx: ['standard', 'legend'], fn: (p, t) => `"The tactical vision at ${t.team_name} sold me immediately. Let's go chase silverware together."` },
  { id: 'pq-trd-7', event: 'Standard Trade', ctx: ['standard', 'youngster'], fn: (p, t) => `"Putting on the ${t.team_name} badge feels special. I'm ready to impact games right from Match 1."` },
  { id: 'pq-trd-8', event: 'Standard Trade', ctx: ['standard', 'veteran'], fn: (p, t, s) => `"Grateful for my time with ${s?.short_code || 'my former side'}, but when ${t.team_name} call with a clear role, you jump at it."` },
  { id: 'pq-trd-9', event: 'Standard Trade', ctx: ['standard', 'ego'], fn: (p, t) => `"Expect fireworks at ${t.home_ground} this season — ${t.short_code} brought me in to win tight games."` },

  // Shock Rival Trade
  { id: 'pq-shk-1', event: 'Shock Rival Trade', ctx: ['legend', 'ego', 'standard', 'veteran', 'youngster', 'unhappy'], fn: (p, t, s) => `"I know this move from ${s?.short_code || 'my old club'} to ${t.team_name} will rattle plenty of cages — that's what makes rivalry nights unforgettable."` },
  { id: 'pq-shk-2', event: 'Shock Rival Trade', ctx: ['legend', 'ego', 'standard', 'veteran', 'youngster', 'unhappy'], fn: (p, t) => `"Nobody in the league saw this deal coming, not even me two days ago. Now I bleed ${t.short_code} colors."` },
  { id: 'pq-shk-3', event: 'Shock Rival Trade', ctx: ['ego', 'legend', 'standard'], fn: (p, t) => `"Blockbuster switches happen when two clubs dare to negotiate. I'm thrilled to join ${t.team_name} and silence the doubters."` },

  // Transfer Request
  { id: 'pq-req-1', event: 'Transfer Request', ctx: ['unhappy', 'ego', 'legend', 'standard', 'veteran', 'youngster'], fn: (p, t) => `"When trust between player and dressing room breaks down at ${t.team_name}, staying quiet helps nobody. I need a move."` },
  { id: 'pq-req-2', event: 'Transfer Request', ctx: ['unhappy', 'ego', 'legend', 'standard', 'veteran', 'youngster'], fn: (p, t) => `"I've asked the ${t.short_code} board for an immediate release or trade. My focus is playing fearless cricket somewhere I'm backed."` },
  { id: 'pq-req-3', event: 'Transfer Request', ctx: ['unhappy', 'ego', 'legend', 'standard', 'veteran', 'youngster'], fn: (p, t) => `"It wasn't an easy letter to hand in, but my form and happiness matter. I hope ${t.team_name} respect my wish to depart."` },

  // All-Cash Sale (User sells a player for cash)
  { id: 'pq-sale-1', event: 'Cash Sale', ctx: ['legend', 'ego', 'standard', 'veteran', 'youngster', 'unhappy'], fn: (p, t, s) => `"Leaving ${t.team_name} after those loud nights at ${t.home_ground} is emotional, but joining ${s?.team_name || 'my new side'} opens an exciting new chapter."` },
  { id: 'pq-sale-2', event: 'Cash Sale', ctx: ['legend', 'ego', 'standard', 'veteran', 'youngster', 'unhappy'], fn: (p, t) => `"Thank you to the ${t.short_code} faithful for every cheer. When an all-cash bid lands at this scale, cricket becomes business."` },
  { id: 'pq-sale-3', event: 'Cash Sale', ctx: ['legend', 'ego', 'standard', 'veteran', 'youngster', 'unhappy'], fn: (p, t, s) => `"I gave everything for the ${t.short_code} crest. Now I'm ready to test myself in ${s?.short_code || 'new'} colors."` },
];

const STAFF_QUOTES = [
  { id: 'sq-rel-1', event: 'Release', fn: (p, t) => `"Releasing ${p.name} wasn't taken lightly, but freeing ₹${p.current_salary_cr.toFixed(2)} Cr gives our war-chest serious firepower for the rebuild."` },
  { id: 'sq-rel-2', event: 'Release', fn: (p, t) => `"Salary-cap management wins championships before a ball is bowled. That ₹${p.current_salary_cr.toFixed(2)} Cr space lets ${t.short_code} plug two key roles."` },
  { id: 'sq-rel-3', event: 'Release', fn: (p, t) => `"We thank ${p.name} for the shift, yet evolving our T20 balance meant making a ruthless financial call today."` },
  { id: 'sq-rel-4', event: 'Release', fn: (p, t) => `"Our remaining purse now sits at ₹${t.remaining_purse_cr.toFixed(2)} Cr — we are positioned aggressively for trades and Auction Day."` },
  { id: 'sq-rel-5', event: 'Release', fn: (p, t) => `"Squads can't stand still in modern T20. Moving on from a ₹${p.current_salary_cr.toFixed(2)} Cr contract keeps ${t.team_name} agile."` },
  { id: 'sq-rel-6', event: 'Release', fn: (p, t) => `"You don't earn ₹${t.remaining_purse_cr.toFixed(2)} Cr of auction flexibility without making tough, unsentimental roster cuts."` },

  { id: 'sq-trd-1', event: 'Standard Trade', fn: (p, t) => `"We identified ${p.name} weeks ago as the exact ${p.archetype} piece missing from our Playing XI jigsaw."` },
  { id: 'sq-trd-2', event: 'Standard Trade', fn: (p, t) => `"Negotiations took patience, yet bringing ${p.overall}-rated quality like ${p.name} into ${t.home_ground} lifts the whole squad."` },
  { id: 'sq-trd-3', event: 'Standard Trade', fn: (p, t) => `"${p.name} gives us tactical flexibility across phases — exactly what ${t.team_name} need for a deep playoff run."` },
  { id: 'sq-trd-4', event: 'Standard Trade', fn: (p, t) => `"We backed our analytics and valuation model on ${p.name}. Fans will love watching them in ${t.short_code} colors."` },
  { id: 'sq-trd-5', event: 'Standard Trade', fn: (p, t) => `"Our scouting department tracked ${p.name}'s ${p.archetype} numbers all winter. This deal strengthens our spine immediately."` },
  { id: 'sq-trd-6', event: 'Standard Trade', fn: (p, t) => `"Great squads are built through decisive mid-window moves. Adding ${p.name} keeps ${t.team_name} ahead of the curve."` },

  { id: 'sq-shk-1', event: 'Shock Rival Trade', fn: (p, t, s) => `"Doing business with ${s?.team_name || 'fierce rivals'} is never straightforward, which makes landing ${p.name} one of the boldest coups in franchise history."` },
  { id: 'sq-shk-2', event: 'Shock Rival Trade', fn: (p, t) => `"Everyone laughed when we picked up the phone for ${p.name}. Tonight, ${t.team_name} just shifted the entire league's balance of power."` },
  { id: 'sq-shk-3', event: 'Shock Rival Trade', fn: (p, t) => `"Bold franchises take 1% swings when the upside is championship-caliber. Welcome to ${t.short_code}, ${p.name}."` },

  { id: 'sq-req-1', event: 'Transfer Request', fn: (p, t) => `"We've received ${p.name}'s request formally. Whether we approve a release or hold firm, ${t.team_name}'s badge comes first."` },
  { id: 'sq-req-2', event: 'Transfer Request', fn: (p, t) => `"Dressing room friction happens under high pressure. We'll weigh up squad depth and purse impact before responding."` },
  { id: 'sq-req-3', event: 'Transfer Request', fn: (p, t) => `"No player is forced to stay without consequence, yet we won't weaken ${t.short_code} carelessly either. Decision coming via Inbox."` },

  { id: 'sq-sale-1', event: 'Cash Sale', fn: (p, t, s, c) => `"Letting ${p.name} go in a ₹${(c ?? p.current_salary_cr).toFixed(2)} Cr all-cash move gives ${t.team_name} immense purse flexibility."` },
  { id: 'sq-sale-2', event: 'Cash Sale', fn: (p, t) => `"We build rosters over cycles. Banking that war-chest lets ${t.short_code} attack multiple targets next."` },
  { id: 'sq-sale-3', event: 'Cash Sale', fn: (p, t) => `"Tough calls define winning front offices. We wish ${p.name} well while backing ${t.team_name}'s depth."` },
];

const SUB_HEADLINES = [
  { id: 'sh-rel-backlash-1', type: 'rel_backlash', fn: (p, t) => `Outrage among ${t.team_name} supporters as fan-favorite ${p.name} (${p.overall} OVR) is shown the exit!` },
  { id: 'sh-rel-backlash-2', type: 'rel_backlash', fn: (p, t) => `Shockwaves outside ${t.home_ground} as ${t.short_code} fans question releasing icon ${p.name}.` },
  { id: 'sh-rel-smart-1', type: 'rel_smart', fn: (p, t) => `Savvy cap play: ${t.team_name} fans praise smart business after freeing ₹${p.current_salary_cr.toFixed(2)} Cr from ${p.name}'s contract.` },
  { id: 'sh-rel-smart-2', type: 'rel_smart', fn: (p, t) => `${t.team_name} trim wage bill by ₹${p.current_salary_cr.toFixed(2)} Cr as ${p.name} heads to the Auction Pool.` },
  { id: 'sh-rel-std-1', type: 'rel_std', fn: (p, t) => `${t.team_name} clear squad space and ₹${p.current_salary_cr.toFixed(2)} Cr purse ahead of Trade & Auction battles.` },
  { id: 'sh-rel-std-2', type: 'rel_std', fn: (p, t) => `Mixed reaction in ${t.short_code} camp as ${p.archetype} ${p.name} departs before the season.` },
  { id: 'sh-rel-std-3', type: 'rel_std', fn: (p, t) => `${t.short_code} reshape their roster depth after parting ways with ${p.name}.` },

  { id: 'sh-trd-1', type: 'trd_std', fn: (p, t, s) => `${t.team_name} supporters celebrate landing ${p.archetype} star ${p.name} from ${s?.team_name || 'rivals'}.` },
  { id: 'sh-trd-2', type: 'trd_std', fn: (p, t) => `Major squad upgrade for ${t.team_name} as ${p.overall}-rated ${p.name} bolsters the Playing XI.` },
  { id: 'sh-trd-3', type: 'trd_std', fn: (p, t, s) => `Clever swap completed: ${t.short_code} outmaneuver rivals to secure ${p.name} from ${s?.short_code || 'opponents'}.` },
  { id: 'sh-trd-4', type: 'trd_std', fn: (p, t) => `High optimism at ${t.home_ground} as ${p.name} links up with ${t.team_name}.` },
  { id: 'sh-trd-5', type: 'trd_std', fn: (p, t) => `Deadline fireworks: ${t.short_code} lock in ${p.archetype} weapon ${p.name}.` },

  { id: 'sh-shk-1', type: 'trd_shock', fn: (p, t, s) => `EARTHQUAKE IN T20 CRICKET! ${t.team_name} pull off an impossible rivalry heist to snatch ${p.name} from ${s?.team_name}!` },
  { id: 'sh-shk-2', type: 'trd_shock', fn: (p, t, s) => `Stunned silence in ${s?.short_code || 'rival'} camp as ${p.name} crosses bitter rivalry lines to join ${t.team_name}!` },
  { id: 'sh-shk-3', type: 'trd_shock', fn: (p, t) => `1-in-100 blockbuster lands! ${t.team_name} fans erupt in disbelief over the signing of ${p.name}.` },

  { id: 'sh-req-1', type: 'req', fn: (p, t) => `Crisis talks at ${t.team_name} after ${p.name}'s morale (${p.morale}%) and fan standing (${p.fan_likeness}%) collapse.` },
  { id: 'sh-req-2', type: 'req', fn: (p, t) => `Will the ${t.short_code} board grant ${p.name}'s exit or force them to stay with a performance cloud?` },
  { id: 'sh-req-3', type: 'req', fn: (p, t) => `Dressing room tension boils over at ${t.home_ground} as ${p.name} demands a swift transfer.` },

  { id: 'sh-sale-backlash-1', type: 'sale_backlash', fn: (p, t) => `${t.team_name} supporters debate cashing in on fan-favorite ${p.name} despite the massive purse boost.` },
  { id: 'sh-sale-smart-1', type: 'sale_smart', fn: (p, t, s, c) => `${t.team_name} fans praise smart business as ₹${(c ?? p.current_salary_cr).toFixed(2)} Cr war-chest arrives from ${s?.short_code || 'rivals'}.` },
  { id: 'sh-sale-smart-2', type: 'sale_smart', fn: (p, t) => `Rebuild firepower: ${t.short_code} strengthen their remaining purse with disciplined all-cash trade.` },
];

export function generateCricketDailyCopy({
  eventType,
  player,
  primaryTeam,
  secondaryTeam = null,
  manager,
  headCoach = null,
  issueNumber = 1,
  cashCr = 0,
}) {
  const ctx = getPlayerContext(player);

  // 1. Player Quote (try strict context, then same event, then any player quote before repeating)
  const playerCtx = PLAYER_QUOTES.filter(
    (q) => q.event === eventType && q.ctx.includes(ctx)
  );
  const playerEvent = PLAYER_QUOTES.filter((q) => q.event === eventType);
  const pickedPlayerQ = recordAndPick(
    [playerCtx, playerEvent, PLAYER_QUOTES],
    recentPlayerIds
  );

  // 2. Interviewee (alternate Director vs Head Coach when Head Coach exists)
  const useCoach = Boolean(headCoach) && issueNumber % 2 === 0;
  const intervieweeName = useCoach ? headCoach.name : manager?.name || 'Director';
  const intervieweeRole = useCoach
    ? `Head Coach (${primaryTeam.short_code})`
    : `Director of Cricket (${primaryTeam.short_code})`;

  const staffEvent = STAFF_QUOTES.filter((q) => q.event === eventType);
  const pickedStaffQ = recordAndPick([staffEvent, STAFF_QUOTES], recentStaffIds);

  // 3. Sub-Headline Fan Reaction
  let subType = 'trd_std';
  if (eventType === 'Release') {
    if (player.overall >= 84 || player.fan_likeness >= 84) subType = 'rel_backlash';
    else if (player.current_salary_cr >= 6 || player.form < 6.5) subType = 'rel_smart';
    else subType = 'rel_std';
  } else if (eventType === 'Cash Sale') {
    if (player.overall >= 85 || player.fan_likeness >= 84) subType = 'sale_backlash';
    else subType = 'sale_smart';
  } else if (eventType === 'Shock Rival Trade') {
    subType = 'trd_shock';
  } else if (eventType === 'Transfer Request') {
    subType = 'req';
  }
  const subTypePool = SUB_HEADLINES.filter((s) => s.type === subType);
  const pickedSub = recordAndPick([subTypePool, SUB_HEADLINES], recentSubIds);

  return {
    playerQuote: pickedPlayerQ.fn(player, primaryTeam, secondaryTeam, cashCr),
    intervieweeName,
    intervieweeRole,
    interviewQuote: pickedStaffQ.fn(player, primaryTeam, secondaryTeam, cashCr),
    subHeadline: pickedSub.fn(player, primaryTeam, secondaryTeam, cashCr),
  };
}
