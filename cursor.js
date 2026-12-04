/* ===================================================================
   Özel imleç: fark (difference) karışımlı beyaz damla + iz bırakan
   hayalet noktalar. Hızla gerilir, bağlantı üstünde büyür, yazı
   alanında ince çubuğa döner. [data-cursor="metin"] olan öğede
   damlanın içinde etiket gösterir; [data-magnetic] öğeyi imlece çeker.
   Sadece fareli cihazlarda çalışır.
   =================================================================== */
(() => {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (!fine.matches) return;

  const root = document.documentElement;

  // DOM: 8 hayalet + damla (içinde etiket)
  const wrap = document.createElement('div');
  wrap.className = 'cursor';
  wrap.setAttribute('aria-hidden', 'true');
  const ghosts = Array.from({ length: 8 }, () => {
    const g = document.createElement('div');
    g.className = 'cursor-ghost';
    wrap.appendChild(g);
    return g;
  });
  const blob = document.createElement('div');
  blob.className = 'cursor-blob';
  const label = document.createElement('span');
  label.className = 'cursor-label';
  blob.appendChild(label);
  wrap.appendChild(blob);
  document.body.appendChild(wrap);
  root.classList.add('has-cursor');

  const target = { x: -200, y: -200 };   // gerçek fare
  const pos = { x: -200, y: -200 };      // yumuşatılmış konum
  const size = { w: 14, h: 14 };
  const trail = Array.from({ length: 17 }, () => ({ x: -200, y: -200 }));
  const lastOp = Array(8).fill('');
  let mode = 'idle';
  let magnet = null, magRect = null;
  let pressed = false, visible = false;
  let stretch = 0, angle = 0, still = 0, raf = 0;

  const lerp = (a, b, t) => a + (b - a) * t;
  const SIZES = {
    label: { w: 74, h: 32 },
    link: { w: 46, h: 46 },
    text: { w: 4, h: 26 },
    idle: { w: 14, h: 14 },
  };

  function frame() {
    raf = 0;
    const rm = reduce.matches;
    magRect = magnet && !rm ? magnet.getBoundingClientRect() : null;

    const px = pos.x, py = pos.y;
    pos.x = rm ? target.x : lerp(pos.x, target.x, 0.32);
    pos.y = rm ? target.y : lerp(pos.y, target.y, 0.32);
    const dx = pos.x - px, dy = pos.y - py;
    const v = Math.hypot(dx, dy);
    if (v > 0.5) angle = Math.atan2(dy, dx);
    stretch = lerp(stretch, mode !== 'idle' || rm ? 0 : Math.min(v / 40, 0.55), 0.25);

    const S = SIZES[mode] || SIZES.idle;
    size.w = lerp(size.w, S.w, 0.24);
    size.h = lerp(size.h, S.h, 0.24);
    const k = pressed ? 0.8 : 1;
    blob.style.width = `${size.w}px`;
    blob.style.height = `${size.h}px`;
    blob.style.transform =
      `translate3d(${pos.x - size.w / 2}px, ${pos.y - size.h / 2}px, 0) ` +
      `rotate(${angle}rad) scale(${(1 + stretch) * k}, ${(1 - 0.45 * stretch) * k}) rotate(${-angle}rad)`;

    // İz: en yeni konum başa
    const p = trail.pop();
    p.x = pos.x; p.y = pos.y;
    trail.unshift(p);

    const showTrail = mode === 'idle' && !rm;
    let trailLive = false;
    ghosts.forEach((g, i) => {
      const t = trail[(i + 1) * 2];
      const d = Math.hypot(t.x - pos.x, t.y - pos.y);
      const f = 1 - i / 8;
      const op = (showTrail ? 0.42 * Math.min(1, d / 24) * f : 0).toFixed(3);
      if (op !== '0.000') trailLive = true;
      if (op !== '0.000' || lastOp[i] !== op) {
        lastOp[i] = op;
        g.style.opacity = op;
        g.style.transform = `translate3d(${t.x - 7}px, ${t.y - 7}px, 0) scale(${(0.35 + 0.65 * f).toFixed(3)})`;
      }
    });

    if (magnet && magRect) {
      const r = magRect;
      magnet.style.translate =
        `${(target.x - (r.left + r.width / 2)) * 0.16}px ${(target.y - (r.top + r.height / 2)) * 0.16}px`;
    }

    // Her şey durunca döngüyü uyut
    const settled = !magnet && !trailLive &&
      Math.abs(pos.x - target.x) < 0.05 && Math.abs(pos.y - target.y) < 0.05 &&
      Math.abs(size.w - S.w) < 0.05 && Math.abs(size.h - S.h) < 0.05 && stretch < 0.001;
    still = settled ? still + 1 : 0;
    if (still <= 2) raf = requestAnimationFrame(frame);
  }

  function wake() {
    still = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function setMode(m, text = '') {
    wake();
    if (mode !== m || root.dataset.cursorMode !== m) {
      mode = m;
      root.dataset.cursorMode = m;
    }
    if (label.textContent !== text) label.textContent = text;
  }

  function releaseMagnet() {
    if (magnet) {
      magnet.style.translate = '';
      magnet.removeAttribute('data-magnet-on');
    }
    magnet = null;
  }

  const HOVER = "a, button, [data-cursor], [data-magnetic], summary, label, textarea, input:not([type='range'])";

  addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest(HOVER);
    if (el === magnet && el) return;
    releaseMagnet();
    if (!el) return setMode('idle');
    if (el.matches('textarea, input')) return setMode('text');
    if (el.dataset.cursor) return setMode('label', el.dataset.cursor);
    if (el.matches('[data-magnetic]')) {
      magnet = el;
      el.setAttribute('data-magnet-on', '');
    }
    setMode('link');
  }, { passive: true });

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    wake();
    target.x = e.clientX;
    target.y = e.clientY;
    if (!visible) {
      visible = true;
      pos.x = target.x; pos.y = target.y;
      for (const t of trail) { t.x = target.x; t.y = target.y; }
      root.dataset.cursorVisible = '';
    }
  }, { passive: true });

  addEventListener('pointerdown', () => { pressed = true; wake(); }, { passive: true });
  addEventListener('pointerup', () => { pressed = false; wake(); }, { passive: true });
  addEventListener('scroll', () => { if (magnet) releaseMagnet(); }, { passive: true });
  root.addEventListener('pointerleave', () => {
    visible = false;
    root.removeAttribute('data-cursor-visible');
    releaseMagnet();
  });

  setMode('idle');
})();
