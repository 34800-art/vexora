import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response } from 'express';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = process.env.PREMIUM_DATA_DIR
  ? path.resolve(process.env.PREMIUM_DATA_DIR)
  : path.resolve(process.cwd(), '.vexora-data');
const STORE_PATH = path.join(DATA_DIR, 'premium-entitlements.json');

const DEFAULT_GUMROAD_PERMALINK = 'bqrhw';
const DEFAULT_GUMROAD_CHECKOUT_URL = 'https://gokutenshi.gumroad.com/l/bqrhw';

// Load Firebase projectId from firebase-applet-config.json (public project metadata)
function loadFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (typeof parsed.projectId === 'string' && parsed.projectId) {
        return parsed.projectId;
      }
    }
  } catch {
    // Fallback handled below
  }
  return '';
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

// Ephemeral fallback secret in local dev if PREMIUM_TOKEN_SECRET is unset (never a hardcoded static secret)
const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');
function getTokenSigningSecret(): string {
  if (process.env.PREMIUM_TOKEN_SECRET && process.env.PREMIUM_TOKEN_SECRET.length >= 16) {
    return process.env.PREMIUM_TOKEN_SECRET;
  }
  return EPHEMERAL_DEV_SECRET;
}

if (!process.env.PREMIUM_TOKEN_SECRET) {
  console.warn('[VEXORA Premium] PREMIUM_TOKEN_SECRET is not set; using ephemeral per-process HMAC secret.');
}

// ---------- Persistent Atomic Entitlement Store ----------

interface UserEntitlementRecord {
  uid: string;
  email: string;
  unlocked: boolean;
  licenseKeyHash?: string;
  licenseMask?: string;
  gumroadSaleId?: string;
  verificationMethod?: 'gumroad_api' | 'gumroad_webhook' | 'license_fallback';
  purchasedAt?: string;
  verifiedAt: string;
  lastReverifiedAt?: string;
  revokedAt?: string;
  revocationReason?: string;
}

interface LicenseBindingRecord {
  licenseKeyHash: string;
  licenseMask: string;
  uid: string;
  email: string;
  saleId?: string;
  unlocked: boolean;
  revoked: boolean;
  revocationReason?: string;
  purchasedAt?: string;
  verifiedAt: string;
  lastCheckAt: string;
}

interface SaleBindingRecord {
  saleId: string;
  uid: string;
  email: string;
  productId?: string;
  unlocked: boolean;
  revoked: boolean;
  revocationReason?: string;
  purchasedAt?: string;
  verifiedAt: string;
  lastCheckAt: string;
}

interface WebhookSaleRecord {
  saleId: string;
  email: string;
  productId: string;
  productPermalink?: string;
  licenseKeyHash?: string;
  licenseMask?: string;
  refunded: boolean;
  chargebacked: boolean;
  disputed: boolean;
  receivedAt: string;
}

interface EntitlementStoreData {
  users: Record<string, UserEntitlementRecord>;
  licensesByHash: Record<string, LicenseBindingRecord>;
  salesById: Record<string, SaleBindingRecord>;
  webhookSales: Record<string, WebhookSaleRecord>;
}

const EMPTY_STORE: EntitlementStoreData = {
  users: {},
  licensesByHash: {},
  salesById: {},
  webhookSales: {},
};

let writeChain: Promise<void> = Promise.resolve();

function readStoreSync(): EntitlementStoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) return structuredClone(EMPTY_STORE);
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      users: parsed.users || {},
      licensesByHash: parsed.licensesByHash || {},
      salesById: parsed.salesById || {},
      webhookSales: parsed.webhookSales || {},
    };
  } catch {
    return structuredClone(EMPTY_STORE);
  }
}

async function mutateStore<T>(fn: (data: EntitlementStoreData) => T | Promise<T>): Promise<T> {
  let result!: T;
  const task = writeChain.then(async () => {
    const data = readStoreSync();
    result = await fn(data);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, STORE_PATH);
  });
  writeChain = task.catch(() => undefined);
  await task;
  return result;
}

function hashLicenseKey(key: string): string {
  return crypto.createHash('sha256').update(key.trim().toUpperCase()).digest('hex');
}

function maskLicenseKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 4) return '****';
  return `••••-${clean.slice(-4)}`;
}

