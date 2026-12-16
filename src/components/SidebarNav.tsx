import React from 'react';
import {
  ArrowLeftRight,
  Binoculars,
  Building2,
  Gavel,
  Home,
  Mail,
  Settings,
  Users,
} from 'lucide-react';
import { useGame } from '../store/GameContext';
import type { NavTab } from '../types/game';
import { getTutorialVisibility } from '../utils/tutorialState';

interface SidebarNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
  { id: 'inbox', label: 'Inbox', mobileLabel: 'Inbox', icon: Mail },
  { id: 'squad', label: 'Squad', mobileLabel: 'Squad', icon: Users },
  { id: 'facilities', label: 'Facilities', mobileLabel: 'Staff', icon: Building2 },
  { id: 'scouting', label: 'Scouting', mobileLabel: 'Scout', icon: Binoculars },
  { id: 'transfers', label: 'Transfers', mobileLabel: 'Trades', icon: ArrowLeftRight },
  { id: 'auction', label: 'Auction', mobileLabel: 'Auct', icon: Gavel },
  { id: 'settings', label: 'Settings', mobileLabel: 'Set', icon: Settings },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({ activeTab, onSelectTab }) => {
  const { unreadInboxCount, tutorialStep } = useGame();
  const tutVis = getTutorialVisibility(tutorialStep);
  const visibleItems = NAV_ITEMS.filter((item) => tutVis.visibleTabs.includes(item.id));

  return (
    <>
      {/* Desktop Far-Left Compact Icon Tile Sidebar (CSD Style) */}
      <aside className="hidden w-20 shrink-0 flex-col items-center justify-between border-r border-slate-800 bg-[#0F172A] py-2 text-slate-300 md:flex">
        <nav className="flex w-full flex-col gap-1 px-1.5" aria-label="Primary navigation">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isGuided = !isActive && tutVis.highlightedTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex w-full flex-col items-center justify-center gap-1 rounded-md py-2 text-[10px] font-bold transition ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : isGuided
                      ? 'bg-amber-500/20 text-amber-200 ring-2 ring-amber-400 animate-pulse'
                      : 'bg-slate-900/40 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {item.id === 'inbox' && unreadInboxCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 font-mono-num text-[9px] font-extrabold text-white ring-1 ring-[#0F172A]">
                      {unreadInboxCount}
                    </span>
                  )}
                </div>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-1 text-center text-[9px] font-bold tracking-wider text-slate-400 uppercase">
          CFD 27
        </div>
      </aside>

      {/* Mobile Fixed Bottom Navigation Dock */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid h-14 border-t border-slate-800 bg-[#0F172A] text-slate-300 md:hidden"
        style={{ gridTemplateColumns: `repeat(${visibleItems.length}, minmax(0, 1fr))` }}
        aria-label="Mobile navigation"
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const isGuided = !isActive && tutVis.highlightedTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[8.5px] font-bold transition ${
                isActive
                  ? 'text-emerald-400'
                  : isGuided
                    ? 'text-amber-300 animate-pulse'
                    : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-1 h-0.5 rounded-b bg-emerald-500" />
              )}
              <div className="relative">
                <Icon className="h-4 w-4" />
                {item.id === 'inbox' && unreadInboxCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-red-600 px-1 font-mono-num text-[8px] font-bold text-white">
                    {unreadInboxCount}
                  </span>
                )}
              </div>
              <span className="max-w-full truncate px-0.5">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
