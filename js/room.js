/* Salle de jeu côté hôte : salon, vote, lancement des parties, synchronisation */
class HostRoom {
  constructor(code, me, sendTo) {
    this.code = code; this.sendTo = sendTo;
    this.players = [{ id: 'host', name: me.name, avatar: Avatars.sanitize(me.avatar), isAI: false, isHost: true, connected: true }];
    this.settings = { stack: 1000, sb: 10, blindEvery: 10, turnTime: 30, bjRounds: 15, minBet: 10 };
    this.phase = 'lobby'; this.votes = {}; this.voteEnds = 0; this.chosen = null; this.game = null;
    this.lastSeen = {}; this.aiCount = 0; this.lastGift = {};
    this.watchdog = setInterval(() => this.checkAlive(), 4000);
  }
  humans() { return this.players.filter(p => !p.isAI && p.connected); }

  onMessage(pid, m) {
    if (!m || typeof m !== 'object') return;
    this.lastSeen[pid] = Date.now();
    switch (m.t) {
      case 'ping': this.sendTo(pid, { t: 'pong' }); break;
      case 'join': this.join(pid, m); break;
      case 'vote':
        if (this.phase === 'vote' && HostRoom.GAMES.includes(m.g) && this.players.some(p => p.id === pid && !p.isAI)) {
          this.votes[pid] = m.g; this.sync();
          if (this.humans().every(p => this.votes[p.id])) this.finishVote();
        }
        break;
      case 'act':
        if (!this.game || !m.d) break;
        if (m.d.a === 'bet' && this.game.placeBet) this.game.placeBet(pid, m.d.amount, m.d);
        else this.game.act(pid, m.d);
        break;
      case 'avatar': {   // changement de tenue (uniquement dans le salon)
        const p = this.players.find(x => x.id === pid && !x.isAI);
        if (p && this.phase === 'lobby') { p.avatar = Avatars.sanitize(m.avatar); this.sync(); }
        break;
      }
      case 'power': {    // coup tordu : rayon X, échange, main neuve, boule de cristal
        const g = this.game;
        const fail = text => this.sendTo(pid, { t: 'event', ev: { type: 'powerFail', item: m.item, text } });
        if (!Wallet.BONUS.some(b => b.id === m.item && b.power)) break;
        if (this.phase !== 'playing' || !g || !g.power || g.phase === 'over') { fail('Pas de partie en cours.'); break; }
        const me = g.seats.find(s => s.id === pid);
        if (!me || me.out) { fail('Tu n\'es plus dans la partie.'); break; }
        const key = g.type + (g.type === 'poker' ? g.hand : g.round);
        this.powerUsed = this.powerUsed || {};
        if (this.powerUsed[pid] === key) { fail(g.type === 'poker' ? 'Un seul coup tordu par main !' : 'Un seul coup tordu par manche !'); break; }
        const res = g.power(me, m.item, m.to);
        if (typeof res === 'string') { fail(res); break; }
        this.powerUsed[pid] = key;
        if (res.secret) this.sendTo(pid, { t: 'event', ev: { type: 'secret', key, ...res.secret } });
        if (res.toast) this.event({ type: 'toast', text: res.toast });
        if (res.sound) this.event({ type: 'sound', name: res.sound });
        this.sync();
        break;
      }
      case 'tip': {      // un joueur donne des pépites (sa réserve perso) à un autre joueur humain présent
        const from = this.players.find(x => x.id === pid), to = this.players.find(x => x.id === m.to);
        const amount = Math.floor(Number(m.amount) || 0);
        const fail = text => this.sendTo(pid, { t: 'event', ev: { type: 'tipFail', amount, text } });
        if (!from || amount <= 0 || amount > 10000000) { if (amount > 0) fail('Don refusé.'); break; }
        if (!to || to.isAI || to.id === pid || to.connected === false) { fail('Ce joueur n\'est plus là : pépites rendues.'); break; }
        this.event({ type: 'tip', from: pid, fromName: from.name, to: to.id, toName: to.name, amount });
        break;
      }
      case 'gift': {     // un joueur offre une boisson à un autre (ou se l'offre)
        const it = Wallet.DRINKS[m.item];
        const from = this.players.find(x => x.id === pid), to = this.players.find(x => x.id === m.to);
        if (!it || !from || !to || this.phase !== 'playing' || !this.game) break;
        if (Date.now() - (this.lastGift[pid] || 0) < 6000) break;
        this.lastGift[pid] = Date.now();
        if (to.isAI && this.game.makeDrunk) this.game.makeDrunk(to.id, it.drink.lvl + 1);
        this.event({ type: 'drink', from: pid, fromName: from.name, to: to.id, toName: to.name, item: m.item });
        break;
      }
      case 'emote':
        if (typeof m.e === 'string' && m.e.length <= 4) this.event({ type: 'emote', id: pid, e: m.e });
        break;
      case 'host': if (pid === 'host') this.hostCmd(m); break;
    }
  }

