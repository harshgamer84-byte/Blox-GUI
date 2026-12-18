import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  ExternalLink,
  FileSearch,
  Film,
  Globe,
  Layers,
  Mic,
  MicOff,
  Save,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { ChannelFolderProfile, StoryScriptAsset } from '../types/studio';
import { LayeredSvgEditor } from './LayeredSvgEditor';

interface AiLabViewProps {
  channels: ChannelFolderProfile[];
  initialCombinerBrief: string;
  initialSubTool?: LabToolId;
  onSaveExtractedScript: (script: StoryScriptAsset) => void;
  onSaveExtractedChannel: (channel: ChannelFolderProfile) => void;
}

export type LabToolId =
  | 'media'
  | 'audio'
  | 'docs'
  | 'thinking'
  | 'svg'
  | 'research';

function floatTo16BitPcmBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export const AiLabView: React.FC<AiLabViewProps> = ({
  channels,
  initialCombinerBrief,
  initialSubTool = 'media',
  onSaveExtractedScript,
  onSaveExtractedChannel,
}) => {
  const [tool, setTool] = useState<LabToolId>(initialSubTool);

  useEffect(() => {
    if (initialSubTool) setTool(initialSubTool);
  }, [initialSubTool]);

  useEffect(() => {
    if (initialCombinerBrief) {
      setThinkingContext(initialCombinerBrief);
      setTool('thinking');
    }
  }, [initialCombinerBrief]);

  // 1. Video & Image Analyzer state (gemini-4-neon)
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaChannelName, setMediaChannelName] = useState(channels[0]?.folderName ?? 'BloxCinema Originals');
  const [mediaNotes, setMediaNotes] = useState('');
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaResult, setMediaResult] = useState<Record<string, unknown> | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // 2. Audio Transcription (gemini-3.5-transcribe + gemini-3.5-transcribe-live)
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioTranscript, setAudioTranscript] = useState('');

  const [liveActive, setLiveActive] = useState(false);
  const [liveInterim, setLiveInterim] = useState('');
  const [liveError, setLiveError] = useState<string | null>(null);
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveAudioCtxRef = useRef<AudioContext | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);

  // 3. Document Analyzer (gemini-4-hydrogen)
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docQuestion, setDocQuestion] = useState(
    'Extract all scene lighting shifts, character animation notes, voice cues, and VFX requirements as a structured production table.'
  );
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docAnswer, setDocAnswer] = useState('');

  // 4. High Thinking Script Combiner (gemini-4-carbon, thinking_level: high)
  const [thinkingContext, setThinkingContext] = useState(initialCombinerBrief);
  const [thinkingPrompt, setThinkingPrompt] = useState(
    'Combine these viral scripts into a fresh 45-second Roblox 3D animation script with exact 3-second hook, Kelvin lighting shifts, facial expression transitions, hair flow & limb cues, fire/water/shatter VFX beats, and Roblox Studio Luau camera/lighting code.'
  );
  const [thinkingLoading, setThinkingLoading] = useState(false);
  const [thinkingError, setThinkingError] = useState<string | null>(null);
  const [thinkingOutput, setThinkingOutput] = useState('');
  const [thinkingThoughts, setThinkingThoughts] = useState<string[]>([]);

  // 5. Deep Research (deep-research-preview-04-2026) & Search Grounding (gemini-4-hydrogen)
  const [searchQuery, setSearchQuery] = useState(
    'Best Roblox Studio Future lighting settings and Blender PBR workflows for cinematic viral Roblox story animations'
  );
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchAnswer, setSearchAnswer] = useState('');
  const [searchSources, setSearchSources] = useState<Array<{ url: string; title?: string }>>([]);

  const [researchTopic, setResearchTopic] = useState(
    'Deep parameter breakdown of top viral Roblox 3D story animation Shorts channels: lighting shifts, Roblox Studio vs Blender Cycles/Eevee pipelines, voice DSP chains, hair physics, and VFX particle rates.'
  );
  const [researchId, setResearchId] = useState<string | null>(null);
  const [researchStatus, setResearchStatus] = useState<string>('');
  const [researchThoughts, setResearchThoughts] = useState<string[]>([]);
  const [researchReport, setResearchReport] = useState('');
  const [researchSources, setResearchSources] = useState<Array<{ url: string; title?: string }>>([]);
  const [researchError, setResearchError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
      stopLiveMic();
    };
  }, []);

  const handleAnalyzeMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaFile) {
      setMediaError('Select a Roblox video (.mp4, .webm, .mov) or frame image (.png, .jpg) first.');
      return;
    }
    setMediaLoading(true);
    setMediaError(null);
    setMediaResult(null);
    setSavedNotice(null);
    try {
      const formData = new FormData();
      formData.append('file', mediaFile);
      formData.append('channelName', mediaChannelName);
      formData.append('notes', mediaNotes);
      const res = await fetch('/api/ai/analyze-media', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setMediaResult(data.analysis);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Media analysis failed.');
    } finally {
      setMediaLoading(false);
    }
  };

  const handleSaveExtractedToVault = () => {
    if (!mediaResult) return;
    const reusableScript = String(mediaResult.reusableScript ?? '').trim();
    const summary = String(mediaResult.summary ?? 'Extracted Video Breakdown');
    const fps = Number(mediaResult.estimatedFps) || 24;

    if (reusableScript) {
      onSaveExtractedScript({
        id: `scr-ext-${Date.now()}`,
        title: `Extracted: ${mediaFile?.name || mediaChannelName}`,
        channelFolderId: channels[0]?.id ?? 'ch-bloxcinema',
        durationSec: 40,
        hookType: 'Extracted via Gemini 4 Neon',
        viewsEstimate: 'Analyzed Reference',
        lightingPreset: 'storm_betrayal',
        vfxType: 'fire_embers',
        voiceProfileId: 'voice-deep-narrator',
        tags: ['extracted', mediaChannelName.toLowerCase().replace(/\s+/g, '-')],
        scriptText: reusableScript,
        beatBreakdown: [summary],
      });
    }

    onSaveExtractedChannel({
      id: `ch-ext-${Date.now()}`,
      folderName: mediaChannelName || 'Analyzed Channel',
      channelHandle: `@${(mediaChannelName || 'AnalyzedChannel').replace(/[^A-Za-z0-9]/g, '')}`,
      styleTier: 'AI Extracted Parameter Profile',
      playlistReference: mediaFile?.name || 'Uploaded Video Analysis',
      analyzedVideoCount: 1,
      avgRetentionPct: 85,
      fpsTarget: fps,
      fovBase: 44,
      fovClimax: 30,
      cameraTrauma: 0.04,
      colorGradeSummary: summary.slice(0, 120),
      defaultLighting: 'storm_betrayal',
      defaultVfx: 'fire_embers',
      defaultDiorama: 'wet_alley',
      defaultCharacterId: 'char-kael',
      lightingShifts: [
        {
          id: `ls-ext-${Date.now()}`,
          occasion: 'Extracted Lighting Shift',
          triggerTimestampSec: 5.0,
          fromKelvin: 3800,
          toKelvin: 7800,
          transitionMs: 420,
          keyIntensity: 2.3,
          fillIntensity: 0.65,
          rimIntensity: 2.5,
          exposure: 1.05,
          fogDensity: 0.032,
          fogHex: '#0D121A',
          presetId: 'storm_betrayal',
        },
      ],
      expressionCues: [
        {
          id: `ex-ext-${Date.now()}`,
          expression: 'shocked',
          triggerOccasion: 'Extracted dramatic peak',
          transitionFrames: 4,
          browAngleDeg: 18,
          eyeScaleY: 1.35,
          mouthCurve: -0.3,
          pupilScale: 0.65,
        },
      ],
      motionSpecs: [
        {
          id: `mo-ext-${Date.now()}`,
          situation: 'Extracted Key Motion',
          poseId: 'dramatic_turn',
          fps,
          easingCurve: 'Quint Out',
          hairFlowLagMs: 100,
          hairWindAmplitude: 0.6,
          headTiltDeg: -10,
          armSwingDeg: 28,
          legStrideDeg: 16,
          torsoBobHz: 0.7,
          hitstopFrames: 2,
        },
      ],
      voiceEffectIds: ['voice-deep-narrator'],
      vfxRecipeIds: ['vfx-fire-embers'],
      notes: summary,
    });
    setSavedNotice('Saved extracted parameters as a separate Channel Folder and stored the reusable script in Asset Vault.');
  };

  const handleTranscribeFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioFile) {
      setAudioError('Select an audio file (.mp3, .wav, .webm) to transcribe.');
      return;
    }
    setAudioLoading(true);
    setAudioError(null);
    try {
      const formData = new FormData();
      formData.append('file', audioFile);
      const res = await fetch('/api/ai/transcribe-audio', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setAudioTranscript(data.transcript || '');
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Audio transcription failed.');
    } finally {
      setAudioLoading(false);
    }
  };

  const startLiveMic = async () => {
    setLiveError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      liveStreamRef.current = stream;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/transcribe-live`);
      liveWsRef.current = ws;

      const audioCtx = new AudioContext({ sampleRate: 16000 });
      liveAudioCtxRef.current = audioCtx;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            ready?: boolean;
            interimTranscript?: string;
            transcript?: string;
            error?: string;
          };
          if (msg.error) {
            setLiveError(msg.error);
            stopLiveMic();
          } else if (msg.interimTranscript) {
            setLiveInterim(msg.interimTranscript);
          } else if (msg.transcript) {
            setAudioTranscript((prev) => `${prev}${prev ? ' ' : ''}${msg.transcript}`);
            setLiveInterim('');
          }
        } catch {
          // Ignore parse errors
        }
      };

      ws.onopen = () => {
        setLiveActive(true);
        const source = audioCtx.createMediaStreamSource(stream);
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(audioCtx.destination);
        processor.onaudioprocess = (ev) => {
          if (ws.readyState === WebSocket.OPEN) {
            const pcmB64 = floatTo16BitPcmBase64(ev.inputBuffer.getChannelData(0));
            ws.send(JSON.stringify({ audio: pcmB64 }));
          }
        };
      };

      ws.onerror = () => {
        setLiveError('Live transcription WebSocket connection failed.');
        stopLiveMic();
      };
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : 'Microphone access denied. Allow mic permission to use live transcription.'
      );
      stopLiveMic();
    }
  };

  const stopLiveMic = () => {
    setLiveActive(false);
    setLiveInterim('');
    try {
      liveWsRef.current?.close();
    } catch {
      // ignore
    }
    liveWsRef.current = null;
    try {
      liveAudioCtxRef.current?.close();
    } catch {
      // ignore
    }
    liveAudioCtxRef.current = null;
    liveStreamRef.current?.getTracks().forEach((t) => t.stop());
    liveStreamRef.current = null;
  };

  const handleAnalyzeDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) {
      setDocError('Upload a PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) file.');
      return;
    }
    setDocLoading(true);
    setDocError(null);
    setDocAnswer('');
    try {
      const formData = new FormData();
      formData.append('file', docFile);
      formData.append('question', docQuestion);
      const res = await fetch('/api/ai/analyze-doc', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setDocAnswer(data.answer || '');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleHighThinking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thinkingPrompt.trim()) return;
    setThinkingLoading(true);
    setThinkingError(null);
    setThinkingOutput('');
    setThinkingThoughts([]);
    try {
      const res = await fetch('/api/ai/high-thinking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: thinkingPrompt.trim(),
          contextBrief: thinkingContext.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setThinkingOutput(data.output || '');
      setThinkingThoughts(Array.isArray(data.thoughts) ? data.thoughts : []);
    } catch (err) {
      setThinkingError(err instanceof Error ? err.message : 'High-thinking synthesis failed.');
    } finally {
      setThinkingLoading(false);
    }
  };

  const handleSearchGrounding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchLoading(true);
    setSearchError(null);
    setSearchAnswer('');
    setSearchSources([]);
    try {
      const res = await fetch('/api/ai/search-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSearchAnswer(data.answer || '');
      setSearchSources(Array.isArray(data.sources) ? data.sources : []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search grounding failed.');
    } finally {
      setSearchLoading(false);
    }
  };

  const pollDeepResearch = async (id: string) => {
    try {
      const res = await fetch(`/api/ai/deep-research/${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setResearchStatus(data.status || 'in_progress');
      setResearchThoughts(Array.isArray(data.thoughts) ? data.thoughts : []);
      if (data.report) setResearchReport(data.report);
      if (Array.isArray(data.sources)) setResearchSources(data.sources);

      if (data.status === 'completed' || data.status === 'failed') {
        if (data.status === 'failed') {
          setResearchError(data.error || 'Deep research agent reported failure.');
        }
        return;
      }
      pollTimerRef.current = window.setTimeout(() => pollDeepResearch(id), 5000);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Failed polling deep research status.');
      setResearchStatus('failed');
    }
  };

  const handleStartDeepResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!researchTopic.trim()) return;
    if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
    setResearchError(null);
    setResearchReport('');
    setResearchThoughts([]);
    setResearchSources([]);
    setResearchStatus('starting');
    try {
      const res = await fetch('/api/ai/deep-research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: researchTopic.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setResearchId(data.interactionId);
      setResearchStatus(data.status || 'in_progress');
      pollTimerRef.current = window.setTimeout(() => pollDeepResearch(data.interactionId), 4000);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Could not launch Deep Research.');
      setResearchStatus('');
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-6 space-y-6">
      <div className="pb-5 border-b border-slate-800">
        <h1 className="text-2xl font-bold text-slate-100">Multimodal Production & Analysis Lab</h1>
        <p className="text-sm text-slate-400 mt-1">
          Extract exact parameters from Roblox videos and frames, transcribe voiceovers, inspect docs, remix scripts, build editable layered SVGs, and run deep web research.
        </p>
      </div>

      {/* Tool Selector Strip */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#13161D] border border-slate-800 overflow-x-auto">
        {[
          { id: 'media' as const, label: 'Video & Frame Extractor', icon: Film },
          { id: 'audio' as const, label: 'Audio & Live Transcribe', icon: Mic },
          { id: 'docs' as const, label: 'Docs & Briefs', icon: FileSearch },
          { id: 'thinking' as const, label: 'High-Thinking Combiner', icon: Brain },
          { id: 'svg' as const, label: 'Editable Layered SVG', icon: Layers },
          { id: 'research' as const, label: 'Deep Research & Web', icon: Globe },
        ].map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TOOL 1: Video & Image Parameter Extractor (gemini-4-neon) */}
      {tool === 'media' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAnalyzeMedia}
            className="lg:col-span-5 p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Video & Frame Parameter Extraction
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Powered by gemini-4-neon. Upload a downloaded Roblox Short (.mp4/.webm) or frame screenshot (.png/.jpg) to extract lighting shifts, voice notes, expressions, hair/limb motion, VFX, and script.
              </p>
            </div>

            <div>
              <label htmlFor="media-channel" className="block text-xs text-slate-400 mb-1">
                Assign to Separate Channel Folder Name
              </label>
              <input
                id="media-channel"
                type="text"
                value={mediaChannelName}
                onChange={(e) => setMediaChannelName(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="media-file" className="block text-xs text-slate-400 mb-1">
                Upload Roblox Video or Reference Frame
              </label>
              <label
                htmlFor="media-file"
                className="flex flex-col items-center justify-center gap-2 p-6 rounded-lg border border-dashed border-slate-700 bg-[#0B0D11] hover:border-amber-500/70 cursor-pointer transition-colors"
              >
                <Upload className="w-5 h-5 text-slate-400" />
                <span className="text-xs text-slate-300">
                  {mediaFile ? mediaFile.name : 'Choose MP4, WebM, MOV, PNG, or JPG'}
                </span>
                <input
                  id="media-file"
                  type="file"
                  accept="video/*,image/*"
                  onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div>
              <label htmlFor="media-notes" className="block text-xs text-slate-400 mb-1">
                Specific Extraction Focus (Optional)
              </label>
              <textarea
                id="media-notes"
                rows={3}
                value={mediaNotes}
                onChange={(e) => setMediaNotes(e.target.value)}
                placeholder="e.g. Focus on exact Kelvin lighting shift at 0:06, rain splash rate, and character hand recoil..."
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
            </div>

            {mediaError && (
              <div className="p-3 rounded bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
                {mediaError}
              </div>
            )}

            <button
              type="submit"
              disabled={mediaLoading}
              className="w-full py-2.5 px-4 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {mediaLoading ? 'Extracting Exact Parameters...' : 'Analyze Video / Image'}
            </button>
          </form>

          <div className="lg:col-span-7 p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Extracted Parameter Sheet</h3>
              {mediaResult && (
                <button
                  type="button"
                  onClick={handleSaveExtractedToVault}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Folder & Script to Vault
                </button>
              )}
            </div>

            {savedNotice && (
              <div className="p-3 rounded bg-emerald-950/50 border border-emerald-800 text-xs text-emerald-200">
                {savedNotice}
              </div>
            )}

            {mediaResult ? (
              <pre className="p-4 rounded bg-[#090B0F] border border-slate-800 text-xs font-mono text-slate-200 whitespace-pre-wrap overflow-x-auto max-h-[460px] overflow-y-auto leading-relaxed">
                {JSON.stringify(mediaResult, null, 2)}
              </pre>
            ) : (
              <div className="h-[340px] flex flex-col items-center justify-center text-center px-6 rounded-lg bg-[#0B0D11] border border-slate-800/70">
                <Film className="w-7 h-7 text-slate-600 mb-2" />
                <p className="text-sm font-medium text-slate-300">No Media Analyzed Yet</p>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  Upload any Roblox Short clip or screenshot to extract structured JSON values for lighting shifts, facial expressions, hair flow, VFX particle rates, and reusable scripts.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TOOL 2: Audio Transcription & Live Mic (gemini-3.5-transcribe & gemini-3.5-transcribe-live) */}
      {tool === 'audio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleTranscribeFile}
              className="p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-3"
            >
              <h2 className="text-base font-semibold text-slate-100">
                Pre-Recorded Voiceover Transcription
              </h2>
              <p className="text-xs text-slate-400">
                Uses gemini-3.5-transcribe to copy exact spoken scripts and bracketed voice effects from extracted video audio.
              </p>
              <input
                type="file"
                accept="audio/*"
                aria-label="Upload audio clip"
                onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200 file:cursor-pointer"
              />
              {audioError && (
                <div className="p-2.5 rounded bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
                  {audioError}
                </div>
              )}
              <button
                type="submit"
                disabled={audioLoading}
                className="w-full py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {audioLoading ? 'Transcribing Audio...' : 'Transcribe Uploaded Audio'}
              </button>
            </form>

            <div className="p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-3">
              <h2 className="text-base font-semibold text-slate-100">
                Live Microphone Script Capture
              </h2>
              <p className="text-xs text-slate-400">
                Streams 16kHz PCM microphone audio directly to gemini-3.5-transcribe-live over WebSocket for real-time voiceover drafting.
              </p>
              {liveError && (
                <div className="p-2.5 rounded bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
                  {liveError}
                </div>
              )}
              <button
                type="button"
                onClick={liveActive ? stopLiveMic : startLiveMic}
                className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded text-xs font-semibold cursor-pointer ${
                  liveActive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                {liveActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {liveActive ? 'Stop Live Microphone Stream' : 'Start Live Microphone Stream'}
              </button>
              {liveInterim && (
                <div className="text-xs font-mono text-sky-300 bg-[#0B0D11] p-2.5 rounded border border-slate-800">
                  Live interim: {liveInterim}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Captured Transcript & Voice Script</h3>
              <button
                type="button"
                disabled={!audioTranscript.trim()}
                onClick={() => {
                  onSaveExtractedScript({
                    id: `scr-audio-${Date.now()}`,
                    title: audioFile ? `Transcript: ${audioFile.name}` : 'Live Voiceover Script Draft',
                    channelFolderId: channels[0]?.id ?? 'ch-bloxcinema',
                    durationSec: 35,
                    hookType: 'Audio Transcribed Script',
                    viewsEstimate: 'Draft',
                    lightingPreset: 'golden_hour',
                    vfxType: 'none',
                    voiceProfileId: 'voice-deep-narrator',
                    tags: ['transcribed', 'voiceover'],
                    scriptText: audioTranscript.trim(),
                    beatBreakdown: ['Transcribed via Gemini 3.5 Transcribe'],
                  });
                  setSavedNotice('Transcript saved to Asset Vault Scripts.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save to Script Vault
              </button>
            </div>
            <textarea
              rows={14}
              value={audioTranscript}
              onChange={(e) => setAudioTranscript(e.target.value)}
              placeholder="Transcribed voiceover script and vocal effect cues will appear here..."
              className="w-full p-3.5 rounded bg-[#090B0F] border border-slate-800 text-xs font-mono text-slate-200 leading-relaxed"
            />
          </div>
        </div>
      )}

      {/* TOOL 3: Document & Production Brief Analyzer (gemini-4-hydrogen) */}
      {tool === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAnalyzeDoc}
            className="lg:col-span-5 p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Production Document & Script Analyzer
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Upload PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) storyboards, channel parameter spreadsheets, or script packs for gemini-4-hydrogen analysis.
              </p>
            </div>
            <input
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.txt,.md"
              aria-label="Upload document file"
              onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200 file:cursor-pointer"
            />
            <div>
              <label htmlFor="doc-q" className="block text-xs text-slate-400 mb-1">
                Analysis Prompt / Extraction Question
              </label>
              <textarea
                id="doc-q"
                rows={4}
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
            </div>
            {docError && (
              <div className="p-3 rounded bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
                {docError}
              </div>
            )}
            <button
              type="submit"
              disabled={docLoading}
              className="w-full py-2.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {docLoading ? 'Analyzing Document...' : 'Analyze Document (Gemini 4 Hydrogen)'}
            </button>
          </form>

          <div className="lg:col-span-7 p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">Grounded Document Findings</h3>
            {docAnswer ? (
              <div className="p-4 rounded bg-[#090B0F] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[440px] overflow-y-auto">
                {docAnswer}
              </div>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-xs text-slate-500 rounded bg-[#0B0D11] border border-slate-800/70">
                Upload a script packet or production spreadsheet to extract structured insights.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TOOL 4: High-Thinking Script Combiner (gemini-4-carbon, thinking_level: high) */}
      {tool === 'thinking' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleHighThinking}
            className="lg:col-span-5 p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                High-Thinking Script Combiner & Director
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Uses gemini-4-carbon with ThinkingLevel.HIGH to merge multiple saved scripts, upgrade weak visual beats into cinematic lighting/VFX sequences, and output Roblox Studio Luau choreography.
              </p>
            </div>
            <div>
              <label htmlFor="think-ctx" className="block text-xs text-slate-400 mb-1">
                Source Scripts & Channel Context
              </label>
              <textarea
                id="think-ctx"
                rows={7}
                value={thinkingContext}
                onChange={(e) => setThinkingContext(e.target.value)}
                placeholder="Select scripts in Asset Vault -> 'Combine Selected' or paste reference scripts here..."
                className="w-full p-3 rounded bg-[#0B0D11] border border-slate-700 text-xs font-mono text-slate-200"
              />
            </div>
            <div>
              <label htmlFor="think-prompt" className="block text-xs text-slate-400 mb-1">
                Creative / Technical Direction
              </label>
              <textarea
                id="think-prompt"
                rows={4}
                value={thinkingPrompt}
                onChange={(e) => setThinkingPrompt(e.target.value)}
                className="w-full p-3 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
            </div>
            {thinkingError && (
              <div className="p-3 rounded bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
                {thinkingError}
              </div>
            )}
            <button
              type="submit"
              disabled={thinkingLoading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Brain className="w-4 h-4" />
              {thinkingLoading ? 'Synthesizing (High Thinking)...' : 'Synthesize Script & Luau Plan'}
            </button>
          </form>

          <div className="lg:col-span-7 p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Combined Production Script</h3>
              {thinkingOutput && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveExtractedScript({
                      id: `scr-synth-${Date.now()}`,
                      title: `Combined Viral Script (${new Date().toLocaleDateString()})`,
                      channelFolderId: channels[0]?.id ?? 'ch-bloxcinema',
                      durationSec: 45,
                      hookType: 'Gemini 4 Carbon High-Thinking Synthesis',
                      viewsEstimate: 'Target Viral Draft',
                      lightingPreset: 'crimson_climax',
                      vfxType: 'fire_embers',
                      voiceProfileId: 'voice-deep-narrator',
                      tags: ['combined', 'high-thinking'],
                      scriptText: thinkingOutput,
                      beatBreakdown: ['Synthesized from multiple saved scripts'],
                    });
                    setSavedNotice('Combined script saved to Asset Vault.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save to Script Vault
                </button>
              )}
            </div>

            {thinkingThoughts.length > 0 && (
              <details className="p-3 rounded bg-[#0B0D11] border border-slate-800 text-xs">
                <summary className="cursor-pointer font-medium text-sky-300">
                  Reasoning Trace ({thinkingThoughts.length} steps)
                </summary>
                <div className="mt-2 space-y-2 text-slate-400 whitespace-pre-wrap">
                  {thinkingThoughts.map((th, i) => (
                    <p key={i}>{th}</p>
                  ))}
                </div>
              </details>
            )}

            {thinkingOutput ? (
              <div className="p-4 rounded bg-[#090B0F] border border-slate-800 text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[460px] overflow-y-auto">
                {thinkingOutput}
              </div>
            ) : (
              <div className="h-[340px] flex items-center justify-center text-xs text-slate-500 rounded bg-[#0B0D11] border border-slate-800/70">
                Run High Thinking synthesis to combine multiple saved scripts into a new cinematic production plan.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TOOL 5: Editable Layered SVG Studio (Nano Banana 3) */}
      {tool === 'svg' && <LayeredSvgEditor />}

      {/* TOOL 6: Autonomous Deep Research & Google Search Grounding */}
      {tool === 'research' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Google Search Grounding (gemini-4-hydrogen + google_search) */}
          <div className="p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Live Web Search Grounding
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Powered by gemini-4-hydrogen with Google Search to pull current Roblox Studio PBR lighting specs, Blender rig plugins, and viral animation trends with citations.
              </p>
            </div>
            <form onSubmit={handleSearchGrounding} className="space-y-2.5">
              <textarea
                rows={3}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Google Search grounded query"
                className="w-full p-3 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
              <button
                type="submit"
                disabled={searchLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5" />
                {searchLoading ? 'Searching Live Web...' : 'Run Grounded Search'}
              </button>
            </form>

            {searchError && (
              <div className="p-3 rounded bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
                {searchError}
              </div>
            )}

            {searchAnswer && (
              <div className="space-y-3">
                <div className="p-3.5 rounded bg-[#090B0F] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                  {searchAnswer}
                </div>
                {searchSources.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-400">Grounded Web Sources</div>
                    <div className="flex flex-col gap-1">
                      {searchSources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.title || src.url}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Autonomous Deep Research Agent (deep-research-preview-04-2026) */}
          <div className="p-5 rounded-lg bg-[#13161D] border border-slate-800 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Autonomous Deep Research Agent
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Runs deep-research-preview-04-2026 in the background to compile exhaustive multi-channel benchmarks, Roblox Studio vs Blender lighting pipelines, and cited findings.
              </p>
            </div>
            <form onSubmit={handleStartDeepResearch} className="space-y-2.5">
              <textarea
                rows={3}
                value={researchTopic}
                onChange={(e) => setResearchTopic(e.target.value)}
                aria-label="Deep research topic"
                className="w-full p-3 rounded bg-[#0B0D11] border border-slate-700 text-xs text-slate-100"
              />
              <button
                type="submit"
                disabled={researchStatus === 'starting' || researchStatus === 'in_progress'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {researchStatus === 'in_progress' || researchStatus === 'starting'
                  ? `Researching (${researchStatus})...`
                  : 'Launch Autonomous Deep Research'}
              </button>
            </form>

            {researchError && (
              <div className="p-3 rounded bg-rose-950/50 border border-rose-800 text-xs text-rose-200">
                {researchError}
              </div>
            )}

            {researchId && (
              <div className="text-[11px] font-mono text-slate-400">
                Session: {researchId} · Status: {researchStatus}
              </div>
            )}

            {researchThoughts.length > 0 && (
              <div className="p-3 rounded bg-[#0B0D11] border border-slate-800 space-y-1.5 max-h-40 overflow-y-auto">
                <div className="text-[11px] font-medium text-sky-300">Live Agent Research Steps</div>
                {researchThoughts.map((th, idx) => (
                  <p key={idx} className="text-xs text-slate-400">
                    {th}
                  </p>
                ))}
              </div>
            )}

            {researchReport && (
              <div className="space-y-3">
                <div className="p-3.5 rounded bg-[#090B0F] border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                  {researchReport}
                </div>
                {researchSources.length > 0 && (
                  <div className="flex flex-col gap-1">
                    {researchSources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title || src.url}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
