import { interpolateRgb } from 'd3';
import { COLORS, RECIPES } from './rules.js';
import { PUZZLES, RARE, SPECIALS } from './solo.js';
import { blendPaint } from './board.js';

const key = 'hue-roll-collection-v1';
const themes = [
  { name: 'World colours', hint: 'Original palette' },
  ...RECIPES.map(({ name, face, tile }, i) => ({
    name, paint: blendPaint[i], hint: `${COLORS[face].name} underneath on striped ${COLORS[tile].name}`,
  })),
  ...RARE.map(({ name, recipe, third }) => ({
    name, paint: interpolateRgb(blendPaint[recipe], COLORS[third].paint)(.5),
    hint: `Level 3+ · Match ${COLORS[third].name}, then make ${RECIPES[recipe].name} within 3 rolls`,
  })),
];

export function setupCollection(refresh) {
  const dialog = document.getElementById('collection');
  const list = document.getElementById('theme-list');
  const guide = document.getElementById('special-guide');
  for (const { name, symbol, hint, unlock } of Object.values(SPECIALS)) {
    const row = document.createElement('p');
    row.textContent = `${symbol} ${name} · ${unlock} matches. ${hint}`;
    guide.append(row);
  }
  guide.append('From level 3, open Colour collection above the board for three-colour recipes.');
  const data = { found: [], tint: themes[0].name, best: {}, rush: 0 };
  let temporary = false;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved?.found) && saved.best) Object.assign(data, saved);
  } catch { temporary = true; }

  function save() {
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch { temporary = true; }
  }

  function render() {
    document.getElementById('collection-count').textContent = `${data.found.length} / ${themes.length - 1} discovered`;
    list.replaceChildren();
    for (const { name, paint, hint } of themes) {
      const button = document.createElement('button');
      button.disabled = Boolean(paint && !data.found.includes(name));
      button.setAttribute('aria-pressed', String(data.tint === name));
      if (paint && !button.disabled) button.style.setProperty('--tint', paint);
      const label = document.createElement('strong');
      label.textContent = name;
      button.append(label, hint);
      button.onclick = () => {
        data.tint = name;
        save();
        dialog.close();
        refresh();
      };
      list.append(button);
    }
    const records = PUZZLES.filter(p => data.best[p.name]).map(p => `${p.name}: ${data.best[p.name]} rolls`);
    document.getElementById('record-status').textContent = [
      `Rush best: ${data.rush}`, ...records, temporary ? 'Storage unavailable. Progress lasts for this visit.' : '',
    ].filter(Boolean).join(' · ');
  }
  document.getElementById('collection-button').onclick = () => {
    render();
    dialog.showModal();
  };
  return {
    get accent() { return themes.find(t => t.name === data.tint)?.paint; },
    get rush() { return data.rush; },
    best: index => data.best[PUZZLES[index].name],
    found: name => data.found.includes(name),
    discover(event) {
      if (event?.kind !== 'mix') return;
      const fresh = [RECIPES[event.recipe].name, event.rare].filter(name => name && !data.found.includes(name));
      if (!fresh.length) return;
      data.found.push(...fresh);
      save();
      if (dialog.open) render();
      return fresh.at(-1);
    },
    record(game) {
      if (game.mode === 'Rush') data.rush = Math.max(data.rush, game.player.score);
      else {
        const name = PUZZLES[game.puzzle].name;
        data.best[name] = Math.min(data.best[name] ?? Infinity, game.player.moves);
      }
      save();
      if (dialog.open) render();
    },
  };
}
