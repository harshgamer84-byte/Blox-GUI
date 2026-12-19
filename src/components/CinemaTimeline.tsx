import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Film,
  Flame,
  KeyRound,
  MessageSquareText,
  Pause,
  Play,
  Plus,
  SkipBack,
  Sun,
  Trash2,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  CameraEffectId,
  CaptionCue,
  CharacterActingKeyframe,
  ExpressionId,
  LightingPresetId,
  LightingTimelineKeyframe,
  PoseMotionId,
  SceneObject,
  ShotClip,
  StageState,
  TimelineEasing,
  TimelineFps,
  TimelineProject,
  Vec3Tuple,
  VfxTimelineClip,
  VfxTypeId,
} from '../types/studio';
import { LIGHTING_RIG_PRESETS } from '../utils/studioLogic';
import {
  captureCameraShotAtPlayhead,
  clamp,
  formatTimecode,
  MAX_TIMELINE_DURATION_SEC,
  MIN_TIMELINE_DURATION_SEC,
  stepFrames,
  upsertCharacterKeyframeAtPlayhead,
} from '../utils/timelineEngine';

type SelectedTimelineItem =
  | { track: 'camera'; id: string }
  | { track: 'character'; id: string }
  | { track: 'lighting'; id: string }
  | { track: 'vfx'; id: string }
  | { track: 'caption'; id: string }
  | null;

interface CinemaTimelineProps {
  timeline: TimelineProject;
  isPlaying: boolean;
  isExpanded: boolean;
  stageState: StageState;
  onToggleExpanded: () => void;
  onTogglePlay: () => void;
  onScrubTime: (timeSec: number, activateTimelineMode?: boolean) => void;
  onUpdateTimeline: (next: TimelineProject) => void;
  onCaptureViewportCamera: () => { pos: Vec3Tuple; target: Vec3Tuple; fov: number } | null;
  onNotify: (msg: string) => void;
}

const EASING_OPTIONS: Array<{ id: TimelineEasing; label: string }> = [
  { id: 'linear', label: 'Linear' },
  { id: 'easeInOut', label: 'Ease In/Out' },
  { id: 'easeOutExpo', label: 'Ease Out Expo' },
  { id: 'step', label: 'Step (Cut)' },
];

const CAMERA_EFFECT_OPTIONS: Array<{ id: CameraEffectId; label: string }> = [
  { id: 'none', label: 'Clean Move' },
  { id: 'handheld_shake', label: 'Handheld Shake' },
  { id: 'whip_zoom', label: 'Whip Zoom' },
  { id: 'hitchcock_dolly_zoom', label: 'Hitchcock Dolly Zoom' },
];

const EXPRESSION_OPTIONS: ExpressionId[] = [
  'warm_smile',
  'neutral',
  'determined',
  'smirk',
  'furious',
  'shocked',
  'terrified',
  'sad_crying',
  'deadpan',
  'shiver_cold',
];

const POSE_OPTIONS: PoseMotionId[] = [
  'idle_breath',
  'dramatic_turn',
  'sprint_chase',
  'knockback_fall',
  'victory_fist',
  'fear_recoil',
];

const VFX_OPTIONS: VfxTypeId[] = [
  'none',
  'rain_storm',
  'fire_embers',
  'water_splash',
  'rock_shatter',
  'gas_smoke',
  'charring_burn',
  'bobbing_water',
];

const HEADER_COL_PX = 184;
const BASE_PX_PER_SEC = 42;
const TRACK_PAD_LEFT = 12;

