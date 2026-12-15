/* Interface : accueil, salon, vote, table */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('fr-FR');
const EMOTES = ['😂', '😎', '😡', '😭', '🤑', '🙏', '🤡', '🔥'];

const App = {
  me: { id: null, name: localStorage.getItem('tv-name') || '', avatar: localStorage.getItem('tv-avatar') || 'bob' },
  isHost: false, room: null, game: null, net: null, host: null,
  send: () => {}, deadline: 0, voteDeadline: 0, seen: new Set(), newIdx: 0,
  actionSig: '', overSig: '', bjPending: 0, bjRound: 0, lastBet: 0, turnKey: '', seatPos: {},
};

/* ---------- Accueil ---------- */
function initHome() {
  $('#name').value = App.me.name;
  const grid = $("#avatarGrid");
  renderAvatarGrid();
  grid.addEventListener('click', e => {
    const b = e.target.closest('.av-pick'); if (!b) return;
    App.me.avatar = b.dataset.av; localStorage.setItem('tv-avatar', App.me.avatar);
    grid.querySelectorAll('.av-pick').forEach(x => x.classList.toggle('sel', x === b));
  });
  const code = new URLSearchParams(location.search).get('code');
  if (code) { $('#joinCode').value = code.toUpperCase().slice(0, 5); $('#name').focus(); }
  $('#btnCreate').onclick = createRoom;
  $('#btnJoin').onclick = joinRoom;
  $('#joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom(); });
  $('#joinCode').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
}
function renderAvatarGrid() {
  $("#avatarGrid").innerHTML = Avatars.LIST.map(a => `
    <button class="av-pick ${a.k === App.me.avatar ? "sel" : ""}" data-av="${a.k}" title="${esc(a.n)}">
      ${Avatars.html({ ...Shop.cleanLook(a.k, Wallet.look), base: a.k }, "happy")}<span>${esc(a.n)}</span>
    </button>`).join("");
}
function readName() {
  const n = $('#name').value.trim().replace(/[<>&"]/g, '').slice(0, 16);
  if (!n) { homeErr('Choisis un pseudo 😉'); $('#name').focus(); return null; }
  App.me.name = n; localStorage.setItem('tv-name', n);
  return n;
}
const homeErr = t => { $('#homeErr').textContent = t; };
function busy(t) { $('#busy').classList.toggle('hidden', !t); if (t) $('#busy p').textContent = t; }

async function createRoom() {
  if (!readName()) return;
  busy('Création de la table…');
  let room = null;
  const net = await Net.host({
    data: (pid, m) => room && room.onMessage(pid, m),
    close: pid => room && room.leave(pid),
  });
  busy(false);
  App.isHost = true; App.me.id = 'host'; App.net = net;
  room = App.host = new HostRoom(net.code, { ...App.me, avatar: Shop.myAvatar() }, (pid, msg) => {
    if (pid === 'host') queueMicrotask(() => receive(msg)); else net.send(pid, msg);
  });
  App.send = m => room.onMessage('host', m);
  if (net.offline) FX.toast('⚠️ Serveur de mise en relation injoignable : mode solo contre les IA uniquement.');
  room.sync();
}

async function joinRoom() {
  if (!readName()) return;
  const code = $('#joinCode').value.trim().toUpperCase();
  if (code.length !== 5) return homeErr('Le code fait 5 caractères.');
  busy('Connexion à la table ' + code + '…');
  try {
    App.code = code; sessionStorage.setItem("tv-room", code);
    await connect(code);
    App.lastMsg = Date.now();
    setInterval(() => App.send({ t: 'ping' }), 3000);
    setInterval(() => { if (App.room && Date.now() - App.lastMsg > 12000) connLost(); }, 2000);
    busy('En attente de l\'hôte…');
  } catch (e) { sessionStorage.removeItem("tv-room"); busy(false); homeErr(e.message); }
}
/* jeton propre à l'onglet (survit au rechargement) pour reprendre son siège */
const TOKEN = sessionStorage.getItem('tv-token') || (() => {
  const t = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now());
  sessionStorage.setItem('tv-token', t); return t;
})();
async function connect(code) {
  const conn = await Net.join(code, { data: m => { App.lastMsg = Date.now(); receive(m); }, close: connLost });
  App.net = conn; App.me.id = conn.id; App.send = m => conn.send(m);
  conn.send({ t: "join", name: App.me.name, avatar: Shop.myAvatar(), token: TOKEN });
}
async function connLost() {
  if (App.leaving || App.reconnecting) return;
  App.reconnecting = true;
  const banner = $('#netbanner');
  for (let i = 1; i <= 5; i++) {
    banner.textContent = `📡 Connexion perdue — reconnexion (${i}/5)…`; banner.classList.remove('hidden');
    try { App.net && App.net.close(); } catch (e) { /* ignore */ }
    try {
      await connect(App.code);
      App.lastMsg = Date.now(); App.reconnecting = false; banner.classList.add('hidden');
      return;
    } catch (e) { await new Promise(r => setTimeout(r, 2500)); }
  }
  banner.classList.add('hidden');
  App.reconnecting = false;
  hostLost();
}
function hostLost() {
  if (App.leaving) return;
  sessionStorage.removeItem("tv-room");
  App.leaving = true;
  overlay(`<div class="over-box"><h2>🔌 Connexion perdue</h2><p>L'hôte a quitté la partie ou la connexion a été coupée.</p>
    <button class="btn gold big" onclick="location.href=location.pathname">Retour à l'accueil</button></div>`);
}
function overlay(html) { const o = $('#over'); o.innerHTML = html; o.classList.toggle('hidden', !html); }

/* ---------- Réception ---------- */
function receive(msg) {
  if (!msg) return;
  switch (msg.t) {
    case 'sync':
      busy(false);
      App.room = msg.room; App.game = msg.game;
      App.deadline = msg.game && msg.game.turnLeft > 0 ? Date.now() + msg.game.turnLeft : 0;
      App.voteDeadline = msg.room.voteLeft ? Date.now() + msg.room.voteLeft : 0;
      render();
      break;
    case 'event': onEvent(msg.ev); break;
    case 'welcome': if (msg.id) App.me.id = msg.id; break;
    case 'error': busy(false); sessionStorage.removeItem("tv-room"); App.leaving = true; App.net && App.net.close(); show('home'); homeErr(msg.text); break;
    case 'kicked': sessionStorage.removeItem("tv-room"); App.leaving = true; App.net && App.net.close(); show('home'); homeErr('L\'hôte vous a retiré de la table.'); break;
  }
}
function onEvent(ev) {
  switch (ev.type) {
    case 'toast': FX.toast(ev.text); break;
    case 'sound': FX.play(ev.name); break;
    case 'bankrupt': FX.bankrupt(ev); break;
    case 'vote': voteAnimation(ev); break;
    case "gameover": FX.play("win"); FX.confetti(); Shop.reward(ev); break;
    case "drink": Shop.onDrink(ev); break;
    case "secret": Shop.onSecret(ev); break;
  }
  Croupier.onEvent(ev);
  switch (ev.type) {
    case "powerFail": Shop.onPowerFail(ev); break;
    case 'emote': showEmote(ev.id, ev.e); break;
    case 'announce': announce(ev); break;
  }
}

function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
function render() {
  const r = App.room; if (!r) return;
  if (App.sideScreen) { if (r.phase === "lobby") return; App.sideScreen = null; }
  if (r.phase === 'lobby') { overlay(''); App.overSig = ''; App.lastReward = null; $("#bag").classList.add("hidden"); show('lobby'); renderLobby(); }
  else if (r.phase === 'vote' || r.phase === 'voteResult') { show('vote'); renderVote(); }
  else if (r.phase === 'playing' && App.game) { show('game'); renderGame(); }
}

/* ---------- Salon ---------- */
function renderLobby() {
  const r = App.room, host = App.isHost;
  const link = location.origin + location.pathname + '?code=' + r.code;
  const lvlSel = p => host
    ? `<select data-level="${p.id}">${AI.LEVELS.map(l => `<option value="${l.id}" ${l.id === p.level ? 'selected' : ''}>${l.emoji} ${l.name}</option>`).join('')}</select>`
    : `<span class="tag">${AI.LEVELS[p.level - 1].emoji} ${AI.LEVELS[p.level - 1].name}</span>`;
  const cards = r.players.map(p => `
    <div class="pcard ${p.id === App.me.id ? 'me' : ''}">
      ${host && !p.isHost ? `<button class="x" data-act="remove" data-id="${p.id}" title="Retirer">✕</button>` : ''}
      ${Avatars.html(p.avatar, 'happy')}
      <div class="pname">${esc(p.name)}</div>
      ${p.isHost ? '<span class="tag gold">⭐ Hôte</span>' : p.isAI ? lvlSel(p) : '<span class="tag">🧑 Humain</span>'}
    </div>`).join('');
  const empty = Array.from({ length: Math.max(0, 8 - r.players.length) }, () => '<div class="pcard empty">Place libre</div>').join('');
  const s = r.settings;
  const opt = (k, vals, lab) => `<label>${lab}<select data-setting="${k}" ${host ? '' : 'disabled'}>${vals.map(([v, t]) => `<option value="${v}" ${s[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const enough = r.players.length >= 3;
  $('#lobbyInner').innerHTML = `
    <div class="lobby-head">
      <div><div class="small">Code de la partie</div><div class="code">${esc(r.code)}</div></div>
      <div class="share">
        ${r.code === 'SOLO' ? '<p class="small">Mode hors-ligne : ajoute des IA pour jouer.</p>' : `
        <p class="small">Tes amis vont sur ce site et tapent le code, ou utilisent le lien :</p>
        <div class="linkrow"><input readonly value="${esc(link)}"><button class="btn blue" data-act="copy" data-v="${esc(link)}">📋 Copier</button></div>`}
      </div>
    </div>
    <h3>Joueurs (${r.players.length}/8)</h3>
    <div class="lobby-side">💰 <b class="coins">${fmt(Wallet.coins)}</b> pépites <button class="btn sm" data-side="wardrobe">👕 Garde-robe</button><button class="btn sm" data-side="shop">🛍️ Boutique</button></div>
    <div class="pgrid">${cards}${empty}</div>
    <div class="lobby-foot">
      <div class="settings">
        ${opt('stack', [[500, '500'], [1000, '1 000'], [2000, '2 000'], [5000, '5 000'], [10000, '10 000']], '🪙 Jetons de départ')}
        ${opt('sb', [[5, '5 / 10'], [10, '10 / 20'], [25, '25 / 50'], [50, '50 / 100'], [100, '100 / 200']], '♠️ Blindes (poker)')}
        ${opt('blindEvery', [[0, 'Jamais'], [5, 'Toutes les 5 mains'], [10, 'Toutes les 10 mains'], [15, 'Toutes les 15 mains'], [20, 'Toutes les 20 mains']], '⬆️ Hausse des blindes')}
        ${opt('turnTime', [[15, '15 s'], [30, '30 s'], [45, '45 s'], [60, '60 s']], '⏱️ Temps de parole')}
        ${opt('bjRounds', [[5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']], '🂡 Manches (blackjack)')}
        ${opt('minBet', [[5, '5'], [10, '10'], [25, '25'], [50, '50'], [100, '100']], '🂡 Mise minimum')}
      </div>
      ${host ? `
      <div class="host-ctl">
        <div class="addai">
          <select id="aiLevel">${AI.LEVELS.map(l => `<option value="${l.id}" ${l.id === 2 ? 'selected' : ''}>${l.emoji} ${l.name} — ${l.desc}</option>`).join('')}</select>
          <button class="btn blue" data-act="addAI" ${r.players.length >= 8 ? 'disabled' : ''}>🤖 Ajouter une IA</button>
        </div>
        <button class="btn" data-act="previewBk">🎬 Aperçu d\'une élimination</button>
        <button class="btn gold big" data-act="startVote" ${enough ? '' : 'disabled'}>🗳️ Lancer le vote du jeu</button>
        ${enough ? '' : '<p class="small">Il faut au moins 3 joueurs : ajoute des IA pour compléter.</p>'}
      </div>` : '<div class="host-ctl"><p class="wait">⏳ En attente du lancement par l\'hôte…</p><button class="btn" data-act="previewBk">🎬 Aperçu d\'une élimination</button></div>'}
    </div>`;
}

/* ---------- Vote ---------- */
function renderVote() {
  const r = App.room;
  const myVote = App.myVote;
  const humans = r.players.filter(p => !p.isAI);
  const left = Math.max(0, App.voteDeadline - Date.now());
  $('#voteInner').innerHTML = `
    <h2>À quoi on joue ? 🗳️</h2>
    <p class="small">Chaque humain vote. Égalité = tirage au sort !</p>
    ${r.phase === 'vote' ? `<div class="vbar"><i style="animation-duration:${left}ms"></i></div>` : ''}
    <div class="vote-cards">
      <button class="vcard poker ${myVote === 'poker' ? 'sel' : ''}" data-act="vote" data-g="poker" ${r.phase !== 'vote' ? 'disabled' : ''}>
        <div class="vic">🃏</div><div class="vt">Poker</div><div class="vs">Texas Hold'em — le dernier debout gagne</div><div class="vc">${r.counts.poker} vote(s)</div>
      </button>
      <button class="vcard bj ${myVote === 'blackjack' ? 'sel' : ''}" data-act="vote" data-g="blackjack" ${r.phase !== 'vote' ? 'disabled' : ''}>
        <div class="vic">🂡</div><div class="vt">Blackjack</div><div class="vs">Tous contre la banque — ${r.settings.bjRounds} manches</div><div class="vc">${r.counts.blackjack} vote(s)</div>
      </button>
    </div>
    <div class="voters">${humans.map(p => `<div class="voter ${r.voted.includes(p.id) ? 'ok' : ''}">${Avatars.html(p.avatar, r.voted.includes(p.id) ? 'happy' : 'normal')}<span>${esc(p.name)}</span></div>`).join('')}</div>
    ${App.isHost && r.phase === 'vote' ? '<button class="btn" data-act="endVote">⏩ Clore le vote</button>' : ''}`;
}
function voteAnimation(ev) {
  FX.play('vote');
  const el = document.createElement('div');
  el.className = 'vote-anim';
  el.innerHTML = `<div class="small">${ev.tie ? 'Égalité ! Tirage au sort…' : 'Le peuple a parlé…'}</div><div class="slot"><span>🃏 POKER</span></div>`;
  document.body.appendChild(el);
  const span = el.querySelector('.slot span');
  const names = { poker: '🃏 POKER', blackjack: '🂡 BLACKJACK' };
  let i = 0, delay = 60;
  const spin = () => {
    i++; span.textContent = i % 2 ? names.blackjack : names.poker;
    if (delay < 380) { delay *= 1.18; setTimeout(spin, delay); }
    else { span.textContent = names[ev.result]; el.classList.add('done'); FX.confetti(80); }
  };
  spin();
  setTimeout(() => el.remove(), 3900);
  App.myVote = null;
}

/* ---------- Table ---------- */
function cardHTML(c, key, cls = '') {
  const k = key + ':' + c;
  let anim = '';
  if (!App.seen.has(k)) { App.seen.add(k); anim = `deal" style="animation-delay:${(App.newIdx++) * 0.07}s`; }
  if (c < 0) return `<div class="card back ${cls} ${anim}"></div>`;
  return `<div class="card ${cls} ${Cards.isRed(c) ? 'red' : ''} ${anim}"><b>${Cards.RANKS[Cards.rank(c)]}</b><i>${Cards.SUITS[Cards.suit(c)]}</i></div>`;
}
function timerHTML(g) {
  const left = Math.max(0, App.deadline - Date.now());
  if (!left) return '';
  return `<div class="timer"><i style="animation-duration:${g.turnTotal}ms;animation-delay:-${Math.max(0, g.turnTotal - left)}ms"></i></div>`;
}
function seatAngle(i, n, myIdx, type) {
  if (type === 'poker') return Math.PI / 2 + ((i - myIdx + n) % n) * 2 * Math.PI / n;
  if (n === 1) return Math.PI / 2;
  const span = Math.min(220, 45 * n) * Math.PI / 180;
  return Math.PI / 2 + span / 2 - i * span / (n - 1);
}
function levelTag(s) { return s.isAI && s.level ? `<span class="lvl" title="IA ${AI.LEVELS[s.level - 1].name}">${AI.LEVELS[s.level - 1].emoji}</span>` : ''; }

function renderGame() {
  const g = App.game, r = App.room;
  if (App.seen.size > 3000) App.seen.clear();
  App.newIdx = 0;
  $('#topCode').textContent = r.code;
  $('#topInfo').textContent = g.type === 'poker'
    ? `Poker · Main n°${g.hand} · Blindes ${fmt(g.sb)}/${fmt(g.bb)}`
    : `Blackjack · Manche ${g.round}/${g.rounds} · Mise min ${g.minBet}`;
  $('#btnEnd').classList.toggle('hidden', !App.isHost || g.phase === 'over');
  $('#mute').textContent = FX.isMuted() ? '🔇' : '🔊';
  const table = $('#table');
  table.className = 'table ' + g.type;
  const myIdx = Math.max(0, g.seats.findIndex(s => s.id === App.me.id));
  const n = g.seats.length;
  let html = '';
  App.seatPos = {};
  g.seats.forEach((s, i) => {
    const a = seatAngle(i, n, myIdx, g.type);
    const R = g.type === 'poker' ? 46 : 44;
    const x = 50 + R * Math.cos(a), y = 50 + R * Math.sin(a);
    App.seatPos[s.id] = { x, y };
    html += g.type === 'poker' ? pokerSeat(s, g, x, y) : bjSeat(s, g, x, y);
    if (s.bet > 0) {
      const br = g.type === "poker" ? 25 : 27;
      html += `<div class="bet" style="left:${50 + br * Math.cos(a)}%;top:${50 + br * Math.sin(a)}%"><span class="chipico"></span>${fmt(s.bet)}</div>`;
    }
  });
  html += g.type === 'poker' ? pokerCenter(g) : bjCenter(g);
  $('#tableContent').innerHTML = html;
  renderActions(g);
  renderOver(g);
  Shop.afterRender(g);
  Croupier.update(g);
  const tk = g.toAct === App.me.id ? g.type + g.hand + g.round + g.street + g.currentBet : '';
  if (tk && tk !== App.turnKey) FX.play('turn');
  App.turnKey = tk;
}

const hlCls = (g, c, board) => !g.highlight || !g.highlight.length || c < 0 ? "" : g.highlight.includes(c) ? " hl" : board ? " dim" : "";
function pokerSeat(s, g, x, y) {
  const mood = s.out || s.folded ? 'sad' : s.won > 0 ? 'happy' : 'normal';
  const turn = g.toAct === s.id;
  const cls = ['seat', s.id === App.me.id && 'me', turn && 'turn', s.folded && 'folded', s.out && 'out', s.won > 0 && 'winner'].filter(Boolean).join(' ');
  const badge = s.won > 0 ? `+${fmt(s.won)}${s.handName ? ' · ' + s.handName : ''}` : s.handName || s.last;
  return `<div class="${cls}" data-id="${s.id}" style="left:${x}%;top:${y}%">
    <div class="hole">${s.out ? '' : s.cards.map((c, ci) => cardHTML(c, `p${g.hand}-${s.id}-${ci}`, (s.id === App.me.id ? "" : "sm") + hlCls(g, c, false))).join('')}</div>
    <div class="av-wrap">${Shop.seatTag(s.id)}${Avatars.html(s.avatar, mood)}${g.dealer === s.id && !s.out ? '<div class="dbtn">D</div>' : ''}</div>
    <div class="plate">${levelTag(s)}<b>${esc(s.name)}</b><span>${s.out ? '💀 Ruiné' : '🪙 ' + fmt(s.chips)}</span>${turn ? timerHTML(g) : ''}</div>
    ${badge ? `<div class="badge ${s.won > 0 ? 'win' : ''}">${esc(badge)}</div>` : ''}
  </div>`;
}
function pokerCenter(g) {
  const slots = Array.from({ length: 5 }, (_, i) => g.board[i] !== undefined ? cardHTML(g.board[i], `b${g.hand}-${i}`, hlCls(g, g.board[i], true)) : '<div class="card slot"></div>').join('');
  const totalPot = g.pot + g.seats.reduce((a, s) => a + s.bet, 0);
  return `<div class="center">
    <div class="board">${slots}</div>
    <div class="pot">Pot : <span class="chipico"></span>${fmt(totalPot)}</div>
    <div class="msg">${esc(g.message)}</div>
  </div>`;
}
function bjSeat(s, g, x, y) {
  const mood = s.out ? 'sad' : g.phase === 'results' && s.bet ? (s.delta > 0 ? 'happy' : s.delta < 0 ? 'sad' : 'normal') : 'normal';
  const turn = g.toAct === s.id;
  const cls = ['seat', 'bjs', s.id === App.me.id && 'me', turn && 'turn', s.out && 'out', g.phase === 'results' && s.delta > 0 && 'winner'].filter(Boolean).join(' ');
  const res = g.phase === 'results' && s.bet ? `${s.result} ${s.delta > 0 ? '+' + fmt(s.delta) : s.delta < 0 ? '−' + fmt(-s.delta) : ''}` : s.status;
  return `<div class="${cls}" data-id="${s.id}" style="left:${x}%;top:${y}%">
    <div class="hole bj">${s.cards.map((c, ci) => cardHTML(c, `j${g.round}-${s.id}-${ci}`, 'sm')).join('')}
      ${s.cards.length ? `<span class="total ${s.total > 21 ? 'bust' : ''}">${s.soft ? s.total - 10 + '/' : ''}${s.total}</span>` : ''}</div>
    <div class="av-wrap">${Shop.seatTag(s.id)}${Avatars.html(s.avatar, mood)}${turn || (g.phase === 'betting' && !s.ready && !s.out) ? timerHTML(g) : ''}</div>
    <div class="plate">${levelTag(s)}<b>${esc(s.name)}</b><span>${s.out ? '💀 Ruiné' : '🪙 ' + fmt(s.chips)}</span></div>
    ${res ? `<div class="badge ${g.phase === 'results' && s.delta > 0 ? 'win' : g.phase === 'results' && s.delta < 0 ? 'lose' : ''}">${esc(res)}</div>` : ''}
  </div>`;
}
function bjCenter(g) {
  const lost = g.seats.filter(s => s.bet && s.delta < 0).length, won = g.seats.filter(s => s.bet && s.delta > 0).length;
  const mood = g.phase === 'results' ? (lost > won ? 'happy' : 'sad') : 'normal';
  return `<div class="dealer-zone">
      <div class="dealer-av croupier" data-act="croupier" title="Marcel, le croupier">${Avatars.html(Croupier.LOOK, mood)}<b>Marcel</b></div>
      <div class="hole bj">${g.dealer.map((c, i) => cardHTML(c, `d${g.round}-${i}`)).join('')}
      ${g.dealer.length ? `<span class="total ${g.dealerTotal > 21 ? 'bust' : ''}">${g.dealerTotal}</span>` : ''}</div>
    </div>
    <div class="center bjc"><div class="msg">${esc(g.message)}</div><div class="rules">Le croupier tire jusqu'à 16 et reste à 17 · Blackjack payé 3 pour 2</div></div>`;
}

/* ---------- Barre d'actions ---------- */
function renderActions(g) {
  const me = g.seats.find(s => s.id === App.me.id);
  const emotes = `<div class="emotes">${EMOTES.map(e => `<button data-act="emote" data-e="${e}">${e}</button>`).join('')}</div>`;
  if (!me) { $('#actions').innerHTML = '<div class="info">👀 Spectateur</div>'; return; }
  let sig, html;
  if (g.type === 'poker') {
    const myTurn = g.toAct === me.id;
    sig = ['p', myTurn, g.currentBet, me.bet, me.chips, g.phase, g.street, g.hand, g.minRaiseTo, g.myHand, me.folded, me.out, g.toAct].join('|');
    if (sig === App.actionSig) return;
    if (myTurn) {
      const toCall = Math.min(g.currentBet - me.bet, me.chips);
      const maxTo = me.bet + me.chips, minTo = Math.min(g.minRaiseTo, maxTo);
      const potAll = g.pot + g.seats.reduce((a, s) => a + s.bet, 0);
      const clamp = v => Math.max(minTo, Math.min(maxTo, Math.round(v)));
      const canRaise = maxTo > g.currentBet;
      const verb = g.currentBet ? 'Relancer à' : 'Miser';
      html = `<div class="act-row">
        <button class="btn red" data-act="fold">Se coucher</button>
        ${toCall > 0 ? `<button class="btn blue" data-act="call">Suivre ${fmt(toCall)}${toCall >= me.chips ? ' (tapis)' : ''}</button>` : '<button class="btn blue" data-act="check">Parole ✋</button>'}
        ${canRaise ? `<div class="raise">
          <div class="presets">
            <button data-act="preset" data-v="${minTo}">Min</button>
            <button data-act="preset" data-v="${clamp(g.currentBet + (potAll + toCall) / 2)}">½ pot</button>
            <button data-act="preset" data-v="${clamp(g.currentBet + potAll + toCall)}">Pot</button>
            <button data-act="preset" data-v="${maxTo}">Tapis</button>
          </div>
          <input type="range" id="raiseRange" min="${minTo}" max="${maxTo}" step="1" value="${minTo}">
        </div>
        <button class="btn gold" data-act="raise">${verb} <span id="raiseVal">${fmt(minTo)}</span></button>` : ''}
      </div>`;
    } else {
      const cur = g.seats.find(s => s.id === g.toAct);
      const info = me.out ? '💀 Éliminé — tu regardes les autres souffrir' : me.folded && g.phase === 'betting' ? '🙈 Couché, patience…' : cur ? `⏳ Au tour de ${esc(cur.name)}…` : '';
      html = `<div class="info">${info}</div>`;
    }
    if (g.myHand) html += `<div class="myhand">Ta main : <b>${esc(g.myHand)}</b></div>`;
  } else {
    if (g.round !== App.bjRound) { App.bjRound = g.round; App.bjPending = 0; }
    const myTurn = g.toAct === me.id;
    sig = ['b', g.phase, g.round, myTurn, me.ready, me.out, me.chips, me.bet, me.cards.length, App.bjPending].join('|');
    if (sig === App.actionSig) return;
    if (me.out) html = '<div class="info">💀 Ruiné — la banque te remercie</div>';
    else if (g.phase === 'betting' && !me.ready) {
      const minB = Math.min(g.minBet, me.chips);
      html = `<div class="act-row">
        <div class="chips">${[5, 10, 25, 100, 500].filter(v => v <= me.chips).map(v => `<button class="pchip c${v}" data-act="chip" data-v="${v}">${v}</button>`).join('')}</div>
        <div class="pending">Mise : <b>${fmt(App.bjPending)}</b></div>
        <button class="btn" data-act="clearBet">Effacer</button>
        ${App.lastBet && App.lastBet <= me.chips ? `<button class="btn" data-act="sameBet">Même mise (${fmt(App.lastBet)})</button>` : ''}
        <button class="btn gold" data-act="bet" ${App.bjPending >= minB && App.bjPending > 0 ? '' : 'disabled'}>Miser ✔</button>
      </div>`;
    } else if (myTurn) {
      const canDouble = me.cards.length === 2 && me.chips >= me.bet;
      html = `<div class="act-row">
        <button class="btn blue" data-act="hit">🃏 Carte</button>
        <button class="btn red" data-act="stand">✋ Rester</button>
        ${canDouble ? `<button class="btn gold" data-act="double">✖️2 Doubler (${fmt(me.bet)})</button>` : ''}
      </div>`;
    } else {
      const cur = g.seats.find(s => s.id === g.toAct);
      html = `<div class="info">${g.phase === 'betting' ? '⏳ Les autres misent…' : cur ? `⏳ Au tour de ${esc(cur.name)}…` : g.phase === 'dealer' ? '🎩 La banque joue…' : ''}</div>`;
    }
  }
  App.actionSig = sig;
  $('#actions').innerHTML = `<div class="act-main">${html}</div>${emotes}`;
}

function renderOver(g) {
  if (g.phase !== 'over') { if (App.overSig) { overlay(''); App.overSig = ''; } return; }
  const sig = 'over' + g.ranking.length + App.isHost;
  if (sig === App.overSig) return;
  App.overSig = sig;
  const rk = g.ranking;
  const pod = [rk[1], rk[0], rk[2]].map((p, i) => p ? `
    <div class="pod p${[2, 1, 3][i]}">
      ${Avatars.html(p.avatar, i === 1 ? 'happy' : 'normal')}
      <b>${esc(p.name)}</b>${p.chips !== undefined ? `<span>🪙 ${fmt(p.chips)}</span>` : ''}
      <div class="step">${['🥈', '🥇', '🥉'][i]}</div>
    </div>` : '<div class="pod empty"></div>').join('');
  const rest = rk.slice(3).map((p, i) => `<li>${i + 4}. ${esc(p.name)}${p.chips !== undefined ? ' — 🪙 ' + fmt(p.chips) : ''}</li>`).join('');
  overlay(`<div class="over-box">
    <h2>${esc(g.message)}</h2>
    ${Shop.rewardHTML()}
    <div class="podium">${pod}</div>
    ${rest ? `<ol class="rest">${rest}</ol>` : ''}
    ${App.isHost ? '<button class="btn gold big" data-act="lobby">🔁 Retour au salon (nouveau vote)</button>' : '<p class="wait">⏳ L\'hôte va relancer une partie…</p>'}
  </div>`);
}

/* ---------- Annonces du commentateur ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
const ANN = {
  allin: {
    ico: '💥', title: 'TAPIS !', prio: 3, pitch: 1.15, ms: 2800,
    line: e => `${e.name} pousse ${fmt(e.amount)} jetons au milieu`,
    say: ['Tapis ! {n} pousse tous ses jetons !', '{n} fait tapis ! Ça sent la poudre !', 'All-in pour {n} ! Qui ose suivre ?', '{n} envoie tout ! {a} jetons au milieu !', 'Oh là là, {n} met tout son tapis !'],
  },
  raise: {
    ico: '🔥', title: 'GROSSE RELANCE', prio: 2, pitch: 1.05, ms: 2400,
    line: e => `${e.name} relance à ${fmt(e.amount)} (+${e.pct} % du pot)`,
    say: ['Grosse relance de {n} !', '{n} met la pression : {a} jetons !', 'Ouh là, {n} relance fort !', '{n} monte à {a}. Qui suit ?', '{n} sort l\'artillerie lourde !'],
  },
  bet: {
    ico: '🔥', title: 'GROSSE MISE', prio: 2, pitch: 1.05, ms: 2400,
    line: e => `${e.name} mise ${fmt(e.amount)} (${e.pct} % du pot)`,
    say: ['Grosse mise de {n} !', '{n} attaque avec {a} jetons !', '{n} ouvre fort : {a} jetons !', '{n} tape du poing sur la table !'],
  },
  fold: {
    ico: '🙈', title: 'COUCHÉ', prio: 1, pitch: 0.95, ms: 1500,
    line: e => `${e.name} jette ses cartes`,
    say: ['{n} se couche.', '{n} jette ses cartes.', '{n} abandonne.', '{n} passe son tour. Sage décision… ou pas.', 'Et {n} se couche, les mains moites.'],
  },
};
function announce(ev) {
  const a = ANN[ev.kind]; if (!a) return;
  const amount = fmt(ev.amount).replace(/\s/g, ' ');
  FX.say(pick(a.say).replace('{n}', ev.name).replace('{a}', amount), a.prio, a.pitch);
  showEmote(ev.id, a.ico + ' ' + a.title, 'shout k-' + ev.kind);
  // la bannière n'écrase pas une annonce plus importante encore affichée
  const now = Date.now();
  if (App.annUntil > now && App.annPrio > a.prio) return;
  App.annPrio = a.prio; App.annUntil = now + a.ms;
  const el = $('#announce');
  el.className = 'announce k-' + ev.kind;
  el.innerHTML = `<span class="ico">${a.ico}</span><div><b>${a.title}</b><small>${esc(a.line(ev))}</small></div>`;
  void el.offsetWidth; el.classList.add('show');
  clearTimeout(App.annT);
  App.annT = setTimeout(() => el.classList.remove('show'), a.ms);
}

function showEmote(id, e, cls = '') {
  const p = App.seatPos[id]; if (!p) return;
  const el = document.createElement('div');
  el.className = 'emote-pop ' + cls; el.textContent = e;
  el.style.left = (cls ? Math.min(84, Math.max(16, p.x)) : p.x) + '%'; el.style.top = p.y + '%'; // bulles d'annonce gardées à l'écran
  $('#emotes').appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

/* ---------- Interactions ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const act = b.dataset.act, v = b.dataset.v;
  const host = cmd => App.send({ t: 'host', ...cmd });
  const play = d => App.send({ t: 'act', d });
  switch (act) {
    case 'copy': navigator.clipboard.writeText(v).then(() => FX.toast('🔗 Lien copié !')).catch(() => FX.toast('Copie impossible, copie le lien à la main.')); break;
    case 'addAI': host({ cmd: 'addAI', level: +$('#aiLevel').value }); break;
    case 'remove': host({ cmd: 'remove', id: b.dataset.id }); break;
    case 'startVote': host({ cmd: 'startVote' }); break;
    case 'endVote': host({ cmd: 'endVote' }); break;
    case 'vote': App.myVote = b.dataset.g; App.send({ t: 'vote', g: b.dataset.g }); renderVote(); break;
    case 'lobby': host({ cmd: 'lobby' }); break;
    case 'fold': play({ a: 'fold' }); break;
    case 'check': play({ a: 'check' }); break;
    case 'call': play({ a: 'call' }); break;
    case 'raise': play({ a: 'raise', amount: +$('#raiseRange').value }); break;
    case 'preset': { const r = $('#raiseRange'); if (r) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } break; }
    case 'chip': {
      const me = App.game.seats.find(s => s.id === App.me.id);
      App.bjPending = Math.min(me.chips, App.bjPending + +v); FX.play('chip'); renderActions(App.game); break;
    }
    case 'clearBet': App.bjPending = 0; renderActions(App.game); break;
    case 'sameBet': App.bjPending = App.lastBet; renderActions(App.game); break;
    case 'bet': App.lastBet = App.bjPending; play({ a: 'bet', amount: App.bjPending }); break;
    case 'hit': play({ a: 'hit' }); break;
    case 'stand': play({ a: 'stand' }); break;
    case 'double': play({ a: 'double' }); break;
    case "previewBk": FX.bankrupt({ name: App.me.name, avatar: Shop.myAvatar() }); break;
    case 'emote': App.send({ t: 'emote', e: b.dataset.e }); break;
    case "croupier": Croupier.poke(); break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'raiseRange') $('#raiseVal').textContent = fmt(e.target.value) + (+e.target.value === +e.target.max ? ' (tapis)' : '');
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.level) App.send({ t: 'host', cmd: 'setLevel', id: t.dataset.level, level: +t.value });
  if (t.dataset.setting) App.send({ t: 'host', cmd: 'settings', settings: { [t.dataset.setting]: +t.value } });
});
$('#mute').onclick = () => { $('#mute').textContent = FX.toggleMute() ? '🔇' : '🔊'; };
const syncMusicBtns = () => document.querySelectorAll(".musicbtn").forEach(b => { const on = FX.isMusicOn(); b.classList.toggle("off", !on); b.title = on ? "Couper la musique" : "Lancer la musique"; });
document.querySelectorAll(".musicbtn").forEach(b => b.onclick = () => { FX.toggleMusic(); syncMusicBtns(); });
syncMusicBtns();
const syncVoiceBtn = () => document.querySelectorAll(".voicebtn").forEach(b => { const on = FX.isVoiceOn(); b.classList.toggle("off", !on); b.title = on ? "Couper le commentateur" : "Activer le commentateur"; if (!FX.hasSpeech) b.classList.add("hidden"); });
document.querySelectorAll(".voicebtn").forEach(b => b.onclick = () => { FX.toggleVoice(); syncVoiceBtn(); });
syncVoiceBtn();
$('#btnEnd').onclick = () => { if (confirm('Terminer la partie maintenant et afficher le classement ?')) App.send({ t: 'host', cmd: 'endGame' }); };
document.querySelectorAll('[data-quit]').forEach(b => b.onclick = () => {
  if (!confirm(App.isHost ? 'Quitter ? La partie s\'arrêtera pour tout le monde.' : 'Quitter la partie ?')) return;
  sessionStorage.removeItem("tv-room");
  App.leaving = true; App.net && App.net.close(); location.href = location.pathname;
});
window.addEventListener('beforeunload', e => { if (App.room && App.isHost && !App.leaving) { e.preventDefault(); e.returnValue = ''; } });
// rafraîchit le minuteur du vote
setInterval(() => { if (App.room && App.room.phase === 'vote') { const bar = $('.vbar i'); if (!bar) renderVote(); } }, 1000);

window.addEventListener("DOMContentLoaded", () => {
initHome();
if (sessionStorage.getItem("tv-room") && App.me.name) { $("#joinCode").value = sessionStorage.getItem("tv-room"); joinRoom(); }
});
