'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Gift, ArrowRight } from 'lucide-react';

export default function GiftManualCodeClaimPage() {
  const params = useParams();
  const locale = (params?.locale as string) || 'en';
  const router = useRouter();
  const [code, setCode] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    router.push(`/${locale}/gift/claim/${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="bg-[#faf7fc] min-h-screen py-16">
      <div className="container mx-auto px-4 max-w-lg">
        <div className="bg-white rounded-2xl border border-[#e7e0ec] p-8 sm:p-10 shadow-sm text-center space-y-6">
          <div className="w-12 h-12 rounded-full bg-brand-dark text-white flex items-center justify-center mx-auto">
            <Gift className="w-5 h-5 text-brand-pink" />
          </div>
          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-brand-pink">
              Redeem a Back Pocket Gift Pass
            </p>
            <h1 className="text-2xl sm:text-3xl font-black text-brand-dark tracking-tight">
              Enter Your Gift Code
            </h1>
            <p className="text-sm text-gray-500 leading-relaxed">
              Have a printed keepsake card or backup gift code (e.g.{' '}
              <code className="font-mono font-bold text-brand-dark">BPM-XXXX-XXXX-XXXX</code>)? Enter it below to open your invitation.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="BPM-XXXX-XXXX-XXXX"
              className="w-full px-4 py-3.5 rounded-xl border border-[#ddd5e3] focus:border-brand-dark focus:outline-none text-center font-mono text-base font-bold uppercase tracking-[0.14em] text-brand-dark"
            />
            <button
              type="submit"
              className="w-full py-3.5 px-6 rounded-xl bg-brand-dark hover:bg-brand-pink text-white font-bold uppercase tracking-[0.14em] text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Find &amp; Open My Gift</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
