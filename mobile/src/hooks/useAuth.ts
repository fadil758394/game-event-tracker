import { useCallback, useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithCredential,
  signOut,
} from 'firebase/auth';
import {
  API_BASE_URL,
  OWNER_EMAIL,
  auth,
  isFirebaseConfigured,
} from '../lib/firebase';

const REDIRECT_URI = 'gameevents://auth';

function parseFragmentParams(url: string): Record<string, string> {
  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const raw =
    hashIndex >= 0
      ? url.slice(hashIndex + 1)
      : queryIndex >= 0
      ? url.slice(queryIndex + 1)
      : '';
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const part of raw.split('&')) {
    const [k, v = ''] = part.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v);
  }
  return out;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const userEmail = (user?.email || '').trim().toLowerCase();
  const isOwner = Boolean(user && userEmail === OWNER_EMAIL);
  const canSyncCloud = Boolean(isFirebaseConfigured && isOwner);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured || !auth) {
      setError('Firebase belum dikonfigurasi pada build ini.');
      return;
    }
    setSigningIn(true);
    setError(null);

    try {
      const authUrl = `${API_BASE_URL}/mobile-auth`;
      const result = await WebBrowser.openAuthSessionAsync(
        authUrl,
        REDIRECT_URI
      );

      if (result.type !== 'success' || !result.url) {
        setError('Login Google dibatalkan.');
        return;
      }

      const params = parseFragmentParams(result.url);
      const idToken = params.id_token || null;
      const accessToken = params.access_token || null;

      if (!idToken && !accessToken) {
        setError('Token login Google tidak diterima.');
        return;
      }

      const credential = GoogleAuthProvider.credential(idToken, accessToken);
      const signed = await signInWithCredential(auth, credential);
      const signedEmail = (signed.user.email || '').trim().toLowerCase();

      if (signedEmail !== OWNER_EMAIL) {
        await signOut(auth);
        setError(`Akun ${signedEmail} bukan owner (${OWNER_EMAIL}).`);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyelesaikan login Google.'
      );
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (!auth) return;
    setError(null);
    await signOut(auth);
  }, []);

  return {
    user,
    loading,
    signingIn,
    error,
    isOwner,
    canSyncCloud,
    signInWithGoogle,
    signOutUser,
  };
}
