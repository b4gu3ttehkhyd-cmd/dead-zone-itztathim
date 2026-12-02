import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestorePermissionDeniedError,
  isFirestoreQuotaCooldownActive,
  isFirestoreQuotaError,
  isFirestoreTransientError,
  markFirestoreQuotaExceeded,
  OperationType,
} from '../firebase';
import type { PlayerProfileData } from './config';
import {
  createGlobalChatMessageId,
  MAX_GLOBAL_CHAT_HISTORY,
  mergeGlobalChatMessages,
  normalizeGlobalChatMessage,
  resolveGlobalChatSender,
  sanitizeGlobalChatId,
  sanitizeGlobalChatText,
  type GlobalChatMessage,
} from './globalChatUtils';
import {
  canUseLocalExpressBackend,
  getServerSessionToken,
  isCustomSessionActive,
  withTimeout,
} from './profileService';
import {
  createGlobalChatViaFirestoreRest,
  deleteGlobalChatViaFirestoreRest,
  fetchGlobalChatViaFirestoreRest,
} from './firestoreRestFallback';

async function buildAuthHeaders(includeJson = false): Promise<Headers> {
  const headers = new Headers();
  if (includeJson) headers.set('Content-Type', 'application/json');
  const token = getServerSessionToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (auth.currentUser) {
    try {
      const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2000, null);
      if (fbToken) headers.set('Authorization', `Bearer ${fbToken}`);
    } catch {
      // ignore token fetch failure
    }
  }
  return headers;
}

let globalChatFirestoreForbidden = false;

/**
 * Subscribe to Global Menu Chat messages in real time via Firestore + Express SSE.
 * Both channels deduplicate cleanly by message id so messages appear instantly and persist.
 */
