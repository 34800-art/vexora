import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useVexora } from '../state/useVexoraStore';
import { VEXORA_GUMROAD_CHECKOUT_URL } from '../storage/premiumService';

export const PremiumModal: React.FC = () => {
  const {
    premiumModalOpen,
    closePremiumModal,
    premiumTriggerReason,
    premiumStatus,
    premiumConfig,
    premiumLoading,
    authUser,
    signInForPremium,
    refreshPremiumStatus,
    verifyPurchaseAutomatically,
    verifyAndUnlockPremium,
  } = useVexora();

  const [awaitingCheckout, setAwaitingCheckout] = useState(false);
  const [autoCheckStatus, setAutoCheckStatus] = useState<string | null>(null);
  const [fallbackAvailable, setFallbackAvailable] = useState(false);
  const [showFallbackForm, setShowFallbackForm] = useState(false);
  const [licenseInput, setLicenseInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const pollCountRef = useRef(0);

  const rawCheckoutUrl = premiumConfig.checkoutUrl || VEXORA_GUMROAD_CHECKOUT_URL;
  const checkoutUrl = rawCheckoutUrl.startsWith('https://')
    ? rawCheckoutUrl
    : VEXORA_GUMROAD_CHECKOUT_URL;

  const runAutomaticCheck = useCallback(async (silent = false) => {
    if (!authUser) return;
    setLocalError(null);
    if (!silent) {
      setAutoCheckStatus('Checking your Gumroad purchase securely on the server...');
    }
    try {
      const st = await verifyPurchaseAutomatically({ silent });
      if (st.unlocked) {
        setAwaitingCheckout(false);
        setAutoCheckStatus(null);
        setFallbackAvailable(false);
        setShowFallbackForm(false);
        setLocalSuccess('VEXORA Premium Pass automatically verified and unlocked on your account.');
      } else {
        if (st.reason === 'auto_verification_unavailable') {
          setFallbackAvailable(true);
        }
        if (!silent) {
          setAutoCheckStatus(
            st.message || 'No completed Gumroad purchase detected yet for this account.'
          );
        }
      }
    } catch (err) {
      if (!silent) {
        setLocalError(err instanceof Error ? err.message : 'Unable to verify Gumroad purchase.');
        setAutoCheckStatus(null);
      }
    }
  }, [authUser, verifyPurchaseAutomatically]);

  // Listen for return-from-checkout focus / visibility & periodic check ONLY while awaiting checkout
  useEffect(() => {
    if (!premiumModalOpen || !awaitingCheckout || premiumStatus.unlocked || !authUser) {
      return;
    }

    pollCountRef.current = 0;

    const handleReturnFocus = () => {
      if (document.visibilityState === 'hidden') return;
      void runAutomaticCheck(true);
    };

    window.addEventListener('focus', handleReturnFocus);
    document.addEventListener('visibilitychange', handleReturnFocus);

    const intervalId = window.setInterval(() => {
      pollCountRef.current += 1;
      if (pollCountRef.current > 30) {
        setAwaitingCheckout(false);
        window.clearInterval(intervalId);
        return;
      }
      void runAutomaticCheck(true);
    }, 4000);

    return () => {
      window.removeEventListener('focus', handleReturnFocus);
      document.removeEventListener('visibilitychange', handleReturnFocus);
      window.clearInterval(intervalId);
    };
  }, [premiumModalOpen, awaitingCheckout, premiumStatus.unlocked, authUser, runAutomaticCheck]);

  if (!premiumModalOpen) return null;

  const handleBuyClick = () => {
    setLocalError(null);
    setLocalSuccess(null);
    setAwaitingCheckout(true);
    setAutoCheckStatus(
      authUser
        ? `Checkout opened for ${authUser.email}. Complete your purchase on Gumroad and VEXORA will verify it automatically with the server.`
        : 'Checkout opened on Gumroad. Sign in with Google using your checkout email so VEXORA can verify your purchase automatically.'
    );
  };

  const handleRefresh = async () => {
    setLocalError(null);
    setLocalSuccess(null);
    try {
      await refreshPremiumStatus();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to refresh purchase status.');
    }
  };

  const handleFallbackLicenseVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalSuccess(null);
    const trimmed = licenseInput.trim();
    if (!trimmed) {
      setLocalError('Paste your Gumroad license key to verify.');
      return;
    }
    try {
      await verifyAndUnlockPremium(trimmed);
      setLocalSuccess('VEXORA Premium Pass verified and unlocked on your account.');
      setLicenseInput('');
      setShowFallbackForm(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'License verification failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-[125] flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="relative px-6 py-5 border-b border-[var(--vx-border)] bg-gradient-to-r from-violet-950/70 via-[#151226] to-amber-950/50">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <Crown className="w-3.5 h-3.5" />
                <span>{premiumConfig.priceDisplay} One-Time Unlock</span>
              </div>
              <h2 className="font-display text-xl font-extrabold text-white">
                VEXORA Premium Pass
              </h2>
              <p className="text-xs text-slate-300">
                Unlock every pro effect, transition, and cinema filter forever with automatic Gumroad purchase verification.
              </p>
            </div>
            <button
              type="button"
              onClick={closePremiumModal}
              aria-label="Close Premium Modal"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4 max-h-[78vh] overflow-y-auto text-xs">
          {premiumTriggerReason && !premiumStatus.unlocked && (
            <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 flex items-start gap-2.5 text-amber-200">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <div className="font-semibold">Premium Feature Locked</div>
                <div className="text-[11px] text-amber-200/85 mt-0.5">
                  {premiumTriggerReason} — unlock all 73+ Premium Effects, 29 Transitions, and 18 Signature Filters for{' '}
                  <strong>{premiumConfig.priceDisplay}</strong>.
                </div>
              </div>
            </div>
          )}

          {premiumStatus.unlocked ? (
            <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>VEXORA Premium Pass Active</span>
              </div>
              <div className="text-[11px] text-emerald-100/90 space-y-1">
                <div>
                  Account: <strong>{premiumStatus.email || authUser?.email || 'Verified User'}</strong>
                </div>
                {premiumStatus.saleId && (
                  <div>
                    Verified Sale: <strong className="font-mono-num">{premiumStatus.saleId}</strong>
                  </div>
                )}
                {premiumStatus.verifiedAt && (
                  <div>
                    Verified: <strong>{new Date(premiumStatus.verifiedAt).toLocaleString()}</strong>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={premiumLoading}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/50 hover:bg-emerald-900/50 text-emerald-200 font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {premiumLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>Refresh Status</span>
              </button>
            </div>
          ) : (
            <>
              {/* Included perks */}
              <div className="p-3.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-2">
                <div className="font-bold text-[var(--vx-text)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                  <span>What You Unlock Immediately</span>
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[var(--vx-text-muted)]">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>73+ Pro Effects (Blur, Curves, Liquify, Corner Pin, 3D Motion)</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>29 Transitions (Whip Pan, Film Burn, Ripple, Liquid, Shatter)</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>18 Signature Color Grading Filters & Built-in Presets</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Export Projects Using Any Premium Effects & Filters</span>
                  </li>
                </ul>
                <p className="text-[10px] text-[var(--vx-text-muted)] pt-1 border-t border-[var(--vx-border)]">
                  Basic timeline cutting, trimming, speed, transform, crop, masks, manual Adjust sliders, audio editing, and text remain 100% free.
                </p>
              </div>

              {/* Step 1: Sign In */}
              <div className="p-3.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-2">
                <div className="font-bold text-[var(--vx-text)] flex items-center justify-between">
                  <span>1. Sign In to Link Your Account</span>
                  {authUser && (
                    <span className="text-[11px] font-medium text-emerald-400 inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" />
                      {authUser.email}
                    </span>
                  )}
                </div>
                {!authUser ? (
                  <button
                    type="button"
                    onClick={signInForPremium}
                    className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[var(--vx-surface)] border border-violet-500/50 hover:border-violet-400 text-xs font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-violet-400" />
                    <span>Sign In with Google to Link Purchase</span>
                  </button>
                ) : (
                  <p className="text-[11px] text-[var(--vx-text-muted)]">
                    Use <strong className="text-[var(--vx-text)]">{authUser.email}</strong> at Gumroad checkout so your purchase unlocks automatically upon confirmation.
                  </p>
                )}
              </div>

              {/* Step 2: Buy on Gumroad & Automatic Verification */}
              <div className="p-3.5 rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-500/10 to-violet-500/10 space-y-3">
                <div className="font-bold text-[var(--vx-text)]">
                  2. Purchase {premiumConfig.priceDisplay} Lifetime Pass via Gumroad
                </div>
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleBuyClick}
                  data-testid="buy-premium-link"
                  className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
                >
                  <Crown className="w-4 h-4" />
                  <span>BUY PREMIUM ({premiumConfig.priceDisplay})</span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[var(--vx-text-muted)] inline-flex items-center gap-1.5">
                    {awaitingCheckout && !premiumStatus.unlocked && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
                    )}
                    <span>
                      {awaitingCheckout
                        ? 'Waiting for verified Gumroad sale confirmation...'
                        : 'Already completed checkout?'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void runAutomaticCheck(false)}
                    disabled={premiumLoading || !authUser}
                    data-testid="verify-purchase-button"
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[var(--vx-surface)] border border-violet-500/45 hover:border-violet-400 text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
                  >
                    {premiumLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-violet-400" />}
                    <span>Verify Purchase</span>
                  </button>
                </div>

                {autoCheckStatus && (
                  <div className="p-2.5 rounded-lg border border-violet-500/35 bg-violet-500/10 text-[11px] text-slate-200">
                    {autoCheckStatus}
                  </div>
                )}

                {/* Strict Fallback: shown ONLY when automatic verification is not possible on the server */}
                {fallbackAvailable && !showFallbackForm && (
                  <div className="pt-1 border-t border-[var(--vx-border)] flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[var(--vx-text-muted)]">
                      Automatic sale verification is unavailable right now.
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowFallbackForm(true)}
                      className="text-[11px] text-amber-300 hover:underline font-semibold shrink-0"
                    >
                      Use fallback license verification
                    </button>
                  </div>
                )}

                {fallbackAvailable && showFallbackForm && (
                  <form onSubmit={handleFallbackLicenseVerify} className="pt-2 border-t border-[var(--vx-border)] space-y-2">
                    <label className="block text-[11px] font-semibold text-[var(--vx-text)]">
                      Fallback Gumroad License Key Verification
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <KeyRound className="w-3.5 h-3.5 text-[var(--vx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={licenseInput}
                          onChange={(e) => setLicenseInput(e.target.value)}
                          placeholder="XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX"
                          className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs font-mono-num focus:outline-none focus:ring-1 focus:ring-amber-400"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={premiumLoading || !authUser}
                        className="min-h-[38px] px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0"
                      >
                        {premiumLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Verify Fallback Key</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}

          {premiumStatus.revocationReason && !premiumStatus.unlocked && (
            <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 text-[11px]">
              Notice: Previous entitlement was revoked ({premiumStatus.revocationReason}).
            </div>
          )}

          {localError && (
            <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 text-[11px]">
              {localError}
            </div>
          )}
          {localSuccess && (
            <div className="p-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[11px]">
              {localSuccess}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
