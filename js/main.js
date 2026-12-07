/* =========================================================
   INTEGRA DISTRIBUIÇÃO — Caso 1
   Motor de apresentação full-screen (rolo, toque, teclado)
   ========================================================= */
(function () {
  'use strict';

  /* ---------- Elementos ---------- */
  var deck = document.getElementById('deck');
  var sections = Array.prototype.slice.call(deck.querySelectorAll('.section'));
  var TOTAL = sections.length;

  var curEl = document.getElementById('cur');
  var counterFill = document.getElementById('counterFill');
  var topFill = document.getElementById('topFill');
  var prevBtn = document.getElementById('prev');
  var nextBtn = document.getElementById('next');
  var burger = document.getElementById('burger');
  var liveEl = document.getElementById('live');
  var loaderFill = document.getElementById('loaderFill');

  var dots = Array.prototype.slice.call(document.querySelectorAll('.dots button'));
  var goBtns = Array.prototype.slice.call(document.querySelectorAll('[data-go]'));
  var parEls = Array.prototype.slice.call(document.querySelectorAll('[data-par]'));

  /* ---------- Preferências ---------- */
  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mqCoarse = window.matchMedia('(pointer: coarse)');
  var reduce = mqReduce.matches;
  var LOCK_MS = reduce ? 80 : 900;
  var NAMES = ['Capa', 'Introdução', 'Objetivos', 'Desenvolvimento', 'Ferramentas', 'Resultados'];

  if (mqReduce.addEventListener) {
    mqReduce.addEventListener('change', function (e) {
      reduce = e.matches;
      LOCK_MS = reduce ? 80 : 900;
    });
  }

  /* ---------- Estado ---------- */
  var index = -1;
  var locked = true;
  var leaving = null;
  var pending = null;

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clamp(n, a, b) { return n < a ? a : (n > b ? b : n); }

  /* =========================================================
     Navegação central
     ========================================================= */
  function go(target, opts) {
    opts = opts || {};
    target = clamp(target | 0, 0, TOTAL - 1);

    if (target === index) {
      if (opts.focus && sections[target]) sections[target].focus({ preventScroll: true });
      return;
    }
    if (locked) {
      if (opts.queue) pending = target;   /* clique explícito entra na fila */
      return;
    }

    var dir = target > index ? 1 : -1;
    var from = index >= 0 ? sections[index] : null;
    var to = sections[target];

    locked = true;

    to.style.setProperty('--enter', String(dir));
    to.classList.remove('is-leaving');

    if (from) {
      from.style.setProperty('--leave', String(dir));
      from.classList.remove('is-active');
      from.classList.add('is-leaving');
      leaving = from;
    }

    to.classList.add('is-active');
    try { to.scrollTop = 0; } catch (e) { /* noop */ }

    index = target;
    syncChrome();
    runCounters(to);

    if (opts.focus) {
      window.setTimeout(function () {
        try { to.focus({ preventScroll: true }); } catch (e) { /* noop */ }
      }, reduce ? 10 : 260);
    }

    window.setTimeout(function () {
      if (leaving) {
        leaving.classList.remove('is-leaving');
        leaving.style.removeProperty('--leave');
        leaving = null;
      }
      locked = false;
      if (pending !== null) {
        var p = pending;
        pending = null;
        if (p !== index) go(p, { queue: true });
      }
    }, LOCK_MS);
  }

  /* =========================================================
     Chrome: contador, barras, dots, tema
     ========================================================= */
  function syncChrome() {
    var s = sections[index];
    document.body.dataset.theme = s.dataset.theme || 'light';

    curEl.textContent = pad(index + 1);

    var ratio = (index + 1) / TOTAL;
    counterFill.style.transform = 'scaleX(' + ratio + ')';
    topFill.style.width = (ratio * 100) + '%';

    dots.forEach(function (d, i) {
      var on = i === index;
      d.classList.toggle('is-current', on);
      if (on) { d.setAttribute('aria-current', 'true'); } else { d.removeAttribute('aria-current'); }
    });

    goBtns.forEach(function (b) {
      var t = parseInt(b.getAttribute('data-go'), 10);
      b.classList.toggle('is-current', t === index);
    });

    prevBtn.disabled = index <= 0;
    nextBtn.disabled = index >= TOTAL - 1;

    if (liveEl) liveEl.textContent = 'Página ' + (index + 1) + ' de ' + TOTAL + ' — ' + NAMES[index];
  }

  /* =========================================================
     Contadores animados
     ========================================================= */
  var nf = new Intl.NumberFormat('pt-BR');

  function runCounters(sec) {
    var els = sec.querySelectorAll('[data-count]');
    Array.prototype.forEach.call(els, function (el) {
      var target = parseFloat(el.getAttribute('data-count')) || 0;
      if (el._raf) { cancelAnimationFrame(el._raf); el._raf = null; }

      if (reduce) { el.textContent = nf.format(target); return; }

      var dur = 1150;
      var t0 = null;
      function step(now) {
        if (t0 === null) t0 = now;
        var t = Math.min(1, (now - t0) / dur);
        var eased = 1 - Math.pow(1 - t, 3);
        el.textContent = nf.format(Math.round(target * eased));
        if (t < 1) { el._raf = requestAnimationFrame(step); } else { el._raf = null; }
      }
      el._raf = requestAnimationFrame(step);
    });
  }

  /* =========================================================
     Rolo do mouse / trackpad (com bloqueio na transição)
     ========================================================= */
  var wheelAcc = 0;
  var wheelTimer = null;
  var THRESHOLD = 46;

  function atBoundary(sec, dir) {
    /* true quando a seção não pode rolar mais na direção indicada */
    if (sec.scrollHeight - sec.clientHeight <= 4) return true;
    if (dir > 0) return sec.scrollTop + sec.clientHeight >= sec.scrollHeight - 2;
    return sec.scrollTop <= 2;
  }

  function onWheel(e) {
    if (document.body.classList.contains('menu-open')) return;
    if (e.ctrlKey) return;                    /* preserva zoom do navegador */

    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= window.innerHeight;
    if (!dy) return;

    e.preventDefault();
    if (locked) return;

    var dir = dy > 0 ? 1 : -1;
    var sec = sections[index];
    if (!sec) return;

    /* conteúdo ainda rolando por dentro: rolagem interna própria,
       assim funciona com o ponteiro sobre qualquer elemento fixo */
    if (!atBoundary(sec, dir)) {
      sec.scrollTop += dy;
      return;
    }

    /* na borda: acumula e troca de página (evita pular várias de uma vez) */
    wheelAcc += dy;
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(function () { wheelAcc = 0; }, 190);

    if (Math.abs(wheelAcc) >= THRESHOLD) {
      wheelAcc = 0;
      go(index + dir);
    }
  }
  window.addEventListener('wheel', onWheel, { passive: false });

  /* =========================================================
     Toque / gestos (touchscreen e touchpad de tela)
     ========================================================= */
  var touching = false, tY = 0, tAcc = 0;
  var SWIPE = 54;

  function onTouchStart(e) {
    if (!e.touches || e.touches.length !== 1) return;
    touching = true;
    tY = e.touches[0].clientY;
    tAcc = 0;
  }

  function onTouchMove(e) {
    if (!touching || !e.touches || e.touches.length !== 1) return;
    var newY = e.touches[0].clientY;
    var dy = tY - newY;                        /* >0 = dedo para cima = próxima */
    if (Math.abs(dy) < 3) return;

    var sec = sections[index];
    if (!sec) return;

    var dir = dy > 0 ? 1 : -1;
    var inSec = sec.contains(e.target);
    var boundary = atBoundary(sec, dir);

    /* toque iniciado dentro da seção e há conteúdo: rolagem nativa (com inércia) */
    if (inSec && !boundary) { tY = newY; return; }

    e.preventDefault();
    tY = newY;
    if (locked) return;

    /* toque sobre elemento fixo: rola a seção manualmente */
    if (!boundary) { sec.scrollTop += dy; return; }

    /* na borda: acumula o gesto e troca de página */
    tAcc += dy;
    if (Math.abs(tAcc) >= SWIPE) {
      tAcc = 0;
      go(index + dir);
    }
  }

  function onTouchEnd() { touching = false; tAcc = 0; }

  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: false });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });

  /* =========================================================
     Teclado
     ========================================================= */
  window.addEventListener('keydown', function (e) {
    if (document.body.classList.contains('menu-open')) {
      if (e.key === 'Escape') closeMenu();
      return;
    }

    var k = e.key;
    var interactive = e.target && e.target.closest && e.target.closest('button, a, input, textarea, select');

    if (k === 'ArrowDown' || k === 'PageDown') { e.preventDefault(); go(index + 1, { focus: true }); }
    else if (k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); go(index - 1, { focus: true }); }
    else if (k === 'ArrowRight') { go(index + 1, { focus: true }); }
    else if (k === 'ArrowLeft') { go(index - 1, { focus: true }); }
    else if (k === 'Home') { e.preventDefault(); go(0, { focus: true }); }
    else if (k === 'End') { e.preventDefault(); go(TOTAL - 1, { focus: true }); }
    else if (k === ' ' || k === 'Spacebar') {
      if (interactive) return;            /* deixa o botão focado ser acionado */
      e.preventDefault();
      go(index + (e.shiftKey ? -1 : 1), { focus: true });
    }
    else if (k === 'Escape') { closeMenu(); }
  });

  /* =========================================================
     Cliques: menu, dots, botões, data-go
     ========================================================= */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-go]') : null;
    if (!btn) return;
    e.preventDefault();
    var t = parseInt(btn.getAttribute('data-go'), 10);
    if (isNaN(t)) return;
    closeMenu();
    go(t, { focus: true, queue: true });
  });

  prevBtn.addEventListener('click', function () { go(index - 1, { focus: true, queue: true }); });
  nextBtn.addEventListener('click', function () { go(index + 1, { focus: true, queue: true }); });

  /* Menu mobile */
  function openMenu() {
    document.body.classList.add('menu-open');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Fechar menu');
  }
  function closeMenu() {
    if (!document.body.classList.contains('menu-open')) return;
    document.body.classList.remove('menu-open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Abrir menu');
  }
  burger.addEventListener('click', function () {
    if (document.body.classList.contains('menu-open')) closeMenu();
    else openMenu();
  });

  /* =========================================================
     Parallax discreto do ponteiro
     ========================================================= */
  var px = 0, py = 0, parRaf = null;

  function applyParallax() {
    parRaf = null;
    for (var i = 0; i < parEls.length; i++) {
      var el = parEls[i];
      var depth = parseFloat(el.getAttribute('data-par')) || 8;
      el.style.setProperty('--px', (-px * depth).toFixed(2) + 'px');
      el.style.setProperty('--py', (-py * depth).toFixed(2) + 'px');
    }
  }

  function onPointerMove(e) {
    if (reduce || mqCoarse.matches) return;
    px = (e.clientX / window.innerWidth - 0.5) * 2;
    py = (e.clientY / window.innerHeight - 0.5) * 2;
    if (parRaf === null) parRaf = window.requestAnimationFrame(applyParallax);
  }
  window.addEventListener('mousemove', onPointerMove, { passive: true });

  /* =========================================================
     Carregamento inicial
     ========================================================= */
  var booted = false;

  function boot() {
    if (booted) return;
    booted = true;

    if (loaderFill) loaderFill.style.width = '100%';

    window.setTimeout(function () {
      document.body.classList.add('is-loaded');
      window.setTimeout(function () {
        locked = false;
        go(0);
      }, reduce ? 30 : 360);
    }, reduce ? 60 : 340);
  }

  /* barra de progresso do loader enquanto a página carrega */
  var fakeProgress = 0;
  var fillTimer = window.setInterval(function () {
    if (!loaderFill || booted) { window.clearInterval(fillTimer); return; }
    fakeProgress = Math.min(94, fakeProgress + 6 + Math.random() * 14);
    loaderFill.style.width = fakeProgress + '%';
  }, 150);

  if (document.readyState === 'complete') {
    window.setTimeout(boot, 900);
  } else {
    window.addEventListener('load', function () { window.setTimeout(boot, 550); });
  }
  window.setTimeout(boot, 4200);   /* teto de segurança */

  /* primeira pintura: tema padrão antes do boot */
  document.body.dataset.theme = 'dark';

})();
