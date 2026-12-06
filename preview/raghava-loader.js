// Raghava launch loader, recreated from raghava.world's #website-loader (same structure, copy, colours and GSAP timings).
// Font: the site uses "TT Ramillas Trial" (a trial licence that can't ship in an app), so the lettering uses Bodoni Moda.
// Usage: <script src="raghava-loader.js" data-host=".phone"></script>
(() => {
  const host = document.querySelector(document.currentScript?.dataset.host || 'body');
  const PRIMARY = '#183c35';
  const E = { p1io: 'cubic-bezier(.45,0,.55,1)', p3out: 'cubic-bezier(.215,.61,.355,1)', p3io: 'cubic-bezier(.645,.045,.355,1)', p1out: 'cubic-bezier(.25,.46,.45,.94)' };
  const css = `
  .rl{position:absolute;inset:0;z-index:99999;overflow:hidden;user-select:none;font-family:"Bodoni Moda",Didot,Georgia,serif}
  .rl-panel{position:absolute;inset:0;background:#fff;z-index:10;display:flex;flex-direction:column;justify-content:center;align-items:center}
  .rl-wrap{width:100%;text-align:center;display:flex;flex-direction:column;align-items:center;row-gap:16px;margin-top:32px}
  .rl-logo{width:100%;overflow:hidden;clip-path:polygon(0 0,0% 0,1% 100%,0% 100%)}
  .rl-logo img{width:102%;height:auto;display:block}
  .rl-name{padding:4px 0}
  .rl-name h1{margin:0;opacity:0;font-size:36px;text-transform:uppercase;color:${PRIMARY};font-weight:500;letter-spacing:.025em;transform:translateY(50px)}
  .rl-tag{display:flex;flex-direction:column;align-items:center;row-gap:4px;padding-top:32px}
  .rl-tag p{margin:0;font-size:24px;line-height:32px;text-transform:uppercase;color:${PRIMARY};font-weight:400}
  .rl-tag span{opacity:0;display:inline-block;white-space:pre}
  .rl-enter{position:absolute;bottom:40px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:6px;color:rgba(24,60,53,.7);cursor:pointer;opacity:0;transition:opacity .3s;
    font-family:Jost,-apple-system,"Segoe UI",system-ui,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.1em;font-weight:500}
  .rl-enter svg{width:14px;height:14px;transition:transform .2s}.rl-enter:hover{color:${PRIMARY}}.rl-enter:hover svg{transform:translateX(4px)}
  .rl-halves{position:absolute;inset:0;opacity:0;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none;z-index:20;transform:translateX(100%)}
  .rl-halves div{width:100%;height:50%;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,.25);clip-path:polygon(0 0,100% 0,100% 100%,0% 100%)}`;
  const chars = (t) => [...t].map((c) => `<span class="tw">${c}</span>`).join('');
  const el = document.createElement('div');
  el.className = 'rl';
  el.innerHTML = `<style>${css}</style>
    <div class="rl-panel"><div class="rl-wrap">
      <div class="rl-logo"><img alt="Raghava skyline" src="assets/raghava-skyline.svg"></div>
      <div class="rl-name"><h1>Raghava</h1></div>
      <div class="rl-tag"><p>${chars('If it’s rare,')}</p><p>${chars('it’s Raghava')}</p></div>
    </div>
    <div class="rl-enter"><span>Scroll to enter</span><svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"/></svg></div></div>
    <div class="rl-halves"><div></div><div></div></div>`;
  host.appendChild(el);
  const $ = (s) => el.querySelector(s), $$ = (s) => [...el.querySelectorAll(s)];
  // resolve on a timer rather than Animation.finished, so the sequence never stalls in a background/hidden view
  const anim = (node, kf, o) => { node.animate(kf, { fill: 'forwards', ...o }); return new Promise((r) => setTimeout(r, (o.delay || 0) + o.duration)); };
  const halves = $('.rl-halves');
  let ready = false, leaving = false;

  (async () => {
    // 1) skyline draws in (3.2s, power1.inOut)
    const t0 = 0;
    anim($('.rl-logo'), [{ clipPath: 'polygon(0 0,0% 0,1% 100%,0% 100%)' }, { clipPath: 'polygon(0 0,100% 0,100% 100%,0% 100%)' }], { duration: 3200, easing: E.p1io });
    // 2) RAGHAVA rises in, starting 0.4s before the skyline ends (1.4s, power3.out)
    anim($('.rl-name h1'), [{ transform: 'translateY(50px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 1400, delay: t0 + 2800, easing: E.p3out });
    // 3) typewriter: +0.2s after RAGHAVA, 0.045s stagger, 0.04s each
    const start = 2800 + 1400 + 200;
    $$('.tw').forEach((c, i) => anim(c, [{ opacity: 0 }, { opacity: 1 }], { duration: 40, delay: start + i * 45, easing: 'linear' }));
    const typed = start + ($$('.tw').length - 1) * 45 + 40;
    // 4) the split panels fade in, off-screen right, 0.4s before typing ends
    await anim(halves, [{ opacity: 0, transform: 'translateX(100%)' }, { opacity: 1, transform: 'translateX(100%)' }], { duration: 500, delay: typed - 400, easing: E.p1out });
    ready = true; $('.rl-enter').style.opacity = 1;
  })();

  async function leave(e) {
    e?.stopPropagation?.();
    if (!ready || leaving) return; leaving = true;
    $('.rl-enter').style.transition = 'opacity .2s'; $('.rl-enter').style.opacity = 0;
    // the white panel slides left while the split panels slide in from the right (1.1s, power3.inOut)
    anim($('.rl-panel'), [{ transform: 'none' }, { transform: 'translateX(-100%)' }], { duration: 1100, easing: E.p3io });
    await anim(halves, [{ opacity: 1, transform: 'translateX(100%)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 1100, easing: E.p3io });
    // then they part, top up and bottom down (1.2s, power3.inOut, +0.2s)
    const [top, bot] = halves.children;
    anim(top, [{ clipPath: 'polygon(0 0,100% 0,100% 100%,0% 100%)' }, { clipPath: 'polygon(0 0,100% 0,100% 0%,0 0%)' }], { duration: 1200, delay: 200, easing: E.p3io });
    await anim(bot, [{ clipPath: 'polygon(0 0,100% 0,100% 100%,0% 100%)' }, { clipPath: 'polygon(0 100%,100% 100%,100% 100%,0 100%)' }], { duration: 1200, delay: 200, easing: E.p3io });
    el.remove();
  }
  el.addEventListener('wheel', leave); el.addEventListener('touchmove', leave); $('.rl-enter').addEventListener('click', leave);
  window.replayRaghavaLoader = () => { el.remove(); const s = document.createElement('script'); s.src = 'raghava-loader.js?' + Date.now(); s.dataset.host = document.currentScript?.dataset.host || '.phone'; document.body.appendChild(s); };
})();
