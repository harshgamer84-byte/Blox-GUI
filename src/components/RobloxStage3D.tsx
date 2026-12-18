import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import type {
  EnvironmentDioramaId,
  ExpressionId,
  LightingPresetId,
  PoseMotionId,
  RobloxCharacterAsset,
  StageState,
  VfxTypeId,
} from '../types/studio';
import { LIGHTING_RIG_PRESETS } from '../utils/studioLogic';
import { createContactShadowTexture, drawRobloxFaceCanvas } from '../three/proceduralTextures';
import {
  buildEnvironmentDiorama,
  buildRobloxCharacterRig,
  type ArticulatedRobloxRig,
  type BuiltDiorama,
} from '../three/robloxBuilders';

interface RobloxStage3DProps {
  characters: RobloxCharacterAsset[];
  stageState: StageState;
  onUpdateStage: (patch: Partial<StageState>) => void;
  onExportLua: () => void;
}

const CAMERA_PRESETS: Record<
  StageState['cameraPreset'],
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { label: 'Hero 3/4', pos: [3.35, 2.25, 5.55], target: [0, 1.32, 0] },
  closeup: { label: 'Face Close-Up', pos: [0.45, 2.65, 2.15], target: [0, 2.55, 0] },
  low_angle: { label: 'Low Dramatic', pos: [-2.55, 1.0, 4.1], target: [0, 1.75, 0] },
  orbit_wide: { label: 'Wide Diorama', pos: [5.6, 3.4, 7.0], target: [0, 1.3, -0.5] },
};

const EXPRESSION_OPTIONS: Array<{ id: ExpressionId; label: string }> = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'shocked', label: 'Shocked' },
  { id: 'furious', label: 'Furious' },
  { id: 'sad_crying', label: 'Crying' },
  { id: 'smirk', label: 'Smirk' },
  { id: 'terrified', label: 'Terrified' },
];

const POSE_OPTIONS: Array<{ id: PoseMotionId; label: string }> = [
  { id: 'idle_breath', label: 'Idle Breath' },
  { id: 'dramatic_turn', label: 'Dramatic Turn' },
  { id: 'sprint_chase', label: 'Sprint Chase' },
  { id: 'knockback_fall', label: 'Knockback Fall' },
  { id: 'victory_fist', label: 'Power Fist' },
  { id: 'fear_recoil', label: 'Fear Recoil' },
];

const VFX_OPTIONS: Array<{ id: VfxTypeId; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'fire_embers', label: 'Fire & Embers' },
  { id: 'water_splash', label: 'Water Splash' },
  { id: 'rock_shatter', label: 'Rock Shatter' },
  { id: 'gas_smoke', label: 'Gas / Smoke' },
  { id: 'charring_burn', label: 'Charring Burn' },
  { id: 'bobbing_water', label: 'Bobbing Water' },
  { id: 'rain_storm', label: 'Rain Storm' },
];

const DIORAMA_OPTIONS: Array<{ id: EnvironmentDioramaId; label: string }> = [
  { id: 'wet_alley', label: 'Wet Alley' },
  { id: 'magma_arena', label: 'Magma Arena' },
  { id: 'storm_pier', label: 'Storm Pier' },
  { id: 'stone_courtyard', label: 'Courtyard' },
];

// Scratch math objects at module scope (zero GC inside animation loop)
const _scratchObj = new THREE.Object3D();
const _scratchColorA = new THREE.Color();
const _scratchColorB = new THREE.Color();
const _scratchPos = new THREE.Vector3();
const _scratchTarget = new THREE.Vector3();

interface ParticleDatum {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
  rotSpeed: number;
}

