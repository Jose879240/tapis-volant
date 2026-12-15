/* Blackjack (sabot de 6 jeux, croupier reste sur 17, blackjack payé 3:2) — exécuté chez l'hôte */
class BlackjackGame {
  constructor(players, settings, hooks) {
    this.type = 'blackjack';
    this.s = settings; this.hooks = hooks;
    this.seats = players.map(p => ({
      id: p.id, name: p.name, avatar: p.avatar, isAI: p.isAI, level: p.level,
      chips: settings.stack, bet: 0, hand: [], status: '', result: '', delta: 0, out: false, outRound: 0,
      ready: false, done: false, bj: false,
    }));
    this.shoe = Cards.newDeck(6); this.count = 0; this.shoeId = 1;
    this.round = 0; this.dealer = []; this.hideHole = true;
    this.phase = 'starting'; this.toAct = -1; this.deadline = 0; this.message = 'Le croupier mélange…';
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
  draw(visible = true) {
    if (!this.shoe.length) { this.shoe = Cards.newDeck(6); this.count = 0; this.shoeId++; }
    const c = this.shoe.pop();
    if (visible) this.count += Cards.hiLo(c);
    return c;
  }
  trueCount() { return this.count / Math.max(1, this.shoe.length / 52); }
  minBetFor(s) { return Math.min(this.s.minBet, s.chips); }

  startRound() {
    const alive = this.seats.filter(s => !s.out);
    if (!alive.length || this.round >= this.s.bjRounds) return this.gameOver();
    if (this.shoe.length < 78) {
      this.shoe = Cards.newDeck(6); this.count = 0; this.shoeId++;
      this.hooks.event({ type: 'toast', text: '🔀 Le croupier mélange le sabot' });
    }
    this.round++;
    for (const s of this.seats) if (s.drunk > 0) s.drunk--;
    for (const s of this.seats) Object.assign(s, { bet: 0, hand: [], status: '', result: '', delta: 0, ready: false, done: false, bj: false });
    this.dealer = []; this.hideHole = true; this.toAct = -1;
    this.phase = 'betting';
    this.deadline = Date.now() + 20000;
    this.message = `Manche ${this.round}/${this.s.bjRounds} — faites vos mises`;
    for (const s of alive) if (s.isAI) {
      this.later(() => this.placeBet(s.id, AI.bjBet(s.drunk > 0 ? 1 : (s.level || 2), s.chips, this.s.minBet, this.trueCount())), 500 + Math.random() * 1800);
    }
    this.betTimer = this.later(() => this.deal(), 20000);
    this.changed();
  }
  placeBet(id, amount) {
    if (this.phase !== 'betting') return;
    const s = this.seats.find(x => x.id === id);
    if (!s || s.out || s.ready) return;
    amount = Math.floor(Number(amount) || 0);
    amount = Math.min(s.chips, Math.max(this.minBetFor(s), amount));
    s.bet = amount; s.chips -= amount; s.ready = true; s.status = `Mise ${amount}`;
    this.hooks.event({ type: 'sound', name: 'chip' });
    this.changed();
    if (this.seats.every(x => x.out || x.ready)) { this.clear(this.betTimer); this.later(() => this.deal(), 700); }
  }
  deal() {
    if (this.phase !== 'betting') return;
    this.phase = 'playing'; this.deadline = 0;
    const players = this.seats.filter(s => s.bet > 0);
    for (const s of this.seats) if (!s.out && !s.ready) s.status = 'Passe son tour';
    if (!players.length) { this.message = 'Personne ne mise…'; this.changed(); return this.later(() => this.startRound(), 1500); }
    for (let r = 0; r < 2; r++) {
      for (const s of players) s.hand.push(this.draw());
      this.dealer.push(this.draw(r === 0));
    }
    this.hooks.event({ type: 'sound', name: 'deal' });
    for (const s of players) if (Cards.bjTotal(s.hand).total === 21) { s.bj = true; s.done = true; s.status = 'Blackjack !'; }
    const upV = Cards.bjValue(this.dealer[0]);
    if (upV >= 10 && Cards.bjTotal(this.dealer).total === 21) {
      this.revealHole();
      this.message = 'Le croupier a un Blackjack 😱';
      this.changed();
      return this.later(() => this.settle(), 1500);
    }
    this.message = `Manche ${this.round}/${this.s.bjRounds}`;
    this.toAct = -1;
    this.nextPlayer();
  }
  revealHole() { if (this.hideHole) { this.hideHole = false; this.count += Cards.hiLo(this.dealer[1]); } }
  nextPlayer() {
    const n = this.seats.length;
    for (let j = this.toAct + 1; j < n; j++) {
      const s = this.seats[j];
      if (s.bet > 0 && !s.done) { this.toAct = j; return this.prompt(); }
    }
    this.toAct = -1;
    this.dealerPlay();
  }
  prompt() {
    const s = this.seats[this.toAct];
    this.deadline = 0;
    if (s.isAI) this.later(() => this.aiPlay(), 800 + Math.random() * 700);
    else {
      this.deadline = Date.now() + this.s.turnTime * 1000;
      const idx = this.toAct, len = s.hand.length, round = this.round;
      this.turnTimer = this.later(() => {
        if (this.round === round && this.toAct === idx && s.hand.length === len && this.phase === 'playing') this.act(s.id, { a: 'stand' });
      }, this.s.turnTime * 1000);
    }
    this.changed();
  }
  aiPlay() {
    if (this.phase !== 'playing') return;
    const s = this.seats[this.toAct];
    if (!s || !s.isAI) return;
    const canDouble = s.hand.length === 2 && s.chips >= s.bet;
    this.act(s.id, { a: AI.bjMove(s.drunk > 0 ? 1 : (s.level || 2), s.hand, this.dealer[0], canDouble) });
  }
  act(id, d) {
    if (this.phase !== 'playing') return;
    const s = this.seats[this.toAct];
    if (!s || s.id !== id || s.done) return;
    if (d.a === 'hit') {
      s.hand.push(this.draw());
      this.hooks.event({ type: 'sound', name: 'deal' });
    } else if (d.a === 'double') {
      if (s.hand.length !== 2 || s.chips < s.bet) return;
      s.chips -= s.bet; s.bet *= 2; s.hand.push(this.draw()); s.done = true; s.status = `Double (${s.bet})`;
      this.hooks.event({ type: 'sound', name: 'chip' });
    } else if (d.a === 'stand') {
      s.done = true; s.status = 'Reste';
    } else return;
    const t = Cards.bjTotal(s.hand).total;
    if (t > 21) { s.done = true; s.status = 'Sauté ! 💥'; this.hooks.event({ type: 'sound', name: 'bust' }); }
    else if (t === 21 && !s.done) { s.done = true; s.status = '21 !'; }
    this.clear(this.turnTimer);
    if (s.done) this.nextPlayer(); else this.prompt();
  }
  dealerPlay() {
    this.phase = 'dealer'; this.deadline = 0;
    this.revealHole();
    const alive = this.seats.filter(s => s.bet > 0 && !s.bj && Cards.bjTotal(s.hand).total <= 21);
    this.changed();
    const step = () => {
      const t = Cards.bjTotal(this.dealer).total;
      if (alive.length && t < 17) {
        this.dealer.push(this.draw());
        this.hooks.event({ type: 'sound', name: 'deal' });
        this.changed();
        this.later(step, 850);
      } else this.settle();
    };
    this.later(step, 900);
  }
  settle() {
    this.revealHole();
    const d = Cards.bjTotal(this.dealer).total;
    const dealerBJ = this.dealer.length === 2 && d === 21;
    for (const s of this.seats) {
      if (!(s.bet > 0)) continue;
      const p = Cards.bjTotal(s.hand).total;
      let pay = 0, res;
      if (s.bj && !dealerBJ) { pay = Math.floor(s.bet * 2.5); res = 'Blackjack ! 🎉'; }
      else if (s.bj && dealerBJ) { pay = s.bet; res = 'Égalité'; }
      else if (dealerBJ) res = 'Perdu';
      else if (p > 21) res = 'Sauté';
      else if (d > 21 || p > d) { pay = s.bet * 2; res = 'Gagné !'; }
      else if (p === d) { pay = s.bet; res = 'Égalité'; }
      else res = 'Perdu';
      s.chips += pay; s.delta = pay - s.bet; s.result = res;
    }
    this.phase = 'results';
    this.message = d > 21 ? 'Le croupier saute ! 🎉' : `Le croupier fait ${d}`;
    this.hooks.event({ type: 'sound', name: 'win' });
    this.changed();
    this.later(() => this.endRound(), 4200);
  }
  endRound() {
    const broke = this.seats.filter(s => !s.out && s.chips === 0);
    for (const s of broke) {
      s.out = true; s.outRound = this.round; s.status = 'Ruiné';
      this.hooks.event({ type: 'bankrupt', id: s.id, name: s.name, avatar: s.avatar });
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
    this.hooks.event({ type: 'gameover', ranking, game: 'blackjack' });
    this.changed();
  }
  forceEnd() {
    this.destroy(); this.dead = false;
    for (const s of this.seats) if (this.phase !== 'results' && s.bet > 0 && !s.out) s.chips += s.bet; // mises en cours rendues
    this.gameOver();
  }
  replaceWithAI(id) {
    const s = this.seats.find(x => x.id === id);
    if (!s) return;
    s.isAI = true; s.level = 2; s.name += ' (IA)';
    if (this.phase === 'betting' && !s.ready && !s.out) this.later(() => this.placeBet(s.id, AI.bjBet(2, s.chips, this.s.minBet, 0)), 500);
    if (this.phase === 'playing' && this.seats[this.toAct] === s) { this.clear(this.turnTimer); this.prompt(); }
  }
  power(me, item) {
    const nm = n => n.replace(/ \(IA\)$/, '');
    if (item === 'rayonx') {
      if (!(this.hideHole && this.dealer.length === 2)) return 'La carte cachée de la banque n\'est pas sur la table.';
      return { secret: { item, label: 'La carte cachée de la banque', cards: [this.dealer[1]] }, toast: `🔍 ${nm(me.name)} passe la banque aux rayons X !`, sound: 'turn' };
    }
    if (item === 'boule') {
      if (this.phase !== 'betting' && this.phase !== 'playing') return 'Attends le début de la manche.';
      if (!this.shoe.length) return 'Le sabot est vide.';
      return { secret: { item, label: 'La prochaine carte du sabot', cards: [this.shoe[this.shoe.length - 1]] }, toast: `🔮 ${nm(me.name)} consulte sa boule de cristal…` };
    }
    return 'Ce bonus ne marche qu\'au poker.';
  }
  makeDrunk(id, hands) { const s = this.seats.find(x => x.id === id); if (s) s.drunk = Math.max(s.drunk || 0, hands); }
  restoreHuman(oldId, newId, name) {
    const s = this.seats.find(x => x.id === oldId);
    if (!s) return;
    Object.assign(s, { id: newId, isAI: false, level: undefined, name });
    if (this.phase === 'playing' && this.seats[this.toAct] === s) { this.clear(this.turnTimer); this.prompt(); }
    else this.changed();
  }
  view() {
    const cur = this.seats[this.toAct];
    const dealerCards = this.hideHole && this.dealer.length === 2 ? [this.dealer[0], -1] : this.dealer;
    const dealerTotal = this.dealer.length ? Cards.bjTotal(dealerCards.filter(c => c >= 0)).total : 0;
    return {
      type: "blackjack", phase: this.phase, round: this.round, rounds: this.s.bjRounds, minBet: this.s.minBet, shoeId: this.shoeId, shoeLeft: this.shoe.length,
      dealer: dealerCards, dealerTotal, message: this.message, ranking: this.ranking || [],
      toAct: cur && this.phase === 'playing' ? cur.id : null,
      turnLeft: this.deadline ? this.deadline - Date.now() : 0,
      turnTotal: this.phase === 'betting' ? 20000 : this.s.turnTime * 1000,
      seats: this.seats.map(s => {
        const t = Cards.bjTotal(s.hand);
        return {
          id: s.id, name: s.name, avatar: s.avatar, isAI: s.isAI, level: s.level, chips: s.chips, bet: s.bet,
          cards: s.hand, total: t.total, soft: t.soft && t.total < 21, status: s.status, result: s.result, delta: s.delta,
          out: s.out, ready: s.ready, done: s.done,
        };
      }),
    };
  }
}
