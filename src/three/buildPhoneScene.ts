import * as THREE from 'three';
import {
  createBrushedMetalTexture,
  createContactShadowTexture,
  createRearGlassTexture,
  createStudioFloorTexture,
  drawPhoneScreenCanvas,
} from './phoneTextures';
import type { AppRelease, ChassisFinish } from '../types';

export interface PhoneAssemblyRefs {
  root: THREE.Group;
  phonePivot: THREE.Group;
  screenLayer: THREE.Group;
  glassLayer: THREE.Group;
  frameLayer: THREE.Group;
  internalLayer: THREE.Group;
  rearLayer: THREE.Group;
  cameraIslandLayer: THREE.Group;
  orbitalRing: THREE.Mesh;
  frameMaterial: THREE.MeshPhysicalMaterial;
  rearGlassMaterial: THREE.MeshPhysicalMaterial;
  accentButtonMaterial: THREE.MeshStandardMaterial;
  plinthRingMaterial: THREE.MeshStandardMaterial;
  floorMaterial: THREE.MeshStandardMaterial;
  floorDarkMap: THREE.Texture;
  shadowMaterial: THREE.MeshBasicMaterial;
  plinthMaterial: THREE.MeshStandardMaterial;
  capMaterial: THREE.MeshStandardMaterial;
  screenCanvas: HTMLCanvasElement;
  screenTexture: THREE.CanvasTexture;
  dispose: () => void;
}

const FINISH_PALETTE: Record<
  ChassisFinish,
  { frame: number; rear: number; button: number; plinthRing: number }
> = {
  obsidian: {
    frame: 0x3b445e,
    rear: 0x171e35,
    button: 0xf97316,
    plinthRing: 0x22d3ee,
  },
  indigo: {
    frame: 0x4b5698,
    rear: 0x1d234a,
    button: 0x22d3ee,
    plinthRing: 0x8b5cf6,
  },
  copper: {
    frame: 0x9c6a4a,
    rear: 0x1c1824,
    button: 0xfb923c,
    plinthRing: 0xf97316,
  },
};

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

/**
 * Normalizes planar ShapeGeometry UVs strictly to [0, 1] x [0, 1].
 */
