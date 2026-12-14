import {
  executeSql,
  getCalendarAnchors,
  getRivalryIntensity,
  isTradeWindowOpenDay,
  loadAllStateFromDb,
} from '../db/database.js';
import { computeInternalFairnessScore, computePlayerRosterProfile } from './tradeEngine';

/**
 * Analyzes positional, archetype, and cap gaps for an AI franchise.
 */
export function analyzeTeamGaps(team, squad) {
  const wkCount = squad.filter((p) => p.role === 'Wicketkeeper').length;
  const deathCount = squad.filter((p) => p.archetype === 'Death Bowler').length;
  const spinnerCount = squad.filter(
    (p) => p.archetype === 'Middle-Overs Spinner' || p.archetype === 'Spin All-Rounder'
  ).length;
  const openerCount = squad.filter(
    (p) => p.archetype === 'Powerplay Attacker' || p.sub_role.toLowerCase().includes('opener')
  ).length;
  const paceCount = squad.filter(
    (p) => p.archetype === 'Powerplay Bowler' || p.archetype === 'All-Phase Pace'
  ).length;
  const finisherCount = squad.filter((p) => p.archetype === 'Power Hitter / Finisher').length;

  const avgOvr =
    squad.length > 0 ? squad.reduce((s, p) => s + p.overall, 0) / squad.length : 75;

  const scoreNeedForPlayer = (player) => {
    let score = 0;
    if (player.role === 'Wicketkeeper' && wkCount < 2) score += 20;
    if (player.archetype === 'Death Bowler' && deathCount < 2) score += 17;
    if (
      (player.archetype === 'Middle-Overs Spinner' || player.archetype === 'Spin All-Rounder') &&
      spinnerCount < 2
    ) {
      score += 15;
    }
    if (
      (player.archetype === 'Powerplay Attacker' ||
        player.sub_role.toLowerCase().includes('opener')) &&
      openerCount < 2
    ) {
      score += 14;
    }
    if (
      (player.archetype === 'Powerplay Bowler' || player.archetype === 'All-Phase Pace') &&
      paceCount < 2
    ) {
      score += 13;
    }
    if (player.archetype === 'Power Hitter / Finisher' && finisherCount < 2) score += 12;

    if (player.overall >= avgOvr + 3) score += 14;
    else if (player.overall >= avgOvr - 1) score += 8;

    if (player.age <= 24 && (player.potential ?? 0) >= 83) score += 10;
    if (player.form >= 7.5) score += 8;
    if (team.remaining_purse_cr >= 10 && squad.length < 24) score += 5;
    return score;
  };

  return {
    wkCount,
    deathCount,
    spinnerCount,
    openerCount,
    paceCount,
    finisherCount,
    avgOvr,
    isPurseRich: team.remaining_purse_cr >= 9 && squad.length < 24,
    isCapped: team.remaining_purse_cr < 3.5 && squad.length >= 21,
    scoreNeedForPlayer,
  };
}

/**
 * Selects which players an AI club cuts on Retention Deadline Day (Nov 17),
 * strictly guarding franchise stars via a Hard Untouchable Gate and applying
 * variable release targets (2–10 cuts) across contending vs rebuilding clubs.
 * In Mega Auction seasons (Season 3, 6, ...), AI clubs retain max 6 core stars (<= 4 OS).
 */
