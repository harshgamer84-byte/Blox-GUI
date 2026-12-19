import * as THREE from 'three';
import type {
  EnvironmentDioramaId,
  ExpressionId,
  RobloxCharacterAsset,
} from '../types/studio';
import { createGroundTextures, drawRobloxFaceCanvas } from './proceduralTextures';

export interface ArticulatedRobloxRig {
  root: THREE.Group;
  hips: THREE.Group;
  waistPivot: THREE.Group;
  torsoGroup: THREE.Group;
  neckPivot: THREE.Group;
  headGroup: THREE.Group;
  leftUpperArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightUpperArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftThighPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  rightThighPivot: THREE.Group;
  rightShinPivot: THREE.Group;
  hairStrands: THREE.Mesh[];
  accessoryGroup: THREE.Group;
  faceCanvas: HTMLCanvasElement;
  faceTexture: THREE.CanvasTexture;
  partsForExplode: Array<{ obj: THREE.Object3D; basePos: THREE.Vector3; explodeOffset: THREE.Vector3 }>;
  dispose: () => void;
}

/**
 * Create a beveled Roblox limb or torso block via ExtrudeGeometry so silhouettes catch
 * crisp studio specular highlights instead of sharp default BoxGeometry edges.
 */
function createBeveledBlockGeometry(w: number, h: number, d: number, bevel = 0.045): THREE.ExtrudeGeometry {
  const hw = Math.max(0.02, w / 2 - bevel);
  const hh = Math.max(0.02, h / 2 - bevel);
  const r = Math.min(hw, hh) * 0.25;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.04, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

/**
 * Assemble a true R15 composite articulated procedural Roblox character rig
 * pivoted at bottom-center (y = 0) with split elbows, knees, waist, and neck,
 * varied PBR roughness/metalness, dynamic expressive face texture, and composite headgear.
 */
export function buildRobloxCharacterRig(
  spec: RobloxCharacterAsset,
  expression: ExpressionId,
  maxAnisotropy: number
): ArticulatedRobloxRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const root = new THREE.Group();
  root.name = `RobloxRig_${spec.id}`;

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.skinHex,
      roughness: 0.56,
      metalness: 0.02,
    })
  );
  const torsoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.torsoHex,
      roughness: spec.roughnessTorso,
      metalness: 0.12,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      roughness: 0.24,
      metalness: spec.metalnessAccent,
    })
  );
  const legsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.legsHex,
      roughness: 0.82,
      metalness: 0.08,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.hairHex,
      roughness: 0.42,
      metalness: 0.14,
    })
  );
  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#111318',
      roughness: 0.34,
      metalness: 0.35,
    })
  );
  const furMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#E5E7EB',
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#525E66',
      roughness: 0.36,
      metalness: 0.78,
    })
  );
  const goldBraidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#EAB308',
      roughness: 0.26,
      metalness: 0.88,
    })
  );

  // Dynamic Face CanvasTexture
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 512;
  faceCanvas.height = 512;
  drawRobloxFaceCanvas(faceCanvas, {
    expression,
    skinHex: spec.skinHex,
    irisColor: spec.irisHex ?? '#2563EB',
    browColor: spec.browHex ?? '#1E1918',
    blushIntensity: spec.blushIntensity ?? 0.42,
    blinkAmount: 0,
    lookX: 0,
    lookY: 0,
    mouthOpen: 0,
    facialHair: spec.facialHair ?? 'none',
    maskStyle: spec.maskStyle ?? 'none',
  });

  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = maxAnisotropy;
  textures.push(faceTexture);

  const faceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: faceTexture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      roughness: 0.42,
      metalness: 0.02,
    })
  );

  const partsForExplode: ArticulatedRobloxRig['partsForExplode'] = [];
  const registerExplode = (obj: THREE.Object3D, explodeOffset: [number, number, number]) => {
    partsForExplode.push({
      obj,
      basePos: obj.position.clone(),
      explodeOffset: new THREE.Vector3(...explodeOffset),
    });
  };

  // Hips / Pelvis Root (y = 1.16 grounds boots cleanly on y = 0)
  const hips = new THREE.Group();
  hips.position.set(0, 1.16, 0);
  root.add(hips);

  // Belt & Buckle (accent detail)
  const beltGeo = trackGeo(createBeveledBlockGeometry(1.18, 0.18, 0.62, 0.025));
  const beltMesh = new THREE.Mesh(beltGeo, bootMat);
  beltMesh.position.set(0, 0.04, 0);
  beltMesh.castShadow = true;
  beltMesh.receiveShadow = true;
  hips.add(beltMesh);

  const buckleGeo = trackGeo(createBeveledBlockGeometry(0.24, 0.16, 0.08, 0.02));
  const buckleMesh = new THREE.Mesh(buckleGeo, accentMat);
  buckleMesh.position.set(0, 0.04, 0.31);
  buckleMesh.castShadow = true;
  hips.add(buckleMesh);

  // True R15 Split Legs: Thigh -> Knee Cap -> Shin -> Boot
  const thighGeo = trackGeo(createBeveledBlockGeometry(0.5, 0.56, 0.52, 0.04));
  const kneeCapGeo = trackGeo(new THREE.SphereGeometry(0.245, 14, 12));
  const shinGeo = trackGeo(createBeveledBlockGeometry(0.47, 0.54, 0.5, 0.038));
  const bootGeo = trackGeo(createBeveledBlockGeometry(0.53, 0.28, 0.58, 0.035));

  const buildLeg = (side: -1 | 1) => {
    const thighPivot = new THREE.Group();
    thighPivot.position.set(side * 0.29, -0.02, 0);
    hips.add(thighPivot);
    registerExplode(thighPivot, [side * 0.28, -0.32, 0]);

    const thighMesh = new THREE.Mesh(thighGeo, legsMat);
    thighMesh.position.set(0, -0.27, 0);
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    thighPivot.add(thighMesh);

    const kneeCap = new THREE.Mesh(kneeCapGeo, legsMat);
    kneeCap.position.set(0, -0.54, 0);
    kneeCap.scale.set(0.95, 0.78, 0.96);
    kneeCap.castShadow = true;
    thighPivot.add(kneeCap);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.54, 0);
    thighPivot.add(shinPivot);
    registerExplode(shinPivot, [side * 0.12, -0.26, 0]);

    const shinMesh = new THREE.Mesh(shinGeo, legsMat);
    shinMesh.position.set(0, -0.27, 0);
    shinMesh.castShadow = true;
    shinMesh.receiveShadow = true;
    shinPivot.add(shinMesh);

    const bootMesh = new THREE.Mesh(bootGeo, bootMat);
    bootMesh.position.set(0, -0.46, 0.025);
    bootMesh.castShadow = true;
    bootMesh.receiveShadow = true;
    shinPivot.add(bootMesh);

    return { thighPivot, shinPivot };
  };

  const { thighPivot: leftThighPivot, shinPivot: leftShinPivot } = buildLeg(-1);
  const { thighPivot: rightThighPivot, shinPivot: rightShinPivot } = buildLeg(1);

  // Waist Pivot -> Torso Group (allows natural forward lean, crouch, recoil & twist)
  const waistPivot = new THREE.Group();
  waistPivot.position.set(0, 0.14, 0);
  hips.add(waistPivot);

  const torsoGroup = new THREE.Group();
  waistPivot.add(torsoGroup);
  registerExplode(torsoGroup, [0, 0.22, 0]);

  const torsoGeo = trackGeo(createBeveledBlockGeometry(1.16, 1.16, 0.6, 0.055));
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.position.set(0, 0.58, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // Chest placket / jacket trim
  const trimGeo = trackGeo(createBeveledBlockGeometry(0.28, 1.06, 0.08, 0.02));
  const trimMesh = new THREE.Mesh(trimGeo, accentMat);
  trimMesh.position.set(0, 0.58, 0.29);
  trimMesh.castShadow = true;
  torsoGroup.add(trimMesh);

  // Collar
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.075, 10, 20));
  const collarMesh = new THREE.Mesh(collarGeo, accentMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.set(0, 1.16, 0);
  collarMesh.castShadow = true;
  torsoGroup.add(collarMesh);

  // True R15 Split Arms: UpperArm -> Elbow Joint -> Forearm -> Cuff -> Hand
  const upperArmGeo = trackGeo(createBeveledBlockGeometry(0.46, 0.52, 0.46, 0.04));
  const elbowCapGeo = trackGeo(new THREE.SphereGeometry(0.215, 14, 12));
  const forearmGeo = trackGeo(createBeveledBlockGeometry(0.43, 0.46, 0.43, 0.036));
  const cuffGeo = trackGeo(createBeveledBlockGeometry(0.47, 0.14, 0.47, 0.025));
  const handGeo = trackGeo(createBeveledBlockGeometry(0.35, 0.24, 0.35, 0.04));

  const buildArm = (side: -1 | 1) => {
    const upperArmPivot = new THREE.Group();
    upperArmPivot.position.set(side * 0.84, 1.04, 0);
    torsoGroup.add(upperArmPivot);
    registerExplode(upperArmPivot, [side * 0.52, 0.16, 0]);

    const upperArmMesh = new THREE.Mesh(upperArmGeo, torsoMat);
    upperArmMesh.position.set(0, -0.22, 0);
    upperArmMesh.castShadow = true;
    upperArmMesh.receiveShadow = true;
    upperArmPivot.add(upperArmMesh);

    const elbowCap = new THREE.Mesh(elbowCapGeo, torsoMat);
    elbowCap.position.set(0, -0.47, 0);
    elbowCap.scale.set(0.95, 0.78, 0.95);
    elbowCap.castShadow = true;
    upperArmPivot.add(elbowCap);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.47, 0);
    upperArmPivot.add(forearmPivot);
    registerExplode(forearmPivot, [side * 0.22, -0.18, 0]);

    const forearmMesh = new THREE.Mesh(forearmGeo, torsoMat);
    forearmMesh.position.set(0, -0.22, 0);
    forearmMesh.castShadow = true;
    forearmMesh.receiveShadow = true;
    forearmPivot.add(forearmMesh);

    const cuffMesh = new THREE.Mesh(cuffGeo, accentMat);
    cuffMesh.position.set(0, -0.4, 0);
    forearmPivot.add(cuffMesh);

    const handMesh = new THREE.Mesh(handGeo, skinMat);
    handMesh.position.set(0, -0.55, 0);
    handMesh.castShadow = true;
    forearmPivot.add(handMesh);

    return { upperArmPivot, forearmPivot };
  };

  const { upperArmPivot: leftUpperArmPivot, forearmPivot: leftForearmPivot } = buildArm(-1);
  const { upperArmPivot: rightUpperArmPivot, forearmPivot: rightForearmPivot } = buildArm(1);

  // Neck Pivot -> Head Group (pitch/yaw/roll articulation)
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.24, 0);
  torsoGroup.add(neckPivot);

  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.21, 0.16, 14));
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.set(0, 0.02, 0);
  neckPivot.add(neckMesh);

  const headGroup = new THREE.Group();
  neckPivot.add(headGroup);
  registerExplode(headGroup, [0, 0.65, 0]);

  // LatheGeometry for iconic smooth beveled Roblox head silhouette
  const headPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.39, 0.08),
    new THREE.Vector2(0.41, 0.22),
    new THREE.Vector2(0.41, 0.56),
    new THREE.Vector2(0.37, 0.72),
    new THREE.Vector2(0.24, 0.78),
    new THREE.Vector2(0.0, 0.79),
  ];
  const headGeo = trackGeo(new THREE.LatheGeometry(headPoints, 28));
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Curved transparent face decal sitting cleanly on front cylinder surface (zero seam / zero Z-fighting)
  const faceArcGeo = trackGeo(
    new THREE.CylinderGeometry(0.416, 0.416, 0.56, 28, 1, true, -Math.PI * 0.37, Math.PI * 0.74)
  );
  const facePlate = new THREE.Mesh(faceArcGeo, faceMat);
  facePlate.position.set(0, 0.385, 0);
  facePlate.renderOrder = 2;
  headGroup.add(facePlate);

  // Composite Headgear & Hair Silhouettes (all 9 styles cleanly seated above eyes)
  const hairStrands: THREE.Mesh[] = [];

  const addBaseHairCap = (includeBangs = true, isParted = false) => {
    // Full snug scalp crown hugging top & upper sides of the beveled head (leaves brows 100% clear)
    const hairCrownGeo = trackGeo(
      new THREE.SphereGeometry(0.452, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.48)
    );
    const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
    hairCrown.scale.set(1.03, 0.85, 1.05);
    hairCrown.position.set(0, 0.565, -0.028);
    hairCrown.castShadow = true;
    headGroup.add(hairCrown);

    // Full back + temple coverage wrap
    const hairBackGeo = trackGeo(
      new THREE.CylinderGeometry(0.448, 0.432, 0.46, 22, 1, false, Math.PI * 0.46, Math.PI * 1.08)
    );
    const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
    hairBack.position.set(0, 0.41, -0.015);
    hairBack.castShadow = true;
    headGroup.add(hairBack);

    // Rear hair flow locks tucked neatly behind the head (sway gently with hairWind)
    const strandCount = spec.hairStyle === 'long_sweep' ? 7 : 5;
    for (let i = 0; i < strandCount; i++) {
      const t = (i / (strandCount - 1)) * 2 - 1;
      const isLong = spec.hairStyle === 'long_sweep';
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(t * 0.28, 0.68, -0.26),
        new THREE.Vector3(t * 0.31, isLong ? 0.34 : 0.47, isLong ? -0.46 : -0.42),
        new THREE.Vector3(t * 0.27, isLong ? -0.08 : 0.24, isLong ? -0.54 : -0.45),
      ]);
      const strandGeo = trackGeo(new THREE.TubeGeometry(curve, 10, isLong ? 0.072 : 0.062, 8, false));
      const strand = new THREE.Mesh(strandGeo, hairMat);
      strand.castShadow = true;
      strand.userData.baseIndex = i;
      headGroup.add(strand);
      hairStrands.push(strand);
    }

    if (includeBangs) {
      if (isParted) {
        // Sculpted modern viral-Roblox side-parted hair: voluminous left-to-right swoosh + snug sideburns
        const mainWave = new THREE.Mesh(
          trackGeo(createBeveledBlockGeometry(0.62, 0.19, 0.56, 0.075)),
          hairMat
        );
        mainWave.position.set(0.08, 0.81, 0.04);
        mainWave.rotation.set(0.08, 0, -0.14);
        mainWave.castShadow = true;
        headGroup.add(mainWave);

        const secondaryWave = new THREE.Mesh(
          trackGeo(createBeveledBlockGeometry(0.35, 0.16, 0.50, 0.065)),
          hairMat
        );
        secondaryWave.position.set(-0.24, 0.78, 0.02);
        secondaryWave.rotation.set(0.06, 0, 0.22);
        secondaryWave.castShadow = true;
        headGroup.add(secondaryWave);

        // Soft front curtain bangs curving cleanly along the upper forehead above the brows
        const sweepRight = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.12, 0.83, 0.22),
          new THREE.Vector3(0.12, 0.78, 0.41),
          new THREE.Vector3(0.36, 0.65, 0.33),
        ]);
        const sweepRightMesh = new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(sweepRight, 10, 0.074, 8, false)),
          hairMat
        );
        sweepRightMesh.castShadow = true;
        headGroup.add(sweepRightMesh);
        hairStrands.push(sweepRightMesh);

        const sweepLeft = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.18, 0.82, 0.21),
          new THREE.Vector3(-0.34, 0.73, 0.34),
          new THREE.Vector3(-0.42, 0.55, 0.22),
        ]);
        const sweepLeftMesh = new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(sweepLeft, 10, 0.065, 8, false)),
          hairMat
        );
        sweepLeftMesh.castShadow = true;
        headGroup.add(sweepLeftMesh);
        hairStrands.push(sweepLeftMesh);

        // Snug side locks framing both temples cleanly
        for (const sx of [-1, 1]) {
          const templeLock = new THREE.Mesh(
            trackGeo(createBeveledBlockGeometry(0.12, 0.34, 0.24, 0.04)),
            hairMat
          );
          templeLock.position.set(sx * 0.41, 0.48, 0.06);
          templeLock.rotation.z = sx * -0.06;
          templeLock.castShadow = true;
          headGroup.add(templeLock);
        }
      } else {
        for (let b = -1; b <= 1; b++) {
          const bangCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(b * 0.16, 0.80, 0.18),
            new THREE.Vector3(b * 0.2, 0.72, 0.41),
            new THREE.Vector3(b * 0.24, 0.61, 0.44),
          ]);
          const bangGeo = trackGeo(new THREE.TubeGeometry(bangCurve, 8, 0.056, 7, false));
          const bang = new THREE.Mesh(bangGeo, hairMat);
          bang.castShadow = true;
          headGroup.add(bang);
          hairStrands.push(bang);
        }
      }
    }
  };

  if (spec.hairStyle === 'snow_hood') {
    // Insulated arctic parka hood shell + fluffy off-white fur trim + drawstrings
    const hoodShellGeo = trackGeo(
      new THREE.SphereGeometry(0.52, 24, 18, -Math.PI * 0.1, Math.PI * 2.2, 0, Math.PI * 0.74)
    );
    const hoodShell = new THREE.Mesh(hoodShellGeo, torsoMat);
    hoodShell.position.set(0, 0.44, -0.06);
    hoodShell.scale.set(1.04, 1.05, 1.12);
    hoodShell.castShadow = true;
    headGroup.add(hoodShell);

    const furRimGeo = trackGeo(new THREE.TorusGeometry(0.45, 0.095, 12, 26));
    const furRim = new THREE.Mesh(furRimGeo, furMat);
    furRim.position.set(0, 0.43, 0.25);
    furRim.scale.set(1.0, 1.08, 0.82);
    furRim.castShadow = true;
    headGroup.add(furRim);

    // Subtle front hair peek under fur trim
    const peekBang = new THREE.Mesh(
      trackGeo(createBeveledBlockGeometry(0.44, 0.1, 0.14, 0.03)),
      hairMat
    );
    peekBang.position.set(0, 0.72, 0.34);
    headGroup.add(peekBang);

    // Hanging hood drawstrings
    for (const sx of [-0.22, 0.22]) {
      const cord = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6)),
        furMat
      );
      cord.position.set(sx, -0.02, 0.35);
      headGroup.add(cord);
    }
  } else if (spec.hairStyle === 'ushanka') {
    // Quilted winter ushanka crown + plush front fur flap + hinged fur earflaps + emblem
    const crownGeo = trackGeo(new THREE.CylinderGeometry(0.44, 0.47, 0.36, 20));
    const crown = new THREE.Mesh(crownGeo, torsoMat);
    crown.position.set(0, 0.76, -0.02);
    crown.castShadow = true;
    headGroup.add(crown);

    const topCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.44, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.45)),
      torsoMat
    );
    topCap.position.set(0, 0.86, -0.02);
    topCap.scale.set(1, 0.42, 1);
    headGroup.add(topCap);

    const frontFlap = new THREE.Mesh(
      trackGeo(createBeveledBlockGeometry(0.68, 0.29, 0.16, 0.04)),
      furMat
    );
    frontFlap.position.set(0, 0.77, 0.41);
    frontFlap.rotation.x = -0.1;
    frontFlap.castShadow = true;
    headGroup.add(frontFlap);

    const emblem = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.068, 0)),
      accentMat
    );
    emblem.position.set(0, 0.78, 0.5);
    emblem.scale.set(1, 1, 0.45);
    headGroup.add(emblem);

    for (const sx of [-1, 1]) {
      const earFlap = new THREE.Mesh(
        trackGeo(createBeveledBlockGeometry(0.16, 0.56, 0.34, 0.045)),
        furMat
      );
      earFlap.position.set(sx * 0.46, 0.48, -0.02);
      earFlap.rotation.z = sx * -0.14;
      earFlap.castShadow = true;
      headGroup.add(earFlap);
    }
  } else if (spec.hairStyle === 'officer_cap') {
    // Peaked military/cinema officer cap: flared crown + band + glossy brim + gold braid + badge
    const capBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.435, 0.43, 0.17, 24)),
      bootMat
    );
    capBand.position.set(0, 0.72, 0);
    capBand.castShadow = true;
    headGroup.add(capBand);

    const capTop = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.54, 0.44, 0.2, 24)),
      torsoMat
    );
    capTop.position.set(0, 0.87, -0.02);
    capTop.rotation.x = -0.08;
    capTop.castShadow = true;
    headGroup.add(capTop);

    // Glossy peaked visor brim
    const brimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0B0D12', roughness: 0.12, metalness: 0.45 })
    );
    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46, 0.49, 0.04, 20, 1, false, -Math.PI * 0.38, Math.PI * 0.76)),
      brimMat
    );
    brim.position.set(0, 0.65, 0.22);
    brim.rotation.x = 0.22;
    brim.castShadow = true;
    headGroup.add(brim);

    // Gold braid cord & center insignia badge
    const cord = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.445, 0.022, 8, 22, Math.PI * 0.82)),
      goldBraidMat
    );
    cord.rotation.x = Math.PI / 2;
    cord.rotation.z = Math.PI * 0.09;
    cord.position.set(0, 0.69, 0.02);
    headGroup.add(cord);

    const badge = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.07, 0.055, 0.04, 6)),
      goldBraidMat
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.84, 0.46);
    headGroup.add(badge);

    // Short neatly cropped back hair under cap
    const cropHair = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.43, 0.41, 0.34, 18, 1, false, Math.PI * 0.56, Math.PI * 0.88)),
      hairMat
    );
    cropHair.position.set(0, 0.44, -0.02);
    headGroup.add(cropHair);
  } else if (spec.hairStyle === 'steel_helmet') {
    // Brushed steel combat helmet: domed shell + flared rim + tactical band + chinstrap
    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.49, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      steelMat
    );
    dome.position.set(0, 0.55, -0.01);
    dome.scale.set(1.03, 0.96, 1.07);
    dome.castShadow = true;
    headGroup.add(dome);

    const rim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.49, 0.045, 10, 26)),
      steelMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.57, -0.01);
    rim.scale.set(1.03, 1.08, 0.72);
    rim.castShadow = true;
    headGroup.add(rim);

    // Matte canvas helmet band
    const band = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.485, 0.495, 0.085, 24, 1, true)),
      bootMat
    );
    band.position.set(0, 0.66, -0.01);
    headGroup.add(band);

    // Chinstrap curve under jaw
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.42, 0.54, 0.02),
      new THREE.Vector3(-0.34, 0.14, 0.22),
      new THREE.Vector3(0, 0.02, 0.34),
      new THREE.Vector3(0.34, 0.14, 0.22),
      new THREE.Vector3(0.42, 0.54, 0.02),
    ]);
    const strap = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(strapCurve, 16, 0.022, 6, false)),
      bootMat
    );
    headGroup.add(strap);
  } else if (spec.hairStyle === 'hood_cowl') {
    const cowlShell = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.51, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.72)),
      torsoMat
    );
    cowlShell.position.set(0, 0.45, -0.05);
    cowlShell.scale.set(1.04, 1.06, 1.12);
    cowlShell.castShadow = true;
    headGroup.add(cowlShell);

    const cowlRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.43, 0.065, 10, 24)),
      accentMat
    );
    cowlRim.position.set(0, 0.44, 0.24);
    cowlRim.scale.set(1, 1.06, 0.7);
    headGroup.add(cowlRim);
  } else if (spec.hairStyle === 'cyber_visor') {
    addBaseHairCap(true, false);
    const visorGeo = trackGeo(
      new THREE.CylinderGeometry(0.455, 0.455, 0.16, 20, 1, true, -Math.PI * 0.42, Math.PI * 0.84)
    );
    const visorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: spec.accentHex,
        emissive: spec.accentHex,
        emissiveIntensity: 0.75,
        roughness: 0.12,
        metalness: 0.85,
        side: THREE.DoubleSide,
      })
    );
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.46, 0.01);
    headGroup.add(visor);
  } else if (spec.hairStyle === 'parted_hair') {
    addBaseHairCap(true, true);
  } else {
    // spiky_flow or long_sweep
    addBaseHairCap(true, false);
  }

  // Hero Accessories (held items attached to rightForearmPivot so they track elbow bends!)
  const accessoryGroup = new THREE.Group();
  torsoGroup.add(accessoryGroup);

  if (spec.accessory === 'lantern') {
    const lanternHolder = new THREE.Group();
    lanternHolder.position.set(0.02, -0.68, 0.26);
    rightForearmPivot.add(lanternHolder);

    const frameMat = accentMat;
    const capGeo = trackGeo(new THREE.ConeGeometry(0.16, 0.12, 6));
    const cap = new THREE.Mesh(capGeo, frameMat);
    cap.position.y = 0.18;
    lanternHolder.add(cap);

    const baseGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 6));
    const base = new THREE.Mesh(baseGeo, frameMat);
    base.position.y = -0.14;
    lanternHolder.add(base);

    const coreGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 8));
    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FDE68A',
        emissive: '#F59E0B',
        emissiveIntensity: 2.2,
        roughness: 0.2,
        metalness: 0.1,
      })
    );
    const core = new THREE.Mesh(coreGeo, coreMat);
    lanternHolder.add(core);
  } else if (spec.accessory === 'katana') {
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0, -0.56, 0.18);
    swordGroup.rotation.x = Math.PI * 0.44;
    rightForearmPivot.add(swordGroup);

    const gripGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.045, 0.36, 8));
    const grip = new THREE.Mesh(gripGeo, bootMat);
    swordGroup.add(grip);

    const guardGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12));
    const guard = new THREE.Mesh(guardGeo, accentMat);
    guard.position.y = 0.2;
    swordGroup.add(guard);

    const bladeGeo = trackGeo(createBeveledBlockGeometry(0.06, 1.45, 0.025, 0.008));
    const bladeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#E2E8F0',
        roughness: 0.14,
        metalness: 0.96,
      })
    );
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.y = 0.94;
    blade.castShadow = true;
    swordGroup.add(blade);
  } else if (spec.accessory === 'shoulder_pauldron') {
    const pauldronGeo = trackGeo(new THREE.SphereGeometry(0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const leftP = new THREE.Mesh(pauldronGeo, accentMat);
    leftP.position.set(-0.08, 0.16, 0);
    leftP.rotation.z = 0.35;
    leftP.castShadow = true;
    leftUpperArmPivot.add(leftP);

    const rightP = new THREE.Mesh(pauldronGeo, accentMat);
    rightP.position.set(0.08, 0.16, 0);
    rightP.rotation.z = -0.35;
    rightP.castShadow = true;
    rightUpperArmPivot.add(rightP);
  } else if (spec.accessory === 'cloak_scarf') {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.24, 1.1, -0.25),
      new THREE.Vector3(0.32, 0.72, -0.48),
      new THREE.Vector3(0.22, 0.32, -0.62),
    ]);
    const tailGeo = trackGeo(new THREE.TubeGeometry(tailCurve, 12, 0.09, 8, false));
    const tail = new THREE.Mesh(tailGeo, accentMat);
    tail.castShadow = true;
    accessoryGroup.add(tail);
    hairStrands.push(tail);
  } else if (spec.accessory === 'backpack') {
    const packGeo = trackGeo(createBeveledBlockGeometry(0.76, 0.84, 0.36, 0.05));
    const pack = new THREE.Mesh(packGeo, bootMat);
    pack.position.set(0, 0.64, -0.45);
    pack.castShadow = true;
    accessoryGroup.add(pack);

    const thrusterGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.3, 12));
    for (const sx of [-0.2, 0.2]) {
      const thr = new THREE.Mesh(thrusterGeo, accentMat);
      thr.position.set(sx, 0.34, -0.58);
      accessoryGroup.add(thr);
    }
  }

  return {
    root,
    hips,
    waistPivot,
    torsoGroup,
    neckPivot,
    headGroup,
    leftUpperArmPivot,
    leftForearmPivot,
    rightUpperArmPivot,
    rightForearmPivot,
    leftThighPivot,
    leftShinPivot,
    rightThighPivot,
    rightShinPivot,
    hairStrands,
    accessoryGroup,
    faceCanvas,
    faceTexture,
    partsForExplode,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export interface BuiltDiorama {
  group: THREE.Group;
  waterMesh?: THREE.Mesh;
  dispose: () => void;
}

/**
 * Build realistic multi-part PBR Roblox cinema environments (grounded at y = 0,
 * open horizons fading into scene fog rather than boxed rooms).
 */
export function buildEnvironmentDiorama(
  dioramaId: EnvironmentDioramaId,
  maxAnisotropy: number
): BuiltDiorama {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const texKind =
    dioramaId === 'wet_alley'
      ? 'cobble'
      : dioramaId === 'magma_arena'
      ? 'magma'
      : dioramaId === 'storm_pier'
      ? 'wood'
      : 'stone';

  const groundTex = createGroundTextures(texKind, maxAnisotropy);
  textures.push(groundTex.map, groundTex.bumpMap, groundTex.roughnessMap);

  // Expansive grounded floor extending into fog
  const floorGeo = trackGeo(new THREE.CircleGeometry(28, 48));
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: groundTex.map,
      bumpMap: groundTex.bumpMap,
      bumpScale: 0.08,
      roughnessMap: groundTex.roughnessMap,
      roughness: dioramaId === 'wet_alley' ? 0.55 : 0.82,
      metalness: dioramaId === 'wet_alley' ? 0.14 : 0.05,
    })
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  let waterMesh: THREE.Mesh | undefined;

  if (dioramaId === 'wet_alley') {
    // Reflective rain puddle offset at y = 0.025 (no Z-fighting)
    const puddleGeo = trackGeo(new THREE.CircleGeometry(2.3, 32));
    const puddleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#203247',
        roughness: 0.08,
        metalness: 0.62,
        transparent: true,
        opacity: 0.72,
      })
    );
    const puddle = new THREE.Mesh(puddleGeo, puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(1.3, 0.022, 1.1);
    puddle.receiveShadow = true;
    group.add(puddle);
    waterMesh = puddle;

    // Multi-part Cast-Iron Vintage Streetlamp (grounded landmark)
    const ironMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1f242d', roughness: 0.38, metalness: 0.82 })
    );
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-2.9, 0, -2.2);
    group.add(lampGroup);

    const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 0.75, 8)), ironMat);
    plinth.position.y = 0.375;
    plinth.castShadow = true;
    lampGroup.add(plinth);

    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.13, 4.4, 10)), ironMat);
    pole.position.y = 2.6;
    pole.castShadow = true;
    lampGroup.add(pole);

    const arm = new THREE.Mesh(trackGeo(createBeveledBlockGeometry(1.1, 0.1, 0.1, 0.02)), ironMat);
    arm.position.set(0.45, 4.68, 0);
    lampGroup.add(arm);

    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FEF3C7',
        emissive: '#F59E0B',
        emissiveIntensity: 2.8,
        roughness: 0.15,
      })
    );
    const housing = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 0.24, 6)), ironMat);
    housing.position.set(0.92, 4.55, 0);
    lampGroup.add(housing);

    const bulb = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 8)), bulbMat);
    bulb.position.set(0.92, 4.3, 0);
    lampGroup.add(bulb);

    // Clustered weathered wooden crates (composite framed crates)
    const crateMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#5b422e', roughness: 0.85, metalness: 0.04 })
    );
    const crateGeo = trackGeo(createBeveledBlockGeometry(0.95, 0.95, 0.95, 0.05));
    const crate1 = new THREE.Mesh(crateGeo, crateMat);
    crate1.position.set(2.9, 0.475, -2.1);
    crate1.rotation.y = 0.28;
    crate1.castShadow = true;
    crate1.receiveShadow = true;
    group.add(crate1);

    const crate2 = new THREE.Mesh(crateGeo, crateMat);
    crate2.scale.setScalar(0.75);
    crate2.position.set(3.55, 0.355, -1.2);
    crate2.rotation.y = -0.45;
    crate2.castShadow = true;
    group.add(crate2);
  } else if (dioramaId === 'magma_arena') {
    const rockMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#272429', roughness: 0.88, metalness: 0.12 })
    );
    const glowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FF7833',
        emissive: '#EA580C',
        emissiveIntensity: 2.6,
        roughness: 0.35,
      })
    );

    // Cracked central stone combat dais
    const dais = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 0.24, 12)), rockMat);
    dais.position.y = 0.12;
    dais.receiveShadow = true;
    group.add(dais);

    // Glowing magma fissure ring
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.35, 0.09, 8, 28)), glowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);

    // Jagged basalt spires framing the horizon silhouette
    const spireGeo = trackGeo(new THREE.ConeGeometry(0.85, 4.4, 6));
    const spireConfigs: Array<[number, number, number, number]> = [
      [-4.2, -3.5, 1.15, 0.14],
      [4.4, -3.2, 0.95, -0.18],
      [-2.1, -5.2, 1.35, 0.08],
      [2.6, -5.0, 0.85, -0.12],
    ];
    for (const [x, z, s, tilt] of spireConfigs) {
      const spire = new THREE.Mesh(spireGeo, rockMat);
      spire.scale.set(s, s, s);
      spire.position.set(x, 2.0 * s, z);
      spire.rotation.z = tilt;
      spire.castShadow = true;
      group.add(spire);
    }
  } else if (dioramaId === 'storm_pier') {
    // Elevated weathered pier deck over surrounding water
    const deckMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: groundTex.map,
        bumpMap: groundTex.bumpMap,
        bumpScale: 0.06,
        roughness: 0.78,
      })
    );
    const deck = new THREE.Mesh(trackGeo(createBeveledBlockGeometry(6.8, 0.26, 7.2, 0.04)), deckMat);
    deck.position.set(0, 0.13, -0.4);
    deck.receiveShadow = true;
    group.add(deck);

    // Surrounding ocean plane
    const oceanGeo = trackGeo(new THREE.PlaneGeometry(54, 54, 16, 16));
    const oceanMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0e2842',
        roughness: 0.16,
        metalness: 0.58,
      })
    );
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = 0.04;
    group.add(ocean);
    waterMesh = ocean;

    // Mooring bollards + harbor beacon
    const bollardMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#3b2d22', roughness: 0.84, metalness: 0.08 })
    );
    const ironMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.32, metalness: 0.85 })
    );
    for (const [bx, bz] of [
      [-2.8, 2.4],
      [2.8, 2.4],
      [-2.8, -3.1],
      [2.8, -3.1],
    ]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.24, 1.35, 10)), bollardMat);
      post.position.set(bx, 0.675, bz);
      post.castShadow = true;
      group.add(post);

      const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.25, 0.25, 0.12, 10)), ironMat);
      cap.position.set(bx, 1.36, bz);
      group.add(cap);
    }
  } else {
    // Stone Courtyard with columns & brazier fire pit
    const stoneMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#474c56', roughness: 0.84, metalness: 0.05 })
    );
    const ironMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#22262e', roughness: 0.34, metalness: 0.84 })
    );
    const colGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.42, 4.6, 12));
    const capGeo = trackGeo(createBeveledBlockGeometry(1.05, 0.26, 1.05, 0.04));

    for (const [cx, cz] of [
      [-3.4, -2.8],
      [3.4, -2.8],
    ]) {
      const col = new THREE.Mesh(colGeo, stoneMat);
      col.position.set(cx, 2.3, cz);
      col.castShadow = true;
      col.receiveShadow = true;
      group.add(col);

      const topCap = new THREE.Mesh(capGeo, stoneMat);
      topCap.position.set(cx, 4.62, cz);
      group.add(topCap);
    }

    // Iron fire brazier
    const brazierGroup = new THREE.Group();
    brazierGroup.position.set(-2.3, 0, 1.3);
    group.add(brazierGroup);

    const stand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 0.9, 8)), ironMat);
    stand.position.y = 0.45;
    stand.castShadow = true;
    brazierGroup.add(stand);

    const bowl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.28, 0.32, 12)), ironMat);
    bowl.position.y = 1.02;
    bowl.castShadow = true;
    brazierGroup.add(bowl);

    const coalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FB923C',
        emissive: '#EA580C',
        emissiveIntensity: 2.2,
        roughness: 0.5,
      })
    );
    const coals = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.38, 12, 8)), coalMat);
    coals.scale.y = 0.42;
    coals.position.y = 1.12;
    brazierGroup.add(coals);
  }

  return {
    group,
    waterMesh,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
