import type { Player, Team } from '../types/game';

export type DealLikelihoodLabel =
  | 'Highly Likely'
  | 'Likely'
  | '50 / 50 — Tough Negotiation'
  | 'Unlikely'
  | 'Highly Unlikely'
  | 'Illegal Roster / Purse';

export interface TradeEvaluation {
  legalityOk: boolean;
  legalityError: string | null;
  clubScore: number;
  playerScore: number;
  dealProbability: number; // 0.01 to 0.96
  likelihoodLabel: DealLikelihoodLabel;
  clubReasons: string[];
  playerReasons: string[];
}

export interface TradeRollOutcome {
  accepted: boolean;
  isShockMove: boolean;
  headline: string;
  quote: string;
}

export interface PlayerRosterProfile {
  isLegend: boolean;
  isWonderkid: boolean;
  isFanFavorite: boolean;
  isProtectedCore: boolean;
  isExpendable: boolean;
  protectionPenalty: number;
  clearOutScore: number;
  netWillingness: number;
  protectionReasons: string[];
  expendableReasons: string[];
}

/**
 * Unified AI Protection & Clear-Out evaluation used across Trade Hub,
 * Counter-Offers, AI-vs-AI Trading, and Retention Deadline AI.
 */
export function computePlayerRosterProfile(player: Player): PlayerRosterProfile {
  const isLegend = player.hidden_note === 'Legend';
  const isWonderkid =
    player.hidden_note === 'Wonderkid' ||
    (player.age <= 24 && (player.potential ?? 0) >= 86);
  const isFanFavorite = player.fan_likeness >= 85;
  const isProtectedCore = isLegend || isWonderkid || isFanFavorite;

  let protectionPenalty = 0;
  const protectionReasons: string[] = [];

  if (isLegend) {
    if (player.age >= 38 && player.form < 6.0) {
      protectionPenalty += 15;
      protectionReasons.push(
        `Veteran Legend (${player.age}y, ${player.form.toFixed(1)} form) — partial rebuild openness.`
      );
    } else {
      protectionPenalty += 30;
      protectionReasons.push('Franchise Legend — requires a blockbuster package.');
    }
  }
  if (isWonderkid) {
    protectionPenalty += 25;
    protectionReasons.push('Protected Wonderkid / high-potential prospect.');
  }
  if (isFanFavorite) {
    protectionPenalty += 20;
    protectionReasons.push(
      `Fan favorite (${player.fan_likeness}% Fan Likeness) — board wary of supporter backlash.`
    );
  }

  let clearOutScore = 0;
  const expendableReasons: string[] = [];

  if (!player.recently_acquired) {
    if (player.age >= 35 && !isLegend) {
      clearOutScore += 32;
      if (player.current_salary_cr >= 8.0) clearOutScore += 10;
      expendableReasons.push(
        `Aging veteran (${player.age}y${player.current_salary_cr >= 8 ? `, ₹${player.current_salary_cr.toFixed(1)}Cr` : ''}) — club open to clearing roster spot.`
      );
    } else if (player.age >= 33 && !isLegend) {
      clearOutScore += 22;
      if (player.current_salary_cr >= 8.0) clearOutScore += 10;
      expendableReasons.push(
        `Senior player (${player.age}y${player.current_salary_cr >= 8 ? `, ₹${player.current_salary_cr.toFixed(1)}Cr` : ''}) — expendable at fair value.`
      );
    }

    if (player.form < 6.0) {
      clearOutScore += 30;
      expendableReasons.push(`Deep form slump (${player.form.toFixed(1)}) makes club eager to sell.`);
    } else if (player.form < 6.5) {
      clearOutScore += 20;
      expendableReasons.push(`Out of form (${player.form.toFixed(1)}) lowers club attachment.`);
    }

    if (player.wantsToLeave) {
      clearOutScore += 35;
      expendableReasons.push('Submitted Transfer Request — club motivated to move on.');
    } else if (player.morale < 45) {
      clearOutScore += 28;
      expendableReasons.push(`Low morale (${player.morale}) increases willingness to deal.`);
    }

    if (player.current_salary_cr >= 7.0 && player.overall < 80) {
      clearOutScore += 18;
      expendableReasons.push(
        `Overpaid fringe contract (₹${player.current_salary_cr.toFixed(1)}Cr for ${player.overall} OVR).`
      );
    }

    if (
      player.morale >= 40 &&
      player.morale <= 65 &&
      player.fan_likeness < 70 &&
      !isLegend &&
      !isWonderkid
    ) {
      clearOutScore += 12;
    }
  }

  return {
    isLegend,
    isWonderkid,
    isFanFavorite,
    isProtectedCore,
    isExpendable: clearOutScore >= 18 && !isProtectedCore,
    protectionPenalty,
    clearOutScore,
    netWillingness: clearOutScore - protectionPenalty,
    protectionReasons,
    expendableReasons,
  };
}

