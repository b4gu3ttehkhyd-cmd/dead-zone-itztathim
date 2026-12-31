import type {
  AmmoModId,
  ArmorId,
  CamoId,
  MapStage,
  PlayerTitleId,
  RandomEventId,
  RandomEventState,
  SavedCoopPlayerSnapshot,
  WeaponId,
  ZombieTypeKey,
} from './config';

export const SWAT_BADGE_COLORS = [0x38bdf8, 0x34d399, 0xfbbf24, 0xf472b6] as const;

export interface MultiplayerPlayerSummary {
  id: string;
  name: string;
  titleId?: PlayerTitleId | null;
  titleIds?: PlayerTitleId[];
  slotIndex: number;
  badgeColor: number;
  isHost: boolean;
  ready: boolean;
  alive: boolean;
  downed: boolean;
  hp: number;
  maxHp: number;
  kills: number;
  headshots?: number;
  credits?: number;
  score: number;
  weapon: WeaponId;
}

export interface MultiplayerPauseInfo {
  id: string;
  name: string;
}

export interface CoopChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  badgeColor: number;
  isHost?: boolean;
  isSystem?: boolean;
  text: string;
  timestamp: number;
}

export interface MultiplayerLobbyState {
  connected: boolean;
  connecting: boolean;
  error: string | null;
  roomCode: string | null;
  selfId: string | null;
  selfName: string;
  isHost: boolean;
  inGame: boolean;
  pausedBy: MultiplayerPauseInfo | null;
  players: MultiplayerPlayerSummary[];
}

export interface RemotePlayerNetState {
  id: string;
  seq?: number;
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  yaw: number;
  pitch: number;
  weapon: WeaponId;
  camoId?: CamoId;
  armorId: ArmorId;
  hp: number;
  maxHp: number;
  downed: boolean;
  walking: boolean;
  reloading: boolean;
  melee?: boolean;
  gender?: 'male' | 'female';
  kills: number;
  headshots?: number;
  credits?: number;
  score: number;
}

export interface NetZombieSnap {
  id: number;
  t: ZombieTypeKey;
  x: number;
  y: number;
  z: number;
  ry: number;
  vx?: number;
  vz?: number;
  hp: number;
  mhp: number;
  enraged?: boolean;
  slow?: boolean;
  burn?: boolean;
  stun?: boolean;
  atk?: boolean;
}

export interface NetDoorSnap {
  idx: number;
  open: boolean;
  broken: boolean;
  hp: number;
  mhp: number;
  lv: number;
  dir?: 1 | -1;
}

export interface NetPickupSnap {
  id: number;
  t: 'medkit' | 'rapid' | 'instakill' | 'double' | 'nuke' | 'ammo' | 'loot';
  x: number;
  z: number;
}

export interface NetTurretSnap {
  id: string;
  ownerId: string;
  x: number;
  z: number;
  ry: number;
  heat: number;
  overheated: boolean;
  mapStage: MapStage;
}

export interface NetMineSnap {
  id: string;
  ownerId: string;
  x: number;
  z: number;
  mapStage: MapStage;
}

export interface NetBarricadeSnap {
  id: string;
  ownerId: string;
  x: number;
  z: number;
  ry: number;
  hp: number;
  maxHp: number;
  mapStage: MapStage;
}

export interface NetHealingTurretSnap {
  id: string;
  ownerId: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  disabled: boolean;
  mapStage: MapStage;
}

export interface WorldSnapshotPayload {
  seq?: number;
  wave: number;
  mapStage: MapStage;
  mapPrepTimer?: number;
  queuedToSpawn: number;
  zombies: NetZombieSnap[];
  doors?: NetDoorSnap[];
  pickups?: NetPickupSnap[];
  turrets?: NetTurretSnap[];
  mines?: NetMineSnap[];
  healingTurrets?: NetHealingTurretSnap[];
  barricades?: NetBarricadeSnap[];
  teamPoints?: number;
  weather?: { kind: 'clear'|'fog'|'rain'|'storm'|'snow'; seed: number; intensity: number; windX: number; windZ: number; startedAtWave: number };
  timeFrozen?: boolean;
  randomEvent?: RandomEventState | null;
  teamGameOver: boolean;
  boss: { name: string; hp: number; maxHp: number; enraged: boolean } | null;
  objective?: {
    wave: number;
    kind: string;
    title: string;
    target: number;
    reward: number;
    winnerName: string | null;
    failed: boolean;
    timeLeftSec?: number;
    timeLimitSec?: number;
  } | null;
}

