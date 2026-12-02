import * as THREE from 'three';
import type { CamoId, MapStage, ZombieTypeKey } from './config';
import { OPERATOR_VISUAL_SPECS, SECTOR_SIM_THEMES, SPECTER_VISUAL_SPECS, type OperatorRole } from './tacticalTheme';

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repX = 1,
  repY = repX
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (repX !== 1 || repY !== 1) tex.repeat.set(repX, repY);
  return tex;
}

export function createBloomSpriteTexture(inner: string, outer: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, inner.replace('1)', '0.45)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const BLOOM_TEXTURES = {
  red: createBloomSpriteTexture('rgba(255,60,60,1)', 'rgba(255,0,0,0)'),
  green: createBloomSpriteTexture('rgba(52,211,153,1)', 'rgba(16,185,129,0)'),
  cyan: createBloomSpriteTexture('rgba(56,189,248,1)', 'rgba(14,165,233,0)'),
  amber: createBloomSpriteTexture('rgba(251,191,36,1)', 'rgba(245,158,11,0)'),
  purple: createBloomSpriteTexture('rgba(217,70,239,1)', 'rgba(168,85,247,0)'),
  chalk: createBloomSpriteTexture('rgba(253,234,234,1)', 'rgba(230,46,46,0)'),
};

export function createBloomHalo(tex: THREE.Texture, scale = 1.5, opacity = 0.72): THREE.Sprite {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sp.scale.set(scale, scale, 1);
  return sp;
}

export function createGrassTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#142014';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 42; i++) {
        const gx = Math.random() * w;
        const gy = Math.random() * h;
        const r = 20 + Math.random() * 52;
        const g = ctx.createRadialGradient(gx, gy, 3, gx, gy, r);
        g.addColorStop(0, i % 3 === 0 ? 'rgba(38,56,28,0.45)' : 'rgba(22,19,14,0.38)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 3600; i++) {
        ctx.fillStyle = i % 4 === 0 ? '#233b1d' : i % 4 === 1 ? '#1a2d17' : i % 4 === 2 ? '#2c3d20' : '#0f180e';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 5 + Math.random() * 4);
      }
    },
    22
  );
}

export function createRoadTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#191e26';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3200; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#272f3b' : i % 3 === 1 ? '#1f2630' : '#11151b';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Subtle weathered asphalt tar seams
      ctx.strokeStyle = 'rgba(9,11,15,0.65)';
      ctx.lineWidth = 1.5;
      for (let c = 0; c < 6; c++) {
        let cx = 24 + Math.random() * (w - 48);
        let cy = Math.random() * h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 5; s++) {
          cx += (Math.random() - 0.5) * 32;
          cy += 12 + Math.random() * 24;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
      // Side road lines
      ctx.fillStyle = 'rgba(226,232,240,0.45)';
      ctx.fillRect(14, 0, 6, h);
      ctx.fillRect(w - 20, 0, 6, h);
      // Dashed yellow centerline
      ctx.fillStyle = '#eab308';
      for (let y = 20; y < h; y += 84) ctx.fillRect(w / 2 - 4, y, 8, 46);
    },
    1,
    12
  );
}

export function createHouseWallTexture(baseHex = '#475569', mortarHex = '#1e293b'): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = mortarHex;
      ctx.fillRect(0, 0, w, h);
      const rows = 10;
      const cols = 4;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          ctx.fillStyle = baseHex;
          ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
    },
    2
  );
}

export function createRoofShingleTexture(shingleHex = '#1e293b'): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 18) {
        const off = ((y / 18) % 2) * 18;
        for (let x = -18; x < w + 18; x += 36) {
          ctx.fillStyle = shingleHex;
          ctx.fillRect(x + off + 1, y + 1, 34, 15);
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(x + off + 1, y + 1, 34, 3);
        }
      }
    },
    3
  );
}

export function createInteriorFloorTexture(c1 = '#3b2818', c2 = '#2c1d11'): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 24) {
        ctx.fillStyle = y % 48 === 0 ? c1 : c2;
        ctx.fillRect(0, y, w, 22);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(0, y + 22, w, 2);
      }
    },
    4
  );
}

export function createCrateTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6b4c2a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3b2713';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(w - 16, h - 16);
    ctx.moveTo(w - 16, 16);
    ctx.lineTo(16, h - 16);
    ctx.stroke();
  });
}

export function createHazardTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#09090b';
      for (let i = -w; i < w * 2; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 16, 0);
        ctx.lineTo(i - w + 16, h);
        ctx.lineTo(i - w, h);
        ctx.closePath();
        ctx.fill();
      }
    },
    3
  );
}

export function createReactorGroundTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#0b0f0d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, x);
        ctx.lineTo(w, x);
        ctx.stroke();
      }
      for (let i = 0; i < 45; i++) {
        const gx = Math.random() * w;
        const gy = Math.random() * h;
        const r = 16 + Math.random() * 44;
        const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, r);
        g.addColorStop(0, Math.random() > 0.65 ? 'rgba(22,101,52,0.34)' : 'rgba(24,24,27,0.5)');
        g.addColorStop(1, 'rgba(11,15,13,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = i % 2 ? '#141c18' : '#060907';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    },
    22
  );
}

export function createIndustrialRoadTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = (y / 32) % 2 === 0 ? '#eab308' : '#09090b';
        ctx.fillRect(0, y, 16, 32);
        ctx.fillRect(w - 16, y, 16, 32);
      }
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      for (let y = 0; y < h; y += 16) {
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.lineTo(w - 20, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#22c55e';
      for (let y = 24; y < h; y += 64) ctx.fillRect(w / 2 - 3, y, 6, 28);
    },
    1,
    14
  );
}

export function createCorrugatedMetalTexture(baseHex = '#1e3a5f'): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 12) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x, 0, 5, h);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + 5, 0, 3, h);
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.72)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });
}

export function createLabTileTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      for (let i = 0; i <= w; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(0, h - 22, w, 10);
    },
    3
  );
}

export function createCitadelFloorTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.strokeStyle = 'rgba(14,165,233,0.38)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = 'rgba(56,189,248,0.12)';
      ctx.fillRect(120, 120, 16, 16);
    },
    20
  );
}

export function createCitadelCorridorTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(10, 0, 8, h);
      ctx.fillRect(w - 18, 0, 8, h);
      ctx.strokeStyle = 'rgba(56,189,248,0.22)';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(22, y);
        ctx.lineTo(w - 22, y);
        ctx.stroke();
      }
      // Brushed alloy center seam & micro-rivets
      ctx.fillStyle = 'rgba(148,163,184,0.12)';
      ctx.fillRect(w / 2 - 4, 0, 8, h);
    },
    1,
    12
  );
}

export function createObsidianFloorTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#0d0912';
      ctx.fillRect(0, 0, w, h);
      // Basalt fracture grain
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(249,115,22,0.05)' : 'rgba(255,255,255,0.035)';
        ctx.fillRect((i * 73) % w, (i * 139) % h, 2, 2);
      }
      // Heavy interlocking dark basalt armor plates with glowing crimson-amber seams
      ctx.strokeStyle = '#1f162a';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.strokeStyle = 'rgba(249,115,22,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = 'rgba(244,63,94,0.14)';
      ctx.fillRect(w / 2 - 10, h / 2 - 10, 20, 20);
      ctx.strokeStyle = 'rgba(251,146,60,0.22)';
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(18, h / 2);
      ctx.moveTo(w - 18, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    18
  );
}

