import * as THREE from 'three';
import type { ExpressionId } from '../types/studio';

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

/**
 * Draw expressive Roblox character face texture onto a dedicated canvas texture.
 */
export function drawRobloxFaceCanvas(
  canvas: HTMLCanvasElement,
  _skinHex: string,
  expression: ExpressionId
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle cheek warmth & brow shading
  const blushGrad = ctx.createRadialGradient(w * 0.28, h * 0.62, 4, w * 0.28, h * 0.62, 54);
  blushGrad.addColorStop(0, 'rgba(217, 100, 90, 0.18)');
  blushGrad.addColorStop(1, 'rgba(217, 100, 90, 0)');
  ctx.fillStyle = blushGrad;
  ctx.fillRect(0, 0, w, h);

  const blushGrad2 = ctx.createRadialGradient(w * 0.72, h * 0.62, 4, w * 0.72, h * 0.62, 54);
  blushGrad2.addColorStop(0, 'rgba(217, 100, 90, 0.18)');
  blushGrad2.addColorStop(1, 'rgba(217, 100, 90, 0)');
  ctx.fillStyle = blushGrad2;
  ctx.fillRect(0, 0, w, h);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const leftEyeX = w * 0.34;
  const rightEyeX = w * 0.66;
  const eyeY = h * 0.45;

  // Eyebrows
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 14;
  if (expression === 'furious') {
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 38, eyeY - 62);
    ctx.lineTo(leftEyeX + 34, eyeY - 34);
    ctx.moveTo(rightEyeX + 38, eyeY - 62);
    ctx.lineTo(rightEyeX - 34, eyeY - 34);
    ctx.stroke();
  } else if (expression === 'shocked' || expression === 'terrified') {
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 36, eyeY - 66);
    ctx.quadraticCurveTo(leftEyeX, eyeY - 84, leftEyeX + 34, eyeY - 62);
    ctx.moveTo(rightEyeX - 34, eyeY - 62);
    ctx.quadraticCurveTo(rightEyeX, eyeY - 84, rightEyeX + 36, eyeY - 66);
    ctx.stroke();
  } else if (expression === 'sad_crying') {
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 38, eyeY - 38);
    ctx.lineTo(leftEyeX + 30, eyeY - 62);
    ctx.moveTo(rightEyeX + 38, eyeY - 38);
    ctx.lineTo(rightEyeX - 30, eyeY - 62);
    ctx.stroke();
  } else if (expression === 'smirk') {
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 36, eyeY - 52);
    ctx.lineTo(leftEyeX + 30, eyeY - 46);
    ctx.moveTo(rightEyeX - 30, eyeY - 62);
    ctx.quadraticCurveTo(rightEyeX, eyeY - 74, rightEyeX + 34, eyeY - 54);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 34, eyeY - 52);
    ctx.lineTo(leftEyeX + 30, eyeY - 52);
    ctx.moveTo(rightEyeX - 30, eyeY - 52);
    ctx.lineTo(rightEyeX + 34, eyeY - 52);
    ctx.stroke();
  }

  // Eyes
  const eyeRy =
    expression === 'shocked' || expression === 'terrified'
      ? 36
      : expression === 'furious'
      ? 22
      : 28;
  const eyeRx = expression === 'terrified' ? 30 : 22;

  for (const ex of [leftEyeX, rightEyeX]) {
    if (expression === 'shocked' || expression === 'terrified') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, eyeRx + 6, eyeRy + 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex, eyeY, expression === 'terrified' ? 11 : 14, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Specular eye catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 8, eyeY - 10, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tears for sad_crying
  if (expression === 'sad_crying') {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
    for (const ex of [leftEyeX - 10, rightEyeX + 10]) {
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 42, 7, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Mouth
  const mouthY = h * 0.72;
  ctx.strokeStyle = '#18181b';
  ctx.fillStyle = '#18181b';
  ctx.lineWidth = 12;

  if (expression === 'shocked') {
    ctx.beginPath();
    ctx.ellipse(w * 0.5, mouthY, 24, 30, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'terrified') {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 48, mouthY - 22, 96, 46, 16);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(w * 0.5 - 36, mouthY - 16, 72, 12);
    ctx.fillRect(w * 0.5 - 36, mouthY + 8, 72, 10);
  } else if (expression === 'furious') {
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 52, mouthY + 14);
    ctx.quadraticCurveTo(w * 0.5, mouthY - 18, w * 0.5 + 52, mouthY + 14);
    ctx.lineTo(w * 0.5 + 46, mouthY + 26);
    ctx.quadraticCurveTo(w * 0.5, mouthY + 4, w * 0.5 - 46, mouthY + 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(w * 0.5 - 32, mouthY + 2, 64, 10);
  } else if (expression === 'sad_crying') {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 42, mouthY + 14);
    ctx.quadraticCurveTo(w * 0.5, mouthY - 16, w * 0.5 + 42, mouthY + 14);
    ctx.stroke();
  } else if (expression === 'smirk') {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 34, mouthY + 6);
    ctx.quadraticCurveTo(w * 0.5 + 14, mouthY + 18, w * 0.5 + 52, mouthY - 16);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 34, mouthY);
    ctx.quadraticCurveTo(w * 0.5, mouthY + 12, w * 0.5 + 34, mouthY);
    ctx.stroke();
  }
}