export interface ShootFxPayload {
  seq?: number;
  fromId?: string;
  kind: 'bullet' | 'railgun' | 'rpg' | 'poop' | 'chicken' | 'vineboom' | 'jupiter' | 'grenade' | 'melee' | 'emp' | 'acid' | 'turret' | 'shockwave' | 'lightning';
  start: [number, number, number];
  end: [number, number, number];
  color: number;
  radius?: number;
  charge?: number;
  turretId?: string;
}

export type AdminWorldActionPayload =
  | { kind: 'jump_wave'; wave: number }
  | { kind: 'switch_map'; mapStage: MapStage }
  | { kind: 'repair_doors' }
  | { kind: 'kill_all'; clearWaveQueue: boolean }
  | { kind: 'spawn_zombie'; zombieType: ZombieTypeKey; count: number }
  | { kind: 'freeze_zombies'; enabled: boolean }
  | { kind: 'random_event'; eventId?: RandomEventId }
  | { kind: 'nuke' }
  | { kind: 'fail_mission' };

export type AdminPlayerGiftPayload =
  | { kind: 'credits'; amount: number }
  | { kind: 'score'; amount: number }
  | { kind: 'god_mode'; enabled: boolean }
  | { kind: 'flight'; enabled: boolean }
  | { kind: 'speed'; mult: number }
  | { kind: 'zero_cooldowns'; enabled: boolean }
  | { kind: 'infinite_ammo'; enabled: boolean }
  | { kind: 'one_hit_kill'; enabled: boolean }
  | { kind: 'heal_revive' }
  | { kind: 'max_gear' }
  | { kind: 'powerup'; powerup: Exclude<NetPickupSnap['t'], 'loot'> }
  | { kind: 'godlike_bundle' }
  | { kind: 'revoke_powers' };

export type ClientToServerMsg =
  | { type: 'room:create'; name: string; titleId?: PlayerTitleId | null; titleIds?: PlayerTitleId[]; gameUpdate?: number }
  | { type: 'room:join'; code?: string; name: string; titleId?: PlayerTitleId | null; titleIds?: PlayerTitleId[]; gameUpdate?: number }
  | { type: 'room:title'; titleId: PlayerTitleId | null; titleIds?: PlayerTitleId[] }
  | { type: 'room:leave' }
  | { type: 'room:ready'; ready: boolean }
  | { type: 'match:start' }
  | { type: 'match:return_lobby' }
  | { type: 'match:pause'; paused: boolean }
  | { type: 'player:state'; state: Omit<RemotePlayerNetState, 'id'> }
  | { type: 'combat:shoot_fx'; fx: ShootFxPayload }
  | {
      type: 'combat:hit_zombie';
      zombieId: number;
      dmg: number;
      isHeadshot: boolean;
      hitPt: [number, number, number];
      ammoMod: AmmoModId;
      knockback?: [number, number];
    }
  | {
      type: 'combat:zombie_died';
      zombieId: number;
      isHeadshot: boolean;
      isExplosion: boolean;
      fromX: number;
      fromZ: number;
    }
  | {
      type: 'combat:explosion_req';
      pos: [number, number, number];
      radius: number;
      maxDamage: number;
      colorHex: number;
      empStun?: boolean;
    }
  | {
      type: 'combat:reward';
      targetId: string;
      credits: number;
      score: number;
      isKill: boolean;
      isHeadshot: boolean;
      isClose?: boolean;
    }
  | { type: 'player:damage'; targetId: string; dmg: number; sx: number; sz: number }
  | { type: 'player:revive_tick'; targetId: string; progress: number; complete: boolean }
  | { type: 'door:action'; doorIdx: number; action: 'toggle' | 'upgrade' }
  | { type: 'wave:rush' }
  | { type: 'pickup:claim'; pickupId: number }
  | { type: 'pickup:granted'; targetId: string; kind: NetPickupSnap['t'] }
  | { type: 'admin:grant_player'; targetId: string; gift: AdminPlayerGiftPayload }
  | { type: 'admin:world_action'; action: AdminWorldActionPayload }
  | { type: 'coop:time_freeze'; duration: number }
  | { type: 'deploy:placed'; id?: string; kind: 'mine' | 'turret' | 'healingTurret' | 'barricade'; x: number; z: number; ry?: number; mapStage: MapStage }
  | { type: 'deploy:removed'; id: string; kind: 'mine' | 'turret' | 'healingTurret' | 'barricade' }
  | { type: 'deploy:repair'; id: string; kind: 'barricade' }
  | { type: 'objective:claim'; wave: number }
  | { type: 'coop:ammo_bought'; buyerName: string }
  | {
      type: 'combat:team_credit';
      credits: number;
      excludeId?: string;
      fromKillerName?: string;
      isBoss?: boolean;
      bossName?: string;
    }
  | { type: 'combat:acid_spit'; start: [number, number, number]; vel: [number, number, number] }
  | { type: 'coop:player_loadout'; loadout: SavedCoopPlayerSnapshot; restored?: boolean }
  | { type: 'coop:restore_player'; targetId: string; loadout: SavedCoopPlayerSnapshot }
  | { type: 'coop:chat'; text: string; clientMsgId?: string }
  | { type: 'world:snapshot'; snapshot: WorldSnapshotPayload };

