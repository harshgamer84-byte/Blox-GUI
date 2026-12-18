import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  FileCode2,
  Folder,
  FolderPlus,
  HardDrive,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ChannelFolderProfile,
  CinematicPropAsset,
  RobloxCharacterAsset,
  StoryScriptAsset,
  VfxRecipeSpec,
  VoiceEffectSpec,
} from '../types/studio';
import { generateRobloxStudioLuau } from '../utils/studioLogic';
import {
  createDriveFolder,
  deleteDriveFile,
  DriveApiError,
  listDriveFiles,
  uploadTextFileToDrive,
  type DriveFileItem,
} from '../utils/googleDriveAuth';

interface DriveSyncViewProps {
  user: User | null;
  accessToken: string | null;
  isCheckingAuth: boolean;
  authNotice: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSessionExpired: (message: string) => void;
  channels: ChannelFolderProfile[];
  selectedChannelId: string;
  characters: RobloxCharacterAsset[];
  propsList: CinematicPropAsset[];
  vfxRecipes: VfxRecipeSpec[];
  voiceEffects: VoiceEffectSpec[];
  scripts: StoryScriptAsset[];
}

interface PendingDriveAction {
  title: string;
  summary: string;
  itemsAffected: string[];
  destructive?: boolean;
  execute: () => Promise<void>;
}

export const GoogleSignInButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}> = ({ onClick, disabled, label = 'Sign in with Google' }) => (
  <button
    type="button"
    className="gsi-material-button"
    onClick={onClick}
    disabled={disabled}
  >
    <div className="gsi-material-button-state" />
    <div className="gsi-material-button-content-wrapper">
      <div className="gsi-material-button-icon">
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          style={{ display: 'block' }}
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
          <path fill="none" d="M0 0h48v48H0z" />
        </svg>
      </div>
      <span className="gsi-material-button-contents">{label}</span>
    </div>
  </button>
);

