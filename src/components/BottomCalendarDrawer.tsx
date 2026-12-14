import React, { useMemo } from 'react';
import {
  ClipboardCheck,
  Clock,
  Gavel,
  Loader2,
  Mail,
  Square,
  Trophy,
} from 'lucide-react';
import { dayToDateString, getCalendarAnchors } from '../db/database';
import { useGame } from '../store/GameContext';
import { TeamLogo } from './TeamLogo';

function formatMonthYear(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getWeekdayAndDay(isoDate: string): { weekday: string; dayNum: number } {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.toLocaleDateString('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return { weekday, dayNum: d };
}

export const BottomCalendarDrawer: React.FC = () => {
  const {
    season,
    teams,
    userTeam,
    fixtures,
    advanceDockState,
    calendarDrawerOpen,
    calendarAdvancing,
    calendarLandingLabel,
    stopPacedAdvance,
  } = useGame();

  const teamByName = useMemo(
    () => new Map(teams.map((t) => [t.team_name, t])),
    [teams]
  );

  if (!season || !userTeam) return null;

  const curDay = Math.max(1, Number(season.current_day));
  const seasonNum = Number(season.season_number);
  const anchors = getCalendarAnchors(seasonNum);
  const monthYear = formatMonthYear(season.current_date);

  // 5-day sliding window around curDay: [curDay - 1, curDay, curDay + 1, curDay + 2, curDay + 3]
  // On mobile (<640px), hide slot 0 (past day) & slot 4 to show 3 crisp columns [cur, cur+1, cur+2].
  const windowDays = [curDay - 1, curDay, curDay + 1, curDay + 2, curDay + 3].map(
    (d, slotIdx) => {
      const safeDay = Math.max(1, d);
      const iso = dayToDateString(safeDay, seasonNum);
      const { weekday, dayNum } = getWeekdayAndDay(iso);

      const userMatch =
        d >= 1
          ? fixtures.find(
              (f) =>
                f.day === safeDay &&
                !f.played &&
                !f.home_team.startsWith('TBD') &&
                (f.home_team === userTeam.team_name || f.away_team === userTeam.team_name)
            ) ?? null
          : null;

      const oppName = userMatch
        ? userMatch.home_team === userTeam.team_name
          ? userMatch.away_team
          : userMatch.home_team
        : null;
      const oppTeam = oppName ? teamByName.get(oppName) ?? null : null;

      const isRetention = d === anchors.RETENTION_DAY && !season.retention_submitted;
      const isAuction = d === anchors.AUCTION_DAY && !season.auction_completed;
      const isWindowWarn =
        d === anchors.PRE_TRADE_WARN_DAY || d === anchors.POST_TRADE_WARN_DAY;
      const isCurrent = d === curDay;
      const isInboxArrival = isCurrent && advanceDockState.mode === 'inbox';

      return {
        slotIdx,
        day: d,
        valid: d >= 1,
        iso,
        weekday,
        dayNum,
        isCurrent,
        isPast: d < curDay,
        userMatch,
        oppTeam,
        isRetention,
        isAuction,
        isWindowWarn,
        isInboxArrival,
      };
    }
  );

  return (
    <div
      aria-hidden={!calendarDrawerOpen}
      className={`fixed inset-x-0 bottom-0 z-40 transition-transform duration-300 ease-out ${
        calendarDrawerOpen
          ? 'translate-y-0'
          : 'pointer-events-none translate-y-full'
      }`}
    >
      <div className="flex h-[32vh] min-h-[218px] flex-col border-t-2 border-emerald-500/70 bg-[#0F172A] shadow-[0_-12px_40px_rgba(0,0,0,0.65)] md:h-[28vh] md:min-h-[210px]">
        {/* Dark Top Strip: Live Month/Year | Advancing + Spinner | Stop Button */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-700 bg-[#1E293B] px-4 py-2 text-white">
          <div className="min-w-0">
            <span className="text-sm font-black tracking-wide text-white uppercase sm:text-base">
              {monthYear}
            </span>
            <span className="ml-2 hidden text-[11px] font-semibold text-slate-400 sm:inline">
              • {season.phase}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-extrabold tracking-wider uppercase">
            {calendarAdvancing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                <span className="text-emerald-300">Advancing</span>
              </>
            ) : (
              <span className="rounded bg-emerald-600 px-2.5 py-0.5 text-[11px] text-white">
                {calendarLandingLabel ?? 'Event Reached'}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!calendarAdvancing}
            onClick={stopPacedAdvance}
            className="inline-flex items-center gap-1.5 rounded border border-red-500/50 bg-red-600/90 px-3 py-1 text-[11px] font-extrabold text-white uppercase shadow-xs transition hover:bg-red-500 disabled:opacity-40"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            Stop
          </button>
        </div>

        {/* 5-Day Horizontal Calendar Columns (3 on narrow mobile, 5 on sm+) */}
        <div className="mx-auto grid w-full max-w-5xl flex-1 grid-cols-3 gap-2.5 px-3 py-3 sm:grid-cols-5 sm:gap-3 sm:px-5 sm:py-3.5">
          {windowDays.map((col) => {
            const hideOnMobile = col.slotIdx === 0 || col.slotIdx === 4;
            const topAccentColor = col.isRetention
              ? 'bg-amber-500'
              : col.isAuction
              ? 'bg-violet-600'
              : col.isInboxArrival
              ? 'bg-amber-500'
              : col.isCurrent
              ? 'bg-[#16A34A]'
              : 'bg-slate-300';

            return (
              <div
                key={`${col.slotIdx}-${col.day}`}
                className={`${
                  hideOnMobile ? 'hidden sm:flex' : 'flex'
                } flex-col overflow-hidden rounded-md bg-white text-slate-900 transition-all duration-150 ${
                  col.isCurrent
                    ? '-mt-1.5 ring-2 ring-emerald-500 shadow-xl'
                    : col.isPast
                    ? 'opacity-55 shadow-xs'
                    : 'shadow-sm'
                }`}
              >
                {/* Top Color Accent Bar */}
                <div className={`h-1.5 w-full shrink-0 ${topAccentColor}`} />

                {/* Day Header */}
                <div
                  className={`flex items-baseline justify-between border-b px-2.5 py-1.5 ${
                    col.isCurrent
                      ? 'border-emerald-200 bg-emerald-50'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <span
                    className={`text-[11px] font-extrabold uppercase ${
                      col.isCurrent ? 'text-emerald-800' : 'text-slate-500'
                    }`}
                  >
                    {col.valid ? col.weekday : '—'}
                  </span>
                  <span
                    className={`font-mono-num text-base font-black ${
                      col.isCurrent ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {col.valid ? col.dayNum : ''}
                  </span>
                </div>

                {/* Miniature Event Card inside Column */}
                <div className="flex flex-1 flex-col items-center justify-center p-2 text-center">
                  {!col.valid ? null : col.userMatch && col.oppTeam ? (
                    <div className="flex w-full flex-col items-center gap-1 rounded border border-emerald-200 bg-emerald-50/70 p-1.5">
                      <TeamLogo
                        shortCode={col.oppTeam.short_code}
                        teamName={col.oppTeam.team_name}
                        primaryColor={col.oppTeam.primary_color}
                        secondaryColor={col.oppTeam.secondary_color}
                        size="sm"
                        tone="light"
                      />
                      <div className="text-[10px] font-black tracking-tight text-emerald-900 uppercase">
                        MATCH DAY
                      </div>
                      <div className="text-[9px] font-bold text-slate-600">
                        vs {col.oppTeam.short_code}
                      </div>
                    </div>
                  ) : col.isRetention ? (
                    <div className="flex w-full flex-col items-center gap-1 rounded border border-amber-300 bg-amber-50 p-1.5">
                      <ClipboardCheck className="h-5 w-5 text-amber-600" />
                      <div className="text-[10px] leading-tight font-black text-amber-900 uppercase">
                        RETENTION DEADLINE
                      </div>
                    </div>
                  ) : col.isAuction ? (
                    <div className="flex w-full flex-col items-center gap-1 rounded border border-violet-300 bg-violet-50 p-1.5">
                      <Gavel className="h-5 w-5 text-violet-600" />
                      <div className="text-[10px] leading-tight font-black text-violet-900 uppercase">
                        AUCTION DAY
                      </div>
                    </div>
                  ) : col.isInboxArrival ? (
                    <div className="flex w-full flex-col items-center gap-1 rounded border border-amber-300 bg-amber-50 p-1.5">
                      <Mail className="h-5 w-5 text-amber-600" />
                      <div className="text-[10px] leading-tight font-black text-amber-900 uppercase">
                        INBOX / OFFER
                      </div>
                    </div>
                  ) : col.isWindowWarn ? (
                    <div className="flex w-full flex-col items-center gap-1 rounded border border-orange-300 bg-orange-50 p-1.5">
                      <Clock className="h-4 w-4 text-orange-600" />
                      <div className="text-[9px] leading-tight font-black text-orange-900 uppercase">
                        WINDOW CLOSING
                      </div>
                    </div>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-400">
                      {col.isCurrent ? (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                          <Trophy className="h-3 w-3 opacity-0" />
                          Today
                        </span>
                      ) : (
                        'Training / Rest'
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
