/* Cartes : entier 0..51 -> rang = c>>2 (0=2 … 12=As), couleur = c&3 (0♠ 1♥ 2♦ 3♣) */
const Cards = (() => {
  const RANKS = ['2','3','4','5','6','7','8','9','10','V','D','R','A'];
  const SUITS = ['♠','♥','♦','♣'];
  const HAND_NAMES = ['Carte haute','Paire','Double paire','Brelan','Quinte','Couleur','Full','Carré','Quinte flush'];

  function newDeck(n = 1) {
    const d = [];
    for (let k = 0; k < n; k++) for (let c = 0; c < 52; c++) d.push(c);
    return shuffle(d);
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const rank = c => c >> 2;
  const suit = c => c & 3;
  const label = c => RANKS[rank(c)] + SUITS[suit(c)];
  const isRed = c => suit(c) === 1 || suit(c) === 2;

  function straightHigh(mask) {
    for (let h = 12; h >= 4; h--) if (((mask >> (h - 4)) & 31) === 31) return h;
    if ((mask & 0b1000000001111) === 0b1000000001111) return 3; // A-2-3-4-5
    return -1;
  }
  function score(cat, ks) {
    let v = cat;
    for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] || 0);
    return v;
  }
  /* Évalue 5 à 7 cartes ; renvoie un score comparable (plus grand = meilleur) */
  function evaluate(cards) {
    const rc = new Array(13).fill(0), sc = [0, 0, 0, 0], sm = [0, 0, 0, 0];
    let rm = 0;
    for (const c of cards) { const r = c >> 2, s = c & 3; rc[r]++; sc[s]++; sm[s] |= 1 << r; rm |= 1 << r; }
    let flushSuit = -1;
    for (let s = 0; s < 4; s++) if (sc[s] >= 5) {
      flushSuit = s;
      const sf = straightHigh(sm[s]);
      if (sf >= 0) return score(8, [sf]);
    }
    const quads = [], trips = [], pairs = [], singles = [];
    for (let r = 12; r >= 0; r--) {
      const n = rc[r];
      if (n === 4) quads.push(r); else if (n === 3) trips.push(r); else if (n === 2) pairs.push(r); else if (n === 1) singles.push(r);
    }
    if (quads.length) {
      let k = -1; for (let r = 12; r >= 0; r--) if (r !== quads[0] && rc[r] > 0) { k = r; break; }
      return score(7, [quads[0], k]);
    }
    if (trips.length && (trips.length >= 2 || pairs.length)) {
      return score(6, [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
    }
    if (flushSuit >= 0) {
      const ks = []; for (let r = 12; r >= 0 && ks.length < 5; r--) if (sm[flushSuit] & (1 << r)) ks.push(r);
      return score(5, ks);
    }
    const st = straightHigh(rm);
    if (st >= 0) return score(4, [st]);
    if (trips.length) return score(3, [trips[0], ...singles.slice(0, 2)]);
    if (pairs.length >= 2) return score(2, [pairs[0], pairs[1], Math.max(pairs[2] ?? -1, singles[0] ?? -1)]);
    if (pairs.length === 1) return score(1, [pairs[0], ...singles.slice(0, 3)]);
    return score(0, singles.slice(0, 5));
  }
  /* Nom détaillé : « Paire d'As », « Full aux Rois par les 7 », « Quinte hauteur 10 »… */
  const NAMES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valet', 'Dame', 'Roi', 'As'];
  const PLUR = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Valets', 'Dames', 'Rois', 'As'];
  const de = r => (r === 12 ? 'd\'As' : 'de ' + PLUR[r]);
  function describe(sc) {
    const k = []; let v = sc;
    for (let i = 0; i < 5; i++) { k.unshift(v % 13); v = Math.floor(v / 13); }
    switch (v) {
      case 0: return `Carte haute ${NAMES[k[0]]}`;
      case 1: return `Paire ${de(k[0])}`;
      case 2: return `Double paire ${PLUR[k[0]]} et ${PLUR[k[1]]}`;
      case 3: return `Brelan ${de(k[0])}`;
      case 4: return `Quinte hauteur ${NAMES[k[0]]}`;
      case 5: return `Couleur hauteur ${NAMES[k[0]]}`;
      case 6: return `Full aux ${PLUR[k[0]]} par les ${PLUR[k[1]]}`;
      case 7: return `Carré ${de(k[0])}`;
      default: return k[0] === 12 ? 'Quinte flush royale' : `Quinte flush hauteur ${NAMES[k[0]]}`;
    }
  }
  /* Carte qui départage deux mains de même nom (le « kicker ») */
  function decider(win, lose) {
    const d = x => { const k = []; let v = x; for (let i = 0; i < 5; i++) { k.unshift(v % 13); v = Math.floor(v / 13); } return k; };
    const a = d(win), b = d(lose);
    for (let i = 0; i < 5; i++) if (a[i] !== b[i]) return NAMES[a[i]];
    return null;
  }
  /* Les 5 cartes qui forment la meilleure main */
  function best5(cards) {
    const target = evaluate(cards), n = cards.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
      for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
        const h = [cards[a], cards[b], cards[c], cards[d], cards[e]];
        if (evaluate(h) === target) return h;
      }
    return cards.slice(0, 5);
  }
  function handName(sc) {
    const cat = Math.floor(sc / 371293);
    if (cat === 8 && Math.floor(sc / 28561) % 13 === 12) return 'Quinte flush royale';
    return HAND_NAMES[cat];
  }

  /* Équité Monte-Carlo contre nOpp mains aléatoires */
  function equity(hole, board, nOpp, iters) {
    const used = new Set([...hole, ...board]);
    const rest = [];
    for (let c = 0; c < 52; c++) if (!used.has(c)) rest.push(c);
    const need = 2 * nOpp + (5 - board.length);
    let win = 0;
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < need; i++) {
        const j = i + Math.floor(Math.random() * (rest.length - i));
        const t = rest[i]; rest[i] = rest[j]; rest[j] = t;
      }
      const b = board.slice();
      let p = 2 * nOpp;
      while (b.length < 5) b.push(rest[p++]);
      const me = evaluate([...hole, ...b]);
      let best = -1, ties = 0;
      for (let o = 0; o < nOpp; o++) {
        const v = evaluate([rest[2 * o], rest[2 * o + 1], ...b]);
        if (v > best) { best = v; ties = 0; } else if (v === best) ties++;
      }
      if (me > best) win += 1;
      else if (me === best) win += 1 / (ties + 2);
    }
    return win / iters;
  }

  /* Blackjack */
  function bjValue(c) { const r = rank(c); return r <= 8 ? r + 2 : r === 12 ? 11 : 10; }
  function bjTotal(hand) {
    let t = 0, aces = 0;
    for (const c of hand) { const v = bjValue(c); t += v; if (v === 11) aces++; }
    while (t > 21 && aces) { t -= 10; aces--; }
    return { total: t, soft: aces > 0 };
  }
  const hiLo = c => { const v = bjValue(c); return v <= 6 ? 1 : v >= 10 ? -1 : 0; };

  return { newDeck, shuffle, rank, suit, label, isRed, evaluate, handName, describe, best5, decider, equity, bjValue, bjTotal, hiLo, RANKS, SUITS };
})();
