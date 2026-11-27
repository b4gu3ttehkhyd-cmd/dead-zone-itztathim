# Graph Report - dead-zone-itztathim-main  (2026-11-27)

## Corpus Check
- 35 files · ~126,573 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 2, .example 1, .lock 1)

## Summary
- 851 nodes · 2810 edges · 32 communities (22 shown, 10 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 120 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- profileService.ts
- profileRoutes.ts
- DeadZoneEngine
- CoopNetClient
- engine.ts
- textures.ts
- .showBanner
- models.ts
- WeaponId
- dependencies
- package.json
- Modals.tsx
- server.ts
- SoundEngine
- HudOverlay.tsx
- isAdminDeveloper
- fullscreenTab.ts
- config.ts
- compilerOptions
- buildZombieMesh
- .constructor
- vite.config.ts
- buildWeaponViewmodel
- scripts
- .interactNearestDoor
- HudSnapshot
- FlowFieldNav
- Dead Zone 3D — Firestore Security Specification
- firestore.rules.test.ts

## God Nodes (most connected - your core abstractions)
1. `DeadZoneEngine` - 271 edges
2. `DeadZoneAppInner()` - 35 edges
3. `CoopNetClient` - 35 edges
4. `isAdminDeveloper()` - 32 edges
5. `WeaponId` - 29 edges
6. `registerProfileRoutes()` - 27 edges
7. `syncProfileAndLeaderboard()` - 24 edges
8. `SoundEngine` - 23 edges
9. `buildWorldMaps()` - 19 edges
10. `SavedRunSnapshot` - 18 edges

## Surprising Connections (you probably didn't know these)
- `ClientConn` --references--> `MultiplayerPlayerSummary`  [EXTRACTED]
  server.ts → src/game/multiplayerTypes.ts
- `Room` --references--> `MultiplayerPauseInfo`  [EXTRACTED]
  server.ts → src/game/multiplayerTypes.ts
- `startServer()` --calls--> `isAdminDeveloper()`  [EXTRACTED]
  server.ts → src/game/config.ts
- `startServer()` --calls--> `isRequestFromAdmin()`  [EXTRACTED]
  server.ts → src/server/profileRoutes.ts
- `startServer()` --calls--> `registerProfileRoutes()`  [EXTRACTED]
  server.ts → src/server/profileRoutes.ts

## Import Cycles
- None detected.

## Communities (32 total, 10 thin omitted)

### Community 0 - "profileService.ts"
Cohesion: 0.05
Nodes (96): firebase@^13.4.0, firebase, App(), DeadZoneAppInner(), AdminJoinedMarquee(), AdminJoinedMarqueeProps, DocsCoverOverlay(), DocsCoverOverlayProps (+88 more)

### Community 1 - "profileRoutes.ts"
Cohesion: 0.06
Nodes (57): createDefaultWeaponHeadshots(), createDefaultWeaponKills(), PersistentStats, PlayerCamosData, SavedRunSnapshot, CloudMirrorRecord, FirebaseServerSyncResponse, StoredLocalProfile (+49 more)

### Community 3 - "CoopNetClient"
Cohesion: 0.09
Nodes (19): ClientConn, Room, ClientToServerMsg, MultiplayerPauseInfo, MultiplayerPlayerSummary, ServerToClientMsg, clampNum(), CoopNetClient (+11 more)

### Community 5 - "engine.ts"
Cohesion: 0.09
Nodes (30): AmmoModId, ARMOR_ORDER, ArmorId, BountyState, CamoId, DamageNumberItem, MYSTERY_POOL, NPC_REVIVE_COST (+22 more)

### Community 7 - "textures.ts"
Cohesion: 0.16
Nodes (28): three, buildWorldMaps(), FlickerLight, HouseSpawnSpot, HouseZone, ObstacleBox, WorldMaps, BLOOM_TEXTURES (+20 more)

### Community 9 - "models.ts"
Cohesion: 0.07
Nodes (29): AdminRigFx, animateSwatNameplate(), bloodFleshMat, boneMat, brassMat, cyanGlowMat, darkLeatherMat, darkMetalMat (+21 more)

### Community 11 - "dependencies"
Cohesion: 0.07
Nodes (26): dependencies, dotenv@^17.2.3, eslint@^10.15.0, express@^4.21.2, @firebase/eslint-plugin-security-rules@^0.0.2, @google/genai@^2.4.0, lucide-react@^0.546.0, motion@^12.23.24 (+18 more)

### Community 12 - "package.json"
Cohesion: 0.11
Nodes (25): devDependencies, autoprefixer@^10.4.21, esbuild@^0.25.0, tailwindcss@^4.3.3, tsx@^4.21.0, @types/express@^4.17.21, @types/node@^22.14.0, @types/react@^19.3.0 (+17 more)

### Community 13 - "Modals.tsx"
Cohesion: 0.10
Nodes (25): describeArc(), HudOverlay(), CAMO_RARITY_STYLE, CamoPreviewStage(), camoSwatchGradient(), MenuSizeStepper(), Modals(), UI_PRESETS (+17 more)

### Community 14 - "server.ts"
Cohesion: 0.14
Nodes (20): assignNextSlot(), broadcastRoomState(), broadcastToRoom(), checkTeamMissionFailed(), clampNum(), __dirname, __filename, generateRoomCode() (+12 more)

### Community 16 - "HudOverlay.tsx"
Cohesion: 0.13
Nodes (20): ABILITY_SHORT_LABELS, HudOverlayProps, MobileHudLayer(), MobileHudProps, RadialRing(), ABILITIES, AbilityId, AMMO_MODS (+12 more)

### Community 18 - "isAdminDeveloper"
Cohesion: 0.17
Nodes (16): lucide-react, react, AdminDevBadge(), AdminDevBadgeProps, AdminDevMenu(), badgeCssHex(), DevTab, ZOMBIE_SPAWN_LIST (+8 more)

### Community 19 - "fullscreenTab.ts"
Cohesion: 0.24
Nodes (17): FullScreenGate(), FullScreenGateProps, applyDocsFavicon(), buildLoadingPlaceholderHtml(), buildStandaloneSingleFileHtml(), fetchGoogleSitesBundleHtml(), getDocsPngFavicon(), getLastBlobUrl() (+9 more)

### Community 20 - "config.ts"
Cohesion: 0.12
Nodes (16): AbilityDef, ADMIN_DEV_USERNAME_KEY, AmmoModDef, ArmorDef, BioPerkDef, CamoDef, ControlMode, detectIsMobileDevice() (+8 more)

### Community 21 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, allowJs, experimentalDecorators, isolatedModules, jsx, lib, module (+9 more)

### Community 22 - "buildZombieMesh"
Cohesion: 0.25
Nodes (15): buildZombieMesh(), cacheGeo(), createPickupModel(), createTurretMesh(), cyl(), geoBox(), geoCone(), geoCyl() (+7 more)

### Community 23 - ".constructor"
Cohesion: 0.26
Nodes (8): createAdminCrownFinGeometry(), createAdminSovereignMesh(), createSquadMateMesh(), createSwatPlayerMesh(), getSwatPatchTexture(), renderNameSpriteTexture(), SwatPlayerRig, updateSwatNameplate()

### Community 24 - "vite.config.ts"
Cohesion: 0.18
Nodes (8): @tailwindcss/vite@^4.3.3, vite@^8.3.0, @vitejs/plugin-react@^6.1.1, @tailwindcss/vite, vite, @vitejs/plugin-react, configureServer(), getLatestMtimeMs()

### Community 25 - "buildWeaponViewmodel"
Cohesion: 0.31
Nodes (10): box(), buildEotechHoloSight(), buildPicatinnyRail(), buildPrecisionScope(), buildRpgLadderSight(), buildTriggerAndGrip(), buildWeaponViewmodel(), createWeaponCamoPalette() (+2 more)

### Community 26 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, clean, dev, lint, preview, start

### Community 28 - "HudSnapshot"
Cohesion: 0.40
Nodes (6): AdminDevMenuProps, ModalsProps, HudSnapshot, LeaderboardEntry, OnlinePlayerEntry, MultiplayerLobbyState

### Community 30 - "Dead Zone 3D — Firestore Security Specification"
Cohesion: 0.50
Nodes (3): 1. Data Invariants, 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED), Dead Zone 3D — Firestore Security Specification

