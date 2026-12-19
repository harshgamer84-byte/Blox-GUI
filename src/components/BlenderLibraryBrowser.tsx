import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Box,
  Check,
  CloudDownload,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { BlenderLibraryAsset, BlenderLibraryManifest } from '../types/studio';
import {
  fetchBlenderLibraryManifest,
  fetchBlenderModelBuffer,
  filterBlenderAssets,
  formatAssetSizeKb,
} from '../utils/blenderLibraryLogic';
import { getGlbBuffer, storeGlbBuffer } from '../three/modularProps';

interface BlenderLibraryBrowserProps {
  variant: 'modal' | 'embedded';
  onSpawnAsset: (asset: BlenderLibraryAsset) => void;
  onClose?: () => void;
  onNotify?: (msg: string) => void;
  spawnButtonLabel?: string;
}

export const BlenderLibraryBrowser: React.FC<BlenderLibraryBrowserProps> = ({
  variant,
  onSpawnAsset,
  onClose,
  onNotify,
  spawnButtonLabel = 'Spawn',
}) => {
  const [manifest, setManifest] = useState<BlenderLibraryManifest | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [spawningId, setSpawningId] = useState<string | null>(null);
  const [recentlySpawnedId, setRecentlySpawnedId] = useState<string | null>(null);
  const [spawnError, setSpawnError] = useState<string | null>(null);

  const loadManifest = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        setSyncing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await fetchBlenderLibraryManifest(forceRefresh);
        setManifest(data);
        if (forceRefresh) {
          onNotify?.(`Synced ${data.totalAssets} Blender 3D models from GitHub.`);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load the Blender 3D library manifest.'
        );
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadManifest(false);
  }, [loadManifest]);

  // Close modal cleanly with Escape key
  useEffect(() => {
    if (variant !== 'modal' || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, onClose]);

  const filteredAssets = useMemo(() => {
    if (!manifest) return [];
    return filterBlenderAssets(manifest.assets, searchQuery, selectedCategory);
  }, [manifest, searchQuery, selectedCategory]);

  const handleSpawnClick = async (asset: BlenderLibraryAsset) => {
    if (spawningId) return;
    setSpawnError(null);
    setSpawningId(asset.id);
    try {
      const cacheKey = `cloud-glb-${asset.id}`;
      if (!getGlbBuffer(cacheKey)) {
        const buffer = await fetchBlenderModelBuffer(asset.repoPath);
        storeGlbBuffer(cacheKey, buffer);
      }
      onSpawnAsset(asset);
      setRecentlySpawnedId(asset.id);
      window.setTimeout(() => {
        setRecentlySpawnedId((prev) => (prev === asset.id ? null : prev));
      }, 1400);
      // Close modal automatically on mobile viewports after spawning
      if (variant === 'modal' && onClose && window.innerWidth < 768) {
        onClose();
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : `Failed to download "${asset.name}".`;
      setSpawnError(msg);
      onNotify?.(msg);
    } finally {
      setSpawningId(null);
    }
  };

  const content = (
    <div
      data-testid={variant === 'modal' ? 'blender-library-modal' : 'blender-library-embedded'}
      className={
        variant === 'modal'
          ? 'flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700/90 bg-[#11151E] text-slate-100 shadow-2xl'
          : 'flex flex-col space-y-4 rounded-xl border border-slate-800 bg-[#11151E] p-4 sm:p-5 text-slate-100'
      }
    >
      {/* Header Row */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 ${
          variant === 'modal' ? 'border-b border-slate-800 px-4 py-3.5 sm:px-5' : 'pb-3 border-b border-slate-800'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CloudDownload className="h-4 w-4 shrink-0 text-amber-400" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
              Blender 3D Vault{' '}
              <span className="font-mono text-xs font-normal text-amber-300 tabular-nums">
                ({manifest ? manifest.totalAssets : '130+'})
              </span>
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400 truncate">
            Live GitHub repo · harshgamer84-byte/roblox-story-animation-kit (main)
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadManifest(true)}
            disabled={syncing || loading}
            aria-label="Sync GitHub Blender 3D library"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#171C27] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/60 hover:text-amber-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin text-amber-400' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync GitHub'}</span>
          </button>

          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Blender 3D Library"
              className="rounded-md border border-slate-700/80 bg-[#171C27] p-1.5 text-slate-400 hover:border-slate-500 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Search & Category Filter Controls */}
      <div
        className={`space-y-2.5 ${
          variant === 'modal' ? 'border-b border-slate-800/80 bg-[#0D1017] px-4 py-3 sm:px-5' : ''
        }`}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search Blender 3D models"
            placeholder="Search 130+ Blender .glb models (e.g. police, tank, school, snow, katana, portal, vfx)..."
            className="w-full rounded-lg border border-slate-700/90 bg-[#141821] py-2 pl-9 pr-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Scrollable Category Filter Strip */}
        {manifest && manifest.categories.length > 0 && (
          <div
            role="tablist"
            aria-label="Blender 3D asset categories"
            className="flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                selectedCategory === 'all'
                  ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700/80 bg-[#141821] text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              <span>All</span>
              <span className="font-mono text-[10px] opacity-80 tabular-nums">
                {manifest.totalAssets}
              </span>
            </button>

            {manifest.categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700/80 bg-[#141821] text-slate-300 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span className="font-mono text-[10px] opacity-80 tabular-nums">
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Error Banner */}
      {(error || spawnError) && (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200 ${
            variant === 'modal' ? 'mx-4 mt-3 sm:mx-5' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span className="truncate">{error ?? spawnError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSpawnError(null);
              if (error) void loadManifest(true);
            }}
            className="shrink-0 rounded bg-rose-500/20 px-2 py-1 text-[11px] font-medium text-rose-100 hover:bg-rose-500/30 cursor-pointer"
          >
            {error ? 'Retry' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Results Grid */}
      <div
        className={
          variant === 'modal'
            ? 'flex-1 overflow-y-auto px-4 py-3.5 sm:px-5'
            : 'min-h-[320px]'
        }
      >
        {loading && !manifest ? (
          <div className="flex flex-col items-center justify-center py-14 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
            <p className="mt-2.5 text-xs">Loading live Blender 3D manifest from GitHub...</p>
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-[#0D1017] py-12 text-center">
            <Box className="h-6 w-6 text-slate-500" />
            <p className="mt-2 text-xs font-medium text-slate-300">
              No Blender .glb assets match &ldquo;{searchQuery}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="mt-3 rounded-md border border-slate-700 bg-[#171C27] px-3 py-1.5 text-xs text-amber-300 hover:border-amber-500/50 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                Showing{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {filteredAssets.length}
                </span>{' '}
                of{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {manifest?.totalAssets ?? filteredAssets.length}
                </span>{' '}
                .glb models
              </span>
              <span className="hidden sm:inline text-slate-500">
                Auto-grounded to y = 0 · Shadows &amp; W/E/R Gizmos Ready
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredAssets.map((asset) => {
                const isSpawning = spawningId === asset.id;
                const justSpawned = recentlySpawnedId === asset.id;
                return (
                  <article
                    key={asset.id}
                    data-testid={`blender-asset-card-${asset.id}`}
                    className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-800/90 bg-[#151A25] p-3 hover:border-slate-600 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                          {asset.categoryLabel}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                          {formatAssetSizeKb(asset.sizeKb)}
                        </span>
                      </div>

                      <h3 className="text-xs font-semibold text-slate-100 leading-snug line-clamp-2">
                        {asset.name}
                      </h3>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                        <span className="rounded border border-slate-700/80 bg-[#0D1017] px-1.5 py-0.5 font-mono text-amber-300/90">
                          {asset.pack}
                        </span>
                        {(asset.tags ?? []).slice(0, 3).map((tag) => (
                          <span key={tag} className="text-slate-500">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleSpawnClick(asset)}
                      disabled={Boolean(spawningId)}
                      aria-label={`${spawnButtonLabel} ${asset.name}`}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                        justSpawned
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      }`}
                    >
                      {isSpawning ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Fetching .GLB...</span>
                        </>
                      ) : justSpawned ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Spawned on Stage</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>{spawnButtonLabel}</span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (variant === 'embedded') {
    return content;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Blender 3D Library Browser"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      {content}
    </div>
  );
};
