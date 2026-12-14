import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  BarChart2,
  Briefcase,
  CheckCircle2,
  Dumbbell,
  GraduationCap,
  Landmark,
  Plus,
  Search,
  Star,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  canAffordFacilityUpgrade,
  canHireStaffMember,
  FACILITY_META,
  getContractTerminationFee,
  getMaxScoutsForTeam,
  getRemainingStaffBudget,
  getStaffSigningFee,
  getTeamStaffPayroll,
  isScoutRole,
  MAX_FACILITY_LEVEL,
} from '../engine/financeEngine';
import { useGame } from '../store/GameContext';
import type { FacilityKey, StaffRole } from '../types/game';

const CORE_COACH_ROLES: StaffRole[] = [
  'Head Coach',
  'Batting Coach',
  'Bowling Coach',
  'Fielding Coach',
];

type DrawerRoleFilter = 'All' | 'Head Coach' | 'Batting' | 'Bowling' | 'Fielding' | 'Scouts';
type DrawerSortKey = 'quality' | 'salary_asc' | 'salary_desc' | 'experience';

const DRAWER_FILTERS: DrawerRoleFilter[] = [
  'All',
  'Head Coach',
  'Batting',
  'Bowling',
  'Fielding',
  'Scouts',
];

const FACILITY_ITEMS: {
  key: FacilityKey;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}[] = [
  { key: 'training_facility_lvl', icon: Dumbbell, accentClass: 'text-emerald-600' },
  { key: 'youth_academy_lvl', icon: GraduationCap, accentClass: 'text-blue-600' },
  { key: 'analytics_facility_lvl', icon: BarChart2, accentClass: 'text-amber-600' },
  { key: 'medical_facility_lvl', icon: Activity, accentClass: 'text-red-600' },
];

const StarRating: React.FC<{ count: number; label: string }> = ({ count, label }) => (
  <div className="flex items-center justify-between gap-2 text-[11px]">
    <span className="font-medium text-slate-500">{label}</span>
    <div className="flex items-center gap-0.5" title={`${count}/5`}>
      {[1, 2, 3, 4, 5].map((idx) => (
        <Star
          key={idx}
          className={`h-3.5 w-3.5 ${
            idx <= count
              ? 'fill-amber-400 text-amber-500'
              : 'fill-slate-200 text-slate-200'
          }`}
        />
      ))}
    </div>
  </div>
);