export const RobloxStage3D: React.FC<RobloxStage3DProps> = ({
  characters,
  stageState,
  onUpdateStage,
  onExportLua,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<'cast' | 'lighting' | 'motion' | 'vfx' | 'camera'>('lighting');
  const [webglLost, setWebglLost] = useState(false);

  const stageStateRef = useRef(stageState);
  stageStateRef.current = stageState;

  const charactersRef = useRef(characters);
  charactersRef.current = characters;

  const cameraGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  }>({
    pos: new THREE.Vector3(...CAMERA_PRESETS[stageState.cameraPreset].pos),
    target: new THREE.Vector3(...CAMERA_PRESETS[stageState.cameraPreset].target),
    active: false,
  });

  const exportShotRef = useRef<(() => void) | null>(null);

  // Trigger smooth camera preset glide when user changes preset
  useEffect(() => {
    const preset = CAMERA_PRESETS[stageState.cameraPreset];
    cameraGoalRef.current.pos.set(...preset.pos);
    cameraGoalRef.current.target.set(...preset.target);
    cameraGoalRef.current.active = true;
  }, [stageState.cameraPreset]);

  // Keyboard shortcut 'H' to toggle Cinema Zen mode dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Mount Three.js renderer and scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => setWebglLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initialRig = LIGHTING_RIG_PRESETS[stageStateRef.current.lightingPreset];
    scene.background = new THREE.Color(initialRig.bgHex);
    scene.fog = new THREE.FogExp2(initialRig.bgHex, initialRig.fogDensity);

    // Mandatory studio environment map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(stageStateRef.current.fov, width / height, 0.1, 120);
    const initCam = CAMERA_PRESETS[stageStateRef.current.cameraPreset];
    camera.position.set(...initCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.6;
    controls.maxDistance = 14;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });
    controls.update();

    // Three-point warm/cool studio lighting rig (1 shadow caster with tight frustum)
    const keyLight = new THREE.DirectionalLight(initialRig.keyColorHex, initialRig.keyIntensity);
    keyLight.position.set(...initialRig.keyPosition);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 25;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(
      initialRig.hemiSkyHex,
      initialRig.hemiGroundHex,
      initialRig.hemiIntensity
    );
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(initialRig.rimColorHex, initialRig.rimIntensity);
    rimLight.position.set(-4.5, 4.2, -5.5);
    scene.add(rimLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // Soft radial contact shadow disc directly beneath character (y = 0.015)
    const contactShadowTex = createContactShadowTexture();
    const contactShadowGeo = new THREE.CircleGeometry(1.15, 28);
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    scene.add(contactShadow);

    // Character & Diorama management
    let activeCharacterId = '';
    let activeExpression: ExpressionId = stageStateRef.current.expression;
    let activeDioramaId: EnvironmentDioramaId | '' = '';
    let activeRig: ArticulatedRobloxRig | null = null;
    let activeDiorama: BuiltDiorama | null = null;

    const syncSceneSubjects = () => {
      const st = stageStateRef.current;
      const charSpec =
        charactersRef.current.find((c) => c.id === st.characterId) ?? charactersRef.current[0];

      if (charSpec && charSpec.id !== activeCharacterId) {
        if (activeRig) {
          scene.remove(activeRig.root);
          activeRig.dispose();
        }
        activeRig = buildRobloxCharacterRig(charSpec, st.expression, maxAnisotropy);
        scene.add(activeRig.root);
        activeCharacterId = charSpec.id;
        activeExpression = st.expression;
      } else if (activeRig && charSpec && st.expression !== activeExpression) {
        drawRobloxFaceCanvas(activeRig.faceCanvas, charSpec.skinHex, st.expression);
        activeRig.faceTexture.needsUpdate = true;
        activeExpression = st.expression;
      }

      if (st.dioramaId !== activeDioramaId) {
        if (activeDiorama) {
          scene.remove(activeDiorama.group);
          activeDiorama.dispose();
        }
        activeDiorama = buildEnvironmentDiorama(st.dioramaId, maxAnisotropy);
        scene.add(activeDiorama.group);
        activeDioramaId = st.dioramaId;
      }
    };

    syncSceneSubjects();

    // Procedural VFX Particle System via InstancedMesh (110 pooled particles)
    const PARTICLE_COUNT = 110;
    const particleGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.1,
      emissive: '#FF6B1A',
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.88,
    });
    const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);

    const particles: ParticleDatum[] = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: (i / PARTICLE_COUNT) * 1.6,
      life: 1.2 + (i % 7) * 0.15,
      scale: 0.5,
      rotSpeed: (i % 2 === 0 ? 1 : -1) * 2.5,
    }));

    const respawnParticle = (p: ParticleDatum, vfx: VfxTypeId, idx: number) => {
      const seed = (idx * 73.13 + Math.random() * 100) % 1;
      const angle = seed * Math.PI * 2;
      const radius = 0.4 + Math.random() * 2.4;
      p.age = 0;

      if (vfx === 'fire_embers' || vfx === 'charring_burn') {
        p.x = Math.cos(angle) * radius * 0.8;
        p.y = 0.1 + Math.random() * 0.4;
        p.z = Math.sin(angle) * radius * 0.8;
        p.vx = (Math.random() - 0.5) * 0.8;
        p.vy = vfx === 'fire_embers' ? 2.2 + Math.random() * 2.4 : 0.9 + Math.random() * 1.1;
        p.vz = (Math.random() - 0.5) * 0.8;
        p.life = 1.1 + Math.random() * 0.9;
        p.scale = 0.45 + Math.random() * 0.65;
      } else if (vfx === 'water_splash' || vfx === 'bobbing_water') {
        p.x = Math.cos(angle) * (0.35 + Math.random() * 1.2);
        p.y = 0.12;
        p.z = Math.sin(angle) * (0.35 + Math.random() * 1.2);
        p.vx = Math.cos(angle) * (1.2 + Math.random() * 2.2);
        p.vy = vfx === 'water_splash' ? 2.8 + Math.random() * 2.5 : 0.6 + Math.random() * 0.7;
        p.vz = Math.sin(angle) * (1.2 + Math.random() * 2.2);
        p.life = 0.85 + Math.random() * 0.6;
        p.scale = 0.4 + Math.random() * 0.45;
      } else if (vfx === 'rock_shatter') {
        p.x = Math.cos(angle) * 0.6;
        p.y = 0.18;
        p.z = Math.sin(angle) * 0.6;
        p.vx = Math.cos(angle) * (2.5 + Math.random() * 3.0);
        p.vy = 3.6 + Math.random() * 3.2;
        p.vz = Math.sin(angle) * (2.5 + Math.random() * 3.0);
        p.life = 1.0 + Math.random() * 0.5;
        p.scale = 0.75 + Math.random() * 1.1;
      } else if (vfx === 'gas_smoke') {
        p.x = Math.cos(angle) * radius * 0.9;
        p.y = 0.2;
        p.z = Math.sin(angle) * radius * 0.9;
        p.vx = (Math.random() - 0.5) * 0.45;
        p.vy = 0.75 + Math.random() * 0.8;
        p.vz = (Math.random() - 0.5) * 0.45;
        p.life = 2.0 + Math.random() * 1.2;
        p.scale = 1.3 + Math.random() * 1.5;
      } else if (vfx === 'rain_storm') {
        p.x = (Math.random() - 0.5) * 9;
        p.y = 5.5 + Math.random() * 3.5;
        p.z = (Math.random() - 0.5) * 9;
        p.vx = -1.4;
        p.vy = -12.5;
        p.vz = -0.6;
        p.life = 0.65 + Math.random() * 0.35;
        p.scale = 0.28;
      }
    };

    let lastVfxMode: VfxTypeId = 'none';

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Export high-res PNG snapshot cleanly inside same draw tick
    exportShotRef.current = () => {
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `bloxforge-${stageStateRef.current.characterId}-${stageStateRef.current.lightingPreset}.png`;
      link.href = dataUrl;
      link.click();
    };

    const handleResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth || window.innerWidth;
      const h = mountRef.current.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Software-WebGL-safe frame pacing using afterDraw(tick)
    let frameId = 0;
    let disposed = false;
    let simTime = 0;
    let prevNow = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;

      const st = stageStateRef.current;
      if (st.playing) {
        simTime += dt;
      }

      syncSceneSubjects();

      // Smooth exponential damping for lighting shifts
      const targetRig = LIGHTING_RIG_PRESETS[st.lightingPreset];
      const dampLight = 1 - Math.exp(-5.5 * dt);

      _scratchColorA.set(targetRig.keyColorHex);
      keyLight.color.lerp(_scratchColorA, dampLight);
      keyLight.intensity = THREE.MathUtils.lerp(keyLight.intensity, targetRig.keyIntensity, dampLight);
      _scratchPos.set(...targetRig.keyPosition);
      keyLight.position.lerp(_scratchPos, dampLight);

      _scratchColorA.set(targetRig.hemiSkyHex);
      hemiLight.color.lerp(_scratchColorA, dampLight);
      _scratchColorB.set(targetRig.hemiGroundHex);
      hemiLight.groundColor.lerp(_scratchColorB, dampLight);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, targetRig.hemiIntensity, dampLight);

      _scratchColorA.set(targetRig.rimColorHex);
      rimLight.color.lerp(_scratchColorA, dampLight);
      rimLight.intensity = THREE.MathUtils.lerp(rimLight.intensity, targetRig.rimIntensity, dampLight);

      _scratchColorA.set(targetRig.bgHex);
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(_scratchColorA, dampLight);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(_scratchColorA, dampLight);
        scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, targetRig.fogDensity, dampLight);
      }
      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        renderer.toneMappingExposure,
        targetRig.exposure,
        dampLight
      );

      // Smooth FOV damping
      if (Math.abs(camera.fov - st.fov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, st.fov, 1 - Math.exp(-7 * dt));
        camera.updateProjectionMatrix();
      }

      // Smooth Camera Preset transition (yields immediately when OrbitControls starts)
      if (cameraGoalRef.current.active) {
        const camAlpha = 1 - Math.exp(-6 * dt);
        camera.position.lerp(cameraGoalRef.current.pos, camAlpha);
        controls.target.lerp(cameraGoalRef.current.target, camAlpha);
        if (
          camera.position.distanceTo(cameraGoalRef.current.pos) < 0.03 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.03
        ) {
          cameraGoalRef.current.active = false;
        }
      }
      controls.update();

      // Character Pose, Limb Choreography, Bobbing, Hair Flow & Exploded View
      if (activeRig) {
        const t = simTime;
        const pose = st.pose;
        const bobBonus = st.vfx === 'bobbing_water' ? Math.sin(t * 4.5) * 0.14 : 0;

        let hipY = 1.16 + Math.sin(t * 2.2) * 0.03 + bobBonus;
        let torsoRotX = 0;
        let torsoRotY = 0;
        let headRotY = Math.sin(t * 1.1) * 0.08;
        let headRotX = Math.sin(t * 1.6) * 0.04;
        let lArmX = Math.sin(t * 2.2) * 0.08;
        let rArmX = -Math.sin(t * 2.2) * 0.08;
        let lArmZ = 0.06;
        let rArmZ = -0.06;
        let lLegX = 0;
        let rLegX = 0;

        if (pose === 'dramatic_turn') {
          torsoRotY = -0.45 + Math.sin(t * 1.4) * 0.15;
          headRotY = 0.58;
          headRotX = -0.12;
          rArmX = -0.75;
          lArmX = 0.18;
        } else if (pose === 'sprint_chase') {
          hipY = 1.18 + Math.abs(Math.sin(t * 8.5)) * 0.14 + bobBonus;
          torsoRotX = 0.24;
          lLegX = Math.sin(t * 8.5) * 0.92;
          rLegX = -Math.sin(t * 8.5) * 0.92;
          lArmX = -Math.sin(t * 8.5) * 1.05;
          rArmX = Math.sin(t * 8.5) * 1.05;
          headRotX = -0.14;
        } else if (pose === 'knockback_fall') {
          hipY = 1.08 + Math.sin(t * 4.2) * 0.06 + bobBonus;
          torsoRotX = -0.42;
          headRotX = -0.25;
          lArmX = -1.35;
          rArmX = -1.15;
          lArmZ = 0.45;
          rArmZ = -0.45;
          lLegX = -0.35;
          rLegX = 0.28;
        } else if (pose === 'victory_fist') {
          torsoRotY = 0.18;
          rArmX = -2.35 + Math.sin(t * 3.5) * 0.1;
          rArmZ = -0.25;
          lArmX = 0.25;
          headRotX = -0.15;
        } else if (pose === 'fear_recoil') {
          torsoRotX = -0.18;
          torsoRotY = 0.22;
          headRotY = -0.28;
          lArmX = -1.1;
          rArmX = -1.18;
          lArmZ = 0.3;
          rArmZ = -0.3;
          lLegX = -0.24;
          rLegX = 0.24;
        }

        const k = 1 - Math.exp(-10 * dt);
        activeRig.hips.position.y = THREE.MathUtils.lerp(activeRig.hips.position.y, hipY, k);
        activeRig.torsoGroup.rotation.x = THREE.MathUtils.lerp(activeRig.torsoGroup.rotation.x, torsoRotX, k);
        activeRig.torsoGroup.rotation.y = THREE.MathUtils.lerp(activeRig.torsoGroup.rotation.y, torsoRotY, k);
        activeRig.headGroup.rotation.x = THREE.MathUtils.lerp(activeRig.headGroup.rotation.x, headRotX, k);
        activeRig.headGroup.rotation.y = THREE.MathUtils.lerp(activeRig.headGroup.rotation.y, headRotY, k);
        activeRig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(activeRig.leftArmPivot.rotation.x, lArmX, k);
        activeRig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(activeRig.rightArmPivot.rotation.x, rArmX, k);
        activeRig.leftArmPivot.rotation.z = THREE.MathUtils.lerp(activeRig.leftArmPivot.rotation.z, lArmZ, k);
        activeRig.rightArmPivot.rotation.z = THREE.MathUtils.lerp(activeRig.rightArmPivot.rotation.z, rArmZ, k);
        activeRig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(activeRig.leftLegPivot.rotation.x, lLegX, k);
        activeRig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(activeRig.rightLegPivot.rotation.x, rLegX, k);

        // Secondary Hair Flow lag driven by wind & movement
        const windAmp = 0.05 + st.hairWind * 0.22;
        for (let i = 0; i < activeRig.hairStrands.length; i++) {
          const strand = activeRig.hairStrands[i];
          strand.rotation.x = Math.sin(t * 4.2 + i * 0.65) * windAmp;
          strand.rotation.z = Math.cos(t * 3.4 + i * 0.85) * windAmp * 0.7;
        }

        // Exploded inspection separation (smoothly damped)
        for (const item of activeRig.partsForExplode) {
          _scratchTarget.copy(item.basePos).addScaledVector(item.explodeOffset, st.explodedView);
          item.obj.position.lerp(_scratchTarget, k);
        }

        // Diorama bobbing / puddle ripple
        if (activeDiorama?.waterMesh) {
          activeDiorama.waterMesh.position.y =
            (st.dioramaId === 'storm_pier' ? 0.04 : 0.022) + Math.sin(t * 2.8) * 0.012;
        }
      }

      // VFX Particle System update
      const vfx = st.vfx;
      if (vfx !== lastVfxMode) {
        lastVfxMode = vfx;
        if (vfx === 'fire_embers') {
          particleMat.color.set('#FDE047');
          particleMat.emissive.set('#FF5500');
          particleMat.emissiveIntensity = 2.4;
          particleMat.opacity = 0.92;
        } else if (vfx === 'water_splash' || vfx === 'bobbing_water') {
          particleMat.color.set('#BAE6FD');
          particleMat.emissive.set('#0EA5E9');
          particleMat.emissiveIntensity = 0.45;
          particleMat.opacity = 0.75;
        } else if (vfx === 'rock_shatter') {
          particleMat.color.set('#64748B');
          particleMat.emissive.set('#1E293B');
          particleMat.emissiveIntensity = 0.1;
          particleMat.opacity = 1.0;
        } else if (vfx === 'gas_smoke') {
          particleMat.color.set('#94A3B8');
          particleMat.emissive.set('#334155');
          particleMat.emissiveIntensity = 0.08;
          particleMat.opacity = 0.36;
        } else if (vfx === 'charring_burn') {
          particleMat.color.set('#EA580C');
          particleMat.emissive.set('#DC2626');
          particleMat.emissiveIntensity = 2.0;
          particleMat.opacity = 0.85;
        } else if (vfx === 'rain_storm') {
          particleMat.color.set('#E0F2FE');
          particleMat.emissive.set('#38BDF8');
          particleMat.emissiveIntensity = 0.35;
          particleMat.opacity = 0.55;
        }
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          respawnParticle(particles[i], vfx, i);
          particles[i].age = (i / PARTICLE_COUNT) * particles[i].life;
        }
      }

      particleMesh.visible = vfx !== 'none';
      if (vfx !== 'none') {
        const grav =
          vfx === 'rock_shatter'
            ? -12.5
            : vfx === 'water_splash'
            ? -9.8
            : vfx === 'fire_embers' || vfx === 'charring_burn' || vfx === 'gas_smoke'
            ? 0.8
            : 0;

        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const p = particles[i];
          if (st.playing) {
            p.age += dt;
            if (p.age >= p.life || p.y < 0.04) {
              respawnParticle(p, vfx, i);
            } else {
              p.vy += grav * dt;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              p.z += p.vz * dt;
            }
          }
          const lifeRatio = Math.max(0, 1 - p.age / p.life);
          const s =
            vfx === 'gas_smoke'
              ? p.scale * (0.6 + (1 - lifeRatio) * 1.4)
              : vfx === 'rain_storm'
              ? 0.2
              : p.scale * lifeRatio;

          _scratchObj.position.set(p.x, p.y, p.z);
          if (vfx === 'rain_storm') {
            _scratchObj.rotation.set(0, 0, -0.14);
            _scratchObj.scale.set(0.16, 4.6, 0.16);
          } else {
            _scratchObj.rotation.set(p.age * p.rotSpeed, p.age * 1.4, 0);
            _scratchObj.scale.setScalar(Math.max(0.01, s));
          }
          _scratchObj.updateMatrix();
          particleMesh.setMatrixAt(i, _scratchObj.matrix);
        }
        particleMesh.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      activeRig?.dispose();
      activeDiorama?.dispose();
      contactShadowGeo.dispose();
      contactShadowMat.dispose();
      contactShadowTex.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const activeChar = characters.find((c) => c.id === stageState.characterId) ?? characters[0];
  const activeLighting = LIGHTING_RIG_PRESETS[stageState.lightingPreset];

  return (
    <section
      className="relative w-full h-full overflow-hidden bg-[#0B0D11]"
      data-testid="roblox-3d-stage"
      data-stage-character={stageState.characterId}
      data-stage-lighting={stageState.lightingPreset}
      data-stage-vfx={stageState.vfx}
      data-stage-expression={stageState.expression}
      data-stage-pose={stageState.pose}
    >
      {/* Isolated empty mount container for WebGLRenderer */}
      <div ref={mountRef} className="w-full h-full" />

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B0D11] z-30">
          <div className="text-center max-w-md px-6">
            <h2 className="text-lg font-semibold text-slate-100">WebGL Context Interrupted</h2>
            <p className="text-sm text-slate-400 mt-2">
              Your graphics driver reset the 3D viewport. Reload the page to restore the Roblox cinema stage.
            </p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Scene Spec Overlay (solid dark rgba, NO backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-md">
        <div className="pointer-events-auto inline-flex flex-col gap-1 px-4 py-2.5 rounded-lg bg-[#11151E]/92 border border-slate-700/70">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-slate-100">{activeChar?.name}</span>
            <span aria-hidden="true">·</span>
            <span>{activeLighting.label}</span>
          </div>
          <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-slate-400">
            <span>{activeLighting.kelvin}K</span>
            <span aria-hidden="true">/</span>
            <span>FOV {stageState.fov}°</span>
            <span aria-hidden="true">/</span>
            <span>Exp {activeLighting.exposure.toFixed(2)}</span>
            <span aria-hidden="true">/</span>
            <span>VFX: {VFX_OPTIONS.find((v) => v.id === stageState.vfx)?.label}</span>
          </div>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion, solid rgba surface) */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center">
        <div
          className="pointer-events-auto flex flex-col items-center w-full max-w-[960px] transition-transform duration-200"
          style={{ transform: dockOpen ? 'translateY(0)' : 'translateY(calc(100% - 34px))' }}
        >
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          aria-expanded={dockOpen}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-t-lg bg-[#121620] border border-b-0 border-slate-700/80 text-xs font-medium text-slate-200 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls (H)' : 'Show Controls (H)'}
        </button>

        <div className="w-full rounded-xl rounded-tl-xl bg-[#11151E]/96 border border-slate-700/80 shadow-2xl px-4 py-3">
          {/* Compact Dock Tab Strip + Transport */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-800">
            <div className="flex items-center gap-1 overflow-x-auto">
              {[
                { id: 'lighting' as const, label: 'Lighting Shifts', icon: Sun },
                { id: 'cast' as const, label: 'Characters & Sets', icon: User },
                { id: 'motion' as const, label: 'Face & Motion', icon: Sliders },
                { id: 'vfx' as const, label: 'VFX Lab', icon: Flame },
                { id: 'camera' as const, label: 'Camera & Export', icon: Camera },
              ].map((t) => {
                const Icon = t.icon;
                const active = dockTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDockTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onUpdateStage({ playing: !stageState.playing })}
                aria-label={stageState.playing ? 'Pause animation' : 'Play animation'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
              >
                {stageState.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {stageState.playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => exportShotRef.current?.()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Render PNG
              </button>
              <button
                type="button"
                onClick={onExportLua}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Export Luau
              </button>
            </div>
          </div>

          {/* Dock Tab Body */}
          {dockTab === 'lighting' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(Object.keys(LIGHTING_RIG_PRESETS) as LightingPresetId[]).map((presetId) => {
                  const p = LIGHTING_RIG_PRESETS[presetId];
                  const selected = stageState.lightingPreset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => onUpdateStage({ lightingPreset: presetId })}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'bg-slate-800 border-amber-500 text-white'
                          : 'bg-[#171B26] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: p.keyColorHex }}
                      />
                      {p.label}
                      <span className="font-mono text-[11px] text-slate-400">{p.kelvin}K</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-400">{activeLighting.occasion}</p>
            </div>
          )}

          {dockTab === 'cast' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-1.5">Saved Roblox 3D Characters</div>
                <div className="flex flex-wrap gap-1.5">
                  {characters.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() =>
                        onUpdateStage({
                          characterId: ch.id,
                          expression: ch.defaultExpression,
                          pose: ch.defaultPose,
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        stageState.characterId === ch.id
                          ? 'bg-slate-800 border-amber-500 text-white'
                          : 'bg-[#171B26] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {ch.name.split(' (')[0]}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-1.5">Realistic PBR Set Diorama</div>
                <div className="flex flex-wrap gap-1.5">
                  {DIORAMA_OPTIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onUpdateStage({ dioramaId: d.id })}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        stageState.dioramaId === d.id
                          ? 'bg-slate-800 border-sky-400 text-white'
                          : 'bg-[#171B26] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {dockTab === 'motion' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-1.5">Facial Expression Swap</div>
                <div className="flex flex-wrap gap-1">
                  {EXPRESSION_OPTIONS.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => onUpdateStage({ expression: ex.id })}
                      className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer whitespace-nowrap ${
                        stageState.expression === ex.id
                          ? 'bg-slate-800 border-amber-500 text-white'
                          : 'bg-[#171B26] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-1.5">Limb & Body Action</div>
                <div className="flex flex-wrap gap-1">
                  {POSE_OPTIONS.map((po) => (
                    <button
                      key={po.id}
                      type="button"
                      onClick={() => onUpdateStage({ pose: po.id })}
                      className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer whitespace-nowrap ${
                        stageState.pose === po.id
                          ? 'bg-slate-800 border-sky-400 text-white'
                          : 'bg-[#171B26] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {po.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="flex items-center justify-between text-[11px] font-medium text-slate-400 mb-1.5">
                  <span>Hair Flow Wind Force</span>
                  <span className="font-mono text-slate-200">{Math.round(stageState.hairWind * 100)}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={stageState.hairWind}
                  onChange={(e) => onUpdateStage({ hairWind: Number(e.target.value) })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {dockTab === 'vfx' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {VFX_OPTIONS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onUpdateStage({ vfx: v.id })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    stageState.vfx === v.id
                      ? 'bg-slate-800 border-amber-500 text-white'
                      : 'bg-[#171B26] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}

          {dockTab === 'camera' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(CAMERA_PRESETS) as StageState['cameraPreset'][]).map((camKey) => (
                  <button
                    key={camKey}
                    type="button"
                    onClick={() => onUpdateStage({ cameraPreset: camKey })}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap ${
                      stageState.cameraPreset === camKey
                        ? 'bg-slate-800 border-amber-500 text-white'
                        : 'bg-[#171B26] border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {CAMERA_PRESETS[camKey].label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onUpdateStage({ cameraPreset: 'hero', fov: 44, explodedView: 0 })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-slate-400 hover:text-white bg-[#171B26] border border-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
              <div>
                <label className="flex items-center justify-between text-[11px] font-medium text-slate-400 mb-1">
                  <span>Camera Lens FOV</span>
                  <span className="font-mono text-slate-200">{stageState.fov}°</span>
                </label>
                <input
                  type="range"
                  min={22}
                  max={78}
                  step={1}
                  value={stageState.fov}
                  onChange={(e) => onUpdateStage({ fov: Number(e.target.value) })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>
              <div>
                <label className="flex items-center justify-between text-[11px] font-medium text-slate-400 mb-1">
                  <span>Rig Exploded Inspection</span>
                  <span className="font-mono text-slate-200">{Math.round(stageState.explodedView * 100)}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={stageState.explodedView}
                  onChange={(e) => onUpdateStage({ explodedView: Number(e.target.value) })}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    </section>
  );
};