/**
 * Realistic IPL Rupee Valuation (₹0.5 Cr – ₹25.0 Cr) calibrated to actual IPL contract & auction prices.
 * Used internally by trade, cash-offer, and counter-offer engines (never shown as a second price tag in UI).
 */
export function getFairIPLValueCr(player: Player): number {
  const ovr = Number(player.overall || 70);
  const age = Number(player.age || 25);
  const pot = Number(player.potential ?? ovr);
  const isLegend = player.hidden_note === 'Legend';

  let val = 0.5;
  if (ovr >= 90) {
    // 90–92+ OVR: ₹19 – ₹24 Cr
    val = 19.0 + Math.min(1, Math.max(0, (ovr - 90) / 2)) * 5.0;
  } else if (ovr >= 86) {
    // 86–89 OVR: ₹13 – ₹18.5 Cr
    val = 13.0 + ((ovr - 86) / 3) * 5.5;
  } else if (ovr >= 82) {
    // 82–85 OVR: ₹8 – ₹13 Cr
    val = 8.0 + ((ovr - 82) / 3) * 5.0;
  } else if (ovr >= 78) {
    // 78–81 OVR: ₹4 – ₹8 Cr
    val = 4.0 + ((ovr - 78) / 3) * 4.0;
  } else if (ovr >= 74) {
    // 74–77 OVR: ₹1.5 – ₹4 Cr
    val = 1.5 + ((ovr - 74) / 3) * 2.5;
  } else {
    // < 74 OVR: ₹0.5 – ₹1.5 Cr
    val = 0.5 + Math.min(1, Math.max(0, (ovr - 64) / 10)) * 1.0;
  }

  // Youth potential boost (+₹1.5 – ₹4 Cr)
  if (age <= 24 && pot >= 86) {
    val += 1.5 + Math.min(1, (pot - 86) / 6) * 2.5;
  }
  // Aging non-Legend discount (-₹1.5 – ₹4 Cr)
  if (age >= 34 && !isLegend) {
    val -= Math.min(4.0, 1.5 + (age - 34) * 0.8);
  }
  // Poor form / low morale discount (-₹1.5 – ₹3 Cr)
  if (player.wantsToLeave || Number(player.morale ?? 75) < 45 || Number(player.form ?? 7) < 6.4) {
    const slump =
      (player.wantsToLeave ? 1.5 : 0) +
      (Number(player.morale ?? 75) < 45 ? 1.0 : 0) +
      (Number(player.form ?? 7) < 6.4 ? 1.2 : 0);
    val -= Math.min(3.0, Math.max(1.5, slump));
  }
  // Legend premium (+₹3 Cr)
  if (isLegend) {
    val += 3.0;
  }

  return Number(Math.max(0.5, Math.min(25.0, val)).toFixed(2));
}

/**
 * Alias kept for backward compatibility across AI trade callers.
 */
export function computeInternalFairnessScore(player: Player): number {
  return getFairIPLValueCr(player);
}

export interface CounterOfferEvaluation {
  legalityOk: boolean;
  legalityError: string | null;
  aiScore: number;
  likelihoodLabel: DealLikelihoodLabel;
  reasons: string[];
}

/**
 * Evaluates a user's Counter-Offer against an incoming AI Trade Proposal.
 * IPL Salary Cap Rule: No external club-to-club transfer fees — only player contracts (salaries) swap.
 */
