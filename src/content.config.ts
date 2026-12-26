import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { LAYER_IDS } from './site';

const layer = z.enum(LAYER_IDS);

const writing = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/writing' }),
  schema: z.object({
    title: z.string().max(90),
    opening: z.string().max(220),
    published: z.coerce.date(),
    layer,
    /** Id of a tool from src/tools.ts that the article is built around. */
    tool: z.string().optional(),
    /** Unpublished pieces show up in `npm run dev` only. */
    hidden: z.boolean().default(false),
  }),
});

const caseStudies = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/case-studies' }),
  schema: z.object({
    title: z.string().max(80),
    opening: z.string().max(220),
    published: z.coerce.date(),
    /** Every layer the project really touches, surface first. The last one gives the cover its pattern. */
    touches: z.array(layer).min(1),
    madeWith: z.array(z.string()).min(1),
    choices: z.array(z.object({ chose: z.string(), over: z.string(), because: z.string() })).default([]),
    log: z.array(z.object({ when: z.string(), what: z.string() })).default([]),
    hidden: z.boolean().default(false),
  }),
});

export const collections = { writing, 'case-studies': caseStudies };
