import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ChevronDown, ChevronUp, Download, Info, Loader2, RotateCcw, Save } from 'lucide-react';
import {
  applyChassisFinish,
  applyExplodedOffset,
  applyStudioTheme,
  buildPhoneAssembly,
  type PhoneAssemblyRefs,
} from '../three/buildPhoneScene';
import { drawPhoneScreenCanvas } from '../three/phoneTextures';
import type {
  AppRelease,
  CameraPreset,
  ChassisFinish,
  SiteContentSettings,
  Stage3DSettings,
} from '../types';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { computeRenderProfile } from '../utils/renderPerf';
import type { ResolvedTheme } from '../utils/theme';

interface HeroShowcase3DProps {
  apps: AppRelease[];
  selectedApp: AppRelease | null;
  theme: ResolvedTheme;
  isAdmin: boolean;
  stageSettings: Stage3DSettings;
  heroCopy?: SiteContentSettings['hero'];
  onSaveStage?: (stage: Stage3DSettings) => Promise<void>;
  onSelectApp: (app: AppRelease) => void;
  onDownloadApp: (app: AppRelease) => void;
  onOpenInstallGuide: () => void;
  onInspectDetails: (app: AppRelease) => void;
}

// Pre-allocated scratch math helpers (zero per-frame GC allocations)
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _prevCamPos = new THREE.Vector3();
const _prevTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getCameraPose(
  preset: CameraPreset,
  isWideDesktop: boolean,
): { pos: [number, number, number]; target: [number, number, number] } {
  // Shift look target left on wide desktop so the full phone + plinth frame cleanly on the right
  const offsetX = isWideDesktop ? -1.58 : 0;
  const distScale = isWideDesktop ? 1.0 : 1.18;
  // Slightly lower lookY on desktop lifts the phone + plinth clear of the bottom dock
  const lookY = isWideDesktop ? 1.62 : 2.55;
  switch (preset) {
    case 'front':
      return {
        pos: [offsetX, lookY + 0.18, 7.25 * distScale],
        target: [offsetX, lookY, 0],
      };
    case 'rear':
      return {
        pos: [offsetX - 0.85, lookY + 0.28, -7.1 * distScale],
        target: [offsetX, lookY, 0],
      };
    case 'top':
      return {
        pos: [offsetX + 2.8, (lookY + 3.4) * distScale, 4.9 * distScale],
        target: [offsetX, lookY - 0.12, 0],
      };
    case 'angle':
    default:
      return {
        pos: [offsetX + 2.15, lookY + 0.58, 6.85 * distScale],
        target: [offsetX, lookY, 0],
      };
  }
}

const FINISH_OPTIONS: Array<{ id: ChassisFinish; label: string; swatchClass: string }> = [
  { id: 'obsidian', label: 'Obsidian', swatchClass: 'bg-[#3b445e]' },
  { id: 'indigo', label: 'Indigo', swatchClass: 'bg-[#4b5698]' },
  { id: 'copper', label: 'Copper', swatchClass: 'bg-[#9c6a4a]' },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'angle', label: 'Studio' },
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
  { id: 'top', label: 'Orbit' },
];

