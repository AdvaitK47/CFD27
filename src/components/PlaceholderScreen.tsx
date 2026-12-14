import React from 'react';
import { Gavel, Play, Search } from 'lucide-react';
import { getCalendarAnchors } from '../db/database';
import { useGame } from '../store/GameContext';
import type { NavTab } from '../types/game';

interface PlaceholderScreenProps {
  tab: Extract<NavTab, 'auction' | 'scouting'>;
}

export const PlaceholderScreen: React.FC<PlaceholderScreenProps> = ({ tab }) => {
  const { players, activeTeam, season, openLiveAuctionRoom } = useGame();

  const auctionPoolCount = players.filter((p) => p.club === 'Auction Pool').length;
  const anchors = getCalendarAnchors(season?.season_number ?? 1);

  const meta = {
    auction: {
      title: 'Auction Room (Scheduled December 16)',
      subtitle: 'Full Live Auction Coming in Phase 3',
      icon: Gavel,
      description: `Live hammer bidding and AI purse battles will launch in Phase 3. Player Auction Day lands on December 16 with Quick-Fill ready so you can compete across the 70-match League Season & Playoffs.`,
      stats: [
        { label: 'Auction Pool', value: `${auctionPoolCount} Players` },
        {
          label: 'Your Remaining Purse',
          value: `₹${activeTeam?.remaining_purse_cr.toFixed(2) ?? '0.00'} Cr`,
        },
        {
          label: 'Open Squad Slots',
          value: `${activeTeam?.slots_available ?? 0} (${activeTeam?.overseas_slots_available ?? 0} OS)`,
        },
      ],
    },
    scouting: {
      title: 'Global Scouting Network',
      subtitle: 'Phase 3 Deliverable',
      icon: Search,
      description:
        'Assign your Chief Scout and Analytics Lab to uncover hidden potential, personality traits, and bargain uncapped targets across domestic & overseas circuits.',
      stats: [
        {
          label: 'Analytics Lab',
          value: `Level ${activeTeam?.analytics_facility_lvl ?? 1}/5`,
        },
        {
          label: 'Youth Academy',
          value: `Level ${activeTeam?.youth_academy_lvl ?? 1}/5`,
        },
        { label: 'Database Size', value: `${players.length} Profiles` },
      ],
    },
  }[tab];

  const Icon = meta.icon;

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center bg-[#F1F5F9] p-4">
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-[#0F172A] text-emerald-400">
          <Icon className="h-6 w-6" />
        </div>
        <div className="mt-3 inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-slate-600 uppercase">
          {meta.subtitle}
        </div>
        <h2 className="mt-2 text-lg font-extrabold text-slate-900">{meta.title}</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
          {meta.description}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {meta.stats.map((s) => (
            <div
              key={s.label}
              className="rounded border border-slate-200 bg-slate-50 p-2.5"
            >
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {s.label}
              </div>
              <div className="mt-0.5 font-mono-num text-xs font-extrabold text-slate-900">
                {s.value}
              </div>
            </div>
          ))}
        </div>

        {tab === 'auction' &&
          season?.current_day === anchors.AUCTION_DAY &&
          !season?.auction_completed && (
            <button
              type="button"
              onClick={() => openLiveAuctionRoom()}
              className="mt-5 inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white uppercase hover:bg-emerald-500"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Open Dec 16 Auction Quick-Fill
            </button>
          )}
      </div>
    </div>
  );
};
