import type { APIContext } from 'astro';
import { firebaseServer } from './firebase';

const maxAge = 8 * 60 * 60;
const cookie = '__session';

export const adminConfigured = () => Boolean(process.env.TOUR_FIREBASE_PROJECT_ID && process.env.TOUR_FIREBASE_WEB_API_KEY);

export function trustedOrigin(context: Pick<APIContext, 'request' | 'site' | 'url'>) {
  const expected = context.site?.origin ?? context.url.origin;
  return context.request.headers.get('Origin') === expected;
}

export async function adminIdentity(context: Pick<APIContext, 'cookies'>) {
  const value = context.cookies.get(cookie)?.value;
  if (!value || !adminConfigured()) return null;
  try {
    const identity = await firebaseServer().auth.verifySessionCookie(value, true);
    return identity.admin === true && identity.email_verified ? identity : null;
  } catch {
    return null;
  }
}

export async function signIn(email: string, password: string, context: Pick<APIContext, 'cookies'>) {
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const endpoint = emulator ? `http://${emulator}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com';
  const key = process.env.TOUR_FIREBASE_WEB_API_KEY ?? '';
  try {
    const response = await fetch(`${endpoint}/v1/accounts:signInWithPassword?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return false;
    const { idToken } = await response.json() as { idToken?: string };
    if (!idToken) return false;
    const { auth } = firebaseServer();
    const identity = await auth.verifyIdToken(idToken, true);
    if (identity.admin !== true || !identity.email_verified) return false;
    const session = await auth.createSessionCookie(idToken, { expiresIn: maxAge * 1000 });
    context.cookies.set(cookie, session, { path: '/admin/', httpOnly: true, secure: !emulator, sameSite: 'strict', maxAge });
    return true;
  } catch {
    return false;
  }
}

export function signOut(context: Pick<APIContext, 'cookies'>) {
  context.cookies.delete(cookie, { path: '/admin/' });
}
