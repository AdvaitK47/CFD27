import React, { useState } from 'react';
import { Check, Database, LogOut, PlusCircle, Save, Shield, Trophy, Volume2 } from 'lucide-react';
import { DB_VERSION } from '../db/database';
import { useGame } from '../store/GameContext';
import { AudioControls } from './AudioControls';
import { DirectorAvatar } from './DirectorAvatar';

export const SettingsScreen: React.FC<{ onOpenFixtures: () => void }> = ({
  onOpenFixtures,
}) => {
  const {
    manager,
    userTeam,
    season,
    currentUser,
    authSession,
    lastSavedAt,
    openDirectorSetup,
    manualSaveCareer,
    saveAndExitToMenu,
    teams,
    players,
  } = useGame();
  const [savedNotice, setSavedNotice] = useState(false);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#F1F5F9] p-3 sm:p-5">
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900 uppercase">
                Director Profile &amp; Career Settings
              </h2>
            </div>
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                authSession?.mode === 'account'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {authSession?.mode === 'account' && currentUser
                ? `Account: ${currentUser.username}`
                : 'Guest Mode (Local Storage)'}
            </span>
          </div>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
            {manager && (
              <div className="h-32 w-26 shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-slate-900 shadow-sm">
                <DirectorAvatar
                  gender={manager.gender}
                  avatarId={manager.avatar_id}
                  outfitId={manager.outfit_id}
                  framing="bust"
                  className="h-full w-full"
                />
              </div>
            )}

            <div className="grid flex-1 grid-cols-2 gap-2.5 text-xs">
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Director</div>
                <div className="mt-0.5 font-bold text-slate-900">{manager?.name}</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Rating / Lvl</div>
                <div className="mt-0.5 font-mono-num font-bold text-slate-900">
                  {manager?.director_rating} • Lvl {manager?.director_level}
                </div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Club</div>
                <div className="mt-0.5 font-bold text-slate-900">{userTeam?.team_name}</div>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Season / Day</div>
                <div className="mt-0.5 font-mono-num font-bold text-slate-900">
                  S{season?.season_number} • Day {season?.current_day}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await manualSaveCareer();
                setSavedNotice(true);
                window.setTimeout(() => setSavedNotice(false), 3000);
              }}
              className="inline-flex items-center gap-1.5 rounded bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-500"
            >
              {savedNotice ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {savedNotice ? 'Career Saved!' : 'Save Career'}
            </button>

            <button
              type="button"
              onClick={() => void saveAndExitToMenu()}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700"
            >
              <LogOut className="h-4 w-4" />
              Save &amp; Exit to Menu
            </button>

            <button
              type="button"
              onClick={openDirectorSetup}
              className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <PlusCircle className="h-4 w-4" />
              Start New Career
            </button>

            <button
              type="button"
              onClick={onOpenFixtures}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Trophy className="h-4 w-4 text-amber-500" />
              Open Full Fixtures &amp; Table
            </button>
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Volume2 className="h-4 w-4 text-emerald-600" />
            <h3 className="text-xs font-extrabold text-slate-800 uppercase">
              Audio &amp; Sound Preferences
            </h3>
          </div>
          <div className="mt-3">
            <AudioControls variant="panel" />
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Database className="h-4 w-4 text-sky-600" />
            <h3 className="text-xs font-extrabold text-slate-800 uppercase">
              SQLite Engine &amp; Persistence Diagnostics
            </h3>
          </div>
          <div className="mt-3 space-y-1.5 text-xs text-slate-600">
            <div>
              Storage Engine:{' '}
              <strong className="text-slate-900">
                {authSession?.mode === 'account'
                  ? 'Supabase Cloud Vault (career_saves with RLS) + Local Cache'
                  : 'Browser localStorage (Guest Mode — Zero Cloud Calls)'}
              </strong>
            </div>
            {lastSavedAt && (
              <div>
                Last Saved:{' '}
                <strong className="font-mono-num text-slate-900">
                  {new Date(lastSavedAt).toLocaleString()}
                </strong>
              </div>
            )}
            <div>
              Schema Version:{' '}
              <strong className="font-mono-num text-slate-900">DB_VERSION = {DB_VERSION}</strong>{' '}
              (Account Saves &amp; Adult Director Avatars)
            </div>
            <div>
              Loaded Records:{' '}
              <strong className="font-mono-num text-slate-900">
                {teams.length} Clubs • {players.length} Players
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
