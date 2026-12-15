import * as THREE from 'three';
import { ChefWelcomeConfig } from '../../types';
import { OFFICIAL_LOGO_URL } from '../../utils/companyProfile';

// Official Indian Tricolour exact hex codes
export const INDIAN_TRICOLOUR = {
  SAFFRON: '#FF9933',
  WHITE: '#FFFFFF',
  GREEN: '#138808',
  GOLD_TRIM: '#D4AF37',
  SILVER_TRIM: '#CBD5E1',
} as const;

export interface FlagShaderUniforms {
  uZoneMask: { value: THREE.Texture | null };
  uHasZoneMask: { value: number };
  uTime: { value: number };
  uLightSweepEnabled: { value: number };
  uBorderAnimEnabled: { value: number };
  uGlowIntensity: { value: number };
  uAnimSpeed: { value: number };
}

export interface UpgradedFlagTexturePack {
  colorTex: THREE.CanvasTexture;
  bumpTex: THREE.CanvasTexture;
  maskTex: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Loads an image safely for WebGL CanvasTexture usage.
 * Avoids unnecessary crossOrigin header rejections on data: URLs and retries gracefully
 * without crossOrigin if an external server omits CORS headers.
 */
export function loadFlagImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const trimmed = String(src || '').trim();
    if (!trimmed) {
      resolve(null);
      return;
    }

    const img = new Image();
    if (!trimmed.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = trimmed;
  });
}

