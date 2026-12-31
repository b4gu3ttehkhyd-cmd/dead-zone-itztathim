import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Megaphone, Wrench, X } from 'lucide-react';
import { GAME_UPDATE_TITLE, GAME_VERSION_LABEL } from '../game/config';

export interface GameUpdateSection {
  id: string;
  category: string;
  title: string;
  summary: string;
  changes: string[];
}

export const LATEST_UPDATE_HEADLINE = GAME_UPDATE_TITLE;

export const LATEST_UPDATE_HIGHLIGHTS: string[] = [
  'Vertical & Horizontal Weapon Recoil: Added distinct per-weapon vertical climb and horizontal kick/sway across all 15 firearms with smooth aim-recovery damping.',
  'M249 Fire-Rate Rebalance: Tuned the M249 Heavy LMG fire interval from 0.082s to 0.096s for punchier control and sustained recoil readability.',
  'Bluetooth Headset Rapid-Fire Audio Protection: Added lookahead gunshot scheduling, crack-layer voice shedding, softer saturation curves, stricter master headroom/limiting, and automatic audio-clock stall/device recovery so fast firing stays crisp without Bluetooth jitter or audio dropouts.',
];

export const LATEST_BUG_FIXES: string[] = [
  'Fixed a Bluetooth earphones/headset audio bug where rapid-fire shooting caused high-frequency jitter noise followed by the game audio cutting off completely.',
  'Fixed rapid-fire voice piling by capping concurrent active SFX voices (24 max), enforcing 8ms WebAudio lookahead scheduling, and eliminating per-note/per-stinger WaveShaperNode allocations.',
  'Added automatic AudioContext resume recovery on Bluetooth codec/device switches, stalled audio clocks, and window focus transitions.',
];

export const BUG_FIX_HEADLINE = 'Complete Bug Fixes Log (From the Start)';

export const BUG_FIX_SECTIONS: GameUpdateSection[] = [
  {
    id: 'coop-sync-and-performance',
    category: 'CO-OP SYNC & PERFORMANCE',
    title: 'Co-op Lag Elimination & Faster State / Cloud Sync',
    summary: 'Resolved packet queuing stalls, choppy movement, bloated payloads, and slow Co-op save handshakes.',
    changes: [
      'WebRTC Head-of-Line Blocking & Direct Guest Mesh Fixed: Split Co-op networking into a dedicated unordered/unreliable fast channel plus direct guest-to-guest P2P fast links for player movement and shooting FX (skipping the Host relay hop), with sequence/dedup guards and buffer overflow protection.',
      'Choppy Remote Movement & Delayed Squad HUD Fixed: Raised Co-op player state sync to 60 Hz (~16ms) with exact sender velocity prediction, immediate flushes on weapon swap/reload/damage, 30-exp exponential smoothing, and real-time squad HUD HP/downed/score updates alongside ~22 Hz world snapshots.',
      'Slow Menu Online Players & Live Game Discovery Fixed: Replaced 6-second menu roster polling with real-time Server-Sent Events (/api/online/stream), freshness-ordered Firestore merging, 12s heartbeats, and instant wave-change broadcasting so live Co-op squads and Solo games update immediately.',
      'Payload Bloat, Nameplate & Menu Re-Render Lag Fixed: Replaced bloated float rounding with clean decimal quantization, delta-filtered doors/pickups/turrets/mines, omitted idle zombie flags, throttled animated Admin/Tester nameplate canvas redraws to 10 FPS, and slowed idle menu HUD refreshes.',
      'Slow Loadout & Cloud Save Sync Fixed: Added dirty-checked 350ms Co-op loadout syncing and skipped redundant Solo Leaderboard pre-reads during Co-op saves so saving finishes faster.',
    ],
  },
  {
    id: 'coop-saves-and-scores',
    category: 'CO-OP & SAVES',
    title: 'Co-op Score Restoration & Multi-Player Save Reliability',
    summary: 'Resolved progression loss and save failures when playing or resuming Co-op matches with teammates.',
    changes: [
      'Co-op Teammate Score Save & Restore: Fixed a bug where teammates’ credits saved but their points reset to 0 on save and resume. Fixed room-join packet ordering, raised score sync clamps, buffered incoming restore payloads until match start, and blocked initial 0-score sync packets from overwriting restored points.',
      'Admin Mid-Match Join & 0-Score Restore Guard: Prevented mid-match Admin drop-ins from evicting original squadmates or inflating coopPlayerCount above 4, restored mid-match rejoiners from cached loadouts, synced Admin gifts immediately to the Host, and kept unacknowledged Wave-1 packets from wiping 0-score/0-kill saves.',
      'Healing Turret Save & Sync Repair: Preserved Healing Turret inventory and field entities in saves/restores, fixed deploy:placed/removed turning healingTurret into mine, synced placed Healing Turrets to late-joiners, and raised Co-op HP clamps to 10,000.',
      'Multi-Player Co-op Save Failures: Fixed Co-op host mission saves failing or timing out when other players were in the lobby or match by hardening teammate snapshot sanitization across Cloud Firestore, the Express server, and local profile vaults.',
      'Co-op Host Infinite "Saving..." & Save & Leave Hang: Eliminated unbounded Firestore delete/update calls that could deadlock the cloud save queue, cleared stale auto-save pileups, capped parent profile wait once the save slot finishes, added toast watchdogs, and guaranteed Save & Leave / Return to Lobby always exits cleanly.',
      'Solo vs. Co-op Isolation & Title Preservation: Fixed Co-op matches counting toward Solo personal bests and preserved equipped Operator Titles when deleting a saved run.',
    ],
  },
  {
    id: 'leaderboards-and-permissions',
    category: 'LEADERBOARDS & ACCOUNTS',
    title: 'Leaderboard Self-Removal & Schema Repair',
    summary: 'Fixed permission errors and sync issues when clearing or updating Leaderboard records.',
    changes: [
      'Solo Leaderboard Self-Clear (CLEAR MINE): Fixed Firestore permission errors when resetting your own Solo Leaderboard entry.',
      'Legacy Entry Repair & Sync Guard: Added automatic repair for legacy or drifted leaderboard documents and cleared synced profile best stats on reset so wiped scores do not immediately re-upload.',
      'Full-Screen Bundle Session Sync: Preserved clean profile and authentication behavior when launching the standalone single-file full-screen tab.',
    ],
  },
  {
    id: 'admin-dev-console',
    category: 'ADMIN DEV CONSOLE',
    title: 'Dev Menu Hover Stability & Teammate Revives',
    summary: 'Fixed interactive usability issues inside the Admin Dev Console during live Solo and Co-op matches.',
    changes: [
      'Hover Flashing Fixed: Fixed Admin Dev Menu buttons and toggle cards rapidly flashing/flickering on hover so every option clicks reliably without racing re-renders.',
      'Co-op Teammate Revives: Fixed squad heal/revive not reviving downed Co-op teammates and added working instant REVIVE buttons directly on downed player cards.',
    ],
  },
  {
    id: 'combat-audio-and-controls',
    category: 'GAMEPLAY, AUDIO & INPUT',
    title: 'Co-op Visual Sync, Audio State, Performance & Touch Input',
    summary: 'Eliminated visual bleed, audio overlap, shader stutter, and stuck input edge cases across gameplay.',
    changes: [
      'Co-op Combat & Random Event Sync: Synced Wave-5 Random Event timers, sentry turret target locks, zombie hit flinches, and death animations across Host and all connected squadmates.',
      'Isolated Zombie Hit Flashes: Separated per-zombie skin and shirt materials so damaging one zombie never tints neighboring zombies.',
      'Music Transitions & Pause Muting: Fixed Menu, Wave Combat, and Boss music transitions so tracks pause cleanly while paused and resume accurately.',
      'Explosion Light Pre-Allocation: Pre-allocated scene explosion lighting to eliminate mid-wave shader compilation stutter.',
      'Mobile HUD Touch Release Safety: Added global mouse-up and window-blur listeners so held touch/joystick controls never get stuck.',
    ],
  },
];