export function createNexusRoadTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#14111b';
      ctx.fillRect(0, 0, w, h);
      // Glowing magma-amber causeway border trims
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(10, 0, 8, h);
      ctx.fillRect(w - 18, 0, 8, h);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(24, 0, 3, h);
      ctx.fillRect(w - 27, 0, 3, h);
      ctx.strokeStyle = 'rgba(251,146,60,0.24)';
      ctx.lineWidth = 3;
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.lineTo(w - 30, y);
        ctx.stroke();
      }
      // Center obsidian spine with ember dashes
      ctx.fillStyle = '#1e1b2e';
      ctx.fillRect(w / 2 - 12, 0, 24, h);
      ctx.fillStyle = '#fb923c';
      for (let y = 16; y < h; y += 64) {
        ctx.fillRect(w / 2 - 3, y, 6, 28);
      }
    },
    1,
    12
  );
}

export function createObsidianWallTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#181322';
      ctx.fillRect(0, 0, w, h);
      // Horizontal ribbed obsidian plating
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, y, w, 16);
      }
      ctx.strokeStyle = '#09070e';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      // Glowing magma conduit stripe near base
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(0, h - 28, w, 10);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(0, h - 25, w, 4);
    },
    3
  );
}

export function createCryoFloorTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#0c1c2e';
      ctx.fillRect(0, 0, w, h);
      // Frosted snow & crystalline specular grain
      for (let i = 0; i < 800; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(186,230,253,0.09)' : 'rgba(56,189,248,0.05)';
        ctx.fillRect((i * 59) % w, (i * 107) % h, 2, 2);
      }
      // Thermal titanium ice-deck panels with glowing glacier seams
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.strokeStyle = 'rgba(125,211,252,0.34)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = 'rgba(56,189,248,0.16)';
      ctx.fillRect(w / 2 - 12, h / 2 - 12, 24, 24);
      ctx.strokeStyle = 'rgba(224,242,254,0.28)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(28, 28);
      ctx.moveTo(w, h);
      ctx.lineTo(w - 28, h - 28);
      ctx.stroke();
    },
    18
  );
}

export function createCryoRoadTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#12263a';
      ctx.fillRect(0, 0, w, h);
      // Heated arctic lane edges with cyan frost strips
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(10, 0, 8, h);
      ctx.fillRect(w - 18, 0, 8, h);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(24, 0, 3, h);
      ctx.fillRect(w - 27, 0, 3, h);
      ctx.strokeStyle = 'rgba(186,230,253,0.24)';
      ctx.lineWidth = 3;
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.lineTo(w - 30, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(w / 2 - 12, 0, 24, h);
      ctx.fillStyle = '#7dd3fc';
      for (let y = 16; y < h; y += 64) {
        ctx.fillRect(w / 2 - 3, y, 6, 28);
      }
    },
    1,
    12
  );
}

export function createCryoWallTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#162d47';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? 'rgba(224,242,254,0.08)' : 'rgba(7,24,41,0.28)';
        ctx.fillRect(0, y, w, 16);
      }
      ctx.strokeStyle = '#0a1929';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      // Frosted thermal conduit band
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, h - 30, w, 10);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(0, h - 27, w, 4);
    },
    3
  );
}

export function createVoidFloorTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#0d071b';
      ctx.fillRect(0, 0, w, h);
      // Cosmic stardust & violet slate grain
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = i % 5 === 0 ? 'rgba(250,204,21,0.08)' : 'rgba(192,132,252,0.05)';
        ctx.fillRect((i * 83) % w, (i * 149) % h, 2, 2);
      }
      // Gilded astral runic tiles
      ctx.strokeStyle = '#25144a';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.strokeStyle = 'rgba(250,204,21,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.strokeStyle = 'rgba(192,132,252,0.32)';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(250,204,21,0.16)';
      ctx.fillRect(w / 2 - 6, h / 2 - 6, 12, 12);
    },
    18
  );
}

export function createVoidRoadTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#150b2b';
      ctx.fillRect(0, 0, w, h);
      // Gilded celestial lane borders & violet pulse rails
      ctx.fillStyle = '#eab308';
      ctx.fillRect(10, 0, 7, h);
      ctx.fillRect(w - 17, 0, 7, h);
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(23, 0, 4, h);
      ctx.fillRect(w - 27, 0, 4, h);
      ctx.strokeStyle = 'rgba(216,180,254,0.24)';
      ctx.lineWidth = 3;
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.lineTo(w - 30, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#231247';
      ctx.fillRect(w / 2 - 12, 0, 24, h);
      ctx.fillStyle = '#facc15';
      for (let y = 16; y < h; y += 64) {
        ctx.fillRect(w / 2 - 3, y, 6, 28);
      }
    },
    1,
    12
  );
}

export function createVoidWallTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#190d30';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? 'rgba(250,204,21,0.05)' : 'rgba(0,0,0,0.28)';
        ctx.fillRect(0, y, w, 16);
      }
      ctx.strokeStyle = '#0a0516';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      // Violet & gold astral vein trim
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(0, h - 30, w, 10);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, h - 27, w, 4);
    },
    3
  );
}

export function createFrontierMeadowTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#25311e';
      ctx.fillRect(0, 0, w, h);
      // Warm autumn prairie soil & moss patches
      for (let i = 0; i < 48; i++) {
        const gx = (i * 97 + 41) % w;
        const gy = (i * 131 + 29) % h;
        const r = 24 + (i % 5) * 14;
        const g = ctx.createRadialGradient(gx, gy, 3, gx, gy, r);
        g.addColorStop(
          0,
          i % 3 === 0 ? 'rgba(72,58,34,0.42)' : i % 3 === 1 ? 'rgba(54,83,38,0.45)' : 'rgba(92,76,42,0.3)'
        );
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 3600; i++) {
        ctx.fillStyle =
          i % 5 === 0 ? '#3f5a2c' : i % 5 === 1 ? '#2d4121' : i % 5 === 2 ? '#5c4d2e' : i % 5 === 3 ? '#1c2817' : '#6b5e36';
        ctx.fillRect((i * 73) % w, (i * 151) % h, 2, 4 + (i % 5));
      }
    },
    38
  );
}

export function createFrontierDirtRoadTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#4c3e2e';
      ctx.fillRect(0, 0, w, h);
      // Grassy shoulder edges
      ctx.fillStyle = 'rgba(42,60,30,0.65)';
      ctx.fillRect(0, 0, 18, h);
      ctx.fillRect(w - 18, 0, 18, h);
      // Twin compacted tire tracks
      ctx.fillStyle = 'rgba(48,36,24,0.58)';
      ctx.fillRect(54, 0, 34, h);
      ctx.fillRect(w - 88, 0, 34, h);
      // Gravel & dry pebble grain
      for (let i = 0; i < 3200; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(138,118,92,0.32)' : i % 3 === 1 ? 'rgba(34,25,18,0.28)' : 'rgba(96,80,58,0.26)';
        ctx.fillRect((i * 67) % w, (i * 113) % h, 3, 3);
      }
    },
    1,
    18
  );
}

export function createTimberPlankTexture(baseHex = '#6b4226', grainHex = '#3a2112'): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      const plankH = 32;
      for (let y = 0; y < h; y += plankH) {
        ctx.fillStyle = (y / plankH) % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(0, y, w, plankH - 3);
        ctx.fillStyle = grainHex;
        ctx.fillRect(0, y + plankH - 3, w, 3);
        // Subtle vertical board seam
        const seamX = (((y / plankH) * 89 + 40) % (w - 40)) + 20;
        ctx.fillRect(seamX, y, 2, plankH);
      }
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,235,205,0.06)';
        ctx.fillRect((i * 53) % w, (i * 19) % h, 14, 1.5);
      }
    },
    2
  );
}

