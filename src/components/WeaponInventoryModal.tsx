import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Backpack,
  GripVertical,
  Plus,
  RotateCcw,
  Wrench,
  X,
} from 'lucide-react';
import {
  getWeaponMasteryRank,
  HudSnapshot,
  WEAPON_MASTERY_RANKS,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
} from '../game/config';
import type { DeadZoneEngine } from '../game/engine';
import {
  getHotbarKeyLabel,
  MAX_EQUIPPED_WEAPONS,
} from '../game/weaponInventory';

interface WeaponInventoryModalProps {
  hud: HudSnapshot;
  engine: DeadZoneEngine;
  menuScale: number;
}

interface DragPayload {
  weaponId: WeaponId;
  source: 'hotbar' | 'stash';
  fromIndex?: number;
}

const WEAPON_ROLE_LABEL: Record<WeaponId, string> = {
  p17: 'Sidearm',
  deagle: 'Heavy Pistol',
  carbine: 'Carbine',
  smg: 'SMG',
  shotgun: 'Shotgun',
  rifle: 'Assault Rifle',
  autoshotgun: 'Auto Shotgun',
  sniper: 'Precision',
  lmg: 'Heavy LMG',
  rpg: 'Explosive',
  railgun: 'Railgun',
  poopgun: 'Special',
  chickengun: 'Special',
  vineboom: 'Special',
  jupiter2011: 'Experimental',
  revolver: 'Revolver', mp5: 'SMG', p90: 'PDW', scar: 'Assault Rifle', pump870: 'Pump Shotgun', awm: 'Bolt Sniper', minigun: 'Minigun',
};

function formatActiveKeysSummary(count: number): string {
  if (count <= 1) return 'Key 1';
  if (count < MAX_EQUIPPED_WEAPONS) return `Keys 1–${count}`;
  return 'Keys 1–9, 0';
}