export function pickAiRetentionCuts(team, squad, isMegaAuction = false, allTeams = []) {
  if (isMegaAuction) {
    if (squad.length <= 6) return [];

    const rankedForKeep = [...squad].sort((a, b) => {
      const score = (p) => {
        let s = Number(p.overall || 70) * 2.2;
        if (p.recently_acquired) s += 80;
        if (p.hidden_note === 'Legend') s += 14;
        if (p.hidden_note === 'Wonderkid' || (p.age <= 24 && (p.potential ?? 0) >= 86)) s += 16;
        if (p.fan_likeness >= 85) s += 6;
        if (p.age <= 29) s += 8;
        if (p.age >= 35 && p.hidden_note !== 'Legend') s -= 18;
        if (p.wantsToLeave) s -= 25;
        return s;
      };
      return score(b) - score(a);
    });

    const keptIds = new Set();
    let keptOs = 0;

    // Prioritize retaining at least 1 Wicketkeeper among top 6 if squad has a strong one
    const bestWk = rankedForKeep.find(
      (p) => p.role === 'Wicketkeeper' && Number(p.overall) >= 76
    );
    if (bestWk) {
      keptIds.add(bestWk.player_id);
      if (bestWk.is_overseas) keptOs++;
    }

    for (const p of rankedForKeep) {
      if (keptIds.size >= 6) break;
      if (keptIds.has(p.player_id)) continue;
      if (p.is_overseas && keptOs >= 4) continue;
      keptIds.add(p.player_id);
      if (p.is_overseas) keptOs++;
    }

    return squad.filter((p) => !keptIds.has(p.player_id) && !p.recently_acquired);
  }

  if (squad.length <= 15) return [];

  const wkTotal = squad.filter((p) => p.role === 'Wicketkeeper').length;
  const maxCutsAllowed = Math.max(0, squad.length - 15);

  // Protect the club's Top 6 highest-OVR core stars
  const top6Ids = new Set(
    [...squad]
      .sort(
        (a, b) =>
          Number(b.overall || 0) - Number(a.overall || 0) ||
          Number(b.potential || b.overall || 0) - Number(a.potential || a.overall || 0)
      )
      .slice(0, 6)
      .map((p) => p.player_id)
  );

  const isUntouchable = (p) => {
    if (p.wantsToLeave) return false;
    const ovr = Number(p.overall || 70);
    const age = Number(p.age || 25);
    const form = Number(p.form || 7);
    const pot = Number(p.potential || 0);
    const isLegend = p.hidden_note === 'Legend';

    if (top6Ids.has(p.player_id)) return true;
    if (isLegend && !(age >= 38 && form < 6.0)) return true;
    if (Number(p.fan_likeness || 0) >= 84) return true;
    if (p.attribute === 'Leader' && ovr >= 80) return true;
    if (p.hidden_note === 'Wonderkid' || (age <= 23 && pot >= 86)) return true;
    if (p.recently_acquired) return true;
    return false;
  };

  // Determine Contending / Balanced / Rebuilding retention targets (15–19 retained -> 6–10 releases)
  const avgOvr = squad.reduce((s, p) => s + Number(p.overall || 70), 0) / squad.length;
  const highSalaryBloat = squad.filter(
    (p) => Number(p.current_salary_cr || 0) >= 7.0 && Number(p.overall || 70) <= 81
  ).length;

  let rank = 5;
  if (allTeams && allTeams.length > 0) {
    const ordered = [...allTeams].sort(
      (a, b) =>
        Number(b.points || 0) - Number(a.points || 0) ||
        Number(b.club_reputation || 0) - Number(a.club_reputation || 0)
    );
    const idx = ordered.findIndex(
      (t) => t.team_id === team.team_id || t.team_name === team.team_name
    );
    if (idx >= 0) rank = idx + 1;
  }

  const hasPlayedSeason = allTeams.some((t) => Number(t.wins || 0) + Number(t.losses || 0) > 0);
  const isTop3 = hasPlayedSeason ? rank <= 3 : Number(team.club_reputation || 0) >= 92;
  const isBottom3 = hasPlayedSeason ? rank >= 8 : Number(team.club_reputation || 0) <= 84;
  const tightPurse = Number(team.remaining_purse_cr || 0) < 12.5 && highSalaryBloat >= 2;
  const clubSeed = String(team.team_id || team.short_code || 'T')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const eliteOsCount = squad.filter((p) => p.is_overseas && Number(p.overall || 0) >= 83).length;

  let targetRetainedSize;
  let targetRetainedOS;
  if (tightPurse || isBottom3) {
    // Rebuilding / capped-out: keep 15–17 players and 4–5 OS (3–4 open OS slots)
    targetRetainedSize = 15 + (clubSeed % 3);
    targetRetainedOS = 4 + (clubSeed % 2);
  } else if (isTop3 || avgOvr >= 80.5) {
    // Settled contender: keep 18–19 players and 5–6 OS (max 7 only if 7+ elite 83+ OS stars)
    targetRetainedSize = 18 + (clubSeed % 2);
    targetRetainedOS = eliteOsCount >= 7 ? 7 : 5 + (clubSeed % 2);
  } else {
    // Mid-table / balanced: keep 16–18 players and 4–6 OS (2–4 open OS slots)
    targetRetainedSize = 16 + (clubSeed % 3);
    targetRetainedOS = 4 + (clubSeed % 3);
  }

  const targetReleases = Math.min(
    maxCutsAllowed,
    Math.max(6, squad.length - targetRetainedSize)
  );

  const pickedIds = new Set();
  const picks = [];
  let wkLeft = wkTotal;
  let osLeft = squad.filter((p) => p.is_overseas).length;

  // Phase A — Explicit Overseas Slot Clear-Out (free 2–4 OS slots by dropping weakest OS first)
  const osCandidates = squad
    .filter((p) => p.is_overseas && !isUntouchable(p))
    .map((p) => {
      const ovr = Number(p.overall || 70);
      const age = Number(p.age || 25);
      const form = Number(p.form ?? 7.2);
      const sal = Number(p.current_salary_cr || 1);
      const retainVal =
        (p.wantsToLeave ? -200 : 0) +
        ovr * 2.5 +
        form * 2.2 -
        Math.max(0, age - 30) * 2.2 -
        sal * 1.5 -
        (ovr <= 80 ? 15 : 0);
      return { player: p, retainVal };
    })
    .sort((a, b) => a.retainVal - b.retainVal);

  for (const item of osCandidates) {
    if (picks.length >= maxCutsAllowed) break;
    if (osLeft <= targetRetainedOS && !item.player.wantsToLeave) break;
    if (item.player.role === 'Wicketkeeper' && wkLeft <= 1) continue;

    pickedIds.add(item.player.player_id);
    picks.push(item.player);
    osLeft--;
    if (item.player.role === 'Wicketkeeper') wkLeft--;
  }

  // Phase B — Lower-Rated Domestic Bench & Expendables Clear-Out to hit targetRetainedSize
  const getDomesticReleaseScore = (p) => {
    let score = 0;
    const ovr = Number(p.overall || 70);
    const pot = Number(p.potential || 0);
    const age = Number(p.age || 25);
    const form = Number(p.form ?? 7.2);
    const morale = Number(p.morale ?? 75);
    const fan = Number(p.fan_likeness ?? 70);
    const sal = Number(p.current_salary_cr || 0);

    if (p.wantsToLeave) score += 150;
    if (ovr <= 72) score += 55;
    else if (ovr <= 75) score += 42;
    else if (ovr <= 78 && !(age <= 23 && pot >= 84)) score += 22;

    if (form < 6.0) score += 35;
    else if (form < 6.5) score += 24;

    if (morale < 50) score += 26;
    if (fan < 60) score += 22;
    if (sal >= 7.0 && ovr <= 81) score += 26;
    if (age >= 33 && p.hidden_note !== 'Legend') score += 22;

    score += sal * 1.3 - Math.max(0, ovr - 76) * 2.0;
    return score;
  };

  const remainingExpendables = squad
    .filter((p) => !pickedIds.has(p.player_id) && !isUntouchable(p))
    .map((p) => ({ player: p, releaseScore: getDomesticReleaseScore(p) }))
    .filter((item) => item.releaseScore > 0)
    .sort((a, b) => b.releaseScore - a.releaseScore);

  for (const item of remainingExpendables) {
    if (picks.length >= maxCutsAllowed) break;
    if (picks.length >= targetReleases && !item.player.wantsToLeave) break;
    if (item.player.role === 'Wicketkeeper' && wkLeft <= 1) continue;

    pickedIds.add(item.player.player_id);
    picks.push(item.player);
    if (item.player.is_overseas) osLeft--;
    if (item.player.role === 'Wicketkeeper') wkLeft--;
  }

  return picks;
}

