/* Jeux de banque multijoueurs : Baccara et Craps — exécutés chez l'hôte, même interface que BlackjackGame */
class BankGame {
  constructor(type, zones, players, settings, hooks) {
    this.type = type; this.zones = zones;
    this.s = settings; this.hooks = hooks;
    this.seats = players.map(p => ({
      id: p.id, name: p.name, avatar: p.avatar, isAI: p.isAI, level: p.level,
      chips: settings.stack, bet: 0, zone: '', status: '', result: '', delta: 0, out: false, outRound: 0, ready: false, drunk: 0,
    }));
    this.round = 0; this.phase = 'starting'; this.deadline = 0; this.toAct = -1;
    this.message = 'Le croupier prépare la table…';
    this.timers = new Set();
    this.later(() => this.startRound(), 1500);
  }
  later(fn, ms) {
    const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms);
    this.timers.add(t); return t;
  }
  clear(t) { if (t) { clearTimeout(t); this.timers.delete(t); } }
  destroy() { this.dead = true; this.timers.forEach(clearTimeout); this.timers.clear(); }
  changed() { this.hooks.change(); }
  ev(e) { this.hooks.event(e); }

  startRound() {
    const alive = this.seats.filter(s => !s.out);
    if (!alive.length || this.round >= this.s.bjRounds) return this.gameOver();
    this.round++;
    for (const s of this.seats) { if (s.drunk > 0) s.drunk--; Object.assign(s, { bet: 0, zone: '', status: '', result: '', delta: 0, ready: false }); }
    this.resetRound();
    this.phase = 'betting';
    this.deadline = Date.now() + 20000;
    this.message = `Manche ${this.round}/${this.s.bjRounds} — faites vos jeux`;
    for (const s of alive) if (s.isAI) this.later(() => this.aiBet(s), 500 + Math.random() * 1800);
    this.betTimer = this.later(() => this.closeBets(), 20000);
    this.changed();
  }
  aiBet(s) {
    if (this.phase !== 'betting' || s.ready || s.out) return;
    const lvl = s.drunk > 0 ? 1 : (s.level || 2);
    const frac = lvl === 1 ? 0.05 + Math.random() * 0.25 : lvl === 2 ? 0.1 : 0.06;
    const amount = Math.min(s.chips, Math.max(this.s.minBet, Math.round(s.chips * frac / 5) * 5));
    this.placeBet(s.id, amount, { zone: this.aiZone(lvl) });
  }
  placeBet(id, amount, d = {}) {
    if (this.phase !== 'betting') return;
    const s = this.seats.find(x => x.id === id);
    if (!s || s.out || s.ready || !this.zones[d.zone]) return;
    amount = Math.floor(Number(amount) || 0);
    amount = Math.min(s.chips, Math.max(Math.min(this.s.minBet, s.chips), amount));
    if (amount <= 0) return;
    if (amount === s.chips && amount > this.s.minBet) this.ev({ type: 'announce', kind: 'allin', id: s.id, name: s.name.replace(/ \(IA\)$/, ''), amount });
    s.bet = amount; s.zone = d.zone; s.chips -= amount; s.ready = true;
    s.status = `${this.zones[d.zone]} · ${amount}`;
    this.ev({ type: 'sound', name: 'chip' });
    this.changed();
    if (this.seats.every(x => x.out || x.ready)) { this.clear(this.betTimer); this.later(() => this.closeBets(), 700); }
  }
  closeBets() {
    if (this.phase !== 'betting') return;
    this.deadline = 0;
    for (const s of this.seats) if (!s.out && !s.ready) s.status = 'Passe son tour';
    if (!this.seats.some(s => s.bet > 0)) { this.message = 'Personne ne joue…'; this.changed(); return this.later(() => this.startRound(), 1500); }
    this.phase = 'playing';
    this.play();
  }
  /* mult = ce que rend la mise (2 = gagné à 1 contre 1, 1 = mise rendue, 0 = perdue) */
  settleWith(multFor, message) {
    for (const s of this.seats) {
      if (!(s.bet > 0)) continue;
      const m = multFor(s.zone);
      const pay = Math.floor(s.bet * m);
      s.chips += pay; s.delta = pay - s.bet;
      s.result = m > 1 ? 'Gagné !' : m === 1 ? 'Remboursé' : 'Perdu';
    }
    this.phase = 'results'; this.message = message;
    this.ev({ type: 'sound', name: 'win' });
    this.changed();
    this.later(() => this.endRound(), 4200);
  }
  endRound() {
    const broke = this.seats.filter(s => !s.out && s.chips === 0);
    for (const s of broke) {
      s.out = true; s.outRound = this.round; s.status = 'Ruiné';
      this.ev({ type: 'bankrupt', id: s.id, name: s.name, avatar: s.avatar });
    }
    this.changed();
    this.later(() => this.startRound(), broke.length ? 800 + broke.length * 5200 : 500);
  }
  gameOver() {
    this.phase = 'over'; this.toAct = -1; this.deadline = 0;
    const ranking = this.seats.slice()
      .sort((a, b) => (b.chips - a.chips) || (b.outRound - a.outRound))
      .map(s => ({ id: s.id, name: s.name, avatar: s.avatar, chips: s.chips }));
    this.ranking = ranking;
    this.message = ranking[0] && ranking[0].chips > 0 ? `🏆 ${ranking[0].name} termine avec ${ranking[0].chips} jetons` : '🏦 La banque a tout raflé !';
    this.ev({ type: 'gameover', ranking, game: this.type });
    this.changed();
  }
  forceEnd() {
    this.destroy(); this.dead = false;
    for (const s of this.seats) if (this.phase !== 'results' && s.bet > 0 && !s.out) s.chips += s.bet;
    this.gameOver();
  }
  replaceWithAI(id) {
    const s = this.seats.find(x => x.id === id);
    if (!s) return;
    s.isAI = true; s.level = 2; s.name += ' (IA)';
    if (this.phase === 'betting' && !s.ready && !s.out) this.later(() => this.aiBet(s), 500);
    this.onAI && this.onAI(s);
  }
  restoreHuman(oldId, newId, name) {
    const s = this.seats.find(x => x.id === oldId);
    if (!s) return;
    Object.assign(s, { id: newId, isAI: false, level: undefined, name });
    this.changed();
  }
  makeDrunk(id, hands) { const s = this.seats.find(x => x.id === id); if (s) s.drunk = Math.max(s.drunk || 0, hands); }
  baseView() {
    return {
      type: this.type, phase: this.phase, round: this.round, rounds: this.s.bjRounds, minBet: this.s.minBet,
      message: this.message, ranking: this.ranking || [], zones: this.zones,
      turnLeft: this.deadline ? this.deadline - Date.now() : 0, turnTotal: this.phase === 'betting' ? 20000 : this.s.turnTime * 1000,
      seats: this.seats.map(s => ({
        id: s.id, name: s.name, avatar: s.avatar, isAI: s.isAI, level: s.level, chips: s.chips, bet: s.bet, zone: s.zone,
        cards: [], status: s.status, result: s.result, delta: s.delta, out: s.out, ready: s.ready,
      })),
    };
  }
}

