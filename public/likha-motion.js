// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
// Audited, fixed first-party progressive enhancement runtime for Preview and exported sites.
(() => {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // Smooth internal page transitions (skipped inside Preview iframe where vibe-preview.js owns navigation)
  if (!reduced && window.self === window.top) {
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('#') || /^(?:mailto:|tel:|https?:)/i.test(href)) return;
      e.preventDefault();
      document.body.classList.add('lm-page-leaving');
      setTimeout(() => { window.location.assign(href); }, 180);
    });
  }

  // Scroll-triggered reveals
  const reveals = Array.from(document.querySelectorAll('.likha-motion-scroll-reveal'));
  if (!reduced && reveals.length && 'IntersectionObserver' in window) {
    reveals.forEach(el => el.classList.add('lm-pending'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('lm-visible');
          entry.target.classList.remove('lm-pending');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach(el => io.observe(el));
  }

  // Typewriter text animation (accessible: preserves full aria-label)
  const typers = Array.from(document.querySelectorAll('.likha-motion-typewriter'));
  if (!reduced && typers.length) {
    typers.forEach((el) => {
      const full = (el.textContent || '').trim();
      if (!full) return;
      el.setAttribute('aria-label', full);
      el.textContent = '';
      el.classList.add('lm-typing');
      let i = 0;
      const step = () => {
        if (i <= full.length) {
          el.textContent = full.slice(0, i++);
          setTimeout(step, 38);
        } else {
          setTimeout(() => el.classList.remove('lm-typing'), 900);
        }
      };
      step();
    });
  }

  if (reduced) return;

  // 3D Tilt (Mouse pointer + Phone Gyroscope)
  const tilts = Array.from(document.querySelectorAll('.likha-motion-tilt'));
  tilts.forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      const ny = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      el.style.setProperty('--lm-rx', (-ny * 9).toFixed(2) + 'deg');
      el.style.setProperty('--lm-ry', (nx * 11).toFixed(2) + 'deg');
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--lm-rx', '0deg');
      el.style.setProperty('--lm-ry', '0deg');
    }, { passive: true });
  });
  if (tilts.length && 'DeviceOrientationEvent' in window && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    let baseBeta = null;
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null && e.beta == null) return;
      if (baseBeta === null && typeof e.beta === 'number') baseBeta = clamp(e.beta, 15, 75);
      const gx = typeof e.gamma === 'number' ? clamp(e.gamma / 30, -1, 1) : 0;
      const by = typeof e.beta === 'number' ? clamp((e.beta - (baseBeta || 45)) / 30, -1, 1) : 0;
      tilts.forEach((el) => {
        el.style.setProperty('--lm-rx', (-by * 8).toFixed(2) + 'deg');
        el.style.setProperty('--lm-ry', (gx * 10).toFixed(2) + 'deg');
      });
    }, { passive: true });
  }

  // Magnetic cursor pull
  document.querySelectorAll('.likha-motion-magnetic').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      const ny = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      el.style.setProperty('--lm-mx', (nx * 10).toFixed(1) + 'px');
      el.style.setProperty('--lm-my', (ny * 8).toFixed(1) + 'px');
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--lm-mx', '0px');
      el.style.setProperty('--lm-my', '0px');
    }, { passive: true });
  });

  // Cursor spotlight sheen
  document.querySelectorAll('.likha-motion-spotlight').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--lm-sx', (e.clientX - r.left).toFixed(1) + 'px');
      el.style.setProperty('--lm-sy', (e.clientY - r.top).toFixed(1) + 'px');
      el.style.setProperty('--lm-so', '1');
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--lm-so', '0');
    }, { passive: true });
  });

  // Scroll parallax depth
  const parallaxes = Array.from(document.querySelectorAll('.likha-motion-parallax'));
  if (parallaxes.length) {
    let raf = 0;
    const tick = () => {
      raf = 0;
      const vh = window.innerHeight || 800;
      parallaxes.forEach((el) => {
        const r = el.getBoundingClientRect();
        const progress = clamp((r.top + r.height * 0.5) / vh - 0.5, -1, 1);
        el.style.setProperty('--lm-py', (progress * 28).toFixed(1) + 'px');
      });
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(tick); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    tick();
  }
})();
