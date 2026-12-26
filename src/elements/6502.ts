// The 6502 playground on /tools/6502: editor, console, registers and memory view.
import {
  assemble,
  formatListing,
  type AssembleResult,
} from "../logic/asm6502/assembler.ts";
import { Emulator } from "../logic/asm6502/emulator.ts";
import { EXAMPLES } from "../logic/asm6502/examples.ts";
import { SCREEN, SCREEN_BYTES, SIDE, toPixels } from "../logic/asm6502/screen.ts";
import { readInks, redrawWith } from "../press/paint.ts";

const $ = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;
const srcEl = $<HTMLTextAreaElement>("pg-src");
const gutterEl = $("pg-gutter");
const editorEl = document.querySelector<HTMLElement>(".pg-editor");
const sideEl = document.querySelector<HTMLElement>(".pg-side");
if (editorEl && sideEl) {
  const syncEditorHeight = (): void => {
    if (window.innerWidth <= 960) {
      editorEl.style.removeProperty("--pg-editor-h");
      return;
    }
    editorEl.style.setProperty("--pg-editor-h", `${sideEl.offsetHeight}px`);
  };
  new ResizeObserver(syncEditorHeight).observe(sideEl);
  window.addEventListener("resize", syncEditorHeight);
  syncEditorHeight();
}
const problemsEl = $("pg-problems");
const consoleEl = $("pg-console");
const kbdEl = $<HTMLInputElement>("pg-kbd");
const screenEl = $<HTMLCanvasElement>("pg-screen");
const memEl = $("pg-mem");
const pageEl = $<HTMLInputElement>("pg-page");
const listingEl = $("pg-listing");
const statusEl = $("pg-status");
const runBtn = $<HTMLButtonElement>("pg-run");
const stepBtn = $<HTMLButtonElement>("pg-step");
const resetBtn = $<HTMLButtonElement>("pg-reset");
const exampleSel = $<HTMLSelectElement>("pg-example");
const speedSel = $<HTMLSelectElement>("pg-speed");

const hex = (n: number, w = 2): string =>
  n.toString(16).toUpperCase().padStart(w, "0");

// ----- state -----------------------------------------------------------
let emu: Emulator | null = null;
let current: AssembleResult = assemble(""); // analysis of what's in the editor right now
let loaded: AssembleResult | null = null; // what is in the machine
let dirty = true; // editor changed since `loaded`
let running = false;
let raf = 0;
let lastTs = 0;
let addrToLine = new Map<number, number>();
let memPage = 0;
let prevPage: Uint8Array | null = null;
let lastMemRender = 0;
let consoleText = "";

// ----- status ----------------------------------------------------------
function setStatus(text: string, kind: "" | "ok" | "err" = ""): void {
  statusEl.textContent = text;
  statusEl.dataset.kind = kind;
}

// ----- editor gutter & problems ----------------------------------------
function renderGutter(pcLine: number | null = null): void {
  const n = srcEl.value.split("\n").length;
  const errLines = new Set(current.errors.map((e) => e.line));
  let html = "";
  for (let i = 1; i <= n; i++) {
    const cls = [errLines.has(i) ? "err" : "", i === pcLine ? "pc" : ""]
      .filter(Boolean)
      .join(" ");
    html += `<div class="${cls}">${i}</div>`;
  }
  gutterEl.innerHTML = html;
  gutterEl.scrollTop = srcEl.scrollTop;
}

function renderProblems(): void {
  problemsEl.textContent = "";
  for (const e of current.errors) {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `Line ${e.line}: ${e.message}`;
    b.addEventListener("click", () => jumpToLine(e.line));
    li.append(b);
    problemsEl.append(li);
  }
}

function jumpToLine(line: number): void {
  const lines = srcEl.value.split("\n");
  let start = 0;
  for (let i = 0; i < line - 1; i++) start += lines[i]!.length + 1;
  srcEl.focus();
  srcEl.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
}

