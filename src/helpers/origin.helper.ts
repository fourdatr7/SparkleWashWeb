/** Reject cross-origin requests; only local development gets a default origin. */
export function isAllowedOrigin(origin: string | null, configuredUrl: string | undefined, environment: string | undefined): boolean {
  if (!origin) return false;
  const allowed = configuredUrl || (environment === 'development' ? 'http://localhost:3000' : undefined);
  if (!allowed) return false;
  try {
    const url = new URL(allowed);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return false;
    return origin === url.origin;
  } catch { return false; }
}
