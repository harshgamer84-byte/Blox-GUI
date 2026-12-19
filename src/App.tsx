import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Clapperboard,
  Download,
  FolderKanban,
  FolderOpen,
  HardDrive,
  Save,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  BlenderLibraryAsset,
  ChannelFolderProfile,
  CustomPosePreset,
  RobloxCharacterAsset,
  SceneHistoryState,
  SceneObject,
  StageState,
  StoryScriptAsset,
  TimelineProject,
} from './types/studio';
import {
  INITIAL_CHANNELS,
  INITIAL_CHARACTERS,
  INITIAL_PROPS,
  INITIAL_SCRIPTS,
  INITIAL_VFX_RECIPES,
  INITIAL_VOICE_EFFECTS,
} from './data/studioLibrary';
import { generateRobloxStudioLuau } from './utils/studioLogic';
import {
  addSceneObject,
  applyStagePatchToScene,
  commitSnapshotToHistory,
  createHistory,
  createInitialStageState,
  duplicateSceneObject,
  parseProjectFile,
  pushHistory,
  redoHistory,
  removeSceneObject,
  serializeProjectFile,
  undoHistory,
  updateSceneObject,
} from './utils/sceneEditorLogic';
import { createCloudGlbSceneObject } from './utils/blenderLibraryLogic';
import { normalizeTimelineProject } from './utils/timelineEngine';
import {
  clearCachedDriveAccessToken,
  getCachedDriveAccessToken,
  initDriveAuthListener,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from './utils/googleDriveAuth';
import { RobloxStage3D } from './components/RobloxStage3D';
import { ChannelFoldersView } from './components/ChannelFoldersView';
import { AssetVaultView } from './components/AssetVaultView';
import { AiLabView, type LabToolId } from './components/AiLabView';
import { DriveSyncView, GoogleSignInButton } from './components/DriveSyncView';

type StudioTab = 'stage' | 'channels' | 'vault' | 'lab' | 'drive';

const STORAGE_KEYS = {
  channels: 'bloxforge_channels_v1',
  characters: 'bloxforge_characters_v2',
  scripts: 'bloxforge_scripts_v1',
  stage: 'bloxforge_stage_scene_v3',
  customPoses: 'bloxforge_custom_poses_v1',
  timeline: 'bloxforge_timeline_v1',
};

const STARTER_CUSTOM_POSES: CustomPosePreset[] = [
  {
    id: 'pose-starter-lantern-hold',
    name: 'Hold Lantern High',
    expression: 'determined',
    lookX: 0.2,
    lookY: 0.1,
    mouthOpen: 0,
    bones: {
      headPitch: -0.08,
      waistPitch: 0.1,
      rightShoulderPitch: -1.15,
      rightElbowBend: 1.05,
      leftShoulderPitch: 0.22,
      leftElbowBend: 0.45,
    },
  },
  {
    id: 'pose-starter-kneel-aim',
    name: 'Tactical Crouch',
    expression: 'determined',
    lookX: 0,
    lookY: -0.1,
    mouthOpen: 0,
    bones: {
      waistPitch: 0.28,
      rightShoulderPitch: -1.25,
      rightElbowBend: 1.35,
      leftShoulderPitch: -0.95,
      leftElbowBend: 1.1,
      leftHipPitch: -0.65,
      leftKneeBend: 1.05,
      rightHipPitch: 0.35,
      rightKneeBend: 0.85,
    },
  },
];

function loadStoredArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function loadStoredStage(characters: RobloxCharacterAsset[]): StageState {
  const fallback = createInitialStageState(characters);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.stage);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StageState>;
    if (!parsed || !Array.isArray(parsed.sceneObjects) || parsed.sceneObjects.length === 0) {
      return fallback;
    }
    return {
      ...fallback,
      ...parsed,
      sceneObjects: parsed.sceneObjects,
    };
  } catch {
    return fallback;
  }
}