export const GAME_UPDATE_SECTIONS: GameUpdateSection[] = [
  {
    id: 'update-79-recoil-and-bluetooth-audio',
    category: 'UPDATE #79 · RECOIL PHYSICS & BLUETOOTH AUDIO STABILITY',
    title: 'Vertical & Horizontal Recoil, M249 Tuning & Bluetooth Rapid-Fire Fix',
    summary:
      'Added calibrated vertical and horizontal recoil for all 15 weapons, tuned M249 fire rate, and eliminated rapid-fire Bluetooth audio jitter noise and sudden sound dropouts.',
    changes: [
      'All-Weapon Vertical & Horizontal Recoil: Added per-weapon vertical climb and alternating/randomized horizontal kick across pistols, SMGs, rifles, shotguns, sniper, railgun, and special launchers with responsive spring recovery.',
      'M249 Fire-Rate Tuning: Slightly lowered the M249 LMG fire rate from 0.082s to 0.096s for improved recoil control and cleaner rapid-fire cadence.',
      'Bluetooth Rapid-Fire Jitter & Cutoff Fix: Added 8ms audio lookahead scheduling, rapid-spray crack/tail voice shedding, a 24-voice SFX cap, 2x oversampled soft saturation with -5.5 dB master headroom limiting, and automatic Bluetooth device-change/stalled-clock recovery.',
    ],
  },
  {
    id: 'update-76-fps-autorush-audio-mixer',
    category: 'UPDATE #76 · PERFORMANCE, AUTO-RUSH & AUDIO MIXER',
    title: 'Healbot & Engine FPS Overhaul, Hold-K Auto-Rush & Per-Sound Volume Sliders',
    summary:
      'Eliminated the biggest GPU, React, and audio bottlenecks causing ~20 FPS lag—especially around Healing Turrets—while adding Hold-K 5-second Auto-Rush wave spawning and a 7-channel Audio Volume Mixer.',
    changes: [
      'Healbot & Scene FPS Overhaul: Converted the Healing Turret’s 11m double-sided PBR bubble into a single-sided unlit mist shader, throttled turret damage particles/SFX and React HUD refreshes, reduced active scene PointLights from 7 to 3, converted heavy MeshPhysicalMaterial weapon shaders to MeshStandardMaterial, skipped invisible dark shadow-map passes, and tuned adaptive pixel-ratio scaling.',
      'Hold [K] 5s for Auto-Rush: Holding [K] (or the Mobile RUSH button) for 5 seconds activates Auto-Rush with a live HUD fill meter, automatically spawning all wave monsters at once every wave in smooth stutter-free bursts until toggled off via [K] or the HUD button.',
      '7-Channel Audio Volume Mixer & Zero-Allocation SFX: Added independent 0%–100% live volume sliders in Settings for Master, Music, Gunshots & Weapons, Monsters & Screams, Explosions & Combat FX, Horror Ambience, and Upgrades/Doors/Alerts, plus pooled noise buffers and a cached reverb convolver.',
      'Custom Weapon Inventory (`) & Horror Atmosphere Polish: Includes the drag-and-drop 10-slot weapon hotbar inventory, realistic firearms, swinging tactical flashlight, walk-under ramps, wall-anchored blood decals, and dark deterrent soundtracks.',
    ],
  },
  {
    id: 'update-71-coop-sync-relay',
    category: 'UPDATE #71 · 30 HZ CO-OP SYNC, RELAY BRIDGE & LAG REDUCTION',
    title: '30 Hz Adaptive Co-op Sync, Firewall-Proof Relay Joining & Lower Lag',
    summary:
      'Overhauled Co-op networking with a 30 Hz adaptive snapshot engine, automatic /ws relay fallback for reliable room joins, single-upload squad broadcast fan-out, and event-driven cloud presence.',
    changes: [
      '30 Hz Adaptive Co-op World Sync & Burst Coalescing: Boosted host world snapshots from ~22 Hz (45ms) to 30 Hz (33ms) while coalescing multi-hit shotgun/explosion bursts onto a 22ms floor and throttling redundant static door/pickup/turret refreshes from every 225ms to ~1s.',
      'Smooth Host-Velocity Extrapolation & Backpressure Guards: Transmits quantized host zombie velocities with jitter-safe velocity reconciliation and decaying lead curves, plus WebSocket/DataChannel buffer backpressure dropping so slow connections never build up bufferbloat lag.',
      'Firewall-Proof Co-op Room Joining & 3× Lower Relay Upload: Added a transparent /ws relay bridge alongside WebRTC P2P so players behind strict NATs connect reliably, with server-side single-serialization fan-out cutting Host relay bandwidth by 3× in 4-player squads.',
      'Global Menu Chat & Event-Driven Presence: Eliminated Global Chat send failures during cloud quota limits via server/P2P relay fallback and switched Online Players writes to event-driven transitions instead of 45s polling loops.',
    ],
  },
  {
    id: 'update-70-chicken-gun-global-chat',
    category: 'UPDATE #70 · CLUCK-O-MATIC CHICKEN GUN & STABILITY',
    title: 'Cluck-O-Matic Rubber Chicken Cannon, Co-op Special Sync & Error Fixes',
    summary:
      'Officially shipped the Cluck-O-Matic Rubber Chicken Cannon in Update #70 alongside Co-op weapon model sync, Global Menu Chat below the Intelligence Report, and clean WebSocket/Firestore error resilience.',
    changes: [
      'Cluck-O-Matic Rubber Chicken Cannon (Key [ · $3,200): Custom 3D neon-yellow launcher with an egg-basket magazine, red rubber comb ridges, and a screaming googly-eyed chicken head poking out the muzzle. Fires tumbling 3D rubber chickens that burst into 14 fluttering feathers, panic-stun Specters for 3s, and blast crowds backward with custom screaming rubber-chicken audio.',
      'Full Co-op & Squad Mate Support: Added Chicken Gun, Poop Gun, Vine Boom, and Jupiter 2011 to server-side Co-op weapon validation so teammates and AI Squad Mates render and fire them cleanly across the squad.',
      'WebSocket & Firestore Quota Stability: Eliminated Vite dev WebSocket closed-without-opened console errors and hardened profile, leaderboard, version, and chat services with automatic local/server fallback during cloud quota limits.',
    ],
  },
  {
    id: 'update-69-poop-gun-global-chat',
    category: 'UPDATE #69 · GLOBAL MENU CHAT & POOP CANNON',
    title: 'Real-Time Global Menu Chat & Plunger-9000 Poop Cannon ($10,000)',
    summary:
      'Added real-time Global Menu Chat powered by operator account names and titles, plus the Plunger-9000 Tactical Poop Cannon and expanded Sector 7 arena props.',
    changes: [
      'Global Menu Chat: Real-time menu chat panel placed right below the Intelligence Report, displaying each operator’s signed-in account name, Admin/Tester badges, and equipped titles with instant SSE updates.',
      'Plunger-9000 Tactical Poop Cannon (Key = · $10,000): Porcelain pneumatic launcher firing googly-eyed swirling projectiles that splat, stink-stun Specters, and leave toxic puddles with custom flush & splat SFX.',
      'Expanded Sector 7 & Single-File HTML Sync: Added richer tactical structures, zip-lines, barrels, and traps to Sector 7 (Macro-Grid Horizon) and bundled everything cleanly into the single-file HTML export.',
    ],
  },
  {
    id: 'update-68-healbot-pathfinding-fps',
    category: 'UPDATE #68 · AI PATHFINDING & FPS ENGINE UPGRADE',
    title: 'Healing Bot Full FlowField Pathfinding & Major FPS Optimization',
    summary:
      'Gave zombies targeting Healing Turrets the exact same doorway-aware BFS FlowField & ramp pathfinding as players, alongside a comprehensive engine-level FPS upgrade keeping 100% of features intact.',
    changes: [
      'Healing Bot Full FlowField Pathfinding: Every active Healing Turret now uses a lazily-cached FlowField sharing the sector walkability & doorway grid (including multi-goal elevated ramp/catwalk routing), so Specters never get stuck on walls, doorways, cover, or ramps trying to reach a Healing Bot.',
      '2D Spatial Hash Grids for Collision & LOS: Upgraded obstacle collision and 3D line-of-sight queries from full-map scans to uniform spatial hash grids with fast 2D DDA ray traversal, drastically reducing CPU load on late waves and Sector 7.',
      'Single-Draw-Call Instanced Particle Pool & Zero-Recompile Lighting: Replaced per-particle mesh/object churn with a pre-allocated 160-slot InstancedMesh pool (1 draw call, zero GC) and routed Boss & Healing Turret glows through the zero-recompile 4-slot PointLight pool to eliminate mid-wave shader stutters.',
      'Smarter Frame Cadences & Zero Layout Thrash: Cached FX fade materials and viewport dimensions, skipped hidden HP-bar matrix math, staggered distant zombie LOS & auto-turret rescans, paused WebGL rendering on hidden tabs, and capped non-critical HUD bursts for consistently higher FPS.',
    ],
  },
  {
    id: 'update-67-prep-flight-traps-version-guard',
    category: 'UPDATE #67 · BALANCE, PREP COUNTDOWN & VERSION GUARD',
    title: 'Wrong-Update Version Guard, 10s Sector Prep, Flight CD Upgrade & 30s Traps',
    summary:
      'Added real-time outdated-build detection across web, standalone HTML, and Co-op lobbies, plus a 10-second sector arrival countdown and combat balance upgrades.',
    changes: [
      'Wrong-Update Detection & Alert: Checks live server, Firestore cloud registry, and Co-op room handshakes to immediately notify players if they are on an older update or mismatched build.',
      '10-Second Map Arrival Countdown: Deploying into any new Sector starts a synced 10-second tactical prep window before Specters spawn (skippable via Rush Wave [K]).',
      'Aero Flight Cooldown Upgrade: Added a 5-level cooldown upgrade path in the Armory Abilities tab reducing Flight recharge from 60s down to 30s (-6s per level).',
      'Sector Traps & Healbot Tuning: Cut per-trap cooldowns from 60s to 30s and gently trimmed Healing Turret recovery rate for fairer late-wave balance.',
    ],
  },
  {
    id: 'update-66-glitch-specters-tactical-grid',
    category: 'UPDATE #66 · VISUAL, MAP & NOMENCLATURE REMAKE',
    title: 'Tactical Glitch Specters, 7 Simulation Sectors & Safe Flight Down [T]',
    summary:
      'Reimagined every hostile and arena to match the Crimson-Obsidian Tactical Terminal identity, renamed all maps and enemies into Tactical Grid Specters, and moved Flight Down onto [T] / Down Arrow.',
    changes: [
      'Tactical Glitch Specters (All 9 Classes & Bosses Renamed): Replaced zombies with angular obsidian-hull Specters featuring wireframe shells, floating octahedron joints, and 12×12 LED visor masks — Glitch Stalker, Vector Dasher, Corrosive Node, Triage Daemon, Phase Hunter, Siege Monolith, OVERLORD-01 SPECTER, DAEMON ARCHITECT, and TITAN SENTINEL.',
      '7 Renamed Simulation Sectors: Rebuilt and renamed Sectors 1–7 into Crimson Grid Command, Containment Ring Grid, Helix Telemetry Matrix, Obsidian Fault Matrix, Zero-Kelvin Vector, Astrolabe Crucible, and Macro-Grid Horizon with breachable bunkers, optical shoot-through windows, and animated centerpieces.',
      'Flight Down Rebound to [T] / Down Arrow: Replaced Ctrl flight descent with [T] (plus Down Arrow) to prevent accidental Ctrl+W browser tab closes while sprinting or flying forward.',
      'Crimson-Obsidian Minimap, Left-Hand Keybinds & Co-op Chat (/): Restyled radar/map visuals, kept F/C/B intact with Q/E/Z/V beside WASD, added `/` Co-op Squad Chat, and synced dead-zone-3d-singlefile.html.',
    ],
  },
  {
    id: 'update-65-coop-save-and-html',
    category: 'UPDATE #65 · CO-OP SAVING, ADMIN SYNC & HTML BUNDLE',
    title: 'Co-op Save Hardening, Healing Turret Persistence & Camera / HTML Fixes',
    summary:
      'Hardened Co-op saving against mid-match Admin joins and rejoins, fixed Healing Turret Co-op sync & save persistence, eliminated pointer-lock camera snaps, and rebuilt the standalone HTML export.',
    changes: [
      'Mid-Match Admin Join Slot Protection: Prioritized live and original non-admin squadmates before mid-match Admin drop-ins when selecting up to 3 saved teammates, and clamped coopPlayerCount strictly to 1–4 so Firestore saves never fail validation.',
      'Zero-Score Rejoin & Admin Gift Sync: Restored mid-match rejoiners from cached loadouts, blocked fresh Wave-1 packets from wiping saved gear when score/kills are 0, and flushed Admin credits/score/gear gifts directly to the Co-op Host.',
      'Healing Turret Save & Late-Join Sync: Added healingTurretsOwned to Solo and Co-op save snapshots, preserved healingTurret deploy events across client and server relay, and included placed Healing Turrets in Host world snapshots.',
      'Room Resume Ordering, HP Clamps & Title Retention: Left active rooms cleanly before populating restored squad maps, raised Co-op HP sync limits to 10,000, kept equipped Operator Titles intact when deleting saves, and fixed Admin Quick Join room selection.',
      'Co-op Host Save & Save & Leave Deadlock Fix: Replaced the unbounded cloud save chain with a timeout-bounded queue, added strict timeouts to Firestore save-slot deletions and parent profile syncs, skipped superseded Wave auto-saves, cleared orphaned saving toasts, and guaranteed Save & Leave / Save & Return to Lobby always exits cleanly.',
      'Startup Camera Snap & Standalone HTML Rebuild: Filtered synthetic browser pointer-lock mouse spikes on deploy/resume and rebuilt dead-zone-3d-singlefile.html with all fixes included.',
    ],
  },
  {
    id: 'update-64-healing-bot-buff',
    category: 'UPDATE #64 · DEPLOYABLES & SUPPORT',
    title: 'Rapid Healing Bot Restoration Boost',
    summary:
      'Dramatically accelerated Healing Turret health regeneration inside the 5.5m emerald bubble so squads can hold defensive positions under heavy fire.',
    changes: [
      '4.5×+ Faster Healing Rate: Increased Healing Bot recovery from 12 HP/s to at least 55 HP/s (and up to 42% of max HP per second for armored/bio-perked builds).',
      'Full Squad Coverage: Applies rapid healing simultaneously to the local player, AI Squad Mate, and connected Co-op teammates inside the 5.5m healing radius.',
      'Faster Visual Pulse & Particles: Boosted emerald bubble ring rotation speed and particle emission cadence while actively healing.',
    ],
  },
  {
    id: 'update-63-permadeath-saves-traps',
    category: 'UPDATE #63 · SAVES & TRAP PLACEMENT',
    title: 'Lost-Run Save Deletion, Open-Space Trap Clearings & $2,000 Cost',
    summary:
      'Enforced true defeat stakes on mission saves alongside verified unobstructed trap hazard rings across every sector.',
    changes: [
      'Automatic Save Deletion on Defeat: Failing a Solo or Co-op Host mission permanently deletes that run’s save across Cloud Firestore, server backups, and local storage while keeping separate un-failed save slots untouched.',
      'Mission Failed Save Indicator: Added a clear SAVE DELETED banner directly on the Mission Failed screen confirming the lost run’s saved progress has been erased.',
      'Race-Safe Auto-Save Guard: Serialized cloud save and delete operations so an in-flight Wave 2+ auto-save can never restore a save after defeat.',
      'Open-Space Trap Rings & $2,000 Fee: Positioned all 23 trap hazard rings across Maps 1–7 in verified wide-open spaces clear of walls, vehicles, trees, and props, and enforced the $2,000 trap activation cost.',
    ],
  },
  {
    id: 'update-62-trap-lure',
    category: 'UPDATE #62 · TRAP AI & COLLISION',
    title: 'Active Trap Zombie Luring & Trap Pylon Collision Polish',
    summary:
      'Activated world traps now pull nearby zombies directly into the danger zone while preventing clipping into central trap emitters.',
    changes: [
      'Active Trap Lure Beacon: Turning on a Tesla, Cryo, or Flame trap now draws nearby zombies (up to 20m across Maps 1–6 and 26m on Frontier Valley) straight into the trap’s 5.8m hazard zone instead of letting them veer around it.',
      'Doorway-Safe Trap Routing: Lured zombies inside buildings automatically exit through the nearest doorway to reach active traps outside.',
      'Trap Base & Spire Collision: Flattened the trap floor plate for smooth entry into the hazard ring and reinforced the central spire collider so zombies never clip into the pylon.',
    ],
  },
  {
    id: 'update-61-traps-fps-pathing',
    category: 'UPDATE #61 · WORLD, PERFORMANCE & AI',
    title: 'Unique Per-Map Trap Layouts, Trap Cooldowns & FPS Engine Overhaul',
    summary:
      'Tailored hazard pylon placements for every sector, balanced trap cooldowns with HUD telemetry, and dramatically improved 3D rendering frame rates.',
    changes: [
      'Unique Trap Positions Per Map: Replaced identical trap coordinates with 3 sector-specific trap positions on Maps 1–6 and 5 landmark trap spots across Shattered Frontier Valley, all spaced cleanly clear of houses, doorways, vehicles, jump pads, and zip-line towers.',
      'Balanced Trap Cooldowns: Traps now run a 10-second active hazard cycle followed by a 60-second per-trap recharge and a 12-second global power-grid cooldown, complete with 3D LED/ring status feedback and live HUD countdown cards.',
      'FPS Performance Overhaul: Consolidated ~75+ per-map point lights into a fixed 4-slot pooled light rig to stop mid-game shader recompilation stutters, mounted only the active map, froze static world transforms, throttled shadow and minimap updates, removed canvas backdrop blurs, and enabled automatic adaptive resolution scaling.',
      'Zombie House & Window Pathfinding Fix: Stopped thin house walls from leaking through the flow field, blocked false zombie sightlines through open windows, and added doorway-aware exit routing so indoor zombies reliably walk back out the door when you are outside.',
    ],
  },
  {
    id: 'update-60-interactive-world',
    category: 'UPDATE #60 · INTERACTIVE ARENA GEAR',
    title: 'Interactive World Traps, Explosive Barrels, Jump Pads & Aerial Zip-Lines',
    summary:
      'Transformed every sector into a reactive battlefield with environmental hazards, chain-reaction explosives, and rapid aerial traversal.',
    changes: [
      'Interactive Tesla, Cryo & Flame Traps: Activate sector hazard pylons with [E] ($2,000) to shock, freeze-slow, or ignite nearby zombies with wave-scaled damage.',
      'Shootable Explosive Fuel Barrels & Jump Pads: Detonate chain-reacting red fuel barrels that respawn each wave, or launch across arenas using directional Jump Pads.',
      'Two-Way Overhead Zip-Lines: Latch onto overhead sky cables with [E] (including 4 cross-valley zip-lines in Frontier Valley) while aiming and firing freely, or drop early with [SPACE]/[E].',
    ],
  },
  {
    id: 'low-latency-coop-sync',
    category: 'MULTIPLAYER ENGINE',
    title: 'High-Speed Dual-Channel Co-op Sync & Smoothing',
    summary:
      'Overhauled the Co-op P2P transport, snapshot compression, client prediction, and save sync pipeline for fluid multiplayer combat.',
    changes: [
      'Dual-Channel WebRTC & Direct P2P Guest Mesh: Streams live player states and gunfire VFX directly between guests over unordered/unreliable fast channels (with sequence dedup and seamless Host relay fallback), keeping combat hits, revives, doors, and restores on the reliable lane.',
      '60 Hz Player Sync, Instant Flushes & Live Squad HUD: Upgraded player state sync to 60 Hz (~16ms) with exact sender velocity dead-reckoning, immediate state flushes on weapon switch/reload/damage, tighter exponential smoothing, ~22 Hz world snapshots, and live HUD HP/score merging.',
      'Delta Snapshots & Frame Optimization: Sends doors, pickups, turrets, and mines only on changes or periodic resyncs, strips idle boolean flags, dirty-checks Co-op loadouts at 350ms, skips redundant Solo Leaderboard reads during Co-op cloud saves, and throttles nameplate/menu redraws.',
    ],
  },
  {
    id: 'random-events-and-maps',
    category: 'GAMEPLAY & WORLD',
    title: 'Random Events Every 5 Waves & Detailed 3D Sectors',
    summary:
      'Dynamic 30-second modifiers spice up Boss waves every 5 rounds alongside richer architectural and exterior detail across all three maps.',
    changes: [
      'Random Events automatically trigger on Waves 5, 10, 15, ... for 30 seconds: Low Gravity (moon jumps & floating debris), Double Credits (2× kill payouts), Infinite Ammo (unlimited mags, grenades & deployables), and Hyper Overdrive (unlimited stamina, +30% speed & faster fire rate).',
      'Sector 1 (Military Outpost), Sector 2 (Toxic Reactor Yard), and Sector 3 (Bio-Research Citadel) now feature sidewalks, zebra crosswalks, storm grates, perimeter watchtowers, outer horizon scenery, overhead pipe bridges, mezzanine glass balconies, neon street archways, and illuminated tech panels.',
      'Fixed Admin Dev Console buttons flashing on hover and added direct 30-second Random Event sandbox triggers and instant teammate REVIVE buttons.',
    ],
  },
  {
    id: 'coop-squad-leaderboard',
    category: 'CO-OP COMPETITIVE',
    title: 'Dedicated Co-op Squads Leaderboard',
    summary:
      'Compete together in multiplayer with a dedicated Co-op Squads ranking board completely separated from the Solo Operator Leaderboard.',
    changes: [
      'Added a CO-OP SQUADS tab in the Global Leaderboard alongside SOLO, sortable by Combined Points, Wave Reached, or Combined Kills.',
      'Co-op matches and saves are strictly isolated from Solo personal bests and the Solo Leaderboard.',
      'Each squad card displays total player count (2–4 players), highest wave & sector reached, and combined squad points, kills, and headshots.',
      'Every squadmate is listed with their independent points, kills, headshots, credits, HOST indicator, and equipped titles.',
      'Added Host & Admin removal controls for Co-op Squad entries, plus reliable self-clear (CLEAR MINE) on your own Solo Leaderboard record.',
    ],
  },
  {
    id: 'coop-saves',
    category: 'CO-OP & SAVES',
    title: 'Full Co-op Squad Saving, Restoration & Squad Revives',
    summary:
      'When a Co-op Host saves a match, the entire squad’s progression and combat loadouts are reliably preserved and restored on resume.',
    changes: [
      'Host mission saves now sanitize and snapshot every connected teammate’s points, credits, kills, headshots, health, armor, weapons, Pack-a-Punch upgrades, perks, ammo mods, abilities, grenades, mines, turrets, and EMP charge.',
      'Hardened cloud, server, and local-device saving for multi-player Co-op squads so saving never fails or times out when teammates are in the match.',
      'Teammates rejoining a resumed Co-op room automatically receive their exact saved points, credits, stats, and full loadout.',
      'Admin Dev Console now revives downed Co-op teammates directly from both the squad heal/revive power and instant REVIVE buttons on downed player cards.',
      'Synced sentry turret target locks, zombie hit reactions, and death animations across all connected co-op squadmates.',
    ],
  },
  {
    id: 'audio-and-hud',
    category: 'AUDIO & HUD',
    title: 'Menu Theme, Dynamic Music & Stamina Alerts',
    summary:
      'Continuous procedural soundtrack transitions and clearer survival warnings during intense waves.',
    changes: [
      'Added a dedicated Menu theme song when browsing menus and lobbies.',
      'Normal combat music plays throughout active waves, pauses cleanly for Boss music, resumes automatically once the Boss is defeated, and stops while the game is paused.',
      'Added Low Stamina and Out of Stamina HUD warnings matching low-health tactical alerts.',
    ],
  },
  {
    id: 'operator-titles',
    category: 'PROGRESSION & SOLO RECORDS',
    title: 'Dual Operator Titles & Single-Game Leaderboards',
    summary:
      'Show off two unlocked Operator Titles side by side and chase single-match personal bests.',
    changes: [
      'Equip up to 2 Operator Titles across your profile, welcome splash, leaderboard row, and 3D co-op nameplate across 37 unlockable ranks.',
      'Solo Leaderboard columns highlight Best Wave, Max Points, and Max Kills achieved in a single run.',
    ],
  },
];