/**
 * Generates a realistic incoming AI trade proposal for the User club,
 * offering AI's expendable / neutral fringe players instead of Legends or Wonderkids.
 */
export function pickSmartAiTradeProposalForUser({ day, userClubName, evaluateTradeOffer }) {
  const { teams, players, transferOffers } = loadAllStateFromDb();
  const pendingCount = transferOffers.filter(
    (o) => o.to_club === userClubName && o.status === 'pending'
  ).length;
  if (pendingCount >= 2) return null;

  const userTeam = teams.find((t) => t.team_name === userClubName);
  if (!userTeam) return null;

  const userSquad = players.filter((p) => p.club === userClubName);
  if (userSquad.length <= 16) return null;

  const aiTeams = teams.filter(
    (t) =>
      t.team_name !== userClubName &&
      getRivalryIntensity(t.team_name, userClubName) < 85 &&
      t.remaining_purse_cr >= 2.0
  );
  if (aiTeams.length === 0) return null;

  const sender = aiTeams[(day + aiTeams.length) % aiTeams.length];
  const senderSquad = players.filter((p) => p.club === sender.team_name);
  const gaps = analyzeTeamGaps(sender, senderSquad);

  const userTargets = [...userSquad]
    .filter(
      (p) =>
        p.overall >= 74 &&
        p.overall <= 86 &&
        !p.recently_acquired &&
        p.hidden_note !== 'Legend'
    )
    .sort((a, b) => gaps.scoreNeedForPlayer(b) - gaps.scoreNeedForPlayer(a));

  const target = userTargets[Math.min(day % 3, Math.max(0, userTargets.length - 1))];
  if (!target) return null;

  // Prefer AI's own expendable / fringe / low-morale / low-form players (never Legends/Wonderkids/Fan Favorites)
  const offerPool = [...senderSquad]
    .filter(
      (p) =>
        !p.recently_acquired &&
        p.player_id !== target.player_id &&
        p.is_overseas === target.is_overseas &&
        p.overall >= 70 &&
        p.overall <= 84
    )
    .map((p) => {
      const prof = computePlayerRosterProfile(p);
      return { p, prof };
    })
    .filter(({ prof }) => !prof.isProtectedCore)
    .sort((a, b) => {
      const ovrGapA = Math.abs(a.p.overall - target.overall);
      const ovrGapB = Math.abs(b.p.overall - target.overall);
      return b.prof.clearOutScore - ovrGapB - (a.prof.clearOutScore - ovrGapA);
    });

  const offered = offerPool[0]?.p;
  if (!offered) return null;

  const cashOffer = Number(
    Math.max(0, Math.min(sender.remaining_purse_cr - 0.5, 2.5)).toFixed(1)
  );
  const evalCheck = evaluateTradeOffer({
    buyingTeam: sender,
    sellingTeam: userTeam,
    targetPlayer: target,
    offeredPlayers: [offered],
    cashCr: cashOffer,
    rivalryIntensity: getRivalryIntensity(sender.team_name, userTeam.team_name),
    buyingSquad: senderSquad,
    sellingSquad: userSquad,
  });
  if (!evalCheck.legalityOk || evalCheck.clubScore < 34) return null;

  return { sender, userTeam, target, offered, cashOffer };
}

