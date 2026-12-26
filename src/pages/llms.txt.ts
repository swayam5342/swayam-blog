import type { APIContext } from 'astro';
import { allCases, allWriting } from '../pieces';
import { SITE } from '../site';
import { TOOLS } from '../tools';

export async function GET({ site }: APIContext) {
  const section = (name: string, links: { title: string; path: string; note: string }[]) =>
    links.length ? `\n## ${name}\n\n${links.map((l) => `- [${l.title}](${new URL(l.path, site)}): ${l.note}`).join('\n')}\n` : '';
  return new Response(
    `# ${SITE.name}\n\n> ${SITE.description}\n` +
    section('Writing', (await allWriting()).map((w) => ({ title: w.data.title, path: `/writing/${w.id}/`, note: w.data.opening }))) +
    section('Case studies', (await allCases()).map((c) => ({ title: c.data.title, path: `/case-studies/${c.id}/`, note: c.data.opening }))) +
    section('Tools', TOOLS.map((t) => ({ title: t.title, path: `/tools/${t.id}/`, note: t.does }))) +
    section('Optional', [
      { title: 'RSS feed', path: '/feed.xml', note: 'Every new piece, newest first.' },
      { title: 'JSON feed', path: '/feed.json', note: 'The same list as JSON.' },
    ]),
  );
}
