import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { PROVENANCE_LABELS, RegionDataset } from '../../types/insar';

interface Urban3DModuleProps {
  region: RegionDataset;
}

type CompareMode = 'after' | 'before' | 'split';
type CameraPreset = 'isometric' | 'top' | 'street' | 'hotspot';

interface InspectedSector {
  label: string;
  xMeters: number;
  zMeters: number;
  velocityMmYr: number;
  cumulativeMm: number;
}

// Pre-allocated math helpers outside render loop
const _tmpColor = new THREE.Color();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function createWindowFacadeTexture(accentHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#131f33';
    ctx.fillRect(0, 0, 256, 512);

    // Subtle structural mullion bands
    for (let y = 12; y < 500; y += 22) {
      ctx.fillStyle = '#0c1525';
      ctx.fillRect(0, y, 256, 4);
      for (let x = 10; x < 246; x += 24) {
        const lit = Math.sin(x * 0.7 + y * 0.35) > -0.15;
        ctx.fillStyle = lit ? accentHex : '#1b2c46';
        ctx.globalAlpha = lit ? 0.42 : 0.65;
        ctx.fillRect(x, y + 6, 16, 11);
      }
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#101827';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(12, 256);
    ctx.moveTo(244, 0);
    ctx.lineTo(244, 256);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([18, 18]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function mapVelocityToHeatmapColor(normSubsidence: number, target: THREE.Color): THREE.Color {
  // normSubsidence in [0, 1] where 0 = stable, 1 = peak subsidence bowl
  const t = THREE.MathUtils.clamp(normSubsidence, 0, 1);
  if (t < 0.25) {
    // Emerald (#10B981) -> Cyan (#06B6D4)
    target.setRGB(
      THREE.MathUtils.lerp(0.06, 0.02, t / 0.25),
      THREE.MathUtils.lerp(0.45, 0.65, t / 0.25),
      THREE.MathUtils.lerp(0.38, 0.78, t / 0.25)
    );
  } else if (t < 0.55) {
    // Cyan -> Amber (#F59E0B)
    const k = (t - 0.25) / 0.3;
    target.setRGB(
      THREE.MathUtils.lerp(0.02, 0.96, k),
      THREE.MathUtils.lerp(0.65, 0.62, k),
      THREE.MathUtils.lerp(0.78, 0.04, k)
    );
  } else {
    // Amber -> Crimson (#EF4444)
    const k = (t - 0.55) / 0.45;
    target.setRGB(
      THREE.MathUtils.lerp(0.96, 0.94, k),
      THREE.MathUtils.lerp(0.62, 0.22, k),
      THREE.MathUtils.lerp(0.04, 0.24, k)
    );
  }
  return target;
}

export const Urban3DModule: React.FC<Urban3DModuleProps> = ({ region }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [exaggeration, setExaggeration] = useState<number>(18);
  const [compareMode, setCompareMode] = useState<CompareMode>('after');
  const [epochProgress, setEpochProgress] = useState<number>(100);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [showWireframe, setShowWireframe] = useState<boolean>(false);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<CameraPreset>('isometric');
  const [inspected, setInspected] = useState<InspectedSector | null>(null);

  // Compute deterministic subsidence Gaussian bowls derived directly from active region hotspots/stations
  const bowls = useMemo(() => {
    const lats = region.points.map((p) => p.lat);
    const lngs = region.points.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const spanLat = Math.max(0.02, maxLat - minLat);
    const spanLng = Math.max(0.02, maxLng - minLng);

    const worstVel = Math.min(-10, ...region.points.map((p) => p.velocityVerticalMmYr));

    return region.hotspots.slice(0, 3).map((hs, idx) => {
      const nx = ((hs.lng - minLng) / spanLng - 0.5) * 44;
      const nz = (0.5 - (hs.lat - minLat) / spanLat) * 44;
      return {
        x: THREE.MathUtils.clamp(nx, -20, 20),
        z: THREE.MathUtils.clamp(nz, -20, 20),
        radius: 13 + idx * 2.5,
        strength: Math.abs(hs.maxVelocityMmYr / worstVel),
        maxVelocity: hs.maxVelocityMmYr,
        maxCumulative: hs.maxCumulativeMm,
        name: hs.name,
      };
    });
  }, [region]);

  const maxRegionVel = useMemo(
    () => Math.min(-10, ...region.points.map((p) => p.velocityVerticalMmYr)),
    [region]
  );

  // Mutable ref holding live UI parameters so the WebGL scene never tears down on slider changes
  const paramsRef = useRef({
    exaggeration,
    compareMode,
    epochProgress,
    showHeatmap,
    showWireframe,
    bowls,
    maxRegionVel,
  });

  const sceneApiRef = useRef<{
    updateDeformation: () => void;
    flyToPreset: (preset: CameraPreset) => void;
  } | null>(null);

  useEffect(() => {
    paramsRef.current = {
      exaggeration,
      compareMode,
      epochProgress,
      showHeatmap,
      showWireframe,
      bowls,
      maxRegionVel,
    };
    sceneApiRef.current?.updateDeformation();
  }, [exaggeration, compareMode, epochProgress, showHeatmap, showWireframe, bowls, maxRegionVel]);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL detection per Three.js skill
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 580;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b14);
    scene.fog = new THREE.FogExp2(0x060b14, 0.0095);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 320);
    camera.position.set(44, 34, 46);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Mandatory Studio Environment Reflection
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Balanced 3-Point + Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0b1220, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(36, 54, 28);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -46;
      keyLight.shadow.camera.right = 46;
      keyLight.shadow.camera.top = 46;
      keyLight.shadow.camera.bottom = -46;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.8);
    rimLight.position.set(-40, 22, -36);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = 14;
    controls.maxDistance = 115;
    controls.target.set(0, 0, 0);

    // Evaluate ground deformation height & normalized subsidence at world (x, z)
    const evalDeformationAt = (x: number, z: number) => {
      const { exaggeration: ex, compareMode: mode, epochProgress: prog, bowls: curBowls } =
        paramsRef.current;

      const timeFactor =
        mode === 'before'
          ? 0
          : mode === 'split'
            ? x < 0
              ? 0
              : prog / 100
            : prog / 100;

      let normSub = 0;
      for (let i = 0; i < curBowls.length; i++) {
        const b = curBowls[i];
        const dx = x - b.x;
        const dz = z - b.z;
        const d2 = dx * dx + dz * dz;
        normSub += b.strength * Math.exp(-d2 / (2 * b.radius * b.radius));
      }
      normSub = Math.min(1, normSub);
      const effectiveSub = normSub * timeFactor;
      const depthY = -effectiveSub * (ex * 0.24);
      return { depthY, effectiveSub, rawNormSub: normSub };
    };

    // 1. Deformable Urban Ground Surface Mesh (72x72 subdivisions)
    const terrainSize = 84;
    const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, 68, 68);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colorArray = new Float32Array(posAttr.count * 3);
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.12,
      wireframe: false,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = !isSoftwareGl;
    scene.add(terrainMesh);

    // Extended outer horizon plane so outdoor perimeter fades naturally into fog
    const outerGroundGeo = new THREE.RingGeometry(42, 160, 48);
    outerGroundGeo.rotateX(-Math.PI / 2);
    const outerGroundMat = new THREE.MeshStandardMaterial({
      color: 0x07101f,
      roughness: 0.92,
      metalness: 0.05,
    });
    const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
    outerGround.position.y = -0.15;
    scene.add(outerGround);

    // Subtle geospatial grid lines sitting above terrain with polygonOffset
    const gridHelper = new THREE.GridHelper(terrainSize, 28, 0x1e3a5f, 0x102138);
    gridHelper.position.y = 0.06;
    scene.add(gridHelper);

    // Temporal Split Divider Plane (only visible in 'split' before/after comparison mode)
    const splitPlaneGeo = new THREE.PlaneGeometry(0.18, 18);
    const splitPlaneMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const splitDivider = new THREE.Mesh(
      new THREE.PlaneGeometry(terrainSize, 12),
      splitPlaneMat
    );
    splitDivider.rotation.y = Math.PI / 2;
    splitDivider.position.set(0, 4.5, 0);
    splitDivider.visible = false;
    scene.add(splitDivider);
    splitPlaneGeo.dispose();

    // 2. Road Network Strips (Deformable arterial corridors)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const roadTex = createRoadTexture(maxAniso);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.85,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const roadMeshes: THREE.Mesh[] = [];
    const roadOffsets = [-18, 0, 18];
    roadOffsets.forEach((offset) => {
      // North-South Avenue
      const nsGeo = new THREE.PlaneGeometry(3.2, terrainSize - 4, 2, 48);
      nsGeo.rotateX(-Math.PI / 2);
      const nsMesh = new THREE.Mesh(nsGeo, roadMat);
      nsMesh.position.set(offset, 0.08, 0);
      nsMesh.userData = { axis: 'ns', offset };
      scene.add(nsMesh);
      roadMeshes.push(nsMesh);

      // East-West Avenue
      const ewGeo = new THREE.PlaneGeometry(terrainSize - 4, 3.2, 48, 2);
      ewGeo.rotateX(-Math.PI / 2);
      const ewMesh = new THREE.Mesh(ewGeo, roadMat);
      ewMesh.position.set(0, 0.09, offset);
      ewMesh.userData = { axis: 'ew', offset };
      scene.add(ewMesh);
      roadMeshes.push(ewMesh);
    });

    // 3. Composite 3-to-6 Part Procedural Urban Buildings (THREE.Group, grounded bottom-center)
    const facadeTexCyan = createWindowFacadeTexture('#38bdf8', maxAniso);
    const facadeTexEmerald = createWindowFacadeTexture('#34d399', maxAniso);
    const podiumMat = new THREE.MeshStandardMaterial({
      color: 0x1e2d44,
      roughness: 0.72,
      metalness: 0.18,
    });
    const glassMatCyan = new THREE.MeshStandardMaterial({
      map: facadeTexCyan,
      roughness: 0.24,
      metalness: 0.65,
    });
    const glassMatEmerald = new THREE.MeshStandardMaterial({
      map: facadeTexEmerald,
      roughness: 0.28,
      metalness: 0.58,
    });
    const roofCapMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.55,
      metalness: 0.45,
    });
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.2,
      metalness: 0.9,
    });

    interface BuildingRecord {
      group: THREE.Group;
      x: number;
      z: number;
      label: string;
    }

    const buildings: BuildingRecord[] = [];
    const clickableProxies: THREE.Mesh[] = [];
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    const blockCenters = [-27, -9, 9, 27];
    let bIndex = 1;

    blockCenters.forEach((bx, bi) => {
      blockCenters.forEach((bz, bj) => {
        // Place 2–3 varied composite buildings per urban city block
        const subSlots = [
          { dx: -3.6, dz: -3.2 },
          { dx: 3.4, dz: -2.6 },
          { dx: -0.4, dz: 3.5 },
        ];
        subSlots.forEach((slot, si) => {
          const seed = (bi + 1) * 31 + (bj + 1) * 17 + si * 7;
          const x = bx + slot.dx;
          const z = bz + slot.dz;

          const baseW = 2.4 + ((seed * 13) % 10) * 0.18;
          const baseD = 2.4 + ((seed * 19) % 10) * 0.16;
          const isHighRise = (seed % 5) === 0 || (Math.abs(bx) < 15 && Math.abs(bz) < 15 && si === 0);
          const towerH = isHighRise
            ? 8.5 + (seed % 7) * 1.4
            : 2.8 + (seed % 5) * 0.95;

          const group = new THREE.Group();
          group.position.set(x, 0, z);

          // Part 1: Architectural Podium Base (bottom-center grounded at y=0)
          const podiumH = Math.min(1.4, towerH * 0.25);
          const podium = new THREE.Mesh(
            new THREE.BoxGeometry(baseW * 1.12, podiumH, baseD * 1.12),
            podiumMat
          );
          podium.position.y = podiumH / 2;
          podium.castShadow = !isSoftwareGl;
          podium.receiveShadow = !isSoftwareGl;
          group.add(podium);

          // Part 2: Main Facade Tower Shaft
          const shaftH = towerH - podiumH;
          const shaft = new THREE.Mesh(
            new THREE.BoxGeometry(baseW, shaftH, baseD),
            seed % 3 === 0 ? glassMatEmerald : glassMatCyan
          );
          shaft.position.y = podiumH + shaftH / 2;
          shaft.castShadow = !isSoftwareGl;
          shaft.receiveShadow = !isSoftwareGl;
          group.add(shaft);

          // Part 3: Stepped Roof Crown / Parapet Trim
          const crownH = 0.45;
          const crown = new THREE.Mesh(
            new THREE.BoxGeometry(baseW * 0.84, crownH, baseD * 0.84),
            roofCapMat
          );
          crown.position.y = towerH + crownH / 2;
          group.add(crown);

          // Part 4: Rooftop HVAC / Mechanical Penthouse
          const hvac = new THREE.Mesh(
            new THREE.BoxGeometry(baseW * 0.36, 0.55, baseD * 0.36),
            podiumMat
          );
          hvac.position.set(baseW * 0.12, towerH + crownH + 0.275, -baseD * 0.1);
          group.add(hvac);

          // Part 5 (High-rises): Telecommunications Spire
          if (isHighRise) {
            const spire = new THREE.Mesh(
              new THREE.CylinderGeometry(0.04, 0.1, 2.2, 6),
              spireMat
            );
            spire.position.set(-baseW * 0.12, towerH + crownH + 1.1, baseD * 0.1);
            group.add(spire);
          }

          // Invisible proxy box for ultra-fast raycasting
          const label = `Urban Block ${String.fromCharCode(65 + bi)}${bj + 1} · Structure #${bIndex}`;
          const proxy = new THREE.Mesh(
            new THREE.BoxGeometry(baseW * 1.15, towerH + 1, baseD * 1.15),
            proxyMat
          );
          proxy.position.y = (towerH + 1) / 2;
          proxy.userData = { x, z, label };
          group.add(proxy);
          clickableProxies.push(proxy);

          scene.add(group);
          buildings.push({ group, x, z, label });
          bIndex++;
        });
      });
    });

    // Update geometry vertices, heatmap vertex colors, roads, and seated building elevations
    const updateDeformationGeometry = () => {
      const { showHeatmap: heat, showWireframe: wire, compareMode: mode } = paramsRef.current;
      terrainMat.wireframe = wire;
      splitDivider.visible = mode === 'split';

      const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
      const tCol = terrainGeo.attributes.color as THREE.BufferAttribute;

      for (let i = 0; i < tPos.count; i++) {
        const vx = tPos.getX(i);
        const vz = tPos.getZ(i);
        const { depthY, effectiveSub } = evalDeformationAt(vx, vz);
        tPos.setY(i, depthY);

        if (heat) {
          mapVelocityToHeatmapColor(effectiveSub, _tmpColor);
          tCol.setXYZ(i, _tmpColor.r, _tmpColor.g, _tmpColor.b);
        } else {
          tCol.setXYZ(i, 0.09, 0.15, 0.24);
        }
      }
      tPos.needsUpdate = true;
      tCol.needsUpdate = true;
      terrainGeo.computeVertexNormals();

      // Conform roads smoothly onto deformed ground
      roadMeshes.forEach((rm) => {
        const rPos = rm.geometry.attributes.position as THREE.BufferAttribute;
        const { axis, offset } = rm.userData as { axis: 'ns' | 'ew'; offset: number };
        for (let i = 0; i < rPos.count; i++) {
          const lx = rPos.getX(i);
          const lz = rPos.getZ(i);
          const wx = axis === 'ns' ? lx + offset : lx;
          const wz = axis === 'ew' ? lz + offset : lz;
          const { depthY } = evalDeformationAt(wx, wz);
          rPos.setY(i, depthY);
        }
        rPos.needsUpdate = true;
      });

      // Seat every composite building flush on local ground + subtle differential tilt
      buildings.forEach((b) => {
        const { depthY } = evalDeformationAt(b.x, b.z);
        const hRight = evalDeformationAt(b.x + 1.5, b.z).depthY;
        const hFwd = evalDeformationAt(b.x, b.z + 1.5).depthY;
        b.group.position.y = depthY;
        b.group.rotation.z = THREE.MathUtils.clamp((hRight - depthY) * 0.08, -0.14, 0.14);
        b.group.rotation.x = THREE.MathUtils.clamp((depthY - hFwd) * 0.08, -0.14, 0.14);
      });
    };

    // On-demand render scheduler with software-WebGL fenceSync pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let animatingCamera = false;
    let lastClockTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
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

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        const dt = Math.min(0.05, (now - lastClockTime) / 1000);
        lastClockTime = now;
        renderDirty = false;

        if (animatingCamera) {
          const factor = 1 - Math.exp(-6.5 * dt);
          camera.position.lerp(_targetCamPos, factor);
          controls.target.lerp(_targetLookAt, factor);
          if (
            camera.position.distanceTo(_targetCamPos) < 0.15 &&
            controls.target.distanceTo(_targetLookAt) < 0.15
          ) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            animatingCamera = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    // Cancel camera fly transition immediately on user drag/wheel
    const onControlStart = () => {
      animatingCamera = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Raycast click to inspect urban building local subsidence
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(clickableProxies, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const { x, z, label } = hitObj.userData as { x: number; z: number; label: string };
        const { rawNormSub } = evalDeformationAt(x, z);
        const estVel = Number((rawNormSub * paramsRef.current.maxRegionVel).toFixed(1));
        const estCum = Number((estVel * 3.8).toFixed(1));
        setInspected({
          label,
          xMeters: Math.round(x * 45),
          zMeters: Math.round(z * 45),
          velocityMmYr: estVel,
          cumulativeMm: estCum,
        });
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp viewport sizing
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    // Expose imperative update & camera preset flyTo hooks
    sceneApiRef.current = {
      updateDeformation: () => {
        updateDeformationGeometry();
        requestRender();
      },
      flyToPreset: (preset: CameraPreset) => {
        const primaryBowl = paramsRef.current.bowls[0] ?? { x: 0, z: 0 };
        if (preset === 'isometric') {
          _targetCamPos.set(44, 34, 46);
          _targetLookAt.set(0, 0, 0);
        } else if (preset === 'top') {
          _targetCamPos.set(0.1, 74, 0.1);
          _targetLookAt.set(0, 0, 0);
        } else if (preset === 'street') {
          _targetCamPos.set(18, 9.5, 34);
          _targetLookAt.set(0, 1.5, -10);
        } else {
          _targetCamPos.set(primaryBowl.x + 22, 18, primaryBowl.z + 24);
          _targetLookAt.set(primaryBowl.x, -2, primaryBowl.z);
        }
        animatingCamera = true;
        lastClockTime = performance.now();
        requestRender();
      },
    };

    // Initial deformation build + shader pre-warm (skipped on software GL)
    updateDeformationGeometry();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      facadeTexCyan.dispose();
      facadeTexEmerald.dispose();
      roadTex.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  const handlePreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    sceneApiRef.current?.flyToPreset(preset);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Full-Presence Unobstructed 3D Urban Viewport */}
      <div className="relative h-[640px] w-full overflow-hidden rounded-xl border border-[#192840] bg-[#060B14]">
        {/* Isolated WebGL Mount Container */}
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

        {/* Minimal Top-Left Scene Spec Header (Solid/RGBA — No backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-md rounded-lg border border-[#1E3250] bg-[#060B14]/92 px-4 py-3">
          <div className="font-mono text-[11px] text-cyan-400">
            3D Urban Subsidence Model · {PROVENANCE_LABELS[region.provenance].short}
          </div>
          <div className="mt-0.5 font-display text-sm font-semibold text-slate-100">
            {region.name} — Spatial Deformation Mesh
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-400">
            Peak Velocity: {maxRegionVel.toFixed(1)} mm/yr · Scale: {exaggeration}× · Mode:{' '}
            {compareMode === 'before'
              ? 'Baseline (Before)'
              : compareMode === 'split'
                ? 'Before | After Split'
                : `Latest (${epochProgress}%)`}
          </div>
          {inspected && (
            <div className="mt-2 border-t border-[#16243B] pt-2 font-mono text-[11px] text-emerald-300">
              {inspected.label}: {inspected.velocityMmYr.toFixed(1)} mm/yr ({inspected.cumulativeMm.toFixed(1)} mm cum.)
            </div>
          )}
        </div>

        {/* Unified Collapsible Bottom Control Dock (Zero Side-Panel Clutter) */}
        <div className="absolute bottom-4 left-1/2 z-20 w-[min(920px,95%)] -translate-x-1/2 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-[#1E3250] bg-[#091221]/95 px-3 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400 cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5 text-cyan-400" /> : <ChevronUp className="h-3.5 w-3.5 text-cyan-400" />}
            {dockOpen ? 'Hide 3D Controls' : 'Show 3D Controls'}
          </button>

          {dockOpen && (
            <div className="w-full rounded-xl border border-[#1E3250] bg-[#08101F]/95 px-4 py-3.5 shadow-2xl space-y-3">
              {/* Row 1: Before/After Mode + Exaggeration Scale + Epoch Scrubber */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="inline-flex items-center rounded-lg border border-[#192840] bg-[#050A14] p-0.5">
                  {(
                    [
                      { id: 'before', label: 'Before (Baseline)' },
                      { id: 'after', label: 'After (Deformed)' },
                      { id: 'split', label: 'Split Compare' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCompareMode(m.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        compareMode === m.id
                          ? 'bg-[#15243D] text-cyan-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2.5 min-w-[190px]">
                  <label htmlFor="exag-slider" className="text-xs text-slate-300 whitespace-nowrap">
                    Vertical Scale
                  </label>
                  <input
                    id="exag-slider"
                    type="range"
                    min={1}
                    max={40}
                    step={1}
                    value={exaggeration}
                    onChange={(e) => setExaggeration(Number(e.target.value))}
                    className="w-24 accent-cyan-400 cursor-pointer"
                  />
                  <span className="font-mono text-xs text-cyan-300 w-8 text-right tabular-nums">
                    {exaggeration}×
                  </span>
                </div>

                <div className="flex items-center gap-2.5 min-w-[190px]">
                  <label htmlFor="epoch-slider" className="text-xs text-slate-300 whitespace-nowrap">
                    Epoch Timeline
                  </label>
                  <input
                    id="epoch-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={compareMode === 'before' ? 0 : epochProgress}
                    disabled={compareMode === 'before'}
                    onChange={(e) => setEpochProgress(Number(e.target.value))}
                    className="w-24 accent-emerald-400 cursor-pointer disabled:opacity-40"
                  />
                  <span className="font-mono text-xs text-emerald-300 w-9 text-right tabular-nums">
                    {compareMode === 'before' ? '0%' : `${epochProgress}%`}
                  </span>
                </div>
              </div>

              {/* Row 2: Camera Presets + Surface Display Toggles */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#16243B] pt-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 mr-1">Camera:</span>
                  {(
                    [
                      { id: 'isometric', label: 'Isometric' },
                      { id: 'top', label: 'Top-Down' },
                      { id: 'street', label: 'Street Corridor' },
                      { id: 'hotspot', label: 'Hotspot Bowl' },
                    ] as const
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handlePreset(cam.id)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        activePreset === cam.id
                          ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                          : 'border-[#1E2E48] bg-[#060B14] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showHeatmap}
                      onChange={(e) => setShowHeatmap(e.target.checked)}
                      className="accent-cyan-400 cursor-pointer"
                    />
                    Heatmap Overlay
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showWireframe}
                      onChange={(e) => setShowWireframe(e.target.checked)}
                      className="accent-cyan-400 cursor-pointer"
                    />
                    Mesh Wireframe
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setExaggeration(18);
                      setCompareMode('after');
                      setEpochProgress(100);
                      setShowHeatmap(true);
                      setShowWireframe(false);
                      handlePreset('isometric');
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact Scientific Legend Footnote */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
        <span>
          Drag to orbit · Scroll to zoom · Click any building block to inspect interpolated subsidence rate.
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          Heatmap Scale: Emerald (Stable) &rarr; Cyan (Mild) &rarr; Amber (Moderate) &rarr; Crimson (Peak Subsidence Bowl)
        </span>
      </div>
    </div>
  );
};