interface VisibleBounds {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Measures the exact non-transparent visual bounding box of the original logo image
 * WITHOUT modifying any pixel colour values, so empty PNG margins do not shrink or
 * misalign the logo off the exact horizontal/vertical centre of the flag.
 */
function measureVisibleLogoBounds(img: HTMLImageElement): VisibleBounds {
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const full: VisibleBounds = { sx: 0, sy: 0, sw: natW, sh: natH };

  try {
    const sampleScale = Math.min(1, 512 / Math.max(natW, natH));
    const sw = Math.max(1, Math.round(natW * sampleScale));
    const sh = Math.max(1, Math.round(natH * sampleScale));
    const probe = document.createElement('canvas');
    probe.width = sw;
    probe.height = sh;
    const pCtx = probe.getContext('2d', { willReadFrequently: true });
    if (!pCtx) return full;

    pCtx.clearRect(0, 0, sw, sh);
    pCtx.drawImage(img, 0, 0, sw, sh);
    const { data } = pCtx.getImageData(0, 0, sw, sh);

    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;

    // Detect whether the image has meaningful transparency
    let hasTransparentBorder = false;
    for (let x = 0; x < sw; x += Math.max(1, Math.floor(sw / 16))) {
      if (data[x * 4 + 3] < 24) {
        hasTransparentBorder = true;
        break;
      }
    }
    if (!hasTransparentBorder) {
      return full;
    }

    for (let y = 0; y < sh; y++) {
      const rowOffset = y * sw * 4;
      for (let x = 0; x < sw; x++) {
        const alpha = data[rowOffset + x * 4 + 3];
        if (alpha > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) return full;

    // Keep a small 1.5% safety pad around anti-aliased edges so nothing ever clips
    const padX = Math.ceil((maxX - minX) * 0.015) + 1;
    const padY = Math.ceil((maxY - minY) * 0.015) + 1;
    const rx0 = Math.max(0, Math.floor((minX - padX) / sampleScale));
    const ry0 = Math.max(0, Math.floor((minY - padY) / sampleScale));
    const rx1 = Math.min(natW, Math.ceil((maxX + padX + 1) / sampleScale));
    const ry1 = Math.min(natH, Math.ceil((maxY + padY + 1) / sampleScale));

    if (rx1 - rx0 < 8 || ry1 - ry0 < 8) return full;
    return { sx: rx0, sy: ry0, sw: rx1 - rx0, sh: ry1 - ry0 };
  } catch {
    // Graceful fallback if canvas readback is blocked by CORS on a third-party image
    return full;
  }
}

/**
 * Draws the balanced 4-sided Indian Tricolour border with 45-degree mitered corners
 * and subtle 3D raised-edge metallic bevel lighting:
 *  - Top border: Saffron (#FF9933)
 *  - Right border: Pure White (#FFFFFF) with refined metallic hairline contrast
 *  - Bottom border: India Green (#138808)
 *  - Left border: Coordinated Indian Tricolour band (Saffron top -> White middle -> Green bottom)
 */
function drawIndianTricolourBorder(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  thickness: number
): void {
  const b = thickness;

  // --- 1. TOP BORDER: SAFFRON (#FF9933) ---
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width - b, b);
  ctx.lineTo(b, b);
  ctx.closePath();
  const topGrad = ctx.createLinearGradient(0, 0, 0, b);
  topGrad.addColorStop(0, '#FFA64D'); // subtle 3D raised highlight ridge
  topGrad.addColorStop(0.22, INDIAN_TRICOLOUR.SAFFRON);
  topGrad.addColorStop(0.82, INDIAN_TRICOLOUR.SAFFRON);
  topGrad.addColorStop(1, '#E07D1C'); // soft 3D inner bevel crease
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.restore();

  // --- 2. RIGHT BORDER: WHITE (#FFFFFF) ---
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(width, 0);
  ctx.lineTo(width, height);
  ctx.lineTo(width - b, height - b);
  ctx.lineTo(width - b, b);
  ctx.closePath();
  const rightGrad = ctx.createLinearGradient(width - b, 0, width, 0);
  rightGrad.addColorStop(0, '#EDF2F7'); // crisp inner bevel separation from satin cloth
  rightGrad.addColorStop(0.18, INDIAN_TRICOLOUR.WHITE);
  rightGrad.addColorStop(0.84, INDIAN_TRICOLOUR.WHITE);
  rightGrad.addColorStop(1, '#E2E8F0'); // outer raised edge depth
  ctx.fillStyle = rightGrad;
  ctx.fill();
  ctx.restore();

  // --- 3. BOTTOM BORDER: INDIA GREEN (#138808) ---
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(width, height);
  ctx.lineTo(0, height);
  ctx.lineTo(b, height - b);
  ctx.lineTo(width - b, height - b);
  ctx.closePath();
  const botGrad = ctx.createLinearGradient(0, height - b, 0, height);
  botGrad.addColorStop(0, '#1CA311'); // raised inner bevel catchlight
  botGrad.addColorStop(0.2, INDIAN_TRICOLOUR.GREEN);
  botGrad.addColorStop(0.82, INDIAN_TRICOLOUR.GREEN);
  botGrad.addColorStop(1, '#0E6B06'); // outer bottom raised shadow
  ctx.fillStyle = botGrad;
  ctx.fill();
  ctx.restore();

  // --- 4. LEFT BORDER: COORDINATED INDIAN TRICOLOUR TREATMENT ---
  // Seamlessly connects Top Saffron (top 1/3) -> Luminous White (middle 1/3) -> Bottom India Green (bottom 1/3)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(b, b);
  ctx.lineTo(b, height - b);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.clip();

  const third = height / 3;
  // Top third: Saffron (unites seamlessly with top border)
  const leftSaffron = ctx.createLinearGradient(0, 0, b, 0);
  leftSaffron.addColorStop(0, '#FFA64D');
  leftSaffron.addColorStop(0.24, INDIAN_TRICOLOUR.SAFFRON);
  leftSaffron.addColorStop(0.82, INDIAN_TRICOLOUR.SAFFRON);
  leftSaffron.addColorStop(1, '#E07D1C');
  ctx.fillStyle = leftSaffron;
  ctx.fillRect(0, 0, b, Math.ceil(third));

  // Middle third: Pure White
  const leftWhite = ctx.createLinearGradient(0, 0, b, 0);
  leftWhite.addColorStop(0, '#E2E8F0');
  leftWhite.addColorStop(0.2, INDIAN_TRICOLOUR.WHITE);
  leftWhite.addColorStop(0.82, INDIAN_TRICOLOUR.WHITE);
  leftWhite.addColorStop(1, '#EDF2F7');
  ctx.fillStyle = leftWhite;
  ctx.fillRect(0, Math.floor(third), b, Math.ceil(third) + 1);

  // Bottom third: India Green (unites seamlessly with bottom border)
  const leftGreen = ctx.createLinearGradient(0, 0, b, 0);
  leftGreen.addColorStop(0, '#1CA311');
  leftGreen.addColorStop(0.22, INDIAN_TRICOLOUR.GREEN);
  leftGreen.addColorStop(0.82, INDIAN_TRICOLOUR.GREEN);
  leftGreen.addColorStop(1, '#0E6B06');
  ctx.fillStyle = leftGreen;
  ctx.fillRect(0, Math.floor(third * 2), b, Math.ceil(height - third * 2));

  // Delicate metallic micro-seam lines separating the left tricolour segments
  ctx.fillStyle = 'rgba(212, 175, 55, 0.55)';
  ctx.fillRect(0, Math.round(third) - 1, b, 2);
  ctx.fillRect(0, Math.round(third * 2) - 1, b, 2);
  ctx.restore();

  // --- 5. SUBTLE 3D RAISED-EDGE METALLIC PIPING & INNER SEPARATION ---
  // Crisp outer champagne-gold metallic edge rim
  ctx.save();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.72)';
  ctx.lineWidth = Math.max(2, Math.round(b * 0.08));
  ctx.strokeRect(
    ctx.lineWidth / 2,
    ctx.lineWidth / 2,
    width - ctx.lineWidth,
    height - ctx.lineWidth
  );

  // Subtle dark shadow groove immediately inside the Tricolour border for 3D raised relief
  const innerShadowW = Math.max(3, Math.round(b * 0.12));
  ctx.strokeStyle = 'rgba(11, 45, 92, 0.14)';
  ctx.lineWidth = innerShadowW;
  ctx.strokeRect(
    b + innerShadowW / 2,
    b + innerShadowW / 2,
    width - b * 2 - innerShadowW,
    height - b * 2 - innerShadowW
  );

  // Crisp inner champagne-gold pinstripe separating the Tricolour frame from the white satin field
  const pinW = Math.max(2, Math.round(b * 0.085));
  ctx.strokeStyle = INDIAN_TRICOLOUR.GOLD_TRIM;
  ctx.lineWidth = pinW;
  ctx.strokeRect(b, b, width - b * 2, height - b * 2);

  // Subtle metallic bevel hairlines on the 45-degree miter corners (top-right & bottom-right)
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.48)';
  ctx.lineWidth = Math.max(1.5, b * 0.05);
  ctx.beginPath();
  ctx.moveTo(width, 0);
  ctx.lineTo(width - b, b);
  ctx.moveTo(width, height);
  ctx.lineTo(width - b, height - b);
  ctx.stroke();
  ctx.restore();
}

