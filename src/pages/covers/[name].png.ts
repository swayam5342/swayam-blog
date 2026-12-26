import type { APIRoute } from 'astro';
import { allCases, allWriting } from '../../pieces';
import { cover } from '../../press/covers';
import { pressPng } from '../../press/png';
import { noise, type Tone } from '../../press/tone';
import type { LayerId } from '../../site';

type Job = { tone: Tone; size: [wide: number, high: number, dot: number]; inks: 'light' | 'dark'; paper?: boolean };

const strata: Tone = (x, y, _w, h) => {
  const a = noise((x / h) * 1.5, (y / h) * 1.5, 21);
  return 0.2 + (y / h) * 2.6 + Math.sin((y / h + a) * 30) * 0.5 + (a - 0.5) * 2;
};

export async function getStaticPaths() {
  const pieces: { id: string; title: string; layer: LayerId }[] = [
    ...(await allWriting()).map((w) => ({ id: w.id, title: w.data.title, layer: w.data.layer })),
    ...(await allCases()).map((c) => ({ id: c.id, title: c.data.title, layer: c.data.touches.at(-1)! })),
  ];
  const path = (name: string, job: Job) => ({ params: { name }, props: job });
  return [
    path('icon', { tone: (_x, y) => y / 3.1, size: [12, 12, 8], inks: 'light', paper: true }),
    path('site-link', { tone: strata, size: [200, 105, 6], inks: 'light', paper: true }),
    ...pieces.flatMap(({ id, title, layer }) => {
      const tone = cover(title, layer);
      return [
        path(`${id}-link`, { tone, size: [200, 105, 6], inks: 'light', paper: true }),
        ...(['light', 'dark'] as const).flatMap((inks) => [
          path(`${id}-card-${inks}`, { tone, size: [300, 150, 4], inks }),
          path(`${id}-banner-${inks}`, { tone, size: [512, 56, 5], inks }),
        ]),
      ];
    }),
  ];
}

export const GET: APIRoute<Job> = async ({ props }) => {
  const png = await pressPng(props.tone, ...props.size, props.inks, props.paper ? [255, 255, 255] : undefined);
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
