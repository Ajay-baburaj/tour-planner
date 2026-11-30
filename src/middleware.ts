import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware(async ({ url, request }, next) => {
  const response = await next();
  if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('X-Frame-Options', 'DENY');
  } else if (request.method === 'GET' && !url.search && response.status === 200 &&
    response.headers.get('Content-Type')?.includes('text/html') && !response.headers.has('Set-Cookie')) {
    const isEditorialPage = url.pathname === '/' || /^\/(?:destinations|blog)(?:\/|$)/.test(url.pathname);
    const edgeTtl = isEditorialPage ? 300 : 30;
    response.headers.set('Cache-Control', `public, max-age=0, s-maxage=${edgeTtl}`);
  }
  return response;
});