export type ServerToClientMsg =
  | { type: 'welcome'; selfId: string }
  | {
      type: 'room:state';
      roomCode: string;
      selfId: string;
      inGame: boolean;
      pausedBy: MultiplayerPauseInfo | null;
      players: MultiplayerPlayerSummary[];
      hostUpdate?: number;
    }
  | {
      type: 'room:error';
      message: string;
      reasonCode?: 'version_mismatch';
      requiredUpdate?: number;
      hostUpdate?: number;
    }
  | {
      type: 'match:started';
      roomCode: string;
      pausedBy: MultiplayerPauseInfo | null;
      players: MultiplayerPlayerSummary[];
    }
  | {
      type: 'match:lobby';
      roomCode: string;
      pausedBy: MultiplayerPauseInfo | null;
      players: MultiplayerPlayerSummary[];
    }
  | { type: 'match:pause'; paused: boolean; pausedBy: MultiplayerPauseInfo | null }
  | { type: 'match:mission_failed'; reason: string }
  | { type: 'player:state'; state: RemotePlayerNetState }
  | { type: 'combat:shoot_fx'; fromId: string; fx: ShootFxPayload }
  | {
      type: 'combat:hit_zombie';
      fromId: string;
      zombieId: number;
      dmg: number;
      isHeadshot: boolean;
      hitPt: [number, number, number];
      ammoMod: AmmoModId;
      knockback?: [number, number];
    }
  | {
      type: 'combat:zombie_died';
      zombieId: number;
      isHeadshot: boolean;
      isExplosion: boolean;
      fromX: number;
      fromZ: number;
    }
  | {
      type: 'combat:explosion_req';
      fromId: string;
      pos: [number, number, number];
      radius: number;
      maxDamage: number;
      colorHex: number;
      empStun?: boolean;
    }
  | { type: 'combat:reward'; credits: number; score: number; isKill: boolean; isHeadshot: boolean; isClose?: boolean }
  | { type: 'player:damage'; dmg: number; sx: number; sz: number }
  | { type: 'player:revive_tick'; fromId: string; fromName: string; targetId: string; progress: number; complete: boolean }
  | { type: 'door:action'; fromId: string; doorIdx: number; action: 'toggle' | 'upgrade' }
  | { type: 'wave:rush'; fromId: string }
  | { type: 'pickup:claim'; fromId: string; pickupId: number }
  | { type: 'pickup:granted'; kind: NetPickupSnap['t']; byName?: string }
  | { type: 'admin:grant_player'; fromName: string; gift: AdminPlayerGiftPayload }
  | { type: 'admin:world_action'; fromName: string; action: AdminWorldActionPayload }
  | { type: 'coop:time_freeze'; fromId: string; fromName: string; duration: number }
  | { type: 'deploy:placed'; fromId: string; id?: string; kind: 'mine' | 'turret' | 'healingTurret' | 'barricade'; x: number; z: number; ry?: number; mapStage: MapStage }
  | { type: 'deploy:removed'; fromId: string; id: string; kind: 'mine' | 'turret' | 'healingTurret' | 'barricade' }
  | { type: 'deploy:repair'; fromId: string; id: string; kind: 'barricade' }
  | { type: 'coop:ammo_share'; fromId: string; buyerName: string }
  | {
      type: 'combat:team_credit';
      credits: number;
      fromKillerName?: string;
      isBoss?: boolean;
      bossName?: string;
    }
  | { type: 'objective:won'; wave: number; winnerId: string; winnerName: string }
  | { type: 'combat:acid_spit'; start: [number, number, number]; vel: [number, number, number] }
  | { type: 'coop:player_loadout'; fromId: string; loadout: SavedCoopPlayerSnapshot; restored?: boolean }
  | { type: 'coop:restore_player'; loadout: SavedCoopPlayerSnapshot }
  | { type: 'coop:chat'; message: CoopChatMessage }
  | { type: 'coop:chat_history'; messages: CoopChatMessage[] }
  | { type: 'world:snapshot'; snapshot: WorldSnapshotPayload };
