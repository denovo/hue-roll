export function setupFullscreen() {
  const root = document.documentElement;
  const toggle = document.getElementById('view-toggle');
  let firstRoll = true;
  let awaitingRelease = false;
  let pending = false;

  function setView(active) {
    root.classList.toggle('play-view', active);
    const label = active ? 'Exit fullscreen' : 'Enter fullscreen';
    toggle.title = active ? `${label} (Esc)` : label;
    toggle.setAttribute('aria-label', label);
    toggle.querySelector('span').textContent = active ? 'Exit' : 'Fullscreen';
    window.scrollTo(0, 0);
  }

  async function enter() {
    firstRoll = false;
    setView(true);
    if (!document.fullscreenEnabled || document.fullscreenElement || pending) return;
    pending = true;
    try {
      await root.requestFullscreen();
      if (!root.classList.contains('play-view') && document.fullscreenElement) exit();
    } catch {
      // The viewport layout also works in browsers without native fullscreen permission.
    } finally {
      pending = false;
    }
  }

  function exit() {
    firstRoll = false;
    setView(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => setView(!!document.fullscreenElement));
  }

  toggle.addEventListener('click', () => root.classList.contains('play-view') ? exit() : enter());
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) exit();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && root.classList.contains('play-view') && !document.querySelector('dialog[open]')) exit();
  });

  // Touch browsers grant transient activation on release, after the swipe has begun.
  const board = document.getElementById('board');
  board.addEventListener('pointerup', (event) => {
    if (awaitingRelease && firstRoll && event.isPrimary && event.button === 0) enter();
    awaitingRelease = false;
  });
  board.addEventListener('pointercancel', () => { awaitingRelease = false; });
  return () => {
    if (!firstRoll) return;
    if (navigator.userActivation?.isActive !== false) enter();
    else awaitingRelease = true;
  };
}
