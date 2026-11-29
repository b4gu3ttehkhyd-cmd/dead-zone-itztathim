import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { isAdminDeveloper, isTesterPlayer } from '../game/config';
import type { DeadZoneEngine } from '../game/engine';
import type { CoopChatMessage } from '../game/multiplayerTypes';
import { MAX_COOP_CHAT_LENGTH, shouldOpenChatOnKey } from '../game/coopChatUtils';

interface CoopChatProps {
  messages: CoopChatMessage[];
  roomCode: string | null;
  selfId: string | null;
  engine: DeadZoneEngine | null;
  variant: 'hud-pc' | 'hud-mobile' | 'lobby';
  disabled?: boolean;
  /** Controlled open state for Mobile HUD drawer */
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export const CoopChat: React.FC<CoopChatProps> = ({
  messages,
  roomCode,
  selfId,
  engine,
  variant,
  disabled = false,
  mobileOpen = false,
  onMobileClose,
}) => {
  const [isTyping, setIsTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const [recentActive, setRecentActive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const prevCountRef = useRef<number>(messages.length);

  // Auto-scroll to newest message & brighten feed briefly when messages arrive
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
    if (messages.length > prevCountRef.current) {
      setRecentActive(true);
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = window.setTimeout(() => setRecentActive(false), 7500);
    }
    prevCountRef.current = messages.length;
  }, [messages.length, isTyping, mobileOpen]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
      engine?.setChatTyping(false);
    };
  }, [engine]);

  const openChatTyping = useCallback(() => {
    if (disabled || !roomCode) return;
    setIsTyping(true);
    setRecentActive(true);
    engine?.setChatTyping(true);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [disabled, roomCode, engine]);

  const closeChatTyping = useCallback(
    (relockPointer = false) => {
      setIsTyping(false);
      engine?.setChatTyping(false);
      inputRef.current?.blur();
      if (relockPointer && variant === 'hud-pc') {
        window.requestAnimationFrame(() => {
          engine?.requestPointerLock();
        });
      }
      if (variant === 'hud-mobile') {
        onMobileClose?.();
      }
    },
    [engine, variant, onMobileClose]
  );

  const handleSend = useCallback(() => {
    const trimmed = draft.trim();
    if (trimmed && engine) {
      engine.sendCoopChat(trimmed);
    }
    setDraft('');
    if (variant === 'hud-pc') {
      closeChatTyping(true);
    } else if (variant === 'hud-mobile') {
      inputRef.current?.focus();
    }
  }, [draft, engine, variant, closeChatTyping]);

  // Global Roblox-style `/` shortcut to start typing immediately!
  useEffect(() => {
    if (variant === 'hud-mobile') return;
    if (!roomCode || disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !shouldOpenChatOnKey({
          key: e.key,
          code: e.code,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          repeat: e.repeat,
          target: target
            ? { tagName: target.tagName, isContentEditable: target.isContentEditable }
            : null,
        })
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      openChatTyping();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [variant, roomCode, disabled, openChatTyping]);

  // Focus mobile input when mobile drawer opens
  useEffect(() => {
    if (variant !== 'hud-mobile') return;
    if (mobileOpen) {
      engine?.setChatTyping(true);
      window.requestAnimationFrame(() => {
        if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
      });
    } else {
      engine?.setChatTyping(false);
    }
  }, [variant, mobileOpen, engine]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setDraft('');
      closeChatTyping(variant === 'hud-pc');
    }
  };

  const renderMessageRow = (m: CoopChatMessage) => {
    if (m.isSystem) {
      return (
        <div key={m.id} className="font-mono text-[10px] leading-snug text-[#fdeaea]/55 italic">
          <span className="mr-1 font-bold text-[#e62e2e]">[SQUAD]</span>
          <span>{m.text}</span>
        </div>
      );
    }
    const isAdmin = isAdminDeveloper(m.senderName);
    const isTester = !isAdmin && isTesterPlayer(m.senderName);
    const isSelf = Boolean(selfId && m.senderId === selfId);
    const badgeHex = `#${(m.badgeColor ?? 0x38bdf8).toString(16).padStart(6, '0')}`;

    return (
      <div key={m.id} className="break-words font-mono text-[11px] leading-snug text-[#fdeaea]">
        <span
          className="mr-1 inline-block h-1.5 w-1.5 align-middle border border-white/40"
          style={{ backgroundColor: badgeHex }}
        />
        {isAdmin && (
          <span className="mr-1 border border-amber-400/70 bg-amber-400/15 px-1 py-0.2 text-[8px] font-bold tracking-wider text-amber-300">
            ADMIN
          </span>
        )}
        {isTester && (
          <span className="mr-1 border border-purple-400/70 bg-purple-400/15 px-1 py-0.2 text-[8px] font-bold tracking-wider text-purple-200">
            TESTER
          </span>
        )}
        {m.isHost && !isAdmin && (
          <span className="mr-1 border border-[#e62e2e]/70 bg-[#e62e2e]/15 px-1 py-0.2 text-[8px] font-bold tracking-wider text-[#e62e2e]">
            HOST
          </span>
        )}
        <span
          className={`font-bold ${
            isAdmin
              ? 'text-amber-300'
              : isTester
                ? 'text-purple-200'
                : isSelf
                  ? 'text-[#a5d6a7]'
                  : 'text-[#fdeaea]'
          }`}
        >
          {m.senderName}
        </span>
        <span className="mx-1 text-[#fdeaea]/45">:</span>
        <span className="text-[#fdeaea]/92">{m.text}</span>
      </div>
    );
  };

  if (!roomCode) return null;

  // 1. CO-OP LOBBY EMBEDDED CHAT
  if (variant === 'lobby') {
    return (
      <div
        className="border border-[rgba(230,46,46,0.34)] bg-[#140808] p-2.5"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[rgba(230,46,46,0.22)] pb-1.5">
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#e62e2e] uppercase">
            <MessageSquare className="h-3 w-3" />
            <span>SQUAD CHAT</span>
          </span>
          <span className="font-mono text-[9px] text-[#fdeaea]/45">PRESS / TO CHAT</span>
        </div>

        <div
          ref={listRef}
          className="custom-scroll mt-1.5 h-28 space-y-1 overflow-y-auto pr-1"
        >
          {messages.length === 0 ? (
            <div className="pt-2 font-mono text-[10px] text-[#fdeaea]/40">
              No messages yet. Press / or type below to coordinate with your squad.
            </div>
          ) : (
            messages.map(renderMessageRow)
          )}
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            maxLength={MAX_COOP_CHAT_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={() => setIsTyping(true)}
            onBlur={() => setIsTyping(false)}
            onKeyDown={handleInputKeyDown}
            placeholder="Type message to squad..."
            aria-label="Co-op Squad Chat Message"
            className="min-h-[42px] min-w-0 flex-1 border border-[rgba(230,46,46,0.35)] bg-[#1b0a0a] px-2.5 py-1.5 font-mono text-base text-[#fdeaea] placeholder-[#fdeaea]/35 outline-none focus:border-[#e62e2e] sm:min-h-0 sm:text-xs"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!draft.trim()}
            aria-label="Send Squad Chat"
            className="flex min-h-[42px] cursor-pointer items-center gap-1 border border-[#e62e2e] bg-[#e62e2e] px-3 py-1.5 font-mono text-[10px] font-bold text-[#140808] uppercase transition hover:bg-[#ff4242] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0"
          >
            <Send className="h-3.5 w-3.5" />
            <span>SEND</span>
          </button>
        </div>
      </div>
    );
  }

  // 2. MOBILE IN-GAME CHAT DRAWER + TRANSIENT PREVIEW
  if (variant === 'hud-mobile') {
    const latestMsg = messages.length > 0 ? messages[messages.length - 1] : null;
    if (!mobileOpen) {
      if (!recentActive || !latestMsg) return null;
      return (
        <div
          className="pointer-events-none fixed left-1/2 z-30 w-[min(92vw,340px)] -translate-x-1/2 border border-[rgba(230,46,46,0.5)] bg-[#140808]/88 px-2.5 py-1.5 shadow-lg"
          style={{ top: 'calc(3.25rem + env(safe-area-inset-top))' }}
        >
          {renderMessageRow(latestMsg)}
        </div>
      );
    }

    return (
      <div
        data-keep-mobile="true"
        className="pointer-events-auto fixed left-1/2 z-50 flex max-h-[calc(100dvh-5rem)] w-[min(94vw,420px)] -translate-x-1/2 flex-col border-2 border-[#e62e2e] bg-[#140808]/96 p-2.5 shadow-[0_0_28px_rgba(230,46,46,0.3)]"
        style={{ top: 'calc(3rem + env(safe-area-inset-top))' }}
        onTouchStart={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[rgba(230,46,46,0.28)] pb-1.5">
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#e62e2e] uppercase">
            <MessageSquare className="h-3.5 w-3.5" />
            <span>SQUAD CHAT • {roomCode}</span>
          </span>
          <button
            type="button"
            onClick={() => closeChatTyping(false)}
            aria-label="Close Squad Chat"
            className="flex h-10 w-10 items-center justify-center border border-[rgba(230,46,46,0.45)] bg-[#1b0a0a] text-[#fdeaea] active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          ref={listRef}
          className="custom-scroll mt-1.5 h-32 max-h-[28dvh] space-y-1 overflow-y-auto pr-1"
        >
          {messages.length === 0 ? (
            <div className="pt-2 font-mono text-[10px] text-[#fdeaea]/45">
              No squad messages yet. Say hi to your team!
            </div>
          ) : (
            messages.map(renderMessageRow)
          )}
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            maxLength={MAX_COOP_CHAT_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Message squad..."
            aria-label="Co-op Squad Chat Message"
            className="min-h-[44px] min-w-0 flex-1 border border-[rgba(230,46,46,0.45)] bg-[#1b0a0a] px-3 py-2 font-mono text-base text-[#fdeaea] placeholder-[#fdeaea]/40 outline-none focus:border-[#e62e2e] sm:text-xs"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!draft.trim()}
            aria-label="Send Squad Chat"
            className="flex h-11 items-center gap-1 border border-[#e62e2e] bg-[#e62e2e] px-3.5 font-mono text-[11px] font-bold text-[#140808] uppercase active:scale-95 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span>SEND</span>
          </button>
        </div>
      </div>
    );
  }

  // 3. PC IN-GAME ROBLOX-STYLE CHAT (Press `/` to start typing immediately!)
  const visibleMessages = isTyping ? messages : messages.slice(-6);

  return (
    <div
      className={`pointer-events-auto w-full border transition-all duration-150 ${
        isTyping
          ? 'border-[#e62e2e] bg-[#140808]/95 shadow-[0_0_24px_rgba(230,46,46,0.28)]'
          : recentActive || messages.length > 0
            ? 'border-[rgba(230,46,46,0.38)] bg-[#140808]/78 hover:border-[rgba(230,46,46,0.65)] hover:bg-[#140808]/90'
            : 'border-[rgba(230,46,46,0.28)] bg-[#140808]/68 hover:border-[rgba(230,46,46,0.55)] hover:bg-[#140808]/88'
      }`}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[rgba(230,46,46,0.24)] bg-[#1b0a0a]/85 px-2.5 py-1">
        <span className="flex items-center gap-1.5 font-mono text-[9px] font-bold tracking-[0.14em] text-[#e62e2e] uppercase">
          <MessageSquare className="h-3 w-3" />
          <span>SQUAD CHAT</span>
        </span>
        <span className="font-mono text-[8px] font-bold text-[#fdeaea]/55">
          {isTyping ? 'ENTER SEND · ESC CANCEL' : 'PRESS / TO TYPE'}
        </span>
      </div>

      {/* Messages Feed */}
      {(visibleMessages.length > 0 || isTyping) && (
        <div
          ref={listRef}
          className={`custom-scroll space-y-1 overflow-y-auto px-2.5 py-1.5 ${
            isTyping ? 'max-h-36' : 'max-h-28'
          }`}
        >
          {visibleMessages.length === 0 ? (
            <div className="font-mono text-[10px] text-[#fdeaea]/40">
              Type a message to your SWAT squad...
            </div>
          ) : (
            visibleMessages.map(renderMessageRow)
          )}
        </div>
      )}

      {/* Roblox-style Input Bar */}
      {isTyping ? (
        <div className="flex items-center gap-1 border-t border-[rgba(230,46,46,0.35)] bg-[#1b0a0a] p-1">
          <span className="pl-1.5 font-mono text-xs font-bold text-[#e62e2e]">&gt;</span>
          <input
            ref={inputRef}
            type="text"
            value={draft}
            maxLength={MAX_COOP_CHAT_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleInputKeyDown}
            onBlur={() => {
              // Give click on SEND button a moment before blurring closes input
              window.setTimeout(() => {
                if (document.activeElement !== inputRef.current) {
                  setIsTyping(false);
                  engine?.setChatTyping(false);
                }
              }, 120);
            }}
            placeholder="Message squad..."
            aria-label="Co-op Squad Chat Message"
            className="min-w-0 flex-1 bg-transparent px-1 py-1 font-mono text-[11px] text-[#fdeaea] placeholder-[#fdeaea]/35 outline-none"
          />
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={handleSend}
            aria-label="Send Squad Chat"
            className="flex cursor-pointer items-center justify-center border border-[#e62e2e] bg-[#e62e2e] px-2 py-1 font-mono text-[9px] font-bold text-[#140808] uppercase transition hover:bg-[#ff4242]"
          >
            SEND
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={openChatTyping}
          className="flex w-full cursor-pointer items-center justify-between border-t border-[rgba(230,46,46,0.2)] px-2.5 py-1 text-left font-mono text-[10px] text-[#fdeaea]/55 transition hover:bg-[#1b0a0a]/80 hover:text-[#fdeaea]"
        >
          <span>Click here or press / to chat</span>
          <kbd className="border border-[rgba(230,46,46,0.45)] bg-[#1b0a0a] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#fdeaea]">
            /
          </kbd>
        </button>
      )}
    </div>
  );
};
