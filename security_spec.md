# Dead Zone 3D — Firestore Security Specification

## 1. Data Invariants
1. **Strict Profile Privacy**: `/profiles/{userId}` may only be read (`get`) or written (`create`, `update`) by the authenticated owner whose `request.auth.uid == userId`. Listing `/profiles` is strictly forbidden.
2. **Owner-Bound Leaderboard Writes**: `/leaderboard/{userId}` may be read by authenticated players (`list` requires `resource.data.bestScore >= 0`), and may only be created or updated by the authenticated owner whose `request.auth.uid == userId`.
3. **Unique Username Reservations**: `/usernames/{usernameKey}` prevents name hijacking. Listing `/usernames` is strictly forbidden; `get` allows checking single-name availability; `create` is allowed only if the document does not exist and `incoming().uid == request.auth.uid`; `update` is forbidden; `delete` is owner-only.
4. **Immutability & Temporal Integrity**: `uid`, `usernameKey`, and `createdAt` are immutable after document creation. `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **No Shadow Fields or Oversized Strings**: Every document write passes a strict `isValid[Entity](incoming())` helper checking required keys, allowed keys (`hasOnly`), field types, numeric bounds, regex patterns, and string length limits.
6. **Zero Passwords in Firestore**: Password verification is performed exclusively by Firebase Authentication; no passwords or hashes are ever stored in Firestore.
7. **Owner-Bound Online Presence**: `/online/{userId}` publishes non-PII live operator state (`displayName`, `status`, `wave`, `mapStage`, nullable `coopRoomCode`, `coopPlayers`, `coopMaxPlayers`, `coopIsHost`, `updatedAt`). Authenticated players may `get` or bounded-`list` active entries, while `create`, `update`, and `delete` are strictly owner-only (`request.auth.uid == userId`) with `updatedAt == request.time` and cross-field status/roomCode validation.
8. **Admin-Only Version Registry**: `/appMeta/version` stores non-PII release version metadata (`latestUpdate`, `minSupportedUpdate`, `versionLabel`, `headline`, optional `downloadUrl` / `updatedBy`, `updatedAt`). Only `docId == 'version'` may be fetched (`get`) by authenticated players; `list` and `delete` are strictly forbidden; `create` and `update` are restricted exclusively to verified admins (`isAdmin()`) with `minSupportedUpdate <= latestUpdate` and `updatedAt == request.time`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: `GET /profiles/alice` with `auth = null`.
2. **Cross-User Profile Read**: `GET /profiles/alice` while authenticated as `bob`.
3. **Profile Collection Scrape**: `LIST /profiles` while authenticated as `bob`.
4. **Identity Spoofing on Profile Create**: `CREATE /profiles/bob` with `{ uid: "alice", ... }`.
5. **Shadow Field Injection on Profile**: `UPDATE /profiles/bob` adding `{ isAdmin: true }`.
6. **Immutable Field Tampering**: `UPDATE /profiles/bob` changing `usernameKey` or `createdAt`.
7. **Forged Client Timestamp**: `CREATE /profiles/bob` with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
8. **Cross-User Leaderboard Overwrite**: `UPDATE /leaderboard/alice` while authenticated as `bob`.
9. **Leaderboard Value Poisoning (Negative/NaN/Overflow)**: `UPDATE /leaderboard/bob` with `{ bestScore: -500 }` or `{ bestScore: 999999999999 }`.
10. **Oversized Display Name / ID Poisoning**: `CREATE /leaderboard/bob` with a 500-char `displayName` or invalid `userId` containing spaces/symbols.
11. **Username Hijacking**: `UPDATE /usernames/alice` while authenticated as `bob`.
12. **Username Enumeration**: `LIST /usernames` while authenticated as `bob`.
13. **Cross-User Presence Hijack**: `UPDATE /online/alice` or `DELETE /online/alice` while authenticated as `bob`.
14. **Presence Payload Poisoning**: `CREATE /online/bob` with invalid `status`, `coopRoomCode` containing lowercase/symbols, or `updatedAt` not equal to `serverTimestamp()`.
15. **Non-Admin Version Spoofing**: `UPDATE /appMeta/version` while authenticated as non-admin `bob` attempting to set `{ latestUpdate: 9999 }`.
16. **AppMeta Enumeration / Arbitrary Doc Write**: `LIST /appMeta` or `CREATE /appMeta/arbitrary` with shadow fields or `minSupportedUpdate > latestUpdate`.


