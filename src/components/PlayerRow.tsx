import React from 'react';
import { Cross, Frown, Meh, Smile } from 'lucide-react';
import { getEffectivePerformanceModifier } from '../engine/moraleEngine';
import { getFormPillClasses, getOvrTierClasses, ROLE_STYLE } from '../engine/squadEngine';
import type { Player, Team } from '../types/game';

interface PlayerRowProps {
  player: Player;
  team: Team;
  isInPlayingXI: boolean;
  onClick: (player: Player) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const MoraleIcon: React.FC<{ morale: number }> = ({ morale }) => {
  if (morale >= 70) {
    return (
      <span title={`Morale ${morale}/100 (High)`} className="text-emerald-600">
        <Smile className="h-4 w-4" />
      </span>
    );
  }
  if (morale >= 45) {
    return (
      <span title={`Morale ${morale}/100 (Neutral)`} className="text-amber-500">
        <Meh className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span title={`Morale ${morale}/100 (Unhappy)`} className="text-red-600">
      <Frown className="h-4 w-4" />
    </span>
  );
};

export const PlayerRow: React.FC<PlayerRowProps> = ({
  player,
  team,
  isInPlayingXI,
  onClick,
}) => {
  const roleStyle = ROLE_STYLE[player.role];
  const isInjured = player.injury_status.toLowerCase() !== 'fit';
  const perfModifier = getEffectivePerformanceModifier(player);
  const hasPenalty = perfModifier < 1;

  return (
    <button
      type="button"
      onClick={() => onClick(player)}
      className="group flex w-full flex-col gap-2 border-b border-slate-200 bg-white px-3 py-2.5 text-left transition hover:bg-slate-50/95 focus:bg-slate-50 focus:outline-none sm:px-4 md:flex-row md:items-center md:justify-between md:gap-3 md:py-2"
    >
      {/* Left + Left-Center */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
        {/* Styled Jersey / Initials Avatar */}
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
          <svg
            viewBox="0 0 40 40"
            className="h-10 w-10 drop-shadow-xs"
            aria-hidden="true"
          >
            <path
              d="M11 6 L15 4 L20 7 L25 4 L29 6 L37 12 L33 19 L29 17 L29 36 L11 36 L11 17 L7 19 L3 12 Z"
              fill={team.primary_color}
              stroke={team.secondary_color}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center pt-1 font-mono-num text-[10px] font-extrabold tracking-tighter text-white drop-shadow-xs">
            {getInitials(player.name)}
          </span>
          {isInPlayingXI && (
            <span
              title="In Playing XI"
              className="absolute -top-1 -right-1 rounded bg-[#0F172A] px-1 py-0.2 text-[8px] font-extrabold text-emerald-400 ring-1 ring-white"
            >
              XI
            </span>
          )}
        </div>

        {/* Square OVR Badge */}
        <div
          className={`flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-sm shadow-xs ${getOvrTierClasses(
            player.overall
          )}`}
        >
          <span className="font-mono-num text-sm leading-none font-extrabold">
            {player.overall}
          </span>
          <span className="mt-0.5 text-[7px] leading-none font-bold tracking-wider opacity-85 uppercase">
            OVR
          </span>
        </div>

        {/* Morale Face + Injury Badge */}
        <div className="flex shrink-0 flex-col items-center gap-1">
          <MoraleIcon morale={player.morale} />
          {isInjured && (
            <span
              title={player.injury_status}
              className="flex h-3.5 w-3.5 items-center justify-center rounded-xs bg-red-600 text-white"
            >
              <Cross className="h-2.5 w-2.5 fill-current" />
            </span>
          )}
        </div>

        {/* Name, Meta, Explicit Archetype & Personality */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-[13px] font-bold text-slate-900 group-hover:text-blue-700 sm:text-sm">
              {player.name}
            </span>
            {player.is_overseas && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-amber-800 uppercase">
                OS
              </span>
            )}
            <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.2 text-[10px] font-bold text-sky-800">
              {player.archetype}
            </span>
            {hasPenalty && (
              <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-red-700">
                -25% PERF
              </span>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
            <span className="font-mono-num font-medium text-slate-600">
              {player.age}y
            </span>
            <span>•</span>
            <span className="truncate">{player.nationality}</span>
            <span className="hidden text-slate-300 sm:inline">|</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-semibold text-slate-700">
              {player.attribute}
            </span>
            {player.special_attribute && (
              <span className="hidden truncate text-[10px] font-medium text-slate-500 lg:inline">
                • {player.special_attribute}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Middle + Right */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-1.5 md:flex-nowrap md:justify-end md:gap-4 md:border-t-0 md:pt-0">
        {/* Role Dot + Contract/Salary */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${roleStyle.dotClass}`} />
            <div className="leading-tight">
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-800">
                <span>{roleStyle.short}</span>
                <span className="hidden font-normal text-slate-500 xl:inline">
                  • {player.sub_role}
                </span>
              </div>
              <div className="font-mono-num text-[10px] font-medium text-slate-500">
                Salary: ₹{player.current_salary_cr.toFixed(2)} Cr
              </div>
            </div>
          </div>

          {/* Mini BAT / BOWL / FLD / AGG Stat Strip */}
          <div className="hidden items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono-num text-[10px] sm:flex">
            <span className="text-slate-500">
              B <strong className="text-slate-800">{player.bat}</strong>
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-500">
              W <strong className="text-slate-800">{player.bowl}</strong>
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-500">
              F <strong className="text-slate-800">{player.field}</strong>
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-500">
              A <strong className="text-slate-800">{player.aggression}</strong>
            </span>
          </div>
        </div>

        {/* Right: Form Pill + Contract/Drama Pill */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 font-mono-num text-[10px] text-slate-500 sm:hidden">
            <span>B:{player.bat}</span>
            <span>W:{player.bowl}</span>
          </div>

          <div
            title={`Current Form: ${player.form.toFixed(2)}`}
            className={`rounded-sm px-2 py-1 font-mono-num text-xs font-extrabold tracking-tight shadow-2xs ${getFormPillClasses(
              player.form
            )}`}
          >
            {player.form.toFixed(2)}
          </div>

          {player.wantsToLeave ? (
            <span className="animate-pulse-subtle rounded border border-red-400 bg-red-600 px-2 py-1 text-[10px] font-extrabold tracking-wide text-white uppercase shadow-xs">
              Transfer Req!
            </span>
          ) : player.isTransferListed ? (
            <span className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800">
              Transfer Listed
            </span>
          ) : (
            <span className="hidden rounded border border-slate-200 bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 sm:inline-block">
              Rostered
            </span>
          )}
        </div>
      </div>
    </button>
  );
};
