import * as THREE from 'three';
import { PlannerFinishOption } from '../types';

export type FloorTexturePattern = NonNullable<PlannerFinishOption['pattern']>;

export const CORE_FLOOR_FINISHES: PlannerFinishOption[] = [
  {
    id: 'floor-antiskid-tile',
    name: 'Anti-Skid Tile',
    colorHex: '#c8d0d8',
    roughness: 0.72,
    metalness: 0.04,
    pattern: 'antiskid_tile',
  },
  {
    id: 'floor-epoxy-grey',
    name: 'Industrial Epoxy',
    colorHex: '#6e7f91',
    roughness: 0.24,
    metalness: 0.08,
    pattern: 'epoxy',
  },
  {
    id: 'floor-stainless-steel',
    name: 'Stainless Steel',
    colorHex: '#cfd6de',
    roughness: 0.28,
    metalness: 0.88,
    pattern: 'steel',
  },
  {
    id: 'floor-dark-slate',
    name: 'Heavy-Duty Charcoal Tile',
    colorHex: '#334155',
    roughness: 0.54,
    metalness: 0.1,
    pattern: 'tile',
  },
  {
    id: 'floor-polished-concrete',
    name: 'Troweled Industrial Concrete',
    colorHex: '#848d99',
    roughness: 0.68,
    metalness: 0.04,
    pattern: 'solid',
  },
  {
    id: 'floor-terracotta',
    name: 'Commercial Kitchen Terracotta',
    colorHex: '#9a5b44',
    roughness: 0.64,
    metalness: 0.04,
    pattern: 'tile',
  },
];

/**
 * Ensures the core commercial kitchen floor finishes (Anti-Skid Tile, Epoxy, Stainless Steel)
 * are always available even when hydrating older persisted database configs,
 * while preserving any custom admin-configured floor finishes.
 */
