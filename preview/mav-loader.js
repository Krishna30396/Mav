// MAV opening screen: the brand's deep forest ground, and the MAV wordmark written in softly, one stroke after
// another, held a moment, then the app appears beneath it. Same strokes as brand/make_wordmark.py and the
// native MAVLoader / Wordmark.swift. Usage: <script src="mav-loader.js" data-host=".phone"></script>
(() => {
  const host = document.querySelector(document.currentScript?.dataset.host || 'body');
  const STROKES = [
    [[0, 9], [11, 9], [11, 206], [0, 206]], [[0, 9], [33, 9], [142, 140], [134, 150]],
    [[131, 146], [250, 9], [262, 9], [137, 152]], [[249, 9], [274, 9], [274, 206], [249, 206]],
    [[321, 206], [332, 206], [459, 15], [454, 6]], [[452, 6], [460, 6], [567, 206], [533, 206]],
    [[542, 9], [575, 9], [671, 202], [661, 206]], [[661, 198], [770, 9], [781, 9], [670, 206]],
  ];
  const paths = STROKES.map((p) => `<path d="M${p.map((q) => q.join(' ')).join(' L')}Z"/>`).join('');
  const el = document.createElement('div');
  el.className = 'ml';
  el.innerHTML = `<style>
    .ml{position:absolute;inset:0;z-index:99999;display:grid;place-items:center;pointer-events:none;
      background:radial-gradient(75% 60% at 50% 47%,rgba(60,58,40,.22),transparent 75%),linear-gradient(180deg,#141C10 0%,#0A1108 100%)}
    .ml svg{width:min(52%,220px);height:auto;margin-top:-6%;overflow:visible}
    .ml path{opacity:0}
  </style><svg viewBox="0 0 781 206" role="img" aria-label="MAV"><defs><linearGradient id="mlg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="37" y2="206">
    <stop offset="0" stop-color="#EEDEC6"/><stop offset=".55" stop-color="#DAC4A2"/><stop offset="1" stop-color="#BA9C76"/></linearGradient></defs>
    <g fill="url(#mlg)">${paths}</g></svg>`;
  host.appendChild(el);
  // written softly: each stroke fades in from a slight blur, overlapping the one before (1.5 s for the word)
  el.querySelectorAll('path').forEach((p, i) => p.animate(
    [{ opacity: 0, filter: 'blur(3px)' }, { opacity: 1, filter: 'blur(0)' }],
    { duration: 520, delay: 150 + i * 140, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }));
  // timers rather than Animation.finished, so the sequence never stalls in a background view
  setTimeout(() => {
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-in', fill: 'forwards' });
    el.querySelector('svg').animate([{ transform: 'none' }, { transform: 'scale(1.03)' }], { duration: 500, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => el.remove(), 520);
  }, 2250);
})();