function signEntitlementToken(uid: string, verifiedAt: string): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24; // 24h verifiable server token
  const payload = Buffer.from(
    JSON.stringify({ uid, plan: 'premium', verifiedAt, exp }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTokenSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

// ---------- Google Firebase ID Token RS256 Verification ----------

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Google public certificates (${resp.status}).`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const json = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(json) as T;
}

async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<VerifiedFirebaseUser> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Authentication required. Please sign in with Google.');
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid authentication token format.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported or incomplete token header.');
  }

  let certs = await fetchGooglePublicCerts(false);
  if (!certs[header.kid]) {
    certs = await fetchGooglePublicCerts(true);
  }
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unable to match token signing certificate.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const sigBuf = Buffer.from(signatureB64, 'base64url');
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  if (!FIREBASE_PROJECT_ID || payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Token missing user subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) {
    throw new Error('Session expired. Please refresh or sign in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp invalid.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    emailVerified: Boolean(payload.email_verified),
  };
}

// ---------- Gumroad Configuration & Official API Helpers ----------

function getGumroadConfig() {
  const productId = (process.env.GUMROAD_PRODUCT_ID || '').trim();
  const productPermalink = (process.env.GUMROAD_PRODUCT_PERMALINK || DEFAULT_GUMROAD_PERMALINK).trim();
  const explicitCheckout = (process.env.GUMROAD_CHECKOUT_URL || '').trim();
  const checkoutUrl = explicitCheckout || DEFAULT_GUMROAD_CHECKOUT_URL;
  const accessToken = (process.env.GUMROAD_ACCESS_TOKEN || '').trim();
  const webhookSecret = (process.env.GUMROAD_WEBHOOK_SECRET || '').trim();

  return {
    productId,
    productPermalink,
    checkoutUrl,
    accessToken,
    webhookSecret,
    configured: Boolean(checkoutUrl),
    autoVerificationAvailable: Boolean(accessToken),
    licenseApiConfigured: Boolean(productId || productPermalink),
  };
}

interface GumroadSaleObject {
  id?: string;
  sale_id?: string;
  product_id?: string;
  product_name?: string;
  product_permalink?: string;
  short_product_id?: string;
  url?: string;
  email?: string;
  price?: number;
  currency?: string;
  created_at?: string;
  refunded?: boolean;
  disputed?: boolean;
  chargebacked?: boolean;
  cancelled?: boolean;
  subscription_ended_at?: string | null;
  subscription_cancelled_at?: string | null;
  license_key?: string;
}

interface GumroadVerifyResponse {
  success?: boolean;
  message?: string;
  uses?: number;
  purchase?: GumroadSaleObject;
}

interface GumroadSalesListResponse {
  success?: boolean;
  message?: string;
  sales?: GumroadSaleObject[];
  next_page_key?: string;
}

interface GumroadSingleSaleResponse {
  success?: boolean;
  message?: string;
  sale?: GumroadSaleObject;
}

interface GumroadProductsResponse {
  success?: boolean;
  products?: Array<{
    id?: string;
    name?: string;
    custom_permalink?: string | null;
    short_url?: string;
    url?: string;
  }>;
}

let cachedResolvedProductId: { permalink: string; productId: string; expiresAt: number } | null = null;

async function resolveGumroadProductId(cfg: ReturnType<typeof getGumroadConfig>): Promise<string> {
  if (cfg.productId) return cfg.productId;
  if (!cfg.accessToken || !cfg.productPermalink) return '';

  const now = Date.now();
  if (
    cachedResolvedProductId &&
    cachedResolvedProductId.permalink === cfg.productPermalink &&
    now < cachedResolvedProductId.expiresAt
  ) {
    return cachedResolvedProductId.productId;
  }

  try {
    const resp = await fetch('https://api.gumroad.com/v2/products', {
      method: 'GET',
      headers: { Authorization: `Bearer ${cfg.accessToken}` },
    });
    if (!resp.ok) return '';
    const data = (await resp.json().catch(() => ({}))) as GumroadProductsResponse;
    if (!data.success || !Array.isArray(data.products)) return '';

    const needle = cfg.productPermalink.toLowerCase();
    const matched = data.products.find((prod) => {
      const custom = String(prod.custom_permalink || '').toLowerCase();
      const shortUrl = String(prod.short_url || '').toLowerCase();
      const fullUrl = String(prod.url || '').toLowerCase();
      return (
        custom === needle ||
        shortUrl.endsWith(`/${needle}`) ||
        fullUrl.endsWith(`/${needle}`)
      );
    });
    if (matched?.id) {
      cachedResolvedProductId = {
        permalink: cfg.productPermalink,
        productId: matched.id,
        expiresAt: now + 60 * 60 * 1000,
      };
      return matched.id;
    }
  } catch {
    // Non-fatal fallback to permalink matching on sale objects
  }
  return '';
}

function isSaleForTargetProduct(
  sale: GumroadSaleObject,
  cfg: ReturnType<typeof getGumroadConfig>,
  resolvedProductId: string
): boolean {
  if (resolvedProductId) {
    return sale.product_id === resolvedProductId;
  }
  const needle = cfg.productPermalink.toLowerCase();
  if (!needle) return true;
  const salePermalink = String(sale.product_permalink || sale.short_product_id || '').toLowerCase();
  const saleUrl = String(sale.url || '').toLowerCase();
  if (salePermalink === needle || saleUrl.endsWith(`/${needle}`) || saleUrl.includes(`/l/${needle}`)) {
    return true;
  }
  // If Gumroad omits permalink fields when product_id wasn't resolved, fail closed unless product_id matches
  return false;
}

function isGumroadSaleRevoked(sale: GumroadSaleObject): { revoked: boolean; reason?: string } {
  if (sale.refunded) return { revoked: true, reason: 'Purchase refunded' };
  if (sale.chargebacked) return { revoked: true, reason: 'Purchase chargebacked' };
  if (sale.disputed) return { revoked: true, reason: 'Purchase disputed' };
  if (sale.cancelled) return { revoked: true, reason: 'Purchase cancelled' };
  return { revoked: false };
}

async function fetchGumroadSaleById(
  saleId: string,
  accessToken: string
): Promise<GumroadSingleSaleResponse> {
  const resp = await fetch(`https://api.gumroad.com/v2/sales/${encodeURIComponent(saleId.trim())}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await resp.json().catch(() => ({}))) as GumroadSingleSaleResponse;
  if (!resp.ok && !data.message) {
    throw new Error(`Gumroad sale lookup failed (${resp.status}).`);
  }
  return data;
}

async function fetchGumroadSalesForEmail(
  email: string,
  accessToken: string,
  productId?: string
): Promise<GumroadSalesListResponse> {
  const qs = new URLSearchParams();
  qs.set('email', email.trim().toLowerCase());
  if (productId) {
    qs.set('product_id', productId);
  }
  const resp = await fetch(`https://api.gumroad.com/v2/sales?${qs.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await resp.json().catch(() => ({}))) as GumroadSalesListResponse;
  if (!resp.ok && !data.message) {
    throw new Error(`Gumroad sales lookup failed (${resp.status}).`);
  }
  return data;
}

async function verifyLicenseWithGumroad(licenseKey: string): Promise<GumroadVerifyResponse> {
  const cfg = getGumroadConfig();
  if (!cfg.licenseApiConfigured) {
    throw new Error(
      'Gumroad product verification is not configured on the server yet (set GUMROAD_PRODUCT_ID or GUMROAD_PRODUCT_PERMALINK).'
    );
  }

  const form = new URLSearchParams();
  if (cfg.productId) {
    form.set('product_id', cfg.productId);
  } else if (cfg.productPermalink) {
    form.set('product_permalink', cfg.productPermalink);
  }
  form.set('license_key', licenseKey.trim());
  form.set('increment_uses_count', 'false');

  const resp = await fetch('https://api.gumroad.com/v2/licenses/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  const data = (await resp.json().catch(() => ({}))) as GumroadVerifyResponse;
  if (!resp.ok && !data.message) {
    throw new Error(`Gumroad verification request failed (${resp.status}).`);
  }
  return data;
}

// ---------- Automatic Gumroad Purchase Verification Flow ----------

interface PurchaseVerificationOutcome {
  unlocked: boolean;
  plan: 'free' | 'premium';
  uid: string;
  email: string;
  saleId: string | null;
  licenseMask: string | null;
  verifiedAt: string | null;
  entitlementToken: string | null;
  verificationMethod: string | null;
  autoVerificationAvailable: boolean;
  revocationReason: string | null;
  reason?: string;
  message?: string;
}

const REVERIFY_TTL_MS = 15 * 60 * 1000;

async function verifyUserPurchaseAutomatically(
  user: VerifiedFirebaseUser,
  optionalSaleId?: string
): Promise<PurchaseVerificationOutcome> {
  const cfg = getGumroadConfig();

  // Step 1: Check existing persisted entitlement & periodic revocation re-check
  const initialSnapshot = readStoreSync();
  const existingUser = initialSnapshot.users[user.uid];

  if (existingUser?.unlocked && !existingUser.revokedAt) {
    const licenseRevoked = Boolean(
      existingUser.licenseKeyHash && initialSnapshot.licensesByHash[existingUser.licenseKeyHash]?.revoked
    );
    const saleRevokedLocal = Boolean(
      existingUser.gumroadSaleId && initialSnapshot.salesById[existingUser.gumroadSaleId]?.revoked
    );

    if (licenseRevoked || saleRevokedLocal) {
      const reason =
        (existingUser.licenseKeyHash &&
          initialSnapshot.licensesByHash[existingUser.licenseKeyHash]?.revocationReason) ||
        (existingUser.gumroadSaleId &&
          initialSnapshot.salesById[existingUser.gumroadSaleId]?.revocationReason) ||
        'Purchase refunded or disputed.';
      await mutateStore((store) => {
        if (store.users[user.uid]) {
          store.users[user.uid].unlocked = false;
          store.users[user.uid].revokedAt = new Date().toISOString();
          store.users[user.uid].revocationReason = reason;
        }
      });
    } else {
      // Periodically re-verify active Gumroad sale with official API if token is configured
      const lastCheckMs = existingUser.lastReverifiedAt
        ? Date.parse(existingUser.lastReverifiedAt)
        : Date.parse(existingUser.verifiedAt);
      if (
        cfg.accessToken &&
        existingUser.gumroadSaleId &&
        (!Number.isFinite(lastCheckMs) || Date.now() - lastCheckMs > REVERIFY_TTL_MS)
      ) {
        try {
          const liveSaleResp = await fetchGumroadSaleById(existingUser.gumroadSaleId, cfg.accessToken);
          const liveSale = liveSaleResp.sale;
          if (liveSaleResp.success && liveSale) {
            const revStatus = isGumroadSaleRevoked(liveSale);
            const nowIso = new Date().toISOString();
            if (revStatus.revoked) {
              await mutateStore((store) => {
                if (store.users[user.uid]) {
                  store.users[user.uid].unlocked = false;
                  store.users[user.uid].revokedAt = nowIso;
                  store.users[user.uid].revocationReason = revStatus.reason;
                }
                if (existingUser.gumroadSaleId && store.salesById[existingUser.gumroadSaleId]) {
                  store.salesById[existingUser.gumroadSaleId].unlocked = false;
                  store.salesById[existingUser.gumroadSaleId].revoked = true;
                  store.salesById[existingUser.gumroadSaleId].revocationReason = revStatus.reason;
                  store.salesById[existingUser.gumroadSaleId].lastCheckAt = nowIso;
                }
              });
              return {
                unlocked: false,
                plan: 'free',
                uid: user.uid,
                email: user.email,
                saleId: null,
                licenseMask: null,
                verifiedAt: null,
                entitlementToken: null,
                verificationMethod: null,
                autoVerificationAvailable: cfg.autoVerificationAvailable,
                revocationReason: revStatus.reason || 'Purchase refunded or disputed.',
                reason: 'revoked',
                message: revStatus.reason || 'Purchase refunded or disputed.',
              };
            }
            await mutateStore((store) => {
              if (store.users[user.uid]) {
                store.users[user.uid].lastReverifiedAt = nowIso;
              }
            });
          }
        } catch {
          // Transient Gumroad outage does not prematurely lock out an already verified buyer
        }
      }

      return {
        unlocked: true,
        plan: 'premium',
        uid: user.uid,
        email: user.email || existingUser.email,
        saleId: existingUser.gumroadSaleId || null,
        licenseMask: existingUser.licenseMask || null,
        verifiedAt: existingUser.verifiedAt,
        entitlementToken: signEntitlementToken(user.uid, existingUser.verifiedAt),
        verificationMethod: existingUser.verificationMethod || 'stored',
        autoVerificationAvailable: cfg.autoVerificationAvailable,
        revocationReason: null,
      };
    }
  }

  // Require verified Google account email to bind automatic Gumroad purchase matching
  if (!user.email || !user.emailVerified) {
    return {
      unlocked: false,
      plan: 'free',
      uid: user.uid,
      email: user.email,
      saleId: null,
      licenseMask: null,
      verifiedAt: null,
      entitlementToken: null,
      verificationMethod: null,
      autoVerificationAvailable: cfg.autoVerificationAvailable,
      revocationReason: existingUser?.revocationReason || null,
      reason: 'email_unverified',
      message: 'Sign in with a verified Google email address to automatically match your Gumroad purchase.',
    };
  }

  // Step 2: Check verified Gumroad Ping webhook sales already recorded on server
  const webhookUnlock = await mutateStore((store) => {
    const matchingWebhook = Object.values(store.webhookSales).find((s) => {
      if (s.refunded || s.chargebacked || s.disputed) return false;
      if (optionalSaleId && s.saleId === optionalSaleId && s.email === user.email) return true;
      return s.email === user.email;
    });
    if (!matchingWebhook) return null;

    const saleClaimedByOther =
      matchingWebhook.saleId &&
      store.salesById[matchingWebhook.saleId] &&
      store.salesById[matchingWebhook.saleId].uid !== user.uid;
    const licenseClaimedByOther =
      matchingWebhook.licenseKeyHash &&
      store.licensesByHash[matchingWebhook.licenseKeyHash] &&
      store.licensesByHash[matchingWebhook.licenseKeyHash].uid !== user.uid;
    if (saleClaimedByOther || licenseClaimedByOther) {
      return { conflict: true as const };
    }

    const nowIso = new Date().toISOString();
    store.users[user.uid] = {
      uid: user.uid,
      email: user.email,
      unlocked: true,
      licenseKeyHash: matchingWebhook.licenseKeyHash,
      licenseMask: matchingWebhook.licenseMask,
      gumroadSaleId: matchingWebhook.saleId,
      verificationMethod: 'gumroad_webhook',
      purchasedAt: matchingWebhook.receivedAt,
      verifiedAt: nowIso,
      lastReverifiedAt: nowIso,
    };
    if (matchingWebhook.saleId) {
      store.salesById[matchingWebhook.saleId] = {
        saleId: matchingWebhook.saleId,
        uid: user.uid,
        email: user.email,
        productId: matchingWebhook.productId,
        unlocked: true,
        revoked: false,
        purchasedAt: matchingWebhook.receivedAt,
        verifiedAt: nowIso,
        lastCheckAt: nowIso,
      };
    }
    if (matchingWebhook.licenseKeyHash) {
      store.licensesByHash[matchingWebhook.licenseKeyHash] = {
        licenseKeyHash: matchingWebhook.licenseKeyHash,
        licenseMask: matchingWebhook.licenseMask || '••••',
        uid: user.uid,
        email: user.email,
        saleId: matchingWebhook.saleId,
        unlocked: true,
        revoked: false,
        purchasedAt: matchingWebhook.receivedAt,
        verifiedAt: nowIso,
        lastCheckAt: nowIso,
      };
    }
    return {
      conflict: false as const,
      saleId: matchingWebhook.saleId,
      licenseMask: matchingWebhook.licenseMask || null,
      verifiedAt: nowIso,
    };
  });

  if (webhookUnlock && !webhookUnlock.conflict) {
    return {
      unlocked: true,
      plan: 'premium',
      uid: user.uid,
      email: user.email,
      saleId: webhookUnlock.saleId,
      licenseMask: webhookUnlock.licenseMask,
      verifiedAt: webhookUnlock.verifiedAt,
      entitlementToken: signEntitlementToken(user.uid, webhookUnlock.verifiedAt),
      verificationMethod: 'gumroad_webhook',
      autoVerificationAvailable: cfg.autoVerificationAvailable,
      revocationReason: null,
    };
  }

  // Step 3: Verify automatically with Gumroad's Official Sales API (if GUMROAD_ACCESS_TOKEN is set)
  if (!cfg.accessToken) {
    return {
      unlocked: false,
      plan: 'free',
      uid: user.uid,
      email: user.email,
      saleId: null,
      licenseMask: null,
      verifiedAt: null,
      entitlementToken: null,
      verificationMethod: null,
      autoVerificationAvailable: false,
      revocationReason: existingUser?.revocationReason || null,
      reason: 'auto_verification_unavailable',
      message:
        'No verified purchase notification received yet, and automatic Gumroad Sales API lookup requires GUMROAD_ACCESS_TOKEN on the server.',
    };
  }

  const resolvedProductId = await resolveGumroadProductId(cfg);
  let matchedSale: GumroadSaleObject | null = null;
  let lastRevokedReason: string | null = null;

  // 3a: If redirect supplied a sale_id, verify that exact sale via Gumroad API and confirm email ownership
  if (optionalSaleId) {
    try {
      const singleResp = await fetchGumroadSaleById(optionalSaleId, cfg.accessToken);
      const sale = singleResp.sale;
      if (singleResp.success && sale) {
        const saleEmail = String(sale.email || '').trim().toLowerCase();
        if (
          saleEmail === user.email &&
          isSaleForTargetProduct(sale, cfg, resolvedProductId)
        ) {
          const rev = isGumroadSaleRevoked(sale);
          if (rev.revoked) {
            lastRevokedReason = rev.reason || 'Purchase refunded or disputed.';
          } else {
            matchedSale = sale;
          }
        }
      }
    } catch {
      // Fall through to email sales query
    }
  }

  // 3b: Query Gumroad /v2/sales filtered by buyer's verified email & product
  if (!matchedSale) {
    const salesResp = await fetchGumroadSalesForEmail(
      user.email,
      cfg.accessToken,
      resolvedProductId || undefined
    );
    if (salesResp.success && Array.isArray(salesResp.sales)) {
      for (const sale of salesResp.sales) {
        const saleEmail = String(sale.email || '').trim().toLowerCase();
        if (saleEmail !== user.email) continue;
        if (!isSaleForTargetProduct(sale, cfg, resolvedProductId)) continue;
        const rev = isGumroadSaleRevoked(sale);
        if (rev.revoked) {
          lastRevokedReason = rev.reason || 'Purchase refunded or disputed.';
          continue;
        }
        matchedSale = sale;
        break;
      }
    }
  }

  if (!matchedSale) {
    return {
      unlocked: false,
      plan: 'free',
      uid: user.uid,
      email: user.email,
      saleId: null,
      licenseMask: null,
      verifiedAt: null,
      entitlementToken: null,
      verificationMethod: null,
      autoVerificationAvailable: true,
      revocationReason: lastRevokedReason || existingUser?.revocationReason || null,
      reason: lastRevokedReason ? 'revoked' : 'no_purchase_found',
      message:
        lastRevokedReason ||
        `No completed VEXORA Premium purchase was found on Gumroad for ${user.email}.`,
    };
  }

  const verifiedSaleId = String(matchedSale.sale_id || matchedSale.id || '').trim();
  if (!verifiedSaleId) {
    return {
      unlocked: false,
      plan: 'free',
      uid: user.uid,
      email: user.email,
      saleId: null,
      licenseMask: null,
      verifiedAt: null,
      entitlementToken: null,
      verificationMethod: null,
      autoVerificationAvailable: true,
      revocationReason: existingUser?.revocationReason || null,
      reason: 'no_purchase_found',
      message: 'Gumroad sale record is missing a sale identifier.',
    };
  }

  const rawLicense = String(matchedSale.license_key || '').trim();
  const keyHash = rawLicense ? hashLicenseKey(rawLicense) : undefined;
  const keyMask = rawLicense ? maskLicenseKey(rawLicense) : undefined;

  const bindResult = await mutateStore((store) => {
    const existingSaleBinding = store.salesById[verifiedSaleId];
    if (existingSaleBinding && existingSaleBinding.uid !== user.uid && !existingSaleBinding.revoked) {
      return { conflict: true as const };
    }
    if (keyHash && store.licensesByHash[keyHash] && store.licensesByHash[keyHash].uid !== user.uid && !store.licensesByHash[keyHash].revoked) {
      return { conflict: true as const };
    }

    const nowIso = new Date().toISOString();
    const purchasedAt = matchedSale.created_at || nowIso;

    store.salesById[verifiedSaleId] = {
      saleId: verifiedSaleId,
      uid: user.uid,
      email: user.email,
      productId: matchedSale.product_id || resolvedProductId || undefined,
      unlocked: true,
      revoked: false,
      purchasedAt,
      verifiedAt: nowIso,
      lastCheckAt: nowIso,
    };

    if (keyHash) {
      store.licensesByHash[keyHash] = {
        licenseKeyHash: keyHash,
        licenseMask: keyMask || '••••',
        uid: user.uid,
        email: user.email,
        saleId: verifiedSaleId,
        unlocked: true,
        revoked: false,
        purchasedAt,
        verifiedAt: nowIso,
        lastCheckAt: nowIso,
      };
    }

    store.users[user.uid] = {
      uid: user.uid,
      email: user.email,
      unlocked: true,
      licenseKeyHash: keyHash,
      licenseMask: keyMask,
      gumroadSaleId: verifiedSaleId,
      verificationMethod: 'gumroad_api',
      purchasedAt,
      verifiedAt: nowIso,
      lastReverifiedAt: nowIso,
    };

    return {
      conflict: false as const,
      verifiedAt: nowIso,
    };
  });

  if (bindResult.conflict) {
    return {
      unlocked: false,
      plan: 'free',
      uid: user.uid,
      email: user.email,
      saleId: null,
      licenseMask: null,
      verifiedAt: null,
      entitlementToken: null,
      verificationMethod: null,
      autoVerificationAvailable: true,
      revocationReason: null,
      reason: 'sale_conflict',
      message: 'This Gumroad purchase is already linked to another VEXORA account.',
    };
  }

  return {
    unlocked: true,
    plan: 'premium',
    uid: user.uid,
    email: user.email,
    saleId: verifiedSaleId,
    licenseMask: keyMask || null,
    verifiedAt: bindResult.verifiedAt,
    entitlementToken: signEntitlementToken(user.uid, bindResult.verifiedAt),
    verificationMethod: 'gumroad_api',
    autoVerificationAvailable: true,
    revocationReason: null,
  };
}

// ---------- Express App Setup ----------

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: true, limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'vexora-premium-server' });
  });

  app.get('/api/premium/config', (_req: Request, res: Response) => {
    const cfg = getGumroadConfig();
    res.json({
      priceUsd: 3,
      priceDisplay: '$3',
      productName: 'VEXORA Premium Pass',
      checkoutUrl: cfg.checkoutUrl,
      configured: cfg.configured,
      autoVerificationAvailable: cfg.autoVerificationAvailable,
      licenseApiConfigured: cfg.licenseApiConfigured,
    });
  });

  app.get('/api/premium/status', async (req: Request, res: Response) => {
    try {
      const user = await verifyFirebaseIdToken(req.headers.authorization);
      const outcome = await verifyUserPurchaseAutomatically(user);
      res.json(outcome);
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Authentication failed.',
      });
    }
  });

  app.post('/api/premium/verify-purchase', async (req: Request, res: Response) => {
    try {
      const user = await verifyFirebaseIdToken(req.headers.authorization);
      const rawSaleId = typeof req.body?.saleId === 'string' ? req.body.saleId.trim() : '';
      if (rawSaleId && (rawSaleId.length > 128 || !/^[a-zA-Z0-9_\-=+/]+$/.test(rawSaleId))) {
        res.status(400).json({ error: 'Invalid sale identifier format.' });
        return;
      }

      const outcome = await verifyUserPurchaseAutomatically(user, rawSaleId || undefined);
      res.json(outcome);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Automatic purchase verification failed.';
      const status = msg.toLowerCase().includes('sign in') || msg.toLowerCase().includes('token') || msg.toLowerCase().includes('authentication') ? 401 : 400;
      res.status(status).json({ error: msg });
    }
  });

  // Fallback license key verification endpoint (retained only when automatic verification is not possible)
  app.post('/api/premium/verify-license', async (req: Request, res: Response) => {
    try {
      const user = await verifyFirebaseIdToken(req.headers.authorization);
      const rawKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey.trim() : '';
      if (!rawKey || rawKey.length < 6 || rawKey.length > 128) {
        res.status(400).json({ error: 'Please enter a valid Gumroad license key.' });
        return;
      }

      const keyHash = hashLicenseKey(rawKey);
      const keyMask = maskLicenseKey(rawKey);

      const preCheck = readStoreSync().licensesByHash[keyHash];
      if (preCheck && preCheck.uid !== user.uid && !preCheck.revoked) {
        res.status(409).json({
          error: 'This Gumroad license key is already linked to another VEXORA account.',
        });
        return;
      }

      const gumroad = await verifyLicenseWithGumroad(rawKey);
      if (!gumroad.success || !gumroad.purchase) {
        res.status(400).json({
          error: gumroad.message || 'License key could not be verified with Gumroad.',
        });
        return;
      }

      const purchase = gumroad.purchase;
      if (purchase.refunded || purchase.chargebacked || purchase.disputed) {
        await mutateStore((store) => {
          const reason = purchase.refunded
            ? 'Purchase refunded'
            : purchase.chargebacked
              ? 'Purchase chargebacked'
              : 'Purchase disputed';
          const nowIso = new Date().toISOString();
          if (store.licensesByHash[keyHash]) {
            store.licensesByHash[keyHash].unlocked = false;
            store.licensesByHash[keyHash].revoked = true;
            store.licensesByHash[keyHash].revocationReason = reason;
            store.licensesByHash[keyHash].lastCheckAt = nowIso;
          }
          if (purchase.id && store.salesById[purchase.id]) {
            store.salesById[purchase.id].unlocked = false;
            store.salesById[purchase.id].revoked = true;
            store.salesById[purchase.id].revocationReason = reason;
            store.salesById[purchase.id].lastCheckAt = nowIso;
          }
          if (store.users[user.uid]) {
            store.users[user.uid].unlocked = false;
            store.users[user.uid].revokedAt = nowIso;
            store.users[user.uid].revocationReason = reason;
          }
        });
        res.status(403).json({
          error: 'This purchase has been refunded, disputed, or chargebacked and cannot unlock Premium.',
        });
        return;
      }

      const result = await mutateStore((store) => {
        const existingBinding = store.licensesByHash[keyHash];
        if (existingBinding && existingBinding.uid !== user.uid && !existingBinding.revoked) {
          return { conflict: true as const };
        }
        if (purchase.id && store.salesById[purchase.id] && store.salesById[purchase.id].uid !== user.uid && !store.salesById[purchase.id].revoked) {
          return { conflict: true as const };
        }
        const nowIso = new Date().toISOString();
        const purchasedAt = purchase.created_at || nowIso;

        store.licensesByHash[keyHash] = {
          licenseKeyHash: keyHash,
          licenseMask: keyMask,
          uid: user.uid,
          email: user.email || (purchase.email || '').toLowerCase(),
          saleId: purchase.id,
          unlocked: true,
          revoked: false,
          purchasedAt,
          verifiedAt: nowIso,
          lastCheckAt: nowIso,
        };

        if (purchase.id) {
          store.salesById[purchase.id] = {
            saleId: purchase.id,
            uid: user.uid,
            email: user.email || (purchase.email || '').toLowerCase(),
            productId: purchase.product_id,
            unlocked: true,
            revoked: false,
            purchasedAt,
            verifiedAt: nowIso,
            lastCheckAt: nowIso,
          };
        }

        store.users[user.uid] = {
          uid: user.uid,
          email: user.email || (purchase.email || '').toLowerCase(),
          unlocked: true,
          licenseKeyHash: keyHash,
          licenseMask: keyMask,
          gumroadSaleId: purchase.id,
          verificationMethod: 'license_fallback',
          purchasedAt,
          verifiedAt: nowIso,
          lastReverifiedAt: nowIso,
        };

        return {
          conflict: false as const,
          unlocked: true,
          plan: 'premium' as const,
          uid: user.uid,
          email: user.email,
          saleId: purchase.id || null,
          licenseMask: keyMask,
          verifiedAt: nowIso,
          entitlementToken: signEntitlementToken(user.uid, nowIso),
          verificationMethod: 'license_fallback',
        };
      });

      if (result.conflict) {
        res.status(409).json({
          error: 'This Gumroad license key is already linked to another VEXORA account.',
        });
        return;
      }

      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'License verification failed.';
      const status = msg.toLowerCase().includes('sign in') || msg.toLowerCase().includes('token') ? 401 : 400;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/premium/gumroad-ping', async (req: Request, res: Response) => {
    try {
      const cfg = getGumroadConfig();
      const body = req.body || {};

      let authenticatedWebhook = false;
      if (cfg.webhookSecret) {
        const provided = String(req.query.secret || req.headers['x-gumroad-secret'] || '');
        const a = Buffer.from(provided);
        const b = Buffer.from(cfg.webhookSecret);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          res.status(401).json({ error: 'Invalid webhook secret.' });
          return;
        }
        authenticatedWebhook = true;
      }

      const saleId = String(body.sale_id || body.id || '').trim();
      let email = String(body.email || '').trim().toLowerCase();
      let productId = String(body.product_id || '').trim();
      let permalink = String(body.product_permalink || body.short_product_id || '').trim();
      let rawLicense = String(body.license_key || '').trim();
      let refunded = String(body.refunded || '').toLowerCase() === 'true' || body.refunded === true;
      let chargebacked = String(body.chargebacked || '').toLowerCase() === 'true' || body.chargebacked === true;
      let disputed = String(body.disputed || '').toLowerCase() === 'true' || body.disputed === true;

      // If no webhook secret is configured, require live server-side Gumroad API verification of sale_id
      if (!authenticatedWebhook) {
        if (!cfg.accessToken || !saleId) {
          res.status(503).json({
            error: 'Webhook authentication requires GUMROAD_WEBHOOK_SECRET or GUMROAD_ACCESS_TOKEN with a valid sale_id.',
          });
          return;
        }
        const verified = await fetchGumroadSaleById(saleId, cfg.accessToken);
        if (!verified.success || !verified.sale) {
          res.status(401).json({ error: 'Unable to verify Gumroad sale authenticity.' });
          return;
        }
        const vs = verified.sale;
        email = String(vs.email || email).trim().toLowerCase();
        productId = String(vs.product_id || productId).trim();
        permalink = String(vs.product_permalink || vs.short_product_id || permalink).trim();
        rawLicense = String(vs.license_key || rawLicense).trim();
        refunded = Boolean(vs.refunded);
        chargebacked = Boolean(vs.chargebacked);
        disputed = Boolean(vs.disputed);
      }

      if (cfg.productId && productId && productId !== cfg.productId) {
        res.status(400).json({ error: 'Product ID mismatch.' });
        return;
      }
      if (cfg.productPermalink && permalink && permalink.toLowerCase() !== cfg.productPermalink.toLowerCase()) {
        res.status(400).json({ error: 'Product permalink mismatch.' });
        return;
      }

      if (!saleId && !email && !rawLicense) {
        res.status(400).json({ error: 'Missing sale payload fields.' });
        return;
      }

      const keyHash = rawLicense ? hashLicenseKey(rawLicense) : undefined;
      const keyMask = rawLicense ? maskLicenseKey(rawLicense) : undefined;
      const nowIso = new Date().toISOString();

      await mutateStore((store) => {
        const recordKey = saleId || email || keyHash || crypto.randomUUID();
        store.webhookSales[recordKey] = {
          saleId: saleId || recordKey,
          email,
          productId,
          productPermalink: permalink,
          licenseKeyHash: keyHash,
          licenseMask: keyMask,
          refunded,
          chargebacked,
          disputed,
          receivedAt: nowIso,
        };

        if (refunded || chargebacked || disputed) {
          const reason = refunded
            ? 'Purchase refunded'
            : chargebacked
              ? 'Purchase chargebacked'
              : 'Purchase disputed';
          if (saleId && store.salesById[saleId]) {
            const uid = store.salesById[saleId].uid;
            store.salesById[saleId].unlocked = false;
            store.salesById[saleId].revoked = true;
            store.salesById[saleId].revocationReason = reason;
            store.salesById[saleId].lastCheckAt = nowIso;
            if (store.users[uid]) {
              store.users[uid].unlocked = false;
              store.users[uid].revokedAt = nowIso;
              store.users[uid].revocationReason = reason;
            }
          }
          if (keyHash && store.licensesByHash[keyHash]) {
            const uid = store.licensesByHash[keyHash].uid;
            store.licensesByHash[keyHash].unlocked = false;
            store.licensesByHash[keyHash].revoked = true;
            store.licensesByHash[keyHash].revocationReason = reason;
            store.licensesByHash[keyHash].lastCheckAt = nowIso;
            if (store.users[uid]) {
              store.users[uid].unlocked = false;
              store.users[uid].revokedAt = nowIso;
              store.users[uid].revocationReason = reason;
            }
          }
          for (const u of Object.values(store.users)) {
            if (
              (saleId && u.gumroadSaleId === saleId) ||
              (email && u.email === email)
            ) {
              u.unlocked = false;
              u.revokedAt = nowIso;
              u.revocationReason = reason;
            }
          }
        }
      });

      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process webhook.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(templatePath, 'utf8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VEXORA server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start VEXORA server:', err);
  process.exit(1);
});
