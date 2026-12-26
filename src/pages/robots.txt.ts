import type { APIContext } from 'astro';

export const GET = ({ site }: APIContext) =>
  new Response(`User-agent: *\nContent-Signal: search=yes,ai-train=no,use=reference\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', site)}\n`);
