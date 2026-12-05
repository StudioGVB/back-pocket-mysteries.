'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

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
    <div className="bg-[#faf7fc] min-h-screen py-14">
      <div className="container mx-auto px-4 max-w-lg">
        <div className="bg-white rounded-3xl border-2 border-gray-100 p-8 sm:p-10 shadow-xl text-center space-y-6">
          <div className="text-5xl">🎟️</div>
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-pink">
              Redeem a Back Pocket Gift Pass
            </span>
            <h1 className="text-3xl font-black uppercase text-brand-dark">
              Enter Your Gift Code
            </h1>
            <p className="text-sm text-gray-500 font-medium">
              Have a printed Christmas card or backup gift code (e.g.{' '}
              <code className="font-mono font-bold text-brand-dark">BPM-XXXX-XXXX-XXXX</code>)? Type it below to unwrap your gift!
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="BPM-XXXX-XXXX-XXXX"
              className="w-full px-4 py-4 rounded-2xl border-2 border-gray-200 focus:border-brand-pink focus:outline-none text-center font-mono text-lg font-black uppercase tracking-widest text-brand-dark"
            />
            <button
              type="submit"
              className="w-full py-4 rounded-full bg-brand-pink hover:bg-brand-dark text-white font-black uppercase tracking-widest text-xs transition-all shadow-lg cursor-pointer"
            >
              🎁 Find &amp; Unwrap My Gift →
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