interface UpdateBannerProps {
  onOpenFullNotes: () => void;
  onOpenFullBugFixes: () => void;
  compact?: boolean;
  className?: string;
}

const HIDE_UPDATE_BANNER_STORAGE_KEY = 'dz3d_hide_update_banner';

function readHideUpdateBanner(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(HIDE_UPDATE_BANNER_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  onOpenFullNotes,
  onOpenFullBugFixes,
  compact = false,
  className = '',
}) => {
  const [hidden, setHidden] = useState<boolean>(() => readHideUpdateBanner());

  const toggleHidden = () => {
    setHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(HIDE_UPDATE_BANNER_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <section
      aria-label="Latest Update and Bug Fixes"
      className={`border border-[rgba(103,232,249,0.18)] bg-[#0c1326]/90 text-left ${
        hidden ? 'px-4 py-2.5' : compact ? 'px-4 py-3.5' : 'px-4 py-3'
      } ${className}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          hidden ? '' : 'border-b border-[rgba(103,232,249,0.14)] pb-2.5'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#ff5da2]" />
          <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#a5f3fc] uppercase">
            NIGHT LOG / {GAME_VERSION_LABEL}
          </span>
          <span className="text-xs text-[#8fa3c8]/50" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-[11px] text-[#8fa3c8]">Shibuya Night Log 渋谷</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenFullNotes}
            className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.12em] text-[#a5f3fc] uppercase transition hover:text-[#ffffff]"
          >
            <span>Full Update Notes</span>
            <ArrowRight className="h-3 w-3" />
          </button>

          {hidden && (
            <button
              type="button"
              onClick={onOpenFullBugFixes}
              className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.12em] text-[#67e8f9] uppercase transition hover:text-[#eef2ff]"
            >
              <span>Bug Fixes</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleHidden}
            aria-expanded={!hidden}
            className="horror-btn-secondary inline-flex cursor-pointer items-center gap-1 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-[0.12em] uppercase"
          >
            {hidden ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            <span>{hidden ? 'Show' : 'Hide'}</span>
          </button>
        </div>
      </div>

      {!hidden && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          <div className="min-w-0">
            <h2 className="font-mono text-xs font-semibold tracking-wide text-[#ff5da2] sm:text-sm">
              {LATEST_UPDATE_HEADLINE}
            </h2>

            <ul className="mt-2 divide-y divide-[rgba(103,232,249,0.1)] text-xs leading-relaxed text-[#eef2ff]/72">
              {LATEST_UPDATE_HIGHLIGHTS.map((item, idx) => (
                <li key={idx} className="py-1.5 first:pt-0">
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 border border-[#0e7490]/35 bg-[#0a1122]/90 px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0e7490]/25 pb-1.5">
              <div className="flex items-center gap-1.5">
                <Wrench className="h-3.5 w-3.5 shrink-0 text-[#67e8f9]" />
                <h3 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#67e8f9] uppercase">
                  Street Repairs (Bug Fixes)
                </h3>
              </div>

              <button
                type="button"
                onClick={onOpenFullBugFixes}
                className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] font-semibold tracking-[0.1em] text-[#67e8f9] uppercase transition hover:text-[#eef2ff]"
              >
                <span>Full Bug Fixes</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <ul className="mt-2 divide-y divide-[rgba(34,211,238,0.16)] text-xs leading-relaxed text-[#eef2ff]/72">
              {LATEST_BUG_FIXES.map((fix, idx) => (
                <li key={idx} className="py-1.5 first:pt-0">
                  <span>{fix}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
};

interface UpdateNotesModalProps {
  open: boolean;
  onClose: () => void;
  menuScale?: number;
}

export const UpdateNotesModal: React.FC<UpdateNotesModalProps> = ({ open, onClose, menuScale = 1 }) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modalCardStyle: React.CSSProperties =
    menuScale === 1
      ? {}
      : {
          transform: `scale(${menuScale})`,
          transformOrigin: 'center center',
          maxWidth: `calc(96vw / ${menuScale})`,
          maxHeight: `calc(90dvh / ${menuScale})`,
        };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#05070f]/92 safe-pad sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-notes-modal-title"
    >
      <div
        style={modalCardStyle}
        onClick={(e) => e.stopPropagation()}
        className="horror-panel custom-scroll max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-4 text-left sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[rgba(103,232,249,0.18)] pb-3.5 sm:gap-4 sm:pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#ff5da2]" />
              <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-[#a5f3fc] uppercase">
                Shibuya Fog 渋谷霧
              </span>
              <span className="text-xs text-[#8fa3c8]/50" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-xs text-[#8fa3c8]">Shibuya Night Log 渋谷</span>
            </div>
            <h2
              id="update-notes-modal-title"
              className="mt-1.5 font-display text-lg tracking-[0.06em] text-[#eef2ff] sm:text-2xl"
            >
              {LATEST_UPDATE_HEADLINE}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close update notes"
            className="horror-btn-secondary inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-[rgba(103,232,249,0.14)]">
          {GAME_UPDATE_SECTIONS.map((section) => (
            <div key={section.id} className="py-4 first:pt-0 last:pb-0">
              <div className="inline-block border border-[rgba(255,93,162,0.2)] bg-[#16213c] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-[#a5f3fc] uppercase">
                {section.category}
              </div>
              <h3 className="mt-2 font-mono text-sm font-semibold tracking-wide text-[#ff5da2] sm:text-base">
                {section.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#8fa3c8] sm:text-sm">{section.summary}</p>
              <ul className="mt-3 divide-y divide-[rgba(103,232,249,0.08)] text-xs leading-relaxed text-[#eef2ff]/78 sm:text-sm">
                {section.changes.map((change, idx) => (
                  <li key={idx} className="py-2 first:pt-0">
                    <span>{change}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end border-t border-[rgba(103,232,249,0.18)] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="horror-btn-primary min-h-[44px] cursor-pointer px-5 py-2 font-mono text-xs font-semibold tracking-[0.14em] uppercase"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

interface BugFixesModalProps {
  open: boolean;
  onClose: () => void;
  menuScale?: number;
}

export const BugFixesModal: React.FC<BugFixesModalProps> = ({ open, onClose, menuScale = 1 }) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modalCardStyle: React.CSSProperties =
    menuScale === 1
      ? {}
      : {
          transform: `scale(${menuScale})`,
          transformOrigin: 'center center',
          maxWidth: `calc(96vw / ${menuScale})`,
          maxHeight: `calc(90dvh / ${menuScale})`,
        };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#05070f]/92 safe-pad sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bug-fixes-modal-title"
    >
      <div
        style={modalCardStyle}
        onClick={(e) => e.stopPropagation()}
        className="horror-panel custom-scroll max-h-[90dvh] w-full max-w-2xl overflow-y-auto border-[#0e7490]/55 p-4 text-left sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[rgba(34,211,238,0.28)] pb-3.5 sm:gap-4 sm:pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-[#67e8f9]" />
              <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-[#67e8f9] uppercase">
                Shibuya Fog 渋谷霧
              </span>
              <span className="text-xs text-[#8fa3c8]/50" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-xs text-[#8fa3c8]">Street Repairs Log</span>
            </div>
            <h2
              id="bug-fixes-modal-title"
              className="mt-1.5 font-display text-lg tracking-[0.06em] text-[#eef2ff] sm:text-2xl"
            >
              {BUG_FIX_HEADLINE}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bug fixes notes"
            className="horror-btn-secondary inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-[rgba(34,211,238,0.2)]">
          {BUG_FIX_SECTIONS.map((section) => (
            <div key={section.id} className="py-4 first:pt-0 last:pb-0">
              <div className="inline-block border border-[#0e7490]/45 bg-[#0e7490]/14 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-[#67e8f9] uppercase">
                {section.category}
              </div>
              <h3 className="mt-2 font-mono text-sm font-semibold tracking-wide text-[#eef2ff] sm:text-base">
                {section.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#8fa3c8] sm:text-sm">{section.summary}</p>
              <ul className="mt-3 divide-y divide-[rgba(34,211,238,0.12)] text-xs leading-relaxed text-[#eef2ff]/78 sm:text-sm">
                {section.changes.map((change, idx) => (
                  <li key={idx} className="py-2 first:pt-0">
                    <span>{change}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end border-t border-[rgba(34,211,238,0.25)] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] cursor-pointer border border-[#22d3ee] bg-[#155e75] px-5 py-2 font-mono text-xs font-semibold tracking-[0.14em] text-[#ffffff] uppercase transition hover:bg-[#0e7490]"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
