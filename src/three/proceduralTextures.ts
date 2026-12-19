import * as THREE from 'three';
import type { ExpressionId, FaceMaskStyle, FacialHairStyle } from '../types/studio';

/**
 * Generate a tileable procedural cobblestone / stone PBR albedo + bump + roughness set.
 */
export function createGroundTextures(
  kind: 'cobble' | 'magma' | 'wood' | 'stone',
  maxAnisotropy: number
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  if (kind === 'cobble') {
    ctx.fillStyle = '#1b2029';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#1f1f1f';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#505050';
    rCtx.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 8;
    const cellW = size / cols;
    const cellH = size / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const offsetX = (r % 2) * (cellW * 0.5);
        const x = (c * cellW + offsetX) % size;
        const y = r * cellH;
        const shade = 44 + ((r * 17 + c * 31) % 28);
        ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 14})`;
        ctx.beginPath();
        ctx.roundRect(x + 4, y + 4, cellW - 8, cellH - 8, 8);
        ctx.fill();

        const bumpVal = 175 + ((r * 13 + c * 19) % 60);
        bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
        bCtx.beginPath();
        bCtx.roundRect(x + 4, y + 4, cellW - 8, cellH - 8, 8);
        bCtx.fill();

        const roughVal = 95 + ((r * 23 + c * 7) % 85);
        rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
        rCtx.beginPath();
        rCtx.roundRect(x + 4, y + 4, cellW - 8, cellH - 8, 8);
        rCtx.fill();
      }
    }
  } else if (kind === 'magma') {
    ctx.fillStyle = '#1a1719';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#c0c0c0';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8';
    rCtx.fillRect(0, 0, size, size);

    // Cracked basalt veins with magma glow
    for (let i = 0; i < 16; i++) {
      const sx = (i * 97) % size;
      const sy = (i * 151) % size;
      ctx.strokeStyle = i % 3 === 0 ? '#f97316' : '#7c2d12';
      ctx.lineWidth = i % 3 === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo((sx + 120) % size, (sy + 75) % size);
      ctx.lineTo((sx + 210) % size, (sy + 190) % size);
      ctx.stroke();

      bCtx.strokeStyle = '#121212';
      bCtx.lineWidth = 7;
      bCtx.beginPath();
      bCtx.moveTo(sx, sy);
      bCtx.lineTo((sx + 120) % size, (sy + 75) % size);
      bCtx.lineTo((sx + 210) % size, (sy + 190) % size);
      bCtx.stroke();

      rCtx.strokeStyle = '#303030';
      rCtx.lineWidth = 6;
      rCtx.beginPath();
      rCtx.moveTo(sx, sy);
      rCtx.lineTo((sx + 120) % size, (sy + 75) % size);
      rCtx.stroke();
    }
  } else if (kind === 'wood') {
    ctx.fillStyle = '#382a20';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#a0a0a0';
    rCtx.fillRect(0, 0, size, size);

    const planks = 8;
    const pH = size / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * pH;
      const tone = 52 + ((p * 19) % 24);
      ctx.fillStyle = `rgb(${tone + 18}, ${tone + 6}, ${tone - 6})`;
      ctx.fillRect(0, y + 3, size, pH - 6);

      ctx.strokeStyle = 'rgba(20, 12, 8, 0.35)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        ctx.moveTo(0, y + 8 + g * 9);
        ctx.bezierCurveTo(size * 0.33, y + 4 + g * 9, size * 0.66, y + 12 + g * 9, size, y + 8 + g * 9);
        ctx.stroke();
      }

      bCtx.fillStyle = '#181818';
      bCtx.fillRect(0, y, size, 4);
      rCtx.fillStyle = p % 2 === 0 ? '#787878' : '#b2b2b2';
      rCtx.fillRect(0, y + 3, size, pH - 6);
    }
  } else {
    // Travertine / stone courtyard
    ctx.fillStyle = '#2c2f36';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#b0b0b0';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c4c4c4';
    rCtx.fillRect(0, 0, size, size);

    const tile = 128;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const v = 58 + (((x + y) * 13) % 22);
        ctx.fillStyle = `rgb(${v + 4}, ${v + 3}, ${v})`;
        ctx.fillRect(x + 4, y + 4, tile - 8, tile - 8);
        bCtx.strokeStyle = '#202020';
        bCtx.lineWidth = 6;
        bCtx.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

/**
 * Soft radial contact shadow texture for grounding characters and props.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface RobloxFaceRenderOptions {
  expression: ExpressionId;
  skinHex?: string;
  irisColor?: string;
  browColor?: string;
  blushIntensity?: number; // 0..1
  blinkAmount?: number; // 0..1
  lookX?: number; // -1..1
  lookY?: number; // -1..1
  mouthOpen?: number; // 0..1
  facialHair?: FacialHairStyle;
  maskStyle?: FaceMaskStyle;
  tremblePhase?: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clampSigned(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

function darkenHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1e293b';
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function lightenHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#93c5fd';
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * amount));
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * amount));
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * amount));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Draw Pixar / top viral-Roblox appealing character face texture onto a dedicated transparent canvas.
 * Supports 10 expressions, colored irises, double specular catchlights, animated blinking eyelids,
 * gaze lookX/lookY, mouthOpen articulation, facial hair, and masks.
 */
export function drawRobloxFaceCanvas(
  canvas: HTMLCanvasElement,
  options: RobloxFaceRenderOptions
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;

  const {
    expression,
    skinHex = '#F2C6A0',
    irisColor = '#2563EB',
    browColor = '#1E1918',
    blushIntensity = 0.42,
    blinkAmount = 0,
    lookX = 0,
    lookY = 0,
    mouthOpen = 0,
    facialHair = 'none',
    maskStyle = 'none',
    tremblePhase = 0,
  } = options;

  const blink = clamp01(blinkAmount);
  const gazeX = clampSigned(lookX);
  const gazeY = clampSigned(lookY);
  const openAmt = clamp01(mouthOpen);
  const baseBlush = clamp01(blushIntensity);

  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const leftEyeX = w * 0.34;
  const rightEyeX = w * 0.66;
  const eyeY = h * 0.455;
  const mouthY = h * 0.725;

  // 1. Warm rosy cheek blush (or intensified frost blush on shiver_cold)
  const effectiveBlush =
    expression === 'shiver_cold'
      ? Math.max(0.75, baseBlush)
      : expression === 'warm_smile'
      ? Math.min(1, baseBlush + 0.24)
      : baseBlush;

  if (effectiveBlush > 0.02) {
    const blushColor =
      expression === 'shiver_cold'
        ? `rgba(235, 118, 146, ${(effectiveBlush * 0.44).toFixed(3)})`
        : `rgba(232, 108, 102, ${(effectiveBlush * 0.36).toFixed(3)})`;
    const blushZero =
      expression === 'shiver_cold' ? 'rgba(235, 118, 146, 0)' : 'rgba(232, 108, 102, 0)';

    for (const cx of [w * 0.25, w * 0.75]) {
      const grad = ctx.createRadialGradient(cx, h * 0.615, 4, cx, h * 0.615, 62);
      grad.addColorStop(0, blushColor);
      grad.addColorStop(1, blushZero);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.615, 64, 42, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle rosy nose-bridge frost glow on shiver_cold
    if (expression === 'shiver_cold') {
      const noseGrad = ctx.createRadialGradient(w * 0.5, h * 0.57, 4, w * 0.5, h * 0.57, 40);
      noseGrad.addColorStop(0, 'rgba(238, 122, 150, 0.34)');
      noseGrad.addColorStop(1, 'rgba(238, 122, 150, 0)');
      ctx.fillStyle = noseGrad;
      ctx.fillRect(w * 0.35, h * 0.48, w * 0.3, h * 0.18);
    }
  }

  // 2. Subtle jaw stubble before mouth/mustache
  if (facialHair === 'stubble') {
    ctx.fillStyle = 'rgba(32, 26, 24, 0.24)';
    for (let i = 0; i < 68; i++) {
      const t = (i / 67) * Math.PI;
      const row = i % 3;
      const rx = 128 - row * 12;
      const ry = 72 - row * 9;
      const jitterX = Math.sin(i * 17.3) * 5;
      const jitterY = Math.cos(i * 11.9) * 4;
      const sx = w * 0.5 + Math.cos(t) * rx + jitterX;
      const sy = h * 0.69 + Math.sin(t) * ry + jitterY;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Rich Vertical-Oval Glossy Eyes (colored iris + dark pupil + double white catchlights + animated eyelids)
  const isWideEye = expression === 'shocked' || expression === 'terrified';
  const eyeRx = isWideEye ? 36 : 31;
  const eyeRy = isWideEye ? 48 : expression === 'furious' ? 37 : 43;

  const baseTopLid =
    expression === 'deadpan'
      ? 0.46
      : expression === 'smirk'
      ? 0.18
      : expression === 'determined'
      ? 0.2
      : expression === 'furious'
      ? 0.24
      : 0;
  const effectiveTopLid = Math.max(baseTopLid, blink);

  const baseBottomLid =
    expression === 'warm_smile'
      ? 0.24
      : expression === 'determined'
      ? 0.22
      : expression === 'smirk'
      ? 0.14
      : expression === 'shiver_cold'
      ? 0.16
      : 0;

  const pupilShrink = isWideEye ? 0.55 : 1.0;
  const trembleX = expression === 'terrified' ? Math.sin(tremblePhase * 34) * 3.4 : 0;
  const trembleY = expression === 'terrified' ? Math.cos(tremblePhase * 29) * 2.2 : 0;

  for (let idx = 0; idx < 2; idx++) {
    const ex = idx === 0 ? leftEyeX : rightEyeX;
    const isLeft = idx === 0;

    // Eye white sclera with subtle rim outline
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FAFBFD';
    ctx.fill();
    ctx.clip();

    // Subtle spherical top-lid ambient occlusion shadow on sclera
    const scleraShadow = ctx.createLinearGradient(ex, eyeY - eyeRy, ex, eyeY + eyeRy * 0.35);
    scleraShadow.addColorStop(0, 'rgba(30, 41, 59, 0.22)');
    scleraShadow.addColorStop(0.45, 'rgba(30, 41, 59, 0.04)');
    scleraShadow.addColorStop(1, 'rgba(30, 41, 59, 0)');
    ctx.fillStyle = scleraShadow;
    ctx.fillRect(ex - eyeRx - 4, eyeY - eyeRy - 4, (eyeRx + 4) * 2, (eyeRy + 4) * 2);

    // Gaze-shifted iris & pupil center
    const ix = ex + gazeX * 11 + trembleX;
    const iy = eyeY + gazeY * 11 + trembleY;
    const irisRx = (isWideEye ? 20 : 22) * (isWideEye ? 0.85 : 1);
    const irisRy = (isWideEye ? 26 : 30) * (isWideEye ? 0.82 : 1);

    // Rich radial gradient colored iris
    const irisGrad = ctx.createRadialGradient(ix, iy - irisRy * 0.12, 3, ix, iy, irisRy);
    irisGrad.addColorStop(0, darkenHex(irisColor, 0.52));
    irisGrad.addColorStop(0.48, irisColor);
    irisGrad.addColorStop(0.84, lightenHex(irisColor, 0.26));
    irisGrad.addColorStop(1, darkenHex(irisColor, 0.42));

    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ix, iy, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lower luminous crescent inside iris (Pixar appeal glow)
    ctx.fillStyle = lightenHex(irisColor, 0.55);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(ix, iy + irisRy * 0.42, irisRx * 0.58, irisRy * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Dark pupil core (0.55x on shocked/terrified)
    const pupilRx = 11.5 * pupilShrink;
    const pupilRy = 15.5 * pupilShrink;
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.ellipse(ix, iy, pupilRx, pupilRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Double white specular catchlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(
      ix + irisRx * 0.34,
      iy - irisRy * 0.34,
      isWideEye ? 6.5 : 8.2,
      isWideEye ? 7.5 : 9.6,
      -0.25,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(ix - irisRx * 0.34, iy + irisRy * 0.32, isWideEye ? 3.2 : 4.1, 0, Math.PI * 2);
    ctx.fill();

    // Animated Upper Eyelid Closure (skin-matched fill so blink closes cleanly)
    if (effectiveTopLid > 0.01) {
      const lidBottomY = eyeY - eyeRy + effectiveTopLid * (eyeRy * 2.04);
      ctx.fillStyle = skinHex;
      ctx.beginPath();
      ctx.rect(ex - eyeRx - 6, eyeY - eyeRy - 8, (eyeRx + 6) * 2, lidBottomY - (eyeY - eyeRy - 8));
      ctx.fill();

      // Slight warm crease tint at lid fold
      ctx.strokeStyle = darkenHex(skinHex, 0.72);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - eyeRx - 2, lidBottomY - 6);
      ctx.quadraticCurveTo(ex, lidBottomY - 12, ex + eyeRx + 2, lidBottomY - 6);
      ctx.stroke();

      // Dark lash line descending with the eyelid
      ctx.strokeStyle = '#111318';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      if (effectiveTopLid > 0.85) {
        // Clean curved closed lash crease
        ctx.moveTo(ex - eyeRx + 2, eyeY + 4);
        ctx.quadraticCurveTo(ex, eyeY + 18, ex + eyeRx - 2, eyeY + 4);
      } else if (expression === 'furious' || expression === 'determined') {
        const innerDrop = expression === 'furious' ? 14 : 8;
        const leftY = isLeft ? lidBottomY - 4 : lidBottomY + innerDrop;
        const rightY = isLeft ? lidBottomY + innerDrop : lidBottomY - 4;
        ctx.moveTo(ex - eyeRx - 2, leftY);
        ctx.lineTo(ex + eyeRx + 2, rightY);
      } else {
        ctx.moveTo(ex - eyeRx - 2, lidBottomY);
        ctx.lineTo(ex + eyeRx + 2, lidBottomY);
      }
      ctx.stroke();
    }

    // Soft Duchenne Lower-Lid Rise (warm_smile / determined / smirk)
    if (baseBottomLid > 0.01 && blink < 0.88) {
      const lowerTopY = eyeY + eyeRy - baseBottomLid * (eyeRy * 1.45);
      ctx.fillStyle = skinHex;
      ctx.beginPath();
      ctx.moveTo(ex - eyeRx - 6, eyeY + eyeRy + 8);
      ctx.lineTo(ex - eyeRx - 6, lowerTopY + 8);
      ctx.quadraticCurveTo(ex, lowerTopY - 8, ex + eyeRx + 6, lowerTopY + 8);
      ctx.lineTo(ex + eyeRx + 6, eyeY + eyeRy + 8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = darkenHex(skinHex, 0.75);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(ex - eyeRx + 4, lowerTopY + 7);
      ctx.quadraticCurveTo(ex, lowerTopY - 6, ex + eyeRx - 4, lowerTopY + 7);
      ctx.stroke();
    }

    ctx.restore();

    // Subtle crisp eye outline & thick upper eyelash rim (when eye is open)
    if (blink < 0.88) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (effectiveTopLid < 0.15) {
        ctx.strokeStyle = '#0F131B';
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, eyeRx + 1, eyeRy + 1, 0, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
    } else {
      // Closed-eye crisp dark lash arc (even outside clipped oval)
      ctx.strokeStyle = '#111318';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(ex - eyeRx + 2, eyeY + 4);
      ctx.quadraticCurveTo(ex, eyeY + 19, ex + eyeRx - 2, eyeY + 4);
      ctx.stroke();
    }
  }

  // 4. Expressive Eyebrows (all 10 expressions)
  ctx.strokeStyle = browColor;
  ctx.lineWidth = 13.5;
  ctx.beginPath();
  if (expression === 'furious') {
    ctx.moveTo(leftEyeX - 42, eyeY - 76);
    ctx.lineTo(leftEyeX + 36, eyeY - 40);
    ctx.moveTo(rightEyeX + 42, eyeY - 76);
    ctx.lineTo(rightEyeX - 36, eyeY - 40);
  } else if (expression === 'determined') {
    ctx.moveTo(leftEyeX - 40, eyeY - 66);
    ctx.lineTo(leftEyeX + 36, eyeY - 44);
    ctx.moveTo(rightEyeX + 40, eyeY - 66);
    ctx.lineTo(rightEyeX - 36, eyeY - 44);
  } else if (expression === 'shocked') {
    ctx.moveTo(leftEyeX - 38, eyeY - 72);
    ctx.quadraticCurveTo(leftEyeX, eyeY - 98, leftEyeX + 36, eyeY - 70);
    ctx.moveTo(rightEyeX - 36, eyeY - 70);
    ctx.quadraticCurveTo(rightEyeX, eyeY - 98, rightEyeX + 38, eyeY - 72);
  } else if (expression === 'terrified') {
    ctx.moveTo(leftEyeX - 40, eyeY - 58);
    ctx.quadraticCurveTo(leftEyeX - 4, eyeY - 82, leftEyeX + 34, eyeY - 84);
    ctx.moveTo(rightEyeX + 40, eyeY - 58);
    ctx.quadraticCurveTo(rightEyeX + 4, eyeY - 82, rightEyeX - 34, eyeY - 84);
  } else if (expression === 'sad_crying') {
    ctx.moveTo(leftEyeX - 40, eyeY - 48);
    ctx.quadraticCurveTo(leftEyeX, eyeY - 62, leftEyeX + 34, eyeY - 76);
    ctx.moveTo(rightEyeX + 40, eyeY - 48);
    ctx.quadraticCurveTo(rightEyeX, eyeY - 62, rightEyeX - 34, eyeY - 76);
  } else if (expression === 'smirk') {
    ctx.moveTo(leftEyeX - 38, eyeY - 58);
    ctx.lineTo(leftEyeX + 34, eyeY - 50);
    ctx.moveTo(rightEyeX - 34, eyeY - 66);
    ctx.quadraticCurveTo(rightEyeX + 4, eyeY - 86, rightEyeX + 40, eyeY - 58);
  } else if (expression === 'warm_smile') {
    ctx.moveTo(leftEyeX - 38, eyeY - 60);
    ctx.quadraticCurveTo(leftEyeX, eyeY - 78, leftEyeX + 34, eyeY - 62);
    ctx.moveTo(rightEyeX - 34, eyeY - 62);
    ctx.quadraticCurveTo(rightEyeX, eyeY - 78, rightEyeX + 38, eyeY - 60);
  } else if (expression === 'deadpan') {
    ctx.moveTo(leftEyeX - 38, eyeY - 44);
    ctx.lineTo(leftEyeX + 34, eyeY - 44);
    ctx.moveTo(rightEyeX - 34, eyeY - 44);
    ctx.lineTo(rightEyeX + 38, eyeY - 44);
  } else if (expression === 'shiver_cold') {
    ctx.moveTo(leftEyeX - 38, eyeY - 54);
    ctx.quadraticCurveTo(leftEyeX + 4, eyeY - 74, leftEyeX + 34, eyeY - 72);
    ctx.moveTo(rightEyeX + 38, eyeY - 54);
    ctx.quadraticCurveTo(rightEyeX - 4, eyeY - 74, rightEyeX - 34, eyeY - 72);
  } else {
    // neutral
    ctx.moveTo(leftEyeX - 36, eyeY - 62);
    ctx.quadraticCurveTo(leftEyeX, eyeY - 70, leftEyeX + 32, eyeY - 62);
    ctx.moveTo(rightEyeX - 32, eyeY - 62);
    ctx.quadraticCurveTo(rightEyeX, eyeY - 70, rightEyeX + 36, eyeY - 62);
  }
  ctx.stroke();

  // 5. Special FX Overlays: Glossy Tears (`sad_crying`) & Cyan Comic Sweat-Drop (`shocked`)
  if (expression === 'sad_crying') {
    for (const tx of [leftEyeX - 14, rightEyeX + 14]) {
      const tearGrad = ctx.createLinearGradient(tx, eyeY + 34, tx, eyeY + 96);
      tearGrad.addColorStop(0, 'rgba(186, 230, 253, 0.92)');
      tearGrad.addColorStop(1, 'rgba(56, 189, 248, 0.85)');
      ctx.fillStyle = tearGrad;
      ctx.beginPath();
      ctx.moveTo(tx, eyeY + 32);
      ctx.bezierCurveTo(tx + 12, eyeY + 56, tx + 13, eyeY + 84, tx, eyeY + 94);
      ctx.bezierCurveTo(tx - 13, eyeY + 84, tx - 12, eyeY + 56, tx, eyeY + 32);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.ellipse(tx - 3, eyeY + 66, 2.8, 7.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (expression === 'shocked') {
    const sx = rightEyeX + 68;
    const sy = eyeY - 64;
    const dropGrad = ctx.createLinearGradient(sx, sy, sx, sy + 44);
    dropGrad.addColorStop(0, '#E0F2FE');
    dropGrad.addColorStop(1, '#38BDF8');
    ctx.fillStyle = dropGrad;
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(sx + 15, sy + 20, sx + 15, sy + 42, sx, sy + 44);
    ctx.bezierCurveTo(sx - 15, sy + 42, sx - 15, sy + 20, sx, sy);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(sx - 4, sy + 26, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. All 10 Expressive Mouths (with mouthOpen 0..1 modulation)
  ctx.strokeStyle = '#18181B';
  ctx.fillStyle = '#18181B';
  ctx.lineWidth = 10.5;

  if (expression === 'warm_smile') {
    if (openAmt > 0.14) {
      const hOpen = 16 + openAmt * 34;
      ctx.fillStyle = '#3B111A';
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 52, mouthY - 6);
      ctx.quadraticCurveTo(w * 0.5, mouthY - 12, w * 0.5 + 52, mouthY - 6);
      ctx.quadraticCurveTo(w * 0.5, mouthY + hOpen + 18, w * 0.5 - 52, mouthY - 6);
      ctx.closePath();
      ctx.fill();

      // White upper teeth
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(w * 0.5 - 38, mouthY - 8, 76, 11);

      // Pink tongue
      ctx.fillStyle = '#F472B6';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, mouthY + hOpen * 0.65, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 52, mouthY - 6);
      ctx.quadraticCurveTo(w * 0.5, mouthY - 12, w * 0.5 + 52, mouthY - 6);
      ctx.quadraticCurveTo(w * 0.5, mouthY + hOpen + 18, w * 0.5 - 52, mouthY - 6);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 48, mouthY - 4);
      ctx.quadraticCurveTo(w * 0.5, mouthY + 34, w * 0.5 + 48, mouthY - 4);
      ctx.stroke();
    }
  } else if (expression === 'furious') {
    const shoutH = 44 + openAmt * 24;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 56, mouthY + 14);
    ctx.quadraticCurveTo(w * 0.5, mouthY - 26, w * 0.5 + 56, mouthY + 14);
    ctx.quadraticCurveTo(w * 0.5 + 48, mouthY + shoutH, w * 0.5, mouthY + shoutH);
    ctx.quadraticCurveTo(w * 0.5 - 48, mouthY + shoutH, w * 0.5 - 56, mouthY + 14);
    ctx.closePath();
    ctx.fillStyle = '#3A0E16';
    ctx.fill();
    ctx.clip();

    // White upper teeth bar
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 46, mouthY - 16, 92, 22, 6);
    ctx.fill();

    // Pink shouting tongue
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, mouthY + shoutH - 2, 34, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 56, mouthY + 14);
    ctx.quadraticCurveTo(w * 0.5, mouthY - 26, w * 0.5 + 56, mouthY + 14);
    ctx.quadraticCurveTo(w * 0.5 + 48, mouthY + shoutH, w * 0.5, mouthY + shoutH);
    ctx.quadraticCurveTo(w * 0.5 - 48, mouthY + shoutH, w * 0.5 - 56, mouthY + 14);
    ctx.closePath();
    ctx.stroke();
  } else if (expression === 'shocked') {
    const rx = 25 + openAmt * 8;
    const ry = 36 + openAmt * 14;
    ctx.fillStyle = '#2E0F16';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, mouthY + 6, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F472B6';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, mouthY + ry - 2, rx * 0.65, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, mouthY + 6, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (expression === 'terrified') {
    // Wavy clenched chattering teeth
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 56, mouthY - 18, 112, 46 + openAmt * 14, 18);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 46, mouthY - 11, 92, 32 + openAmt * 10, 10);
    ctx.fill();

    // Wavy center bite seam & tooth dividers
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    const midY = mouthY + 5 + openAmt * 5;
    ctx.moveTo(w * 0.5 - 46, midY);
    for (let x = -46; x <= 46; x += 15) {
      ctx.lineTo(w * 0.5 + x, midY + (x % 30 === 0 ? -3.5 : 3.5));
    }
    ctx.stroke();

    ctx.lineWidth = 3;
    for (const dx of [-26, 0, 26]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + dx, mouthY - 11);
      ctx.lineTo(w * 0.5 + dx, mouthY + 21 + openAmt * 10);
      ctx.stroke();
    }
  } else if (expression === 'shiver_cold') {
    // Chattering white teeth bar
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 52, mouthY - 12, 104, 34 + openAmt * 12, 14);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 44, mouthY - 6, 88, 22 + openAmt * 10, 8);
    ctx.fill();

    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 44, mouthY + 5 + openAmt * 5);
    ctx.lineTo(w * 0.5 + 44, mouthY + 5 + openAmt * 5);
    for (const dx of [-28, -10, 10, 28]) {
      ctx.moveTo(w * 0.5 + dx, mouthY - 6);
      ctx.lineTo(w * 0.5 + dx, mouthY + 16 + openAmt * 10);
    }
    ctx.stroke();
  } else if (expression === 'sad_crying') {
    if (openAmt > 0.2) {
      ctx.fillStyle = '#3B111A';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, mouthY + 12, 28, 12 + openAmt * 18, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 42, mouthY + 16);
      ctx.quadraticCurveTo(w * 0.5, mouthY - 18, w * 0.5 + 42, mouthY + 16);
      ctx.stroke();
    }
  } else if (expression === 'smirk') {
    if (openAmt > 0.25) {
      ctx.fillStyle = '#2E0F16';
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 32, mouthY + 6);
      ctx.quadraticCurveTo(w * 0.5 + 16, mouthY + 14, w * 0.5 + 54, mouthY - 18);
      ctx.quadraticCurveTo(w * 0.5 + 24, mouthY + 26 + openAmt * 18, w * 0.5 - 32, mouthY + 6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 34, mouthY + 6);
      ctx.quadraticCurveTo(w * 0.5 + 14, mouthY + 18, w * 0.5 + 54, mouthY - 16);
      ctx.stroke();
    }
  } else if (expression === 'determined') {
    if (openAmt > 0.2) {
      ctx.fillStyle = '#3B111A';
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - 38, mouthY - 6, 76, 14 + openAmt * 26, 10);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(w * 0.5 - 30, mouthY - 3, 60, 8);
    } else {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 36, mouthY + 6);
      ctx.quadraticCurveTo(w * 0.5, mouthY - 3, w * 0.5 + 36, mouthY + 6);
      ctx.stroke();
    }
  } else if (expression === 'deadpan') {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 36, mouthY + 4);
    ctx.lineTo(w * 0.5 + 36, mouthY + 4);
    ctx.stroke();
  } else {
    // neutral (opens smoothly into speech oval when mouthOpen > 0.1)
    if (openAmt > 0.1) {
      ctx.fillStyle = '#3B111A';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, mouthY + 4, 24 + openAmt * 14, 6 + openAmt * 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 6.5;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 34, mouthY + 2);
      ctx.quadraticCurveTo(w * 0.5, mouthY + 12, w * 0.5 + 34, mouthY + 2);
      ctx.stroke();
    }
  }

  // 7. Facial Hair: Sculpted Mustache
  if (facialHair === 'mustache') {
    ctx.fillStyle = browColor;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, mouthY - 24);
    ctx.bezierCurveTo(w * 0.5 - 24, mouthY - 36, w * 0.5 - 58, mouthY - 14, w * 0.5 - 66, mouthY + 4);
    ctx.bezierCurveTo(w * 0.5 - 42, mouthY + 2, w * 0.5 - 20, mouthY - 8, w * 0.5, mouthY - 8);
    ctx.bezierCurveTo(w * 0.5 + 20, mouthY - 8, w * 0.5 + 42, mouthY + 2, w * 0.5 + 66, mouthY + 4);
    ctx.bezierCurveTo(w * 0.5 + 58, mouthY - 14, w * 0.5 + 24, mouthY - 36, w * 0.5, mouthY - 24);
    ctx.closePath();
    ctx.fill();
  }

  // 8. Face Masks: Insulated Snow Mask or Tactical Eye Visor
  if (maskStyle === 'snow_mask') {
    const maskGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
    maskGrad.addColorStop(0, '#1E293B');
    maskGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = maskGrad;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.quadraticCurveTo(w * 0.5, h * 0.51, w, h * 0.62);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Stitched seam ridge
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(20, h * 0.65);
    ctx.quadraticCurveTo(w * 0.5, h * 0.55, w - 20, h * 0.65);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (maskStyle === 'visor') {
    const visorGrad = ctx.createLinearGradient(w * 0.14, eyeY - 40, w * 0.86, eyeY + 44);
    visorGrad.addColorStop(0, 'rgba(14, 165, 233, 0.68)');
    visorGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.72)');
    visorGrad.addColorStop(1, 'rgba(56, 189, 248, 0.62)');
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.roundRect(w * 0.14, eyeY - 46, w * 0.72, 92, 24);
    ctx.fill();

    // Diagonal specular visor sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.beginPath();
    ctx.moveTo(w * 0.24, eyeY - 42);
    ctx.lineTo(w * 0.36, eyeY - 42);
    ctx.lineTo(w * 0.24, eyeY + 42);
    ctx.lineTo(w * 0.16, eyeY + 42);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(w * 0.14, eyeY - 46, w * 0.72, 92, 24);
    ctx.stroke();
  }
}