## Knowledge Gaps
- **6 isolated node(s):** `CREATE`, `UPDATE`, `DELETE`, `LIST`, `GET` (+1 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 171 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `DeadZoneEngine` connect `DeadZoneEngine` to `profileService.ts`, `profileRoutes.ts`, `CoopNetClient`, `.stepPlaying`, `engine.ts`, `.emitHud`, `textures.ts`, `.showBanner`, `models.ts`, `WeaponId`, `Modals.tsx`, `SoundEngine`, `HudOverlay.tsx`, `.isCoopActive`, `isAdminDeveloper`, `config.ts`, `.constructor`, `.interactNearestDoor`, `HudSnapshot`?**
  _High betweenness centrality (0.389) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `DeadZoneAppInner()` (e.g. with `.applyCloudProfile()` and `.dispose()`) actually correct?**
  _`DeadZoneAppInner()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CREATE`, `UPDATE`, `DELETE` to the rest of the system?**
  _6 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `profileService.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05092376960099364 - nodes in this community are weakly interconnected._
- **Why does `isAdminDeveloper()` connect `isAdminDeveloper` to `profileService.ts`, `profileRoutes.ts`, `CoopNetClient`, `.stepPlaying`, `engine.ts`, `models.ts`, `Modals.tsx`, `server.ts`, `HudOverlay.tsx`, `config.ts`, `.constructor`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Should `profileRoutes.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06025039123630673 - nodes in this community are weakly interconnected._
- **Why does `CoopNetClient` connect `CoopNetClient` to `DeadZoneEngine`, `.stepPlaying`, `engine.ts`, `.isCoopActive`, `.constructor`, `HudSnapshot`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._