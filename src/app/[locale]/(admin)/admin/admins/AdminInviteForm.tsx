'use client';

import React, { useState } from 'react';
import { inviteSuperAdminByEmailAction } from '../admin-data';
import { useRouter } from 'next/navigation';

export function AdminInviteForm() {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const router = useRouter();

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsLoading(true);
    setMessage(null);

    try {
      const res = await inviteSuperAdminByEmailAction({
        emailOrId: email.trim(),
        name: name.trim() || undefined,
        role: 'superadmin',
      });

      if (!res.success) {
        setMessage({
          type: 'error',
          text: res.error || 'Failed to invite Super Admin.',
        });
      } else {
        setMessage({
          type: 'success',
          text: res.message || 'Super Admin invitation sent!',
        });
        setEmail('');
        setName('');
        router.refresh();
      }
    } catch (error: any) {
      setMessage({
        type: 'error',
        text: error?.message || 'Failed to send Super Admin invitation.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-brand-dark rounded-3xl p-6 sm:p-7 text-white relative overflow-hidden border border-slate-800 shadow-lg">
      <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div className="max-w-lg space-y-1.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-brand-pink/15 border border-brand-pink/30 text-brand-pink text-[10px] font-black uppercase tracking-widest">
            <span>Email Invitation &amp; Role Provisioning</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
            Invite a Super Admin by Email
          </h3>
          <p className="text-slate-400 text-xs font-medium leading-relaxed">
            Enter their email below. They&apos;ll receive an invite and automatically get full
            Super Admin &amp; Studio Builder access when they sign in.
          </p>
        </div>

        <form onSubmit={handleInvite} className="flex flex-col gap-2 w-full xl:w-auto xl:min-w-[520px]">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name (optional)"
              className="sm:col-span-4 px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-xs font-semibold focus:outline-none focus:border-brand-pink focus:ring-2 focus:ring-brand-pink/30 transition-all text-white placeholder:text-slate-400"
              disabled={isLoading}
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="partner@example.com"
              className="sm:col-span-5 px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-xs font-semibold focus:outline-none focus:border-brand-pink focus:ring-2 focus:ring-brand-pink/30 transition-all text-white placeholder:text-slate-400"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !email.trim()}
              className="sm:col-span-3 px-4 py-3 bg-brand-pink text-white rounded-xl font-black uppercase tracking-wider text-[11px] hover:bg-pink-500 transition-all shadow-md whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Sending…' : 'Send Invite'}
            </button>
          </div>
          {message && (
            <p
              className={`text-xs font-bold mt-0.5 ${
                message.type === 'success' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {message.text}
            </p>
          )}
        </form>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,45,85,0.12)_1px,transparent_1px)] [background-size:24px_24px] opacity-25" />
    </div>
  );
}
