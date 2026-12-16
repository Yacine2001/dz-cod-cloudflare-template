'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LockKeyhole } from 'lucide-react';

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? 'Connexion impossible.');
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const target = params.get('next');
      router.replace(target?.startsWith('/admin') && !target.startsWith('/admin/login') ? target : '/admin');
      router.refresh();
    } catch {
      setError('Connexion impossible. Réessayez.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="admin-login-page">
      <div className="admin-login-card">
        <a href="/" className="mb-8 inline-flex items-center gap-2 text-[10px] font-semibold text-[#77736D] hover:text-sand">
          <ArrowLeft size={14} />Retour à la boutique
        </a>
        <div className="font-serif text-[29px] font-bold tracking-[.16em]">DAR<span className="text-sand">.</span></div>
        <p className="mt-1 text-[9px] font-semibold uppercase tracking-[.21em] text-[#928A80]">Espace de gestion</p>
        <div className="mb-6 mt-8">
          <h1 className="font-serif text-[27px]">Bon retour.</h1>
          <p className="mt-1 text-[11px] text-[#817B73]">Connectez-vous pour gérer votre boutique.</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-[10px] font-semibold text-[#656059]">Mot de passe</span>
            <div className="relative">
              <input required type="password" autoComplete="current-password" className="admin-input !ps-10" placeholder="••••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
              <LockKeyhole size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[#999188]" />
            </div>
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{error}</p>}
          <button disabled={busy} className="mt-1 w-full rounded-xl bg-[#20211F] py-3.5 text-[12px] font-bold text-white transition hover:bg-[#393A36] disabled:opacity-50">{busy ? 'Connexion…' : 'Se connecter'}</button>
        </form>
        <p className="mt-7 flex items-center justify-center gap-1.5 text-[9px] text-[#9A958D]">
          <LockKeyhole size={12} />Accès réservé aux administrateurs
        </p>
      </div>
    </main>
  );
}
