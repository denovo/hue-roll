import { DIRECTIONS, SIZE, START_FACES } from './rules.js';

export const SIDES = {
  top: { normal: [0, 0, 1], across: [1, 0, 0], down: [0, 1, 0] },
  bottom: { normal: [0, 0, -1], across: [1, 0, 0], down: [0, -1, 0] },
  up: { normal: [0, -1, 0], across: [-1, 0, 0], down: [0, 0, -1] },
  down: { normal: [0, 1, 0], across: [1, 0, 0], down: [0, 0, -1] },
  left: { normal: [-1, 0, 0], across: [0, 1, 0], down: [0, 0, -1] },
  right: { normal: [1, 0, 0], across: [0, -1, 0], down: [0, 0, -1] },
};

const yaw = 25 * Math.PI / 180;
const pitch = Math.PI / 4;
const distance = 24;
const right = [Math.cos(yaw), -Math.sin(yaw), 0];
const down = [Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.sin(pitch), -Math.cos(pitch)];
const depth = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];
export const CAMERA = depth.map((component) => component * distance);
export const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const halfBoard = (SIZE - 1) / 2;

export const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
export const onBoard = (x, y, z = 0) => [x - halfBoard, y - halfBoard, z];

export function project(point) {
  const scale = 51 * distance / (distance - dot(point, depth));
  return [280 + scale * dot(point, right), 204 + scale * dot(point, down)];
}

function orient(faces) {
  const normals = Object.fromEntries(Object.entries(faces).map(([side, color]) => [color, SIDES[side].normal]));
  const basis = [normals[START_FACES.right], normals[START_FACES.down], normals[START_FACES.top]];
  return ([x, y, z]) => basis[0].map((component, index) => x * component + y * basis[1][index] + z * basis[2][index]);
}

export function diePose(player, direction, progress = 0) {
  const align = orient(player.faces);
  const [x, y] = onBoard(player.x, player.y);
  const step = DIRECTIONS[direction] ?? { x: 0, y: 0 };
  const pivotX = step.x / 2;
  const pivotY = step.y / 2;
  const angle = progress * Math.PI / 2;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const rotate = ([px, py, pz]) => step.x
    ? [px * cos + step.x * pz * sin, py, pz * cos - step.x * px * sin]
    : [px, py * cos + step.y * pz * sin, pz * cos - step.y * py * sin];
  return {
    normal: (vector) => rotate(align(vector)),
    point(vector) {
      // The forward bottom edge is the pivot; its points stay planted for the whole quarter-turn.
      const [px, py, pz] = align(vector);
      const turned = rotate([px - pivotX, py - pivotY, pz + .5]);
      return [x + pivotX + turned[0], y + pivotY + turned[1], turned[2]];
    },
  };
}

export function flipPose(player, progress) {
  const align = orient(player.faces);
  const [x, y] = onBoard(player.x, player.y);
  const angle = Math.PI * progress * progress * (3 - 2 * progress);
  const c = Math.cos(angle), s = Math.sin(angle);
  // The far corner sits close to the top of the viewBox.
  const height = Math.min(1.25, .55 + .35 * player.x + .7 * player.y);
  const lift = 4 * progress * (1 - progress) * height;
  const normal = vector => {
    const [u, v, w] = align(vector);
    return [u, v * c - w * s, v * s + w * c];
  };
  return {
    normal,
    point(vector) {
      const [u, v, w] = normal(vector);
      return [x + u, y + v, .5 + lift + w];
    },
  };
}

export function spinPose(player, progress) {
  const pose = diePose(player);
  const [cx, cy] = onBoard(player.x, player.y);
  const angle = (progress - 1) * Math.PI / 2;
  const c = Math.cos(angle), s = Math.sin(angle);
  const rotate = ([x, y, z]) => [x * c - y * s, x * s + y * c, z];
  return {
    normal: vector => rotate(pose.normal(vector)),
    point(vector) {
      const [x, y, z] = pose.point(vector);
      const [u, v] = rotate([x - cx, y - cy, z]);
      return [u + cx, v + cy, z];
    },
  };
}

export function swipeDirection(player, dx, dy) {
  const start = project(onBoard(player.x, player.y));
  let best = -Infinity;
  let direction;
  for (const [name, step] of Object.entries(DIRECTIONS)) {
    const end = project(onBoard(player.x + step.x, player.y + step.y));
    const x = end[0] - start[0];
    const y = end[1] - start[1];
    const alignment = (x * dx + y * dy) / Math.hypot(x, y);
    if (alignment > best) {
      best = alignment;
      direction = name;
    }
  }
  return direction;
}