function normalizePlanarUVs(geo: THREE.BufferGeometry, width: number, height: number): void {
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    uvs[i * 2] = (px + width / 2) / width;
    uvs[i * 2 + 1] = (py + height / 2) / height;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Builds the composite 11-part flagship Android device, 3-tier studio LatheGeometry plinth,
 * orbital TubeGeometry trim, seamless grounded studio floor, contact shadow disc,
 * and 64 instanced architectural calibration pins.
 */
export interface PhoneAssemblyQuality {
  enableShadows?: boolean;
  enableAnisotropyBrdf?: boolean;
}

export function buildPhoneAssembly(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  initialApp: AppRelease | null,
  quality?: PhoneAssemblyQuality,
): PhoneAssemblyRefs {
  const useShadows = quality?.enableShadows ?? !isSoftwareGl;
  const useAnisoBrdf = quality?.enableAnisotropyBrdf ?? !isSoftwareGl;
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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const brushedTex = trackTex(createBrushedMetalTexture());
  const shadowTex = trackTex(createContactShadowTexture());
  const floorTex = trackTex(createStudioFloorTexture(maxAnisotropy));
  const rearTex = trackTex(createRearGlassTexture(maxAnisotropy));

  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 1024;
  drawPhoneScreenCanvas(screenCanvas, initialApp, null);

  const screenTexture = trackTex(new THREE.CanvasTexture(screenCanvas));
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  screenTexture.anisotropy = maxAnisotropy;
  screenTexture.needsUpdate = true;

  const root = new THREE.Group();

  // 1. Studio Floor (grounded at y = 0)
  const floorGeo = trackGeo(new THREE.CircleGeometry(18, 64));
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex,
      roughness: 0.86,
      metalness: 0.08,
    }),
  );
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = useShadows;
  root.add(floorMesh);

  // 2. Soft radial contact shadow disc directly above floor (disjoint depth >= 0.015)
  const shadowGeo = trackGeo(new THREE.CircleGeometry(2.45, 48));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  root.add(shadowMesh);

  // 3. Sculpted 3-tier Studio Display Plinth (LatheGeometry, pivoted at bottom-center y = 0)
  const plinthProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.58, 0.0),
    new THREE.Vector2(1.58, 0.08),
    new THREE.Vector2(1.42, 0.14),
    new THREE.Vector2(1.24, 0.14),
    new THREE.Vector2(1.18, 0.24),
    new THREE.Vector2(1.06, 0.28),
    new THREE.Vector2(0.0, 0.28),
  ];
  const plinthGeo = trackGeo(new THREE.LatheGeometry(plinthProfile, 64));
  const plinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2442,
      roughness: 0.62,
      metalness: 0.32,
      bumpMap: brushedTex,
      bumpScale: 0.004,
    }),
  );
  const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
  plinthMesh.position.y = 0.02;
  plinthMesh.receiveShadow = useShadows;
  plinthMesh.castShadow = useShadows;
  root.add(plinthMesh);

  // Recessed glowing calibration ring embedded in plinth step
  const plinthRingGeo = trackGeo(new THREE.TorusGeometry(1.21, 0.019, 16, 72));
  const plinthRingMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.55,
      roughness: 0.2,
      metalness: 0.55,
    }),
  );
  const plinthRing = new THREE.Mesh(plinthRingGeo, plinthRingMaterial);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = 0.205;
  root.add(plinthRing);

  // Top brushed titanium plinth cap disc (disjoint Y offset)
  const capGeo = trackGeo(new THREE.CylinderGeometry(1.02, 1.05, 0.024, 48));
  const capMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x283559,
      roughness: 0.32,
      metalness: 0.82,
      bumpMap: brushedTex,
      bumpScale: 0.005,
    }),
  );
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.position.y = 0.312;
  capMesh.receiveShadow = useShadows;
  root.add(capMesh);

  // Subtle machined cradle risers that hold the phone upright above the plinth
  const cradleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 0.14, 24));
  const cradleMesh = new THREE.Mesh(cradleGeo, capMat);
  cradleMesh.position.y = 0.39;
  root.add(cradleMesh);

  // 4. Sculpted Orbital Accent Arc (TubeGeometry) sweeping strictly behind the smartphone
  const orbitPoints: THREE.Vector3[] = [];
  const arcSteps = 44;
  for (let i = 0; i <= arcSteps; i++) {
    const t = i / arcSteps;
    // Sweep across the rear semicircle (Math.PI * 1.06 -> Math.PI * 1.94 => sin(angle) < 0 => behind phone)
    const angle = Math.PI * 1.06 + t * Math.PI * 0.88;
    const radius = 1.62;
    orbitPoints.push(
      new THREE.Vector3(
        Math.cos(angle) * radius,
        1.75 + Math.cos(t * Math.PI) * 0.42,
        Math.sin(angle) * radius * 0.65 - 0.35,
      ),
    );
  }
  const orbitCurve = new THREE.CatmullRomCurve3(orbitPoints);
  const orbitGeo = trackGeo(new THREE.TubeGeometry(orbitCurve, 64, 0.014, 10, false));
  const orbitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.82,
      roughness: 0.24,
      metalness: 0.86,
    }),
  );
  const orbitalRing = new THREE.Mesh(orbitGeo, orbitMat);
  root.add(orbitalRing);

  // 5. 64 Instanced Architectural Studio Pins around perimeter (InstancedMesh > 20 items)
  const pinCount = 64;
  const pinGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 1, 6));
  const pinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.72,
    }),
  );
  const pinsMesh = new THREE.InstancedMesh(pinGeo, pinMat, pinCount);
  const dummy = new THREE.Object3D();
  const colorScratch = new THREE.Color();
  const paletteHex = [0x334155, 0x22d3ee, 0x6366f1, 0x475569, 0xf97316];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < pinCount; i++) {
    const ring = i < 28 ? 0 : 1;
    const ringCount = ring === 0 ? 28 : 36;
    const idxInRing = ring === 0 ? i : i - 28;
    const theta = (idxInRing / ringCount) * Math.PI * 2 + ring * 0.14;
    const radius = ring === 0 ? 3.25 + (rand() - 0.5) * 0.25 : 4.65 + (rand() - 0.5) * 0.45;
    const h = 0.07 + rand() * 0.22; // subtle ± variation
    dummy.position.set(Math.cos(theta) * radius, h / 2 + 0.01, Math.sin(theta) * radius);
    const s = 0.88 + rand() * 0.26;
    dummy.scale.set(s, h, s);
    dummy.rotation.y = theta;
    dummy.updateMatrix();
    pinsMesh.setMatrixAt(i, dummy.matrix);
    const pick = rand() > 0.82 ? (rand() > 0.5 ? 1 : 4) : rand() > 0.55 ? 2 : 0;
    colorScratch.setHex(paletteHex[pick]);
    pinsMesh.setColorAt(i, colorScratch);
  }
  pinsMesh.instanceMatrix.needsUpdate = true;
  if (pinsMesh.instanceColor) pinsMesh.instanceColor.needsUpdate = true;
  pinsMesh.computeBoundingSphere();
  root.add(pinsMesh);

  // ---------------- FLAGSHIP ANDROID SMARTPHONE (COMPOSITE GROUP) ----------------
  const phoneW = 1.48;
  const phoneH = 3.04;
  const cornerR = 0.22;

  const phonePivot = new THREE.Group();
  phonePivot.position.set(0, 2.02, 0);
  root.add(phonePivot);

  const frameMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: FINISH_PALETTE.obsidian.frame,
      metalness: 0.92,
      roughness: 0.24,
      anisotropy: useAnisoBrdf ? 0.72 : 0,
      bumpMap: brushedTex,
      bumpScale: 0.006,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    }),
  );

  const rearGlassMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: rearTex,
      roughness: 0.56, // >= 0.32 delta vs titanium frame
      metalness: 0.14,
      clearcoat: 0.45,
      clearcoatRoughness: 0.38,
    }),
  );

  const accentButtonMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: FINISH_PALETTE.obsidian.button,
      roughness: 0.28,
      metalness: 0.72,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.25,
    }),
  );

  const darkCeramicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0e18,
      roughness: 0.16,
      metalness: 0.62,
    }),
  );

  const chromeRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.18,
      metalness: 0.96,
    }),
  );

  // Layer A: Beveled Titanium Unibody Frame + Side Controls + USB-C Port
  const frameLayer = new THREE.Group();
  phonePivot.add(frameLayer);

  const outerShape = createRoundedRectShape(phoneW, phoneH, cornerR);
  const innerHole = createRoundedRectShape(phoneW - 0.11, phoneH - 0.11, cornerR - 0.05);
  outerShape.holes.push(innerHole);

  const frameDepth = 0.13;
  const frameGeo = trackGeo(
    new THREE.ExtrudeGeometry(outerShape, {
      depth: frameDepth,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 4,
      curveSegments: 20,
    }),
  );
  frameGeo.translate(0, 0, -frameDepth / 2);
  const frameMesh = new THREE.Mesh(frameGeo, frameMaterial);
  frameMesh.castShadow = useShadows;
  frameMesh.receiveShadow = useShadows;
  frameLayer.add(frameMesh);

  // Mid-chassis solid spine
  const spineShape = createRoundedRectShape(phoneW - 0.09, phoneH - 0.09, cornerR - 0.04);
  const spineGeo = trackGeo(
    new THREE.ExtrudeGeometry(spineShape, {
      depth: 0.04,
      bevelEnabled: false,
      curveSegments: 16,
    }),
  );
  spineGeo.translate(0, 0, -0.02);
  const spineMesh = new THREE.Mesh(spineGeo, darkCeramicMat);
  frameLayer.add(spineMesh);

  // Tactile right-side orange Power button + brushed Volume rocker
  const powerBtnGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.24, 0.048));
  const powerBtn = new THREE.Mesh(powerBtnGeo, accentButtonMaterial);
  powerBtn.position.set(phoneW / 2 + 0.022, 0.36, 0);
  frameLayer.add(powerBtn);

  const volBtnGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.46, 0.045));
  const volBtn = new THREE.Mesh(volBtnGeo, frameMaterial);
  volBtn.position.set(phoneW / 2 + 0.018, 0.86, 0);
  frameLayer.add(volBtn);

  // Subtle antenna inlay bands on frame sides
  const antennaMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.1 }),
  );
  const antGeo = trackGeo(new THREE.BoxGeometry(phoneW + 0.036, 0.018, 0.11));
  for (const ay of [1.18, -1.18]) {
    const ant = new THREE.Mesh(antGeo, antennaMat);
    ant.position.y = ay;
    frameLayer.add(ant);
  }

  // Bottom USB-C recessed port & speaker grille holes
  const usbcGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.016, 0.055));
  const usbcMesh = new THREE.Mesh(usbcGeo, antennaMat);
  usbcMesh.position.set(0, -phoneH / 2 - 0.012, 0);
  frameLayer.add(usbcMesh);

  // Layer B: Internal Vapor Chamber & Wireless Copper Coil (revealed by Exploded View slider!)
  const internalLayer = new THREE.Group();
  phonePivot.add(internalLayer);

  const pcbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f2430,
      roughness: 0.48,
      metalness: 0.35,
    }),
  );
  const pcbGeo = trackGeo(new THREE.BoxGeometry(phoneW - 0.22, phoneH - 0.24, 0.024));
  const pcbMesh = new THREE.Mesh(pcbGeo, pcbMat);
  internalLayer.add(pcbMesh);

  const socMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.22,
      metalness: 0.88,
    }),
  );
  const socGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.036));
  const socMesh = new THREE.Mesh(socGeo, socMat);
  socMesh.position.set(-0.2, 0.52, 0.01);
  internalLayer.add(socMesh);

  // Wireless charging copper coil ring
  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.24,
      metalness: 0.94,
    }),
  );
  for (let c = 0; c < 4; c++) {
    const coilGeo = trackGeo(new THREE.TorusGeometry(0.28 + c * 0.045, 0.011, 10, 48));
    const coil = new THREE.Mesh(coilGeo, copperMat);
    coil.position.set(0, -0.22, -0.018);
    internalLayer.add(coil);
  }

  // Layer C: Front OLED Display Panel + Recessed Bezel + Selfie Pinhole + Speaker Slit
  const screenLayer = new THREE.Group();
  phonePivot.add(screenLayer);

  const bezelShape = createRoundedRectShape(phoneW - 0.04, phoneH - 0.04, cornerR - 0.02);
  const bezelGeo = trackGeo(new THREE.ShapeGeometry(bezelShape, 20));
  const bezelMesh = new THREE.Mesh(bezelGeo, darkCeramicMat);
  bezelMesh.position.z = frameDepth / 2 + 0.008;
  screenLayer.add(bezelMesh);

  const dispW = phoneW - 0.12;
  const dispH = phoneH - 0.12;
  const dispShape = createRoundedRectShape(dispW, dispH, cornerR - 0.06);
  const dispGeo = trackGeo(new THREE.ShapeGeometry(dispShape, 20));
  normalizePlanarUVs(dispGeo, dispW, dispH);
  const dispMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: screenTexture,
      emissiveMap: screenTexture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.94,
      roughness: 0.14,
      metalness: 0.05,
    }),
  );
  const dispMesh = new THREE.Mesh(dispGeo, dispMat);
  dispMesh.position.z = frameDepth / 2 + 0.013;
  screenLayer.add(dispMesh);

  // Front pinhole camera lens + subtle chrome rim
  const pinholeRingGeo = trackGeo(new THREE.RingGeometry(0.028, 0.042, 24));
  const pinholeRing = new THREE.Mesh(pinholeRingGeo, chromeRingMat);
  pinholeRing.position.set(0, phoneH / 2 - 0.16, frameDepth / 2 + 0.016);
  screenLayer.add(pinholeRing);

  const pinholeDotGeo = trackGeo(new THREE.CircleGeometry(0.028, 24));
  const pinholeDot = new THREE.Mesh(pinholeDotGeo, darkCeramicMat);
  pinholeDot.position.set(0, phoneH / 2 - 0.16, frameDepth / 2 + 0.0155);
  screenLayer.add(pinholeDot);

  // Micro speaker slit at top bezel
  const slitGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.014, 0.006));
  const slitMesh = new THREE.Mesh(slitGeo, chromeRingMat);
  slitMesh.position.set(0, phoneH / 2 - 0.065, frameDepth / 2 + 0.014);
  screenLayer.add(slitMesh);

  // Layer D: Outer Optical Cover Glass (clearcoat sheen, depthWrite: false, explicit renderOrder)
  const glassLayer = new THREE.Group();
  phonePivot.add(glassLayer);

  const coverShape = createRoundedRectShape(phoneW - 0.02, phoneH - 0.02, cornerR - 0.01);
  const coverGeo = trackGeo(new THREE.ShapeGeometry(coverShape, 20));
  const coverMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xcffafe,
      roughness: 0.05,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: isSoftwareGl ? 0.09 : 0.08,
      depthWrite: false,
    }),
  );
  const coverMesh = new THREE.Mesh(coverGeo, coverMat);
  coverMesh.position.z = frameDepth / 2 + 0.022;
  coverMesh.renderOrder = 5;
  glassLayer.add(coverMesh);

  // Layer E: Matte Frosted Rear Glass Panel
  const rearLayer = new THREE.Group();
  phonePivot.add(rearLayer);

  const rearW = phoneW - 0.05;
  const rearH = phoneH - 0.05;
  const rearShape = createRoundedRectShape(rearW, rearH, cornerR - 0.02);
  const rearGeo = trackGeo(new THREE.ShapeGeometry(rearShape, 20));
  normalizePlanarUVs(rearGeo, rearW, rearH);
  const rearMesh = new THREE.Mesh(rearGeo, rearGlassMaterial);
  rearMesh.rotation.y = Math.PI;
  rearMesh.position.z = -frameDepth / 2 - 0.012;
  rearLayer.add(rearMesh);

  // Layer F: Rear Beveled Camera Island Bar + Triple Optical Lenses + LED Flash
  const cameraIslandLayer = new THREE.Group();
  phonePivot.add(cameraIslandLayer);

  const islandW = 0.62;
  const islandH = 1.04;
  const islandShape = createRoundedRectShape(islandW, islandH, 0.14);
  const islandGeo = trackGeo(
    new THREE.ExtrudeGeometry(islandShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 16,
    }),
  );
  const islandMesh = new THREE.Mesh(islandGeo, darkCeramicMat);
  islandMesh.rotation.y = Math.PI;
  islandMesh.position.set(-0.31, 0.84, -frameDepth / 2 - 0.015);
  cameraIslandLayer.add(islandMesh);

  // Optical lens pupil material with subtle dark cyan-indigo coating
  const lensGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1a2e,
      emissive: 0x083344,
      emissiveIntensity: 0.55,
      roughness: 0.04,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    }),
  );

  // 3-lens vertical array with chamfered metallic LatheGeometry bezels
  const lensBezelProfile = [
    new THREE.Vector2(0.095, 0),
    new THREE.Vector2(0.135, 0),
    new THREE.Vector2(0.135, 0.032),
    new THREE.Vector2(0.118, 0.044),
    new THREE.Vector2(0.095, 0.044),
  ];
  const lensBezelGeo = trackGeo(new THREE.LatheGeometry(lensBezelProfile, 32));
  const lensCapGeo = trackGeo(new THREE.CircleGeometry(0.096, 28));
  const lensOffsets: Array<[number, number]> = [
    [-0.43, 1.15],
    [-0.43, 0.84],
    [-0.43, 0.53],
  ];

  for (const [lx, ly] of lensOffsets) {
    const bezel = new THREE.Mesh(lensBezelGeo, chromeRingMat);
    bezel.rotation.x = -Math.PI / 2;
    bezel.position.set(lx, ly, -frameDepth / 2 - 0.072);
    cameraIslandLayer.add(bezel);

    const pupil = new THREE.Mesh(lensCapGeo, lensGlassMat);
    pupil.rotation.y = Math.PI;
    pupil.position.set(lx, ly, -frameDepth / 2 - 0.104);
    cameraIslandLayer.add(pupil);
  }

  // Dual-tone warm LED flash + laser AF window on right side of camera island
  const flashGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 24));
  const flashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.75,
      roughness: 0.22,
      metalness: 0.1,
    }),
  );
  const flashMesh = new THREE.Mesh(flashGeo, flashMat);
  flashMesh.rotation.x = Math.PI / 2;
  flashMesh.position.set(-0.16, 1.04, -frameDepth / 2 - 0.078);
  cameraIslandLayer.add(flashMesh);

  const lidarGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.014, 24));
  const lidarMesh = new THREE.Mesh(lidarGeo, pcbMat);
  lidarMesh.rotation.x = Math.PI / 2;
  lidarMesh.position.set(-0.16, 0.65, -frameDepth / 2 - 0.076);
  cameraIslandLayer.add(lidarMesh);

  // Initial hero presentation angle
  phonePivot.rotation.set(0.04, -0.34, 0.02);

  return {
    root,
    phonePivot,
    screenLayer,
    glassLayer,
    frameLayer,
    internalLayer,
    rearLayer,
    cameraIslandLayer,
    orbitalRing,
    frameMaterial,
    rearGlassMaterial,
    accentButtonMaterial,
    plinthRingMaterial,
    floorMaterial: floorMat,
    floorDarkMap: floorTex,
    shadowMaterial: shadowMat,
    plinthMaterial: plinthMat,
    capMaterial: capMat,
    screenCanvas,
    screenTexture,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export function applyChassisFinish(assembly: PhoneAssemblyRefs, finish: ChassisFinish): void {
  const palette = FINISH_PALETTE[finish];
  assembly.frameMaterial.color.setHex(palette.frame);
  assembly.accentButtonMaterial.color.setHex(palette.button);
  assembly.plinthRingMaterial.color.setHex(palette.plinthRing);
  assembly.plinthRingMaterial.emissive.setHex(palette.plinthRing);
}

/**
 * Separates smartphone layers smoothly along local Z for exploded hardware inspection.
 */
export function applyExplodedOffset(assembly: PhoneAssemblyRefs, amount: number): void {
  const t = Math.max(0, Math.min(1, amount));
  assembly.glassLayer.position.z = t * 0.72;
  assembly.screenLayer.position.z = t * 0.4;
  assembly.frameLayer.position.z = 0;
  assembly.internalLayer.position.z = -t * 0.14;
  assembly.rearLayer.position.z = -t * 0.44;
  assembly.cameraIslandLayer.position.z = -t * 0.78;
}

/**
 * Switches the studio floor, contact shadow, and plinth between dark obsidian
 * and bright daylight cool-slate materials without rebuilding geometry or WebGL state.
 */
export function applyStudioTheme(assembly: PhoneAssemblyRefs, theme: 'light' | 'dark'): void {
  if (theme === 'light') {
    assembly.floorMaterial.map = null;
    assembly.floorMaterial.color.setHex(0xe8eef6);
    assembly.floorMaterial.roughness = 0.96;
    assembly.floorMaterial.metalness = 0.0;
    assembly.floorMaterial.needsUpdate = true;

    assembly.shadowMaterial.opacity = 0.24;
    assembly.plinthMaterial.color.setHex(0xcbd5e1);
    assembly.plinthMaterial.roughness = 0.48;
    assembly.plinthMaterial.metalness = 0.22;

    assembly.capMaterial.color.setHex(0xdbe4ef);
    assembly.capMaterial.roughness = 0.28;
    assembly.capMaterial.metalness = 0.52;

    assembly.plinthRingMaterial.emissiveIntensity = 0.85;
  } else {
    assembly.floorMaterial.map = assembly.floorDarkMap;
    assembly.floorMaterial.color.setHex(0xffffff);
    assembly.floorMaterial.roughness = 0.86;
    assembly.floorMaterial.metalness = 0.08;
    assembly.floorMaterial.needsUpdate = true;

    assembly.shadowMaterial.opacity = 0.72;
    assembly.plinthMaterial.color.setHex(0x1a2442);
    assembly.plinthMaterial.roughness = 0.62;
    assembly.plinthMaterial.metalness = 0.32;

    assembly.capMaterial.color.setHex(0x283559);
    assembly.capMaterial.roughness = 0.32;
    assembly.capMaterial.metalness = 0.82;

    assembly.plinthRingMaterial.emissiveIntensity = 1.55;
  }
}
