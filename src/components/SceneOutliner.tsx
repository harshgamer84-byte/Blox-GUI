import React, { useRef, useState } from 'react';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  Copy,
  Eye,
  EyeOff,
  FileBox,
  Layers,
  Lock,
  Plus,
  Sun,
  Trash2,
  Unlock,
  Upload,
  User,
} from 'lucide-react';
import type {
  CustomBoneOffsets,
  ExpressionId,
  ModularPropId,
  PoseMotionId,
  RobloxCharacterAsset,
  SceneObject,
  StageState,
} from '../types/studio';
import { LIGHTING_RIG_PRESETS } from '../utils/studioLogic';
import { MODULAR_PROP_CATALOG } from '../utils/sceneEditorLogic';

interface SceneOutlinerProps {
  open: boolean;
  onToggleOpen: () => void;
  stageState: StageState;
  characters: RobloxCharacterAsset[];
  onSelectObject: (id: string | null) => void;
  onAddCharacterObject: (charAsset: RobloxCharacterAsset) => void;
  onAddPropObject: (propId: ModularPropId) => void;
  onTriggerImportGlb: () => void;
  onOpenBlenderLibrary: () => void;
  onToggleVisible: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onDuplicateObject: (id: string) => void;
  onDeleteObject: (id: string) => void;
  onUpdateObject: (
    id: string,
    patch: Partial<SceneObject>,
    options?: { recordHistory?: boolean }
  ) => void;
  onCommitHistorySnapshot: (preDragSnapshot: StageState) => void;
  onSelectDockSection: (section: 'lighting' | 'camera' | 'motion') => void;
}

const EXPRESSIONS: Array<{ id: ExpressionId; label: string }> = [
  { id: 'warm_smile', label: 'Warm Smile' },
  { id: 'neutral', label: 'Neutral' },
  { id: 'determined', label: 'Determined' },
  { id: 'smirk', label: 'Smirk' },
  { id: 'furious', label: 'Furious' },
  { id: 'shocked', label: 'Shocked' },
  { id: 'terrified', label: 'Terrified' },
  { id: 'sad_crying', label: 'Crying' },
  { id: 'deadpan', label: 'Deadpan' },
  { id: 'shiver_cold', label: 'Shiver Cold' },
];

const POSES: Array<{ id: PoseMotionId; label: string }> = [
  { id: 'idle_breath', label: 'Idle Breath' },
  { id: 'dramatic_turn', label: 'Dramatic Turn' },
  { id: 'sprint_chase', label: 'Sprint Chase' },
  { id: 'knockback_fall', label: 'Knockback Fall' },
  { id: 'victory_fist', label: 'Power Fist' },
  { id: 'fear_recoil', label: 'Fear Recoil' },
];

