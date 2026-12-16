import React, { useMemo, useState } from 'react';
import {
  Compass,
  Eye,
  Gavel,
  Globe2,
  GraduationCap,
  MapPin,
  Radar,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import {
  getMaxScoutsForTeam,
  getScoutAssignmentCost,
  isScoutRole,
} from '../engine/financeEngine';
import {
  getYouthAcademyCapacity,
  getYouthRunwayLabel,
  INDIA_REGIONS,
  OVERSEAS_COUNTRIES,
  TARGET_SCOUT_PROFILES,
} from '../engine/scoutingEngine';
import { getOvrTierClasses, ROLE_STYLE } from '../engine/squadEngine';
import { useGame } from '../store/GameContext';
import { RoleTags } from './RoleTags';

type ScoutingTab = 'dispatch' | 'reports' | 'academy';

interface ScoutingScreenProps {
  onOpenFacilities?: () => void;
}

const VERDICT_STYLE: Record<string, string> = {
  'Hidden Gem': 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-black',
  'Raw Teenager': 'bg-sky-500/20 text-sky-200 border border-sky-400/40 font-extrabold',
  'Promising Prospect': 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 font-extrabold',
  'Ready-Made Depth': 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40 font-extrabold',
  'Below Standard': 'bg-slate-800 text-slate-400 border border-slate-700 font-semibold',
};

export const ScoutingScreen: React.FC<ScoutingScreenProps> = ({ onOpenFacilities }) => {
  const {
    userTeam,
    coaches,
    season,
    scoutAssignments,
    scoutProspects,
    isInspectingOtherTeam,
    dispatchScoutAssignment,
    keepProspectInAcademy,
    nominateProspectToAuction,
    discardScoutProspect,
  } = useGame();

  const [tab, setTab] = useState<ScoutingTab>('dispatch');
  const [regionByScout, setRegionByScout] = useState<Record<string, string>>({});
  const [profileByScout, setProfileByScout] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [reportFilter, setReportFilter] = useState<'all' | 'gems' | 'duds'>('all');

  const userScouts = useMemo(() => {
    const clubName = userTeam?.team_name;
    if (!clubName) return [];
    return coaches.filter((c) => c.team === clubName && isScoutRole(c.role));
  }, [coaches, userTeam]);

  const clubAssignments = useMemo(() => {
    if (!userTeam) return [];
    return scoutAssignments.filter((a) => a.club === userTeam.team_name);
  }, [scoutAssignments, userTeam]);

  const unreviewedProspects = useMemo(() => {
    if (!userTeam) return [];
    return scoutProspects.filter(
      (p) => p.club === userTeam.team_name && p.status === 'UNREVIEWED'
    );
  }, [scoutProspects, userTeam]);

  const filteredReports = useMemo(() => {
    if (reportFilter === 'gems') {
      return unreviewedProspects.filter((p) => p.overall >= 65);
    }
    if (reportFilter === 'duds') {
      return unreviewedProspects.filter((p) => p.overall <= 60);
    }
    return unreviewedProspects;
  }, [unreviewedProspects, reportFilter]);

  const academyProspects = useMemo(() => {
    if (!userTeam) return [];
    return scoutProspects.filter(
      (p) => p.club === userTeam.team_name && p.status === 'IN_ACADEMY'
    );
  }, [scoutProspects, userTeam]);

  if (!userTeam || !season) return null;

  const maxScouts = getMaxScoutsForTeam(userTeam.youth_academy_lvl);
  const academyCapacity = getYouthAcademyCapacity(userTeam.youth_academy_lvl);
  const currentDay = Number(season.current_day);

  const flash = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    window.setTimeout(() => setFeedback(null), 4500);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B1120] text-slate-100">
      {/* Header Bar + Sub-Tabs */}
      <div className="shrink-0 border-b border-slate-800 bg-[#111827] px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: 'dispatch',
                  label: `SCOUTS & ASSIGNMENTS (${userScouts.length}/${maxScouts})`,
                },
                {
                  id: 'reports',
                  label: `SCOUT REPORTS (${unreviewedProspects.length})`,
                },
                {
                  id: 'academy',
                  label: `YOUTH ACADEMY (${academyProspects.length}/${academyCapacity})`,
                },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`rounded px-3 py-1.5 text-[11px] font-extrabold tracking-wide transition ${
                    active
                      ? 'bg-[#FEFCE8] text-slate-950 shadow-xs'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 text-[11px] font-bold text-slate-300">
            <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-mono-num text-amber-200">
              Ops Budget: <strong>₹{userTeam.club_wealth_cr.toFixed(2)} Cr</strong>
            </span>
            <span className="rounded border border-slate-700 bg-slate-900 px-2 py-1">
              Academy Lvl <strong className="text-sky-300">{userTeam.youth_academy_lvl}/5</strong>
            </span>
            <span className="rounded border border-slate-700 bg-slate-900 px-2 py-1">
              Analytics Lvl <strong className="text-amber-300">{userTeam.analytics_facility_lvl}/5</strong>
            </span>
            {onOpenFacilities && userScouts.length < maxScouts && !isInspectingOtherTeam && (
              <button
                type="button"
                onClick={onOpenFacilities}
                className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-500"
              >
                + Hire Scouts
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-2 rounded border px-3 py-2 text-xs font-semibold ${
              feedback.ok
                ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                : 'border-red-500/40 bg-red-950/60 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        {/* TAB 1: DISPATCH & ACTIVE SCOUTS */}
        {tab === 'dispatch' && (
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#1E293B] px-4 py-3 text-xs">
              <div className="flex items-center gap-2.5">
                <Radar className="h-5 w-5 text-emerald-400" />
                <div>
                  <div className="font-extrabold text-white uppercase">
                    90-Day Youth Scouting Operations
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Dispatch each scout on a 3-month search across India or Overseas. Reports return 4–7 U24 prospects shaped by Judgement & Experience.
                  </div>
                </div>
              </div>
              {onOpenFacilities && (
                <button
                  type="button"
                  onClick={onOpenFacilities}
                  className="rounded border border-slate-600 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
                >
                  Manage Scouts ({userScouts.length}/{maxScouts})
                </button>
              )}
            </div>

            {userScouts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-700 bg-[#1E293B]/60 p-8 text-center">
                <Compass className="mx-auto h-8 w-8 text-slate-500" />
                <h3 className="mt-2 text-sm font-extrabold text-white">
                  No Scouts Currently Hired
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Visit Staff &amp; Facilities to hire a Chief Scout or Youth Scouts from Free Agents.
                </p>
                {onOpenFacilities && (
                  <button
                    type="button"
                    onClick={onOpenFacilities}
                    className="mt-3 rounded bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white uppercase hover:bg-emerald-500"
                  >
                    Open Staff Market
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {userScouts.map((scout) => {
                  const activeAssign = clubAssignments.find(
                    (a) => a.staff_id === scout.staff_id && a.status === 'ACTIVE'
                  );
                  const selectedRegion = regionByScout[scout.staff_id] ?? 'India';
                  const selectedProfile = profileByScout[scout.staff_id] ?? 'Batsman';

                  const daysElapsed = activeAssign
                    ? Math.max(0, Math.min(90, currentDay - activeAssign.start_day))
                    : 0;
                  const daysRemaining = activeAssign
                    ? Math.max(0, activeAssign.return_day - currentDay)
                    : 90;
                  const pct = activeAssign ? Math.round((daysElapsed / 90) * 100) : 0;

                  return (
                    <div
                      key={scout.staff_id}
                      className="flex flex-col justify-between overflow-hidden rounded-lg border border-slate-700 bg-[#1E293B] shadow-sm"
                    >
                      {/* Scout Header */}
                      <div className="border-b border-slate-700 bg-[#0F172A] px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-black text-white uppercase">
                                {scout.role}
                              </span>
                              {scout.former_player_dept && (
                                <span className="rounded border border-sky-400/30 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                                  {scout.former_player_dept}
                                </span>
                              )}
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                  activeAssign
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                }`}
                              >
                                {activeAssign ? 'On Assignment' : 'Available'}
                              </span>
                            </div>
                            <h3 className="mt-1.5 text-sm font-black text-white">
                              {scout.name}
                            </h3>
                            <div className="text-[11px] text-slate-400">
                              {scout.nationality} • {scout.special_bonus}
                            </div>
                          </div>

                          <div className="space-y-1 text-right text-[11px]">
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-slate-400">Judgement:</span>
                              <span className="inline-flex items-center gap-0.5 font-mono-num font-black text-amber-300">
                                {scout.quality_num}/5
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              </span>
                            </div>
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-slate-400">Experience:</span>
                              <span className="font-mono-num font-black text-sky-300">
                                {scout.experience_num}/5
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Body: Either Active Progress OR Dispatch Form */}
                      <div className="space-y-3 p-4 text-xs">
                        {activeAssign ? (
                          <div className="space-y-3 rounded border border-amber-500/30 bg-slate-900/80 p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 font-extrabold text-amber-300">
                                <Globe2 className="h-4 w-4" />
                                <span>{activeAssign.region}</span>
                              </div>
                              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                                Target: {activeAssign.target_role}
                              </span>
                            </div>

                            <div>
                              <div className="mb-1 flex items-center justify-between font-mono-num text-[11px]">
                                <span className="font-bold text-slate-300">
                                  {daysRemaining} / 90 days remaining
                                </span>
                                <span className="text-slate-400">
                                  Returns {activeAssign.return_date}
                                </span>
                              </div>
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all"
                                  style={{ width: `${Math.max(4, pct)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                                  Destination Country
                                </label>
                                <select
                                  value={selectedRegion}
                                  onChange={(e) =>
                                    setRegionByScout((prev) => ({
                                      ...prev,
                                      [scout.staff_id]: e.target.value,
                                    }))
                                  }
                                  className="w-full rounded border border-slate-600 bg-slate-900 px-2.5 py-2 text-xs font-bold text-white outline-none focus:border-emerald-400"
                                >
                                  {INDIA_REGIONS.map((r) => (
                                    <option key={r} value={r}>
                                      {r}
                                    </option>
                                  ))}
                                  {OVERSEAS_COUNTRIES.map((c) => (
                                    <option key={c} value={c}>
                                      {c} (OS)
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="mb-1 block text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                                  Player Role Requested
                                </label>
                                <select
                                  value={selectedProfile}
                                  onChange={(e) =>
                                    setProfileByScout((prev) => ({
                                      ...prev,
                                      [scout.staff_id]: e.target.value,
                                    }))
                                  }
                                  className="w-full rounded border border-slate-600 bg-slate-900 px-2.5 py-2 text-xs font-bold text-white outline-none focus:border-emerald-400"
                                >
                                  {TARGET_SCOUT_PROFILES.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              {(() => {
                                const cost = getScoutAssignmentCost(selectedRegion);
                                const canAfford = userTeam.club_wealth_cr >= cost;
                                return (
                                  <>
                                    <span className="text-[11px] text-slate-400">
                                      90 Days • Cost:{' '}
                                      <strong className="font-mono-num text-amber-300">
                                        ₹{cost.toFixed(2)} Cr
                                      </strong>
                                    </span>
                                    <button
                                      type="button"
                                      disabled={!canAfford}
                                      onClick={async () => {
                                        const res = await dispatchScoutAssignment({
                                          staffId: scout.staff_id,
                                          region: selectedRegion,
                                          targetRole: selectedProfile,
                                        });
                                        flash(res.ok, res.message ?? '');
                                      }}
                                      className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white uppercase shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                                    >
                                      <Send className="h-3.5 w-3.5" />
                                      {canAfford
                                        ? `Send (-₹${cost.toFixed(2)} Cr)`
                                        : `Need ₹${cost.toFixed(2)} Cr`}
                                    </button>
                                  </>
                                );
                              })()}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SCOUT REPORTS (EA FC DARK ROWS) */}
        {tab === 'reports' && (
          <div className="mx-auto max-w-6xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All Returned (${unreviewedProspects.length})` },
                    {
                      id: 'gems',
                      label: `Prospects 65+ (${unreviewedProspects.filter((p) => p.overall >= 65).length})`,
                    },
                    {
                      id: 'duds',
                      label: `Below Standard (${unreviewedProspects.filter((p) => p.overall <= 60).length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReportFilter(f.id)}
                    className={`rounded px-2.5 py-1 text-[11px] font-bold transition ${
                      reportFilter === f.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-400">
                Enroll promising teens in your Youth Academy as Net Practisers, register prospects for the Player Auction, or discard duds. Unreviewed reports clear at season end.
              </span>
            </div>

            {filteredReports.length === 0 ? (
              <div className="rounded-lg border border-slate-700 bg-[#1E293B] p-8 text-center text-xs text-slate-400">
                No unreviewed scout prospects right now. Dispatch scouts from the first tab and advance 90 days!
              </div>
            ) : (
              <div className="divide-y divide-slate-800 overflow-hidden rounded-md border border-slate-700 bg-[#1E293B]">
                {filteredReports.map((pr) => {
                  const runway = getYouthRunwayLabel(pr.age, pr.overall, pr.potential);
                  const verdictCls =
                    VERDICT_STYLE[pr.scout_verdict] ?? VERDICT_STYLE['Below Standard'];
                  return (
                    <div
                      key={pr.prospect_id}
                      className="flex flex-col justify-between gap-3 px-3.5 py-3 transition hover:bg-slate-800/70 lg:flex-row lg:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xs font-mono-num text-sm font-black ${getOvrTierClasses(
                            pr.overall
                          )}`}
                        >
                          {pr.overall}
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-white">
                              {pr.name}
                            </span>
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-300">
                              {pr.age}y
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <MapPin className="h-3 w-3" />
                              {pr.nationality}
                            </span>
                            {pr.is_overseas && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                                OS
                              </span>
                            )}
                            <span className={`rounded px-2 py-0.5 text-[10px] ${verdictCls}`}>
                              {pr.scout_verdict}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                            <span className="inline-flex items-center gap-1 font-bold">
                              <span className={`h-2 w-2 rounded-full ${ROLE_STYLE[pr.role].dotClass}`} />
                              {pr.role}
                            </span>
                            <span className="text-slate-500">•</span>
                            <RoleTags player={pr} tone="dark" />
                            <span className="text-slate-500">•</span>
                            <span className="font-mono-num">
                              Pot: <strong className="text-amber-300">{pr.potential_display}</strong>
                            </span>
                            <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                              {runway}
                            </span>
                            {pr.ai_interest_count >= 2 && (
                              <span className="inline-flex items-center gap-1 rounded border border-violet-400/40 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                                <Eye className="h-3 w-3" />
                                {pr.ai_interest_count} rival scouts also tracking
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <div className="mr-1 hidden font-mono-num text-[10px] text-slate-400 sm:flex sm:items-center sm:gap-2">
                          <span>BAT {pr.bat}</span>
                          <span>BWL {pr.bowl}</span>
                          <span>FLD {pr.field}</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await keepProspectInAcademy(pr.prospect_id);
                            flash(res.ok, res.message ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-sky-500/50 bg-sky-950/60 px-3 py-1.5 text-[11px] font-extrabold text-sky-200 uppercase transition hover:bg-sky-900/70"
                        >
                          <GraduationCap className="h-3.5 w-3.5" />
                          Add to Youth Academy
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await nominateProspectToAuction(pr.prospect_id);
                            flash(res.ok, res.message ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white uppercase transition hover:bg-emerald-500"
                        >
                          <Gavel className="h-3.5 w-3.5" />
                          Register for Auction
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await discardScoutProspect(pr.prospect_id);
                            flash(res.ok, res.message ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-950/60 px-2.5 py-1.5 text-[11px] font-bold text-red-200 hover:bg-red-900/60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Discard
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: YOUTH ACADEMY (NET PRACTISERS) */}
        {tab === 'academy' && (
          <div className="mx-auto max-w-6xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-950/30 px-4 py-3 text-xs text-sky-100">
              <div>
                <div className="flex items-center gap-1.5 font-black text-sky-300 uppercase">
                  <GraduationCap className="h-4 w-4" />
                  Youth Academy Net Practisers ({academyProspects.length}/{academyCapacity} Slots)
                </div>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  Retained net practisers grow (+2 to +5 OVR/yr) every offseason toward their potential and give your young senior players a net-sparring boost. Once a prospect reaches 80 OVR, they graduate and register for the Player Auction automatically.
                </p>
              </div>
              {onOpenFacilities && (
                <button
                  type="button"
                  onClick={onOpenFacilities}
                  className="shrink-0 rounded border border-sky-400/50 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-slate-800"
                >
                  Academy Lvl {userTeam.youth_academy_lvl}/5
                </button>
              )}
            </div>

            {academyProspects.length === 0 ? (
              <div className="rounded-lg border border-slate-700 bg-[#1E293B] p-8 text-center text-xs text-slate-400">
                No Net Practisers enrolled yet. Open &ldquo;Scout Reports&rdquo; and click &ldquo;Add to Youth Academy&rdquo; on promising teenagers to develop them inside your franchise!
              </div>
            ) : (
              <div className="divide-y divide-slate-800 overflow-hidden rounded-md border border-slate-700 bg-[#1E293B]">
                {academyProspects.map((pr) => {
                  const runway = getYouthRunwayLabel(pr.age, pr.overall, pr.potential);
                  const verdictCls =
                    VERDICT_STYLE[pr.scout_verdict] ?? VERDICT_STYLE['Below Standard'];
                  return (
                    <div
                      key={pr.prospect_id}
                      className="flex flex-col justify-between gap-3 px-3.5 py-3 transition hover:bg-slate-800/70 lg:flex-row lg:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xs font-mono-num text-sm font-black ${getOvrTierClasses(
                            pr.overall
                          )}`}
                        >
                          {pr.overall}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-white">{pr.name}</span>
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-300">
                              {pr.age}y
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <MapPin className="h-3 w-3" />
                              {pr.nationality}
                            </span>
                            {pr.is_overseas && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                                OS
                              </span>
                            )}
                            <span className={`rounded px-2 py-0.5 text-[10px] ${verdictCls}`}>
                              {pr.scout_verdict}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                            <span className="inline-flex items-center gap-1 font-bold">
                              <span className={`h-2 w-2 rounded-full ${ROLE_STYLE[pr.role].dotClass}`} />
                              {pr.role}
                            </span>
                            <span className="text-slate-500">•</span>
                            <RoleTags player={pr} tone="dark" />
                            <span className="text-slate-500">•</span>
                            <span className="font-mono-num">
                              Pot: <strong className="text-amber-300">{pr.potential_display}</strong>
                            </span>
                            <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                              {runway}
                            </span>
                            <span className="font-mono-num text-[10px] text-slate-400">
                              BAT {pr.bat} • BWL {pr.bowl} • FLD {pr.field}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await nominateProspectToAuction(pr.prospect_id);
                            flash(res.ok, res.message ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white uppercase transition hover:bg-emerald-500"
                        >
                          <Gavel className="h-3.5 w-3.5" />
                          Register for Auction
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await discardScoutProspect(pr.prospect_id);
                            flash(res.ok, res.message ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-950/60 px-2.5 py-1.5 text-[11px] font-bold text-red-200 hover:bg-red-900/60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Release
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
