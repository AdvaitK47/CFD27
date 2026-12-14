import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Eye,
  Handshake,
  Inbox as InboxIcon,
  MailOpen,
  Newspaper,
  Radar,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { useGame } from '../store/GameContext';
import { MatchScorecardModal } from './MatchScorecardModal';
import { NegotiateOfferModal } from './NegotiateOfferModal';
import type { CricketDailyIssue, Fixture, InboxMessage, TransferOffer } from '../types/game';

type InboxFilter = 'all' | 'press' | 'actions';

interface InboxScreenProps {
  onOpenScouting?: () => void;
}

export const InboxScreen: React.FC<InboxScreenProps> = ({ onOpenScouting }) => {
  const {
    inbox,
    transferOffers,
    fixtures,
    respondToTransferRequest,
    respondToIncomingTradeOffer,
    askMoreTimeOnOffer,
    openTabloidIssue,
    markInboxRead,
    markAllInboxRead,
  } = useGame();

  const [filter, setFilter] = useState<InboxFilter>('all');
  const [banner, setBanner] = useState<string | null>(null);
  const [scorecardFixture, setScorecardFixture] = useState<Fixture | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<InboxMessage | null>(null);
  const [negotiatingOffer, setNegotiatingOffer] = useState<TransferOffer | null>(null);

  const unreadCount = useMemo(
    () => inbox.filter((m) => !m.is_read).length,
    [inbox]
  );

  const filteredInbox = useMemo(() => {
    if (filter === 'press') {
      return inbox.filter(
        (m) => m.category === 'PRESS' || m.category === 'RELEASE_NEWS'
      );
    }
    if (filter === 'actions') {
      return inbox.filter(
        (m) =>
          m.category === 'TRANSFER_REQUEST' ||
          m.category === 'TRADE_OFFER' ||
          m.category === 'SCOUT_REPORT'
      );
    }
    return inbox;
  }, [inbox, filter]);

  const handleOpenMessage = async (msg: InboxMessage) => {
    if (!msg.is_read) {
      await markInboxRead(msg.id);
    }

    const payload = msg.action_payload as Record<string, unknown> | null;
    if (msg.category === 'PRESS' && payload?.issue) {
      openTabloidIssue(payload.issue as CricketDailyIssue);
      return;
    }

    setSelectedMessage({ ...msg, is_read: true });
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    await markAllInboxRead();
    setBanner('All inbox messages marked as read.');
  };

  const handleTransferDecision = async (
    messageId: string,
    decision: 'accepted' | 'rejected'
  ) => {
    const res = await respondToTransferRequest(messageId, decision);
    setBanner(res.message ?? null);
    if (selectedMessage?.id === messageId) {
      setSelectedMessage(null);
    }
  };

  const handleTradeOfferDecision = async (
    offerId: string,
    decision: 'accepted' | 'rejected'
  ) => {
    const res = await respondToIncomingTradeOffer(offerId, decision);
    setBanner(res.message ?? null);
    setSelectedMessage(null);
  };

  const handleAskMoreTime = async (offerId: string) => {
    const res = await askMoreTimeOnOffer(offerId);
    setBanner(res.message ?? null);
    setSelectedMessage(null);
  };

  const getCategoryBadge = (msg: InboxMessage) => {
    switch (msg.category) {
      case 'PRESS':
        return {
          label: 'CRICKET DAILY',
          cls: 'bg-red-600 text-white',
        };
      case 'TRANSFER_REQUEST':
        return {
          label: 'TRANSFER REQUEST',
          cls: 'bg-rose-100 text-rose-800',
        };
      case 'TRADE_OFFER':
        return {
          label: 'TRADE OFFER',
          cls: 'bg-indigo-100 text-indigo-800',
        };
      case 'MATCH':
        return {
          label: 'MATCH REPORT',
          cls: 'bg-emerald-100 text-emerald-800',
        };
      case 'RELEASE_NEWS':
        return {
          label: 'RELEASE WIRE',
          cls: 'bg-amber-100 text-amber-800',
        };
      case 'SCOUT_REPORT':
        return {
          label: 'SCOUT REPORT',
          cls: 'bg-sky-100 text-sky-900',
        };
      case 'BOARD':
        return {
          label: 'BOARD',
          cls: 'bg-slate-800 text-white',
        };
      default:
        return {
          label: msg.category,
          cls: 'bg-slate-100 text-slate-700',
        };
    }
  };

  const renderActionButtonsForMessage = (
    msg: InboxMessage,
    inModal = false
  ) => {
    const payload = msg.action_payload as Record<string, unknown> | null;
    const isTransferReq = msg.category === 'TRANSFER_REQUEST';
    const isTradeOffer = msg.category === 'TRADE_OFFER';
    const isMatch = msg.category === 'MATCH';

    const offerId =
      isTradeOffer && payload?.offer_id ? String(payload.offer_id) : null;
    const offerObj = offerId
      ? transferOffers.find((o) => o.offer_id === offerId)
      : undefined;
    const offerStatus = offerObj?.status ?? 'pending';

    const reqResolved = payload?.status !== undefined && payload?.status !== 'pending';

    const matchId = isMatch && payload?.matchId ? String(payload.matchId) : null;
    const matchFixture = matchId
      ? fixtures.find((f) => f.match_id === matchId && f.scorecard_json)
      : undefined;

    return (
      <>
        {isTransferReq && !reqResolved && (
          <>
            <button
              type="button"
              onClick={() => handleTransferDecision(msg.id, 'accepted')}
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Check className="h-3.5 w-3.5" />
              Approve Release
            </button>
            <button
              type="button"
              onClick={() => handleTransferDecision(msg.id, 'rejected')}
              className="inline-flex items-center gap-1 rounded bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              <XCircle className="h-3.5 w-3.5" />
              Reject Request
            </button>
          </>
        )}

        {isTradeOffer && offerId && offerStatus === 'pending' && offerObj && (
          <>
            <button
              type="button"
              onClick={() => handleTradeOfferDecision(offerId, 'accepted')}
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Accept
            </button>
            <button
              type="button"
              onClick={() => {
                setNegotiatingOffer(offerObj);
                if (inModal) setSelectedMessage(null);
              }}
              className="inline-flex items-center gap-1 rounded bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
            >
              <Handshake className="h-3.5 w-3.5" />
              Negotiate
            </button>
            <button
              type="button"
              onClick={() => handleAskMoreTime(offerId)}
              title="Extend deadline +3 days (max 2 extensions)"
              className="inline-flex items-center gap-1 rounded border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              <Clock className="h-3.5 w-3.5" />
              {offerObj.extensions_used >= 2
                ? 'Ask Time (Risky! 2/2)'
                : `More Time +3d (${offerObj.extensions_used}/2)`}
            </button>
            <button
              type="button"
              onClick={() => handleTradeOfferDecision(offerId, 'rejected')}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Decline
            </button>
          </>
        )}

        {isTradeOffer && offerId && offerStatus !== 'pending' && (
          <span
            className={`inline-flex items-center rounded px-2.5 py-1 text-[11px] font-bold uppercase ${
              offerStatus === 'accepted'
                ? 'bg-emerald-100 text-emerald-800'
                : offerStatus === 'countered'
                ? 'bg-indigo-100 text-indigo-800'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            Offer {offerStatus}
          </span>
        )}

        {msg.category === 'SCOUT_REPORT' && onOpenScouting && (
          <button
            type="button"
            onClick={() => {
              if (!msg.is_read) markInboxRead(msg.id);
              if (inModal) setSelectedMessage(null);
              onOpenScouting();
            }}
            className="inline-flex items-center gap-1 rounded bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
          >
            <Radar className="h-3.5 w-3.5" />
            Open Scouting Reports
          </button>
        )}

        {matchFixture && (
          <button
            type="button"
            onClick={() => {
              setScorecardFixture(matchFixture);
              if (inModal) setSelectedMessage(null);
            }}
            className="inline-flex items-center gap-1 rounded bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            View Scorecard
          </button>
        )}
      </>
    );
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#F1F5F9]">
      <div className="mx-auto max-w-5xl px-3 py-3 pb-8 sm:px-5 sm:py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white">
            <InboxIcon className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-black tracking-tight text-slate-900 uppercase">
              Inbox & Press Archive
            </h2>
            <p className="text-[11px] text-slate-500">
              {unreadCount > 0
                ? `${unreadCount} unread message${unreadCount === 1 ? '' : 's'} awaiting review`
                : 'All messages caught up'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${inbox.length})` },
              { id: 'press', label: 'Press Archive' },
              { id: 'actions', label: 'Requests & Offers' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                filter === t.id
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}

          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={handleMarkAllRead}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-extrabold transition-colors ${
              unreadCount > 0
                ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
                : 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
            }`}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        </div>
      </div>

      {banner && (
        <div className="mb-3 flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-emerald-700 hover:text-emerald-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {filteredInbox.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
          <MailOpen className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          <p className="text-xs font-bold text-slate-600">
            No messages in this folder yet.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredInbox.map((msg) => {
            const payload = msg.action_payload as Record<string, unknown> | null;
            const isPress = msg.category === 'PRESS' && Boolean(payload?.issue);
            const isTransferReq = msg.category === 'TRANSFER_REQUEST';
            const badge = getCategoryBadge(msg);
            const isUnread = !msg.is_read;

            return (
              <div
                key={msg.id}
                className={`rounded-lg border p-3.5 transition-all ${
                  isUnread
                    ? isPress
                      ? 'border-red-300 bg-red-50/40 shadow-xs'
                      : 'border-blue-300 bg-blue-50/35 shadow-xs'
                    : 'border-slate-200 bg-white/95 opacity-90'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isUnread && (
                        <span className="h-2 w-2 rounded-full bg-blue-600" />
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">
                        Day {msg.day}
                      </span>
                      {!isUnread && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Read
                        </span>
                      )}
                    </div>

                    <div
                      className={`mt-1 flex items-center gap-1.5 text-sm ${
                        isUnread
                          ? 'font-black text-slate-900'
                          : 'font-bold text-slate-700'
                      }`}
                    >
                      {isTransferReq && (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                      )}
                      {isPress && (
                        <Newspaper className="h-4 w-4 shrink-0 text-red-600" />
                      )}
                      <span>{msg.title}</span>
                    </div>

                    <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                      {msg.body}
                    </p>
                  </div>

                  {/* Primary Read / View Button on EVERY card */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenMessage(msg)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-extrabold transition-colors ${
                        isUnread
                          ? 'bg-blue-600 text-white shadow-xs hover:bg-blue-700'
                          : 'border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isPress ? (
                        <Newspaper className="h-3.5 w-3.5" />
                      ) : isUnread ? (
                        <BookOpen className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      {isUnread ? 'Read' : 'View'}
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {renderActionButtonsForMessage(msg, false)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Message Reader Modal */}
      {selectedMessage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs"
          onClick={() => setSelectedMessage(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#0F172A] px-4 py-3 text-white">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${
                    getCategoryBadge(selectedMessage).cls
                  }`}
                >
                  {getCategoryBadge(selectedMessage).label}
                </span>
                <span className="text-[11px] font-bold text-slate-300">
                  Day {selectedMessage.day}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMessage(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <h3 className="text-base font-black text-slate-900">
                {selectedMessage.title}
              </h3>
              <div className="mt-3 whitespace-pre-line rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                {selectedMessage.body}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {renderActionButtonsForMessage(selectedMessage, true)}
              </div>
              <button
                type="button"
                onClick={() => setSelectedMessage(null)}
                className="ml-auto rounded-md bg-slate-900 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {scorecardFixture && (
        <MatchScorecardModal
          fixture={scorecardFixture}
          onClose={() => setScorecardFixture(null)}
        />
      )}

      {negotiatingOffer && (
        <NegotiateOfferModal
          offer={negotiatingOffer}
          onSubmitted={(m) => setBanner(m)}
          onClose={() => setNegotiatingOffer(null)}
        />
      )}
      </div>
    </div>
  );
};