export function evaluateCounterOfferForAi({
  aiTeam,
  userTeam,
  aiPlayersOut,
  userPlayersOut,
  rivalryIntensity,
  aiSquad,
  userSquad,
}: {
  aiTeam: Team;
  userTeam: Team;
  aiPlayersOut: Player[];
  userPlayersOut: Player[];
  cashFromAiCr?: number;
  rivalryIntensity: number;
  aiSquad: Player[];
  userSquad: Player[];
}): CounterOfferEvaluation {
  const reasons: string[] = [];
  let legalityOk = true;
  let legalityError: string | null = null;

  if (aiPlayersOut.length === 0 && userPlayersOut.length === 0) {
    legalityOk = false;
    legalityError = 'Select at least one player to trade.';
  } else if (aiPlayersOut.length === 0) {
    legalityOk = false;
    legalityError = `Counter must include at least one player from ${aiTeam.short_code}.`;
  }

  const aiAfterCount = aiSquad.length - aiPlayersOut.length + userPlayersOut.length;
  const userAfterCount = userSquad.length - userPlayersOut.length + aiPlayersOut.length;

  const aiOSDelta =
    userPlayersOut.filter((p) => p.is_overseas).length -
    aiPlayersOut.filter((p) => p.is_overseas).length;
  const aiAfterOS = aiTeam.overseas_players + aiOSDelta;
  const userAfterOS = userTeam.overseas_players - aiOSDelta;

  const aiOutSalary = Number(aiPlayersOut.reduce((s, p) => s + p.current_salary_cr, 0).toFixed(2));
  const userOutSalary = Number(userPlayersOut.reduce((s, p) => s + p.current_salary_cr, 0).toFixed(2));

  // Strict IPL cap invariant: Total Squad Salaries + Remaining Purse === Season Salary Cap
  const aiPurseAfter = Number((aiTeam.remaining_purse_cr + aiOutSalary - userOutSalary).toFixed(2));
  const userPurseAfter = Number((userTeam.remaining_purse_cr + userOutSalary - aiOutSalary).toFixed(2));

  if (legalityOk) {
    if (aiAfterCount > aiTeam.max_squad_size || aiAfterCount < 15) {
      legalityOk = false;
      legalityError = `${aiTeam.short_code} squad size (${aiAfterCount}) must stay between 15 and ${aiTeam.max_squad_size}.`;
    } else if (userAfterCount > userTeam.max_squad_size || userAfterCount < 15) {
      legalityOk = false;
      legalityError = `${userTeam.short_code} squad size (${userAfterCount}) must stay between 15 and ${userTeam.max_squad_size}.`;
    } else if (aiAfterOS > aiTeam.max_overseas) {
      legalityOk = false;
      legalityError = `Exceeds ${aiTeam.short_code} max overseas limit (${aiTeam.max_overseas}).`;
    } else if (userAfterOS > userTeam.max_overseas) {
      legalityOk = false;
      legalityError = `Exceeds ${userTeam.short_code} max overseas limit (${userTeam.max_overseas}).`;
    } else if (aiPurseAfter < 0) {
      legalityOk = false;
      legalityError = `${aiTeam.short_code} lack purse to absorb the ₹${(userOutSalary - aiOutSalary).toFixed(2)} Cr salary difference (short by ₹${Math.abs(aiPurseAfter).toFixed(2)} Cr).`;
    } else if (userPurseAfter < 0) {
      legalityOk = false;
      legalityError = `Insufficient ${userTeam.short_code} purse to absorb the ₹${(aiOutSalary - userOutSalary).toFixed(2)} Cr salary difference (short by ₹${Math.abs(userPurseAfter).toFixed(2)} Cr).`;
    } else if (aiPlayersOut.some((p) => p.recently_acquired)) {
      const locked = aiPlayersOut.find((p) => p.recently_acquired)!;
      legalityOk = false;
      legalityError = `${locked.name} was just signed by ${aiTeam.short_code} and will not be moved immediately.`;
    } else if (userPlayersOut.some((p) => p.recently_acquired)) {
      const locked = userPlayersOut.find((p) => p.recently_acquired)!;
      legalityOk = false;
      legalityError = `${locked.name} is a New Signing — locked until next season.`;
    }
  }

  const aiGivesVal = aiPlayersOut.reduce((s, p) => s + getFairIPLValueCr(p), 0);
  const aiCapReliefWorth =
    userPlayersOut.length === 0
      ? aiOutSalary * (aiTeam.remaining_purse_cr < 15 || aiSquad.length >= 21 ? 1.25 : 0.95)
      : 0;
  const aiGetsVal =
    userPlayersOut.reduce((s, p) => s + getFairIPLValueCr(p), 0) + aiCapReliefWorth;

  const ratio = aiGivesVal > 0 ? aiGetsVal / aiGivesVal : 1;
  let aiScore = 50;
  if (ratio >= 1.5) {
    aiScore = 96;
    reasons.push(`Strong return package makes ${aiTeam.short_code} eager to sign off.`);
  } else if (ratio >= 1.2) {
    aiScore = 76 + ((ratio - 1.2) / 0.3) * 18;
    reasons.push(`Generous return package above market worth.`);
  } else if (ratio >= 0.98) {
    aiScore = 58 + ((ratio - 0.98) / 0.22) * 18;
    reasons.push('Balanced swap matching player valuations.');
  } else if (ratio >= 0.78) {
    aiScore = 34 + ((ratio - 0.78) / 0.2) * 24;
    reasons.push(`${aiTeam.short_code} view this swap as slightly light on value.`);
  } else {
    aiScore = Math.max(8, ratio * 38);
    reasons.push(`Counter asks too much — risk of ${aiTeam.short_code} walking away.`);
  }

  if (rivalryIntensity >= 70) {
    aiScore -= 18;
    reasons.push(`Rivalry friction (${rivalryIntensity}/100) lowers patience.`);
  }

  for (const p of aiPlayersOut) {
    const prof = computePlayerRosterProfile(p);
    aiScore += Math.round(prof.clearOutScore * 0.55) - prof.protectionPenalty;
    for (const pr of prof.protectionReasons) {
      if (!reasons.includes(pr)) reasons.push(`${p.name}: ${pr}`);
    }
    if (prof.expendableReasons[0]) {
      reasons.push(`${p.name}: ${prof.expendableReasons[0]}`);
    }
  }

  aiScore = Math.max(0, Math.min(100, Math.round(aiScore)));

  let likelihoodLabel: DealLikelihoodLabel = 'Highly Unlikely';
  if (!legalityOk) likelihoodLabel = 'Illegal Roster / Purse';
  else if (aiScore >= 76) likelihoodLabel = 'Highly Likely';
  else if (aiScore >= 58) likelihoodLabel = 'Likely';
  else if (aiScore >= 42) likelihoodLabel = '50 / 50 — Tough Negotiation';
  else if (aiScore >= 25) likelihoodLabel = 'Unlikely';

  return {
    legalityOk,
    legalityError,
    aiScore,
    likelihoodLabel,
    reasons,
  };
}

