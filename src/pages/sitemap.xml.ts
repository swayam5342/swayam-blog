import type { APIContext } from 'astro';
import { allCases, allWriting } from '../pieces';
import { LAYERS } from '../site';
import { TOOLS } from '../tools';

export async function GET({ site }: APIContext) {
  const cases = await allCases();
  const paths = [
    '/', '/writing/', '/tools/', ...(cases.length ? ['/case-studies/'] : []),
    ...(await allWriting()).map((w) => `/writing/${w.id}/`),
    ...cases.map((c) => `/case-studies/${c.id}/`),
    ...TOOLS.map((t) => `/tools/${t.id}/`),
    ...LAYERS.map((l) => `/layers/${l.id}/`),
  ];
  const urls = paths.map((p) => `<url><loc>${new URL(p, site)}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml' } });
}
