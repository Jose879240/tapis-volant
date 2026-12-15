/* Jeux solo du casino : Vidéo poker, Baccara, Keno, Cartes à gratter, Crash — tout en pépites fictives */
const Solo = (() => {
  const BETS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 'TAPIS'];
  let screen = null, betIdx = 3, busy = false;
  const bet = () => BETS[betIdx] === 'TAPIS' ? Math.max(1, Wallet.coins) : BETS[betIdx];
  const coinsEl = () => `<div class="wallet">💰 <b class="coins">${fmt(Wallet.coins)}</b> pépites</div>`;
  const refresh = () => document.querySelectorAll('#casinoInner .coins').forEach(e => e.textContent = fmt(Wallet.coins));
  const head = title => `<div class="casino-head"><button class="btn ghost" data-solo="back">← Casino</button><h2>${title}</h2>${coinsEl()}</div>`;
  const betRow = (dis) => `<div class="disp"><span>Mise</span><div class="betrow"><button data-solo="bet" data-d="-1" ${dis ? 'disabled' : ''}>−</button><b class="${BETS[betIdx] === 'TAPIS' ? 'tapis-on' : ''}">${BETS[betIdx] === 'TAPIS' ? 'TAPIS !' : fmt(bet())}</b><button data-solo="bet" data-d="1" ${dis ? 'disabled' : ''}>+</button></div></div><button class="btn tapis" data-solo="tapis" ${dis ? 'disabled' : ''}>TAPIS !</button>`;
  const fly = (txt, good) => { const el = document.createElement('div'); el.className = 'solo-fly ' + (good ? 'good' : ''); el.textContent = txt; document.querySelector('#casinoInner').appendChild(el); setTimeout(() => el.remove(), 1600); };
  const card = (c, cls = '') => c < 0 ? `<div class="card back ${cls}"></div>` : `<div class="card ${cls} ${Cards.isRed(c) ? 'red' : ''}"><b>${Cards.RANKS[Cards.rank(c)]}</b><i>${Cards.SUITS[Cards.suit(c)]}</i></div>`;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ============================ VIDÉO POKER — Jacks or Better 9/6 ============================ */
  const VP = [   // gain × mise (paytable 9/6 complète, retour théorique 99,5 % en jouant parfaitement)
    ['royal', 'Quinte flush royale', 800], ['sf', 'Quinte flush', 50], ['four', 'Carré', 25], ['full', 'Full', 9],
    ['flush', 'Couleur', 6], ['straight', 'Quinte', 4], ['three', 'Brelan', 3], ['two', 'Deux paires', 2], ['jacks', 'Paire de Valets ou mieux', 1],
  ];
  function vpRank(h) {
    const r = h.map(c => Cards.rank(c)).sort((a, b) => a - b), s = h.map(c => Cards.suit(c));
    const flush = s.every(x => x === s[0]);
    const uniq = [...new Set(r)];
    const wheel = uniq.length === 5 && r[4] === 12 && r[3] === 3;
    const straight = uniq.length === 5 && (r[4] - r[0] === 4 || wheel);
    if (straight && flush) return r[0] === 8 ? 'royal' : 'sf';
    const cnt = {}; r.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    const c = Object.values(cnt).sort((a, b) => b - a);
    if (c[0] === 4) return 'four';
    if (c[0] === 3 && c[1] === 2) return 'full';
    if (flush) return 'flush';
    if (straight) return 'straight';
    if (c[0] === 3) return 'three';
    if (c[0] === 2 && c[1] === 2) return 'two';
    if (c[0] === 2) { const p = +Object.keys(cnt).find(k => cnt[k] === 2); if (p >= 9) return 'jacks'; }
    return null;
  }
  const vpMult = k => k ? VP.find(v => v[0] === k)[2] : 0;
  let vp = { deck: [], hand: [], held: [false, false, false, false, false], stage: 'idle', res: null, stake: 0 };
  function vpRender() {
    const k = vp.hand.length === 5 ? vpRank(vp.hand) : null;
    const dealt = vp.stage === 'held';
    $('#casinoInner').innerHTML = head('🃏 Vidéo poker') + `
      <div class="vpoker">
        <table class="vp-pay">${VP.map(([id, n, m]) => `<tr class="${(vp.stage === 'held' && k === id) || (vp.res && vp.res.k === id) ? 'hit' : ''}"><td>${n}</td><td>×${m}</td></tr>`).join('')}</table>
        <div class="vp-hand">${(vp.hand.length ? vp.hand : [-1, -1, -1, -1, -1]).map((c, i) => `<button class="vp-card ${vp.held[i] ? 'held' : ''}" data-solo="hold" data-i="${i}" ${dealt ? '' : 'disabled'}>${card(c)}<span>${vp.held[i] ? 'GARDÉE' : dealt ? 'garder ?' : ''}</span></button>`).join('')}</div>
        <div class="vp-msg">${vp.res ? (vp.res.win ? `${VP.find(v => v[0] === vp.res.k)[1]} ! +${fmt(vp.res.win)} pépites` : 'Pas de main payante') : dealt ? (k ? `Tu as déjà : ${VP.find(v => v[0] === k)[1]}` : 'Clique les cartes à garder, puis « Tirer »') : 'Mise, puis distribue 5 cartes'}</div>
        <div class="rctl">${betRow(dealt)}
          ${dealt ? '<button class="btn gold big" data-solo="vpdraw">TIRER 🔄</button>' : '<button class="btn gold big" data-solo="vpdeal">DISTRIBUER 🃏</button>'}</div>
        <p class="small center-txt">Garde les cartes que tu veux, les autres sont remplacées une seule fois · paire de Valets minimum pour être payé</p>
      </div>`;
  }
  async function vpDeal() {
    const amt = bet();               // montant figé AVANT le débit (sinon un TAPIS se relit à 0)
    if (busy || !Wallet.spend(amt)) return noMoney();
    busy = true; vp.stake = amt; vp.res = null;
    vp.deck = Cards.newDeck(1); vp.hand = []; vp.held = [false, false, false, false, false]; vp.stage = 'dealing';
    for (let i = 0; i < 5; i++) { vp.hand.push(vp.deck.pop()); FX.play('deal'); vpRender(); await wait(110); }
    vp.stage = 'held'; busy = false; vpRender();
  }
  async function vpDraw() {
    if (busy || vp.stage !== 'held') return;
    busy = true; vp.stage = 'drawing';
    for (let i = 0; i < 5; i++) if (!vp.held[i]) { vp.hand[i] = -1; }
    vpRender(); await wait(250);
    for (let i = 0; i < 5; i++) if (vp.hand[i] === -1) { vp.hand[i] = vp.deck.pop(); FX.play('deal'); vpRender(); await wait(140); }
    vpSettle();
  }
  function vpSettle() {
    const k = vpRank(vp.hand), win = vp.stake * vpMult(k);
    if (win) Wallet.add(win);
    vp.res = { k, win }; vp.stage = 'idle'; busy = false;
    FX.play(vpMult(k) >= 25 ? 'jackpot' : win ? 'slotwin' : 'trombone');
    if (vpMult(k) >= 25) FX.confetti(120);
    vpRender();
  }

  /* ============================ BACCARA SOLO ============================ */
  function coup(draw) {
    const V = BaccaratGame.val, T = BaccaratGame.total;
    const p = [draw(), draw()], b = [draw(), draw()];
    // ordre réel : J, B, J, B
    [p[1], b[0]] = [b[0], p[1]];
    let p3 = null;
    if (T(p) < 8 && T(b) < 8) {
      if (T(p) <= 5) { p3 = draw(); p.push(p3); }
      const bt = T(b);
      let d;
      if (p3 === null) d = bt <= 5;
      else { const t = V(p3); d = bt <= 2 || (bt === 3 && t !== 8) || (bt === 4 && t >= 2 && t <= 7) || (bt === 5 && t >= 4 && t <= 7) || (bt === 6 && (t === 6 || t === 7)); }
      if (d) b.push(draw());
    }
    const pt = T(p), btt = T(b);
    return { p, b, pt, bt: btt, w: pt > btt ? 'player' : btt > pt ? 'banker' : 'tie' };
  }
  const BAC_PAY = { player: z => z === 'player' ? 2 : 0, banker: z => z === 'banker' ? 1.95 : 0, tie: z => z === 'tie' ? 9 : 1 };
  let bac = { shoe: Cards.newDeck(8), bets: {}, show: null, hist: [], last: null };
  const bacTotal = () => Object.values(bac.bets).reduce((a, v) => a + v, 0);
  function bacRender() {
    const s = bac.show;
    const hand = (k, l, cards, n) => `<div class="bh ${k} ${s && s.done && s.w === k ? 'win' : ''}"><span>${l}</span><div class="hole bj">${cards.length ? cards.map(c => card(c)).join('') : '<div class="card slot"></div><div class="card slot"></div>'}</div><b>${cards.length ? n : '–'}</b></div>`;
    const zone = (k, l, pay) => `<button class="bzone z-${k}" data-solo="bacbet" data-k="${k}" ${busy ? 'disabled' : ''}><b>${l}</b><small>${pay}</small>${bac.bets[k] ? `<span class="zchip">${fmt(bac.bets[k])}</span>` : ''}</button>`;
    $('#casinoInner').innerHTML = head('🎴 Baccara') + `
      <div class="bacsolo">
        <div class="bac big">${hand('player', 'Joueur', s ? s.p : [], s ? s.pt : 0)}${hand('banker', 'Banque', s ? s.b : [], s ? s.bt : 0)}</div>
        <div class="vp-msg">${s && s.done ? s.msg : busy ? 'Les cartes tombent…' : 'Place tes jetons, puis distribue'}</div>
        <div class="road">${bac.hist.slice().reverse().map(w => `<i class="rd ${w}">${w === 'player' ? 'J' : w === 'banker' ? 'B' : 'É'}</i>`).join('')}</div>
        <div class="bzones">${zone('player', 'Joueur', '1 pour 1')}${zone('tie', 'Égalité', '8 pour 1')}${zone('banker', 'Banque', '0,95 pour 1')}</div>
        <div class="rctl">${betRow(busy)}
          <div class="disp"><span>Misé</span><b>${fmt(bacTotal())}</b></div>
          <button class="btn" data-solo="bacclear" ${busy ? 'disabled' : ''}>Effacer</button>
          ${bac.last ? `<button class="btn" data-solo="bacrebet" ${busy ? 'disabled' : ''}>↺ Même mise</button>` : ''}
          <button class="btn gold big" data-solo="bacgo" ${busy || !bacTotal() ? 'disabled' : ''}>DISTRIBUER 🎴</button></div>
        <p class="small center-txt">Le plus proche de 9 gagne (on ne garde que les unités) · figures et 10 valent 0 · tirage automatique selon la règle officielle · sur une égalité, Joueur et Banque sont remboursés</p>
      </div>`;
  }
  function bacBet(k) {
    if (busy) return;
    const amt = bet();
    if (!Wallet.spend(amt)) return noMoney();
    bac.bets[k] = (bac.bets[k] || 0) + amt; FX.play('chip'); bacRender();
  }
  function bacClear() { if (busy) return; Wallet.add(bacTotal()); bac.bets = {}; bacRender(); }
  function bacRebet() {
    if (busy || !bac.last) return;
    const need = Object.values(bac.last).reduce((a, v) => a + v, 0);
    Wallet.add(bacTotal()); bac.bets = {};
    if (!Wallet.spend(need)) return noMoney(), bacRender();
    bac.bets = { ...bac.last }; FX.play('chip'); bacRender();
  }
  async function bacGo() {
    if (busy || !bacTotal()) return;
    busy = true; bac.last = { ...bac.bets };
    if (bac.shoe.length < 60) bac.shoe = Cards.newDeck(8);
    const r = coup(() => bac.shoe.pop());
    const order = [['p', 0], ['b', 0], ['p', 1], ['b', 1], ...(r.p[2] !== undefined ? [['p', 2]] : []), ...(r.b[2] !== undefined ? [['b', 2]] : [])];
    bac.show = { p: [], b: [], pt: 0, bt: 0, done: false };
    for (const [h, i] of order) {
      bac.show[h].push(r[h][i]);
      bac.show.pt = BaccaratGame.total(bac.show.p); bac.show.bt = BaccaratGame.total(bac.show.b);
      FX.play('deal'); bacRender(); await wait(i === 2 ? 1000 : 550);
    }
    let win = 0; const staked = bacTotal();
    for (const [k, v] of Object.entries(bac.bets)) win += Math.floor(v * BAC_PAY[r.w](k));
    if (win) Wallet.add(win);
    bac.hist = [r.w, ...bac.hist].slice(0, 20);
    Object.assign(bac.show, { done: true, w: r.w, msg: (r.w === 'tie' ? `Égalité ${r.pt} partout` : r.w === 'player' ? `Le Joueur gagne ${r.pt} à ${r.bt}` : `La Banque gagne ${r.bt} à ${r.pt}`) + ` · ${win - staked >= 0 ? '+' : '−'}${fmt(Math.abs(win - staked))}` });
    bac.bets = {}; busy = false;
    FX.play(win > staked ? 'slotwin' : win === staked ? 'chip' : 'trombone');
    bacRender();
  }

  /* ============================ KENO ============================ */
  const SHAPES = {
    1: { 1: 1 }, 2: { 2: 1 }, 3: { 2: 1, 3: 16 }, 4: { 2: 1, 3: 4, 4: 60 }, 5: { 3: 2, 4: 12, 5: 300 },
    6: { 3: 1, 4: 4, 5: 60, 6: 800 }, 7: { 3: 1, 4: 2, 5: 15, 6: 200, 7: 3000 }, 8: { 4: 2, 5: 10, 6: 60, 7: 800, 8: 10000 },
    9: { 4: 1, 5: 5, 6: 30, 7: 200, 8: 2000, 9: 15000 }, 10: { 0: 2, 5: 2, 6: 15, 7: 80, 8: 500, 9: 4000, 10: 25000 },
  };
  const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
  const pHit = (spots, h) => C(20, h) * C(60, spots - h) / C(80, spots);   // probabilité exacte (loi hypergéométrique)
  const KENO = {};
  for (const [sp, shape] of Object.entries(SHAPES)) {
    // gains arrondis à des valeurs lisibles, puis réajustés pour viser 95 % de retour
    const nice = x => x < 10 ? Math.max(0.5, Math.round(x * 10) / 10) : x < 100 ? Math.round(x) : +x.toPrecision(2);
    const rtpOf = t => Object.entries(t).reduce((a, [h, v]) => a + pHit(+sp, +h) * v, 0);
    let k = 0.95 / rtpOf(shape), best = null;
    for (let it = 0; it < 12; it++) {
      const t = {};
      for (const [h, v] of Object.entries(shape)) t[h] = nice(v * k);
      const r = rtpOf(t);
      if (!best || Math.abs(r - 0.95) < Math.abs(best.r - 0.95)) best = { t, r };
      k *= Math.pow(0.95 / r, 0.7);
    }
    KENO[sp] = best.t;
  }
  const kenoRTP = sp => Object.entries(KENO[sp]).reduce((a, [h, v]) => a + pHit(+sp, +h) * v, 0);
  let keno = { picks: new Set(), drawn: [], hits: 0, res: null };
  function kenoRender() {
    const sp = keno.picks.size, t = sp ? KENO[sp] : {};
    const drawn = new Set(keno.drawn);
    $('#casinoInner').innerHTML = head('🔢 Keno') + `
      <div class="keno">
        <div class="kgrid">${Array.from({ length: 80 }, (_, i) => i + 1).map(n => {
          const p = keno.picks.has(n), d = drawn.has(n);
          return `<button class="kn ${p ? 'pick' : ''} ${d ? 'drawn' : ''} ${p && d ? 'hit' : ''}" data-solo="kpick" data-n="${n}" ${busy ? 'disabled' : ''}>${n}</button>`;
        }).join('')}</div>
        <div class="kside">
          <div class="vp-msg">${keno.res ? (keno.res.win ? `${keno.hits} bon(s) numéro(s) ! +${fmt(keno.res.win)} pépites` : `${keno.hits} bon(s) numéro(s)… perdu`) : busy ? `Tirage… ${keno.drawn.length}/20 · ${keno.hits} bon(s)` : sp ? `${sp} numéro(s) choisi(s)` : 'Choisis de 1 à 10 numéros'}</div>
          <table class="vp-pay kpay">${sp ? Object.entries(t).sort((a, b) => b[0] - a[0]).map(([h, v]) => `<tr class="${keno.res && +h === keno.hits ? 'hit' : ''}"><td>${h} bon${h > 1 ? 's' : ''}</td><td>×${v}</td></tr>`).join('') : '<tr><td>Coche des numéros pour voir les gains</td></tr>'}</table>
          <div class="rctl">${betRow(busy)}
            <button class="btn" data-solo="kauto" ${busy ? 'disabled' : ''}>🎲 Au hasard</button>
            <button class="btn" data-solo="kclear" ${busy ? 'disabled' : ''}>Effacer</button>
            <button class="btn gold big" data-solo="kgo" ${busy || !sp ? 'disabled' : ''}>TIRER 20 BOULES</button></div>
          <p class="small center-txt">20 boules sur 80 sont tirées · plus tu coches de numéros, plus les gros lots sont énormes (et rares)</p>
        </div>
      </div>`;
  }
  function kPick(n) {
    if (busy) return;
    if (keno.res) { keno.res = null; keno.drawn = []; keno.hits = 0; }
    if (keno.picks.has(n)) keno.picks.delete(n); else if (keno.picks.size < 10) keno.picks.add(n);
    kenoRender();
  }
  async function kGo() {
    const sp = keno.picks.size;
    if (busy || !sp) return;
    const stake = bet();
    if (!Wallet.spend(stake)) return noMoney();
    busy = true; keno.res = null; keno.drawn = []; keno.hits = 0;
    const pool = Array.from({ length: 80 }, (_, i) => i + 1);
    Cards.shuffle(pool);
    for (const n of pool.slice(0, 20)) {
      keno.drawn.push(n);
      if (keno.picks.has(n)) { keno.hits++; FX.play('chip'); } else FX.play('reel');
      kenoRender(); await wait(170);
    }
    const win = Math.floor(stake * (KENO[sp][keno.hits] || 0));
    if (win) Wallet.add(win);
    keno.res = { win }; busy = false;
    FX.play(win >= stake * 50 ? 'jackpot' : win > stake ? 'slotwin' : win ? 'chip' : 'trombone');
    if (win >= stake * 50) FX.confetti(120);
    kenoRender();
  }

  /* ============================ CARTES À GRATTER ============================ */
  const TICKETS = [
    { id: 'pepite', name: 'Pépite d\'Or', price: 10, color: '#d4af37' },
    { id: 'diamant', name: 'Diamant Noir', price: 50, color: '#5b3fd6' },
    { id: 'million', name: 'Le Millionnaire', price: 250, color: '#c9303e' },
  ];
  // [multiplicateur, probabilité, symbole] — retour moyen 94,5 %
  const PRIZES = [[500, 0.0001, '👑'], [100, 0.0013, '💎'], [20, 0.007, '🍀'], [5, 0.045, '⭐'], [2, 0.11, '🍒'], [1, 0.18, '🔔']];
  const scratchRTP = () => PRIZES.reduce((a, [m, p]) => a + m * p, 0);
  let tk = TICKETS[0], ticket = null;
  function buildTicket() {
    let u = Math.random(), prize = null;
    for (const p of PRIZES) { if (u < p[1]) { prize = p; break; } u -= p[1]; }
    const syms = PRIZES.map(p => p[2]);
    const cells = [];
    if (prize) cells.push(prize[2], prize[2], prize[2]);
    // remplissage : jamais un 2e trio, au plus 2 exemplaires de chaque autre symbole
    const count = {}; cells.forEach(s => count[s] = (count[s] || 0) + 1);
    while (cells.length < 9) {
      const s = syms[Math.floor(Math.random() * syms.length)];
      if ((count[s] || 0) >= (prize && s === prize[2] ? 3 : 2)) continue;
      if (prize && s === prize[2]) continue;
      count[s] = (count[s] || 0) + 1; cells.push(s);
    }
    Cards.shuffle(cells);
    return { cells, prize, win: prize ? tk.price * prize[0] : 0, done: false };
  }
  function scratchRender() {
    $('#casinoInner').innerHTML = head('🎟️ Cartes à gratter') + `
      <div class="scratch">
        <div class="tk-pick">${TICKETS.map(t => `<button class="tkb ${t === tk ? 'sel' : ''}" style="--c:${t.color}" data-solo="tkpick" data-id="${t.id}" ${ticket && !ticket.done ? 'disabled' : ''}><b>${t.name}</b><span>${t.price} pépites · jusqu'à ${fmt(t.price * 500)}</span></button>`).join('')}</div>
        <div class="ticket" style="--c:${tk.color}">
          <div class="tk-head">${tk.name} <small>3 symboles identiques = gagné</small></div>
          <div class="tk-zone">
            <div class="tk-grid">${ticket ? ticket.cells.map(s => `<div class="tk-cell ${ticket.done && ticket.prize && s === ticket.prize[2] ? 'win' : ''}">${s}</div>`).join('') : Array(9).fill('<div class="tk-cell">?</div>').join('')}</div>
            ${ticket && !ticket.done ? '<canvas id="scratchCv"></canvas>' : ''}
          </div>
          <div class="tk-legend">${PRIZES.map(([m, , s]) => `<span>${s}${s}${s} = ×${m}</span>`).join('')}</div>
        </div>
        <div class="vp-msg">${!ticket ? 'Achète un ticket et gratte avec la souris ou le doigt' : ticket.done ? (ticket.win ? `Gagné ! +${fmt(ticket.win)} pépites` : 'Perdu… retente ta chance') : 'Gratte !'}</div>
        <div class="rctl">
          ${ticket && !ticket.done ? '<button class="btn" data-solo="tkall">Tout gratter</button>' : `<button class="btn gold big" data-solo="tkbuy">ACHETER (${tk.price})</button>`}
        </div>
      </div>`;
    if (ticket && !ticket.done) setupScratch();
  }
  function setupScratch() {
    const cv = $('#scratchCv'), zone = cv.parentElement, r = zone.getBoundingClientRect();
    cv.width = r.width; cv.height = r.height;
    const ctx = cv.getContext('2d');
    const grd = ctx.createLinearGradient(0, 0, cv.width, cv.height);
    grd.addColorStop(0, '#c0c0c8'); grd.addColorStop(.5, '#e8e8ef'); grd.addColorStop(1, '#a9a9b3');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#8a8a95'; ctx.font = '800 15px Nunito'; ctx.textAlign = 'center';
    for (let y = 30; y < cv.height; y += 42) for (let x = 40; x < cv.width; x += 90) ctx.fillText('GRATTEZ ★', x, y);
    ctx.globalCompositeOperation = 'destination-out';
    let down = false, n = 0;
    const scr = e => {
      const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill();
      if (++n % 12 === 0) { FX.play('reel'); checkScratched(ctx, cv); }
    };
    cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture(e.pointerId); scr(e); });
    cv.addEventListener('pointermove', e => { if (down) scr(e); });
    cv.addEventListener('pointerup', () => { down = false; checkScratched(ctx, cv); });
  }
  function checkScratched(ctx, cv) {
    if (!ticket || ticket.done) return;
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let clear = 0, tot = 0;
    for (let i = 3; i < d.length; i += 4 * 37) { tot++; if (d[i] < 50) clear++; }
    if (clear / tot > 0.6) finishTicket();
  }
  function finishTicket() {
    if (!ticket || ticket.done) return;
    ticket.done = true;
    if (ticket.win) Wallet.add(ticket.win);
    FX.play(ticket.prize && ticket.prize[0] >= 20 ? 'jackpot' : ticket.win > tk.price ? 'slotwin' : ticket.win ? 'chip' : 'trombone');
    if (ticket.prize && ticket.prize[0] >= 20) FX.confetti(120);
    scratchRender();
  }
  function buyTicket() {
    if (ticket && !ticket.done) return;
    if (!Wallet.spend(tk.price)) return noMoney();
    ticket = buildTicket(); FX.play('chip'); scratchRender();
  }

  /* ============================ CRASH (la fusée) ============================ */
  const EDGE = 0.96;   // P(atteindre x) = 0,96 / x  →  retour de 96 % quel que soit le moment où on encaisse
  const crashPoint = () => { const u = Math.random(); return Math.max(1, Math.floor(100 * EDGE / (1 - u)) / 100); };
  const multAt = ms => Math.exp(0.00011 * ms);
  let cr = { state: 'idle', at: 0, t0: 0, stake: 0, out: 0, auto: 2, hist: [], raf: 0 };
  function crashRender() {
    $('#casinoInner').innerHTML = head('🚀 Crash') + `
      <div class="crash">
        <div class="cr-hist">${cr.hist.map(m => `<span class="${m >= 2 ? 'good' : ''}">×${m.toFixed(2)}</span>`).join('')}</div>
        <div class="cr-stage"><canvas id="crashCv"></canvas><div class="cr-mult" id="crMult">×1.00</div><div class="cr-info" id="crInfo">${cr.state === 'idle' ? 'Mise, décolle, et encaisse avant que la fusée explose !' : ''}</div></div>
        <div class="rctl">${betRow(cr.state === 'fly')}
          <div class="disp"><span>Encaisse auto</span><div class="betrow"><button data-solo="auto" data-d="-1" ${cr.state === 'fly' ? 'disabled' : ''}>−</button><b id="crAuto">${cr.auto ? '×' + cr.auto.toFixed(2) : 'non'}</b><button data-solo="auto" data-d="1" ${cr.state === 'fly' ? 'disabled' : ''}>+</button></div></div>
          ${cr.state === 'fly' && !cr.out ? '<button class="btn gold big" data-solo="crout" id="crOut">ENCAISSER 💰</button>' : `<button class="btn gold big" data-solo="crgo" ${cr.state === 'fly' ? 'disabled' : ''}>DÉCOLLER 🚀</button>`}
        </div>
        <p class="small center-txt">Le multiplicateur grimpe jusqu'au crash · plus tu attends, plus tu gagnes… ou tu perds tout · barre d'espace = décoller / encaisser</p>
      </div>`;
    drawCrash();
  }
  const AUTOS = [0, 1.2, 1.5, 2, 3, 5, 10, 25, 100];
  function crGo() {
    if (cr.state === 'fly') return;
    const amt = bet();
    if (!Wallet.spend(amt)) return noMoney();
    Object.assign(cr, { state: "fly", at: crashPoint(), t0: performance.now(), stake: amt, out: 0 });
    FX.play('vote'); crashRender();
    const tick = () => {
      if (cr.state !== 'fly') return;
      const m = multAt(performance.now() - cr.t0);
      if (cr.auto && !cr.out && m >= cr.auto && cr.auto <= cr.at) crOut(cr.auto);
      if (m >= cr.at) return crBoom();
      drawCrash(m);
      cr.raf = requestAnimationFrame(tick);
    };
    cr.raf = requestAnimationFrame(tick);
  }
  function crOut(forced) {
    if (cr.state !== 'fly' || cr.out) return;
    const m = forced || Math.min(cr.at, multAt(performance.now() - cr.t0));
    cr.out = Math.floor(m * 100) / 100;
    const win = Math.floor(cr.stake * cr.out);
    Wallet.add(win); refresh();
    FX.play('slotwin'); fly(`+${fmt(win)} (×${cr.out.toFixed(2)})`, true);
    const b = $('#crOut'); if (b) b.outerHTML = `<button class="btn big" disabled>Encaissé ×${cr.out.toFixed(2)} ✔</button>`;
  }
  function crBoom() {
    cancelAnimationFrame(cr.raf);
    cr.state = 'idle'; cr.hist = [cr.at, ...cr.hist].slice(0, 12);
    FX.play(cr.out ? 'chip' : 'bust');
    crashRender();
    drawCrash(cr.at, true);
    $('#crInfo').textContent = cr.out ? `Explosion à ×${cr.at.toFixed(2)} — tu avais encaissé à ×${cr.out.toFixed(2)} 😎` : `💥 Explosion à ×${cr.at.toFixed(2)} — mise perdue`;
  }
  function drawCrash(m = 1, boom = false) {
    const cv = $('#crashCv'); if (!cv) return;
    const r = cv.parentElement.getBoundingClientRect();
    if (cv.width !== Math.round(r.width)) { cv.width = r.width; cv.height = r.height; }
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const tNow = Math.log(m) / 0.00011, tMax = Math.max(8000, tNow * 1.15), mMax = Math.max(2, m * 1.2);
    const X = t => 30 + (W - 60) * t / tMax, Y = v => H - 30 - (H - 60) * (v - 1) / (mMax - 1);
    ctx.strokeStyle = '#ffffff22'; ctx.lineWidth = 1;
    for (let v = 1; v <= mMax; v += Math.max(0.5, Math.round(mMax / 4))) { ctx.beginPath(); ctx.moveTo(30, Y(v)); ctx.lineTo(W - 20, Y(v)); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(X(0), Y(1));
    for (let t = 0; t <= tNow; t += tMax / 120) ctx.lineTo(X(t), Y(multAt(t)));
    ctx.lineTo(X(tNow), Y(m));
    ctx.strokeStyle = boom ? '#ff4d5e' : cr.out ? '#3bd16f' : '#ffd34d'; ctx.lineWidth = 4; ctx.stroke();
    ctx.font = '28px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(boom ? '💥' : '🚀', X(tNow), Y(m));
    const el = $('#crMult'); if (el) { el.textContent = '×' + m.toFixed(2); el.className = 'cr-mult' + (boom ? ' boom' : cr.out ? ' out' : ''); }
  }

  /* ============================ navigation ============================ */
  function noMoney() { FX.toast('💸 Pas assez de pépites !'); FX.play('trombone'); }
  const RENDER = { vpoker: vpRender, baccarat: bacRender, keno: kenoRender, scratch: scratchRender, crash: crashRender };
  function open(id) { screen = id; RENDER[id](); window.scrollTo(0, 0); }
  function leave() {
    if (busy) return;
    if (screen === 'baccarat' && bacTotal()) bacClear();
    if (screen === 'scratch' && ticket && !ticket.done) finishTicket();
    if (screen === 'crash' && cr.state === 'fly') return FX.toast('🚀 La fusée est en vol !');
    screen = null; Slots.open();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-solo]'); if (!b || b.disabled) return;
    const v = b.dataset;
    switch (v.solo) {
      case 'open': open(v.id); break;
      case 'back': leave(); break;
      case 'bet': betIdx = Math.max(0, Math.min(BETS.length - 1, betIdx + +v.d)); RENDER[screen](); break;
      case 'tapis': betIdx = BETS.length - 1; FX.play('allin'); RENDER[screen](); break;
      case 'vpdeal': vpDeal(); break;
      case 'vpdraw': vpDraw(); break;
      case 'hold': if (vp.stage === 'held') { vp.held[+v.i] = !vp.held[+v.i]; FX.play('chip'); vpRender(); } break;
      case 'bacbet': bacBet(v.k); break;
      case 'bacclear': bacClear(); break;
      case 'bacrebet': bacRebet(); break;
      case 'bacgo': bacGo(); break;
      case 'kpick': kPick(+v.n); break;
      case 'kclear': if (!busy) { keno.picks.clear(); keno.res = null; keno.drawn = []; kenoRender(); } break;
      case 'kauto': if (!busy) { keno.picks.clear(); keno.res = null; keno.drawn = []; const pool = Array.from({ length: 80 }, (_, i) => i + 1); Cards.shuffle(pool); pool.slice(0, 6).forEach(n => keno.picks.add(n)); kenoRender(); } break;
      case 'kgo': kGo(); break;
      case 'tkpick': if (!ticket || ticket.done) { tk = TICKETS.find(t => t.id === v.id); ticket = null; scratchRender(); } break;
      case 'tkbuy': buyTicket(); break;
      case 'tkall': finishTicket(); break;
      case 'auto': { const i = AUTOS.indexOf(cr.auto); cr.auto = AUTOS[Math.max(0, Math.min(AUTOS.length - 1, i + +v.d))]; crashRender(); break; }
      case 'crgo': crGo(); break;
      case 'crout': crOut(); break;
    }
  });
  document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || App.sideScreen !== 'casino' || !screen) return;
    if (screen === 'crash') { e.preventDefault(); cr.state === 'fly' ? crOut() : crGo(); }
    if (screen === 'vpoker') { e.preventDefault(); vp.stage === 'held' ? vpDraw() : vpDeal(); }
  });
  // on quitte la page : mises posées rendues, main de vidéo poker payée telle quelle, ticket gratté d'office
  window.addEventListener('pagehide', () => {
    if (bacTotal() && !busy) { Wallet.add(bacTotal()); bac.bets = {}; }
    if (vp.stage === 'held') vpSettle();
    if (ticket && !ticket.done) finishTicket();
    if (cr.state === 'fly' && cr.auto && cr.auto <= cr.at) crOut(cr.auto);
  });
  return { open, vpRank, coup, KENO, kenoRTP, pHit, buildTicket, scratchRTP, crashPoint, TICKETS, get screen() { return screen; } };
})();