export const WeaponInventoryModal: React.FC<WeaponInventoryModalProps> = ({
  hud,
  engine,
  menuScale,
}) => {
  const [dragItem, setDragItem] = useState<DragPayload | null>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);
  const [hoverStash, setHoverStash] = useState(false);
  const [selected, setSelected] = useState<DragPayload | null>(null);

  const equipped = useMemo(
    () => hud.equippedHotbar.filter((id) => Boolean(hud.ownedWeapons[id])),
    [hud.equippedHotbar, hud.ownedWeapons]
  );

  const equippedSet = useMemo(() => new Set<WeaponId>(equipped), [equipped]);

  const unequippedOwned = useMemo(
    () => WEAPON_ORDER.filter((id) => Boolean(hud.ownedWeapons[id]) && !equippedSet.has(id)),
    [hud.ownedWeapons, equippedSet]
  );

  const ownedCount = equipped.length + unequippedOwned.length;
  const isCoop = Boolean(hud.coop.roomCode);
  const isFull = equipped.length >= MAX_EQUIPPED_WEAPONS;

  const menuCardStyle: React.CSSProperties | undefined =
    Math.abs(menuScale - 1) > 0.005
      ? { transform: `scale(${menuScale})`, transformOrigin: 'center center' }
      : undefined;

  const clearDrag = () => {
    setDragItem(null);
    setHoverSlot(null);
    setHoverStash(false);
  };

  const applyDropOnSlot = (payload: DragPayload, targetSlotIndex: number) => {
    if (payload.source === 'hotbar' && payload.fromIndex !== undefined) {
      if (targetSlotIndex < equipped.length) {
        if (payload.fromIndex !== targetSlotIndex) {
          engine.swapHotbarPositions(payload.fromIndex, targetSlotIndex);
        }
      } else if (payload.fromIndex !== equipped.length - 1) {
        // Dragged onto an empty slot past the end -> move to end of active hotbar
        engine.swapHotbarPositions(payload.fromIndex, equipped.length - 1);
      }
    } else {
      // Unequipped weapon dropped onto a numbered slot
      if (targetSlotIndex < equipped.length) {
        engine.equipToHotbarSlot(payload.weaponId, targetSlotIndex);
      } else {
        engine.equipToHotbarSlot(payload.weaponId);
      }
    }
    setSelected(null);
    clearDrag();
  };

  const applyDropOnStash = (payload: DragPayload) => {
    if (payload.source === 'hotbar') {
      engine.unequipFromHotbar(payload.weaponId);
    }
    setSelected(null);
    clearDrag();
  };

  const handleSlotClick = (slotIndex: number, weaponId: WeaponId | undefined) => {
    if (selected) {
      if (selected.source === 'hotbar' && selected.fromIndex === slotIndex) {
        // Clicking the already-selected equipped weapon puts it in hand and clears selection
        if (weaponId) engine.equipWeapon(weaponId);
        setSelected(null);
        return;
      }
      applyDropOnSlot(selected, slotIndex);
      return;
    }
    if (weaponId) {
      setSelected({ weaponId, source: 'hotbar', fromIndex: slotIndex });
    }
  };

  const handleStashWeaponClick = (weaponId: WeaponId) => {
    if (selected?.source === 'stash' && selected.weaponId === weaponId) {
      setSelected(null);
      return;
    }
    setSelected({ weaponId, source: 'stash' });
  };

  const handleStartDrag = (
    e: React.DragEvent<HTMLElement>,
    payload: DragPayload
  ) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', payload.weaponId);
    setDragItem(payload);
    setSelected(null);
  };

  const isDraggingFromHotbar = dragItem?.source === 'hotbar';

  return (
    <div
      className="dz-horror-corridor safe-pad fixed inset-0 z-30 flex items-center justify-center bg-[#070a0c]/92 sm:p-4"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div
        style={menuCardStyle}
        className="flex max-h-[94dvh] w-full max-w-5xl select-none flex-col border border-[rgba(188,198,194,0.28)] bg-[#0a0e11]/98 p-3.5 shadow-2xl sm:p-5"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(188,198,194,0.18)] pb-3">
          <div className="flex items-center gap-3">
            <div className="hidden h-10 w-10 items-center justify-center border border-[#9e2222]/60 bg-[#11171b] text-[#c95656] sm:flex">
              <Backpack className="h-5 w-5" />
            </div>
            <div>
              <h2 className="dz-hero-shadow-sm font-display text-xl tracking-wider text-[#e4e1d6] sm:text-2xl">
                WEAPON INVENTORY
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] tabular-nums text-[#e4e1d6]/65">
                <span>
                  Equipped{' '}
                  <strong className="text-[#e4e1d6]">
                    {equipped.length}/{MAX_EQUIPPED_WEAPONS}
                  </strong>
                </span>
                <span className="text-[#e4e1d6]/30">·</span>
                <span>
                  Owned <strong className="text-[#e4e1d6]">{ownedCount}</strong>
                </span>
                <span className="text-[#e4e1d6]/30">·</span>
                <span className={isCoop ? 'font-bold text-[#b4d1c2]' : 'font-bold text-[#c95656]'}>
                  {isCoop ? 'Co-op Live — Match Active' : 'Game Paused'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hud.toast && (
              <div className="border border-[#9e2222]/60 bg-[#9e2222]/15 px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#e4e1d6]">
                {hud.toast}
              </div>
            )}
            <button
              type="button"
              onClick={() => engine.openShop()}
              className="flex min-h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap border border-[rgba(188,198,194,0.28)] bg-[#11171b] px-3 py-1.5 font-mono text-[11px] font-bold tracking-[0.08em] text-[#e4e1d6] uppercase transition hover:border-[#9e2222] hover:text-[#f2efe4]"
            >
              <Wrench className="h-3.5 w-3.5 text-[#c95656]" />
              <span>Armory [B]</span>
            </button>
            <button
              type="button"
              onClick={() => {
                engine.resetHotbarOrder();
                setSelected(null);
              }}
              disabled={ownedCount <= 1}
              title="Reset hotbar to default weapon order"
              className="flex min-h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap border border-[rgba(188,198,194,0.24)] bg-[#11171b] px-3 py-1.5 font-mono text-[11px] font-bold tracking-[0.08em] text-[#e4e1d6]/80 uppercase transition hover:border-[rgba(188,198,194,0.45)] hover:text-[#e4e1d6] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() => engine.resumeGame()}
              className="min-h-[40px] cursor-pointer whitespace-nowrap border border-[#4c7c66] bg-[#365b4a] px-4 py-1.5 font-mono text-xs font-bold tracking-[0.1em] text-[#f2efe4] uppercase transition hover:bg-[#43705b]"
            >
              Resume {hud.isMobile ? '' : '[`]'}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="mt-3.5 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {/* SECTION 1: Active Hotbar Slots (1..9, 0) */}
          <section>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <h3 className="font-mono text-xs font-bold tracking-[0.14em] text-[#e4e1d6] uppercase">
                  Equipped Hotbar Layout
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-[#b4d1c2]">
                  {formatActiveKeysSummary(equipped.length)} shown on HUD
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#e4e1d6]/55">
                {selected
                  ? `Selected ${WEAPONS[selected.weaponId].shortName} — click any number slot to place or swap`
                  : 'Drag any weapon onto a number slot to set its hotkey'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {Array.from({ length: MAX_EQUIPPED_WEAPONS }, (_, slotIdx) => {
                const keyLabel = getHotbarKeyLabel(slotIdx);
                const weaponId = equipped[slotIdx];
                const isOccupied = Boolean(weaponId);
                const isActiveInHand = weaponId === hud.currentWeapon;
                const isDropHover = hoverSlot === slotIdx;
                const isBeingDragged =
                  dragItem?.source === 'hotbar' && dragItem.fromIndex === slotIdx;
                const isSelectedSlot =
                  selected?.source === 'hotbar' && selected.fromIndex === slotIdx;
                const isNextOpenSlot = !isOccupied && slotIdx === equipped.length;

                if (weaponId) {
                  const w = WEAPONS[weaponId];
                  const mag = hud.weaponAmmo[weaponId] ?? 0;
                  const reserve = hud.weaponReserve[weaponId] ?? 0;
                  const mRank = WEAPON_MASTERY_RANKS[getWeaponMasteryRank(hud.stats.weaponKills?.[weaponId] ?? 0)];
                  const canUnequip = equipped.length > 1;

                  return (
                    <div
                      key={`slot-${slotIdx}`}
                      draggable
                      onDragStart={(e) =>
                        handleStartDrag(e, {
                          weaponId,
                          source: 'hotbar',
                          fromIndex: slotIdx,
                        })
                      }
                      onDragEnd={clearDrag}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (hoverSlot !== slotIdx) setHoverSlot(slotIdx);
                      }}
                      onDragLeave={() => {
                        if (hoverSlot === slotIdx) setHoverSlot(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragItem) {
                          applyDropOnSlot(dragItem, slotIdx);
                        }
                      }}
                      onClick={() => handleSlotClick(slotIdx, weaponId)}
                      className={`group relative flex min-h-[104px] cursor-grab flex-col justify-between border p-2.5 transition active:cursor-grabbing ${
                        isDropHover
                          ? 'border-[#c95656] bg-[#9e2222]/25'
                          : isSelectedSlot
                            ? 'border-[#c95656] bg-[#9e2222]/18'
                            : isActiveInHand
                              ? 'border-[#4c7c66] bg-[#11171b]'
                              : 'border-[rgba(188,198,194,0.24)] bg-[#11171b] hover:border-[rgba(188,198,194,0.46)]'
                      } ${isBeingDragged ? 'opacity-45' : ''}`}
                    >
                      {/* Top row: Hotkey number + Unequip */}
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex h-6 min-w-[24px] items-center justify-center border px-1 font-mono text-xs font-black tabular-nums ${
                              isDropHover || isSelectedSlot
                                ? 'border-[#c95656] bg-[#9e2222] text-[#f2efe4]'
                                : isActiveInHand
                                  ? 'border-[#4c7c66] bg-[#365b4a]/40 text-[#b4d1c2]'
                                  : 'border-[rgba(188,198,194,0.26)] bg-[#070a0c] text-[#c95656]'
                            }`}
                          >
                            {keyLabel}
                          </span>
                          <GripVertical className="h-3.5 w-3.5 text-[#e4e1d6]/30 transition group-hover:text-[#e4e1d6]/65" />
                          {isActiveInHand && (
                            <span className="font-mono text-[9px] font-bold tracking-[0.08em] text-[#b4d1c2] uppercase">
                              Active
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!canUnequip}
                          title={canUnequip ? `Unequip ${w.shortName}` : 'Keep at least 1 weapon equipped'}
                          onClick={(e) => {
                            e.stopPropagation();
                            engine.unequipFromHotbar(weaponId);
                            if (selected?.weaponId === weaponId) setSelected(null);
                          }}
                          className="flex h-6 w-6 cursor-pointer items-center justify-center border border-transparent text-[#e4e1d6]/45 transition hover:border-[#9e2222]/70 hover:bg-[#9e2222]/20 hover:text-[#f2efe4] disabled:cursor-not-allowed disabled:opacity-25"
                          aria-label={`Unequip ${w.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Middle: Weapon name & class */}
                      <div className="mt-1.5">
                        <div className="truncate font-display text-sm tracking-wide text-[#e4e1d6]">
                          {w.shortName}
                        </div>
                        <div className="truncate font-mono text-[10px] text-[#e4e1d6]/50">
                          {WEAPON_ROLE_LABEL[weaponId]}
                        </div>
                      </div>

                      {/* Bottom: Ammo & Mastery */}
                      <div className="mt-1.5 flex items-center justify-between border-t border-[rgba(188,198,194,0.10)] pt-1 font-mono text-[10px] tabular-nums">
                        <span className="text-[#e4e1d6]/70">
                          {mag}
                          <span className="text-[#e4e1d6]/35">/{reserve}</span>
                        </span>
                        {mRank.rank > 0 ? (
                          <span className="text-[9px] font-bold" style={{ color: mRank.color }}>
                            ★{mRank.roman}
                          </span>
                        ) : (
                          <span className="text-[9px] text-[#e4e1d6]/30">
                            {slotIdx === 9 ? 'Slot 10' : `Slot ${slotIdx + 1}`}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                }

                // Empty hotbar slot (hidden on HUD until filled)
                return (
                  <div
                    key={`slot-${slotIdx}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (hoverSlot !== slotIdx) setHoverSlot(slotIdx);
                    }}
                    onDragLeave={() => {
                      if (hoverSlot === slotIdx) setHoverSlot(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragItem) {
                        applyDropOnSlot(dragItem, slotIdx);
                      }
                    }}
                    onClick={() => handleSlotClick(slotIdx, undefined)}
                    className={`flex min-h-[104px] flex-col justify-between border border-dashed p-2.5 transition ${
                      isDropHover
                        ? 'border-[#c95656] bg-[#9e2222]/20 text-[#f2efe4]'
                        : selected
                          ? 'cursor-pointer border-[rgba(188,198,194,0.34)] bg-[#0d1317] hover:border-[#c95656] hover:bg-[#9e2222]/15'
                          : 'border-[rgba(188,198,194,0.16)] bg-[#070a0c]/75'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 min-w-[24px] items-center justify-center border px-1 font-mono text-xs font-bold tabular-nums ${
                          isDropHover
                            ? 'border-[#c95656] bg-[#9e2222] text-[#f2efe4]'
                            : 'border-[rgba(188,198,194,0.16)] bg-[#0a0e11] text-[#e4e1d6]/35'
                        }`}
                      >
                        {keyLabel}
                      </span>
                      <span className="font-mono text-[9px] text-[#e4e1d6]/30">
                        {slotIdx === 9 ? 'Slot 10' : `Slot ${slotIdx + 1}`}
                      </span>
                    </div>
                    <div className="my-auto py-2 text-center font-mono text-[10px] text-[#e4e1d6]/35">
                      {isDropHover
                        ? `Assign to Key ${getHotbarKeyLabel(Math.min(slotIdx, equipped.length))}`
                        : isNextOpenSlot
                          ? 'Drop weapon here'
                          : 'Hidden on HUD'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* SECTION 2: Unequipped Weapon Stash (also acts as Unequip drop zone) */}
          <section
            onDragOver={(e) => {
              if (!isDraggingFromHotbar) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (!hoverStash) setHoverStash(true);
            }}
            onDragLeave={() => {
              if (hoverStash) setHoverStash(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragItem && dragItem.source === 'hotbar') {
                applyDropOnStash(dragItem);
              } else {
                clearDrag();
              }
            }}
            className={`border p-3 transition ${
              hoverStash && isDraggingFromHotbar
                ? 'border-[#c95656] bg-[#9e2222]/20'
                : isDraggingFromHotbar
                  ? 'border-dashed border-[rgba(201,86,86,0.55)] bg-[#0d1216]'
                  : 'border-[rgba(188,198,194,0.18)] bg-[#070a0c]/85'
            }`}
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowDownToLine
                  className={`h-4 w-4 ${
                    hoverStash && isDraggingFromHotbar ? 'text-[#f2efe4]' : 'text-[#c95656]'
                  }`}
                />
                <h3 className="font-mono text-xs font-bold tracking-[0.14em] text-[#e4e1d6] uppercase">
                  Unequipped Weapons ({unequippedOwned.length})
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#e4e1d6]/55">
                {hoverStash && isDraggingFromHotbar
                  ? 'Release to unequip weapon from hotbar'
                  : isDraggingFromHotbar
                    ? 'Drop here to unequip from hotbar'
                    : isFull
                      ? 'Hotbar full (10/10) — drag onto a numbered slot to swap'
                      : 'Drag onto a numbered slot above or click + Equip'}
              </span>
            </div>

            {unequippedOwned.length === 0 ? (
              <div className="flex min-h-[76px] items-center justify-center border border-dashed border-[rgba(188,198,194,0.14)] bg-[#0a0e11]/60 px-4 py-4 text-center font-mono text-xs text-[#e4e1d6]/45">
                {hoverStash && isDraggingFromHotbar
                  ? `Drop ${dragItem ? WEAPONS[dragItem.weaponId].name : 'weapon'} here to unequip`
                  : 'All owned weapons are currently equipped. Drag any hotbar slot here or click × to unequip.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {unequippedOwned.map((id) => {
                  const w = WEAPONS[id];
                  const mag = hud.weaponAmmo[id] ?? 0;
                  const reserve = hud.weaponReserve[id] ?? 0;
                  const mRank = WEAPON_MASTERY_RANKS[getWeaponMasteryRank(hud.stats.weaponKills?.[id] ?? 0)];
                  const isSelectedStash =
                    selected?.source === 'stash' && selected.weaponId === id;
                  const isDragged =
                    dragItem?.source === 'stash' && dragItem.weaponId === id;

                  return (
                    <div
                      key={id}
                      draggable
                      onDragStart={(e) =>
                        handleStartDrag(e, { weaponId: id, source: 'stash' })
                      }
                      onDragEnd={clearDrag}
                      onClick={() => handleStashWeaponClick(id)}
                      className={`group flex cursor-grab items-center justify-between gap-2 border p-2.5 transition active:cursor-grabbing ${
                        isSelectedStash
                          ? 'border-[#c95656] bg-[#9e2222]/18'
                          : 'border-[rgba(188,198,194,0.20)] bg-[#11171b] hover:border-[rgba(188,198,194,0.42)]'
                      } ${isDragged ? 'opacity-45' : ''}`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <GripVertical className="h-4 w-4 shrink-0 text-[#e4e1d6]/30 transition group-hover:text-[#e4e1d6]/65" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-display text-sm tracking-wide text-[#e4e1d6]">
                              {w.shortName}
                            </span>
                            {mRank.rank > 0 && (
                              <span
                                className="shrink-0 font-mono text-[9px] font-bold"
                                style={{ color: mRank.color }}
                              >
                                ★{mRank.roman}
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[10px] tabular-nums text-[#e4e1d6]/50">
                            {WEAPON_ROLE_LABEL[id]} · {mag}/{reserve}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isFull) {
                            setSelected({ weaponId: id, source: 'stash' });
                          } else {
                            engine.equipToHotbarSlot(id);
                            setSelected(null);
                          }
                        }}
                        className={`flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap border px-2.5 py-1 font-mono text-[10px] font-bold tracking-[0.06em] uppercase transition ${
                          isFull
                            ? 'border-[rgba(188,198,194,0.24)] bg-[#0a0e11] text-[#e4e1d6]/70 hover:border-[#c95656] hover:text-[#e4e1d6]'
                            : 'border-[#4c7c66]/70 bg-[#365b4a]/35 text-[#b4d1c2] hover:bg-[#365b4a] hover:text-[#f2efe4]'
                        }`}
                      >
                        <Plus className="h-3 w-3" />
                        <span>{isFull ? 'Swap' : 'Equip'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Footer Hint */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(188,198,194,0.14)] pt-2.5 font-mono text-[10px] text-[#e4e1d6]/50">
          <span>
            Hotbar automatically compacts to 1–N based on equipped weapons · Max 10 equipped
          </span>
          <span>Press [`] or [Esc] to return</span>
        </div>
      </div>
    </div>
  );
};