export function createStuccoWallTexture(baseHex = '#a89f91', trimHex = '#57534e'): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect((i * 83) % w, (i * 137) % h, 3, 3);
      }
      // Subtle plaster ashlar joints
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.fillStyle = trimHex;
      ctx.fillRect(0, h - 20, w, 20);
    },
    2
  );
}

export function createSidewalkTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#3b4252';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      for (let i = 0; i <= w; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    },
    1,
    12
  );
}

export function createGrateTexture(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillRect(0, 0, 10, h);
    ctx.fillRect(w - 10, 0, 10, h);
    for (let x = 14; x < w - 14; x += 14) {
      ctx.fillRect(x, 10, 6, h - 20);
    }
    ctx.fillRect(10, h / 2 - 4, w - 20, 8);
  });
}

export function createTechPanelTexture(accentHex = '#38bdf8'): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0b1322';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    for (let y = 36; y < h - 32; y += 22) {
      ctx.fillStyle = y % 44 === 0 ? accentHex : 'rgba(148,163,184,0.3)';
      ctx.fillRect(32, y, 28 + ((y * 17) % 120), 6);
    }
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(w - 42, 32, 10, 10);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(w - 42, 48, 10, 10);
  });
}

const skinTexCache = new Map<string, THREE.CanvasTexture>();
const clothTexCache = new Map<string, THREE.CanvasTexture>();

