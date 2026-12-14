import React, { useState } from 'react';
import {
  ArrowRight,
  Clock,
  KeyRound,
  LogIn,
  LogOut,
  Play,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatDisplayDate } from '../db/database';
import type { CareerSaveSummary, Team, UserAccount } from '../types/game';
import { AudioControls } from './AudioControls';
import { DirectorAvatar } from './DirectorAvatar';
import { TeamLogo } from './TeamLogo';

interface EntryAuthScreenProps {
  teams: Team[];
  currentUser: UserAccount | null;
  accountSaves: CareerSaveSummary[];
  guestSave: CareerSaveSummary | null;
  onCreateAccount: (args: {
    username: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; message: string }>;
  onLogin: (args: {
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; message: string }>;
  onLogout: () => void;
  onContinueAccountSave: (saveId: string) => Promise<void>;
  onDeleteAccountSave: (saveId: string) => Promise<void>;
  onStartNewAccountCareer: () => void;
  onContinueGuestCareer: () => Promise<void>;
  onStartNewGuestCareer: () => void;
}

function formatSavedTime(iso: string): string {
  if (!iso) return 'Just now';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const EntryAuthScreen: React.FC<EntryAuthScreenProps> = ({
  teams,
  currentUser,
  accountSaves,
  guestSave,
  onCreateAccount,
  onLogin,
  onLogout,
  onContinueAccountSave,
  onDeleteAccountSave,
  onStartNewAccountCareer,
  onContinueGuestCareer,
  onStartNewGuestCareer,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onCreateAccount({ username, email, password });
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onLogin({ email: loginEmail, password });
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  };

  const getTeamById = (teamId: string) => teams.find((t) => t.team_id === teamId);

  return (
    <div
      className="relative flex min-h-screen w-full flex-col justify-center overflow-y-auto bg-[#070B14] bg-cover bg-center bg-no-repeat p-4 text-white sm:p-6"
      style={{ backgroundImage: "url('/bg/bg.png'), url('/bg/bg.jpg')" }}
    >
      {/* Subtle dark vignette overlay so watercolor pitch stays visible and text stays crisp */}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/45 to-slate-950/75" />

      <div className="relative z-10 mx-auto w-full max-w-5xl space-y-5">
        {/* Title Banner */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-600/70 bg-[#0F172A]/82 p-5 shadow-2xl backdrop-blur-md sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-auto shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/95 px-3 py-1 shadow-lg ring-1 ring-slate-200">
              <img
                src="/CFD27.png"
                alt="CFD 27 Logo"
                className="h-full w-auto scale-125 object-contain select-none"
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-black tracking-wide text-white uppercase sm:text-2xl">
                  CFD 27: Cricket Franchise Director 27
                </h1>
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Manage squads, scouting, auctions, and matchday tactics across multi-season T20 franchises.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <AudioControls variant="compact" />
            {currentUser && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2">
                <div className="text-right">
                  <div className="text-[10px] font-bold text-emerald-400 uppercase">Signed In</div>
                  <div className="text-xs font-extrabold text-white">{currentUser.username}</div>
                  <div className="text-[10px] text-slate-400">{currentUser.email}</div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Log Out
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Signed-In Career Vault Hub */}
        {currentUser ? (
          <div className="rounded-xl border border-slate-600/70 bg-[#0F172A]/82 p-5 shadow-2xl backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-sm font-extrabold tracking-wide text-white uppercase sm:text-base">
                  Your Saved Careers ({accountSaves.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Auto-saved to your account vault after matches, transfers, auctions, and calendar advances.
                </p>
              </div>
              <button
                type="button"
                onClick={onStartNewAccountCareer}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white uppercase shadow-md hover:bg-emerald-500"
              >
                <Plus className="h-4 w-4" />
                Start New Career
              </button>
            </div>

            {accountSaves.length === 0 ? (
              <div className="mt-5 rounded-lg border border-dashed border-slate-700 bg-slate-900/60 p-8 text-center">
                <Users className="mx-auto h-9 w-9 text-slate-500" />
                <div className="mt-2 text-sm font-bold text-slate-200">No saved careers yet</div>
                <p className="mt-1 text-xs text-slate-400">
                  Create your Director profile and pick one of the 10 T20 franchises to start Season 1.
                </p>
                <button
                  type="button"
                  onClick={onStartNewAccountCareer}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white uppercase hover:bg-emerald-500"
                >
                  Create Director &amp; Choose Franchise
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {accountSaves.map((save) => {
                  const tm = getTeamById(save.team_id);
                  return (
                    <div
                      key={save.save_id}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-slate-700 bg-slate-900/90 p-3.5 transition hover:border-emerald-500/60"
                    >
                      <div className="flex items-start gap-3">
                        <div className="h-20 w-16 shrink-0 overflow-hidden rounded-md border border-slate-600 bg-slate-950 shadow-sm">
                          <DirectorAvatar
                            gender={save.director_gender}
                            avatarId={save.avatar_id}
                            outfitId={save.outfit_id}
                            framing="bust"
                            className="h-full w-full"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-extrabold text-white">
                              {save.director_name}
                            </span>
                            <span className="rounded bg-amber-500 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-slate-950">
                              OVR {save.director_rating}
                            </span>
                          </div>

                          <div className="mt-1 flex items-center gap-2">
                            <TeamLogo
                              shortCode={save.team_short_code}
                              teamName={save.team_name}
                              primaryColor={tm?.primary_color ?? '#1E293B'}
                              secondaryColor={tm?.secondary_color ?? '#CBD5E1'}
                              size="xs"
                              tone="dark"
                            />
                            <span className="truncate text-xs font-bold text-emerald-300">
                              {save.team_name}
                            </span>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono-num font-bold">
                              Season {save.season_number}
                            </span>
                            <span className="truncate">
                              {save.current_date ? formatDisplayDate(save.current_date, false) : `Day ${save.current_day}`}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            <span>
                              {save.phase} • Saved {formatSavedTime(save.last_saved_at)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-2.5">
                        <button
                          type="button"
                          onClick={() => onDeleteAccountSave(save.save_id)}
                          className="inline-flex items-center gap-1 rounded border border-red-500/30 bg-red-950/40 px-2.5 py-1.5 text-[11px] font-bold text-red-300 hover:bg-red-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => onContinueAccountSave(save.save_id)}
                          className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white uppercase hover:bg-emerald-500"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Continue Career
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Unauthenticated 3-Option Entry Screen */
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left/Main: Create Account & Login Card */}
            <div className="rounded-xl border border-slate-600/70 bg-[#0F172A]/82 p-5 shadow-2xl backdrop-blur-md lg:col-span-7">
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setFeedback(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-extrabold uppercase transition ${
                    authTab === 'login'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setFeedback(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-extrabold uppercase transition ${
                    authTab === 'register'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Create Account
                </button>
              </div>

              {feedback && (
                <div
                  className={`mt-3 rounded-md border px-3 py-2 text-xs font-semibold ${
                    feedback.ok
                      ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                      : 'border-red-500/40 bg-red-950/60 text-red-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {authTab === 'login' ? (
                <form onSubmit={handleLogin} autoComplete="off" className="mt-4 space-y-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase">
                      Email
                    </label>
                    <input
                      type="email"
                      name="cfd_login_email"
                      autoComplete="off"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="Enter email address"
                      className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase">
                      Password
                    </label>
                    <input
                      type="password"
                      name="cfd_login_secret"
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white uppercase shadow-md hover:bg-emerald-500 disabled:opacity-60"
                  >
                    <KeyRound className="h-4 w-4" />
                    {busy ? 'Signing In...' : 'Login & View Saved Careers'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} autoComplete="off" className="mt-4 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase">
                        Username
                      </label>
                      <input
                        type="text"
                        name="cfd_reg_username"
                        autoComplete="off"
                        required
                        minLength={3}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Choose a username"
                        className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase">
                        Email
                      </label>
                      <input
                        type="email"
                        name="cfd_reg_email"
                        autoComplete="off"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter email address"
                        className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase">
                      Password (min 6 characters)
                    </label>
                    <input
                      type="password"
                      name="cfd_reg_secret"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a password"
                      className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white uppercase shadow-md hover:bg-emerald-500 disabled:opacity-60"
                  >
                    <UserPlus className="h-4 w-4" />
                    {busy ? 'Creating Account...' : 'Create Account & Start Career'}
                  </button>
                </form>
              )}
            </div>

            {/* Right: Play as Guest Panel */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-600/70 bg-[#0F172A]/82 p-5 shadow-2xl backdrop-blur-md lg:col-span-5">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300 uppercase">
                  Quick Launch
                </div>
                <h2 className="mt-2.5 text-base font-extrabold text-white">Play as Guest</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Skip sign-in and jump directly into Director creation and Franchise selection.
                </p>
                <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-200">
                  <strong>Local Storage Notice:</strong> Guest career progress is saved locally in this browser. Create an account to maintain multiple named career save slots.
                </div>

                {guestSave && (
                  <div className="mt-3.5 rounded-lg border border-slate-700 bg-slate-900/90 p-3">
                    <div className="text-[10px] font-bold text-emerald-400 uppercase">
                      Saved Guest Career Found
                    </div>
                    <div className="mt-1.5 flex items-center gap-2.5">
                      <div className="h-14 w-12 shrink-0 overflow-hidden rounded border border-slate-600">
                        <DirectorAvatar
                          gender={guestSave.director_gender}
                          avatarId={guestSave.avatar_id}
                          outfitId={guestSave.outfit_id}
                          framing="bust"
                          className="h-full w-full"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-white">
                          {guestSave.director_name}
                        </div>
                        <div className="truncate text-[11px] font-semibold text-emerald-300">
                          {guestSave.team_name} • S{guestSave.season_number} Day {guestSave.current_day}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {guestSave.phase}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-2">
                {guestSave && (
                  <button
                    type="button"
                    onClick={onContinueGuestCareer}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-sky-600 px-4 py-2.5 text-xs font-extrabold text-white uppercase shadow hover:bg-sky-500"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Continue Local Guest Career
                  </button>
                )}
                <button
                  type="button"
                  onClick={onStartNewGuestCareer}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-600 bg-slate-800 px-4 py-2.5 text-xs font-extrabold text-white uppercase hover:bg-slate-700"
                >
                  {guestSave ? 'Start Fresh Guest Career' : 'Play as Guest'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
