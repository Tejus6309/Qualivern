export const landingRoutes = new Set(['home', 'platform', 'approach']);
export const authRoutes = new Set(['signin', 'signup']);

// Root links remain hash-based; only known browser paths are interpreted as pages.
export function readSiteRoute(pathname, hash, workspaceRoutes) {
  if (pathname !== '/') return 'not-found';
  const route = hash.replace(/^#/, '');
  if (!route) return '';
  if (route === 'workspace') return 'analysis';
  return landingRoutes.has(route) || authRoutes.has(route) || workspaceRoutes.includes(route) ? route : 'not-found';
}
