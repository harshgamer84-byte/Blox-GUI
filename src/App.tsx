import React, { useEffect, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Clapperboard,
  Download,
  FolderKanban,
  HardDrive,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ChannelFolderProfile,
  RobloxCharacterAsset,
  StageState,
  StoryScriptAsset,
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
  characters: 'bloxforge_characters_v1',
  scripts: 'bloxforge_scripts_v1',
};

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

  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    () => channels[0]?.id ?? INITIAL_CHANNELS[0].id
  );
  const [combinerBrief, setCombinerBrief] = useState<string>('');
  const [labInitialTool, setLabInitialTool] = useState<LabToolId>('media');
  const [toast, setToast] = useState<string | null>(null);

  const [stageState, setStageState] = useState<StageState>({
    characterId: INITIAL_CHARACTERS[0].id,
    dioramaId: 'wet_alley',
    lightingPreset: 'storm_betrayal',
    expression: 'shocked',
    pose: 'dramatic_turn',
    vfx: 'rain_storm',
    hairWind: 0.78,
    fov: 42,
    cameraPreset: 'hero',
    explodedView: 0,
    playing: true,
  });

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

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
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

  const handleUpdateStage = (patch: Partial<StageState>) => {
    setStageState((prev) => ({ ...prev, ...patch }));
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
            — paired with a live Three.js PBR Roblox stage and Roblox Studio Luau export.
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
              <div className="text-xs font-semibold text-[#F3F4F6]">3D Roblox PBR Stage</div>
              <p className="mt-1 text-xs text-[#9AA3B5]">
                Articulated multi-part rigs, realistic dioramas, live particle VFX, and Luau export.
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
              className="rounded-lg border border-[#252B37] bg-[#1B212E] px-4 py-2.5 text-xs font-medium text-[#F3F4F6] hover:border-[#3A4356] whitespace-nowrap shrink-0"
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
      {/* Top Bar: strictly 1 row, 3 zones (Brand | Nav | 1 Primary CTA), solid obsidian surface */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#252B37] bg-[#0E1117] px-4 sm:gap-8 sm:px-6">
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
          className="hidden sm:flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleExportActiveLua}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#F59E0B] px-3.5 py-1.5 text-xs font-semibold text-[#0B0D12] hover:bg-[#FBBF24] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export Luau</span>
            <span className="sm:hidden">Luau</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Strip (<640px) */}
      <nav
        aria-label="Mobile studio sections"
        className="flex sm:hidden shrink-0 items-center justify-between gap-1 border-b border-[#252B37] bg-[#0E1117] px-2 py-1.5"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1.5 py-1 text-[10px] font-medium transition-colors whitespace-nowrap ${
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
            onUpdateStage={handleUpdateStage}
            onExportLua={handleExportActiveLua}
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
            onUpdateScript={handleUpdateScript}
            onAddScript={handleAddScript}
            onPreviewInStage={(patch) => {
              handleUpdateStage(patch);
              setActiveTab('stage');
            }}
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
