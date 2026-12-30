import { ROUTES } from '@/lib/constants/routes';

export const REDIRECT_PARAM = 'redirect';

const UNSAFE_CHARS = /[\\\u0000-\u001F\u007F]/;
const LOGIN_PATH = /^\/login(\/|$)/i;

/** The path to open after sign-in: `raw` if it stays on this site, else the dashboard. */
export function safeRedirectPath(raw: string | null, origin: string = window.location.origin): string {
  if (!raw || !raw.startsWith('/') || UNSAFE_CHARS.test(raw)) return ROUTES.DASHBOARD;

  // Peel nested percent-encoding so %2F%2F or %255C cannot hide behind a single decode.
  // Path only: the query may legitimately carry encoded slashes or newlines.
  let path = raw.split(/[?#]/, 1)[0];
  for (;;) {
    if (path.startsWith('//') || UNSAFE_CHARS.test(path)) return ROUTES.DASHBOARD;
    let decoded: string;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      return ROUTES.DASHBOARD;
    }
    if (decoded === path) break;
    path = decoded;
  }

  const url = new URL(raw, origin);
  if (url.origin !== origin) return ROUTES.DASHBOARD;
  // Dot segments can collapse into "//host" or "/login" only after resolution.
  const resolved = [url.pathname, new URL(path, origin).pathname];
  if (resolved.some((p) => p.startsWith('//') || LOGIN_PATH.test(p))) return ROUTES.DASHBOARD;

  return `${url.pathname}${url.search}${url.hash}`;
}

/** /login that remembers the page currently open. */
export function loginUrl(): string {
  const { pathname, search, hash } = window.location;
  const target = safeRedirectPath(`${pathname}${search}${hash}`);
  if (target === ROUTES.DASHBOARD) return ROUTES.LOGIN;
  return `${ROUTES.LOGIN}?${REDIRECT_PARAM}=${encodeURIComponent(target)}`;
}

/** Where the /login page currently open should send the user. */
export function postLoginPath(): string {
  return safeRedirectPath(new URLSearchParams(window.location.search).get(REDIRECT_PARAM));
}
