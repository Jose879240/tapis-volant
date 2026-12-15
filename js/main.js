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
    case 'revive': FX.revive(ev); break;
    case 'vote': voteAnimation(ev); break;
    case "gameover": FX.play("win"); FX.confetti(); Shop.reward(ev); break;
    case "drink": Shop.onDrink(ev); break;
    case 'tip': Shop.onTip(ev); break;
    case 'tipFail': Wallet.add(ev.amount); FX.toast('↩️ ' + ev.text); break;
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
        ${opt('stack', [[500, '500'], [1000, '1 000'], [2000, '2 000'], [5000, '5 000'], [10000, '10 000'], [20000, '20 000'], [50000, '50 000']], '🪙 Jetons de départ')}
        ${opt('sb', [[5, '5 / 10'], [10, '10 / 20'], [25, '25 / 50'], [50, '50 / 100'], [100, '100 / 200'], [250, '250 / 500'], [500, '500 / 1 000']], '♠️ Blindes (poker)')}
        ${opt('blindEvery', [[0, 'Jamais'], [5, 'Toutes les 5 mains'], [10, 'Toutes les 10 mains'], [15, 'Toutes les 15 mains'], [20, 'Toutes les 20 mains']], '⬆️ Hausse des blindes')}
        ${opt('turnTime', [[15, '15 s'], [30, '30 s'], [45, '45 s'], [60, '60 s']], '⏱️ Temps de parole')}
        ${opt('bjRounds', [[5, '5'], [10, '10'], [15, '15'], [20, '20'], [30, '30']], '🂡 Manches (blackjack, baccara, craps)')}
        ${opt('minBet', [[5, '5'], [10, '10'], [25, '25'], [50, '50'], [100, '100'], [250, '250'], [500, '500']], '🂡 Mise minimum')}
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
const VOTE_GAMES = [
  ['poker', '🃏', 'Poker', 'Texas Hold\'em — le dernier debout gagne'],
  ['blackjack', '🂡', 'Blackjack', 'Tous contre la banque — {n} manches'],
  ['baccarat', '🎴', 'Baccara', 'Joueur, Banque ou Égalité ? — {n} manches'],
  ['craps', '🎲', 'Craps', 'Chacun lance les dés à son tour — {n} manches'],
];
function renderVote() {
  const r = App.room;
  const myVote = App.myVote;
  const humans = r.players.filter(p => !p.isAI);
  const left = Math.max(0, App.voteDeadline - Date.now());
  $('#voteInner').innerHTML = `
    <h2>À quoi on joue ? 🗳️</h2>
    <p class="small">Chaque humain vote. Égalité = tirage au sort !</p>
    ${r.phase === 'vote' ? `<div class="vbar"><i style="animation-duration:${left}ms"></i></div>` : ''}
    <div class="vote-cards four">
      ${VOTE_GAMES.map(([id, ic, name, sub]) => `<button class="vcard ${id} ${myVote === id ? 'sel' : ''}" data-act="vote" data-g="${id}" ${r.phase !== 'vote' ? 'disabled' : ''}>
        <div class="vic">${ic}</div><div class="vt">${name}</div><div class="vs">${sub.replace('{n}', r.settings.bjRounds)}</div><div class="vc">${r.counts[id] || 0} vote(s)</div>
      </button>`).join('')}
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
  const names = Object.fromEntries(VOTE_GAMES.map(([id, ic, n]) => [id, ic + ' ' + n.toUpperCase()])), order = VOTE_GAMES.map(v => v[0]);
  let i = 0, delay = 60;
  const spin = () => {
    i++; span.textContent = names[order[i % order.length]];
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
/* rond central du croupier : au centre de la table ronde, au milieu du bord plat de la table en arc */
const pitAt = arc => ({ x: 50, y: arc ? 15 : 50 });
function seatXY(i, n, myIdx, type) {
  if (n < 4) {   // table en arc de cercle : les sièges suivent l'arc, face au croupier
    const slot = type === 'poker' ? (i - myIdx + Math.floor(n / 2) + n) % n : i;
    const angs = n === 1 ? [90] : n === 2 ? [125, 55] : [152, 90, 28];
    const a = angs[slot] * Math.PI / 180;
    return { x: 50 + 40 * Math.cos(a), y: 14 + 74 * Math.sin(a) };
  }
  let a;
  if (type === 'poker') a = Math.PI / 2 + ((i - myIdx + n) % n) * 2 * Math.PI / n;
  else { const span = Math.min(260, 45 * n) * Math.PI / 180; a = Math.PI / 2 + span / 2 - i * span / (n - 1); }
  const R = type === 'poker' ? 46 : 44;
  return { x: 50 + R * Math.cos(a), y: 50 + R * Math.sin(a) };
}
function levelTag(s) { return s.isAI && s.level ? `<span class="lvl" title="IA ${AI.LEVELS[s.level - 1].name}">${AI.LEVELS[s.level - 1].emoji}</span>` : ''; }

function renderGame() {
  const g = App.game, r = App.room;
  if (App.seen.size > 3000) App.seen.clear();
  App.newIdx = 0;
  $('#topCode').textContent = r.code;
  $('#topInfo').textContent = g.type === 'poker'
    ? `Poker · Main n°${g.hand} · Blindes ${fmt(g.sb)}/${fmt(g.bb)}`
    : `${{ blackjack: 'Blackjack', baccarat: 'Baccara', craps: 'Craps' }[g.type]} · Manche ${g.round}/${g.rounds} · Mise min ${g.minBet}`;
  $('#btnEnd').classList.toggle('hidden', !App.isHost || g.phase === 'over');
  $('#mute').textContent = FX.isMuted() ? '🔇' : '🔊';
  const table = $('#table');
  const myIdx = Math.max(0, g.seats.findIndex(s => s.id === App.me.id));
  const n = g.seats.length, arc = n < 4, pit = pitAt(arc);
  table.className = 'table ' + g.type + (arc ? ' arc' : '');
  let html = '<div class="pit"></div>';
  App.seatPos = {};
  g.seats.forEach((s, i) => {
    const { x, y } = seatXY(i, n, myIdx, g.type);
    App.seatPos[s.id] = { x, y };
    html += g.type === 'poker' ? pokerSeat(s, g, x, y) : bjSeat(s, g, x, y);
    const stake = s.stake || s.bet;
    if (stake > 0) {
      const k = arc ? 0.24 : g.type === "poker" ? 0.42 : 0.36;   // jetons posés entre le joueur et le croupier
      html += `<div class="bet" style="left:${x + (pit.x - x) * k}%;top:${y + (pit.y - y) * k}%"><span class="chipico"></span>${fmt(stake)}</div>`;
    }
  });
  html += { poker: pokerCenter, blackjack: bjCenter, baccarat: bacCenter, craps: crapsCenter }[g.type](g);
  $('#tableContent').innerHTML = html;
  renderActions(g);
  renderOver(g);
  Shop.afterRender(g);
  Croupier.update(g);
  const tk = g.toAct === App.me.id ? g.type + g.hand + g.round + g.street + g.currentBet : '';
  if (tk && tk !== App.turnKey) FX.play('turn');
  App.turnKey = tk;
}

/* ---------- Réanimation par l'hôte ---------- */
const reviveBtn = (s, g) => s.out && App.isHost && g.phase !== 'over' ? `<button class="revive-btn" data-act="reviveAsk" data-id="${s.id}" title="Le ramener à la table">⚡ Réanimer</button>` : '';
function reviveAsk(id) {
  const g = App.game, s = g && g.seats.find(x => x.id === id);
  if (!s || !s.out) return;
  const st = App.room.settings.stack;
  const amts = [...new Set([st, Math.round(st / 2), Math.round(st / 4), 1000].filter(v => v > 0))].sort((a, b) => b - a);
  $('#bag').innerHTML = `<div class="over-box bag revive-box"><h2>⚡ Réanimer ${esc(s.name)}</h2>
    <div class="rv-pick">${Avatars.html(s.avatar, 'sad')}</div>
    <p>Avec combien de jetons revient-il à la table ?</p>
    <div class="tip-amts">${amts.map(v => `<button class="btn ${v === st ? 'gold' : ''}" data-act="reviveDo" data-id="${id}" data-v="${v}">${fmt(v)}${v === st ? ' (départ)' : ''}</button>`).join('')}</div>
    <p class="small">Il reprend dès la main ou la manche suivante.</p>
    <button class="btn ghost" data-act="reviveClose">Annuler</button></div>`;
  $('#bag').classList.remove('hidden');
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
    ${reviveBtn(s, g)}
  </div>`;
}
function pokerCenter(g) {
  const slots = Array.from({ length: 5 }, (_, i) => g.board[i] !== undefined ? cardHTML(g.board[i], `b${g.hand}-${i}`, hlCls(g, g.board[i], true)) : '<div class="card slot"></div>').join('');
  const totalPot = g.pot + g.seats.reduce((a, s) => a + s.bet, 0);
  return `<div class="zt"><div class="board">${slots}</div></div>
    <div class="zb"><div class="pot">Pot : <span class="chipico"></span>${fmt(totalPot)}</div><div class="msg">${esc(g.message)}</div></div>`;
}
function bjSeat(s, g, x, y) {
  const mood = s.out ? 'sad' : g.phase === 'results' && s.bet ? (s.delta > 0 ? 'happy' : s.delta < 0 ? 'sad' : 'normal') : 'normal';
  const turn = g.toAct === s.id;
  const cls = ['seat', 'bjs', s.id === App.me.id && 'me', turn && 'turn', s.out && 'out', g.phase === 'results' && s.delta > 0 && 'winner'].filter(Boolean).join(' ');
  const res = g.phase === 'results' && s.bet ? `${s.result} ${s.delta > 0 ? '+' + fmt(s.delta) : s.delta < 0 ? '−' + fmt(-s.delta) : ''}` : s.status;
  return `<div class="${cls}" data-id="${s.id}" style="left:${x}%;top:${y}%">
    <div class="hole bj">${s.cards.map((c, ci) => cardHTML(c, `j${g.round}-${s.id}-${ci}`, 'sm')).join('')}
      ${s.cards.length ? `<span class="total ${s.total > 21 ? 'bust' : ''}">${s.soft ? s.total - 10 + '/' : ''}${s.total}</span>` : ''}</div>
    ${s.split ? `<div class="hole bj split">${s.split.cards.map((c, ci) => cardHTML(c, `js${g.round}-${s.id}-${ci}`, 'sm')).join('')}<span class="total ${s.split.total > 21 ? 'bust' : ''}">${s.split.total}</span></div>` : ''}
    <div class="av-wrap">${Shop.seatTag(s.id)}${Avatars.html(s.avatar, mood)}${g.shooter === s.id && !s.out ? '<div class="dbtn shooter" title="Lanceur">🎲</div>' : ''}${turn || (g.phase === 'betting' && !s.ready && !s.out) || (g.phase === 'insurance' && s.bet && !s.insDecided) ? timerHTML(g) : ''}</div>
    <div class="plate">${levelTag(s)}<b>${esc(s.name)}</b><span>${s.out ? '💀 Ruiné' : '🪙 ' + fmt(s.chips)}</span></div>
    ${res ? `<div class="badge ${g.phase === 'results' && s.delta > 0 ? 'win' : g.phase === 'results' && s.delta < 0 ? 'lose' : ''}">${esc(res)}</div>` : ''}
    ${reviveBtn(s, g)}
  </div>`;
}
function bjCenter(g) {
  return `<div class="zt"><div class="hole bj dealer">${g.dealer.map((c, i) => cardHTML(c, `d${g.round}-${i}`)).join('')}
      ${g.dealer.length ? `<span class="total ${g.dealerTotal > 21 ? 'bust' : ''}">${g.dealerTotal}</span>` : '<span class="zlabel">La banque</span>'}</div></div>
    <div class="zb"><div class="msg">${esc(g.message)}</div><div class="rules">Banque reste à 17 · Blackjack 3:2 · Assurance 2:1</div></div>`;
}
function bacCenter(g) {
  const hand = (k, label, cards, tot) => `<div class="bh ${k} ${g.winner === k ? 'win' : ''}"><span>${label}</span>
    <div class="hole bj">${cards.length ? cards.map((c, i) => cardHTML(c, `bc${g.round}-${k}-${i}`, 'sm')).join('') : '<div class="card sm slot"></div><div class="card sm slot"></div>'}</div>
    <b>${cards.length ? tot : '–'}</b></div>`;
  const road = g.history.slice().reverse().map(w => `<i class="rd ${w}">${w === 'player' ? 'J' : w === 'banker' ? 'B' : 'É'}</i>`).join('');
  return `<div class="zt"><div class="bac">${hand('player', 'Joueur', g.pHand, g.pTotal)}${hand('banker', 'Banque', g.bHand, g.bTotal)}</div></div>
    <div class="zb"><div class="msg">${esc(g.message)}</div><div class="road">${road}</div>
    <div class="rules">Le plus proche de 9 gagne · Joueur 1:1 · Banque 0,95:1 · Égalité 8:1</div></div>`;
}
const DIE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
function crapsCenter(g) {
  const dice = g.rolling ? `<div class="die rolling">🎲</div><div class="die rolling d2">🎲</div>`
    : g.dice.length ? g.dice.map((d, i) => `<div class="die ${App.lastRoll !== g.rollId ? 'land' : ''}" style="animation-delay:${i * 0.08}s">${DIE[d]}</div>`).join('') : '<div class="die idle">⚀</div><div class="die idle">⚀</div>';
  if (!g.rolling) App.lastRoll = g.rollId;
  const sum = !g.rolling && g.dice.length ? `<b class="dsum">${g.dice[0] + g.dice[1]}</b>` : '';
  return `<div class="zt"><div class="dice">${dice}${sum}</div><div class="puck ${g.point ? 'on' : ''}">${g.point ? 'ON · ' + g.point : 'OFF'}</div></div>
    <div class="zb"><div class="msg">${esc(g.message)}</div><div class="road">${g.rolls.map(r => `<i class="rd n${r === 7 ? 7 : ''}">${r}</i>`).join('')}</div>
    <div class="rules" title="Pass : 7 ou 11 gagne, 2, 3 ou 12 perd, sinon il faut refaire le point avant un 7. Don't Pass : l'inverse (12 remboursé). Field (1er lancer seulement) : 3, 4, 9, 10, 11 payés 1 pour 1, 2 et 12 payés 2 pour 1.">Pass : 7/11 ✔ 2/3/12 ✘ · Don't Pass : l'inverse · Field : 2-3-4-9-10-11-12 ⓘ</div></div>`;
}

