const box = document.querySelector<HTMLElement>('.giscus')!, root = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)');
/** Every theme says whether it is light or dark through color-scheme. Without a theme it is "light dark", so the device decides. */
const theme = () => { const s = getComputedStyle(root).colorScheme; return s === 'light' || s === 'dark' ? s : dark.matches ? 'dark' : 'light'; };
const follow = () => box.querySelector('iframe')?.contentWindow?.postMessage({ giscus: { setConfig: { theme: theme() } } }, 'https://giscus.app');

function load() {
  const script = document.createElement('script');
  script.src = 'https://giscus.app/client.js';
  script.crossOrigin = 'anonymous';
  // The ids come from https://giscus.app. Only the site's owner and giscus can start a thread in Announcements.
  Object.assign(script.dataset, {
    repo: 'swayam5342/swayam-blog', repoId: 'R_kgDOTA8waA', category: 'Announcements', categoryId: 'DIC_kwDOTA8waM4DOrsC',
    mapping: 'pathname', strict: '1', reactionsEnabled: '1', inputPosition: 'top', theme: theme(), lang: 'en',
  });
  box.after(script);
}
// Signing in comes back with ?giscus= in the address, which giscus has to read straight away.
if (new URLSearchParams(location.search).has('giscus')) load();
else {
  const watch = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) { watch.disconnect(); load(); } }, { rootMargin: '300px' });
  watch.observe(box);
}
new MutationObserver(follow).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
dark.addEventListener('change', follow);