/**
 * Generates the three perfectly UV-aligned textures for the upgraded KitchKraft flag:
 *  1. colorTex (SRGBColorSpace): Luxury satin cloth + 4-sided Indian Tricolour border +
 *     100% original full-colour KitchKraft logo centred cleanly with exact aspect ratio.
 *  2. bumpTex (Linear): Subtle silk weave + 3D raised Tricolour border bevel +
 *     gentle 3D embossed logo relief derived strictly from the logo silhouette.
 *  3. maskTex (Linear): R = Logo mask, G = Tricolour border mask, B = continuous clockwise
 *     perimeter progress (0..1) around all 4 sides for the GPU light-sweep shader.
 */
export async function buildUpgradedFlagTexturePack(
  config: ChefWelcomeConfig,
  companyLogoUrl?: string,
  isSoftwareGl = false
): Promise<UpgradedFlagTexturePack> {
  const width = isSoftwareGl ? 1280 : 2048;
  const height = isSoftwareGl ? 720 : 1152;
  const flagCfg = config.flag;

  const tricolourEnabled = flagCfg.tricolourBorderEnabled !== false;
  const borderThicknessScale = Math.max(0.5, Math.min(2.0, flagCfg.tricolourBorderThickness ?? 1.0));
  const borderPx = tricolourEnabled
    ? Math.max(24, Math.round(height * 0.058 * borderThicknessScale))
    : Math.max(18, Math.round(height * 0.036));

  // --- 1. COLOR CANVAS ---
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d');

  // --- 2. BUMP / 3D RELIEF CANVAS ---
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');

  // --- 3. ZONE MASK CANVAS (R: logo, G: border, B: border perimeter 0..1) ---
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = Math.round(width / 2);
  maskCanvas.height = Math.round(height / 2);
  const mCtx = maskCanvas.getContext('2d');

  // Load original KitchKraft company logo (preserving 100% original colours & transparency)
  const effectiveLogoUrl = flagCfg.useOriginalCompanyLogo
    ? companyLogoUrl || OFFICIAL_LOGO_URL
    : flagCfg.logoUrl || companyLogoUrl || OFFICIAL_LOGO_URL;

  let logoImg = await loadFlagImageSafe(effectiveLogoUrl);
  if (!logoImg && effectiveLogoUrl !== OFFICIAL_LOGO_URL) {
    logoImg = await loadFlagImageSafe(OFFICIAL_LOGO_URL);
  }

  // Compute exact centered logo placement inside the safe inner area
  let logoDrawRect: {
    sx: number;
    sy: number;
    sw: number;
    sh: number;
    dx: number;
    dy: number;
    dw: number;
    dh: number;
  } | null = null;

  if (logoImg && (logoImg.naturalWidth || logoImg.width) > 0 && (logoImg.naturalHeight || logoImg.height) > 0) {
    const bounds = measureVisibleLogoBounds(logoImg);
    const aspect = bounds.sw / Math.max(1, bounds.sh);

    const safeMarginX = borderPx + Math.round(width * 0.085);
    const safeMarginY = borderPx + Math.round(height * 0.085);
    const innerW = Math.max(120, width - safeMarginX * 2);
    const innerH = Math.max(100, height - safeMarginY * 2);

    const scaleFactor = Math.max(0.4, Math.min(1.6, flagCfg.logoScale || 1.0));
    const maxW = innerW * 0.86 * scaleFactor;
    const maxH = innerH * 0.88 * scaleFactor;

    let dw = maxW;
    let dh = dw / aspect;
    if (dh > maxH) {
      dh = maxH;
      dw = dh * aspect;
    }

    // Clamp gently so the logo never collides with the Tricolour border unless user intentionally offsets
    const maxAllowedW = Math.max(120, width - borderPx * 2.4);
    const maxAllowedH = Math.max(100, height - borderPx * 2.4);
    if (dw > maxAllowedW) {
      dw = maxAllowedW;
      dh = dw / aspect;
    }
    if (dh > maxAllowedH) {
      dh = maxAllowedH;
      dw = dh * aspect;
    }

    const cx = width * (0.5 + (flagCfg.logoOffsetX || 0));
    const cy = height * (0.5 + (flagCfg.logoOffsetY || 0));

    logoDrawRect = {
      sx: bounds.sx,
      sy: bounds.sy,
      sw: bounds.sw,
      sh: bounds.sh,
      dx: cx - dw / 2,
      dy: cy - dh / 2,
      dw,
      dh,
    };
  }

  // ==================== DRAW COLOR CANVAS ====================
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const baseColor = flagCfg.fabricBaseColor || '#F8FAFC';

    // Crisp pure white / pearl-satin center field so original KitchKraft brand colours pop vividly
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      height * 0.08,
      width * 0.5,
      height * 0.5,
      width * 0.65
    );
    bgGrad.addColorStop(0, '#FFFFFF');
    bgGrad.addColorStop(0.68, '#FCFDFF');
    bgGrad.addColorStop(1, baseColor);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Optional custom admin fabric texture (kept subtle so it never distorts logo colours)
    if (flagCfg.fabricTextureUrl) {
      const fabImg = await loadFlagImageSafe(flagCfg.fabricTextureUrl);
      if (fabImg) {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.drawImage(fabImg, 0, 0, width, height);
        ctx.restore();
      }
    }

    // Fine luxury woven satin horizontal & vertical micro-threads
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.022)';
    ctx.lineWidth = 1;
    const step = isSoftwareGl ? 8 : 10;
    for (let y = borderPx; y < height - borderPx; y += step) {
      ctx.beginPath();
      ctx.moveTo(borderPx, y);
      ctx.lineTo(width - borderPx, y);
      ctx.stroke();
    }
    ctx.restore();

    // Very subtle side pole sleeve hem depth (strictly at the outer pole edges)
    const hemW = Math.round(borderPx * 0.65);
    const leftHem = ctx.createLinearGradient(0, 0, hemW, 0);
    leftHem.addColorStop(0, 'rgba(7, 23, 47, 0.16)');
    leftHem.addColorStop(1, 'rgba(7, 23, 47, 0)');
    ctx.fillStyle = leftHem;
    ctx.fillRect(0, 0, hemW, height);

    const rightHem = ctx.createLinearGradient(width - hemW, 0, width, 0);
    rightHem.addColorStop(0, 'rgba(7, 23, 47, 0)');
    rightHem.addColorStop(1, 'rgba(7, 23, 47, 0.16)');
    ctx.fillStyle = rightHem;
    ctx.fillRect(width - hemW, 0, hemW, height);

    // Draw the 4-sided Indian Tricolour border (or classic fallback trim if disabled by admin)
    if (tricolourEnabled) {
      drawIndianTricolourBorder(ctx, width, height, borderPx);
    } else {
      const accentColor = flagCfg.fabricAccentColor || '#07834B';
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, 0, width, borderPx);
      ctx.fillRect(0, height - borderPx, width, borderPx);
      ctx.fillStyle = INDIAN_TRICOLOUR.GOLD_TRIM;
      ctx.fillRect(0, borderPx, width, 6);
      ctx.fillRect(0, height - borderPx - 6, width, 6);
    }

    // Draw the COMPLETE ORIGINAL FULL-COLOUR KitchKraft Logo in exact centre
    // Zero colour filters, zero dark overlays, zero monochrome tinting!
    if (logoImg && logoDrawRect) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1.0;
      ctx.filter = 'none';
      ctx.drawImage(
        logoImg,
        logoDrawRect.sx,
        logoDrawRect.sy,
        logoDrawRect.sw,
        logoDrawRect.sh,
        logoDrawRect.dx,
        logoDrawRect.dy,
        logoDrawRect.dw,
        logoDrawRect.dh
      );
      ctx.restore();
    }
  }

  // ==================== DRAW 3D BUMP / EMBOSSED RELIEF CANVAS ====================
  if (bCtx) {
    // Mid-gray baseline (128) = flat satin surface
    bCtx.fillStyle = 'rgb(126, 126, 126)';
    bCtx.fillRect(0, 0, width, height);

    // Fine satin fabric weave relief
    bCtx.strokeStyle = 'rgb(134, 134, 134)';
    bCtx.lineWidth = 2;
    for (let y = 0; y < height; y += 12) {
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(width, y);
      bCtx.stroke();
    }

    // Raised 3D beveled Indian Tricolour border frame
    if (tricolourEnabled) {
      // Soft outer chamfer ramp
      bCtx.fillStyle = 'rgb(214, 214, 214)';
      bCtx.fillRect(0, 0, width, borderPx);
      bCtx.fillRect(0, height - borderPx, width, borderPx);
      bCtx.fillRect(0, 0, borderPx, height);
      bCtx.fillRect(width - borderPx, 0, borderPx, height);

      // Raised center crest along the Tricolour band for crisp 3D bevel highlight
      const inset = Math.round(borderPx * 0.28);
      bCtx.strokeStyle = 'rgb(244, 244, 244)';
      bCtx.lineWidth = Math.max(4, Math.round(borderPx * 0.36));
      bCtx.strokeRect(
        borderPx / 2,
        borderPx / 2,
        width - borderPx,
        height - borderPx
      );

      // Recessed stitching groove right inside the inner border seam
      bCtx.strokeStyle = 'rgb(96, 96, 96)';
      bCtx.lineWidth = Math.max(3, Math.round(inset * 0.45));
      bCtx.strokeRect(borderPx + 2, borderPx + 2, width - borderPx * 2 - 4, height - borderPx * 2 - 4);
    }

    // Subtle 3D embossed relief derived ONLY from the original logo silhouette (alpha channel)
    if (logoImg && logoDrawRect) {
      const embossCanvas = document.createElement('canvas');
      embossCanvas.width = Math.max(1, Math.round(logoDrawRect.dw));
      embossCanvas.height = Math.max(1, Math.round(logoDrawRect.dh));
      const eCtx = embossCanvas.getContext('2d');
      if (eCtx) {
        eCtx.clearRect(0, 0, embossCanvas.width, embossCanvas.height);
        eCtx.drawImage(
          logoImg,
          logoDrawRect.sx,
          logoDrawRect.sy,
          logoDrawRect.sw,
          logoDrawRect.sh,
          0,
          0,
          embossCanvas.width,
          embossCanvas.height
        );
        // Convert logo silhouette alpha into clean raised grayscale height without touching colorCanvas
        eCtx.globalCompositeOperation = 'source-in';
        eCtx.fillStyle = 'rgb(220, 220, 220)';
        eCtx.fillRect(0, 0, embossCanvas.width, embossCanvas.height);

        bCtx.save();
        bCtx.shadowColor = 'rgb(196, 196, 196)';
        bCtx.shadowBlur = Math.max(4, Math.round(width * 0.004));
        bCtx.drawImage(embossCanvas, logoDrawRect.dx, logoDrawRect.dy);
        bCtx.restore();
      }
    }
  }

  // ==================== DRAW ZONE MASK CANVAS (R=logo, G=border, B=perimeter) ====================
  if (mCtx) {
    const mw = maskCanvas.width;
    const mh = maskCanvas.height;
    const mb = Math.max(8, Math.round(borderPx * (mw / width)));

    mCtx.fillStyle = 'rgb(0, 0, 0)';
    mCtx.fillRect(0, 0, mw, mh);

    // 1. Paint Tricolour Border Mask (Green = 255) + Clockwise Perimeter Progress (Blue = 0..255)
    if (tricolourEnabled) {
      const maskImgData = mCtx.getImageData(0, 0, mw, mh);
      const md = maskImgData.data;
      const totalPerim = 2 * mw + 2 * mh;

      for (let y = 0; y < mh; y++) {
        const isTop = y < mb;
        const isBottom = y >= mh - mb;
        for (let x = 0; x < mw; x++) {
          const isLeft = x < mb;
          const isRight = x >= mw - mb;
          if (!isTop && !isBottom && !isLeft && !isRight) continue;

          // Distance to each side so mitered corners pick the exact right perimeter side
          const dTop = y;
          const dBottom = mh - 1 - y;
          const dLeft = x;
          const dRight = mw - 1 - x;
          const minD = Math.min(dTop, dBottom, dLeft, dRight);

          let perimDist = 0;
          if (minD === dTop) {
            perimDist = x;
          } else if (minD === dRight) {
            perimDist = mw + y;
          } else if (minD === dBottom) {
            perimDist = mw + mh + (mw - 1 - x);
          } else {
            perimDist = 2 * mw + mh + (mh - 1 - y);
          }

          const idx = (y * mw + x) * 4;
          md[idx + 1] = 255; // G = border mask
          md[idx + 2] = Math.min(255, Math.max(0, Math.round((perimDist / totalPerim) * 255))); // B = clockwise perimeter
          md[idx + 3] = 255;
        }
      }
      mCtx.putImageData(maskImgData, 0, 0);
    }

    // 2. Paint Central Logo Silhouette into Red channel (R = 255)
    if (logoImg && logoDrawRect) {
      const sxRatio = mw / width;
      const syRatio = mh / height;
      const lw = Math.max(1, Math.round(logoDrawRect.dw * sxRatio));
      const lh = Math.max(1, Math.round(logoDrawRect.dh * syRatio));
      const lx = Math.round(logoDrawRect.dx * sxRatio);
      const ly = Math.round(logoDrawRect.dy * syRatio);

      const logoMaskTmp = document.createElement('canvas');
      logoMaskTmp.width = lw;
      logoMaskTmp.height = lh;
      const lmCtx = logoMaskTmp.getContext('2d');
      if (lmCtx) {
        lmCtx.clearRect(0, 0, lw, lh);
        lmCtx.drawImage(
          logoImg,
          logoDrawRect.sx,
          logoDrawRect.sy,
          logoDrawRect.sw,
          logoDrawRect.sh,
          0,
          0,
          lw,
          lh
        );
        // Tint non-transparent logo pixels pure red (preserving anti-aliased alpha)
        lmCtx.globalCompositeOperation = 'source-in';
        lmCtx.fillStyle = 'rgb(255, 0, 0)';
        lmCtx.fillRect(0, 0, lw, lh);

        mCtx.save();
        mCtx.globalCompositeOperation = 'lighter';
        mCtx.drawImage(logoMaskTmp, lx, ly);
        mCtx.restore();
      }
    }
  }

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.minFilter = THREE.LinearMipmapLinearFilter;
  colorTex.magFilter = THREE.LinearFilter;
  colorTex.wrapS = THREE.ClampToEdgeWrapping;
  colorTex.wrapT = THREE.ClampToEdgeWrapping;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.minFilter = THREE.LinearMipmapLinearFilter;
  bumpTex.magFilter = THREE.LinearFilter;
  bumpTex.wrapS = THREE.ClampToEdgeWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.needsUpdate = true;

  const maskTex = new THREE.CanvasTexture(maskCanvas);
  maskTex.minFilter = THREE.LinearFilter;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.generateMipmaps = false;
  maskTex.wrapS = THREE.ClampToEdgeWrapping;
  maskTex.wrapT = THREE.ClampToEdgeWrapping;
  maskTex.needsUpdate = true;

  return {
    colorTex,
    bumpTex,
    maskTex,
    dispose: () => {
      colorTex.dispose();
      bumpTex.dispose();
      maskTex.dispose();
    },
  };
}

