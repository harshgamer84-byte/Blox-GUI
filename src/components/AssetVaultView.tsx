import React, { useMemo, useState } from 'react';
import {
  Box,
  CloudDownload,
  Download,
  FileText,
  Flame,
  Layers,
  Mic,
  Play,
  Plus,
  Search,
  Sliders,
  Sparkles,
  UserPlus,
  Volume2,
} from 'lucide-react';
import type {
  BlenderLibraryAsset,
  ChannelFolderProfile,
  CinematicPropAsset,
  FaceMaskStyle,
  FacialHairStyle,
  HeadgearStyle,
  RobloxCharacterAsset,
  SemanticSearchResult,
  StageState,
  StoryScriptAsset,
  VfxRecipeSpec,
  VoiceEffectSpec,
} from '../types/studio';
import { buildScriptCombineBrief } from '../utils/studioLogic';
import { BlenderLibraryBrowser } from './BlenderLibraryBrowser';

const HEADGEAR_OPTIONS: Array<{ id: HeadgearStyle; label: string }> = [
  { id: 'parted_hair', label: 'Parted Hair' },
  { id: 'snow_hood', label: 'Snow Hood' },
  { id: 'ushanka', label: 'Ushanka' },
  { id: 'officer_cap', label: 'Officer Cap' },
  { id: 'steel_helmet', label: 'Steel Helmet' },
  { id: 'spiky_flow', label: 'Spiky Flow' },
  { id: 'long_sweep', label: 'Long Sweep' },
  { id: 'hood_cowl', label: 'Hood Cowl' },
  { id: 'cyber_visor', label: 'Cyber Visor' },
];

const FACIAL_HAIR_OPTIONS: Array<{ id: FacialHairStyle; label: string }> = [
  { id: 'none', label: 'Clean' },
  { id: 'mustache', label: 'Mustache' },
  { id: 'stubble', label: 'Stubble' },
];

const MASK_OPTIONS: Array<{ id: FaceMaskStyle; label: string }> = [
  { id: 'none', label: 'No Mask' },
  { id: 'snow_mask', label: 'Snow Mask' },
  { id: 'visor', label: 'Eye Visor' },
];

const SKIN_SWATCHES = ['#F7D5B8', '#F2C6A0', '#E5B89B', '#D49E7A', '#B57B54', '#7C4D32'];
const IRIS_SWATCHES = ['#2563EB', '#10B981', '#D97706', '#6366F1', '#DC2626', '#78350F'];

interface AssetVaultViewProps {
  characters: RobloxCharacterAsset[];
  propsList: CinematicPropAsset[];
  vfxRecipes: VfxRecipeSpec[];
  voiceEffects: VoiceEffectSpec[];
  scripts: StoryScriptAsset[];
  channels: ChannelFolderProfile[];
  onAddCharacter: (char: RobloxCharacterAsset) => void;
  onUpdateCharacter: (char: RobloxCharacterAsset) => void;
  onUpdateScript: (script: StoryScriptAsset) => void;
  onAddScript: (script: StoryScriptAsset) => void;
  onPreviewInStage: (patch: Partial<StageState>) => void;
  onSpawnBlenderAsset: (asset: BlenderLibraryAsset) => void;
  onNotify?: (msg: string) => void;
  onSendScriptsToCombiner: (brief: string) => void;
}

type VaultCategory = 'characters' | 'blender_glb' | 'props' | 'vfx' | 'voices' | 'scripts';

/**
 * Procedural Web Audio synthesizer that auditions a voice effect's pitch, high-pass,
 * presence boost, and reverb decay characteristics directly in the browser.
 */
