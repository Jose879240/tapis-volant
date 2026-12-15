/* Ball Dropper : on lâche une bille en haut d'une pyramide de picots, elle rebondit à gauche ou à droite
   à chaque rangée et tombe dans une case multiplicatrice. 3 niveaux de risque, ~96 % de retour. */
const Dropper = (() => {
  const ROWS = 12;
  // multiplicateurs symétriques (13 cases) — retour théorique : faible 96,4 %, moyen 96,6 %, élevé 96,4 %
  const RISK = {
    low: { name: 'Prudent', m: [8, 3, 1.5, 1.2, 1.1, 1, 0.5] },
    mid: { name: 'Audacieux', m: [33, 11, 4, 2, 1, 0.6, 0.3] },
    high: { name: 'Kamikaze', m: [170, 24, 8, 2, 0.6, 0.2, 0.2] },
  };
  const mults = r => { const h = RISK[r].m; return [...h, ...h.slice(0, 6).reverse()]; };
  const BETS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 'TAPIS'];
  const betOf = i => BETS[i] === 'TAPIS' ? Math.max(1, Wallet.coins) : BETS[i];
  const betLabel = i => BETS[i] === 'TAPIS' ? 'TAPIS !' : fmt(BETS[i]);
  let risk = 'low', betIdx = 2, balls = [], raf = 0, cv = null, ctx = null, flash = {}, lastWin = null, pending = 0;

  function rtp(r) {
    const c = [1]; for (let i = 0; i < ROWS; i++) c.push(c[i] * (ROWS - i) / (i + 1));
    return mults(r).reduce((a, m, k) => a + m * c[k], 0) / 2 ** ROWS;
  }

  /* ---------- écran ---------- */
  function open() {
    $('#casinoInner').innerHTML = `<div class="casino-head">
        <button class="btn ghost" data-drop="back">← Casino</button>
        <h2>🔻 Ball Dropper</h2>
        <div class="wallet">💰 <b class="coins">${fmt(Wallet.coins)}</b> pépites</div>
      </div>
      <div class="dropper">
        <canvas id="dropCv"></canvas>
        <div class="rctl">
          <div class="seg">${Object.entries(RISK).map(([k, v]) => `<button class="${k === risk ? 'sel' : ''}" data-drop="risk" data-v="${k}">${v.name}</button>`).join('')}</div>
          <div class="disp"><span>Mise</span><div class="betrow"><button data-drop="bet" data-d="-1">−</button><b id="dropBet">${betLabel(betIdx)}</b><button data-drop="bet" data-d="1">+</button></div></div>
          <button class="btn gold big" data-drop="go">LÂCHER 🔻</button>
          <div class="disp"><span>Dernier gain</span><b id="dropLast">${lastWin == null ? '—' : fmt(lastWin)}</b></div>
        </div>
        <p class="small center-txt">Clique plusieurs fois pour lâcher plusieurs billes · barre d'espace = lâcher · les cases du bord rapportent gros mais sont rares</p>
      </div>`;
    cv = $('#dropCv'); ctx = cv.getContext('2d');
    resize(); loop();
  }
  function resize() {
    if (!cv) return;
    const w = Math.min(640, cv.parentElement.clientWidth), dpr = window.devicePixelRatio || 1;
    cv.style.width = w + 'px'; cv.style.height = (w * 0.86) + 'px';
    cv.width = w * dpr; cv.height = w * 0.86 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  // géométrie : rangée r a r+3 picots ; la case k est entre deux picots de la dernière rangée
  const geo = () => {
    const W = cv.clientWidth, H = cv.clientHeight;
    const gap = W / (ROWS + 3), top = gap * 0.9, rowH = (H - top - gap * 1.4) / ROWS;
    return { W, H, gap, top, rowH, peg: (r, i) => ({ x: W / 2 + (i - (r + 2) / 2) * gap, y: top + r * rowH }) };
  };

  function drop() {
    if (!cv) return;
    const bet = betOf(betIdx);
    if (balls.length >= 25) return;
    if (!Wallet.spend(bet)) { FX.toast('💸 Pas assez de pépites pour cette mise.'); return; }
    const path = Array.from({ length: ROWS }, () => Math.random() < 0.5 ? 0 : 1);
    const slot = path.reduce((a, b) => a + b, 0);
    const mult = mults(risk)[slot];
    pending += Math.round(bet * mult);
    balls.push({ path, slot, bet, mult, t: 0, speed: 0.0075 + Math.random() * 0.001, risk, hue: Math.floor(Math.random() * 360) });
    FX.play('chip');
  }
  function land(b) {
    const win = Math.round(b.bet * b.mult);
    pending -= win;
    if (win) Wallet.add(win);
    lastWin = win; flash[b.slot] = 1;
    const el = $('#dropLast'); if (el) el.textContent = fmt(win);
    if (b.mult >= 20) { FX.play('jackpot'); FX.confetti(100); }
    else FX.play(b.mult >= 1 ? 'slotwin' : 'reel');
  }

  /* ---------- animation ---------- */
  function ballPos(b, g) {
    // t de 0 à ROWS+1 : entre deux rangées, petite parabole de rebond
    const r = Math.min(Math.floor(b.t), ROWS), f = b.t - r;
    let right = 0; for (let i = 0; i < r; i++) right += b.path[i];
    const x0 = g.W / 2 + (right - r / 2) * g.gap;
    const y0 = g.top + (r - 0.55) * g.rowH;
    if (r >= ROWS) return { x: x0, y: y0 + Math.min(f, 1) * g.rowH * 1.1 };
    const dir = b.path[r] ? 1 : -1;
    return { x: x0 + dir * f * g.gap / 2, y: y0 + f * g.rowH - Math.sin(f * Math.PI) * g.rowH * 0.45 };
  }
  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      if (!cv || !document.body.contains(cv)) { cv = null; flushPending(); return; }
      const g = geo(); ctx.clearRect(0, 0, g.W, g.H);
      // picots
      ctx.fillStyle = '#fff';
      for (let r = 0; r < ROWS; r++) for (let i = 0; i < r + 3; i++) {
        const p = g.peg(r, i); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, g.gap * 0.09), 0, 7); ctx.fill();
      }
      // cases
      const m = mults(risk), sw = g.gap * 0.92, sy = g.top + (ROWS - 0.55) * g.rowH + g.rowH * 0.55;
      m.forEach((v, k) => {
        const x = g.W / 2 + (k - ROWS / 2) * g.gap - sw / 2;
        const heat = Math.abs(k - ROWS / 2) / (ROWS / 2);
        const fl = flash[k] || 0;
        ctx.fillStyle = `hsl(${50 - heat * 50}, 95%, ${48 + fl * 25}%)`;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, sy - fl * 4, sw, g.gap * 0.75, 6) : ctx.rect(x, sy - fl * 4, sw, g.gap * 0.75); ctx.fill();
        ctx.fillStyle = '#2a0a3a'; ctx.font = `900 ${Math.max(8, g.gap * 0.27)}px Nunito`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(v + '×', x + sw / 2, sy - fl * 4 + g.gap * 0.38);
        if (fl) flash[k] = Math.max(0, fl - 0.04);
      });
      // billes
      for (const b of balls) {
        const before = Math.floor(b.t);
        b.t += b.speed * 9 * (1 + b.t * 0.03);
        if (Math.floor(b.t) !== before && before < ROWS) FX.play('reel');
        const p = ballPos(b, g);
        ctx.fillStyle = `hsl(${b.hue}, 90%, 62%)`; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, g.gap * 0.2, 0, 7); ctx.fill(); ctx.stroke();
        if (b.t >= ROWS + 1 && !b.done) { b.done = true; land(b); }
      }
      balls = balls.filter(b => !b.done);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  // si on quitte l'écran avec des billes en l'air, leurs gains sont versés quand même
  function flushPending() {
    for (const b of balls) if (!b.done) { b.done = true; const w = Math.round(b.bet * b.mult); pending -= w; if (w) Wallet.add(w); }
    balls = [];
  }
  window.addEventListener('pagehide', flushPending);

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-drop]'); if (!b) return;
    switch (b.dataset.drop) {
      case 'open': open(); window.scrollTo(0, 0); break;
      case 'back': flushPending(); cv = null; Slots.open(); break;
      case 'go': drop(); break;
      case 'risk': if (!balls.length) { risk = b.dataset.v; open(); } else FX.toast('⏳ Attends que les billes soient tombées pour changer de risque.'); break;
      case 'bet': betIdx = Math.max(0, Math.min(BETS.length - 1, betIdx + +b.dataset.d)); $('#dropBet').textContent = betLabel(betIdx); break;
    }
  });
  document.addEventListener('keydown', e => {
    if (e.code === 'Space' && cv && document.body.contains(cv) && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); drop(); }
  });
  return { rtp, mults, RISK };
})();
