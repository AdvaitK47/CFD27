import React, { useMemo } from 'react';
import {
  Calendar,
  Coins,
  Star,
  Wallet,
} from 'lucide-react';
import { formatDisplayDate } from '../db/database';
import { useGame } from '../store/GameContext';
import { AudioControls } from './AudioControls';
import { DirectorAvatar } from './DirectorAvatar';
import { TeamLogo } from './TeamLogo';

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65;
}

export const TopHeaderBar: React.FC = () => {
  const {
    teams,
    players,
    manager,
    season,
    activeTeam,
  } = useGame();

  const clubOvr = useMemo(() => {
    if (!activeTeam) return 80;
    const top11 = players
      .filter((p) => p.club === activeTeam.team_name)
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 11);
    if (top11.length === 0) return 75;
    return Math.round(top11.reduce((s, p) => s + p.overall, 0) / top11.length);
  }, [players, activeTeam]);

  const leagueRankText = useMemo(() => {
    if (!activeTeam) return 'Pre-Season';
    const anyPlayed = teams.some((t) => t.wins + t.losses > 0);
    if (!anyPlayed) return 'Pre-Season';
    const sorted = [...teams].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const nrrA =
        (a.overs_for > 0 ? a.runs_for / a.overs_for : 0) -
        (a.overs_against > 0 ? a.runs_against / a.overs_against : 0);
      const nrrB =
        (b.overs_for > 0 ? b.runs_for / b.overs_for : 0) -
        (b.overs_against > 0 ? b.runs_against / b.overs_against : 0);
      return nrrB - nrrA;
    });
    const idx = sorted.findIndex((t) => t.team_id === activeTeam.team_id);
    const pos = idx + 1;
    const suffix = pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th';
    return `${pos}${suffix} Place`;
  }, [teams, activeTeam]);

  if (!activeTeam || !season || !manager) return null;

  const lightBanner = isLightHex(activeTeam.primary_color);
  const bannerTextClass = lightBanner ? 'text-slate-950' : 'text-white';
  const bannerSubClass = lightBanner ? 'text-slate-800' : 'text-white/80';

  return (
    <header className="sticky top-0 z-30 shrink-0 shadow-md">
      {/* Row 1: Top Dark Charcoal Status Strip (#111827) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#111827] px-3 py-1.5 text-white sm:px-4">
        {/* Left: Official CFD 27 Logo + Director Portrait + Rating + Name */}
        <div className="flex min-w-0 items-center gap-2">
          <div
            title="CFD 27: Cricket Franchise Director 27"
            className="hidden h-8 items-center gap-1.5 overflow-hidden rounded bg-white/95 px-2 py-0.5 shadow-2xs ring-1 ring-slate-200/80 sm:inline-flex"
          >
            <img
              src="/CFD27.png"
              alt="CFD 27"
              className="h-7 w-auto scale-125 object-contain select-none"
            />
            <span className="hidden pl-1 text-[10px] font-black tracking-tight text-slate-900 uppercase xl:inline">
              Cricket Franchise Director 27
            </span>
          </div>
          <DirectorAvatar
            gender={manager.gender}
            avatarId={manager.avatar_id}
            outfitId={manager.outfit_id}
            framing="icon"
            className="h-9 w-8 shrink-0 rounded border border-slate-700"
          />
          <div
            title="Director Rating"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xs bg-amber-500 font-mono-num text-xs font-extrabold text-slate-950 shadow-xs"
          >
            {manager.director_rating}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-xs font-extrabold text-white">
              {manager.name}
            </div>
            <div className="text-[10px] font-medium text-slate-400">
              Director of Cricket
            </div>
          </div>
        </div>

        {/* Right: Club Wealth Coin, Purse Left, Phase Pill, Director Level, Clubs Switcher */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Club Wealth */}
          <div className="hidden items-center gap-1.5 text-xs sm:inline-flex">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
              <Coins className="h-3.5 w-3.5" />
            </span>
            <span className="font-mono-num font-extrabold text-white">
              ₹{activeTeam.club_wealth_cr.toFixed(1)} Cr
            </span>
          </div>

          {/* Purse Left */}
          <div className="inline-flex items-center gap-1.5 text-xs">
            <Wallet className="h-3.5 w-3.5 text-emerald-400" />
            <div className="leading-tight">
              <div className="font-mono-num text-xs font-extrabold text-white">
                ₹{activeTeam.remaining_purse_cr.toFixed(2)} Cr
              </div>
              <div className="hidden text-[9px] text-slate-400 sm:block">Purse</div>
            </div>
          </div>

          {/* Current Phase Pill */}
          <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-300 uppercase">
            {season.phase}
          </span>

          {/* Audio Controls (Music & SFX) */}
          <AudioControls variant="compact" />

          {/* Director Level */}
          <div className="hidden items-center gap-1 text-xs font-bold text-amber-300 md:inline-flex">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>Level {manager.director_level}</span>
          </div>
        </div>
      </div>

      {/* Row 2: Full-width Club Color Banner Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4"
        style={{ backgroundColor: activeTeam.primary_color }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Club Overall Rating Box */}
          <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-sm bg-slate-900/90 text-white shadow-xs ring-1 ring-white/25">
            <span className="font-mono-num text-base leading-none font-extrabold">
              {clubOvr}
            </span>
            <span className="mt-0.5 text-[7px] font-bold tracking-wider text-slate-300 uppercase">
              OVR
            </span>
          </div>

          {/* Club Crest */}
          <TeamLogo
            shortCode={activeTeam.short_code}
            teamName={activeTeam.team_name}
            primaryColor={activeTeam.primary_color}
            secondaryColor={activeTeam.secondary_color}
            size="md"
            tone="dark"
          />

          {/* Club Name + Position & Stadium */}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className={`truncate text-sm font-extrabold sm:text-base ${bannerTextClass}`}>
                {activeTeam.team_name}
              </h1>
            </div>
            <p className={`truncate text-[11px] font-semibold ${bannerSubClass}`}>
              {leagueRankText} • {activeTeam.home_ground}
            </p>
          </div>
        </div>

        {/* Right: Bold Red/Accent Date Block */}
        <div className="flex items-center gap-2 rounded bg-[#DC2626] px-3 py-1.5 text-white shadow-sm">
          <div className="text-right leading-tight">
            <div className="text-xs font-extrabold tracking-tight">
              {formatDisplayDate(season.current_date, true)}
            </div>
            <div className="font-mono-num text-[10px] font-bold text-red-100">
              Season {season.season_number} • Day {season.current_day}
            </div>
          </div>
          <Calendar className="h-4 w-4 shrink-0 text-white/90" />
        </div>
      </div>
    </header>
  );
};
