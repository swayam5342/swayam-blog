import type { APIContext } from 'astro';
import { feedItems } from '../pieces';
import { SITE } from '../site';

// JSON Feed 1.1: https://jsonfeed.org/version/1.1
export async function GET({ site }: APIContext) {
  const full = (path: string) => new URL(path, site).href;
  return Response.json({
    version: 'https://jsonfeed.org/version/1.1',
    title: SITE.name,
    description: SITE.description,
    home_page_url: full('/'),
    feed_url: full('/feed.json'),
    language: 'en',
    items: (await feedItems()).map((i) => ({
      id: full(i.link), url: full(i.link), title: i.data.title, content_text: i.data.opening, date_published: i.data.published.toISOString(),
    })),
  });
}