export function subscribeGlobalChat(
  onData: (messages: GlobalChatMessage[]) => void,
  onError?: (err: Error) => void,
  preferNonFirestore = false
): Unsubscribe {
  let firestoreMessages: GlobalChatMessage[] = [];
  let expressMessages: GlobalChatMessage[] = [];
  let disposed = false;

  const emitCombined = () => {
    if (disposed) return;
    onData(mergeGlobalChatMessages([expressMessages, firestoreMessages], MAX_GLOBAL_CHAT_HISTORY));
  };

  let unsubFirestore: Unsubscribe | null = null;
  let firestoreRestTimer: number | null = null;

  const startFirestoreRestChatPolling = () => {
    if (
      firestoreRestTimer !== null ||
      disposed ||
      !auth.currentUser ||
      globalChatFirestoreForbidden ||
      canUseLocalExpressBackend()
    ) {
      return;
    }
    const pollRestChat = async () => {
      if (disposed || !auth.currentUser || globalChatFirestoreForbidden) return;
      try {
        const idToken = await withTimeout(auth.currentUser.getIdToken(), 2500, null);
        if (!idToken || disposed) return;
        const { rows, forbidden } = await fetchGlobalChatViaFirestoreRest(idToken, MAX_GLOBAL_CHAT_HISTORY);
        if (forbidden) {
          globalChatFirestoreForbidden = true;
          if (firestoreRestTimer !== null) {
            window.clearInterval(firestoreRestTimer);
            firestoreRestTimer = null;
          }
          return;
        }
        if (!rows || disposed) return;
        const next: GlobalChatMessage[] = [];
        for (const item of rows) {
          const norm = normalizeGlobalChatMessage(item);
          if (norm) next.push(norm);
        }
        firestoreMessages = next;
        emitCombined();
      } catch {
        // Ignore transient REST errors
      }
    };
    void pollRestChat();
    firestoreRestTimer = window.setInterval(() => {
      void pollRestChat();
    }, 8000);
  };

  if (!preferNonFirestore && auth.currentUser && !isCustomSessionActive() && !globalChatFirestoreForbidden) {
    if (isFirestoreQuotaCooldownActive()) {
      startFirestoreRestChatPolling();
    } else {
      const minTs = Timestamp.fromMillis(Date.UTC(2020, 0, 1));
      const q = query(
        collection(db, 'globalChat'),
        where('createdAt', '>=', minTs),
        orderBy('createdAt', 'desc'),
        limit(MAX_GLOBAL_CHAT_HISTORY)
      );
      unsubFirestore = onSnapshot(
        q,
        (snapshot) => {
          const next: GlobalChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            const tsMs = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
            const norm = normalizeGlobalChatMessage({
              ...d,
              id: docSnap.id,
              createdAtMs: tsMs,
            });
            if (norm) next.push(norm);
          });
          firestoreMessages = next;
          emitCombined();
        },
        (err) => {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExceeded();
            startFirestoreRestChatPolling();
            return;
          }
          if (isFirestorePermissionDeniedError(err)) {
            globalChatFirestoreForbidden = true;
            if (canUseLocalExpressBackend()) return;
          }
          if (isFirestoreTransientError(err)) {
            startFirestoreRestChatPolling();
            return;
          }
          try {
            handleFirestoreError(err, OperationType.LIST, 'globalChat');
          } catch (wrapped) {
            onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      );
    }
  }

  let sseAbort: AbortController | null = null;
  let sseReconnectTimer: number | null = null;
  let pollTimer: number | null = null;
  let sseConnected = false;

  const applyExpressPayload = (payload: { messages?: unknown[] }) => {
    if (disposed) return;
    const next: GlobalChatMessage[] = [];
    if (Array.isArray(payload.messages)) {
      for (const item of payload.messages) {
        const norm = normalizeGlobalChatMessage(item);
        if (norm) next.push(norm);
      }
    }
    expressMessages = next;
    emitCombined();
  };

  if (canUseLocalExpressBackend()) {
    const pollExpress = async () => {
      try {
        const resp = await fetch('/api/global-chat', { credentials: 'same-origin' });
        if (!resp.ok) return;
        const json = (await resp.json()) as { messages?: unknown[] };
        applyExpressPayload(json);
      } catch {
        // Ignore if Express API is unavailable (e.g. standalone HTML build)
      }
    };

    const connectSse = async () => {
      if (disposed) return;
      sseAbort?.abort();
      const controller = new AbortController();
      sseAbort = controller;
      try {
        const headers = await buildAuthHeaders(false);
        if (disposed || controller.signal.aborted) return;
        const resp = await fetch('/api/global-chat/stream', {
          headers,
          signal: controller.signal,
          credentials: 'same-origin',
        });
        if (!resp.ok || !resp.body) {
          throw new Error(`Global chat SSE unavailable (${resp.status})`);
        }
        sseConnected = true;
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!disposed && !controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let boundary = buffer.indexOf('\n\n');
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            for (const line of frame.split('\n')) {
              if (line.startsWith('data:')) {
                const jsonStr = line.slice(5).trim();
                if (jsonStr) {
                  try {
                    const parsed = JSON.parse(jsonStr) as { messages?: unknown[] };
                    applyExpressPayload(parsed);
                  } catch {
                    // ignore malformed SSE chunk
                  }
                }
              }
            }
            boundary = buffer.indexOf('\n\n');
          }
        }
      } catch {
        // Polling fallback keeps chat fresh until SSE reconnects
      } finally {
        sseConnected = false;
        if (!disposed && sseAbort === controller) {
          sseReconnectTimer = window.setTimeout(() => {
            if (!disposed) void connectSse();
          }, 2500);
        }
      }
    };

    void pollExpress();
    void connectSse();
    pollTimer = window.setInterval(() => {
      if (!sseConnected) {
        void pollExpress();
      }
    }, 3500);
  } else if (!unsubFirestore) {
    emitCombined();
  }

  return () => {
    disposed = true;
    unsubFirestore?.();
    if (firestoreRestTimer !== null) window.clearInterval(firestoreRestTimer);
    sseAbort?.abort();
    if (sseReconnectTimer !== null) window.clearTimeout(sseReconnectTimer);
    if (pollTimer !== null) window.clearInterval(pollTimer);
  };
}

/**
 * Send a Global Menu Chat message strictly using the signed-in player's account displayName.
 */
