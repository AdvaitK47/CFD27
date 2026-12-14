import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Landmark,
  MapPin,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { DirectorAvatarId, DirectorOutfitId, Team } from '../types/game';
import {
  DirectorAvatar,
  getDirectorAvatarsForGender,
  getDirectorOutfitsForGender,
} from './DirectorAvatar';
import { TeamLogo } from './TeamLogo';

interface FranchisePickerModalProps {
  teams: Team[];
  defaultTeamId?: string;
  canDismiss?: boolean;
  onStartCareer: (args: {
    teamId: string;
    managerName: string;
    managerGender: 'Male' | 'Female';
    avatarId: DirectorAvatarId;
    outfitId: DirectorOutfitId;
  }) => Promise<void> | void;
  onDismiss?: () => void;
}

type CreatorStep = 1 | 2 | 3 | 4 | 5;

const STEP_LABELS: { step: CreatorStep; title: string }[] = [
  { step: 1, title: 'Gender' },
  { step: 2, title: 'Avatar' },
  { step: 3, title: 'Outfit' },
  { step: 4, title: 'Name' },
  { step: 5, title: 'Franchise' },
];

export const FranchisePickerModal: React.FC<FranchisePickerModalProps> = ({
  teams,
  defaultTeamId = 'T01',
  canDismiss = false,
  onStartCareer,
  onDismiss,
}) => {
  const [step, setStep] = useState<CreatorStep>(1);
  const [managerGender, setManagerGender] = useState<'Male' | 'Female'>('Male');
  const [avatarId, setAvatarId] = useState<DirectorAvatarId>('m1');
  const [outfitId, setOutfitId] = useState<DirectorOutfitId>('black_suit_red_tie');
  const [managerName, setManagerName] = useState<string>('');
  const [selectedTeamId, setSelectedTeamId] = useState<string>(defaultTeamId);
  const [submitting, setSubmitting] = useState(false);

  const selectedTeam = teams.find((t) => t.team_id === selectedTeamId) ?? teams[0];
  if (!selectedTeam) return null;

  const avatarsForGender = getDirectorAvatarsForGender(managerGender);
  const outfitsForGender = getDirectorOutfitsForGender(managerGender);

  const handleSelectGender = (g: 'Male' | 'Female') => {
    setManagerGender(g);
    const defaultAvatar = getDirectorAvatarsForGender(g)[0].id;
    setAvatarId(defaultAvatar);
    setOutfitId('black_suit_red_tie');
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onStartCareer({
        teamId: selectedTeam.team_id,
        managerName: managerName.trim() || 'Director',
        managerGender,
        avatarId,
        outfitId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const headerTitle =
    step === 1
      ? 'Step 1 of 5 — Director Gender'
      : step === 2
      ? 'Step 2 of 5 — Select Adult Director Model'
      : step === 3
      ? 'Step 3 of 5 — Customize Executive Outfit'
      : step === 4
      ? 'Step 4 of 5 — Name Your Director'
      : 'Step 5 of 5 — Select Franchise';

  const headerSubtitle =
    step === 1
      ? 'Choose whether your Cricket Franchise Director is Male or Female.'
      : step === 2
      ? 'Pick your adult Director portrait (framed head-to-mid-torso).'
      : step === 3
      ? `Choose from 4 tailored ${managerGender.toLowerCase()} executive outfits.`
      : step === 4
      ? 'Review your finished portrait and enter your Director Name.'
      : 'Take charge of an exact 25-man squad starting Season 1 on Nov 1, 2026.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-3 backdrop-blur-xs sm:p-5">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0F172A] text-white shadow-2xl">
        {/* Header & Sequential Progress Stepper */}
        <div className="border-b border-slate-800 px-4 py-3.5 sm:px-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold tracking-wide uppercase sm:text-base">
                {headerTitle}
              </h2>
              <p className="text-xs text-slate-400">{headerSubtitle}</p>
            </div>

            {canDismiss && onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {STEP_LABELS.map((item) => {
              const done = step > item.step;
              const active = step === item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  disabled={item.step > step}
                  onClick={() => {
                    if (item.step < step) setStep(item.step);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded border px-2 py-1 text-[10px] font-extrabold uppercase transition ${
                    active
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : done
                      ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900/50'
                      : 'border-slate-800 bg-slate-900/70 text-slate-500'
                  }`}
                >
                  <span>{item.step}.</span>
                  <span className="truncate">{item.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-slate-900/50 p-4 sm:p-6">
          {/* STEP 1: GENDER */}
          {step === 1 && (
            <div className="mx-auto grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
              {(['Male', 'Female'] as const).map((g) => {
                const isSelected = managerGender === g;
                const previewAvatar = getDirectorAvatarsForGender(g)[0].id;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => handleSelectGender(g)}
                    className={`group flex flex-col items-center rounded-xl border p-5 text-center transition ${
                      isSelected
                        ? 'border-emerald-500 bg-slate-800/90 ring-2 ring-emerald-500/50'
                        : 'border-slate-700 bg-slate-900 hover:border-slate-500'
                    }`}
                  >
                    <div className="h-44 w-36 overflow-hidden rounded-lg border border-slate-700 bg-slate-950 shadow-lg">
                      <DirectorAvatar
                        gender={g}
                        avatarId={previewAvatar}
                        outfitId="black_suit_red_tie"
                        framing="bust"
                        className="h-full w-full"
                      />
                    </div>
                    <div className="mt-3 text-base font-extrabold uppercase">{g} Director</div>
                    <div
                      className={`mt-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Selected
                        </>
                      ) : (
                        'Select'
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 2: ADULT AVATAR SELECTION (HEAD-TO-TORSO) */}
          {step === 2 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {avatarsForGender.map((preset) => {
                const isSelected = avatarId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAvatarId(preset.id)}
                    className={`flex flex-col items-center rounded-xl border p-3.5 text-center transition ${
                      isSelected
                        ? 'border-emerald-500 bg-slate-800 ring-2 ring-emerald-500/50'
                        : 'border-slate-700 bg-slate-900 hover:border-slate-500'
                    }`}
                  >
                    <div className="h-56 w-44 overflow-hidden rounded-lg border border-slate-700 bg-slate-950 shadow-md">
                      <DirectorAvatar
                        gender={managerGender}
                        avatarId={preset.id}
                        outfitId={outfitId}
                        framing="bust"
                        className="h-full w-full"
                      />
                    </div>
                    <div
                      className={`mt-3 inline-flex items-center gap-1 rounded-full px-3.5 py-1 text-[11px] font-bold uppercase ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Selected
                        </>
                      ) : (
                        'Select'
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 3: OUTFIT CUSTOMIZATION (4 VISUAL OUTFIT CARDS IN 2x2 GRID) */}
          {step === 3 && (
            <div className="mx-auto grid max-w-4xl grid-cols-1 items-center gap-6 md:grid-cols-12">
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-900 p-5 md:col-span-5">
                <div className="h-80 w-64 overflow-hidden rounded-xl border border-slate-600 bg-slate-950 shadow-2xl">
                  <DirectorAvatar
                    gender={managerGender}
                    avatarId={avatarId}
                    outfitId={outfitId}
                    framing="bust"
                    className="h-full w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 md:col-span-7">
                {outfitsForGender.map((o) => {
                  const active = outfitId === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setOutfitId(o.id)}
                      className={`group relative flex flex-col items-center rounded-xl border p-3 transition ${
                        active
                          ? 'border-emerald-500 bg-slate-800 ring-2 ring-emerald-500/50'
                          : 'border-slate-700 bg-slate-900 hover:border-slate-500'
                      }`}
                    >
                      <div className="h-40 w-32 overflow-hidden rounded-lg border border-slate-700 bg-slate-950 shadow-md">
                        <DirectorAvatar
                          gender={managerGender}
                          avatarId={avatarId}
                          outfitId={o.id}
                          framing="bust"
                          className="h-full w-full"
                        />
                      </div>
                      <div
                        className={`mt-2.5 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-bold uppercase ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {active ? (
                          <>
                            <Check className="h-3 w-3 stroke-[3]" /> Selected
                          </>
                        ) : (
                          'Select'
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: DIRECTOR NAME */}
          {step === 4 && (
            <div className="mx-auto grid max-w-3xl grid-cols-1 items-center gap-6 rounded-xl border border-slate-700 bg-slate-900 p-6 md:grid-cols-12">
              <div className="flex justify-center md:col-span-5">
                <div className="h-72 w-56 overflow-hidden rounded-xl border border-slate-600 bg-slate-950 shadow-2xl">
                  <DirectorAvatar
                    gender={managerGender}
                    avatarId={avatarId}
                    outfitId={outfitId}
                    framing="bust"
                    className="h-full w-full"
                  />
                </div>
              </div>

              <div className="space-y-4 md:col-span-7">
                <div className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300 uppercase">
                  <Sparkles className="h-3 w-3" />
                  Finalized Look Ready
                </div>
                <div>
                  <label
                    htmlFor="director-name-input"
                    className="block text-xs font-extrabold tracking-wider text-slate-300 uppercase"
                  >
                    Enter Director Name
                  </label>
                  <input
                    id="director-name-input"
                    type="text"
                    maxLength={32}
                    autoFocus
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    placeholder="e.g. Vikramaditya Rao"
                    className="mt-2 w-full rounded-lg border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm font-bold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Appears on club announcements, CRICKET DAILY headlines, and your career save card.
                  </p>
                </div>

                <div className="rounded-md border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300">
                  <div className="font-bold text-white">
                    {managerName.trim() || 'Director'} • {managerGender}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: CLEAN FRANCHISE SELECTION (NO RIVALS TEXT) */}
          {step === 5 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {teams.map((team) => {
                const isSelected = team.team_id === selectedTeamId;
                return (
                  <button
                    key={team.team_id}
                    type="button"
                    onClick={() => setSelectedTeamId(team.team_id)}
                    className={`group flex items-start justify-between rounded-lg border p-3.5 text-left transition-all ${
                      isSelected
                        ? 'border-emerald-500 bg-slate-800 ring-1 ring-emerald-500'
                        : 'border-slate-700/80 bg-slate-900 hover:border-slate-500 hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <TeamLogo
                        shortCode={team.short_code}
                        teamName={team.team_name}
                        primaryColor={team.primary_color}
                        secondaryColor={team.secondary_color}
                        size="lg"
                        tone="dark"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-white">
                            {team.team_name}
                          </span>
                          {team.titles_won > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              <Trophy className="h-2.5 w-2.5" />
                              {team.titles_won}
                            </span>
                          )}
                        </div>

                        <div className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-400">
                          <MapPin className="h-3 w-3 shrink-0 text-slate-500" />
                          <span className="truncate">{team.home_ground}</span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-300">
                          <span className="inline-flex items-center gap-1 font-mono-num">
                            <Users className="h-3 w-3 text-emerald-400" />
                            Squad {team.current_squad_size}/{team.max_squad_size}
                          </span>
                          <span className="font-mono-num font-bold text-emerald-400">
                            Purse ₹{team.remaining_purse_cr.toFixed(2)}Cr
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono-num text-sky-300">
                            <Landmark className="h-3 w-3" />
                            Ops ₹{team.club_wealth_cr.toFixed(1)}Cr
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      className={`ml-2 mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        isSelected
                          ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                          : 'border-slate-600 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#0F172A] px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 text-xs text-slate-300">
            <div className="h-9 w-8 shrink-0 overflow-hidden rounded border border-slate-700 bg-slate-950">
              <DirectorAvatar
                gender={managerGender}
                avatarId={avatarId}
                outfitId={outfitId}
                framing="icon"
                className="h-full w-full"
              />
            </div>
            <div className="leading-tight">
              <div className="font-bold text-white">
                {managerName.trim() || 'Director'} ({managerGender})
              </div>
              {step === 5 ? (
                <div className="text-[11px] text-emerald-400">
                  Club: <strong>{selectedTeam.team_name}</strong>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400">
                  Step {step} of 5
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as CreatorStep)}
                className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}

            {step < 5 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as CreatorStep)}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white uppercase shadow hover:bg-emerald-500"
              >
                {step === 4 ? 'Choose Franchise' : 'Continue'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="inline-flex items-center justify-center gap-2 rounded bg-emerald-600 px-5 py-2.5 text-xs font-extrabold tracking-wide text-white uppercase shadow-md transition hover:bg-emerald-500 disabled:opacity-60"
              >
                <UserCheck className="h-4 w-4" />
                {submitting ? 'Creating Franchise...' : 'Take Charge & Start Season'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