/**
 * Evaluates Trade Legality, Likelihood, and Probabilistic Acceptance (minimum 1% Shock Move chance).
 */
export function evaluateTradeOffer({
  buyingTeam,
  sellingTeam,
  targetPlayer,
  offeredPlayers,
  cashCr,
  rivalryIntensity,
  buyingSquad,
  sellingSquad,
}: {
  buyingTeam: Team;
  sellingTeam: Team;
  targetPlayer: Player;
  offeredPlayers: Player[];
  cashCr: number;
  rivalryIntensity: number;
  buyingSquad: Player[];
  sellingSquad: Player[];
}): TradeEvaluation {
  const clubReasons: string[] = [];
  const playerReasons: string[] = [];

  // --- 1. Strict League Legality Rules (ONLY reason Submit button is disabled) ---
  let legalityOk = true;
  let legalityError: string | null = null;

  const buyingAfterCount = buyingSquad.length - offeredPlayers.length + 1;
  const sellingAfterCount = sellingSquad.length - 1 + offeredPlayers.length;

  const buyingOSDelta =
    (targetPlayer.is_overseas ? 1 : 0) -
    offeredPlayers.filter((p) => p.is_overseas).length;
  const sellingOSDelta = -buyingOSDelta;

  const buyingAfterOS = buyingTeam.overseas_players + buyingOSDelta;
  const sellingAfterOS = sellingTeam.overseas_players + sellingOSDelta;

  const offeredSalary = Number(offeredPlayers.reduce((s, p) => s + p.current_salary_cr, 0).toFixed(2));
  const salaryDiff = Number((targetPlayer.current_salary_cr - offeredSalary).toFixed(2));
  // Strict IPL Salary Cap Rule: buying club absorbs salary difference; selling club frees exact salary difference
  const buyingPurseAfter = Number((buyingTeam.remaining_purse_cr - salaryDiff).toFixed(2));
  const sellingPurseAfter = Number((sellingTeam.remaining_purse_cr + salaryDiff).toFixed(2));

  if (buyingAfterCount > buyingTeam.max_squad_size) {
    legalityOk = false;
    legalityError = `Exceeds ${buyingTeam.short_code} max squad size (${buyingTeam.max_squad_size}). Include a player in exchange.`;
  } else if (buyingAfterCount < 15) {
    legalityOk = false;
    legalityError = `${buyingTeam.short_code} cannot drop below 15 contracted players.`;
  } else if (sellingAfterCount > sellingTeam.max_squad_size) {
    legalityOk = false;
    legalityError = `Exceeds ${sellingTeam.short_code} max squad size (${sellingTeam.max_squad_size}).`;
  } else if (sellingAfterCount < 15) {
    legalityOk = false;
    legalityError = `${sellingTeam.short_code} cannot drop below 15 contracted players.`;
  } else if (buyingAfterOS > buyingTeam.max_overseas) {
    legalityOk = false;
    legalityError = `Exceeds ${buyingTeam.short_code} max overseas limit (${buyingTeam.max_overseas} OS).`;
  } else if (sellingAfterOS > sellingTeam.max_overseas) {
    legalityOk = false;
    legalityError = `Exceeds ${sellingTeam.short_code} max overseas limit (${sellingTeam.max_overseas} OS).`;
  } else if (buyingPurseAfter < 0) {
    legalityOk = false;
    legalityError = `Insufficient ${buyingTeam.short_code} purse to absorb ₹${salaryDiff.toFixed(2)} Cr salary difference (short by ₹${Math.abs(buyingPurseAfter).toFixed(2)} Cr).`;
  } else if (sellingPurseAfter < 0) {
    legalityOk = false;
    legalityError = `Insufficient ${sellingTeam.short_code} purse to absorb ₹${(-salaryDiff).toFixed(2)} Cr incoming salary difference (short by ₹${Math.abs(sellingPurseAfter).toFixed(2)} Cr).`;
  } else if (offeredPlayers.some((p) => p.recently_acquired)) {
    const locked = offeredPlayers.find((p) => p.recently_acquired)!;
    legalityOk = false;
    legalityError = `${locked.name} is a New Signing — locked until next season.`;
  }

  // --- 2. Realistic IPL Package Evaluation (Player Swap vs All-Cash Cap Absorption) ---
  const targetFairValueCr = getFairIPLValueCr(targetPlayer);
  const isAllCashTrade = offeredPlayers.length === 0;
  const targetProfile = computePlayerRosterProfile(targetPlayer);

  let fairnessRatio = 1;
  let clubScore = 0;

  if (isAllCashTrade) {
    // All-cash IPL trade: selling club evaluates freed salary cap relief + roster space vs keeping the player
    const tightPurseBonus =
      sellingTeam.remaining_purse_cr < 12 || sellingSquad.length >= 21 ? 1.25 : 0.95;
    const capReliefWorth = targetPlayer.current_salary_cr * tightPurseBonus;
    fairnessRatio = targetFairValueCr > 0 ? capReliefWorth / targetFairValueCr : 1;

    if (targetProfile.isProtectedCore && !targetPlayer.wantsToLeave) {
      clubScore = 16;
      clubReasons.push(
        `All-cash cap relief (₹${targetPlayer.current_salary_cr.toFixed(2)} Cr) is far from enough to give up a protected franchise core player without a replacement.`
      );
    } else if (fairnessRatio >= 1.15 || (targetProfile.isExpendable && targetPlayer.current_salary_cr >= 4)) {
      clubScore = 76;
      clubReasons.push(
        `All-cash IPL salary dump frees ₹${targetPlayer.current_salary_cr.toFixed(2)} Cr in ${sellingTeam.short_code}'s auction purse.`
      );
    } else if (fairnessRatio >= 0.85) {
      clubScore = 58;
      clubReasons.push(
        `Absorbing ₹${targetPlayer.current_salary_cr.toFixed(2)} Cr salary gives ${sellingTeam.short_code} reasonable cap relief.`
      );
    } else {
      clubScore = Math.max(12, Math.round(fairnessRatio * 48));
      clubReasons.push(
        `${targetPlayer.name} is on a high-value ₹${targetPlayer.current_salary_cr.toFixed(2)} Cr contract — ${sellingTeam.short_code} want a player in return.`
      );
    }
  } else {
    const totalOfferCr = offeredPlayers.reduce((sum, p) => sum + getFairIPLValueCr(p), 0);
    fairnessRatio = targetFairValueCr > 0 ? totalOfferCr / targetFairValueCr : 1;

    if (fairnessRatio >= 1.45) {
      clubScore = 96;
      clubReasons.push('Strong player package above market worth tempts the board.');
    } else if (fairnessRatio >= 1.15) {
      clubScore = 78 + ((fairnessRatio - 1.15) / 0.3) * 14;
      clubReasons.push('Generous swap package above market worth.');
    } else if (fairnessRatio >= 0.95) {
      clubScore = 60 + ((fairnessRatio - 0.95) / 0.2) * 18;
      clubReasons.push('Competitive swap matching player worth.');
    } else if (fairnessRatio >= 0.78) {
      clubScore = 34 + ((fairnessRatio - 0.78) / 0.17) * 26;
      clubReasons.push('Swap package is slightly below club expectations.');
    } else {
      clubScore = Math.max(6, fairnessRatio * 38);
      clubReasons.push('Offered player(s) fall well short of the target’s fair IPL value.');
    }
  }

  const rivalryPenalty = rivalryIntensity * 0.45;
  clubScore -= rivalryPenalty;
  if (rivalryIntensity >= 85) {
    clubReasons.push(
      `Fierce Rivalry (${rivalryIntensity}/100): ${sellingTeam.team_name} strongly oppose strengthening ${buyingTeam.team_name}.`
    );
  } else if (rivalryIntensity >= 55) {
    clubReasons.push(`Rivalry Tension (${rivalryIntensity}/100) raises trade resistance.`);
  }

  clubScore += targetProfile.netWillingness;
  for (const r of targetProfile.protectionReasons) {
    clubReasons.push(r);
  }
  for (const r of targetProfile.expendableReasons.slice(0, 2)) {
    clubReasons.push(r);
  }

  if (offeredPlayers.some((p) => p.role === targetPlayer.role)) {
    clubScore += 5;
    clubReasons.push(`Like-for-like ${targetPlayer.role} cover softens the loss.`);
  }
  if (
    targetPlayer.role === 'Wicketkeeper' &&
    sellingSquad.filter((p) => p.role === 'Wicketkeeper').length <= 1 &&
    !offeredPlayers.some((p) => p.role === 'Wicketkeeper')
  ) {
    clubScore -= 18;
    clubReasons.push(`Leaves ${sellingTeam.short_code} without a specialist Wicketkeeper.`);
  }

  if (targetPlayer.recently_acquired) {
    clubScore = 0;
    clubReasons.unshift(
      'Just signed — club will not move a new signing immediately.'
    );
  }

  clubScore = Math.max(0, Math.min(100, Math.round(clubScore)));

  // --- 3. Player Interest (Prestige, Salary & Role Appeal, Morale, Rivalry Loyalty) ---
  const rawPrestige =
    buyingTeam.titles_won * 5 +
    buyingTeam.fan_base_rating * 0.35 +
    buyingTeam.club_reputation * 0.35;
  let playerScore = Math.min(58, (rawPrestige / 100) * 58);
  playerReasons.push(
    `${buyingTeam.team_name} prestige, trophies (${buyingTeam.titles_won}), and fanbase (${buyingTeam.fan_base_rating}).`
  );

  const buyingXI = buyingSquad
    .filter((p) => p.inPlayingXI)
    .sort((a, b) => a.overall - b.overall);
  const weakestXI = buyingXI[0];
  if (!weakestXI || targetPlayer.overall >= weakestXI.overall) {
    playerScore += 15;
    playerReasons.push('Projects as a locked-in Playing XI starter.');
  } else {
    playerScore -= 6;
    playerReasons.push('Would face stiff competition for Playing XI spots.');
  }

  if (isAllCashTrade && targetPlayer.current_salary_cr >= 8) {
    playerScore += 6;
    playerReasons.push(
      `Direct ₹${targetPlayer.current_salary_cr.toFixed(1)} Cr contract absorption shows clear priority.`
    );
  } else if (cashCr > 0 && fairnessRatio >= 1.2) {
    playerScore += 5;
  }

  if (targetPlayer.wantsToLeave) {
    playerScore += 42;
    playerReasons.push(`Unsettled at ${sellingTeam.short_code} and eager for a fresh start.`);
  } else if (targetPlayer.morale < 35) {
    playerScore += 30;
    playerReasons.push(`Low morale (${targetPlayer.morale}) increases openness to move.`);
  }

  if (targetPlayer.morale >= 65 && rivalryIntensity >= 55) {
    const loyPenalty = rivalryIntensity * 0.48;
    playerScore -= loyPenalty;
    playerReasons.push(
      `Rivalry loyalty: happy at ${sellingTeam.short_code} and hesitant to cross rivalry lines.`
    );
  }
  if (
    (targetPlayer.attribute === 'Leader' || targetPlayer.hidden_note === 'Legend') &&
    rivalryIntensity >= 60 &&
    targetPlayer.morale >= 50
  ) {
    playerScore -= 15;
    playerReasons.push(
      `${targetPlayer.hidden_note === 'Legend' ? 'Franchise Legend' : 'Team Leader'} loyalty penalty.`
    );
  }

  playerScore = Math.max(0, Math.min(100, Math.round(playerScore)));

  // --- 4. Combined Probability & Qualitative Likelihood Badge ---
  if (!legalityOk) {
    return {
      legalityOk: false,
      legalityError,
      clubScore,
      playerScore,
      dealProbability: 0,
      likelihoodLabel: 'Illegal Roster / Purse',
      clubReasons,
      playerReasons,
    };
  }

  const combinedFactor = Math.min(clubScore, playerScore) * 0.65 + ((clubScore + playerScore) / 2) * 0.35;
  let dealProbability = 0.01;
  let likelihoodLabel: DealLikelihoodLabel = 'Highly Unlikely';

  if (clubScore >= 76 && playerScore >= 70) {
    dealProbability = 0.88;
    likelihoodLabel = 'Highly Likely';
  } else if (clubScore >= 60 && playerScore >= 55) {
    dealProbability = 0.68;
    likelihoodLabel = 'Likely';
  } else if (combinedFactor >= 46) {
    dealProbability = 0.45;
    likelihoodLabel = '50 / 50 — Tough Negotiation';
  } else if (combinedFactor >= 30) {
    dealProbability = 0.16;
    likelihoodLabel = 'Unlikely';
  } else {
    // Always enforce at least 1% chance of a Shock Blockbuster Move!
    dealProbability = 0.01;
    likelihoodLabel = 'Highly Unlikely';
  }

  return {
    legalityOk: true,
    legalityError: null,
    clubScore,
    playerScore,
    dealProbability,
    likelihoodLabel,
    clubReasons,
    playerReasons,
  };
}

