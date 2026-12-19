import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ModularPropId } from '../types/studio';
import { computeGlbNormalizationScale } from '../utils/blenderLibraryLogic';

export interface BuiltModularProp {
  root: THREE.Group;
  dispose: () => void;
}

// In-memory store for uploaded/dropped .glb/.gltf file buffers so undo/redo,
// duplication, and tab switching restore custom GLBs cleanly without localStorage overflow.
const glbBufferStore = new Map<string, ArrayBuffer>();

export function storeGlbBuffer(assetId: string, buffer: ArrayBuffer): void {
  glbBufferStore.set(assetId, buffer);
}

export function getGlbBuffer(assetId: string): ArrayBuffer | undefined {
  return glbBufferStore.get(assetId);
}

function createBeveledBox(
  w: number,
  h: number,
  d: number,
  bevel = 0.025
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = Math.max(0.01, w / 2 - bevel);
  const hh = Math.max(0.01, h / 2 - bevel);
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Builds composite 3–12 part PBR procedural props pivoted strictly at bottom-center (y = 0)
 * with realistic roughness/metalness contrast between adjacent materials.
 */
export function buildModularProp(propId: ModularPropId): BuiltModularProp {
  const root = new THREE.Group();
  root.name = `Prop_${propId}`;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number]
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    if (scale) m.scale.set(...scale);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  if (propId === 'lantern') {
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#B4782B', roughness: 0.28, metalness: 0.88 })
    );
    const ironMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1F242D', roughness: 0.52, metalness: 0.72 })
    );
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FEF3C7',
        emissive: '#F59E0B',
        emissiveIntensity: 2.2,
        roughness: 0.16,
        metalness: 0.05,
      })
    );

    // Base plinth + oil reservoir
    addMesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.25, 0.1, 8)), ironMat, [0, 0.05, 0]);
    addMesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.21, 0.12, 8)), brassMat, [0, 0.16, 0]);
    // Emissive glass chamber
    addMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 12)), glassMat, [0, 0.4, 0]);
    // 4 protective frame struts
    const strutGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 6));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      addMesh(strutGeo, ironMat, [Math.cos(a) * 0.17, 0.4, Math.sin(a) * 0.17]);
    }
    // Beveled roof cap + chimney + handle ring
    addMesh(trackGeo(new THREE.ConeGeometry(0.24, 0.16, 8)), brassMat, [0, 0.66, 0]);
    addMesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.1, 8)), ironMat, [0, 0.76, 0]);
    addMesh(
      trackGeo(new THREE.TorusGeometry(0.09, 0.016, 8, 16)),
      brassMat,
      [0, 0.86, 0]
    );
  } else if (propId === 'rifle') {
    const woodMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#5E3A24', roughness: 0.74, metalness: 0.05 })
    );
    const steelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#272D36', roughness: 0.32, metalness: 0.86 })
    );
    const lensMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0284C7',
        emissiveIntensity: 0.5,
        roughness: 0.1,
        metalness: 0.9,
      })
    );

    // Rests on a low display stand / bipod so pivot sits cleanly at y = 0
    addMesh(trackGeo(createBeveledBox(0.14, 0.04, 0.56, 0.008)), steelMat, [0, 0.02, 0]);
    addMesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6)), steelMat, [0, 0.16, -0.2], [0.22, 0, 0]);
    addMesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6)), steelMat, [0, 0.16, 0.2], [-0.22, 0, 0]);

    // Sculpted stock + receiver + handguard
    addMesh(trackGeo(createBeveledBox(0.075, 0.15, 0.44, 0.014)), woodMat, [0, 0.31, 0.38], [0.06, 0, 0]);
    addMesh(trackGeo(createBeveledBox(0.08, 0.12, 0.42, 0.012)), steelMat, [0, 0.36, 0.0]);
    addMesh(trackGeo(createBeveledBox(0.07, 0.09, 0.36, 0.012)), woodMat, [0, 0.35, -0.35]);
    // Barrel + muzzle brake
    addMesh(
      trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 0.72, 10)),
      steelMat,
      [0, 0.38, -0.56],
      [Math.PI / 2, 0, 0]
    );
    addMesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.028, 0.1, 8)),
      steelMat,
      [0, 0.38, -0.94],
      [Math.PI / 2, 0, 0]
    );
    // Magazine + pistol grip
    addMesh(trackGeo(createBeveledBox(0.055, 0.22, 0.11, 0.008)), steelMat, [0, 0.22, -0.05], [0.15, 0, 0]);
    // Tactical optical scope + lens
    addMesh(
      trackGeo(new THREE.CylinderGeometry(0.038, 0.032, 0.34, 12)),
      steelMat,
      [0, 0.48, -0.02],
      [Math.PI / 2, 0, 0]
    );
    addMesh(
      trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.02, 12)),
      lensMat,
      [0, 0.48, -0.19],
      [Math.PI / 2, 0, 0]
    );
  } else if (propId === 'binoculars') {
    const rubberMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1E242E', roughness: 0.84, metalness: 0.08 })
    );
    const alloyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.3, metalness: 0.85 })
    );
    const opticMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0369A1',
        emissiveIntensity: 0.45,
        roughness: 0.08,
        metalness: 0.92,
      })
    );

    const tubeGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.125, 0.46, 14));
    const eyeGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.08, 0.12, 12));
    const lensGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 14));

    for (const sx of [-0.145, 0.145]) {
      addMesh(tubeGeo, rubberMat, [sx, 0.13, 0], [Math.PI / 2, 0, 0]);
      addMesh(eyeGeo, alloyMat, [sx, 0.13, 0.27], [Math.PI / 2, 0, 0]);
      addMesh(lensGeo, opticMat, [sx, 0.13, -0.23], [Math.PI / 2, 0, 0]);
    }
    // Central hinge bridge & ribbed focus wheel
    addMesh(trackGeo(createBeveledBox(0.24, 0.07, 0.16, 0.01)), alloyMat, [0, 0.14, 0.04]);
    addMesh(
      trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.14, 12)),
      alloyMat,
      [0, 0.17, 0.08],
      [Math.PI / 2, 0, 0]
    );
  } else if (propId === 'wooden_crate') {
    const plankMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#6E4C32', roughness: 0.84, metalness: 0.04 })
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#4D3421', roughness: 0.76, metalness: 0.06 })
    );
    const ironMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#272C35', roughness: 0.36, metalness: 0.84 })
    );

    // Core crate box seated at y = 0.5 (height 1.0)
    addMesh(trackGeo(createBeveledBox(0.96, 0.96, 0.96, 0.025)), plankMat, [0, 0.5, 0]);

    // Vertical & horizontal reinforced frame rails
    const vRailGeo = trackGeo(createBeveledBox(0.1, 1.02, 0.1, 0.012));
    for (const sx of [-0.46, 0.46]) {
      for (const sz of [-0.46, 0.46]) {
        addMesh(vRailGeo, trimMat, [sx, 0.51, sz]);
      }
    }
    // Diagonal cross-braces on front and back
    const braceGeo = trackGeo(createBeveledBox(1.08, 0.1, 0.05, 0.01));
    addMesh(braceGeo, trimMat, [0, 0.5, 0.48], [0, 0, Math.PI / 4]);
    addMesh(braceGeo, trimMat, [0, 0.5, -0.48], [0, 0, -Math.PI / 4]);

    // Metallic corner brackets
    const cornerGeo = trackGeo(createBeveledBox(0.14, 0.14, 0.14, 0.012));
    for (const sx of [-0.46, 0.46]) {
      for (const sz of [-0.46, 0.46]) {
        addMesh(cornerGeo, ironMat, [sx, 0.96, sz]);
      }
    }
  } else if (propId === 'pine_tree') {
    const barkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#463122', roughness: 0.92, metalness: 0.02 })
    );
    const needleDark = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1E3F2B', roughness: 0.82, metalness: 0.04 })
    );
    const needleMid = trackMat(
      new THREE.MeshStandardMaterial({ color: '#285438', roughness: 0.78, metalness: 0.04 })
    );
    const needleTip = trackMat(
      new THREE.MeshStandardMaterial({ color: '#346B46', roughness: 0.74, metalness: 0.05 })
    );

    // Tapered trunk + flared root collar
    addMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.28, 1.8, 8)), barkMat, [0, 0.9, 0]);
    addMesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 0.32, 7)), barkMat, [0, 0.16, 0]);
    // 4 layered faceted pine tiers
    addMesh(trackGeo(new THREE.ConeGeometry(1.55, 1.5, 7)), needleDark, [0, 1.85, 0]);
    addMesh(trackGeo(new THREE.ConeGeometry(1.25, 1.35, 7)), needleMid, [0, 2.7, 0], [0, 0.45, 0]);
    addMesh(trackGeo(new THREE.ConeGeometry(0.92, 1.2, 7)), needleMid, [0, 3.45, 0], [0, 0.9, 0]);
    addMesh(trackGeo(new THREE.ConeGeometry(0.55, 0.95, 7)), needleTip, [0, 4.1, 0], [0, 1.3, 0]);
  } else if (propId === 'cabin') {
    const stoneMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#474D57', roughness: 0.88, metalness: 0.06 })
    );
    const logMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#5E3D27', roughness: 0.84, metalness: 0.04 })
    );
    const roofMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#272C36', roughness: 0.68, metalness: 0.16 })
    );
    const doorMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#3B2518', roughness: 0.76, metalness: 0.08 })
    );
    const warmWindowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FDE68A',
        emissive: '#F59E0B',
        emissiveIntensity: 1.9,
        roughness: 0.2,
        metalness: 0.1,
      })
    );

    // Stone plinth foundation
    addMesh(trackGeo(createBeveledBox(3.6, 0.34, 3.0, 0.04)), stoneMat, [0, 0.17, 0]);
    // Main timber cabin walls
    addMesh(trackGeo(createBeveledBox(3.3, 2.05, 2.7, 0.05)), logMat, [0, 1.35, 0]);
    // Corner log pillars
    const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.16, 2.1, 8));
    for (const sx of [-1.62, 1.62]) {
      for (const sz of [-1.32, 1.32]) {
        addMesh(pillarGeo, doorMat, [sx, 1.36, sz]);
      }
    }
    // Pitched gabled roof (2 sloped planes + ridge beam)
    const slopeGeo = trackGeo(createBeveledBox(3.9, 0.16, 1.95, 0.03));
    addMesh(slopeGeo, roofMat, [0, 2.86, 0.72], [0.56, 0, 0]);
    addMesh(slopeGeo, roofMat, [0, 2.86, -0.72], [-0.56, 0, 0]);
    addMesh(trackGeo(createBeveledBox(3.96, 0.2, 0.2, 0.025)), doorMat, [0, 3.38, 0]);
    // Stone chimney
    addMesh(trackGeo(createBeveledBox(0.54, 1.45, 0.54, 0.03)), stoneMat, [1.05, 3.25, -0.55]);
    // Framed timber front door + brass handle
    addMesh(trackGeo(createBeveledBox(0.76, 1.48, 0.1, 0.02)), doorMat, [-0.55, 1.08, 1.36]);
    // Warm glowing cabin window
    addMesh(trackGeo(createBeveledBox(0.84, 0.72, 0.1, 0.02)), doorMat, [0.75, 1.46, 1.36]);
    addMesh(trackGeo(createBeveledBox(0.7, 0.58, 0.06, 0.01)), warmWindowMat, [0.75, 1.46, 1.39]);
  } else {
    // Timber Table
    const topMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#6A472F', roughness: 0.72, metalness: 0.05 })
    );
    const frameMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#462F1F', roughness: 0.82, metalness: 0.06 })
    );
    const boltMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#272C36', roughness: 0.3, metalness: 0.88 })
    );

    // Beveled tabletop at y = 0.88
    addMesh(trackGeo(createBeveledBox(1.85, 0.1, 1.02, 0.02)), topMat, [0, 0.88, 0]);
    // Under-table apron frame
    addMesh(trackGeo(createBeveledBox(1.56, 0.12, 0.76, 0.015)), frameMat, [0, 0.77, 0]);
    // 4 tapered legs seated at y = 0
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.042, 0.82, 8));
    for (const sx of [-0.74, 0.74]) {
      for (const sz of [-0.36, 0.36]) {
        addMesh(legGeo, frameMat, [sx, 0.41, sz]);
        addMesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8)), boltMat, [sx, 0.93, sz]);
      }
    }
    // Lower H-stretcher rails
    addMesh(trackGeo(createBeveledBox(1.48, 0.055, 0.06, 0.008)), frameMat, [0, 0.22, 0]);
  }

  return {
    root,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Parses an ArrayBuffer containing a .glb or .gltf asset using GLTFLoader,
 * auto-grounds its bounding box cleanly onto y = 0 (centered X/Z), enables
 * shadows on every mesh, and returns a disposable wrapper group.
 */
export function buildGlbSceneObject(
  buffer: ArrayBuffer,
  label: string
): Promise<BuiltModularProp> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(
      buffer.slice(0),
      '',
      (gltf) => {
        const wrapper = new THREE.Group();
        wrapper.name = `GLB_${label}`;
        const model = gltf.scene;

        const geometries = new Set<THREE.BufferGeometry>();
        const materials = new Set<THREE.Material>();
        const textures = new Set<THREE.Texture>();

        model.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if (mesh.geometry) geometries.add(mesh.geometry);
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              if (!mat) continue;
              materials.add(mat);
              const std = mat as THREE.MeshStandardMaterial;
              if (std.map) textures.add(std.map);
              if (std.normalMap) textures.add(std.normalMap);
              if (std.roughnessMap) textures.add(std.roughnessMap);
              if (std.metalnessMap) textures.add(std.metalnessMap);
            }
          }
        });

        // Compute world bounding box to auto-center X/Z and seat min.y cleanly on y = 0
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        if (!box.isEmpty()) {
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          // Preserve realistic scale for props, vehicles, buildings & towns (0.2m..28m);
          // only normalize extreme outlier exports (> 28m or < 0.2m).
          const factor = computeGlbNormalizationScale(maxDim);
          if (factor !== 1) {
            model.scale.multiplyScalar(factor);
            model.updateMatrixWorld(true);
            box.setFromObject(model);
          }
          const center = box.getCenter(new THREE.Vector3());
          model.position.x -= center.x;
          model.position.z -= center.z;
          model.position.y -= box.min.y;
        }

        wrapper.add(model);

        resolve({
          root: wrapper,
          dispose: () => {
            geometries.forEach((g) => g.dispose());
            materials.forEach((m) => m.dispose());
            textures.forEach((t) => t.dispose());
          },
        });
      },
      (err) => {
        reject(err instanceof Error ? err : new Error('Failed to parse .glb/.gltf file.'));
      }
    );
  });
}
