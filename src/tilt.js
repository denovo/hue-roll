export function setupTilt(board, button, status) {
  const sensor = window.DeviceOrientationEvent;
  if (!sensor || !window.isSecureContext || !matchMedia('(any-pointer: coarse)').matches) return;

  const cube = board.parentElement.querySelector('.roll-layer');
  const rad = Math.PI / 180;
  let enabled = false, origin, timeout, messageTimer, frame;
  let x = 0, y = 0, targetX = 0, targetY = 0;

  function paint() {
    x += (targetX - x) * .14;
    y += (targetY - y) * .14;
    // Both SVGs share a centre. Keep the controls and background stationary.
    const transform = `perspective(850px) translate3d(${x}px,${y}px,0) rotateX(${-y}deg) rotateY(${x}deg)`;
    board.style.transform = cube.style.transform = transform;
    frame = Math.hypot(x - targetX, y - targetY) > .01 ? requestAnimationFrame(paint) : 0;
  }

  function orient({ beta, gamma }) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    clearTimeout(timeout);
    // Gravity in screen coordinates stays continuous when Euler angles wrap.
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
    const side = Math.sin(gamma * rad) * Math.cos(beta * rad);
    const forward = Math.sin(beta * rad);
    const u = side * Math.cos(angle) + forward * Math.sin(angle);
    const v = forward * Math.cos(angle) - side * Math.sin(angle);
    origin ??= { u, v };
    const dx = u - origin.u, dy = v - origin.v;
    const distance = Math.hypot(dx, dy);
    // Ignore hand tremor and ease into a three-degree maximum.
    const scale = distance < .018 ? 0 : 3 * Math.tanh((distance - .018) * 4) / distance;
    targetX = dx * scale;
    targetY = dy * scale;
    if (!frame && Math.hypot(x - targetX, y - targetY) > .025) frame = requestAnimationFrame(paint);
  }

  function reset() {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    window.removeEventListener('deviceorientation', orient);
    origin = null;
    frame = x = y = targetX = targetY = 0;
    board.style.transform = cube.style.transform = '';
    if (enabled && !document.hidden) {
      window.addEventListener('deviceorientation', orient);
      timeout = setTimeout(() => setTilt(false, 'No motion detected. Check motion access and try again.'), 3500);
    }
  }

  function setTilt(on, message = '') {
    enabled = on;
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'Tilt on' : 'Tilt';
    clearTimeout(messageTimer);
    status.textContent = message;
    if (message) messageTimer = setTimeout(() => { status.textContent = ''; }, 5000);
    reset();
  }

  button.hidden = false;
  button.addEventListener('click', async () => {
    if (enabled) return setTilt(false);
    button.disabled = true;
    try {
      if (sensor.requestPermission && await sensor.requestPermission() !== 'granted') {
        return setTilt(false, 'Allow motion access in your browser to use Tilt.');
      }
      setTilt(true);
    } catch {
      setTilt(false, 'Tilt unavailable. Check motion access and try again.');
    } finally {
      button.disabled = false;
    }
  });
  document.addEventListener('visibilitychange', reset);
  if (screen.orientation) screen.orientation.addEventListener('change', reset);
  else window.addEventListener('orientationchange', reset);
}
