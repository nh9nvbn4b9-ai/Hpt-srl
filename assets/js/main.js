/* HPT S.r.l. — interazioni del sito */
(() => {
  'use strict';

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------
     Header: stato "solido" + menu mobile
     --------------------------------------------------------- */
  const header = $('#header');
  const burger = $('#burger');
  const nav = $('#nav');

  const setMenu = (open) => {
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Chiudi il menu' : 'Apri il menu');
    nav.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
  };
  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  $$('a', nav).forEach((a) => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  window.matchMedia('(min-width: 1024px)').addEventListener('change', () => setMenu(false));

  /* ---------------------------------------------------------
     HERO — animazione del video guidata dallo scroll
     --------------------------------------------------------- */
  const hero = $('#home');
  const sticky = $('.hero__sticky', hero);
  const stage = $('.hero__stage', hero);
  const canvas = $('.hero__canvas', hero);
  const ctx = canvas.getContext('2d');
  const ambient = $('.hero__ambient', hero);
  const actx = ambient.getContext('2d');
  const steps = $$('.hero__step', hero).map((el) => ({
    el,
    from: parseFloat(el.dataset.in),
    to: parseFloat(el.dataset.out),
  }));
  const progressBar = $('.hero__progress span', hero);

  const FRAME_COUNT = 121;
  const FOCUS_Y = 0.4; // punto focale verticale del video (l'auto)
  const framePath = (i) => `assets/frames/f${String(i).padStart(3, '0')}.webp`;
  const frames = new Array(FRAME_COUNT);
  const loaded = new Uint8Array(FRAME_COUNT);

  let target = 0;   // progresso reale dello scroll (0..1)
  let current = 0;  // progresso ammorbidito
  let drawnFrame = -1;
  let rafId = 0;

  // Ordine di caricamento: prima una copertura grossolana, poi i dettagli
  const loadOrder = (() => {
    const order = [];
    const seen = new Uint8Array(FRAME_COUNT);
    [32, 16, 8, 4, 2, 1].forEach((stride) => {
      for (let i = 0; i < FRAME_COUNT; i += stride) {
        if (!seen[i]) { seen[i] = 1; order.push(i); }
      }
    });
    if (!seen[FRAME_COUNT - 1]) order.splice(1, 0, FRAME_COUNT - 1);
    return order;
  })();

  const loadFrames = () => {
    let cursor = 0;
    const next = () => {
      if (cursor >= loadOrder.length) return;
      const i = loadOrder[cursor++];
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        frames[i] = img;
        loaded[i] = 1;
        render(); // ridisegna solo se ora c'è un frame più vicino a quello richiesto
        next();
      };
      img.onerror = next;
      img.src = framePath(i);
    };
    for (let k = 0; k < 6; k++) next(); // 6 download in parallelo
  };

  const nearestLoaded = (i) => {
    if (loaded[i]) return i;
    for (let d = 1; d < FRAME_COUNT; d++) {
      if (i - d >= 0 && loaded[i - d]) return i - d;
      if (i + d < FRAME_COUNT && loaded[i + d]) return i + d;
    }
    return -1;
  };

  const sizeCanvas = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ambient.width = 48;
    ambient.height = 48;
    drawnFrame = -1;
    render();
  };

  // Disegna l'immagine "a copertura" con un punto focale
  const drawCover = (context, img, cw, ch, focusY) => {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.max(cw / iw, ch / ih);
    const sw = cw / scale;
    const sh = ch / scale;
    const sx = (iw - sw) / 2;
    const sy = clamp(ih * focusY - sh / 2, 0, ih - sh);
    context.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
  };

  const fade = 0.055;
  const updateSteps = (p) => {
    steps.forEach((s) => {
      const fin = clamp((p - s.from) / fade, 0, 1);
      const fout = clamp((s.to - p) / fade, 0, 1);
      const o = Math.min(fin, fout);
      const dir = fin < 1 ? 1 : -1;
      s.el.style.opacity = o.toFixed(3);
      s.el.style.transform = o < 1 ? `translate3d(0, ${((1 - o) * 26 * dir).toFixed(1)}px, 0)` : '';
      s.el.style.visibility = o <= 0.01 ? 'hidden' : 'visible';
    });
  };

  const render = () => {
    const idx = Math.round(current * (FRAME_COUNT - 1));
    const show = nearestLoaded(idx);
    if (show !== -1 && show !== drawnFrame) {
      const img = frames[show];
      drawCover(ctx, img, canvas.width, canvas.height, FOCUS_Y);
      drawCover(actx, img, ambient.width, ambient.height, FOCUS_Y);
      drawnFrame = show;
      if (!stage.classList.contains('is-ready')) stage.classList.add('is-ready');
    }
    updateSteps(current);
    progressBar.style.transform = `scaleX(${current.toFixed(4)})`;
    hero.classList.toggle('is-scrolled', current > 0.02);
  };

  const tick = () => {
    const diff = target - current;
    if (reduceMotion || Math.abs(diff) < 0.0004) {
      current = target;
      rafId = 0;
    } else {
      current += diff * 0.16;
      rafId = requestAnimationFrame(tick);
    }
    render();
  };

  const readScroll = () => {
    const rect = hero.getBoundingClientRect();
    const distance = hero.offsetHeight - sticky.offsetHeight;
    target = distance > 0 ? clamp(-rect.top / distance, 0, 1) : 0;
    if (!rafId) rafId = requestAnimationFrame(tick);
  };

  /* ---------------------------------------------------------
     Header solido + bottone WhatsApp flottante
     --------------------------------------------------------- */
  const fab = $('#fab');
  const onScroll = () => {
    readScroll();
    const y = window.scrollY;
    header.classList.toggle('is-solid', y > hero.offsetHeight - window.innerHeight - 10);
    fab.classList.toggle('is-visible', y > hero.offsetHeight - window.innerHeight * 0.5);
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { sizeCanvas(); onScroll(); });
  if ('ResizeObserver' in window) new ResizeObserver(sizeCanvas).observe(stage);

  sizeCanvas();
  onScroll();
  current = target;
  loadFrames();

  /* ---------------------------------------------------------
     Animazioni di comparsa
     --------------------------------------------------------- */
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    // piccolo ritardo a cascata per elementi fratelli
    reveals.forEach((el) => {
      const siblings = $$(':scope > .reveal', el.parentElement);
      const i = siblings.indexOf(el);
      if (i > 0) el.style.transitionDelay = `${Math.min(i, 4) * 90}ms`;
      io.observe(el);
    });
  } else {
    reveals.forEach((el) => el.classList.add('is-visible'));
  }

  /* ---------------------------------------------------------
     Link attivo nella navigazione
     --------------------------------------------------------- */
  const navLinks = $$('.nav__link');
  const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  const setActive = () => {
    const y = window.scrollY + window.innerHeight * 0.35;
    let active = sections[0];
    sections.forEach((s) => { if (s.offsetTop <= y) active = s; });
    navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${active.id}`));
  };
  window.addEventListener('scroll', setActive, { passive: true });
  setActive();

  /* ---------------------------------------------------------
     Orari: evidenzia oggi + stato aperto/chiuso (ora di Roma)
     --------------------------------------------------------- */
  const OPEN = 9 * 60;
  const CLOSE = 18 * 60;
  const DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const statusEl = $('#open-status');

  const romeNow = () => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
    return { day, minutes: parseInt(get('hour'), 10) * 60 + parseInt(get('minute'), 10) };
  };

  const updateHours = () => {
    let now;
    try { now = romeNow(); } catch (e) { return; }
    const { day, minutes } = now;
    $$('.hours__list li').forEach((li) => li.classList.toggle('is-today', Number(li.dataset.day) === day));

    const isWorkday = day >= 1 && day <= 6;
    const open = isWorkday && minutes >= OPEN && minutes < CLOSE;
    let text;
    if (open) {
      text = 'Aperto ora · fino alle 18:00';
    } else if (isWorkday && minutes < OPEN) {
      text = 'Chiuso · apre alle 09:00';
    } else {
      const nextDay = day === 6 || day === 0 ? 1 : day + 1;
      text = `Chiuso · apre ${nextDay === (day + 1) % 7 ? 'domani' : DAYS[nextDay]} alle 09:00`;
    }
    statusEl.textContent = text;
    statusEl.classList.toggle('is-open', open);
    statusEl.classList.toggle('is-closed', !open);
    statusEl.hidden = false;
  };
  updateHours();
  setInterval(updateHours, 60 * 1000);

  /* ---------------------------------------------------------
     Mappa Google caricata solo su richiesta (privacy)
     --------------------------------------------------------- */
  const map = $('#map');
  const mapBtn = $('#map-load');
  if (map && map.dataset.src && mapBtn) mapBtn.addEventListener('click', () => {
    const iframe = document.createElement('iframe');
    iframe.src = map.dataset.src;
    iframe.title = 'Mappa: HPT S.r.l., Viale A. de Paulis Fedele 9C, Teramo';
    iframe.loading = 'lazy';
    iframe.referrerPolicy = 'no-referrer-when-downgrade';
    iframe.allowFullscreen = true;
    map.appendChild(iframe);
    map.classList.add('is-loaded');
  });

  /* Anno nel footer */
  $('#year').textContent = String(new Date().getFullYear());
})();