function analyze(): void {
  current = assemble(srcEl.value);
  dirty = true;
  renderProblems();
  renderGutter();
  listingEl.textContent = current.ok
    ? `${formatListing(current.listing)}\n\nSymbols:\n${
        Object.entries(current.symbols)
          .map(([k, v]) => `  ${k.padEnd(14)} $${hex(v, 4)}`)
          .join("\n") || "  (none)"
      }`
    : "Fix the errors to see the listing.";
}

function currentPcLine(): number | null {
  return emu ? (addrToLine.get(emu.regs().pc) ?? null) : null;
}

// ----- machine ---------------------------------------------------------
function loadMachine(): boolean {
  if (!emu) return false;
  if (!current.ok || current.entry === null) {
    setStatus(
      current.ok
        ? "Nothing to run — the program is empty."
        : `${current.errors.length} error(s) — fix them first.`,
      "err",
    );
    return false;
  }
  emu.loadProgram(current.segments, current.entry);
  loaded = current;
  dirty = false;
  addrToLine = new Map();
  for (const l of current.listing)
    if (l.bytes.length && !addrToLine.has(l.addr))
      addrToLine.set(l.addr, l.line);
  consoleText = "";
  consoleEl.textContent = "";
  prevPage = null;
  const size = current.segments.reduce((n, s) => n + s.bytes.length, 0);
  setStatus(
    `Assembled ${size} bytes, starting at $${hex(current.entry, 4)}.`,
    "ok",
  );
  refresh(true);
  return true;
}

function ensureLoaded(): boolean {
  return !dirty && loaded !== null ? true : loadMachine();
}

function refresh(forceMem = false): void {
  if (!emu) return;
  renderRegs();
  renderScreen();
  renderMem(forceMem);
  renderGutter(dirty ? null : currentPcLine());
}

function renderRegs(): void {
  if (!emu) return;
  const r = emu.regs();
  $("r-a").textContent = hex(r.a);
  $("r-x").textContent = hex(r.x);
  $("r-y").textContent = hex(r.y);
  $("r-sp").textContent = hex(r.sp);
  $("r-pc").textContent = hex(r.pc, 4);
  $("r-cyc").textContent = String(r.cycles);
  const bits: Record<string, number> = {
    N: 0x80,
    V: 0x40,
    "-": 0x20,
    B: 0x10,
    D: 0x08,
    I: 0x04,
    Z: 0x02,
    C: 0x01,
  };
  document.querySelectorAll<HTMLElement>("#pg-flags span").forEach((el) => {
    el.classList.toggle("on", (r.status & bits[el.dataset.f!]!) !== 0);
  });
}

// ----- screen ----------------------------------------------------------
const pen = screenEl.getContext("2d")!;
const picture = pen.createImageData(SIDE, SIDE);
const pixels = new Uint32Array(picture.data.buffer);
/** Paper (see-through), then the three inks. Filled through bytes, so the byte order is always right. */
const colours = new Uint32Array(4);

function renderScreen(): void {
  if (!emu) return;
  toPixels(emu.ram(SCREEN, SCREEN_BYTES), colours, pixels);
  pen.putImageData(picture, 0, 0);
}
redrawWith(screenEl, () => {
  readInks().forEach((ink, i) => new Uint8Array(colours.buffer).set([...ink, 255], (i + 1) * 4));
  renderScreen();
});
screenEl.addEventListener("click", () => kbdEl.focus({ preventScroll: true }));