export function getZombieSkinTexture(hexColor: number, mapStage: number = 1): THREE.CanvasTexture {
  const key = `${hexColor}:${mapStage}`;
  const cached = skinTexCache.get(key);
  if (cached) return cached;
  const tex = makeCanvasTex(256, 256, (ctx, w, h) => {
    const col = new THREE.Color(hexColor);
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.fillRect(0, 0, w, h);

    // Map-themed mottling & bruising
    for (let i = 0; i < 42; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 10 + Math.random() * 28;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      if (mapStage === 2) {
        g.addColorStop(0, i % 2 === 0 ? 'rgba(132,204,22,0.42)' : 'rgba(20,40,12,0.38)');
      } else if (mapStage === 3) {
        g.addColorStop(0, i % 3 === 0 ? 'rgba(56,189,248,0.34)' : 'rgba(15,23,42,0.34)');
      } else if (mapStage === 4) {
        g.addColorStop(0, i % 3 === 0 ? 'rgba(249,115,22,0.42)' : 'rgba(12,6,6,0.52)');
      } else if (mapStage === 5) {
        g.addColorStop(0, i % 2 === 0 ? 'rgba(224,242,254,0.42)' : 'rgba(14,116,144,0.36)');
      } else if (mapStage === 6) {
        g.addColorStop(0, i % 2 === 0 ? 'rgba(192,132,252,0.38)' : 'rgba(30,10,60,0.48)');
      } else if (mapStage === 7) {
        g.addColorStop(0, i % 2 === 0 ? 'rgba(120,74,40,0.4)' : 'rgba(42,32,22,0.36)');
      } else {
        g.addColorStop(0, i % 3 === 0 ? 'rgba(69,10,10,0.44)' : 'rgba(15,23,42,0.32)');
      }
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Map-themed veins / cracks / frost fissures
    if (mapStage === 2) {
      ctx.strokeStyle = 'rgba(163,230,53,0.68)';
      ctx.lineWidth = 1.7;
    } else if (mapStage === 3) {
      ctx.strokeStyle = 'rgba(56,189,248,0.56)';
      ctx.lineWidth = 1.4;
    } else if (mapStage === 4) {
      ctx.strokeStyle = 'rgba(251,146,60,0.82)';
      ctx.lineWidth = 2.0;
    } else if (mapStage === 5) {
      ctx.strokeStyle = 'rgba(186,230,253,0.72)';
      ctx.lineWidth = 1.5;
    } else if (mapStage === 6) {
      ctx.strokeStyle = 'rgba(216,180,254,0.66)';
      ctx.lineWidth = 1.6;
    } else if (mapStage === 7) {
      ctx.strokeStyle = 'rgba(78,46,24,0.54)';
      ctx.lineWidth = 1.5;
    } else {
      ctx.strokeStyle = 'rgba(24,12,20,0.48)';
      ctx.lineWidth = 1.4;
    }
    for (let v = 0; v < 26; v++) {
      let vx = Math.random() * w;
      let vy = Math.random() * h;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 5; s++) {
        vx += (Math.random() - 0.5) * 26;
        vy += (Math.random() - 0.5) * 26;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }

    // Fine surface speckles (embers, frost crystals, starlight, dust, or grime)
    for (let i = 0; i < 650; i++) {
      if (mapStage === 4) {
        ctx.fillStyle = Math.random() > 0.82 ? 'rgba(253,186,116,0.68)' : 'rgba(10,5,5,0.34)';
      } else if (mapStage === 5) {
        ctx.fillStyle = Math.random() > 0.72 ? 'rgba(240,249,255,0.65)' : 'rgba(12,74,110,0.25)';
      } else if (mapStage === 6) {
        ctx.fillStyle = Math.random() > 0.84 ? 'rgba(250,204,21,0.75)' : 'rgba(15,5,35,0.28)';
      } else if (mapStage === 2) {
        ctx.fillStyle = Math.random() > 0.8 ? 'rgba(190,242,100,0.55)' : 'rgba(0,0,0,0.22)';
      } else {
        ctx.fillStyle = Math.random() > 0.75 ? 'rgba(127,29,29,0.45)' : 'rgba(0,0,0,0.22)';
      }
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  skinTexCache.set(key, tex);
  return tex;
}

export function getZombieClothTexture(hexColor: number, mapStage: number = 1): THREE.CanvasTexture {
  const key = `${hexColor}:${mapStage}`;
  const cached = clothTexCache.get(key);
  if (cached) return cached;
  const tex = makeCanvasTex(256, 256, (ctx, w, h) => {
    const col = new THREE.Color(hexColor);
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.fillRect(0, 0, w, h);

    // Base woven texture
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }

    // Map-specific garment print/pattern
    if (mapStage === 1) {
      // Military woodland camo blotches
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(38,54,28,0.52)' : i % 3 === 1 ? 'rgba(68,55,34,0.42)' : 'rgba(18,24,16,0.45)';
        ctx.beginPath();
        ctx.ellipse(Math.random() * w, Math.random() * h, 14 + Math.random() * 24, 9 + Math.random() * 16, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mapStage === 2) {
      // Industrial Hazmat caution diagonal stripe band
      ctx.save();
      ctx.fillStyle = 'rgba(234,179,8,0.55)';
      ctx.fillRect(0, h * 0.64, w, 28);
      ctx.fillStyle = 'rgba(15,23,42,0.78)';
      for (let sx = -40; sx < w + 40; sx += 26) {
        ctx.beginPath();
        ctx.moveTo(sx, h * 0.64);
        ctx.lineTo(sx + 13, h * 0.64);
        ctx.lineTo(sx - 5, h * 0.64 + 28);
        ctx.lineTo(sx - 18, h * 0.64 + 28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (mapStage === 3) {
      // Cleanroom lab coat seams & cyan bio-containment trim
      ctx.strokeStyle = 'rgba(56,189,248,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = 'rgba(14,165,233,0.34)';
      ctx.fillRect(0, h * 0.46, w, 8);
    } else if (mapStage === 4) {
      // Scorched magma-veined armor plates
      ctx.strokeStyle = 'rgba(249,115,22,0.55)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        let px = Math.random() * w;
        let py = Math.random() * h;
        ctx.moveTo(px, py);
        for (let k = 0; k < 4; k++) {
          px += (Math.random() - 0.5) * 44;
          py += (Math.random() - 0.5) * 44;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    } else if (mapStage === 5) {
      // Quilted polar parka diamond baffles & snow dusting
      ctx.strokeStyle = 'rgba(224,242,254,0.32)';
      ctx.lineWidth = 2;
      for (let d = -h; d < w + h; d += 28) {
        ctx.beginPath();
        ctx.moveTo(d, 0);
        ctx.lineTo(d + h, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(d, h);
        ctx.lineTo(d + h, 0);
        ctx.stroke();
      }
    } else if (mapStage === 6) {
      // Astral gilded filigree stripes & starlight specks
      ctx.fillStyle = 'rgba(250,204,21,0.42)';
      ctx.fillRect(0, h * 0.18, w, 6);
      ctx.fillRect(0, h * 0.78, w, 6);
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(250,204,21,0.68)' : 'rgba(216,180,254,0.58)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2.5, 2.5);
      }
    } else if (mapStage === 7) {
      // Rustic frontier flannel plaid weave
      ctx.fillStyle = 'rgba(30,15,8,0.28)';
      for (let i = 0; i < w; i += 32) {
        ctx.fillRect(i, 0, 8, h);
        ctx.fillRect(0, i, w, 8);
      }
      ctx.fillStyle = 'rgba(217,119,6,0.22)';
      for (let i = 16; i < w; i += 32) {
        ctx.fillRect(i, 0, 3, h);
        ctx.fillRect(0, i, w, 3);
      }
    }

    // Dirt, gore & wear stains
    for (let i = 0; i < 24; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 12 + Math.random() * 30;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(85,14,14,0.44)' : 'rgba(10,12,16,0.4)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  clothTexCache.set(key, tex);
  return tex;
}

export interface CamoTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

const camoTexCache = new Map<Exclude<CamoId, 'default'>, CamoTextureSet>();

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 3) * i + Math.PI / 6;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function getCamoTextures(camoId: Exclude<CamoId, 'default'>): CamoTextureSet {
  const cached = camoTexCache.get(camoId);
  if (cached) return cached;

  let set: CamoTextureSet;
  const size = 512;

  if (camoId === 'urban_hex') {
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
      const r = 24;
      const dx = r * Math.sqrt(3);
      const dy = r * 1.5;
      const palette = ['#334155', '#475569', '#1e293b', '#64748b', '#0f172a', '#94a3b8'];
      let row = 0;
      for (let y = -r; y < h + r * 2; y += dy) {
        let col = 0;
        for (let x = -r; x < w + r * 2; x += dx) {
          const cx = x + (row % 2 === 1 ? dx * 0.5 : 0);
          const pick = ((row * 7 + col * 13) % palette.length + palette.length) % palette.length;
          drawHexPath(ctx, cx, y, r - 1.4);
          ctx.fillStyle = palette[pick];
          ctx.fill();
          ctx.strokeStyle = pick === 5 ? 'rgba(226,232,240,0.45)' : 'rgba(15,23,42,0.75)';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          col++;
        }
        row++;
      }
      // Subtle digital tactical micro-lines
      ctx.fillStyle = 'rgba(203,213,225,0.12)';
      for (let i = 0; i < 42; i++) {
        const bx = ((i * 97) % 16) * 32;
        const by = ((i * 53) % 16) * 32;
        ctx.fillRect(bx, by, 28, 6);
      }
    });
    set = { map };
  } else if (camoId === 'desert_viper') {
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#c29b61');
      grad.addColorStop(0.5, '#a87d48');
      grad.addColorStop(1, '#b68952');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Organic arid viper tiger-stripes wrapping seamlessly across 512px
      for (let s = -4; s < 14; s++) {
        const baseY = s * 44;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const wave = Math.sin((x / w) * Math.PI * 4 + s * 0.9) * 18 + Math.cos((x / w) * Math.PI * 2 - s) * 8;
          const y = baseY + wave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineWidth = 16 + ((s * 7) % 10);
        ctx.strokeStyle = s % 3 === 0 ? '#452b15' : s % 3 === 1 ? '#6e4a27' : '#d6b482';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      // Anodized amber hairline accents
      ctx.strokeStyle = 'rgba(245,158,11,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * 86 + 14);
        ctx.lineTo(w, i * 86 + 68);
        ctx.stroke();
      }
      // Matte tactical grit
      for (let i = 0; i < 2200; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(40,24,10,0.16)' : 'rgba(255,244,214,0.12)';
        ctx.fillRect((i * 73) % w, (i * 139) % h, 2, 2);
      }
    });
    set = { map };
  } else if (camoId === 'crimson_carbon') {
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#121216';
      ctx.fillRect(0, 0, w, h);
      // 3K diagonal twill carbon weave
      const cell = 16;
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          const diag = ((x + y) / cell) % 2 === 0;
          const g = ctx.createLinearGradient(x, y, x + cell, y + cell);
          if (diag) {
            g.addColorStop(0, '#2a2832');
            g.addColorStop(0.5, '#19181e');
            g.addColorStop(1, '#0c0c10');
          } else {
            g.addColorStop(0, '#16151b');
            g.addColorStop(0.5, '#312e3a');
            g.addColorStop(1, '#141318');
          }
          ctx.fillStyle = g;
          ctx.fillRect(x, y, cell - 1, cell - 1);
        }
      }
      // Anodized crimson racing stripes
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-w, -36, w * 2, 24);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-w, -4, w * 2, 8);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(-w, 10, w * 2, 2.5);
      ctx.restore();
    });
    const emissiveMap = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-w, -4, w * 2, 7);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(-w, -32, w * 2, 14);
      ctx.restore();
    });
    set = { map, emissiveMap };
  } else if (camoId === 'arctic_cryo') {
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#e2e8f0');
      bg.addColorStop(0.5, '#cbd5e1');
      bg.addColorStop(1, '#94a3b8');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // Crystalline ice facets
      for (let i = 0; i < 56; i++) {
        const cx = ((i * 113) % w);
        const cy = ((i * 179) % h);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + ((i * 37) % 85) - 20, cy + ((i * 59) % 75) - 20);
        ctx.lineTo(cx + ((i * 67) % 90) - 45, cy + ((i * 83) % 90) - 10);
        ctx.closePath();
        ctx.fillStyle = i % 3 === 0 ? 'rgba(56,189,248,0.28)' : i % 3 === 1 ? 'rgba(255,255,255,0.52)' : 'rgba(14,165,233,0.2)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(224,242,254,0.8)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
    });
    const emissiveMap = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#04121f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 24; i++) {
        const x1 = (i * 97) % w;
        const y1 = (i * 151) % h;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo((x1 + 92) % w, (y1 + 54) % h);
        ctx.lineTo((x1 + 148) % w, (y1 + 18) % h);
        ctx.stroke();
      }
    });
    set = { map, emissiveMap };
  } else if (camoId === 'bio_reactor') {
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#071410';
      ctx.fillRect(0, 0, w, h);
      const r = 28;
      const dx = r * Math.sqrt(3);
      const dy = r * 1.5;
      let row = 0;
      for (let y = -r; y < h + r * 2; y += dy) {
        for (let x = -r; x < w + r * 2; x += dx) {
          const cx = x + (row % 2 === 1 ? dx * 0.5 : 0);
          drawHexPath(ctx, cx, y, r - 2.5);
          ctx.fillStyle = (row + Math.round(x)) % 4 === 0 ? '#064e3b' : '#0b221a';
          ctx.fill();
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        row++;
      }
    });
    const emissiveMap = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      const r = 28;
      const dx = r * Math.sqrt(3);
      const dy = r * 1.5;
      let row = 0;
      for (let y = -r; y < h + r * 2; y += dy) {
        let col = 0;
        for (let x = -r; x < w + r * 2; x += dx) {
          const cx = x + (row % 2 === 1 ? dx * 0.5 : 0);
          drawHexPath(ctx, cx, y, r - 2.5);
          ctx.strokeStyle = (row + col) % 3 === 0 ? '#34d399' : '#059669';
          ctx.lineWidth = (row + col) % 3 === 0 ? 3.2 : 1.6;
          ctx.stroke();
          if ((row * 3 + col * 5) % 5 === 0) {
            const g = ctx.createRadialGradient(cx, y, 2, cx, y, r * 0.8);
            g.addColorStop(0, 'rgba(110,231,183,0.95)');
            g.addColorStop(1, 'rgba(16,185,129,0)');
            ctx.fillStyle = g;
            ctx.fill();
          }
          col++;
        }
        row++;
      }
    });
    set = { map, emissiveMap };
  } else if (camoId === 'neon_cyber') {
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#090d1a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(30,41,59,0.9)';
      ctx.lineWidth = 1;
      for (let i = 0; i < w; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      // Diagonal holographic chevrons
      for (let k = -8; k < 16; k++) {
        ctx.strokeStyle = k % 2 === 0 ? '#0284c7' : '#a21caf';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, k * 48);
        ctx.lineTo(w * 0.5, k * 48 + 72);
        ctx.lineTo(w, k * 48);
        ctx.stroke();
      }
    });
    const emissiveMap = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      for (let k = -8; k < 16; k++) {
        ctx.strokeStyle = k % 2 === 0 ? '#22d3ee' : '#e879f9';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, k * 48);
        ctx.lineTo(w * 0.5, k * 48 + 72);
        ctx.lineTo(w, k * 48);
        ctx.stroke();
      }
      // Glowing PCB traces & nodes
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const y = i * 32 + 16;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(140 + (i % 3) * 60, y);
        ctx.lineTo(180 + (i % 3) * 60, y + 16);
        ctx.lineTo(w, y + 16);
        ctx.stroke();
        ctx.fillStyle = i % 2 === 0 ? '#67e8f9' : '#f472b6';
        ctx.beginPath();
        ctx.arc(140 + (i % 3) * 60, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    set = { map, emissiveMap };
  } else if (camoId === 'molten_obsidian') {
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#141316';
      ctx.fillRect(0, 0, w, h);
      // Basalt plates
      for (let i = 0; i < 40; i++) {
        const x = (i * 131) % w;
        const y = (i * 197) % h;
        ctx.fillStyle = i % 2 === 0 ? '#1f1d22' : '#27242b';
        ctx.beginPath();
        ctx.arc(x, y, 28 + (i % 24), 0, Math.PI * 2);
        ctx.fill();
      }
      // Magma rivers
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        let y = i * 44;
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) {
          y += Math.sin((x / w) * Math.PI * 4 + i * 1.4) * 14;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#c2410c';
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    });
    const emissiveMap = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        let y = i * 44;
        ctx.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) {
          y += Math.sin((x / w) * Math.PI * 4 + i * 1.4) * 14;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#ea580c';
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
    });
    set = { map, emissiveMap };
  } else if (camoId === 'void_nebula') {
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0f0b29');
      bg.addColorStop(0.5, '#2e1065');
      bg.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        const cx = (i * 97) % w;
        const cy = (i * 157) % h;
        const r = 70 + (i % 5) * 30;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(217,70,239,0.55)' : 'rgba(56,189,248,0.42)');
        g.addColorStop(0.5, 'rgba(126,34,206,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Star cluster specks
      for (let s = 0; s < 260; s++) {
        ctx.fillStyle = s % 4 === 0 ? '#f0abfc' : s % 4 === 1 ? '#bae6fd' : '#ffffff';
        const sz = s % 12 === 0 ? 2.5 : 1.4;
        ctx.fillRect((s * 89) % w, (s * 173) % h, sz, sz);
      }
    });
    const emissiveMap = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#090314';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 18; i++) {
        const cx = (i * 117) % w;
        const cy = (i * 163) % h;
        const r = 60 + (i % 4) * 28;
        const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(232,121,249,0.9)' : 'rgba(129,140,248,0.85)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let s = 0; s < 140; s++) {
        ctx.fillStyle = '#fdf4ff';
        ctx.fillRect((s * 107) % w, (s * 193) % h, 2, 2);
      }
    });
    set = { map, emissiveMap };
  } else {
    // prismatic_gold: 24K Liquid Damascus Gold
    const map = makeCanvasTex(size, size, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#b45309');
      bg.addColorStop(0.5, '#f59e0b');
      bg.addColorStop(1, '#d97706');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      for (let band = -4; band < 18; band++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
          const y =
            band * 32 +
            Math.sin((x / w) * Math.PI * 4 + band * 0.75) * 16 +
            Math.cos((x / w) * Math.PI * 2 - band * 0.5) * 9;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = band % 3 === 0 ? '#fef08a' : band % 3 === 1 ? '#78350f' : '#fbbf24';
        ctx.lineWidth = band % 3 === 0 ? 4.5 : 8;
        ctx.stroke();
      }
    });
    const emissiveMap = makeCanvasTex(size, size, (ctx, w, h) => {
      ctx.fillStyle = '#1c1002';
      ctx.fillRect(0, 0, w, h);
      for (let band = -4; band < 18; band++) {
        if (band % 2 !== 0) continue;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
          const y =
            band * 32 +
            Math.sin((x / w) * Math.PI * 4 + band * 0.75) * 16 +
            Math.cos((x / w) * Math.PI * 2 - band * 0.5) * 9;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.2;
        ctx.stroke();
      }
    });
    set = { map, emissiveMap };
  }

  camoTexCache.set(camoId, set);
  return set;
}

