import test from 'node:test';
import assert from 'node:assert/strict';
import { decoder, melody } from './tune.js';

function receive(notes, rate = 48000) {
  const decode = decoder();
  const step = rate / 2048;
  const result = [];
  for (const hz of notes) {
    const peak = Math.round(hz / step) * step;
    for (const sample of [0, 440, peak, peak, peak, peak, 0]) {
      const code = decode(sample);
      if (code) result.push(code);
    }
  }
  return result;
}

test('room melodies tolerate FFT rounding, repeated characters and brief noise', () => {
  for (const rate of [44100, 48000]) {
    for (const code of ['AAAAAA', '999999', 'PPR234', 'B7YZ2Q']) {
      assert.deepEqual(receive(melody(code), rate), [code]);
    }
  }
});

test('a partial or corrupted tune never joins, and a replay recovers', () => {
  const notes = melody('PPR234');
  const corrupt = [...notes];
  corrupt[2] = 784;
  assert.deepEqual(receive(corrupt), []);
  assert.deepEqual(receive([...notes.slice(0, 7), ...notes]), ['PPR234']);
});