/* ---------- Barre d'actions ---------- */
const TABLE_CHIPS = [5, 10, 25, 100, 500, 1000, 5000, 10000, 25000];
const chipLabel = v => v >= 1000 ? v / 1000 + 'k' : v;
function tableChips(me) {
  return `<div class="chips">${TABLE_CHIPS.filter(v => v <= me.chips).map(v => `<button class="pchip c${v}" data-act="chip" data-v="${v}">${chipLabel(v)}</button>`).join('')}</div>
    <button class="btn tapis" data-act="tapisBet" title="Miser tous tes jetons">TAPIS !</button>`;
}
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
        <button class="btn tapis" data-act="tapisPoker" data-to="${maxTo}" data-raise="${canRaise ? 1 : 0}" title="Tous tes jetons au milieu">TAPIS ! (${fmt(me.chips)})</button>
      </div>`;
    } else {
      const cur = g.seats.find(s => s.id === g.toAct);
      const info = me.out ? '💀 Éliminé — tu regardes les autres souffrir' : me.folded && g.phase === 'betting' ? '🙈 Couché, patience…' : cur ? `⏳ Au tour de ${esc(cur.name)}…` : '';
      html = `<div class="info">${info}</div>`;
    }
    if (g.myHand) html += `<div class="myhand">Ta main : <b>${esc(g.myHand)}</b></div>`;
  } else if (g.type === "blackjack") {
    if (g.round !== App.bjRound) { App.bjRound = g.round; App.bjPending = 0; }
    const myTurn = g.toAct === me.id;
    sig = ['b', g.phase, g.round, myTurn, me.ready, me.out, me.chips, me.bet, me.cards.length, App.bjPending, me.insDecided, me.canSplit, !!me.split].join('|');
    if (sig === App.actionSig) return;
    if (me.out) html = '<div class="info">💀 Ruiné — la banque te remercie</div>';
    else if (g.phase === 'betting' && !me.ready) {
      const minB = Math.min(g.minBet, me.chips);
      html = `<div class="act-row">
        ${tableChips(me)}
        <div class="pending">Mise : <b>${fmt(App.bjPending)}</b></div>
        <button class="btn" data-act="clearBet">Effacer</button>
        ${App.lastBet && App.lastBet <= me.chips ? `<button class="btn" data-act="sameBet">Même mise (${fmt(App.lastBet)})</button>` : ''}
        <button class="btn gold" data-act="bet" ${App.bjPending >= minB && App.bjPending > 0 ? '' : 'disabled'}>Miser ✔</button>
      </div>`;
    } else if (g.phase === 'insurance' && !me.insDecided) {
      const half = Math.floor(me.bet / 2);
      html = `<div class="act-row">
        <div class="info">🛡️ La banque montre un As. Assurer ${fmt(half)} jetons ? (payé 2 contre 1 si elle a un Blackjack)</div>
        <button class="btn gold" data-act="insure" data-v="1">🛡️ Assurer (${fmt(half)})</button>
        <button class="btn" data-act="insure" data-v="0">Non merci</button>
      </div>`;
    } else if (myTurn) {
      const canDouble = me.cards.length === 2 && me.chips >= me.bet;
      html = `<div class="act-row">
        <button class="btn blue" data-act="hit">🃏 Carte</button>
        <button class="btn red" data-act="stand">✋ Rester</button>
        ${canDouble ? `<button class="btn gold" data-act="double">✖️2 Doubler (${fmt(me.bet)})</button>` : ''}
        ${me.canSplit ? `<button class="btn" data-act="split">✂️ Séparer (${fmt(me.bet)})</button>` : ''}
      </div>`;
    } else {
      const cur = g.seats.find(s => s.id === g.toAct);
      html = `<div class="info">${g.phase === 'insurance' ? '🛡️ Les autres décident de s\'assurer…' : g.phase === 'betting' ? '⏳ Les autres misent…' : cur ? `⏳ Au tour de ${esc(cur.name)}…` : g.phase === 'dealer' ? '🎩 La banque joue…' : ''}</div>`;
    }
  }
  if (g.type === 'baccarat' || g.type === 'craps') {
    if (g.round !== App.bjRound) { App.bjRound = g.round; App.bjPending = 0; }
    if (!g.zones[App.zone]) App.zone = Object.keys(g.zones)[0];
    const myRoll = g.type === 'craps' && g.toAct === me.id;
    sig = ['k', g.type, g.phase, g.round, me.ready, me.out, me.chips, App.bjPending, App.zone, myRoll].join('|');
    if (sig === App.actionSig) return;
    if (me.out) html = '<div class="info">💀 Ruiné — la banque te remercie</div>';
    else if (g.phase === 'betting' && !me.ready) {
      const minB = Math.min(g.minBet, me.chips);
      html = `<div class="act-row">
        <div class="zones">${Object.entries(g.zones).map(([k, l]) => `<button class="zone z-${k} ${App.zone === k ? 'sel' : ''}" data-act="zone" data-v="${k}">${l}</button>`).join('')}</div>
        ${tableChips(me)}
        <div class="pending">${esc(g.zones[App.zone])} : <b>${fmt(App.bjPending)}</b></div>
        <button class="btn" data-act="clearBet">Effacer</button>
        ${App.lastBet && App.lastBet <= me.chips ? `<button class="btn" data-act="sameBet">Même mise (${fmt(App.lastBet)})</button>` : ''}
        <button class="btn gold" data-act="bet" ${App.bjPending >= minB && App.bjPending > 0 ? '' : 'disabled'}>Miser ✔</button>
      </div>`;
    } else if (myRoll) html = '<div class="act-row"><button class="btn gold big" data-act="roll">🎲 Lancer les dés !</button></div>';
    else {
      const sh = g.seats.find(s => s.id === g.shooter);
      html = `<div class="info">${g.phase === 'betting' ? '⏳ Les autres misent…' : g.type === 'craps' && sh && g.phase === 'playing' ? `🎲 ${esc(sh.name)} lance les dés…` : g.phase === 'results' ? '' : '🎴 Le croupier distribue…'}</div>`;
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
    case 'reviveAsk': reviveAsk(b.dataset.id); break;
    case 'reviveClose': $('#bag').classList.add('hidden'); break;
    case 'reviveDo': {
      const r = App.host && App.host.adminChips('#' + b.dataset.id, +v);
      $('#bag').classList.add('hidden');
      if (r && r.err) FX.toast('❌ ' + r.err);
      break;
    }
    case 'tapisPoker': FX.play('chip'); play(b.dataset.raise === '1' ? { a: 'raise', amount: +b.dataset.to } : { a: 'call' }); break;
    case 'tapisBet': {
      const me = App.game.seats.find(s => s.id === App.me.id);
      if (!me || !me.chips) break;
      App.bjPending = me.chips; FX.play('chip');
      play({ a: 'bet', amount: me.chips, zone: App.zone }); break;
    }
    case 'preset': { const r = $('#raiseRange'); if (r) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } break; }
    case 'chip': {
      const me = App.game.seats.find(s => s.id === App.me.id);
      App.bjPending = Math.min(me.chips, App.bjPending + +v); FX.play('chip'); renderActions(App.game); break;
    }
    case 'clearBet': App.bjPending = 0; renderActions(App.game); break;
    case 'sameBet': App.bjPending = App.lastBet; renderActions(App.game); break;
    case 'bet': App.lastBet = App.bjPending; play({ a: 'bet', amount: App.bjPending, zone: App.zone }); break;
    case 'zone': App.zone = v; FX.play('chip'); renderActions(App.game); break;
    case 'roll': play({ a: 'roll' }); break;
    case 'hit': play({ a: 'hit' }); break;
    case 'stand': play({ a: 'stand' }); break;
    case 'double': play({ a: 'double' }); break;
    case 'split': play({ a: 'split' }); break;
    case 'insure': play({ a: 'insurance', yes: v === '1' }); break;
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
