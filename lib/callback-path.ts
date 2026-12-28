/**
 * Returns a path on this site to go to after signing in, or undefined. Links to
 * other sites are ignored so sign-in links can't be used to redirect people away.
 */
export function getSafeCallbackPath(value?: string): string | undefined {
  if (!value) return undefined;
  const base = process.env.NEXTAUTH_URL || "http://localhost:3000";
  try {
    const url = new URL(value, base);
    // "/.//other.site" has our origin but its path is "//other.site"
    return url.origin === new URL(base).origin &&
      !url.pathname.startsWith("//")
      ? url.pathname + url.search
      : undefined;
  } catch {
    return undefined;
  }
}
