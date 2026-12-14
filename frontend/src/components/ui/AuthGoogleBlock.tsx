import { useState } from 'react';
import { isGoogleConfigured } from '../../lib/google';
import { GoogleSignInButton } from './GoogleSignInButton';

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-[18px] w-[18px]" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.1 5.3-4.5 6.9l7.1 5.5c4.2-3.9 6.6-9.6 6.6-16.9z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-2.9-.8-4.7s.3-3.3.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.9 2.3-8.8 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** Google button plus an "or" divider. Always visible; works once VITE_GOOGLE_CLIENT_ID is set. */
export function AuthGoogleBlock({ onSignedIn }: { onSignedIn: () => void }) {
  const [showSetupHint, setShowSetupHint] = useState(false);

  return (
    <>
      {isGoogleConfigured ? (
        <GoogleSignInButton onSignedIn={onSignedIn} />
      ) : (
        <div>
          <button
            type="button"
            onClick={() => setShowSetupHint(true)}
            className="flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <GoogleLogo />
            Continue with Google
          </button>
          {showSetupHint && (
            <p role="alert" className="mt-2 text-center text-xs text-amber-700">
              Google sign-in isn&apos;t set up yet. Add <code>VITE_GOOGLE_CLIENT_ID</code> to
              frontend/.env and <code>GOOGLE_CLIENT_ID</code> to backend/.env, then restart.
            </p>
          )}
        </div>
      )}
      <div className="my-5 flex items-center gap-3 text-xs text-slate-400" role="separator">
        <span className="h-px flex-1 bg-slate-200" />
        or continue with email
        <span className="h-px flex-1 bg-slate-200" />
      </div>
    </>
  );
}
