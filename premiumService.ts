import { FILTER_CATALOG } from '../data/filtersCatalog';
import { EFFECT_CATALOG } from '../effects/effectRegistry';
import { TRANSITION_CATALOG } from '../transitions/transitionRegistry';
import { Project } from '../types/vexora';

export const VEXORA_GUMROAD_CHECKOUT_URL = 'https://gokutenshi.gumroad.com/l/bqrhw';

export interface PremiumConfig {
  priceUsd: number;
  priceDisplay: string;
  productName: string;
  checkoutUrl: string;
  configured: boolean;
  autoVerificationAvailable: boolean;
  licenseApiConfigured: boolean;
}

export interface PremiumStatus {
  unlocked: boolean;
  plan: 'free' | 'premium';
  uid: string | null;
  email: string | null;
  saleId: string | null;
  licenseMask: string | null;
  verifiedAt: string | null;
  entitlementToken: string | null;
  verificationMethod?: string | null;
  autoVerificationAvailable?: boolean;
  revocationReason?: string | null;
  reason?: string | null;
  message?: string | null;
}

export interface ProjectPremiumUsage {
  hasPremium: boolean;
  effects: string[];
  filters: string[];
  transitions: string[];
  summary: string[];
}

export const FREE_PREMIUM_STATUS: PremiumStatus = {
  unlocked: false,
  plan: 'free',
  uid: null,
  email: null,
  saleId: null,
  licenseMask: null,
  verifiedAt: null,
  entitlementToken: null,
  verificationMethod: null,
  autoVerificationAvailable: false,
  revocationReason: null,
  reason: null,
  message: null,
};

function normalizeStatusResponse(data: Record<string, unknown>): PremiumStatus {
  const unlocked = Boolean(data.unlocked);
  return {
    unlocked,
    plan: unlocked ? 'premium' : 'free',
    uid: typeof data.uid === 'string' ? data.uid : null,
    email: typeof data.email === 'string' ? data.email : null,
    saleId: typeof data.saleId === 'string' ? data.saleId : null,
    licenseMask: typeof data.licenseMask === 'string' ? data.licenseMask : null,
    verifiedAt: typeof data.verifiedAt === 'string' ? data.verifiedAt : null,
    entitlementToken: typeof data.entitlementToken === 'string' ? data.entitlementToken : null,
    verificationMethod: typeof data.verificationMethod === 'string' ? data.verificationMethod : null,
    autoVerificationAvailable:
      typeof data.autoVerificationAvailable === 'boolean' ? data.autoVerificationAvailable : undefined,
    revocationReason: typeof data.revocationReason === 'string' ? data.revocationReason : null,
    reason: typeof data.reason === 'string' ? data.reason : null,
    message: typeof data.message === 'string' ? data.message : null,
  };
}

export async function fetchPremiumConfig(): Promise<PremiumConfig> {
  try {
    const resp = await fetch('/api/premium/config');
    if (!resp.ok) throw new Error('Unable to load checkout configuration.');
    const raw = (await resp.json()) as Partial<PremiumConfig>;
    return {
      priceUsd: typeof raw.priceUsd === 'number' ? raw.priceUsd : 3,
      priceDisplay: raw.priceDisplay || '$3',
      productName: raw.productName || 'VEXORA Premium Pass',
      checkoutUrl: raw.checkoutUrl || VEXORA_GUMROAD_CHECKOUT_URL,
      configured: raw.configured !== false,
      autoVerificationAvailable: Boolean(raw.autoVerificationAvailable),
      licenseApiConfigured: raw.licenseApiConfigured !== false,
    };
  } catch {
    return {
      priceUsd: 3,
      priceDisplay: '$3',
      productName: 'VEXORA Premium Pass',
      checkoutUrl: VEXORA_GUMROAD_CHECKOUT_URL,
      configured: true,
      autoVerificationAvailable: false,
      licenseApiConfigured: true,
    };
  }
}

export async function fetchPremiumStatus(idToken: string): Promise<PremiumStatus> {
  const resp = await fetch('/api/premium/status', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Failed to verify Premium status.');
  }
  return normalizeStatusResponse(data);
}

export async function verifyGumroadPurchase(
  idToken: string,
  saleId?: string
): Promise<PremiumStatus> {
  const resp = await fetch('/api/premium/verify-purchase', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(saleId ? { saleId: saleId.trim() } : {}),
  });
  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Automatic purchase verification failed.');
  }
  return normalizeStatusResponse(data);
}

// Fallback manual license verification (used only when automatic verification is not possible)
export async function verifyPremiumLicense(
  idToken: string,
  licenseKey: string
): Promise<PremiumStatus> {
  const resp = await fetch('/api/premium/verify-license', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ licenseKey: licenseKey.trim() }),
  });
  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'License verification failed.');
  }
  return normalizeStatusResponse(data);
}

export function getProjectPremiumUsage(project: Project | null): ProjectPremiumUsage {
  if (!project) {
    return { hasPremium: false, effects: [], filters: [], transitions: [], summary: [] };
  }
  const effectsSet = new Set<string>();
  const filtersSet = new Set<string>();
  const transitionsSet = new Set<string>();

  for (const clip of project.clips) {
    for (const eff of clip.effects || []) {
      if (!eff.enabled) continue;
      const def = EFFECT_CATALOG.find((d) => d.id === eff.effectId);
      if (def?.isPremium) {
        effectsSet.add(def.name);
      }
    }
    for (const flt of clip.filters || []) {
      if (!flt.enabled) continue;
      const def = FILTER_CATALOG.find((d) => d.id === flt.filterId);
      if (def?.isPremium) {
        filtersSet.add(def.name);
      }
    }
    const transCandidates = [
      clip.transitionIn,
      clip.transitionOut,
      clip.transitionConfig,
      clip.transitionClip,
    ];
    for (const tr of transCandidates) {
      if (!tr?.transitionId) continue;
      const def = TRANSITION_CATALOG.find((d) => d.id === tr.transitionId);
      if (def?.isPremium) {
        transitionsSet.add(def.name);
      }
    }
  }

  const effects = Array.from(effectsSet);
  const filters = Array.from(filtersSet);
  const transitions = Array.from(transitionsSet);
  const summary = [
    ...effects.map((n) => `Effect: ${n}`),
    ...filters.map((n) => `Filter: ${n}`),
    ...transitions.map((n) => `Transition: ${n}`),
  ];

  return {
    hasPremium: summary.length > 0,
    effects,
    filters,
    transitions,
    summary,
  };
}
