import * as THREE from 'three';
import type { CamoId } from './config';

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
      for (let i = 0; i < 2200; i++) {
        ctx.fillStyle = i % 2 ? '#252c37' : '#11151b';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // Side road lines
      ctx.fillStyle = 'rgba(226,232,240,0.42)';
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
    },
    1,
    12
  );
}

const skinTexCache = new Map<number, THREE.CanvasTexture>();
const clothTexCache = new Map<number, THREE.CanvasTexture>();

export function getZombieSkinTexture(hexColor: number): THREE.CanvasTexture {
  const cached = skinTexCache.get(hexColor);
  if (cached) return cached;
  const tex = makeCanvasTex(256, 256, (ctx, w, h) => {
    const col = new THREE.Color(hexColor);
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 10 + Math.random() * 28;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(69,10,10,0.44)' : 'rgba(15,23,42,0.32)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(24,12,20,0.48)';
    ctx.lineWidth = 1.4;
    for (let v = 0; v < 24; v++) {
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
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = Math.random() > 0.75 ? 'rgba(127,29,29,0.45)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  skinTexCache.set(hexColor, tex);
  return tex;
}

export function getZombieClothTexture(hexColor: number): THREE.CanvasTexture {
  const cached = clothTexCache.get(hexColor);
  if (cached) return cached;
  const tex = makeCanvasTex(256, 256, (ctx, w, h) => {
    const col = new THREE.Color(hexColor);
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.fillRect(0, 0, w, h);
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
    for (let i = 0; i < 28; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 12 + Math.random() * 32;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(85,14,14,0.5)' : 'rgba(10,12,16,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  clothTexCache.set(hexColor, tex);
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