/* ============================ BACCARA (Punto Banco, sabot de 8 jeux) ============================ */
class BaccaratGame extends BankGame {
  constructor(players, settings, hooks) {
    super('baccarat', { player: 'Joueur', banker: 'Banque', tie: 'Égalité' }, players, settings, hooks);
    this.shoe = Cards.newDeck(8); this.history = [];
  }
  resetRound() {
    if (this.shoe.length < 60) { this.shoe = Cards.newDeck(8); this.ev({ type: 'toast', text: '🔀 Nouveau sabot de 8 jeux' }); }
    this.pHand = []; this.bHand = [];
  }
  static val(c) { const r = Cards.rank(c) + 2; return r >= 10 && r <= 13 ? 0 : r === 14 ? 1 : r; }
  static total(h) { return h.reduce((a, c) => a + BaccaratGame.val(c), 0) % 10; }
  aiZone(lvl) {
    if (lvl === 1) return Math.random() < 0.3 ? 'tie' : Math.random() < 0.5 ? 'player' : 'banker';
    if (lvl >= 3) return 'banker';                              // le joueur malin prend la Banque (avantage maison le plus bas)
    return Math.random() < 0.55 ? 'banker' : 'player';
  }
  play() {
    const T = BaccaratGame.total, draw = () => this.shoe.pop();
    const steps = [];
    // distribution : Joueur, Banque, Joueur, Banque
    steps.push(() => this.pHand.push(draw()), () => this.bHand.push(draw()), () => this.pHand.push(draw()), () => this.bHand.push(draw()));
    const run = i => {
      if (i < steps.length) { steps[i](); this.ev({ type: 'sound', name: 'deal' }); this.changed(); return this.later(() => run(i + 1), 700); }
      this.thirdCards();
    };
    this.message = 'Cartes !';
    run(0);
  }
  thirdCards() {
    const T = BaccaratGame.total, V = BaccaratGame.val;
    const p = T(this.pHand), b = T(this.bHand);
    if (p >= 8 || b >= 8) { this.message = `Naturel ${Math.max(p, b)} !`; this.changed(); return this.later(() => this.finish(), 900); }
    const after = [];
    let p3 = null;
    if (p <= 5) { p3 = this.shoe.pop(); after.push(() => { this.pHand.push(p3); this.message = 'Le Joueur tire une carte'; }); }
    // règle de tirage de la Banque (tableau officiel)
    let bankDraws;
    if (p3 === null) bankDraws = b <= 5;
    else {
      const t = V(p3);
      bankDraws = b <= 2 || (b === 3 && t !== 8) || (b === 4 && t >= 2 && t <= 7) || (b === 5 && t >= 4 && t <= 7) || (b === 6 && (t === 6 || t === 7));
    }
    if (bankDraws) after.push(() => { this.bHand.push(this.shoe.pop()); this.message = 'La Banque tire une carte'; });
    const run = i => {
      if (i < after.length) { after[i](); this.ev({ type: 'sound', name: 'deal' }); this.changed(); return this.later(() => run(i + 1), 1100); }
      this.later(() => this.finish(), 600);
    };
    run(0);
  }
  finish() {
    const p = BaccaratGame.total(this.pHand), b = BaccaratGame.total(this.bHand);
    const w = p > b ? 'player' : b > p ? 'banker' : 'tie';
    this.winner = w; this.history = [w, ...this.history].slice(0, 16);
    const mult = z => w === 'tie' ? (z === 'tie' ? 9 : 1) : z === w ? (w === 'banker' ? 1.95 : 2) : 0;
    this.settleWith(mult, w === 'tie' ? `Égalité ${p} à ${b} !` : w === 'player' ? `Le Joueur gagne ${p} à ${b}` : `La Banque gagne ${b} à ${p}`);
  }
  power(me, item) {
    const nm = me.name.replace(/ \(IA\)$/, '');
    if (item === 'boule') {
      if (this.phase !== 'betting') return 'Utilise-la pendant les mises.';
      return { secret: { item, label: 'Les 4 prochaines cartes (Joueur, Banque, Joueur, Banque)', cards: this.shoe.slice(-4).reverse() }, toast: `🔮 ${nm} consulte sa boule de cristal…` };
    }
    return 'Ce bonus ne marche pas au baccara.';
  }
  view() {
    const v = this.baseView();
    const T = BaccaratGame.total;
    return Object.assign(v, {
      pHand: this.pHand || [], bHand: this.bHand || [], pTotal: T(this.pHand || []), bTotal: T(this.bHand || []),
      winner: this.phase === 'results' ? this.winner : null, history: this.history, toAct: null,
    });
  }
}

