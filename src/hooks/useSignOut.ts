'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { logoutUser } from '@/lib/api/auth';
import { markSignedOut, useAuthStore } from '@/store/authStore';

export const SIGN_OUT_CAP_MS = 5000;

export function useSignOut(onSignedOut?: () => void) {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const started = useRef(false);

  async function signOut(): Promise<void> {
    if (started.current) return;
    started.current = true;
    setIsSigningOut(true);
    markSignedOut();

    let timer: ReturnType<typeof setTimeout> | undefined;
    // The request is not aborted at the cap: a late response still revokes the
    // refresh token and clears its cookie.
    await Promise.race([
      logoutUser().catch(() => {}),
      new Promise<void>((resolve) => { timer = setTimeout(resolve, SIGN_OUT_CAP_MS); }),
    ]);
    clearTimeout(timer);

    logout();
    onSignedOut?.();
    router.replace('/login');
    toast.success('Signed out');
  }

  return { isSigningOut, signOut };
}