  join(pid, m) {
    if (this.players.some(p => p.id === pid)) return this.sync();
    const token = String(m.token || '').slice(0, 40);
    // reconnexion : même jeton => la personne reprend son siège (tenu par une IA en attendant)
    const back = token && this.players.find(p => p.token === token && (p.wasHuman || !p.connected));
    if (back) {
      const oldId = back.id;
      Object.assign(back, { id: pid, isAI: false, connected: true, wasHuman: false, level: undefined });
      if (this.votes[oldId]) { this.votes[pid] = this.votes[oldId]; delete this.votes[oldId]; }
      if (this.game && this.game.restoreHuman) this.game.restoreHuman(oldId, pid, back.name);
      this.lastSeen[pid] = Date.now();
      this.sendTo(pid, { t: 'welcome', id: pid });
      this.event({ type: 'toast', text: `🔄 ${back.name} est de retour !` });
      return this.sync();
    }
    if (this.phase !== 'lobby') return this.sendTo(pid, { t: 'error', text: 'Partie déjà en cours : attendez la prochaine !' });
    if (this.players.length >= 8) return this.sendTo(pid, { t: 'error', text: 'Table pleine (8 joueurs max).' });
    const name = String(m.name || 'Anonyme').replace(/[<>&"]/g, '').slice(0, 16) || 'Anonyme';
    const avatar = Avatars.sanitize(m.avatar);
    this.players.push({ id: pid, name, avatar, isAI: false, connected: true, token });
    this.sendTo(pid, { t: 'welcome', id: pid });
    this.event({ type: 'toast', text: `👋 ${name} rejoint la table` });
    this.sync();
  }
  leave(pid) {
    const p = this.players.find(x => x.id === pid);
    if (!p || p.isAI || pid === 'host') return;
    if (this.phase === 'playing' && this.game && this.game.phase !== 'over') {
      p.connected = false; p.isAI = true; p.level = 2; p.wasHuman = true;
      this.game.replaceWithAI(pid);
      this.event({ type: 'toast', text: `🔌 ${p.name} est parti, une IA prend sa place` });
    } else {
      this.players = this.players.filter(x => x !== p);
      delete this.votes[pid];
      this.event({ type: 'toast', text: `🚪 ${p.name} a quitté la table` });
      if (this.phase === 'vote' && this.humans().every(h => this.votes[h.id])) this.finishVote();
    }
    this.sync();
  }
  checkAlive() {
    const now = Date.now();
    for (const p of this.players) if (!p.isAI && p.id !== 'host' && now - (this.lastSeen[p.id] || now) > 15000) this.leave(p.id);
  }

  /* Admin (navigateur de l'hôte uniquement) : donne ou retire des jetons de table en pleine partie.
     Un joueur ruiné qui reçoit des jetons est réanimé et reprend à la main / manche suivante. */
  adminChips(target, n) {
    const g = this.game;
    if (this.phase !== 'playing' || !g || g.phase === 'over') return { err: 'Pas de partie en cours.' };
    const clean = x => x.replace(/ \(IA\)$/, '').toLowerCase();
    const t = String(target || '').toLowerCase().replace(/^["']|["']$/g, '');
    let seats;
    if (t.startsWith('#')) seats = g.seats.filter(s => s.id === target.slice(1));
    else if (t === 'tous' || t === 'all') seats = g.seats.slice();
    else if (t === 'moi' || t === 'me') seats = g.seats.filter(s => s.id === 'host');
    else if (['ruines', 'ruinés', 'morts', 'elimines', 'éliminés'].includes(t)) seats = g.seats.filter(s => s.out);
    else {
      const exact = g.seats.filter(s => clean(s.name) === t);
      seats = exact.length ? exact : g.seats.filter(s => clean(s.name).startsWith(t));
      if (seats.length > 1) return { err: `Plusieurs joueurs correspondent : ${seats.map(s => clean(s.name)).join(', ')}` };
    }
    if (!seats.length) return { err: `Joueur introuvable : ${target}. Joueurs : ${g.seats.map(s => clean(s.name)).join(', ')}` };
    const done = [];
    for (const s of seats) {
      s.chips = Math.max(0, s.chips + n);
      if (s.out && s.chips > 0) {
        s.out = false; s.outRound = 0;
        if (g.type === 'poker') { s.folded = true; s.last = 'De retour !'; g.ranking = g.ranking.filter(r => r.id !== s.id); }
        else s.status = 'De retour !';
        this.event({ type: 'revive', id: s.id, name: s.name, avatar: s.avatar, amount: n });
        if (g.phase === 'betting' && s.isAI && !s.ready) setTimeout(() => {
          if (g.aiBet) g.aiBet(s); else if (g.placeBet) g.placeBet(s.id, AI.bjBet(2, s.chips, g.s.minBet, 0));
        }, 6000);
        done.push(`${clean(s.name)} réanimé`);
      } else done.push(clean(s.name));
    }
    this.event({ type: 'toast', text: n >= 0 ? `🎁 La banque offre ${fmt(n)} jetons à ${seats.length > 2 ? 'toute la table' : seats.map(s => s.name).join(' et ')}` : `🏦 La banque reprend ${fmt(-n)} jetons à ${seats.map(s => s.name).join(', ')}` });
    this.event({ type: 'sound', name: 'chip' });
    g.changed();
    return { ok: done };
  }
  hostCmd(m) {
    switch (m.cmd) {
      case 'addAI': {
        if (this.phase !== 'lobby' || this.players.length >= 8) return;
        const used = new Set(this.players.map(p => p.name));
        const name = AI.BOT_NAMES.find(n => !used.has(n)) || `Bot ${++this.aiCount}`;
        const usedAv = new Set(this.players.map(p => Avatars.baseOf(p.avatar)));
        const free = Avatars.LIST.filter(a => !usedAv.has(a.k));
        const av = (free.length ? free : Avatars.LIST)[Math.floor(Math.random() * (free.length || Avatars.LIST.length))].k;
        this.players.push({ id: 'ai' + Date.now() + Math.floor(Math.random() * 1000), name, avatar: av, isAI: true, level: Math.min(4, Math.max(1, m.level | 0 || 2)), connected: true });
        break;
      }
      case 'setLevel': {
        const p = this.players.find(x => x.id === m.id && x.isAI);
        if (p) p.level = Math.min(4, Math.max(1, m.level | 0));
        break;
      }
      case 'remove': {
        if (this.phase !== 'lobby' || m.id === 'host') return;
        const p = this.players.find(x => x.id === m.id);
        if (!p) return;
        this.players = this.players.filter(x => x !== p);
        if (!p.isAI) this.sendTo(p.id, { t: 'kicked' });
        break;
      }
      case 'settings': {
        const s = m.settings || {}, cur = this.settings;
        const pick = (k, allowed) => { const v = Number(s[k]); if (allowed.includes(v)) cur[k] = v; };
        pick('stack', [500, 1000, 2000, 5000, 10000, 20000, 50000]);
        pick('sb', [5, 10, 25, 50, 100, 250, 500]);
        pick('blindEvery', [0, 5, 10, 15, 20]);
        pick('turnTime', [15, 30, 45, 60]);
        pick('bjRounds', [5, 10, 15, 20, 30]);
        pick('minBet', [5, 10, 25, 50, 100, 250, 500]);
        break;
      }
      case 'startVote':
        if (this.phase !== 'lobby' || this.players.length < 3) return;
        this.phase = 'vote'; this.votes = {}; this.voteEnds = Date.now() + 25000;
        clearTimeout(this.voteTimer);
        this.voteTimer = setTimeout(() => this.finishVote(), 25000);
        break;
      case 'endVote': if (this.phase === 'vote') this.finishVote(); return;
      case 'endGame': if (this.game && this.game.phase !== 'over') this.game.forceEnd(); return;
      case 'lobby':
        if (this.game) this.game.destroy();
        this.game = null; this.phase = 'lobby'; this.chosen = null;
        this.players = this.players.filter(p => !p.wasHuman);
        break;
      default: return;
    }
    this.sync();
  }

  finishVote() {
    if (this.phase !== 'vote') return;
    clearTimeout(this.voteTimer);
    const c = Object.fromEntries(HostRoom.GAMES.map(g => [g, 0]));
    for (const v of Object.values(this.votes)) c[v]++;
    const max = Math.max(...Object.values(c)), best = HostRoom.GAMES.filter(g => c[g] === max);
    const tie = best.length > 1;
    this.chosen = best[Math.floor(Math.random() * best.length)];
    this.phase = 'voteResult';
    this.event({ type: 'vote', result: this.chosen, counts: c, tie });
    this.sync();
    setTimeout(() => this.startGame(), 3800);
  }
  startGame() {
    if (this.phase !== 'voteResult') return;
    this.phase = 'playing';
    const hooks = { change: () => this.sync(), event: ev => this.event(ev) };
    const players = this.players.map(p => ({ ...p }));
    const Cls = { poker: PokerGame, blackjack: BlackjackGame, baccarat: BaccaratGame, craps: CrapsGame }[this.chosen];
    this.game = new Cls(players, this.settings, hooks);
    this.sync();
  }

  view() {
    return {
      code: this.code, phase: this.phase, settings: this.settings, chosen: this.chosen,
      players: this.players.map(p => ({ id: p.id, name: p.name, avatar: p.avatar, isAI: p.isAI, level: p.level, isHost: !!p.isHost, connected: p.connected })),
      voted: Object.keys(this.votes), voteLeft: this.phase === 'vote' ? Math.max(0, this.voteEnds - Date.now()) : 0,
      counts: Object.values(this.votes).reduce((a, v) => (a[v]++, a), Object.fromEntries(HostRoom.GAMES.map(g => [g, 0]))),
    };
  }
  sync() {
    if (this.pending) return;
    this.pending = true;
    queueMicrotask(() => {
      this.pending = false;
      const room = this.view();
      for (const p of this.humans()) this.sendTo(p.id, { t: 'sync', room, game: this.game ? this.game.view(p.id) : null });
    });
  }
  event(ev) {
    // scène d'élimination tirée au hasard, chances égales, identique pour tous les joueurs
    if (ev.type === 'bankrupt' && !ev.scene) ev.scene = FX.SCENES[Math.floor(Math.random() * FX.SCENES.length)];
    for (const p of this.humans()) this.sendTo(p.id, { t: 'event', ev });
  }
}
HostRoom.GAMES = ['poker', 'blackjack', 'baccarat', 'craps'];
