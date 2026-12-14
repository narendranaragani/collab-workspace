interface JwtPayload {
  exp?: number;
}

/**
 * Decodes the JWT payload on the client to check expiration UX-side.
 * Signature verification is always enforced by the backend.
 */
export const isAccessTokenValid = (token: string | null): boolean => {
  if (!token) {
    return false;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return false;
  }

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = JSON.parse(window.atob(padded)) as JwtPayload;

    if (typeof decoded.exp !== 'number') {
      return false;
    }

    return decoded.exp * 1000 > Date.now();
  } catch {
    return false;
  }
};
