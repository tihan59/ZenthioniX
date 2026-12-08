export const APP_CATEGORIES = [
  'Social & Worlds',
  'Utilities & Security',
  'Productivity',
  'Audio & Media',
  'Games',
  'Developer Tools',
  'Lifestyle',
] as const;

export type AppCategory = (typeof APP_CATEGORIES)[number];

export type AccentColor = 'cyan' | 'violet' | 'orange';

export interface AppRelease {
  id: string;
  name: string;
  slug: string;
  packageId: string;
  version: string;
  fileSizeBytes: number;
  fileSizeLabel: string;
  category: AppCategory;
  releaseDate: string; // YYYY-MM-DD
  minAndroid: string;
  description: string;
  releaseNotes: string;
  iconUrl: string;
  screenshots?: string[];
  accentColor: AccentColor;
  apkFileName: string;
  downloadFileName: string;
  sha256: string;
  downloads: number;
  featured: boolean;
  published: boolean;
  isSampleBuild?: boolean;
  hasCustomApk?: boolean;
  iconCropScale?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SemanticMatch {
  appId: string;
  score: number; // 0..1 cosine similarity
  app: AppRelease;
}

export interface AuthStatus {
  configured: boolean;
  needsSetup: boolean;
  envManaged: boolean;
  authenticated: boolean;
  username: string | null;
  authProvider: 'server' | null;
}

export type ChassisFinish = 'obsidian' | 'indigo' | 'copper';
export type CameraPreset = 'angle' | 'front' | 'rear' | 'top';

export interface Stage3DSettings {
  appId: string;
  finish: ChassisFinish;
  exploded: number; // 0..100
  cameraPreset: CameraPreset;
}

export const DEFAULT_STAGE_3D_SETTINGS: Stage3DSettings = {
  appId: 'faizoworld',
  finish: 'obsidian',
  exploded: 0,
  cameraPreset: 'angle',
};

export interface SiteContactSettings {
  facebookUrl: string;
  whatsappNumber: string;
  email: string;
}

export const DEFAULT_CONTACT_SETTINGS: SiteContactSettings = {
  facebookUrl: 'https://www.facebook.com/Zenthionix',
  whatsappNumber: '+8801744548785',
  email: 'zenthionixhelp@gmail.com',
};

export type CyberServiceIconKey =
  | 'shield'
  | 'smartphone'
  | 'bug'
  | 'lock'
  | 'server'
  | 'radar';

export interface CyberService {
  id: string;
  title: string;
  scope: string;
  turnaround: string;
  description: string;
  accentColor: AccentColor;
  iconKey: CyberServiceIconKey;
}

export type InquiryKind = 'service' | 'app_review';
export type InquiryContactMethod = 'whatsapp' | 'email' | 'facebook' | 'none';
export type InquiryUrgency = 'standard' | 'urgent';
export type InquiryStatus = 'new' | 'in_progress' | 'replied' | 'closed';

export interface ServiceInquiry {
  id: string;
  referenceCode: string;
  kind?: InquiryKind;
  name: string;
  contactMethod: InquiryContactMethod;
  contactValue: string;
  serviceId: string;
  serviceTitle: string;
  targetScope: string;
  appId?: string;
  appName?: string;
  appVersion?: string;
  rating?: number;
  urgency: InquiryUrgency;
  message: string;
  status: InquiryStatus;
  adminNote: string;
  isPublic?: boolean;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAppReview {
  id: string;
  appId: string;
  appName: string;
  appVersion: string;
  authorName: string;
  rating?: number;
  comment: string;
  createdAt: string;
}
