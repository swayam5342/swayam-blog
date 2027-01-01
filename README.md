# Strata

A personal site for articles, case studies and tools that run in the page. Built with Astro 7, MDX and TypeScript. The output is plain static files.

## Run it

Needs Node 22.23.4 or newer.

```sh
npm install
npm run dev      # http://localhost:4321
npm test         # checks the logic behind the tools
npm run build    # type-checks, then writes the site to dist/
```

## Before it goes live

- `site` in `astro.config.mjs` is `https://blog.swayam.li`. Change it if the site moves.
- Edit the name, description and layer texts in `src/site.ts`.
- A tool in `src/tools.ts` can name its `article`. If you delete that article, remove it there too; the build stops and says so if you forget.
- `vercel.json` sends the old `/blog/` addresses to `/writing/` and `/projects/` to `/tools/`. On another host, set up the same redirects there.

## Write an article

Add a file to `src/content/writing/`. Its name becomes the address.

```mdx
---
title: What a lease really promises
opening: One or two sentences. They appear on cards and in shared links.
published: 2027-01-15
layer: networks
---
```

`layer` is one of `interfaces`, `networks`, `security`, `languages`, `operating-systems`, `machines`, `mathematics`. It decides where the article is filed and which pattern its cover gets. Add `hidden: true` to keep a draft out of the build.

These work in any `.mdx` article without an import:

| Write | Get |
|---|---|
| `<Aside>…</Aside>` | A note beside the text, or below it on phones |
| `<Maths tex="a^2" />`, `<Maths block tex="a^2" />` | Maths, rendered when the site is built |
| `<Turns />` `<Walk />` `<Keys />` | A working tool, full width |
| `<Rounds />`, `<Rounds cipher="des" />` | The cipher tool, opened on AES or on DES |
| `<Live of="walkTrips">256</Live>` | A number that follows the tool in the same article |

## Write a case study

Add a file to `src/content/case-studies/`. List every layer it touches, surface first. `choices` and `log` are optional and become the two sections at the end. `src/content.config.ts` lists every field. The menu, home page and sitemap show case studies once there is one.

## Add a tool

1. Put the logic in `src/logic/`, with no page code in it, and test it in `tests/`.
2. Write a custom element in `src/elements/` and its markup in `src/components/`.
3. List it in `src/tools.ts` and `src/components/Tool.astro`.
4. To use it inside articles, add it to `parts` in `src/pages/writing/[id].astro`.

A tool written in another language can be compiled to WebAssembly and loaded from its element the same way.

The 6502, Thompson and Grain playgrounds came from the old blog. Their compiled engines are in `public/emu6502/` and `public/thompson/`, built from the `6502` and `thompson` repos.

The language model tool loads `public/kvetch/`. Those four files come from `make web` in the `kvetch` repo; copy them again after a change there.

## Pictures

`src/press/` holds the picture engine. `covers.ts` has one pattern per layer, `tone.ts` turns tones into dots, `png.ts` writes files at build time and `paint.ts` draws on a canvas. The three inks are set twice, in `src/styles/site.css` and `src/press/tone.ts`; keep them the same.

## Comments

Articles have comments from [giscus](https://giscus.app), which is free and keeps them in this repo's GitHub Discussions, one thread per article. It needs the [giscus app](https://github.com/apps/giscus) installed on this repo. The ids are in `src/elements/comments.ts`. Renaming an article's file starts a new thread.

## Themes

Amber light and dark are built in, and Automatic follows the device. To add a theme, list it in `src/themes.ts` and give it colours in `src/styles/themes.css`. Covers are recoloured in the browser. `npm test` checks that its text is readable.
