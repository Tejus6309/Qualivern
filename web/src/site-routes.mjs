import {publicRouteSlugs} from './public-pages.mjs';
export const landingRoutes = new Set(['home', 'platform', 'approach','demo',...publicRouteSlugs]);
export const authRoutes = new Set(['signin', 'signup','forgot','reset','verify']);

// Supabase can redirect a verified email back with an implicit session fragment.
// Qualivern deliberately does not consume or persist those browser-visible tokens:
// its normal sign-in establishes the server-issued HttpOnly session instead.
export function providerCallback(pathname,hash,search=''){
  if(pathname!=='/')return null;
  const fragment=new URLSearchParams(hash.replace(/^#/,''));
  const query=new URLSearchParams(search);
  if(!['access_token','refresh_token','error','error_code'].some(k=>fragment.has(k)||query.has(k))&&!query.has('code'))return null;
  const failed=fragment.has('error')||fragment.has('error_code')||query.has('error')||query.has('error_code');
  const recovery=fragment.get('type')==='recovery'||query.get('type')==='recovery';
  return {route:recovery?'forgot':'signin',notice:{error:failed,message:failed?'The email link could not be completed. Request another verification or recovery email.':recovery?'Use the email-code recovery workflow.':'If your email was confirmed, sign in to continue.'}};
}

// Root links remain hash-based; only known browser paths are interpreted as pages.
export function readSiteRoute(pathname, hash, workspaceRoutes) {
  if (pathname !== '/') {
    const slug=pathname.replace(/^\//,'').replace(/\/$/,'');
    return (slug==='demo'||publicRouteSlugs.includes(slug))?slug:'not-found';
  }
  const route = hash.replace(/^#/, '');
  if (!route) return '';
  if (route === 'workspace') return 'analysis';
  return landingRoutes.has(route) || authRoutes.has(route) || workspaceRoutes.includes(route) ? route : 'not-found';
}
