// Runs the Go engine off the main thread, so the page stays responsive.
importScripts("wasm_exec.js");

async function start() {
  const go = new Go();
  const wasm = await fetch("kvetch.wasm");
  if (!wasm.ok) throw new Error("kvetch.wasm not found. Run `make web`.");
  const { instance } = await WebAssembly.instantiate(await wasm.arrayBuffer(), go.importObject);
  go.run(instance); // sets kvetchLoad and kvetchGenerate, and never returns

  const model = await fetch("model.gguf");
  if (!model.ok) throw new Error("model.gguf not found. Run `make model web`.");
  const err = kvetchLoad(new Uint8Array(await model.arrayBuffer()));
  if (err) throw new Error(err);
}

const ready = start();
ready.then(
  () => postMessage({ type: "ready" }),
  (e) => postMessage({ type: "error", message: e.message }),
);

onmessage = async ({ data }) => {
  await ready;
  const utf8 = new TextDecoder(); // streaming: holds back half-finished characters
  let tokens = 0;
  const t0 = performance.now();
  const err = kvetchGenerate(data.prompt, data.options, (bytes) => {
    tokens++;
    postMessage({ type: "text", text: utf8.decode(bytes, { stream: true }) });
  });
  if (err) postMessage({ type: "error", message: err });
  else postMessage({ type: "done", tokens, seconds: (performance.now() - t0) / 1000 });
};