function previewVoiceEffectAudio(voice: VoiceEffectSpec) {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const subOsc = ctx.createOscillator();
  const hpf = ctx.createBiquadFilter();
  const presence = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  const pitchRatio = Math.pow(2, voice.pitchSemitones / 12);
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(voice.synthBaseHz * pitchRatio, now);
  osc.frequency.exponentialRampToValueAtTime(voice.synthBaseHz * pitchRatio * 1.18, now + 0.25);
  osc.frequency.exponentialRampToValueAtTime(voice.synthBaseHz * pitchRatio * 0.88, now + 0.72);

  subOsc.type = 'triangle';
  subOsc.frequency.setValueAtTime((voice.synthBaseHz * pitchRatio) / 2, now);

  hpf.type = 'highpass';
  hpf.frequency.setValueAtTime(voice.highPassHz, now);

  presence.type = 'peaking';
  presence.frequency.setValueAtTime(voice.presenceBoostHz, now);
  presence.gain.setValueAtTime(voice.presenceGainDb, now);

  const tail = Math.min(1.6, 0.45 + voice.reverbRt60Sec * 0.35);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + tail);

  osc.connect(hpf);
  subOsc.connect(hpf);
  hpf.connect(presence);
  presence.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  subOsc.start(now);
  osc.stop(now + tail + 0.05);
  subOsc.stop(now + tail + 0.05);
  setTimeout(() => ctx.close(), (tail + 0.2) * 1000);
}