/**
 * Creates a PBR MeshPhysicalMaterial extended via onBeforeCompile to:
 *  1. Lock 100% authentic KitchKraft original logo colours and Indian Tricolour border colours
 *     against over-exposed / coloured stage lights while preserving realistic 3D cloth folds
 *     and raised-edge bump lighting.
 *  2. Run GPU-native cinematic light sweep across the central logo (~1.75s sweep every ~5s)
 *     and smooth clockwise illuminated pulse around the 4-sided Tricolour border.
 */
export function createUpgradedFlagMaterial(
  config: ChefWelcomeConfig
): { material: THREE.MeshPhysicalMaterial; uniforms: FlagShaderUniforms } {
  const uniforms: FlagShaderUniforms = {
    uZoneMask: { value: null },
    uHasZoneMask: { value: 0 },
    uTime: { value: 0 },
    uLightSweepEnabled: { value: config.flag.lightSweepEnabled === false ? 0 : 1 },
    uBorderAnimEnabled: { value: config.flag.borderAnimationEnabled === false ? 0 : 1 },
    uGlowIntensity: { value: Math.max(0, Math.min(1, (config.flag.lightGlowIntensity ?? 65) / 100)) },
    uAnimSpeed: { value: Math.max(0.5, Math.min(2.0, config.flag.lightAnimationSpeed ?? 1.0)) },
  };

  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFFFF'),
    roughness: 0.52,
    metalness: 0.05,
    sheen: 0.32,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#FFFFFF'),
    envMapIntensity: 0.22,
    bumpScale: 0.026,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.01,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uZoneMask = uniforms.uZoneMask;
    shader.uniforms.uHasZoneMask = uniforms.uHasZoneMask;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uLightSweepEnabled = uniforms.uLightSweepEnabled;
    shader.uniforms.uBorderAnimEnabled = uniforms.uBorderAnimEnabled;
    shader.uniforms.uGlowIntensity = uniforms.uGlowIntensity;
    shader.uniforms.uAnimSpeed = uniforms.uAnimSpeed;

    shader.vertexShader =
      `varying vec2 vFlagUv;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvFlagUv = uv;`
      );

    const fragUniformDecl = `
uniform sampler2D uZoneMask;
uniform float uHasZoneMask;
uniform float uTime;
uniform float uLightSweepEnabled;
uniform float uBorderAnimEnabled;
uniform float uGlowIntensity;
uniform float uAnimSpeed;
varying vec2 vFlagUv;
`;

    const fragEffectChunk = `
if (uHasZoneMask > 0.5) {
  vec4 kkMask = texture2D(uZoneMask, vFlagUv);
  float logoMask = clamp(kkMask.r, 0.0, 1.0);
  float borderMask = clamp(kkMask.g, 0.0, 1.0);
  float borderPerim = kkMask.b;

  // Neutral 3D cloth fold & raised-edge bevel lighting from perturbed surface normal
  vec3 kkNorm = normalize(normal);
  float foldDot = clamp(dot(kkNorm, normalize(vec3(0.22, 0.34, 0.91))), 0.0, 1.0);
  float foldShade = mix(0.76, 1.05, pow(foldDot, 0.85));
  float bevelSpec = pow(clamp(dot(kkNorm, normalize(vec3(0.18, 0.42, 0.89))), 0.0, 1.0), 18.0);

  // Clamp hot over-lit PBR cloth peaks so colours never wash out under ACES tone mapping
  vec3 pbrCloth = min(gl_FragColor.rgb, vec3(1.16));
  vec3 trueAlbedoLit = diffuseColor.rgb * foldShade;

  // 1. Cloth background: balanced silky shading with true ivory/white purity
  vec3 finalRgb = mix(pbrCloth, trueAlbedoLit, 0.48);

  // 2. Indian Tricolour Border: exact Saffron / White / Green fidelity + 3D raised metallic sheen
  vec3 tricolourLit = trueAlbedoLit + vec3(0.085, 0.082, 0.075) * bevelSpec;
  finalRgb = mix(finalRgb, tricolourLit, borderMask * 0.84);

  // 3. Central KitchKraft Logo: 100% authentic original brand colours + subtle 3D embossed bevel
  vec3 logoLit = trueAlbedoLit * 1.03 + diffuseColor.rgb * (0.14 * bevelSpec);
  finalRgb = mix(finalRgb, logoLit, logoMask * 0.90);

  // 4. Premium 3D Cinematic Timing (~1.75s active sweep every ~5.0s cycle, smooth ease-in/out)
  float animSpd = max(0.4, uAnimSpeed);
  float cycleDur = 5.0 / animSpd;
  float sweepDur = 1.75 / animSpd;
  float cycleT = mod(uTime + 0.55, cycleDur);
  float sweepProgress = clamp(cycleT / sweepDur, 0.0, 1.0);
  float inSweep = step(cycleT, sweepDur);
  float smoothEnv = sin(sweepProgress * 3.14159265) * inSweep;
  float glow = clamp(uGlowIntensity, 0.0, 1.0);

  // A. Central Logo 3D Metallic Light Sweep & Soft Luminous Highlight
  if (uLightSweepEnabled > 0.5 && glow > 0.005) {
    float diagCoord = vFlagUv.x * 0.78 + (1.0 - vFlagUv.y) * 0.44 - 0.11;
    float beamPos = mix(-0.22, 1.22, sweepProgress);
    float beamDist = abs(diagCoord - beamPos);
    float softSweep = exp(-beamDist * beamDist * 44.0) * smoothEnv;
    float sharpSpec = exp(-beamDist * beamDist * 210.0) * smoothEnv;
    float breathePulse = smoothEnv * smoothEnv;

    // Enhance original logo colours (blue stays vivid cobalt, green stays vivid emerald)
    vec3 logoColourGlow = diffuseColor.rgb * (0.44 * softSweep + 0.14 * breathePulse);
    vec3 logoMetalSheen = vec3(1.0, 0.985, 0.94) * (0.24 * sharpSpec + 0.14 * softSweep * bevelSpec);
    finalRgb += (logoColourGlow + logoMetalSheen) * logoMask * glow;

    // Delicate satin light reflection gliding gently across cloth behind logo
    finalRgb += vec3(0.96, 0.98, 1.0) * (0.045 * sharpSpec) * (1.0 - borderMask) * (1.0 - logoMask) * glow;
  }

  // B. Indian Tricolour Border Smooth Travelling Perimeter Pulse & Illuminated Edge
  if (uBorderAnimEnabled > 0.5 && glow > 0.005) {
    float travelPos = fract(uTime * 0.20 * animSpd);
    float d1 = abs(borderPerim - travelPos);
    float wrapD1 = min(d1, 1.0 - d1);
    float d2 = abs(borderPerim - fract(travelPos + 0.5));
    float wrapD2 = min(d2, 1.0 - d2);

    float travelPulse = exp(-wrapD1 * wrapD1 * 32.0) + 0.52 * exp(-wrapD2 * wrapD2 * 32.0);
    float borderEnvelope = 0.40 * travelPulse + smoothEnv * (0.34 + 0.50 * travelPulse);

    // Keep Saffron, White & Green true while adding an illuminated 3D border edge sheen
    vec3 borderGlow = diffuseColor.rgb * (0.34 * borderEnvelope);
    vec3 borderRimShine = vec3(1.0, 0.985, 0.93) * (0.20 * travelPulse * (0.55 + 0.45 * bevelSpec));
    finalRgb += (borderGlow + borderRimShine) * borderMask * glow;
  }

  gl_FragColor.rgb = finalRgb;
}
#include <tonemapping_fragment>
`;

    shader.fragmentShader =
      fragUniformDecl +
      shader.fragmentShader.replace('#include <tonemapping_fragment>', fragEffectChunk);
  };

  material.customProgramCacheKey = () => 'kitchkraft-tricolour-flag-pbr-v1';

  return { material, uniforms };
}