export function ensureCoreFloorFinishes(finishes: PlannerFinishOption[] | undefined | null): PlannerFinishOption[] {
  const existing = Array.isArray(finishes) ? finishes.filter((f) => Boolean(f && f.id)) : [];
  if (existing.length === 0) {
    return CORE_FLOOR_FINISHES.map((f) => ({ ...f }));
  }

  const byId = new Map<string, PlannerFinishOption>();
  existing.forEach((f) => byId.set(f.id, f));

  const hasAntiskid = existing.some(
    (f) => f.pattern === 'antiskid_tile' || f.id === 'floor-antiskid-tile'
  );
  const hasEpoxy = existing.some(
    (f) => f.pattern === 'epoxy' || f.id === 'floor-epoxy-grey'
  );
  const hasSteel = existing.some(
    (f) => f.pattern === 'steel' || f.id === 'floor-stainless-steel'
  );

  const additions: PlannerFinishOption[] = [];
  if (!hasAntiskid) {
    additions.push({ ...CORE_FLOOR_FINISHES[0] });
  }
  if (!hasEpoxy) {
    additions.push({ ...CORE_FLOOR_FINISHES[1] });
  }
  if (!hasSteel) {
    additions.push({ ...CORE_FLOOR_FINISHES[2] });
  }

  // Place newly injected core finishes up front so Anti-Skid Tile, Epoxy, and Stainless Steel
  // are immediately accessible when cycling.
  const merged: PlannerFinishOption[] = [...additions];
  for (const item of existing) {
    if (!merged.some((m) => m.id === item.id)) {
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Cycles cleanly through available floor finishes with wrap-around in either direction.
 */
export function cycleFloorFinish(
  finishes: PlannerFinishOption[],
  currentId: string,
  direction: 1 | -1 = 1
): PlannerFinishOption {
  const list = finishes.length > 0 ? finishes : CORE_FLOOR_FINISHES;
  const currentIdx = list.findIndex((f) => f.id === currentId);
  if (currentIdx === -1) return list[0];
  const nextIdx = (currentIdx + direction + list.length) % list.length;
  return list[nextIdx];
}

export interface FloorFinishUiMeta {
  specTag: string;
  swatchStyle: Record<string, string>;
}

/**
 * Returns compact UI metadata and CSS swatch preview styling for each floor texture.
 */
export function getFloorFinishUiMeta(finish: PlannerFinishOption): FloorFinishUiMeta {
  const base = finish.colorHex || '#94a3b8';
  const pattern = finish.pattern || 'solid';

  if (pattern === 'antiskid_tile') {
    return {
      specTag: 'R11 Non-Slip Grip',
      swatchStyle: {
        backgroundColor: base,
        backgroundImage:
          'radial-gradient(rgba(15,23,42,0.34) 1.2px, transparent 1.2px), linear-gradient(to right, rgba(15,23,42,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.28) 1px, transparent 1px)',
        backgroundSize: '5px 5px, 12px 12px, 12px 12px',
      },
    };
  }

  if (pattern === 'epoxy') {
    return {
      specTag: 'Seamless Resin Gloss',
      swatchStyle: {
        backgroundColor: base,
        backgroundImage:
          'radial-gradient(rgba(255,255,255,0.52) 1px, transparent 1.2px), radial-gradient(rgba(15,23,42,0.34) 1px, transparent 1.2px), linear-gradient(135deg, rgba(255,255,255,0.24) 0%, transparent 55%, rgba(15,23,42,0.16) 100%)',
        backgroundSize: '9px 9px, 11px 11px, 100% 100%',
        backgroundPosition: '0 0, 4px 5px, 0 0',
      },
    };
  }

  if (pattern === 'steel') {
    return {
      specTag: 'SS-304 Tread Plate',
      swatchStyle: {
        backgroundColor: base,
        backgroundImage:
          'repeating-linear-gradient(45deg, rgba(255,255,255,0.45) 0 2px, transparent 2px 7px), repeating-linear-gradient(-45deg, rgba(15,23,42,0.22) 0 2px, transparent 2px 7px), linear-gradient(135deg, #e2e8f0 0%, #94a3b8 50%, #e2e8f0 100%)',
      },
    };
  }

  if (pattern === 'tile') {
    return {
      specTag: 'Commercial Ceramic',
      swatchStyle: {
        backgroundColor: base,
        backgroundImage:
          'linear-gradient(to right, rgba(15,23,42,0.26) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.26) 1px, transparent 1px)',
        backgroundSize: '10px 10px',
      },
    };
  }

  return {
    specTag: 'Industrial Troweled',
    swatchStyle: {
      backgroundColor: base,
      backgroundImage:
        'linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(15,23,42,0.12) 100%)',
    },
  };
}

/**
 * Computes physical world-space UV tiling repeat so floor tiles, quartz epoxy, and
 * stainless-steel tread plates never stretch on rectangular kitchens.
 */
export function computeFloorTextureRepeat(
  roomLengthM: number,
  roomWidthM: number,
  pattern: FloorTexturePattern = 'solid'
): { repeatX: number; repeatY: number } {
  const safeL = Math.max(1, Number.isFinite(roomLengthM) ? roomLengthM : 6);
  const safeW = Math.max(1, Number.isFinite(roomWidthM) ? roomWidthM : 4.5);

  // Physical tile sheet spans in metres per 512px procedural tile:
  // - 4x4 300mm tiles = 1.2m
  // - Epoxy seamless resin sheet = 1.6m
  // - SS-304 tread plate panel = 1.1m
  // - Concrete sheet = 2.0m
  const spanM =
    pattern === 'antiskid_tile' || pattern === 'tile'
      ? 1.2
      : pattern === 'steel'
        ? 1.1
        : pattern === 'epoxy'
          ? 1.6
          : 2.0;

  return {
    repeatX: Math.max(1, Math.round((safeL / spanM) * 4) / 4),
    repeatY: Math.max(1, Math.round((safeW / spanM) * 4) / 4),
  };
}

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '#94a3b8').replace('#', '').trim();
  const full = clean.length === 3
    ? clean
        .split('')
        .map((c) => c + c)
        .join('')
    : clean.padEnd(6, '8').slice(0, 6);
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return { r: 148, g: 163, b: 184 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbCss(r: number, g: number, b: number, a = 1): string {
  return a < 1
    ? `rgba(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)}, ${a})`
    : `rgb(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)})`;
}

interface FloorTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function createCanvas2D(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

/**
 * Generates synchronized procedural 512x512 Albedo (sRGB), Roughness (Linear), and Bump (Linear)
 * textures for commercial kitchen flooring patterns.
 */
function buildProceduralFloorTextures(
  finish: PlannerFinishOption,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): FloorTextureSet | null {
  const size = 512;
  const albedoLayer = createCanvas2D(size);
  const roughLayer = createCanvas2D(size);
  const bumpLayer = createCanvas2D(size);
  if (!albedoLayer || !roughLayer || !bumpLayer) return null;

  const { ctx: aCtx } = albedoLayer;
  const { ctx: rCtx } = roughLayer;
  const { ctx: bCtx } = bumpLayer;

  const base = parseHexColor(finish.colorHex);
  const pattern: FloorTexturePattern = finish.pattern || 'solid';

  if (pattern === 'antiskid_tile') {
    const tiles = 4;
    const tilePx = size / tiles;
    const groutW = 7;

    // Dark hygienic epoxy grout background
    aCtx.fillStyle = rgbCss(base.r * 0.42, base.g * 0.44, base.b * 0.47);
    aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(235, 235, 235)'; // very matte grout
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(28, 28, 28)'; // recessed grout channel
    bCtx.fillRect(0, 0, size, size);

    for (let ty = 0; ty < tiles; ty++) {
      for (let tx = 0; tx < tiles; tx++) {
        const seed = ty * 17 + tx * 31 + 5;
        const delta = (deterministicHash(seed) - 0.5) * 18;
        const x0 = tx * tilePx + groutW / 2;
        const y0 = ty * tilePx + groutW / 2;
        const w = tilePx - groutW;
        const h = tilePx - groutW;

        // Subtle bevel + ceramic body
        aCtx.fillStyle = rgbCss(base.r + delta, base.g + delta, base.b + delta);
        aCtx.fillRect(x0, y0, w, h);

        // Soft highlight on top/left edge & shadow on bottom/right edge
        aCtx.fillStyle = 'rgba(255,255,255,0.14)';
        aCtx.fillRect(x0, y0, w, 3);
        aCtx.fillRect(x0, y0, 3, h);
        aCtx.fillStyle = 'rgba(15,23,42,0.14)';
        aCtx.fillRect(x0, y0 + h - 3, w, 3);
        aCtx.fillRect(x0 + w - 3, y0, 3, h);

        // Tile surface roughness & base elevation
        rCtx.fillStyle = 'rgb(168, 168, 168)';
        rCtx.fillRect(x0, y0, w, h);
        bCtx.fillStyle = 'rgb(142, 142, 142)';
        bCtx.fillRect(x0, y0, w, h);

        // Fine ceramic grit speckles
        for (let s = 0; s < 55; s++) {
          const sx = x0 + deterministicHash(seed * 97 + s * 3) * w;
          const sy = y0 + deterministicHash(seed * 131 + s * 5) * h;
          const dark = s % 2 === 0;
          aCtx.fillStyle = dark ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.12)';
          aCtx.fillRect(sx, sy, 2, 2);
        }

        // Tactile R11 anti-skid raised grip studs (6x6 grid per tile)
        const studCols = 6;
        const margin = 13;
        const spacing = (w - margin * 2) / (studCols - 1);
        for (let sy = 0; sy < studCols; sy++) {
          for (let sx = 0; sx < studCols; sx++) {
            const cx = x0 + margin + sx * spacing;
            const cy = y0 + margin + sy * spacing;

            // Shadow rim + highlighted stud cap in albedo
            aCtx.fillStyle = 'rgba(15,23,42,0.20)';
            aCtx.beginPath();
            aCtx.arc(cx + 1.2, cy + 1.4, 3.6, 0, Math.PI * 2);
            aCtx.fill();

            aCtx.fillStyle = rgbCss(base.r + delta + 18, base.g + delta + 18, base.b + delta + 18);
            aCtx.beginPath();
            aCtx.arc(cx, cy, 3.3, 0, Math.PI * 2);
            aCtx.fill();

            // Higher grip roughness on studs
            rCtx.fillStyle = 'rgb(218, 218, 218)';
            rCtx.beginPath();
            rCtx.arc(cx, cy, 3.6, 0, Math.PI * 2);
            rCtx.fill();

            // Prominent raised bump dot
            bCtx.fillStyle = 'rgb(245, 245, 245)';
            bCtx.beginPath();
            bCtx.arc(cx, cy, 3.5, 0, Math.PI * 2);
            bCtx.fill();
          }
        }
      }
    }
  } else if (pattern === 'epoxy') {
    // Seamless industrial self-leveling epoxy resin base
    aCtx.fillStyle = rgbCss(base.r, base.g, base.b);
    aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(64, 64, 64)'; // glossy resin base
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, size, size);

    // Subtle organic resin clouding / roller variation
    for (let i = 0; i < 36; i++) {
      const cx = deterministicHash(i * 19 + 1) * size;
      const cy = deterministicHash(i * 29 + 7) * size;
      const rad = 36 + deterministicHash(i * 41 + 3) * 84;
      const grad = aCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      const lift = i % 2 === 0 ? 16 : -14;
      grad.addColorStop(0, rgbCss(base.r + lift, base.g + lift, base.b + lift, 0.16));
      grad.addColorStop(1, rgbCss(base.r, base.g, base.b, 0));
      aCtx.fillStyle = grad;
      aCtx.fillRect(0, 0, size, size);
    }

    // Multi-tone broadcast quartz / vinyl epoxy safety flakes
    for (let i = 0; i < 1400; i++) {
      const fx = deterministicHash(i * 17 + 11) * size;
      const fy = deterministicHash(i * 23 + 37) * size;
      const fw = 2 + deterministicHash(i * 31 + 5) * 4.5;
      const fh = 1.5 + deterministicHash(i * 43 + 9) * 3.5;
      const rot = deterministicHash(i * 53 + 2) * Math.PI;
      const tone = i % 5;

      let flakeColor = 'rgba(241, 245, 249, 0.72)'; // crisp white/silver flake
      if (tone === 1) flakeColor = 'rgba(15, 23, 42, 0.56)'; // charcoal flake
      else if (tone === 2) flakeColor = 'rgba(203, 213, 225, 0.65)'; // light quartz
      else if (tone === 3) flakeColor = 'rgba(51, 65, 85, 0.45)'; // slate flake
      else if (tone === 4) flakeColor = 'rgba(226, 232, 240, 0.55)'; // pale frost

      aCtx.save();
      aCtx.translate(fx, fy);
      aCtx.rotate(rot);
      aCtx.fillStyle = flakeColor;
      aCtx.fillRect(-fw / 2, -fh / 2, fw, fh);
      aCtx.restore();

      rCtx.fillStyle = tone === 1 ? 'rgb(118, 118, 118)' : 'rgb(92, 92, 92)';
      rCtx.fillRect(fx, fy, fw * 0.8, fh * 0.8);

      bCtx.fillStyle = 'rgb(154, 154, 154)';
      bCtx.fillRect(fx, fy, fw * 0.7, fh * 0.7);
    }
  } else if (pattern === 'steel') {
    // SS-304 brushed stainless steel floor deck with diamond checker tread plate
    const grad = aCtx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, rgbCss(base.r + 14, base.g + 15, base.b + 16));
    grad.addColorStop(0.5, rgbCss(base.r - 6, base.g - 5, base.b - 4));
    grad.addColorStop(1, rgbCss(base.r + 12, base.g + 13, base.b + 14));
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = 'rgb(76, 76, 76)'; // polished-satin SS-304 base
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(112, 112, 112)';
    bCtx.fillRect(0, 0, size, size);

    // Fine directional brushed stainless micro-grain
    for (let y = 0; y < size; y++) {
      const h = deterministicHash(y * 13 + 7);
      const bright = h > 0.5;
      const alpha = 0.04 + Math.abs(h - 0.5) * 0.14;
      aCtx.fillStyle = bright ? `rgba(255,255,255,${alpha})` : `rgba(30,41,59,${alpha * 0.85})`;
      aCtx.fillRect(0, y, size, 1);

      const rv = clampByte(66 + h * 34);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, size, 1);
    }

    // Welded stainless plate panel seam border
    aCtx.strokeStyle = 'rgba(30, 41, 59, 0.36)';
    aCtx.lineWidth = 4;
    aCtx.strokeRect(2, 2, size - 4, size - 4);
    bCtx.strokeStyle = 'rgb(42, 42, 42)';
    bCtx.lineWidth = 4;
    bCtx.strokeRect(2, 2, size - 4, size - 4);

    // Alternating 45° / -45° raised SS-304 diamond checker tread lugs
    const cells = 8;
    const cellPx = size / cells;
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const cx = (gx + 0.5) * cellPx;
        const cy = (gy + 0.5) * cellPx;
        const angle = (gx + gy) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;

        // Draw a pair of crisp raised checker ribs per cell
        for (const offset of [-5.5, 5.5]) {
          const drawLug = (
            ctx: CanvasRenderingContext2D,
            fill: string,
            ox = 0,
            oy = 0,
            len = 24,
            wid = 5.4
          ) => {
            ctx.save();
            ctx.translate(cx + ox, cy + oy);
            ctx.rotate(angle);
            ctx.fillStyle = fill;
            ctx.beginPath();
            ctx.ellipse(0, offset, len / 2, wid / 2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          };

          // Subtle bevel drop shadow + metallic bright crest in albedo
          drawLug(aCtx, 'rgba(15, 23, 42, 0.24)', 1.5, 1.5, 24, 5.6);
          drawLug(aCtx, 'rgba(248, 250, 252, 0.58)', -0.6, -0.6, 23, 4.8);

          // Shinier crest on raised steel lugs
          drawLug(rCtx, 'rgb(44, 44, 44)', 0, 0, 23, 5.0);

          // Crisp high-relief bump lug
          drawLug(bCtx, 'rgb(245, 245, 245)', 0, 0, 24, 5.4);
        }
      }
    }
  } else if (pattern === 'tile') {
    const tiles = 4;
    const tilePx = size / tiles;
    const groutW = 6;

    aCtx.fillStyle = rgbCss(base.r * 0.45, base.g * 0.45, base.b * 0.45);
    aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(228, 228, 228)';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(34, 34, 34)';
    bCtx.fillRect(0, 0, size, size);

    for (let ty = 0; ty < tiles; ty++) {
      for (let tx = 0; tx < tiles; tx++) {
        const seed = ty * 23 + tx * 41 + 9;
        const delta = (deterministicHash(seed) - 0.5) * 16;
        const x0 = tx * tilePx + groutW / 2;
        const y0 = ty * tilePx + groutW / 2;
        const w = tilePx - groutW;
        const h = tilePx - groutW;

        aCtx.fillStyle = rgbCss(base.r + delta, base.g + delta, base.b + delta);
        aCtx.fillRect(x0, y0, w, h);

        // Beveled tile sheen
        aCtx.fillStyle = 'rgba(255,255,255,0.12)';
        aCtx.fillRect(x0, y0, w, 2);
        aCtx.fillRect(x0, y0, 2, h);

        const rBase = clampByte((finish.roughness ?? 0.52) * 255);
        rCtx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
        rCtx.fillRect(x0, y0, w, h);
        bCtx.fillStyle = 'rgb(168, 168, 168)';
        bCtx.fillRect(x0, y0, w, h);
      }
    }
  } else {
    // Solid / troweled industrial concrete
    aCtx.fillStyle = rgbCss(base.r, base.g, base.b);
    aCtx.fillRect(0, 0, size, size);
    const rBase = clampByte((finish.roughness ?? 0.68) * 255);
    rCtx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 42; i++) {
      const cx = deterministicHash(i * 19 + 3) * size;
      const cy = deterministicHash(i * 37 + 11) * size;
      const rad = 28 + deterministicHash(i * 59 + 5) * 90;
      const lift = i % 2 === 0 ? 14 : -14;
      const grad = aCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      grad.addColorStop(0, rgbCss(base.r + lift, base.g + lift, base.b + lift, 0.14));
      grad.addColorStop(1, rgbCss(base.r, base.g, base.b, 0));
      aCtx.fillStyle = grad;
      aCtx.fillRect(0, 0, size, size);
    }

    // Subtle expansion joint crosshair
    aCtx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    aCtx.lineWidth = 2;
    aCtx.beginPath();
    aCtx.moveTo(0, size / 2);
    aCtx.lineTo(size, size / 2);
    aCtx.moveTo(size / 2, 0);
    aCtx.lineTo(size / 2, size);
    aCtx.stroke();

    bCtx.strokeStyle = 'rgb(64, 64, 64)';
    bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(0, size / 2);
    bCtx.lineTo(size, size / 2);
    bCtx.moveTo(size / 2, 0);
    bCtx.lineTo(size / 2, size);
    bCtx.stroke();

    for (let i = 0; i < 500; i++) {
      const sx = deterministicHash(i * 29 + 1) * size;
      const sy = deterministicHash(i * 47 + 7) * size;
      aCtx.fillStyle = i % 2 === 0 ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.08)';
      aCtx.fillRect(sx, sy, 2, 2);
      bCtx.fillStyle = i % 2 === 0 ? 'rgb(142,142,142)' : 'rgb(116,116,116)';
      bCtx.fillRect(sx, sy, 2, 2);
    }
  }

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.max(1, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: configureTex(albedoLayer.canvas, true),
    roughnessMap: configureTex(roughLayer.canvas, false),
    bumpMap: configureTex(bumpLayer.canvas, false),
  };
}

