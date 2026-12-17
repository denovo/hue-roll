import { createBoard } from './board.js';
import { COLORS, DIRECTIONS, RECIPES, STARTER, makeBoard, roll, startPlayer } from './rules.js';

const lessons = [
  {
    title: 'One swipe, one roll',
    copy: 'Swipe up, down, left or right to roll one square. Start in endless Zen, or choose Rush or Puzzle above the board.',
    moves: ['down'],
    tip: 'You can also tap a neighbouring square or use the arrow keys. Watch the gold star roll onto the top.',
  },
  {
    title: 'Solid tile? Match the top.',
    copy: 'Roll right onto the solid Aqua tile. The waves on the cube end up on top, matching the tile for 100 points.',
    moves: ['right'],
    pair: ['aqua', 'aqua'],
    tip: 'A glowing outline means you can score in one roll. Miss a match? Roll away and approach from another side.',
  },
  {
    title: 'Stripes? Use the bottom.',
    copy: 'Roll up onto the striped Iris tile. The Gold face touches the tile underneath the cube, making Moonstone for 150 points.',
    moves: ['up'],
    pair: ['gold', 'iris'],
    tip: 'Check the Colour Lab recipes: the first symbol goes on the bottom, the second is the striped tile.',
  },
  {
    title: 'Link them for a combo',
    copy: 'Make a blend within three rolls after a match for 75 extra points. Each tile scores only once.',
    moves: ['right', 'left', 'up'],
    tip: 'Try right → left → up. In Zen and Rush, scoring again within six rolls doubles the second score. Chain five scores for Flow.',
  },
];

export function setupTour() {
  const dialog = document.getElementById('tour');
  const title = document.getElementById('tour-title');
  const caption = document.getElementById('tour-caption');
  const next = document.getElementById('tour-next');
  const back = document.getElementById('tour-back');
  const repeat = document.getElementById('tour-repeat');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const demo = createBoard(document.getElementById('tour-board'), { demo: true });
  let index = 0;
  let timeout;

  function stop() {
    clearTimeout(timeout);
    demo.clearReward();
    demo.placeCube(startPlayer());
  }

  function play() {
    stop();
    const { moves } = lessons[index];
    const still = document.documentElement.dataset.ambientMotion === 'off';
    repeat.hidden = still;
    // Keep just the targets used in this example, at their real opening positions.
    const board = makeBoard(STARTER).map(({ id, x, y, kind, color }) =>
      (moves.includes('right') && color === 'aqua') || (moves.includes('up') && kind === 'mix' && color === 'iris')
        ? { id, x, y, kind, color } : { id, x, y });

    function frame(player, step) {
      const direction = moves[step];
      const target = direction && roll(board, player, direction);
      const lights = new Map();
      if (target?.event) lights.set(target.event.tile, target.event);
      demo.drawTiles(board, player, null, Boolean(target), lights);
      if (!target) {
        demo.placeCube(player);
        const face = COLORS[player.faces.top];
        const blend = RECIPES[player.event?.recipe];
        caption.textContent = moves.length > 1 ? 'Match + blend · +75 bonus'
          : blend ? `${COLORS[blend.face].mark} Gold underneath · +${player.score}`
          : `${face.mark} ${face.name} on top${player.score ? ` · +${player.score}` : ''}`;
        return;
      }
      if (still) {
        frame(target, step + 1);
        return;
      }
      caption.textContent = `${DIRECTIONS[direction].arrow} Roll ${direction}${player.score ? ` · ${player.score} points` : ''}`;
      timeout = setTimeout(() => {
        demo.animateRoll(player, target, direction, () => {
          if (target.event) demo.showReward(board[target.event.tile], target.event);
          frame(target, step + 1);
        });
      }, step === 0 ? 950 : 700);
    }
    frame(startPlayer(), 0);
  }

  function showStep(step) {
    index = step;
    const lesson = lessons[index];
    document.getElementById('tour-progress').textContent = `How to play · ${index + 1} / ${lessons.length}`;
    title.textContent = lesson.title;
    document.getElementById('tour-copy').textContent = lesson.copy;
    document.getElementById('tour-tip').textContent = lesson.tip;
    const pair = document.getElementById('tour-pair');
    pair.replaceChildren();
    if (lesson.pair) {
      const blend = lesson.pair[0] !== lesson.pair[1];
      lesson.pair.forEach((name, i) => {
        const chip = document.createElement('span');
        chip.className = blend && i ? 'swatch well' : 'swatch';
        chip.style.setProperty('--paint', COLORS[name].paint);
        chip.textContent = COLORS[name].mark;
        const label = i ? (blend ? 'Striped tile' : 'Solid tile') : (blend ? 'Bottom' : 'Top');
        pair.append(chip, label);
        if (!i) pair.append(blend ? ' + ' : ' = ');
      });
    }
    back.disabled = index === 0;
    next.textContent = index === lessons.length - 1 ? 'Play' : 'Next';
    dialog.scrollTop = 0;
    play();
  }

  function open() {
    showStep(0);
    dialog.showModal();
  }

  next.addEventListener('click', () => {
    if (index === lessons.length - 1) dialog.close();
    else showStep(index + 1);
  });
  back.addEventListener('click', () => showStep(index - 1));
  repeat.addEventListener('click', play);
  document.getElementById('tour-skip').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', stop);
  reduced.addEventListener('change', () => {
    if (dialog.open) play();
  });
  document.getElementById('tour-restart').addEventListener('click', () => {
    document.getElementById('help').close();
    open();
  });
  return dialog;
}
