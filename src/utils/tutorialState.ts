import type { NavTab, TutorialStep } from '../types/game';

export interface TutorialVisibility {
  isActive: boolean;
  visibleTabs: NavTab[];
  highlightedTab: NavTab | null;
  showHomeCards: boolean;
  showAdvanceButton: boolean;
  showBottomTacticsAndOverviewBtns: boolean;
  showBottomFacilitiesBtn: boolean;
  showBottomTransfersBtn: boolean;
}

const ALL_TABS: NavTab[] = [
  'home',
  'inbox',
  'squad',
  'facilities',
  'scouting',
  'transfers',
  'auction',
  'settings',
];

export function getTutorialVisibility(step: TutorialStep): TutorialVisibility {
  if (step === 'completed') {
    return {
      isActive: false,
      visibleTabs: ALL_TABS,
      highlightedTab: null,
      showHomeCards: true,
      showAdvanceButton: true,
      showBottomTacticsAndOverviewBtns: true,
      showBottomFacilitiesBtn: true,
      showBottomTransfersBtn: true,
    };
  }

  const tabsByStep: Record<TutorialStep, NavTab[]> = {
    ask: ['home', 'inbox', 'settings'],
    welcome_inbox: ['home', 'inbox', 'settings'],
    inbox_inspect: ['home', 'inbox', 'squad', 'settings'],
    squad_all: ['home', 'inbox', 'squad', 'settings'],
    squad_xi: ['home', 'inbox', 'squad', 'settings'],
    squad_captain: ['home', 'inbox', 'squad', 'settings'],
    squad_reports: ['home', 'inbox', 'squad', 'settings'],
    facilities_tour: ['home', 'inbox', 'squad', 'facilities', 'settings'],
    home_advance_retention: ['home', 'inbox', 'squad', 'facilities', 'settings'],
    retention_day: ['home', 'inbox', 'squad', 'facilities', 'settings'],
    wait_for_scouting: ['home', 'inbox', 'squad', 'facilities', 'settings'],
    scouting_intro: ['home', 'inbox', 'squad', 'facilities', 'scouting', 'settings'],
    wait_for_transfers: ['home', 'inbox', 'squad', 'facilities', 'scouting', 'settings'],
    inbox_trade_offer: [
      'home',
      'inbox',
      'squad',
      'facilities',
      'scouting',
      'transfers',
      'settings',
    ],
    transfers_tour: [
      'home',
      'inbox',
      'squad',
      'facilities',
      'scouting',
      'transfers',
      'settings',
    ],
    wait_for_scout_report: [
      'home',
      'inbox',
      'squad',
      'facilities',
      'scouting',
      'transfers',
      'settings',
    ],
    scout_report_review: ALL_TABS,
    auction_tour: ALL_TABS,
    completed: ALL_TABS,
  };

  const highlightByStep: Partial<Record<TutorialStep, NavTab>> = {
    welcome_inbox: 'inbox',
    inbox_inspect: 'squad',
    squad_all: 'squad',
    squad_xi: 'squad',
    squad_captain: 'squad',
    squad_reports: 'squad',
    facilities_tour: 'facilities',
    home_advance_retention: 'home',
    scouting_intro: 'scouting',
    inbox_trade_offer: 'inbox',
    transfers_tour: 'transfers',
    scout_report_review: 'scouting',
    auction_tour: 'auction',
  };

  const showHomeCards = [
    'home_advance_retention',
    'retention_day',
    'wait_for_scouting',
    'scouting_intro',
    'wait_for_transfers',
    'inbox_trade_offer',
    'transfers_tour',
    'wait_for_scout_report',
    'scout_report_review',
    'auction_tour',
  ].includes(step);

  const showAdvanceButton = [
    'home_advance_retention',
    'retention_day',
    'wait_for_scouting',
    'wait_for_transfers',
    'transfers_tour',
    'wait_for_scout_report',
    'auction_tour',
  ].includes(step);

  const showBottomTacticsAndOverviewBtns = [
    'squad_all',
    'squad_xi',
    'squad_captain',
    'squad_reports',
    'facilities_tour',
    'home_advance_retention',
    'retention_day',
    'wait_for_scouting',
    'scouting_intro',
    'wait_for_transfers',
    'inbox_trade_offer',
    'transfers_tour',
    'wait_for_scout_report',
    'scout_report_review',
    'auction_tour',
  ].includes(step);

  const showBottomFacilitiesBtn = [
    'facilities_tour',
    'home_advance_retention',
    'retention_day',
    'wait_for_scouting',
    'scouting_intro',
    'wait_for_transfers',
    'inbox_trade_offer',
    'transfers_tour',
    'wait_for_scout_report',
    'scout_report_review',
    'auction_tour',
  ].includes(step);

  const showBottomTransfersBtn = [
    'inbox_trade_offer',
    'transfers_tour',
    'wait_for_scout_report',
    'scout_report_review',
    'auction_tour',
  ].includes(step);

  return {
    isActive: true,
    visibleTabs: tabsByStep[step] ?? ALL_TABS,
    highlightedTab: highlightByStep[step] ?? null,
    showHomeCards,
    showAdvanceButton,
    showBottomTacticsAndOverviewBtns,
    showBottomFacilitiesBtn,
    showBottomTransfersBtn,
  };
}
