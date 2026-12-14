import React, { useMemo } from 'react';
import { Award, Flame, Newspaper } from 'lucide-react';
import { useGame } from '../store/GameContext';
import type { CricketDailyIssue } from '../types/game';
import { CricketJerseySvg } from './CricketJerseySvg';
import { DirectorAvatar } from './DirectorAvatar';
import { TeamLogo } from './TeamLogo';

interface CricketDailyModalProps {
  issue: CricketDailyIssue;
  onClose: () => void;
}

export const CricketDailyModal: React.FC<CricketDailyModalProps> = ({
  issue,
  onClose,
}) => {
  const { teams, manager } = useGame();

  const tableRows = useMemo(() => {
    return [...teams]
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        const nrrA =
          (a.overs_for > 0 ? a.runs_for / a.overs_for : 0) -
          (a.overs_against > 0 ? a.runs_against / a.overs_against : 0);
        const nrrB =
          (b.overs_for > 0 ? b.runs_for / b.overs_for : 0) -
          (b.overs_against > 0 ? b.runs_against / b.overs_against : 0);
        return nrrB - nrrA;
      })
      .slice(0, 10);
  }, [teams]);

  const tickerText = issue.ticker_items.join('   ★   ');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 backdrop-blur-xs sm:p-4">
      <div
        className={`flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-md bg-[#F8FAFC] text-slate-900 shadow-2xl ${
          issue.is_farewell
            ? 'border-2 border-amber-400 shadow-amber-950/50'
            : 'border-2 border-slate-300'
        }`}
      >
        {/* 1. TOP SECTION (shrink-0): Masthead + Headline Hero + Sub-Headline Bar */}
        <div className="shrink-0">
          <div className="bg-white px-4 pt-2 pb-1 text-center">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              <span className="inline-flex items-center gap-1">
                <Newspaper
                  className={`h-3 w-3 ${
                    issue.is_farewell ? 'text-amber-600' : 'text-[#DC2626]'
                  }`}
                />
                Edition #{issue.issue_number}
              </span>
              <span>{issue.date_display}</span>
            </div>
            <div
              className={`mt-1 px-3 py-1.5 text-center shadow-xs ${
                issue.is_farewell
                  ? 'bg-gradient-to-r from-amber-600 via-yellow-500 to-amber-600'
                  : 'bg-[#DC2626]'
              }`}
            >
              <div
                className={`text-xl font-black tracking-tight italic uppercase sm:text-2xl ${
                  issue.is_farewell ? 'text-slate-950' : 'text-white'
                }`}
              >
                {issue.is_farewell ? 'CRICKET DAILY — FAREWELL TRIBUTE' : 'CRICKET DAILY'}
              </div>
            </div>
          </div>

          {/* Massive Headline Hero Block */}
          <div
            className={`px-4 py-3.5 text-white sm:px-6 ${
              issue.is_farewell
                ? 'border-b border-amber-500/40 bg-gradient-to-r from-[#1A1305] via-[#0F172A] to-[#1A1305]'
                : 'bg-[#090D16]'
            }`}
          >
            {issue.banner_tag && (
              <div className="mb-1.5 flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-black tracking-widest uppercase ${
                    issue.is_farewell
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950'
                      : issue.is_shock
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#DC2626] text-white'
                  }`}
                >
                  {issue.is_farewell && <Award className="h-3 w-3" />}
                  {issue.is_shock && !issue.is_farewell && <Flame className="h-3 w-3" />}
                  {issue.banner_tag}
                </span>
              </div>
            )}

            <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="flex-1 text-xl leading-[1.05] font-black tracking-tight text-white uppercase sm:text-3xl">
                {issue.headline}
              </h2>

              <div className="flex shrink-0 items-center gap-2">
                <CricketJerseySvg
                  primaryColor={issue.primary_color}
                  secondaryColor={issue.secondary_color}
                  shortCode={issue.club_short}
                  jerseyNumber={issue.jersey_number}
                  surname={issue.player_name}
                  showSurname
                  className="h-24 w-24 sm:h-28 sm:w-28"
                />
                <TeamLogo
                  shortCode={issue.club_short}
                  teamName={issue.club_name}
                  primaryColor={issue.primary_color}
                  secondaryColor={issue.secondary_color}
                  size="lg"
                  tone="dark"
                />
              </div>
            </div>
          </div>

          {/* Sub-Headline Bar */}
          <div className="border-y-2 border-slate-900 bg-white px-4 py-2 text-xs font-extrabold text-slate-900 sm:px-6 sm:text-sm">
            {issue.sub_headline}
          </div>
        </div>

        {/* 2. MIDDLE SCROLLABLE BODY (flex-1 min-h-0 overflow-y-auto) */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[#F1F5F9] px-4 py-4 pb-6 sm:px-6 sm:py-5">
          <div className="grid grid-cols-1 gap-4 pb-2 sm:grid-cols-12">
            {/* Left Column: Live League Table Box */}
            <div className="overflow-hidden rounded border border-slate-300 bg-white shadow-2xs sm:col-span-6">
              <div className="bg-slate-700 px-3 py-1.5 text-center text-[11px] font-extrabold tracking-wide text-white uppercase">
                League Table
              </div>
              <table className="w-full text-left text-[11px]">
                <tbody className="divide-y divide-slate-200">
                  {tableRows.map((t) => (
                    <tr key={t.team_id} className="hover:bg-slate-50">
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-1.5">
                          <TeamLogo
                            shortCode={t.short_code}
                            teamName={t.team_name}
                            primaryColor={t.primary_color}
                            secondaryColor={t.secondary_color}
                            size="xs"
                            tone="light"
                          />
                          <span className="truncate font-bold text-slate-800">
                            {t.team_name}
                          </span>
                        </div>
                      </td>
                      <td className="px-1.5 py-1.5 text-right font-mono-num text-slate-500">
                        P{t.wins + t.losses}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono-num font-extrabold text-slate-900">
                        {t.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Right Column: Player Quote + Director/Coach Interviewed */}
            <div className="flex flex-col gap-3 sm:col-span-6">
              <div className="rounded border border-slate-200 bg-white p-3.5 shadow-2xs">
                <p className="text-xs leading-relaxed font-medium text-slate-800 italic">
                  {issue.player_quote}
                </p>
                <div className="mt-2 text-right text-[11px] font-extrabold text-slate-900">
                  — {issue.player_name}
                </div>
              </div>

              <div className="flex items-start gap-3 rounded border border-slate-300 bg-slate-200/80 p-3.5">
                <DirectorAvatar
                  gender={manager?.gender ?? 'Male'}
                  className="h-11 w-11 shrink-0 rounded"
                />
                <div className="min-w-0">
                  <div className="text-xs font-black tracking-tight text-slate-900 uppercase">
                    {issue.interviewee_name} INTERVIEWED
                  </div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    {issue.interviewee_role}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700 italic">
                    {issue.interview_quote}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. BOTTOM FOOTER (shrink-0): Red Ticker stacked cleanly above Continue button */}
        <div className="shrink-0 border-t border-slate-800 bg-[#0F172A]">
          <div className="overflow-hidden bg-[#B91C1C] py-1.5 text-[11px] font-extrabold tracking-wide text-white uppercase">
            <div className="animate-ticker">
              <span className="px-6">{tickerText}</span>
              <span className="px-6">{tickerText}</span>
            </div>
          </div>
          <div className="flex items-center justify-end px-4 py-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded bg-[#16A34A] px-6 py-2 text-xs font-extrabold tracking-wide text-white uppercase shadow-sm hover:bg-emerald-500"
            >
              Continue &gt;&gt;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