export async function sendGlobalChatMessage(
  profile: PlayerProfileData,
  rawText: string
): Promise<GlobalChatMessage> {
  const sender = resolveGlobalChatSender(profile);
  if (!sender) {
    throw new Error('Sign in with an Operator Account to chat.');
  }
  const text = sanitizeGlobalChatText(rawText);
  if (!text) {
    throw new Error('Message cannot be empty.');
  }

  const id = createGlobalChatMessageId();
  const createdAtMs = Date.now();
  const message: GlobalChatMessage = {
    id,
    uid: sender.uid,
    displayName: sender.displayName,
    equippedTitle: sender.equippedTitle,
    equippedTitles: sender.equippedTitles,
    text,
    createdAtMs,
  };

  let expressOk = false;
  let expressError: string | null = null;
  if (canUseLocalExpressBackend()) {
    try {
      const headers = await buildAuthHeaders(true);
      const resp = await fetch('/api/global-chat', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          id: message.id,
          uid: message.uid,
          displayName: message.displayName,
          equippedTitle: message.equippedTitle,
          equippedTitles: message.equippedTitles,
          text: message.text,
        }),
      });
      if (resp.ok) {
        expressOk = true;
      } else {
        const body = (await resp.json().catch(() => null)) as { error?: string } | null;
        expressError = body?.error || `Chat server error (${resp.status})`;
      }
    } catch (err) {
      expressError = err instanceof Error ? err.message : 'Unable to reach chat server.';
    }
  }

  let firestoreOk = false;
  let firestoreError: Error | null = null;
  if (
    auth.currentUser &&
    auth.currentUser.uid === sender.uid &&
    !isCustomSessionActive() &&
    !globalChatFirestoreForbidden
  ) {
    if (isFirestoreQuotaCooldownActive()) {
      if (!expressOk) {
        try {
          const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2500, null);
          if (fbToken) {
            firestoreOk = await createGlobalChatViaFirestoreRest(fbToken, {
              id: message.id,
              uid: message.uid,
              displayName: message.displayName,
              equippedTitle: message.equippedTitle ?? null,
              equippedTitles: message.equippedTitles ?? [],
              text: message.text,
            });
          }
        } catch {
          // Ignore transient REST error
        }
      }
    } else {
      try {
        await setDoc(doc(db, 'globalChat', message.id), {
          id: message.id,
          uid: message.uid,
          displayName: message.displayName,
          equippedTitle: message.equippedTitle ?? null,
          equippedTitles: message.equippedTitles ?? [],
          text: message.text,
          createdAt: serverTimestamp(),
        });
        firestoreOk = true;
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExceeded();
          if (!expressOk) {
            try {
              const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2500, null);
              if (fbToken) {
                firestoreOk = await createGlobalChatViaFirestoreRest(fbToken, {
                  id: message.id,
                  uid: message.uid,
                  displayName: message.displayName,
                  equippedTitle: message.equippedTitle ?? null,
                  equippedTitles: message.equippedTitles ?? [],
                  text: message.text,
                });
              }
            } catch {
              // Ignore transient REST error
            }
          }
        } else if (isFirestorePermissionDeniedError(err)) {
          globalChatFirestoreForbidden = true;
          if (!expressOk) {
            try {
              handleFirestoreError(err, OperationType.CREATE, `globalChat/${message.id}`);
            } catch (wrapped) {
              firestoreError = wrapped instanceof Error ? wrapped : new Error(String(wrapped));
            }
          }
        } else if (!expressOk || !isFirestoreTransientError(err)) {
          try {
            handleFirestoreError(err, OperationType.CREATE, `globalChat/${message.id}`);
          } catch (wrapped) {
            firestoreError = wrapped instanceof Error ? wrapped : new Error(String(wrapped));
          }
        }
      }
    }
  }

  if (!expressOk && !firestoreOk) {
    throw new Error(expressError || firestoreError?.message || 'Failed to send global chat message.');
  }

  return message;
}

/**
 * Delete a Global Menu Chat message (author or verified admin).
 */
export async function deleteGlobalChatMessage(messageId: string, actorUid: string): Promise<void> {
  const cleanId = sanitizeGlobalChatId(messageId);
  const cleanUid = sanitizeGlobalChatId(actorUid);
  if (!cleanId) return;

  if (canUseLocalExpressBackend()) {
    try {
      const headers = await buildAuthHeaders(false);
      await fetch(`/api/global-chat/${encodeURIComponent(cleanId)}?uid=${encodeURIComponent(cleanUid)}`, {
        method: 'DELETE',
        headers,
        credentials: 'same-origin',
      });
    } catch {
      // Ignore if Express backend isn't mounted
    }
  }

  if (auth.currentUser && !isCustomSessionActive() && !globalChatFirestoreForbidden) {
    if (isFirestoreQuotaCooldownActive()) {
      if (!canUseLocalExpressBackend()) {
        try {
          const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2000, null);
          if (fbToken) {
            await deleteGlobalChatViaFirestoreRest(fbToken, cleanId);
          }
        } catch {
          // Ignore transient REST error
        }
      }
      return;
    }
    try {
      await deleteDoc(doc(db, 'globalChat', cleanId));
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        markFirestoreQuotaExceeded();
        if (!canUseLocalExpressBackend()) {
          try {
            const fbToken = await withTimeout(auth.currentUser.getIdToken(), 2000, null);
            if (fbToken) {
              await deleteGlobalChatViaFirestoreRest(fbToken, cleanId);
            }
          } catch {
            // Ignore transient REST error
          }
        }
        return;
      }
      if (isFirestorePermissionDeniedError(err)) {
        globalChatFirestoreForbidden = true;
        if (canUseLocalExpressBackend()) return;
      }
      if (isFirestoreTransientError(err)) {
        return;
      }
      try {
        handleFirestoreError(err, OperationType.DELETE, `globalChat/${cleanId}`);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  }
}
