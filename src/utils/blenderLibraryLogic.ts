import type {
  BlenderLibraryAsset,
  BlenderLibraryManifest,
  SceneObject,
} from '../types/studio';
import { computeNextSpawnPosition } from './sceneEditorLogic';

export const BLENDER_REPO_PATH_REGEX = /^[a-zA-Z0-9._/-]+$/;

/**
 * Strictly validates a GitHub repository path for a Blender .glb asset.
 * Shared by both the Express server proxy and client project JSON parser.
 */
export function validateBlenderRepoPath(
  rawPath: unknown
): { ok: true; path: string } | { ok: false; error: string } {
  if (typeof rawPath !== 'string') {
    return { ok: false, error: 'Model path must be a non-empty string.' };
  }
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.length > 260) {
    return { ok: false, error: 'Model path is empty or exceeds maximum length.' };
  }
  if (trimmed.startsWith('/')) {
    return { ok: false, error: 'Model path must not start with "/".' };
  }
  if (trimmed.includes('..') || trimmed.includes('//') || trimmed.includes('\\')) {
    return { ok: false, error: 'Model path contains forbidden path traversal segments.' };
  }
  if (!trimmed.endsWith('.glb')) {
    return { ok: false, error: 'Model path must end with ".glb".' };
  }
  if (!BLENDER_REPO_PATH_REGEX.test(trimmed)) {
    return { ok: false, error: 'Model path contains invalid characters.' };
  }
  return { ok: true, path: trimmed };
}

/**
 * Filters live Blender manifest assets by selected category and instant search query
 * across name, categoryLabel, pack, and tags.
 */
export function filterBlenderAssets(
  assets: BlenderLibraryAsset[],
  query: string,
  selectedCategoryId: string
): BlenderLibraryAsset[] {
  const q = query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  return assets.filter((asset) => {
    if (selectedCategoryId !== 'all' && asset.category !== selectedCategoryId) {
      return false;
    }
    if (tokens.length === 0) return true;
    const haystack = [
      asset.name,
      asset.categoryLabel,
      asset.category,
      asset.pack,
      ...(asset.tags ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}

/**
 * Creates a cloud-backed SceneObject for a Blender repository .glb model.
 * Preserves remoteRepoPath so saved .bloxforge.json files auto-refetch on load.
 */
export function createCloudGlbSceneObject(
  asset: BlenderLibraryAsset,
  existingObjects: SceneObject[],
  customId?: string
): SceneObject {
  const spawnPos = computeNextSpawnPosition(existingObjects);
  const fileName = asset.repoPath.split('/').pop() ?? `${asset.id}.glb`;
  return {
    id: customId ?? `obj-blender-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: asset.name,
    kind: 'glb',
    assetId: `cloud-glb-${asset.id}`,
    position: spawnPos,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    fileName,
    remoteRepoPath: asset.repoPath,
  };
}

/**
 * Normalizes extreme millimeter/kilometer GLB bounding dimensions while preserving
 * realistic building/town scale (keeps 0.2m..28m models at 1:1 scale).
 */
export function computeGlbNormalizationScale(maxDim: number): number {
  if (!Number.isFinite(maxDim) || maxDim <= 0) return 1;
  if (maxDim > 28) {
    return 18 / maxDim;
  }
  if (maxDim < 0.2) {
    return 1.2 / maxDim;
  }
  return 1;
}

export function formatAssetSizeKb(sizeKb: number): string {
  if (!Number.isFinite(sizeKb) || sizeKb <= 0) return '—';
  if (sizeKb >= 1024) {
    return `${(sizeKb / 1024).toFixed(1)} MB`;
  }
  return `${Math.round(sizeKb)} KB`;
}

// Client-side in-memory manifest cache shared between SceneOutliner modal & AssetVaultView tab
let cachedClientManifest: BlenderLibraryManifest | null = null;
let inflightManifestPromise: Promise<BlenderLibraryManifest> | null = null;

export async function fetchBlenderLibraryManifest(
  forceRefresh = false
): Promise<BlenderLibraryManifest> {
  if (!forceRefresh && cachedClientManifest) {
    return cachedClientManifest;
  }
  if (!forceRefresh && inflightManifestPromise) {
    return inflightManifestPromise;
  }

  const url = forceRefresh
    ? '/api/blender-library/manifest?refresh=1'
    : '/api/blender-library/manifest';

  const promise = fetch(url)
    .then(async (res) => {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to load Blender library (HTTP ${res.status}).`);
      }
      const manifest: BlenderLibraryManifest = {
        schemaVersion: Number(data.schemaVersion ?? 1),
        totalAssets: Number(data.totalAssets ?? (Array.isArray(data.assets) ? data.assets.length : 0)),
        generatedAt: typeof data.generatedAt === 'string' ? data.generatedAt : undefined,
        categories: Array.isArray(data.categories) ? data.categories : [],
        assets: Array.isArray(data.assets) ? data.assets : [],
      };
      cachedClientManifest = manifest;
      return manifest;
    })
    .finally(() => {
      inflightManifestPromise = null;
    });

  inflightManifestPromise = promise;
  return promise;
}

export async function fetchBlenderModelBuffer(repoPath: string): Promise<ArrayBuffer> {
  const valid = validateBlenderRepoPath(repoPath);
  if (!valid.ok) {
    throw new Error(valid.error);
  }
  const res = await fetch(`/api/blender-library/model?path=${encodeURIComponent(valid.path)}`);
  if (!res.ok) {
    let errMsg = `Failed to download 3D model (HTTP ${res.status}).`;
    try {
      const data = await res.json();
      if (data?.error) errMsg = String(data.error);
    } catch {
      // Binary or non-JSON error
    }
    throw new Error(errMsg);
  }
  return res.arrayBuffer();
}