export function HeroShowcase3D({
  apps,
  selectedApp,
  theme,
  isAdmin,
  stageSettings,
  heroCopy = DEFAULT_SITE_CONTENT.hero,
  onSaveStage,
  onSelectApp,
  onDownloadApp,
  onOpenInstallGuide,
  onInspectDetails,
}: HeroShowcase3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [exploded, setExploded] = useState(stageSettings.exploded);
  const [finish, setFinish] = useState<ChassisFinish>(stageSettings.finish);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(stageSettings.cameraPreset);
  const [dockOpen, setDockOpen] = useState(true);
  const [savingStage, setSavingStage] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // Refs bridging React UI state into the single-mount Three.js scene without tearing down WebGL
  const assemblyRef = useRef<PhoneAssemblyRefs | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const fogRef = useRef<THREE.FogExp2 | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const themeRef = useRef<ResolvedTheme>(theme);
  const controlsRef = useRef<OrbitControls | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const isAdminRef = useRef(isAdmin);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const explodedTargetRef = useRef(stageSettings.exploded / 100);
  const explodedCurrentRef = useRef(stageSettings.exploded / 100);
  const finishRef = useRef<ChassisFinish>(stageSettings.finish);
  const transitionActiveRef = useRef(false);
  const presetRef = useRef<CameraPreset>(stageSettings.cameraPreset);
  const selectedAppRef = useRef<AppRelease | null>(selectedApp);
  const reducedMotionRef = useRef(false);

  // Apply persisted server 3D stage settings whenever loaded or saved
  useEffect(() => {
    setExploded(stageSettings.exploded);
    setFinish(stageSettings.finish);
    setCameraPreset(stageSettings.cameraPreset);
    presetRef.current = stageSettings.cameraPreset;
    transitionActiveRef.current = true;
    requestRenderRef.current?.();
  }, [stageSettings.exploded, stageSettings.finish, stageSettings.cameraPreset]);

  // Keep camera rotate/zoom interactive for everyone; revert unsaved edits when admin signs out
  useEffect(() => {
    isAdminRef.current = isAdmin;
    if (!isAdmin) {
      setExploded(stageSettings.exploded);
      setFinish(stageSettings.finish);
      setCameraPreset(stageSettings.cameraPreset);
      presetRef.current = stageSettings.cameraPreset;
      transitionActiveRef.current = true;
      requestRenderRef.current?.();
    }
  }, [isAdmin, stageSettings.exploded, stageSettings.finish, stageSettings.cameraPreset]);

  // Keyboard shortcut 'H' toggles the floating bottom dock (admin only)
  useEffect(() => {
    if (!isAdmin) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAdmin]);

  // Mount WebGLRenderer & Three.js scene strictly once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 420);
    const navExt = navigator as Navigator & { deviceMemory?: number };
    const profile = computeRenderProfile({
      isSoftwareGl,
      viewportWidth: width,
      isCoarsePointer,
      devicePixelRatio: window.devicePixelRatio || 1,
      hardwareConcurrency: navigator.hardwareConcurrency,
      deviceMemory: navExt.deviceMemory,
      reducedMotion: reducedMotionRef.current,
    });
    container.dataset.renderTier = profile.tier;
    container.dataset.renderMode = profile.renderMode;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: profile.antialias,
        powerPreference: profile.tier === 'mobile-lite' ? 'default' : 'high-performance',
        alpha: false,
        // Keep the last rendered frame intact between on-demand paints on software WebGL
        preserveDrawingBuffer: isSoftwareGl,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(profile.pixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = profile.enableShadows;
    if (profile.enableShadows) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const canvasEl = renderer.domElement;
    canvasElRef.current = canvasEl;
    canvasEl.className = 'block w-full h-full touch-pan-y select-none cursor-grab active:cursor-grabbing';
    canvasEl.setAttribute('aria-label', '3D Android device showcasing ZenthioniX apps');
    container.innerHTML = '';
    container.appendChild(canvasEl);

    // Scene + Horizon-matched exponential fog
    const scene = new THREE.Scene();
    const initialBgHex = themeRef.current === 'light' ? 0xe8eef6 : 0x070913;
    const bgColor = new THREE.Color(initialBgHex);
    const fog = new THREE.FogExp2(initialBgHex, themeRef.current === 'light' ? 0.044 : 0.048);
    scene.background = bgColor;
    scene.fog = fog;
    sceneRef.current = scene;
    fogRef.current = fog;

    // Procedural Studio Environment Map (RoomEnvironment on EVERY device)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Camera
    const isWide = width >= 1024;
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    const initialPose = getCameraPose(presetRef.current, isWide);
    camera.position.set(...initialPose.pos);

    // Controls (rotate & zoom open to everyone; stage editing & app switching restricted to admin)
    const controls = new OrbitControls(camera, canvasEl);
    controlsRef.current = controls;
    controls.enabled = true;
    controls.enableRotate = true;
    controls.target.set(...initialPose.target);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 3.6;
    controls.maxDistance = 12.0;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.enableDamping = profile.enableDamping;
    controls.dampingFactor = 0.08;
    controls.autoRotate = false;
    controls.update();
    // OrbitControls forces touch-action: none inline, which blocks vertical scrolling on mobile.
    // Re-applying pan-y lets single-finger vertical swipes scroll smoothly while horizontal drag
    // rotates the 3D phone and two-finger pinch zooms it.
    if (profile.useTouchPanY) {
      canvasEl.style.touchAction = 'pan-y';
    }

    // Balanced 3-Point Warm/Cool Studio Lighting Rig (same intensities on GPU & software WebGL)
    const isLightInit = themeRef.current === 'light';
    const hemiLight = new THREE.HemisphereLight(
      isLightInit ? 0xffffff : 0x7dd3fc,
      isLightInit ? 0xcbd5e1 : 0x161936,
      isLightInit ? 1.35 : 0.95,
    );
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const keyLight = new THREE.DirectionalLight(0xffe8cc, 2.55);
    keyLight.position.set(4.5, 7.2, 5.2);
    keyLight.castShadow = profile.enableShadows;
    if (profile.enableShadows) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 5.5;
      keyLight.shadow.camera.bottom = -2.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const cyanRim = new THREE.DirectionalLight(0x22d3ee, 1.25);
    cyanRim.position.set(-4.8, 3.8, -3.6);
    scene.add(cyanRim);

    const violetRim = new THREE.DirectionalLight(0x8b5cf6, 0.92);
    violetRim.position.set(3.8, 2.2, -4.5);
    scene.add(violetRim);

    // Subtle softbox specular panel on capable desktop GPUs only (expensive LTC lookup on mobile GPUs)
    if (profile.enableRectAreaLight) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xe0f2fe, 2.2, 3.6, 5.0);
      softbox.position.set(-3.4, 3.4, 3.2);
      softbox.lookAt(0, 2.0, 0);
      scene.add(softbox);
    }

    // Build Composite 11-Part Smartphone + Studio Plinth + Instanced Pins
    const hwAniso = renderer.capabilities.getMaxAnisotropy();
    const texAniso = Math.min(hwAniso, profile.maxTextureAnisotropy);
    const assembly = buildPhoneAssembly(texAniso, isSoftwareGl, selectedAppRef.current, {
      enableShadows: profile.enableShadows,
      enableAnisotropyBrdf: profile.enableAnisotropyBrdf,
    });
    applyChassisFinish(assembly, finishRef.current);
    applyExplodedOffset(assembly, explodedTargetRef.current);
    applyStudioTheme(assembly, themeRef.current);
    scene.add(assembly.root);
    assemblyRef.current = assembly;

    // Pre-warm shaders once on desktop GPU (avoids long main-thread stall on mobile first paint)
    if (profile.precompileShaders) {
      renderer.compile(scene, camera);
    }

    // WebGL context loss safety
    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
      requestRender();
    };
    canvasEl.addEventListener('webglcontextlost', handleContextLost);
    canvasEl.addEventListener('webglcontextrestored', handleContextRestored);

    // Frame scheduler: GPU runs damped idle loop; software WebGL renders strictly on-demand with bounded fenceSync afterDraw
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let updatingControls = false;
    let framesRendered = 0;
    let lastTime = performance.now();

    function drawFrame(dt: number): boolean {
      const stillTransitioning = stepTransitions(dt);
      _prevCamPos.copy(camera.position);
      _prevTarget.copy(controls.target);
      updatingControls = true;
      controls.update();
      updatingControls = false;
      const dampingMoving =
        profile.enableDamping &&
        (camera.position.distanceToSquared(_prevCamPos) > 1e-7 ||
          controls.target.distanceToSquared(_prevTarget) > 1e-7);
      renderer.render(scene, camera);
      framesRendered += 1;
      container!.dataset.framesRendered = String(framesRendered);
      return stillTransitioning || dampingMoving;
    }

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          timerId = window.setTimeout(cb, 80);
          return;
        }
        let polls = 0;
        const maxPolls = 45;
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          polls += 1;
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED && polls < maxPolls) {
            timerId = window.setTimeout(poll, 8);
          } else {
            gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 60);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(cb, 80);
      }
    }

    function stepTransitions(dt: number): boolean {
      let needsMore = false;

      // Exploded layers damping
      const expDiff = Math.abs(explodedCurrentRef.current - explodedTargetRef.current);
      if (expDiff > 0.001) {
        if (isSoftwareGl || reducedMotionRef.current) {
          explodedCurrentRef.current = explodedTargetRef.current;
        } else {
          explodedCurrentRef.current = THREE.MathUtils.damp(
            explodedCurrentRef.current,
            explodedTargetRef.current,
            7.5,
            dt,
          );
          needsMore = true;
        }
        applyExplodedOffset(assembly, explodedCurrentRef.current);
      }

      // Camera preset damping (cancelled when user drags OrbitControls)
      if (transitionActiveRef.current) {
        const pose = getCameraPose(presetRef.current, container!.clientWidth >= 1024);
        _targetCamPos.set(...pose.pos);
        _targetLookAt.set(...pose.target);
        if (isSoftwareGl || reducedMotionRef.current) {
          camera.position.copy(_targetCamPos);
          controls.target.copy(_targetLookAt);
          transitionActiveRef.current = false;
        } else {
          const factor = 1 - Math.exp(-6.5 * dt);
          camera.position.lerp(_targetCamPos, factor);
          controls.target.lerp(_targetLookAt, factor);
          if (
            camera.position.distanceToSquared(_targetCamPos) < 0.0008 &&
            controls.target.distanceToSquared(_targetLookAt) < 0.0008
          ) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            transitionActiveRef.current = false;
          } else {
            needsMore = true;
          }
        }
      }

      return needsMore;
    }

    function requestRender() {
      if (disposed || contextLost) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = window.requestAnimationFrame((now) => {
        if (disposed || contextLost) {
          renderBusy = false;
          return;
        }
        renderDirty = false;
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        const stillMoving = drawFrame(dt);

        const done = () => {
          renderBusy = false;
          if (renderDirty || (stillMoving && !isSoftwareGl)) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    requestRenderRef.current = requestRender;

    // Viewport visibility, tab visibility, and active scroll guards save GPU/battery
    let gpuIdleId = 0;
    let scrollResumeTimer = 0;
    let userDragging = false;
    let isHeroVisible = true;
    let isPageVisible = !document.hidden;
    let isWindowScrolling = false;

    const onControlStart = () => {
      userDragging = true;
      transitionActiveRef.current = false;
      if (profile.renderMode === 'on-demand') {
        requestRender();
      }
    };
    const onControlEnd = () => {
      userDragging = false;
      if (profile.renderMode === 'on-demand') {
        requestRender();
      }
    };
    const onControlChange = () => {
      if (updatingControls) return;
      if (profile.renderMode === 'on-demand') {
        requestRender();
      }
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);
    controls.addEventListener('change', onControlChange);

    const startContinuousLoopIfReady = () => {
      if (
        disposed ||
        gpuIdleId !== 0 ||
        profile.renderMode !== 'continuous' ||
        !isHeroVisible ||
        !isPageVisible ||
        isWindowScrolling
      ) {
        return;
      }
      lastTime = performance.now();
      gpuIdleId = window.requestAnimationFrame(gpuTick);
    };

    const stopContinuousLoop = () => {
      if (gpuIdleId !== 0) {
        window.cancelAnimationFrame(gpuIdleId);
        gpuIdleId = 0;
      }
    };

    let idleElapsed = 0;
    function gpuTick(now: number) {
      gpuIdleId = 0;
      if (disposed || !isHeroVisible || !isPageVisible || isWindowScrolling) return;
      if (!contextLost) {
        const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
        lastTime = now;
        idleElapsed += dt;
        assembly.phonePivot.position.y = 2.02 + Math.sin(idleElapsed * 1.15) * 0.045;
        if (!userDragging) {
          assembly.orbitalRing.rotation.y = idleElapsed * 0.14;
        }
        drawFrame(dt);
      }
      gpuIdleId = window.requestAnimationFrame(gpuTick);
    }

    const onVisibilityChange = () => {
      isPageVisible = !document.hidden;
      if (!isPageVisible) {
        stopContinuousLoop();
      } else {
        startContinuousLoopIfReady();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const onWindowScroll = () => {
      if (profile.renderMode !== 'continuous') return;
      isWindowScrolling = true;
      stopContinuousLoop();
      window.clearTimeout(scrollResumeTimer);
      scrollResumeTimer = window.setTimeout(() => {
        isWindowScrolling = false;
        startContinuousLoopIfReady();
      }, 140);
    };
    window.addEventListener('scroll', onWindowScroll, { passive: true });

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isHeroVisible = Boolean(entry?.isIntersecting);
          if (!isHeroVisible) {
            stopContinuousLoop();
          } else if (profile.renderMode === 'continuous') {
            startContinuousLoopIfReady();
          }
        },
        { rootMargin: '80px 0px' },
      );
      intersectionObserver.observe(container);
    }

    // Always paint immediately on first mount so the canvas is never blank
    drawFrame(0);
    if (profile.renderMode === 'continuous') {
      startContinuousLoopIfReady();
    }

    // ResizeObserver: ignore sub-pixel / mobile URL-bar height jitter
    let lastW = width;
    let lastH = height;
    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const nw = Math.max(container.clientWidth, 280);
      const nh = Math.max(container.clientHeight, 360);
      if (Math.abs(nw - lastW) <= 1 && Math.abs(nh - lastH) <= 1) return;
      const crossedBreakpoint = (nw >= 1024) !== (lastW >= 1024);
      const widthChanged = Math.abs(nw - lastW) > 12;
      lastW = nw;
      lastH = nh;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (crossedBreakpoint || widthChanged) {
        const pose = getCameraPose(presetRef.current, nw >= 1024);
        camera.position.set(...pose.pos);
        controls.target.set(...pose.target);
        updatingControls = true;
        controls.update();
        updatingControls = false;
      }
      if (nw < 1024 || isCoarsePointer) {
        canvasEl.style.touchAction = 'pan-y';
      } else {
        canvasEl.style.touchAction = 'none';
      }
      requestRender();
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      requestRenderRef.current = null;
      assemblyRef.current = null;
      sceneRef.current = null;
      fogRef.current = null;
      hemiLightRef.current = null;
      controlsRef.current = null;
      canvasElRef.current = null;
      window.cancelAnimationFrame(rafId);
      stopContinuousLoop();
      window.clearTimeout(timerId);
      window.clearTimeout(scrollResumeTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('scroll', onWindowScroll);
      intersectionObserver?.disconnect();
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
      assembly.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  // Sync dynamic OLED screen texture whenever selectedApp changes (loads real generated icon image!)
  useEffect(() => {
    selectedAppRef.current = selectedApp;
    const assembly = assemblyRef.current;
    if (!assembly) return;

    drawPhoneScreenCanvas(assembly.screenCanvas, selectedApp, null);
    assembly.screenTexture.needsUpdate = true;
    requestRenderRef.current?.();

    if (!selectedApp?.iconUrl) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (cancelled || !assemblyRef.current) return;
      drawPhoneScreenCanvas(assemblyRef.current.screenCanvas, selectedApp, img);
      assemblyRef.current.screenTexture.needsUpdate = true;
      requestRenderRef.current?.();
    };
    img.src = selectedApp.iconUrl;
    return () => {
      cancelled = true;
    };
  }, [selectedApp]);

  // Sync exploded layer slider
  useEffect(() => {
    explodedTargetRef.current = exploded / 100;
    requestRenderRef.current?.();
  }, [exploded]);

  // Sync chassis material finish
  useEffect(() => {
    finishRef.current = finish;
    if (assemblyRef.current) {
      applyChassisFinish(assemblyRef.current, finish);
      requestRenderRef.current?.();
    }
  }, [finish]);

  // Sync studio backdrop, fog, light tint, and floor materials smoothly on Light/Dark theme switch
  useEffect(() => {
    themeRef.current = theme;
    const isLight = theme === 'light';
    const bgHex = isLight ? 0xe8eef6 : 0x070913;
    if (sceneRef.current) {
      if (sceneRef.current.background instanceof THREE.Color) {
        sceneRef.current.background.setHex(bgHex);
      } else {
        sceneRef.current.background = new THREE.Color(bgHex);
      }
    }
    if (fogRef.current) {
      fogRef.current.color.setHex(bgHex);
      fogRef.current.density = isLight ? 0.044 : 0.048;
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.setHex(isLight ? 0xffffff : 0x7dd3fc);
      hemiLightRef.current.groundColor.setHex(isLight ? 0xcbd5e1 : 0x161936);
      hemiLightRef.current.intensity = isLight ? 1.35 : 0.95;
    }
    if (assemblyRef.current) {
      applyStudioTheme(assemblyRef.current, theme);
    }
    requestRenderRef.current?.();
  }, [theme]);

  const handleCameraPreset = (preset: CameraPreset) => {
    if (!isAdmin) return;
    presetRef.current = preset;
    setCameraPreset(preset);
    transitionActiveRef.current = true;
    requestRenderRef.current?.();
  };

  const handleResetView = () => {
    if (!isAdmin) return;
    setExploded(0);
    setFinish('obsidian');
    handleCameraPreset('angle');
  };

  const handleSaveStage = async () => {
    if (!isAdmin || !onSaveStage || !selectedApp) return;
    setSavingStage(true);
    try {
      await onSaveStage({
        appId: selectedApp.id,
        finish,
        exploded,
        cameraPreset,
      });
    } finally {
      setSavingStage(false);
    }
  };

  const dockApps = apps.slice(0, 6);

  return (
    <section
      id="showcase"
      aria-label="Interactive 3D Android showcase"
      className="relative scroll-mt-16 w-full h-[690px] sm:h-[720px] lg:h-[calc(100vh-64px)] lg:min-h-[620px] lg:max-h-[820px] overflow-hidden bg-[#e8eef6] border-b border-slate-200 transition-colors duration-200 dark:bg-[#070913] dark:border-slate-400/12"
      data-testid="hero-3d-section"
      data-3d-editable={isAdmin ? 'true' : 'false'}
      data-active-app={selectedApp?.slug || ''}
      data-finish={finish}
      data-exploded={exploded}
    >
      {/* Dedicated isolated WebGL mount ref container */}
      {!webglUnavailable ? (
        <div
          ref={mountRef}
          data-testid="hero-3d-canvas"
          className="absolute inset-0 w-full h-full"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#e2e8f0] via-[#e8eef6] to-[#f1f5f9] dark:from-[#0c1228] dark:via-[#070913] dark:to-[#120d26]">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            3D WebGL preview is unavailable in this browser. Browse all official apps below.
          </p>
        </div>
      )}

      {/* Subtle directional gradient scrim protecting typography legibility without dimming the right 3D stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[70%] bg-gradient-to-b from-[#f1f5f9] via-[#f1f5f9]/92 via-50% to-transparent lg:inset-y-0 lg:right-auto lg:h-full lg:w-[56%] lg:bg-gradient-to-r lg:from-[#f1f5f9]/95 lg:via-[#f1f5f9]/72 lg:to-transparent dark:from-[#070913] dark:via-[#070913]/92 dark:lg:from-[#070913]/94 dark:lg:via-[#070913]/68"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#e8eef6]/90 via-[#e8eef6]/38 to-transparent dark:from-[#070913]/90 dark:via-[#070913]/40"
      />

      {/* Semantic Hero Copy Overlay (Left Column on desktop, unobstructed right 3D phone stage) */}
      <div
        className={`pointer-events-none relative z-10 mx-auto flex h-full max-w-[1280px] flex-col justify-start px-5 pt-7 sm:px-8 sm:pt-9 lg:justify-center lg:pt-0 ${
          isAdmin ? 'lg:pb-20' : 'lg:pb-6'
        }`}
      >
        <div className="max-w-[500px]">
          <p className="text-xs font-semibold tracking-wide text-cyan-700 sm:text-[13px] dark:font-medium dark:text-cyan-300/90">
            {heroCopy.eyebrow}
          </p>

          <h1 className="mt-2.5 font-display text-[2.25rem] font-bold leading-[1.06] tracking-tight text-slate-900 sm:mt-3 sm:text-5xl lg:text-[3.5rem] dark:text-slate-50">
            {heroCopy.headline}
          </h1>

          <p className="mt-3 max-w-[44ch] text-[15px] leading-relaxed text-slate-600 sm:mt-4 sm:text-base dark:text-slate-300">
            {heroCopy.subtitle}
          </p>

          {selectedApp ? (
            <div className="pointer-events-auto mt-5 sm:mt-6">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 font-mono tabular-nums dark:text-slate-300">
                <span className="text-slate-900 font-sans font-semibold dark:text-slate-100">
                  {selectedApp.name}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedApp.version}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedApp.fileSizeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans">{selectedApp.category}</span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => onDownloadApp(selectedApp)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white transition-all duration-150 hover:bg-cyan-700 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Download {selectedApp.name} APK</span>
                </button>

                <button
                  type="button"
                  onClick={() => onInspectDetails(selectedApp)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white/95 px-4 py-2.5 text-sm font-medium text-slate-800 shadow-xs transition-colors duration-150 hover:border-slate-400 hover:bg-white hover:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1224]/90 dark:text-slate-200 dark:shadow-none dark:hover:border-slate-300/35 dark:hover:text-white"
                >
                  <span>{heroCopy.releaseNotesLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenInstallGuide}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200/95 bg-white/95 px-3 py-2 text-xs font-medium text-slate-800 shadow-xs underline-offset-4 transition-colors hover:text-cyan-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-400/22 dark:bg-[#0d1224]/92 dark:text-slate-200 dark:shadow-none dark:hover:text-cyan-300 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-1.5 lg:shadow-none lg:text-slate-700 lg:dark:bg-transparent lg:dark:text-slate-300"
                >
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{heroCopy.installGuideLabel}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenInstallGuide}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white/95 px-4 py-2.5 text-sm font-medium text-slate-800 shadow-xs transition-colors hover:border-cyan-500/50 hover:text-cyan-700 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1224]/90 dark:text-slate-200 dark:shadow-none dark:hover:border-cyan-400/45 dark:hover:text-cyan-300"
              >
                <Info className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                <span>{heroCopy.installGuideLabel}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Admin-only Collapsible Bottom 3D Control Dock (hidden for public visitors) */}
      {isAdmin && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center px-3 sm:bottom-5">
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            aria-expanded={dockOpen}
            aria-controls="hero-3d-dock"
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg rounded-b-md border border-slate-300 bg-white/95 px-3 py-1 text-[11px] font-medium text-slate-700 shadow-xs transition-colors hover:border-cyan-500/50 hover:text-slate-950 whitespace-nowrap cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1224]/95 dark:text-slate-300 dark:shadow-none dark:hover:border-cyan-400/40 dark:hover:text-white"
          >
            {dockOpen ? (
              <>
                <ChevronDown
                  className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300"
                  aria-hidden="true"
                />
                <span>Hide 3D Controls (Admin)</span>
              </>
            ) : (
              <>
                <ChevronUp
                  className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300"
                  aria-hidden="true"
                />
                <span>Show 3D Controls (Admin)</span>
              </>
            )}
          </button>

          <div
            id="hero-3d-dock"
            className={`pointer-events-auto w-full max-w-[1220px] rounded-xl border border-slate-300/90 bg-white/95 px-3.5 py-2.5 shadow-xl transition-all duration-200 dark:border-slate-400/18 dark:bg-[#0c1124]/95 dark:shadow-2xl ${
              dockOpen
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-6 opacity-0 h-0 overflow-hidden py-0 border-0'
            }`}
          >
            <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between xl:gap-3">
              {/* App screen switcher */}
              <div
                className="flex items-center gap-1 overflow-x-auto pb-0.5 xl:overflow-visible xl:pb-0"
                role="group"
                aria-label="Preview app on 3D phone"
              >
                {dockApps.map((item) => {
                  const active = selectedApp?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (isAdmin) onSelectApp(item);
                      }}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-cyan-50 text-cyan-800 border border-cyan-500/45 dark:bg-cyan-400/16 dark:text-cyan-200 dark:border-cyan-400/40'
                          : 'text-slate-600 border border-transparent hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 border-t border-slate-200 pt-2 xl:flex-nowrap xl:justify-end xl:border-t-0 xl:border-l xl:pt-0 xl:pl-3.5 shrink-0 dark:border-slate-400/12">
                {/* Exploded layer slider */}
                <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700 whitespace-nowrap shrink-0 dark:text-slate-300">
                  <span>Layers</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={exploded}
                    onChange={(e) => {
                      if (isAdmin) setExploded(Number(e.target.value));
                    }}
                    aria-label="Exploded hardware layer separation"
                    className="zx-slider w-20"
                  />
                  <span className="w-7 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {exploded}%
                  </span>
                </label>

                {/* Finish swatches */}
                <div
                  className="flex items-center gap-1.5 shrink-0"
                  role="group"
                  aria-label="Chassis finish"
                >
                  {FINISH_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (isAdmin) setFinish(opt.id);
                      }}
                      aria-label={`${opt.label} chassis finish`}
                      aria-pressed={finish === opt.id}
                      title={opt.label}
                      className={`h-4 w-4 rounded-full ${opt.swatchClass} transition-transform cursor-pointer ${
                        finish === opt.id
                          ? 'ring-2 ring-cyan-600 ring-offset-2 ring-offset-white scale-110 dark:ring-cyan-300 dark:ring-offset-[#0c1124]'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>

                {/* Camera presets */}
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  role="group"
                  aria-label="Camera angle"
                >
                  {CAMERA_OPTIONS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => handleCameraPreset(cam.id)}
                      className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        cameraPreset === cam.id
                          ? 'bg-slate-900 text-white dark:bg-slate-700/90 dark:text-white'
                          : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleResetView}
                    aria-label="Reset 3D view"
                    title="Reset 3D view"
                    className="ml-0.5 rounded p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-cyan-700 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-cyan-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                {onSaveStage && selectedApp && (
                  <button
                    type="button"
                    disabled={savingStage}
                    onClick={() => void handleSaveStage()}
                    className="inline-flex items-center gap-1 rounded-md border border-cyan-600/35 bg-cyan-50 px-2.5 py-1 text-[11px] font-semibold text-cyan-800 transition-colors hover:bg-cyan-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer dark:border-cyan-400/40 dark:bg-cyan-400/14 dark:text-cyan-200 dark:hover:bg-cyan-400/24"
                  >
                    {savingStage ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{savingStage ? 'Saving…' : 'Save'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
