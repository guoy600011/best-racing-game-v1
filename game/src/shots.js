// shots.js — deterministic staged screenshots. One job: when the page is
// opened with ?shot=<name>&seed=1, put the game in exactly the scene
// that shot needs, with fixed numbers (no Math.random), render one frame
// and raise window.__shotReady. Real renders of the game's own code.
(function () {
  'use strict';
  const C = window.DUSK;

  // Small seeded RNG so staged scenes are identical every run.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Put a car on the racing line at a lap fraction, at a speed, heading
  // along the track. Returns the car, placed.
  function placeOnLine(car, frac, speed, lateral) {
    const T = window.Track;
    const idx = T.wrap(T.startIdx + Math.round(frac * T.N));
    const p = T.pointAt(idx), t = T.tangentAt(idx);
    car.x = p.x - t.y * (lateral || 0);
    car.y = p.y + t.x * (lateral || 0);
    car.angle = Math.atan2(t.y, t.x);
    car.idx = idx;
    car.prog = T.progress(idx);
    car.speed = speed;
    car.vx = Math.cos(car.angle) * speed;
    car.vy = Math.sin(car.angle) * speed;
    return car;
  }

  // A curved skid-mark trail behind a car: samples along the line it just
  // drove, offset to the rear wheels.
  function skidTrail(game, car, count, stepBack) {
    const T = window.Track;
    const rnd = mulberry32(7);
    for (let k = 1; k <= count; k++) {
      const idx = T.wrap(car.idx - k * stepBack);
      const p = T.pointAt(idx), t = T.tangentAt(idx);
      const nx = -t.y, ny = t.x;
      const wob = Math.sin(k * 0.5) * 6;
      for (const side of [-9, 9]) {
        const x1 = p.x + nx * (side + wob), y1 = p.y + ny * (side + wob);
        const x2 = p.x + nx * (side + wob) - t.x * 5, y2 = p.y + ny * (side + wob) - t.y * 5;
        game.skids.push({ x1, y1, x2, y2, life: 0.9 - (k / count) * 0.4 });
      }
      if (k % 3 === 0) {
        game.parts.push({
          x: p.x + (rnd() - 0.5) * 30, y: p.y + (rnd() - 0.5) * 30,
          size: 8 + rnd() * 8, life: 0.7,
        });
      }
    }
  }

  // Stage one named scene. game is the live game object from main.js.
  function stage(game, name) {
    const T = window.Track;
    const player = game.player;
    game.state = 'racing';
    game.raceTime = 0;
    if (name === 'cover') {
      // Mid-race, lap 2, player on the cloverleaf curve with two
      // opponents in frame, gantry ahead, HUD complete.
      player.lap = 1;
      placeOnLine(player, 0.42, 58, -18);
      game.raceTime = 96.4;
      player.bestLap = 58.2;
      const r1 = game.rivals[0], r2 = game.rivals[1];
      placeOnLine(r1, 0.435, 60, 22);
      placeOnLine(r2, 0.405, 55, -42);
      r1.lap = 1; r2.lap = 1;
      game.rivals[2].lap = 1; game.rivals[3].lap = 1;
      placeOnLine(game.rivals[2], 0.38, 57, 30);
      placeOnLine(game.rivals[3], 0.47, 59, -8);
      game.skids.length = 0;
      skidTrail(game, player, 14, 2);
    } else if (name === 'start') {
      // Countdown lights, five cars on the grid, gantry behind.
      game.state = 'countdown';
      game.countdown = 0.4;
      game.countLight = 0;
      game.raceTime = 0;
      game.placeOnGrid();
    } else if (name === 'drift') {
      // Hairpin drift: skid marks, dust, speed lines, kerbs in frame.
      player.lap = 0;
      const h = T.hairpins[0];
      const frac = T.progress(h) / T.N;
      placeOnLine(player, frac, 52, -10);
      player.drifting = true;
      player.steerVis = 1;
      game.raceTime = 34.8;
      game.skids.length = 0;
      skidTrail(game, player, 22, 2);
      placeOnLine(game.rivals[0], frac - 0.02, 48, 26);
      placeOnLine(game.rivals[1], frac - 0.05, 50, -34);
    } else if (name === 'finish') {
      // Crossing the gantry on lap 3, results panel up.
      player.lap = 2;
      placeOnLine(player, 0.995, 66, 0);
      game.raceTime = 178.3;
      player.bestLap = 57.9;
      game.state = 'results';
      game.results = [
        { name: 'You (Coupe)', color: player.color, time: '2:58.3', isPlayer: true },
        { name: 'Violet GT', color: '#7a4fd0', time: '2:59.1', isPlayer: false },
        { name: 'Green Hatch', color: '#2ecc71', time: '3:01.7', isPlayer: false },
        { name: 'Pink Coupe', color: '#e87ab0', time: '3:04.2', isPlayer: false },
        { name: 'Grey GT', color: '#8a97a5', time: '3:07.8', isPlayer: false },
      ];
    }
    // One render, then the shot is ready. Positions first, so the HUD
    // shows the staged running order instead of the boot default.
    const order = [...game.cars].sort((a, b) =>
      (b.lap * window.Track.N + b.prog) - (a.lap * window.Track.N + a.prog));
    game.position = order.indexOf(game.player) + 1;
    game.renderFrame();
    window.__shotReady = true;
  }

  window.Shots = { stage, mulberry32, placeOnLine };
})();