// =========================================================================
// TACTICAL GLITCH SPECTER & GRID SIMULATION TEXTURE GENERATORS
// =========================================================================

const specterMaskCache = new Map<string, THREE.CanvasTexture>();

export function getSpecterPixelMaskTexture(typeKey: ZombieTypeKey, mapStage: MapStage = 1): THREE.CanvasTexture {
  const key = `${typeKey}:${mapStage}`;
  const cached = specterMaskCache.get(key);
  if (cached) return cached;

  const spec = SPECTER_VISUAL_SPECS[typeKey];
  const sector = SECTOR_SIM_THEMES[mapStage] ?? SECTOR_SIM_THEMES[1];
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  // Deep obsidian visor recess
  ctx.fillStyle = spec.visorBgHex;
  ctx.fillRect(0, 0, 96, 96);

  // Subtle horizontal CRT scanlines behind pixel mask
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let y = 0; y < 96; y += 4) {
    ctx.fillRect(0, y, 96, 1);
  }

  // Render crisp 12x12 pixel matrix (each cell 8x8 with 1px gutter for true LED pixel clarity)
  const cell = 8;
  for (let r = 0; r < spec.pixelMask.length; r++) {
    const row = spec.pixelMask[r];
    for (let col = 0; col < row.length; col++) {
      const ch = row[col];
      if (ch === '.') continue;
      if (ch === '#') {
        ctx.fillStyle = spec.visorPrimaryHex;
        ctx.fillRect(col * cell + 1, r * cell + 1, cell - 2, cell - 2);
      } else if (ch === '+') {
        ctx.fillStyle = spec.visorAccentHex;
        ctx.fillRect(col * cell + 1, r * cell + 1, cell - 2, cell - 2);
      }
    }
  }

  // Corner sector telemetry pip on outer bezel
  ctx.fillStyle = sector.accentCss;
  ctx.fillRect(2, 2, 4, 4);
  ctx.fillRect(90, 2, 4, 4);
  ctx.fillRect(2, 90, 4, 4);
  ctx.fillRect(90, 90, 4, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  specterMaskCache.set(key, tex);
  return tex;
}

