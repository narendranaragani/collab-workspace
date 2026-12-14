import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { googleLogin } from '../../api/authApi';
import type { ApiError } from '../../api/client';
import { GOOGLE_CLIENT_ID, loadGoogleIdentity } from '../../lib/google';
import { setCredentials } from '../../store/authSlice';
import { useAppDispatch } from '../../store/hooks';
import type { LoginResponse } from '../../types/auth';

interface GoogleSignInButtonProps {
  onSignedIn: () => void;
}

/** Official "Sign in with Google" button; exchanges the Google ID token for an app session. */
export function GoogleSignInButton({ onSignedIn }: GoogleSignInButtonProps) {
  const dispatch = useAppDispatch();
  const containerRef = useRef<HTMLDivElement>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const mutation = useMutation<LoginResponse, ApiError, string>({
    mutationFn: googleLogin,
    onSuccess: (response) => {
      dispatch(
        setCredentials({ user: response.data.user, accessToken: response.data.accessToken })
      );
      onSignedIn();
    },
  });

  // Keep the latest mutate without re-initialising Google on every render.
  const mutateRef = useRef(mutation.mutate);
  useEffect(() => {
    mutateRef.current = mutation.mutate;
  });

  useEffect(() => {
    let cancelled = false;

    loadGoogleIdentity()
      .then((google) => {
        if (cancelled || !containerRef.current) return;
        google.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: 'popup',
          callback: (response) => {
            if (response.credential) mutateRef.current(response.credential);
          },
        });
        google.renderButton(containerRef.current, {
          type: 'standard',
          theme: document.documentElement.classList.contains('dark') ? 'filled_black' : 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: Math.min(Math.max(containerRef.current.offsetWidth, 200), 400),
        });
      })
      .catch((error: Error) => {
        if (!cancelled) setLoadError(error.message);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <div
        ref={containerRef}
        className={`flex min-h-10 justify-center ${mutation.isPending ? 'pointer-events-none opacity-60' : ''}`}
        aria-label="Continue with Google"
      />
      {(loadError || mutation.isError) && (
        <p role="alert" className="mt-2 text-center text-xs text-red-600">
          {loadError ?? mutation.error?.message}
        </p>
      )}
    </div>
  );
}
