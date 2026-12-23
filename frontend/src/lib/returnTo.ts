// Where to go after signing in. A page that asks the visitor to log in links to
// /login?next=<its path>; Google sign-in leaves the site, so the path is also
// kept in this tab's sessionStorage for the callback page.
//
// Only paths on this site are accepted ("/x", never "//host" or "https://"),
// so a crafted link cannot send someone elsewhere after they sign in.

const KEY = "cq.returnTo";
const DEFAULT = "/chat";

export function safeReturnPath(v: string | null | undefined): string | null {
  // Printable ASCII only (! to ~), so no spaces or control characters:
  // browsers drop some of them, which could turn "/\t/evil.com" into "//evil.com".
  return typeof v === "string" && v.length <= 300 && /^\/(?![/\\])[!-~]*$/.test(v) ? v : null;
}

/** A link to the login page that comes back here afterwards. */
export const loginHref = (path: string) => `/login?next=${encodeURIComponent(path)}`;

export function rememberReturn(path: string | null) {
  try {
    if (path) window.sessionStorage.setItem(KEY, path);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Blocked storage: the visitor lands on the default page instead.
  }
}

/** The remembered path, or the default. */
export function returnPath(): string {
  try {
    return safeReturnPath(window.sessionStorage.getItem(KEY)) ?? DEFAULT;
  } catch {
    return DEFAULT;
  }
}