/**
 * Resolves any active User "Shop / Offer to Clubs" listings whose 1-3 day window arrived.
 */
export function resolveShopListingsForDay({ day, seasonNumber, userClubName, dayToDateString }) {
  const state = loadAllStateFromDb();
  const pendingListings = (state.playerListings || []).filter(
    (l) => !l.resolved && day >= l.resolve_day
  );
  if (pendingListings.length === 0) return false;

  let urgentTriggered = false;
  const userTeam = state.teams.find((t) => t.team_name === userClubName);
  if (!userTeam) return false;

  for (const listing of pendingListings) {
    executeSql('UPDATE player_listings SET resolved = 1 WHERE listing_id = ?', [
      listing.listing_id,
    ]);
    const latest = loadAllStateFromDb();
    const player = latest.players.find(
      (p) => p.player_id === listing.player_id && p.club === userClubName
    );
    if (!player || player.recently_acquired) continue;

    executeSql('UPDATE players SET is_transfer_listed = 0 WHERE player_id = ?', [
      player.player_id,
    ]);

    if (!isTradeWindowOpenDay(day, seasonNumber)) {
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
        [
          `shop-closed-${listing.listing_id}-${day}`,
          day,
          `Transfer Pitch Closed: ${player.name}`,
          `The Trade Window closed before clubs finalized offers for ${player.name}.`,
          'BOARD',
        ]
      );
      urgentTriggered = true;
      continue;
    }

    const prof = computePlayerRosterProfile(player);
    const playerWorth = computeInternalFairnessScore(player);

    // Evaluate all 9 AI clubs for interest
    const bidders = [];
    for (const aiTeam of latest.teams) {
      if (aiTeam.team_name === userClubName) continue;
      const rivalry = getRivalryIntensity(aiTeam.team_name, userClubName);
      if (rivalry >= 80 && !player.wantsToLeave) continue;

      const aiSquad = latest.players.filter((p) => p.club === aiTeam.team_name);
      const canAddWithoutSending =
        aiSquad.length < aiTeam.max_squad_size &&
        (!player.is_overseas || aiTeam.overseas_players < aiTeam.max_overseas);

      // Avoid dumping deeply out-of-form / high-salary aging players unless cheap or top class
      const isOverpricedAging =
        player.age >= 33 && player.current_salary_cr >= 8.0 && player.form < 6.5 && player.overall < 83;
      if (isOverpricedAging && Math.random() < 0.78) continue;
      if (prof.clearOutScore >= 50 && player.current_salary_cr >= 10 && player.overall < 80) continue;

      const gaps = analyzeTeamGaps(aiTeam, aiSquad);
      const needScore = gaps.scoreNeedForPlayer(player) - rivalry * 0.2;
      if (needScore < 6) continue;

      if (listing.mode === 'cash_only') {
        if (!canAddWithoutSending) continue;
        const feeOffer = Number(
          Math.min(
            Math.max(0, aiTeam.remaining_purse_cr - player.current_salary_cr - 0.5),
            Math.max(0.5, playerWorth * 0.65)
          ).toFixed(1)
        );
        if (aiTeam.remaining_purse_cr < player.current_salary_cr + feeOffer) continue;
        bidders.push({
          aiTeam,
          needScore,
          offeredPlayer: null,
          cashOffer: feeOffer,
        });
      } else {
        // Prefer Swap or Cash: pick AI expendable/fringe matching overseas status
        const swapCand = aiSquad
          .filter(
            (p) =>
              !p.recently_acquired &&
              (p.is_overseas === player.is_overseas || canAddWithoutSending) &&
              p.overall >= Math.max(68, player.overall - 8) &&
              p.overall <= player.overall + 3 &&
              !(p.role === 'Wicketkeeper' && gaps.wkCount <= 1)
          )
          .map((p) => ({ p, prof: computePlayerRosterProfile(p) }))
          .filter((x) => !x.prof.isProtectedCore)
          .sort((a, b) => b.prof.clearOutScore - a.prof.clearOutScore)[0]?.p;

        if (!swapCand) {
          if (!canAddWithoutSending) continue;
          const feeOffer = Number(
            Math.min(
              Math.max(0, aiTeam.remaining_purse_cr - player.current_salary_cr - 0.5),
              Math.max(0.5, playerWorth * 0.6)
            ).toFixed(1)
          );
          if (aiTeam.remaining_purse_cr < player.current_salary_cr + feeOffer) continue;
          bidders.push({
            aiTeam,
            needScore,
            offeredPlayer: null,
            cashOffer: feeOffer,
          });
        } else {
          const deltaVal = computeInternalFairnessScore(player) - computeInternalFairnessScore(swapCand);
          const cashOffer = Number(
            Math.max(
              -Math.max(0, userTeam.remaining_purse_cr * 0.4),
              Math.min(Math.max(0, aiTeam.remaining_purse_cr - 0.5), deltaVal * 0.65)
            ).toFixed(1)
          );
          const aiPurseAfter =
            aiTeam.remaining_purse_cr +
            swapCand.current_salary_cr -
            player.current_salary_cr -
            cashOffer;
          if (aiPurseAfter < 0) continue;
          bidders.push({
            aiTeam,
            needScore: needScore + 4,
            offeredPlayer: swapCand,
            cashOffer,
          });
        }
      }
    }

    bidders.sort((a, b) => b.needScore - a.needScore);
    const topBidders = bidders.slice(0, 2);

    if (topBidders.length === 0) {
      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, NULL)',
        [
          `shop-none-${listing.listing_id}-${day}`,
          day,
          `Scout Note: No Bids for ${player.name}`,
          `No clubs showed interest in ${player.name} (${player.overall} OVR, ₹${player.current_salary_cr.toFixed(
            2
          )} Cr) — consider releasing on Retention Day (Nov 17).`,
          'BOARD',
        ]
      );
      urgentTriggered = true;
      continue;
    }

    for (const bid of topBidders) {
      const expiresDay = day + 4;
      const expiresDate = dayToDateString(expiresDay, seasonNumber);
      const offerId = `shop-offer-${day}-${bid.aiTeam.team_id}-${player.player_id}`;
      const offeredIds = bid.offeredPlayer ? [bid.offeredPlayer.player_id] : [];

      executeSql(
        `INSERT INTO transfer_offers (offer_id, day, from_club, to_club, offered_player_ids, requested_player_id, cash_cr, status, ai_reason, expires_day, expires_on_date, extensions_used, snoozed, counter_json) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, 0, NULL)`,
        [
          offerId,
          day,
          bid.aiTeam.team_name,
          userTeam.team_name,
          JSON.stringify(offeredIds),
          player.player_id,
          bid.cashOffer,
          `Responding to your transfer pitch for ${player.name}.`,
          expiresDay,
          expiresDate,
        ]
      );

      const packageText = bid.offeredPlayer
        ? `${bid.offeredPlayer.name} (${bid.offeredPlayer.role}, ${bid.offeredPlayer.overall} OVR)${
            bid.cashOffer > 0
              ? ` + ₹${bid.cashOffer.toFixed(1)} Cr cash`
              : bid.cashOffer < 0
              ? ` (asking ₹${Math.abs(bid.cashOffer).toFixed(1)} Cr from you)`
              : ''
          }`
        : `₹${bid.cashOffer.toFixed(1)} Cr All-Cash`;

      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 0, ?)',
        [
          `msg-${offerId}`,
          day,
          `Transfer Pitch Response: ${bid.aiTeam.short_code} Bid for ${player.name}`,
          `${bid.aiTeam.team_name} submitted an offer of ${packageText} for ${player.name} (OVR ${player.overall}).\nExpires on ${expiresDate}.`,
          'TRADE_OFFER',
          JSON.stringify({ offer_id: offerId }),
        ]
      );
      urgentTriggered = true;
    }
  }

  return urgentTriggered;
}

