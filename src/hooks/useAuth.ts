'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { OWNER_EMAIL, auth, isFirebaseConfigured } from '@/lib/firebase';

export interface UseAuthResult {
  user: User | null;
  authLoading: boolean;
  signingIn: boolean;
  authError: string | null;
  showBrowserFallback: boolean;
  isOwner: boolean;
  canSyncCloud: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/unauthorized-domain',
]);

export function useAuth(): UseAuthResult {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(
    isFirebaseConfigured && Boolean(auth)
  );
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showBrowserFallback, setShowBrowserFallback] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        setAuthError(null);
        setShowBrowserFallback(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const isOwner = Boolean(
    user?.email &&
      user.emailVerified &&
      user.email.trim().toLowerCase() === OWNER_EMAIL
  );

  const canSyncCloud = isFirebaseConfigured && Boolean(auth) && isOwner;

  const signInWithGoogle = useCallback(async () => {
    if (!auth) {
      setAuthError('Firebase belum dikonfigurasi pada environment ini.');
      return;
    }

    // Normalisasi 127.0.0.1 -> localhost agar sesuai authorized domain Firebase Auth
    if (typeof window !== 'undefined') {
      const standaloneUrl = new URL(window.location.href);
      if (standaloneUrl.hostname === '127.0.0.1') {
        standaloneUrl.hostname = 'localhost';
        window.location.replace(standaloneUrl.toString());
        return;
      }
      if (window.self !== window.top) {
        setShowBrowserFallback(true);
      }
    }

    setAuthError(null);
    setSigningIn(true);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (POPUP_FALLBACK_CODES.has(code)) {
        setShowBrowserFallback(true);
      }
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Popup login ditutup sebelum selesai. Coba lagi.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Popup login diblokir oleh browser. Izinkan popup atau buka aplikasi di tab browser utama.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'Domain ini belum terdaftar di Firebase Auth atau sedang propagasi (~60 detik). Coba muat ulang halaman.'
        );
      } else {
        setAuthError('Gagal masuk dengan Google. Silakan coba lagi.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (!auth) return;
    setAuthError(null);
    await signOut(auth);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  return {
    user,
    authLoading,
    signingIn,
    authError,
    showBrowserFallback,
    isOwner,
    canSyncCloud,
    signInWithGoogle,
    signOutUser,
    clearAuthError,
  };
}
