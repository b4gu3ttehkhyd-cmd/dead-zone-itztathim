import React from 'react';
import type { HudSnapshot } from '../game/config';
import {
  computeLowHpPanicMetrics,
  computeProximityStaticIntensity,
} from '../game/horrorAtmosphere';

interface HorrorAtmosphereOverlayProps {
  screen: HudSnapshot['screen'] | 'gate' | 'auth';
  hp: number;
  maxHp: number;
  nearestEnemyDist: number;
  horrorFlicker: number;
  localDowned: boolean;
}

/**
 * Pure compositor-only atmospheric horror screen layer (no backdrop-filter/blur).
 * Renders film grain, heavy corridor vignette, flickering menu sconce ambience,
 * proximity static interference when undead draw near, and low-HP vascular pulse.
 */
export const HorrorAtmosphereOverlay: React.FC<HorrorAtmosphereOverlayProps> = React.memo(({
  screen,
  hp,
  maxHp,
  nearestEnemyDist,
  horrorFlicker,
  localDowned,
}) => {
  const isPlaying = screen === 'playing';
  const showMenuFlicker = !isPlaying;

  const staticIntensity = isPlaying ? computeProximityStaticIntensity(nearestEnemyDist) : 0;
  const lowHp = isPlaying
    ? computeLowHpPanicMetrics(localDowned ? Math.min(hp, maxHp * 0.12) : hp, maxHp)
    : { active: false, intensity: 0, heartbeatBpm: 62, breathVolume: 0, vignetteOpacity: 0 };

  // Subtle dip when flashlight/corridor sconces stutter during tense moments
  const flickerDarken =
    isPlaying && horrorFlicker < 0.94 ? Math.min(0.28, (1 - horrorFlicker) * 0.48) : 0;

  // Dynamic heartbeat animation period scaled to current BPM
  const beatDurationSec = lowHp.active
    ? Math.max(0.46, Math.min(1.15, 60 / Math.max(60, lowHp.heartbeatBpm)))
    : 1.05;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[28] overflow-hidden"
    >
      {/* Subtle overhead flickering tungsten wall sconce light bleed on menu/auth/pause screens */}
      {showMenuFlicker && <div className="horror-flicker-ambience" />}

      {/* Darkening dip when flashlight stutters during close encounters */}
      {flickerDarken > 0.02 && (
        <div
          className="fixed inset-0 bg-[#030507]"
          style={{ opacity: Number(flickerDarken.toFixed(2)) }}
        />
      )}

      {/* Proximity analog static interference when undead/bosses close in */}
      {staticIntensity > 0.03 && (
        <div
          className="horror-static-overlay"
          style={{
            opacity: Number((staticIntensity * 0.52).toFixed(2)),
          }}
        />
      )}

      {/* Low-HP crimson vascular peripheral pulse */}
      {lowHp.active && (
        <div
          className="horror-low-hp-veins"
          style={{
            opacity: Number(Math.min(0.9, lowHp.vignetteOpacity + 0.12).toFixed(2)),
            animationDuration: `${beatDurationSec.toFixed(2)}s`,
          }}
        />
      )}

      {/* Lightweight static dark vignette framing the corridor/viewport */}
      <div
        className="horror-vignette"
        style={{
          opacity: isPlaying ? 0.82 : 0.72,
        }}
      />

      {/* Subtle static scanline texture on menus (skipped during 3D gameplay for max FPS) */}
      {!isPlaying && (
        <div
          className="horror-film-grain"
          style={{ opacity: 0.22 }}
        />
      )}
    </div>
  );
});
