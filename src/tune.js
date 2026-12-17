const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// Alternating note sets keep repeated digits distinct through a phone speaker.
const notes = [784, 880, 988, 1047, 1175, 1319, 1397, 1568, 1661, 1760, 1976, 2093, 2217, 2349, 2489, 2637, 3136, 2794];
const beat = .17;

function checksum(value) {
  let crc = 0;
  for (let i = 29; i >= 0; i--) {
    const feedback = ((value >> i) ^ (crc >> 5)) & 1;
    crc = ((crc << 1) & 63) ^ (feedback ? 3 : 0);
  }
  return crc;
}

export function melody(code) {
  const value = [...code].reduce((n, c) => n * 32 + alphabet.indexOf(c), 0);
  const check = checksum(value);
  const digits = Array.from({ length: 10 }, (_, i) => (value >> (27 - 3 * i)) & 7);
  digits.push(check >> 3, check & 7);
  return [16, 17, ...digits.map((d, i) => d * 2 + i % 2)].map(i => notes[i]);
}

export function decoder() {
  let last, repeats = 0, stage = -1, value = 0, check = 0;
  return hz => {
    const note = notes.findIndex(n => Math.abs(n - hz) < 26);
    repeats = note === last ? repeats + 1 : 1;
    last = note;
    if (note < 0 || repeats !== 3) return;
    if (note === 16) {
      stage = -2;
      value = check = 0;
    } else if (note === 17 && stage === -2) {
      stage = 0;
    } else if (stage >= 0 && note < 16 && note % 2 === stage % 2) {
      if (stage < 10) value = value * 8 + (note >> 1);
      else check = check * 8 + (note >> 1);
      if (++stage !== 12) return;
      stage = -1;
      if (check === checksum(value)) {
        return Array.from({ length: 6 }, (_, i) => alphabet[(value >> (25 - 5 * i)) & 31]).join('');
      }
    }
  };
}

export function playTune(context, code) {
  const start = context.currentTime + .08;
  // Keep the lead below the decoder's band. A little third harmonic gives
  // the soft square wave its arcade sound without masking the room notes.
  const pulse = context.createPeriodicWave(
    new Float32Array(4), new Float32Array([0, 1, 0, .105]),
  );
  function note(hz, offset, length, volume, voice) {
    const at = start + offset * beat;
    const end = at + length * beat;
    const tone = context.createOscillator();
    if (voice === 'lead') tone.setPeriodicWave(pulse);
    if (voice === 'bass') tone.type = 'triangle';
    const gain = context.createGain();
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + .008);
    gain.gain.exponentialRampToValueAtTime(volume * .65, end - .025);
    gain.gain.linearRampToValueAtTime(0, end);
    tone.connect(gain).connect(context.destination);
    tone.start(at);
    tone.stop(end);
  }

  // A little call and answer in C major, with a quick pickup to the last C.
  const lead = [
    [0, 330, .8], [1, 392, .8], [2, 523, 1.5], [3.5, 392, .42],
    [4, 440, .85], [5, 523, .8], [6, 659, 1.6],
    [8, 587, .8], [9, 494, .75], [10, 392, .8], [11, 440, .4],
    [11.5, 494, .42], [12, 523, 2.8],
  ];
  for (const [at, hz, length] of lead) note(hz, at, length, .16, 'lead');
  [131, 196, 165, 220, 196, 147, 131].forEach((hz, i) => {
    note(hz, i * 2, i === 6 ? 2.8 : 1.35, .145, 'bass');
  });
  // The original six-character handshake rides above the melody like bells.
  melody(code).forEach((hz, i) => note(hz, i, .94, .062, 'code'));
  return (start - context.currentTime + 15 * beat) * 1000;
}

export function listen(context, stream, found) {
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0;
  context.createMediaStreamSource(stream).connect(analyser);
  const bins = new Float32Array(analyser.frequencyBinCount);
  const resolution = context.sampleRate / analyser.fftSize;
  const decode = decoder();
  return setInterval(() => {
    analyser.getFloatFrequencyData(bins);
    let peak = 0, loudest = -65;
    for (let i = Math.floor(740 / resolution); i <= Math.ceil(3200 / resolution); i++) {
      if (bins[i] > loudest) {
        loudest = bins[i];
        peak = i;
      }
    }
    const code = decode(peak * resolution);
    if (code) found(code);
  }, 20);
}
