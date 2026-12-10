'use client';

import React, { useState } from 'react';
import {
  PlatformSettings,
  SupportedCurrency,
  IntegrationHealthReport,
} from '@/utils/platform-settings';
import {
  savePlatformSettingsAction,
  resetPlatformSettingsToDefaultsAction,
  getIntegrationHealthAction,
  sendTestSupportEmailAction,
} from '@/app/actions/platform-settings';
import { invalidateLivePricingCache } from '@/utils/use-live-pricing';
import { buildRegionalPricesFromGbp } from '@/utils/localization';
import ThemedSelect from '@/components/ui/ThemedSelect';

interface AdminSettingsClientProps {
  initialSettings: PlatformSettings;
  initialHealth: IntegrationHealthReport;
}

type SectionTab =
  | 'all'
  | 'integrations'
  | 'storefront'
  | 'support'
  | 'ai'
  | 'marketing'
  | 'seo';

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-brand-pink focus:ring-2 focus:ring-brand-pink/15 focus:outline-none text-sm font-semibold text-slate-900 transition-all';

const NUMBER_INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-brand-pink focus:ring-2 focus:ring-brand-pink/15 focus:outline-none text-sm font-black text-slate-900 tabular-nums transition-all';

const LABEL_CLASS =
  'block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5';

