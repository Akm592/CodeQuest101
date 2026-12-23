// Where to go after signing in. A page that asks the visitor to log in or sign
// up links there with ?next=<its path>. Google sign-in leaves the site, and the
// confirmation email opens a new tab, so the path is also kept in localStorage
// for the callback page, for a day.
//
// Only paths on this site are accepted ("/x", never "//host" or "https://"),
// so a crafted link cannot send someone elsewhere after they sign in.

const KEY = "cq.returnTo";
const DEFAULT = "/chat";
const KEEP_MS = 24 * 60 * 60 * 1000;

export function safeReturnPath(v: unknown): string | null {
  // Printable ASCII only (! to ~), so no spaces or control characters:
  // browsers drop some of them, which could turn "/\t/evil.com" into "//evil.com".
  return typeof v === "string" && v.length <= 300 && /^\/(?![/\\])[!-~]*$/.test(v) ? v : null;
}

/** Links to the login and sign-up pages that come back here afterwards. */
export const loginHref = (path: string | null) => (path ? `/login?next=${encodeURIComponent(path)}` : "/login");
export const signupHref = (path: string | null) => (path ? `/signup?next=${encodeURIComponent(path)}` : "/signup");

export function rememberReturn(path: string | null) {
  try {
    if (path) window.localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Blocked storage: the visitor lands on the default page instead.
  }
}

/** The remembered path, or the default. */
export function returnPath(): string {
  try {
    const { path, at } = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as { path?: unknown; at?: unknown };
    return (typeof at === "number" && Date.now() - at < KEEP_MS && safeReturnPath(path)) || DEFAULT;
  } catch {
    return DEFAULT;
  }
}
