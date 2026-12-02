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

  // Keep feed pinned to the newest message when new chat lines arrive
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
      className="border border-[rgba(230,46,46,0.34)] bg-[#1b0a0a]/85 p-3.5"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(230,46,46,0.22)] pb-2">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#e62e2e]" />
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-[0.14em] text-[#e62e2e] uppercase">
              <span>GLOBAL MENU CHAT</span>
              <span className="border border-[#66bb6a]/55 bg-[#66bb6a]/15 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.1em] text-[#a5d6a7]">
                LIVE · {Math.max(onlineCount, profile ? 1 : 0)} ONLINE
              </span>
            </div>
            <div className="text-[11px] text-[#fdeaea]/55">
              {canSend && profile ? (
                <span>
                  Chatting with all operators as{' '}
                  <span className="font-mono font-bold text-[#a5d6a7]">{profile.displayName}</span>
                </span>
              ) : (
                <span>Live global radio across the main menu · Sign in with an account to send</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand Global Chat' : 'Collapse Global Chat'}
          className="inline-flex cursor-pointer items-center gap-1 border border-[rgba(230,46,46,0.35)] bg-[#140808] px-2 py-1 font-mono text-[10px] font-bold text-[#fdeaea]/75 uppercase transition hover:border-[#e62e2e] hover:text-[#fdeaea]"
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
            className="custom-scroll mt-2.5 h-44 space-y-1.5 overflow-y-auto border border-[rgba(230,46,46,0.24)] bg-[#140808] p-2.5"
          >
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center font-mono text-[11px] text-[#fdeaea]/45">
                No global transmissions yet. Be the first operator to say hello.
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
                        ? 'border-amber-400 bg-amber-500/8'
                        : msgIsTester
                          ? 'border-purple-400 bg-purple-500/8'
                          : isSelf
                            ? 'border-[#66bb6a] bg-[#66bb6a]/8'
                            : 'border-[rgba(230,46,46,0.35)] bg-[#1b0a0a]/55'
                    }`}
                  >
                    <div className="min-w-0 flex-1 break-words">
                      <span className="mr-1.5 text-[9px] text-[#fdeaea]/40">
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
                        className={`font-bold ${
                          msgIsAdmin
                            ? 'text-amber-300'
                            : msgIsTester
                              ? 'text-purple-200'
                              : isSelf
                                ? 'text-[#a5d6a7]'
                                : 'text-[#fdeaea]'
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
                            dotClassName="text-[9px] text-[#fdeaea]/35"
                          />
                        </span>
                      )}
                      <span className="mx-1 text-[#fdeaea]/45">:</span>
                      <span data-testid="global-chat-text" className="text-[#fdeaea]/92">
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
                        className="shrink-0 cursor-pointer p-0.5 text-[#fdeaea]/30 opacity-0 transition group-hover:opacity-100 hover:text-[#e62e2e] focus:opacity-100 disabled:opacity-30"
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
                  className="min-h-[40px] min-w-0 flex-1 border border-[rgba(230,46,46,0.38)] bg-[#140808] px-2.5 py-1.5 font-mono text-xs text-[#fdeaea] placeholder-[#fdeaea]/38 outline-none focus:border-[#e62e2e]"
                />
                <button
                  type="button"
                  data-testid="global-chat-send"
                  disabled={sending || !draft.trim()}
                  onClick={() => void handleSubmit()}
                  aria-label="Send Global Chat Message"
                  className="flex min-h-[40px] cursor-pointer items-center gap-1.5 border border-[#e62e2e] bg-[#e62e2e] px-3.5 py-1.5 font-mono text-[11px] font-bold tracking-[0.08em] text-[#140808] uppercase transition hover:bg-[#ff4242] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sending ? '...' : 'SEND'}</span>
                </button>
              </div>
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="text-[#e62e2e]">{errorMsg ?? ''}</span>
                <span className="text-[#fdeaea]/40">
                  {draft.length}/{MAX_GLOBAL_CHAT_LENGTH} · ENTER TO SEND
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border border-[rgba(230,46,46,0.3)] bg-[#140808] px-3 py-2">
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#fdeaea]/70">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#e62e2e]" />
                <span>Sign in with an Operator Account to chat under your account name.</span>
              </div>
              <button
                type="button"
                data-testid="global-chat-signin"
                onClick={onOpenAuthGate}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#66bb6a] bg-[#66bb6a] px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] text-[#140808] uppercase transition hover:bg-[#7cc980]"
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
