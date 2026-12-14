import React, { useEffect, useState } from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import { soundManager } from '../utils/soundManager';

export function useAudioSettings() {
  const [musicEnabled, setMusicEnabled] = useState(() => soundManager.isMusicEnabled());
  const [sfxEnabled, setSfxEnabled] = useState(() => soundManager.isSfxEnabled());

  useEffect(() => {
    return soundManager.subscribe(() => {
      setMusicEnabled(soundManager.isMusicEnabled());
      setSfxEnabled(soundManager.isSfxEnabled());
    });
  }, []);

  return {
    musicEnabled,
    sfxEnabled,
    toggleMusic: () => soundManager.toggleMusic(),
    toggleSfx: () => soundManager.toggleSfx(),
  };
}

interface AudioControlsProps {
  variant?: 'compact' | 'panel';
}

export const AudioControls: React.FC<AudioControlsProps> = ({ variant = 'compact' }) => {
  const { musicEnabled, sfxEnabled, toggleMusic, toggleSfx } = useAudioSettings();

  if (variant === 'panel') {
    return (
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={toggleMusic}
          className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-left text-xs transition ${
            musicEnabled
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-slate-300 bg-slate-50 text-slate-600'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Music className={`h-4 w-4 ${musicEnabled ? 'text-emerald-600' : 'text-slate-400'}`} />
            <div>
              <div className="font-extrabold">Creator Background Music</div>
              <div className="text-[10px] opacity-80">Plays on Auth &amp; Director Creator</div>
            </div>
          </div>
          <span
            className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${
              musicEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'
            }`}
          >
            {musicEnabled ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleSfx}
          className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-left text-xs transition ${
            sfxEnabled
              ? 'border-sky-300 bg-sky-50 text-sky-950'
              : 'border-slate-300 bg-slate-50 text-slate-600'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {sfxEnabled ? (
              <Volume2 className="h-4 w-4 text-sky-600" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
            <div>
              <div className="font-extrabold">Sound Effects (SFX)</div>
              <div className="text-[10px] opacity-80">Clicks, Calendar Ticks, Alerts &amp; Matchday</div>
            </div>
          </div>
          <span
            className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${
              sfxEnabled ? 'bg-sky-600 text-white' : 'bg-slate-300 text-slate-700'
            }`}
          >
            {sfxEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={toggleMusic}
        title={musicEnabled ? 'Creator Music: On' : 'Creator Music: Off'}
        aria-label={musicEnabled ? 'Mute creator music' : 'Unmute creator music'}
        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-bold uppercase transition ${
          musicEnabled
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            : 'border-slate-700 bg-slate-800/80 text-slate-400 hover:text-slate-200'
        }`}
      >
        <Music className="h-3 w-3" />
        <span className="hidden md:inline">Music</span>
        <span>{musicEnabled ? 'On' : 'Off'}</span>
      </button>

      <button
        type="button"
        onClick={toggleSfx}
        title={sfxEnabled ? 'Sound Effects: On' : 'Sound Effects: Off'}
        aria-label={sfxEnabled ? 'Mute sound effects' : 'Unmute sound effects'}
        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-bold uppercase transition ${
          sfxEnabled
            ? 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
            : 'border-slate-700 bg-slate-800/80 text-slate-400 hover:text-slate-200'
        }`}
      >
        {sfxEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
        <span className="hidden md:inline">SFX</span>
        <span>{sfxEnabled ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
};