const specterHullCache = new Map<string, THREE.CanvasTexture>();
const horrorGarmentCache = new Map<string, THREE.CanvasTexture>();
let cachedBloodPoolTex: THREE.CanvasTexture | null = null;

export function getSpecterHullTexture(hullHex: number, wireHex: number): THREE.CanvasTexture {
  const key = `horror_skin_v2:${hullHex.toString(16)}:${wireHex.toString(16)}`;
  const cached = specterHullCache.get(key);
  if (cached) return cached;

  const hullCss = `#${hullHex.toString(16).padStart(6, '0')}`;
  const stainCss = `#${wireHex.toString(16).padStart(6, '0')}`;
  const tex = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = hullCss;
      ctx.fillRect(0, 0, w, h);

      // Deep cadaverous livor mortis bruising & mottled rotting patches
      for (let i = 0; i < 64; i++) {
        const x = (i * 73 + 23) % w;
        const y = (i * 113 + 41) % h;
        const r = 10 + (i % 24);
        const g = ctx.createRadialGradient(x, y, 1, x, y, r);
        if (i % 4 === 0) {
          g.addColorStop(0, 'rgba(38, 12, 16, 0.48)');
        } else if (i % 4 === 1) {
          g.addColorStop(0, 'rgba(20, 26, 22, 0.44)');
        } else if (i % 4 === 2) {
          g.addColorStop(0, 'rgba(116, 120, 106, 0.28)');
        } else {
          g.addColorStop(0, 'rgba(54, 46, 36, 0.34)');
        }
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Necrotic dark purple/black branching veins beneath pale flesh
      ctx.lineCap = 'round';
      for (let v = 0; v < 22; v++) {
        let vx = (v * 59 + 13) % w;
        let vy = (v * 83 + 19) % h;
        ctx.strokeStyle = v % 3 === 0 ? 'rgba(62, 10, 14, 0.52)' : 'rgba(22, 16, 28, 0.46)';
        ctx.lineWidth = v % 3 === 0 ? 1.8 : 1.15;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        for (let s = 0; s < 5; s++) {
          const dx = (((v * 17 + s * 31) % 29) - 14) * 1.4;
          const dy = 8 + ((v * 13 + s * 19) % 16);
          vx += dx;
          vy += dy;
          ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }

      // Open jagged slash wounds & dried arterial blood drips
      for (let i = 0; i < 12; i++) {
        const sx = (i * 67 + 19) % w;
        const sy = (i * 97 + 11) % h;
        const len = 14 + (i % 18);
        ctx.strokeStyle = 'rgba(122, 14, 18, 0.72)';
        ctx.lineWidth = 2.4 + (i % 3);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + ((i % 3) - 1) * 9, sy + len);
        ctx.stroke();

        // Dark crimson coagulated drip trail
        ctx.strokeStyle = 'rgba(72, 6, 8, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy + len * 0.6);
        ctx.lineTo(sx + ((i % 2) === 0 ? 2 : -2), sy + len + 18 + (i % 16));
        ctx.stroke();
      }

      // Coagulated blood splatters & wound crust
      ctx.fillStyle = stainCss;
      ctx.globalAlpha = 0.34;
      for (let i = 0; i < 10; i++) {
        ctx.beginPath();
        ctx.ellipse((i * 53 + 29) % w, (i * 71 + 17) % h, 5 + (i % 9), 9 + (i % 12), i * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(96, 8, 10, 0.56)';
      ctx.globalAlpha = 1;
      for (let i = 0; i < 36; i++) {
        const bx = (i * 43 + 7) % w;
        const by = (i * 61 + 23) % h;
        ctx.beginPath();
        ctx.arc(bx, by, 1.5 + (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1,
    1
  );
  specterHullCache.set(key, tex);
  return tex;
}

export function getHorrorGarmentTexture(baseHex: number, bloodIntensity = 0.55): THREE.CanvasTexture {
  const key = `horror_cloth:${baseHex.toString(16)}:${Math.round(bloodIntensity * 100)}`;
  const cached = horrorGarmentCache.get(key);
  if (cached) return cached;

  const baseCss = `#${baseHex.toString(16).padStart(6, '0')}`;
  const tex = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseCss;
      ctx.fillRect(0, 0, w, h);

      // Organic woven canvas slubs & distressed leather micro-texture (no full-width stripes)
      for (let i = 0; i < 420; i++) {
        const sx = (i * 53 + 11) % w;
        const sy = (i * 97 + 23) % h;
        const len = 5 + (i % 11);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(0, 0, 0, 0.14)';
        if (i % 2 === 0) {
          ctx.fillRect(sx, sy, len, 1);
        } else {
          ctx.fillRect(sx, sy, 1, len);
        }
      }

      // Subtle weathered seam wear & tonal folds
      ctx.strokeStyle = 'rgba(8, 10, 12, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 0);
      ctx.lineTo(w * 0.5, h);
      ctx.stroke();

      // Soot, damp mold, and mud stains
      for (let i = 0; i < 34; i++) {
        const x = (i * 71 + 19) % w;
        const y = (i * 89 + 31) % h;
        const r = 14 + (i % 26);
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(8, 10, 11, 0.52)' : 'rgba(34, 28, 22, 0.36)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Realistic dried & wet arterial blood splatters + downward streaks
      const splatCount = Math.round(6 + bloodIntensity * 22);
      for (let i = 0; i < splatCount; i++) {
        const bx = (i * 59 + 27) % w;
        const by = (i * 97 + 13) % h;
        const br = 8 + (i % 18) * (0.65 + bloodIntensity * 0.65);
        const g = ctx.createRadialGradient(bx, by, 1, bx, by, br);
        g.addColorStop(0, `rgba(104, 8, 10, ${(0.55 + bloodIntensity * 0.32).toFixed(2)})`);
        g.addColorStop(0.6, `rgba(68, 6, 8, ${(0.35 + bloodIntensity * 0.25).toFixed(2)})`);
        g.addColorStop(1, 'rgba(40, 4, 5, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();

        // Downward blood drip
        if (i % 2 === 0) {
          ctx.fillStyle = `rgba(90, 8, 10, ${(0.42 + bloodIntensity * 0.28).toFixed(2)})`;
          ctx.fillRect(bx - 1.5, by, 3, 16 + (i % 28));
        }
      }

      // Scratches & frayed tears
      ctx.strokeStyle = 'rgba(180, 175, 162, 0.14)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) {
        const x = (i * 47 + 11) % w;
        const y = (i * 67 + 29) % h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 12 + (i % 14), y + ((i % 3) - 1) * 7);
        ctx.stroke();
      }
    },
    1,
    1
  );
  horrorGarmentCache.set(key, tex);
  return tex;
}

export function getBloodPoolTexture(): THREE.CanvasTexture {
  if (cachedBloodPoolTex) return cachedBloodPoolTex;
  const tex = makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;

      // Irregular multi-lobe organic blood puddle
      const lobes: Array<[number, number, number, number]> = [
        [0, 0, 74, 0.94],
        [-32, -18, 46, 0.88],
        [36, -12, 42, 0.86],
        [-18, 34, 48, 0.88],
        [28, 30, 44, 0.85],
        [-48, 12, 26, 0.78],
        [50, 10, 24, 0.75],
      ];
      for (const [ox, oy, rad, alpha] of lobes) {
        const g = ctx.createRadialGradient(cx + ox, cy + oy, rad * 0.15, cx + ox, cy + oy, rad);
        g.addColorStop(0, `rgba(62, 4, 6, ${alpha})`);
        g.addColorStop(0.55, `rgba(116, 10, 14, ${(alpha * 0.92).toFixed(2)})`);
        g.addColorStop(0.84, `rgba(88, 6, 10, ${(alpha * 0.75).toFixed(2)})`);
        g.addColorStop(1, 'rgba(42, 2, 4, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy coagulated arterial core
      const coreG = ctx.createRadialGradient(cx - 6, cy - 4, 4, cx, cy, 46);
      coreG.addColorStop(0, 'rgba(34, 2, 4, 0.96)');
      coreG.addColorStop(0.7, 'rgba(84, 6, 8, 0.72)');
      coreG.addColorStop(1, 'rgba(84, 6, 8, 0)');
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.fill();

      // High-velocity perimeter splatter droplets & streaks
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.14;
        const dist = 68 + (i % 5) * 11;
        const dx = cx + Math.cos(a) * dist;
        const dy = cy + Math.sin(a) * dist;
        const rx = 3 + (i % 5) * 1.4;
        const ry = 2 + (i % 3) * 1.2;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(a);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(112, 10, 12, 0.86)' : 'rgba(66, 5, 7, 0.82)';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * 1.45, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    1,
    1
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedBloodPoolTex = tex;
  return tex;
}

export function createSimGridFloorTexture(
  baseCss: string,
  _majorCss: string,
  _minorCss: string,
  _accentCss: string,
  repeatCount = 22
): THREE.CanvasTexture {
  return makeCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      // Deep damp derelict concrete & rotted corridor flooring
      ctx.fillStyle = baseCss;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(4, 7, 9, 0.42)';
      ctx.fillRect(0, 0, w, h);

      // Aged concrete slabs / wide rotted corridor boards
      const plankW = 64;
      for (let x = 0; x < w; x += plankW) {
        ctx.fillStyle = (x / plankW) % 2 === 0 ? 'rgba(255, 255, 255, 0.015)' : 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(x, 0, plankW, h);
        ctx.strokeStyle = 'rgba(2, 4, 6, 0.62)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }

      // Cross joints
      for (let y = 0; y < h; y += 128) {
        ctx.strokeStyle = 'rgba(3, 5, 7, 0.48)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Fine gritty concrete aggregate noise (no polka-dot circles)
      for (let i = 0; i < 2400; i++) {
        const nx = (i * 173 + 31) % w;
        const ny = (i * 257 + 19) % h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 140, 136, 0.045)' : 'rgba(2, 4, 6, 0.24)';
        ctx.fillRect(nx, ny, 2 + (i % 3), 2 + ((i * 3) % 3));
      }

      // Subtle elongated damp puddle shadows
      for (let i = 0; i < 12; i++) {
        const px = (i * 137 + 43) % w;
        const py = (i * 193 + 71) % h;
        const pw = 40 + (i % 4) * 28;
        const ph = 18 + (i % 3) * 14;
        const g = ctx.createLinearGradient(px, py, px + pw, py + ph);
        g.addColorStop(0, 'rgba(3, 5, 7, 0)');
        g.addColorStop(0.5, 'rgba(3, 6, 8, 0.36)');
        g.addColorStop(1, 'rgba(3, 5, 7, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(px, py, pw, ph);
      }

      // Jagged concrete floor cracks
      ctx.strokeStyle = 'rgba(2, 3, 5, 0.65)';
      ctx.lineWidth = 1.2;
      for (let c = 0; c < 18; c++) {
        let px = (c * 97 + 20) % w;
        let py = (c * 149 + 15) % h;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let s = 0; s < 6; s++) {
          px += (((c + s) % 3) - 1) * 16;
          py += 12 + ((c * s) % 14);
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    },
    repeatCount,
    repeatCount
  );
}

export function createSimLaneTexture(
  baseCss: string,
  _edgeCss: string,
  _chevronCss: string,
  repeatY = 12
): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    512,
    (ctx, w, h) => {
      // Wet weathered dark tarmac / damp corridor runner
      ctx.fillStyle = baseCss;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(4, 6, 8, 0.45)';
      ctx.fillRect(0, 0, w, h);

      // Darker damp center runner strip
      ctx.fillStyle = 'rgba(4, 7, 9, 0.48)';
      ctx.fillRect(24, 0, w - 48, h);

      // Fine tarmac aggregate & grit
      for (let i = 0; i < 2200; i++) {
        const nx = (i * 113 + 17) % w;
        const ny = (i * 211 + 29) % h;
        ctx.fillStyle = i % 4 === 0 ? 'rgba(120, 128, 124, 0.05)' : 'rgba(2, 4, 6, 0.28)';
        ctx.fillRect(nx, ny, 2, 2);
      }

      // Faint worn stone/curb trim borders
      ctx.fillStyle = 'rgba(110, 118, 114, 0.14)';
      ctx.fillRect(12, 0, 4, h);
      ctx.fillRect(w - 16, 0, 4, h);

      // Transverse expansion joints & hairline asphalt cracks
      ctx.strokeStyle = 'rgba(2, 4, 6, 0.58)';
      ctx.lineWidth = 1.5;
      for (let y = 0; y < h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let c = 0; c < 12; c++) {
        let cx = 24 + ((c * 61) % (w - 48));
        let cy = (c * 83) % h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 5; s++) {
          cx += (((c + s) % 3) - 1) * 12;
          cy += 16 + ((c * s) % 10);
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    },
    1,
    repeatY
  );
}

export function createSimWallTexture(baseCss: string, panelCss: string, _edgeCss: string): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      // Peeling damp corridor plaster upper wall & darker wainscoting lower wall (matches reference hallway)
      const upperGrad = ctx.createLinearGradient(0, 0, 0, h * 0.56);
      upperGrad.addColorStop(0, '#181e20');
      upperGrad.addColorStop(0.35, baseCss);
      upperGrad.addColorStop(0.82, '#283032');
      upperGrad.addColorStop(1, '#1c2224');
      ctx.fillStyle = upperGrad;
      ctx.fillRect(0, 0, w, h * 0.56);

      // Lower darker damp wainscoting section
      const lowerGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
      lowerGrad.addColorStop(0, '#14191b');
      lowerGrad.addColorStop(0.3, panelCss);
      lowerGrad.addColorStop(1, '#101417');
      ctx.fillStyle = lowerGrad;
      ctx.fillRect(0, h * 0.56, w, h * 0.44);

      // Subtle vertical damp plaster bands & aged wallpaper discoloration (no circular camo spots)
      for (let i = 0; i < 28; i++) {
        const bx = (i * 37 + 11) % w;
        const bw = 6 + (i % 14);
        const by = (i * 23) % Math.round(h * 0.45);
        const bh = 42 + (i % 5) * 28;
        const g = ctx.createLinearGradient(bx, by, bx, by + bh);
        const shade = i % 3 === 0 ? 'rgba(8, 12, 14, 0.34)' : i % 3 === 1 ? 'rgba(130, 140, 134, 0.09)' : 'rgba(42, 38, 30, 0.16)';
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.45, shade);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, bw, bh);
      }

      // Fine rough peeling plaster & mildew micro-grain
      for (let i = 0; i < 1800; i++) {
        const nx = (i * 89 + 7) % w;
        const ny = (i * 151 + 13) % h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(165, 174, 168, 0.05)' : 'rgba(4, 7, 9, 0.22)';
        ctx.fillRect(nx, ny, 2, 1 + (i % 3));
      }

      // Vertical water drip streaks down from ceiling & chair rail
      for (let d = 0; d < 26; d++) {
        const dx = (d * 31 + 5) % w;
        const startY = d % 2 === 0 ? 8 : Math.round(h * 0.58);
        const len = 26 + (d % 5) * 18;
        ctx.strokeStyle = 'rgba(6, 9, 11, 0.36)';
        ctx.lineWidth = 1 + (d % 2) * 0.8;
        ctx.beginPath();
        ctx.moveTo(dx, startY);
        ctx.lineTo(dx + ((d % 3) - 1) * 1.5, startY + len);
        ctx.stroke();
      }

      // Subtle lower wainscoting panel grooves
      ctx.strokeStyle = 'rgba(4, 6, 8, 0.38)';
      ctx.lineWidth = 1.5;
      for (let px = 32; px < w; px += 64) {
        ctx.beginPath();
        ctx.moveTo(px, Math.round(h * 0.6));
        ctx.lineTo(px, h - 16);
        ctx.stroke();
      }

      // Horizontal dark molded chair-rail / wainscoting trim (hallway signature detail)
      const railY = Math.round(h * 0.55);
      ctx.fillStyle = '#0c1013';
      ctx.fillRect(0, railY - 5, w, 12);
      ctx.fillStyle = 'rgba(176, 186, 182, 0.22)';
      ctx.fillRect(0, railY - 4, w, 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
      ctx.fillRect(0, railY + 7, w, 4);

      // Crown molding shadow at top and baseboard at bottom
      ctx.fillStyle = 'rgba(5, 8, 10, 0.78)';
      ctx.fillRect(0, 0, w, 10);
      ctx.fillRect(0, h - 14, w, 14);
      ctx.fillStyle = 'rgba(165, 174, 170, 0.14)';
      ctx.fillRect(0, h - 15, w, 2);
    },
    2,
    1
  );
}

export function createSimRoofTexture(baseCss: string, _lineCss: string): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      // Damp tarred roof / rusted sheet metal decking
      ctx.fillStyle = baseCss;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(5, 7, 9, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= w; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }

      // Water stains & subtle rust patches
      for (let i = 0; i < 20; i++) {
        const cx = (i * 83 + 19) % w;
        const cy = (i * 113 + 37) % h;
        const r = 16 + (i % 4) * 12;
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
        g.addColorStop(0, i % 3 === 0 ? 'rgba(68, 42, 30, 0.25)' : 'rgba(6, 8, 10, 0.4)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    2,
    2
  );
}

export function createSimCrateTexture(_baseCss: string, _edgeCss: string): THREE.CanvasTexture {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      // Weathered damp wooden supply crate with rusted iron brackets
      ctx.fillStyle = '#2d261e';
      ctx.fillRect(0, 0, w, h);

      // Horizontal wood planks
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.16)';
        ctx.fillRect(0, y, w, 32);
        ctx.strokeStyle = 'rgba(8, 6, 4, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Outer wooden frame & diagonal brace
      ctx.strokeStyle = '#1b1713';
      ctx.lineWidth = 18;
      ctx.strokeRect(9, 9, w - 18, h - 18);

      ctx.strokeStyle = '#241e18';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(20, 20);
      ctx.lineTo(w - 20, h - 20);
      ctx.stroke();

      // Rusted iron corner plates
      ctx.fillStyle = '#3b2b24';
      ctx.fillRect(0, 0, 26, 26);
      ctx.fillRect(w - 26, 0, 26, 26);
      ctx.fillRect(0, h - 26, 26, 26);
      ctx.fillRect(w - 26, h - 26, 26, 26);

      // Grime vignette
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(0, 0, w, h);
    },
    1,
    1
  );
}

