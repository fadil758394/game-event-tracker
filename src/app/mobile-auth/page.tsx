'use client';

import { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth, isFirebaseConfigured, OWNER_EMAIL } from '@/lib/firebase';

export default function MobileAuthBridgePage() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>(
    'idle'
  );
  const [message, setMessage] = useState<string>(
    'Masuk dengan akun Google owner untuk menyinkronkan data Firestore ke aplikasi Android.'
  );

  const handleGoogleSignIn = async () => {
    if (!isFirebaseConfigured || !auth) {
      setStatus('error');
      setMessage('Firebase belum dikonfigurasi di server.');
      return;
    }

    setStatus('loading');
    setMessage('Membuka jendela login Google...');

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const email = (result.user.email || '').trim().toLowerCase();

      if (!result.user.emailVerified || email !== OWNER_EMAIL) {
        setStatus('error');
        setMessage(
          `Akun ${email || '(tidak diketahui)'} tidak memiliki izin akses owner.`
        );
        return;
      }

      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken || '';
      const accessToken = cred?.accessToken || '';

      if (!idToken && !accessToken) {
        setStatus('error');
        setMessage('Gagal mendapatkan token Google. Coba ulangi login.');
        return;
      }

      const params = new URLSearchParams();
      if (idToken) params.set('id_token', idToken);
      if (accessToken) params.set('access_token', accessToken);

      setStatus('done');
      setMessage('Login berhasil! Mengalihkan kembali ke aplikasi Android...');

      window.location.href = `gameevents://auth#${params.toString()}`;
    } catch (err) {
      setStatus('error');
      setMessage(
        err instanceof Error
          ? err.message
          : 'Login dibatalkan atau gagal.'
      );
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090b10] p-6 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#111622] p-6 shadow-xl">
        <h1 className="text-xl font-bold text-white">
          Sinkronisasi Akun Android
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          {message}
        </p>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={status === 'loading'}
          className="mt-6 flex w-full items-center justify-center rounded-xl bg-sky-400 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-300 disabled:opacity-60"
        >
          {status === 'loading'
            ? 'Menghubungkan...'
            : 'Lanjutkan dengan Google'}
        </button>

        {status === 'error' && (
          <p className="mt-3 text-xs text-rose-400">
            Pastikan pop-up browser diizinkan lalu tekan tombol di atas lagi.
          </p>
        )}
      </div>
    </main>
  );
}
