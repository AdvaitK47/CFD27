// @ts-nocheck
import { getBowlingType, isBowlingOption } from './squadBalance.js';

/**
 * Assigns a cricket batting-order tier to a player:
 * 1: Top Order (#1-#2) — Powerplay Attackers & Openers
 * 2: Upper-Middle Order (#3-#4) — Anchors, Radical 360 & Top/Middle-Order batters/WKs
 * 3: Lower-Middle Order (#5-#7) — Power Hitters / Finishers & All-Rounders
 * 4: Lower Order / Tail (#8-#11) — Specialist Bowlers last, sorted by bat desc
 */
export function getBattingOrderTier(player) {
  const role = String(player.role || '');
  const subRole = String(player.sub_role || '').toLowerCase();
  const arch = String(player.archetype || '').trim();

  if (role === 'Bowler') {
    return 4;
  }

  if (subRole.includes('opener') || arch === 'Powerplay Attacker') {
    return 1;
  }

  if (role === 'All-Rounder' || arch === 'Power Hitter / Finisher' || subRole.includes('finisher')) {
    return 3;
  }

  if (
    arch === 'Anchor' ||
    arch === 'Radical 360' ||
    subRole.includes('top order') ||
    subRole.includes('middle order') ||
    subRole.includes('anchor')
  ) {
    return 2;
  }

  return 2;
}

/**
 * Sorts a Playing XI into proper T20 cricket batting order (#1 Openers -> #11 Bowlers).
 * Within each tier, sorts by `bat` descending (with `overall` as tiebreaker).
 */
export function sortPlayingXIByBattingOrder(players) {
  return [...players].sort((a, b) => {
    const tierA = getBattingOrderTier(a);
    const tierB = getBattingOrderTier(b);
    if (tierA !== tierB) return tierA - tierB;
    if (b.bat !== a.bat) return b.bat - a.bat;
    return b.overall - a.overall;
  });
}

/**
 * Picks a realistic, balanced T20 Playing XI from healthy squad players:
 * - 11 fit players, <= 4 Overseas, >= 1 Wicketkeeper
 * - Targets 6–7 bowling options (ideally 4–5 pure Bowlers + 2–3 All-Rounders)
 * - Targets >= 3 Pacers and >= 2 Spinners (counting Bowlers & All-Rounders)
 * - Strong batting core (Openers, Anchors, Finishers)
 * - Sorted into proper cricket batting order (#1 Openers -> #11 Bowlers)
 */
export function autoPickBestXI(squad) {
  const fit = squad.filter((p) => (p.injuredMatchesLeft || 0) <= 0);
  const rankScore = (p) => p.overall * 10 + p.form;
  const pool = [...fit].sort((a, b) => rankScore(b) - rankScore(a));

  const selected = [];
  let osCount = 0;

  const canAdd = (p) => {
    if (!p) return false;
    if (selected.some((s) => s.player_id === p.player_id)) return false;
    if (p.is_overseas && osCount >= 4) return false;
    return selected.length < 11;
  };

  const addPlayer = (p) => {
    selected.push(p);
    if (p.is_overseas) osCount++;
  };

  const countMetrics = () => {
    let bowlOpts = 0;
    let pureBowlers = 0;
    let pacers = 0;
    let spinners = 0;
    for (const p of selected) {
      const bt = getBowlingType(p);
      if (bt) {
        bowlOpts++;
        if (bt === 'PACE') pacers++;
        else if (bt === 'SPIN') spinners++;
      }
      if (p.role === 'Bowler') pureBowlers++;
    }
    return { bowlOpts, pureBowlers, pacers, spinners };
  };

  // 1. Guarantee >= 1 Wicketkeeper
  const bestWk = pool.find((p) => p.role === 'Wicketkeeper' && canAdd(p));
  if (bestWk) addPlayer(bestWk);

  // 2. Guarantee >= 2 Spinners (preferring Spin Bowlers / Spin All-Rounders cleanly)
  const spinPool = pool.filter((p) => getBowlingType(p) === 'SPIN');
  for (const p of spinPool) {
    if (countMetrics().spinners >= 2) break;
    if (canAdd(p)) addPlayer(p);
  }

  // 3. Guarantee >= 3 Pacers (keeping pure Bowlers balanced so All-Rounders & Batters fit)
  const pacePool = pool.filter((p) => getBowlingType(p) === 'PACE');
  for (const p of pacePool) {
    const m = countMetrics();
    if (m.pacers >= 3) break;
    if (p.role === 'Bowler' && m.pureBowlers >= 4 && pacePool.some((x) => x.role === 'All-Rounder' && canAdd(x))) {
      continue;
    }
    if (canAdd(p)) addPlayer(p);
  }
  // Second pass for pacers if still < 3
  for (const p of pacePool) {
    if (countMetrics().pacers >= 3) break;
    if (canAdd(p)) addPlayer(p);
  }

  // 3b. Guarantee at least 3 Pure Bowlers (All-Rounders cannot substitute for 3 specialist bowlers)
  const pureBowlPool = pool.filter((p) => p.role === 'Bowler');
  for (const p of pureBowlPool) {
    if (countMetrics().pureBowlers >= 3) break;
    if (canAdd(p)) addPlayer(p);
  }

  // 4. Build toward 6–7 Bowling Options (preferring All-Rounders once >= 3 pure bowlers exist)
  const arPool = pool.filter((p) => p.role === 'All-Rounder');

  for (const p of arPool) {
    if (countMetrics().bowlOpts >= 6) break;
    if (canAdd(p)) addPlayer(p);
  }
  for (const p of pureBowlPool) {
    const m = countMetrics();
    if (m.bowlOpts >= 6 || m.pureBowlers >= 5) break;
    if (canAdd(p)) addPlayer(p);
  }
  // If still < 6 bowling options, take best remaining bowling option regardless of role
  for (const p of pool.filter((x) => isBowlingOption(x))) {
    if (countMetrics().bowlOpts >= 6) break;
    if (canAdd(p)) addPlayer(p);
  }

  // 5. Fill batting core (Openers, Anchors, Finishers, or 7th bowling AR) without bloating beyond 7 bowling options
  const batPriorityPool = pool.filter(
    (p) => p.role === 'Batsman' || p.role === 'Wicketkeeper' || p.role === 'All-Rounder'
  );
  for (const p of batPriorityPool) {
    if (selected.length >= 11) break;
    const m = countMetrics();
    if (isBowlingOption(p) && m.bowlOpts >= 7) {
      // Check if non-bowling batters remain
      const nonBowlerRemains = batPriorityPool.some((x) => !isBowlingOption(x) && canAdd(x));
      if (nonBowlerRemains) continue;
    }
    if (canAdd(p)) addPlayer(p);
  }

  // 6. Fill any remaining slots with best healthy players respecting OS cap
  for (const p of pool) {
    if (selected.length >= 11) break;
    if (canAdd(p)) addPlayer(p);
  }

  // 7. Extreme fallback if fewer than 11 eligible domestic/fit players exist
  if (selected.length < 11) {
    for (const p of fit) {
      if (selected.length >= 11) break;
      if (!selected.some((s) => s.player_id === p.player_id)) {
        selected.push(p);
      }
    }
  }
  if (selected.length < 11) {
    for (const p of squad) {
      if (selected.length >= 11) break;
      if (!selected.some((s) => s.player_id === p.player_id)) {
        selected.push(p);
      }
    }
  }

  return sortPlayingXIByBattingOrder(selected.slice(0, 11));
}

export const pickBestPlayingXI = autoPickBestXI;
