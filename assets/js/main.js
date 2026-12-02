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
     HERO — animazione del video guidata dal mouse
     - Computer: qualsiasi movimento del mouse sopra l'animazione
       (su, giù, destra, sinistra) la fa solo andare avanti.
     - Telefono: animazione a schermo intero; la fa avanzare solo lo
       scorrimento orizzontale del dito (quello verticale scorre la pagina).
     Arrivata alla fine riparte dall'inizio con una breve dissolvenza.
     --------------------------------------------------------- */
  const hero = $('#home');
  const stage = $('.hero__stage', hero);
  const canvas = $('.hero__canvas', hero);
  const ctx = canvas.getContext('2d');
  const ambient = $('.hero__ambient', hero);
  const actx = ambient.getContext('2d');
  const capText = $('.hero__cap-text', hero);
  const capIcon = $('.hero__cap-icon use', hero);

  const FRAME_COUNT = 121;
  const framePath = (i) => `assets/frames/f${String(i).padStart(3, '0')}.webp`;
  const frames = new Array(FRAME_COUNT);
  const loaded = new Uint8Array(FRAME_COUNT);
  const isWide = window.matchMedia('(min-width: 1024px)');

  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  // Unica scritta sull'animazione: indica come usarla (mouse o dito)
  if (canHover) capIcon.setAttribute('href', '#i-pointer');
  else capText.textContent = 'Scorri il dito orizzontalmente';

  // Il progresso cresce sempre: il fotogramma è la sua parte decimale
  let target = 0;   // dove deve arrivare l'animazione
  let current = 0;  // dove si trova (ammorbidito)
  let drawnKey = -1;
  let lastValue = -1;
  let rafId = 0;

  const MOUSE_PX_PER_LOOP = 1000; // px di movimento del mouse per un'animazione completa
  const TOUCH_SCREENS_PER_LOOP = 1.3; // larghezze di schermo da scorrere col dito
  const MAX_LEAD = 0.2;  // quanto può "accumularsi" in anticipo: si ferma poco dopo il mouse
  const BLEND = 0.06;    // ultima parte dell'animazione: dissolvenza verso l'inizio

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

  const nearestLoaded = (i) => {
    if (loaded[i]) return i;
    for (let d = 1; d < FRAME_COUNT; d++) {
      if (i - d >= 0 && loaded[i - d]) return i - d;
      if (i + d < FRAME_COUNT && loaded[i + d]) return i + d;
    }
    return -1;
  };

  // Disegna l'immagine "a copertura" con un punto focale verticale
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

  const render = () => {
    const p = current - Math.floor(current);
    const idx = Math.min(FRAME_COUNT - 1, Math.round(p * (FRAME_COUNT - 1)));
    const show = nearestLoaded(idx);
    const first = nearestLoaded(0);
    const blend = p > 1 - BLEND && first !== -1 ? (p - (1 - BLEND)) / BLEND : 0;
    const key = show * 100 + Math.round(blend * 20);
    if (show !== -1 && key !== drawnKey) {
      const focus = isWide.matches ? 0.4 : 0.5;
      drawCover(ctx, frames[show], canvas.width, canvas.height, focus);
      if (blend > 0) {
        ctx.globalAlpha = blend;
        drawCover(ctx, frames[first], canvas.width, canvas.height, focus);
        ctx.globalAlpha = 1;
      }
      drawCover(actx, frames[show], ambient.width, ambient.height, 0.4);
      drawnKey = key;
      if (!stage.classList.contains('is-ready')) stage.classList.add('is-ready');
    }
    const value = Math.round(p * 100);
    if (value !== lastValue) { lastValue = value; stage.setAttribute('aria-valuenow', String(value)); }
  };

  // Ammorbidimento indipendente dalla frequenza dello schermo (60/120 Hz).
  // SMOOTH più basso = animazione più "pesante"; MAX_SPEED limita la velocità
  // (avanzamento massimo al secondo: 0.7 = almeno ~1,4 s per l'intera animazione).
  const SMOOTH = 0.06;
  const MAX_SPEED = 0.7;
  let lastTime = 0;
  const tick = (now) => {
    const dt = lastTime ? Math.min(now - lastTime, 100) : 16.7;
    lastTime = now;
    const diff = target - current;
    if (reduceMotion || Math.abs(diff) < 0.0004) {
      current = target;
      rafId = 0;
      lastTime = 0;
    } else {
      const maxStep = (MAX_SPEED * dt) / 1000;
      current += clamp(diff * (1 - Math.pow(1 - SMOOTH, dt / 16.7)), -maxStep, maxStep);
      rafId = requestAnimationFrame(tick);
    }
    render();
  };
  const kick = () => { if (!rafId) rafId = requestAnimationFrame(tick); };

  // Avanza sempre in avanti, senza accumulare troppo anticipo
  const advance = (amount) => {
    target = Math.min(target + amount, current + MAX_LEAD);
    kick();
  };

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

  const sizeCanvas = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(stage.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(stage.clientHeight * dpr));
    ambient.width = 48;
    ambient.height = 48;
    drawnKey = -1;
    render();
  };

  // Mouse: conta la strada percorsa in qualsiasi direzione
  let lastMouse = null;
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    if (lastMouse) {
      const dist = Math.hypot(e.clientX - lastMouse.x, e.clientY - lastMouse.y);
      if (dist < 200) advance(dist / MOUSE_PX_PER_LOOP);
    }
    lastMouse = { x: e.clientX, y: e.clientY };
  });
  stage.addEventListener('pointerleave', () => { lastMouse = null; });

  // Dito: conta solo lo spostamento orizzontale (verso destra o sinistra)
  let touchX = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') touchX = e.clientX;
  });
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || touchX === null) return;
    advance(Math.abs(e.clientX - touchX) / (stage.clientWidth * TOUCH_SCREENS_PER_LOOP));
    touchX = e.clientX;
  });
  ['pointerup', 'pointercancel'].forEach((type) => stage.addEventListener(type, () => { touchX = null; }));

  // Tastiera: le frecce fanno avanzare l'animazione
  stage.addEventListener('keydown', (e) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    advance(0.05);
  });

  window.addEventListener('resize', sizeCanvas);
  isWide.addEventListener('change', sizeCanvas);
  if ('ResizeObserver' in window) new ResizeObserver(sizeCanvas).observe(stage);
  sizeCanvas();
  loadFrames();

  /* ---------------------------------------------------------
     Effetto "glass" sul testo della Home: una lente di vetro
     segue il mouse e ingrandisce le lettere sottostanti
     --------------------------------------------------------- */
  const zone = $('.glass-zone');
  if (zone && canHover && !reduceMotion) {
    const lens = document.createElement('div');
    lens.className = 'glass-lens';
    lens.setAttribute('aria-hidden', 'true');
    const content = document.createElement('div');
    content.className = 'glass-lens__content';
    const copy = document.createElement('div');
    Array.from(zone.childNodes).forEach((n) => copy.appendChild(n.cloneNode(true)));
    // nella copia il titolo non resta un <h1>, per non duplicare l'intestazione
    copy.querySelectorAll('h1').forEach((h) => {
      const d = document.createElement('div');
      d.className = h.className;
      d.innerHTML = h.innerHTML;
      h.replaceWith(d);
    });
    content.appendChild(copy);
    lens.appendChild(content);
    zone.appendChild(lens);

    const ZOOM = 1.32;
    let size = 0;
    let x = 0; let y = 0;    // posizione attuale (ammorbidita)
    let tx = 0; let ty = 0;  // posizione del mouse
    let show = 0; let showTarget = 0;
    let glassRaf = 0; let glassLast = 0;

    const measure = () => {
      size = lens.offsetWidth;
      copy.style.width = `${zone.clientWidth}px`;
    };

    const frame = (now) => {
      const dt = glassLast ? Math.min(now - glassLast, 64) : 16.7;
      glassLast = now;
      const k = 1 - Math.pow(1 - 0.2, dt / 16.7);
      const nx = x + (tx - x) * k;
      const ny = y + (ty - y) * k;
      const vx = (nx - x) / dt;
      const vy = (ny - y) / dt;
      x = nx; y = ny;
      show += (showTarget - show) * (1 - Math.pow(1 - 0.16, dt / 16.7));

      // leggera deformazione "liquida" nella direzione del movimento
      const stretch = Math.min(Math.hypot(vx, vy) * 0.09, 0.12);
      const angle = (Math.atan2(vy, vx) * 180) / Math.PI;
      const sc = 0.6 + 0.4 * show;
      lens.style.transform = `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg) scale(${((1 + stretch) * sc).toFixed(3)}, ${((1 - stretch) * sc).toFixed(3)}) rotate(${(-angle).toFixed(1)}deg)`;
      lens.style.opacity = show.toFixed(3);

      // copia del testo allineata all'originale e ingrandita attorno al centro della lente
      content.style.transform = `translate3d(${(size / 2 - x).toFixed(1)}px, ${(size / 2 - y).toFixed(1)}px, 0)`;
      copy.style.transformOrigin = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      copy.style.transform = `scale(${ZOOM})`;

      const busy = Math.abs(tx - x) > 0.1 || Math.abs(ty - y) > 0.1 || Math.abs(showTarget - show) > 0.004;
      if (busy) {
        glassRaf = requestAnimationFrame(frame);
      } else {
        glassRaf = 0;
        glassLast = 0;
        if (!showTarget) lens.style.visibility = 'hidden';
      }
    };
    const kick = () => { if (!glassRaf) glassRaf = requestAnimationFrame(frame); };

    const pointAt = (e) => {
      const r = zone.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
    };
    zone.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      measure();
      pointAt(e);
      if (show < 0.05) { x = tx; y = ty; }
      showTarget = 1;
      lens.style.visibility = 'visible';
      zone.classList.add('is-glass');
      kick();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      pointAt(e);
      kick();
    });
    const hideLens = () => {
      showTarget = 0;
      zone.classList.remove('is-glass');
      kick();
    };
    zone.addEventListener('pointerleave', hideLens);
    window.addEventListener('scroll', () => { if (showTarget) hideLens(); }, { passive: true });
    window.addEventListener('resize', measure);
  }

  /* ---------------------------------------------------------
     Header solido + bottone WhatsApp flottante
     --------------------------------------------------------- */
  const fab = $('#fab');
  const onScroll = () => {
    const y = window.scrollY;
    header.classList.toggle('is-solid', y > hero.offsetHeight - header.offsetHeight - 10);
    fab.classList.toggle('is-visible', y > hero.offsetHeight * 0.6);
    hero.classList.toggle('is-scrolled', y > 40);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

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