// ----- console ---------------------------------------------------------
function appendOutput(bytes: Uint8Array): void {
  if (bytes.length === 0) return;
  for (const b of bytes) {
    if (b === 8) consoleText = consoleText.slice(0, -1);
    else if (b === 10 || b === 13) consoleText += "\n";
    else if (b === 9 || (b >= 32 && b < 127))
      consoleText += String.fromCharCode(b);
    else consoleText += "·";
  }
  if (consoleText.length > 20000) consoleText = consoleText.slice(-20000);
  consoleEl.textContent = consoleText;
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

// ----- memory view -----------------------------------------------------
function renderMem(force = false): void {
  if (!emu) return;
  const now = performance.now();
  if (!force && now - lastMemRender < 100) return;
  lastMemRender = now;
  const data = emu.page(memPage);
  const prev = prevPage;
  let out = "";
  for (let row = 0; row < 16; row++) {
    out += `<span class="ad">${hex(memPage)}${hex(row * 16)}</span>  `;
    let ascii = "";
    for (let col = 0; col < 16; col++) {
      const i = row * 16 + col;
      const v = data[i]!;
      const changed = prev && prev.length === 256 && prev[i] !== v;
      out += changed ? `<span class="chg">${hex(v)}</span> ` : `${hex(v)} `;
      ascii +=
        v >= 32 && v < 127
          ? String.fromCharCode(v).replace("<", "&lt;").replace("&", "&amp;")
          : ".";
      if (col === 7) out += " ";
    }
    out += ` <span class="as">${ascii}</span>\n`;
  }
  memEl.innerHTML = out;
  prevPage = data;
}

function setPage(p: number, force = true): void {
  memPage = ((p % 256) + 256) % 256;
  pageEl.value = hex(memPage);
  prevPage = null;
  renderMem(force);
}

// ----- run loop --------------------------------------------------------
const MAX_CYCLES_PER_FRAME = 600_000;
// Cycles earned but not yet spent. A frame earns rate * dt cycles, which is a
// fraction of a cycle at slow clocks (10 Hz is ~0.17 per frame), and the CPU
// only runs whole instructions, so the balance carries over (and goes
// negative after a multi-cycle instruction) to keep the average rate exact.
let cycleBalance = 0;

function frame(ts: number): void {
  if (!running || !emu) return;
  const dt = Math.min(ts - lastTs, 50);
  lastTs = ts;
  const rate = Number(speedSel.value);
  if (rate === 0) {
    emu.runCycles(MAX_CYCLES_PER_FRAME);
  } else {
    cycleBalance = Math.min(cycleBalance + (rate * dt) / 1000, rate / 10 + 1);
    if (cycleBalance > 0)
      cycleBalance -= emu.runCycles(Math.ceil(cycleBalance));
  }
  appendOutput(emu.drainOutput());
  // The memory view redraws at most every 100 ms while running; the frame that
  // ends the run must always draw, or the final state never shows.
  refresh(emu.halted);
  if (emu.halted) {
    stop();
    setStatus(
      `Halted at $${hex(emu.regs().pc, 4)} (an instruction jumped to itself).`,
      "ok",
    );
    return;
  }
  raf = requestAnimationFrame(frame);
}

function start(): void {
  if (!emu || !ensureLoaded()) return;
  if (emu.halted && !loadMachine()) return;
  running = true;
  runBtn.textContent = "Pause";
  stepBtn.disabled = true;
  setStatus("Running…");
  lastTs = performance.now();
  cycleBalance = 0;
  raf = requestAnimationFrame(frame);
}

function stop(): void {
  running = false;
  cancelAnimationFrame(raf);
  runBtn.textContent = "Run";
  stepBtn.disabled = emu === null;
}

runBtn.addEventListener("click", () => {
  if (running) {
    stop();
    refresh(true);
    setStatus(`Paused at $${hex(emu!.regs().pc, 4)}.`);
  } else start();
});

stepBtn.addEventListener("click", () => {
  if (!emu) return;
  if (dirty || loaded === null) {
    loadMachine();
    return;
  }
  if (emu.halted) {
    setStatus("Halted — press Reset to start over.", "ok");
    return;
  }
  emu.step();
  appendOutput(emu.drainOutput());
  refresh(true);
  setStatus(
    emu.halted
      ? `Halted at $${hex(emu.regs().pc, 4)}.`
      : `PC = $${hex(emu.regs().pc, 4)}`,
  );
});

resetBtn.addEventListener("click", () => {
  stop();
  analyze();
  loadMachine();
});

// ----- keyboard input to the emulated program ---------------------------
kbdEl.addEventListener("keydown", (e) => {
  if (!emu) return;
  if (e.key === "Enter") {
    emu.pushKey(13);
    e.preventDefault();
  } else if (e.key === "Backspace") {
    emu.pushKey(8);
    e.preventDefault();
  }
});
kbdEl.addEventListener("input", () => {
  if (emu) for (const ch of kbdEl.value) emu.pushKey(ch.charCodeAt(0));
  kbdEl.value = "";
});
consoleEl.addEventListener("click", () => kbdEl.focus());

// ----- editor behaviour ------------------------------------------------
let analyzeTimer = 0;
srcEl.addEventListener("input", () => {
  clearTimeout(analyzeTimer);
  renderGutter();
  analyzeTimer = window.setTimeout(() => {
    analyze();
    refresh();
  }, 250);
});
srcEl.addEventListener("scroll", () => {
  gutterEl.scrollTop = srcEl.scrollTop;
});
srcEl.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && !e.shiftKey) {
    e.preventDefault();
    srcEl.setRangeText(
      "    ",
      srcEl.selectionStart,
      srcEl.selectionEnd,
      "end",
    );
    srcEl.dispatchEvent(new Event("input"));
  } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    runBtn.click();
  }
});

