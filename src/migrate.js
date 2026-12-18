// Storage belongs to the origin. Bring existing players across when they
// open an old bookmark, without sending their scores to the server.
const previous = 'https://hue-roll.pete-richardson82.workers.dev';
const current = 'https://pipiro.pete-richardson82.workers.dev';
const settings = ['sound', 'music', 'ambient-motion', 'collection-v1'];
const transfer = '#pipiro-save=';

if (location.origin === previous) {
  const target = new URL(location.search || '/', current);
  try {
    const values = settings.map(key => localStorage.getItem(`hue-roll-${key}`));
    if (values.some(Boolean)) target.hash = transfer + encodeURIComponent(JSON.stringify(values));
  } catch { /* Private browsing can block storage. */ }
  location.replace(target.href);
} else {
  const restoring = location.origin === current && location.hash.startsWith(transfer);
  const hash = location.hash;
  if (restoring) history.replaceState(null, '', location.pathname + location.search);
  try {
    const values = restoring && document.referrer.startsWith(`${previous}/`)
      ? JSON.parse(decodeURIComponent(hash.slice(transfer.length)))
      : settings.map(key => localStorage.getItem(`hue-roll-${key}`));
    settings.forEach((key, index) => {
      const name = `pipiro-${key}`;
      if (typeof values[index] === 'string' && localStorage.getItem(name) === null) {
        localStorage.setItem(name, values[index]);
      }
    });
  } catch { /* Pipiro also works without saved settings. */ }
}
