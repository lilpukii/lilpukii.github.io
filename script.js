/* =====================================================================
   script.js — bio-link sitesinin tüm davranışı (vanilla JS, bağımlılık yok)

   Modüller (yukarıdan aşağı):
     1. Yardımcılar + ortak animasyon döngüsü (Ticker)
     2. Yıldızlı arka plan + imleç ışığı (Stars)
     3. Üst bar: avatar, şehir, saat, Discord (Lanyard)
     4. Hero: isim, yazılıp silinen bio, link çubuğu
     5. LRC söz ayrıştırıcı
     6. Müzik çalar (Player)
     7. Tam ekran parçacıklı sözler (FS)
     8. Giriş ekranı: uzay + kara delik + patlama (Intro), isim efekti (NameFx)
   ===================================================================== */
(() => {
  'use strict';

  /* ===================================================================
     1. Yardımcılar
     =================================================================== */
  const CFG = window.SITE_CONFIG || {};
  const MUSIC = CFG.music || {};
  const $ = (sel) => document.querySelector(sel);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // Sözlerde renkli gösterilen kelimeler (ekleriyle: sürtükler, kaltağım...)
  const HOT_WORD = /^(sürtü[kğ]|kalta[kğ])/;
  // "sen" / "ben" ve türeyenleri: seni, senden, sensiz, sen'leyken, benim, bana, sana...
  // (ek listesi sabit: "sene", "Benji" gibi alakasız kelimeler renklenmesin)
  const HOT_PRONOUN = /^((sen|ben)(i|im|in|de|den|le|ce|siz|ken|leyken|imle|inle)?|sana|bana)$/;
  const normWord = (w) => String(w).toLocaleLowerCase('tr').replace(/[^\p{L}]/gu, '');
  const isHotWord = (w) => { const n = normWord(w); return HOT_WORD.test(n) || HOT_PRONOUN.test(n); };
  // Şarkıya özel renkli kelime/ifadeler (config'teki colorWords, ör. "runnin' it")
  let hotPhrases = [];
  const setHotPhrases = (list) => {
    hotPhrases = (Array.isArray(list) ? list : [])
      .map((p) => String(p).split(/\s+/).map(normWord).filter(Boolean))
      .filter((p) => p.length)
      .sort((a, b) => b.length - a.length); // uzun ifade önce
  };
  /** Bir satırdaki kelimelerin hangileri renkli: [true, false, ...] */
  function hotFlags(texts) {
    const norm = texts.map(normWord);
    const flags = texts.map(isHotWord);
    for (let i = 0; i < norm.length; i++) {
      for (const p of hotPhrases) {
        if (p.every((w, k) => norm[i + k] === w)) { p.forEach((_, k) => { flags[i + k] = true; }); break; }
      }
    }
    return flags;
  }
  // Soldan sağa gradyan: her şarkının config'teki wordColors'u (kapağın teması)
  let HOT_A = [122, 92, 255], HOT_B = [70, 120, 255];
  const hotAt = (k, a = 1) => {
    const c = HOT_A.map((v, i) => Math.round(v + (HOT_B[i] - v) * clamp(k, 0, 1)));
    return `rgba(${c.join(',')},${a})`;
  };
  let HOT_STEPS = []; // tam ekran noktaları için 8 basamak
  const hexRgb = (h) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim());
    return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
  };
  /** Şarkı değişince renkli kelimelerin gradyanını o şarkının renklerine ayarlar */
  function setHotColors(colors) {
    const [a, b] = Array.isArray(colors) ? colors : [];
    const A = hexRgb(a), B = hexRgb(b) || A;
    if (A) { HOT_A = A; HOT_B = B; }
    HOT_STEPS = Array.from({ length: 8 }, (_, i) => hotAt(i / 7));
    const r = document.documentElement.style;
    r.setProperty('--hot-grad', `linear-gradient(90deg, ${hotAt(0)}, ${hotAt(1)})`);
    r.setProperty('--hot-glow', hotAt(0.5, 0.45));

    // Sitenin arka planı da bu şarkının tonuna bürünür: renkler sitenin koyu
    // zeminiyle karıştırılır (yazılar okunur kalsın diye çok koyu)
    if (!A) return; // şarkının rengi yoksa varsayılan lacivert kalır
    const BG = [7, 7, 10];
    const mix = (c, k) => `rgb(${BG.map((v, i) => Math.round(v + (c[i] - v) * k)).join(' ')})`;
    document.body.style.setProperty('--tint-top', mix(HOT_A, 0.2));
    document.body.style.setProperty('--tint-bottom', mix(HOT_B, 0.14));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mix(HOT_A, 0.12);

    // Dev isim de şarkının tonuna bürünür: sözlerdeki renklerin beyaza yakın, açık hali
    const pale = (c) => c.map((v) => Math.round(v + (255 - v) * NAME_WHITE));
    NAME_TINT.a = pale(HOT_A); NAME_TINT.b = pale(HOT_B);
    r.setProperty('--name-a', `rgb(${NAME_TINT.a.join(' ')})`);
    r.setProperty('--name-b', `rgb(${NAME_TINT.b.join(' ')})`);
  }
  const NAME_WHITE = 0.55; // isim rengi ne kadar beyaza yakın (0 = sözlerle aynı, 1 = bembeyaz)
  const NAME_TINT = { a: [255, 255, 255], b: [255, 255, 255] };
  setHotColors();

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mqCoarse = window.matchMedia('(pointer: coarse)');
  let reduced = mqReduce.matches;
  /* Telefon/tablet: daha az yıldız, daha az parçacık, daha düşük çözünürlük */
  const isMobile = () => mqCoarse.matches || window.innerWidth < 640;

  const site = $('#site');

  /** mm:ss biçimi */
  function fmtTime(s) {
    if (!isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  }

  /** Ardışık çağrıları birleştirir (resize gibi olaylar için) */
  function debounce(fn, ms) {
    let id = 0;
    return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); };
  }

  /** localStorage bazı tarayıcılarda (gizli mod vb.) hata atabilir */
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* yok say */ } },
  };

  /**
   * Görseli yükler; dosya yoksa sessizce gizli kalır.
   * Başarılıysa sarmalayıcıya "has-img" sınıfı eklenir.
   */
  function loadImage(img, src, wrap) {
    img.hidden = true;
    if (!src) return Promise.resolve(false);
    return new Promise((resolve) => {
      img.onload = () => { img.hidden = false; wrap && wrap.classList.add('has-img'); resolve(true); };
      img.onerror = () => { img.hidden = true; wrap && wrap.classList.remove('has-img'); resolve(false); };
      img.src = src;
    });
  }

  /**
   * Ortak requestAnimationFrame döngüsü.
   * - Tüm animasyonlar tek döngüyü paylaşır.
   * - Görev yoksa ya da sekme gizliyse döngü tamamen durur.
   */
  const Ticker = (() => {
    const tasks = new Map();
    let raf = 0;
    let last = 0;

    function frame(now) {
      raf = 0;
      const dt = Math.min(now - last, 64); // sekmeye dönünce dev sıçrama olmasın
      last = now;
      tasks.forEach((fn) => fn(now, dt));
      if (tasks.size && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function wake() {
      if (!raf && tasks.size && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake();
    });

    return {
      add(name, fn) { tasks.set(name, fn); wake(); },
      remove(name) { tasks.delete(name); },
    };
  })();

  /* Ortak imleç durumu (yıldız parallax'ı + imleç ışığı) */
  const pointer = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 };

  /* Ortak ses analizi: çalar kurar, sıvı isim bas vuruşlarını buradan okur */
  const audioFx = { analyser: null, playing: false };

  /* ===================================================================
     Ritim: çalan şarkıyı 24 frekans bandına böler; bas, tiz, enerji ve
     "kick" (bas davul vuruşu) değerlerini her karede günceller. Yıldızlar,
     isim, kapak ve sözler bu değerlerle şarkıya göre güm güm atar.
     - kick: vuruş anında 1 olur, hızla söner. kicks: vuruş sayacı.
     - Şarkı durunca değerler yumuşakça sıfıra iner, sonra döngü durur.
     =================================================================== */
  const Beat = (() => {
    const v = { bass: 0, high: 0, energy: 0, kick: 0, kicks: 0, low: 0 };
    const N = 24;
    const bands = new Float32Array(N);
    let bins = null, edges = null, avg = 0, since = 1, running = false;
    let floor = 1, ceil = 0; // bas için uyarlanan alt/üst sınır

    /** 30 Hz – 16 kHz arası logaritmik bant sınırları (FFT kutusu olarak) */
    function makeEdges(an) {
      const hz = an.context.sampleRate / an.fftSize;
      edges = new Uint16Array(N + 1);
      for (let i = 0; i <= N; i++) {
        const f = 30 * Math.pow(16000 / 30, i / N);
        edges[i] = Math.min(an.frequencyBinCount - 1, Math.max(i ? edges[i - 1] + 1 : 0, Math.round(f / hz)));
      }
    }

    function read() {
      const an = audioFx.analyser;
      if (!an || !audioFx.playing || document.hidden) return false;
      if (!bins || bins.length !== an.frequencyBinCount) { bins = new Uint8Array(an.frequencyBinCount); makeEdges(an); }
      an.getByteFrequencyData(bins);
      let any = 0;
      for (let b = 0; b < N; b++) {
        let s = 0, n = 0;
        for (let i = edges[b]; i < Math.max(edges[b] + 1, edges[b + 1]); i++) { s += bins[i]; n++; }
        bands[b] = s / n / 255;
        any += bands[b];
      }
      return any > 0.001;
    }

    function step(dt) {
      let raw = 0; for (let i = 0; i < 4; i++) raw += bands[i]; raw /= 4;
      // Bası şarkının kendi aralığına göre ölçekle: sürekli gürleyen bas
      // tabana oturur, yalnız vuruşlar yukarı fırlar (her şarkıda aynı his)
      floor = raw < floor ? raw : floor + (raw - floor) * 0.15 * dt;
      ceil = raw > ceil ? raw : ceil + (raw - ceil) * 0.15 * dt;
      const a = clamp((raw - floor) / Math.max(0.08, ceil - floor), 0, 1);
      let h = 0; for (let i = 16; i < 24; i++) h += bands[i]; h /= 8;
      let e = 0; for (let i = 0; i < N; i++) e += bands[i]; e /= N;
      v.low = a;
      const s = 0.9 * Math.pow(a, 2.4);
      v.bass += (s - v.bass) * (s > v.bass ? 0.35 : 0.08);
      v.high += (0.7 * Math.pow(h, 1.8) - v.high) * 0.2;
      v.energy += (e - v.energy) * Math.min(1, 3 * dt);
      since += dt;
      // Vuruş: bas, yakın geçmiş ortalamasından belirgin yüksekse (en sık ~4.5/sn)
      const hit = a > 0.42 && a > 1.22 * avg + 0.05 && since > 0.22;
      avg += (a - avg) * Math.min(1, 4 * dt);
      v.kick *= Math.exp(-7 * dt);
      if (hit) { since = 0; v.kick = 1; v.kicks++; }
    }

    function rest(dt) {
      const k = Math.exp(-6 * dt);
      v.bass *= k; v.high *= k; v.energy *= k; v.low *= k; avg *= k;
      v.kick *= Math.exp(-7 * dt);
    }

    /* Sayfadaki öğeler ritimle atar: kapak basla büyür, isim vuruşta
       hafif zıplar, söz şeridi vuruşta bir an basılır. */
    let els = null;
    const last = {};
    function setT(key, el, val) {
      if (el && last[key] !== val) { last[key] = val; el.style.transform = val; }
    }
    function dom() {
      if (!els) els = { cover: $('#coverWrap'), name: $('.name-wrap'), lyric: $('#miniLyric') };
      const on = v.bass + v.kick > 0.002;
      setT('cover', els.cover, on ? `scale(${(1 + 0.08 * v.bass).toFixed(3)})` : '');
      setT('name', els.name, on ? `scale(${(1 + 0.03 * v.kick + 0.015 * v.bass).toFixed(4)})` : '');
      // "scale" özelliği: kaydırma geçişinin transform'u ile çakışmaz, üstüne eklenir
      const sy = on ? `1 ${(1 - 0.06 * v.kick).toFixed(3)}` : '';
      if (els.lyric && last.lyric !== sy) { last.lyric = sy; els.lyric.style.scale = sy; }
    }

    function frame(now, ms) {
      const dt = Math.min(0.1, ms / 1000) || 1 / 60;
      if (!reduced && read()) step(dt);
      else {
        rest(dt);
        if (!audioFx.playing && v.bass + v.high + v.energy + v.kick < 0.002) {
          v.bass = v.high = v.energy = v.kick = v.low = 0;
          dom();
          running = false;
          Ticker.remove('beat');
          return;
        }
      }
      dom();
    }

    function wake() {
      if (running || reduced) return;
      running = true;
      Ticker.add('beat', frame);
    }

    return { v, wake };
  })();

  /* ===================================================================
     2. Yıldızlı arka plan + imleç ışığı
     =================================================================== */
  const Stars = (() => {
    const cv = $('#stars');
    const ctx = cv.getContext('2d');
    const glow = $('#cursorGlow');
    let W = 0, H = 0;
    let stars = [];
    let shots = [];
    let nextShot = 0;
    let sx = 0, sy = 0;           // yumuşatılmış parallax
    let gx = pointer.x, gy = pointer.y; // yumuşatılmış ışık konumu
    let running = false;

    function resize() {
      W = innerWidth; H = innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.25 : 1.5);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Ekran alanına göre yıldız sayısı (mobilde üst sınır düşük)
      const n = Math.round(Math.min(isMobile() ? 110 : 260, (W * H) / 5200));
      const kept = stars.filter((s) => s.adopted); // isimden gelen yıldızlar kalır
      stars = Array.from({ length: n }, () => {
        const z = 0.15 + Math.pow(Math.random(), 1.8) * 0.85; // derinlik: çoğu uzak
        return {
          x: Math.random() * W,
          y: Math.random() * H,
          z,
          r: 0.3 + z * 1.15,
          tw: Math.random() * Math.PI * 2,
          sp: 0.5 + Math.random() * 1.5,
        };
      }).concat(kept);
      if (!running) draw(performance.now(), 0); // statik modda tek kare
    }

    function spawnShot(now) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const ang = 0.35 + Math.random() * 0.25;
      shots.push({
        x: W * (0.15 + Math.random() * 0.7),
        y: H * Math.random() * 0.35,
        vx: Math.cos(ang) * 0.85 * dir,
        vy: Math.sin(ang) * 0.85,
        born: now,
        life: 900 + Math.random() * 500,
      });
      nextShot = now + 2800 + Math.random() * 4500;
    }

    function draw(now, dt) {
      ctx.clearRect(0, 0, W, H);

      // Parallax: imlece göre yakın yıldızlar daha çok kayar
      sx += (pointer.nx - sx) * 0.04;
      sy += (pointer.ny - sy) * 0.04;

      // Ritim: bas yıldız alanını merkezden dışa "nefes aldırır", vuruş kısa bir itme verir
      const { bass, kick, high } = Beat.v;
      const beat = bass + kick + high > 0.002;
      const cx = W / 2, cy = H * 0.45;
      ctx.fillStyle = '#e9ecff';
      for (const s of stars) {
        if (running) {
          s.x += s.z * dt * 0.005 * (1 + 1.4 * bass); // çok yavaş yatay sürüklenme (basla hızlanır)
          if (s.x > W + 30) s.x = -30;
        }
        let x = s.x - sx * s.z * 24;
        let y = s.y - sy * s.z * 16;
        let r = s.r;
        let tw = running ? 0.7 + 0.3 * Math.sin(now * 0.0012 * s.sp + s.tw) : 0.85;
        if (beat) {
          const dx = x - cx, dy = y - cy;
          const len = Math.hypot(dx, dy) || 1;
          const push = bass * (8 + 26 * s.z) + kick * (6 + 22 * s.z);
          x += (dx / len) * push;
          y += (dy / len) * push;
          r *= 1 + bass * 0.22 * s.z + kick * 0.18 * s.z;
          tw *= 1 + bass * 0.35 + high * Math.sin(now * 0.023 + s.tw * 14) * 0.4;
        }
        ctx.globalAlpha = Math.min(1, (0.2 + 0.8 * s.z) * tw);
        if (r < 1) {
          ctx.fillRect(x - r, y - r, r * 2, r * 2);
        } else {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Kayan yıldızlar
      if (running) {
        if (now > nextShot) spawnShot(now);
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        shots = shots.filter((sh) => {
          const t = (now - sh.born) / sh.life;
          if (t >= 1) return false;
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          const len = 130;
          const tx = sh.x - sh.vx * len, ty = sh.y - sh.vy * len;
          const g = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
          const a = Math.sin(t * Math.PI); // doğar, parlar, söner
          g.addColorStop(0, `rgba(255,255,255,${0.9 * a})`);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = g;
          ctx.beginPath();
          ctx.moveTo(sh.x, sh.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          return true;
        });

        // İmleç ışığı yumuşak takip
        gx += (pointer.x - gx) * 0.16;
        gy += (pointer.y - gy) * 0.16;
        glow.style.transform = `translate3d(${gx.toFixed(1)}px, ${gy.toFixed(1)}px, 0)`;
      }
    }

    function start() {
      if (reduced) { running = false; draw(performance.now(), 0); return; }
      if (running) return;
      running = true;
      nextShot = performance.now() + 1500;
      Ticker.add('stars', draw);
    }
    function stop() {
      running = false;
      Ticker.remove('stars');
    }

    function init() {
      resize();
      addEventListener('resize', debounce(resize, 150));
      addEventListener('pointermove', (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.nx = (e.clientX / innerWidth) * 2 - 1;
        pointer.ny = (e.clientY / innerHeight) * 2 - 1;
        if (e.pointerType === 'mouse') {
          glow.classList.add('is-on');
          // Hareket azaltıldığında ışık gecikmesiz takip eder
          if (!running) glow.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
        }
      }, { passive: true });
      document.documentElement.addEventListener('mouseleave', () => glow.classList.remove('is-on'));
      // Döngü burada başlamaz: giriş ekranı bitince Intro başlatır (perde arkasında boşuna çalışmasın)
    }

    /**
     * Dışarıdan gelen noktaları kalıcı yıldız olarak ekler
     * (isim patlamasından saçılan noktalar arka planda yıldız olarak kalır).
     * Parallax kayması hesaba katılır ki devralma anında yerinden sıçramasın.
     */
    function adopt(points) {
      for (const pt of points) {
        const z = pt.z;
        stars.push({
          x: pt.x + sx * z * 24,
          y: pt.y + sy * z * 16,
          z,
          r: 0.3 + z * 1.15,
          tw: Math.random() * Math.PI * 2,
          sp: 0.5 + Math.random() * 1.5,
          adopted: true, // pencere boyutu değişince silinmesin
        });
      }
      if (!running) draw(performance.now(), 0);
    }

    return { init, start, stop, adopt };
  })();

  /* ===================================================================
     3. Üst bar: avatar, şehir, canlı saat, Discord durumu
     =================================================================== */
  /** Saat diliminden okunur şehir adı: "America/New_York" → "New York" */
  const CITY_TR = {
    Istanbul: 'İstanbul', Izmir: 'İzmir', London: 'Londra', Berlin: 'Berlin', Paris: 'Paris',
    Vienna: 'Viyana', Rome: 'Roma', Moscow: 'Moskova', Athens: 'Atina', Brussels: 'Brüksel',
    Copenhagen: 'Kopenhag', Warsaw: 'Varşova', Prague: 'Prag', Lisbon: 'Lizbon', Kiev: 'Kiev',
    Kyiv: 'Kiev', Bucharest: 'Bükreş', Nicosia: 'Lefkoşa', Baku: 'Bakü', Tbilisi: 'Tiflis',
    Tehran: 'Tahran', Dubai: 'Dubai', Riyadh: 'Riyad', Cairo: 'Kahire', Tokyo: 'Tokyo',
    Shanghai: 'Şanghay', Seoul: 'Seul', New_York: 'New York', Los_Angeles: 'Los Angeles',
  };
  function cityFromZone(tz) {
    if (!tz || !tz.includes('/')) return '';
    const last = tz.split('/').pop();
    return CITY_TR[last] || last.replace(/_/g, ' ');
  }

  function initTopbar() {
    // Ziyaretçinin kendi saat dilimi (tarayıcıdan; konum izni ya da harici servis gerekmez)
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
    const cityEl = $('#city');
    const city = cityFromZone(tz);
    let offset = '';
    try {
      const part = new Intl.DateTimeFormat('en-US', { timeZoneName: 'shortOffset' })
        .formatToParts(new Date()).find((p) => p.type === 'timeZoneName');
      offset = part ? part.value : ''; // ör. "GMT+3"
    } catch {}
    cityEl.textContent = [city, offset].filter(Boolean).join(' · ') || 'yerel saat';

    // Canlı saat (ziyaretçinin yerel saati) + gök kadranındaki güneş/ay
    const clock = $('#clock');
    const sky = $('#sky');
    const fmt = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const tick = () => {
      const d = new Date();
      clock.textContent = fmt.format(d);
      clock.dateTime = d.toISOString();
      // Yerel gün sayısı + günün kesri: gece yarısında geri sarmadan dönmeye devam eder
      const local = (d.getTime() - d.getTimezoneOffset() * 60000) / 86400000;
      sky.style.setProperty('--turn', local.toFixed(6));
      const h = d.getHours();
      sky.classList.toggle('is-day', h >= 6 && h < 19);
    };
    tick();
    setInterval(tick, 1000);

    initDiscord();
  }

  /** Discord profil kartı: Lanyard üzerinden avatar, aksesuar, özel durum
   *  ve o anki aktivite. WebSocket ile canlı güncellenir; discordId boşsa hiç çalışmaz. */
  function initDiscord() {
    const id = String(CFG.discordId || '').trim();
    if (!/^\d{15,21}$/.test(id)) return;

    const box = $('#discord');
    const el = {
      plate: $('#dcPlate'), avatar: $('#dcAvatar'), deco: $('#dcDeco'), status: $('#dcStatus'),
      name: $('#dcName'), tag: $('#dcTag'), tagBadge: $('#dcTagBadge'), tagText: $('#dcTagText'),
      user: $('#dcUser'), custom: $('#dcCustom'), emoji: $('#dcEmoji'), emojiChar: $('#dcEmojiChar'),
      customText: $('#dcCustomText'), act: $('#dcAct'), actImg: $('#dcActImg'), actSmall: $('#dcActSmall'),
      kind: $('#dcActKind'), actName: $('#dcActName'), details: $('#dcActDetails'), state: $('#dcActState'),
      bar: $('#dcBar'), barFill: $('#dcBarFill'), time: $('#dcActTime'),
    };
    const CDN = 'https://cdn.discordapp.com';
    const LABEL = { online: 'çevrimiçi', idle: 'boşta', dnd: 'rahatsız etmeyin', offline: 'çevrimdışı' };
    const KIND = { 0: 'Oynuyor', 1: 'Yayında', 2: 'Dinliyor', 3: 'İzliyor', 5: 'Yarışıyor' };
    const safe = (s) => typeof s === 'string' && /^[\w-]+$/.test(s); // URL'ye girecek kimlikler

    /** Görseli yalnızca adres değiştiyse yeniler (titremesin); hata olursa gizler */
    function setImg(img, url) {
      if (!url) { img.hidden = true; img.removeAttribute('src'); delete img.dataset.src; return; }
      if (img.dataset.src === url) return;
      img.dataset.src = url;
      img.hidden = false;
      img.onerror = () => { img.hidden = true; };
      img.src = url;
    }

    /** Aktivite görsel anahtarını adrese çevirir (Spotify, harici, uygulama) */
    function assetUrl(appId, key) {
      if (!key) return '';
      if (key.startsWith('spotify:')) return 'https://i.scdn.co/image/' + key.slice(8);
      if (key.startsWith('mp:')) return 'https://media.discordapp.net/' + key.slice(3);
      if (safe(key) && safe(appId)) return `${CDN}/app-assets/${appId}/${key}.png?size=160`;
      return '';
    }

    const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
    const clock = (ms) => {
      const s = Math.max(0, Math.floor(ms / 1000));
      const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
      return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
    };

    // Kendi görselini göndermeyen oyunlar (ör. VALORANT) için uygulamanın simgesi
    const appIcons = new Map(); // uygulama id → simge adresi ('' = yok)
    function loadAppIcon(appId) {
      if (!safe(appId) || appIcons.has(appId)) return;
      appIcons.set(appId, '');
      fetch(`https://discord.com/api/v10/applications/${appId}/rpc`)
        .then((r) => r.json())
        .then((app) => {
          if (!safe(app.icon)) return;
          const url = `${CDN}/app-icons/${appId}/${app.icon}.png?size=160`;
          appIcons.set(appId, url);
          if (act && act.application_id === appId && el.actImg.hidden) setImg(el.actImg, url);
        })
        .catch(() => {});
    }

    let act = null;   // gösterilen aktivite (süre sayacı için)
    let timer = 0;

    /** Süre: Spotify'da ilerleme çubuğu, diğerlerinde "geçen süre" */
    function tickTime() {
      const ts = act && act.timestamps;
      if (!ts || !ts.start) { el.time.textContent = ''; el.bar.hidden = true; return; }
      const now = Date.now();
      if (ts.end) {
        const total = ts.end - ts.start;
        const done = clamp(now - ts.start, 0, total);
        el.bar.hidden = false;
        el.barFill.style.width = (total ? (done / total) * 100 : 0) + '%';
        el.time.textContent = `${clock(done)} / ${clock(total)}`;
      } else {
        el.bar.hidden = true;
        el.time.textContent = `${clock(now - ts.start)} geçti`;
      }
    }

    function render(d) {
      const u = d.discord_user || {};
      const st = d.discord_status || 'offline';

      // Avatar (hareketliyse gif) + aksesuar (avatar dekorasyonu)
      let ava;
      if (safe(u.avatar)) ava = `${CDN}/avatars/${id}/${u.avatar}.${u.avatar.startsWith('a_') ? 'gif' : 'webp'}?size=128`;
      else ava = `${CDN}/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`;
      setImg(el.avatar, ava);
      const deco = u.avatar_decoration_data && u.avatar_decoration_data.asset;
      setImg(el.deco, safe(deco) ? `${CDN}/avatar-decoration-presets/${deco}.png?size=160&passthrough=${!reduced}` : '');

      // İsim plakası (varsa kartın arkasında)
      const plate = u.collectibles && u.collectibles.nameplate && u.collectibles.nameplate.asset;
      setImg(el.plate, typeof plate === 'string' && /^[\w/-]+\/$/.test(plate) ? `${CDN}/assets/collectibles/${plate}static.png` : '');

      // İsim, renkli isim stili, kullanıcı adı, sunucu etiketi
      el.name.textContent = u.global_name || u.display_name || u.username || '';
      const cols = (u.display_name_styles && u.display_name_styles.colors) || [];
      if (cols.length > 1) {
        const list = cols.map(hex);
        el.name.style.setProperty('--name-grad', `linear-gradient(90deg, ${list.join(', ')}, ${list[0]})`);
        el.name.classList.add('is-styled');
      } else {
        el.name.classList.remove('is-styled');
        el.name.style.color = cols.length ? hex(cols[0]) : '';
      }
      el.user.textContent = u.username ? '@' + u.username : '';
      const g = u.primary_guild;
      if (g && g.identity_enabled && g.tag) {
        el.tagText.textContent = g.tag;
        setImg(el.tagBadge, safe(g.badge) && safe(g.identity_guild_id) ? `${CDN}/clan-badges/${g.identity_guild_id}/${g.badge}.png?size=24` : '');
        el.tag.hidden = false;
      } else el.tag.hidden = true;

      el.status.dataset.status = st;
      el.status.title = LABEL[st] || st;
      box.setAttribute('aria-label', `Discord profili: ${el.name.textContent}, ${LABEL[st] || st}`);

      // Özel durum ("Durum ayarla" yazısı + emoji)
      const acts = d.activities || [];
      const custom = acts.find((a) => a.type === 4);
      const em = custom && custom.emoji;
      if (custom && (custom.state || em)) {
        el.customText.textContent = custom.state || '';
        if (em && safe(em.id)) { setImg(el.emoji, `${CDN}/emojis/${em.id}.${em.animated ? 'gif' : 'webp'}?size=32`); el.emojiChar.textContent = ''; }
        else { setImg(el.emoji, ''); el.emojiChar.textContent = em ? em.name : ''; }
        el.custom.hidden = false;
      } else el.custom.hidden = true;

      // O anki aktivite: Spotify öncelikli, yoksa ilk oyun/izleme/yayın
      const sp = d.listening_to_spotify && d.spotify;
      const a = acts.find((x) => x.type === 2 && x.name === 'Spotify') || acts.find((x) => x.type !== 4);
      act = a || null;
      if (a) {
        const as = a.assets || {};
        if (sp && a.name === 'Spotify') {
          el.kind.textContent = "Spotify'da dinliyor";
          el.actName.textContent = sp.song || a.details || '';
          el.details.textContent = sp.artist ? sp.artist.replace(/;/g, ',') : '';
          el.state.textContent = sp.album || '';
          setImg(el.actImg, sp.album_art_url || assetUrl(a.application_id, as.large_image));
        } else {
          el.kind.textContent = KIND[a.type] || 'Aktivite';
          el.actName.textContent = a.name || '';
          el.details.textContent = a.details || '';
          el.state.textContent = a.state || '';
          const big = assetUrl(a.application_id, as.large_image);
          setImg(el.actImg, big || appIcons.get(a.application_id) || '');
          if (!big) loadAppIcon(a.application_id);
        }
        setImg(el.actSmall, assetUrl(a.application_id, as.small_image));
        el.actImg.alt = as.large_text || '';
        el.act.hidden = false;
      } else el.act.hidden = true;

      tickTime();
      clearInterval(timer);
      if (act && act.timestamps && act.timestamps.start) timer = setInterval(() => { if (!document.hidden) tickTime(); }, 1000);
      box.hidden = false;
    }

    // İlk görünüm için hızlı bir istek, sonra WebSocket ile canlı takip
    fetch(`https://api.lanyard.rest/v1/users/${id}`)
      .then((r) => r.json())
      .then((j) => { if (j.success) render(j.data); })
      .catch(() => {}); // API'ye ulaşılamazsa kart gizli kalır

    if (!('WebSocket' in window)) return;
    let ws, hb, retry = 0;
    function connect() {
      ws = new WebSocket('wss://api.lanyard.rest/socket');
      ws.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (m.op === 1) {
          // Merhaba: kalp atışı aralığını al, kullanıcıya abone ol
          clearInterval(hb);
          hb = setInterval(() => { if (ws.readyState === 1) ws.send('{"op":3}'); }, m.d.heartbeat_interval);
          ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: id } }));
        } else if (m.op === 0 && (m.t === 'INIT_STATE' || m.t === 'PRESENCE_UPDATE')) {
          retry = 0;
          if (m.d && m.d.discord_user) render(m.d);
        }
      };
      // Bağlantı koparsa giderek artan aralıklarla yeniden dene
      ws.onclose = () => { clearInterval(hb); setTimeout(connect, Math.min(30000, 2000 * 2 ** retry++)); };
    }
    connect();
  }

  /* ===================================================================
     4. Hero: isim, bio daktilosu, link çubuğu
     =================================================================== */
  function initHero() {
    const title = CFG.pageTitle || CFG.name || 'bio';
    document.title = title;
    if (CFG.favicon) $('#favicon').href = CFG.favicon;
    // Sitedeyken isim sekmede harf harf yazılıp silinir;
    // başka sekmeye geçince "come back", geri dönünce animasyon baştan
    const chars = Array.from(title);
    let n = 0, dir = 1, timer = 0;
    const tick = () => {
      if (document.hidden) return;
      n += dir;
      let delay = dir > 0 ? 220 : 110;
      if (n >= chars.length) { n = chars.length; dir = -1; delay = 2500; }
      else if (n <= 0) { n = 0; dir = 1; delay = 500; }
      // Boş başlıkta tarayıcı adresi gösterir, o yüzden en az bir karakter
      document.title = n ? chars.slice(0, n).join('') : '​';
      timer = setTimeout(tick, delay);
    };
    const startTitle = () => {
      clearTimeout(timer);
      document.title = title;
      if (reduced || chars.length < 2) return;
      n = chars.length; dir = -1;
      timer = setTimeout(tick, 2500);
    };
    startTitle();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        clearTimeout(timer);
        document.title = CFG.awayTitle || title;
      } else startTitle();
    });
    $('#name').textContent = CFG.name || '';
  }

  /** Bio satırlarını sırayla yazar ve siler */
  const Bio = (() => {
    const lines = (CFG.bio || []).filter(Boolean).map((l) => Array.from(String(l)));
    const el = $('#bioText');
    let started = false;

    function init() {
      // Ekran okuyucu tüm metni tek seferde okur, daktilo efektini değil
      $('#bioFull').textContent = (CFG.bio || []).filter(Boolean).join(' · ');
      if (!lines.length) $('#bio').hidden = true;
    }

    function start() {
      if (started || !lines.length) return;
      started = true;
      if (reduced) { el.textContent = lines[0].join(''); return; } // hareket yok: ilk satır sabit

      let li = 0, ci = 0, deleting = false;
      const step = () => {
        // Gizli sekmede bekle, geri dönünce kaldığı yerden devam et
        if (document.hidden) { document.addEventListener('visibilitychange', step, { once: true }); return; }
        const line = lines[li];
        let delay;
        if (!deleting) {
          ci++;
          delay = 40 + Math.random() * 50;
          if (ci >= line.length) {
            ci = line.length;
            if (lines.length === 1) { el.textContent = line.join(''); return; } // tek satır: yaz ve dur
            deleting = true;
            delay = 2400;
          }
        } else {
          ci--;
          delay = 22;
          if (ci <= 0) { ci = 0; deleting = false; li = (li + 1) % lines.length; delay = 420; }
        }
        el.textContent = line.slice(0, ci).join('');
        setTimeout(step, delay);
      };
      setTimeout(step, 500);
    }
    return { init, start };
  })();

  /* Basit çizgi ikonlar (24×24, stroke = currentColor) */
  const ICONS = {
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7.5 8 5.5 8-5.5"/>',
    instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
    github: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
    discord: '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><circle cx="9" cy="11" r=".6" fill="currentColor"/><circle cx="15" cy="11" r=".6" fill="currentColor"/>',
    spotify: '<circle cx="12" cy="12" r="9"/><path d="M7.5 9.6c3-1 6.4-.7 9 .8M8 12.7c2.5-.7 5.1-.4 7.3.8M8.6 15.5c1.9-.5 3.9-.3 5.5.6"/>',
    youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10.5 9.5 4 2.5-4 2.5z" fill="currentColor"/>',
    x: '<path d="M4 4h4.5L20 20h-4.5zM20 4l-6.6 7.2M4 20l6.6-7.2"/>',
    tiktok: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    steam: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="15.5" cy="11.5" r=".6" fill="currentColor"/><circle cx="17.5" cy="13.5" r=".6" fill="currentColor"/>',
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
  };
  const svgIcon = (name) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.link}</svg>`;

  /* Dolu marka logoları (link çubuğu); olmayanlar çizgi ikona düşer */
  const BRANDS = {
    discord: 'M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.319 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.042-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z',
    spotify: 'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z',
    steam: 'M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658a3.387 3.387 0 0 1 1.912-.59c.063 0 .125.004.188.006l2.861-4.142V8.91a4.528 4.528 0 0 1 4.524-4.524c2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25a2.551 2.551 0 0 0 3.337-3.324 2.547 2.547 0 0 0-3.255-1.413l1.523.63a1.878 1.878 0 0 1-1.446 3.467zm11.415-9.303a3.019 3.019 0 0 0-3.015-3.015 3.015 3.015 0 1 0 3.015 3.015zm-5.273-.005a2.264 2.264 0 1 1 4.531 0 2.267 2.267 0 0 1-4.531 0z',
  };
  const brandIcon = (name) => BRANDS[name]
    ? `<svg class="dock-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${BRANDS[name]}"/></svg>`
    : svgIcon(name).replace('<svg', '<svg class="dock-ico dock-ico--line"');
  const COPY_ICON = '<svg class="dock-trail" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>';

  /** Kısa bildirim balonu */
  const toast = (() => {
    const el = $('#toast');
    let id = 0;
    return (msg) => {
      el.textContent = msg;
      el.classList.add('is-on');
      clearTimeout(id);
      id = setTimeout(() => el.classList.remove('is-on'), 1800);
    };
  })();

  /** Panoya kopyala (eski tarayıcılar için yedek yöntemli) */
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.append(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { /* yok say */ }
      ta.remove();
      return ok;
    }
  }

  function initLinks() {
    const nav = $('#links');
    // Üzerine gelinen öğenin arkasında kayan yumuşak vurgu
    const glow = document.createElement('span');
    glow.className = 'dock-glow';
    glow.setAttribute('aria-hidden', 'true');
    nav.append(glow);
    const moveGlow = (el) => {
      nav.style.setProperty('--gx', `${el.offsetLeft}px`);
      nav.style.setProperty('--gw', `${el.offsetWidth}px`);
      nav.style.setProperty('--gy', `${el.offsetTop}px`);
      nav.style.setProperty('--gh', `${el.offsetHeight}px`);
    };
    nav.addEventListener('pointerover', (e) => {
      const el = e.target.closest('.dock-item');
      if (!el) return;
      if (!nav.hasAttribute('data-glow')) {
        nav.classList.add('no-glow-anim'); // ilk girişte kaymadan, yerinde belirsin
        moveGlow(el);
        void glow.offsetWidth;
        nav.classList.remove('no-glow-anim');
        nav.setAttribute('data-glow', '');
      } else moveGlow(el);
    });
    nav.addEventListener('pointerleave', () => nav.removeAttribute('data-glow'));

    for (const l of CFG.links || []) {
      if (!l || (!l.url && !l.copy)) continue;
      const label = l.label || 'Bağlantı';
      const isCopy = !l.url;
      const el = document.createElement(isCopy ? 'button' : 'a');
      el.className = 'dock-item';
      const text = document.createElement('span');
      text.className = 'dock-label';
      text.textContent = l.text || label.toLowerCase();
      el.innerHTML = brandIcon(l.icon);
      el.append(text);

      if (isCopy) {
        el.type = 'button';
        el.insertAdjacentHTML('beforeend', COPY_ICON);
        el.setAttribute('aria-label', `${label}: ${l.copy} (panoya kopyala)`);
        el.addEventListener('click', async () => {
          const ok = await copyText(String(l.copy));
          toast(ok ? `${label} kopyalandı` : 'Kopyalanamadı');
        });
      } else {
        el.href = l.url;
        const external = /^https?:/i.test(l.url);
        if (external) {
          el.target = '_blank';
          el.rel = 'noopener noreferrer';
        }
        el.setAttribute('aria-label', external ? `${label} (yeni sekmede açılır)` : label);
      }
      nav.append(el);
    }
  }

  /* ===================================================================
     5. LRC ayrıştırıcı
        Satır:   [01:02.50]metin
        Kelime:  [01:02.50]<01:02.50>bir <01:03.10>iki   (gelişmiş LRC)
        Ofset:   [offset:+250]  → pozitif değer sözleri erken gösterir
     =================================================================== */
  function parseLRC(src) {
    const STAMP = /^\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/;
    const WORD = /<(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)>([^<]*)/g;
    const toSec = (m, s) => parseInt(m, 10) * 60 + parseFloat(s.replace(':', '.'));
    let offset = 0;
    const out = [];

    for (const raw of String(src || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;

      const meta = line.match(/^\[(ti|ar|al|by|length|offset):(.*)\]$/i);
      if (meta) {
        if (meta[1].toLowerCase() === 'offset') offset = (parseInt(meta[2], 10) || 0) / 1000;
        continue;
      }

      // Bir satırda birden fazla zaman damgası olabilir: [00:10.00][00:40.00]nakarat
      const stamps = [];
      let rest = line, m;
      while ((m = STAMP.exec(rest))) {
        stamps.push(toSec(m[1], m[2]));
        rest = rest.slice(m[0].length);
      }
      if (!stamps.length) continue;

      // Kelime zamanları varsa ilk damgaya göre göreli tut
      let tagged = null;
      if (/<\d{1,3}:\d/.test(rest)) {
        tagged = [];
        let wm;
        WORD.lastIndex = 0;
        while ((wm = WORD.exec(rest))) {
          const t = toSec(wm[1], wm[2]) - stamps[0];
          for (const w of wm[3].split(/\s+/).filter(Boolean)) tagged.push({ rel: t, text: w });
        }
        rest = tagged.map((w) => w.text).join(' ');
      }

      const text = rest.replace(/<[^>]*>/g, '').trim();
      for (const t of stamps) {
        out.push({
          t: t - offset,
          text,
          words: tagged ? tagged.map((w) => ({ t: t - offset + w.rel, text: w.text })) : null,
        });
      }
    }

    out.sort((a, b) => a.t - b.t);

    // Satır sonları ve etiketsiz satırlar için kelime zamanları
    out.forEach((ln, i) => {
      const next = out[i + 1];
      const plain = ln.text.split(/\s+/).filter(Boolean);
      ln.end = next ? next.t : ln.t + Math.max(4, plain.length * 0.6 + 2.5);
      if (!ln.words) {
        // Satır süresinin bir kısmına, kelime uzunluğuna göre orantılı dağıt
        const span = Math.min((ln.end - ln.t) * 0.85, plain.length * 0.42 + 0.8);
        const weights = plain.map((w) => w.length + 2);
        const total = weights.reduce((a, b) => a + b, 0) || 1;
        let acc = 0;
        ln.words = plain.map((w, k) => {
          const t = ln.t + (acc / total) * span;
          acc += weights[k];
          return { t, text: w };
        });
      }
      // Her kelimenin süresi: harfler bu süre içinde soldan sağa tek tek yanar
      ln.words.forEach((w, k) => {
        const nextT = k + 1 < ln.words.length ? ln.words[k + 1].t : ln.end;
        w.d = clamp(nextT - w.t, 0.12, 0.9);
      });
    });
    return out;
  }

  /* ===================================================================
     6. Müzik çalar (çok şarkılı)
        - config.music.tracks listesindeki şarkılar arasında ⏮ ⏭ ile geçilir.
        - Şarkı bitince sıradakine geçer (loop: true ise listeyi başa sarar).
        - Her şarkının sözleri ayrı .lrc dosyasından (lyricsFile) ya da
          config içinden (lyrics) okunur.
     =================================================================== */
  const Player = (() => {
    const audio = $('#audio');
    const player = $('#player');
    const playBtns = [$('#playBtn'), $('#fsPlay'), $('#npPlay')];
    const prevBtns = [$('#prevBtn'), $('#fsPrev'), $('#npPrev')];
    const nextBtns = [$('#nextBtn'), $('#fsNext'), $('#npNext')];
    const wave = $('#wave');
    const wc = $('#waveCanvas');
    const wctx = wc.getContext('2d');
    const timeEl = $('#time');
    const mini = $('#miniLyric');
    const vol = $('#volume');
    const muteBtn = $('#muteBtn');
    const volWrap = $('.volume');

    // Eski tek şarkılık config de çalışsın: tracks yoksa music'in kendisi tek şarkıdır
    const TRACKS = (Array.isArray(MUSIC.tracks) && MUSIC.tracks.length ? MUSIC.tracks : [MUSIC])
      .filter((t) => t && (t.src || t.title));
    if (!TRACKS.length) TRACKS.push({});
    const LOOP = MUSIC.loop !== false;

    let cur = 0;
    let T = TRACKS[0];       // şu anki şarkı
    let lines = [];          // ayrıştırılmış sözler
    let firstLyricT = Infinity;
    let metaText = '';

    let missing = false;
    let dur = 0;
    let peaks = null;
    const peaksCache = new Map();
    let bars = [];
    let ww = 0, wh = 0;
    let hoverX = -1;
    let dragging = false;
    let entered = false;     // giriş ekranı bitti mi
    let previewing = false;  // girişte kara delikle birlikte çalan ön dinleme
    let userMuted = false;
    let userVol = 0.6;       // kullanıcının seçtiği ses düzeyi
    let lineIdx = -2, wordIdx = -2;
    const reel = { cur: null, next: null }; // söz şeridindeki şu anki ve sıradaki satır
    let lastTimeText = '';

    /* ---- Ses yumuşatma (fade) ----
       iPhone'da audio.volume değiştirilemez; bu yüzden ses Web Audio
       kazanç düğümünden geçirilir. (Sadece http/https'te: file:// ile
       açılırsa tarayıcı sesi keser, o durumda audio.volume kullanılır.) */
    let actx = null, gainNode = null;

    // iPhone: Web Audio varsayılan olarak "ortam sesi" sayılır ve telefon
    // sessiz moddayken (yan tuş) hiç ses çıkmaz. "playback" deyince müzik
    // uygulaması gibi davranır, sessiz modda da çalar (Safari 16.4+).
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* yok say */ }

    // Telefonlar sesi ancak parmak kalkınca (touchend / pointerup / click)
    // "kullanıcı izni" sayar; dokunmatikte basış anı (pointerdown) sayılmaz.
    // Girişte parmak hâlâ ekrandayken şarkı başlatılırsa tarayıcı reddeder.
    // Bu yüzden: ses motoru çalışana ve bekleyen şarkı başlayana kadar her
    // dokunuşta tekrar dene, sonra dinlemeyi bırak.
    const UNLOCK_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'];
    let pendingPlay = false; // giriş bitti ama tarayıcı çalmaya izin vermedi
    function unlockAudio() {
      if (actx && actx.state !== 'running') actx.resume().catch(() => {});
      if (pendingPlay && audio.paused && !missing) {
        pendingPlay = false;
        play();
      }
      if ((!actx || actx.state === 'running') && !pendingPlay) {
        UNLOCK_EVENTS.forEach((ev) => removeEventListener(ev, unlockAudio, true));
      }
    }
    UNLOCK_EVENTS.forEach((ev) => addEventListener(ev, unlockAudio, { capture: true, passive: true }));

    function ensureGain() {
      if (actx || !/^https?:/.test(location.protocol)) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        actx = new AC();
        gainNode = actx.createGain();
        const an = actx.createAnalyser();
        an.fftSize = 2048;
        an.smoothingTimeConstant = 0.35;
        an.minDecibels = -85; // varsayılan aralıkta (-100…-30) bas hep tavana vurur
        an.maxDecibels = -12;
        const src = actx.createMediaElementSource(audio);
        src.connect(gainNode).connect(actx.destination);
        src.connect(an); // yalnız okuma: sesi değiştirmez, ses kısıkken de ritmi görür
        audioFx.analyser = an;
      } catch { actx = null; gainNode = null; }
    }
    function setFade(v) {
      v = clamp(v, 0, 1);
      if (gainNode) gainNode.gain.value = v;
      else audio.volume = userVol * v;
    }

    /* ---- Görsel durum ---- */
    function setPlayingUI(on) {
      audioFx.playing = on;
      if (on) Beat.wake();
      player.classList.toggle('is-playing', on);
      $('#fs').classList.toggle('is-playing', on);
      NP.setPlaying(on);
      for (const b of playBtns) if (!b.disabled) b.setAttribute('aria-label', on ? 'Duraklat' : 'Oynat');
    }

    /** Şarkı dosyası yoksa: çalar sade kalır, ama diğer şarkıya geçilebilir */
    function setMissing() {
      missing = true;
      audio.pause();
      audio.removeAttribute('src');
      player.classList.add('is-missing');
      for (const b of playBtns) { b.disabled = true; b.setAttribute('aria-label', 'Müzik dosyası bulunamadı'); }
      wave.setAttribute('aria-disabled', 'true');
      wave.tabIndex = -1;
      timeEl.textContent = '–:–';
      if (!T.title) $('#trackTitle').textContent = 'müzik yok';
      setPlayingUI(false);
      Ticker.remove('player');
      drawWave();
      sync();
    }

    /* ---- Sözler ---- */
    function setLyrics(src) {
      lines = parseLRC(src);
      firstLyricT = (lines.find((l) => l.text) || { t: Infinity }).t;
      NP.setLines(lines);
      lineIdx = wordIdx = -2; // bir sonraki sync tam yeniden çizsin
      // Eski şarkının söz şeridini söndür
      retire(reel.cur); retire(reel.next);
      reel.cur = reel.next = null;
    }

    function loadLyrics(index) {
      const track = TRACKS[index];
      setLyrics(track.lyrics || '');
      if (!track.lyricsFile) return;
      fetch(track.lyricsFile)
        .then((r) => (r.ok ? r.text() : ''))
        .then((text) => {
          if (cur !== index || !text) return; // bu arada şarkı değiştiyse yok say
          setLyrics(text);
          sync();
        })
        .catch(() => { /* .lrc yoksa sözsüz devam */ });
    }

    /* ---- Waveform ---- */

    // Gerçek dalga formu yoksa başlıktan türeyen sabit, doğal görünümlü çubuklar
    function fakePeaks() {
      let seed = 0;
      for (const ch of String(T.title || 'bio')) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
      const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
      return Array.from({ length: 180 }, (_, i) =>
        clamp(0.3 + 0.45 * Math.abs(Math.sin(i * 0.21) * Math.cos(i * 0.057)) + rnd() * 0.3, 0.12, 1));
    }

    // Ses dosyasını çözüp gerçek tepe değerlerini çıkarır (15 MB üstü dosyalarda atlanır)
    async function loadPeaks(index) {
      const track = TRACKS[index];
      if (!track.src || peaksCache.has(index)) return;
      peaksCache.set(index, null); // aynı şarkıyı iki kez çözme
      try {
        const res = await fetch(track.src);
        if (!res.ok) return;
        const len = +res.headers.get('content-length') || 0;
        if (len > 15e6) return;
        const buf = await res.arrayBuffer();
        const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!Ctx) return;
        const ac = new Ctx(1, 2, 44100);
        const ab = await new Promise((ok, no) => {
          const p = ac.decodeAudioData(buf, ok, no);
          if (p && p.catch) p.catch(no);
        });
        const ch = ab.getChannelData(0);
        const N = 240;
        const block = Math.floor(ch.length / N) || 1;
        const out = [];
        for (let i = 0; i < N; i++) {
          let sum = 0, cnt = 0;
          for (let j = i * block; j < (i + 1) * block && j < ch.length; j += 32) { sum += Math.abs(ch[j]); cnt++; }
          out.push(cnt ? sum / cnt : 0);
        }
        const max = Math.max(...out) || 1;
        const result = out.map((v) => clamp(Math.pow(v / max, 0.75), 0.1, 1));
        peaksCache.set(index, result);
        if (cur === index) { peaks = result; buildBars(); drawWave(); }
      } catch { /* çözülemezse sahte çubuklar kalır */ }
    }

    const BAR_W = 2.5, BAR_GAP = 2;

    function sizeWave() {
      const r = wave.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ww = r.width; wh = r.height;
      wc.width = Math.max(1, Math.round(ww * dpr));
      wc.height = Math.max(1, Math.round(wh * dpr));
      wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildBars();
      drawWave();
    }

    function buildBars() {
      const src = peaks || fakePeaks();
      const n = Math.max(8, Math.floor((ww + BAR_GAP) / (BAR_W + BAR_GAP)));
      bars = Array.from({ length: n }, (_, i) => src[Math.floor((i / n) * src.length)]);
    }

    function drawWave() {
      if (!ww) return;
      wctx.clearRect(0, 0, ww, wh);
      const prog = dur && !missing ? audio.currentTime / dur : 0;
      const hov = hoverX >= 0 ? hoverX / ww : -1;
      const step = BAR_W + BAR_GAP;
      const n = bars.length;
      const offsetX = (ww - (n * step - BAR_GAP)) / 2; // çubukları ortala

      // 3 grup: çalınmış (parlak), imleç önizlemesi (orta), kalan (soluk)
      const groups = [
        ['rgba(255,255,255,0.95)', (p) => p <= prog],
        ['rgba(255,255,255,0.45)', (p) => p > prog && p <= hov],
        ['rgba(255,255,255,0.2)', (p) => p > prog && p > hov],
      ];
      for (const [color, test] of groups) {
        wctx.fillStyle = color;
        wctx.beginPath();
        for (let i = 0; i < n; i++) {
          const p = (i + 0.5) / n;
          if (!test(p)) continue;
          const h = Math.max(3, bars[i] * wh * 0.86);
          const x = offsetX + i * step;
          const y = (wh - h) / 2;
          if (wctx.roundRect) wctx.roundRect(x, y, BAR_W, h, 1.25);
          else wctx.rect(x, y, BAR_W, h);
        }
        wctx.fill();
      }
    }

    /* ---- Zaman + söz senkronu ---- */
    function updateTime() {
      if (missing) return;
      const c = audio.currentTime;
      const text = `${fmtTime(c)} / ${fmtTime(dur)}`;
      if (text !== lastTimeText) {
        lastTimeText = text;
        timeEl.textContent = text;
        wave.setAttribute('aria-valuenow', String(Math.floor(c)));
        wave.setAttribute('aria-valuetext', text);
      }
      FS.setProgress(c, dur, lines); // tam ekrandaki ilerleme çubuğu
      NP.setTime(c, dur);
    }

    /** Şu anki satırı ve kelimeyi bulup mini satıra ve tam ekrana iletir */
    function sync() {
      const t = missing ? -1 : audio.currentTime;

      // Son başlamış satır
      let idx = -1;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].t <= t) idx = i; else break;
      }
      if (idx >= 0 && (t >= lines[idx].end || !lines[idx].text)) idx = -1;

      // Satır yoksa: ilk sözden önce/sözsüz şarkıda başlık, aralarda boşluk
      const kind = idx >= 0 ? 'line' : (t < firstLyricT ? 'meta' : 'gap');
      const key = idx >= 0 ? idx : kind === 'meta' ? -1 : -3;

      // Şu anki kelime ve o kelimede kaç harfin yandığı (soldan sağa, harf harf)
      let wi = -1, lit = 0;
      if (idx >= 0) {
        const ws = lines[idx].words;
        for (let i = 0; i < ws.length; i++) if (ws[i].t <= t) wi = i;
        if (wi >= 0) {
          const w = ws[wi];
          const len = Array.from(w.text).length;
          lit = Math.ceil(clamp((t - w.t) / w.d, 0, 1) * len);
        }
      }

      if (key !== lineIdx) {
        lineIdx = key;
        wordIdx = -2;
        renderReel(idx, kind, t);
        const text = idx >= 0 ? lines[idx].words.map((w) => w.text).join(' ')
          : kind === 'meta' ? (T.title || '♪') : '• • •';
        FS.setLine(text, kind);
        NP.setLine(idx, t);
      }
      const prog = wi * 1000 + lit; // ilerleme değişmediyse DOM'a dokunma
      if (prog !== wordIdx) {
        wordIdx = prog;
        // Zamanı gelen kelimeler yanar; harfleri CSS gecikmesiyle soldan sağa açılır
        if (reel.cur && reel.cur.key === idx) reel.cur.kws.forEach((kw, i) => kw.classList.toggle('on', i <= wi));
        FS.setWord(wi, lit);
        NP.setWord(wi);
      }
    }

    /* ---- Söz şeridi: şu anki satır + altında sıradaki satır ---- */

    /** Bir söz satırı öğesi kurar: her kelime ayrı, her harf ayrı (harf harf açılma için) */
    function makeLine(words, key, meta) {
      const el = document.createElement('p');
      el.className = 'kl' + (meta ? ' is-meta' : '');
      // Şarkı adı satırı (meta) renklenmez
      const flags = meta ? [] : hotFlags(words.map((w) => w.text));
      const kws = words.map((w, i) => {
        const chars = Array.from(w.text);
        const kw = document.createElement('span');
        kw.className = 'kw';
        const hot = !!flags[i];
        if (hot) kw.classList.add('is-hot');
        // Harfler arası gecikme: kelimenin süresi harflere bölünür (18–90 ms)
        kw.style.setProperty('--step', `${Math.round(clamp(((w.d || 0.3) * 1000) / chars.length, 18, 90))}ms`);
        const size = document.createElement('span');
        size.className = 'kw-size';
        size.textContent = w.text;
        const ink = document.createElement('span');
        ink.className = 'kw-ink';
        chars.forEach((ch, j) => {
          const c = document.createElement('span');
          c.className = 'kc';
          c.style.setProperty('--i', j);
          // Renkli kelime: harf yanınca gradyanın kendi noktasındaki renge döner (CSS)
          if (hot) c.style.setProperty('--hc', hotAt(chars.length > 1 ? j / (chars.length - 1) : 0));
          c.textContent = ch;
          ink.append(c);
        });
        kw.append(size, ink);
        if (i) el.append(' ');
        el.append(kw);
        if (meta) kw.classList.add('on');
        return kw;
      });
      mini.append(el);
      return { el, kws, key };
    }

    /** Öğeyi "eski satır" olarak yukarı kaydırıp söndürür, sonra kaldırır */
    function retire(line) {
      if (!line) return;
      line.el.dataset.role = 'prev';
      setTimeout(() => line.el.remove(), 480);
    }

    function renderReel(idx, kind, t) {
      // Sıradaki söz satırı (şu andan sonraki ilk dolu satır)
      let nextIdx = -1;
      for (let j = Math.max(0, idx + 1); j < lines.length; j++) {
        if (lines[j].text && lines[j].t > t) { nextIdx = j; break; }
      }

      const old = reel.cur;
      let cur = null;
      if (idx >= 0 && reel.next && reel.next.key === idx) {
        cur = reel.next; // bekleyen satır büyüyüp yerine geçer
      } else {
        if (reel.next) retire(reel.next);
        if (idx >= 0) cur = makeLine(lines[idx].words, idx, false);
        else if (kind === 'meta' && metaText) {
          cur = makeLine(metaText.split(/\s+/).filter(Boolean).map((text) => ({ text })), 'meta', true);
        }
        if (cur) void cur.el.offsetWidth; // ilk konumu uygula ki geçiş animasyonlu olsun
      }
      retire(old);
      if (cur) cur.el.dataset.role = 'current';
      reel.cur = cur;

      reel.next = nextIdx >= 0 ? makeLine(lines[nextIdx].words, nextIdx, false) : null;
      if (reel.next) reel.next.el.dataset.role = 'next';
    }

    function refresh() {
      updateTime();
      drawWave();
      sync();
    }

    /* ---- Şarkı yükleme / geçiş ---- */
    function loadTrack(index, autoplay) {
      const n = TRACKS.length;
      cur = ((index % n) + n) % n;
      T = TRACKS[cur];
      setHotColors(T.wordColors);
      setHotPhrases(T.colorWords);
      metaText = [T.title, T.artist].filter(Boolean).join(' — ');

      Ticker.remove('player');
      audio.pause();
      missing = !T.src;
      dur = 0;
      lastTimeText = '';
      peaks = peaksCache.get(cur) || null;

      // Arayüzü bu şarkıya göre sıfırla
      player.classList.remove('is-missing');
      for (const b of playBtns) b.disabled = false;
      wave.removeAttribute('aria-disabled');
      wave.tabIndex = 0;
      wave.setAttribute('aria-valuemax', '0');
      timeEl.textContent = '0:00 / 0:00';
      $('#trackTitle').textContent = T.title || '';
      $('#trackArtist').textContent = T.artist || '';
      $('#fsTitle').textContent = T.title || '';
      $('#fsArtist').textContent = T.artist || '';
      NP.setTrack(T);

      // Kapak: çalarda küçük, tam ekranda bulanık arka plan
      const fsBg = $('#fsBg');
      const fsCover = $('#fsCover');
      fsBg.style.backgroundImage = '';
      fsCover.hidden = true;
      const track = T;
      loadImage($('#cover'), track.cover, $('#coverWrap')).then((ok) => {
        // Yüklenene kadar şarkı değiştiyse eski kapağı koyma
        if (!ok || T !== track) return;
        fsBg.style.backgroundImage = `url(${JSON.stringify(track.cover)})`;
        fsCover.src = track.cover;
        fsCover.hidden = false;
      });

      loadLyrics(cur);
      buildBars();
      updateMediaSession();

      if (missing) { setMissing(); return; }
      audio.loop = TRACKS.length === 1 && LOOP; // tek şarkıysa kendini tekrarlar
      audio.src = T.src;
      setPlayingUI(false);
      sync();
      drawWave();
      if (autoplay) play();
      if (entered) setTimeout(() => loadPeaks(cur), 600);
    }

    function next(autoplay = !audio.paused) { loadTrack(cur + 1, autoplay); }
    function prev(autoplay = !audio.paused) {
      // Şarkının başından 3 sn geçtiyse önce başa sar (alışılmış davranış)
      if (!missing && audio.currentTime > 3) { audio.currentTime = 0; refresh(); return; }
      loadTrack(cur - 1, autoplay);
    }

    /* ---- Oynatma ---- */
    function play() {
      if (missing) return;
      const p = audio.play();
      if (p && p.catch) p.catch((err) => {
        // İzin yoksa ilk dokunuşta tekrar denenecek (bkz. unlockAudio).
        // Girişteki ön dinleme için değil, sadece site açıldıktan sonra.
        if (err && err.name === 'NotAllowedError' && entered) {
          pendingPlay = true;
          UNLOCK_EVENTS.forEach((ev) => addEventListener(ev, unlockAudio, { capture: true, passive: true }));
        }
      });
    }
    function toggle() {
      if (missing) return;
      if (audio.paused) play(); else audio.pause();
    }

    /* ---- Giriş ekranı ön dinlemesi ----
       Kara delik büyürken şarkının başı sessizden yükselerek çalar,
       bırakılınca alçalıp susar. Basış anı kullanıcı dokunuşu olduğu için
       mobilde de ses buradan başlatılabilir. */
    function previewStart() {
      if (entered) return;
      ensureGain();
      if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
      if (missing) return;
      if (!previewing) {
        previewing = true;
        setFade(0);
        audio.muted = userMuted;
        try { audio.currentTime = 0; } catch { /* meta veri henüz yok */ }
      }
      if (audio.paused) play();
    }
    /** 0–1 arası ön dinleme ses seviyesi (kara deliğin büyüklüğü) */
    function previewLevel(v, rate) {
      if (!previewing) return;
      setFade(v);
      // Ağır çekim: kara delik büyüdükçe zaman yavaşlar, ses kalınlaşır
      setSlow(rate || 0.62 - 0.17 * v);
    }
    /** Ağır çekim hızı (perdeyi de düşürür); 1 = normal */
    function setSlow(rate) {
      const slow = rate < 1;
      audio.preservesPitch = audio.mozPreservesPitch = audio.webkitPreservesPitch = !slow;
      audio.playbackRate = rate;
    }
    /** Ön dinlemeyi sustur ve başa sar */
    function previewStop() {
      if (!previewing) return;
      previewing = false;
      setFade(0);
      audio.pause();
      setSlow(1);
      try { audio.currentTime = 0; } catch { /* yok say */ }
    }

    /** Patlama sesi: Web Audio ile üretilir (ek dosya gerekmez).
     *  Kısa bir gürültü çatırtısı + derinden düşen bir bas "bum". */
    function boom() {
      if (!actx || userMuted) return;
      try {
        if (actx.state !== 'running') actx.resume().catch(() => {});
        const t = actx.currentTime;
        const out = actx.createGain();
        out.gain.value = 0.9 * userVol;
        out.connect(actx.destination);

        // Bas darbe: 140 Hz'den 35 Hz'e hızla düşer
        const osc = actx.createOscillator();
        const og = actx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, t);
        osc.frequency.exponentialRampToValueAtTime(35, t + 0.6);
        og.gain.setValueAtTime(0.0001, t);
        og.gain.exponentialRampToValueAtTime(1, t + 0.01);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        osc.connect(og).connect(out);
        osc.start(t);
        osc.stop(t + 1);

        // Çatırtı: beyaz gürültü, alçak geçiren süzgeçle kapanarak söner
        const len = Math.floor(actx.sampleRate * 0.8);
        const buf = actx.createBuffer(1, len, actx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
        const noise = actx.createBufferSource();
        noise.buffer = buf;
        const lp = actx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(6000, t);
        lp.frequency.exponentialRampToValueAtTime(200, t + 0.6);
        const ng = actx.createGain();
        ng.gain.setValueAtTime(0.7, t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
        noise.connect(lp).connect(ng).connect(out);
        noise.start(t);
      } catch { /* ses efekti olmasa da giriş çalışır */ }
    }

    /** Çalar arayüzünü "çalıyor" durumuna geçir; çalarken her karede
     *  zaman, dalga ve sözler güncellenir */
    function onPlaying() {
      setPlayingUI(true);
      Ticker.add('player', refresh);
    }

    /** Giriş tamamlandı (patlama anı): patlama sesiyle birlikte şarkı durmadan
     *  normal hıza ve tam sese geçer, config'teki startAt saniyesine atlar */
    function start() {
      entered = true;
      previewing = false;
      boom();
      setSlow(1);
      if (missing) return;
      if (actx && actx.state !== 'running') actx.resume().catch(() => {});
      audio.muted = userMuted;
      setFade(1);
      const at = Math.max(0, Number(T.startAt) || 0);
      const seek = () => { try { audio.currentTime = at; } catch { /* yok say */ } };
      if (audio.readyState >= 1) seek();
      else audio.addEventListener('loadedmetadata', seek, { once: true });
      // Şarkı girişten beri durmadan çalıyorsa 'play' olayı bir daha gelmez;
      // çalar ve sözler burada elle başlatılır
      if (!audio.paused) onPlaying();
      play();
      // Dalga formunu giriş animasyonu bittikten sonra çöz
      setTimeout(() => loadPeaks(cur), 1200);
    }

    /* ---- Ses düzeyi ---- */
    function setVolUI() {
      const m = userMuted || audio.volume === 0;
      volWrap.classList.toggle('is-muted', m);
      muteBtn.setAttribute('aria-label', m ? 'Sesi aç' : 'Sesi kapat');
      vol.style.setProperty('--v', `${(m ? 0 : audio.volume) * 100}%`);
      vol.value = m ? 0 : audio.volume;
    }

    function initVolume() {
      const saved = parseFloat(store.get('bio.volume'));
      userVol = clamp(isNaN(saved) ? (MUSIC.volume ?? 0.6) : saved, 0, 1);
      audio.volume = userVol;
      vol.addEventListener('input', () => {
        const v = parseFloat(vol.value);
        userVol = v;
        audio.volume = v;
        userMuted = v === 0;
        audio.muted = userMuted;
        store.set('bio.volume', String(v));
        setVolUI();
      });
      muteBtn.addEventListener('click', () => {
        userMuted = !userMuted;
        if (!userMuted && audio.volume === 0) { userVol = 0.5; audio.volume = 0.5; }
        audio.muted = userMuted;
        setVolUI();
      });
      setVolUI();
    }

    /* ---- Konum çubuğu (tıkla/sürükle/klavye) ---- */
    const canSeek = () => !missing && dur > 0 && isFinite(dur);

    function seekTo(sec) {
      if (!canSeek()) return;
      audio.currentTime = clamp(sec, 0, dur - 0.05);
      refresh();
    }
    function seekAtX(clientX) {
      const r = wave.getBoundingClientRect();
      seekTo(clamp((clientX - r.left) / r.width, 0, 1) * dur);
    }

    function initWave() {
      wave.addEventListener('pointerdown', (e) => {
        if (!canSeek() || e.button > 0) return;
        dragging = true;
        wave.setPointerCapture(e.pointerId);
        seekAtX(e.clientX);
      });
      wave.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') {
          hoverX = e.clientX - wave.getBoundingClientRect().left;
          if (!dragging) drawWave();
        }
        if (dragging) seekAtX(e.clientX);
      });
      const end = () => { dragging = false; };
      wave.addEventListener('pointerup', end);
      wave.addEventListener('pointercancel', end);
      wave.addEventListener('pointerleave', () => { hoverX = -1; drawWave(); });
      wave.addEventListener('keydown', (e) => {
        const map = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 15, PageDown: -15 };
        if (e.key in map) seekTo(audio.currentTime + map[e.key]);
        else if (e.key === 'Home') seekTo(0);
        else if (e.key === 'End') seekTo(dur);
        else return;
        e.preventDefault();
      });
      addEventListener('resize', debounce(sizeWave, 120));
      sizeWave();
    }

    /* ---- Kilit ekranı / medya tuşları ---- */
    function updateMediaSession() {
      if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: T.title || '',
          artist: T.artist || '',
          artwork: T.cover ? [{ src: new URL(T.cover, location.href).href }] : [],
        });
      } catch { /* desteklenmiyor */ }
    }
    function initMediaSession() {
      if (!('mediaSession' in navigator)) return;
      const set = (action, fn) => { try { navigator.mediaSession.setActionHandler(action, fn); } catch { /* yok */ } };
      set('play', play);
      set('pause', () => audio.pause());
      if (TRACKS.length > 1) {
        set('nexttrack', () => next(true));
        set('previoustrack', () => prev(true));
      }
    }

    /* ---- Kurulum ---- */
    function init() {
      for (const b of playBtns) b.addEventListener('click', toggle);
      // Birden fazla şarkı varsa ⏮ ⏭ görünür
      const multi = TRACKS.length > 1;
      for (const b of prevBtns) { b.hidden = !multi; b.addEventListener('click', () => prev()); }
      for (const b of nextBtns) { b.hidden = !multi; b.addEventListener('click', () => next()); }
      $('#fsBtn').addEventListener('click', () => FS.open());

      audio.addEventListener('play', () => {
        if (!entered) return; // girişteki ön dinleme çaları güncellemesin
        onPlaying();
      });
      audio.addEventListener('pause', () => {
        if (!entered) return;
        setPlayingUI(false);
        Ticker.remove('player');
        refresh();
      });
      audio.addEventListener('ended', () => {
        setPlayingUI(false);
        Ticker.remove('player');
        // Sıradaki şarkıya geç; listenin sonundaysa loop açıksa başa dön
        if (TRACKS.length > 1 && (cur < TRACKS.length - 1 || LOOP)) next(true);
      });
      audio.addEventListener('loadedmetadata', () => {
        dur = audio.duration;
        wave.setAttribute('aria-valuemax', String(Math.floor(dur)));
        refresh();
      });
      audio.addEventListener('durationchange', () => { dur = audio.duration; refresh(); });
      audio.addEventListener('seeked', refresh);
      // Sadece gerçekten bir dosya denenirken gelen hata "dosya yok" demektir
      audio.addEventListener('error', () => { if (audio.getAttribute('src')) setMissing(); });

      initVolume();
      initWave();
      initMediaSession();
      // Başlangıç şarkısı saate göre: her switchMinutes dakikada bir sıradakine geçer.
      // Date.now() her ülkede aynı anı verdiği için aynı aralıkta giren herkes aynı şarkıyı duyar.
      const slotMs = Math.max(1, Number(MUSIC.switchMinutes) || 10) * 60000;
      loadTrack(Math.floor(Date.now() / slotMs), false);
    }

    return {
      init, previewStart, previewLevel, previewStop, start, toggle, next, prev, refresh,
      seek: seekTo, isMissing: () => missing,
      seekFrac: (k) => seekTo(k * dur),
      seekBy: (s) => seekTo(audio.currentTime + s),
      lineStart: (i) => (lines[i] ? lines[i].t : Infinity),
    };
  })();

  /* ===================================================================
     6b. Şimdi çalıyor (aşağı kaydırınca, Spotify tarzı)
        - Kaydırma ilerledikçe (--np-p 0→1) alttaki çalar aşağı inip söner,
          küçük kapak büyük kapağa uçar, başlık / ilerleme / sözler sırayla belirir.
        - Sözlerin hepsi listelenir: geçenler soluk, şu anki parlak (kelime
          kelime yanar), sıradakiler koyu. Satıra tıklayınca oraya sarar.
        - Arka plan kapağın baskın rengini alır.
     =================================================================== */
  const NP = (() => {
    const sec = $('#np');
    const card = $('#npCard');
    const list = $('#npLyrics');
    const coverImg = $('#npCover');
    const fly = $('#npFly');
    const bar = $('#npBar');
    const fill = $('#npBarFill');
    const curEl = $('#npCur');
    const durEl = $('#npDur');
    const player = $('#player');
    const playerBar = $('.player-bar');
    const mini = $('#miniLyric');
    const miniCover = $('#coverWrap');
    const root = document.documentElement;

    let rows = [];          // { el, words: [span], idx }
    let focusRow = null;    // listede şu an öne çıkan satır (alttaki şeridin uçacağı yer)
    let byIdx = new Map();  // söz satırı indeksi → rows öğesi
    let nowIdx = -1, nowWord = -2;
    let p = -1;             // kaydırma ilerlemesi
    let userScrollAt = 0;   // kullanıcı sözleri elle kaydırdıysa otomatik takip bir süre durur
    let autoScrolling = false;
    let lastTime = '';
    let dragging = false;

    /* ---- Şarkı bilgisi + kapak rengi ---- */
    function setTrack(T) {
      $('#npTitle').textContent = T.title || '';
      $('#npArtist').textContent = T.artist || '';
      card.style.setProperty('--np-rgb', '40 42 60');
      coverImg.hidden = true;
      fly.removeAttribute('src');
      if (!T.cover) return;
      const track = T;
      loadImage(coverImg, T.cover, $('#npCoverWrap')).then((ok) => {
        if (!ok || coverImg.getAttribute('src') !== track.cover) return;
        fly.src = track.cover;
        tint(coverImg);
      });
    }

    /** Kapağın baskın (canlı) rengini bulur: küçük örnekte doygun pikseller ağır basar */
    function tint(img) {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 24;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, 24, 24);
        const d = x.getImageData(0, 0, 24, 24).data;
        let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) {
          const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          const sat = mx ? (mx - mn) / mx : 0;
          const k = 0.15 + sat * sat * 2 + (mx > 40 && mx < 235 ? 0.3 : 0);
          r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; w += k;
        }
        if (!w) return;
        // Koyu temaya uysun: parlaklığı sınırla
        let R = r / w, G = g / w, B = b / w;
        const L = Math.max(R, G, B);
        const s = L > 150 ? 150 / L : L < 70 ? 70 / Math.max(L, 1) : 1;
        R *= s; G *= s; B *= s;
        card.style.setProperty('--np-rgb', `${R | 0} ${G | 0} ${B | 0}`);
      } catch { /* renk okunamazsa varsayılan kalır */ }
    }

    /* ---- Sözler ---- */
    function setLines(lines) {
      list.textContent = '';
      rows = [];
      byIdx = new Map();
      nowIdx = -1; nowWord = -2;
      focusRow = null;
      lines.forEach((ln, idx) => {
        if (!ln.text) return;
        const el = document.createElement('p');
        el.className = 'np-line';
        const flags = hotFlags(ln.words.map((w) => w.text));
        const words = ln.words.map((w, i) => {
          const s = document.createElement('span');
          s.className = 'np-w' + (flags[i] ? ' is-hot' : '');
          s.textContent = w.text;
          if (i) el.append(' ');
          el.append(s);
          return s;
        });
        el.addEventListener('click', () => { Player.seek(ln.t + 0.01); userScrollAt = 0; });
        list.append(el);
        const row = { el, words, idx };
        rows.push(row);
        byIdx.set(idx, row);
      });
      focusRow = rows[0] || null;
      if (!rows.length) {
        const e = document.createElement('p');
        e.className = 'np-empty';
        e.textContent = 'bu şarkının sözleri yok ♪';
        list.append(e);
      }
      list.scrollTop = 0;
    }

    /** Şu anki satır: idx (yoksa -1). Arada/başta en son geçen satıra göre işaretler. */
    function setLine(idx, t) {
      if (idx === nowIdx) return;
      nowIdx = idx;
      nowWord = -2;
      let focus = null;
      for (const r of rows) {
        const now = r.idx === idx;
        r.el.classList.toggle('is-now', now);
        r.el.classList.toggle('is-past', !now && Player.lineStart(r.idx) <= t);
        if (!now) for (const w of r.words) w.classList.remove('on');
        if (now) focus = r;
        else if (idx < 0 && Player.lineStart(r.idx) <= t) focus = r; // aradayken son geçen satır
      }
      if (!focus && rows.length) focus = rows[0];
      focusRow = focus;
      follow(focus);
      if (p > 0 && p < 1) schedule(); // uçan satır yeni hedefe yönelsin
    }

    function setWord(wi) {
      if (wi === nowWord) return;
      nowWord = wi;
      const r = byIdx.get(nowIdx);
      if (r) r.words.forEach((w, i) => w.classList.toggle('on', i <= wi));
    }

    /** Şu anki satırı listenin üçte birine kaydırır (elle kaydırıldıysa 3 sn bekler) */
    function follow(r) {
      if (!r || performance.now() - userScrollAt < 3000) return;
      const top = r.el.offsetTop - list.clientHeight * 0.34;
      autoScrolling = true;
      list.scrollTo({ top, behavior: p > 0.5 && !reduced ? 'smooth' : 'auto' });
      clearTimeout(follow.t);
      follow.t = setTimeout(() => { autoScrolling = false; }, 700);
    }

    /* ---- Süre ---- */
    function setTime(c, dur) {
      const k = dur > 0 && isFinite(dur) ? clamp(c / dur, 0, 1) : 0;
      if (!dragging) fill.style.width = `${(k * 100).toFixed(2)}%`;
      const text = `${fmtTime(c)}|${fmtTime(dur)}`;
      if (text !== lastTime) {
        lastTime = text;
        curEl.textContent = fmtTime(c);
        durEl.textContent = fmtTime(dur);
        bar.setAttribute('aria-valuemax', String(Math.floor(dur) || 0));
        bar.setAttribute('aria-valuenow', String(Math.floor(c)));
        bar.setAttribute('aria-valuetext', `${fmtTime(c)} / ${fmtTime(dur)}`);
      }
    }

    function setPlaying(on) { sec.classList.toggle('is-playing', on); }

    /* ---- Kaydırmaya bağlı geçiş ---- */
    let base = null; // alttaki küçük kapağın (çalar yerindeyken) konumu
    function measureBase() {
      const prev = playerBar.style.transform;
      playerBar.style.transform = '';
      const r = miniCover.getBoundingClientRect();
      playerBar.style.transform = prev;
      base = { x: r.left, y: r.top, w: r.width };
    }

    /* Söz şeridinin şu anki satırı, listedeki aynı satırın yerine uçar:
       yazı tipi boyu oranında büyür, sol üst köşesi hedefin sol üstüne kayar.
       Satır kırılımları farklı olabileceği için son kısımda listedeki asıl
       satırla yumuşakça yer değiştirir (uçan söner, asıl satır belirir). */
    function flyLyric(p) {
      const kl = mini.querySelector('.kl[data-role="current"]');
      if (p <= 0 || !kl || !focusRow) {
        mini.style.transform = '';
        mini.style.width = '';
        mini.classList.remove('is-flying');
        mini.style.opacity = p > 0 ? String(1 - clamp(p * 2, 0, 1)) : '';
        if (p <= 0) mini.style.removeProperty('--next-a');
        list.style.setProperty('--now-a', p >= 1 || !focusRow ? '1' : '0');
        return;
      }
      const fsMini = parseFloat(getComputedStyle(kl).fontSize) || 30;
      const fsT = parseFloat(getComputedStyle(focusRow.el).fontSize) || 36;
      const e = ease(p);
      // Şerit genişliği yavaşça listedeki sütun genişliğine (ölçek düşülmüş) iner:
      // satır yolda kırılır ve hedefte listedeki satırla aynı biçime gelir
      mini.style.transform = '';
      mini.style.width = '';
      const W0 = mini.getBoundingClientRect().width;
      const colW = focusRow.el.getBoundingClientRect().width;
      const Wt = colW / (fsT / fsMini);
      mini.style.width = `${(W0 + (Wt - W0) * e).toFixed(1)}px`;
      mini.classList.add('is-flying');
      // Dönüşümsüz konumları ölç
      const C = mini.getBoundingClientRect();
      const K = kl.getBoundingClientRect();
      const T = focusRow.el.getBoundingClientRect();
      const s = 1 + (fsT / fsMini - 1) * e;
      const L = K.left + (T.left - K.left) * e;
      const Tp = K.top + (T.top - K.top) * e;
      const tx = L - C.left - (K.left - C.left) * s;
      const ty = Tp - C.top - (K.top - C.top) * s;
      mini.style.transformOrigin = '0 0';
      mini.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(4)})`;
      // Son %30'da uçan satır söner, listedeki asıl satır belirir (çakışık konumda)
      const swap = clamp((p - 0.7) / 0.3, 0, 1);
      mini.style.opacity = String(1 - swap);
      list.style.setProperty('--now-a', swap.toFixed(3));
      mini.style.setProperty('--next-a', String(1 - clamp(p * 2.5, 0, 1))); // alttaki "sıradaki" satır hemen söner
    }

    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

    function update() {
      raf = 0;
      if (document.body.classList.contains('is-intro')) return;
      const H = innerHeight;
      const top = card.getBoundingClientRect().top;
      const edge = parseFloat(getComputedStyle(sec).paddingTop) || 16;
      const np = clamp((H - top) / Math.max(1, H - edge), 0, 1);
      // Geçiş ortasında (0<p<1) satırlar değişebilir: her çağrıda yeniden hizala
      if (Math.abs(np - p) < 0.0005 && (np <= 0 || np >= 1)) return;
      p = np;
      root.style.setProperty('--np-p', p.toFixed(4));

      // Çalar çubuğu aşağı iner, söner (yarı yolda tıklanamaz olur)
      const down = ease(clamp(p * 1.25, 0, 1));
      playerBar.style.transform = p > 0 ? `translateY(${(down * 120).toFixed(1)}px)` : '';
      playerBar.style.opacity = p > 0 ? String(clamp(1 - down * 1.15, 0, 1)) : '';
      player.style.pointerEvents = p > 0.35 ? 'none' : '';
      player.toggleAttribute('inert', p > 0.6);
      // Söz şeridi kaybolmaz: şu anki satır listedeki yerine uçar
      if (mini.parentElement === player) flyLyric(p);

      // Kapak: küçük daireden büyük kareye uçar
      const target = $('#npCoverWrap').getBoundingClientRect();
      const flying = p > 0 && p < 1 && fly.getAttribute('src') && !reduced && base;
      document.body.classList.toggle('is-flying', !!flying);
      fly.hidden = !flying;
      if (flying) {
        const e = ease(p);
        const x = base.x + (target.left - base.x) * e;
        const y = base.y + (target.top - base.y) * e;
        const w = base.w + (target.width - base.w) * e;
        fly.style.width = fly.style.height = `${w.toFixed(1)}px`;
        fly.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        fly.style.borderRadius = `${(w / 2 + (14 - w / 2) * clamp(e * 1.4, 0, 1)).toFixed(1)}px`;
      }
    }
    let raf = 0;
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

    /* ---- İlerleme çubuğu (tıkla / sürükle / klavye) ---- */
    function seekAt(clientX) {
      const r = bar.getBoundingClientRect();
      const k = clamp((clientX - r.left) / r.width, 0, 1);
      fill.style.width = `${(k * 100).toFixed(2)}%`;
      Player.seekFrac(k);
    }

    function init() {
      addEventListener('scroll', schedule, { passive: true });
      addEventListener('resize', debounce(() => { measureBase(); p = -1; schedule(); }, 120));
      measureBase();

      // Kullanıcı sözleri elle kaydırınca otomatik takip bir süre beklesin
      const manual = () => { if (!autoScrolling) userScrollAt = performance.now(); };
      list.addEventListener('wheel', manual, { passive: true });
      list.addEventListener('touchmove', manual, { passive: true });

      bar.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        dragging = true;
        bar.setPointerCapture(e.pointerId);
        seekAt(e.clientX);
      });
      bar.addEventListener('pointermove', (e) => { if (dragging) seekAt(e.clientX); });
      const end = () => { dragging = false; };
      bar.addEventListener('pointerup', end);
      bar.addEventListener('pointercancel', end);
      bar.addEventListener('keydown', (e) => {
        const map = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 };
        if (!(e.key in map)) return;
        e.preventDefault();
        Player.seekBy(map[e.key]);
      });
    }

    /** Giriş bitince: konumları ölç, ilk kareyi çiz */
    function start() { measureBase(); p = -1; schedule(); }

    return { init, start, setTrack, setLines, setLine, setWord, setTime, setPlaying };
  })();

  /* ===================================================================
     6c. Biyografi başlığı: isim noktalardan oluşur
        - Bölüm ekrana girince dağınık noktalar soldan sağa dalga halinde
          harflerin yerine toplanır; imleç yaklaşınca noktalar kaçar.
        - Müzik çalarken noktalar vuruşla hafifçe büyür.
        - Döngü yalnız bölüm görünürken çalışır; hareket azaltma açıksa
          noktalar doğrudan yerinde çizilir.
     =================================================================== */
  const About = (() => {
    const cv = $('#aboutDots');
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1, dotR = 2;
    let dots = [];
    let visible = false, running = false, formedAt = 0;
    const mouse = { x: -1e4, y: -1e4 };

    /** İsmi gizli tuvale yazıp harflerin içinden ızgara noktaları seçer */
    function build() {
      const r = cv.getBoundingClientRect();
      if (!r.width) return;
      W = r.width; H = r.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const text = (CFG.name || '').toLocaleLowerCase('tr');
      if (!text) { dots = []; return; }
      const off = document.createElement('canvas');
      off.width = Math.ceil(W); off.height = Math.ceil(H);
      const o = off.getContext('2d', { willReadFrequently: true });
      // Yazıyı tuvale sığacak en büyük boya ayarla
      let size = H * 0.9;
      setNameFont(o, size);
      const w0 = o.measureText(text).width || 1;
      size = Math.min(size, (size * W * 0.92) / w0);
      setNameFont(o, size);
      o.textAlign = 'center';
      o.textBaseline = 'middle';
      o.fillStyle = '#fff';
      o.fillText(text, W / 2, H / 2 + size * 0.04);

      const step = clamp(Math.round(size / 26), 3, 8);
      dotR = step * 0.27;
      const data = o.getImageData(0, 0, off.width, off.height).data;
      const prev = dots;
      dots = [];
      let top = H, bottom = 0;
      for (let y = step / 2; y < off.height; y += step) {
        for (let x = step / 2; x < off.width; x += step) {
          if (data[((y | 0) * off.width + (x | 0)) * 4 + 3] > 130) {
            dots.push({ tx: x, ty: y });
            if (y < top) top = y;
            if (y > bottom) bottom = y;
          }
        }
      }
      // Başlangıç: tuvale rastgele saçılmış (yeniden kurulurken eski yerlerinden devam)
      dots.forEach((d, i) => {
        const p = prev[i];
        d.x = p ? p.x : Math.random() * W;
        d.y = p ? p.y : Math.random() * H;
        d.vx = 0; d.vy = 0;
        d.delay = (d.tx / W) * 650 + Math.random() * 250; // soldan sağa dalga
        d.tw = Math.random() * Math.PI * 2;
        // Üstten alta beyazdan griye (büyük isimdeki gradyan gibi)
        const k = clamp((d.ty - top) / Math.max(1, bottom - top), 0, 1);
        d.shade = Math.round(255 - k * 90);
      });
      if (reduced) for (const d of dots) { d.x = d.tx; d.y = d.ty; }
      draw(performance.now());
    }

    function draw(now) {
      ctx.clearRect(0, 0, W, H);
      const kick = Beat.v.kick, bass = Beat.v.bass;
      for (const d of dots) {
        const tw = 0.82 + 0.18 * Math.sin(now * 0.002 + d.tw);
        const r = dotR * (1 + 0.45 * kick + 0.15 * bass);
        ctx.globalAlpha = tw;
        ctx.fillStyle = `rgb(${d.shade},${d.shade},${Math.min(255, d.shade + 8)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /* ---- Kod balonu: isim toplanınca açılır, satır harf harf yazılır ---- */
    const sec = $('#about');
    const codeEl = $('#aboutCode');
    let opened = false;
    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function segments() {
      return [
        ['tk-k', 'const'], ['', ' '], ['tk-v', 'bio'], ['', ' '], ['tk-p', '='], ['', ' '],
        ['tk-s', `"${CFG.about || ''}"`], ['tk-p', ';'],
      ];
    }
    /** İlk n karakteri renkli olarak yazar, sonuna imleç koyar */
    function renderCode(n) {
      let left = n, html = '';
      for (const [cls, text] of segments()) {
        if (left <= 0) break;
        const part = Array.from(text).slice(0, left).join('');
        left -= Array.from(text).length;
        html += cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part);
      }
      codeEl.innerHTML = html + '<span class="ab-caret" aria-hidden="true"></span>';
    }
    function open() {
      if (opened || !CFG.about) return;
      opened = true;
      sec.classList.add('is-open');
      const total = segments().reduce((a, [, t]) => a + Array.from(t).length, 0);
      if (reduced) { renderCode(total); return; }
      renderCode(0);
      let n = 0;
      const typeNext = () => {
        n++;
        renderCode(n);
        if (n < total) setTimeout(typeNext, 26 + Math.random() * 40);
      };
      setTimeout(typeNext, 700); // balon açıldıktan sonra yazmaya başla
    }

    function frame(now, dt) {
      const f = clamp(dt / 16.67, 0.2, 3);
      if (!formedAt) formedAt = now;
      const t = now - formedAt;
      if (!opened && t > 1300) open(); // noktalar yerine oturunca
      const R = 70;
      for (const d of dots) {
        if (t > d.delay) {
          // Hedefe yay gibi çekilir, sönümlenir
          d.vx += (d.tx - d.x) * 0.06 * f;
          d.vy += (d.ty - d.y) * 0.06 * f;
        }
        // İmleç itmesi
        const dx = d.x - mouse.x, dy = d.y - mouse.y;
        const q = dx * dx + dy * dy;
        if (q < R * R) {
          const dist = Math.sqrt(q) || 1;
          const push = (1 - dist / R) * 3.2 * f;
          d.vx += (dx / dist) * push;
          d.vy += (dy / dist) * push;
        }
        d.vx *= Math.pow(0.8, f);
        d.vy *= Math.pow(0.8, f);
        d.x += d.vx * f;
        d.y += d.vy * f;
      }
      draw(now);
    }

    function sync() {
      const on = visible && !reduced && dots.length;
      if (on && !running) { running = true; Ticker.add('about', frame); }
      else if (!on && running) { running = false; Ticker.remove('about'); }
    }

    function init() {
      $('#aboutName').textContent = CFG.name || '';
      $('#aboutFile').textContent = `${(CFG.name || 'bio').toLocaleLowerCase('tr')}.js`;
      $('#aboutText').textContent = CFG.about || '';
      if (!CFG.about) $('#aboutBubble').hidden = true;
      new IntersectionObserver(([e]) => {
        visible = !!(e && e.isIntersecting);
        if (visible && reduced) open(); // hareket yoksa beklemeden aç
        sync();
      }, { threshold: 0.25 }).observe(cv);
      const move = (e) => {
        const r = cv.getBoundingClientRect();
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
      };
      cv.addEventListener('pointermove', move);
      cv.addEventListener('pointerdown', move);
      cv.addEventListener('pointerleave', () => { mouse.x = mouse.y = -1e4; });
      addEventListener('resize', debounce(build, 150));
      nameFontReady().then(build);
    }

    return { init };
  })();

  /* ===================================================================
     7. Tam ekran söz modu: sözler parçacıklardan oluşan yazıya dönüşür
        - Parçacık döngüsü SADECE mod açıkken çalışır.
        - Mobilde parçacık sayısı ve çözünürlük düşer.
        - Hareket azaltma açıksa parçacık yok, düz yazı çizilir.
     =================================================================== */
  const FS = (() => {
    const el = $('#fs');
    const cv = $('#fsCanvas');
    const ctx = cv.getContext('2d');
    const srLine = $('#fsLine');
    const closeBtn = $('#fsClose');
    const fsPlay = $('#fsPlay');
    // Yazıyı örneklemek için ekran dışı tuval
    const off = document.createElement('canvas');
    const octx = off.getContext('2d', { willReadFrequently: true });

    let isOpen = false;
    let W = 0, H = 0;
    let text = '', kind = 'meta', word = -1, lit = 0;
    let layout = null;
    let parts = [];     // hedefe giden parçacıklar
    let dust = [];      // eski satırdan artıp sönen parçacıklar
    let lastFocus = null;
    let closeTimer = 0;
    const mouse = { x: 0, y: 0, on: false };
    const buckets = [[], [], [], []]; // parlaklık gruplarına göre çizim (daha az durum değişimi)

    let dot = 1.4;      // ortalama nokta boyutu (her parçacık bunun etrafında rastgele)
    // İnce, sık, parıltılı doku için çok sayıda küçük parçacık
    const maxParticles = () => (isMobile() ? 3200 : 9000);

    function resize() {
      W = innerWidth; H = innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1 : 1.5);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      off.width = W; off.height = H;
    }

    /** Metni ekrana sığacak şekilde satırlara böler, kelime konumlarını hesaplar */
    function layoutText(str) {
      // İsimle aynı geniş yazı tipi, küçük harf (Türkçe kurallarıyla: I → ı)
      const words = str.toLocaleLowerCase('tr').split(/\s+/).filter(Boolean);
      const flags = kind === 'line' ? hotFlags(words) : []; // şarkı adı renklenmez
      const narrow = W < 640;
      const maxW = W * (narrow ? 0.86 : 0.8);
      // Dikey telefonda yazı büyük kalır ve daha çok satıra bölünür (okunurluk için)
      let size = narrow ? clamp(W * 0.12, 30, 64) : clamp(W * 0.085, 26, 130);
      size = Math.min(size, H * 0.13);
      const maxRows = narrow ? 5 : 3;

      // Açgözlü satır bölme
      const wrap = (measured, space, limit) => {
        const rows = [[]];
        let rw = 0;
        for (const m of measured) {
          const row = rows[rows.length - 1];
          const add = (row.length ? space : 0) + m.w;
          if (row.length && rw + add > limit) { rows.push([m]); rw = m.w; }
          else { row.push(m); rw += add; }
        }
        return rows;
      };

      for (let tries = 0; tries < 8; tries++) {
        setNameFont(octx, size);
        const space = octx.measureText(' ').width;
        const measured = words.map((w) => ({ text: w, w: octx.measureText(w).width }));
        const widest = Math.max(0, ...measured.map((m) => m.w));
        if (widest > maxW) { size *= (maxW / widest) * 0.96; continue; }

        let rows = wrap(measured, space, maxW);
        if (rows.length > maxRows && size > 22) { size *= 0.86; continue; }

        // Dengeli satırlar: tek kelimelik "yetim" son satır kalmasın.
        // Aynı satır sayısını koruyan en dar genişliği ara.
        if (rows.length > 1) {
          const total = measured.reduce((a, m) => a + m.w, 0) + space * (measured.length - 1);
          for (let lim = Math.max(widest, total / rows.length); lim < maxW; lim += 8) {
            const r = wrap(measured, space, lim);
            if (r.length === rows.length) { rows = r; break; }
          }
        }

        // Konumlar: her satır ortalanır, blok dikeyde ortalanır (sık satır aralığı)
        const lh = size * (narrow ? 1.22 : 1.08); // dar ekranda çok satır üst üste binmesin
        const top = H / 2 - (rows.length * lh) / 2 - H * 0.02;
        const out = [];
        rows.forEach((row, r) => {
          const rowW = row.reduce((a, m) => a + m.w, 0) + space * (row.length - 1);
          let x = (W - rowW) / 2;
          const y = top + lh * r + lh / 2;
          for (const m of row) {
            // cx: her harfin sağ kenarı (kelime başına göre) → harf harf parlama için
            let acc = '';
            const cx = Array.from(m.text).map((ch) => octx.measureText(acc += ch).width);
            out.push({ text: m.text, x, y, w: m.w, i: out.length, cx, hot: !!flags[out.length] });
            x += m.w + space;
          }
        });
        return { size, words: out };
      }
      return null;
    }

    /** Yazıyı ekran dışına çizip piksellerinden parçacık hedefleri çıkarır */
    function sample(L) {
      setNameFont(octx, L.size);
      octx.textBaseline = 'middle';
      octx.fillStyle = '#fff';

      const pad = L.size * 0.1;
      const half = L.size * 0.75;
      // Her kelime ayrı çizilip ayrı okunur: kutular üst üste binse bile
      // (çok satırlı sözde) bir kelimenin noktaları komşu kelimeye karışmaz.
      const boxes = L.words.map((w) => {
        const x0 = Math.max(0, Math.floor(w.x - pad)), x1 = Math.min(W, Math.ceil(w.x + w.w + pad));
        const y0 = Math.max(0, Math.floor(w.y - half)), y1 = Math.min(H, Math.ceil(w.y + half));
        if (x1 <= x0 || y1 <= y0) return null;
        octx.clearRect(x0, y0, x1 - x0, y1 - y0);
        octx.fillText(w.text, w.x, w.y);
        const img = octx.getImageData(x0, y0, x1 - x0, y1 - y0);
        octx.clearRect(x0, y0, x1 - x0, y1 - y0);
        return { x0, y0, iw: x1 - x0, ih: y1 - y0, data: img.data };
      });

      // Izgara değil, her hücrede rastgele bir nokta: kare desen yerine kumlu, parıltılı doku.
      // Parçacık sınırı aşılırsa hücreler büyür.
      let gap = clamp(L.size / 48, 2, 5);
      let pts;
      do {
        pts = [];
        for (const w of L.words) {
          const B = boxes[w.i];
          if (!B) continue;
          const { x0, y0, iw, ih, data } = B;
          for (let gy = y0; gy < y0 + ih; gy += gap) {
            for (let gx = x0; gx < x0 + iw; gx += gap) {
              const x = gx + Math.random() * gap, y = gy + Math.random() * gap;
              const ix = (x - x0) | 0, iy = (y - y0) | 0;
              if (ix >= iw || iy >= ih || data[(iy * iw + ix) * 4 + 3] < 140) continue;
              // Noktanın hangi harfe düştüğü (harf harf parlama için)
              const rx = x - w.x;
              let c = 0;
              while (c < w.cx.length - 1 && rx > w.cx[c]) c++;
              // hot: renkli kelimede noktanın gradyan basamağı (0–7), değilse -1
              pts.push({ x, y, w: w.i, c, hot: w.hot ? Math.round(clamp(rx / w.w, 0, 1) * 7) : -1 });
            }
          }
        }
        gap *= 1.15;
      } while (pts.length > maxParticles() && gap < 14);
      dot = clamp(gap * 0.62, 1.1, 2.4);
      return pts;
    }

    /** Mevcut parçacıkları yeni hedeflere dağıtır; fazlası söner, eksik olanlar doğar */
    function retarget(pts) {
      for (let i = pts.length - 1; i > 0; i--) { // karıştır: dönüşüm daha organik görünsün
        const j = (Math.random() * (i + 1)) | 0;
        [pts[i], pts[j]] = [pts[j], pts[i]];
      }
      const had = parts.length;
      for (let i = 0; i < pts.length; i++) {
        let p = parts[i];
        if (!p) {
          // Yeni parçacık: varsa mevcut bir parçacıktan, yoksa ekranın rastgele bir yerinden doğar
          const from = had ? parts[(Math.random() * had) | 0] : null;
          p = {
            x: from ? from.x : Math.random() * W,
            y: from ? from.y : Math.random() * H,
            vx: 0, vy: 0, b: 0, tx: 0, ty: 0, w: 0, c: 0,
            v: 0.45 + Math.random() * 0.55,  // kendi parlaklığı (doku için)
            s: 0.7 + Math.random() * 0.7,    // kendi boyutu (ortalamaya oranla)
            ph: Math.random() * Math.PI * 2, // ışıldama fazı
          };
          parts.push(p);
        }
        p.tx = pts[i].x; p.ty = pts[i].y; p.w = pts[i].w; p.c = pts[i].c; p.hot = pts[i].hot;
      }
      if (parts.length > pts.length) {
        const extra = parts.splice(pts.length);
        for (const p of extra) { p.life = 1; p.vx += (Math.random() - 0.5) * 3; p.vy += (Math.random() - 0.5) * 3; }
        dust = dust.concat(extra).slice(-2500);
      }
    }

    function rebuild() {
      if (!isOpen || !W) return;
      layout = text ? layoutText(text) : null;
      if (reduced) { drawStatic(); return; }
      retarget(layout ? sample(layout) : []);
    }

    /* ---- Çizim ---- */
    function frame(now, dt) {
      const f = clamp(dt / 16.67, 0.2, 3);
      const damp = Math.pow(0.84, f);
      const R = isMobile() ? 80 : 120;
      const R2 = R * R;
      for (const b of buckets) b.length = 0;

      for (const p of parts) {
        let ax = (p.tx - p.x) * 0.045;
        let ay = (p.ty - p.y) * 0.045;
        // İmleç parçacıkları iter
        if (mouse.on) {
          const dx = p.x - mouse.x, dy = p.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < R2) {
            const d = Math.sqrt(d2) || 1;
            const k = (1 - d / R) * 7;
            ax += (dx / d) * k;
            ay += (dy / d) * k;
          }
        }
        p.vx = (p.vx + ax * f) * damp;
        p.vy = (p.vy + ay * f) * damp;
        p.x += p.vx * f;
        p.y += p.vy * f;

        // Söylenen harfler parlak, söylenecekler soluk (soldan sağa, harf harf)
        const on = p.w < word || (p.w === word && p.c < lit);
        p.on = kind === 'line' && on; // renkli kelimeler yalnız yanınca renklenir
        const target = kind === 'line' ? (on ? 1 : 0.2) : 0.6;
        p.b += (target - p.b) * Math.min(1, 0.2 * f);
        // Her noktanın kendi parlaklığı + hafif ışıldama → kumlu, canlı doku
        const lum = p.b * p.v * (0.82 + 0.18 * Math.sin(now * 0.005 + p.ph));
        buckets[lum > 0.62 ? 3 : lum > 0.36 ? 2 : lum > 0.17 ? 1 : 0].push(p);
      }

      ctx.clearRect(0, 0, W, H);

      // Sönen toz
      ctx.fillStyle = '#fff';
      dust = dust.filter((p) => {
        p.x += p.vx * f; p.y += p.vy * f;
        p.vx *= 0.97; p.vy *= 0.97;
        p.life -= 0.025 * f;
        if (p.life <= 0) return false;
        ctx.globalAlpha = p.life * 0.45;
        ctx.fillRect(p.x - 0.8, p.y - 0.8, 1.6, 1.6);
        return true;
      });

      const alpha = [0.12, 0.28, 0.6, 1];
      // Önce beyaz noktalar, sonra renkli kelimelerin (kaltak/sürtük) noktaları:
      // her gradyan basamağı kendi renginde (-1 = beyaz)
      const step = (p) => (p.on && p.hot >= 0 ? p.hot : -1);
      const hasHot = parts.some((p) => step(p) >= 0);
      for (let g = -1; g < (hasHot ? HOT_STEPS.length : 0); g++) {
        ctx.fillStyle = g < 0 ? '#fff' : HOT_STEPS[g];
        for (let k = 0; k < 4; k++) {
          ctx.globalAlpha = alpha[k];
          for (const p of buckets[k]) {
            if (step(p) !== g) continue;
            const s = dot * p.s * (k === 3 ? 1.1 : 1), h = s / 2;
            ctx.fillRect(p.x - h, p.y - h, s, s);
          }
        }
      }

      // En parlak noktalara hafif hale (masaüstünde)
      if (!isMobile() && buckets[3].length) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.05;
        ctx.fillStyle = '#fff3e0';
        for (const p of buckets[3]) ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    }

    /** Hareket azaltma modu: parçacık yok, düz yazı */
    function drawStatic() {
      ctx.clearRect(0, 0, W, H);
      if (!layout) return;
      setNameFont(ctx, layout.size);
      ctx.textBaseline = 'middle';
      for (const w of layout.words) {
        // Renkli kelime: soldan sağa gradyan
        const grad = (a) => {
          if (!w.hot) return `rgba(255,255,255,${a})`;
          const g = ctx.createLinearGradient(w.x, 0, w.x + w.w, 0);
          g.addColorStop(0, hotAt(0, a)); g.addColorStop(1, hotAt(1, a));
          return g;
        };
        const full = grad(1), dim = 'rgba(255,255,255,0.3)'; // söylenmeden önce gri
        if (kind !== 'line') { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText(w.text, w.x, w.y); continue; }
        if (w.i !== word) { ctx.fillStyle = w.i < word ? full : dim; ctx.fillText(w.text, w.x, w.y); continue; }
        // Şu anki kelime: yanan harfler parlak, kalanı soluk
        const chars = Array.from(w.text);
        chars.forEach((ch, j) => {
          ctx.fillStyle = j < lit ? full : dim;
          ctx.fillText(ch, w.x + (j ? w.cx[j - 1] : 0), w.y);
        });
      }
    }

    /* ---- Dışarıdan çağrılanlar (Player) ---- */
    function setLine(str, k) {
      text = str; kind = k; word = -1; lit = 0;
      srLine.textContent = k === 'line' ? str : '';
      rebuild();
    }
    function setWord(i, n) {
      word = i; lit = n || 0;
      if (isOpen && reduced) drawStatic();
    }

    /* ---- Aç / kapat ---- */
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === ' ' || e.code === 'Space') {
        // Odak bir butondaysa bile Space her zaman oynat/duraklat yapar
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'keydown' && !e.repeat) Player.toggle();
        return;
      }
      // ← → önceki/sonraki şarkı (birden fazla şarkı varsa)
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.type === 'keydown' && !$('#fsNext').hidden) {
        e.preventDefault();
        if (e.key === 'ArrowRight') Player.next(); else Player.prev();
        return;
      }
      if (e.key === 'Tab' && e.type === 'keydown') {
        // Odak tuzağı: Tab sadece moddaki butonlar arasında döner
        const items = [closeBtn, $('#fsPrev'), fsPlay, $('#fsNext')].filter((b) => !b.disabled && !b.hidden);
        const i = items.indexOf(document.activeElement);
        e.preventDefault();
        const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
        items[next].focus();
      }
    }

    function open() {
      if (isOpen) return;
      clearTimeout(closeTimer);
      isOpen = true;
      lastFocus = document.activeElement;
      el.hidden = false;
      site.inert = true;
      resize();
      requestAnimationFrame(() => el.classList.add('is-open'));
      Stars.stop(); // arka plan zaten görünmüyor
      // Söz şeridini alt çubuğa taşı; ilerleme çubuğunu sıfırdan kur
      $('#fsSub').append($('#miniLyric'));
      seekDur = -1; lastSec = -1;
      Player.refresh();
      rebuild();
      if (!reduced) Ticker.add('fs', frame);
      closeBtn.focus();
      document.addEventListener('keydown', onKey, true);
      document.addEventListener('keyup', onKey, true);
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      el.classList.remove('is-open');
      Ticker.remove('fs');
      site.inert = false;
      Stars.start();
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('keyup', onKey, true);
      mouse.on = false;
      closeTimer = setTimeout(() => {
        el.hidden = true;
        $('#player').insertBefore($('#miniLyric'), $('.player-bar')); // söz şeridi çalara döner
        parts = []; dust = []; // belleği boşalt
        ctx.clearRect(0, 0, W, H);
      }, reduced ? 0 : 450);
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function init() {
      closeBtn.addEventListener('click', close);
      const move = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; };
      cv.addEventListener('pointermove', move);
      cv.addEventListener('pointerdown', move);
      cv.addEventListener('pointerleave', () => { mouse.on = false; });
      cv.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') mouse.on = false; });
      cv.addEventListener('pointercancel', () => { mouse.on = false; });
      addEventListener('resize', debounce(() => { if (isOpen) { resize(); rebuild(); } }, 150));
      // Yazı tipi yüklenince yazıyı doğru fontla yeniden örnekle
      if (document.fonts && document.fonts.load) {
        document.fonts.load(`800 expanded 40px ${NAME_FAMILY}`).then(() => rebuild()).catch(() => {});
      }
      // İlerleme çubuğuna tıklayınca/sürükleyince oraya sar
      const seekAt = (e) => {
        const r = seekEl.getBoundingClientRect();
        if (seekDur > 0) Player.seek(clamp((e.clientX - r.left) / r.width, 0, 1) * seekDur);
      };
      seekEl.addEventListener('pointerdown', (e) => {
        seekEl.setPointerCapture(e.pointerId);
        seekAt(e);
        const move = (ev) => seekAt(ev);
        seekEl.addEventListener('pointermove', move);
        seekEl.addEventListener('pointerup', () => seekEl.removeEventListener('pointermove', move), { once: true });
      });
    }

    /* ---- Alt çubuk: süre, ilerleme ve söz satırı işaretleri ---- */
    const seekEl = $('#fsSeek');
    const seekFill = $('#fsSeekFill');
    const ticksEl = $('#fsTicks');
    let seekDur = 0, tickLines = null, ticks = [], tickOn = -1, lastSec = -1;

    /** Player her zaman güncellemesinde çağırır (yalnızca mod açıkken iş yapar) */
    function setProgress(c, dur, lines) {
      if (!isOpen) return;
      // Şarkı ya da sözler değiştiyse satır işaretlerini yeniden diz
      if (dur !== seekDur || lines !== tickLines) {
        seekDur = dur; tickLines = lines; tickOn = -1;
        ticksEl.textContent = '';
        ticks = dur > 0 ? lines.filter((l) => l.text).map((l) => {
          const i = document.createElement('i');
          i.style.left = `${(l.t / dur) * 100}%`;
          ticksEl.append(i);
          return { el: i, t: l.t };
        }) : [];
        $('#fsDur').textContent = fmtTime(dur);
      }
      seekFill.style.width = dur > 0 ? `${(c / dur) * 100}%` : '0';
      const sec = Math.floor(c);
      if (sec !== lastSec) { lastSec = sec; $('#fsCur').textContent = fmtTime(c); }
      // Geçilen satırların işaretleri yanar
      let n = 0;
      while (n < ticks.length && ticks[n].t <= c) n++;
      if (n !== tickOn) {
        tickOn = n;
        ticks.forEach((tk, i) => tk.el.classList.toggle('on', i < n));
      }
    }

    return { init, open, close, setLine, setWord, setProgress, reflow: rebuild };
  })();

  /* ===================================================================
     İsim yazı tipi yardımcıları (nokta efekti ve sıvı katman ortak kullanır)
     =================================================================== */
  const NAME_FAMILY = 'Anybody, Unbounded, system-ui, sans-serif';

  /** Canvas'a ismin yazı tipini kurar: 800 kalınlık, %125 genişlik */
  function setNameFont(o, px) {
    o.font = `800 ${px}px ${NAME_FAMILY}`;
    if ('fontStretch' in o) o.fontStretch = 'expanded';
    else o.font = `800 expanded ${px}px ${NAME_FAMILY}`;
  }

  /** Yazı tipi yüklenene kadar bekle; sunucu yavaşsa/erişilemezse en fazla 1,2 sn */
  function nameFontReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.race([
      document.fonts.load(`800 expanded 100px ${NAME_FAMILY}`).catch(() => {}),
      new Promise((r) => setTimeout(r, 1200)),
    ]);
  }

  /** İsmin harflerini, tarayıcının yerleştirdiği konumlarla (harf aralığı ve
   *  satır kırılması dahil) bir canvas'a çizer. k: piksel ölçeği, ox/oy: kaydırma. */
  function drawNameGlyphs(o, nameEl, k, ox, oy) {
    const node = nameEl.firstChild;
    if (!node || node.nodeType !== 3) return false;
    const rect = nameEl.getBoundingClientRect();
    const s = rect.width / (nameEl.offsetWidth || 1) || 1; // sitenin o anki ölçeği
    const fs = parseFloat(getComputedStyle(nameEl).fontSize);
    setNameFont(o, fs * k);
    o.textBaseline = 'alphabetic';
    const range = document.createRange();
    let i = 0, any = false;
    for (const raw of Array.from(node.textContent)) {
      range.setStart(node, i);
      range.setEnd(node, i + raw.length);
      i += raw.length;
      if (!raw.trim()) continue;
      const ch = raw.toLocaleLowerCase('tr'); // CSS'teki text-transform: lowercase
      const r = range.getBoundingClientRect();
      const m = o.measureText(ch);
      const asc = (m.fontBoundingBoxAscent || fs * k * 0.95) / k;
      const desc = (m.fontBoundingBoxDescent || fs * k * 0.25) / k;
      const lx = (r.left - rect.left) / s;
      const top = (r.top - rect.top) / s;
      const lh = r.height / s;
      o.fillText(ch, (ox + lx) * k, (oy + top + (lh - (asc + desc)) / 2 + asc) * k);
      any = true;
    }
    return any;
  }

  /* ===================================================================
     Sıvı isim: imleç ismin üstüne gelince harfler bir damla mercekten
     bakılıyormuş gibi büyür, halka halka dalgalanır, metalik parlar ve
     kenarlarında vurgu rengine kayan bir renk ayrışması olur. İmleç
     uzaktayken bile yazı hafifçe yüzer; müzik çalarken bas vuruşlarıyla
     nefes alır. İsim belirdiği anda ortada bir kez dalga geçer.
     - Saf WebGL, kütüphane yok. Yazı bir kez dokuya çizilir.
     - Boştayken yarı hızda çizer, ekran dışındayken durur. WebGL yoksa ya
       da hareket azaltma açıksa hiç kurulmaz: isim düz CSS yazısı kalır.
     =================================================================== */
  const Liquid = (() => {
    const cv = $('#liquid');
    const nameEl = $('#name');
    let PAD = 50; // merceğin harf dışına taşabilmesi için kenar payı (ismin yüksekliğinin %30'u)

    let gl = null, uni = {}, tex = null;
    let ready = false, running = false, visible = true;
    let W = 0, H = 0;
    let strength = 0, target = 0, bass = 0, t = 0, skip = 0, handoff = 0;
    const mouse = { x: -1e5, y: -1e5, tx: -1e5, ty: -1e5 };
    const tint = { a: NAME_TINT.a.map((v) => v / 255), b: NAME_TINT.b.map((v) => v / 255) }; // ekrandaki (geçişteki) renk

    const VS ='attribute vec2 p; varying vec2 v; void main(){ v = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }';
    const FS = `precision highp float;
      varying vec2 v;
      uniform sampler2D tx;
      uniform vec2 size;    // tuval boyutu (css px)
      uniform vec2 mouse;   // imleç (css px, sol üst köken)
      uniform float time;
      uniform float bass;   // müzikteki bas (0–1)
      uniform float strength; // mercek gücü 0–1
      uniform vec3 accent;
      uniform vec3 tintA;   // şarkının tonu (soldan sağa gradyan)
      uniform vec3 tintB;
      vec4 at(vec2 px) { return texture2D(tx, px / size); }
      void main() {
        vec2 px = v * size;
        vec2 d = px - mouse;
        float r = size.y * 0.32;
        float f = exp(-dot(d, d) / (r * r)) * strength;   // yumuşak (Gauss) mercek
        vec2 p = px - d * f * 0.22;                        // merkeze çek → büyüt
        float wave = sin(length(d) * 0.045 - time * 5.0) * f * 7.0; // halka dalgalar
        p += normalize(d + 0.001) * wave;
        p += vec2(sin(px.y * 0.03 + time * 1.1), cos(px.x * 0.022 + time * 0.9)) * (1.1 + 3.0 * bass); // hep hafif yüzme
        vec2 c = size * 0.5;
        p = c + (p - c) * (1.0 - bass * 0.025);            // basla hafif büyü
        vec4 base = at(p);
        float ar = base.a, ab = base.a;
        if (f > 0.0005) {                                  // renk ayrışması yalnız mercekte
          vec2 split = normalize(d + 0.001) * 3.2 * f;
          ar = at(p + split).a;
          ab = at(p - split).a;
        }
        float a = max(base.a, max(ar, ab));
        if (a < 0.002) discard;                            // harf dışı boşluk
        float e = 2.0;                                     // kenar eğimi → metalik parıltı
        float gx = at(p + vec2(e, 0.0)).a - at(p - vec2(e, 0.0)).a;
        float gy = at(p + vec2(0.0, e)).a - at(p - vec2(0.0, e)).a;
        vec3 n = normalize(vec3(-gx, -gy, 0.45));
        float sheen = 0.5 + 0.5 * sin(n.x * 2.4 + n.y * 3.1 + time * 0.5 + mouse.x / size.x * 1.5);
        vec3 tone = base.a > 0.001 ? base.rgb / base.a : vec3(1.0);
        vec3 metal = tone * mix(tintA, tintB, smoothstep(0.15, 0.85, v.x)) * (0.86 + 0.2 * sheen) + pow(1.0 - n.z, 2.0) * 0.12 * (0.4 + f);
        vec3 rgb = vec3(ar, base.a, ab) * metal;
        rgb = mix(rgb, accent * a, clamp(f * (abs(ar - ab) * 2.5 + 0.08), 0.0, 0.6));
        gl_FragColor = vec4(rgb, a);
      }`;

    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    }

    function setupGL() {
      gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
      if (!gl) return false;
      const vs = shader(gl.VERTEX_SHADER, VS), fs = shader(gl.FRAGMENT_SHADER, FS);
      if (!vs || !fs) return false;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);

      // Tüm tuvali kaplayan dörtgen
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      for (const n of ['tx', 'size', 'mouse', 'time', 'bass', 'strength', 'accent', 'tintA', 'tintB']) uni[n] = gl.getUniformLocation(prog, n);

      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(uni.tx, 0);
      gl.uniform3f(uni.accent, ...accentRGB());
      return true;
    }

    /** CSS --accent rengini (0–1 RGB) okur */
    function accentRGB() {
      const probe = document.createElement('span');
      probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#cfd3ff';
      document.body.appendChild(probe);
      const m = getComputedStyle(probe).color.match(/[\d.]+/g) || [207, 211, 255];
      probe.remove();
      return m.slice(0, 3).map((x) => +x / 255);
    }

    /** İsmi (CSS'teki beyaz → gri gradyanla) dokuya çizer ve tuvali ismin üstüne oturtur */
    function build() {
      const w = nameEl.offsetWidth, h = nameEl.offsetHeight;
      if (!w || !h) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      PAD = Math.round(h * 0.3);
      W = w + PAD * 2; H = h + PAD * 2;

      const off = document.createElement('canvas');
      off.width = Math.round(W * dpr);
      off.height = Math.round(H * dpr);
      const o = off.getContext('2d');
      // CSS: linear-gradient(#fff 35%, #9a9a9a 115%)
      const g = o.createLinearGradient(0, PAD * dpr, 0, (PAD + h * 1.15) * dpr);
      g.addColorStop(0.35, '#fff');
      g.addColorStop(1, '#9a9a9a');
      o.fillStyle = g;
      if (!drawNameGlyphs(o, nameEl, dpr, PAD, PAD)) return false;

      cv.width = off.width;
      cv.height = off.height;
      Object.assign(cv.style, {
        left: `${nameEl.offsetLeft - PAD}px`, top: `${nameEl.offsetTop - PAD}px`,
        width: `${W}px`, height: `${H}px`,
      });
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, off);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(uni.size, W, H);
      return true;
    }

    function draw(mx, my, str, pump = 0) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uni.mouse, mx, my);
      gl.uniform1f(uni.time, t);
      gl.uniform1f(uni.bass, pump);
      gl.uniform1f(uni.strength, str);
      gl.uniform3fv(uni.tintA, tint.a);
      gl.uniform3fv(uni.tintB, tint.b);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    /** İmleci tuval koordinatına çevirir (site ölçeklenmiş olabilir).
        İsmin 80 px yukarısı/aşağısı bandındaysa mercek açılır. */
    function readPointer() {
      const r = cv.getBoundingClientRect();
      if (!r.width) return;
      const s = W / r.width;
      mouse.tx = (pointer.x - r.left) * s;
      mouse.ty = (pointer.y - r.top) * s;
      if (mouse.x < -1e4) { mouse.x = mouse.tx; mouse.y = mouse.ty; }
      target = pointerIn && pointer.y > r.top - 80 && pointer.y < r.bottom + 80 ? 1 : 0;
    }


    let pointerIn = false, moved = false;
    function frame(now, dt) {
      if (moved) { moved = false; readPointer(); }
      const s = Math.min(0.1, dt / 1000);
      const f = clamp(dt / 16.67, 0.2, 3);
      t += s;
      mouse.x += (mouse.tx - mouse.x) * Math.min(1, 0.14 * f); // mercek imleci yumuşak takip eder
      mouse.y += (mouse.ty - mouse.y) * Math.min(1, 0.14 * f);
      strength += (target - strength) * Math.min(1, 0.08 * f);
      const b = audioFx.playing ? Math.pow(Beat.v.low, 2.2) : 0; // en alçak bantlar
      bass += (b - bass) * (b > bass ? 0.4 : 0.1);
      const pump = bass + 0.35 * Beat.v.kick;                   // vuruşta ekstra şişme
      // İsim belirdiğinde ortadan bir kez dalga geçer
      const hd = now - handoff;
      const pulse = handoff && hd < 1600 ? 0.85 * Math.sin((hd / 1600) * Math.PI) : 0;
      const centre = pulse > strength;
      // Şarkı değişince isim rengi yumuşakça yeni tona kayar (~1,5 sn)
      let fading = false;
      for (const k of ['a', 'b']) {
        const to = NAME_TINT[k], cur = tint[k];
        for (let i = 0; i < 3; i++) {
          const d = to[i] / 255 - cur[i];
          if (Math.abs(d) > 0.002) { cur[i] += d * Math.min(1, 0.045 * f); fading = true; } else cur[i] = to[i] / 255;
        }
      }
      // Hiçbir etki yokken yarı hızda çiz (yalnızca hafif yüzme kalır)
      const idle = !fading && strength < 0.002 && target === 0 && pump < 0.002 && pulse === 0;
      if (idle && ++skip % 2 === 1) return;
      draw(centre ? W / 2 : mouse.x, centre ? H / 2 : mouse.y, Math.max(strength, pulse), pump);
    }

    function sync() {
      const on = ready && visible && !document.hidden;
      if (on && !running) { running = true; Ticker.add('liquid', frame); }
      else if (!on && running) { running = false; Ticker.remove('liquid'); }
    }

    function init() {
      if (ready || reduced) return;
      if (!setupGL()) return;
      nameFontReady().then(() => {
        if (!build()) return;
        ready = true;
        handoff = performance.now();
        draw(W / 2, H / 2, 0);
        nameEl.dataset.liquid = ''; // HTML yazısını gizle, sıvı katman çizsin
        cv.hidden = false;
        const onPtr = (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointerIn = true; moved = true; };
        addEventListener('pointermove', onPtr, { passive: true });
        addEventListener('pointerdown', onPtr, { passive: true });
        document.documentElement.addEventListener('pointerleave', () => { pointerIn = false; target = 0; });
        new IntersectionObserver(([e]) => { visible = !!(e && e.isIntersecting); sync(); }).observe(cv);
        document.addEventListener('visibilitychange', sync);
        addEventListener('resize', debounce(() => { if (ready) build(); }, 150));
        sync();
      });
    }

    return { init };
  })();

  /* ===================================================================
     İsim efekti: girişteki patlamadan sonra dev isim önce noktalardan
     oluşur, ~2,5 sn sonra noktalar patlayıp etrafa saçılır ve gerçek
     metalik yazı belirir.
     - Hedef noktalar ismin kendi koordinatlarında tutulur; site girişte
       ölçeklenerek açıldığı için her karede ismin anlık konumuna eşlenir.
     - Hareket azaltma açıksa efekt hiç çalışmaz (isim doğrudan görünür).
     =================================================================== */
  const NameFx = (() => {
    const cv = $('#nameFx');
    const ctx = cv.getContext('2d');
    const nameEl = $('#name');
    const FORM_MS = 2600;   // noktaların toplanıp beklediği süre (patlamaya kadar)
    const BURST_MS = 1500;  // saçılan noktaların sönme süresi

    let dots = [];
    let t = 0;
    let phase = 'off';      // off → form → burst → off
    let W = 0, H = 0;
    let offW = 1;           // ismin dönüşümsüz genişliği (ölçek hesabı için)
    let dot = 2;            // nokta boyutu

    function resize() {
      W = innerWidth; H = innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /** İsmin her harfini kendi yerine çizip piksellerinden nokta hedefleri çıkarır */
    function buildTargets() {
      offW = nameEl.offsetWidth || 1;
      const fontSize = parseFloat(getComputedStyle(nameEl).fontSize);
      const off = document.createElement('canvas');
      off.width = Math.ceil(offW);
      off.height = Math.ceil(nameEl.offsetHeight);
      const o = off.getContext('2d', { willReadFrequently: true });
      o.fillStyle = '#fff';
      if (!drawNameGlyphs(o, nameEl, 1, 0, 0)) return [];

      const img = o.getImageData(0, 0, off.width, off.height).data;
      const max = isMobile() ? 1300 : 2800;
      let gap = clamp(Math.round(fontSize / 26), 3, 6);
      let pts;
      do {
        pts = [];
        for (let y = 0; y < off.height; y += gap) {
          for (let x = 0; x < off.width; x += gap) {
            if (img[(y * off.width + x) * 4 + 3] > 128) pts.push([x, y]);
          }
        }
        gap++;
      } while (pts.length > max && gap < 14);
      dot = clamp((gap - 1) * 0.55, 1.4, 3);
      return pts;
    }

    function start(ox, oy) {
      if (reduced || !nameEl.textContent.trim()) return;
      nameEl.classList.add('is-dots');
      const go = () => {
        resize();
        const pts = buildTargets();
        if (!pts.length) { reveal(); return; }
        // Noktalar patlama merkezinden fırlayıp ismin şekline toplanır
        dots = pts.map(([lx, ly]) => {
          const a = Math.random() * Math.PI * 2;
          const sp = 4 + Math.random() * 14;
          return {
            lx, ly,
            x: ox + (Math.random() - 0.5) * 20,
            y: oy + (Math.random() - 0.5) * 20,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            ph: Math.random() * Math.PI * 2,
            k: 0.035 + Math.random() * 0.03, // farklı yay sertliği: hep birlikte değil dalga dalga gelsinler
          };
        });
        t = 0;
        phase = 'form';
        cv.hidden = false;
        Ticker.add('namefx', frame);
      };
      nameFontReady().then(go);
    }

    /** Gerçek yazıyı bulanıklıktan netleşerek göster; sıvı katmanı da kur */
    function reveal() {
      Liquid.init();
      nameEl.classList.remove('is-dots');
      nameEl.classList.add('is-pop');
      setTimeout(() => nameEl.classList.remove('is-pop'), 1200);
    }

    function burst() {
      phase = 'burst';
      t = 0;
      // Noktalar ismin merkezinden dışarı, rastgele hızlarla saçılır
      const rect = nameEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      for (const d of dots) {
        const dx = d.x - cx, dy = d.y - cy;
        const len = Math.hypot(dx, dy) || 1;
        const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.2;
        const sp = 3 + Math.pow(Math.random(), 1.5) * 18 + (len / rect.width) * 6;
        d.vx = Math.cos(a) * sp;
        d.vy = Math.sin(a) * sp;
        // Noktaların ~üçte biri durup arka planda kalıcı yıldız olur, kalanı söner
        d.keep = Math.random() < 0.35;
        d.z = 0.2 + Math.random() * 0.5;                 // yıldız derinliği
        d.endA = d.keep ? (0.2 + 0.8 * d.z) * 0.85 : 0;  // arka plan yıldızının parlaklığı
        d.endS = d.keep ? Math.max(0.7, (0.3 + d.z * 1.15) * 2) : dot; // ve boyutu
      }
      reveal();
    }

    /** Duran noktaları arka plan yıldız alanına devret */
    function handOff() {
      const pts = dots.filter((d) => d.keep && d.x > -10 && d.x < W + 10 && d.y > -10 && d.y < H + 10)
        .map((d) => ({ x: d.x, y: d.y, z: d.z }));
      Stars.adopt(pts);
    }

    function frame(now, dt) {
      const f = clamp(dt / 16.67, 0, 3);
      t += dt;
      const rect = nameEl.getBoundingClientRect();
      const s = rect.width / offW;

      ctx.clearRect(0, 0, W, H);
      // Metal gibi: yukarıdan aşağı parlak → koyu → parlak (yazının kendi renkleri)
      const grad = ctx.createLinearGradient(0, rect.top, 0, rect.bottom);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.34, '#e4e6ee');
      grad.addColorStop(0.56, '#8a8d9b');
      grad.addColorStop(0.74, '#c9cbd6');
      grad.addColorStop(1, '#f4f5f9');
      ctx.fillStyle = grad;

      if (phase === 'form') {
        const damp = Math.pow(0.84, f);
        const R = 70, R2 = R * R;
        for (const d of dots) {
          const tx = rect.left + d.lx * s, ty = rect.top + d.ly * s;
          let ax = (tx - d.x) * d.k, ay = (ty - d.y) * d.k;
          // Toplandıktan sonra imleç noktaları hafifçe iter
          const mx = d.x - pointer.x, my = d.y - pointer.y, m2 = mx * mx + my * my;
          if (m2 < R2) {
            const m = Math.sqrt(m2) || 1, k = (1 - m / R) * 3;
            ax += (mx / m) * k; ay += (my / m) * k;
          }
          d.vx = (d.vx + ax * f) * damp;
          d.vy = (d.vy + ay * f) * damp;
          d.x += d.vx * f;
          d.y += d.vy * f;
          ctx.globalAlpha = 0.7 + 0.3 * Math.sin(now * 0.004 + d.ph); // hafif ışıldama
          ctx.fillRect(d.x - dot / 2, d.y - dot / 2, dot, dot);
        }
        if (t >= FORM_MS) burst();
      } else if (phase === 'burst') {
        const b = clamp(t / BURST_MS, 0, 1);
        const e = 1 - Math.pow(1 - b, 2);   // yumuşak geçiş
        const drag = Math.pow(0.95, f);     // saçılıp yavaşça dururlar
        ctx.fillStyle = '#e9ecff';          // arka plan yıldızlarıyla aynı renge döner
        for (const d of dots) {
          d.vx *= drag; d.vy *= drag;
          d.x += d.vx * f; d.y += d.vy * f;
          const s = dot + (d.endS - dot) * e;
          ctx.globalAlpha = 1 + (d.endA - 1) * e;
          if (ctx.globalAlpha < 0.01) continue;
          ctx.fillRect(d.x - s / 2, d.y - s / 2, s, s);
        }
        if (b >= 1) { handOff(); stop(); }
      }
      ctx.globalAlpha = 1;
    }

    function stop() {
      phase = 'off';
      Ticker.remove('namefx');
      dots = [];
      ctx.clearRect(0, 0, W, H);
      cv.hidden = true;
    }

    return { start };
  })();

  /* ===================================================================
     8. Giriş ekranı: uzay + kara delik
        - Yıldızlar ekranda yavaşça dolaşır, imleçten (mobilde parmaktan) kaçar.
        - İmleç: ince ışık halkalı siyah nokta.
        - Ekranın herhangi bir yerine basılı tut → nokta büyüyerek kara deliğe
          dönüşür, yıldızları sarmal çizerek kendine çeker.
        - Erken bırakılırsa küçülür, yutulan yıldızlar yerlerinde yeniden doğar.
        - Dolunca kara delik ekranı kaplar, ana sayfa netleşerek açılır.
     =================================================================== */
  const Intro = (() => {
    const intro = $('#intro');
    const cv = $('#introCanvas');
    const ctx = cv.getContext('2d');
    const hold = $('#hold');
    const HOLD_MS = reduced ? 900 : clamp(+(CFG.intro && CFG.intro.holdMs) || 1800, 300, 8000);
    const COLLAPSE_MS = reduced ? 300 : 480; // kara deliğin ekranı yutma süresi
    const DARK_MS = reduced ? 80 : 120;      // patlamadan önceki kısacık karanlık
    const BANG_MS = reduced ? 450 : 1000;    // patlama efektinin süresi
    const CURSOR_R = 6;                      // boşta imleç yarıçapı

    let W = 0, H = 0;
    let stars = [];
    let p = 0;              // basılı tutma ilerlemesi 0–1
    let holding = false;
    let phase = 'idle';     // idle → collapse → done
    let collapseAt = 0;
    let collapseFrom = 0;
    let last = 0;
    let bornAt = performance.now();
    let spin = 0;
    let looping = false;

    /* ---- Ortadaki "basılı tut" yazısı: harfler ve çizgi de kara deliğe çekilir ---- */
    let glyphs = []; // { el, hx, hy (ev merkezi), ox, oy (kayma), vx, vy, eaten }

    /** Yazıyı harf harf span'lere böler (boşluklar sabit kalır) */
    function buildLabel(text) {
      const lab = $('#holdLabel');
      lab.textContent = '';
      for (const ch of Array.from(text)) {
        const s = document.createElement('span');
        if (ch === ' ') { s.textContent = ' '; lab.append(s); continue; }
        s.className = 'ch';
        s.textContent = ch;
        lab.append(s);
      }
      glyphs = [...lab.querySelectorAll('.ch'), $('.intro-bar')].map((el) => ({
        el, hx: 0, hy: 0, ox: 0, oy: 0, vx: 0, vy: 0, eaten: false,
      }));
      measureGlyphs();
    }

    /** Her harfin ekrandaki ev merkezini ölçer (mevcut kaymayı çıkararak) */
    function measureGlyphs() {
      for (const G of glyphs) {
        const r = G.el.getBoundingClientRect();
        G.hx = r.left + r.width / 2 - G.ox;
        G.hy = r.top + r.height / 2 - G.oy;
      }
    }

    /** Harflerin fiziği: yıldızlarla aynı çekim, biraz daha ağır */
    function stepGlyphs(f) {
      const g = phase === 'collapse' ? 1 : p;
      const spring = 0.03 * (1 - g) * (1 - g);
      const fleeK = clamp(1 - g * 4, 0, 1);
      const damp = Math.pow(0.88, f);

      for (const G of glyphs) {
        if (G.eaten) {
          // Bırakılıp delik küçülünce harfler yerlerinde yeniden belirir
          if (!holding && phase === 'idle' && p < 0.35) {
            G.eaten = false;
            G.ox = G.oy = G.vx = G.vy = 0;
            G.el.classList.remove('is-eaten');
            G.el.classList.add('is-back');
            setTimeout(() => G.el.classList.remove('is-back'), 650);
          } else continue;
        }

        const x = G.hx + G.ox, y = G.hy + G.oy;
        const dx = hole.x - x, dy = hole.y - y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        let ax = -G.ox * spring, ay = -G.oy * spring;

        // İmleç yakından geçince harfler hafifçe kaçar
        if (!reduced && fleeK > 0 && (ptr.in || holding) && d < 70 + hole.r) {
          const k = 1 - d / (70 + hole.r);
          ax -= (dx / d) * k * k * 1.6 * fleeK;
          ay -= (dy / d) * k * k * 1.6 * fleeK;
        }

        if (g > 0.001) {
          if (!reduced) {
            const pull = g * g * 1.8 * (240 / (d + 50)) * (phase === 'collapse' ? 2.5 : 1);
            ax += (dx / d) * pull + (-dy / d) * pull * 0.45;
            ay += (dy / d) * pull + (dx / d) * pull * 0.45;
          }
          // Olay ufkuna değen harf yutulur
          if (d < hole.r * 0.9 + 3) {
            G.eaten = true;
            G.el.classList.add('is-eaten');
            continue;
          }
        }

        G.vx = (G.vx + ax * f) * damp;
        G.vy = (G.vy + ay * f) * damp;
        G.ox += G.vx * f;
        G.oy += G.vy * f;

        // Deliğe yaklaştıkça küçülür ve hareket yönüne doğru eğilir
        const scale = g > 0.001 ? clamp((d - hole.r) / (hole.r + 40), 0.25, 1) : 1;
        const rot = clamp(G.vx * 5, -70, 70);
        G.el.style.transform = `translate(${G.ox.toFixed(1)}px, ${G.oy.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      }
    }

    // İmleç/parmak durumu ve kara deliğin konumu
    const ptr = { x: innerWidth / 2, y: innerHeight / 2, in: false };
    const hole = { x: innerWidth / 2, y: innerHeight / 2, r: CURSOR_R };

    /** Normal dağılımlı rastgele sayı (Box–Muller) */
    function gauss() {
      let u = 0, v = 0;
      while (!u) u = Math.random();
      while (!v) v = Math.random();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }

    /** Yıldız alanı: yarısına yakını çapraz bir "galaksi şeridi"nde, kalanı dağınık */
    function makeStars() {
      const n = Math.round(clamp((W * H) / (isMobile() ? 560 : 420), 350, isMobile() ? 1100 : 3000));
      const ang = -0.42;
      const cos = Math.cos(ang), sin = Math.sin(ang);
      const diag = Math.hypot(W, H);
      stars = Array.from({ length: n }, (_, i) => {
        let x, y;
        if (i < n * 0.5) {
          const u = (Math.random() - 0.5) * diag;
          const v = gauss() * Math.min(W, H) * 0.075;
          x = W / 2 + u * cos - v * sin;
          y = H / 2 + u * sin + v * cos;
          x = ((x % W) + W) % W;
          y = ((y % H) + H) % H;
        } else {
          x = Math.random() * W;
          y = Math.random() * H;
        }
        const big = Math.random() < 0.05; // az sayıda parlak yıldız
        return {
          hx: x, hy: y,              // "ev" konumu (yavaşça dolaşır)
          x, y, vx: 0, vy: 0,
          r: big ? 0.9 + Math.random() * 0.8 : 0.35 + Math.random() * 0.6,
          b: big ? 0.95 : 0.22 + Math.random() * 0.55,
          tw: Math.random() * Math.PI * 2,
          ts: 0.5 + Math.random() * 1.6,
          dir: Math.random() * Math.PI * 2,
          sp: 0.03 + Math.random() * 0.1,
          // Yıldızların ~%12'si yavaşça aşağı süzülür (kar yağar gibi)
          fall: Math.random() < 0.12 ? 0.25 + Math.random() * 0.55 : 0,
          a: 1,                      // görünürlük (yutulunca 0)
          eaten: false,
        };
      });
    }

    function resize() {
      W = innerWidth; H = innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeStars();
      if (!looping) draw(performance.now(), 0);
    }

    /* ---- Fizik ---- */
    function step(now, f) {
      const diag = Math.hypot(W, H);
      // Çekim gücü: basılı tutma ilerlemesiyle artar, yutma anında tam güç
      const g = phase === 'collapse' ? 1 : p;
      const g2 = g * g;
      const spring = 0.014 * (1 - g) * (1 - g);   // eve dönüş yayı, çekim arttıkça zayıflar
      const fleeK = clamp(1 - g * 4, 0, 1);       // kara delik büyüyünce kaçma biter
      const R = isMobile() ? 90 : 120;
      const damp = Math.pow(0.9, f);

      for (const s of stars) {
        // Yavaş, rastgele dolaşma (ev konumu kayar, kenardan taşan karşıdan girer)
        if (!reduced && phase === 'idle') {
          s.dir += (Math.random() - 0.5) * 0.06 * f;
          s.hx += Math.cos(s.dir) * s.sp * f;
          s.hy += (Math.sin(s.dir) * s.sp + s.fall) * f;
          if (s.hx < -10) { s.hx += W + 20; s.x += W + 20; }
          else if (s.hx > W + 10) { s.hx -= W + 20; s.x -= W + 20; }
          if (s.hy < -10) { s.hy += H + 20; s.y += H + 20; }
          else if (s.hy > H + 10) { s.hy -= H + 20; s.y -= H + 20; }
        }

        if (s.eaten) {
          // Bırakılınca yutulan yıldızlar teker teker evlerinde yeniden doğar
          if (!holding && phase === 'idle' && Math.random() < 0.04 * f) {
            s.eaten = false;
            s.x = s.hx; s.y = s.hy; s.vx = s.vy = 0; s.a = 0;
          }
          continue;
        }

        let ax = (s.hx - s.x) * spring;
        let ay = (s.hy - s.y) * spring;

        const dx = hole.x - s.x, dy = hole.y - s.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;

        // İmleçten kaçış
        if (!reduced && fleeK > 0 && (ptr.in || holding) && d < R + hole.r) {
          const k = (1 - d / (R + hole.r));
          ax -= (dx / d) * k * k * 2.4 * fleeK;
          ay -= (dy / d) * k * k * 2.4 * fleeK;
        }

        // Kara delik çekimi + teğetsel bileşen (sarmal yörünge)
        if (g > 0.001) {
          const pull = g2 * 2.2 * (240 / (d + 50)) * (phase === 'collapse' ? 2.5 : 1);
          if (reduced) {
            // Hareket azaltma: sarmal yok, sadece yutulma
          } else {
            ax += (dx / d) * pull + (-dy / d) * pull * 0.55;
            ay += (dy / d) * pull + (dx / d) * pull * 0.55;
          }
          // Olay ufkunu geçen yıldız yutulur
          if (d < hole.r * 0.95 || (reduced && d < hole.r * 1.6)) { s.eaten = true; s.a = 0; continue; }
        }

        s.vx = (s.vx + ax * f) * damp;
        s.vy = (s.vy + ay * f) * damp;
        // Çok hızlananlar sınırlansın (kara deliğin içinden fırlamasın)
        const sp = Math.hypot(s.vx, s.vy), max = 14 + diag * 0.01;
        if (sp > max) { s.vx *= max / sp; s.vy *= max / sp; }
        s.x += s.vx * f;
        s.y += s.vy * f;
        s.a += (1 - s.a) * 0.05 * f;
      }
    }

    /* ---- Çizim ---- */
    function drawStars(now) {
      const fade = clamp((now - bornAt) / 1400, 0, 1); // açılışta yıldızlar yavaşça belirir
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#fff';
      ctx.lineCap = 'round';
      for (const s of stars) {
        if (s.eaten || s.a < 0.02) continue;
        const tw = reduced ? 0.85 : 0.65 + 0.35 * Math.sin(now * 0.0011 * s.ts + s.tw);
        ctx.globalAlpha = s.b * s.a * fade * tw;
        const sp = Math.abs(s.vx) + Math.abs(s.vy);
        if (sp > 2) {
          // Hızlanan yıldız iz bırakarak uzar (spagettileşme)
          ctx.lineWidth = s.r * 1.5;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.vx * 2.6, s.y - s.vy * 2.6);
          ctx.stroke();
        } else if (s.r < 0.9) {
          ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    /** Siyah nokta / kara delik: karanlık hale, ışık diski, foton halkası, siyah çekirdek */
    function drawHole() {
      const { x, y, r } = hole;
      const I = phase === 'idle' ? 0.3 + 0.7 * p : 1; // parlaklık

      // Merceklenme: deliğin çevresi hafifçe kararır
      if (r > 9) {
        const lr = r + Math.min(r * 2.2, 220);
        const lens = ctx.createRadialGradient(x, y, r, x, y, lr);
        lens.addColorStop(0, 'rgba(0,0,0,0.65)');
        lens.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lens;
        ctx.beginPath();
        ctx.arc(x, y, lr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Işık diski (ışığı topla: "lighter")
      ctx.globalCompositeOperation = 'lighter';
      // Disk kalınlığı sınırlı: dev delikte ekranı griye boyamasın
      const outer = r + Math.min(r * 1.6, 150) + 6;
      const inner = r * 0.95;
      const at = (px) => clamp((px - inner) / (outer - inner), 0, 1); // piksel → gradyan konumu
      const glow = ctx.createRadialGradient(x, y, inner, x, y, outer);
      glow.addColorStop(0, 'rgba(255,240,228,0)');
      glow.addColorStop(at(r + 2), `rgba(255,238,226,${0.75 * I})`);
      glow.addColorStop(at(r + Math.min(r * 0.45, 40) + 3), `rgba(196,192,255,${0.22 * I})`);
      glow.addColorStop(1, 'rgba(120,110,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, outer, 0, Math.PI * 2);
      ctx.fill();

      // Dönen parlak yay: diskin bize doğru gelen tarafı daha parlak görünür
      if (r > 8 && !reduced) {
        ctx.lineWidth = clamp(r * 0.1, 1, 5);
        ctx.strokeStyle = `rgba(255,246,236,${0.45 * I})`;
        ctx.beginPath();
        ctx.arc(x, y, r + Math.min(r * 0.12, 10), spin, spin + Math.PI * 0.9);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';

      // Siyah çekirdek (olay ufku)
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // İnce foton halkası: koyu zeminde siyah noktayı görünür kılar
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.45 * I})`;
      ctx.beginPath();
      ctx.arc(x, y, r + 0.8, 0, Math.PI * 2);
      ctx.stroke();
    }

    function draw(now, dt) {
      const f = clamp(dt / 16.67, 0, 3);
      if (phase === 'dark') {               // her şey yutuldu: zifiri karanlık, sessizlik
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
        return;
      }
      if (phase === 'bang') { drawBang(now, f); return; }
      if (f > 0) { step(now, f); stepGlyphs(f); }
      ctx.clearRect(0, 0, W, H);
      drawStars(now);
      // İmleç ekrandaysa, basılıysa ya da delik hâlâ küçülüyorsa çiz
      if (ptr.in || holding || p > 0 || phase !== 'idle') drawHole();
    }

    /* ---- Açılış: kara delik ortadan genişleyerek açılır, site içinden görünür.
       Siyah perdeye delik merkezinden büyüyen yumuşak kenarlı bir daire açılır;
       dairenin kenarında renkleri ayrışan parlak bir halka, merkezde kısa bir
       parlama ve her yöne saçılan yıldız tozu. ---- */
    let bangAt = 0;
    let debris = [];
    const IRIS_MS = reduced ? 400 : 800; // dairenin ekranı tamamen açma süresi

    /** Açılış dairesinin t anındaki (0–1) yarıçap oranı: hızlı başlar, yumuşak biter */
    const irisEase = (t) => 1 - Math.pow(1 - t, 3);

    function drawBang(now, f) {
      const b = clamp((now - bangAt) / BANG_MS, 0, 1);
      const ir = clamp((now - bangAt) / IRIS_MS, 0, 1);
      const { x, y } = hole;
      ctx.clearRect(0, 0, W, H);

      if (ir < 1) {
        const far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
        const feather = 26 + far * 0.07;
        const R = Math.max(0.5, irisEase(ir) * (far + feather * 1.5));

        // Siyah perde + ortadan açılan delik (kenarı yumuşak)
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'destination-out';
        const hole2 = ctx.createRadialGradient(x, y, 0, x, y, R);
        hole2.addColorStop(0, '#000');
        hole2.addColorStop(clamp(1 - feather / R, 0, 1), '#000');
        hole2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hole2;
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fill();

        // Kenardaki parlak halka: kırmızı / mavi / beyaz hafif kaymayla (renk ayrışması)
        ctx.globalCompositeOperation = 'lighter';
        const rim = R - feather * 0.45;
        const a = Math.pow(1 - ir, 0.8);
        const lw = 1 + feather * 0.05;
        if (rim > 2) {
          for (const [col, dr] of [['255,80,110', 3], ['90,160,255', -3], ['236,238,255', 0]]) {
            ctx.strokeStyle = `rgba(${col},${(dr ? 0.35 : 0.75) * a})`;
            ctx.lineWidth = dr ? lw * 1.4 : lw;
            ctx.beginPath();
            ctx.arc(x, y, rim + dr, 0, Math.PI * 2);
            ctx.stroke();
          }
          // Halkanın yumuşak ışıması
          const glow = ctx.createRadialGradient(x, y, Math.max(0, rim - feather), x, y, rim + feather);
          glow.addColorStop(0, 'rgba(200,205,255,0)');
          glow.addColorStop(0.5, `rgba(200,205,255,${0.22 * a})`);
          glow.addColorStop(1, 'rgba(200,205,255,0)');
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, W, H);
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      // Açılışın ilk anında merkezde kısa, beyaz bir parlama
      const fa = Math.pow(clamp(1 - b * 3.2, 0, 1), 2);
      if (fa > 0) {
        const fr = 30 + b * Math.min(W, H) * 1.4;
        const flash = ctx.createRadialGradient(x, y, 0, x, y, fr);
        flash.addColorStop(0, `rgba(255,255,255,${0.95 * fa})`);
        flash.addColorStop(0.3, `rgba(225,228,255,${0.4 * fa})`);
        flash.addColorStop(1, 'rgba(160,170,255,0)');
        ctx.fillStyle = flash;
        ctx.fillRect(0, 0, W, H);
      }

      // Saçılan yıldız tozu (hızlıyken iz bırakır)
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = '#fff';
      ctx.lineCap = 'round';
      const drag = Math.pow(0.965, f);
      const fade = Math.pow(1 - b, 1.3);
      for (const d of debris) {
        d.vx *= drag; d.vy *= drag;
        d.x += d.vx * f; d.y += d.vy * f;
        ctx.globalAlpha = d.b * fade;
        const sp = Math.abs(d.vx) + Math.abs(d.vy);
        if (sp > 1.5) {
          ctx.lineWidth = d.r * 1.4;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.vx * 2.2, d.y - d.vy * 2.2);
          ctx.stroke();
        } else {
          ctx.fillRect(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
        }
      }
      ctx.globalAlpha = 1;

      if (b >= 1) finish();
    }

    /* ---- Döngü ---- */
    function frame(now) {
      // Gerçek geçen süre: yavaş cihazda kare atlansa da tutma süresi değişmez
      const dt = Math.min(now - last, 250);
      last = now;

      if (phase === 'idle') {
        // Basılıyken dolar, bırakınca daha hızlı boşalır
        p = clamp(p + (holding ? dt / HOLD_MS : -dt / (HOLD_MS * 0.45)), 0, 1);
        // Şarkının başı kara delikle birlikte yükselir / alçalır
        Player.previewLevel(Math.pow(p, 1.4));
        if (p >= 1) startCollapse(now);
        else if (p <= 0 && !holding) {
          intro.classList.remove('is-active');
          Player.previewStop(); // kara delik sönünce şarkı da susar
        }
      }
      intro.style.setProperty('--p', p.toFixed(3));

      // Kara delik imleci yumuşakça takip eder
      if (phase === 'idle') {
        const follow = 1 - Math.pow(holding ? 0.8 : 0.45, dt / 16.67);
        hole.x += (ptr.x - hole.x) * follow;
        hole.y += (ptr.y - hole.y) * follow;
      }

      // Yarıçap: yumuşak eğriyle büyür; yutma anında ekranın köşelerine kadar
      const e = p * p * (3 - 2 * p);
      let r = CURSOR_R + e * Math.min(W, H) * 0.09;
      if (phase === 'collapse') {
        const c = clamp((now - collapseAt) / COLLAPSE_MS, 0, 1);
        const far = Math.hypot(Math.max(hole.x, W - hole.x), Math.max(hole.y, H - hole.y)) * 1.05;
        r = collapseFrom + (far - collapseFrom) * c * c * c;
        Player.previewLevel(1 - 0.5 * c, 0.45 - 0.2 * c); // her şey yutulurken müzik içine çekilir, yavaşlar ama susmaz
        if (c >= 1) goDark(now);
      } else if (phase === 'dark' && now - darkAt >= DARK_MS) {
        bang(now);
      }
      hole.r = r;
      spin += 0.03 * (dt / 16.67) * (1 + p * 3);

      draw(now, dt);

      // Hareket azaltma modunda döngü sadece basılıyken/küçülürken çalışır
      if (reduced && phase === 'idle' && !holding && p <= 0) stopLoop();
    }

    function startLoop() {
      if (looping || phase === 'done') return;
      looping = true;
      last = performance.now();
      Ticker.add('intro', frame);
    }
    function stopLoop() {
      looping = false;
      Ticker.remove('intro');
    }

    /* ---- Giriş akışı: idle → collapse → dark → bang → done ---- */
    function press() {
      if (phase !== 'idle') return;
      holding = true;
      intro.classList.add('is-active');
      Player.previewStart(); // dokunuş anında ses başlar (mobil için de şart)
      startLoop();
    }
    function release() { holding = false; }

    function startCollapse(now) {
      phase = 'collapse';
      holding = false;
      collapseAt = now;
      collapseFrom = hole.r;
    }

    let darkAt = 0;
    function goDark(now) {
      phase = 'dark';
      darkAt = now; // müzik karanlıkta da ağır çekimde çalmaya devam eder
    }

    function bang(now) {
      phase = 'bang';
      bangAt = now;

      // Yıldız tozu delik merkezinden her yöne saçılır
      const n = isMobile() ? 500 : 1100;
      debris = Array.from({ length: n }, () => {
        const a = Math.random() * Math.PI * 2;
        const sp = reduced ? 0 : 2 + Math.pow(Math.random(), 2) * 26;
        return {
          x: hole.x + (Math.random() - 0.5) * 6,
          y: hole.y + (Math.random() - 0.5) * 6,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          r: 0.4 + Math.random() * 1.1,
          b: 0.4 + Math.random() * 0.6,
        };
      });

      // …ve site ortadan açılır, şarkı başlar, isim noktalardan oluşur
      intro.classList.add('is-bang');
      site.style.transformOrigin = `${hole.x}px ${hole.y}px`; // site delikten içeri bakılıyormuş gibi açılır
      materialise();
      // Site büyükten küçülerek açılırken kaydırma çubuğu belirmesin
      document.body.classList.add('is-opening');
      setTimeout(() => { document.body.classList.remove('is-opening'); NP.start(); }, 1100);
      document.body.classList.remove('is-intro');
      site.inert = false;
      $('#main').focus({ preventScroll: true });
      Player.start();
      Stars.start();
      Bio.start();
      NameFx.start(hole.x, hole.y);
    }

    /** Sitedeki öğeler, açılan daire kendilerine ulaştığı anda merkezden dışarı
     *  doğru bulanıklıktan netleşerek belirir (kenarlarında kısa renk ayrışması). */
    function materialise() {
      if (reduced) return;
      const far = Math.hypot(Math.max(hole.x, W - hole.x), Math.max(hole.y, H - hole.y));
      const items = document.querySelectorAll('.topbar > *, .bio, .links, .mini-lyric, .player-bar');
      for (const el of items) {
        const r = el.getBoundingClientRect();
        const dx = r.left + r.width / 2 - hole.x;
        const dy = r.top + r.height / 2 - hole.y;
        const dist = Math.hypot(dx, dy) || 1;
        const push = Math.min(40, 10 + dist * 0.05); // merkeze yakın konumdan başlayıp yerine kayar
        // Dairenin bu öğeye ulaştığı an (irisEase'in tersi)
        const reach = 1 - Math.cbrt(1 - clamp(dist / far, 0, 0.999));
        el.style.setProperty('--dx', `${(-dx / dist) * push}px`);
        el.style.setProperty('--dy', `${(-dy / dist) * push}px`);
        el.style.setProperty('--delay', `${Math.round(reach * IRIS_MS * 0.8)}ms`);
        el.classList.add('materialise');
        // Bitince sınıfı kaldır (alt öğelerin kendi animasyonları sayılmasın)
        const done = (e) => {
          if (e.target !== el || e.animationName !== 'materialise') return;
          el.classList.remove('materialise');
          el.removeEventListener('animationend', done);
        };
        el.addEventListener('animationend', done);
      }
    }

    function finish() {
      if (phase === 'done') return;
      phase = 'done';
      stopLoop();
      intro.remove();
    }

    /* ---- Kurulum ---- */
    function init() {
      buildLabel((CFG.intro && CFG.intro.label) || 'basılı tut');
      resize();
      addEventListener('resize', debounce(() => { if (phase === 'idle') { resize(); measureGlyphs(); } }, 150));
      // Font yüklenince harf genişlikleri değişir: konumları yeniden ölç
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureGlyphs);

      const setPtr = (e) => { ptr.x = e.clientX; ptr.y = e.clientY; };

      intro.addEventListener('pointermove', (e) => {
        setPtr(e);
        if (e.pointerType === 'mouse' || holding) ptr.in = true;
        if (!reduced) startLoop();
        else if (!looping && phase === 'idle') draw(performance.now(), 0);
      });

      // Ekranın herhangi bir yerine basılı tut
      intro.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || phase !== 'idle') return;
        e.preventDefault(); // metin seçimi / odak sıçraması olmasın
        setPtr(e);
        ptr.in = true;
        if (e.pointerType !== 'mouse') { hole.x = ptr.x; hole.y = ptr.y; } // parmağın altında doğsun
        try { intro.setPointerCapture(e.pointerId); } catch { /* yok say */ }
        press();
      });
      const up = (e) => {
        release();
        if (e.pointerType !== 'mouse') ptr.in = false; // parmak kalkınca imleç kaybolur
      };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => intro.addEventListener(ev, up));
      intro.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !holding) ptr.in = false; });

      // Klavye: odak "basılı tut" butonundayken Space/Enter basılı tutulur
      hold.addEventListener('keydown', (e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (e.repeat) return;
        if (!ptr.in) { ptr.x = W / 2; ptr.y = H / 2; hole.x = ptr.x; hole.y = ptr.y; } // fare yoksa ortada
        press();
      });
      hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') release(); });
      hold.addEventListener('blur', release);

      // Mobilde uzun basınca çıkan menüyü engelle
      intro.addEventListener('contextmenu', (e) => e.preventDefault());
      // Otomatik odak yok: açılışta yazının etrafında çerçeve çıkmasın.
      // Site inert olduğu için klavyede ilk Tab doğrudan bu butona gelir.

      // Yıldızlar baştan dolaşmaya başlasın (hareket azaltma modunda statik)
      if (!reduced) startLoop();
    }

    return { init };
  })();

  /* ===================================================================
     Başlat
     =================================================================== */
  function boot() {
    initHero();
    Bio.init();
    initTopbar();
    initLinks();
    Stars.init();
    FS.init();
    NP.init();
    About.init();
    Player.init();
    Intro.init();

    // Hareket tercihi sonradan değişirse arka planı ona göre yeniden başlat
    mqReduce.addEventListener('change', (e) => {
      reduced = e.matches;
      Stars.stop();
      Stars.start();
    });
  }

  boot();
})();
