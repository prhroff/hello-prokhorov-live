/* Live demos (live.helloprokhorov.com/<case>/): the frame every demo shares.

   <pk-demo case="https://helloprokhorov.com/work/<case>/"></pk-demo>
     a glass pill at the bottom centre: whose site this is, and the way back to the case.
     It folds to mark + back arrow while scrolling down, opens on scroll up, hover or focus.

   <a href="https://helloprokhorov.com/work/<case>/#<section>" data-demo="Services"
      data-demo-thumb="thumbs/services.avif">Services</a>
     a page the demo doesn't build. Without JS the link simply opens the case where that page
     is shown; with JS a panel says so first, with a picture of the page and the way to it.

   Everything lives in the element's shadow root, so the demo's styles and these never meet. */

const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; margin: 0; }
  .pill, dialog { font: 400 14px/1.35 "Inter", system-ui, -apple-system, "Segoe UI", sans-serif; letter-spacing: -0.01em; -webkit-font-smoothing: antialiased; }
  a { color: inherit; text-decoration: none; }

  /* the pill: centred at the bottom, dark glass. Expanded = mark, who, "Back to the case";
     compact (scrolling down) = mark + round back button. Scrolling up, hover or focus opens it again. */
  .pill {
    --ease: cubic-bezier(0.16, 1, 0.3, 1);
    position: fixed; left: 0; right: 0; bottom: calc(16px + env(safe-area-inset-bottom)); z-index: 2147483000;
    width: max-content; max-width: calc(100vw - 24px); margin-inline: auto;
    display: flex; align-items: center; padding: 8px;
    border-radius: 999px; color: #fff; isolation: isolate; overflow: hidden;
    background: linear-gradient(180deg, rgb(40 40 40 / 0.58), rgb(12 12 12 / 0.66));
    backdrop-filter: blur(20px) saturate(1.5); -webkit-backdrop-filter: blur(20px) saturate(1.5);
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 0.12),
      inset 0 1px 0 rgb(255 255 255 / 0.2),
      0 12px 40px rgb(0 0 0 / 0.28), 0 2px 8px rgb(0 0 0 / 0.16);
  }
  /* the soft light in the middle of the glass */
  .pill::before {
    content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none;
    background: radial-gradient(40% 90% at 55% 100%, rgb(255 255 255 / 0.1), transparent 70%);
  }
  .pill__mark { display: grid; place-items: center; flex: none; width: 44px; height: 44px; }
  .pill__mark svg { width: 20px; height: 20px; fill: currentColor; }

  /* parts that fold away in the compact state */
  .pill__fold {
    display: grid; grid-template-columns: 1fr; opacity: 1;
    transition: grid-template-columns 0.6s var(--ease), opacity 0.3s ease 0.1s;
  }
  .pill__fold > span { min-width: 0; overflow: hidden; white-space: nowrap; }
  .pill__fold i { display: block; font-style: normal; }   /* paddings live here, so the fold closes to 0 */
  .pill__who i { padding: 0 28px 0 2px; color: rgb(255 255 255 / 0.56); }
  .pill__who b { font-weight: 400; color: #fff; }

  .pill__back {
    display: flex; align-items: center; flex: none; height: 44px; padding: 0 14px;
    border-radius: 999px; background: rgb(255 255 255 / 0.08);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14), inset 0 1px 0 rgb(255 255 255 / 0.12);
    transition: background-color 0.3s;
  }
  .pill__back:hover { background: rgb(255 255 255 / 0.16); }
  .pill__back svg { flex: none; width: 16px; height: 16px; }
  .pill__back .pill__fold i { padding: 0 4px 0 8px; }

  .pill.is-compact .pill__fold { grid-template-columns: 0fr; opacity: 0; transition: grid-template-columns 0.6s var(--ease), opacity 0.2s ease; }
  .pill.is-compact:focus-within .pill__fold { grid-template-columns: 1fr; opacity: 1; }
  @media (hover: hover) {
    .pill.is-compact:hover .pill__fold { grid-template-columns: 1fr; opacity: 1; transition: grid-template-columns 0.6s var(--ease), opacity 0.3s ease 0.1s; }
  }
  @media (max-width: 420px) {
    .pill__who .opt { display: none; }
    .pill__who i { padding-right: 16px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .pill__fold, .pill.is-compact .pill__fold { transition: none; }
  }

  dialog {
    width: min(440px, calc(100vw - 24px)); max-height: calc(100svh - 24px); margin: auto; padding: 0; border: 0; border-radius: 16px;
    background: #fff; color: #121212; box-shadow: 0 24px 80px rgb(0 0 0 / 0.28); overflow: auto;
  }
  dialog::backdrop { background: rgb(18 18 18 / 0.4); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
  .shot { aspect-ratio: 16 / 10; background: #f2f2f2; }
  .shot img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 0; }
  .body { display: grid; gap: 12px; padding: 20px; }
  .k { color: #757575; }
  h2 { font-size: 26px; font-weight: 400; line-height: 1.1; letter-spacing: -0.04em; }
  p { color: #4d4d4d; }
  .acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .btn { padding: 6px 14px; border: 1px solid #121212; border-radius: 999px; background: none; font: inherit; color: #121212; cursor: pointer; transition: background-color 0.3s; }
  .btn:hover { background: #f2f2f2; }
  .btn--fill { background: #121212; color: #fff; }
  .btn--fill:hover { background: #333; }
  :focus-visible { outline: 2px solid #121212; outline-offset: 2px; }
  .pill :focus-visible { outline-color: #fff; }

  @media (prefers-reduced-motion: no-preference) {
    dialog[open] { animation: up 0.5s cubic-bezier(0.16, 1, 0.3, 1); }
    dialog[open]::backdrop { animation: fade 0.4s ease; }
  }
  @keyframes up { from { opacity: 0; translate: 0 24px; } }
  @keyframes fade { from { opacity: 0; } }
`;

// the Prokhorov® mark (assets/favicon.svg)
const MARK = 'M30.121 22.9744L38.1124 10.3932L25.7867 18.188L24.2968 6.97436L23.2133 17.9145L1 0L18.879 23.2479L14.8156 24.2051L18.7435 25.0256L10.8876 37.6068L23.3487 29.812L24.8386 41.1624L25.9222 30.2222L48 48L30.121 24.8889L34.3199 23.9316L30.121 22.9744Z';

// Strings follow <html lang>. kind "page" (default): a page the demo doesn't build;
// kind "action" (data-demo-kind="action"): a button that would message or send something on a real site.
const TEXT = {
  en: {
    by: 'Live demo by ', back: 'Back to the case',
    page: { k: '(Not in the demo)', p: 'This page isn’t built in the live demo. The case study shows it, with the decisions behind it.', go: 'See it in the case →' },
    action: { k: '(Not in the demo)', p: 'The studio is invented, so nothing is sent and the number isn’t real. On a real site this opens WhatsApp with a message already typed in, or sends the request to the studio. Want a site like this for your studio? Write to Artem.', go: 'Write to Artem →' },
    stay: 'Stay here',
  },
  ru: {
    by: 'Живое демо: ', back: 'Вернуться к кейсу',
    page: { k: '(Нет в демо)', p: 'Этой страницы в демо нет. Она есть в кейсе, там же рассказано, почему она устроена именно так.', go: 'Смотреть в кейсе →' },
    action: { k: '(Нет в демо)', p: 'Студия выдуманная, поэтому заявка никуда не уйдёт, а номер ненастоящий. На настоящем сайте здесь откроется WhatsApp с уже набранным сообщением или заявка придёт в студию. Нужен такой сайт для вашей студии? Напишите Артёму.', go: 'Написать Артёму →' },
    stay: 'Остаться здесь',
  },
};

class PkDemo extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const caseUrl = this.getAttribute('case') || 'https://helloprokhorov.com/work/';
    const t = this.t = TEXT[(document.documentElement.lang || 'en').toLowerCase().startsWith('ru') ? 'ru' : 'en'];
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>${CSS}</style>
      <nav class="pill" aria-label="${t.by}Prokhorov®">
        <span class="pill__mark" aria-hidden="true"><svg viewBox="1 0 47 48"><path d="${MARK}"/></svg></span>
        <span class="pill__fold pill__who" aria-hidden="true"><span><i><span class="opt">${t.by}</span><b>Prokhorov®</b></i></span></span>
        <a class="pill__back" href="${caseUrl}" aria-label="${t.back}">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M13 8H3M7 4 3 8l4 4"/></svg>
          <span class="pill__fold"><span><i>${t.back}</i></span></span>
        </a>
      </nav>
      <dialog aria-labelledby="t">
        <div class="shot" hidden><img alt=""></div>
        <div class="body">
          <p class="k">${t.page.k}</p>
          <h2 id="t"></h2>
          <p data-p>${t.page.p}</p>
          <div class="acts">
            <a class="btn btn--fill" data-go>${t.page.go}</a>
            <button class="btn" type="button" data-stay>${t.stay}</button>
          </div>
        </div>
      </dialog>`;
    this.foldOnScroll(root.querySelector('.pill'));
    this.dialog = root.querySelector('dialog');
    this.dialog.querySelector('[data-stay]').addEventListener('click', () => this.dialog.close());
    // a click on the backdrop (outside the panel) closes it, as Esc does
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.dialog.close(); });
  }

  // scrolling down folds the pill, scrolling up (or reaching the top) opens it again
  foldOnScroll(pill) {
    let last = window.scrollY, ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY, dy = y - last;
      if (y < 80) pill.classList.remove('is-compact');
      else if (dy > 6) pill.classList.add('is-compact');
      else if (dy < -6) pill.classList.remove('is-compact');
      else return;
      last = y;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
  }

  open({ title, href, thumb, kind }) {
    const d = this.dialog;
    const s = this.t[kind === 'action' ? 'action' : 'page'];
    d.querySelector('.k').textContent = s.k;
    d.querySelector('[data-p]').textContent = s.p;
    d.querySelector('[data-go]').textContent = s.go;
    d.querySelector('h2').textContent = title;
    d.querySelector('[data-go]').href = href;
    const shot = d.querySelector('.shot');
    shot.hidden = !thumb;
    if (thumb) shot.querySelector('img').src = thumb;
    d.showModal();
    d.querySelector('[data-go]').focus();
  }
}
customElements.define('pk-demo', PkDemo);

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-demo]');
  const demo = document.querySelector('pk-demo');
  if (!link || !demo || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  demo.open({ title: link.dataset.demo, href: link.href, thumb: link.dataset.demoThumb, kind: link.dataset.demoKind });
});
