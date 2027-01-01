// The language model on /tools/kvetch. The engine runs in public/kvetch/worker.js.
type Reply = { type: 'ready' } | { type: 'text'; text: string } | { type: 'error'; message: string } | { type: 'done'; tokens: number; seconds: number };

class KvetchBench extends HTMLElement {
  private worker?: Worker;

  connectedCallback() {
    const form = this.querySelector('form')!, button = this.querySelector('button')!, story = this.querySelector('.story')!, status = this.querySelector('[role=status]')!;
    const prompt = form.querySelector<HTMLInputElement>('[name=prompt]')!, heat = form.querySelector<HTMLInputElement>('[name=temperature]')!;
    const show = (name: string, value: string) => { this.querySelector(`[data-show=${name}]`)!.textContent = value; };
    let ready = false, busy = false;
    const failed = () => { status.textContent = 'The model did not load. Reload the page to try again.'; };

    this.worker = new Worker('/kvetch/worker.js');
    this.worker.onerror = failed;
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'text') { story.append(data.text); return; }
      if (data.type === 'error' && !ready) return failed();
      ready = true;
      busy = button.disabled = false;
      if (data.type === 'ready') status.textContent = 'Ready. Everything runs in this page.';
      if (data.type === 'error') status.textContent = `It stopped: ${data.message.replace('engine: ', '')}.`;
      if (data.type === 'done') {
        status.textContent = 'Done.';
        show('tokens', String(data.tokens));
        show('speed', data.tokens ? (data.tokens / data.seconds).toFixed(0) : '–');
      }
    };
    heat.addEventListener('input', () => { form.querySelector('output')!.textContent = Number(heat.value).toFixed(1); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!ready || busy) return;
      busy = true; // the button stays enabled, so it keeps the keyboard focus
      story.textContent = prompt.value;
      status.textContent = 'Writing…';
      this.worker!.postMessage({ prompt: prompt.value, options: { maxTokens: 256, temperature: Number(heat.value), topK: 40, topP: 0.95, seed: Math.floor(Math.random() * 2 ** 31) } });
    });
  }

  disconnectedCallback() { this.worker?.terminate(); }
}
customElements.define('kvetch-bench', KvetchBench);