/* ============================ CRAPS (le lanceur tourne autour de la table) ============================ */
class CrapsGame extends BankGame {
  constructor(players, settings, hooks) {
    super('craps', { pass: 'Pass', dont: 'Don\'t Pass', field: 'Field' }, players, settings, hooks);
    this.shooter = -1; this.next = null; this.rolls = []; this.dice = []; this.point = 0;
  }
  resetRound() {
    this.point = 0; this.dice = []; this.rolls = []; this.fieldDone = false;
    const alive = this.seats.map((s, i) => i).filter(i => !this.seats[i].out);
    const after = alive.find(i => i > this.shooter);
    this.shooter = after !== undefined ? after : alive[0];
  }
  aiZone(lvl) {
    if (lvl === 1) return ['pass', 'dont', 'field', 'field'][Math.floor(Math.random() * 4)];
    if (lvl >= 3) return Math.random() < 0.5 ? 'dont' : 'pass';
    return Math.random() < 0.7 ? 'pass' : 'field';
  }
  roll() { const r = this.next || [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]; this.next = null; return r; }
  play() {
    this.message = this.point ? `Point : ${this.point}` : 'Coming out !';
    this.askRoll();
  }
  askRoll() {
    const sh = this.seats[this.shooter];
    this.toAct = this.shooter;
    this.deadline = 0;
    if (!sh || sh.isAI || sh.out) this.rollTimer = this.later(() => this.doRoll(), 1300 + Math.random() * 700);
    else {
      this.deadline = Date.now() + 10000;
      this.rollTimer = this.later(() => this.doRoll(), 10000);
    }
    this.changed();
  }
  act(id, d) {
    if (d.a !== 'roll' || this.phase !== 'playing' || this.rolling) return;
    const sh = this.seats[this.shooter];
    if (!sh || sh.id !== id) return;
    this.clear(this.rollTimer);
    this.doRoll();
  }
  onAI(s) { if (this.phase === 'playing' && this.seats[this.shooter] === s && !this.rolling) { this.clear(this.rollTimer); this.askRoll(); } }
  doRoll() {
    if (this.phase !== 'playing' || this.rolling) return;
    this.rolling = true; this.deadline = 0;
    this.dice = this.roll(); this.rollId = (this.rollId || 0) + 1;
    this.ev({ type: 'sound', name: 'reel' });
    this.changed();
    this.later(() => { this.rolling = false; this.resolve(); }, 1500);
  }
  resolve() {
    const sum = this.dice[0] + this.dice[1];
    this.rolls.push(sum);
    // le Field se joue sur le premier lancer seulement
    if (!this.fieldDone) {
      this.fieldDone = true;
      const fieldMult = sum === 2 || sum === 12 ? 3 : [3, 4, 9, 10, 11].includes(sum) ? 2 : 0;
      for (const s of this.seats) if (s.bet > 0 && s.zone === 'field') {
        const pay = s.bet * fieldMult; s.chips += pay; s.delta = pay - s.bet;
        s.result = fieldMult ? `Field gagné${fieldMult === 3 ? ' ×2' : ''} !` : 'Field perdu'; s.fieldPaid = true;
      }
    }
    let outcome = null;   // 'pass' (le lanceur gagne), 'dont', 'push12'
    if (!this.point) {
      if (sum === 7 || sum === 11) outcome = 'pass';
      else if (sum === 2 || sum === 3) outcome = 'dont';
      else if (sum === 12) outcome = 'push12';
      else { this.point = sum; this.message = `Point : ${sum} ! Il faut le refaire avant un 7`; this.ev({ type: 'sound', name: 'turn' }); }
    } else if (sum === this.point) outcome = 'pass';
    else if (sum === 7) outcome = 'dont';
    else this.message = `${sum}… on relance. Point : ${this.point}`;
    if (!outcome) { this.changed(); return this.later(() => this.askRoll(), 600); }
    this.toAct = -1;
    const sh = this.seats[this.shooter];
    const msg = outcome === 'pass' ? (this.point ? `${sum} ! Point gagné pour ${sh.name} 🎉` : `${sum} ! Naturel pour ${sh.name}`)
      : outcome === 'push12' ? '12 : craps ! (Don\'t Pass remboursé)' : this.point ? `Sept ! Fin de main pour ${sh.name}` : `${sum} : craps !`;
    this.lastOutcome = outcome;
    const mult = z => z === 'field' ? null : outcome === 'pass' ? (z === 'pass' ? 2 : 0) : outcome === 'dont' ? (z === 'dont' ? 2 : 0) : (z === 'dont' ? 1 : 0);
    for (const s of this.seats) {
      if (!(s.bet > 0) || s.zone === 'field') continue;
      const m = mult(s.zone), pay = s.bet * m;
      s.chips += pay; s.delta = pay - s.bet; s.result = m > 1 ? 'Gagné !' : m === 1 ? 'Remboursé' : 'Perdu';
    }
    this.phase = 'results'; this.message = msg;
    this.ev({ type: 'sound', name: 'win' });
    this.changed();
    this.later(() => this.endRound(), 4200);
  }
  power(me, item) {
    const nm = me.name.replace(/ \(IA\)$/, '');
    if (item === 'boule') {
      if (this.rolling) return 'Les dés roulent déjà !';
      if (this.phase !== 'betting' && this.phase !== 'playing') return 'Attends le début de la manche.';
      this.next = this.next || [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
      return { secret: { item, label: `Le prochain lancer : ${this.next[0]} + ${this.next[1]} = ${this.next[0] + this.next[1]}`, cards: [], dice: this.next }, toast: `🔮 ${nm} consulte sa boule de cristal…` };
    }
    return 'Ce bonus ne marche pas au craps.';
  }
  view() {
    const v = this.baseView();
    const sh = this.seats[this.shooter];
    return Object.assign(v, {
      dice: this.dice, rolling: !!this.rolling, rollId: this.rollId || 0, point: this.point, rolls: this.rolls.slice(-10),
      shooter: sh ? sh.id : null, toAct: this.phase === 'playing' && !this.rolling && sh ? sh.id : null, outcome: this.phase === 'results' ? this.lastOutcome : null,
      turnTotal: this.phase === 'betting' ? 20000 : 10000,
    });
  }
}
