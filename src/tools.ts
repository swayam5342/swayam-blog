import type { LayerId } from './site';

/** Tools that run in the page. The matching component is chosen in src/components/Tool.astro. */
export const TOOLS: { id: string; title: string; layer: LayerId; does: string; article?: string }[] = [
  { id: 'turns', title: 'Is taking turns fair?', layer: 'operating-systems', does: 'Give four jobs one processor, then compare going in order with taking turns.' },
  { id: 'walk', title: 'Rows or columns', layer: 'machines', does: 'Read the same grid in two directions and count the trips to memory.' },
  { id: 'keys', title: 'One key, two pictures', layer: 'mathematics', does: 'Hide two pictures with a random key, then find out what happens if you use it twice.' },
  { id: 'cover', title: 'Press a cover', layer: 'interfaces', does: 'Type a title and get the cover this site would make for it.' },
  { id: '6502', title: '6502 in your browser', layer: 'machines', does: 'Type 6502 assembly and run it in your browser on a from-scratch C++ emulator compiled to WebAssembly.' },
  { id: 'thompson', title: "Thompson's NFA, one character at a time", layer: 'languages', does: "A regex engine written in Go with Thompson's construction, compiled to WebAssembly, animating its state machine as it reads your input." },
  { id: 'grain', title: 'Grain, a falling-sand sandbox', layer: 'interfaces', does: 'A falling-sand sandbox on a chunked cellular automaton: paint sand, water, fire and acid, and only the chunks that move cost anything.' },
  { id: 'subleq', title: 'A computer with one instruction', layer: 'machines', does: 'Write programs for a machine that can only subtract and jump, and watch them print, draw and run games.', article: 'subleq-computer' },
  { id: 'rounds', title: 'Inside a cipher, round by round', layer: 'security', does: 'Step through the rounds of AES and of DES, a Feistel cipher, and watch one flipped bit spread through the block.', article: 'aes-and-feistel' },
  { id: 'kvetch', title: 'A language model in the page', layer: 'mathematics', does: 'Type the start of a children’s story and a small language model continues it, one token at a time. The engine is written in Go and compiled to WebAssembly.' },
];
