import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Globe, Lock, Send, Trash2, UserRound } from 'lucide-react';
import { isAdminDeveloper, isTesterPlayer, type PlayerProfileData } from '../game/config';
import {
  checkGlobalChatCooldown,
  formatGlobalChatTime,
  GLOBAL_CHAT_COOLDOWN_MS,
  MAX_GLOBAL_CHAT_LENGTH,
  type GlobalChatMessage,
} from '../game/globalChatUtils';
import { AdminDevBadge } from './AdminDevBadge';
import { PlayerTitleBadges } from './PlayerTitleBadge';
import { TesterBadge } from './TesterBadge';

interface GlobalMenuChatProps {
  messages: GlobalChatMessage[];
  profile: PlayerProfileData | null;
  isGuest: boolean;
  onlineCount: number;
  viewerIsAdminDev: boolean;
  onSendMessage: (text: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onOpenAuthGate: () => void;
}

export const GlobalMenuChat: React.FC<GlobalMenuChatProps> = ({
  messages,
  profile,
  isGuest,
  onlineCount,
  viewerIsAdminDev,
  onSendMessage,
  onDeleteMessage,
  onOpenAuthGate,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const canSend = Boolean(profile && profile.displayName.trim().length >= 3 && !isGuest);
  const selfUid = profile?.uid ?? null;

  useEffect(() => {
    if (collapsed) return;
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, collapsed]);

  const handleSubmit = useCallback(async () => {
    if (!canSend || sending) return;
    const trimmed = draft.trim();
    if (!trimmed) return;

    const nowMs = Date.now();
    const cooldown = checkGlobalChatCooldown(lastSentAtRef.current, nowMs, GLOBAL_CHAT_COOLDOWN_MS);
    if (!cooldown.allowed) {
      setErrorMsg(`Wait ${(cooldown.remainingMs / 1000).toFixed(1)}s before sending another message.`);
      return;
    }

    setSending(true);
    setErrorMsg(null);
    try {
      await onSendMessage(trimmed);
      lastSentAtRef.current = Date.now();
      setDraft('');
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }, [canSend, sending, draft, onSendMessage]);

  const handleDelete = useCallback(
    async (messageId: string) => {
      if (deletingId) return;
      setDeletingId(messageId);
      try {
        await onDeleteMessage(messageId);
      } catch {
        // Ignore deletion race errors
      } finally {
        setDeletingId(null);
      }
    },
    [deletingId, onDeleteMessage]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setDraft('');
      setErrorMsg(null);
      inputRef.current?.blur();
    }
  };

  return (
    <section
      data-testid="global-menu-chat"
      className="border border-[rgba(188,198,194,0.18)] bg-[#0d1216]/90 p-3.5"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(188,198,194,0.14)] pb-2">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#dfd9c3]/80" />
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.14em] text-[#dfd9c3] uppercase">
              <span>SURVIVOR FREQUENCY · GLOBAL CHAT</span>
              <span className="border border-[#4c7c66]/65 bg-[#4c7c66]/16 px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.1em] text-[#b4d1c2]">
                LIVE · {Math.max(onlineCount, profile ? 1 : 0)} ONLINE
              </span>
            </div>
            <div className="text-[11px] text-[#8b9694]">
              {canSend && profile ? (
                <span>
                  Broadcasting as{' '}
                  <span className="font-mono font-semibold text-[#b4d1c2]">{profile.displayName}</span>
                </span>
              ) : (
                <span>Open survivor radio channel · Sign in with an account to transmit</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand Global Chat' : 'Collapse Global Chat'}
          className="horror-btn-secondary inline-flex cursor-pointer items-center gap-1 px-2 py-1 font-mono text-[10px] font-semibold uppercase"
        >
          {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{collapsed ? `SHOW (${messages.length})` : 'HIDE'}</span>
        </button>
      </div>

      {!collapsed && (
        <>
          {/* Message Feed */}
          <div
            ref={listRef}
            data-testid="global-chat-feed"
            className="custom-scroll mt-2.5 h-44 space-y-1.5 overflow-y-auto border border-[rgba(188,198,194,0.14)] bg-[#080b0e] p-2.5"
          >
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center font-mono text-[11px] text-[#8b9694]">
                Static on the channel. Be the first survivor to transmit.
              </div>
            ) : (
              messages.map((msg) => {
                const msgIsAdmin = isAdminDeveloper(msg.displayName);
                const msgIsTester = !msgIsAdmin && isTesterPlayer(msg.displayName);
                const isSelf = Boolean(selfUid && msg.uid === selfUid);
                const canDelete = Boolean(viewerIsAdminDev || isSelf);
                return (
                  <div
                    key={msg.id}
                    data-testid="global-chat-message"
                    className={`group flex items-start justify-between gap-2 border-l-2 px-2 py-1 font-mono text-[11px] leading-snug ${
                      msgIsAdmin
                        ? 'border-[#d4aa5a] bg-[#d4aa5a]/8'
                        : msgIsTester
                          ? 'border-[#a995c4] bg-[#a995c4]/8'
                          : isSelf
                            ? 'border-[#4c7c66] bg-[#4c7c66]/10'
                            : 'border-[rgba(188,198,194,0.28)] bg-[#0e1316]/75'
                    }`}
                  >
                    <div className="min-w-0 flex-1 break-words">
                      <span className="mr-1.5 text-[9px] text-[#8b9694]">
                        [{formatGlobalChatTime(msg.createdAtMs)}]
                      </span>
                      {msgIsAdmin && (
                        <span className="mr-1 inline-flex align-middle">
                          <AdminDevBadge size="xs" />
                        </span>
                      )}
                      {msgIsTester && (
                        <span className="mr-1 inline-flex align-middle">
                          <TesterBadge size="xs" />
                        </span>
                      )}
                      <span
                        data-testid="global-chat-sender"
                        className={`font-semibold ${
                          msgIsAdmin
                            ? 'text-[#dfd9c3]'
                            : msgIsTester
                              ? 'text-[#d6c8e8]'
                              : isSelf
                                ? 'text-[#96c4ad]'
                                : 'text-[#e4e1d6]'
                        }`}
                      >
                        {msg.displayName}
                      </span>
                      {((msg.equippedTitles && msg.equippedTitles.length > 0) || msg.equippedTitle) && (
                        <span className="ml-1 inline-flex align-middle">
                          <PlayerTitleBadges
                            titleIds={msg.equippedTitles}
                            legacyTitleId={msg.equippedTitle}
                            size="xs"
                            dotClassName="text-[9px] text-[#8b9694]"
                          />
                        </span>
                      )}
                      <span className="mx-1 text-[#8b9694]">:</span>
                      <span data-testid="global-chat-text" className="text-[#e4e1d6]/90">
                        {msg.text}
                      </span>
                    </div>

                    {canDelete && (
                      <button
                        type="button"
                        disabled={deletingId === msg.id}
                        onClick={() => void handleDelete(msg.id)}
                        title={viewerIsAdminDev && !isSelf ? 'Admin delete message' : 'Delete your message'}
                        aria-label="Delete message"
                        className="shrink-0 cursor-pointer p-0.5 text-[#8b9694]/50 opacity-0 transition group-hover:opacity-100 hover:text-[#c95656] focus:opacity-100 disabled:opacity-30"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Composer Bar */}
          {canSend && profile ? (
            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  ref={inputRef}
                  data-testid="global-chat-input"
                  type="text"
                  value={draft}
                  maxLength={MAX_GLOBAL_CHAT_LENGTH}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={`Message global chat as ${profile.displayName}...`}
                  aria-label="Global Menu Chat Message"
                  className="min-h-[40px] min-w-0 flex-1 border border-[rgba(188,198,194,0.22)] bg-[#080b0e] px-2.5 py-1.5 font-mono text-xs text-[#e4e1d6] placeholder-[#8b9694]/50 outline-none focus:border-[#dfd9c3]/65"
                />
                <button
                  type="button"
                  data-testid="global-chat-send"
                  disabled={sending || !draft.trim()}
                  onClick={() => void handleSubmit()}
                  aria-label="Send Global Chat Message"
                  className="horror-btn-primary flex min-h-[40px] cursor-pointer items-center gap-1.5 px-3.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.08em] uppercase disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sending ? '...' : 'SEND'}</span>
                </button>
              </div>
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="text-[#c95656]">{errorMsg ?? ''}</span>
                <span className="text-[#8b9694]">
                  {draft.length}/{MAX_GLOBAL_CHAT_LENGTH} · ENTER TO SEND
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border border-[rgba(188,198,194,0.16)] bg-[#080b0e] px-3 py-2">
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#e4e1d6]/70">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#c95656]" />
                <span>Sign in with a Survivor Account to broadcast under your callsign.</span>
              </div>
              <button
                type="button"
                data-testid="global-chat-signin"
                onClick={onOpenAuthGate}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#5f967c] bg-[#365b4a] px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-[#f2efe4] uppercase transition hover:bg-[#43705b]"
              >
                <UserRound className="h-3 w-3" />
                <span>SIGN IN TO CHAT</span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
