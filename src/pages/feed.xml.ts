import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { feedItems } from '../pieces';
import { SITE } from '../site';

export async function GET({ site }: APIContext) {
  return rss({
    title: SITE.name, description: SITE.description, site: site!,
    items: (await feedItems()).map((i) => ({ title: i.data.title, description: i.data.opening, pubDate: i.data.published, link: i.link })),
  });
}
