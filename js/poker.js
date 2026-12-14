/* Texas Hold'em No-Limit — logique exécutée chez l'hôte (arbitre) */
class PokerGame {
  constructor(players, settings, hooks) {
    this.type = 'poker';
    this.s = settings;
    this.hooks = hooks;
    this.seats = players.map(p => ({
      id: p.id, name: p.name, avatar: p.avatar, isAI: p.isAI, level: p.level,
      chips: settings.stack, hole: [], bet: 0, total: 0, folded: false, allIn: false, out: false,
      acted: false, last: '', show: false, won: 0, handName: '',
    }));
    this.sb = settings.sb; this.bb = settings.sb * 2;
    this.dealer = Math.floor(Math.random() * this.seats.length);
    this.hand = 0; this.board = []; this.street = ''; this.phase = 'starting';
    this.toAct = -1; this.currentBet = 0; this.minRaise = 0; this.raises = 0;
    this.deadline = 0; this.ranking = []; this.message = 'La partie va commencer…'; this.winners = [];
    this.timers = new Set();
    this.later(() => this.startHand(), 1500);
  }
  later(fn, ms) {
    const t = setTimeout(() => { this.timers.delete(t); if (!this.dead) fn(); }, ms);
    this.timers.add(t); return t;
  }
  clear(t) { if (t) { clearTimeout(t); this.timers.delete(t); } }
  destroy() { this.dead = true; this.timers.forEach(clearTimeout); this.timers.clear(); }
  next(i, pred) {
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (pred(this.seats[j], j)) return j; }
    return -1;
  }
  inHand() { return this.seats.filter(s => !s.out && !s.folded); }
  canAct(s) { return !s.out && !s.folded && !s.allIn; }
  potTotal() { return this.seats.reduce((a, s) => a + s.total, 0); }
  changed() { this.hooks.change(); }

  startHand() {
    const alive = this.seats.filter(s => !s.out);
    if (alive.length < 2) return this.gameOver(alive[0]);
    this.hand++;
    const every = this.s.blindEvery;
    if (every && this.hand > 1 && (this.hand - 1) % every === 0) {
      const nice = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000, 5000, 10000];
      this.sb = nice.find(v => v >= this.sb * 1.5) || this.sb * 2;
      this.bb = this.sb * 2;
      this.hooks.event({ type: 'toast', text: `⬆️ Les blindes montent : ${this.sb} / ${this.bb}` });
    }
    for (const s of this.seats) Object.assign(s, { hole: [], bet: 0, total: 0, folded: s.out, allIn: false, acted: false, last: '', show: false, won: 0, handName: '' });
    this.dealer = this.next(this.dealer, s => !s.out);
    this.deck = Cards.newDeck(); this.board = []; this.winners = []; this.raises = 0;
    let sbI, bbI;
    if (alive.length === 2) { sbI = this.dealer; bbI = this.next(sbI, s => !s.out); }
    else { sbI = this.next(this.dealer, s => !s.out); bbI = this.next(sbI, s => !s.out); }
    this.put(this.seats[sbI], Math.min(this.sb, this.seats[sbI].chips)); this.seats[sbI].last = 'Petite blinde';
    this.put(this.seats[bbI], Math.min(this.bb, this.seats[bbI].chips)); this.seats[bbI].last = 'Grosse blinde';
    this.currentBet = this.bb; this.minRaise = this.bb;
    for (let r = 0; r < 2; r++) for (let k = 1; k <= this.seats.length; k++) {
      const s = this.seats[(this.dealer + k) % this.seats.length];
      if (!s.out) s.hole.push(this.deck.pop());
    }
    this.street = 'preflop'; this.phase = 'betting';
    this.message = `Main n°${this.hand}`;
    this.hooks.event({ type: 'sound', name: 'deal' });
    this.toAct = bbI;
    this.afterAction(true);
  }
  put(s, amt) {
    amt = Math.min(amt, s.chips);
    s.chips -= amt; s.bet += amt; s.total += amt;
    if (s.chips === 0) s.allIn = true;
  }

  afterAction(first) {
    const inHand = this.inHand();
    if (inHand.length === 1) return this.winUncontested(inHand[0]);
    const active = inHand.filter(s => !s.allIn);
    const done = active.every(s => s.acted && s.bet === this.currentBet)
      || active.length === 0
      || (active.length === 1 && active[0].bet >= this.currentBet && (!first || this.currentBet <= active[0].bet));
    if (done && !(first && active.length > 1)) return this.nextStreet();
    const j = this.next(this.toAct, s => this.canAct(s) && (!s.acted || s.bet < this.currentBet));
    if (j < 0) return this.nextStreet();
    this.toAct = j;
    this.prompt();
  }
  prompt() {
    const s = this.seats[this.toAct];
    this.deadline = 0;
    if (s.isAI) {
      this.later(() => this.aiPlay(), 700 + Math.random() * 1100);
    } else {
      this.deadline = Date.now() + this.s.turnTime * 1000;
      const hand = this.hand, street = this.street, idx = this.toAct;
      this.turnTimer = this.later(() => {
        if (this.hand === hand && this.street === street && this.toAct === idx && this.phase === 'betting') {
          this.act(s.id, { a: s.bet >= this.currentBet ? 'check' : 'fold' });
        }
      }, this.s.turnTime * 1000);
    }
    this.changed();
  }
  aiInfo(i) {
    const s = this.seats[i];
    const alive = this.seats.filter(x => !x.out).length;
    let dist = 0, j = this.dealer;
    while (j !== i && dist < 20) { j = (j + 1) % this.seats.length; if (!this.seats[j].out) dist++; }
    return {
      hole: s.hole, board: this.board, pot: this.potTotal(), toCall: Math.min(this.currentBet - s.bet, s.chips),
      currentBet: this.currentBet, myBet: s.bet, chips: s.chips, bb: this.bb, street: this.street, raises: this.raises,
      minRaiseTo: Math.min(this.currentBet + this.minRaise, s.bet + s.chips), maxRaiseTo: s.bet + s.chips,
      nOpp: this.inHand().length - 1, position: dist === 0 ? 1 : dist / alive,
    };
  }
  aiPlay() {
    if (this.phase !== 'betting') return;
    const s = this.seats[this.toAct];
    if (!s || !s.isAI) return;
    let d;
    try { d = AI.decide(this.aiInfo(this.toAct), s.level || 2); } catch (e) { console.error(e); d = { a: 'call' }; }
    if (d.a === 'check' && s.bet < this.currentBet) d = { a: 'call' };
    if (d.a === 'call' && s.bet >= this.currentBet) d = { a: 'check' };
    this.act(s.id, d);
  }

  act(id, d) {
    if (this.phase !== 'betting') return;
    const s = this.seats[this.toAct];
    if (!s || s.id !== id) return;
    const toCall = this.currentBet - s.bet;
    switch (d.a) {
      case 'fold': s.folded = true; s.last = 'Couché'; break;
      case 'check':
        if (toCall > 0) return;
        s.last = 'Parole'; break;
      case 'call':
        if (toCall <= 0) { s.last = 'Parole'; break; }
        this.put(s, toCall);
        s.last = s.allIn ? 'Tapis !' : `Suit ${s.bet}`;
        this.hooks.event({ type: 'sound', name: 'chip' });
        break;
      case 'raise': {
        const max = s.bet + s.chips;
        if (max <= this.currentBet) { return this.act(id, { a: 'call' }); }
        let to = Math.floor(Number(d.amount) || 0);
        const min = this.currentBet + this.minRaise;
        if (to >= max) to = max; else if (to < min) to = Math.min(min, max);
        const size = to - this.currentBet;
        const wasZero = this.currentBet === 0;
        this.put(s, to - s.bet);
        if (size >= this.minRaise) this.minRaise = size;
        this.currentBet = Math.max(this.currentBet, s.bet);
        this.raises++;
        for (const o of this.seats) if (o !== s && this.canAct(o)) o.acted = false;
        s.last = s.allIn ? 'Tapis !' : wasZero ? `Mise ${s.bet}` : `Relance ${s.bet}`;
        this.hooks.event({ type: 'sound', name: s.allIn ? 'allin' : 'chip' });
        break;
      }
      default: return;
    }
    s.acted = true;
    this.clear(this.turnTimer); this.deadline = 0;
    this.afterAction(false);
  }

  nextStreet() {
    for (const s of this.seats) { s.bet = 0; s.acted = false; if (!s.folded && !s.allIn) s.last = ''; }
    this.currentBet = 0; this.minRaise = this.bb; this.raises = 0; this.toAct = -1; this.deadline = 0;
    if (this.street === 'river') return this.showdown();
    if (this.street === 'preflop') { this.board.push(this.deck.pop(), this.deck.pop(), this.deck.pop()); this.street = 'flop'; }
    else if (this.street === 'flop') { this.board.push(this.deck.pop()); this.street = 'turn'; }
    else { this.board.push(this.deck.pop()); this.street = 'river'; }
    this.hooks.event({ type: 'sound', name: 'deal' });
    const active = this.inHand().filter(s => !s.allIn);
    if (active.length <= 1) {               // tout le monde à tapis : on dévoile et on déroule
      this.phase = 'runout';
      for (const s of this.inHand()) s.show = true;
      this.changed();
      return this.later(() => { this.phase = 'betting'; this.nextStreet(); }, 1600);
    }
    this.toAct = this.dealer;
    const j = this.next(this.dealer, s => this.canAct(s));
    this.toAct = j;
    this.prompt();
  }

  winUncontested(w) {
    this.phase = 'showdown'; this.toAct = -1; this.deadline = 0;
    const pot = this.potTotal();
    w.chips += pot; w.won = pot;
    for (const s of this.seats) s.bet = 0;
    this.winners = [{ id: w.id, amount: pot }];
    this.message = `${w.name} remporte ${pot} jetons`;
    this.hooks.event({ type: 'sound', name: 'win' });
    this.changed();
    this.later(() => this.endHand(), 2600);
  }

  showdown() {
    this.phase = 'showdown'; this.toAct = -1;
    const inHand = this.inHand();
    for (const s of inHand) {
      s.show = true;
      s.score = Cards.evaluate([...s.hole, ...this.board]);
      s.handName = Cards.handName(s.score);
    }
    // pots secondaires
    const levels = [...new Set(this.seats.filter(s => s.total > 0).map(s => s.total))].sort((a, b) => a - b);
    let prev = 0; const won = new Map();
    for (const lvl of levels) {
      let amount = 0;
      for (const s of this.seats) amount += Math.max(0, Math.min(s.total, lvl) - prev);
      let elig = inHand.filter(s => s.total >= lvl);
      prev = lvl;
      if (!amount) continue;
      if (!elig.length) elig = inHand; // cas rare : jetons d'un joueur couché au-dessus des tapis
      const best = Math.max(...elig.map(s => s.score));
      const ws = elig.filter(s => s.score === best);
      const share = Math.floor(amount / ws.length);
      ws.forEach((w, k) => won.set(w, (won.get(w) || 0) + share + (k === 0 ? amount - share * ws.length : 0)));
    }
    this.winners = [];
    for (const [s, amt] of won) { s.chips += amt; s.won = amt; this.winners.push({ id: s.id, amount: amt, hand: s.handName }); }
    const top = this.winners.slice().sort((a, b) => b.amount - a.amount)[0];
    const ts = this.seats.find(s => s.id === top.id);
    this.message = this.winners.length > 1
      ? `Pot partagé — ${this.winners.map(w => this.seats.find(s => s.id === w.id).name).join(', ')}`
      : `${ts.name} gagne ${top.amount} avec ${ts.handName}`;
    this.hooks.event({ type: 'sound', name: 'win' });
    this.changed();
    this.later(() => this.endHand(), 5200);
  }

  endHand() {
    const broke = this.seats.filter(s => !s.out && s.chips === 0);
    broke.sort((a, b) => a.total - b.total); // celui qui avait le moins tombe en premier
    for (const s of broke) {
      s.out = true; s.folded = true; s.last = 'Ruiné';
      this.ranking.unshift({ id: s.id, name: s.name, avatar: s.avatar });
      this.hooks.event({ type: 'bankrupt', id: s.id, name: s.name, avatar: s.avatar });
    }
    this.changed();
    this.later(() => this.startHand(), broke.length ? 1000 + broke.length * 5200 : 600);
  }

  gameOver(winner) {
    this.phase = 'over'; this.toAct = -1;
    if (winner) this.ranking.unshift({ id: winner.id, name: winner.name, avatar: winner.avatar, chips: winner.chips });
    this.message = winner ? `🏆 ${winner.name} rafle tout !` : 'Partie terminée';
    this.hooks.event({ type: 'gameover', ranking: this.ranking, game: 'poker' });
    this.changed();
  }
  forceEnd() {
    const alive = this.seats.filter(s => !s.out).sort((a, b) => (a.chips + a.total) - (b.chips + b.total));
    for (const s of alive.slice(0, -1)) this.ranking.unshift({ id: s.id, name: s.name, avatar: s.avatar, chips: s.chips + s.total });
    this.destroy(); this.dead = false;
    this.gameOver(alive[alive.length - 1]);
  }

  replaceWithAI(id) {
    const s = this.seats.find(x => x.id === id);
    if (!s) return;
    s.isAI = true; s.level = 2; s.name += ' (IA)';
    if (this.phase === 'betting' && this.seats[this.toAct] === s) { this.clear(this.turnTimer); this.prompt(); }
  }

  restoreHuman(oldId, newId, name) {
    const s = this.seats.find(x => x.id === oldId);
    if (!s) return;
    Object.assign(s, { id: newId, isAI: false, level: undefined, name });
    for (const r of this.ranking) if (r.id === oldId) r.id = newId;
    for (const w of this.winners) if (w.id === oldId) w.id = newId;
    if (this.phase === 'betting' && this.seats[this.toAct] === s) this.prompt();
    else this.changed();
  }

  view(pid) {
    const me = this.seats.find(s => s.id === pid);
    let myHand = '';
    if (me && me.hole.length && this.board.length >= 3 && !me.folded) myHand = Cards.handName(Cards.evaluate([...me.hole, ...this.board]));
    const cur = this.seats[this.toAct];
    return {
      type: 'poker', phase: this.phase, hand: this.hand, sb: this.sb, bb: this.bb, board: this.board, street: this.street,
      pot: this.potTotal() - this.seats.reduce((a, s) => a + s.bet, 0), currentBet: this.currentBet,
      minRaiseTo: me ? Math.min(this.currentBet + this.minRaise, me.bet + me.chips) : 0,
      toAct: cur && this.phase === 'betting' ? cur.id : null, turnLeft: this.deadline ? this.deadline - Date.now() : 0,
      turnTotal: this.s.turnTime * 1000,
      dealer: this.seats[this.dealer]?.id, message: this.message, winners: this.winners, myHand, ranking: this.ranking,
      seats: this.seats.map(s => ({
        id: s.id, name: s.name, avatar: s.avatar, isAI: s.isAI, level: s.level, chips: s.chips, bet: s.bet,
        folded: s.folded, allIn: s.allIn, out: s.out, last: s.last, won: s.won, handName: s.show ? s.handName : '',
        cards: (s.id === pid || s.show) ? s.hole : s.hole.map(() => -1),
      })),
    };
  }
}