function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  badge,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  badge?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 p-4 rounded-2xl border border-slate-200/70 bg-slate-50/60 hover:bg-slate-50 transition-colors">
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-bold text-slate-900 leading-snug">{label}</span>
          {badge && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-brand-pink/10 text-brand-pink whitespace-nowrap">
              {badge}
            </span>
          )}
        </div>
        {description && (
          <p className="text-xs text-slate-500 font-medium leading-relaxed break-words">
            {description}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-pink/30 mt-0.5 ${
          checked ? 'bg-brand-pink' : 'bg-slate-300'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

function SectionHeader({
  eyebrow,
  title,
  description,
  eyebrowTone = 'pink',
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  eyebrowTone?: 'pink' | 'emerald';
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
      <div className="space-y-1 min-w-0">
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest ${
            eyebrowTone === 'emerald'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
              : 'bg-brand-pink/10 text-brand-pink'
          }`}
        >
          {eyebrow}
        </span>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight pt-0.5">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed max-w-2xl">
          {description}
        </p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function AdminSettingsClient({
  initialSettings,
  initialHealth,
}: AdminSettingsClientProps) {
  const [settings, setSettings] = useState<PlatformSettings>(initialSettings);
  const [savedSnapshot, setSavedSnapshot] = useState<PlatformSettings>(initialSettings);
  const [health, setHealth] = useState<IntegrationHealthReport>(initialHealth);
  const [activeTab, setActiveTab] = useState<SectionTab>('all');

  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);

  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const hasUnsavedChanges =
    JSON.stringify({ ...settings, updatedAt: '', updatedBy: '' }) !==
    JSON.stringify({ ...savedSnapshot, updatedAt: '', updatedBy: '' });

  const updateField = <K extends keyof PlatformSettings>(
    key: K,
    value: PlatformSettings[K]
  ) => {
    setSettings((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleSaveAll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setToast(null);
    try {
      const res = await savePlatformSettingsAction(settings);
      if (res.success && res.settings) {
        setSettings(res.settings);
        setSavedSnapshot(res.settings);
        invalidateLivePricingCache();
        setToast({
          type: 'success',
          message:
            'Settings saved & published live across Storefront, Pricing, Checkout, Stripe, Gifts & Free Tools.',
        });
      } else {
        setToast({
          type: 'error',
          message: res.error || 'Failed to save settings.',
        });
      }
    } catch (err: any) {
      setToast({
        type: 'error',
        message: err?.message || 'Unexpected error while saving settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setIsResetting(true);
    setToast(null);
    try {
      const res = await resetPlatformSettingsToDefaultsAction();
      if (res.success && res.settings) {
        setSettings(res.settings);
        setSavedSnapshot(res.settings);
        invalidateLivePricingCache();
        setToast({
          type: 'success',
          message: 'Platform settings restored to factory defaults across the site.',
        });
      }
    } finally {
      setIsResetting(false);
    }
  };

  const handleRefreshHealth = async () => {
    setIsCheckingHealth(true);
    try {
      const nextHealth = await getIntegrationHealthAction();
      setHealth(nextHealth);
      setToast({
        type: 'success',
        message: 'Live integration health checks refreshed.',
      });
    } finally {
      setIsCheckingHealth(false);
    }
  };

  const handleSendTestEmail = async () => {
    setIsSendingTestEmail(true);
    setToast(null);
    try {
      if (hasUnsavedChanges) {
        const saved = await savePlatformSettingsAction(settings);
        if (saved.success && saved.settings) {
          setSettings(saved.settings);
          setSavedSnapshot(saved.settings);
        }
      }
      const res = await sendTestSupportEmailAction(settings.supportEmail);
      if (res.success) {
        setToast({
          type: 'success',
          message: `Test verification email sent to ${res.recipient}${
            res.emailId ? ` (Resend ID: ${res.emailId})` : ''
          }.`,
        });
      } else {
        setToast({
          type: 'error',
          message: res.error || 'Could not send test email.',
        });
      }
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  const connectedCount = health.items.filter((i) => i.status === 'connected').length;

  const navTabs: Array<{ id: SectionTab; label: string; count?: string }> = [
    { id: 'all', label: 'All Settings' },
    {
      id: 'integrations',
      label: 'Integrations',
      count: `${connectedCount}/${health.items.length}`,
    },
    { id: 'storefront', label: 'Storefront' },
    { id: 'support', label: 'Support & Email' },
    { id: 'ai', label: 'AI & QA' },
    { id: 'marketing', label: 'Marketing' },
    { id: 'seo', label: 'SEO & Socials' },
  ];

  const showSection = (sec: Exclude<SectionTab, 'all'>) =>
    activeTab === 'all' || activeTab === sec;

  const isSingleGridSection =
    activeTab === 'storefront' ||
    activeTab === 'support' ||
    activeTab === 'ai' ||
    activeTab === 'marketing';

  return (
    <div className="space-y-6 pb-20">
      {/* Top Header & Global Action Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5 bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sm:p-7">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black text-brand-dark uppercase tracking-tight leading-none">
              Platform <span className="text-brand-pink italic">Settings</span>
            </h1>
            {hasUnsavedChanges ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                Unsaved Changes
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">
                ✓ Saved
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Global storefront pricing, support SLA, AI engines, marketing guardrails, SEO &amp; live API connections.
          </p>
          {savedSnapshot.updatedAt && (
            <p className="text-[11px] text-slate-400 font-medium">
              Last saved {new Date(savedSnapshot.updatedAt).toLocaleString()} by{' '}
              <span className="font-semibold text-slate-600">{savedSnapshot.updatedBy}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleSendTestEmail}
            disabled={isSendingTestEmail}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-brand-pink hover:text-brand-pink text-slate-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isSendingTestEmail ? 'Sending…' : '✉ Test Email'}
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={isResetting}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isResetting ? 'Resetting…' : 'Reset Defaults'}
          </button>
          <button
            type="button"
            onClick={() => handleSaveAll()}
            disabled={isSaving}
            className="px-5 py-2.5 rounded-xl bg-brand-pink hover:bg-slate-900 text-white text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-brand-pink/20 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isSaving ? 'Saving…' : 'Save Settings →'}
          </button>
        </div>
      </div>

      {/* Toast Feedback Banner */}
      {toast && (
        <div
          className={`rounded-2xl p-4 flex items-center justify-between gap-4 border ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-7 h-7 rounded-lg text-white flex items-center justify-center font-black text-xs shrink-0 ${
                toast.type === 'success' ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            >
              {toast.type === 'success' ? '✓' : '!'}
            </span>
            <p className="text-xs sm:text-sm font-bold break-words">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[11px] font-black uppercase tracking-wider opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Clean Single-Row Section Filter Tabs */}
      <div className="bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-xs overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                      active
                        ? 'bg-brand-pink text-white'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* INTEGRATIONS HEALTH */}
      {showSection('integrations') && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sm:p-7 space-y-5">
          <SectionHeader
            eyebrow="Live System Diagnostics"
            eyebrowTone="emerald"
            title="External Integrations & API Health"
            description="Real-time connection status for your database, Stripe checkout, Resend email delivery, Gemini AI, ElevenLabs audio, and Buffer social queue."
            action={
              <button
                type="button"
                onClick={handleRefreshHealth}
                disabled={isCheckingHealth}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:border-slate-900 text-xs font-bold text-slate-700 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {isCheckingHealth ? 'Checking…' : '↻ Re-Test Connections'}
              </button>
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {health.items.map((item) => {
              const isTestMode =
                item.id === 'stripe' &&
                String(item.mode || '').toUpperCase().includes('TEST');

              const badgeStyles =
                item.status === 'missing'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : item.status === 'warning' || isTestMode
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200';

              const dotColor =
                item.status === 'missing'
                  ? 'bg-rose-500'
                  : item.status === 'warning' || isTestMode
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';

              // Guarantee compact single-line badge label even if an older server payload has a long project ref
              const rawBadge = String(item.mode || item.status || 'Ready').trim();
              const compactBadge =
                rawBadge.length > 18
                  ? item.status === 'connected'
                    ? 'CONNECTED'
                    : rawBadge.slice(0, 16) + '…'
                  : rawBadge;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-slate-300/80 transition-all p-5 flex flex-col justify-between gap-4 min-w-0 overflow-hidden"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 truncate min-w-0">
                        {item.category}
                      </span>
                      <span
                        title={rawBadge}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border shrink-0 whitespace-nowrap ${badgeStyles}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                        {compactBadge}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-black text-slate-900 leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed break-words">
                      {item.detail}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px] min-w-0">
                    <span
                      title={item.envKeyHint}
                      className="text-slate-400 font-mono truncate min-w-0"
                    >
                      {item.envKeyHint}
                    </span>
                    <span
                      className={`font-bold shrink-0 whitespace-nowrap ${
                        item.status === 'missing'
                          ? 'text-rose-600'
                          : isTestMode
                            ? 'text-amber-700'
                            : item.status === 'warning'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                      }`}
                    >
                      {item.status === 'missing'
                        ? 'Action Needed'
                        : isTestMode
                          ? 'Test Keys'
                          : item.status === 'warning'
                            ? 'Fallback'
                            : 'Ready'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTIONS 1–4: Balanced 2-Column Grid on "All", Full-Width Focus on Single Tab */}
      {(showSection('storefront') ||
        showSection('support') ||
        showSection('ai') ||
        showSection('marketing')) && (
        <div
          className={
            isSingleGridSection
              ? 'max-w-4xl space-y-6'
              : 'grid grid-cols-1 xl:grid-cols-2 items-start gap-6'
          }
        >
          {/* STOREFRONT, PRICING & ANNOUNCEMENTS */}
          {showSection('storefront') && (
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sm:p-7 space-y-6 min-w-0">
              <SectionHeader
                eyebrow="Commerce & Conversion"
                title="Storefront, Pricing & Announcements"
                description="Manage default tier pricing, VIP waitlist limits, and site-wide promo banners."
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className={LABEL_CLASS}>Basic 5–6 (£)</label>
                  <input
                    type="number"
                    min={1}
                    value={settings.basicTierPriceGbp}
                    onChange={(e) => updateField('basicTierPriceGbp', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Premium 7–10 (£)</label>
                  <input
                    type="number"
                    min={1}
                    value={settings.premiumTierPriceGbp}
                    onChange={(e) => updateField('premiumTierPriceGbp', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Grand 11–16 (£)</label>
                  <input
                    type="number"
                    min={1}
                    value={settings.grandTierPriceGbp}
                    onChange={(e) => updateField('grandTierPriceGbp', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Currency</label>
                  <ThemedSelect
                    value={settings.defaultCurrency}
                    onChange={(val) =>
                      updateField('defaultCurrency', val as SupportedCurrency)
                    }
                    variant="light"
                    accent="pink"
                    size="md"
                    rounded="xl"
                    ariaLabel="Admin Currency"
                    className="w-full"
                    options={[
                      { value: 'GBP', label: 'GBP (£)' },
                      { value: 'USD', label: 'USD ($)' },
                      { value: 'AUD', label: 'AUD (A$)' },
                      { value: 'EUR', label: 'EUR (€)' },
                      { value: 'CAD', label: 'CAD (CA$)' },
                    ]}
                  />
                </div>
              </div>

              {(() => {
                const preview = buildRegionalPricesFromGbp({
                  basic: settings.basicTierPriceGbp,
                  premium: settings.premiumTierPriceGbp,
                  grand: settings.grandTierPriceGbp,
                  subscribe: settings.unlimitedPassPriceGbp,
                });
                return (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 px-4 py-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-[0.18em] text-brand-pink">
                        ⚡ Live Single Source of Truth
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">
                        Feeds Storefront, Pricing, Checkout, Stripe, Gifts &amp; Free Tools
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-slate-700">
                      <span>GBP: £{preview.GBP.basic} / £{preview.GBP.premium} / £{preview.GBP.grand}</span>
                      <span>USD: ${preview.USD.basic} / ${preview.USD.premium} / ${preview.USD.grand}</span>
                      <span>AUD: A${preview.AUD.basic} / A${preview.AUD.premium} / A${preview.AUD.grand}</span>
                      <span>EUR: €{preview.EUR.basic} / €{preview.EUR.premium} / €{preview.EUR.grand}</span>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-3">
                <ToggleSwitch
                  checked={settings.first50WaitlistEnabled}
                  onChange={(v) => updateField('first50WaitlistEnabled', v)}
                  label="First 50 VIP Waitlist Banner & Popup"
                  badge={`Cap: ${settings.first50VipCap} VIPs`}
                  description="Displays the 'First 50 VIP Launch List' countdown banner and 3-second welcome modal on the public marketing site."
                />

                {settings.first50WaitlistEnabled && (
                  <div className="ml-3 pl-4 border-l-2 border-brand-pink/30 py-1">
                    <label className={LABEL_CLASS}>VIP Free Mystery Cap (Spots)</label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={settings.first50VipCap}
                      onChange={(e) => updateField('first50VipCap', Number(e.target.value))}
                      className="w-40 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-brand-pink focus:ring-2 focus:ring-brand-pink/15 focus:outline-none text-sm font-black text-slate-900 tabular-nums"
                    />
                  </div>
                )}

                <ToggleSwitch
                  checked={settings.announcementBannerEnabled}
                  onChange={(v) => updateField('announcementBannerEnabled', v)}
                  label="Custom Top Promo Announcement Bar"
                  description="Show a custom promotional announcement bar across the top of the storefront."
                />

                {settings.announcementBannerEnabled && (
                  <div className="p-4 rounded-2xl border border-brand-pink/20 bg-brand-pink/5 space-y-3.5">
                    <div>
                      <label className={LABEL_CLASS}>Announcement Copy</label>
                      <input
                        type="text"
                        value={settings.announcementBannerText}
                        onChange={(e) => updateField('announcementBannerText', e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-brand-pink focus:outline-none text-sm font-semibold text-slate-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={LABEL_CLASS}>CTA Button Label</label>
                        <input
                          type="text"
                          value={settings.announcementBannerCtaLabel}
                          onChange={(e) =>
                            updateField('announcementBannerCtaLabel', e.target.value)
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-brand-pink focus:outline-none text-sm font-semibold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLASS}>CTA Target Link</label>
                        <input
                          type="text"
                          value={settings.announcementBannerCtaHref}
                          onChange={(e) =>
                            updateField('announcementBannerCtaHref', e.target.value)
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-brand-pink focus:outline-none text-sm font-semibold text-slate-900"
                        />
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-center gap-3">
                      <span className="font-bold">{settings.announcementBannerText}</span>
                      <span className="px-2.5 py-1 rounded-full bg-brand-pink text-white font-black uppercase tracking-wider text-[10px]">
                        {settings.announcementBannerCtaLabel}
                      </span>
                    </div>
                  </div>
                )}

                <ToggleSwitch
                  checked={settings.checkoutPaused}
                  onChange={(v) => updateField('checkoutPaused', v)}
                  label="Pause New Storefront Checkouts (Maintenance Mode)"
                  description="Temporarily pause new Stripe checkouts while keeping active live game lobbies running."
                />
              </div>
            </div>
          )}

          {/* SUPPORT, TICKETING & EMAIL NOTIFICATIONS */}
          {showSection('support') && (
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sm:p-7 space-y-6 min-w-0">
              <SectionHeader
                eyebrow="Customer Care & Alerts"
                title="Support, Ticketing & Email Routing"
                description="Configure your official support inbox, customer SLA response promise, and automated email triggers."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Primary Support Email</label>
                  <input
                    type="email"
                    value={settings.supportEmail}
                    onChange={(e) => updateField('supportEmail', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Sender Display Name</label>
                  <input
                    type="text"
                    value={settings.senderDisplayName}
                    onChange={(e) => updateField('senderDisplayName', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Response SLA Promise (Hours)</label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={settings.ticketSlaHours}
                    onChange={(e) => updateField('ticketSlaHours', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>CC Alert Emails (Optional)</label>
                  <input
                    type="text"
                    placeholder="team@backpocketgames.com"
                    value={settings.ccNotificationEmails}
                    onChange={(e) => updateField('ccNotificationEmails', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="space-y-3">
                <ToggleSwitch
                  checked={settings.autoFaqReminderInTicketEmails}
                  onChange={(v) => updateField('autoFaqReminderInTicketEmails', v)}
                  label="Include 48h SLA & Public FAQ Callout in Ticket Emails"
                  badge="Active"
                  description="Automatically sends the customer a branded copy of their ticket stating you will respond within the SLA window and linking to /en/faq."
                />
                <ToggleSwitch
                  checked={settings.notifyOnNewTicket}
                  onChange={(v) => updateField('notifyOnNewTicket', v)}
                  label="Email Admin on New Support Ticket"
                  description={`Send an instant branded copy + attachments to ${settings.supportEmail} whenever a customer raises a ticket.`}
                />
                <ToggleSwitch
                  checked={settings.notifyOnCustomerTicketReply}
                  onChange={(v) => updateField('notifyOnCustomerTicketReply', v)}
                  label="Email Admin on Customer Ticket Thread Reply"
                  description="Notify your inbox whenever a customer replies or uploads new files to an existing ticket."
                />
                <ToggleSwitch
                  checked={settings.notifyOnNewEnquiry}
                  onChange={(v) => updateField('notifyOnNewEnquiry', v)}
                  label="Email Admin on Public Contact Enquiry"
                  description="Send an email notification when a visitor submits the public contact/bespoke event form."
                />
                <ToggleSwitch
                  checked={settings.notifyOnNewOrder}
                  onChange={(v) => updateField('notifyOnNewOrder', v)}
                  label="Email Admin on New Mystery Purchase"
                  description="Receive an instant order confirmation summary whenever a customer completes checkout."
                />
              </div>
            </div>
          )}

          {/* AI MYSTERY & MEDIA GENERATION CONTROLS */}
          {showSection('ai') && (
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sm:p-7 space-y-6 min-w-0">
              <SectionHeader
                eyebrow="AI Engines & Pre-Launch QA"
                title="AI Mystery, Vision & Audio Controls"
                description="Control model selection, customer portrait regeneration caps, budget alerts, and pre-launch QA certification gates."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Story &amp; QA Critic Model</label>
                  <ThemedSelect
                    value={settings.storyAndQaModel}
                    onChange={(val) =>
                      updateField('storyAndQaModel', val as 'gemini-2.5-flash' | 'gemini-2.5-pro')
                    }
                    variant="light"
                    accent="pink"
                    size="md"
                    rounded="xl"
                    ariaLabel="Story and QA Critic Model"
                    className="w-full"
                    options={[
                      { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash (Fast)' },
                      { value: 'gemini-2.5-pro', label: 'gemini-2.5-pro (Deep)' },
                    ]}
                  />
                </div>

                <div>
                  <label className={LABEL_CLASS}>Portrait &amp; Clue Image Model</label>
                  <input
                    type="text"
                    value={settings.imageGenerationModel}
                    readOnly
                    disabled
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-sm font-mono font-bold text-slate-500 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className={LABEL_CLASS}>Max Portrait Regens</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={settings.maxPortraitRegensPerCustomer}
                    onChange={(e) =>
                      updateField('maxPortraitRegensPerCustomer', Number(e.target.value))
                    }
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Monthly AI Alert (£)</label>
                  <input
                    type="number"
                    min={5}
                    value={settings.monthlyAiBudgetAlertGbp}
                    onChange={(e) => updateField('monthlyAiBudgetAlertGbp', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Required R3 Solve (%)</label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={settings.minRound3SolveRatePercent}
                    onChange={(e) =>
                      updateField('minRound3SolveRatePercent', Number(e.target.value))
                    }
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className={LABEL_CLASS}>
                  Default Narrator Voice Direction (ElevenLabs TTS)
                </label>
                <input
                  type="text"
                  value={settings.defaultNarratorVoiceStyle}
                  onChange={(e) => updateField('defaultNarratorVoiceStyle', e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-3">
                <ToggleSwitch
                  checked={settings.requirePreLaunchQaCertification}
                  onChange={(v) => updateField('requirePreLaunchQaCertification', v)}
                  label="Enforce 4-Pack Pre-Launch QA & 7-Box Certification"
                  badge="Mandated"
                  description="Requires 0 token leaks, 0 gender-flex conflicts, 95%+ health, and 100% Round 3 solve rate across stress-test packs before a Mystery Base Pack goes live."
                />
                <ToggleSwitch
                  checked={settings.elevenLabsAudioEnabled}
                  onChange={(v) => updateField('elevenLabsAudioEnabled', v)}
                  label="Enable ElevenLabs Voice & Audio Clue Generation"
                  description="Generate dramatized voiceover audio intros and spoken audio clues inside the Mystery Builder."
                />
              </div>
            </div>
          )}

          {/* MARKETING & SOCIAL AUTOMATION CADENCE */}
          {showSection('marketing') && (
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sm:p-7 space-y-6 min-w-0">
              <SectionHeader
                eyebrow="Content & Launch Guardrails"
                title="Marketing, Blog & Social Automation"
                description="Guardrails for bi-weekly blogs, IG/FB social cards, 600–700w LinkedIn posts, and Friday Weekly EDMs."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Blog Publish Days</label>
                  <input
                    type="text"
                    value={settings.blogPublishDays}
                    onChange={(e) => updateField('blogPublishDays', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Publish Slot Time (UTC)</label>
                  <input
                    type="text"
                    value={settings.blogPublishTimeUtc}
                    onChange={(e) => updateField('blogPublishTimeUtc', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className={LABEL_CLASS}>Min Blog W</label>
                  <input
                    type="number"
                    min={500}
                    value={settings.minBlogWordCount}
                    onChange={(e) => updateField('minBlogWordCount', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>LinkedIn Min</label>
                  <input
                    type="number"
                    min={200}
                    value={settings.linkedInMinWords}
                    onChange={(e) => updateField('linkedInMinWords', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>LinkedIn Max</label>
                  <input
                    type="number"
                    min={300}
                    value={settings.linkedInMaxWords}
                    onChange={(e) => updateField('linkedInMaxWords', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Max IG Tags</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={settings.maxInstagramHashtags}
                    onChange={(e) => updateField('maxInstagramHashtags', Number(e.target.value))}
                    className={NUMBER_INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Default Blog-to-Buy CTA</label>
                  <input
                    type="text"
                    value={settings.defaultBlogToBuyCta}
                    onChange={(e) => updateField('defaultBlogToBuyCta', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Friday EDM UTM Campaign</label>
                  <input
                    type="text"
                    value={settings.defaultEdmUtmCampaign}
                    onChange={(e) => updateField('defaultEdmUtmCampaign', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <ToggleSwitch
                checked={settings.reviewFirstWorkflowLocked}
                onChange={(v) => updateField('reviewFirstWorkflowLocked', v)}
                label="Enforce Review-First Draft Workflow"
                badge="Safety Lock"
                description="All generated social posts and Friday EDMs are inserted as 'draft' first and wait for human approval before pushing to Buffer or Resend."
              />
            </div>
          )}
        </div>
      )}

      {/* SEO, METADATA & SOCIAL PROFILES */}
      {showSection('seo') && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sm:p-7 space-y-6">
          <SectionHeader
            eyebrow="Discovery & Attribution"
            title="SEO Metadata, Social Links & Tracking Pixels"
            description="Configure default search metadata, OpenGraph preview image, social profile URLs, and analytics IDs."
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className={LABEL_CLASS}>Default Site Title</label>
                <input
                  type="text"
                  value={settings.defaultSiteTitle}
                  onChange={(e) => updateField('defaultSiteTitle', e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Default Meta Description</label>
                <textarea
                  rows={3}
                  value={settings.defaultMetaDescription}
                  onChange={(e) => updateField('defaultMetaDescription', e.target.value)}
                  className={`${INPUT_CLASS} leading-relaxed resize-y`}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Default OpenGraph Share Image (og:image)</label>
                <input
                  type="text"
                  value={settings.ogImageUrl}
                  onChange={(e) => updateField('ogImageUrl', e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Instagram Profile URL</label>
                  <input
                    type="url"
                    value={settings.instagramUrl}
                    onChange={(e) => updateField('instagramUrl', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Facebook Page URL</label>
                  <input
                    type="url"
                    value={settings.facebookUrl}
                    onChange={(e) => updateField('facebookUrl', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>LinkedIn Company URL</label>
                  <input
                    type="url"
                    value={settings.linkedinUrl}
                    onChange={(e) => updateField('linkedinUrl', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>TikTok Profile URL</label>
                  <input
                    type="url"
                    value={settings.tiktokUrl}
                    onChange={(e) => updateField('tiktokUrl', e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL_CLASS}>Google Analytics 4 ID</label>
                  <input
                    type="text"
                    placeholder="G-XXXXXXXXXX"
                    value={settings.googleAnalyticsId}
                    onChange={(e) => updateField('googleAnalyticsId', e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Meta Pixel ID</label>
                  <input
                    type="text"
                    placeholder="123456789012345"
                    value={settings.metaPixelId}
                    onChange={(e) => updateField('metaPixelId', e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Save Bar when there are unsaved changes */}
      {hasUnsavedChanges && (
        <div className="fixed bottom-5 right-5 left-5 lg:left-72 z-40 max-w-3xl mx-auto bg-slate-950/95 backdrop-blur-md text-white rounded-2xl px-5 py-3.5 shadow-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-brand-pink animate-pulse" />
            <p className="text-xs sm:text-sm font-bold">
              You have unsaved changes in Platform Settings.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSettings(savedSnapshot)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 transition-all cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => handleSaveAll()}
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-brand-pink hover:bg-pink-500 text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving…' : 'Save Changes →'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
