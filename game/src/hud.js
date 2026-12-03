// hud.js — the interface that stays off the road. One job: lap, position,
// speed, timer, best lap and the mini-map — drawn in screen space after
// the world, plus the menu, countdown lights and results panel.
(function () {
  'use strict';
  const C = window.DUSK;

  function fmtTime(sec) {
    if (!isFinite(sec) || sec <= 0) return '--:--.-';
    const m = Math.floor(sec / 60), s = sec - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(12,16,22,0.72)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function drawHud(ctx, state) {
    const p = state.player;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // Top-left: race facts.
    panel(ctx, 16, 14, 250, 96);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LAP ' + Math.min(p.lap + 1, C.laps) + '/' + C.laps, 30, 46);
    ctx.fillStyle = '#ffd94a';
    ctx.fillText('P' + state.position + '/5', 150, 46);
    ctx.fillStyle = '#cfd6de';
    ctx.font = '16px sans-serif';
    ctx.fillText('TIME  ' + fmtTime(state.raceTime), 30, 74);
    ctx.fillText('BEST  ' + fmtTime(p.bestLap), 30, 98);
    // Bottom-right: speed, big enough to read at thumbnail size.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(Math.round(p.speed * 2.2) + '', C.viewW - 86, C.viewH - 30);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('km/h', C.viewW - 30, C.viewH - 30);
    if (p.drifting) {
      ctx.fillStyle = '#ff9a3c';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('DRIFT', C.viewW - 30, C.viewH - 64);
    }
    if (p.offTrack) {
      ctx.fillStyle = '#ff5a4a';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('OFF TRACK', C.viewW - 30, C.viewH - 92);
    }
    drawMinimap(ctx, state);
    ctx.restore();
  }

  function drawMinimap(ctx, state) {
    const T = window.Track;
    const mw = 190, mh = 128, mx = C.viewW - mw - 16, my = 14;
    panel(ctx, mx, my, mw, mh);
    // Fit the whole circuit in the box.
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const pt of T.pts) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    const s = Math.min((mw - 24) / (maxX - minX), (mh - 24) / (maxY - minY));
    const ox = mx + 12 - minX * s, oy = my + 12 - minY * s;
    const X = (x) => ox + x * s, Y = (y) => oy + y * s;
    ctx.strokeStyle = '#e8e6df';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(X(T.pts[0].x), Y(T.pts[0].y));
    for (let i = 1; i < T.N; i++) ctx.lineTo(X(T.pts[i].x), Y(T.pts[i].y));
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Start line tick.
    const sp = T.pts[T.startIdx];
    ctx.fillStyle = '#ffd94a';
    ctx.fillRect(X(sp.x) - 3, Y(sp.y) - 3, 6, 6);
    // Cars.
    for (const car of state.cars) {
      ctx.fillStyle = car === state.player ? '#fff' : car.color;
      ctx.beginPath();
      ctx.arc(X(car.x), Y(car.y), car === state.player ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCountdown(ctx, count) {
    const cx = C.viewW / 2, cy = 150;
    ctx.save();
    panel(ctx, cx - 130, cy - 46, 260, 92);
    const colors = ['#d23b2e', '#d23b2e', '#d23b2e', '#2ecc71'];
    const labels = ['3', '2', '1', 'GO'];
    for (let i = 0; i < 4; i++) {
      const on = i === count;
      ctx.fillStyle = on ? colors[i] : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(cx - 84 + i * 56, cy, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = on ? '#fff' : 'rgba(255,255,255,0.5)';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[i], cx - 84 + i * 56, cy + 6);
    }
    ctx.restore();
  }

  function drawMenu(ctx, state) {
    const W = C.viewW, H = C.viewH;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('DUSKLINE COAST', W / 2, 120);
    ctx.fillStyle = '#e8e6df';
    ctx.font = '22px sans-serif';
    ctx.fillText('A coastal cloverleaf. Three laps, five cars, one sunset.', W / 2, 158);
    // Car cards.
    const cards = state.carCards;
    for (let i = 0; i < 3; i++) {
      const card = cards[i], spec = C.cars[i];
      ctx.fillStyle = state.selectedCar === i ? 'rgba(255,217,74,0.22)' : 'rgba(255,255,255,0.07)';
      ctx.fillRect(card.x, card.y, card.w, card.h);
      ctx.strokeStyle = state.selectedCar === i ? '#ffd94a' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = state.selectedCar === i ? 3 : 1;
      ctx.strokeRect(card.x + 0.5, card.y + 0.5, card.w, card.h);
      // Silhouette.
      ctx.save();
      ctx.translate(card.x + card.w / 2, card.y + 62);
      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 74, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c2733';
      ctx.beginPath();
      ctx.ellipse(4, -4, 30, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(spec.name, card.x + card.w / 2, card.y + 128);
      ctx.fillStyle = '#cfd6de';
      ctx.font = '15px sans-serif';
      ctx.fillText(spec.blurb, card.x + card.w / 2, card.y + 154);
      // Stat bars: top speed / grip / braking.
      const stats = [
        ['Top speed', spec.topSpeed / 84],
        ['Grip', spec.grip / 1.1],
        ['Braking', spec.brake / 58],
      ];
      stats.forEach((st, j) => {
        const y = card.y + 176 + j * 22;
        ctx.fillStyle = '#cfd6de';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(st[0], card.x + 18, y + 4);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(card.x + 96, y - 6, 120, 9);
        ctx.fillStyle = '#ffd94a';
        ctx.fillRect(card.x + 96, y - 6, 120 * Math.min(1, st[1]), 9);
      });
    }
    // Start button.
    const b = state.startButton;
    ctx.fillStyle = '#e8452c';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('START RACE', W / 2, b.y + 42);
    ctx.fillStyle = '#cfd6de';
    ctx.font = '16px sans-serif';
    ctx.fillText('Arrows or WASD to drive · P pause · R restart · M mute', W / 2, b.y + 96);
    ctx.restore();
  }

  function drawResults(ctx, state) {
    const W = C.viewW, H = C.viewH;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.78)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 260, 130, 520, 420);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('RACE COMPLETE', W / 2, 190);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#e8e6df';
    ctx.fillText('Duskline Coast · 3 laps', W / 2, 224);
    const rows = state.results;
    rows.forEach((r, i) => {
      const y = 268 + i * 52;
      ctx.textAlign = 'left';
      ctx.fillStyle = r.isPlayer ? '#ffd94a' : '#fff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText((i + 1) + '.', W / 2 - 220, y);
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(W / 2 - 168, y - 7, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = r.isPlayer ? '#ffd94a' : '#e8e6df';
      ctx.fillText(r.name, W / 2 - 148, y);
      ctx.textAlign = 'right';
      ctx.fillText(r.time, W / 2 + 220, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cfd6de';
    ctx.font = '16px sans-serif';
    ctx.fillText('Press R to race again', W / 2, 268 + rows.length * 52 + 8);
    ctx.restore();
  }

  function drawPaused(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.6)';
    ctx.fillRect(0, 0, C.viewW, C.viewH);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', C.viewW / 2, C.viewH / 2);
    ctx.font = '18px sans-serif';
    ctx.fillStyle = '#cfd6de';
    ctx.fillText('P to resume · R to restart', C.viewW / 2, C.viewH / 2 + 36);
    ctx.restore();
  }

  window.Hud = { drawHud, drawCountdown, drawMenu, drawResults, drawPaused, fmtTime };
})();
