/* ==========================================================================
   MANDY — Subtle Ambient Emblem Glow (Light & Dark aware)
   ========================================================================== */

(function (global) {
  function initOrb(canvasId, stageId) {
    const canvas = document.getElementById(canvasId);
    const stage = document.getElementById(stageId);
    if (!canvas || !stage) return null;

    const ctx = canvas.getContext('2d');
    const prefersReduced =
      global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    const size = 80;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    let rafId = null;
    let running = true;
    let t = 0;

    function isLight() {
      return document.documentElement.getAttribute('data-theme') === 'light';
    }

    function renderFrame() {
      const light = isLight();
      ctx.clearRect(0, 0, size, size);

      const pulse = 0.5 + 0.5 * Math.sin(t * 1.4);
      const grad = ctx.createRadialGradient(
        size * 0.5,
        size * 0.5,
        2,
        size * 0.5,
        size * 0.5,
        size * 0.55
      );

      if (light) {
        grad.addColorStop(0, `rgba(79, 70, 229, ${0.14 + pulse * 0.06})`);
        grad.addColorStop(0.6, `rgba(99, 102, 241, ${0.05 + pulse * 0.03})`);
        grad.addColorStop(1, 'rgba(79, 70, 229, 0)');
      } else {
        grad.addColorStop(0, `rgba(99, 102, 241, ${0.22 + pulse * 0.08})`);
        grad.addColorStop(0.6, `rgba(79, 70, 229, ${0.08 + pulse * 0.04})`);
        grad.addColorStop(1, 'rgba(99, 102, 241, 0)');
      }

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    function loop() {
      if (!running) return;
      t += 0.025;
      renderFrame();
      rafId = global.requestAnimationFrame(loop);
    }

    renderFrame();
    if (!prefersReduced) {
      loop();
    }

    return {
      repaint: renderFrame,
      pause() {
        running = false;
        if (rafId) global.cancelAnimationFrame(rafId);
        rafId = null;
      },
      resume() {
        renderFrame();
        if (prefersReduced || running) return;
        running = true;
        loop();
      }
    };
  }

  global.NexaOrb = { init: initOrb };
})(window);
