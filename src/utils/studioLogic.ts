import type {
  ChannelFolderProfile,
  LightingPresetId,
  RobloxCharacterAsset,
  VfxRecipeSpec,
} from '../types/studio';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Convert correlated color temperature (Kelvin, 1800K-12000K) to normalized RGB [0..1]
 * using Tanner Helland's physical blackbody approximation.
 */
export function kelvinToRgb(kelvin: number): RgbColor {
  const clamped = Math.max(1500, Math.min(15000, kelvin));
  const temp = clamped / 100;

  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return {
    r: Math.max(0, Math.min(255, r)) / 255,
    g: Math.max(0, Math.min(255, g)) / 255,
    b: Math.max(0, Math.min(255, b)) / 255,
  };
}

/**
 * Compute cosine similarity between two equal-length embedding vectors.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

/**
 * Rank items against a query vector by descending cosine similarity.
 */
export function rankByEmbedding<T extends { id: string; vector: number[] }>(
  queryVector: number[],
  items: T[],
  topK = 8
): Array<{ item: T; score: number }> {
  return items
    .map((item) => ({
      item,
      score: cosineSimilarity(queryVector, item.vector),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Validate a new channel folder submission so each viral channel stays cleanly separated.
 */
export function validateChannelFolderInput(input: {
  folderName: string;
  channelHandle: string;
  fpsTarget: number;
  fovBase: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.folderName.trim() || input.folderName.trim().length < 2) {
    errors.push('Folder name must be at least 2 characters.');
  }
  if (!input.channelHandle.trim() || !input.channelHandle.trim().startsWith('@')) {
    errors.push('Channel handle must start with "@" (e.g. @BloxCinema).');
  }
  if (!Number.isFinite(input.fpsTarget) || input.fpsTarget < 12 || input.fpsTarget > 120) {
    errors.push('Target FPS must be between 12 and 120.');
  }
  if (!Number.isFinite(input.fovBase) || input.fovBase < 20 || input.fovBase > 110) {
    errors.push('Camera FOV must be between 20 and 110 degrees.');
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Lighting preset physical parameters for Three.js PBR stage and Roblox Studio Future lighting export.
 */
export interface LightingRigValues {
  label: string;
  occasion: string;
  kelvin: number;
  keyColorHex: string;
  keyIntensity: number;
  keyPosition: [number, number, number];
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
  rimColorHex: string;
  rimIntensity: number;
  bgHex: string;
  fogDensity: number;
  exposure: number;
  robloxClockTime: number;
}

export const LIGHTING_RIG_PRESETS: Record<LightingPresetId, LightingRigValues> = {
  golden_hour: {
    label: 'Golden Hour Reveal',
    occasion: 'Hero reveal, emotional realization, or redemption beat',
    kelvin: 3800,
    keyColorHex: '#FFB56B',
    keyIntensity: 2.8,
    keyPosition: [6.5, 5.5, 5.0],
    hemiSkyHex: '#7FA9D6',
    hemiGroundHex: '#35261F',
    hemiIntensity: 0.75,
    rimColorHex: '#FFD29D',
    rimIntensity: 1.9,
    bgHex: '#181A22',
    fogDensity: 0.022,
    exposure: 1.12,
    robloxClockTime: 17.4,
  },
  storm_betrayal: {
    label: 'Storm Betrayal',
    occasion: 'Plot twist, rain confrontation, villain unmasking',
    kelvin: 7800,
    keyColorHex: '#9EC5FF',
    keyIntensity: 2.1,
    keyPosition: [-5.5, 8.0, 4.0],
    hemiSkyHex: '#476996',
    hemiGroundHex: '#151922',
    hemiIntensity: 0.65,
    rimColorHex: '#56B4FF',
    rimIntensity: 2.6,
    bgHex: '#0D121A',
    fogDensity: 0.036,
    exposure: 1.0,
    robloxClockTime: 20.8,
  },
  crimson_climax: {
    label: 'Crimson Climax',
    occasion: 'Boss fight, fire explosion, rage awakening',
    kelvin: 2200,
    keyColorHex: '#FF6B3D',
    keyIntensity: 3.1,
    keyPosition: [4.5, 4.5, 5.5],
    hemiSkyHex: '#522938',
    hemiGroundHex: '#1D110F',
    hemiIntensity: 0.55,
    rimColorHex: '#FF9447',
    rimIntensity: 2.9,
    bgHex: '#170E11',
    fogDensity: 0.03,
    exposure: 1.08,
    robloxClockTime: 18.7,
  },
  neon_midnight: {
    label: 'Neon Midnight',
    occasion: 'Cyber chase, secret alley meeting, stealth infiltration',
    kelvin: 9500,
    keyColorHex: '#7CC6FE',
    keyIntensity: 1.9,
    keyPosition: [-4.5, 7.0, 6.0],
    hemiSkyHex: '#3A4E7A',
    hemiGroundHex: '#141320',
    hemiIntensity: 0.6,
    rimColorHex: '#F59E0B',
    rimIntensity: 2.8,
    bgHex: '#0B0E17',
    fogDensity: 0.034,
    exposure: 1.05,
    robloxClockTime: 23.2,
  },
  flashback_sepia: {
    label: 'Flashback Memory',
    occasion: 'Childhood memory, backstory montage, regret monologue',
    kelvin: 4200,
    keyColorHex: '#F4C98E',
    keyIntensity: 2.3,
    keyPosition: [5.0, 7.5, 3.5],
    hemiSkyHex: '#B7A287',
    hemiGroundHex: '#2F261D',
    hemiIntensity: 0.8,
    rimColorHex: '#FFE4BA',
    rimIntensity: 1.5,
    bgHex: '#1C1814',
    fogDensity: 0.028,
    exposure: 1.06,
    robloxClockTime: 16.2,
  },
  daylight_comedy: {
    label: 'Daylight Punch',
    occasion: 'Fast-cut comedy hook, parkour intro, high-energy opening',
    kelvin: 5600,
    keyColorHex: '#FFF6E8',
    keyIntensity: 3.0,
    keyPosition: [6.0, 9.5, 6.0],
    hemiSkyHex: '#A6D1FF',
    hemiGroundHex: '#4A463F',
    hemiIntensity: 0.95,
    rimColorHex: '#FFFFFF',
    rimIntensity: 1.4,
    bgHex: '#212A36',
    fogDensity: 0.015,
    exposure: 1.18,
    robloxClockTime: 13.5,
  },
};

/**
 * Generate a ready-to-paste Roblox Studio Luau script that reproduces the selected
 * channel folder's Future PBR lighting, camera FOV tween, and VFX parameters.
 */
export function generateRobloxStudioLuau(
  channel: ChannelFolderProfile,
  character?: RobloxCharacterAsset,
  vfx?: VfxRecipeSpec
): string {
  const rig = LIGHTING_RIG_PRESETS[channel.defaultLighting];
  const shift = channel.lightingShifts[0];
  const transitionSec = shift ? (shift.transitionMs / 1000).toFixed(2) : '0.45';
  const charName = character?.name ?? 'HeroRig';
  const vfxName = vfx?.name ?? 'CinematicVFX';
  const particleRate = vfx?.particleRatePerSec ?? 90;

  return `-- BloxForge Studio Export: ${channel.folderName} (${channel.channelHandle})
-- Target: Roblox Studio (Future Lighting + TweenService Choreography)
local Lighting = game:GetService("Lighting")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

-- 1. Configure Cinematic Future Lighting Baseline
Lighting.Technology = Enum.Technology.Future
Lighting.ClockTime = ${rig.robloxClockTime}
Lighting.ExposureCompensation = ${(rig.exposure - 1).toFixed(2)}
Lighting.Brightness = ${rig.keyIntensity.toFixed(2)}
Lighting.ShadowSoftness = 0.25
Lighting.EnvironmentDiffuseScale = 0.75
Lighting.EnvironmentSpecularScale = 0.9

local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere", Lighting)
atmosphere.Density = ${(rig.fogDensity * 10).toFixed(2)}
atmosphere.Offset = 0.2
atmosphere.Glare = 0.35
atmosphere.Haze = 1.4

-- 2. Dramatic Lighting Shift Tween (${shift?.occasion ?? rig.occasion})
local function triggerLightingShift()
\tlocal tweenInfo = TweenInfo.new(${transitionSec}, Enum.EasingStyle.Quint, Enum.EasingDirection.Out)
\tTweenService:Create(Lighting, tweenInfo, {
\t\tBrightness = ${(shift?.keyIntensity ?? rig.keyIntensity).toFixed(2)},
\t\tExposureCompensation = ${((shift?.exposure ?? rig.exposure) - 1).toFixed(2)},
\t}):Play()
\tlocal camera = Workspace.CurrentCamera
\tif camera then
\t\tTweenService:Create(camera, tweenInfo, {
\t\t\tFieldOfView = ${channel.fovClimax},
\t\t}):Play()
\tend
end

-- 3. Attach VFX Emitter (${vfxName}) to ${charName}
local function attachVfx(targetPart: BasePart)
\tlocal emitter = Instance.new("ParticleEmitter")
\temitter.Name = "${vfxName.replace(/"/g, '')}"
\temitter.Rate = ${particleRate}
\temitter.Speed = NumberRange.new(${(vfx?.initialVelocity ?? 6).toFixed(1)}, ${((vfx?.initialVelocity ?? 6) * 1.4).toFixed(1)})
\temitter.Drag = ${(vfx?.dragCoefficient ?? 1.5).toFixed(2)}
\temitter.LightEmission = ${Math.min(1, (vfx?.emissiveIntensity ?? 1.2) / 2).toFixed(2)}
\temitter.Parent = targetPart
\treturn emitter
end

return {
\tTriggerLightingShift = triggerLightingShift,
\tAttachVfx = attachVfx,
\tChannelFPS = ${channel.fpsTarget},
\tBaseFOV = ${channel.fovBase},
}
`;
}

/**
 * Combine multiple saved story scripts into a structured remix brief payload
 * ready for high-thinking synthesis or manual editing.
 */
export function buildScriptCombineBrief(
  scripts: Array<{ title: string; hookType: string; scriptText: string }>,
  channelName: string
): string {
  if (scripts.length === 0) return '';
  return [
    `Target Channel Profile: ${channelName}`,
    `Source Scripts (${scripts.length}):`,
    ...scripts.map(
      (s, i) => `--- Script ${i + 1}: ${s.title} [Hook: ${s.hookType}] ---\n${s.scriptText.trim()}`
    ),
  ].join('\n\n');
}