export default function App() {
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [enteredWorkspace, setEnteredWorkspace] = useState<boolean>(autostart);
  const [activeTab, setActiveTab] = useState<StudioTab>('stage');

  // Firebase Auth + strictly in-memory Google Drive access token
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(
    getCachedDriveAccessToken()
  );
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Persistent local studio library (never stores OAuth tokens)
  const [channels, setChannels] = useState<ChannelFolderProfile[]>(() =>
    loadStoredArray(STORAGE_KEYS.channels, INITIAL_CHANNELS)
  );
  const [characters, setCharacters] = useState<RobloxCharacterAsset[]>(() =>
    loadStoredArray(STORAGE_KEYS.characters, INITIAL_CHARACTERS)
  );
  const [scripts, setScripts] = useState<StoryScriptAsset[]>(() =>
    loadStoredArray(STORAGE_KEYS.scripts, INITIAL_SCRIPTS)
  );
  const [customPoses, setCustomPoses] = useState<CustomPosePreset[]>(() =>
    loadStoredArray(STORAGE_KEYS.customPoses, STARTER_CUSTOM_POSES)
  );

  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    () => channels[0]?.id ?? INITIAL_CHANNELS[0].id
  );
  const [combinerBrief, setCombinerBrief] = useState<string>('');
  const [labInitialTool, setLabInitialTool] = useState<LabToolId>('media');
  const [toast, setToast] = useState<string | null>(null);

  const projectInputRef = useRef<HTMLInputElement | null>(null);

  // 30-step Undo/Redo History wrapping multi-object StageState
  const [sceneHistory, setSceneHistory] = useState<SceneHistoryState>(() =>
    createHistory(loadStoredStage(loadStoredArray(STORAGE_KEYS.characters, INITIAL_CHARACTERS)))
  );

  const [timeline, setTimeline] = useState<TimelineProject>(() => {
    const initialObjs = sceneHistory.present.sceneObjects;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.timeline);
      if (!raw) return normalizeTimelineProject(undefined, initialObjs);
      return normalizeTimelineProject(JSON.parse(raw) as Partial<TimelineProject>, initialObjs);
    } catch {
      return normalizeTimelineProject(undefined, initialObjs);
    }
  });

  const stageState = sceneHistory.present;
  const canUndo = sceneHistory.past.length > 0;
  const canRedo = sceneHistory.future.length > 0;

  useEffect(() => {
    const unsub = initDriveAuthListener((user) => {
      setDriveUser(user);
      if (!user) {
        setDriveAccessToken(null);
      }
      setIsCheckingAuth(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.channels, JSON.stringify(channels));
    } catch {
      // Ignore storage quota issues
    }
  }, [channels]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.characters, JSON.stringify(characters));
    } catch {
      // Ignore storage quota issues
    }
  }, [characters]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.scripts, JSON.stringify(scripts));
    } catch {
      // Ignore storage quota issues
    }
  }, [scripts]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.stage, JSON.stringify(stageState));
    } catch {
      // Ignore storage quota issues
    }
  }, [stageState]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.customPoses, JSON.stringify(customPoses));
    } catch {
      // Ignore storage quota issues
    }
  }, [customPoses]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.timeline, JSON.stringify(timeline));
    } catch {
      // Ignore storage quota issues
    }
  }, [timeline]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  const commitStageUpdate = (
    updater: (prev: StageState) => StageState,
    recordHistory = true
  ) => {
    setSceneHistory((prev) => {
      const next = updater(prev.present);
      if (next === prev.present) return prev;
      return recordHistory
        ? pushHistory(prev, next)
        : { ...prev, present: next };
    });
  };

  const handleUpdateStage = (
    patch: Partial<StageState>,
    options?: { recordHistory?: boolean }
  ) => {
    const record = options?.recordHistory ?? true;
    commitStageUpdate(
      (prev) => applyStagePatchToScene(prev, patch, characters),
      record
    );
  };

  const handleAddSceneObject = (obj: SceneObject) => {
    commitStageUpdate((prev) => addSceneObject(prev, obj), true);
  };

  const handleSpawnBlenderAssetFromVault = (asset: BlenderLibraryAsset) => {
    commitStageUpdate((prev) => {
      const newObj = createCloudGlbSceneObject(asset, prev.sceneObjects);
      return addSceneObject(prev, newObj);
    }, true);
    setActiveTab('stage');
    showToast(`Spawned "${asset.name}" in 3D Stage.`);
  };

  const handleUpdateSceneObject = (
    id: string,
    patch: Partial<SceneObject>,
    options?: { recordHistory?: boolean; replaceBones?: boolean }
  ) => {
    commitStageUpdate(
      (prev) => updateSceneObject(prev, id, patch, { replaceBones: options?.replaceBones }),
      options?.recordHistory ?? true
    );
  };

  const handleCommitHistorySnapshot = (preDragSnapshot: StageState) => {
    setSceneHistory((prev) => commitSnapshotToHistory(prev, preDragSnapshot));
  };

  const handleSaveCustomPose = (preset: CustomPosePreset) => {
    setCustomPoses((prev) => [preset, ...prev.filter((p) => p.name !== preset.name)]);
    showToast(`Saved custom pose "${preset.name}".`);
  };

  const handleDeleteCustomPose = (poseId: string) => {
    setCustomPoses((prev) => prev.filter((p) => p.id !== poseId));
  };

  const handleDuplicateSceneObject = (id: string) => {
    const newId = `obj-dup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    commitStageUpdate((prev) => duplicateSceneObject(prev, id, newId), true);
    showToast('Duplicated object on 3D Stage.');
  };

  const handleDeleteSceneObject = (id: string) => {
    const target = stageState.sceneObjects.find((o) => o.id === id);
    if (!target) return;
    if (target.locked) {
      showToast(`Unlock "${target.name}" in Explorer before deleting.`);
      return;
    }
    commitStageUpdate((prev) => removeSceneObject(prev, id), true);
    showToast(`Removed "${target.name}" from scene.`);
  };

  const handleUndo = () => {
    if (!canUndo) return;
    setSceneHistory((prev) => undoHistory(prev));
    showToast('Undid last scene edit.');
  };

  const handleRedo = () => {
    if (!canRedo) return;
    setSceneHistory((prev) => redoHistory(prev));
    showToast('Redid scene edit.');
  };

  const handleSaveProject = () => {
    const json = serializeProjectFile(stageState, selectedChannelId, timeline);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bloxforge-project-${new Date().toISOString().slice(0, 10)}.bloxforge.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Saved project (${stageState.sceneObjects.length} objects + timeline) as .bloxforge.json.`);
  };

  const handleLoadProjectFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseProjectFile(text);
      if (!parsed.ok) {
        showToast(`Load failed: ${parsed.error}`);
        return;
      }
      setSceneHistory((prev) => pushHistory(prev, parsed.project.stageState));
      if (parsed.project.timeline) {
        setTimeline(
          normalizeTimelineProject(
            parsed.project.timeline,
            parsed.project.stageState.sceneObjects
          )
        );
      }
      if (parsed.project.selectedChannelId) {
        setSelectedChannelId(parsed.project.selectedChannelId);
      }
      setActiveTab('stage');
      showToast(
        `Loaded "${file.name}" (${parsed.project.stageState.sceneObjects.length} scene objects).`
      );
    } catch {
      showToast('Unable to read the selected project file.');
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthNotice(null);
    try {
      const { user, accessToken } = await signInWithGoogleDrive();
      setDriveUser(user);
      setDriveAccessToken(accessToken);
      setEnteredWorkspace(true);
      showToast(`Connected Google Drive as ${user.email || user.displayName || 'Google user'}`);
    } catch (err) {
      setAuthNotice(
        err instanceof Error ? err.message : 'Unable to connect Google Drive.'
      );
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleDrive();
    setDriveUser(null);
    setDriveAccessToken(null);
    showToast('Signed out of Google Drive.');
  };

  const handleDriveSessionExpired = (message: string) => {
    clearCachedDriveAccessToken();
    setDriveAccessToken(null);
    setAuthNotice(message);
  };

  const activeChannel =
    channels.find((c) => c.id === selectedChannelId) ?? channels[0];

  const handleExportActiveLua = () => {
    if (!activeChannel) return;
    const luau = generateRobloxStudioLuau(activeChannel);
    const blob = new Blob([luau], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeChannel.folderName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_rig.lua`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported Roblox Studio Luau rig for ${activeChannel.folderName}.`);
  };

  const handleAddChannel = (channel: ChannelFolderProfile) => {
    setChannels((prev) => [channel, ...prev]);
    setSelectedChannelId(channel.id);
    showToast(`Created separate channel folder "${channel.folderName}".`);
  };

  const handleAddCharacter = (char: RobloxCharacterAsset) => {
    setCharacters((prev) => [char, ...prev]);
    showToast(`Added 3D character "${char.name}" to Asset Vault.`);
  };

  const handleUpdateCharacter = (updated: RobloxCharacterAsset) => {
    setCharacters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    showToast(`Updated "${updated.name}" appearance.`);
  };

  const handleUpdateScript = (updated: StoryScriptAsset) => {
    setScripts((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    showToast(`Saved edits to "${updated.title}".`);
  };

  const handleAddScript = (created: StoryScriptAsset) => {
    setScripts((prev) => [created, ...prev]);
    showToast(`Added script "${created.title}" to reusable archive.`);
  };

  // Initial Google Drive Connect / Studio Entry Gate (bypassed via ?autostart=1)
  if (!enteredWorkspace && !(driveUser && driveAccessToken)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B0D12] px-6 py-10 text-[#F3F4F6]">
        <div className="w-full max-w-2xl rounded-2xl border border-[#252B37] bg-[#141821] p-8 sm:p-10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F59E0B] text-[#0B0D12]">
              <Clapperboard className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-[#F3F4F6]">
              BloxForge Studio
            </span>
          </div>

          <h1 className="mt-6 text-3xl font-semibold tracking-tight text-[#F3F4F6] sm:text-4xl">
            Cinematic Roblox 3D animation vault &amp; viral channel workbench
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#9AA3B5]">
            Keep every viral channel&apos;s exact lighting shifts, voice DSP chains, facial
            expression triggers, hair physics, VFX recipes, and reusable scripts in separate folders
            — paired with a multi-actor Roblox Studio 3D Scene Editor and Luau export.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 border-y border-[#252B37] py-5 sm:grid-cols-3">
            <div>
              <div className="text-xs font-semibold text-[#F3F4F6]">Isolated Channel Vaults</div>
              <p className="mt-1 text-xs text-[#9AA3B5]">
                Separate folders for each viral style with exact Kelvin, exposure, FOV, and VFX
                parameters.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#F3F4F6]">3D Roblox Scene Editor</div>
              <p className="mt-1 text-xs text-[#9AA3B5]">
                Multi-character staging, transform gizmos, modular props, .GLB import, and Luau
                export.
              </p>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#F3F4F6]">Google Drive Sync</div>
              <p className="mt-1 text-xs text-[#9AA3B5]">
                Export centralized 3D asset folders and scripts directly to your Google Drive.
              </p>
            </div>
          </div>

          {authNotice && (
            <div className="mt-5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              {authNotice}
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-4">
            <GoogleSignInButton
              onClick={() => void handleGoogleSignIn()}
              disabled={isCheckingAuth}
            />
            <button
              type="button"
              onClick={() => setEnteredWorkspace(true)}
              className="rounded-lg border border-[#252B37] bg-[#1B212E] px-4 py-2.5 text-xs font-medium text-[#F3F4F6] hover:border-[#3A4356] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Local Studio
            </button>
          </div>
          <p className="mt-3 text-[11px] text-[#6B7280]">
            Connect Google Drive now for cloud asset exports, or open the local studio immediately
            and connect Drive anytime from the Drive Sync tab.
          </p>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: StudioTab; label: string; icon: React.ReactNode }> = [
    { id: 'stage', label: '3D Stage', icon: <Clapperboard className="h-3.5 w-3.5" /> },
    { id: 'channels', label: 'Channels', icon: <FolderKanban className="h-3.5 w-3.5" /> },
    { id: 'vault', label: 'Asset Vault', icon: <Box className="h-3.5 w-3.5" /> },
    { id: 'lab', label: 'AI Lab', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'drive', label: 'Drive Sync', icon: <HardDrive className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0B0D12] text-[#F3F4F6]">
      {/* Hidden Project JSON File Input */}
      <input
        ref={projectInputRef}
        type="file"
        accept=".json,.bloxforge.json"
        className="hidden"
        aria-label="Load BloxForge project JSON"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void handleLoadProjectFile(f);
            e.target.value = '';
          }
        }}
      />

      {/* Top Bar: strictly 1 row, 3 zones (Brand | Nav | Project & Export Actions) */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#252B37] bg-[#0E1117] px-4 sm:gap-6 sm:px-5">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#F59E0B] text-[#0B0D12]">
            <Clapperboard className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-[#F3F4F6]">
            BloxForge Studio
          </span>
        </div>

        {/* Zone 2: Primary Navigation (Desktop) */}
        <nav
          aria-label="Studio sections"
          className="hidden md:flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1F2634] text-[#F59E0B]'
                    : 'text-[#9AA3B5] hover:bg-[#161B26] hover:text-[#F3F4F6]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Save/Load Project (.json) + Primary Export Luau */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSaveProject}
            title="Save .bloxforge.json project"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252B37] bg-[#141821] px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] hover:border-[#3A4356] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Save</span>
          </button>
          <button
            type="button"
            onClick={() => projectInputRef.current?.click()}
            title="Load .bloxforge.json project"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252B37] bg-[#141821] px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] hover:border-[#3A4356] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Load</span>
          </button>
          <button
            type="button"
            onClick={handleExportActiveLua}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#F59E0B] px-3 py-1.5 text-xs font-semibold text-[#0B0D12] hover:bg-[#FBBF24] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export Luau</span>
            <span className="sm:hidden">Luau</span>
          </button>
        </div>
      </header>

      {/* Mobile & Compact Tablet Navigation Strip (<768px) */}
      <nav
        aria-label="Mobile studio sections"
        className="flex md:hidden shrink-0 items-center justify-between gap-1 border-b border-[#252B37] bg-[#0E1117] px-2 py-1.5"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1.5 py-1 text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#1F2634] text-[#F59E0B]'
                  : 'text-[#9AA3B5] hover:text-[#F3F4F6]'
              }`}
            >
              {item.icon}
              <span>{item.label.replace(' Asset', '').replace(' Sync', '')}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content Area */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {activeTab === 'stage' && (
          <RobloxStage3D
            characters={characters}
            stageState={stageState}
            timeline={timeline}
            customPoses={customPoses}
            canUndo={canUndo}
            canRedo={canRedo}
            onUpdateStage={handleUpdateStage}
            onUpdateTimeline={setTimeline}
            onAddSceneObject={handleAddSceneObject}
            onUpdateSceneObject={handleUpdateSceneObject}
            onCommitHistorySnapshot={handleCommitHistorySnapshot}
            onSaveCustomPose={handleSaveCustomPose}
            onDeleteCustomPose={handleDeleteCustomPose}
            onDuplicateSceneObject={handleDuplicateSceneObject}
            onDeleteSceneObject={handleDeleteSceneObject}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onExportLua={handleExportActiveLua}
            onNotify={showToast}
          />
        )}

        {activeTab === 'channels' && (
          <ChannelFoldersView
            channels={channels}
            selectedChannelId={selectedChannelId}
            vfxRecipes={INITIAL_VFX_RECIPES}
            voiceEffects={INITIAL_VOICE_EFFECTS}
            onSelectChannel={setSelectedChannelId}
            onAddChannel={handleAddChannel}
            onApplyChannelToStage={(patch) => {
              handleUpdateStage(patch);
              setActiveTab('stage');
              showToast('Applied channel lighting & VFX parameters to 3D Stage.');
            }}
            onExportFolderToDrive={(ch) => {
              setSelectedChannelId(ch.id);
              setActiveTab('drive');
            }}
          />
        )}

        {activeTab === 'vault' && (
          <AssetVaultView
            characters={characters}
            propsList={INITIAL_PROPS}
            vfxRecipes={INITIAL_VFX_RECIPES}
            voiceEffects={INITIAL_VOICE_EFFECTS}
            scripts={scripts}
            channels={channels}
            onAddCharacter={handleAddCharacter}
            onUpdateCharacter={handleUpdateCharacter}
            onUpdateScript={handleUpdateScript}
            onAddScript={handleAddScript}
            onPreviewInStage={(patch) => {
              handleUpdateStage(patch);
              setActiveTab('stage');
            }}
            onSpawnBlenderAsset={handleSpawnBlenderAssetFromVault}
            onNotify={showToast}
            onSendScriptsToCombiner={(brief) => {
              setCombinerBrief(brief);
              setLabInitialTool('thinking');
              setActiveTab('lab');
            }}
          />
        )}

        {activeTab === 'lab' && (
          <AiLabView
            channels={channels}
            initialCombinerBrief={combinerBrief}
            initialSubTool={labInitialTool}
            onSaveExtractedScript={handleAddScript}
            onSaveExtractedChannel={handleAddChannel}
          />
        )}

        {activeTab === 'drive' && (
          <DriveSyncView
            user={driveUser}
            accessToken={driveAccessToken}
            isCheckingAuth={isCheckingAuth}
            authNotice={authNotice}
            onSignIn={handleGoogleSignIn}
            onSignOut={handleGoogleSignOut}
            onSessionExpired={handleDriveSessionExpired}
            channels={channels}
            selectedChannelId={selectedChannelId}
            characters={characters}
            propsList={INITIAL_PROPS}
            vfxRecipes={INITIAL_VFX_RECIPES}
            voiceEffects={INITIAL_VOICE_EFFECTS}
            scripts={scripts}
          />
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-[#252B37] bg-[#141821] px-4 py-2.5 text-xs font-medium text-[#F3F4F6] shadow-xl">
            <CheckCircle2 className="h-4 w-4 text-[#F59E0B]" />
            <span>{toast}</span>
          </div>
        )}
      </main>
    </div>
  );
}
