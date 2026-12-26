/** Marks the section being read, and steps out of the way of tools and side notes that need the same space. */
class PageContents extends HTMLElement {
  connectedCallback() {
    const links = [...this.querySelectorAll('a')], text = this.closest('article')!;
    const update = () => {
      if (!this.offsetParent && getComputedStyle(this).position !== 'fixed' && !this.offsetHeight) return;
      let current = '';
      for (const l of links) if (text.querySelector(`[id="${decodeURIComponent(l.hash.slice(1))}"]`)!.getBoundingClientRect().top < 180) current = l.hash;
      links.forEach((l) => (l.hash === current ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
      const me = this.getBoundingClientRect(), beside = innerWidth > 900;
      const blocked = beside && [...text.querySelectorAll('.wide, aside')].some((e) => {
        const r = e.getBoundingClientRect();
        return r.top < me.bottom + 16 && r.bottom > me.top - 16;
      });
      this.style.visibility = blocked ? 'hidden' : '';
    };
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    update();
  }
}
customElements.define('page-contents', PageContents);
