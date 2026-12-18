import React, { useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  Folder,
  FolderPlus,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type {
  ChannelFolderProfile,
  DecisionAuditResult,
  LightingPresetId,
  StageState,
  VfxRecipeSpec,
  VoiceEffectSpec,
} from '../types/studio';
import {
  generateRobloxStudioLuau,
  LIGHTING_RIG_PRESETS,
  validateChannelFolderInput,
} from '../utils/studioLogic';

interface ChannelFoldersViewProps {
  channels: ChannelFolderProfile[];
  selectedChannelId: string;
  vfxRecipes: VfxRecipeSpec[];
  voiceEffects: VoiceEffectSpec[];
  onSelectChannel: (id: string) => void;
  onAddChannel: (channel: ChannelFolderProfile) => void;
  onApplyChannelToStage: (patch: Partial<StageState>) => void;
  onExportFolderToDrive?: (channel: ChannelFolderProfile) => void;
}

export const ChannelFoldersView: React.FC<ChannelFoldersViewProps> = ({
  channels,
  selectedChannelId,
  vfxRecipes,
  voiceEffects,
  onSelectChannel,
  onAddChannel,
  onApplyChannelToStage,
  onExportFolderToDrive,
}) => {
  const activeChannel = channels.find((c) => c.id === selectedChannelId) ?? channels[0];

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [channelHandle, setChannelHandle] = useState('');
  const [styleTier, setStyleTier] = useState('Cinematic Story Drama');
  const [playlistRef, setPlaylistRef] = useState('https://youtube.com/playlist?list=PLAglBuwcBnTs');
  const [fpsTarget, setFpsTarget] = useState(24);
  const [fovBase, setFovBase] = useState(42);
  const [defaultLighting, setDefaultLighting] = useState<LightingPresetId>('storm_betrayal');
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const [scoringLoading, setScoringLoading] = useState(false);
  const [scoringError, setScoringError] = useState<string | null>(null);
  const [decisionAudit, setDecisionAudit] = useState<DecisionAuditResult | null>(null);
  const [luaPreview, setLuaPreview] = useState<string | null>(null);

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateChannelFolderInput({
      folderName,
      channelHandle,
      fpsTarget,
      fovBase,
    });
    if (!check.valid) {
      setFormErrors(check.errors);
      return;
    }

    const rig = LIGHTING_RIG_PRESETS[defaultLighting];
    const newProfile: ChannelFolderProfile = {
      id: `ch-${Date.now()}`,
      folderName: folderName.trim(),
      channelHandle: channelHandle.trim(),
      styleTier: styleTier.trim() || 'Custom Viral Style',
      playlistReference: playlistRef.trim() || 'Custom Playlist Import',
      analyzedVideoCount: 1,
      avgRetentionPct: 82.0,
      fpsTarget,
      fovBase,
      fovClimax: Math.max(22, fovBase - 12),
      cameraTrauma: 0.04,
      colorGradeSummary: `${rig.label} (${rig.kelvin}K baseline, exposure ${rig.exposure.toFixed(2)})`,
      defaultLighting,
      defaultVfx: 'fire_embers',
      defaultDiorama: 'wet_alley',
      defaultCharacterId: 'char-kael',
      lightingShifts: [
        {
          id: `ls-${Date.now()}`,
          occasion: 'Primary Emotional Twist',
          triggerTimestampSec: 5.5,
          fromKelvin: 5600,
          toKelvin: rig.kelvin,
          transitionMs: 420,
          keyIntensity: rig.keyIntensity,
          fillIntensity: rig.hemiIntensity,
          rimIntensity: rig.rimIntensity,
          exposure: rig.exposure,
          fogDensity: rig.fogDensity,
          fogHex: rig.bgHex,
          presetId: defaultLighting,
        },
      ],
      expressionCues: [
        {
          id: `ex-${Date.now()}`,
          expression: 'shocked',
          triggerOccasion: 'Reveal beat after lighting shift',
          transitionFrames: 4,
          browAngleDeg: 18,
          eyeScaleY: 1.35,
          mouthCurve: -0.3,
          pupilScale: 0.65,
        },
      ],
      motionSpecs: [
        {
          id: `mo-${Date.now()}`,
          situation: 'Signature Turn Beat',
          poseId: 'dramatic_turn',
          fps: fpsTarget,
          easingCurve: 'Quint Out',
          hairFlowLagMs: 95,
          hairWindAmplitude: 0.55,
          headTiltDeg: -10,
          armSwingDeg: 22,
          legStrideDeg: 14,
          torsoBobHz: 0.6,
          hitstopFrames: 2,
        },
      ],
      voiceEffectIds: ['voice-deep-narrator'],
      vfxRecipeIds: ['vfx-fire-embers'],
      notes: 'Separate channel analysis folder created for isolated viral parameter tracking.',
    };

    onAddChannel(newProfile);
    onSelectChannel(newProfile.id);
    setShowCreateForm(false);
    setFolderName('');
    setChannelHandle('');
    setFormErrors([]);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(activeChannel, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeChannel.folderName.toLowerCase().replace(/\s+/g, '-')}-parameters.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunDecisionAudit = async () => {
    setScoringLoading(true);
    setScoringError(null);
    setDecisionAudit(null);
    try {
      const payloadText = JSON.stringify({
        channel: activeChannel.folderName,
        handle: activeChannel.channelHandle,
        styleTier: activeChannel.styleTier,
        fpsTarget: activeChannel.fpsTarget,
        fovBase: activeChannel.fovBase,
        fovClimax: activeChannel.fovClimax,
        colorGradeSummary: activeChannel.colorGradeSummary,
        lightingShifts: activeChannel.lightingShifts,
        expressionCues: activeChannel.expressionCues,
        motionSpecs: activeChannel.motionSpecs,
        notes: activeChannel.notes,
      });

      const res = await fetch('/api/ai/decision-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payloadText }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setDecisionAudit(data.result);
    } catch (err) {
      setScoringError(err instanceof Error ? err.message : 'Failed to score channel parameters.');
    } finally {
      setScoringLoading(false);
    }
  };

  const linkedVoices = voiceEffects.filter((v) => activeChannel.voiceEffectIds.includes(v.id));
  const linkedVfx = vfxRecipes.filter((v) => activeChannel.vfxRecipeIds.includes(v.id));

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* Left Sidebar: Isolated Channel Folders */}
      <aside className="lg:col-span-3 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-slate-100">Channel Folders</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Each viral channel’s parameters kept strictly separate
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              setFormErrors([]);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New Folder
          </button>
        </div>

        {showCreateForm && (
          <form
            onSubmit={handleCreateChannel}
            className="p-4 rounded-lg bg-[#13161D] border border-slate-700/80 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-200">Create Isolated Channel Folder</div>
            {formErrors.length > 0 && (
              <div className="p-2.5 rounded bg-rose-950/60 border border-rose-800 text-xs text-rose-200 space-y-1">
                {formErrors.map((err) => (
                  <div key={err}>{err}</div>
                ))}
              </div>
            )}
            <div>
              <label htmlFor="ch-folder-name" className="block text-[11px] text-slate-400 mb-1">
                Folder / Channel Name
              </label>
              <input
                id="ch-folder-name"
                type="text"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="e.g. VoxelPulse Shorts"
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label htmlFor="ch-handle" className="block text-[11px] text-slate-400 mb-1">
                Channel Handle
              </label>
              <input
                id="ch-handle"
                type="text"
                value={channelHandle}
                onChange={(e) => setChannelHandle(e.target.value)}
                placeholder="@VoxelPulse3D"
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ch-fps" className="block text-[11px] text-slate-400 mb-1">
                  Target FPS
                </label>
                <input
                  id="ch-fps"
                  type="number"
                  value={fpsTarget}
                  onChange={(e) => setFpsTarget(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs font-mono text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="ch-fov" className="block text-[11px] text-slate-400 mb-1">
                  Base FOV (°)
                </label>
                <input
                  id="ch-fov"
                  type="number"
                  value={fovBase}
                  onChange={(e) => setFovBase(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs font-mono text-slate-100"
                />
              </div>
            </div>
            <div>
              <label htmlFor="ch-style" className="block text-[11px] text-slate-400 mb-1">
                Style Classification
              </label>
              <input
                id="ch-style"
                type="text"
                value={styleTier}
                onChange={(e) => setStyleTier(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="ch-lighting" className="block text-[11px] text-slate-400 mb-1">
                Baseline Lighting Preset
              </label>
              <select
                id="ch-lighting"
                value={defaultLighting}
                onChange={(e) => setDefaultLighting(e.target.value as LightingPresetId)}
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              >
                {(Object.keys(LIGHTING_RIG_PRESETS) as LightingPresetId[]).map((k) => (
                  <option key={k} value={k}>
                    {LIGHTING_RIG_PRESETS[k].label} ({LIGHTING_RIG_PRESETS[k].kelvin}K)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ch-playlist" className="block text-[11px] text-slate-400 mb-1">
                Source Playlist / Kit Ref
              </label>
              <input
                id="ch-playlist"
                type="text"
                value={playlistRef}
                onChange={(e) => setPlaylistRef(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Save Channel Folder
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <nav aria-label="Channel folders list" className="space-y-1.5">
          {channels.map((ch) => {
            const active = ch.id === activeChannel.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  onSelectChannel(ch.id);
                  setDecisionAudit(null);
                  setLuaPreview(null);
                }}
                className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#171C27] border-amber-500/80 text-white'
                    : 'bg-[#11141B] border-slate-800/80 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Folder className={`w-4 h-4 shrink-0 ${active ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span className="text-sm font-medium truncate">{ch.folderName}</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                  <span className="truncate">{ch.channelHandle}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ch.fpsTarget}fps</span>
                  <span aria-hidden="true">·</span>
                  <span>{ch.analyzedVideoCount} vids</span>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-800/80 text-xs text-slate-400 space-y-1.5">
          <div className="font-medium text-slate-300">Reference Sources Indexed</div>
          <div className="font-mono text-[11px] text-slate-400 break-all">
            Playlist: PLAglBuwcBnTs
          </div>
          <div className="font-mono text-[11px] text-slate-400 break-all">
            Kit: harshgamer84-byte/roblox-story-animation-kit
          </div>
        </div>
      </aside>

      {/* Main Content: Exact Parameter Specification Sheet */}
      <main className="lg:col-span-9 space-y-8">
        {/* Header Bar */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{activeChannel.styleTier}</span>
              <span aria-hidden="true">·</span>
              <span>{activeChannel.channelHandle}</span>
              <span aria-hidden="true">·</span>
              <span>{activeChannel.playlistReference}</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-100 mt-1">{activeChannel.folderName}</h2>
            <p className="text-sm text-slate-400 mt-1.5 max-w-2xl">{activeChannel.notes}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onApplyChannelToStage({
                  lightingPreset: activeChannel.defaultLighting,
                  vfx: activeChannel.defaultVfx,
                  dioramaId: activeChannel.defaultDiorama,
                  characterId: activeChannel.defaultCharacterId,
                  fov: activeChannel.fovBase,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Apply to 3D Stage
            </button>
            <button
              type="button"
              onClick={handleRunDecisionAudit}
              disabled={scoringLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#171C27] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-sky-300 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {scoringLoading ? 'Scoring...' : 'Calibrated Viral Score'}
            </button>
            <button
              type="button"
              onClick={() => setLuaPreview(generateRobloxStudioLuau(activeChannel))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#171C27] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              Roblox Luau
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#171C27] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            {onExportFolderToDrive && (
              <button
                type="button"
                onClick={() => onExportFolderToDrive(activeChannel)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#171C27] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Save to Drive
              </button>
            )}
          </div>
        </div>

        {/* Core Numeric Cinematography Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-[#13161D] border border-slate-800/80">
            <div className="text-xs text-slate-400">Frame Rate Target</div>
            <div className="text-xl font-mono font-semibold text-slate-100 mt-1 tabular-nums">
              {activeChannel.fpsTarget} fps
            </div>
          </div>
          <div className="p-4 rounded-lg bg-[#13161D] border border-slate-800/80">
            <div className="text-xs text-slate-400">Camera Lens FOV Shift</div>
            <div className="text-xl font-mono font-semibold text-slate-100 mt-1 tabular-nums">
              {activeChannel.fovBase}° → {activeChannel.fovClimax}°
            </div>
          </div>
          <div className="p-4 rounded-lg bg-[#13161D] border border-slate-800/80">
            <div className="text-xs text-slate-400">Handheld Trauma</div>
            <div className="text-xl font-mono font-semibold text-slate-100 mt-1 tabular-nums">
              {activeChannel.cameraTrauma.toFixed(3)} rad
            </div>
          </div>
          <div className="p-4 rounded-lg bg-[#13161D] border border-slate-800/80">
            <div className="text-xs text-slate-400">Avg Shorts Retention</div>
            <div className="text-xl font-mono font-semibold text-amber-400 mt-1 tabular-nums">
              {activeChannel.avgRetentionPct.toFixed(1)}%
            </div>
          </div>
        </div>

        {/* Gemini Decision 2 Calibrated Rubric Result */}
        {scoringError && (
          <div className="p-4 rounded-lg bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
            {scoringError}
          </div>
        )}
        {decisionAudit && (
          <div className="p-5 rounded-lg bg-[#131822] border border-sky-500/40 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <CheckCircle2 className="w-4 h-4 text-sky-400" />
                Calibrated Viral & Cinematography Decision Audit
              </div>
              <span className="text-xs font-mono text-slate-400">gemini-decision-2</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div className="p-3 rounded bg-[#0D1017] border border-slate-800">
                <div className="text-slate-400">3s Viral Hook P(Yes)</div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-1 tabular-nums">
                  {(decisionAudit.viral_hook.noul * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  conf {(decisionAudit.viral_hook.confidence * 100).toFixed(0)}%
                </div>
              </div>
              <div className="p-3 rounded bg-[#0D1017] border border-slate-800">
                <div className="text-slate-400">Cinematic Lighting P(Yes)</div>
                <div className="text-lg font-mono font-semibold text-slate-100 mt-1 tabular-nums">
                  {(decisionAudit.cinematic_lighting.noul * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  conf {(decisionAudit.cinematic_lighting.confidence * 100).toFixed(0)}%
                </div>
              </div>
              <div className="p-3 rounded bg-[#0D1017] border border-slate-800">
                <div className="text-slate-400">Routed Style Bucket</div>
                <div className="text-base font-mono font-semibold text-amber-300 mt-1">
                  {decisionAudit.style_bucket.choice}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  conf {(decisionAudit.style_bucket.confidence * 100).toFixed(0)}%
                </div>
              </div>
              <div className="p-3 rounded bg-[#0D1017] border border-slate-800">
                <div className="text-slate-400">Production Quality Rubric</div>
                <div className="text-lg font-mono font-semibold text-sky-300 mt-1 tabular-nums">
                  {(decisionAudit.production_quality.normalized * 100).toFixed(0)} / 100
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  expected idx {decisionAudit.production_quality.score.toFixed(2)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Roblox Studio Luau Code Drawer */}
        {luaPreview && (
          <div className="p-4 rounded-lg bg-[#11151E] border border-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-300">
                Roblox Studio Luau Lighting & VFX Module ({activeChannel.folderName})
              </span>
              <button
                type="button"
                onClick={() => setLuaPreview(null)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <pre className="p-3 rounded bg-[#090B0F] text-[12px] font-mono text-slate-200 overflow-x-auto leading-relaxed">
              {luaPreview}
            </pre>
          </div>
        )}

        {/* 1. Lighting Shift Schedule */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-100">
              01. Scene Lighting Shifts (When & How)
            </h3>
            <span className="text-xs text-slate-400">{activeChannel.colorGradeSummary}</span>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#13161D] text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Occasion / Beat</th>
                  <th className="py-2.5 px-3 font-medium">Time</th>
                  <th className="py-2.5 px-3 font-medium">Kelvin Shift</th>
                  <th className="py-2.5 px-3 font-medium">Transition</th>
                  <th className="py-2.5 px-3 font-medium">Key / Fill / Rim</th>
                  <th className="py-2.5 px-3 font-medium">Exposure / Fog</th>
                  <th className="py-2.5 px-3 font-medium text-right">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 bg-[#0F1218]">
                {activeChannel.lightingShifts.map((shift) => (
                  <tr key={shift.id} className="hover:bg-[#151923]">
                    <td className="py-3 px-3 font-medium text-slate-200">{shift.occasion}</td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                      {shift.triggerTimestampSec.toFixed(1)}s
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-amber-300">
                      {shift.fromKelvin}K → {shift.toKelvin}K
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                      {shift.transitionMs}ms
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                      {shift.keyIntensity} / {shift.fillIntensity} / {shift.rimIntensity}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-300">
                      {shift.exposure.toFixed(2)} · {shift.fogDensity.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onApplyChannelToStage({ lightingPreset: shift.presetId })}
                        className="text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
                      >
                        Load Shift →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 2. Facial Expressions & 3. Hair/Limb Choreography */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <section className="space-y-3">
            <h3 className="text-base font-semibold text-slate-100">
              02. Facial Expression Triggers
            </h3>
            <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0F1218]">
              {activeChannel.expressionCues.map((ex) => (
                <div key={ex.id} className="p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-100 capitalize">
                      {ex.expression.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyChannelToStage({
                          expression: ex.expression,
                          cameraPreset: 'closeup',
                        })
                      }
                      className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      Inspect Face →
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">{ex.triggerOccasion}</p>
                  <div className="flex flex-wrap gap-3 text-[11px] font-mono tabular-nums text-slate-400">
                    <span>Snap: {ex.transitionFrames}f</span>
                    <span>·</span>
                    <span>Brow: {ex.browAngleDeg}°</span>
                    <span>·</span>
                    <span>EyeY: {ex.eyeScaleY}x</span>
                    <span>·</span>
                    <span>Pupil: {ex.pupilScale}x</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-base font-semibold text-slate-100">
              03. Hair Flow & Limb Choreography
            </h3>
            <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#0F1218]">
              {activeChannel.motionSpecs.map((mo) => (
                <div key={mo.id} className="p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-100">{mo.situation}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyChannelToStage({
                          pose: mo.poseId,
                          hairWind: mo.hairWindAmplitude,
                        })
                      }
                      className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      Test Pose →
                    </button>
                  </div>
                  <div className="text-xs text-slate-400">Easing: {mo.easingCurve}</div>
                  <div className="flex flex-wrap gap-2.5 text-[11px] font-mono tabular-nums text-slate-400">
                    <span>Hair lag {mo.hairFlowLagMs}ms</span>
                    <span>·</span>
                    <span>Head {mo.headTiltDeg}°</span>
                    <span>·</span>
                    <span>Arms {mo.armSwingDeg}°</span>
                    <span>·</span>
                    <span>Legs {mo.legStrideDeg}°</span>
                    <span>·</span>
                    <span>Bob {mo.torsoBobHz}Hz</span>
                    <span>·</span>
                    <span>Hitstop {mo.hitstopFrames}f</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* 4. Linked Voice Effects & VFX Signatures */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-amber-400" />
            <h3 className="text-base font-semibold text-slate-100">
              04. Signature Voice DSP & VFX Recipes Used in {activeChannel.folderName}
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {linkedVoices.map((vo) => (
              <div key={vo.id} className="p-4 rounded-lg bg-[#13161D] border border-slate-800 space-y-1.5">
                <div className="text-xs text-slate-400">Voice Chain · {vo.archetype}</div>
                <div className="text-sm font-semibold text-slate-100">{vo.name}</div>
                <div className="text-[11px] font-mono tabular-nums text-amber-300">
                  Pitch {vo.pitchSemitones > 0 ? `+${vo.pitchSemitones}` : vo.pitchSemitones}st · RT60{' '}
                  {vo.reverbRt60Sec}s · {vo.targetLufs} LUFS · HPF {vo.highPassHz}Hz
                </div>
                <p className="text-xs text-slate-400">{vo.notes}</p>
              </div>
            ))}
            {linkedVfx.map((fx) => (
              <div key={fx.id} className="p-4 rounded-lg bg-[#13161D] border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">VFX Recipe · {fx.category}</span>
                  <button
                    type="button"
                    onClick={() => onApplyChannelToStage({ vfx: fx.vfxType })}
                    className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    Run in 3D →
                  </button>
                </div>
                <div className="text-sm font-semibold text-slate-100">{fx.name}</div>
                <div className="text-[11px] font-mono tabular-nums text-sky-300">
                  Rate {fx.particleRatePerSec}/s · Vel {fx.initialVelocity} · Drag {fx.dragCoefficient} · Glow{' '}
                  {fx.emissiveIntensity}
                </div>
                <p className="text-xs text-slate-400">{fx.triggerOccasion}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
