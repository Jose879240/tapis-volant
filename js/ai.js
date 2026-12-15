/* Intelligences artificielles (poker + blackjack) */
const AI = (() => {
  const LEVELS = [
    { id: 1, name: 'Poisson', emoji: '🐟', desc: 'Suit tout, bluffe au hasard' },
    { id: 2, name: 'Amateur', emoji: '🙂', desc: 'Joue ses cartes, sans finesse' },
    { id: 3, name: 'Requin', emoji: '🦈', desc: 'Cotes du pot, bluffs, agressif' },
    { id: 4, name: 'Terminator', emoji: '🤖', desc: 'Calcul intensif, pièges, tapis' },
  ];
  const BOT_NAMES = ['Gégé la Pince', 'Tata Jacotte', 'Dédé Bluff', 'Mimi Tapis', 'Le Comte Jeton', 'Robert Robot', 'Pépé Flush',
    'Lulu Brelan', 'Capitaine Carré', 'Jojo le Pigeon', 'Madame Full', 'Kévin All-In', 'Nénette River', 'Momo la Banque'];
  const rnd = Math.random;

  function decide(i, level) {
    const { toCall, pot, chips, minRaiseTo, maxRaiseTo, currentBet, myBet, bb, street, nOpp, raises } = i;
    const iters = [0, 80, 250, 500, 1000][level];
    const e = Cards.equity(i.hole, i.board, Math.max(1, nOpp), iters);
    const base = 1 / (Math.max(1, nOpp) + 1);
    const rel = e / base;                                 // >1 = mieux que la moyenne
    const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
    const canRaise = maxRaiseTo > currentBet && raises < 4;
    const raiseTo = mult => {
      const target = Math.round(currentBet + Math.max(bb, (pot + toCall) * mult));
      return { a: 'raise', amount: Math.min(maxRaiseTo, Math.max(minRaiseTo, target)) };
    };
    const passive = () => toCall === 0 ? { a: 'check' } : { a: 'fold' };
    const call = () => toCall === 0 ? { a: 'check' } : { a: 'call' };

    if (level === 1) { // Poisson : appelle presque tout
      if (canRaise && rnd() < (rel > 1.5 ? 0.3 : 0.08)) return raiseTo(0.3 + rnd());
      if (toCall === 0) return { a: 'check' };
      if (toCall > chips * 0.6 && rel < 1.2 && rnd() < 0.7) return { a: 'fold' };
      return rnd() < 0.1 ? { a: 'fold' } : { a: 'call' };
    }
    if (level === 2) { // Amateur : seuils simples
      if (toCall === 0) {
        if (canRaise && rel > 1.5) return raiseTo(0.5 + rnd() * 0.3);
        if (canRaise && rnd() < 0.04) return raiseTo(0.5);
        return { a: 'check' };
      }
      if (e < potOdds * 0.95 && rel < 1.1) return { a: 'fold' };
      if (canRaise && rel > 1.9 && rnd() < 0.6) return raiseTo(0.8);
      return { a: 'call' };
    }
    // Niveaux 3 et 4
    const late = i.position > 0.6;
    const shortStack = chips + myBet < bb * 12;
    if (level === 4 && street === 'preflop' && shortStack) {      // pousser ou se coucher
      const need = late ? 1.15 : 1.3;
      if (rel > need) return { a: 'raise', amount: maxRaiseTo };
      return passive();
    }
    if (level === 4 && rel > 2.6 && street === 'flop' && rnd() < 0.3) return call(); // piège (slow-play)
    const bluffRate = (level === 4 ? 0.13 : 0.1) * (late ? 1.5 : 1) * (nOpp <= 2 ? 1.4 : 0.6);
    if (toCall === 0) {
      if (canRaise && rel > 1.45) return raiseTo(rel > 2.2 ? 0.75 + rnd() * 0.4 : 0.5 + rnd() * 0.25);
      if (canRaise && street !== 'preflop' && rnd() < bluffRate) return raiseTo(0.45 + rnd() * 0.3);
      return { a: 'check' };
    }
    const margin = level === 4 ? 0.02 : 0.05;
    if (e + margin < potOdds) {
      // flottement / semi-bluff occasionnel
      if (street !== 'river' && e > potOdds * 0.7 && rnd() < 0.15) return { a: 'call' };
      if (canRaise && level === 4 && street !== 'river' && toCall < pot * 0.4 && rnd() < bluffRate * 0.5) return raiseTo(0.9);
      return { a: 'fold' };
    }
    if (canRaise && rel > (level === 4 ? 1.7 : 1.85)) {
      if (rel > 2.6 && rnd() < 0.35) return { a: 'raise', amount: maxRaiseTo };
      return raiseTo(0.7 + rnd() * 0.5);
    }
    return { a: 'call' };
  }

  /* Blackjack */
  function bjBet(level, chips, minBet, trueCount) {
    let b;
    if (level === 1) b = chips * (0.05 + rnd() * 0.2);
    else if (level === 2) b = chips * 0.1;
    else if (level === 3) b = chips * 0.08;
    else b = chips * 0.05 * (1 + Math.max(0, trueCount - 1) * 1.5); // comptage Hi-Lo
    b = Math.max(minBet, Math.round(b / 5) * 5);
    return Math.min(chips, b);
  }
  // séparer une paire ? (stratégie de base ; l'amateur ne sépare que les As et les 8, le poisson au hasard)
  function bjSplit(level, hand, dealerUp) {
    const v = Cards.bjValue(hand[0]), d = Cards.bjValue(dealerUp);
    if (level === 1) return rnd() < 0.3;
    if (v === 11 || v === 8) return true;
    if (level === 2) return false;
    if (v === 10 || v === 5) return false;
    if (v === 9) return (d >= 2 && d <= 6) || d === 8 || d === 9;
    if (v === 7 || v === 3 || v === 2) return d >= 2 && d <= 7;
    if (v === 6) return d >= 2 && d <= 6;
    if (v === 4) return d === 5 || d === 6;
    return false;
  }
  function bjMove(level, hand, dealerUp, canDouble) {
    const { total, soft } = Cards.bjTotal(hand);
    const d = Cards.bjValue(dealerUp);
    if (level === 1) return total < 12 + Math.floor(rnd() * 6) ? 'hit' : 'stand';
    if (level === 2) {
      if (canDouble && total === 11) return 'double';
      return total < 17 ? 'hit' : 'stand';
    }
    // stratégie de base (sans séparation)
    const dbl = canDouble ? 'double' : 'hit';
    if (soft) {
      if (total >= 19) return 'stand';
      if (total === 18) return d >= 3 && d <= 6 ? (canDouble ? 'double' : 'stand') : d <= 8 ? 'stand' : 'hit';
      if (total === 17) return d >= 3 && d <= 6 ? dbl : 'hit';
      if (total >= 15) return d >= 4 && d <= 6 ? dbl : 'hit';
      return d >= 5 && d <= 6 ? dbl : 'hit';
    }
    if (total >= 17) return 'stand';
    if (total >= 13) return d <= 6 ? 'stand' : 'hit';
    if (total === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
    if (total === 11) return dbl;
    if (total === 10) return d <= 9 ? dbl : 'hit';
    if (total === 9) return d >= 3 && d <= 6 ? dbl : 'hit';
    return 'hit';
  }

  return { LEVELS, BOT_NAMES, decide, bjBet, bjMove, bjSplit };
})();