export const AssetVaultView: React.FC<AssetVaultViewProps> = ({
  characters,
  propsList,
  vfxRecipes,
  voiceEffects,
  scripts,
  channels,
  onAddCharacter,
  onUpdateCharacter,
  onUpdateScript,
  onAddScript,
  onPreviewInStage,
  onSpawnBlenderAsset,
  onNotify,
  onSendScriptsToCombiner,
}) => {
  const [category, setCategory] = useState<VaultCategory>('characters');
  const [searchQuery, setSearchQuery] = useState('');
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticError, setSemanticError] = useState<string | null>(null);
  const [semanticResults, setSemanticResults] = useState<SemanticSearchResult[] | null>(null);

  // Add Character Form & Inline Quick Customizer
  const [showAddChar, setShowAddChar] = useState(false);
  const [customizingCharId, setCustomizingCharId] = useState<string | null>(null);
  const [newCharName, setNewCharName] = useState('');
  const [newCharRole, setNewCharRole] = useState('Viral Story Character');
  const [newCharSkin, setNewCharSkin] = useState('#F2C6A0');
  const [newCharIris, setNewCharIris] = useState('#2563EB');
  const [newCharTorso, setNewCharTorso] = useState('#1E3A5F');
  const [newCharAccent, setNewCharAccent] = useState('#F59E0B');
  const [newCharHeadgear, setNewCharHeadgear] = useState<HeadgearStyle>('parted_hair');
  const [newCharFacialHair, setNewCharFacialHair] = useState<FacialHairStyle>('none');
  const [newCharMask, setNewCharMask] = useState<FaceMaskStyle>('none');
  const [newCharError, setNewCharError] = useState<string | null>(null);

  // Script selection for multi-script combining + inline editor
  const [selectedScriptIds, setSelectedScriptIds] = useState<string[]>([scripts[0]?.id ?? '']);
  const [editingScriptId, setEditingScriptId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  // Add Script quick form
  const [showAddScript, setShowAddScript] = useState(false);
  const [newScriptTitle, setNewScriptTitle] = useState('');
  const [newScriptText, setNewScriptText] = useState('');
  const [newScriptError, setNewScriptError] = useState<string | null>(null);

  const corpus = useMemo(() => {
    return [
      ...characters.map((c) => ({
        id: c.id,
        kind: 'character' as const,
        title: c.name,
        subtitle: `${c.role} · ${c.channelSource}`,
        text: `${c.role} ${c.rigType} ${c.hairStyle} ${c.accessory} ${c.notes}`,
      })),
      ...propsList.map((p) => ({
        id: p.id,
        kind: 'prop' as const,
        title: p.name,
        subtitle: `${p.category} · ${p.partCount} parts`,
        text: `${p.materialSummary} ${p.usageNotes}`,
      })),
      ...vfxRecipes.map((v) => ({
        id: v.id,
        kind: 'vfx' as const,
        title: v.name,
        subtitle: `${v.category} · ${v.particleRatePerSec}/s`,
        text: `${v.triggerOccasion} ${v.channelSource} ${v.vfxType}`,
      })),
      ...voiceEffects.map((vo) => ({
        id: vo.id,
        kind: 'voice' as const,
        title: vo.name,
        subtitle: `${vo.archetype} · ${vo.targetLufs} LUFS`,
        text: `${vo.usageOccasion} ${vo.notes} ${vo.channelSource}`,
      })),
      ...scripts.map((s) => ({
        id: s.id,
        kind: 'script' as const,
        title: s.title,
        subtitle: `${s.durationSec}s · ${s.hookType}`,
        text: `${s.tags.join(' ')} ${s.scriptText}`,
      })),
    ];
  }, [characters, propsList, vfxRecipes, voiceEffects, scripts]);

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSemanticResults(null);
      return;
    }
    setSemanticLoading(true);
    setSemanticError(null);
    try {
      const res = await fetch('/api/ai/semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery.trim(), corpus }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setSemanticResults(data.results);
    } catch (err) {
      setSemanticError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setSemanticLoading(false);
    }
  };

  const handleCreateCharacter = (e: React.FormEvent) => {
    e.preventDefault();
    if (newCharName.trim().length < 2) {
      setNewCharError('Enter a character name (at least 2 characters).');
      return;
    }
    const created: RobloxCharacterAsset = {
      id: `char-${Date.now()}`,
      name: newCharName.trim(),
      role: newCharRole.trim() || 'Extracted Video Character',
      channelSource: channels[0]?.folderName ?? 'Custom Library',
      rigType: 'R15-Cinematic',
      skinHex: newCharSkin,
      torsoHex: newCharTorso,
      accentHex: newCharAccent,
      legsHex: '#181C24',
      hairHex: '#1E1B1A',
      irisHex: newCharIris,
      browHex: '#1E1918',
      blushIntensity: 0.45,
      facialHair: newCharFacialHair,
      maskStyle: newCharMask,
      hairStyle: newCharHeadgear,
      accessory: 'lantern',
      roughnessTorso: 0.68,
      metalnessAccent: 0.85,
      defaultExpression: 'warm_smile',
      defaultPose: 'dramatic_turn',
      notes: 'Saved to centralized 3D character asset vault for cross-project reuse.',
    };
    onAddCharacter(created);
    setNewCharName('');
    setNewCharError(null);
    setShowAddChar(false);
  };

  const handleCreateScript = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScriptTitle.trim() || !newScriptText.trim()) {
      setNewScriptError('Both script title and script content are required.');
      return;
    }
    const created: StoryScriptAsset = {
      id: `scr-${Date.now()}`,
      title: newScriptTitle.trim(),
      channelFolderId: channels[0]?.id ?? 'ch-bloxcinema',
      durationSec: 40,
      hookType: 'Custom Saved Script',
      viewsEstimate: 'Draft',
      lightingPreset: 'storm_betrayal',
      vfxType: 'fire_embers',
      voiceProfileId: 'voice-deep-narrator',
      tags: ['custom', 'reusable'],
      scriptText: newScriptText.trim(),
      beatBreakdown: ['Saved directly into the centralized Script Vault'],
    };
    onAddScript(created);
    setNewScriptTitle('');
    setNewScriptText('');
    setNewScriptError(null);
    setShowAddScript(false);
  };

  const handleExportLibraryBundle = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      characters,
      props: propsList,
      vfxRecipes,
      voiceEffects,
      scripts,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bloxforge-centralized-asset-library.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const lowerQ = searchQuery.trim().toLowerCase();

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-6 space-y-6">
      {/* Header & Smart Semantic Search (gemini-embedding-2) */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Centralized 3D Asset & Script Vault</h1>
          <p className="text-sm text-slate-400 mt-1">
            All saved Roblox 3D characters, realistic sets, VFX recipes, voice DSP chains, and reusable story scripts.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportLibraryBundle}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#171C27] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export Full Asset Library JSON
        </button>
      </div>

      {/* Semantic Search Bar */}
      <form onSubmit={handleSemanticSearch} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (!e.target.value.trim()) setSemanticResults(null);
            }}
            aria-label="Search assets semantically"
            placeholder="Describe what you need (e.g. 'rain betrayal with fire embers and whispered echo voice')..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#13161D] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>
        <button
          type="submit"
          disabled={semanticLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {semanticLoading ? 'Matching...' : 'Semantic Match (Embedding 2)'}
        </button>
      </form>

      {semanticError && (
        <div className="p-3.5 rounded-lg bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
          {semanticError}
        </div>
      )}

      {semanticResults && (
        <div className="p-4 rounded-lg bg-[#131822] border border-sky-500/40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-300">
              Top Semantic Matches via gemini-embedding-2 (Cosine Similarity)
            </span>
            <button
              type="button"
              onClick={() => setSemanticResults(null)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Clear Matches
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {semanticResults.slice(0, 6).map((res) => (
              <div
                key={`${res.kind}-${res.id}`}
                className="p-3 rounded bg-[#0D1017] border border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">{res.title}</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {res.kind.toUpperCase()} · {res.subtitle}
                  </div>
                </div>
                <span className="font-mono text-xs text-amber-300 tabular-nums shrink-0">
                  {(res.score * 100).toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Segmented Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#13161D] border border-slate-800 overflow-x-auto">
          {[
            { id: 'characters' as const, label: `3D Characters (${characters.length})`, icon: Box },
            { id: 'blender_glb' as const, label: 'Blender 3D Vault', icon: CloudDownload },
            { id: 'props' as const, label: `Cinematic Sets (${propsList.length})`, icon: Layers },
            { id: 'vfx' as const, label: `VFX Recipes (${vfxRecipes.length})`, icon: Flame },
            { id: 'voices' as const, label: `Voice Effects (${voiceEffects.length})`, icon: Mic },
            { id: 'scripts' as const, label: `Scripts (${scripts.length})`, icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {category === 'characters' && (
          <button
            type="button"
            onClick={() => setShowAddChar((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Save New 3D Character
          </button>
        )}

        {category === 'scripts' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const chosen = scripts.filter((s) => selectedScriptIds.includes(s.id));
                const brief = buildScriptCombineBrief(
                  chosen.length > 0 ? chosen : scripts.slice(0, 2),
                  channels[0]?.folderName ?? 'BloxCinema Originals'
                );
                onSendScriptsToCombiner(brief);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Combine Selected ({selectedScriptIds.length}) with High Thinking
            </button>
            <button
              type="button"
              onClick={() => setShowAddScript((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#171C27] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Script
            </button>
          </div>
        )}
      </div>

      {/* Category 0: Live Blender 3D Vault (130+ GitHub .glb models) */}
      {category === 'blender_glb' && (
        <BlenderLibraryBrowser
          variant="embedded"
          onSpawnAsset={onSpawnBlenderAsset}
          onNotify={onNotify}
          spawnButtonLabel="Spawn in 3D Stage"
        />
      )}

      {/* Category 1: 3D Characters */}
      {category === 'characters' && (
        <div className="space-y-4">
          {showAddChar && (
            <form
              onSubmit={handleCreateCharacter}
              className="p-4 rounded-lg bg-[#13161D] border border-slate-700 space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div className="md:col-span-2">
                  <label htmlFor="new-char-name" className="block text-xs text-slate-400 mb-1">
                    Character Name
                  </label>
                  <input
                    id="new-char-name"
                    type="text"
                    value={newCharName}
                    onChange={(e) => setNewCharName(e.target.value)}
                    placeholder="e.g. Shade (Arctic Scout)"
                    className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="new-char-role" className="block text-xs text-slate-400 mb-1">
                    Story Role
                  </label>
                  <input
                    id="new-char-role"
                    type="text"
                    value={newCharRole}
                    onChange={(e) => setNewCharRole(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="new-char-headgear" className="block text-xs text-slate-400 mb-1">
                    Headgear / Hair
                  </label>
                  <select
                    id="new-char-headgear"
                    value={newCharHeadgear}
                    onChange={(e) => setNewCharHeadgear(e.target.value as HeadgearStyle)}
                    className="w-full px-2.5 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
                  >
                    {HEADGEAR_OPTIONS.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
                <div>
                  <label htmlFor="new-char-skin" className="block text-xs text-slate-400 mb-1">
                    Skin Tone
                  </label>
                  <input
                    id="new-char-skin"
                    type="color"
                    value={newCharSkin}
                    onChange={(e) => setNewCharSkin(e.target.value)}
                    className="h-9 w-full rounded bg-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label htmlFor="new-char-iris" className="block text-xs text-slate-400 mb-1">
                    Eye Color
                  </label>
                  <input
                    id="new-char-iris"
                    type="color"
                    value={newCharIris}
                    onChange={(e) => setNewCharIris(e.target.value)}
                    className="h-9 w-full rounded bg-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label htmlFor="new-char-torso" className="block text-xs text-slate-400 mb-1">
                    Jacket
                  </label>
                  <input
                    id="new-char-torso"
                    type="color"
                    value={newCharTorso}
                    onChange={(e) => setNewCharTorso(e.target.value)}
                    className="h-9 w-full rounded bg-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label htmlFor="new-char-accent" className="block text-xs text-slate-400 mb-1">
                    Trim
                  </label>
                  <input
                    id="new-char-accent"
                    type="color"
                    value={newCharAccent}
                    onChange={(e) => setNewCharAccent(e.target.value)}
                    className="h-9 w-full rounded bg-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label htmlFor="new-char-fhair" className="block text-xs text-slate-400 mb-1">
                    Facial Hair
                  </label>
                  <select
                    id="new-char-fhair"
                    value={newCharFacialHair}
                    onChange={(e) => setNewCharFacialHair(e.target.value as FacialHairStyle)}
                    className="w-full px-2 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
                  >
                    {FACIAL_HAIR_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-char-mask" className="block text-xs text-slate-400 mb-1">
                    Face Mask
                  </label>
                  <select
                    id="new-char-mask"
                    value={newCharMask}
                    onChange={(e) => setNewCharMask(e.target.value as FaceMaskStyle)}
                    className="w-full px-2 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
                  >
                    {MASK_OPTIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                {newCharError ? (
                  <div className="text-xs text-rose-300">{newCharError}</div>
                ) : (
                  <div className="text-[11px] text-slate-400">
                    All characters spawn with articulated R15 elbows, knees, waist, and glossy expressive eyes.
                  </div>
                )}
                <button
                  type="submit"
                  className="py-2 px-4 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer shrink-0"
                >
                  Add to 3D Vault
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {characters
              .filter(
                (c) =>
                  !lowerQ ||
                  c.name.toLowerCase().includes(lowerQ) ||
                  c.role.toLowerCase().includes(lowerQ) ||
                  c.hairStyle.toLowerCase().includes(lowerQ) ||
                  c.notes.toLowerCase().includes(lowerQ)
              )
              .map((char) => {
                const isCustomizing = customizingCharId === char.id;
                const headgearLabel =
                  HEADGEAR_OPTIONS.find((h) => h.id === char.hairStyle)?.label ?? char.hairStyle;

                return (
                  <article
                    key={char.id}
                    data-testid={`vault-char-card-${char.id}`}
                    className="p-5 rounded-lg bg-[#13161D] border border-slate-800 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400">
                          {char.rigType} · {headgearLabel}
                        </span>
                        <div className="flex items-center gap-1">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-slate-600"
                            style={{ backgroundColor: char.irisHex ?? '#2563EB' }}
                            title="Eye iris color"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-slate-700"
                            style={{ backgroundColor: char.skinHex }}
                            title="Skin tone"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-slate-700"
                            style={{ backgroundColor: char.torsoHex }}
                            title="Torso color"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-slate-700"
                            style={{ backgroundColor: char.accentHex }}
                            title="Accent metalness trim"
                          />
                        </div>
                      </div>
                      <h2 className="text-base font-semibold text-slate-100">{char.name}</h2>
                      <div className="text-xs text-slate-400">{char.role}</div>
                      <p className="text-xs text-slate-400 leading-relaxed">{char.notes}</p>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 pt-1">
                        Headgear: {headgearLabel} · Face: {char.facialHair ?? 'none'} · Prop:{' '}
                        {char.accessory.replace('_', ' ')}
                      </div>

                      {/* Quick Inline Silhouette & Face Customizer */}
                      {isCustomizing && (
                        <div
                          data-testid={`char-customizer-${char.id}`}
                          className="mt-3 p-3 rounded-md bg-[#0B0D11] border border-slate-700/80 space-y-2.5"
                        >
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                              <span>Headgear</span>
                              <select
                                aria-label={`Headgear for ${char.name}`}
                                value={char.hairStyle}
                                onChange={(e) =>
                                  onUpdateCharacter({
                                    ...char,
                                    hairStyle: e.target.value as HeadgearStyle,
                                  })
                                }
                                className="rounded bg-[#141821] border border-slate-700 px-2 py-1 text-xs text-slate-100"
                              >
                                {HEADGEAR_OPTIONS.map((h) => (
                                  <option key={h.id} value={h.id}>
                                    {h.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                              <span>Facial Hair</span>
                              <select
                                aria-label={`Facial Hair for ${char.name}`}
                                value={char.facialHair ?? 'none'}
                                onChange={(e) =>
                                  onUpdateCharacter({
                                    ...char,
                                    facialHair: e.target.value as FacialHairStyle,
                                  })
                                }
                                className="rounded bg-[#141821] border border-slate-700 px-2 py-1 text-xs text-slate-100"
                              >
                                {FACIAL_HAIR_OPTIONS.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <div className="grid grid-cols-2 gap-2 items-center">
                            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
                              <span>Face Mask</span>
                              <select
                                aria-label={`Face Mask for ${char.name}`}
                                value={char.maskStyle ?? 'none'}
                                onChange={(e) =>
                                  onUpdateCharacter({
                                    ...char,
                                    maskStyle: e.target.value as FaceMaskStyle,
                                  })
                                }
                                className="rounded bg-[#141821] border border-slate-700 px-2 py-1 text-xs text-slate-100"
                              >
                                {MASK_OPTIONS.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <div className="flex flex-col gap-1 text-[11px] text-slate-400">
                              <span>Eye Color</span>
                              <div className="flex items-center gap-1">
                                {IRIS_SWATCHES.map((hex) => (
                                  <button
                                    key={hex}
                                    type="button"
                                    onClick={() => onUpdateCharacter({ ...char, irisHex: hex })}
                                    aria-label={`Set eye color ${hex}`}
                                    className={`w-4 h-4 rounded-full border cursor-pointer ${
                                      (char.irisHex ?? '#2563EB') === hex
                                        ? 'border-white scale-110'
                                        : 'border-slate-700'
                                    }`}
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[11px] text-slate-400">Skin Tone</span>
                            <div className="flex items-center gap-1.5">
                              {SKIN_SWATCHES.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => onUpdateCharacter({ ...char, skinHex: hex })}
                                  aria-label={`Set skin tone ${hex}`}
                                  className={`w-4 h-4 rounded-sm border cursor-pointer ${
                                    char.skinHex === hex
                                      ? 'border-amber-400 scale-110'
                                      : 'border-slate-700'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() =>
                          setCustomizingCharId((prev) => (prev === char.id ? null : char.id))
                        }
                        className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded border text-xs font-medium transition-colors cursor-pointer ${
                          isCustomizing
                            ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        Customize
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewInStage({
                            characterId: char.id,
                            expression: char.defaultExpression,
                            pose: char.defaultPose,
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Inspect in 3D Stage
                      </button>
                    </div>
                  </article>
                );
              })}
          </div>
        </div>
      )}

      {/* Category 2: Cinematic Sets & Realistic Props */}
      {category === 'props' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {propsList
            .filter(
              (p) =>
                !lowerQ ||
                p.name.toLowerCase().includes(lowerQ) ||
                p.materialSummary.toLowerCase().includes(lowerQ)
            )
            .map((prop) => (
              <article
                key={prop.id}
                className="p-5 rounded-lg bg-[#13161D] border border-slate-800 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="text-xs text-slate-400">
                    {prop.category} · {prop.partCount} composite parts · {prop.polyBudget}
                  </div>
                  <h2 className="text-base font-semibold text-slate-100">{prop.name}</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">{prop.materialSummary}</p>
                  <div className="text-[11px] font-mono text-amber-300">
                    Roughness Delta: {prop.roughnessRange}
                  </div>
                  <p className="text-xs text-slate-400">{prop.usageNotes}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onPreviewInStage({ dioramaId: prop.dioramaId })}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Load Set into 3D Stage
                </button>
              </article>
            ))}
        </div>
      )}

      {/* Category 3: VFX Recipes (Splash, Fire, Water, Rocks, Gas/Smoke, Shatter, Crack, Bobbing, Charring) */}
      {category === 'vfx' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {vfxRecipes
            .filter(
              (v) =>
                !lowerQ ||
                v.name.toLowerCase().includes(lowerQ) ||
                v.triggerOccasion.toLowerCase().includes(lowerQ) ||
                v.category.toLowerCase().includes(lowerQ)
            )
            .map((fx) => (
              <article
                key={fx.id}
                className="p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-400">
                    {fx.category} · {fx.channelSource}
                  </div>
                  <button
                    type="button"
                    onClick={() => onPreviewInStage({ vfx: fx.vfxType })}
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Simulate in 3D
                  </button>
                </div>
                <h2 className="text-base font-semibold text-slate-100">{fx.name}</h2>
                <p className="text-xs text-slate-400">{fx.triggerOccasion}</p>
                <div className="grid grid-cols-4 gap-2 text-[11px] font-mono tabular-nums text-slate-300 bg-[#0B0D11] p-2.5 rounded border border-slate-800/80">
                  <div>
                    <div className="text-slate-500">Rate</div>
                    <div>{fx.particleRatePerSec}/s</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Velocity</div>
                    <div>{fx.initialVelocity}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Drag</div>
                    <div>{fx.dragCoefficient}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Glow</div>
                    <div>{fx.emissiveIntensity}</div>
                  </div>
                </div>
                <pre className="p-3 rounded bg-[#090B0F] text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
                  {fx.robloxLuaSnippet}
                </pre>
              </article>
            ))}
        </div>
      )}

      {/* Category 4: Voice & Voice Effects Library */}
      {category === 'voices' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {voiceEffects
            .filter(
              (v) =>
                !lowerQ ||
                v.name.toLowerCase().includes(lowerQ) ||
                v.archetype.toLowerCase().includes(lowerQ) ||
                v.notes.toLowerCase().includes(lowerQ)
            )
            .map((vo) => (
              <article
                key={vo.id}
                className="p-5 rounded-lg bg-[#13161D] border border-slate-800 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="text-xs text-slate-400">
                    {vo.archetype} · {vo.channelSource}
                  </div>
                  <h2 className="text-base font-semibold text-slate-100">{vo.name}</h2>
                  <p className="text-xs text-slate-400">{vo.usageOccasion}</p>
                  <div className="space-y-1 pt-2 text-[11px] font-mono tabular-nums text-slate-300 border-t border-slate-800/70">
                    <div>
                      Pitch: {vo.pitchSemitones > 0 ? `+${vo.pitchSemitones}` : vo.pitchSemitones} st · Formant:{' '}
                      {vo.formantShiftPct}%
                    </div>
                    <div>
                      HPF: {vo.highPassHz}Hz · Presence: +{vo.presenceGainDb}dB @ {vo.presenceBoostHz}Hz
                    </div>
                    <div>
                      Reverb RT60: {vo.reverbRt60Sec}s · Loudness: {vo.targetLufs} LUFS
                    </div>
                    <div className="text-slate-400">Comp: {vo.compressorRatio}</div>
                  </div>
                  <p className="text-xs text-slate-400 pt-1">{vo.notes}</p>
                </div>
                <button
                  type="button"
                  onClick={() => previewVoiceEffectAudio(vo)}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Audition Voice DSP Profile
                </button>
              </article>
            ))}
        </div>
      )}

      {/* Category 5: Reusable Story Scripts Vault */}
      {category === 'scripts' && (
        <div className="space-y-4">
          {showAddScript && (
            <form
              onSubmit={handleCreateScript}
              className="p-4 rounded-lg bg-[#13161D] border border-slate-700 space-y-3"
            >
              <div className="text-xs font-semibold text-slate-200">Save Script into Vault</div>
              {newScriptError && <div className="text-xs text-rose-300">{newScriptError}</div>}
              <input
                type="text"
                value={newScriptTitle}
                onChange={(e) => setNewScriptTitle(e.target.value)}
                placeholder="Script title..."
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
              <textarea
                rows={4}
                value={newScriptText}
                onChange={(e) => setNewScriptText(e.target.value)}
                placeholder="Paste timestamps, lighting cues, character lines, and VFX notes..."
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs font-mono text-slate-100"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Save Script
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddScript(false)}
                  className="px-3 py-2 rounded bg-slate-800 text-xs text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {scripts
              .filter(
                (s) =>
                  !lowerQ ||
                  s.title.toLowerCase().includes(lowerQ) ||
                  s.scriptText.toLowerCase().includes(lowerQ)
              )
              .map((scr) => {
                const isSelected = selectedScriptIds.includes(scr.id);
                const isEditing = editingScriptId === scr.id;
                const channelName =
                  channels.find((c) => c.id === scr.channelFolderId)?.folderName ?? 'General';
                return (
                  <article
                    key={scr.id}
                    className={`p-5 rounded-lg bg-[#13161D] border space-y-3 ${
                      isSelected ? 'border-amber-500/70' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            setSelectedScriptIds((prev) =>
                              e.target.checked
                                ? [...prev, scr.id]
                                : prev.filter((id) => id !== scr.id)
                            );
                          }}
                          className="mt-1 accent-amber-500"
                        />
                        <div>
                          <div className="text-xs text-slate-400">
                            {channelName} · {scr.durationSec}s · {scr.viewsEstimate}
                          </div>
                          <h2 className="text-base font-semibold text-slate-100 mt-0.5">
                            {scr.title}
                          </h2>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewInStage({
                            lightingPreset: scr.lightingPreset,
                            vfx: scr.vfxType,
                          })
                        }
                        className="text-xs text-sky-400 hover:text-sky-300 whitespace-nowrap cursor-pointer"
                      >
                        Stage Mood →
                      </button>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          rows={8}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full p-3 rounded bg-[#090B0F] border border-slate-700 text-xs font-mono text-slate-100 leading-relaxed"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateScript({ ...scr, scriptText: editingText });
                              setEditingScriptId(null);
                            }}
                            className="px-3 py-1.5 rounded bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer"
                          >
                            Save Changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingScriptId(null)}
                            className="px-3 py-1.5 rounded bg-slate-800 text-slate-300 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <pre className="p-3 rounded bg-[#090B0F] border border-slate-800/80 text-[11px] font-mono text-slate-300 whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                        {scr.scriptText}
                      </pre>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/70 text-xs">
                      <span className="text-slate-400 truncate">{scr.hookType}</span>
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingScriptId(scr.id);
                            setEditingText(scr.scriptText);
                          }}
                          className="text-amber-400 hover:text-amber-300 font-medium cursor-pointer"
                        >
                          Edit Script
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
};
