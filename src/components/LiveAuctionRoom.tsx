import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  FastForward,
  Gavel,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  buildAcceleratedSetPlayers,
  buildAuctionPlansForAllAIClubs,
  buildInitialAuctionSets,
  computeAiValuationsForPlayer,
  getBidLegalityForTeam,
  getClubTargetBadgeForPlayer,
  getNextBidIncrement,
  isMegaAuctionSeason,
  pickNextAiBid,
  resolveLotWithAI,
  roundCr,
  updateAuctionPlansAfterLot,
  type AuctionSet,
  type ClubAuctionPlan,
} from '../engine/auctionEngine';
import {
  finalizeLiveAuctionInDb,
  flushAuctionDb,
  signAuctionLotImmediateSql,
  signAuctionLotInDb,
} from '../engine/calendarEngine';
import { getBowlingType } from '../engine/squadBalance';
import { getOvrTierClasses, getPlayerJerseyNumber, ROLE_STYLE } from '../engine/squadEngine';
import { executeSql, loadAllStateFromDb } from '../db/database';
import { useGame } from '../store/GameContext';
import type { Player, ScoutedAuctionPlayer, Team } from '../types/game';
import { RoleTags } from './RoleTags';
import { CricketJerseySvg } from './CricketJerseySvg';
import { TeamLogo } from './TeamLogo';

type LotPhase = 'bidding' | 'going_once' | 'going_twice' | 'hammer';

interface BidHistoryEntry {
  clubName: string;
  shortCode: string;
  amountCr: number;
  isUser: boolean;
  targetBadge?: 'Priority Target' | 'Youth Target' | null;
}

interface ProcessedLotOutcome {
  player: Player;
  sold: boolean;
  winner: string | null;
  winnerShort: string | null;
  priceCr: number;
  setKey: string;
  setTitle: string;
}

const AUCTION_PRIMARY = '#1E293B';
const AUCTION_ACCENT = '#F59E0B';

