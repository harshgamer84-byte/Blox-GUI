export type StudioTab = 'stage' | 'channels' | 'vault' | 'ailab' | 'drive';

export type LightingPresetId =
  | 'golden_hour'
  | 'storm_betrayal'
  | 'crimson_climax'
  | 'neon_midnight'
  | 'flashback_sepia'
  | 'daylight_comedy';

export type ExpressionId =
  | 'neutral'
  | 'shocked'
  | 'furious'
  | 'sad_crying'
  | 'smirk'
  | 'terrified';

export type PoseMotionId =
  | 'idle_breath'
  | 'dramatic_turn'
  | 'sprint_chase'
  | 'knockback_fall'
  | 'victory_fist'
  | 'fear_recoil';

export type VfxTypeId =
  | 'none'
  | 'fire_embers'
  | 'water_splash'
  | 'rock_shatter'
  | 'gas_smoke'
  | 'charring_burn'
  | 'bobbing_water'
  | 'rain_storm';

export type EnvironmentDioramaId =
  | 'wet_alley'
  | 'magma_arena'
  | 'storm_pier'
  | 'stone_courtyard';

export interface LightingShiftSpec {
  id: string;
  occasion: string;
  triggerTimestampSec: number;
  fromKelvin: number;
  toKelvin: number;
  transitionMs: number;
  keyIntensity: number;
  fillIntensity: number;
  rimIntensity: number;
  exposure: number;
  fogDensity: number;
  fogHex: string;
  presetId: LightingPresetId;
}

export interface VoiceEffectSpec {
  id: string;
  name: string;
  archetype: string;
  channelSource: string;
  pitchSemitones: number;
  formantShiftPct: number;
  highPassHz: number;
  presenceBoostHz: number;
  presenceGainDb: number;
  compressorRatio: string;
  reverbRt60Sec: number;
  targetLufs: number;
  usageOccasion: string;
  synthBaseHz: number;
  notes: string;
}

export interface ExpressionCueSpec {
  id: string;
  expression: ExpressionId;
  triggerOccasion: string;
  transitionFrames: number;
  browAngleDeg: number;
  eyeScaleY: number;
  mouthCurve: number;
  pupilScale: number;
}

export interface MotionChoreographySpec {
  id: string;
  situation: string;
  poseId: PoseMotionId;
  fps: number;
  easingCurve: string;
  hairFlowLagMs: number;
  hairWindAmplitude: number;
  headTiltDeg: number;
  armSwingDeg: number;
  legStrideDeg: number;
  torsoBobHz: number;
  hitstopFrames: number;
}

export interface VfxRecipeSpec {
  id: string;
  name: string;
  vfxType: VfxTypeId;
  category: 'Fire' | 'Water' | 'Destruction' | 'Atmosphere' | 'Thermal';
  channelSource: string;
  particleRatePerSec: number;
  initialVelocity: number;
  gravityScale: number;
  dragCoefficient: number;
  emissiveIntensity: number;
  primaryColorHex: string;
  secondaryColorHex: string;
  triggerOccasion: string;
  robloxLuaSnippet: string;
}

export interface RobloxCharacterAsset {
  id: string;
  name: string;
  role: string;
  channelSource: string;
  rigType: 'R15-Cinematic' | 'R6-Stylized';
  skinHex: string;
  torsoHex: string;
  accentHex: string;
  legsHex: string;
  hairHex: string;
  hairStyle: 'spiky_flow' | 'long_sweep' | 'hood_cowl' | 'cyber_visor';
  accessory: 'lantern' | 'katana' | 'cloak_scarf' | 'shoulder_pauldron' | 'backpack';
  roughnessTorso: number;
  metalnessAccent: number;
  defaultExpression: ExpressionId;
  defaultPose: PoseMotionId;
  notes: string;
}

export interface CinematicPropAsset {
  id: string;
  name: string;
  category: 'Environment' | 'Hero Prop' | 'Destructible';
  dioramaId: EnvironmentDioramaId;
  partCount: number;
  materialSummary: string;
  roughnessRange: string;
  polyBudget: string;
  usageNotes: string;
}

export interface StoryScriptAsset {
  id: string;
  title: string;
  channelFolderId: string;
  durationSec: number;
  hookType: string;
  viewsEstimate: string;
  lightingPreset: LightingPresetId;
  vfxType: VfxTypeId;
  voiceProfileId: string;
  tags: string[];
  scriptText: string;
  beatBreakdown: string[];
}

export interface ChannelFolderProfile {
  id: string;
  folderName: string;
  channelHandle: string;
  styleTier: string;
  playlistReference: string;
  analyzedVideoCount: number;
  avgRetentionPct: number;
  fpsTarget: number;
  fovBase: number;
  fovClimax: number;
  cameraTrauma: number;
  colorGradeSummary: string;
  defaultLighting: LightingPresetId;
  defaultVfx: VfxTypeId;
  defaultDiorama: EnvironmentDioramaId;
  defaultCharacterId: string;
  lightingShifts: LightingShiftSpec[];
  expressionCues: ExpressionCueSpec[];
  motionSpecs: MotionChoreographySpec[];
  voiceEffectIds: string[];
  vfxRecipeIds: string[];
  notes: string;
}

export interface StageState {
  characterId: string;
  dioramaId: EnvironmentDioramaId;
  lightingPreset: LightingPresetId;
  expression: ExpressionId;
  pose: PoseMotionId;
  vfx: VfxTypeId;
  hairWind: number;
  fov: number;
  cameraPreset: 'hero' | 'closeup' | 'low_angle' | 'orbit_wide';
  explodedView: number;
  playing: boolean;
}

export interface SemanticSearchResult {
  id: string;
  kind: 'channel' | 'character' | 'vfx' | 'voice' | 'script' | 'prop';
  title: string;
  subtitle: string;
  score: number;
}

export interface DecisionAuditResult {
  viral_hook: { noul: number; confidence: number };
  cinematic_lighting: { noul: number; confidence: number };
  style_bucket: { choice: string; confidence: number; probabilities: Record<string, number> };
  production_quality: {
    score: number;
    normalized: number;
    confidence: number;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  };
}

export interface SvgLayerItem {
  id: string;
  label: string;
  visible: boolean;
  fill?: string;
}