const operatorMaskCache = new Map<string, THREE.CanvasTexture>();

export function getOperatorPixelMaskTexture(role: OperatorRole, accentHex?: number): THREE.CanvasTexture {
  const accentCss = accentHex !== undefined ? `#${accentHex.toString(16).padStart(6, '0')}` : '';
  const key = `${role}:${accentCss}`;
  const cached = operatorMaskCache.get(key);
  if (cached) return cached;

  const spec = OPERATOR_VISUAL_SPECS[role];
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = spec.visorBgHex;
  ctx.fillRect(0, 0, 96, 96);

  ctx.fillStyle = 'rgba(228, 225, 214, 0.035)';
  for (let y = 0; y < 96; y += 4) {
    ctx.fillRect(0, y, 96, 1);
  }

  const cell = 8;
  const resolvedAccent = role === 'admin' ? spec.visorAccentHex : accentCss || spec.visorAccentHex;
  for (let r = 0; r < spec.pixelMask.length; r++) {
    const row = spec.pixelMask[r];
    for (let col = 0; col < row.length; col++) {
      const ch = row[col];
      if (ch === '.') continue;
      if (ch === '#') {
        ctx.fillStyle = spec.visorPrimaryHex;
        ctx.fillRect(col * cell + 1, r * cell + 1, cell - 2, cell - 2);
      } else if (ch === '+') {
        ctx.fillStyle = resolvedAccent;
        ctx.fillRect(col * cell + 1, r * cell + 1, cell - 2, cell - 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  operatorMaskCache.set(key, tex);
  return tex;
}

const weaponHullCache = new Map<string, THREE.CanvasTexture>();

export function getTacticalWeaponHullTexture(baseHex = 0x1a1e21, _accentHex = 0x454b4e): THREE.CanvasTexture {
  const key = `horror_v2_${baseHex.toString(16)}`;
  const cached = weaponHullCache.get(key);
  if (cached) return cached;

  const baseCss = `#${baseHex.toString(16).padStart(6, '0')}`;
  const tex = makeCanvasTex(
    128,
    128,
    (ctx, w, h) => {
      // Dark scarred parkerized steel / blued iron base
      ctx.fillStyle = baseCss;
      ctx.fillRect(0, 0, w, h);

      // Short anisotropic parkerized steel scratches & subtle mottled gun-oil sheen (prevents spherical UV banding)
      for (let i = 0; i < 180; i++) {
        const sx = (i * 37 + 7) % w;
        const sy = (i * 59 + 13) % h;
        const sw = 5 + (i % 16);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(205, 210, 200, 0.065)' : 'rgba(0, 0, 0, 0.16)';
        ctx.fillRect(sx, sy, sw, 1);
      }

      // Corroded rust pitting, oil smudges, and faint dried blood flecks
      for (let r = 0; r < 26; r++) {
        const rx = (r * 47 + 13) % w;
        const ry = (r * 61 + 21) % h;
        const rad = 5 + (r % 11);
        const g = ctx.createRadialGradient(rx, ry, 1, rx, ry, rad);
        if (r % 5 === 0) {
          g.addColorStop(0, 'rgba(92, 18, 18, 0.36)');
        } else if (r % 2 === 0) {
          g.addColorStop(0, 'rgba(96, 46, 22, 0.34)');
        } else {
          g.addColorStop(0, 'rgba(4, 6, 8, 0.42)');
        }
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(rx, ry, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Machined receiver seams, rivets & battle-worn metallic gouges
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.strokeStyle = 'rgba(205, 208, 198, 0.2)';
      ctx.lineWidth = 1;
      for (let s = 0; s < 16; s++) {
        const sx = (s * 29 + 7) % w;
        const sy = (s * 41 + 9) % h;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 10 + (s % 12), sy + ((s % 3) - 1) * 4);
        ctx.stroke();
      }
    },
    1,
    1
  );
  weaponHullCache.set(key, tex);
  return tex;
}
