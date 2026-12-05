/* =====================================================================
   scrollbtn.js — sağ alttaki "aşağı kaydır" butonu
   1. tık: sözler bölümü (#np) · 2. tık: hakkımda (#about)
   Hakkımda bölümüne gelince gizlenir, yukarı çıkınca geri gelir.
   Halka, sayfanın hakkımda bölümüne kadar ne kadar kaydığını gösterir.
   ===================================================================== */
(() => {
  const btn = document.getElementById('scrollBadge');
  const np = document.getElementById('np');
  const about = document.getElementById('about');
  const player = document.getElementById('player');
  if (!btn || !np || !about) return;

  const ring = document.getElementById('sbProgress');
  const text = btn.querySelector('.sb-text');
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // Bölümün sayfadaki konumu (kaydırma hedefi)
  const topOf = (el) => el.getBoundingClientRect().top + scrollY;

  /* ---- Animasyonlu kaydırma ----
     Tarayıcının "smooth" kaydırması snap ile bazen takılıyor; kendi
     animasyonumuz süre boyunca snap'i kapatıp sonra geri açar. */
  let anim = 0;
  function stopAnim() {
    if (!anim) return;
    cancelAnimationFrame(anim);
    anim = 0;
    root.style.scrollSnapType = '';
  }
  function scrollToY(target) {
    stopAnim();
    const max = root.scrollHeight - innerHeight;
    target = clamp(target, 0, max);
    const from = scrollY;
    const dist = target - from;
    if (reduced || Math.abs(dist) < 2) { scrollTo(0, target); return; }
    const dur = clamp(Math.abs(dist) * 0.9, 650, 1100);
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const t0 = performance.now();
    root.style.scrollSnapType = 'none';
    const step = (now) => {
      const k = clamp((now - t0) / dur, 0, 1);
      scrollTo(0, from + dist * ease(k));
      if (k < 1) anim = requestAnimationFrame(step);
      else { anim = 0; root.style.scrollSnapType = ''; }
    };
    anim = requestAnimationFrame(step);
  }
  // Kullanıcı kaydırmaya karışırsa animasyon durur
  ['wheel', 'touchstart', 'keydown'].forEach((ev) =>
    addEventListener(ev, stopAnim, { passive: true }));

  btn.addEventListener('click', () => {
    const npTop = topOf(np);
    // İlk ekrandaysak sözlere, sözlerdeysek hakkımda bölümüne
    scrollToY(scrollY < npTop - 40 ? npTop : topOf(about));
  });

  /* ---- Görünürlük, halka, dönen yazı ---- */
  let raf = 0;
  function update() {
    raf = 0;
    const H = innerHeight;
    const intro = document.body.classList.contains('is-intro');
    const atAbout = about.getBoundingClientRect().top < H * 0.55;
    btn.classList.toggle('is-gone', intro || atAbout);
    btn.tabIndex = intro || atAbout ? -1 : 0;

    // Halka: 0 = en üst, 1 = hakkımda bölümü
    const p = clamp(scrollY / Math.max(1, topOf(about)), 0, 1);
    ring.style.strokeDashoffset = String(100 - p * 100);
    text.setAttribute('transform', `rotate(${(scrollY * 0.18).toFixed(1)} 60 60)`);

    // Dar ekranda çalar butonun altına denk geliyorsa buton çaların üstüne çıkar.
    // Sözler bölümünde çalar aşağı inip kaybolduğu için orada gerek yok.
    let lift = 0;
    const npP = parseFloat(getComputedStyle(root).getPropertyValue('--np-p')) || 0;
    if (player && npP < 0.5) {
      const pr = player.getBoundingClientRect();
      const br = btn.getBoundingClientRect(); // yatay konum kaydırmadan etkilenmez
      const baseBottom = H - (parseFloat(getComputedStyle(btn).bottom) || 0); // kaldırılmamış alt kenar
      if (pr.right > br.left - 8 && pr.left < br.right + 8) lift = Math.max(0, baseBottom - pr.top + 12);
    }
    btn.style.setProperty('--sb-lift', `${Math.round(lift)}px`);
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  // Girişten çıkınca (body'den is-intro kalkınca) buton belirsin
  new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // Söz şeridinin yüksekliği şarkıyla değişebilir
  if (player && 'ResizeObserver' in window) new ResizeObserver(schedule).observe(player);

  btn.hidden = false;
  update();
})();