export const CinemaTimeline: React.FC<CinemaTimelineProps> = ({
  timeline,
  isPlaying,
  isExpanded,
  stageState,
  onToggleExpanded,
  onTogglePlay,
  onScrubTime,
  onUpdateTimeline,
  onCaptureViewportCamera,
  onNotify,
}) => {
  const [zoom, setZoom] = useState<number>(1.0);
  const [selectedItem, setSelectedItem] = useState<SelectedTimelineItem>(null);
  const tracksScrollRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);

  const pxPerSec = BASE_PX_PER_SEC * zoom;
  const trackWidthPx = Math.max(720, Math.round(timeline.durationSec * pxPerSec) + TRACK_PAD_LEFT * 2);

  const characterActors = useMemo(
    () => stageState.sceneObjects.filter((o) => o.kind === 'character'),
    [stageState.sceneObjects]
  );

  const currentTc = formatTimecode(timeline.currentTimeSec, timeline.fps);
  const totalTc = formatTimecode(timeline.durationSec, timeline.fps);
  const playheadLeftPx = TRACK_PAD_LEFT + timeline.currentTimeSec * pxPerSec;

  const activeShot = useMemo(
    () =>
      timeline.shots.find(
        (s) => timeline.currentTimeSec >= s.startSec && timeline.currentTimeSec <= s.endSec
      ) ?? null,
    [timeline.shots, timeline.currentTimeSec]
  );

  // Convert pointer clientX over the ruler/track lane to clamped seconds
  const clientXToTime = (clientX: number): number => {
    const el = rulerRef.current;
    if (!el) return timeline.currentTimeSec;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left - TRACK_PAD_LEFT;
    return Number(clamp(relX / pxPerSec, 0, timeline.durationSec).toFixed(3));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const nextSec = clientXToTime(e.clientX);
    onScrubTime(nextSec, true);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const nextSec = clientXToTime(e.clientX);
    onScrubTime(nextSec, true);
  };

  const handleSetKeyframeFromViewport = () => {
    const cam = onCaptureViewportCamera();
    if (!cam) return;
    const res = captureCameraShotAtPlayhead(timeline, cam);
    onUpdateTimeline({ ...res.timeline, timelineMode: true });
    setSelectedItem({ track: 'camera', id: res.createdOrUpdatedId });
    onNotify(
      res.mode === 'updated_end'
        ? `Updated active camera shot end frame from viewport (${currentTc.smpte}).`
        : `Added new camera shot from viewport at ${currentTc.smpte}.`
    );
  };

  const handleAddCharacterKeyframe = (actor?: SceneObject) => {
    const target =
      actor ??
      characterActors.find((c) => c.id === stageState.selectedObjectId) ??
      characterActors[0];
    if (!target) {
      onNotify('Add a Roblox character to the stage before adding acting keyframes.');
      return;
    }
    const res = upsertCharacterKeyframeAtPlayhead(timeline, target);
    onUpdateTimeline({ ...res.timeline, timelineMode: true });
    setSelectedItem({ track: 'character', id: res.keyframeId });
    onNotify(`Keyframed ${target.name} (${target.expression ?? 'neutral'}) at ${currentTc.smpte}.`);
  };

  const handleAddLightingKeyframe = () => {
    const t = Number(clamp(timeline.currentTimeSec, 0, timeline.durationSec).toFixed(2));
    const rig = LIGHTING_RIG_PRESETS[stageState.lightingPreset];
    const id = `lkf-${Date.now().toString(36)}`;
    const nextKf: LightingTimelineKeyframe = {
      id,
      timeSec: t,
      lightingPreset: stageState.lightingPreset,
      kelvin: rig.kelvin,
      exposure: rig.exposure,
      fogDensity: rig.fogDensity,
      transitionMs: 650,
    };
    onUpdateTimeline({
      ...timeline,
      timelineMode: true,
      lightingKeyframes: [...timeline.lightingKeyframes, nextKf].sort(
        (a, b) => a.timeSec - b.timeSec
      ),
    });
    setSelectedItem({ track: 'lighting', id });
    onNotify(`Added lighting shift (${rig.label}) at ${currentTc.smpte}.`);
  };

  const handleAddVfxClip = () => {
    const t = Number(clamp(timeline.currentTimeSec, 0, timeline.durationSec).toFixed(2));
    const endSec = Number(clamp(t + 4, t + 0.5, timeline.durationSec).toFixed(2));
    const vfxType: VfxTypeId = stageState.vfx === 'none' ? 'fire_embers' : stageState.vfx;
    const id = `vfx-${Date.now().toString(36)}`;
    const nextClip: VfxTimelineClip = {
      id,
      label: vfxType.replace(/_/g, ' '),
      startSec: t,
      endSec,
      vfxType,
      intensity: 1.2,
      origin: [0, 0, 0],
    };
    onUpdateTimeline({
      ...timeline,
      timelineMode: true,
      vfxClips: [...timeline.vfxClips, nextClip].sort((a, b) => a.startSec - b.startSec),
    });
    setSelectedItem({ track: 'vfx', id });
    onNotify(`Added VFX trigger (${vfxType}) at ${currentTc.smpte}.`);
  };

  const handleAddCaptionCue = () => {
    const t = Number(clamp(timeline.currentTimeSec, 0, timeline.durationSec).toFixed(2));
    const endSec = Number(clamp(t + 3.5, t + 0.5, timeline.durationSec).toFixed(2));
    const selectedActor = characterActors.find((c) => c.id === stageState.selectedObjectId);
    const speaker = (selectedActor?.name.split(' ')[0] ?? 'NARRATOR').toUpperCase();
    const id = `cap-${Date.now().toString(36)}`;
    const nextCue: CaptionCue = {
      id,
      startSec: t,
      endSec,
      speaker,
      text: 'This changes everything.',
      accentColor: '#F59E0B',
      chapterBadge: '',
    };
    onUpdateTimeline({
      ...timeline,
      timelineMode: true,
      captionCues: [...timeline.captionCues, nextCue].sort((a, b) => a.startSec - b.startSec),
    });
    setSelectedItem({ track: 'caption', id });
    onNotify(`Added subtitle cue at ${currentTc.smpte}.`);
  };

  // Dragging clips & keyframes horizontally along tracks
  const startHorizontalDrag = (
    e: React.PointerEvent,
    onDeltaSec: (deltaSec: number) => void
  ) => {
    e.stopPropagation();
    const startX = e.clientX;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      onDeltaSec(dx / pxPerSec);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Resolve selected item object for inline inspector
  const selectedShot =
    selectedItem?.track === 'camera'
      ? timeline.shots.find((s) => s.id === selectedItem.id) ?? null
      : null;
  const selectedCharKf =
    selectedItem?.track === 'character'
      ? timeline.characterKeyframes.find((k) => k.id === selectedItem.id) ?? null
      : null;
  const selectedLightKf =
    selectedItem?.track === 'lighting'
      ? timeline.lightingKeyframes.find((k) => k.id === selectedItem.id) ?? null
      : null;
  const selectedVfxClip =
    selectedItem?.track === 'vfx'
      ? timeline.vfxClips.find((v) => v.id === selectedItem.id) ?? null
      : null;
  const selectedCaption =
    selectedItem?.track === 'caption'
      ? timeline.captionCues.find((c) => c.id === selectedItem.id) ?? null
      : null;

  const updateShot = (id: string, patch: Partial<ShotClip>) => {
    onUpdateTimeline({
      ...timeline,
      shots: timeline.shots
        .map((s) => (s.id === id ? { ...s, ...patch } : s))
        .sort((a, b) => a.startSec - b.startSec),
    });
  };

  const updateCharKf = (id: string, patch: Partial<CharacterActingKeyframe>) => {
    onUpdateTimeline({
      ...timeline,
      characterKeyframes: timeline.characterKeyframes
        .map((k) => (k.id === id ? { ...k, ...patch } : k))
        .sort((a, b) => a.timeSec - b.timeSec),
    });
  };

  const updateLightKf = (id: string, patch: Partial<LightingTimelineKeyframe>) => {
    onUpdateTimeline({
      ...timeline,
      lightingKeyframes: timeline.lightingKeyframes
        .map((k) => (k.id === id ? { ...k, ...patch } : k))
        .sort((a, b) => a.timeSec - b.timeSec),
    });
  };

  const updateVfxClip = (id: string, patch: Partial<VfxTimelineClip>) => {
    onUpdateTimeline({
      ...timeline,
      vfxClips: timeline.vfxClips
        .map((v) => (v.id === id ? { ...v, ...patch } : v))
        .sort((a, b) => a.startSec - b.startSec),
    });
  };

  const updateCaption = (id: string, patch: Partial<CaptionCue>) => {
    onUpdateTimeline({
      ...timeline,
      captionCues: timeline.captionCues
        .map((c) => (c.id === id ? { ...c, ...patch } : c))
        .sort((a, b) => a.startSec - b.startSec),
    });
  };

  const deleteSelected = () => {
    if (!selectedItem) return;
    if (selectedItem.track === 'camera') {
      onUpdateTimeline({
        ...timeline,
        shots: timeline.shots.filter((s) => s.id !== selectedItem.id),
      });
    } else if (selectedItem.track === 'character') {
      onUpdateTimeline({
        ...timeline,
        characterKeyframes: timeline.characterKeyframes.filter(
          (k) => k.id !== selectedItem.id
        ),
      });
    } else if (selectedItem.track === 'lighting') {
      onUpdateTimeline({
        ...timeline,
        lightingKeyframes: timeline.lightingKeyframes.filter(
          (k) => k.id !== selectedItem.id
        ),
      });
    } else if (selectedItem.track === 'vfx') {
      onUpdateTimeline({
        ...timeline,
        vfxClips: timeline.vfxClips.filter((v) => v.id !== selectedItem.id),
      });
    } else if (selectedItem.track === 'caption') {
      onUpdateTimeline({
        ...timeline,
        captionCues: timeline.captionCues.filter((c) => c.id !== selectedItem.id),
      });
    }
    setSelectedItem(null);
  };

  // Ruler tick marks (every 1s or 2s based on zoom)
  const tickStepSec = zoom < 0.75 ? 2 : 1;
  const rulerTicks = useMemo(() => {
    const out: number[] = [];
    for (let s = 0; s <= timeline.durationSec; s += tickStepSec) {
      out.push(s);
    }
    return out;
  }, [timeline.durationSec, tickStepSec]);

  return (
    <section
      aria-label="Cinema Timeline Sequencer"
      className="shrink-0 border-t border-[#252B37] bg-[#0D1017] text-[#E5E7EB] select-none"
    >
      {/* Persistent Top Control Bar (visible both collapsed & expanded) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-[#1E2430] bg-[#11151E]">
        {/* Left: Collapse Toggle + Timeline Mode Switch + Transport */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleExpanded}
            title="Toggle Cinema Timeline (T)"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252B37] bg-[#171C28] px-2 py-1 text-[11px] font-semibold text-[#F3F4F6] hover:border-[#3B4559] cursor-pointer"
          >
            <Film className="h-3.5 w-3.5 text-[#F59E0B]" />
            <span>Timeline</span>
            <span className="text-[10px] text-[#6B7280]">(T)</span>
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-[#9AA3B5]" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-[#9AA3B5]" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateTimeline({ ...timeline, timelineMode: !timeline.timelineMode })
            }
            title="Switch between Live Cinema Timeline Sequencer and Static Posing Mode"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              timeline.timelineMode
                ? 'border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FBBF24]'
                : 'border-[#252B37] bg-[#141821] text-[#9AA3B5] hover:text-white'
            }`}
          >
            <Clapperboard className="h-3 w-3" />
            <span>{timeline.timelineMode ? 'Timeline Mode: ON' : 'Timeline Mode: OFF'}</span>
          </button>

          <div className="h-4 w-px bg-[#252B37] mx-0.5" />

          {/* Transport Controls */}
          <div className="flex items-center gap-0.5 rounded-md border border-[#252B37] bg-[#0B0D12] p-0.5">
            <button
              type="button"
              onClick={() => onScrubTime(0, true)}
              title="Jump to start (Home)"
              className="rounded p-1 text-[#9AA3B5] hover:bg-[#1C2230] hover:text-white cursor-pointer"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onScrubTime(
                  stepFrames(
                    timeline.currentTimeSec,
                    -1,
                    timeline.fps,
                    timeline.durationSec
                  ),
                  true
                )
              }
              title="Previous Frame (Left Arrow)"
              className="rounded p-1 text-[#9AA3B5] hover:bg-[#1C2230] hover:text-white cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              title="Play / Pause Timeline (Space)"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                isPlaying && timeline.timelineMode
                  ? 'bg-[#F59E0B] text-[#0B0D12]'
                  : 'bg-[#1D2432] text-[#F3F4F6] hover:bg-[#283144]'
              }`}
            >
              {isPlaying && timeline.timelineMode ? (
                <Pause className="h-3 w-3" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              <span className="hidden sm:inline">
                {isPlaying && timeline.timelineMode ? 'Pause' : 'Play'}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                onScrubTime(
                  stepFrames(
                    timeline.currentTimeSec,
                    1,
                    timeline.fps,
                    timeline.durationSec
                  ),
                  true
                )
              }
              title="Next Frame (Right Arrow)"
              className="rounded p-1 text-[#9AA3B5] hover:bg-[#1C2230] hover:text-white cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Live SMPTE Timecode */}
          <div
            data-testid="timeline-timecode"
            className="rounded-md border border-[#252B37] bg-[#0B0D12] px-2 py-1 font-mono text-[11px] text-[#F3F4F6]"
          >
            <span className="text-[#F59E0B] font-semibold">{currentTc.smpte}</span>
            <span className="text-[#6B7280]"> / {totalTc.smpte}</span>
            <span className="ml-1.5 text-[10px] text-[#9AA3B5]">F{currentTc.frame}</span>
          </div>

          {!isExpanded && activeShot && (
            <span className="hidden xl:inline-block truncate max-w-[200px] text-[11px] text-[#9AA3B5]">
              {activeShot.label}
            </span>
          )}
        </div>

        {/* Right: FPS, Duration, Zoom, Viewport Capture CTA */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSetKeyframeFromViewport}
            title="Capture live 3D viewport camera angle & FOV into the Camera Track"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#F59E0B] px-2.5 py-1 text-[11px] font-semibold text-[#0B0D12] hover:bg-[#FBBF24] cursor-pointer whitespace-nowrap"
          >
            <Camera className="h-3 w-3" />
            <span>Set Keyframe from Current Viewport</span>
          </button>

          {isExpanded && (
            <>
              <label className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#9AA3B5]">
                <span>FPS</span>
                <select
                  aria-label="Timeline FPS"
                  value={timeline.fps}
                  onChange={(e) =>
                    onUpdateTimeline({
                      ...timeline,
                      fps: Number(e.target.value) as TimelineFps,
                    })
                  }
                  className="rounded border border-[#252B37] bg-[#0B0D12] px-1.5 py-0.5 font-mono text-[11px] text-[#F3F4F6]"
                >
                  <option value={24}>24</option>
                  <option value={30}>30</option>
                  <option value={60}>60</option>
                </select>
              </label>

              <label className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#9AA3B5]">
                <span>Dur</span>
                <input
                  type="number"
                  aria-label="Timeline duration in seconds"
                  min={MIN_TIMELINE_DURATION_SEC}
                  max={MAX_TIMELINE_DURATION_SEC}
                  value={timeline.durationSec}
                  onChange={(e) => {
                    const nextDur = clamp(
                      Number(e.target.value) || 30,
                      MIN_TIMELINE_DURATION_SEC,
                      MAX_TIMELINE_DURATION_SEC
                    );
                    onUpdateTimeline({
                      ...timeline,
                      durationSec: nextDur,
                      currentTimeSec: Math.min(timeline.currentTimeSec, nextDur),
                    });
                  }}
                  className="w-12 rounded border border-[#252B37] bg-[#0B0D12] px-1.5 py-0.5 font-mono text-[11px] text-[#F3F4F6]"
                />
                <span>s</span>
              </label>

              <div className="hidden md:flex items-center gap-1.5 text-[11px] text-[#9AA3B5]">
                <ZoomIn className="h-3.5 w-3.5 text-[#6B7280]" />
                <input
                  type="range"
                  aria-label="Timeline zoom"
                  min={0.5}
                  max={3.5}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-16 accent-[#F59E0B] cursor-pointer"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Expanded Sequencer Body */}
      {isExpanded && (
        <div className="flex flex-col">
          {/* Selected Item Inline Inspector Strip */}
          {selectedItem && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[#252B37] bg-[#141925] px-3 py-1.5 text-[11px]">
              {selectedShot && (
                <>
                  <span className="font-semibold text-sky-400">Camera Shot</span>
                  <input
                    type="text"
                    value={selectedShot.label}
                    onChange={(e) => updateShot(selectedShot.id, { label: e.target.value })}
                    className="w-36 rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                  />
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Easing</span>
                    <select
                      value={selectedShot.easing}
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          easing: e.target.value as TimelineEasing,
                        })
                      }
                      className="rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                    >
                      {EASING_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Effect</span>
                    <select
                      value={selectedShot.cameraEffect}
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          cameraEffect: e.target.value as CameraEffectId,
                        })
                      }
                      className="rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                    >
                      {CAMERA_EFFECT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const cam = onCaptureViewportCamera();
                      if (!cam) return;
                      updateShot(selectedShot.id, {
                        startPos: cam.pos,
                        startTarget: cam.target,
                        startFov: Math.round(cam.fov),
                      });
                      onNotify(`Updated Start frame of "${selectedShot.label}" from viewport.`);
                    }}
                    className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                  >
                    Set Start from View
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cam = onCaptureViewportCamera();
                      if (!cam) return;
                      updateShot(selectedShot.id, {
                        endPos: cam.pos,
                        endTarget: cam.target,
                        endFov: Math.round(cam.fov),
                      });
                      onNotify(`Updated End frame of "${selectedShot.label}" from viewport.`);
                    }}
                    className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                  >
                    Set End from View
                  </button>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>FOV</span>
                    <input
                      type="number"
                      min={18}
                      max={95}
                      value={selectedShot.startFov}
                      onChange={(e) =>
                        updateShot(selectedShot.id, { startFov: Number(e.target.value) || 42 })
                      }
                      className="w-11 rounded border border-[#2A3142] bg-[#0B0D12] px-1 py-0.5 font-mono text-[11px] text-white"
                    />
                    <span>→</span>
                    <input
                      type="number"
                      min={18}
                      max={95}
                      value={selectedShot.endFov}
                      onChange={(e) =>
                        updateShot(selectedShot.id, { endFov: Number(e.target.value) || 42 })
                      }
                      className="w-11 rounded border border-[#2A3142] bg-[#0B0D12] px-1 py-0.5 font-mono text-[11px] text-white"
                    />
                  </label>
                </>
              )}

              {selectedCharKf && (
                <>
                  <span className="font-semibold text-amber-400">
                    Acting Key ({selectedCharKf.timeSec.toFixed(2)}s)
                  </span>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Pose</span>
                    <select
                      value={selectedCharKf.pose}
                      onChange={(e) =>
                        updateCharKf(selectedCharKf.id, {
                          pose: e.target.value as PoseMotionId,
                        })
                      }
                      className="rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                    >
                      {POSE_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Face</span>
                    <select
                      value={selectedCharKf.expression}
                      onChange={(e) =>
                        updateCharKf(selectedCharKf.id, {
                          expression: e.target.value as ExpressionId,
                        })
                      }
                      className="rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                    >
                      {EXPRESSION_OPTIONS.map((ex) => (
                        <option key={ex} value={ex}>
                          {ex.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-1 text-[#D1D5DB] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedCharKf.expressionSnap}
                      onChange={(e) =>
                        updateCharKf(selectedCharKf.id, {
                          expressionSnap: e.target.checked,
                        })
                      }
                      className="accent-[#F59E0B]"
                    />
                    <span>1-Frame Snap</span>
                  </label>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Blink</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedCharKf.blink}
                      onChange={(e) =>
                        updateCharKf(selectedCharKf.id, { blink: Number(e.target.value) })
                      }
                      className="w-14 accent-[#F59E0B]"
                    />
                  </label>
                </>
              )}

              {selectedLightKf && (
                <>
                  <span className="font-semibold text-violet-400">
                    Lighting Shift ({selectedLightKf.timeSec.toFixed(2)}s)
                  </span>
                  <select
                    value={selectedLightKf.lightingPreset}
                    onChange={(e) => {
                      const preset = e.target.value as LightingPresetId;
                      const rig = LIGHTING_RIG_PRESETS[preset];
                      updateLightKf(selectedLightKf.id, {
                        lightingPreset: preset,
                        kelvin: rig.kelvin,
                        exposure: rig.exposure,
                        fogDensity: rig.fogDensity,
                      });
                    }}
                    className="rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                  >
                    {(Object.keys(LIGHTING_RIG_PRESETS) as LightingPresetId[]).map((k) => (
                      <option key={k} value={k}>
                        {LIGHTING_RIG_PRESETS[k].label}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Kelvin</span>
                    <input
                      type="number"
                      min={1800}
                      max={12000}
                      step={100}
                      value={selectedLightKf.kelvin}
                      onChange={(e) =>
                        updateLightKf(selectedLightKf.id, {
                          kelvin: clamp(Number(e.target.value) || 5600, 1800, 12000),
                        })
                      }
                      className="w-16 rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 font-mono text-[11px] text-white"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Exp</span>
                    <input
                      type="number"
                      min={0.4}
                      max={2.4}
                      step={0.05}
                      value={selectedLightKf.exposure}
                      onChange={(e) =>
                        updateLightKf(selectedLightKf.id, {
                          exposure: clamp(Number(e.target.value) || 1.1, 0.4, 2.4),
                        })
                      }
                      className="w-14 rounded border border-[#2A3142] bg-[#0B0D12] px-1 py-0.5 font-mono text-[11px] text-white"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Transition</span>
                    <input
                      type="number"
                      min={50}
                      max={8000}
                      step={50}
                      value={selectedLightKf.transitionMs}
                      onChange={(e) =>
                        updateLightKf(selectedLightKf.id, {
                          transitionMs: clamp(Number(e.target.value) || 450, 50, 8000),
                        })
                      }
                      className="w-16 rounded border border-[#2A3142] bg-[#0B0D12] px-1 py-0.5 font-mono text-[11px] text-white"
                    />
                    <span>ms</span>
                  </label>
                </>
              )}

              {selectedVfxClip && (
                <>
                  <span className="font-semibold text-rose-400">VFX Trigger</span>
                  <select
                    value={selectedVfxClip.vfxType}
                    onChange={(e) =>
                      updateVfxClip(selectedVfxClip.id, {
                        vfxType: e.target.value as VfxTypeId,
                        label: e.target.value.replace(/_/g, ' '),
                      })
                    }
                    className="rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                  >
                    {VFX_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Intensity</span>
                    <input
                      type="range"
                      min={0.3}
                      max={2.4}
                      step={0.05}
                      value={selectedVfxClip.intensity}
                      onChange={(e) =>
                        updateVfxClip(selectedVfxClip.id, {
                          intensity: Number(e.target.value),
                        })
                      }
                      className="w-16 accent-rose-400"
                    />
                    <span className="font-mono text-white">
                      {selectedVfxClip.intensity.toFixed(1)}x
                    </span>
                  </label>
                  <label className="flex items-center gap-1 text-[#9AA3B5]">
                    <span>Origin X/Y/Z</span>
                    {[0, 1, 2].map((axis) => (
                      <input
                        key={axis}
                        type="number"
                        step={0.2}
                        value={selectedVfxClip.origin[axis]}
                        onChange={(e) => {
                          const nextOrigin: Vec3Tuple = [...selectedVfxClip.origin];
                          nextOrigin[axis] = Number(e.target.value) || 0;
                          updateVfxClip(selectedVfxClip.id, { origin: nextOrigin });
                        }}
                        className="w-12 rounded border border-[#2A3142] bg-[#0B0D12] px-1 py-0.5 font-mono text-[11px] text-white"
                      />
                    ))}
                  </label>
                </>
              )}

              {selectedCaption && (
                <>
                  <span className="font-semibold text-emerald-400">Caption Cue</span>
                  <input
                    type="text"
                    placeholder="Speaker"
                    value={selectedCaption.speaker}
                    onChange={(e) =>
                      updateCaption(selectedCaption.id, { speaker: e.target.value })
                    }
                    className="w-20 rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] font-semibold text-white"
                  />
                  <input
                    type="text"
                    placeholder="Subtitle text..."
                    value={selectedCaption.text}
                    onChange={(e) =>
                      updateCaption(selectedCaption.id, { text: e.target.value })
                    }
                    className="w-56 rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                  />
                  <input
                    type="text"
                    placeholder="Chapter badge (optional)"
                    value={selectedCaption.chapterBadge ?? ''}
                    onChange={(e) =>
                      updateCaption(selectedCaption.id, { chapterBadge: e.target.value })
                    }
                    className="w-40 rounded border border-[#2A3142] bg-[#0B0D12] px-1.5 py-0.5 text-[11px] text-white"
                  />
                  <input
                    type="color"
                    aria-label="Caption accent color"
                    value={selectedCaption.accentColor}
                    onChange={(e) =>
                      updateCaption(selectedCaption.id, { accentColor: e.target.value })
                    }
                    className="h-5 w-6 cursor-pointer rounded border border-[#2A3142] bg-transparent"
                  />
                </>
              )}

              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={deleteSelected}
                  title="Delete selected clip or keyframe"
                  className="inline-flex items-center gap-1 rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="rounded p-0.5 text-[#9AA3B5] hover:text-white cursor-pointer"
                  aria-label="Close item inspector"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Synchronized Multi-Track Sequencer Grid */}
          <div className="flex max-h-[214px] overflow-y-auto overflow-x-hidden">
            {/* Pinned Track Header Column */}
            <div
              style={{ width: HEADER_COL_PX }}
              className="shrink-0 border-r border-[#252B37] bg-[#10141D]"
            >
              {/* Ruler Left Header */}
              <div className="flex h-6 items-center justify-between border-b border-[#252B37] px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <span>5 Tracks</span>
                <span className="font-mono text-[#9AA3B5]">K · Space</span>
              </div>

              {/* 1. Camera Track Header */}
              <div className="flex h-9 items-center justify-between border-b border-[#1D2330] px-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Camera className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span className="truncate text-[11px] font-medium text-[#E5E7EB]">
                    Camera Shots
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSetKeyframeFromViewport}
                  title="Add Camera Shot Keyframe at Playhead from Current Viewport"
                  className="rounded border border-[#2A3142] bg-[#171D2A] p-0.5 text-sky-400 hover:border-sky-400/60 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              {/* 2. Character Acting Sub-Track Headers (per character) */}
              {(characterActors.length > 0 ? characterActors : [null]).map((actor, idx) => (
                <div
                  key={actor?.id ?? `no-actor-${idx}`}
                  className="flex h-8 items-center justify-between border-b border-[#1D2330] px-2.5"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <User className="h-3 w-3 shrink-0 text-amber-400" />
                    <span className="truncate text-[11px] text-[#D1D5DB]">
                      {actor ? actor.name.split('(')[0].trim() : 'Character Acting'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddCharacterKeyframe(actor ?? undefined)}
                    title="Add Character Acting Keyframe at Playhead"
                    className="rounded border border-[#2A3142] bg-[#171D2A] p-0.5 text-amber-400 hover:border-amber-400/60 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              ))}

              {/* 3. Lighting Shift Track Header */}
              <div className="flex h-8 items-center justify-between border-b border-[#1D2330] px-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sun className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                  <span className="truncate text-[11px] font-medium text-[#E5E7EB]">
                    Lighting Shift
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddLightingKeyframe}
                  title="Add Lighting Shift Keyframe at Playhead"
                  className="rounded border border-[#2A3142] bg-[#171D2A] p-0.5 text-violet-400 hover:border-violet-400/60 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              {/* 4. VFX Trigger Track Header */}
              <div className="flex h-8 items-center justify-between border-b border-[#1D2330] px-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Flame className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span className="truncate text-[11px] font-medium text-[#E5E7EB]">
                    VFX Trigger
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddVfxClip}
                  title="Add VFX Trigger Clip at Playhead"
                  className="rounded border border-[#2A3142] bg-[#171D2A] p-0.5 text-rose-400 hover:border-rose-400/60 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              {/* 5. Captions & Chapter Badge Track Header */}
              <div className="flex h-8 items-center justify-between px-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate text-[11px] font-medium text-[#E5E7EB]">
                    Captions &amp; Badge
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddCaptionCue}
                  title="Add Caption & Chapter Cue at Playhead"
                  className="rounded border border-[#2A3142] bg-[#171D2A] p-0.5 text-emerald-400 hover:border-emerald-400/60 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Horizontally Scrollable Track Lanes + Ruler + Playhead */}
            <div
              ref={tracksScrollRef}
              className="relative flex-1 overflow-x-auto bg-[#0A0D13]"
            >
              <div style={{ width: trackWidthPx }} className="relative">
                {/* Interactive Time Ruler */}
                <div
                  ref={rulerRef}
                  data-testid="timeline-ruler"
                  onPointerDown={handleRulerPointerDown}
                  onPointerMove={handleRulerPointerMove}
                  className="relative h-6 cursor-ew-resize border-b border-[#252B37] bg-[#121621]"
                >
                  {rulerTicks.map((sec) => (
                    <div
                      key={sec}
                      style={{ left: TRACK_PAD_LEFT + sec * pxPerSec }}
                      className="pointer-events-none absolute top-0 bottom-0 border-l border-[#262E3E]"
                    >
                      <span className="ml-1 font-mono text-[9px] text-[#7E8799]">
                        {sec}s
                      </span>
                    </div>
                  ))}
                </div>

                {/* Track 1: Camera Shots */}
                <div className="relative h-9 border-b border-[#181D29]">
                  {timeline.shots.map((shot) => {
                    const left = TRACK_PAD_LEFT + shot.startSec * pxPerSec;
                    const width = Math.max(28, (shot.endSec - shot.startSec) * pxPerSec);
                    const isSelected =
                      selectedItem?.track === 'camera' && selectedItem.id === shot.id;
                    const origStart = shot.startSec;
                    const origEnd = shot.endSec;
                    const span = origEnd - origStart;
                    return (
                      <div
                        key={shot.id}
                        style={{ left, width }}
                        onClick={() => setSelectedItem({ track: 'camera', id: shot.id })}
                        onPointerDown={(e) => {
                          setSelectedItem({ track: 'camera', id: shot.id });
                          startHorizontalDrag(e, (deltaSec) => {
                            const nextStart = Number(
                              clamp(
                                origStart + deltaSec,
                                0,
                                Math.max(0, timeline.durationSec - span)
                              ).toFixed(2)
                            );
                            updateShot(shot.id, {
                              startSec: nextStart,
                              endSec: Number((nextStart + span).toFixed(2)),
                            });
                          });
                        }}
                        className={`group absolute top-1 bottom-1 flex items-center justify-between overflow-hidden rounded border px-2 text-[10px] cursor-grab active:cursor-grabbing ${
                          isSelected
                            ? 'border-sky-300 bg-sky-500/35 text-white ring-1 ring-sky-300/60'
                            : 'border-sky-500/50 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                        }`}
                      >
                        <span className="truncate font-semibold">{shot.label}</span>
                        {shot.cameraEffect !== 'none' && (
                          <span className="ml-1 shrink-0 rounded bg-[#0B0D12]/70 px-1 py-0.5 text-[9px] text-sky-300">
                            {shot.cameraEffect.replace(/_/g, ' ')}
                          </span>
                        )}
                        {/* Right resize handle */}
                        <div
                          onPointerDown={(e) => {
                            startHorizontalDrag(e, (deltaSec) => {
                              const nextEnd = Number(
                                clamp(
                                  origEnd + deltaSec,
                                  origStart + 0.5,
                                  timeline.durationSec
                                ).toFixed(2)
                              );
                              updateShot(shot.id, { endSec: nextEnd });
                            });
                          }}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-sky-300/40 opacity-0 group-hover:opacity-100"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Track 2: Character Acting Keyframes (per character) */}
                {(characterActors.length > 0 ? characterActors : [null]).map((actor, idx) => {
                  const rowKfs = actor
                    ? timeline.characterKeyframes.filter((k) => k.objectId === actor.id)
                    : [];
                  return (
                    <div
                      key={actor?.id ?? `no-actor-lane-${idx}`}
                      className="relative h-8 border-b border-[#181D29]"
                    >
                      {rowKfs.map((kf) => {
                        const left = TRACK_PAD_LEFT + kf.timeSec * pxPerSec;
                        const isSelected =
                          selectedItem?.track === 'character' && selectedItem.id === kf.id;
                        const origTime = kf.timeSec;
                        return (
                          <button
                            key={kf.id}
                            type="button"
                            style={{ left: left - 6 }}
                            title={`${kf.expression} · ${kf.pose} (${kf.timeSec.toFixed(2)}s)`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedItem({ track: 'character', id: kf.id });
                              onScrubTime(kf.timeSec, true);
                            }}
                            onPointerDown={(e) => {
                              setSelectedItem({ track: 'character', id: kf.id });
                              startHorizontalDrag(e, (deltaSec) => {
                                const nextT = Number(
                                  clamp(origTime + deltaSec, 0, timeline.durationSec).toFixed(2)
                                );
                                updateCharKf(kf.id, { timeSec: nextT });
                              });
                            }}
                            className="absolute top-1/2 -translate-y-1/2 flex items-center gap-1.5 cursor-grab active:cursor-grabbing"
                          >
                            <span
                              className={`block h-3 w-3 shrink-0 rotate-45 border ${
                                isSelected
                                  ? 'border-white bg-amber-300 scale-110'
                                  : 'border-amber-200 bg-amber-500 hover:bg-amber-400'
                              }`}
                            />
                            <span className="rounded bg-[#141821]/90 px-1 text-[9px] text-amber-200 whitespace-nowrap pointer-events-none">
                              {kf.expression.replace(/_/g, ' ')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}

                {/* Track 3: Lighting Shift Keyframes */}
                <div className="relative h-8 border-b border-[#181D29]">
                  {timeline.lightingKeyframes.map((kf) => {
                    const left = TRACK_PAD_LEFT + kf.timeSec * pxPerSec;
                    const rampW = Math.max(8, (kf.transitionMs / 1000) * pxPerSec);
                    const isSelected =
                      selectedItem?.track === 'lighting' && selectedItem.id === kf.id;
                    const origTime = kf.timeSec;
                    return (
                      <React.Fragment key={kf.id}>
                        {/* Transition duration ramp indicator */}
                        <div
                          style={{ left, width: rampW }}
                          className="pointer-events-none absolute top-2.5 bottom-2.5 rounded-r bg-gradient-to-r from-violet-500/50 to-violet-500/5"
                        />
                        <button
                          type="button"
                          style={{ left: left - 6 }}
                          title={`${LIGHTING_RIG_PRESETS[kf.lightingPreset].label} · ${kf.kelvin}K (${kf.transitionMs}ms)`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedItem({ track: 'lighting', id: kf.id });
                            onScrubTime(kf.timeSec, true);
                          }}
                          onPointerDown={(e) => {
                            setSelectedItem({ track: 'lighting', id: kf.id });
                            startHorizontalDrag(e, (deltaSec) => {
                              const nextT = Number(
                                clamp(origTime + deltaSec, 0, timeline.durationSec).toFixed(2)
                              );
                              updateLightKf(kf.id, { timeSec: nextT });
                            });
                          }}
                          className="absolute top-1/2 -translate-y-1/2 flex items-center gap-1.5 cursor-grab active:cursor-grabbing"
                        >
                          <span
                            className={`block h-3 w-3 shrink-0 rotate-45 border ${
                              isSelected
                                ? 'border-white bg-violet-300 scale-110'
                                : 'border-violet-200 bg-violet-500 hover:bg-violet-400'
                            }`}
                          />
                          <span className="rounded bg-[#141821]/90 px-1 text-[9px] text-violet-200 whitespace-nowrap pointer-events-none">
                            {kf.kelvin}K · {kf.transitionMs}ms
                          </span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* Track 4: VFX Triggers */}
                <div className="relative h-8 border-b border-[#181D29]">
                  {timeline.vfxClips.map((clip) => {
                    const left = TRACK_PAD_LEFT + clip.startSec * pxPerSec;
                    const width = Math.max(26, (clip.endSec - clip.startSec) * pxPerSec);
                    const isSelected =
                      selectedItem?.track === 'vfx' && selectedItem.id === clip.id;
                    const origStart = clip.startSec;
                    const origEnd = clip.endSec;
                    const span = origEnd - origStart;
                    return (
                      <div
                        key={clip.id}
                        style={{ left, width }}
                        onClick={() => setSelectedItem({ track: 'vfx', id: clip.id })}
                        onPointerDown={(e) => {
                          setSelectedItem({ track: 'vfx', id: clip.id });
                          startHorizontalDrag(e, (deltaSec) => {
                            const nextStart = Number(
                              clamp(
                                origStart + deltaSec,
                                0,
                                Math.max(0, timeline.durationSec - span)
                              ).toFixed(2)
                            );
                            updateVfxClip(clip.id, {
                              startSec: nextStart,
                              endSec: Number((nextStart + span).toFixed(2)),
                            });
                          });
                        }}
                        className={`group absolute top-1 bottom-1 flex items-center justify-between overflow-hidden rounded border px-2 text-[10px] cursor-grab active:cursor-grabbing ${
                          isSelected
                            ? 'border-rose-300 bg-rose-500/35 text-white ring-1 ring-rose-300/60'
                            : 'border-rose-500/50 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30'
                        }`}
                      >
                        <span className="truncate font-medium">
                          {clip.label} ({clip.intensity.toFixed(1)}x)
                        </span>
                        <div
                          onPointerDown={(e) => {
                            startHorizontalDrag(e, (deltaSec) => {
                              const nextEnd = Number(
                                clamp(
                                  origEnd + deltaSec,
                                  origStart + 0.5,
                                  timeline.durationSec
                                ).toFixed(2)
                              );
                              updateVfxClip(clip.id, { endSec: nextEnd });
                            });
                          }}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-rose-300/40 opacity-0 group-hover:opacity-100"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Track 5: Captions & Chapter Badges */}
                <div className="relative h-8">
                  {timeline.captionCues.map((cue) => {
                    const left = TRACK_PAD_LEFT + cue.startSec * pxPerSec;
                    const width = Math.max(28, (cue.endSec - cue.startSec) * pxPerSec);
                    const isSelected =
                      selectedItem?.track === 'caption' && selectedItem.id === cue.id;
                    const origStart = cue.startSec;
                    const origEnd = cue.endSec;
                    const span = origEnd - origStart;
                    return (
                      <div
                        key={cue.id}
                        style={{ left, width }}
                        onClick={() => setSelectedItem({ track: 'caption', id: cue.id })}
                        onPointerDown={(e) => {
                          setSelectedItem({ track: 'caption', id: cue.id });
                          startHorizontalDrag(e, (deltaSec) => {
                            const nextStart = Number(
                              clamp(
                                origStart + deltaSec,
                                0,
                                Math.max(0, timeline.durationSec - span)
                              ).toFixed(2)
                            );
                            updateCaption(cue.id, {
                              startSec: nextStart,
                              endSec: Number((nextStart + span).toFixed(2)),
                            });
                          });
                        }}
                        className={`group absolute top-1 bottom-1 flex items-center gap-1.5 overflow-hidden rounded border px-2 text-[10px] cursor-grab active:cursor-grabbing ${
                          isSelected
                            ? 'border-emerald-300 bg-emerald-500/35 text-white ring-1 ring-emerald-300/60'
                            : 'border-emerald-500/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                        }`}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: cue.accentColor }}
                        />
                        <span className="truncate font-semibold">{cue.speaker}:</span>
                        <span className="truncate text-emerald-100/80">{cue.text}</span>
                        <div
                          onPointerDown={(e) => {
                            startHorizontalDrag(e, (deltaSec) => {
                              const nextEnd = Number(
                                clamp(
                                  origEnd + deltaSec,
                                  origStart + 0.5,
                                  timeline.durationSec
                                ).toFixed(2)
                              );
                              updateCaption(cue.id, { endSec: nextEnd });
                            });
                          }}
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-emerald-300/40 opacity-0 group-hover:opacity-100"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Vertical Amber Playhead Scrubber Line */}
                <div
                  style={{ left: playheadLeftPx }}
                  className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.8)]"
                >
                  <div className="absolute -left-[5px] top-0 h-3 w-3 rounded-b-sm bg-[#F59E0B]" />
                </div>
              </div>
            </div>
          </div>

          {/* Slim Shortcut Footer Hint */}
          <div className="flex items-center justify-between border-t border-[#1A202C] bg-[#0B0E14] px-3 py-1 text-[10px] text-[#6B7280]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>
                <kbd className="rounded bg-[#171C28] px-1 text-[#D1D5DB]">Space</kbd> Play/Pause
              </span>
              <span>
                <kbd className="rounded bg-[#171C28] px-1 text-[#D1D5DB]">←/→</kbd> ±1F (
                <kbd className="rounded bg-[#171C28] px-1 text-[#D1D5DB]">Shift</kbd> ±10F)
              </span>
              <span>
                <kbd className="rounded bg-[#171C28] px-1 text-[#D1D5DB]">Home</kbd> 0s
              </span>
              <span>
                <kbd className="rounded bg-[#171C28] px-1 text-[#D1D5DB]">K</kbd> Key Cam + Actor
              </span>
              <span>
                <kbd className="rounded bg-[#171C28] px-1 text-[#D1D5DB]">1–4</kbd> Cam Presets
              </span>
              <span>
                <kbd className="rounded bg-[#171C28] px-1 text-[#D1D5DB]">T</kbd> Toggle Timeline
              </span>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1 text-[#9AA3B5]">
              <KeyRound className="h-3 w-3 text-[#F59E0B]" />
              <span>
                {timeline.shots.length} shots · {timeline.characterKeyframes.length} acting keys
              </span>
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
