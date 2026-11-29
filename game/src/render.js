// Karang Emas — the renderer: one canvas, painted every frame. The sea is a
// gradient with a moving swell and a faint chart grid; islands, reefs and ships
// are drawn as flat silhouettes with a strong palette; the HUD is a parchment
// bar on top, a crew-and-cargo panel on the right, and a wind compass. The
// cannon arc is a dashed curve on the water from the player's broadside toward
// the aim, with its splash point marked.
import { CARGO, ENEMY, PALETTE, SHIP, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function bar(ctx, x, y, w, h, frac, fill, back) {
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.strokeStyle = 'rgba(16,34,46,0.8)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = VIEW.width;
  let height = VIEW.height;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(320, rect.width || VIEW.width);
    height = Math.max(240, rect.height || VIEW.height);
    canvas.width = Math.floor(width * (window.devicePixelRatio || 1));
    canvas.height = Math.floor(height * (window.devicePixelRatio || 1));
    ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function camera(state) {
    const p = state.player;
    return {
      x: clamp(p.x - width / 2, 0, WORLD.width - width),
      y: clamp(p.y - height / 2, 0, WORLD.height - height),
    };
  }

  function drawSea(state, cam) {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, PALETTE.sea);
    g.addColorStop(1, PALETTE.deepSea);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    // Chart grid, faint, so the sea reads as a charted sea.
    ctx.strokeStyle = 'rgba(244,232,200,0.07)';
    ctx.lineWidth = 1;
    for (let x = -((cam.x % 160) + 160) % 160; x < width; x += 160) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = -((cam.y % 160) + 160) % 160; y < height; y += 160) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
    // Swell: long sine wave lines that drift with time, never steering the ship.
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 7; row += 1) {
      const baseY = ((row * 137 + state.time * 22) % (height + 120)) - 60;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 16) {
        const y = baseY + Math.sin((x + state.time * 60 + row * 90) * 0.012) * 7;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Shallow water rings around the chart's edges.
    ctx.strokeStyle = 'rgba(42,143,174,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4 - cam.x, 4 - cam.y, WORLD.width - 8, WORLD.height - 8);
  }

  function drawIsland(island, cam, state) {
    const x = island.x - cam.x;
    const y = island.y - cam.y;
    if (x < -island.r - 40 || x > width + island.r + 40 || y < -island.r - 40 || y > height + island.r + 40) return;
    ctx.fillStyle = PALETTE.shallow;
    ctx.beginPath(); ctx.arc(x, y, island.r + 14, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath(); ctx.arc(x, y, island.r, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.palm;
    ctx.beginPath(); ctx.arc(x - island.r * 0.3, y - island.r * 0.2, island.r * 0.55, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + island.r * 0.35, y + island.r * 0.25, island.r * 0.4, 0, TAU); ctx.fill();
    // Palm trees: three little triangles on trunks.
    for (const [px, py] of [[-0.3, -0.2], [0.1, -0.35], [0.35, 0.1]]) {
      const tx = x + island.r * px;
      const ty = y + island.r * py;
      ctx.strokeStyle = '#5a3a1a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(tx, ty + 12); ctx.lineTo(tx, ty - 6); ctx.stroke();
      ctx.fillStyle = '#2f7d4f';
      ctx.beginPath(); ctx.moveTo(tx, ty - 16); ctx.lineTo(tx - 11, ty - 2); ctx.lineTo(tx + 11, ty - 2); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(island.name, x, y + island.r + 18);
    if (state.port === island) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 12px Georgia, serif';
      ctx.fillText('⚓ PELABUHAN — jual muatan di sini', x, y + island.r + 36);
    }
  }

  function drawReef(reef, cam) {
    const x = reef.x - cam.x;
    const y = reef.y - cam.y;
    if (x < -80 || x > width + 80 || y < -80 || y > height + 80) return;
    ctx.fillStyle = PALETTE.reef;
    ctx.beginPath();
    ctx.moveTo(x - reef.r, y + reef.r * 0.4);
    ctx.lineTo(x - reef.r * 0.4, y - reef.r * 0.7);
    ctx.lineTo(x + reef.r * 0.3, y - reef.r * 0.5);
    ctx.lineTo(x + reef.r, y + reef.r * 0.3);
    ctx.lineTo(x + reef.r * 0.5, y + reef.r * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(x - reef.r * 0.2, y - reef.r * 0.2, 6, 0, TAU); ctx.fill();
  }

  function drawCrate(crate, cam, state) {
    if (crate.taken) return;
    const x = crate.x - cam.x;
    const y = crate.y - cam.y + Math.sin(crate.bob * 2) * 3;
    if (x < -40 || x > width + 40 || y < -40 || y > height + 40) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(crate.bob) * 0.15);
    ctx.fillStyle = '#8a5a2a';
    ctx.fillRect(-13, -11, 26, 22);
    ctx.strokeStyle = '#5a3a1a';
    ctx.lineWidth = 2;
    ctx.strokeRect(-13, -11, 26, 22);
    ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 11); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PETI', x, y - 18);
  }

  function drawShip(ship, cam, isPlayer, state) {
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    if (x < -120 || x > width + 120 || y < -120 || y > height + 120) return;
    const len = isPlayer ? SHIP.length : ENEMY.length;
    const beam = isPlayer ? SHIP.beam : ENEMY.beam;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.heading);
    // Wake: white foam trailing the stern.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-len / 2, 0); ctx.lineTo(-len / 2 - 26 - ship.speed * 0.12, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-len / 2, 0); ctx.lineTo(-len / 2 - 26 - ship.speed * 0.12, 8); ctx.stroke();
    // Hull: a long pointed silhouette, stern castle at the back.
    ctx.fillStyle = isPlayer ? PALETTE.playerHull : PALETTE.enemyHull;
    ctx.beginPath();
    ctx.moveTo(len / 2, 0);
    ctx.quadraticCurveTo(len * 0.3, beam / 2 + 4, -len * 0.35, beam / 2);
    ctx.lineTo(-len / 2, beam * 0.28);
    ctx.lineTo(-len / 2, -beam * 0.28);
    ctx.lineTo(-len * 0.35, -beam / 2);
    ctx.quadraticCurveTo(len * 0.3, -beam / 2 - 4, len / 2, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = isPlayer ? '#9a4a26' : '#4a3428';
    ctx.fillRect(-len / 2, -beam / 2 + 2, len * 0.22, beam - 4);
    // Masts and sails: the player flies cream sails, the enemy black ones.
    const sailFill = isPlayer ? PALETTE.playerSail : PALETTE.enemySail;
    const billow = 1 + Math.sin(state.time * 2 + x * 0.01) * 0.06;
    for (const [mx, sw, sh] of [[-8, 34, 30], [14, 26, 24]]) {
      ctx.strokeStyle = '#3a2415';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(mx, -sh / 2); ctx.lineTo(mx, sh / 2); ctx.stroke();
      ctx.fillStyle = sailFill;
      ctx.beginPath();
      ctx.moveTo(mx, -sh / 2);
      ctx.quadraticCurveTo(mx + sw * billow, 0, mx, sh / 2);
      ctx.quadraticCurveTo(mx - 4, 0, mx, -sh / 2);
      ctx.closePath(); ctx.fill();
    }
    // Flag: a gold pennant for the player, a black one for the enemy.
    ctx.fillStyle = isPlayer ? PALETTE.gold : '#111';
    ctx.beginPath(); ctx.moveTo(-8, -18); ctx.lineTo(6, -14); ctx.lineTo(-8, -10); ctx.closePath(); ctx.fill();
    // Cannon muzzles along both beams.
    ctx.fillStyle = '#1c1c1c';
    for (const side of [-1, 1]) {
      for (const cx of [-14, 2, 18]) ctx.fillRect(cx - 2, (side * beam) / 2 - 2, 5, 4);
    }
    ctx.restore();
    // Hull bar above an enemy ship.
    if (!isPlayer) {
      bar(ctx, x - 26, y - 52, 52, 7, ship.hull / ENEMY.maxHull, PALETTE.hullRed, 'rgba(16,34,46,0.7)');
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('KAPAL MUSUH', x, y - 58);
    }
  }

  function drawBalls(state, cam) {
    for (const ball of state.balls) {
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(ball.x - cam.x, ball.y - cam.y, 5, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(ball.x - cam.x, ball.y - cam.y, 5, 0, TAU); ctx.stroke();
    }
    for (const splash of state.splashes) {
      const t = splash.age / 0.9;
      ctx.strokeStyle = splash.hit ? `rgba(242,193,78,${1 - t})` : `rgba(255,255,255,${0.8 * (1 - t)})`;
      ctx.lineWidth = 2 + (splash.hit ? 2 : 0);
      ctx.beginPath(); ctx.arc(splash.x - cam.x, splash.y - cam.y, 4 + t * 26, 0, TAU); ctx.stroke();
    }
  }

  function drawCannonArc(state, cam, aimAngle) {
    const p = state.player;
    if (!p.alive) return;
    const toAim = aimAngle - p.heading;
    const side = Math.sin(toAim) >= 0 ? 1 : -1;
    const base = p.heading + (side * Math.PI) / 2;
    const range = SHIP.cannonRange;
    const ox = p.x - cam.x;
    const oy = p.y - cam.y;
    const tipX = ox + Math.cos(base) * range;
    const tipY = oy + Math.sin(base) * range;
    // The arc: a dashed curve on the water from the broadside to the splash point.
    ctx.save();
    ctx.strokeStyle = 'rgba(242,193,78,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(ox + Math.cos(base) * 24, oy + Math.sin(base) * 24);
    ctx.quadraticCurveTo(
      ox + Math.cos(base) * range * 0.55 - Math.sin(base) * 18,
      oy + Math.sin(base) * range * 0.55 + Math.cos(base) * 18,
      tipX, tipY,
    );
    ctx.stroke();
    ctx.setLineDash([]);
    // Splash ring where the shot will land.
    ctx.strokeStyle = 'rgba(242,193,78,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(tipX, tipY, 12 + Math.sin(state.time * 6) * 2, 0, TAU); ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.arc(tipX, tipY, 3, 0, TAU); ctx.fill();
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('TEMBAK!', tipX, tipY - 20);
    ctx.restore();
  }

  function windArrow(state, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.windAngle);
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -7); ctx.lineTo(-5, 0); ctx.lineTo(-10, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawHud(state, best) {
    const p = state.player;
    // Top parchment bar: hull, crew, cargo, gold, score, wind.
    ctx.fillStyle = 'rgba(244,232,200,0.96)';
    ctx.fillRect(0, 0, width, 54);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('⚓ KARANG EMAS', 14, 22);
    ctx.font = '13px Georgia, serif';
    ctx.fillText(`Lambung ${Math.ceil(p.hull)}`, 170, 22);
    bar(ctx, 250, 12, 120, 12, p.hull / SHIP.maxHull, p.hull > 40 ? PALETTE.hullGreen : PALETTE.hullRed, '#cbbd93');
    ctx.fillText(`Awak ${p.crew}/${SHIP.maxCrew}`, 390, 22);
    bar(ctx, 480, 12, 70, 12, p.crew / SHIP.maxCrew, '#4a90c2', '#cbbd93');
    ctx.fillText(`Muatan ${p.cargo || 0}/${CARGO.maxCrates}`, 570, 22);
    bar(ctx, 690, 12, 70, 12, (p.cargo || 0) / CARGO.maxCrates, '#b07a2a', '#cbbd93');
    ctx.fillText(`Emas ${state.gold}`, 780, 22);
    ctx.fillStyle = '#8a6d1a';
    ctx.fillText(`Skor ${state.score}`, 880, 22);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText('Musuh tenggelam ' + state.sunk + '/3', 980, 22);
    ctx.fillText(`Terbaik ${best}`, 1130, 22);
    // Wind strip under the bar.
    ctx.fillStyle = 'rgba(16,34,46,0.85)';
    ctx.fillRect(0, 54, width, 26);
    ctx.fillStyle = '#f4e8c8';
    ctx.font = '13px Georgia, serif';
    const dirs = ['T', 'TL', 'U', 'BL', 'B', 'BD', 'S', 'TG'];
    const dir = dirs[Math.round(((state.windAngle + Math.PI / 8) % TAU) / (Math.PI / 4)) % 8];
    windArrow(state, 30, 67);
    ctx.fillText(`Angin ${dir} · ${Math.round(state.windSpeed)} knot — layar penuh saat angin dari belakang, setengah saat melawan angin`, 52, 71);
    const speedNote = p.speed > 0 ? `Kecepatan ${Math.round(p.speed)} · ` : '';
    ctx.textAlign = 'right';
    ctx.fillText(`${speedNote}W/S layar · A/D kemudi · Spasi/klik meriam · P jeda`, width - 14, 71);
    ctx.textAlign = 'left';
    // Message line.
    if (state.messageTimer > 0 && state.message) {
      ctx.fillStyle = 'rgba(16,34,46,0.8)';
      const mw = ctx.measureText(state.message).width + 24;
      ctx.fillRect((width - mw) / 2, height - 44, mw, 28);
      ctx.fillStyle = '#f4e8c8';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, width / 2, height - 25);
      ctx.textAlign = 'left';
    }
  }

  function drawCrewPanel(state) {
    // The crew and cargo panel: who sails, what she carries, and what it costs.
    const x = width - 250;
    const y = 96;
    ctx.fillStyle = 'rgba(244,232,200,0.95)';
    ctx.fillRect(x, y, 236, 196);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, 234, 194);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText('⛵ PANEL AWAK & MUATAN', x + 12, y + 22);
    ctx.font = '13px Georgia, serif';
    const p = state.player;
    ctx.fillText(`Kapten — kemudi & meriam`, x + 12, y + 46);
    ctx.fillText(`Awak meriam — ${Math.min(p.crew, 6)} orang (isi ulang ${p.crew >= 8 ? 'cepat' : 'lambat'})`, x + 12, y + 66);
    ctx.fillText(`Awak layar — ${Math.max(0, p.crew - 6)} orang`, x + 12, y + 86);
    ctx.fillText(`Awak hilang: ${SHIP.maxCrew - p.crew}`, x + 12, y + 106);
    ctx.fillText(`Muatan: ${p.cargo || 0} peti × 25 emas`, x + 12, y + 130);
    const penalty = Math.round((p.cargo || 0) * CARGO.speedPenaltyPerCrate * 100);
    ctx.fillText(`Beban muatan: −${penalty}% kecepatan`, x + 12, y + 150);
    ctx.fillText(`Jual semua di Pulau Emas`, x + 12, y + 170);
    ctx.fillStyle = '#7a5a1a';
    ctx.fillText(`Peti di laut: ${state.crates.filter((c) => !c.taken).length} tersisa`, x + 12, y + 190);
  }

  function drawCompass(state, cam) {
    const x = 64;
    const y = height - 96;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(244,232,200,0.9)';
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, TAU); ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, TAU); ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('U', 0, -30);
    ctx.fillText('S', 0, 40);
    ctx.fillText('B', -32, 5);
    ctx.fillText('T', 32, 5);
    windArrow(state, 0, 0);
    ctx.restore();
    ctx.fillStyle = '#f4e8c8';
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Kompas angin', x - 44, y + 60);
  }

  function panel(title, lines, footnote, opts) {
    const w = 560;
    const h = 120 + lines.length * 30;
    const x = opts && opts.left !== undefined ? opts.left : (width - w) / 2;
    const y = opts && opts.top !== undefined ? opts.top : (height - h) / 2;
    if (!opts || opts.dim !== false) {
      ctx.fillStyle = 'rgba(16,34,46,0.82)';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, x + w / 2, y + 52);
    ctx.font = '16px Georgia, serif';
    lines.forEach((line, i) => ctx.fillText(line, x + w / 2, y + 92 + i * 30));
    if (footnote) {
      ctx.font = 'bold 15px Georgia, serif';
      ctx.fillText(footnote, x + w / 2, y + h - 24);
    }
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, aimAngle) {
    const cam = camera(state);
    drawSea(state, cam);
    for (const island of state.islands) drawIsland(island, cam, state);
    for (const reef of state.reefs) drawReef(reef, cam);
    for (const crate of state.crates) drawCrate(crate, cam, state);
    for (const enemy of state.enemies) if (enemy.alive) drawShip(enemy, cam, false, state);
    drawShip(state.player, cam, true, state);
    drawBalls(state, cam);
    if (screen === SCREEN_PLAY || screen === SCREEN_TITLE) drawCannonArc(state, cam, aimAngle);
    drawHud(state, best);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_TITLE) drawCrewPanel(state);
    drawCompass(state, cam);
    if (screen === SCREEN_TITLE) {
      // The title sits high so the ship, the sea and the cannon arc stay visible
      // beneath it: the cover frame must show the game, not just a menu.
      panel('⚓ KARANG EMAS', [
        'Bajak laut di Laut Karang: kumpulkan peti, jual di Pulau Emas,',
        'dan tenggelamkan tiga kapal musuh sebelum lambungmu hancur.',
        'Angin mengubah kecepatan layarmu — berlayarlah mengikuti angin.',
        'A/D kemudi · W/S layar · arahkan mouse, Spasi/klik untuk menembak',
      ], 'Tekan Spasi atau klik untuk berlayar', { dim: false, top: 96, left: 36 });
    } else if (screen === SCREEN_PAUSED) {
      panel('JEDA', ['Kapalmu berlabuh sejenak. Angin menunggu.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      const won = state.sunk >= 3;
      panel(won ? '🏆 LAUT INI MILIKMU!' : '💀 KAPAL TENGGELAM', [
        won ? 'Ketiga kapal musuh tenggelam — legenda Karang Emas!' : 'Lambungmu hancur dan kapal karam di Laut Karang.',
        `Skor ${state.score} · Emas ${state.gold} · Musuh tenggelam ${state.sunk}/3 · Peti ${state.cratesCollected}`,
        `Terbaik: ${best} emas`,
      ], 'Tekan Spasi untuk berlayar lagi');
    }
  }

  return { draw, resize };
}