export const StaffFacilitiesScreen: React.FC = () => {
  const {
    activeTeam,
    activeCoaches,
    freeAgentCoaches,
    isInspectingOtherTeam,
    hireStaff,
    fireStaff,
    upgradeFacility,
  } = useGame();

  const [drawerState, setDrawerState] = useState<{
    open: boolean;
    roleFilter: DrawerRoleFilter;
  }>({ open: false, roleFilter: 'All' });
  const [confirmTerminateId, setConfirmTerminateId] = useState<string | null>(null);
  const [drawerSearch, setDrawerSearch] = useState('');
  const [drawerSort, setDrawerSort] = useState<DrawerSortKey>('quality');
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const staffPayroll = useMemo(
    () => (activeTeam ? getTeamStaffPayroll(activeTeam.team_name, activeCoaches) : 0),
    [activeTeam, activeCoaches]
  );

  const remainingStaffBudget = useMemo(
    () => (activeTeam ? getRemainingStaffBudget(activeTeam, activeCoaches) : 0),
    [activeTeam, activeCoaches]
  );

  const hiredScouts = useMemo(
    () => activeCoaches.filter((c) => isScoutRole(c.role)),
    [activeCoaches]
  );
  const maxScoutsAllowed = activeTeam
    ? getMaxScoutsForTeam(activeTeam.youth_academy_lvl)
    : 2;

  const filteredFreeAgents = useMemo(() => {
    const q = drawerSearch.trim().toLowerCase();
    const list = freeAgentCoaches.filter((c) => {
      if (drawerState.roleFilter === 'Head Coach' && c.role !== 'Head Coach') return false;
      if (drawerState.roleFilter === 'Batting' && c.role !== 'Batting Coach') return false;
      if (drawerState.roleFilter === 'Bowling' && c.role !== 'Bowling Coach') return false;
      if (drawerState.roleFilter === 'Fielding' && c.role !== 'Fielding Coach') return false;
      if (drawerState.roleFilter === 'Scouts' && !isScoutRole(c.role)) return false;

      if (q) {
        const hay =
          `${c.name} ${c.nationality} ${c.role} ${c.former_player_dept} ${c.special_bonus} ${c.tactical_style}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (drawerSort === 'salary_asc') return a.salary_cr - b.salary_cr;
      if (drawerSort === 'salary_desc') return b.salary_cr - a.salary_cr;
      if (drawerSort === 'experience') {
        return b.experience_num - a.experience_num || b.quality_num - a.quality_num;
      }
      return b.quality_num - a.quality_num || b.experience_num - a.experience_num;
    });
  }, [freeAgentCoaches, drawerState.roleFilter, drawerSearch, drawerSort]);

  const roleToFilter = (role: StaffRole): DrawerRoleFilter => {
    if (role === 'Head Coach') return 'Head Coach';
    if (role === 'Batting Coach') return 'Batting';
    if (role === 'Bowling Coach') return 'Bowling';
    if (role === 'Fielding Coach') return 'Fielding';
    return 'Scouts';
  };

  if (!activeTeam) return null;

  const showFeedback = (ok: boolean, text?: string) => {
    if (!text) return;
    setToast({ ok, text });
    window.setTimeout(() => setToast(null), 4000);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#F1F5F9]">
      {/* Financial Header Strip */}
      <div className="border-b border-slate-200 bg-white px-3 py-3 shadow-2xs sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold tracking-wide text-slate-900 uppercase">
              Backroom Staff & Club Facilities
            </h2>
            <p className="text-[11px] text-slate-500">
              Salaries use annual Staff Budget; Contract termination, signing fees, scouting &amp; facilities draw from Ops Budget (~₹20 Cr/yr).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-sky-900">
                <Wallet className="h-3.5 w-3.5 text-sky-600" />
                Staff Budget:
              </span>{' '}
              <strong className="font-mono-num text-slate-900">
                ₹{remainingStaffBudget.toFixed(2)} Cr
              </strong>{' '}
              <span className="font-mono-num text-[10px] text-slate-500">
                (of ₹{activeTeam.staff_facilities_budget_cr.toFixed(1)}Cr • Payroll ₹
                {staffPayroll.toFixed(2)}Cr)
              </span>
            </div>

            <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-amber-900">
                <Landmark className="h-3.5 w-3.5 text-amber-600" />
                Ops Budget:
              </span>{' '}
              <strong className="font-mono-num text-slate-900">
                ₹{activeTeam.club_wealth_cr.toFixed(2)} Cr
              </strong>
            </div>
          </div>
        </div>

        {toast && (
          <div
            className={`mt-2.5 rounded border px-3 py-2 text-xs font-semibold ${
              toast.ok
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-red-300 bg-red-50 text-red-900'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>

      <div className="space-y-5 p-3 sm:p-4">
        {/* Section 1: Coaching & Scouting Staff Grid */}
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-slate-700" />
              <h3 className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
                Coaching & Scouting Staff ({activeCoaches.length})
              </h3>
            </div>
            {!isInspectingOtherTeam && (
              <button
                type="button"
                onClick={() => setDrawerState({ open: true, roleFilter: 'All' })}
                className="inline-flex items-center gap-1 rounded bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
              >
                <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
                Browse Free Agents ({freeAgentCoaches.length})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {CORE_COACH_ROLES.map((role) => {
              const roleStaff = activeCoaches.filter((c) => c.role === role);

              if (roleStaff.length === 0) {
                return (
                  <div
                    key={role}
                    className="flex flex-col justify-between rounded-md border border-dashed border-slate-300 bg-white/70 p-3.5"
                  >
                    <div>
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
                        {role}
                      </span>
                      <div className="mt-2.5 text-sm font-bold text-slate-500">
                        Vacant Position
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        No {role.toLowerCase()} currently contracted. Hire from Free Agents.
                      </p>
                    </div>
                    {!isInspectingOtherTeam && (
                      <button
                        type="button"
                        onClick={() =>
                          setDrawerState({ open: true, roleFilter: roleToFilter(role) })
                        }
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Hire {role}
                      </button>
                    )}
                  </div>
                );
              }

              return roleStaff.map((staff) => (
                <div
                  key={staff.staff_id}
                  className="flex flex-col justify-between rounded-md border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#0F172A] px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                            {staff.role}
                          </span>
                          {staff.former_player_dept && (
                            <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                              {staff.former_player_dept}
                            </span>
                          )}
                        </div>
                        <h4 className="mt-1.5 text-sm font-extrabold text-slate-900">
                          {staff.name}
                        </h4>
                        <div className="text-[11px] font-medium text-slate-500">
                          {staff.nationality} • {staff.tactical_style}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-semibold text-slate-400 uppercase">
                          Salary
                        </div>
                        <div className="font-mono-num text-xs font-extrabold text-slate-900">
                          ₹{staff.salary_cr.toFixed(2)} Cr
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1 rounded border border-slate-100 bg-slate-50 px-2.5 py-2">
                      <StarRating count={staff.quality_num} label="Quality" />
                      <StarRating count={staff.experience_num} label="Experience" />
                    </div>

                    <div className="mt-2.5 text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-700">Bonus:</span>{' '}
                      {staff.special_bonus}
                    </div>
                  </div>

                  {!isInspectingOtherTeam && (() => {
                    const termFee = getContractTerminationFee(staff);
                    const isConfirm = confirmTerminateId === staff.staff_id;
                    return (
                      <div className="mt-3 border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!isConfirm) {
                              setConfirmTerminateId(staff.staff_id);
                              return;
                            }
                            const res = await fireStaff(staff.staff_id);
                            setConfirmTerminateId(null);
                            showFeedback(res.ok, res.message);
                          }}
                          className={`inline-flex w-full items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-[11px] font-bold transition ${
                            isConfirm
                              ? 'bg-red-600 text-white hover:bg-red-500'
                              : 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          <UserMinus className="h-3 w-3" />
                          {isConfirm
                            ? `Confirm Severance (-₹${termFee.toFixed(2)} Cr Ops Budget)`
                            : `Terminate Contract (-₹${termFee.toFixed(2)} Cr Fee)`}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              ));
            })}
          </div>
        </section>

        {/* Section 1B: Multi-Scout Network Unit */}
        <section>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-700" />
              <h3 className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
                Scouting Department ({hiredScouts.length} / {maxScoutsAllowed} Scouts)
              </h3>
              <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                Youth Academy Lvl {activeTeam.youth_academy_lvl}
              </span>
            </div>
            {!isInspectingOtherTeam && hiredScouts.length < maxScoutsAllowed && (
              <button
                type="button"
                onClick={() => setDrawerState({ open: true, roleFilter: 'Scouts' })}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Hire Additional Scout
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {hiredScouts.map((scout) => (
              <div
                key={scout.staff_id}
                className="flex flex-col justify-between rounded-md border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-indigo-900 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                          {scout.role}
                        </span>
                        {scout.former_player_dept && (
                          <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                            {scout.former_player_dept}
                          </span>
                        )}
                      </div>
                      <h4 className="mt-1.5 text-sm font-extrabold text-slate-900">
                        {scout.name}
                      </h4>
                      <div className="text-[11px] font-medium text-slate-500">
                        {scout.nationality} • {scout.tactical_style}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-semibold text-slate-400 uppercase">
                        Salary
                      </div>
                      <div className="font-mono-num text-xs font-extrabold text-slate-900">
                        ₹{scout.salary_cr.toFixed(2)} Cr
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 rounded border border-slate-100 bg-slate-50 px-2.5 py-2">
                    <StarRating count={scout.quality_num} label="Judgement" />
                    <StarRating count={scout.experience_num} label="Experience" />
                  </div>

                  <div className="mt-2.5 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-700">Bonus:</span>{' '}
                    {scout.special_bonus}
                  </div>
                </div>

                {!isInspectingOtherTeam && (() => {
                  const termFee = getContractTerminationFee(scout);
                  const isConfirm = confirmTerminateId === scout.staff_id;
                  return (
                    <div className="mt-3 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!isConfirm) {
                            setConfirmTerminateId(scout.staff_id);
                            return;
                          }
                          const res = await fireStaff(scout.staff_id);
                          setConfirmTerminateId(null);
                          showFeedback(res.ok, res.message);
                        }}
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-[11px] font-bold transition ${
                          isConfirm
                            ? 'bg-red-600 text-white hover:bg-red-500'
                            : 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        <UserMinus className="h-3 w-3" />
                        {isConfirm
                          ? `Confirm Severance (-₹${termFee.toFixed(2)} Cr Ops Budget)`
                          : `Terminate Contract (-₹${termFee.toFixed(2)} Cr Fee)`}
                      </button>
                    </div>
                  );
                })()}
              </div>
            ))}

            {!isInspectingOtherTeam && hiredScouts.length < maxScoutsAllowed && (
              <div className="flex flex-col justify-between rounded-md border border-dashed border-slate-300 bg-white/70 p-3.5">
                <div>
                  <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800 uppercase">
                    Open Scout Slot ({hiredScouts.length + 1}/{maxScoutsAllowed})
                  </span>
                  <div className="mt-2.5 text-sm font-bold text-slate-600">
                    Expand Scouting Reach
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Hire another scout to run simultaneous 90-day youth searches across India & Overseas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerState({ open: true, roleFilter: 'Scouts' })}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Hire Youth / Chief Scout
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Section 2: 4 Facility Upgrade Cards */}
        <section>
          <div className="mb-2.5 flex items-center gap-2">
            <Landmark className="h-4 w-4 text-slate-700" />
            <h3 className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
              Club Infrastructure & Facilities (Level 1–5)
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FACILITY_ITEMS.map(({ key, icon: Icon, accentClass }) => {
              const meta = FACILITY_META[key];
              const level = activeTeam[key];
              const upgradeInfo = canAffordFacilityUpgrade(activeTeam, key);
              const isMax = level >= MAX_FACILITY_LEVEL;

              return (
                <div
                  key={key}
                  className="flex flex-col justify-between rounded-md border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded bg-slate-100">
                          <Icon className={`h-4 w-4 ${accentClass}`} />
                        </div>
                        <div>
                          <h4 className="text-xs font-extrabold text-slate-900">
                            {meta.label}
                          </h4>
                          <span className="font-mono-num text-[11px] font-bold text-slate-500">
                            Level {level}/{MAX_FACILITY_LEVEL}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Level 1-5 Progress Pips */}
                    <div className="mt-3 grid grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((pip) => (
                        <div
                          key={pip}
                          className={`h-2 rounded-xs transition-all ${
                            pip <= level ? 'bg-emerald-600' : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>

                    <p className="mt-2.5 text-[11px] leading-relaxed text-slate-600">
                      {meta.description}
                    </p>
                  </div>

                  <div className="mt-3 border-t border-slate-100 pt-2.5">
                    {isMax ? (
                      <div className="inline-flex w-full items-center justify-center gap-1 rounded bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Max Level Reached
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isInspectingOtherTeam || !upgradeInfo.ok}
                        onClick={async () => {
                          const res = await upgradeFacility(key);
                          showFeedback(res.ok, res.message);
                        }}
                        className={`inline-flex w-full items-center justify-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-bold transition ${
                          isInspectingOtherTeam
                            ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                            : upgradeInfo.ok
                            ? 'bg-[#0F172A] text-white hover:bg-slate-800'
                            : 'cursor-not-allowed border border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        <ArrowUpCircle className="h-3.5 w-3.5 text-amber-400" />
                        Upgrade to Lvl {level + 1} (₹{upgradeInfo.cost?.toFixed(1)} Cr)
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Hire Free Agent Drawer */}
      {drawerState.open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col border-l border-slate-700 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3 text-white">
              <div>
                <h3 className="text-sm font-extrabold uppercase">
                  Hire Free Agent Staff
                </h3>
                <p className="font-mono-num text-[11px] text-slate-300">
                  Staff Payroll Left: ₹{remainingStaffBudget.toFixed(2)} Cr • Ops Budget: ₹
                  {activeTeam.club_wealth_cr.toFixed(2)} Cr
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerState({ open: false, roleFilter: 'All' })}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Role Filter Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 px-3 py-2">
              {DRAWER_FILTERS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDrawerState((prev) => ({ ...prev, roleFilter: r }))}
                  className={`shrink-0 rounded px-2.5 py-1 text-[11px] font-bold ${
                    drawerState.roleFilter === r
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Search & Sort Controls */}
            <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                  placeholder="Search name, nation, ex-role, bonus..."
                  className="w-full rounded border border-slate-300 bg-slate-50 py-1 pr-2.5 pl-8 text-xs text-slate-800 outline-none focus:border-slate-500"
                />
              </div>
              <select
                value={drawerSort}
                onChange={(e) => setDrawerSort(e.target.value as DrawerSortKey)}
                className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 outline-none"
              >
                <option value="quality">Quality</option>
                <option value="experience">Experience</option>
                <option value="salary_asc">Salary (Low)</option>
                <option value="salary_desc">Salary (High)</option>
              </select>
            </div>

            {/* Free Agent List */}
            <div className="flex-1 divide-y divide-slate-200 overflow-y-auto">
              {filteredFreeAgents.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No free agents match your filters.
                </div>
              ) : (
                filteredFreeAgents.map((candidate) => {
                  const affordability = canHireStaffMember(
                    activeTeam,
                    activeCoaches,
                    candidate
                  );
                  const signingFee = getStaffSigningFee(candidate);
                  const isOccupiedNonScout =
                    !isScoutRole(candidate.role) &&
                    activeCoaches.some((c) => c.role === candidate.role);
                  const disabled = !affordability.ok || isOccupiedNonScout;

                  return (
                    <div key={candidate.staff_id} className="space-y-2 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
                              {candidate.role}
                            </span>
                            {candidate.former_player_dept && (
                              <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                                {candidate.former_player_dept}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-sm font-extrabold text-slate-900">
                            {candidate.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {candidate.nationality} • {candidate.tactical_style}
                          </div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div className="text-xs font-extrabold text-slate-900">
                            ₹{candidate.salary_cr.toFixed(2)} Cr/yr
                          </div>
                          <div className="text-[10px] font-bold text-amber-700">
                            +₹{signingFee.toFixed(2)} Cr signing fee
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded bg-slate-50 px-2.5 py-1.5">
                        <StarRating
                          count={candidate.quality_num}
                          label={isScoutRole(candidate.role) ? 'Judgement' : 'Quality'}
                        />
                        <StarRating count={candidate.experience_num} label="Exp" />
                      </div>

                      <div className="text-[11px] text-slate-600">
                        <strong className="text-slate-800">Bonus:</strong>{' '}
                        {candidate.special_bonus}
                      </div>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={async () => {
                          const res = await hireStaff(candidate.staff_id);
                          showFeedback(res.ok, res.message);
                          if (res.ok) {
                            setDrawerState({ open: false, roleFilter: 'All' });
                          }
                        }}
                        className={`w-full rounded px-3 py-1.5 text-xs font-bold transition ${
                          !disabled
                            ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                            : 'cursor-not-allowed border border-red-200 bg-red-50 text-red-700'
                        }`}
                      >
                        {isOccupiedNonScout
                          ? `Terminate existing ${candidate.role} contract first`
                          : affordability.ok
                          ? `Hire Staff (₹${candidate.salary_cr.toFixed(
                              2
                            )}Cr/yr • -₹${signingFee.toFixed(2)}Cr Fee)`
                          : affordability.reason}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
