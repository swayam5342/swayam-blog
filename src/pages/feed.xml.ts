import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { allCases, allWriting } from '../pieces';
import { SITE } from '../site';

export async function GET({ site }: APIContext) {
  const items = [
    ...(await allWriting()).map((w) => ({ data: w.data, link: `/writing/${w.id}/` })),
    ...(await allCases()).map((c) => ({ data: c.data, link: `/case-studies/${c.id}/` })),
  ].sort((a, b) => b.data.published.valueOf() - a.data.published.valueOf());
  return rss({
    title: SITE.name, description: SITE.description, site: site!,
    items: items.map((i) => ({ title: i.data.title, description: i.data.opening, pubDate: i.data.published, link: i.link })),
  });
}