export interface CreateFloorMaterialOptions {
  isSoftwareGl?: boolean;
  maxAnisotropy?: number;
}

/**
 * Creates a calibrated PBR floor material (`MeshPhysicalMaterial` for Epoxy / Stainless Steel,
 * `MeshStandardMaterial` for Anti-Skid Tile / Ceramic Tile / Concrete) with world-space UV tiling.
 */
export function createPlannerFloorMaterial(
  finish: PlannerFinishOption,
  roomLengthM: number,
  roomWidthM: number,
  options: CreateFloorMaterialOptions = {}
): THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial {
  const isSoftwareGl = Boolean(options.isSoftwareGl);
  const maxAnisotropy = isSoftwareGl ? 1 : Math.min(options.maxAnisotropy ?? 8, 8);
  const pattern: FloorTexturePattern = finish.pattern || 'solid';
  const { repeatX, repeatY } = computeFloorTextureRepeat(roomLengthM, roomWidthM, pattern);
  const maps = buildProceduralFloorTextures(finish, repeatX, repeatY, maxAnisotropy);

  const colorTint = maps ? 0xffffff : new THREE.Color(finish.colorHex || '#94a3b8');

  if (pattern === 'steel') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorTint,
      map: maps?.map ?? null,
      roughnessMap: maps?.roughnessMap ?? null,
      bumpMap: maps?.bumpMap ?? null,
      bumpScale: 0.015,
      metalness: Math.max(0.84, finish.metalness ?? 0.88),
      roughness: maps ? 0.92 : Math.min(0.32, finish.roughness ?? 0.28),
      reflectivity: 0.94,
      clearcoat: 0.34,
      clearcoatRoughness: 0.2,
      anisotropy: isSoftwareGl ? 0 : 0.45,
      envMapIntensity: 1.35,
    });
    mat.userData = {
      plannerFloorFinishId: finish.id,
      plannerFloorPattern: pattern,
    };
    return mat;
  }

  if (pattern === 'epoxy') {
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorTint,
      map: maps?.map ?? null,
      roughnessMap: maps?.roughnessMap ?? null,
      bumpMap: maps?.bumpMap ?? null,
      bumpScale: 0.004,
      metalness: Math.min(0.14, finish.metalness ?? 0.08),
      roughness: maps ? 0.95 : Math.min(0.3, finish.roughness ?? 0.24),
      reflectivity: 0.72,
      clearcoat: 0.58,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.05,
    });
    mat.userData = {
      plannerFloorFinishId: finish.id,
      plannerFloorPattern: pattern,
    };
    return mat;
  }

  const bumpScale =
    pattern === 'antiskid_tile' ? 0.018 : pattern === 'tile' ? 0.012 : 0.006;

  const mat = new THREE.MeshStandardMaterial({
    color: colorTint,
    map: maps?.map ?? null,
    roughnessMap: maps?.roughnessMap ?? null,
    bumpMap: maps?.bumpMap ?? null,
    bumpScale,
    metalness: finish.metalness ?? 0.05,
    roughness: maps ? 1.0 : (finish.roughness ?? 0.65),
    envMapIntensity: pattern === 'antiskid_tile' ? 0.82 : 0.9,
  });
  mat.userData = {
    plannerFloorFinishId: finish.id,
    plannerFloorPattern: pattern,
  };
  return mat;
}

