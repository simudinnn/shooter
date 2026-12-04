if ('serviceWorker' in navigator) {
  const workers = navigator.serviceWorker;
  let hadController = Boolean(workers.controller);
  let replacementReady = false;
  let reloading = false;

  function reloadWhenSafe() {
    if (!replacementReady || reloading || document.hidden
      || window.game?.running || window.game?._deploying
      || document.body.classList.contains('game-active')
      || document.querySelector('dialog[open]')) return;
    reloading = true;
    window.location.reload();
  }

  workers.addEventListener('controllerchange', () => {
    if (!workers.controller) return;
    if (hadController) replacementReady = true;
    hadController = true;
    reloadWhenSafe();
  });

  window.addEventListener('load', async () => {
    try {
      const registration = await workers.register('./sw.js', { scope: './', updateViaCache: 'none' });
      let lastCheck = -Infinity;
      const checkForUpdate = () => {
        if (document.hidden) return;
        reloadWhenSafe();
        const now = performance.now();
        if (reloading || now - lastCheck < 15000) return;
        lastCheck = now;
        registration.update().catch(() => {}); // Cached play still works offline.
      };
      window.addEventListener('pageshow', checkForUpdate);
      window.addEventListener('focus', checkForUpdate);
      document.addEventListener('visibilitychange', checkForUpdate);
      checkForUpdate();
    } catch (error) {
      console.warn('Offline game setup failed:', error);
    }
  }, { once: true });
}
