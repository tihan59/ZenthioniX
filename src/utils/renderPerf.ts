export type RenderTier = 'software' | 'mobile-lite' | 'desktop-full';
export type RenderMode = 'on-demand' | 'continuous';

export interface RenderEnvInput {
  isSoftwareGl: boolean;
  viewportWidth: number;
  isCoarsePointer: boolean;
  devicePixelRatio: number;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  reducedMotion?: boolean;
  maxHardwareAnisotropy?: number;
}

export interface RenderProfile {
  tier: RenderTier;
  renderMode: RenderMode;
  pixelRatio: number;
  antialias: boolean;
  enableShadows: boolean;
  enableRectAreaLight: boolean;
  enableAnisotropyBrdf: boolean;
  enableDamping: boolean;
  maxTextureAnisotropy: number;
  precompileShaders: boolean;
  useTouchPanY: boolean;
}

/**
 * Computes a deterministic WebGL quality & pacing profile that keeps the exact
 * same 3D scene composition while eliminating mobile GPU/thermal/scroll lag.
 */
export function computeRenderProfile(env: RenderEnvInput): RenderProfile {
  const safeDpr = Number.isFinite(env.devicePixelRatio) && env.devicePixelRatio > 0
    ? env.devicePixelRatio
    : 1;
  const hwAniso = Math.max(1, env.maxHardwareAnisotropy ?? 4);
  const cores = env.hardwareConcurrency ?? 8;
  const memGb = env.deviceMemory ?? 8;
  const reducedMotion = Boolean(env.reducedMotion);

  if (env.isSoftwareGl) {
    return {
      tier: 'software',
      renderMode: 'on-demand',
      pixelRatio: 1,
      antialias: false,
      enableShadows: false,
      enableRectAreaLight: false,
      enableAnisotropyBrdf: false,
      enableDamping: false,
      maxTextureAnisotropy: 1,
      precompileShaders: false,
      useTouchPanY: env.isCoarsePointer || env.viewportWidth < 1024,
    };
  }

  const isLowSpecDevice = cores <= 4 || memGb <= 3;
  const isMobileViewport = env.isCoarsePointer || env.viewportWidth < 1024;

  if (isMobileViewport || isLowSpecDevice) {
    return {
      tier: 'mobile-lite',
      // Renders at full 60fps during touch drag, pinch-zoom, damping settle, or UI updates;
      // drops to 0% GPU/CPU immediately once settled so mobile scrolling stays silky smooth.
      renderMode: 'on-demand',
      pixelRatio: isLowSpecDevice ? 1 : Math.min(safeDpr, 1.25),
      antialias: !isLowSpecDevice,
      enableShadows: false,
      enableRectAreaLight: false,
      enableAnisotropyBrdf: false,
      enableDamping: !reducedMotion,
      maxTextureAnisotropy: Math.min(hwAniso, 2),
      precompileShaders: false,
      useTouchPanY: isMobileViewport,
    };
  }

  return {
    tier: 'desktop-full',
    renderMode: reducedMotion ? 'on-demand' : 'continuous',
    pixelRatio: Math.min(safeDpr, 2),
    antialias: true,
    enableShadows: true,
    enableRectAreaLight: true,
    enableAnisotropyBrdf: true,
    enableDamping: !reducedMotion,
    maxTextureAnisotropy: Math.min(hwAniso, 8),
    precompileShaders: true,
    useTouchPanY: false,
  };
}