/**
 * Autonomous Background AI-vs-AI Trade + Clear-Out Release Engine.
 * Runs silently on advancing days during open Trade Windows without blocking Advance >>.
 */
export function runDailyAiVsAiTrades({
  day,
  seasonNumber,
  userClubName,
  executeMutualTradeInDb,
  releasePlayerInDb,
  rng = Math.random,
}) {
  if (!isTradeWindowOpenDay(day, seasonNumber)) return;

  const state = loadAllStateFromDb();
  const anchors = getCalendarAnchors(seasonNumber);

  // Target ~8-14 completed AI-vs-AI trades per season
  const aiDealsThisSeason = state.transferOffers.filter((o) =>
    o.offer_id.startsWith(`ai-s${seasonNumber}-`)
  ).length;

  const nearRetention = day < anchors.RETENTION_DAY && anchors.RETENTION_DAY - day <= 10;
  const nearPreEnd =
    day <= anchors.PRE_TRADE_END_DAY && anchors.PRE_TRADE_END_DAY - day <= 10;
  const nearPostEnd =
    day >= anchors.POST_TRADE_START_DAY &&
    day <= anchors.POST_TRADE_END_DAY &&
    anchors.POST_TRADE_END_DAY - day <= 10;
  const isDeadlineRush = nearRetention || nearPreEnd || nearPostEnd;

  // 1. Mid-window AI Clear-Out Releases (if AI team has bloated roster or deeply unhappy deadwood)
  const midReleasesCount = state.inbox.filter((m) =>
    m.id.startsWith(`ai-rel-s${seasonNumber}-`)
  ).length;
  const releaseChance = isDeadlineRush ? 0.14 : 0.06;
  if (midReleasesCount < 4 && rng() < releaseChance) {
    const aiTeams = state.teams.filter((t) => t.team_name !== userClubName);
    const shuffledTeams = [...aiTeams].sort(() => rng() - 0.5);
    for (const t of shuffledTeams) {
      const sq = state.players.filter((p) => p.club === t.team_name);
      if (sq.length <= 19) continue;
      const wkCount = sq.filter((p) => p.role === 'Wicketkeeper').length;
      const clearPick = sq
        .filter(
          (p) =>
            !p.recently_acquired &&
            !(p.role === 'Wicketkeeper' && wkCount <= 1)
        )
        .map((p) => ({ p, prof: computePlayerRosterProfile(p) }))
        .filter(({ p, prof }) => {
          if (prof.isProtectedCore) return false;
          if (p.wantsToLeave && prof.clearOutScore >= 35) return true;
          if (sq.length >= 24 && prof.clearOutScore >= 34) return true;
          return prof.clearOutScore >= 52;
        })
        .sort((a, b) => b.prof.clearOutScore - a.prof.clearOutScore)[0];

      if (clearPick) {
        const res = releasePlayerInDb(clearPick.p.player_id, 17);
        if (res.ok) {
          executeSql(
            'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 1, NULL)',
            [
              `ai-rel-s${seasonNumber}-${clearPick.p.player_id}-${day}`,
              day,
              `League Release: ${t.short_code} Release ${clearPick.p.name}`,
              `${t.team_name} opted to clear cap space by releasing ${clearPick.p.name} (${clearPick.p.age}y, ₹${clearPick.p.current_salary_cr.toFixed(
                2
              )} Cr) into the Auction Pool.`,
              'RELEASE_NEWS',
            ]
          );
          break;
        }
      }
    }
  }

  // 2. Background AI-vs-AI Trade Roll (~28-35% in tighter Nov 1-Dec 9 Pre-Auction Window, 18-35% Post-Auction, capped at 14/season)
  if (aiDealsThisSeason >= 14) return;
  const inPreAuctionWindow = day <= anchors.PRE_TRADE_END_DAY;
  let tradeChance = inPreAuctionWindow
    ? isDeadlineRush
      ? 0.35
      : 0.28
    : isDeadlineRush
    ? 0.35
    : 0.18;
  if (aiDealsThisSeason >= 10 && !isDeadlineRush) {
    tradeChance = inPreAuctionWindow ? 0.14 : 0.08;
  }
  if (rng() > tradeChance) return;

  const latest = loadAllStateFromDb();
  const aiClubs = latest.teams.filter((t) => t.team_name !== userClubName);
  const shuffledSellers = [...aiClubs].sort(() => rng() - 0.5);

  for (const seller of shuffledSellers) {
    const sellerSquad = latest.players.filter((p) => p.club === seller.team_name);
    if (sellerSquad.length <= 16) continue;
    const sellerGaps = analyzeTeamGaps(seller, sellerSquad);

    // Expendable or unhappy outgoing candidates from seller
    const sellerPool = sellerSquad
      .filter(
        (p) =>
          !p.recently_acquired &&
          !(p.role === 'Wicketkeeper' && sellerGaps.wkCount <= 1)
      )
      .map((p) => ({ p, prof: computePlayerRosterProfile(p) }))
      .filter(({ p, prof }) => !prof.isProtectedCore && (prof.clearOutScore >= 12 || p.wantsToLeave))
      .sort((a, b) => b.prof.clearOutScore - a.prof.clearOutScore);

    if (sellerPool.length === 0) continue;
    const sellPick = sellerPool[Math.min(Math.floor(rng() * 3), sellerPool.length - 1)].p;

    const shuffledBuyers = aiClubs
      .filter((t) => t.team_name !== seller.team_name)
      .sort(() => rng() - 0.5);

    for (const buyer of shuffledBuyers) {
      const rivalry = getRivalryIntensity(seller.team_name, buyer.team_name);
      if (rivalry >= 80 && !sellPick.wantsToLeave) continue;

      const buyerSquad = latest.players.filter((p) => p.club === buyer.team_name);
      const canAddWithoutSending =
        buyerSquad.length < buyer.max_squad_size &&
        (!sellPick.is_overseas || buyer.overseas_players < buyer.max_overseas);

      const buyerGaps = analyzeTeamGaps(buyer, buyerSquad);
      if (buyerGaps.scoreNeedForPlayer(sellPick) < 6) continue;

      // Decide between All-Cash (only if buyer has squad & OS space) vs 1-for-1 Player Swap (+ Cash)
      const tryAllCash =
        canAddWithoutSending && buyerGaps.isPurseRich && buyerSquad.length <= 23 && rng() < 0.45;
      let buyerReturnPlayer = null;
      let cashFromBuyerToSeller = 0;

      if (tryAllCash) {
        const fairCash = Number(
          Math.min(
            Math.max(0.5, buyer.remaining_purse_cr - sellPick.current_salary_cr - 0.5),
            Math.max(0.5, computeInternalFairnessScore(sellPick) * 0.55)
          ).toFixed(1)
        );
        if (buyer.remaining_purse_cr - sellPick.current_salary_cr - fairCash < 0.2) continue;
        cashFromBuyerToSeller = fairCash;
      } else {
        const swapCands = buyerSquad
          .filter(
            (p) =>
              !p.recently_acquired &&
              (p.is_overseas === sellPick.is_overseas || canAddWithoutSending) &&
              !(p.role === 'Wicketkeeper' && buyerGaps.wkCount <= 1) &&
              Math.abs(p.overall - sellPick.overall) <= 7
          )
          .map((p) => ({ p, prof: computePlayerRosterProfile(p) }))
          .filter(({ p, prof }) => {
            // Never swap away Legend/Wonderkid/FanFavorite unless getting equal star
            if (prof.isProtectedCore && sellPick.overall < p.overall + 1) return false;
            return prof.clearOutScore >= 8 || buyerGaps.scoreNeedForPlayer(sellPick) >= 12;
          })
          .sort((a, b) => b.prof.clearOutScore - a.prof.clearOutScore);

        buyerReturnPlayer = swapCands[0]?.p ?? null;
        if (!buyerReturnPlayer) continue;

        const nextBuyerOS =
          buyer.overseas_players + (sellPick.is_overseas ? 1 : 0) - (buyerReturnPlayer.is_overseas ? 1 : 0);
        const nextSellerOS =
          seller.overseas_players - (sellPick.is_overseas ? 1 : 0) + (buyerReturnPlayer.is_overseas ? 1 : 0);
        if (nextBuyerOS > buyer.max_overseas || nextSellerOS > seller.max_overseas) continue;

        const diff =
          computeInternalFairnessScore(sellPick) -
          computeInternalFairnessScore(buyerReturnPlayer);
        cashFromBuyerToSeller = Number(
          Math.max(
            -Math.max(0, seller.remaining_purse_cr * 0.35),
            Math.min(Math.max(0, buyer.remaining_purse_cr * 0.45), diff * 0.5)
          ).toFixed(1)
        );

        const buyerPurseAfter =
          buyer.remaining_purse_cr +
          buyerReturnPlayer.current_salary_cr -
          sellPick.current_salary_cr -
          cashFromBuyerToSeller;
        const sellerPurseAfter =
          seller.remaining_purse_cr +
          sellPick.current_salary_cr -
          buyerReturnPlayer.current_salary_cr +
          cashFromBuyerToSeller;

        if (buyerPurseAfter < 0 || sellerPurseAfter < 0) continue;
      }

      // Execute AI-vs-AI deal cleanly in SQLite
      executeMutualTradeInDb({
        clubA: seller.team_name,
        clubB: buyer.team_name,
        aPlayersOutIds: [sellPick.player_id],
        bPlayersOutIds: buyerReturnPlayer ? [buyerReturnPlayer.player_id] : [],
        cashFromAToBCr: -cashFromBuyerToSeller,
      });

      const dealId = `ai-s${seasonNumber}-${day}-${seller.team_id}-${buyer.team_id}-${Date.now()}`;
      executeSql(
        `INSERT INTO transfer_offers (offer_id, day, from_club, to_club, offered_player_ids, requested_player_id, cash_cr, status, ai_reason, expires_day, expires_on_date, extensions_used, snoozed, counter_json) VALUES (?, ?, ?, ?, ?, ?, ?, 'accepted', ?, ?, '', 0, 0, NULL)`,
        [
          dealId,
          day,
          buyer.team_name,
          seller.team_name,
          JSON.stringify(buyerReturnPlayer ? [buyerReturnPlayer.player_id] : []),
          sellPick.player_id,
          cashFromBuyerToSeller,
          buyerReturnPlayer
            ? `${buyer.short_code} acquired ${sellPick.name} for ${buyerReturnPlayer.name}`
            : `${buyer.short_code} bought ${sellPick.name} for ₹${cashFromBuyerToSeller.toFixed(1)}Cr`,
          day,
        ]
      );

      // Quiet non-interruptive Inbox/Ticker log (is_read = 1 so it NEVER stops Advance >>)
      const wireDesc = buyerReturnPlayer
        ? `${buyer.team_name} signed ${sellPick.name} (${sellPick.overall} OVR) from ${seller.team_name} in exchange for ${buyerReturnPlayer.name}${
            cashFromBuyerToSeller > 0
              ? ` + ₹${cashFromBuyerToSeller.toFixed(1)} Cr`
              : cashFromBuyerToSeller < 0
              ? ` (plus ₹${Math.abs(cashFromBuyerToSeller).toFixed(1)} Cr to ${buyer.short_code})`
              : ''
          }.`
        : `${buyer.team_name} acquired ${sellPick.name} (${sellPick.overall} OVR) from ${seller.team_name} in a ₹${cashFromBuyerToSeller.toFixed(
            1
          )} Cr all-cash deal.`;

      executeSql(
        'INSERT INTO inbox_messages (id, day, title, body, category, is_read, action_payload) VALUES (?, ?, ?, ?, ?, 1, NULL)',
        [
          `wire-${dealId}`,
          day,
          `League Trade: ${sellPick.name} Joins ${buyer.short_code}`,
          wireDesc,
          'BOARD',
        ]
      );

      return {
        seller: seller.team_name,
        buyer: buyer.team_name,
        playerName: sellPick.name,
      };
    }
  }

  return null;
}
