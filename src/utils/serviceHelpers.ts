import type { AccentColor, CyberService, CyberServiceIconKey } from '../types';

export const ALLOWED_SERVICE_ICONS: readonly CyberServiceIconKey[] = [
  'shield',
  'smartphone',
  'bug',
  'lock',
  'server',
  'radar',
] as const;

export const ALLOWED_SERVICE_ACCENTS: readonly AccentColor[] = [
  'cyan',
  'violet',
  'orange',
] as const;

export const MAX_CYBER_SERVICES = 24;

export interface CyberServiceInput {
  title: string;
  scope: string;
  turnaround: string;
  description: string;
  accentColor: AccentColor;
  iconKey: CyberServiceIconKey;
}

export type ServiceValidationResult =
  | { ok: true; value: CyberServiceInput }
  | { ok: false; error: string };

const ICON_SET = new Set<string>(ALLOWED_SERVICE_ICONS);
const ACCENT_SET = new Set<string>(ALLOWED_SERVICE_ACCENTS);

export function validateCyberServiceInput(raw: unknown): ServiceValidationResult {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const scope = typeof obj.scope === 'string' ? obj.scope.trim() : '';
  const turnaround = typeof obj.turnaround === 'string' ? obj.turnaround.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  const rawAccent = typeof obj.accentColor === 'string' ? obj.accentColor.trim() : 'cyan';
  const rawIcon = typeof obj.iconKey === 'string' ? obj.iconKey.trim() : 'shield';

  if (title.length < 2 || title.length > 80) {
    return { ok: false, error: 'Service title must be between 2 and 80 characters.' };
  }
  if (scope.length < 2 || scope.length > 50) {
    return { ok: false, error: 'Category / scope must be between 2 and 50 characters.' };
  }
  if (turnaround.length < 2 || turnaround.length > 36) {
    return { ok: false, error: 'Delivery time / turnaround must be between 2 and 36 characters.' };
  }
  if (description.length < 10 || description.length > 400) {
    return { ok: false, error: 'Description must be between 10 and 400 characters.' };
  }

  if (!ACCENT_SET.has(rawAccent)) {
    return { ok: false, error: 'Invalid accent color.' };
  }
  if (!ICON_SET.has(rawIcon)) {
    return { ok: false, error: 'Invalid service icon.' };
  }

  return {
    ok: true,
    value: {
      title,
      scope,
      turnaround,
      description,
      accentColor: rawAccent as AccentColor,
      iconKey: rawIcon as CyberServiceIconKey,
    },
  };
}

export function slugifyServiceId(title: string, existingIds: Iterable<string>): string {
  const taken = new Set(existingIds);
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'service';

  if (!taken.has(base) && base !== 'custom') {
    return base;
  }

  let n = 2;
  while (taken.has(`${base}-${n}`)) {
    n += 1;
  }
  return `${base}-${n}`;
}

export function isValidCyberServiceRecord(item: unknown): item is CyberService {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.id.length > 0 &&
    typeof r.title === 'string' &&
    typeof r.scope === 'string' &&
    typeof r.turnaround === 'string' &&
    typeof r.description === 'string' &&
    typeof r.accentColor === 'string' &&
    ACCENT_SET.has(r.accentColor) &&
    typeof r.iconKey === 'string' &&
    ICON_SET.has(r.iconKey)
  );
}