export const SceneOutliner: React.FC<SceneOutlinerProps> = ({
  open,
  onToggleOpen,
  stageState,
  characters,
  onSelectObject,
  onAddCharacterObject,
  onAddPropObject,
  onTriggerImportGlb,
  onOpenBlenderLibrary,
  onToggleVisible,
  onToggleLocked,
  onDuplicateObject,
  onDeleteObject,
  onUpdateObject,
  onCommitHistorySnapshot,
  onSelectDockSection,
}) => {
  const preDragSnapshotRef = useRef<StageState | null>(null);
  const [addMenu, setAddMenu] = useState<'none' | 'character' | 'prop'>('none');
  const [expanded, setExpanded] = useState({
    characters: true,
    props: true,
    glbs: true,
    lights: false,
    camera: false,
  });

  const charObjects = stageState.sceneObjects.filter((o) => o.kind === 'character');
  const propObjects = stageState.sceneObjects.filter((o) => o.kind === 'prop');
  const glbObjects = stageState.sceneObjects.filter((o) => o.kind === 'glb');
  const selectedObj =
    stageState.sceneObjects.find((o) => o.id === stageState.selectedObjectId) ?? null;
  const activeLighting = LIGHTING_RIG_PRESETS[stageState.lightingPreset];

  if (!open) {
    return (
      <div className="absolute top-3 left-3 z-20">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Open Explorer panel"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#11151E] px-3 py-2 text-xs font-medium text-slate-200 hover:border-amber-500/60 hover:text-amber-300 shadow-lg cursor-pointer"
        >
          <Layers className="h-3.5 w-3.5 text-amber-400" />
          <span>Explorer</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const renderObjectRow = (obj: SceneObject) => {
    const isSelected = stageState.selectedObjectId === obj.id;
    const Icon = obj.kind === 'character' ? User : obj.kind === 'prop' ? Box : FileBox;

    return (
      <div
        key={obj.id}
        data-testid={`outliner-row-${obj.id}`}
        className={`group flex items-center gap-1 rounded-md px-1.5 py-1 text-xs transition-colors ${
          isSelected
            ? 'bg-amber-500/18 text-amber-200 border border-amber-500/45'
            : 'text-slate-300 hover:bg-slate-800/80 border border-transparent'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelectObject(obj.id)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
        >
          <Icon className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`} />
          <span className={`truncate ${!obj.visible ? 'opacity-45 line-through' : ''}`}>
            {obj.name}
          </span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleVisible(obj.id)}
            aria-label={`${obj.visible ? 'Hide' : 'Show'} ${obj.name}`}
            title={obj.visible ? 'Hide object' : 'Show object'}
            className="rounded p-1 text-slate-400 hover:bg-slate-700/80 hover:text-slate-100 cursor-pointer"
          >
            {obj.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-slate-500" />}
          </button>
          <button
            type="button"
            onClick={() => onToggleLocked(obj.id)}
            aria-label={`${obj.locked ? 'Unlock' : 'Lock'} ${obj.name}`}
            title={obj.locked ? 'Unlock object' : 'Lock object'}
            className={`rounded p-1 hover:bg-slate-700/80 cursor-pointer ${
              obj.locked ? 'text-amber-400' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {obj.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={() => onDuplicateObject(obj.id)}
            aria-label={`Duplicate ${obj.name}`}
            title="Duplicate object"
            className="rounded p-1 text-slate-400 hover:bg-slate-700/80 hover:text-slate-100 cursor-pointer"
          >
            <Copy className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteObject(obj.id)}
            disabled={obj.locked}
            aria-label={`Delete ${obj.name}`}
            title={obj.locked ? 'Unlock to delete' : 'Delete object'}
            className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 disabled:opacity-30 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    );
  };

  const beginSliderDrag = () => {
    if (!preDragSnapshotRef.current) {
      preDragSnapshotRef.current = stageState;
    }
  };

  const endSliderDrag = () => {
    if (preDragSnapshotRef.current) {
      onCommitHistorySnapshot(preDragSnapshotRef.current);
      preDragSnapshotRef.current = null;
    }
  };

  const updateBoneLive = (key: keyof CustomBoneOffsets, val: number) => {
    if (!selectedObj || selectedObj.locked) return;
    onUpdateObject(
      selectedObj.id,
      {
        customBoneOffsets: { ...(selectedObj.customBoneOffsets ?? {}), [key]: val },
      },
      { recordHistory: false }
    );
  };

  return (
    <aside
      aria-label="Scene Explorer Outliner"
      data-testid="scene-outliner"
      className="absolute inset-y-0 left-0 md:static flex h-full w-[240px] shrink-0 flex-col border-r border-[#252B37] bg-[#11151E] text-slate-200 z-30 md:z-20 shadow-2xl md:shadow-none select-none"
    >
      {/* Explorer Header */}
      <div className="flex items-center justify-between border-b border-[#252B37] px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-amber-400" />
          <span className="text-xs font-semibold tracking-tight text-slate-100">
            Explorer
          </span>
          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
            ({stageState.sceneObjects.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Collapse Explorer panel"
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Quick Add Actions */}
      <div className="grid grid-cols-2 gap-1.5 border-b border-[#252B37] p-2">
        <button
          type="button"
          onClick={onOpenBlenderLibrary}
          data-testid="open-blender-library-btn"
          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer transition-colors shadow-sm"
        >
          <CloudDownload className="h-3.5 w-3.5 shrink-0" />
          <span>+ Blender 3D Library</span>
        </button>
        <button
          type="button"
          onClick={() => setAddMenu((m) => (m === 'character' ? 'none' : 'character'))}
          className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
            addMenu === 'character'
              ? 'border-amber-500 bg-amber-500/15 text-amber-300'
              : 'border-slate-700/80 bg-[#171C27] text-slate-200 hover:border-slate-500'
          }`}
        >
          <Plus className="h-3 w-3 shrink-0" />
          Character
        </button>
        <button
          type="button"
          onClick={onTriggerImportGlb}
          className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-700/80 bg-[#171C27] px-2 py-1.5 text-[11px] font-medium text-sky-300 hover:border-sky-400/60 whitespace-nowrap cursor-pointer transition-colors"
        >
          <Upload className="h-3 w-3 shrink-0" />
          Import .GLB
        </button>
        <button
          type="button"
          onClick={() => setAddMenu((m) => (m === 'prop' ? 'none' : 'prop'))}
          className={`col-span-2 inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
            addMenu === 'prop'
              ? 'border-amber-500 bg-amber-500/15 text-amber-300'
              : 'border-slate-700/80 bg-[#171C27] text-slate-200 hover:border-slate-500'
          }`}
        >
          <Plus className="h-3 w-3" />
          Add Modular Prop (7)
        </button>
      </div>

      {/* Inline Picker Drawer for Characters or Props */}
      {addMenu === 'character' && (
        <div className="border-b border-[#252B37] bg-[#0D1017] p-2 space-y-1 max-h-44 overflow-y-auto">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 px-1">
            Spawn Vault Character
          </div>
          {characters.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                onAddCharacterObject(ch);
                setAddMenu('none');
              }}
              className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <span className="truncate">{ch.name}</span>
              <Plus className="h-3 w-3 shrink-0 text-amber-400" />
            </button>
          ))}
        </div>
      )}

      {addMenu === 'prop' && (
        <div className="border-b border-[#252B37] bg-[#0D1017] p-2 space-y-1 max-h-48 overflow-y-auto">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 px-1">
            Spawn Modular 3D Prop
          </div>
          {MODULAR_PROP_CATALOG.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onAddPropObject(p.id);
                setAddMenu('none');
              }}
              className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <span className="truncate">{p.label}</span>
              <span className="text-[10px] text-slate-400">{p.category}</span>
            </button>
          ))}
        </div>
      )}

      {/* Scene Hierarchy Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-2">
        <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Scene Hierarchy
        </div>

        {/* Characters Branch */}
        <div>
          <button
            type="button"
            onClick={() => setExpanded((e) => ({ ...e, characters: !e.characters }))}
            className="flex w-full items-center gap-1 px-1 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {expanded.characters ? (
              <ChevronDown className="h-3 w-3 text-slate-500" />
            ) : (
              <ChevronRight className="h-3 w-3 text-slate-500" />
            )}
            <User className="h-3 w-3 text-amber-400" />
            <span>Characters</span>
            <span className="ml-auto font-mono text-[10px] text-slate-500 tabular-nums">
              {charObjects.length}
            </span>
          </button>
          {expanded.characters && (
            <div className="mt-0.5 space-y-0.5 pl-2">
              {charObjects.length === 0 ? (
                <div className="px-2 py-1 text-[11px] text-slate-500">No characters on stage</div>
              ) : (
                charObjects.map(renderObjectRow)
              )}
            </div>
          )}
        </div>

        {/* Props Branch */}
        <div>
          <button
            type="button"
            onClick={() => setExpanded((e) => ({ ...e, props: !e.props }))}
            className="flex w-full items-center gap-1 px-1 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {expanded.props ? (
              <ChevronDown className="h-3 w-3 text-slate-500" />
            ) : (
              <ChevronRight className="h-3 w-3 text-slate-500" />
            )}
            <Box className="h-3 w-3 text-emerald-400" />
            <span>Props</span>
            <span className="ml-auto font-mono text-[10px] text-slate-500 tabular-nums">
              {propObjects.length}
            </span>
          </button>
          {expanded.props && (
            <div className="mt-0.5 space-y-0.5 pl-2">
              {propObjects.length === 0 ? (
                <div className="px-2 py-1 text-[11px] text-slate-500">No props placed</div>
              ) : (
                propObjects.map(renderObjectRow)
              )}
            </div>
          )}
        </div>

        {/* Imported GLBs Branch */}
        <div>
          <button
            type="button"
            onClick={() => setExpanded((e) => ({ ...e, glbs: !e.glbs }))}
            className="flex w-full items-center gap-1 px-1 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {expanded.glbs ? (
              <ChevronDown className="h-3 w-3 text-slate-500" />
            ) : (
              <ChevronRight className="h-3 w-3 text-slate-500" />
            )}
            <FileBox className="h-3 w-3 text-sky-400" />
            <span>Imported GLBs</span>
            <span className="ml-auto font-mono text-[10px] text-slate-500 tabular-nums">
              {glbObjects.length}
            </span>
          </button>
          {expanded.glbs && (
            <div className="mt-0.5 space-y-0.5 pl-2">
              {glbObjects.length === 0 ? (
                <div className="px-2 py-1 text-[11px] text-slate-500">Drop .glb/.gltf here</div>
              ) : (
                glbObjects.map(renderObjectRow)
              )}
            </div>
          )}
        </div>

        {/* Lights Branch */}
        <div>
          <button
            type="button"
            onClick={() => {
              setExpanded((e) => ({ ...e, lights: !e.lights }));
              onSelectDockSection('lighting');
            }}
            className="flex w-full items-center gap-1 px-1 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {expanded.lights ? (
              <ChevronDown className="h-3 w-3 text-slate-500" />
            ) : (
              <ChevronRight className="h-3 w-3 text-slate-500" />
            )}
            <Sun className="h-3 w-3 text-amber-300" />
            <span>Lights</span>
            <span className="ml-auto font-mono text-[10px] text-slate-500 tabular-nums">
              {activeLighting.kelvin}K
            </span>
          </button>
          {expanded.lights && (
            <div className="mt-0.5 space-y-0.5 pl-4 text-[11px] text-slate-400">
              <div className="py-0.5">Key Directional · {activeLighting.keyIntensity.toFixed(1)}</div>
              <div className="py-0.5">Hemisphere Fill · {activeLighting.hemiIntensity.toFixed(2)}</div>
              <div className="py-0.5">Rim Backlight · {activeLighting.rimIntensity.toFixed(1)}</div>
            </div>
          )}
        </div>

        {/* Camera Branch */}
        <div>
          <button
            type="button"
            onClick={() => {
              setExpanded((e) => ({ ...e, camera: !e.camera }));
              onSelectDockSection('camera');
            }}
            className="flex w-full items-center gap-1 px-1 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {expanded.camera ? (
              <ChevronDown className="h-3 w-3 text-slate-500" />
            ) : (
              <ChevronRight className="h-3 w-3 text-slate-500" />
            )}
            <Camera className="h-3 w-3 text-slate-300" />
            <span>Camera</span>
            <span className="ml-auto font-mono text-[10px] text-slate-500 tabular-nums">
              {stageState.fov}°
            </span>
          </button>
          {expanded.camera && (
            <div className="mt-0.5 pl-4 text-[11px] text-slate-400">
              Main Cinema Cam · {stageState.cameraPreset}
            </div>
          )}
        </div>
      </div>

      {/* Selected Object Properties Inspector */}
      {selectedObj && (
        <div className="border-t border-[#252B37] bg-[#0D1017] p-2.5 space-y-2 max-h-[42%] overflow-y-auto">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[11px] font-semibold text-amber-300">
              {selectedObj.name}
            </span>
            <span className="font-mono text-[10px] uppercase text-slate-500">
              {selectedObj.kind}
            </span>
          </div>

          {/* Numeric Transform Readout & Ground Reset */}
          <div className="grid grid-cols-3 gap-1 font-mono text-[10px] tabular-nums">
            {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
              <label key={axis} className="flex flex-col gap-0.5">
                <span className="text-slate-500">Pos {axis}</span>
                <input
                  type="number"
                  step={stageState.snapEnabled ? 0.25 : 0.1}
                  disabled={selectedObj.locked}
                  value={Number(selectedObj.position[idx].toFixed(2))}
                  onChange={(e) => {
                    const nextPos: [number, number, number] = [...selectedObj.position];
                    nextPos[idx] = Number(e.target.value) || 0;
                    onUpdateObject(selectedObj.id, { position: nextPos });
                  }}
                  className="w-full rounded border border-slate-700/80 bg-[#141821] px-1.5 py-0.5 text-[10px] text-slate-100 disabled:opacity-45"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] tabular-nums">
            <label className="flex flex-col gap-0.5">
              <span className="text-slate-500">Rot Y (°)</span>
              <input
                type="number"
                step={stageState.snapEnabled ? 15 : 5}
                disabled={selectedObj.locked}
                value={Math.round((selectedObj.rotation[1] * 180) / Math.PI)}
                onChange={(e) => {
                  const deg = Number(e.target.value) || 0;
                  onUpdateObject(selectedObj.id, {
                    rotation: [selectedObj.rotation[0], (deg * Math.PI) / 180, selectedObj.rotation[2]],
                  });
                }}
                className="w-full rounded border border-slate-700/80 bg-[#141821] px-1.5 py-0.5 text-[10px] text-slate-100 disabled:opacity-45"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-slate-500">Scale</span>
              <input
                type="number"
                step={0.1}
                min={0.1}
                max={6}
                disabled={selectedObj.locked}
                value={Number(selectedObj.scale[0].toFixed(2))}
                onChange={(e) => {
                  const s = Math.max(0.1, Math.min(6, Number(e.target.value) || 1));
                  onUpdateObject(selectedObj.id, { scale: [s, s, s] });
                }}
                className="w-full rounded border border-slate-700/80 bg-[#141821] px-1.5 py-0.5 text-[10px] text-slate-100 disabled:opacity-45"
              />
            </label>
          </div>

          {/* Character-specific Expression, Pose, Hair Wind & Bone Offsets */}
          {selectedObj.kind === 'character' && (
            <div className="space-y-1.5 pt-1 border-t border-slate-800">
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-0.5 text-[10px]">
                  <span className="text-slate-500">Face</span>
                  <select
                    disabled={selectedObj.locked}
                    value={selectedObj.expression ?? 'neutral'}
                    onChange={(e) =>
                      onUpdateObject(selectedObj.id, {
                        expression: e.target.value as ExpressionId,
                      })
                    }
                    className="rounded border border-slate-700/80 bg-[#141821] px-1.5 py-1 text-[10px] text-slate-100"
                  >
                    {EXPRESSIONS.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-0.5 text-[10px]">
                  <span className="text-slate-500">Pose</span>
                  <select
                    disabled={selectedObj.locked}
                    value={selectedObj.pose ?? 'idle_breath'}
                    onChange={(e) =>
                      onUpdateObject(selectedObj.id, {
                        pose: e.target.value as PoseMotionId,
                      })
                    }
                    className="rounded border border-slate-700/80 bg-[#141821] px-1.5 py-1 text-[10px] text-slate-100"
                  >
                    {POSES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-0.5 text-[10px]">
                <span className="flex justify-between text-slate-500">
                  <span>Head Yaw</span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    {Math.round(((selectedObj.customBoneOffsets?.headYaw ?? 0) * 180) / Math.PI)}°
                  </span>
                </span>
                <input
                  type="range"
                  min={-1.1}
                  max={1.1}
                  step={0.05}
                  disabled={selectedObj.locked}
                  value={selectedObj.customBoneOffsets?.headYaw ?? 0}
                  onPointerDown={beginSliderDrag}
                  onPointerUp={endSliderDrag}
                  onKeyUp={endSliderDrag}
                  onChange={(e) => updateBoneLive('headYaw', Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-0.5 text-[10px]">
                <span className="flex justify-between text-slate-500">
                  <span>Right Elbow Bend</span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    {Math.round(((selectedObj.customBoneOffsets?.rightElbowBend ?? 0) * 180) / Math.PI)}°
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={2.2}
                  step={0.05}
                  disabled={selectedObj.locked}
                  value={selectedObj.customBoneOffsets?.rightElbowBend ?? 0}
                  onPointerDown={beginSliderDrag}
                  onPointerUp={endSliderDrag}
                  onKeyUp={endSliderDrag}
                  onChange={(e) => updateBoneLive('rightElbowBend', Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </label>

              <button
                type="button"
                onClick={() => onSelectDockSection('motion')}
                className="w-full rounded border border-slate-700/80 bg-[#141821] px-2 py-1 text-[10px] font-medium text-amber-300 hover:border-amber-500/50 cursor-pointer"
              >
                Open Full R15 Pose Editor →
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
