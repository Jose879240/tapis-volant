/* Casino solo, suite : roulette européenne et paris sur des courses de cochons (en pépites) */
const Games = (() => {
  let busy = false, chip = 5;
  const CHIPS = [1, 5, 25, 100, 500, 1000, 5000, 10000, 'all'];
  const chipVal = () => chip === 'all' ? Wallet.coins : chip;
  const head = title => `<div class="casino-head">
      <button class="btn ghost" data-game="back" ${busy ? 'disabled' : ''}>← Casino</button>
      <h2>${title}</h2>
      <div class="wallet">💰 <b class="coins">${fmt(Wallet.coins)}</b> pépites</div>
    </div>`;
  const chipBar = () => `<div class="chipbar">${CHIPS.map(v => v === 'all' ? `<button class="btn tapis ${chip === 'all' ? 'sel' : ''}" data-game="chip" data-v="all" title="Le prochain pari prend toutes tes pépites">TAPIS !</button>` : `<button class="pchip c${v} ${v === chip ? 'sel' : ''}" data-game="chip" data-v="${v}">${v >= 1000 ? v / 1000 + 'k' : v}</button>`).join('')}</div>`;

  /* ======================= ROULETTE ======================= */
  const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const color = n => n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black';
  const SEG = 360 / 37;
  let bets = {}, lastBets = null, rot = 0, history = [], spinning = false, ballAbs = 0;
  // ce que rapporte chaque case (mise comprise) pour un numéro sorti
  function pays(key, n) {
    if (key[0] === 'n') return +key.slice(1) === n ? 36 : 0;
    // à cheval (2 numéros, 17 contre 1) et carré (4 numéros, 8 contre 1) : « s3-6 », « q2-3-5-6 »
    if (key[0] === 's' && key[1] !== 'p') return key.slice(1).split('-').map(Number).includes(n) ? 18 : 0;
    if (key[0] === 'q') return key.slice(1).split('-').map(Number).includes(n) ? 9 : 0;
    if (n === 0) return 0;
    switch (key) {
      case 'red': return REDS.has(n) ? 2 : 0;
      case 'black': return REDS.has(n) ? 0 : 2;
      case 'odd': return n % 2 ? 2 : 0;
      case 'even': return n % 2 ? 0 : 2;
      case 'low': return n <= 18 ? 2 : 0;
      case 'high': return n >= 19 ? 2 : 0;
      case 'd1': case 'd2': case 'd3': return Math.ceil(n / 12) === +key[1] ? 3 : 0;
      case 'c1': case 'c2': case 'c3': return ((n - 1) % 3) + 1 === +key[1] ? 3 : 0;
    }
    return 0;
  }
  const total = () => Object.values(bets).reduce((a, b) => a + b, 0);
  function wheelHTML() {
    const grad = ORDER.map((n, i) => `${{ green: '#0f8a3c', red: '#c1121f', black: '#161616' }[color(n)]} ${i * SEG}deg ${(i + 1) * SEG}deg`).join(',');
    const nums = ORDER.map((n, i) => `<span style="transform:rotate(${i * SEG + SEG / 2}deg) translateY(calc(var(--wr) * -0.86))">${n}</span>`).join('');
    return `<div class="wheel-box">
      <div class="wheel" id="wheel" style="background:conic-gradient(${grad});transform:rotate(${rot}deg)">${nums}<div class="hub"></div></div>
      <div class="ball-orbit" id="ballOrbit" style="transform:rotate(${ballAbs}deg)"><i class="ball ${spinning || history.length ? '' : 'hidden'}"></i></div>
      <div class="ball-res" id="ballRes"></div></div>`;
  }
  function cell(key, label, cls = '') {
    const v = bets[key];
    return `<button class="rc ${cls}" data-game="rbet" data-k="${key}">${label}${v ? `<i class="rchip">${v}</i>` : ''}</button>`;
  }
  // zones de mise à cheval sur les bords des cases, et en carré sur les coins
  function hot(key, cls, title) {
    const v = bets[key];
    return `<button class="rhot ${cls} ${v ? 'on' : ''}" data-game="rbet" data-k="${key}" title="${title}">${v ? `<i class="rchip">${v >= 1000 ? Math.round(v / 100) / 10 + 'k' : v}</i>` : ''}</button>`;
  }
  function hotspots(n, row, col) {
    let h = '';
    if (col < 11) h += hot(`s${n}-${n + 3}`, 'h-right', `À cheval ${n} / ${n + 3} · 17 contre 1`);
    if (row < 3) h += hot(`s${n}-${n + 1}`, 'h-top', `À cheval ${n} / ${n + 1} · 17 contre 1`);
    if (row < 3 && col < 11) h += hot(`q${n}-${n + 1}-${n + 3}-${n + 4}`, 'h-corner', `Carré ${n}, ${n + 1}, ${n + 3}, ${n + 4} · 8 contre 1`);
    if (col === 0) h += hot(`s0-${n}`, 'h-left', `À cheval 0 / ${n} · 17 contre 1`);
    return h;
  }
  function tableHTML() {
    let nums = '';
    for (let row = 3; row >= 1; row--) {
      for (let col = 0; col < 12; col++) { const n = col * 3 + row; nums += `<div class="rcw">${cell('n' + n, n, color(n))}${hotspots(n, row, col)}</div>`; }
      nums += cell('c' + row, '2:1', 'out');
    }
    return `<div class="rtable">
      ${cell('n0', '0', 'green zero')}
      <div class="rnums">${nums}</div>
      <div class="rdoz">${cell('d1', '1 – 12', 'out')}${cell('d2', '13 – 24', 'out')}${cell('d3', '25 – 36', 'out')}</div>
      <div class="rout">${cell('low', '1 – 18', 'out')}${cell('even', 'Pair', 'out')}${cell('red', '◆', 'out red')}${cell('black', '◆', 'out black')}${cell('odd', 'Impair', 'out')}${cell('high', '19 – 36', 'out')}</div>
    </div>`;
  }
  function renderRoulette() {
    $('#casinoInner').innerHTML = head('🎡 Roulette') + `
      <div class="roulette">
        ${wheelHTML()}
        <div class="hist">${history.map(n => `<span class="${color(n)}">${n}</span>`).join('')}</div>
        ${tableHTML()}
        <div class="rctl">
          ${chipBar()}
          <div class="disp"><span>Misé</span><b id="rTotal">${fmt(total())}</b></div>
          <button class="btn" data-game="rclear" ${busy ? 'disabled' : ''}>Effacer</button>
          ${lastBets ? `<button class="btn" data-game="rrebet" ${busy ? 'disabled' : ''}>↺ Même mise</button>` : ''}
          <button class="btn gold big" data-game="rspin" ${busy || !total() ? 'disabled' : ''}>LANCER 🎡</button>
        </div>
        <p class="small center-txt">Roulette européenne, un seul zéro · Plein 35 contre 1 · À cheval (bord entre 2 cases) 17 contre 1 · Carré (coin de 4 cases) 8 contre 1 · Douzaine et colonne 2 contre 1 · Chances simples 1 contre 1 (perdues sur le 0)</p>
      </div>`;
  }
  function rbet(key) {
    if (busy) return;
    const amt = chipVal();
    if (!amt || !Wallet.spend(amt)) { FX.toast('💸 Pas assez de pépites pour ce jeton.'); return; }
    if (chip === 'all') { FX.toast(`🔥 TAPIS ! ${fmt(amt)} pépites sur la table`); FX.play('allin'); }
    bets[key] = (bets[key] || 0) + amt; FX.play('chip'); renderRoulette();
  }
  function rclear() { if (busy) return; Wallet.add(total()); bets = {}; renderRoulette(); }
  function rrebet() {
    if (busy || !lastBets) return;
    const need = Object.values(lastBets).reduce((a, b) => a + b, 0);
    Wallet.add(total()); bets = {};
    if (!Wallet.spend(need)) { FX.toast('💸 Pas assez de pépites pour rejouer la même mise.'); renderRoulette(); return; }
    bets = { ...lastBets }; FX.play('chip'); renderRoulette();
  }
  function rspin() {
    if (busy || !total()) return;
    busy = true; lastBets = { ...bets };
    const n = ORDER[Math.floor(Math.random() * 37)];
    const thN = ORDER.indexOf(n) * SEG + SEG / 2;          // centre de la case gagnante, dans le repère de la roue
    const from = rot, b0 = ballAbs;                                    // la bille repart d'où elle était
    spinning = true;
    renderRoulette();                                      // redessin à l'angle de départ
    rot = from + 360 * 3 + Math.random() * 360;            // puis la roue s'arrêtera à un angle quelconque
    const D = 10000, TD = 0.56 * D, TS = 0.78 * D;         // durée, chute dans les cases, arrêt de la bille dans sa case
    const w = $('#wheel'), orbit = $('#ballOrbit'), ball = orbit.querySelector('.ball'), box = document.querySelector('.wheel-box');
    ball.classList.remove('hidden');
    const wheelAt = t => from + (rot - from) * (1 - Math.pow(1 - Math.min(1, t / D), 3));
    // angle de la bille dans le repère de la roue : elle tourne en sens inverse et ralentit régulièrement jusqu'à sa case
    const th0 = b0 - from;
    let R = ((th0 - thN) % 360 + 360) % 360 + 360 * 9;
    const relAt = t => thN + R * Math.pow(1 - Math.min(1, t / TS), 2.6);
    // rayon : sur le rebord, descend en ralentissant, tombe, puis petits rebonds amortis sur les séparations
    const radAt = t => {
      if (t < 0.4 * D) return -0.97;
      if (t < TD) return -0.97 + 0.08 * ((t - 0.4 * D) / (TD - 0.4 * D)) ** 2;
      const u = (t - TD) / (TS - TD);
      if (u >= 1) return -0.70;
      const fall = Math.min(1, u * 6);                     // chute rapide du rebord vers les cases
      const hops = 0.07 * Math.abs(Math.sin(u * Math.PI * 4)) * Math.exp(-u * 4.5);   // cliquetis qui s'éteint
      return -0.89 + (0.19 * fall) - hops;
    };
    FX.play('vote');
    const timers = [];
    for (let t = 0, gap = 70; t < TD; t += gap, gap *= 1.045) timers.push(setTimeout(() => FX.play('reel'), t));
    timers.push(setTimeout(() => FX.play('chip'), TD));
    timers.push(setTimeout(() => box && box.classList.add('suspense'), TD - 800));
    const res = $('#ballRes');
    const t0 = performance.now();
    let lastPocket = -1, shown = { num: null, lab: '' };
    const frame = () => {
      if (!document.body.contains(w)) return;
      const t = Math.min(D, performance.now() - t0);
      const wa = wheelAt(t), th = relAt(t);
      w.style.transform = `rotate(${wa}deg)`;
      orbit.style.transform = `rotate(${wa + th}deg)`;
      ball.style.transform = `translate(-50%, calc(var(--wr) * ${radAt(t)}))`;
      if (t > TD) {
        const p = Math.floor((((th % 360) + 360) % 360) / SEG) % 37;
        if (p !== lastPocket) { if (lastPocket >= 0 && t < TS) FX.play('reel'); lastPocket = p; }
        const num = ORDER[p], lab = t >= TS ? '…' : 'Rien ne va plus';
        if (num !== shown.num || lab !== shown.lab) {
          shown = { num, lab };
          res.className = 'ball-res show live ' + color(num);
          res.innerHTML = `<b>${num}</b><span>${lab}</span>`;
        }
      }
      if (t < D) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    ballAbs = rot + thN;
    setTimeout(() => {
      timers.forEach(clearTimeout);
      box && box.classList.remove('suspense');
      let win = 0;
      for (const [k, v] of Object.entries(bets)) win += v * pays(k, n);
      const staked = total();
      history = [n, ...history].slice(0, 14);
      bets = {}; busy = false; spinning = false;
      if (win) Wallet.add(win);
      renderRoulette();
      const res = $('#ballRes');
      res.className = 'ball-res show ' + color(n);
      res.innerHTML = `<b>${n}</b><span>${n === 0 ? 'Zéro !' : (REDS.has(n) ? 'Rouge' : 'Noir') + ' · ' + (n % 2 ? 'Impair' : 'Pair')}</span>
        <em>${win ? `+${fmt(win)} pépites` : `−${fmt(staked)}`}</em>`;
      if (win >= staked * 10) { FX.play('jackpot'); FX.confetti(120); } else FX.play(win ? 'slotwin' : 'trombone');
    }, D + 150);
  }

  /* ======================= COURSES DE COCHONS ======================= */
  const PIGS = [
    { n: 'Josiane', c: '#ff6fb5' }, { n: 'Bacon Express', c: '#ffb020' }, { n: 'Saucisson Sec', c: '#7c4dff' },
    { n: 'Lady Groin', c: '#00b894' }, { n: 'Turbo Jambon', c: '#e53935' }, { n: 'Pépette', c: '#1e88e5' },
    { n: 'Rillette', c: '#8d6e63' }, { n: 'Cochonou Bolt', c: '#fdd835' }, { n: 'Miss Lardon', c: '#26c6da' },
  ];
  const FORM = ['😴 Ronfle encore', '🍎 Trop mangé', '😐 Moyen', '🙂 En forme', '💪 Affûté', '🔥 Survolté'];
  const MARGIN = 0.9, LEN = 100;
  let race = null, pbets = [], sel = 0, betType = 'win';
  // un pas de course : vitesse de base + hasard + petits imprévus comiques
  function step(p, st) {
    if (st.stop > 0) { st.stop--; return 0; }
    const r = Math.random();
    if (r < 0.02) { st.stop = 5 + Math.floor(Math.random() * 6); st.ev = 'mange'; return 0; }        // s'arrête manger une pomme
    if (r < 0.045) { st.ev = "turbo"; return p.sp * 3; }                 // coup de turbo
    st.ev = '';
    return p.sp * (0.25 + Math.random() * 1.5);
  }
  function simulate(pigs, record) {
    const pos = pigs.map(() => 0), st = pigs.map(() => ({ stop: 0, ev: '' })), order = [], frames = [];
    while (order.length < pigs.length && frames.length < 2000) {
      pigs.forEach((p, i) => {
        if (order.includes(i)) return;
        pos[i] += step(p, st[i]);
        if (pos[i] >= LEN) { pos[i] = LEN; order.push(i); }
      });
      if (record) frames.push({ pos: pos.slice(), ev: st.map(s => s.ev || (s.stop ? 'mange' : '')) });
    }
    return { order, frames };
  }
  function newRace() {
    const pick = PIGS.slice().sort(() => Math.random() - 0.5).slice(0, 6);
    const pigs = pick.map(p => ({ ...p, sp: 0.94 + Math.random() * 0.12 }));
    // cotes calculées sur 3 000 courses simulées, avec la marge de l'hippodrome
    const w = pigs.map(() => 0), pl = pigs.map(() => 0), N = 3000;
    for (let k = 0; k < N; k++) { const { order } = simulate(pigs); w[order[0]]++; pl[order[0]]++; pl[order[1]]++; }
    pigs.forEach((p, i) => {
      p.win = Math.min(40, Math.max(1.1, Math.round(MARGIN * N / Math.max(1, w[i]) * 10) / 10));
      p.place = Math.min(20, Math.max(1.05, Math.round(MARGIN * N / Math.max(1, pl[i]) * 10) / 10));
      p.form = FORM[Math.min(5, Math.floor((p.sp - 0.94) / 0.12 * 6))];
    });
    race = { pigs, done: false, result: null, num: (race ? race.num : 0) + 1 };
    pbets = []; sel = 0;
  }
  function pigsHTML() {
    const r = race;
    const lanes = r.pigs.map((p, i) => `
      <div class="lane"><span class="dossard" style="background:${p.c}">${i + 1}</span>
        <div class="track"><div class="pig" id="pig${i}" style="left:0%"><span class="pigemo">🐖</span><i class="pev"></i></div></div>
      </div>`).join('');
    const cards = r.pigs.map((p, i) => `
      <button class="pigcard ${i === sel ? 'sel' : ''}" data-game="psel" data-i="${i}" ${busy || r.done ? 'disabled' : ''}>
        <span class="dossard" style="background:${p.c}">${i + 1}</span>
        <b>${esc(p.n)}</b><small>${p.form}</small>
        <span class="odds">Gagnant <b>${p.win.toFixed(1)}</b> · Placé <b>${p.place.toFixed(1)}</b></span>
      </button>`).join('');
    const myBets = pbets.map(b => `<li><span class="dossard" style="background:${r.pigs[b.i].c}">${b.i + 1}</span> ${esc(r.pigs[b.i].n)} · ${b.type === 'win' ? 'Gagnant' : 'Placé (top 2)'} · ${fmt(b.amt)} × ${b.odds.toFixed(1)}${b.paid != null ? ` → <b class="${b.paid ? 'ok' : 'ko'}">${b.paid ? '+' + fmt(b.paid) : 'perdu'}</b>` : ''}</li>`).join('');
    return head('🐖 Courses de cochons') + `
      <div class="pigrace">
        <div class="hippo"><div class="hippo-title">🏁 Grand Prix du Groin · course n°${r.num}</div>${lanes}<div class="finish"></div><div class="commentary" id="pigCom">${r.done ? r.result : 'Les cochons s\'échauffent dans les starting-blocks…'}</div></div>
        ${r.done ? '' : `<div class="pigcards">${cards}</div>
        <div class="rctl">
          ${chipBar()}
          <div class="seg"><button class="${betType === 'win' ? 'sel' : ''}" data-game="ptype" data-v="win">🥇 Gagnant</button><button class="${betType === 'place' ? 'sel' : ''}" data-game="ptype" data-v="place">🥈 Placé</button></div>
          <button class="btn" data-game="pbet" ${busy ? 'disabled' : ''}>Parier ${chip} sur n°${sel + 1}</button>
          <button class="btn gold big" data-game="pgo" ${busy || !pbets.length ? 'disabled' : ''}>DÉPART ! 🏁</button>
        </div>`}
        ${pbets.length ? `<ul class="mybets">${myBets}</ul>` : '<p class="small center-txt">Choisis un cochon, un type de pari et une mise. « Placé » = finir dans les 2 premiers.</p>'}
        ${r.done ? '<div class="center-txt"><button class="btn gold big" data-game="pnext">🐷 Course suivante</button></div>' : ''}
      </div>`;
  }
  const renderPigs = () => { $('#casinoInner').innerHTML = pigsHTML(); };
  function pbet() {
    if (busy || race.done) return;
    const amt = chipVal();
    if (!amt || !Wallet.spend(amt)) { FX.toast('💸 Pas assez de pépites.'); return; }
    if (chip === 'all') { FX.toast(`🔥 TAPIS ! ${fmt(amt)} pépites sur un cochon`); FX.play('allin'); }
    const p = race.pigs[sel];
    const same = pbets.find(b => b.i === sel && b.type === betType);
    if (same) same.amt += amt; else pbets.push({ i: sel, type: betType, amt, odds: betType === 'win' ? p.win : p.place });
    FX.play('chip'); renderPigs();
  }
  function pgo() {
    if (busy || !pbets.length) return;
    busy = true; renderPigs();
    const { order, frames } = simulate(race.pigs, true);
    FX.play('vote');
    const com = $('#pigCom');
    let f = 0, lead = -1;
    const timer = setInterval(() => {
      const fr = frames[f];
      race.pigs.forEach((p, i) => {
        const el = $('#pig' + i); if (!el) return;
        el.style.left = (fr.pos[i] / LEN * 92) + '%';
        el.classList.toggle('turbo', fr.ev[i] === 'turbo');
        el.classList.toggle('mange', fr.ev[i] === 'mange');
      });
      const ranking = fr.pos.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
      const ev = fr.ev.findIndex(e => e === 'mange');
      if (ranking[0][1] !== lead && f > 5) { lead = ranking[0][1]; com.textContent = `${race.pigs[lead].n} prend la tête !`; }
      else if (ev >= 0 && f % 6 === 0) com.textContent = `Oh non, ${race.pigs[ev].n} s'arrête pour manger une pomme ! 🍎`;
      if (f % 9 === 0) FX.play('chip');
      if (++f >= frames.length) { clearInterval(timer); finishRace(order); }
    }, 70);
  }
  function finishRace(order) {
    const r = race;
    let won = 0;
    for (const b of pbets) {
      const ok = b.type === 'win' ? order[0] === b.i : order.slice(0, 2).includes(b.i);
      b.paid = ok ? Math.round(b.amt * b.odds) : 0; won += b.paid;
    }
    const staked = pbets.reduce((a, b) => a + b.amt, 0);
    if (won) Wallet.add(won);
    r.done = true; busy = false;
    r.result = `🏆 ${r.pigs[order[0]].n} gagne devant ${r.pigs[order[1]].n} et ${r.pigs[order[2]].n} ! ${won ? `Tu empoches ${fmt(won)} pépites.` : 'Tes cochons ont fini en saucisses.'}`;
    renderPigs();
    order.forEach((i, k) => { const el = $('#pig' + i); if (el) { el.style.left = '92%'; if (k < 3) el.insertAdjacentHTML('beforeend', `<b class="medal">${['🥇', '🥈', '🥉'][k]}</b>`); } });
    if (won >= staked * 5) { FX.play('jackpot'); FX.confetti(120); } else FX.play(won > staked ? 'win' : won ? 'slotwin' : 'trombone');
  }

  /* ======================= Clics ======================= */
  let screen = null;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-game]'); if (!b || b.disabled) return;
    const v = b.dataset.v;
    switch (b.dataset.game) {
      case 'roulette': screen = 'roulette'; renderRoulette(); window.scrollTo(0, 0); break;
      case 'pigs': screen = 'pigs'; if (!race || race.done) newRace(); renderPigs(); window.scrollTo(0, 0); break;
      case 'back': if (!busy) { if (screen === 'roulette' && total()) rclear(); screen = null; Slots.open(); } break;
      case "chip": chip = v === 'all' ? 'all' : +v; if (!busy) screen === "roulette" ? renderRoulette() : renderPigs(); break;
      case 'rbet': rbet(b.dataset.k); break;
      case 'rclear': rclear(); break;
      case 'rrebet': rrebet(); break;
      case 'rspin': rspin(); break;
      case 'psel': sel = +b.dataset.i; renderPigs(); break;
      case 'ptype': betType = v; renderPigs(); break;
      case 'pbet': pbet(); break;
      case 'pgo': pgo(); break;
      case 'pnext': newRace(); renderPigs(); break;
    }
  });
  // si on quitte la roulette avec des jetons posés, ils sont rendus
  window.addEventListener('pagehide', () => {
    if (busy) return;
    if (total()) { Wallet.add(total()); bets = {}; }
    if (race && !race.done && pbets.length) { Wallet.add(pbets.reduce((a, b) => a + b.amt, 0)); pbets = []; }
  });
  return { pays, ORDER, simulate, newRace, get race() { return race; } };
})();