function disposeMaterialWithMaps(mat: THREE.Material | THREE.Material[] | null | undefined) {
  if (!mat) return;
  const list = Array.isArray(mat) ? mat : [mat];
  const mapKeys = ['map', 'roughnessMap', 'bumpMap', 'normalMap', 'metalnessMap', 'aoMap'] as const;
  for (const m of list) {
    const record = m as unknown as Record<string, unknown>;
    for (const key of mapKeys) {
      const tex = record[key];
      if (tex && typeof (tex as THREE.Texture).dispose === 'function') {
        const userData = (tex as THREE.Texture).userData;
        if (!userData?.shared) {
          (tex as THREE.Texture).dispose();
        }
      }
    }
    m.dispose();
  }
}

/**
 * Replaces the floor mesh's PBR material in-place and cleanly disposes the prior
 * material + procedural CanvasTextures without tearing down surrounding room geometry.
 */
export function updateFloorMeshMaterial(
  floorMesh: THREE.Mesh,
  finish: PlannerFinishOption,
  roomLengthM: number,
  roomWidthM: number,
  options: CreateFloorMaterialOptions = {}
): THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial {
  const prevMat = floorMesh.material;
  const nextMat = createPlannerFloorMaterial(finish, roomLengthM, roomWidthM, options);
  floorMesh.material = nextMat;
  nextMat.needsUpdate = true;
  disposeMaterialWithMaps(prevMat);
  return nextMat;
}