export function rollTradeOutcome({
  evaluation,
  buyingTeam,
  sellingTeam,
  targetPlayer,
  rng = Math.random,
}: {
  evaluation: TradeEvaluation;
  buyingTeam: Team;
  sellingTeam: Team;
  targetPlayer: Player;
  rng?: () => number;
}): TradeRollOutcome {
  if (targetPlayer.recently_acquired) {
    return {
      accepted: false,
      isShockMove: false,
      headline: 'New Signing Protected',
      quote: `${sellingTeam.team_name} immediately rejected the bid for ${targetPlayer.name}: "Just signed — club will not move a new signing immediately."`,
    };
  }

  const roll = rng();
  const prob = Math.max(0.01, evaluation.dealProbability);
  const accepted = roll < prob;

  if (accepted) {
    const isShockMove = evaluation.dealProbability <= 0.16;
    if (isShockMove) {
      return {
        accepted: true,
        isShockMove: true,
        headline: `SHOCK MOVE: ${targetPlayer.name} stuns the league by sealing a transfer to ${buyingTeam.team_name}!`,
        quote: `Boardroom sources confirm a stunning late-night breakthrough as ${sellingTeam.team_name} signed off on the blockbuster deal.`,
      };
    }
    return {
      accepted: true,
      isShockMove: false,
      headline: `Deal Agreed: ${targetPlayer.name} joins ${buyingTeam.team_name}`,
      quote: `${sellingTeam.team_name} and ${targetPlayer.name} both accepted your proposal.`,
    };
  }

  const clubFailed = evaluation.clubScore < evaluation.playerScore;
  return {
    accepted: false,
    isShockMove: false,
    headline: `Negotiation Rejected (${evaluation.likelihoodLabel})`,
    quote: clubFailed
      ? `${sellingTeam.team_name} turned down the offer: "${evaluation.clubReasons[0] ?? 'The valuation does not match our squad plans.'}"`
      : `${targetPlayer.name} declined the switch: "${evaluation.playerReasons[evaluation.playerReasons.length - 1] ?? 'I want to stay loyal to my current dressing room.'}"`,
  };
}