export const LiveAuctionRoom: React.FC<{ isMinimized?: boolean }> = ({
  isMinimized = false,
}) => {
  const {
    userTeam,
    players,
    teams,
    season,
    scoutProspects,
    scoutedAuctionPlayers,
    auctionTargets,
    refreshFromDb,
    minimizeLiveAuctionRoom,
    finishLiveAuctionSession,
  } = useGame();

  const discoveredAuctionById = useMemo(() => {
    const m = new Map<string, ScoutedAuctionPlayer>();
    for (const sp of scoutedAuctionPlayers) {
      if (sp.status === 'DISCOVERED') m.set(sp.player_id, sp);
    }
    return m;
  }, [scoutedAuctionPlayers]);

  const targetByPlayerId = useMemo(
    () => new Map(auctionTargets.map((t) => [t.player_id, t])),
    [auctionTargets]
  );

  const [sets, setSets] = useState<AuctionSet[]>([]);
  const [setIdx, setSetIdx] = useState(0);
  const [lotIdx, setLotIdx] = useState(0);
  const [acceleratedBuilt, setAcceleratedBuilt] = useState(false);

  const [currentBidCr, setCurrentBidCr] = useState(0);
  const [highestBidder, setHighestBidder] = useState<string | null>(null);
  const [bidLog, setBidLog] = useState<BidHistoryEntry[]>([]);
  const [lotPhase, setLotPhase] = useState<LotPhase>('bidding');
  const [paused, setPaused] = useState(false);
  const [pauseAssessorTab, setPauseAssessorTab] = useState<'mine' | 'all'>('mine');
  const [assessedClubName, setAssessedClubName] = useState<string>('');

  const [outcomes, setOutcomes] = useState<Map<string, ProcessedLotOutcome>>(() => new Map());
  const [poolSummaryModal, setPoolSummaryModal] = useState<{
    setTitle: string;
    items: ProcessedLotOutcome[];
  } | null>(null);
  const [wrapUpOpen, setWrapUpOpen] = useState(false);
  const [showRivalPurses, setShowRivalPurses] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [aiPlans, setAiPlans] = useState<Map<string, ClubAuctionPlan>>(() => new Map());

  // Build lookup map for scouted prospects' rival interest counts
  const scoutInterestMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const sp of scoutProspects) {
      if (sp.status === 'ADDED_TO_AUCTION') {
        map.set(`${sp.name}__${sp.age}`, sp.ai_interest_count);
      }
    }
    return map;
  }, [scoutProspects]);

  const getScoutInterest = useCallback(
    (p: Player) => {
      if (!p.scouted_prospect) return 0;
      return scoutInterestMap.get(`${p.name}__${p.age}`) ?? 0;
    },
    [scoutInterestMap]
  );

  // Initialize auction pools and Pre-Auction AI Strategy Plans once on mount
  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const built = buildInitialAuctionSets(players);
    if (built.length === 0) {
      setWrapUpOpen(true);
    } else {
      setSets(built);
      setSetIdx(0);
      setLotIdx(0);
      const initSquads = new Map<string, Player[]>();
      for (const t of teams) initSquads.set(t.team_name, []);
      for (const p of players) {
        if (p.club !== 'Auction Pool' && p.club !== 'Retired') {
          const arr = initSquads.get(p.club);
          if (arr) arr.push(p);
        }
      }
      const plans = buildAuctionPlansForAllAIClubs(teams, built, {
        squadsByClub: initSquads,
        userClubName: userTeam?.team_name ?? '',
        scoutInterestMap,
        seasonNumber: season?.season_number ?? 1,
      });
      setAiPlans(plans);
    }
  }, [players, teams, userTeam, scoutInterestMap, season]);

  const seasonNumber = season?.season_number ?? 1;
  const isMega = isMegaAuctionSeason(seasonNumber);
  const currentSet = sets[setIdx] ?? null;
  const activePlayer = currentSet?.players[lotIdx] ?? null;

  const teamByName = useMemo(() => {
    const m = new Map<string, Team>();
    for (const t of teams) m.set(t.team_name, t);
    return m;
  }, [teams]);

  const squadsByClub = useMemo(() => {
    const m = new Map<string, Player[]>();
    for (const t of teams) m.set(t.team_name, []);
    for (const p of players) {
      if (p.club !== 'Auction Pool' && p.club !== 'Retired') {
        const arr = m.get(p.club);
        if (arr) arr.push(p);
      }
    }
    return m;
  }, [teams, players]);

  // Pre-compute AI ceilings for the current active lot when activePlayer changes
  const activeAiValuations = useMemo(() => {
    if (!activePlayer || !userTeam || !currentSet) return {};
    return computeAiValuationsForPlayer({
      player: activePlayer,
      teams,
      squadsByClub,
      userClubName: userTeam.team_name,
      scoutInterestCount: getScoutInterest(activePlayer),
      isAcceleratedRound: currentSet.key === 'accelerated',
      seasonNumber,
      plansByClub: aiPlans,
      setKey: currentSet.key,
    });
  }, [
    activePlayer,
    userTeam,
    currentSet,
    teams,
    squadsByClub,
    getScoutInterest,
    seasonNumber,
    aiPlans,
  ]);

  const activeOutcome = activePlayer ? outcomes.get(activePlayer.player_id) : undefined;
  const activeTarget = activePlayer ? targetByPlayerId.get(activePlayer.player_id) : undefined;
  const activeDiscoveredScout = activePlayer
    ? discoveredAuctionById.get(activePlayer.player_id)
    : undefined;
  const basePriceCr = roundCr(Math.max(0.3, activePlayer?.base_price_cr ?? 0.3));
  const nextBidCr = activePlayer
    ? getNextBidIncrement(currentBidCr, Boolean(highestBidder), basePriceCr)
    : 0;

  const userBidLegality = useMemo(() => {
    if (!userTeam || !activePlayer) {
      return { canBid: false, maxSpendable: 0, reason: 'Unavailable' };
    }
    if (highestBidder === userTeam.team_name) {
      return { canBid: false, maxSpendable: userTeam.remaining_purse_cr, reason: 'You hold the highest bid' };
    }
    return getBidLegalityForTeam(userTeam, activePlayer, nextBidCr);
  }, [userTeam, activePlayer, highestBidder, nextBidCr]);

  // Advance cursor to next player, next set, Accelerated round, or Wrap-Up
  const moveToNextLotOrSet = useCallback(
    (updatedOutcomes: Map<string, ProcessedLotOutcome>, latestTeams?: Team[], latestPlayers?: Player[]) => {
      if (!currentSet) {
        setWrapUpOpen(true);
        return;
      }

      if (lotIdx + 1 < currentSet.players.length) {
        setLotIdx((i) => i + 1);
        setCurrentBidCr(0);
        setHighestBidder(null);
        setBidLog([]);
        setLotPhase('bidding');
        return;
      }

      // Finished current set! Move to next set
      if (setIdx + 1 < sets.length) {
        setSetIdx((s) => s + 1);
        setLotIdx(0);
        setCurrentBidCr(0);
        setHighestBidder(null);
        setBidLog([]);
        setLotPhase('bidding');
        return;
      }

      // All initial sets completed — check if Accelerated Set 12 should run
      if (!acceleratedBuilt) {
        setAcceleratedBuilt(true);
        const curPlayers = latestPlayers ?? players;
        const curTeams = latestTeams ?? teams;
        const unsoldList = curPlayers.filter((p) => {
          const out = updatedOutcomes.get(p.player_id);
          return p.club === 'Auction Pool' && !p.is_retired && (!out || !out.sold);
        });
        const accelPlayers = buildAcceleratedSetPlayers(unsoldList, curTeams);
        if (accelPlayers.length > 0) {
          const nextSets = [
            ...sets,
            {
              key: 'accelerated',
              title: 'Set 12: Accelerated Unsold Round',
              shortLabel: 'Accelerated',
              players: accelPlayers,
            },
          ];
          setSets(nextSets);
          setSetIdx(sets.length);
          setLotIdx(0);
          setCurrentBidCr(0);
          setHighestBidder(null);
          setBidLog([]);
          setLotPhase('bidding');
          return;
        }
      }

      // Auction finished completely
      setWrapUpOpen(true);
    },
    [currentSet, lotIdx, setIdx, sets, acceleratedBuilt, players, teams]
  );

  // Hammer lock guard to prevent double SQL commits for the same lot
  const hammeredLotKeyRef = useRef<string>('');

  const commitHammerOutcome = useCallback(
    async (
      player: Player,
      sold: boolean,
      winner: string | null,
      priceCr: number,
      setMeta: AuctionSet
    ) => {
      const lotKey = `${setMeta.key}::${player.player_id}`;
      if (hammeredLotKeyRef.current === lotKey) return;
      hammeredLotKeyRef.current = lotKey;

      let actualSold = sold && Boolean(winner);
      if (actualSold && winner) {
        const res = await signAuctionLotInDb({
          playerId: player.player_id,
          winningClub: winner,
          finalBidCr: priceCr,
        });
        actualSold = res.ok;
        refreshFromDb();
      }

      const winnerTeam = actualSold && winner ? teamByName.get(winner) : null;
      const outcome: ProcessedLotOutcome = {
        player,
        sold: actualSold,
        winner: actualSold ? winner : null,
        winnerShort: winnerTeam?.short_code ?? null,
        priceCr: actualSold ? priceCr : 0,
        setKey: setMeta.key,
        setTitle: setMeta.title,
      };

      setOutcomes((prev) => {
        const next = new Map(prev);
        next.set(player.player_id, outcome);

        const fresh = loadAllStateFromDb();
        const freshSquads = new Map<string, Player[]>();
        for (const t of fresh.teams) freshSquads.set(t.team_name, []);
        for (const fp of fresh.players) {
          if (fp.club !== 'Auction Pool' && fp.club !== 'Retired') {
            freshSquads.get(fp.club)?.push(fp);
          }
        }
        const remainingUnauctioned = fresh.players.filter(
          (fp) => fp.club === 'Auction Pool' && !fp.is_retired && !next.has(fp.player_id)
        );
        setAiPlans((prevPlans) =>
          updateAuctionPlansAfterLot(prevPlans, {
            player,
            sold: actualSold,
            winner: actualSold ? winner : null,
            teams: fresh.teams,
            squadsByClub: freshSquads,
            unauctionedPlayers: remainingUnauctioned,
            seasonNumber,
          })
        );
        return next;
      });
    },
    [refreshFromDb, teamByName, seasonNumber]
  );

  // Reset hammered guard when player/set changes
  useEffect(() => {
    if (activePlayer && currentSet) {
      const k = `${currentSet.key}::${activePlayer.player_id}`;
      if (hammeredLotKeyRef.current !== k && outcomes.has(activePlayer.player_id) === false) {
        // Keep ready for new lot
      }
    }
  }, [activePlayer, currentSet, outcomes]);

  // Paced Live AI Bidding & Gavel Countdown Loop
  useEffect(() => {
    if (paused || isMinimized || wrapUpOpen || poolSummaryModal || !activePlayer || !currentSet || !userTeam) {
      return;
    }

    const lotKey = `${currentSet.key}::${activePlayer.player_id}`;

    if (lotPhase === 'hammer') {
      const t = window.setTimeout(() => {
        const fresh = loadAllStateFromDb();
        moveToNextLotOrSet(outcomes, fresh.teams, fresh.players);
      }, 950);
      return () => window.clearTimeout(t);
    }

    // Check if an AI franchise wants to raise the current bid
    const nextAi = pickNextAiBid({
      valuations: activeAiValuations,
      currentBidCr,
      highestBidder,
      basePriceCr,
    });

    if (nextAi) {
      const delayMs = highestBidder === null ? 550 : 520 + Math.floor(Math.random() * 260);
      const t = window.setTimeout(() => {
        const aiTeam = teamByName.get(nextAi.teamName);
        const badge = getClubTargetBadgeForPlayer(
          aiPlans.get(nextAi.teamName),
          activePlayer.player_id
        );
        setHighestBidder(nextAi.teamName);
        setCurrentBidCr(nextAi.bidCr);
        setBidLog((prev) => [
          ...prev,
          {
            clubName: nextAi.teamName,
            shortCode: aiTeam?.short_code ?? nextAi.teamName.slice(0, 3).toUpperCase(),
            amountCr: nextAi.bidCr,
            isUser: false,
            targetBadge: badge,
          },
        ]);
        setLotPhase('bidding');
      }, delayMs);
      return () => window.clearTimeout(t);
    }

    // No AI outbidding right now -> run Going Once -> Going Twice -> SOLD/UNSOLD gavel
    if (lotPhase === 'bidding') {
      const waitMs = highestBidder === null ? 1350 : 950;
      const t = window.setTimeout(() => setLotPhase('going_once'), waitMs);
      return () => window.clearTimeout(t);
    }
    if (lotPhase === 'going_once') {
      const waitMs = highestBidder === null ? 1150 : 900;
      const t = window.setTimeout(() => setLotPhase('going_twice'), waitMs);
      return () => window.clearTimeout(t);
    }
    if (lotPhase === 'going_twice') {
      const t = window.setTimeout(() => {
        if (hammeredLotKeyRef.current === lotKey) return;
        setLotPhase('hammer');
        void commitHammerOutcome(
          activePlayer,
          Boolean(highestBidder),
          highestBidder,
          currentBidCr,
          currentSet
        );
      }, 900);
      return () => window.clearTimeout(t);
    }
  }, [
    paused,
    isMinimized,
    wrapUpOpen,
    poolSummaryModal,
    activePlayer,
    currentSet,
    userTeam,
    lotPhase,
    activeAiValuations,
    aiPlans,
    currentBidCr,
    highestBidder,
    basePriceCr,
    outcomes,
    teamByName,
    moveToNextLotOrSet,
    commitHammerOutcome,
  ]);

  const handleUserBid = () => {
    if (!activePlayer || !userTeam || lotPhase === 'hammer') return;
    if (!userBidLegality.canBid) return;

    setHighestBidder(userTeam.team_name);
    setCurrentBidCr(nextBidCr);
    setBidLog((prev) => [
      ...prev,
      {
        clubName: userTeam.team_name,
        shortCode: userTeam.short_code,
        amountCr: nextBidCr,
        isUser: true,
      },
    ]);
    setLotPhase('bidding');
  };

  const handleSkipPlayer = async () => {
    if (!activePlayer || !currentSet || !userTeam || lotPhase === 'hammer') return;

    const resolved = resolveLotWithAI(
      activePlayer,
      currentBidCr,
      highestBidder,
      teams,
      {
        squadsByClub,
        userClubName: userTeam.team_name,
        scoutInterestCount: getScoutInterest(activePlayer),
        isAcceleratedRound: currentSet.key === 'accelerated',
        seasonNumber,
        plansByClub: aiPlans,
        setKey: currentSet.key,
      }
    );

    if (resolved.bidLog.length > 0) {
      setBidLog((prev) => [
        ...prev,
        ...resolved.bidLog.map((b) => ({
          clubName: b.clubName,
          shortCode: teamByName.get(b.clubName)?.short_code ?? b.clubName.slice(0, 3).toUpperCase(),
          amountCr: b.amountCr,
          isUser: b.clubName === userTeam.team_name,
          targetBadge: getClubTargetBadgeForPlayer(
            aiPlans.get(b.clubName),
            activePlayer.player_id
          ),
        })),
      ]);
    }
    setHighestBidder(resolved.winner);
    setCurrentBidCr(resolved.priceCr);
    setLotPhase('hammer');

    await commitHammerOutcome(
      activePlayer,
      resolved.sold,
      resolved.winner,
      resolved.priceCr,
      currentSet
    );
  };

  // Shared fast-sim helper: runs resolveLotWithAI with AI Auction Plans and immediately updates SQLite + Plans per lot
  const fastSimSetPlayers = useCallback(
    (
      setMeta: AuctionSet,
      startIndex: number,
      workingTeams: Team[],
      workingSquads: Map<string, Player[]>,
      workingPlans: Map<string, ClubAuctionPlan>,
      unauctionedSet: Map<string, Player>,
      useInitialCurrentLot: boolean,
      userAutoBuyTargets = false
    ): {
      outcomesList: ProcessedLotOutcome[];
      updatedPlans: Map<string, ClubAuctionPlan>;
    } => {
      const setOutcomes: ProcessedLotOutcome[] = [];
      const localTeamMap = new Map(workingTeams.map((t) => [t.team_name, t]));
      let curPlans = workingPlans;

      for (let idx = startIndex; idx < setMeta.players.length; idx++) {
        const p = setMeta.players[idx];
        const isCurrentAndLive = idx === startIndex && useInitialCurrentLot && lotPhase !== 'hammer';
        const targetEntry = userAutoBuyTargets ? targetByPlayerId.get(p.player_id) : undefined;
        const resolved = resolveLotWithAI(
          p,
          isCurrentAndLive ? currentBidCr : 0,
          isCurrentAndLive ? highestBidder : null,
          workingTeams,
          {
            squadsByClub: workingSquads,
            userClubName: userTeam?.team_name ?? '',
            scoutInterestCount: getScoutInterest(p),
            isAcceleratedRound: setMeta.key === 'accelerated',
            seasonNumber,
            plansByClub: curPlans,
            setKey: setMeta.key,
            userTargetMaxBidCr: targetEntry?.max_bid_cr ?? 0,
          }
        );

        let actualSold = false;
        if (resolved.sold && resolved.winner) {
          actualSold = signAuctionLotImmediateSql({
            playerId: p.player_id,
            winningClub: resolved.winner,
            finalBidCr: resolved.priceCr,
            seasonNumber,
          });
          if (actualSold) {
            const wt = localTeamMap.get(resolved.winner);
            if (wt) {
              wt.remaining_purse_cr = roundCr(Math.max(0, wt.remaining_purse_cr - resolved.priceCr));
              wt.current_squad_size += 1;
              if (p.is_overseas) wt.overseas_players += 1;
              const sq = workingSquads.get(wt.team_name);
              if (sq) sq.push(p);
            }
          }
        }

        unauctionedSet.delete(p.player_id);
        curPlans = updateAuctionPlansAfterLot(curPlans, {
          player: p,
          sold: actualSold,
          winner: actualSold ? resolved.winner : null,
          teams: workingTeams,
          squadsByClub: workingSquads,
          unauctionedPlayers: Array.from(unauctionedSet.values()),
          seasonNumber,
        });

        const wt = actualSold && resolved.winner ? localTeamMap.get(resolved.winner) : null;
        setOutcomes.push({
          player: p,
          sold: actualSold,
          winner: actualSold ? resolved.winner : null,
          winnerShort: wt?.short_code ?? (actualSold && resolved.winner ? resolved.winner.slice(0, 3).toUpperCase() : null),
          priceCr: actualSold ? resolved.priceCr : 0,
          setKey: setMeta.key,
          setTitle: setMeta.title,
        });
      }

      return { outcomesList: setOutcomes, updatedPlans: curPlans };
    },
    [userTeam, lotPhase, currentBidCr, highestBidder, getScoutInterest, seasonNumber, targetByPlayerId]
  );

  const handleSkipPool = async () => {
    if (!currentSet) return;
    const workingTeams = teams.map((t) => ({ ...t }));
    const workingSquads = new Map<string, Player[]>();
    for (const [k, arr] of squadsByClub.entries()) workingSquads.set(k, [...arr]);

    const unauctionedSet = new Map<string, Player>();
    for (let s = setIdx; s < sets.length; s++) {
      const start = s === setIdx ? (lotPhase === 'hammer' ? lotIdx + 1 : lotIdx) : 0;
      for (let i = start; i < sets[s].players.length; i++) {
        const pl = sets[s].players[i];
        unauctionedSet.set(pl.player_id, pl);
      }
    }

    const startIdx = lotPhase === 'hammer' ? lotIdx + 1 : lotIdx;
    let poolOutcomes: ProcessedLotOutcome[] = [];
    let nextPlans = aiPlans;

    executeSql('BEGIN TRANSACTION');
    try {
      const res = fastSimSetPlayers(
        currentSet,
        startIdx,
        workingTeams,
        workingSquads,
        aiPlans,
        unauctionedSet,
        true
      );
      poolOutcomes = res.outcomesList;
      nextPlans = res.updatedPlans;
      executeSql('COMMIT');
    } catch (err) {
      executeSql('ROLLBACK');
      throw err;
    }

    setAiPlans(nextPlans);

    if (poolOutcomes.some((o) => o.sold)) {
      await flushAuctionDb();
      refreshFromDb();
    }

    const nextOutcomes = new Map(outcomes);
    for (const o of poolOutcomes) nextOutcomes.set(o.player.player_id, o);
    setOutcomes(nextOutcomes);

    if (poolOutcomes.length === 0) {
      const fresh = loadAllStateFromDb();
      moveToNextLotOrSet(nextOutcomes, fresh.teams, fresh.players);
      return;
    }

    setPoolSummaryModal({
      setTitle: currentSet.title,
      items: poolOutcomes,
    });
  };

  const handleClosePoolSummary = () => {
    if (!poolSummaryModal) return;
    setPoolSummaryModal(null);
    const fresh = loadAllStateFromDb();
    const curSetLen = currentSet?.players.length ?? 0;
    if (curSetLen > 0) {
      // Jump directly to end of current set -> next set or Accelerated
      if (setIdx + 1 < sets.length) {
        setSetIdx((s) => s + 1);
        setLotIdx(0);
        setCurrentBidCr(0);
        setHighestBidder(null);
        setBidLog([]);
        setLotPhase('bidding');
        return;
      }
      if (!acceleratedBuilt) {
        setAcceleratedBuilt(true);
        const unsoldList = fresh.players.filter((p) => {
          const out = outcomes.get(p.player_id);
          return p.club === 'Auction Pool' && !p.is_retired && (!out || !out.sold);
        });
        const accelPlayers = buildAcceleratedSetPlayers(unsoldList, fresh.teams);
        if (accelPlayers.length > 0) {
          const nextSets = [
            ...sets,
            {
              key: 'accelerated',
              title: 'Set 12: Accelerated Unsold Round',
              shortLabel: 'Accelerated',
              players: accelPlayers,
            },
          ];
          setSets(nextSets);
          setSetIdx(sets.length);
          setLotIdx(0);
          setCurrentBidCr(0);
          setHighestBidder(null);
          setBidLog([]);
          setLotPhase('bidding');
          return;
        }
      }
      setWrapUpOpen(true);
    }
  };

  const handleSkipRestOfAuction = async () => {
    const workingTeams = teams.map((t) => ({ ...t }));
    const workingSquads = new Map<string, Player[]>();
    for (const [k, arr] of squadsByClub.entries()) workingSquads.set(k, [...arr]);

    const unauctionedSet = new Map<string, Player>();
    for (let s = setIdx; s < sets.length; s++) {
      const start = s === setIdx ? (lotPhase === 'hammer' ? lotIdx + 1 : lotIdx) : 0;
      for (let i = start; i < sets[s].players.length; i++) {
        unauctionedSet.set(sets[s].players[i].player_id, sets[s].players[i]);
      }
    }

    const nextOutcomes = new Map(outcomes);
    let workingPlans = aiPlans;

    executeSql('BEGIN TRANSACTION');
    try {
      for (let s = setIdx; s < sets.length; s++) {
        const sMeta = sets[s];
        const start = s === setIdx ? (lotPhase === 'hammer' ? lotIdx + 1 : lotIdx) : 0;
        const simRes = fastSimSetPlayers(
          sMeta,
          start,
          workingTeams,
          workingSquads,
          workingPlans,
          unauctionedSet,
          s === setIdx,
          true
        );
        workingPlans = simRes.updatedPlans;
        for (const o of simRes.outcomesList) nextOutcomes.set(o.player.player_id, o);
      }

      // Run Accelerated round if not already run
      if (!acceleratedBuilt) {
        setAcceleratedBuilt(true);
        const unsoldPool = players.filter((p) => {
          if (p.club !== 'Auction Pool' || p.is_retired) return false;
          const out = nextOutcomes.get(p.player_id);
          return !out || !out.sold;
        });
        const accelPlayers = buildAcceleratedSetPlayers(unsoldPool, workingTeams);
        if (accelPlayers.length > 0) {
          for (const ap of accelPlayers) unauctionedSet.set(ap.player_id, ap);
          const accelMeta: AuctionSet = {
            key: 'accelerated',
            title: 'Set 12: Accelerated Unsold Round',
            shortLabel: 'Accelerated',
            players: accelPlayers,
          };
          const accelRes = fastSimSetPlayers(
            accelMeta,
            0,
            workingTeams,
            workingSquads,
            workingPlans,
            unauctionedSet,
            false,
            true
          );
          workingPlans = accelRes.updatedPlans;
          for (const o of accelRes.outcomesList) nextOutcomes.set(o.player.player_id, o);
          setSets((prev) => [...prev, accelMeta]);
        }
      }
      executeSql('COMMIT');
    } catch (err) {
      executeSql('ROLLBACK');
      throw err;
    }

    setAiPlans(workingPlans);

    if (Array.from(nextOutcomes.values()).some((o) => o.sold)) {
      await flushAuctionDb();
      refreshFromDb();
    }

    setOutcomes(nextOutcomes);
    setWrapUpOpen(true);
  };

  const allSoldOutcomes = useMemo(
    () => Array.from(outcomes.values()).filter((o) => o.sold && o.winner),
    [outcomes]
  );

  const userNewSignings = useMemo(
    () =>
      userTeam
        ? allSoldOutcomes
            .filter((o) => o.winner === userTeam.team_name)
            .sort((a, b) => b.priceCr - a.priceCr)
        : [],
    [allSoldOutcomes, userTeam]
  );

  const top5Buys = useMemo(
    () => [...allSoldOutcomes].sort((a, b) => b.priceCr - a.priceCr).slice(0, 5),
    [allSoldOutcomes]
  );

  const handleCompleteAuction = async () => {
    if (!userTeam) return;
    setFinalizing(true);
    try {
      await finalizeLiveAuctionInDb({
        totalSigned: allSoldOutcomes.length,
        userClubName: userTeam.team_name,
        userSignedCount: userNewSignings.length,
      });
      finishLiveAuctionSession({
        userSignings: userNewSignings.map((o) => ({ player: o.player, priceCr: o.priceCr })),
        topLeagueBuys: top5Buys.map((o) => ({
          player: o.player,
          clubName: o.winnerShort ?? o.winner ?? '',
          priceCr: o.priceCr,
        })),
      });
    } finally {
      setFinalizing(false);
    }
  };

  if (!userTeam || !season) return null;

  // Determine Jersey colors: winning club when hammered & sold, otherwise neutral auction charcoal/gold
  const isHammerSold =
    (lotPhase === 'hammer' || Boolean(activeOutcome?.sold)) && Boolean(highestBidder || activeOutcome?.winner);
  const winningTeamObj = isHammerSold
    ? teamByName.get(highestBidder ?? activeOutcome?.winner ?? '') ?? null
    : null;

  const stageJerseyPrimary = winningTeamObj?.primary_color ?? AUCTION_PRIMARY;
  const stageJerseySecondary = winningTeamObj?.secondary_color ?? AUCTION_ACCENT;
  const stageJerseyShort = winningTeamObj?.short_code ?? 'AUC';

  const highestBidderTeam = highestBidder ? teamByName.get(highestBidder) ?? null : null;

  // Wrap-Up Screen once auction finishes
  if (wrapUpOpen) {
    return (
      <div
        className={
          isMinimized
            ? 'hidden'
            : 'fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#090F1E] text-white'
        }
      >
        <div className="border-b border-slate-800 bg-[#111827] px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-500 text-slate-950">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[10px] font-black tracking-widest text-emerald-400 uppercase">
                  {isMega ? 'MEGA AUCTION' : 'MINI AUCTION'} {seasonNumber + 2026} COMPLETE
                </div>
                <h1 className="text-base font-black uppercase sm:text-lg">
                  Auction Wrap-Up & Franchise Signings
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <div className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5">
                <span className="text-slate-400">Your Squad:</span>{' '}
                <strong className="font-mono-num text-white">
                  {userTeam.current_squad_size}/25 ({userTeam.overseas_players} OS)
                </strong>
              </div>
              <div className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5">
                <span className="text-slate-400">Purse Left:</span>{' '}
                <strong className="font-mono-num text-emerald-400">
                  ₹{userTeam.remaining_purse_cr.toFixed(2)} Cr
                </strong>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-12">
          {/* Your Club's Signings */}
          <div className="rounded-lg border border-slate-700 bg-[#111827] p-4 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-black tracking-wider text-emerald-400 uppercase">
                {userTeam.team_name} — New Signings ({userNewSignings.length})
              </h2>
              <span className="font-mono-num text-xs text-slate-400">
                Spent ₹{userNewSignings.reduce((s, o) => s + o.priceCr, 0).toFixed(2)} Cr
              </span>
            </div>

            {userNewSignings.length === 0 ? (
              <div className="rounded border border-slate-800 bg-slate-900/70 p-6 text-center text-xs text-slate-400">
                No new signings made — your retained core enters the Post-Auction window intact.
              </div>
            ) : (
              <div className="max-h-96 divide-y divide-slate-800 overflow-y-auto rounded border border-slate-800 bg-slate-900/60">
                {userNewSignings.map((item) => (
                  <div
                    key={item.player.player_id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-sm font-mono-num text-xs font-black ${getOvrTierClasses(
                          item.player.overall
                        )}`}
                      >
                        {item.player.overall}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-white sm:text-sm">
                          {item.player.name}{' '}
                          {item.player.is_overseas && (
                            <span className="ml-1 rounded bg-amber-500/20 px-1 text-[9px] text-amber-300">
                              OS
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.player.role} • {item.player.archetype} • {item.player.age}y
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-num text-xs font-black text-emerald-400 sm:text-sm">
                      ₹{item.priceCr.toFixed(2)} Cr
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top 5 League-Wide Buys */}
          <div className="rounded-lg border border-slate-700 bg-[#111827] p-4 lg:col-span-5">
            <h2 className="mb-3 text-xs font-black tracking-wider text-amber-400 uppercase">
              Top 5 Most Expensive Buys League-Wide
            </h2>
            {top5Buys.length === 0 ? (
              <div className="rounded border border-slate-800 bg-slate-900/70 p-6 text-center text-xs text-slate-400">
                No auction sales recorded.
              </div>
            ) : (
              <div className="space-y-2">
                {top5Buys.map((b, i) => {
                  const wTeam = b.winner ? teamByName.get(b.winner) : null;
                  return (
                    <div
                      key={b.player.player_id}
                      className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/80 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono-num text-[11px] font-black text-amber-300">
                          #{i + 1}
                        </span>
                        {wTeam && (
                          <TeamLogo
                            shortCode={wTeam.short_code}
                            teamName={wTeam.team_name}
                            primaryColor={wTeam.primary_color}
                            secondaryColor={wTeam.secondary_color}
                            size="xs"
                            tone="dark"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-white">
                            {b.player.name}
                          </div>
                          <div className="text-[10px] font-bold text-slate-400">
                            {b.winner} ({b.player.overall} OVR • {b.player.archetype})
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono-num text-xs font-black text-amber-300">
                        ₹{b.priceCr.toFixed(2)} Cr
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-4 rounded border border-slate-800 bg-slate-900/60 p-3">
              <div className="mb-1.5 text-[10px] font-bold text-slate-400 uppercase">
                Post-Auction Franchise Purses
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {teams.map((t) => (
                  <div
                    key={t.team_id}
                    className="flex items-center justify-between rounded bg-slate-950 px-2 py-1"
                  >
                    <div className="flex items-center gap-1.5">
                      <TeamLogo
                        shortCode={t.short_code}
                        teamName={t.team_name}
                        primaryColor={t.primary_color}
                        secondaryColor={t.secondary_color}
                        size="xs"
                        tone="dark"
                      />
                      <span className="font-bold text-slate-200">{t.short_code}</span>
                    </div>
                    <span className="font-mono-num text-slate-400">
                      {Math.max(18, t.current_squad_size)}/25 • ₹{t.remaining_purse_cr.toFixed(1)}Cr
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800 bg-[#111827] px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              All 10 Playing XIs will be auto-ordered and clubs under 18 players topped up from unsold bargains.
            </div>
            <button
              type="button"
              disabled={finalizing}
              onClick={handleCompleteAuction}
              className="inline-flex items-center gap-2 rounded bg-[#16A34A] px-6 py-3 text-sm font-black tracking-wide text-white uppercase shadow-lg transition hover:bg-emerald-500 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {finalizing ? 'Finalizing Squads...' : 'Complete Auction & Open Trade Window >>'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isMinimized
          ? 'hidden'
          : 'fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#090F1E] text-white'
      }
    >
      {/* A. Top Forza-Style Auction House Header & Set Strip */}
      <header className="shrink-0 border-b border-slate-800 bg-[#111827] px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded bg-slate-800 px-2.5 py-1 text-xs font-black tracking-widest text-white uppercase ring-1 ring-slate-600">
              <Gavel className="h-4 w-4 text-amber-400" />
              <span>PLAYER AUCTION</span>
            </div>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                isMega
                  ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                  : 'bg-teal-500/20 text-teal-300 ring-1 ring-teal-400/40'
              }`}
            >
              {isMega ? `MEGA AUCTION ${seasonNumber + 2026}` : `MINI AUCTION ${seasonNumber + 2026}`}
            </span>
            {currentSet && (
              <span className="hidden text-xs font-bold text-slate-300 md:inline">
                Set {setIdx + 1}/{sets.length} • {currentSet.title}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Purse Left </span>
              <strong className="font-mono-num text-emerald-400">
                ₹{userTeam.remaining_purse_cr.toFixed(2)} Cr
              </strong>
            </div>
            <div className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Squad </span>
              <strong className="font-mono-num text-white">
                {userTeam.current_squad_size}/25
              </strong>
            </div>
            <div className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase">OS </span>
              <strong className="font-mono-num text-amber-300">
                {userTeam.overseas_players}/8
              </strong>
            </div>
            <button
              type="button"
              onClick={() => {
                setPaused(true);
                setPauseAssessorTab('mine');
                if (!assessedClubName) {
                  setAssessedClubName(
                    teams.find((t) => t.team_id !== userTeam.team_id)?.team_name ??
                      userTeam.team_name
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 rounded border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-[11px] font-black text-amber-200 uppercase transition hover:bg-amber-500/35"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause &amp; Squads</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRivalPurses((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
            >
              <Users className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">All 10 Purses</span>
              {showRivalPurses ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible All 10 Franchises Purse & Slots Strip */}
        {showRivalPurses && (
          <div className="mt-2 grid grid-cols-1 gap-1.5 rounded border border-slate-700 bg-slate-950 p-2 sm:grid-cols-2 lg:grid-cols-5">
            {teams.map((t) => {
              const isUser = t.team_id === userTeam.team_id;
              const plan = aiPlans.get(t.team_name);
              const focusText = isUser
                ? `Slots Left: ${t.slots_available} (${t.overseas_slots_available} OS)`
                : plan?.focusLabel ?? 'Value & Depth Hunting';
              return (
                <div
                  key={t.team_id}
                  className={`flex flex-col gap-0.5 rounded px-2 py-1.5 text-[11px] ${
                    isUser
                      ? 'border border-emerald-500/60 bg-emerald-950/50'
                      : 'border border-slate-800 bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <TeamLogo
                        shortCode={t.short_code}
                        teamName={t.team_name}
                        primaryColor={t.primary_color}
                        secondaryColor={t.secondary_color}
                        size="sm"
                        tone="dark"
                      />
                      <span className="truncate font-extrabold text-white">
                        {t.short_code} {isUser ? '(YOU)' : ''}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono-num text-slate-300">
                      ₹{t.remaining_purse_cr.toFixed(1)}Cr • {t.current_squad_size}/25 ({t.overseas_players} OS)
                    </span>
                  </div>
                  <div className="truncate text-[9.5px] font-bold text-amber-300/90">
                    {focusText}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Horizontal Scrollable Set Progress Pills */}
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {sets.map((s, idx) => {
            const isCurr = idx === setIdx;
            const isDone = idx < setIdx;
            const remainingInSet =
              s.players.length - s.players.filter((p) => outcomes.has(p.player_id)).length;
            return (
              <div
                key={s.key}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-[10px] font-extrabold uppercase transition ${
                  isCurr
                    ? 'bg-teal-400 text-slate-950 shadow-sm'
                    : isDone
                    ? 'bg-slate-800/80 text-slate-500 line-through'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                <span>{s.shortLabel}</span>
                <span
                  className={`rounded-full px-1.5 font-mono-num text-[9px] ${
                    isCurr ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  {remainingInSet}
                </span>
              </div>
            );
          })}
          {!acceleratedBuilt && (
            <div className="inline-flex shrink-0 items-center gap-1 rounded border border-dashed border-slate-700 bg-slate-900/50 px-2.5 py-1 text-[10px] font-bold text-slate-500 uppercase">
              Accelerated (Pending)
            </div>
          )}
        </div>
      </header>

      {/* Main Split-Panel Auction Room (~40% Left Pool List / ~60% Right AUCTION DETAILS Stage) */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 lg:grid lg:grid-cols-12 lg:overflow-hidden lg:p-4">
        {/* B. Left Column (~40% = 5 cols): Players Remaining in Current Pool */}
        <section className="order-2 flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-700/80 bg-[#0F172A] lg:order-1 lg:col-span-5">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 px-3 py-2">
            <span className="text-[11px] font-black tracking-wider text-slate-300 uppercase">
              {currentSet ? currentSet.title : 'Pool Queue'}
            </span>
            <span className="font-mono-num text-[11px] font-bold text-slate-400">
              {currentSet ? `${currentSet.players.length} Players` : '0'}
            </span>
          </div>

          <div className="max-h-72 flex-1 space-y-2 overflow-y-auto p-2.5 lg:max-h-none">
            {currentSet?.players.map((p, idx) => {
              const isActive = idx === lotIdx;
              const proc = outcomes.get(p.player_id);
              const jerseyNum = getPlayerJerseyNumber(p);

              const rowTarget = targetByPlayerId.get(p.player_id);

              if (isActive) {
                return (
                  <div
                    key={p.player_id}
                    className="relative -mx-0.5 flex items-center justify-between gap-2.5 rounded-md border-l-4 border-l-amber-500 bg-white px-3 py-2.5 text-slate-900 shadow-lg transition-all"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CricketJerseySvg
                        primaryColor={stageJerseyPrimary}
                        secondaryColor={stageJerseySecondary}
                        shortCode={stageJerseyShort}
                        jerseyNumber={jerseyNum}
                        className="h-12 w-12 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="animate-pulse rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-black tracking-wide text-slate-950 uppercase">
                            ON THE BLOCK
                          </span>
                          {rowTarget && (
                            <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-mono-num text-[9px] font-black text-white uppercase">
                              ★ TARGET ≤ ₹{rowTarget.max_bid_cr.toFixed(2)}Cr
                            </span>
                          )}
                          {p.is_overseas && (
                            <span className="rounded bg-slate-900 px-1 text-[9px] font-black text-amber-400">
                              OS
                            </span>
                          )}
                          {p.scouted_prospect && (
                            <span className="rounded bg-cyan-600 px-1.5 py-0.5 text-[9px] font-black text-white uppercase">
                              ACADEMY
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-sm font-black text-slate-950">
                          {p.name}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600">
                          {p.age}y • {ROLE_STYLE[p.role].short} • {p.archetype}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono-num text-xs font-black ${getOvrTierClasses(
                          p.overall
                        )}`}
                      >
                        {p.overall} OVR
                      </span>
                      <div className="text-right font-mono-num">
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          {highestBidder ? 'High Bid' : 'Base'}
                        </div>
                        <div className="text-xs font-black text-emerald-700">
                          ₹{(highestBidder ? currentBidCr : Math.max(0.3, p.base_price_cr)).toFixed(2)} Cr
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={p.player_id}
                  className={`flex items-center justify-between gap-2 rounded border px-2.5 py-2 transition ${
                    proc
                      ? 'border-slate-800/70 bg-slate-900/50 opacity-75'
                      : 'border-slate-700/80 bg-slate-800/80'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <CricketJerseySvg
                      primaryColor={
                        proc?.sold && proc.winner
                          ? teamByName.get(proc.winner)?.primary_color ?? AUCTION_PRIMARY
                          : AUCTION_PRIMARY
                      }
                      secondaryColor={
                        proc?.sold && proc.winner
                          ? teamByName.get(proc.winner)?.secondary_color ?? AUCTION_ACCENT
                          : AUCTION_ACCENT
                      }
                      shortCode={proc?.winnerShort ?? 'AUC'}
                      jerseyNumber={jerseyNum}
                      className="h-9 w-9 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="truncate text-xs font-extrabold text-white">{p.name}</span>
                        {p.is_overseas && (
                          <span className="rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                            OS
                          </span>
                        )}
                        {p.scouted_prospect && (
                          <span className="rounded bg-cyan-500/25 px-1 text-[9px] font-black text-cyan-200 uppercase">
                            ACADEMY
                          </span>
                        )}
                        {rowTarget && !proc && (
                          <span className="rounded bg-amber-500/25 px-1 font-mono-num text-[9px] font-black text-amber-300 uppercase">
                            ★ TARGET ₹{rowTarget.max_bid_cr.toFixed(2)}Cr
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {p.age}y • {ROLE_STYLE[p.role].short} • {p.archetype}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`rounded px-1.5 py-0.2 font-mono-num text-[10px] font-black ${getOvrTierClasses(
                        p.overall
                      )}`}
                    >
                      {p.overall}
                    </span>
                    {proc ? (
                      proc.sold ? (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono-num text-[9px] font-black text-emerald-300 uppercase">
                          SOLD • {proc.winnerShort} ₹{proc.priceCr.toFixed(2)}Cr
                        </span>
                      ) : (
                        <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[9px] font-black text-slate-300 uppercase">
                          UNSOLD
                        </span>
                      )
                    ) : (
                      <span className="font-mono-num text-[10px] font-bold text-slate-300">
                        Base ₹{Math.max(0.3, p.base_price_cr).toFixed(2)}Cr
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* C. Right Column (~60% = 7 cols): AUCTION DETAILS Live Stage */}
        <section className="order-1 flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-700 bg-[#111827] shadow-2xl lg:order-2 lg:col-span-7">
          {/* Bright Teal/Emerald Header Bar */}
          <div className="flex shrink-0 items-center justify-between bg-gradient-to-r from-teal-400 via-emerald-400 to-teal-500 px-4 py-2 text-slate-950">
            <div className="text-xs font-black tracking-wider uppercase sm:text-sm">
              AUCTION DETAILS • {currentSet?.title.toUpperCase() ?? 'AUCTION STAGE'}
            </div>
            <div className="rounded bg-slate-950/15 px-2 py-0.5 font-mono-num text-xs font-black">
              Lot {currentSet ? `${lotIdx + 1} / ${currentSet.players.length}` : '0 / 0'}
            </div>
          </div>

          {activePlayer ? (
            <>
              {/* Hero Stage Area */}
              <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:grid-cols-12 sm:p-5">
                {/* Left Stats & Profile */}
                <div className="space-y-3 sm:col-span-7">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-black text-sky-300 uppercase">
                          {activePlayer.role}
                        </span>
                        <span className="text-xs font-semibold text-slate-300">
                          {activePlayer.nationality} • {activePlayer.age} yrs
                        </span>
                        {activePlayer.is_overseas && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                            OS
                          </span>
                        )}
                        {activePlayer.scouted_prospect && (
                          <span className="inline-flex items-center gap-1 rounded bg-cyan-500/25 px-1.5 py-0.5 text-[10px] font-black text-cyan-200 uppercase">
                            <Sparkles className="h-3 w-3" /> ACADEMY PROSPECT
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
                        {activePlayer.name}
                      </h2>
                    </div>

                    <div
                      className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-md font-mono-num shadow-md ${getOvrTierClasses(
                        activePlayer.overall
                      )}`}
                    >
                      <span className="text-lg leading-none font-black">{activePlayer.overall}</span>
                      <span className="text-[8px] font-extrabold uppercase">OVR</span>
                    </div>
                  </div>

                  {/* Role Tags + Personality + Special Attribute + Potential */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <RoleTags player={activePlayer} tone="dark" size="sm" />
                    <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-semibold text-slate-200">
                      {activePlayer.attribute}
                    </span>
                    {activePlayer.special_attribute && (
                      <span className="rounded border border-amber-500/40 bg-amber-950/50 px-2 py-0.5 font-semibold text-amber-200">
                        {activePlayer.special_attribute}
                      </span>
                    )}
                    {activeDiscoveredScout && (
                      <>
                        <span className="rounded border border-cyan-500/50 bg-cyan-950/60 px-2 py-0.5 font-mono-num font-extrabold text-cyan-300">
                          POT{' '}
                          {activeDiscoveredScout.potential_snapshot ??
                            activePlayer.potential ??
                            activePlayer.overall}
                        </span>
                        {activeDiscoveredScout.fit_reason && (
                          <span className="rounded border border-cyan-500/40 bg-cyan-900/40 px-2 py-0.5 font-semibold text-cyan-200">
                            {activeDiscoveredScout.fit_reason}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {/* Auction Strategy Target Banner */}
                  {activeTarget && (
                    <div className="rounded-md border border-cyan-400/60 bg-cyan-500/15 px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 font-black tracking-wide text-cyan-300 uppercase">
                          <Crosshair className="h-3.5 w-3.5" />
                          Target Player • Strategy Cap ₹{activeTarget.max_bid_cr.toFixed(2)} Cr
                        </div>
                        <span
                          className={`rounded px-2 py-0.5 font-mono-num text-[10px] font-black uppercase ${
                            highestBidder === userTeam?.team_name
                              ? 'bg-emerald-600 text-white'
                              : nextBidCr <= activeTarget.max_bid_cr
                                ? 'bg-cyan-400 text-slate-950'
                                : 'bg-rose-600 text-white'
                          }`}
                        >
                          {highestBidder === userTeam?.team_name
                            ? 'Leading Bid'
                            : nextBidCr <= activeTarget.max_bid_cr
                              ? `Within Cap (Next ₹${nextBidCr.toFixed(2)}Cr)`
                              : `Over Cap (Next ₹${nextBidCr.toFixed(2)}Cr)`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Compact BAT / BOWL / FIELD / AGG Stat Bars */}
                  <div className="grid grid-cols-2 gap-2 rounded-md border border-slate-800 bg-slate-900/80 p-3">
                    {[
                      { label: 'BAT', val: activePlayer.bat, color: 'bg-sky-500' },
                      { label: 'BOWL', val: activePlayer.bowl, color: 'bg-rose-500' },
                      { label: 'FIELD', val: activePlayer.field, color: 'bg-emerald-500' },
                      { label: 'AGG', val: activePlayer.aggression, color: 'bg-amber-500' },
                    ].map((st) => (
                      <div key={st.label}>
                        <div className="flex justify-between text-[10px] font-bold text-slate-400">
                          <span>{st.label}</span>
                          <span className="font-mono-num text-white">{st.val}</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full rounded-full ${st.color}`}
                            style={{ width: `${Math.min(100, st.val)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Compact Live Bid Log (Last 4 Bids) */}
                  <div className="rounded-md border border-slate-800 bg-slate-950/80 p-2.5">
                    <div className="mb-1.5 text-[10px] font-black tracking-wider text-slate-400 uppercase">
                      Live Paddle Log
                    </div>
                    {bidLog.length === 0 ? (
                      <div className="text-[11px] text-slate-500">
                        Opening floor at ₹{basePriceCr.toFixed(2)} Cr — waiting for first paddle...
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {bidLog.slice(-4).map((b, i) => {
                          const bidTeam = teamByName.get(b.clubName);
                          return (
                            <React.Fragment key={`${b.clubName}-${b.amountCr}-${i}`}>
                              {i > 0 && <ArrowRight className="h-3 w-3 text-slate-600" />}
                              <span
                                className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 font-mono-num text-[11px] font-extrabold ${
                                  b.isUser
                                    ? 'bg-emerald-600 text-white'
                                    : b.targetBadge
                                    ? 'border border-amber-500/40 bg-amber-950/60 text-amber-200'
                                    : 'bg-slate-800 text-slate-200'
                                }`}
                              >
                                <TeamLogo
                                  shortCode={bidTeam?.short_code ?? b.shortCode}
                                  teamName={b.clubName}
                                  primaryColor={bidTeam?.primary_color}
                                  secondaryColor={bidTeam?.secondary_color}
                                  size="xs"
                                  tone="dark"
                                />
                                <span>
                                  {b.isUser ? 'YOU' : b.shortCode} ₹{b.amountCr.toFixed(2)} Cr
                                </span>
                                {!b.isUser && b.targetBadge && (
                                  <span className="font-sans text-[9px] font-black text-amber-300 uppercase">
                                    • {b.targetBadge}
                                  </span>
                                )}
                              </span>
                            </React.Fragment>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Center-Right Cricket Jersey Showcase */}
                <div className="relative flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-gradient-to-b from-slate-900 to-[#090D16] p-4 sm:col-span-5">
                  <CricketJerseySvg
                    primaryColor={stageJerseyPrimary}
                    secondaryColor={stageJerseySecondary}
                    shortCode={stageJerseyShort}
                    jerseyNumber={getPlayerJerseyNumber(activePlayer)}
                    surname={activePlayer.name}
                    showSurname
                    className="h-40 w-40 transition-all duration-300 sm:h-48 sm:w-48"
                  />
                  {lotPhase === 'hammer' && (
                    <div
                      className={`mt-2 rounded border-2 px-4 py-1 text-sm font-black tracking-widest uppercase shadow-lg ${
                        isHammerSold
                          ? 'border-emerald-300 bg-emerald-600 text-white'
                          : 'border-red-400 bg-red-900/90 text-red-100'
                      }`}
                    >
                      {isHammerSold ? `SOLD TO ${stageJerseyShort}!` : 'UNSOLD'}
                    </div>
                  )}
                  {lotPhase !== 'hammer' && (
                    <div className="mt-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      Jersey #{getPlayerJerseyNumber(activePlayer)}
                    </div>
                  )}
                </div>
              </div>

              {/* Forza-Style Bottom Bidder / Bid / Gavel Strip */}
              <div className="grid shrink-0 grid-cols-1 gap-2 border-t border-slate-800 bg-[#0B1120] px-4 py-3 sm:grid-cols-3 sm:items-center">
                {/* Left: Highest Bidder */}
                <div className="flex items-center gap-2.5">
                  {highestBidderTeam ? (
                    <>
                      <TeamLogo
                        shortCode={highestBidderTeam.short_code}
                        teamName={highestBidderTeam.team_name}
                        primaryColor={highestBidderTeam.primary_color}
                        secondaryColor={highestBidderTeam.secondary_color}
                        size="md"
                        tone="dark"
                      />
                      <div className="min-w-0">
                        <div className="text-[10px] font-black text-slate-400 uppercase">
                          HIGHEST BIDDER
                        </div>
                        <div className="truncate text-xs font-black text-white sm:text-sm">
                          {highestBidderTeam.team_name}
                          {highestBidderTeam.team_id === userTeam.team_id ? ' (YOU)' : ''}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-500">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-[10px] font-black text-slate-400 uppercase">
                          HIGHEST BIDDER
                        </div>
                        <div className="text-xs font-bold text-slate-400">No Bids Yet</div>
                      </div>
                    </>
                  )}
                </div>

                {/* Center: Current Bid & Base Price */}
                <div className="flex items-center justify-between gap-4 border-y border-slate-800 py-2 sm:justify-center sm:border-x sm:border-y-0 sm:px-3 sm:py-0">
                  <div>
                    <div className="text-[10px] font-black text-slate-400 uppercase">
                      CURRENT BID
                    </div>
                    <div className="font-mono-num text-lg font-black text-emerald-400">
                      ₹{(highestBidder ? currentBidCr : basePriceCr).toFixed(2)} Cr
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-black text-slate-400 uppercase">
                      BASE PRICE
                    </div>
                    <div className="font-mono-num text-xs font-bold text-slate-300">
                      ₹{basePriceCr.toFixed(2)} Cr
                    </div>
                  </div>
                </div>

                {/* Right: Animated Gavel Countdown */}
                <div className="flex flex-col sm:items-end">
                  <div className="text-[10px] font-black text-slate-400 uppercase">
                    GAVEL STATUS
                  </div>
                  <div className="mt-1 flex w-full items-center gap-2 sm:max-w-[210px]">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all duration-300 ${
                          lotPhase === 'hammer'
                            ? highestBidder
                              ? 'w-full bg-emerald-500'
                              : 'w-full bg-red-500'
                            : lotPhase === 'going_twice'
                            ? 'w-5/6 bg-red-500'
                            : lotPhase === 'going_once'
                            ? 'w-1/2 bg-amber-400'
                            : 'w-1/5 bg-teal-400'
                        }`}
                      />
                    </div>
                    <span
                      className={`shrink-0 text-xs font-black uppercase ${
                        lotPhase === 'hammer'
                          ? highestBidder
                            ? 'text-emerald-400'
                            : 'text-red-400'
                          : lotPhase === 'going_twice'
                          ? 'animate-pulse text-red-400'
                          : lotPhase === 'going_once'
                          ? 'text-amber-300'
                          : 'text-teal-300'
                      }`}
                    >
                      {lotPhase === 'hammer'
                        ? highestBidder
                          ? 'SOLD!'
                          : 'UNSOLD'
                        : lotPhase === 'going_twice'
                        ? 'Going Twice...'
                        : lotPhase === 'going_once'
                        ? 'Going Once...'
                        : 'Bidding Open'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Manager Action Controls Bar */}
              <div className="shrink-0 border-t border-slate-800 bg-[#111827] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-initial">
                    <button
                      type="button"
                      disabled={!userBidLegality.canBid || lotPhase === 'hammer'}
                      onClick={handleUserBid}
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-[#16A34A] px-6 py-3 font-mono-num text-sm font-black tracking-wide text-white uppercase shadow-lg transition hover:bg-emerald-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      <Gavel className="h-4 w-4" />
                      <span>BID ₹{nextBidCr.toFixed(2)} Cr</span>
                    </button>
                    {!userBidLegality.canBid && userBidLegality.reason && (
                      <span className="text-[11px] font-semibold text-amber-300">
                        {userBidLegality.reason}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPaused(true);
                        setPauseAssessorTab('mine');
                        if (!assessedClubName) {
                          setAssessedClubName(
                            teams.find((t) => t.team_id !== userTeam.team_id)?.team_name ??
                              userTeam.team_name
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded border border-amber-400/60 bg-amber-500/20 px-3 py-2 text-xs font-extrabold text-amber-200 uppercase transition hover:bg-amber-500/35"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      Pause
                    </button>
                    <button
                      type="button"
                      disabled={lotPhase === 'hammer'}
                      onClick={handleSkipPlayer}
                      className="inline-flex items-center gap-1.5 rounded border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-extrabold text-slate-200 uppercase transition hover:bg-slate-700 disabled:opacity-50"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      Skip Player
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipPool}
                      className="inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-xs font-extrabold text-amber-200 uppercase transition hover:bg-amber-900/70"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      Skip Pool
                    </button>
                    <button
                      type="button"
                      onClick={handleSkipRestOfAuction}
                      className="inline-flex items-center gap-1.5 rounded border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-extrabold text-rose-200 uppercase transition hover:bg-rose-900/60"
                    >
                      Skip Rest of Auction
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-400">
              Loading next auction lot...
            </div>
          )}
        </section>
      </div>

      {/* Pool Summary Modal when Skip Pool finishes a set */}
      {poolSummaryModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-700 bg-[#111827] text-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3">
              <div>
                <div className="text-[10px] font-black tracking-wider text-teal-400 uppercase">
                  POOL FAST-SIM SUMMARY
                </div>
                <h3 className="text-sm font-black uppercase">{poolSummaryModal.setTitle}</h3>
              </div>
              <button
                type="button"
                onClick={handleClosePoolSummary}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 divide-y divide-slate-800 overflow-y-auto p-3">
              {poolSummaryModal.items.map((item) => (
                <div
                  key={item.player.player_id}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-sm font-mono-num text-[10px] font-black ${getOvrTierClasses(
                        item.player.overall
                      )}`}
                    >
                      {item.player.overall}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-extrabold text-white">
                        {item.player.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {item.player.role} • {item.player.archetype}
                      </div>
                    </div>
                  </div>
                  {item.sold ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded bg-emerald-500/20 px-2 py-0.5 font-mono-num text-[11px] font-black text-emerald-300">
                      <TeamLogo
                        shortCode={item.winnerShort ?? ''}
                        teamName={item.winner ?? ''}
                        primaryColor={item.winner ? teamByName.get(item.winner)?.primary_color : undefined}
                        secondaryColor={item.winner ? teamByName.get(item.winner)?.secondary_color : undefined}
                        size="xs"
                        tone="dark"
                      />
                      {item.winnerShort} • ₹{item.priceCr.toFixed(2)} Cr
                    </span>
                  ) : (
                    <span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-400 uppercase">
                      UNSOLD
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="flex shrink-0 justify-end border-t border-slate-800 bg-slate-900 px-4 py-3">
              <button
                type="button"
                onClick={handleClosePoolSummary}
                className="inline-flex items-center gap-2 rounded bg-[#16A34A] px-5 py-2 text-xs font-black text-white uppercase hover:bg-emerald-500"
              >
                Continue to Next Pool
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paused Auction — Squad & Franchise Assessor Modal */}
      {paused && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/90 p-2.5 backdrop-blur-sm sm:p-5">
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-amber-400/40 bg-[#0F172A] text-white shadow-2xl">
            {/* Pause Header */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#111827] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded bg-amber-500 px-2.5 py-1 text-[11px] font-black tracking-wider text-slate-950 uppercase">
                  <Pause className="h-3.5 w-3.5" />
                  AUCTION PAUSED
                </span>
                {activePlayer && currentSet && (
                  <span className="text-xs font-bold text-slate-300">
                    Frozen on {activePlayer.name} ({currentSet.shortLabel} • High Bid ₹
                    {(highestBidder ? currentBidCr : basePriceCr).toFixed(2)} Cr)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPauseAssessorTab('mine')}
                  className={`rounded px-3 py-1.5 text-[11px] font-extrabold uppercase transition ${
                    pauseAssessorTab === 'mine'
                      ? 'bg-[#FEFCE8] text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  My Squad &amp; Buys ({userTeam.current_squad_size}/25)
                </button>
                <button
                  type="button"
                  onClick={() => setPauseAssessorTab('all')}
                  className={`rounded px-3 py-1.5 text-[11px] font-extrabold uppercase transition ${
                    pauseAssessorTab === 'all'
                      ? 'bg-[#FEFCE8] text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  All 10 Franchises
                </button>
              </div>
            </div>

            {/* Pause Body */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {(() => {
                const targetClubName =
                  pauseAssessorTab === 'mine'
                    ? userTeam.team_name
                    : assessedClubName || userTeam.team_name;
                const targetTeam = teamByName.get(targetClubName) ?? userTeam;
                const clubSquad = [...(squadsByClub.get(targetTeam.team_name) ?? [])].sort(
                  (a, b) => b.overall - a.overall
                );
                const clubBuys = allSoldOutcomes
                  .filter((o) => o.winner === targetTeam.team_name)
                  .sort((a, b) => b.priceCr - a.priceCr);
                const boughtIds = new Set(clubBuys.map((b) => b.player.player_id));
                const retainedPlayers = clubSquad.filter((p) => !boughtIds.has(p.player_id));

                const batC = clubSquad.filter((p) => p.role === 'Batsman').length;
                const bowlC = clubSquad.filter((p) => p.role === 'Bowler').length;
                const arC = clubSquad.filter((p) => p.role === 'All-Rounder').length;
                const wkC = clubSquad.filter((p) => p.role === 'Wicketkeeper').length;
                const paceC = clubSquad.filter((p) => getBowlingType(p) === 'PACE').length;
                const spinC = clubSquad.filter((p) => getBowlingType(p) === 'SPIN').length;
                const plan = aiPlans.get(targetTeam.team_name);

                return (
                  <div className="space-y-4">
                    {pauseAssessorTab === 'all' && (
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                        {teams.map((t) => {
                          const selected = t.team_name === targetTeam.team_name;
                          return (
                            <button
                              key={t.team_id}
                              type="button"
                              onClick={() => setAssessedClubName(t.team_name)}
                              className={`flex items-center justify-between gap-1.5 rounded-md border px-2.5 py-2 text-left text-xs transition ${
                                selected
                                  ? 'border-amber-400 bg-slate-800 text-white ring-1 ring-amber-400/50'
                                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                <TeamLogo
                                  shortCode={t.short_code}
                                  teamName={t.team_name}
                                  primaryColor={t.primary_color}
                                  secondaryColor={t.secondary_color}
                                  size="xs"
                                  tone="dark"
                                />
                                <span className="truncate font-extrabold">
                                  {t.short_code}
                                  {t.team_id === userTeam.team_id ? '★' : ''}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono-num text-[10px] text-emerald-400">
                                ₹{t.remaining_purse_cr.toFixed(1)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Club Snapshot Banner */}
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-700 p-3.5"
                      style={{
                        background: `linear-gradient(90deg, ${targetTeam.primary_color}44 0%, #111827 70%)`,
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <TeamLogo
                          shortCode={targetTeam.short_code}
                          teamName={targetTeam.team_name}
                          primaryColor={targetTeam.primary_color}
                          secondaryColor={targetTeam.secondary_color}
                          size="md"
                          tone="dark"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-black uppercase sm:text-base">
                              {targetTeam.team_name}
                            </h3>
                            {targetTeam.team_id === userTeam.team_id && (
                              <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black uppercase">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-300">
                            BAT {batC} • WK {wkC} • AR {arC} • BOWL {bowlC} (Pace {paceC} / Spin {spinC})
                            {plan && targetTeam.team_id !== userTeam.team_id && (
                              <span className="ml-2 text-amber-300">• Focus: {plan.focusLabel}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num">
                        <span className="rounded border border-emerald-500/40 bg-emerald-950/60 px-2.5 py-1 font-extrabold text-emerald-300">
                          Purse ₹{targetTeam.remaining_purse_cr.toFixed(2)} Cr
                        </span>
                        <span className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-bold text-white">
                          Squad {targetTeam.current_squad_size}/25
                        </span>
                        <span className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-bold text-amber-300">
                          OS {targetTeam.overseas_players}/8
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {/* Left: Bought in This Auction */}
                      <div className="overflow-hidden rounded-md border border-emerald-500/35 bg-[#111827]">
                        <div className="flex items-center justify-between border-b border-slate-800 bg-emerald-950/35 px-3.5 py-2 text-xs font-extrabold text-emerald-300 uppercase">
                          <span>Bought in This Auction ({clubBuys.length})</span>
                          <span className="font-mono-num">
                            Total ₹{clubBuys.reduce((s, b) => s + b.priceCr, 0).toFixed(2)} Cr
                          </span>
                        </div>
                        {clubBuys.length === 0 ? (
                          <div className="p-5 text-center text-xs text-slate-400">
                            No auction signings completed yet by {targetTeam.short_code}.
                          </div>
                        ) : (
                          <div className="max-h-72 divide-y divide-slate-800 overflow-y-auto">
                            {clubBuys.map((b) => (
                              <div
                                key={b.player.player_id}
                                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-xs font-mono-num text-[10px] font-black ${getOvrTierClasses(
                                      b.player.overall
                                    )}`}
                                  >
                                    {b.player.overall}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 truncate font-bold text-white">
                                      <span className="truncate">{b.player.name}</span>
                                      {b.player.is_overseas && (
                                        <span className="rounded bg-amber-500/20 px-1 text-[9px] font-black text-amber-300">
                                          OS
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      {ROLE_STYLE[b.player.role].short} • {b.player.archetype} • {b.player.age}y
                                    </div>
                                  </div>
                                </div>
                                <span className="shrink-0 font-mono-num font-black text-emerald-400">
                                  ₹{b.priceCr.toFixed(2)} Cr
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Right: Retained / Current Squad */}
                      <div className="overflow-hidden rounded-md border border-slate-700 bg-[#111827]">
                        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-slate-200 uppercase">
                          <span>Retained / Pre-Auction Core ({retainedPlayers.length})</span>
                          <span className="text-[10px] text-slate-400">Sorted by OVR</span>
                        </div>
                        {retainedPlayers.length === 0 ? (
                          <div className="p-5 text-center text-xs text-slate-400">
                            No retained players on this roster.
                          </div>
                        ) : (
                          <div className="max-h-72 divide-y divide-slate-800 overflow-y-auto">
                            {retainedPlayers.map((p) => (
                              <div
                                key={p.player_id}
                                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-xs font-mono-num text-[10px] font-black ${getOvrTierClasses(
                                      p.overall
                                    )}`}
                                  >
                                    {p.overall}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 truncate font-bold text-white">
                                      <span className="truncate">{p.name}</span>
                                      {p.is_overseas && (
                                        <span className="rounded bg-amber-500/20 px-1 text-[9px] font-black text-amber-300">
                                          OS
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      {ROLE_STYLE[p.role].short} • {p.archetype} • {p.age}y
                                    </div>
                                  </div>
                                </div>
                                <span className="shrink-0 font-mono-num text-[11px] font-bold text-slate-300">
                                  ₹{p.current_salary_cr.toFixed(1)} Cr
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Pause Footer */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#111827] px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={minimizeLiveAuctionRoom}
                className="inline-flex items-center gap-1.5 rounded border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs font-extrabold text-slate-200 uppercase transition hover:bg-slate-700"
              >
                <Eye className="h-3.5 w-3.5 text-sky-400" />
                Browse Main Game (Keep Paused)
              </button>

              <button
                type="button"
                onClick={() => setPaused(false)}
                className="inline-flex items-center gap-2 rounded bg-[#16A34A] px-5 py-2.5 text-xs font-black tracking-wide text-white uppercase shadow-lg transition hover:bg-emerald-500 sm:text-sm"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume Live Auction &gt;&gt;
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
