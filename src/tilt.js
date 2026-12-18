export function setupTilt(board, button, status) {
  const orientation = window.DeviceOrientationEvent;
  const motion = window.DeviceMotionEvent;
  const permission = orientation?.requestPermission ? orientation : motion;
  const meter = document.getElementById('tilt-meter');
  const hint = status.textContent;
  if (!window.isSecureContext || (!orientation && !motion)) {
    button.disabled = true;
    status.textContent = 'This browser doesn’t support tilt. Open Pipiro in Safari or Chrome on your phone.';
    return;
  }

  const cube = board.parentElement.querySelector('.roll-layer');
  const rad = Math.PI / 180;
  let enabled = false, origin, timeout, frame, source;
  let x = 0, y = 0, targetX = 0, targetY = 0;

  function paint() {
    x += (targetX - x) * .14;
    y += (targetY - y) * .14;
    // Both SVGs share a centre. Keep the controls and background stationary.
    const transform = `perspective(560px) translate3d(${x * 2}px,${y * 2}px,0) rotateX(${-y}deg) rotateY(${x}deg)`;
    board.style.transform = cube.style.transform = transform;
    meter.firstElementChild.style.transform = `translate(${x * 5}px,${y * 5}px)`;
    frame = Math.hypot(x - targetX, y - targetY) > .01 ? requestAnimationFrame(paint) : 0;
  }

  function orient({ beta, gamma }) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    const cos = Math.cos(beta * rad);
    sample('orientation', Math.sin(gamma * rad) * cos, Math.sin(beta * rad), Math.cos(gamma * rad) * cos);
  }

  function accelerate({ accelerationIncludingGravity: g }) {
    if (!g || ![g.x, g.y, g.z].every(Number.isFinite)) return;
    const length = Math.hypot(g.x, g.y, g.z);
    if (length < 7 || length > 13) return;
    sample('motion', -g.x / length, g.y / length, g.z / length);
  }

  function sample(kind, side, forward, depth) {
    // Use one stream per calibration so differing sensor conventions can't cause jumps.
    if (source && source !== kind) return;
    const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
    const u = side * Math.cos(angle) + forward * Math.sin(angle);
    const v = forward * Math.cos(angle) - side * Math.sin(angle);
    if (!origin) {
      clearTimeout(timeout);
      source = kind;
      origin = { u, v, depth };
      meter.hidden = false;
      status.textContent = 'Sensor connected. Tip your phone to move the dot, then close Settings to play.';
      return;
    }
    // Project onto the plane tangent to the starting gravity vector. Depth
    // carries almost all the forward/back movement when the phone is upright.
    const length = Math.hypot(origin.v, origin.depth);
    // When balanced on a side edge, use the other two axes directly.
    const dx = length < .05 ? origin.u * (origin.depth - depth)
      : length * u - origin.u * (origin.v * v + origin.depth * depth) / length;
    const dy = length < .05 ? v - origin.v : (origin.depth * v - origin.v * depth) / length;
    const distance = Math.hypot(dx, dy);
    // Ignore hand tremor and ease into a three-degree maximum.
    const scale = distance < .009 ? 0 : 3 * Math.tanh((distance - .009) * 6) / distance;
    targetX = dx * scale;
    targetY = dy * scale;
    if (!frame && Math.hypot(x - targetX, y - targetY) > .025) frame = requestAnimationFrame(paint);
  }

  function reset() {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    window.removeEventListener('deviceorientation', orient);
    window.removeEventListener('devicemotion', accelerate);
    source = origin = null;
    meter.hidden = true;
    meter.firstElementChild.style.transform = '';
    frame = x = y = targetX = targetY = 0;
    board.style.transform = cube.style.transform = '';
    if (enabled && !document.hidden) {
      status.textContent = 'Waiting for your phone’s motion sensor…';
      if (orientation) window.addEventListener('deviceorientation', orient);
      timeout = setTimeout(() => {
        window.addEventListener('devicemotion', accelerate);
        timeout = setTimeout(() => setTilt(false, 'No sensor readings. Open Pipiro directly in Safari or Chrome and allow motion access.'), 3200);
      }, orientation ? 650 : 0);
    }
  }

  function setTilt(on, message = hint) {
    enabled = on;
    button.setAttribute('aria-pressed', String(on));
    status.textContent = message;
    status.classList.toggle('error', message !== hint);
    reset();
  }

  button.addEventListener('click', async () => {
    if (enabled) return setTilt(false);
    button.disabled = true;
    try {
      if (permission?.requestPermission && await permission.requestPermission() !== 'granted') {
        return setTilt(false, 'Motion access is blocked. Allow it in your browser’s site settings, then turn on Board tilt.');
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
