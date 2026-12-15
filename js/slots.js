/* Casino solo : 4 machines à sous dans des styles de casinos différents (mises en pépites) */
const Slots = (() => {
  const MACHINES = [
    {
      id: 'vegas', name: 'Vegas Rétro 777', city: 'Las Vegas', tag: 'Néons des années 60 · 3 rouleaux · 1 ligne',
      reels: 3, rows: 1, lines: [[0, 0, 0]], scale: 1.26,
      syms: [{ s: '🍒', w: 10, pay: { 1: 1, 2: 3, 3: 8 } }, { s: '🍋', w: 9, pay: { 3: 6 } }, { s: '🍊', w: 8, pay: { 3: 10 } },
        { s: '🔔', w: 6, pay: { 3: 18 } }, { s: 'BAR', w: 4, pay: { 3: 35 } }, { s: '7️⃣', w: 2, pay: { 3: 150 } }],
    },
    {
      id: 'monaco', name: 'Monte-Carlo Prestige', city: 'Monaco', tag: 'Art déco noir et or · 3×3 · 5 lignes · 💎 joker',
      reels: 3, rows: 3, lines: [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]], scale: 2.95,
      syms: [{ s: '♣', w: 10, pay: { 3: 4 } }, { s: '♦', w: 10, pay: { 3: 4 } }, { s: '♥', w: 9, pay: { 3: 6 } }, { s: '♠', w: 9, pay: { 3: 6 } },
        { s: '🥂', w: 6, pay: { 3: 12 } }, { s: '🎩', w: 5, pay: { 3: 20 } }, { s: '👑', w: 3, pay: { 3: 50 } }, { s: '💎', w: 2, pay: { 3: 200 }, wild: true }],
    },
    {
      id: 'macao', name: 'Dragon de Macao', city: 'Macao', tag: 'Laque rouge et or · 5×3 · 5 lignes · 🐉 joker · 🧧 bonus',
      reels: 5, rows: 3, lines: [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2]], scale: 1.75,
      syms: [{ s: '🍵', w: 10, pay: { 3: 2, 4: 5, 5: 15 } }, { s: '🎋', w: 10, pay: { 3: 2, 4: 5, 5: 15 } }, { s: '🏮', w: 8, pay: { 3: 4, 4: 10, 5: 30 } },
        { s: '🀄', w: 6, pay: { 3: 6, 4: 20, 5: 60 } }, { s: '🪙', w: 4, pay: { 3: 10, 4: 40, 5: 150 } },
        { s: '🐉', w: 2, pay: { 3: 25, 4: 100, 5: 500 }, wild: true }, { s: '🧧', w: 2, scatter: { 3: 3, 4: 15, 5: 60 } }],
    },
    {
      id: 'pharaon', name: 'Trésor du Pharaon', city: 'Louxor', tag: 'Grès et lapis-lazuli · 5×3 · 9 lignes · 🔺 joker · ☀️ bonus',
      reels: 5, rows: 3, scale: 2.1,
      lines: [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1]],
      syms: [{ s: '🐪', w: 10, pay: { 3: 2, 4: 5, 5: 12 } }, { s: '🏺', w: 10, pay: { 3: 2, 4: 5, 5: 12 } }, { s: '🐍', w: 8, pay: { 3: 3, 4: 8, 5: 25 } },
        { s: '🪲', w: 6, pay: { 3: 5, 4: 15, 5: 50 } }, { s: '👁️', w: 4, pay: { 3: 10, 4: 40, 5: 120 } },
        { s: '🔺', w: 2, pay: { 3: 20, 4: 80, 5: 400 }, wild: true }, { s: '☀️', w: 2, scatter: { 3: 2, 4: 10, 5: 50 } }],
    },
  ];
  const BETS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 'TAPIS'];
  const betOf = i => BETS[i] === 'TAPIS' ? Math.max(1, Wallet.coins) : BETS[i];
  const betLabel = i => BETS[i] === 'TAPIS' ? 'TAPIS !' : fmt(BETS[i]);
  let cur = null, betIdx = 2, spinning = false, lastGrid = null;

  const pickSym = m => {
    const tot = m.syms.reduce((a, s) => a + s.w, 0);
    let r = Math.random() * tot;
    for (let i = 0; i < m.syms.length; i++) { r -= m.syms[i].w; if (r < 0) return i; }
    return 0;
  };
  const roll = m => Array.from({ length: m.reels }, () => Array.from({ length: m.rows }, () => pickSym(m)));

  function evaluate(m, grid, bet) {
    const lb = bet / m.lines.length, sc = m.scale || 1;
    let win = 0; const cells = new Set();
    m.lines.forEach(ln => {
      const seq = ln.map((row, r) => grid[r][row]);
      if (m.syms[seq[0]].scatter) return;
      let base = seq.find(i => !m.syms[i].wild && !m.syms[i].scatter);
      if (base === undefined) base = seq[0];
      let n = 0;
      for (const i of seq) { if (i === base || m.syms[i].wild) n++; else break; }
      // une ligne de jokers purs paie comme joker si c'est plus avantageux
      let lead = 0; for (const i of seq) { if (m.syms[i].wild) lead++; else break; }
      const wildSym = m.syms.find(s => s.wild);
      let p = (m.syms[base].pay || {})[n] || 0;
      if (wildSym && lead >= 3 && (wildSym.pay[lead] || 0) > p) { p = wildSym.pay[lead]; n = lead; }
      if (p) { win += p * lb * sc; for (let r = 0; r < n; r++) cells.add(r + ',' + ln[r]); }
    });
    m.syms.forEach((sym, i) => {
      if (!sym.scatter) return;
      const pos = [];
      grid.forEach((col, r) => col.forEach((v, row) => { if (v === i) pos.push(r + ',' + row); }));
      const p = sym.scatter[Math.min(pos.length, 5)];
      if (p) { win += p * bet * sc; pos.forEach(c => cells.add(c)); }
    });
    return { win, cells };
  }
  /* Taux de retour simulé (sert à régler les machines) */
  function rtp(id, n = 200000) {
    const m = MACHINES.find(x => x.id === id); let w = 0;
    for (let i = 0; i < n; i++) w += evaluate(m, roll(m), 1).win;
    return w / n;
  }

  /* ---------- Interface ---------- */
  const symHTML = (m, i) => { const s = m.syms[i].s; return `<div class="cell${s === "♥" || s === "♦" ? " red" : ""}">${s === "BAR" ? '<span class="bar">BAR</span>' : s}</div>`; };
  function open() { cur = null; App.sideScreen = 'casino'; show('casino'); renderLobby(); }
  function head(back) {
    return `<div class="casino-head">
      <button class="btn ghost" data-slot="${back}">← ${back === 'home' ? 'Retour' : 'Machines'}</button>
      <h2>🎰 Casino solo</h2>
      <div class="wallet">💰 <b>${fmt(Wallet.coins)}</b> pépites</div>
      ${Wallet.canHelp() ? '<button class="btn gold sm" data-slot="help">🆘 Le patron te dépanne (+150)</button>' : ''}
    </div>`;
  }
  function renderLobby() {
    $('#casinoInner').innerHTML = head('home') + `
      <p class="small center-txt">Choisis ta machine. Tes gains vont dans ta réserve de pépites pour la boutique et la garde-robe.</p>
      <div class="mgrid">${MACHINES.map(m => `
        <button class="mcard m-${m.id}" data-slot="open" data-id="${m.id}">
          <div class="mc-city">${m.city}</div>
          <div class="mc-name">${m.name}</div>
          <div class="mc-syms">${m.syms.slice(-4).map(s => s.s === 'BAR' ? '<span class="bar">BAR</span>' : s.s).join(' ')}</div>
          <div class="mc-tag">${m.tag}</div>
          <div class="mc-play">Jouer ▶</div>
        </button>`).join('')}
        <button class="mcard m-roulette" data-game="roulette">
          <div class="mc-city">Table de jeu</div><div class="mc-name">Roulette</div>
          <div class="mc-syms">🎡 🔴 ⚫ 🟢</div><div class="mc-tag">Européenne, un seul zéro · plein payé 35 contre 1</div><div class="mc-play">Jouer ▶</div>
        </button>
        <button class="mcard m-dropper" data-drop="open">
          <div class="mc-city">Arcade</div><div class="mc-name">Ball Dropper</div>
          <div class="mc-syms">🔻 ⚪ ⚪ 💥</div><div class="mc-tag">La bille rebondit sur 12 rangées de picots · jusqu'à ×170</div><div class="mc-play">Jouer ▶</div>
        </button>
        <button class="mcard m-pigs" data-game="pigs">
          <div class="mc-city">Hippodrome</div><div class="mc-name">Courses de cochons</div>
          <div class="mc-syms">🐖 🏁 🍎 🥇</div><div class="mc-tag">6 cochons · paris gagnant ou placé · cotes en direct</div><div class="mc-play">Parier ▶</div>
        </button>
        ${[['vpoker', 'Machine à cartes', 'Vidéo poker', '🃏 🂡 👑 💰', 'Jacks or Better · garde, tire, quinte flush royale ×800', 'Jouer'],
          ['baccarat', 'Table de jeu', 'Baccara', '🎴 9️⃣ 🏦 🤝', 'Joueur, Banque ou Égalité · le jeu des casinos de Macao', 'Jouer'],
          ['keno', 'Loterie', 'Keno', '🔢 🎱 🎯 💸', 'Coche jusquà 10 numéros, 20 boules tirées sur 80', 'Jouer'],
          ['scratch', 'Bureau de tabac', 'Cartes à gratter', '🎟️ 🍀 💎 👑', '3 tickets de 10 à 250 pépites · jusquà ×500', 'Gratter'],
          ['crash', 'Arcade', 'Crash', '🚀 📈 💥 💰', 'Encaisse avant que la fusée explose', 'Décoller']]
          .map(([id, city, name, syms, tag, play]) => `<button class="mcard m-${id}" data-solo="open" data-id="${id}">
          <div class="mc-city">${city}</div><div class="mc-name">${name}</div>
          <div class="mc-syms">${syms}</div><div class="mc-tag">${tag}</div><div class="mc-play">${play} ▶</div>
        </button>`).join('')}</div>`;
  }
  function renderMachine() {
    const m = cur;
    lastGrid = lastGrid && lastGrid.length === m.reels ? lastGrid : roll(m);
    const pays = m.syms.map(s => {
      const v = s.scatter || s.pay;
      const txt = Object.entries(v).map(([k, p]) => `${k}× → ${+(p * (m.scale || 1)).toFixed(1)}${s.scatter ? ' × mise' : ''}`).join(' · ');
      return `<li><span class="ps">${s.s === 'BAR' ? '<span class="bar">BAR</span>' : s.s}</span> ${txt}${s.wild ? ' <em>(joker : remplace tout)</em>' : ''}${s.scatter ? ' <em>(bonus : n\'importe où)</em>' : ''}</li>`;
    }).join('');
    $('#casinoInner').innerHTML = head('lobby') + `
      <div class="machine m-${m.id}">
        <div class="marquee"><div class="mq-city">${m.city}</div><h3>${m.name}</h3></div>
        <div class="cabinet">
          <div class="window r${m.rows}" style="--reels:${m.reels}">
            ${lastGrid.map(col => `<div class="reel"><div class="strip">${col.map(i => symHTML(m, i)).join('')}</div></div>`).join('')}
          </div>
          <button class="lever" data-slot="spin" title="Tirer le levier"><i></i></button>
        </div>
        <div class="slot-ui">
          <div class="disp"><span>Mise</span><div class="betrow"><button data-slot="bet" data-d="-1">−</button><b id="slotBet">${betLabel(betIdx)}</b><button data-slot="bet" data-d="1">+</button></div></div>
          <button class="btn gold big spinbtn" data-slot="spin">TOURNER 🎰</button>
          <div class="disp"><span>Gain</span><b id="slotWin" class="win-val">0</b></div>
        </div>
        <p class="small center-txt">${m.lines.length} ligne${m.lines.length > 1 ? 's' : ''} · la mise est répartie sur les lignes · barre d'espace = tourner</p>
        <details class="paytable"><summary>ℹ️ Table des gains (× mise par ligne)</summary><ul>${pays}</ul></details>
      </div>`;
  }
  function refreshWallet() { const w = document.querySelector('#casinoInner .wallet b'); if (w) w.textContent = fmt(Wallet.coins); }

  function spin() {
    if (!cur || spinning) return;
    const m = cur, bet = betOf(betIdx);
    if (!Wallet.spend(bet)) { FX.toast('💸 Pas assez de pépites pour cette mise !'); return; }
    spinning = true; refreshWallet();
    $('#slotWin').textContent = '0';
    document.querySelectorAll('.machine .cell.win').forEach(c => c.classList.remove('win'));
    const lever = document.querySelector('.lever'); lever.classList.remove('pull'); void lever.offsetWidth; lever.classList.add('pull');
    const grid = roll(m), res = evaluate(m, grid, bet);
    const strips = [...document.querySelectorAll('.machine .strip')];
    const cellH = strips[0].firstElementChild.offsetHeight;
    let stopped = 0;
    strips.forEach((strip, r) => {
      const fill = 12 + r * 4;
      const cells = grid[r].map(i => symHTML(m, i));
      for (let k = 0; k < fill; k++) cells.push(symHTML(m, pickSym(m)));
      lastGrid[r].forEach(i => cells.push(symHTML(m, i)));
      strip.innerHTML = cells.join('');
      strip.style.transition = 'none';
      strip.style.transform = `translateY(${-(cells.length - m.rows) * cellH}px)`;
      void strip.offsetWidth;
      strip.style.transition = `transform ${0.9 + r * 0.3}s cubic-bezier(.3, .05, .3, 1.12)`;
      strip.style.transform = 'translateY(0)';
      const end = () => {
        strip.removeEventListener('transitionend', end);
        FX.play('reel');
        strip.innerHTML = grid[r].map(i => symHTML(m, i)).join('');
        strip.style.transition = 'none'; strip.style.transform = 'translateY(0)';
        if (++stopped === m.reels) finish(m, grid, res, bet);
      };
      strip.addEventListener('transitionend', end);
    });
  }
  function finish(m, grid, res, bet) {
    lastGrid = grid; spinning = false;
    const strips = [...document.querySelectorAll('.machine .strip')];
    res.cells.forEach(k => { const [r, row] = k.split(',').map(Number); strips[r] && strips[r].children[row] && strips[r].children[row].classList.add('win'); });
    const win = Math.round(res.win);
    if (win > 0) {
      Wallet.add(win);
      const el = $('#slotWin'); let v = 0; const step = Math.max(1, Math.ceil(win / 25));
      const t = setInterval(() => { v = Math.min(win, v + step); el.textContent = fmt(v); if (v >= win) clearInterval(t); }, 40);
      if (win >= bet * 15) {
        FX.play('jackpot'); FX.confetti(140);
        const b = document.createElement('div'); b.className = 'bigwin'; b.innerHTML = `<b>${win >= bet * 50 ? 'JACKPOT !' : 'MÉGA GAIN !'}</b><span>+${fmt(win)} pépites</span>`;
        document.body.appendChild(b); setTimeout(() => b.remove(), 3000);
      } else FX.play('slotwin');
    }
    refreshWallet();
    if (Wallet.coins < 1 && Wallet.canHelp()) renderMachineHead();
  }
  function renderMachineHead() { const h = document.querySelector('#casinoInner .casino-head'); if (h) h.outerHTML = head('lobby'); }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-slot]'); if (!b) return;
    switch (b.dataset.slot) {
      case 'home': if (!spinning) Shop.closeSide(); break;
      case 'lobby': if (!spinning) { cur = null; renderLobby(); } break;
      case 'open': cur = MACHINES.find(m => m.id === b.dataset.id); lastGrid = null; renderMachine(); break;
      case 'spin': spin(); break;
      case 'bet': if (!spinning) { betIdx = Math.max(0, Math.min(BETS.length - 1, betIdx + +b.dataset.d)); $('#slotBet').textContent = betLabel(betIdx); } break;
      case 'help': if (Wallet.help()) { FX.toast('🆘 Le patron glisse 150 pépites dans ta poche. Chut !'); cur ? renderMachineHead() : renderLobby(); } break;
    }
  });
  document.addEventListener('keydown', e => {
    if (e.code === 'Space' && cur && App.sideScreen === 'casino' && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); spin(); }
  });

  return { MACHINES, open, rtp, evaluate, roll };
})();
