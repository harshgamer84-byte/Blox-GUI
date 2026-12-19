export type StudioTab = 'stage' | 'channels' | 'vault' | 'ailab' | 'drive';

export type LightingPresetId =
  | 'golden_hour'
  | 'storm_betrayal'
  | 'crimson_climax'
  | 'neon_midnight'
  | 'flashback_sepia'
  | 'daylight_comedy';

export type ExpressionId =
  | 'warm_smile'
  | 'neutral'
  | 'determined'
  | 'smirk'
  | 'furious'
  | 'shocked'
  | 'terrified'
  | 'sad_crying'
  | 'deadpan'
  | 'shiver_cold';

export type FacialHairStyle = 'none' | 'mustache' | 'stubble';

export type FaceMaskStyle = 'none' | 'snow_mask' | 'visor';

export type HeadgearStyle =
  | 'spiky_flow'
  | 'long_sweep'
  | 'hood_cowl'
  | 'cyber_visor'
  | 'snow_hood'
  | 'ushanka'
  | 'officer_cap'
  | 'steel_helmet'
  | 'parted_hair';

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
  irisHex?: string;
  browHex?: string;
  blushIntensity?: number;
  facialHair?: FacialHairStyle;
  maskStyle?: FaceMaskStyle;
  hairStyle: HeadgearStyle;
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

export type ModularPropId =
  | 'lantern'
  | 'rifle'
  | 'binoculars'
  | 'wooden_crate'
  | 'pine_tree'
  | 'cabin'
  | 'table';

export type Vec3Tuple = [number, number, number];

export type GizmoMode = 'select' | 'translate' | 'rotate' | 'scale';

export interface CustomBoneOffsets {
  headPitch?: number;
  headYaw?: number;
  headRoll?: number;
  waistPitch?: number;
  waistYaw?: number;
  leftShoulderPitch?: number;
  leftShoulderRoll?: number;
  leftElbowBend?: number;
  rightShoulderPitch?: number;
  rightShoulderRoll?: number;
  rightElbowBend?: number;
  leftHipPitch?: number;
  leftKneeBend?: number;
  rightHipPitch?: number;
  rightKneeBend?: number;
  // Legacy compatibility fields for existing project files
  leftArmPitch?: number;
  rightArmPitch?: number;
  torsoYaw?: number;
}

export interface CustomPosePreset {
  id: string;
  name: string;
  bones: CustomBoneOffsets;
  expression?: ExpressionId;
  lookX?: number;
  lookY?: number;
  mouthOpen?: number;
}

export interface SceneObject {
  id: string;
  name: string;
  kind: 'character' | 'prop' | 'glb';
  assetId: string;
  position: Vec3Tuple;
  rotation: Vec3Tuple;
  scale: Vec3Tuple;
  visible: boolean;
  locked: boolean;
  expression?: ExpressionId;
  pose?: PoseMotionId;
  hairWind?: number;
  lookX?: number;
  lookY?: number;
  mouthOpen?: number;
  autoBlink?: boolean;
  customBoneOffsets?: CustomBoneOffsets;
  fileName?: string;
  remoteRepoPath?: string;
}

export interface BlenderLibraryCategory {
  id: string;
  label: string;
  count: number;
}

export interface BlenderLibraryAsset {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  pack: string;
  tags: string[];
  repoPath: string;
  rawUrl?: string;
  sizeBytes?: number;
  sizeKb: number;
}

export interface BlenderLibraryManifest {
  schemaVersion: number;
  totalAssets: number;
  generatedAt?: string;
  categories: BlenderLibraryCategory[];
  assets: BlenderLibraryAsset[];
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
  sceneObjects: SceneObject[];
  selectedObjectId: string | null;
  gizmoMode: GizmoMode;
  snapEnabled: boolean;
}

export interface SceneHistoryState {
  past: StageState[];
  present: StageState;
  future: StageState[];
}

export type TimelineFps = 24 | 30 | 60;

export type TimelineEasing = 'linear' | 'easeInOut' | 'easeOutExpo' | 'step';

export type CameraEffectId =
  | 'none'
  | 'handheld_shake'
  | 'whip_zoom'
  | 'hitchcock_dolly_zoom';

export interface ShotClip {
  id: string;
  label: string;
  startSec: number;
  endSec: number;
  startPos: Vec3Tuple;
  startTarget: Vec3Tuple;
  startFov: number;
  endPos: Vec3Tuple;
  endTarget: Vec3Tuple;
  endFov: number;
  easing: TimelineEasing;
  cameraEffect: CameraEffectId;
}

export interface CharacterActingKeyframe {
  id: string;
  objectId: string;
  timeSec: number;
  position: Vec3Tuple;
  rotationY: number;
  pose: PoseMotionId;
  expression: ExpressionId;
  expressionSnap: boolean;
  lookX: number;
  lookY: number;
  blink: number;
  customBoneOffsets: CustomBoneOffsets;
}

export interface LightingTimelineKeyframe {
  id: string;
  timeSec: number;
  lightingPreset: LightingPresetId;
  kelvin: number;
  exposure: number;
  fogDensity: number;
  transitionMs: number;
}

export interface VfxTimelineClip {
  id: string;
  label: string;
  startSec: number;
  endSec: number;
  vfxType: VfxTypeId;
  intensity: number;
  origin: Vec3Tuple;
}

export interface CaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  speaker: string;
  text: string;
  accentColor: string;
  chapterBadge?: string;
}

export interface TimelineProject {
  fps: TimelineFps;
  durationSec: number;
  currentTimeSec: number;
  timelineMode: boolean;
  shots: ShotClip[];
  characterKeyframes: CharacterActingKeyframe[];
  lightingKeyframes: LightingTimelineKeyframe[];
  vfxClips: VfxTimelineClip[];
  captionCues: CaptionCue[];
}

export interface BloxForgeProjectFile {
  schemaVersion: 1;
  app: 'BloxForge Studio';
  exportedAt: string;
  selectedChannelId: string;
  stageState: StageState;
  timeline?: TimelineProject;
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
