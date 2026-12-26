import { getCollection } from 'astro:content';

const visible = ({ data }: { data: { hidden: boolean } }) => import.meta.env.DEV || !data.hidden;
const newest = (a: { data: { published: Date } }, b: { data: { published: Date } }) =>
  b.data.published.valueOf() - a.data.published.valueOf();

export const allWriting = async () => (await getCollection('writing', visible)).sort(newest);
export const allCases = async () => (await getCollection('case-studies', visible)).sort(newest);

/** What both feeds list: every piece, newest first. */
export const feedItems = async () =>
  [
    ...(await allWriting()).map((w) => ({ data: w.data, link: `/writing/${w.id}/` })),
    ...(await allCases()).map((c) => ({ data: c.data, link: `/case-studies/${c.id}/` })),
  ].sort(newest);
