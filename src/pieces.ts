import { getCollection } from 'astro:content';

const visible = ({ data }: { data: { hidden: boolean } }) => import.meta.env.DEV || !data.hidden;
const newest = (a: { data: { published: Date } }, b: { data: { published: Date } }) =>
  b.data.published.valueOf() - a.data.published.valueOf();

export const allWriting = async () => (await getCollection('writing', visible)).sort(newest);
export const allCases = async () => (await getCollection('case-studies', visible)).sort(newest);