function formatFileSize(bytesStr?: string): string {
  if (!bytesStr) return 'Folder';
  const n = Number(bytesStr);
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export const DriveSyncView: React.FC<DriveSyncViewProps> = ({
  user,
  accessToken,
  isCheckingAuth,
  authNotice,
  onSignIn,
  onSignOut,
  onSessionExpired,
  channels,
  selectedChannelId,
  characters,
  propsList,
  vfxRecipes,
  voiceEffects,
  scripts,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [executingAction, setExecutingAction] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingDriveAction | null>(null);
  const [exportChannelId, setExportChannelId] = useState(selectedChannelId);

  useEffect(() => {
    setExportChannelId(selectedChannelId);
  }, [selectedChannelId]);

  const activeExportChannel =
    channels.find((c) => c.id === exportChannelId) ?? channels[0];

  const loadFiles = useCallback(
    async (query?: string) => {
      if (!accessToken) return;
      setLoadingFiles(true);
      setErrorMessage(null);
      try {
        const list = await listDriveFiles(accessToken, query);
        setFiles(list);
      } catch (err) {
        if (err instanceof DriveApiError && (err.status === 401 || err.status === 403)) {
          onSessionExpired(err.message);
          return;
        }
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load Google Drive files.'
        );
      } finally {
        setLoadingFiles(false);
      }
    },
    [accessToken, onSessionExpired]
  );

  useEffect(() => {
    if (user && accessToken) {
      void loadFiles();
    } else {
      setFiles([]);
    }
  }, [user, accessToken, loadFiles]);

  const runConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setExecutingAction(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await pendingConfirm.execute();
      setPendingConfirm(null);
      await loadFiles(searchTerm);
    } catch (err) {
      setPendingConfirm(null);
      if (err instanceof DriveApiError && (err.status === 401 || err.status === 403)) {
        onSessionExpired(err.message);
        return;
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Google Drive action failed.'
      );
    } finally {
      setExecutingAction(false);
    }
  };

  const requestExportSelectedChannel = () => {
    if (!accessToken || !activeExportChannel) return;
    const safeSlug = activeExportChannel.folderName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const driveFolderName = `BloxForge_${activeExportChannel.folderName}`;

    setPendingConfirm({
      title: 'Export Channel Folder to Google Drive',
      summary: `This will create a dedicated Google Drive folder for "${activeExportChannel.folderName}" and upload its exact cinematic parameter sheet and Roblox Studio Luau setup script.`,
      itemsAffected: [
        `Create folder: ${driveFolderName}/`,
        `Upload file: ${safeSlug}_parameters.json`,
        `Upload file: ${safeSlug}_lighting_rig.lua`,
      ],
      execute: async () => {
        const folder = await createDriveFolder(accessToken, driveFolderName);
        const luau = generateRobloxStudioLuau(activeExportChannel);
        await uploadTextFileToDrive(
          accessToken,
          `${safeSlug}_parameters.json`,
          JSON.stringify(activeExportChannel, null, 2),
          'application/json',
          folder.id
        );
        await uploadTextFileToDrive(
          accessToken,
          `${safeSlug}_lighting_rig.lua`,
          luau,
          'text/plain',
          folder.id
        );
        setStatusMessage(
          `Created "${driveFolderName}" with parameter JSON and Roblox Luau rig in Google Drive.`
        );
      },
    });
  };

  const requestSyncFullLibrary = () => {
    if (!accessToken) return;
    const timestamp = new Date().toISOString().slice(0, 10);
    const rootName = `BloxForge_Central_Library_${timestamp}`;

    setPendingConfirm({
      title: 'Sync Centralized 3D Asset Library to Google Drive',
      summary:
        'This will create a centralized BloxForge library folder in your Google Drive containing separate subfolders for every viral channel plus all 3D character rigs, sets, VFX recipes, voice DSP chains, and scripts.',
      itemsAffected: [
        `Create root folder: ${rootName}/`,
        `Create ${channels.length} isolated channel subfolders`,
        `Upload: 3d_characters_and_sets.json (${characters.length} characters, ${propsList.length} sets)`,
        `Upload: vfx_and_voice_chains.json (${vfxRecipes.length} VFX, ${voiceEffects.length} voices)`,
        `Upload: reusable_scripts_archive.json (${scripts.length} scripts)`,
      ],
      execute: async () => {
        const rootFolder = await createDriveFolder(accessToken, rootName);
        await uploadTextFileToDrive(
          accessToken,
          '3d_characters_and_sets.json',
          JSON.stringify({ characters, sets: propsList }, null, 2),
          'application/json',
          rootFolder.id
        );
        await uploadTextFileToDrive(
          accessToken,
          'vfx_and_voice_chains.json',
          JSON.stringify({ vfxRecipes, voiceEffects }, null, 2),
          'application/json',
          rootFolder.id
        );
        await uploadTextFileToDrive(
          accessToken,
          'reusable_scripts_archive.json',
          JSON.stringify({ scripts }, null, 2),
          'application/json',
          rootFolder.id
        );
        for (const ch of channels) {
          const chFolder = await createDriveFolder(
            accessToken,
            ch.folderName,
            rootFolder.id
          );
          await uploadTextFileToDrive(
            accessToken,
            'channel_parameters.json',
            JSON.stringify(ch, null, 2),
            'application/json',
            chFolder.id
          );
          await uploadTextFileToDrive(
            accessToken,
            'roblox_studio_setup.lua',
            generateRobloxStudioLuau(ch),
            'text/plain',
            chFolder.id
          );
        }
        setStatusMessage(
          `Synced centralized asset vault and ${channels.length} isolated channel folders to "${rootName}".`
        );
      },
    });
  };

  const requestDeleteFile = (file: DriveFileItem) => {
    if (!accessToken) return;
    setPendingConfirm({
      title: 'Delete Google Drive File',
      summary: `Are you sure you want to permanently remove "${file.name}" from Google Drive? This action modifies your live Drive account.`,
      itemsAffected: [`Delete: ${file.name} (${file.id})`],
      destructive: true,
      execute: async () => {
        await deleteDriveFile(accessToken, file.id);
        setStatusMessage(`Deleted "${file.name}" from Google Drive.`);
      },
    });
  };

  if (isCheckingAuth) {
    return (
      <div className="flex h-full items-center justify-center bg-[#0B0D12] p-8">
        <div className="text-sm text-[#9AA3B5]">Checking Google Drive session…</div>
      </div>
    );
  }

  if (!user || !accessToken) {
    return (
      <div className="flex h-full items-center justify-center bg-[#0B0D12] p-6 overflow-y-auto">
        <div className="w-full max-w-xl rounded-xl border border-[#252B37] bg-[#141821] p-8">
          <div className="flex items-center gap-3 text-[#F59E0B]">
            <HardDrive className="h-5 w-5" />
            <span className="text-xs font-medium uppercase tracking-wider">
              Google Drive Asset Library Sync
            </span>
          </div>

          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#F3F4F6]">
            Connect Google Drive to sync channel vaults &amp; 3D assets
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#9AA3B5]">
            Sign in with your Google account to export isolated viral-channel parameter folders,
            centralized 3D Roblox character/set definitions, VFX &amp; voice DSP presets, and
            Roblox Studio Luau scripts directly into Google Drive.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 border-y border-[#252B37] py-5 sm:grid-cols-3">
            <div>
              <div className="text-xs font-medium text-[#F3F4F6]">Separate Folders</div>
              <p className="mt-1 text-xs text-[#9AA3B5]">
                Each viral channel saves to its own subfolder with exact Kelvin, FOV, and VFX tables.
              </p>
            </div>
            <div>
              <div className="text-xs font-medium text-[#F3F4F6]">Explicit Approval</div>
              <p className="mt-1 text-xs text-[#9AA3B5]">
                Every Drive folder creation, upload, or delete asks for confirmation before executing.
              </p>
            </div>
            <div>
              <div className="text-xs font-medium text-[#F3F4F6]">Live Drive Browser</div>
              <p className="mt-1 text-xs text-[#9AA3B5]">
                Inspect and manage real files stored in your Google Drive with zero cached tokens on disk.
              </p>
            </div>
          </div>

          {authNotice && (
            <div className="mt-5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              {authNotice}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <GoogleSignInButton onClick={() => void onSignIn()} />
            <span className="text-xs text-[#6B7280]">
              Scopes: drive.file · drive.readonly
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-[#0B0D12] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252B37] pb-5">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[#F3F4F6]">
              Google Drive Asset Library
            </h2>
            <p className="mt-1 text-xs text-[#9AA3B5]">
              Signed in as {user.email || user.displayName || 'Google Account'} · Real-time Drive v3 sync
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadFiles(searchTerm)}
              disabled={loadingFiles}
              className="inline-flex items-center gap-2 rounded-lg border border-[#252B37] bg-[#141821] px-3.5 py-2 text-xs font-medium text-[#F3F4F6] hover:border-[#3A4356] whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
              Refresh Files
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-2 rounded-lg border border-[#252B37] bg-[#141821] px-3.5 py-2 text-xs font-medium text-[#9AA3B5] hover:text-[#F3F4F6] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-center gap-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Export Actions Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[#252B37] bg-[#141821] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
                <FolderPlus className="h-4 w-4 text-[#F59E0B]" />
                Export Isolated Channel Folder
              </div>
              <span className="text-xs text-[#9AA3B5] tabular-nums">
                {channels.length} channels available
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#9AA3B5]">
              Creates a standalone folder in Drive containing the chosen channel&apos;s exact lighting,
              VFX, voice, and facial expression specs plus its Roblox Studio Luau setup script.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <select
                value={exportChannelId}
                onChange={(e) => setExportChannelId(e.target.value)}
                aria-label="Channel to export to Drive"
                className="min-w-[200px] flex-1 rounded-lg border border-[#252B37] bg-[#0B0D12] px-3 py-2 text-xs text-[#F3F4F6] focus:border-[#F59E0B] focus:outline-none"
              >
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.folderName} ({ch.channelHandle})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={requestExportSelectedChannel}
                className="inline-flex items-center gap-2 rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-[#0B0D12] hover:bg-[#FBBF24] whitespace-nowrap shrink-0"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                Export Folder
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#252B37] bg-[#141821] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
                <CloudUpload className="h-4 w-4 text-[#38BDF8]" />
                Sync Centralized 3D Asset Library
              </div>
              <span className="text-xs text-[#9AA3B5] tabular-nums">
                {characters.length} chars · {vfxRecipes.length} VFX · {scripts.length} scripts
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#9AA3B5]">
              Archives every channel in separate subfolders alongside your full 3D Roblox character
              rigs, PBR diorama sets, voice DSP chains, and script archive.
            </p>
            <div className="mt-4">
              <button
                type="button"
                onClick={requestSyncFullLibrary}
                className="inline-flex items-center gap-2 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-4 py-2 text-xs font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/20 whitespace-nowrap shrink-0"
              >
                <HardDrive className="h-3.5 w-3.5" />
                Sync Full Asset Vault to Drive
              </button>
            </div>
          </div>
        </div>

        {/* Live Drive Files Table */}
        <div className="rounded-xl border border-[#252B37] bg-[#141821]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252B37] px-5 py-4">
            <div className="text-sm font-semibold text-[#F3F4F6]">
              Your Google Drive Files
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadFiles(searchTerm);
              }}
              className="flex items-center gap-2"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6B7280]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter Drive files…"
                  className="w-56 rounded-lg border border-[#252B37] bg-[#0B0D12] py-1.5 pl-8 pr-3 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#F59E0B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg border border-[#252B37] bg-[#1B212E] px-3 py-1.5 text-xs font-medium text-[#F3F4F6] hover:border-[#3A4356]"
              >
                Search
              </button>
            </form>
          </div>

          {loadingFiles ? (
            <div className="p-8 text-center text-xs text-[#9AA3B5]">
              Loading files from Google Drive…
            </div>
          ) : files.length === 0 ? (
            <div className="p-10 text-center">
              <div className="text-sm font-medium text-[#F3F4F6]">
                No matching files found in Google Drive
              </div>
              <p className="mt-1 text-xs text-[#9AA3B5]">
                Export a channel folder or sync your centralized asset library above to create your
                first Drive files.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#252B37] text-[#9AA3B5]">
                    <th className="px-5 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Size</th>
                    <th className="px-4 py-3 font-medium">Modified</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#252B37]/60">
                  {files.map((file) => {
                    const isFolder =
                      file.mimeType === 'application/vnd.google-apps.folder';
                    return (
                      <tr key={file.id} className="hover:bg-[#1B212E]/60">
                        <td className="px-5 py-3 font-medium text-[#F3F4F6]">
                          <div className="flex items-center gap-2.5">
                            {isFolder ? (
                              <Folder className="h-4 w-4 shrink-0 text-[#F59E0B]" />
                            ) : (
                              <FileCode2 className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                            )}
                            <span className="truncate max-w-[300px]">{file.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#9AA3B5]">
                          {isFolder ? 'Folder' : file.mimeType.split('/').pop()}
                        </td>
                        <td className="px-4 py-3 text-[#9AA3B5] tabular-nums">
                          {formatFileSize(file.size)}
                        </td>
                        <td className="px-4 py-3 text-[#9AA3B5] tabular-nums">
                          {file.modifiedTime
                            ? new Date(file.modifiedTime).toLocaleDateString()
                            : '—'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {file.webViewLink && (
                              <a
                                href={file.webViewLink}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-[#252B37] px-2 py-1 text-[11px] text-[#9AA3B5] hover:text-[#F3F4F6]"
                              >
                                Open
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => requestDeleteFile(file)}
                              className="inline-flex items-center gap-1 rounded border border-rose-500/30 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Modal for All Mutating/Destructive Drive Operations */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#252B37] bg-[#141821] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  pendingConfirm.destructive ? 'text-rose-400' : 'text-[#F59E0B]'
                }`}
              />
              <div>
                <h3
                  id="drive-confirm-title"
                  className="text-base font-semibold text-[#F3F4F6]"
                >
                  {pendingConfirm.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9AA3B5]">
                  {pendingConfirm.summary}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-lg border border-[#252B37] bg-[#0B0D12] p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#9AA3B5]">
                Drive Operations To Execute
              </div>
              <ul className="mt-2 space-y-1.5 font-mono text-xs text-[#F3F4F6]">
                {pendingConfirm.itemsAffected.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                disabled={executingAction}
                className="rounded-lg border border-[#252B37] bg-[#1B212E] px-4 py-2 text-xs font-medium text-[#F3F4F6] hover:border-[#3A4356]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void runConfirmedAction()}
                disabled={executingAction}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                  pendingConfirm.destructive
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : 'bg-[#F59E0B] text-[#0B0D12] hover:bg-[#FBBF24]'
                }`}
              >
                {executingAction ? 'Executing…' : 'Confirm & Execute'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