// ----- examples & sharing ----------------------------------------------
function setSource(text: string): void {
  stop();
  srcEl.value = text;
  srcEl.scrollTop = 0;
  loaded = null;
  analyze();
  if (emu) loadMachine();
}

exampleSel.addEventListener("change", () => {
  const ex = EXAMPLES.find((x) => x.id === exampleSel.value);
  if (!ex) return;
  setSource(ex.source);
  setPage(ex.page);
  history.replaceState(null, "", location.pathname);
});

const b64encode = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const b64decode = (s: string): string => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(
    Uint8Array.from(bin, (c) => c.charCodeAt(0)),
  );
};

$("pg-share").addEventListener("click", async () => {
  history.replaceState(
    null,
    "",
    `${location.pathname}#c=${b64encode(srcEl.value)}`,
  );
  try {
    await navigator.clipboard.writeText(location.href);
    setStatus("Link copied to clipboard.", "ok");
  } catch {
    setStatus("Link is in the address bar — copy it from there.");
  }
});

// ----- memory controls -------------------------------------------------
pageEl.addEventListener("change", () => {
  const v = parseInt(pageEl.value, 16);
  setPage(Number.isNaN(v) ? memPage : v);
});
$("pg-prev").addEventListener("click", () => setPage(memPage - 1));
$("pg-next").addEventListener("click", () => setPage(memPage + 1));
document.querySelectorAll<HTMLElement>("[data-page]").forEach((b) => {
  b.addEventListener("click", () => {
    const p = b.dataset.page!;
    setPage(
      p === "code"
        ? (loaded?.entry ?? current.entry ?? 0x200) >> 8
        : parseInt(p, 16),
    );
  });
});

// ----- boot ------------------------------------------------------------
function initialSource(): { text: string; page: number } {
  const m = /^#c=([\w-]+)/.exec(location.hash);
  if (m) {
    try {
      return { text: b64decode(m[1]!), page: 0 };
    } catch {
      /* fall through to the default example */
    }
  }
  return { text: EXAMPLES[0]!.source, page: EXAMPLES[0]!.page };
}

const init = initialSource();
srcEl.value = init.text;
memPage = init.page;
pageEl.value = hex(memPage);
analyze();

Emulator.create().then(
  (e) => {
    emu = e;
    runBtn.disabled = stepBtn.disabled = resetBtn.disabled = false;
    loadMachine();
    setPage(memPage);
  },
  (err) => {
    console.error(err);
    setStatus(
      "Could not load the emulator (WebAssembly failed to start).",
      "err",
    );
  },
);
