// The SUBLEQ demo: editor, run loop, screen and memory view.
import { EXAMPLES } from '../logic/subleq/examples.ts';
import { assemble, Machine, SIDE, SourceError, type Program } from '../logic/subleq/machine.ts';

/** The 16 colours of the CGA card. They belong to the machine, so they stay the same in every colour scheme. */
const COLOURS = ['000000', '0000aa', '00aa00', '00aaaa', 'aa0000', 'aa00aa', 'aa5500', 'aaaaaa', '555555', '5555ff', '55ff55', '55ffff', 'ff5555', 'ff55ff', 'ffff55', 'ffffff']
  .map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
const KEYS: Record<string, string> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'fire', KeyZ: 'fire',
};
/** Stops a program that never finishes a picture from freezing the page. */
const MOST_PER_FRAME = 200_000;

export function boot(root: HTMLElement): void {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#sq-${id}`)!;
  const source = $<HTMLTextAreaElement>('src'), gutter = $('gutter'), problem = $<HTMLButtonElement>('problem'), status = $('status');
  const run = $<HTMLButtonElement>('run'), step = $<HTMLButtonElement>('step'), program = $<HTMLSelectElement>('program'), speed = $<HTMLSelectElement>('speed');
  const input = $<HTMLInputElement>('input'), output = $('output'), next = $('next'), grid = $('memory'), stage = $('stage');
  const canvas = $<HTMLCanvasElement>('screen'), pen = canvas.getContext('2d')!, picture = pen.createImageData(SIDE, SIDE);

  let machine: Machine | null = null, loaded: Program | null = null, names = new Map<number, string>(), cells: HTMLElement[] = [];
  let running = false, seen = true, last = 0, owed = 0, drawnAt = 0;
  const down = new Set<string>();

  // ----- drawing
  const name = (at: number) => (names.has(at) ? names.get(at)! : String(at));

  /** Says in words what the instruction at the program counter is about to do. */
  function explain(m: Machine): string {
    if (m.fault) return `Stopped at address ${m.pc}: ${m.fault}.`;
    if (m.halted) return 'Halted: the program jumped to a negative address.';
    const [a, b, c] = m.memory.subarray(m.pc, m.pc + 3), words = `${a} ${b} ${c}`;
    if (a < 0) return `${words}\n${name(b)} = whatever port ${a} says`;
    if (b < 0) return `${words}\nsend ${name(a)} (${m.memory[a]}) to port ${b}`;
    const from = m.memory[b], left = (from - m.memory[a]) | 0;
    return `${words}\n${name(b)} = ${from} − ${m.memory[a]} = ${left}\n${left > 0 ? 'more than zero, so carry on' : c === m.pc + 3 ? 'zero or less, but the jump only goes to the next instruction' : `zero or less, so jump to ${name(c)}`}`;
  }

  function drawGutter(line = 0, wrong = 0): void {
    gutter.innerHTML = source.value.split('\n').map((_, i) => `<div class="${i + 1 === wrong ? 'err' : i + 1 === line ? 'pc' : ''}">${i + 1}</div>`).join('');
    gutter.scrollTop = source.scrollTop;
  }

  function draw(everything = true): void {
    if (!machine || !loaded) return;
    const m = machine;
    if (!stage.hidden) {
      for (let i = 0; i < m.screen.length; i++) {
        const [r, g, b] = COLOURS[m.screen[i]];
        picture.data[i * 4] = r; picture.data[i * 4 + 1] = g; picture.data[i * 4 + 2] = b; picture.data[i * 4 + 3] = 255;
      }
      pen.putImageData(picture, 0, 0);
    }
    if (!everything) return;
    if (output.textContent !== m.output) { output.textContent = m.output; output.scrollTop = output.scrollHeight; }
    status.textContent = `${m.fault ? 'Stopped by a fault' : m.halted ? 'Halted' : running ? 'Running' : m.steps ? 'Paused' : 'Ready'}. ${m.steps.toLocaleString('en')} instruction${m.steps === 1 ? '' : 's'} so far.`;
    next.textContent = explain(m);
    const going = !m.halted && m.pc >= 0, [a, b] = going ? m.memory.subarray(m.pc, m.pc + 2) : [-1, -1];
    cells.forEach((cell, i) => {
      const value = String(m.memory[i]), kind = going && i >= m.pc && i < m.pc + 3 ? 'pc' : i === a || i === b ? 'used' : '';
      if (cell.textContent !== value) cell.textContent = value;
      if (cell.className !== kind) cell.className = kind;
    });
    drawGutter(going ? loaded.lines[m.pc] : 0);
  }

  // ----- machine
  /** Assembles what is in the editor and puts it in a new machine. False if it has a mistake. */
  function load(): boolean {
    stop();
    problem.hidden = true;
    try {
      loaded = assemble(source.value);
      if (!loaded.words.length) throw new SourceError(1, 'the program is empty');
      machine = new Machine(loaded.words, input.value);
    } catch (e) {
      const line = e instanceof SourceError ? e.line : 1;
      machine = loaded = null;
      problem.textContent = `Line ${line}: ${(e as Error).message}`;
      problem.dataset.line = String(line);
      problem.hidden = false;
      status.textContent = 'The program has a mistake.';
      next.textContent = output.textContent = '';
      grid.replaceChildren();
      drawGutter(0, line);
      return false;
    }
    names = new Map(Object.entries(loaded.labels).map(([label, at]) => [at, label]));
    // Only programs that mention a screen or key port get a screen.
    stage.hidden = !loaded.words.some((w) => w <= -3 && w >= -9);
    cells = loaded.words.map((_, i) => Object.assign(document.createElement('span'), { title: names.has(i) ? `${i}: ${names.get(i)}` : String(i) }));
    grid.replaceChildren(...cells);
    draw();
    return true;
  }

  const finished = () => !machine || machine.halted || !!machine.fault;

  function tick(now: number): void {
    if (!running || !machine) return;
    const passed = Math.min(now - last, 100), rate = Number(speed.value);
    last = now;
    if (seen) {
      machine.held = { x: +down.has('right') - +down.has('left'), y: +down.has('down') - +down.has('up'), fire: +down.has('fire') };
      if (rate) {
        owed += (passed * rate) / 1000;
        machine.run(Math.floor(owed));
        owed %= 1;
      } else {
        // 60 pictures a second on any display. The small allowance keeps a 60 Hz one from skipping.
        for (owed += (passed * 60) / 1000; owed > 0.9; owed--) machine.run(MOST_PER_FRAME, true);
      }
      if (finished()) stop();
      const everything = !running || now - drawnAt > 100;
      if (everything) drawnAt = now;
      draw(everything);
    }
    if (running) requestAnimationFrame(tick);
  }

  function start(): void {
    if (finished() && !load()) return;
    running = true;
    owed = 0;
    last = performance.now();
    run.textContent = 'Pause';
    step.disabled = true;
    if (!stage.hidden) canvas.focus({ preventScroll: true });
    requestAnimationFrame(tick);
  }
  function stop(): void {
    running = false;
    run.textContent = 'Run';
    step.disabled = false;
  }

  // ----- controls
  run.addEventListener('click', () => { if (running) { stop(); draw(); } else start(); });
  step.addEventListener('click', () => { if (finished() && !load()) return; machine!.run(1); draw(); });
  $('reset').addEventListener('click', load);
  function choose(id: string | null): void {
    const chosen = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
    program.value = chosen.id;
    source.value = chosen.source;
    source.scrollTop = 0;
    input.value = chosen.input ?? '';
    load();
  }
  program.addEventListener('change', () => choose(program.value));
  input.addEventListener('change', load);
  let waiting = 0;
  source.addEventListener('input', () => { stop(); machine = null; drawGutter(); clearTimeout(waiting); waiting = window.setTimeout(() => { if (!machine) load(); }, 300); });
  source.addEventListener('scroll', () => { gutter.scrollTop = source.scrollTop; });
  problem.addEventListener('click', () => {
    const before = source.value.split('\n').slice(0, Number(problem.dataset.line)), end = before.join('\n').length;
    source.focus();
    source.setSelectionRange(end - before.at(-1)!.length, end);
  });

  canvas.addEventListener('keydown', (e) => { if (KEYS[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); down.add(KEYS[e.code]); } });
  canvas.addEventListener('keyup', (e) => down.delete(KEYS[e.code]));
  canvas.addEventListener('blur', () => down.clear());
  root.querySelectorAll<HTMLElement>('[data-hold]').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); down.add(b.dataset.hold!); });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(end, () => down.delete(b.dataset.hold!));
  });

  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(root);
  // A link can pick the program: ?program=paddle
  const asked = new URLSearchParams(location.search).get('program');
  choose(asked);
  if (asked) root.scrollIntoView();
}
