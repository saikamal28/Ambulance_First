import React from 'react';
import { Link } from 'react-router-dom';

/** Plain layout for the public pages (privacy policy, terms, account deletion): no sign-in, readable on a phone. */
export const PublicShell: React.FC<{ title: string; updated?: string; children: React.ReactNode }> = ({ title, updated, children }) => (
  <div className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-4">
        <img src="/favicon.svg" alt="" width={32} height={32} />
        <span className="text-lg font-bold">Ambulance First</span>
      </div>
    </header>
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1 className="text-2xl font-bold">{title}</h1>
      {updated && <p className="mt-1 text-sm text-slate-500">Last updated {updated}</p>}
      <div className="mt-6">{children}</div>
    </main>
    <footer className="mx-auto flex max-w-3xl flex-wrap gap-4 px-5 pb-10 text-sm text-slate-500">
      <Link className="underline" to="/privacy">Privacy policy</Link>
      <Link className="underline" to="/terms">Terms of use</Link>
      <Link className="underline" to="/delete-account">Delete your account</Link>
    </footer>
  </div>
);
