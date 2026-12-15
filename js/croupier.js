/* Marcel, le croupier : répliques de vrai croupier de casino, avec une bonne dose de chambrage.
   Il réagit à ce qui se passe à la table et répond quand on clique sur lui. */
const Croupier = (() => {
  const LOOK = { base: 'bob', hat: 'none', shirt: 0xf2f2f2, skin: undefined, extra: ['bowtie', 'mustache'] };
  const L = {
    newHand: ['Nouvelle donne. Les cartes sont propres, vos mains un peu moins.', 'Main numéro {h}. Je distribue, vous pleurez.',
      'Mélange, coupe, distribution. Le talent, lui, n\'est pas fourni.', 'Les blindes sont posées, messieurs dames. Les excuses aussi, j\'imagine.',
      'Cartes distribuées. Souriez, on vous filme. Non, je rigole.'],
    flop: ['Le flop.', 'Voici le flop. Certains sourient, d\'autres transpirent.', 'Flop sur la table. Regardez-moi ces visages livides.', 'Trois cartes. Zéro excuse.'],
    turn: ['La turn.', 'Quatrième carte. Respirez, ce ne sont que des jetons fictifs.', 'La turn. Toujours rien pour toi, {me} ?'],
    river: ['La river.', 'Dernière carte. Dernière chance d\'avoir l\'air intelligent.', 'La river. Rien ne va plus… surtout pour certains.'],
    showdown: ['Abattage, s\'il vous plaît.', '{w} remporte le pot. Les autres, la sortie est par là.', 'Pot pour {w}. Applaudissements polis, merci.',
      '{w} encaisse. Je note, je note.'],
    meWin: ['Bien joué, {me}. Je vérifierai quand même tes manches.', 'Félicitations, {me}. La chance du débutant, sûrement.'],
    fold: ['{n} se couche. Je n\'aurais pas fait mieux… si, en fait.', 'Couché ? Courageux. Enfin, l\'inverse.', '{n} passe. On s\'en doutait tous.'],
    allin: ['Tapis de {n} ! Je prépare la pelle et le seau.', '{n} fait tapis. Courage ou inconscience, on va vite savoir.', 'Tapis ! J\'appelle une ambulance, au cas où.'],
    raise: ['{n} relance. Ça sent le bluff à plein nez.', 'Belle relance, {n}. Dommage que tes mains tremblent.', '{n} relance. Mesdames et messieurs, du spectacle !'],
    bust: ['{n} est éliminé. Ne pleure pas, ce n\'est que du faux argent… et ta dignité.', 'Au revoir {n}. La maison vous remercie de votre générosité.',
      '{n} quitte la table. Quelqu\'un veut sa chaise ?'],
    slow: ['On n\'a pas toute la nuit, {n}.', '{n}, tu réfléchis ou tu fais la sieste ?', 'Le temps tourne, {n}. Mes pourboires aussi.', 'Il faut parler, {n}. Même un mot.'],
    bjBets: ['Faites vos jeux, mesdames et messieurs.', 'Faites vos jeux. La banque a faim.', 'Placez vos mises. Je promets d\'être gentil. Non, je mens.'],
    bjDeal: ['Les jeux sont faits, rien ne va plus.', 'Rien ne va plus. Pour vous en tout cas.', 'Les jeux sont faits. Que le meilleur gagne, c\'est-à-dire moi.'],
    bjDealerBust: ['La banque saute. Profitez-en, ça n\'arrivera pas deux fois.', 'Bon, j\'ai sauté. Personne n\'a rien vu.'],
    bjDealerWin: ['La banque gagne. Comme d\'habitude.', 'Merci pour vos dons, la maison apprécie.', 'Encaissé ! J\'adore ce métier.'],
    bjPlayersWin: ['Bon, vous avez gagné cette fois. Ne vous habituez pas.', 'La banque paie. Ça me fend le cœur.'],
    bjBJ: ['Blackjack pour {n}. Même une horloge cassée a raison deux fois par jour.', 'Blackjack, {n}. Profite, c\'est rare.'],
    bjBust: ['{n} saute ! Merci pour la contribution.', 'Vingt-deux et plus, {n}. Les maths, c\'est dur.', '{n} a voulu une carte de trop. Classique.'],
    drink: ['Un verre pour {t} ? Le service est compris, la lucidité non.', '{t} boit. Je sens que je vais bien m\'amuser.'],
    power: ['Hé ! Je t\'ai vu, tricheur.', 'Je n\'ai rien vu. Ça vous coûtera un pourboire.', 'Les coups tordus, c\'est interdit… sauf s\'ils sont payés.'],
    over: ['Fin de partie. La maison vous remercie et garde vos jetons.', 'C\'est terminé. Rentrez bien, et pensez à votre banquier.'],
    bjSplit: ['{n} sépare sa paire. Deux fois plus de chances de perdre.', 'Split pour {n}. Audacieux… ou désespéré.'],
    bjIns: ['Assurance ? C\'est le seul pari que je vous conseille de refuser.', 'La banque montre un As. Vous tremblez ?'],
    bacBets: ['Joueur, Banque ou Égalité ? Faites vos jeux.', 'Le sabot est chaud. Misez.', 'Banque ou Joueur ? Choisissez votre camp.'],
    bacNatural: ['Naturel ! Pas besoin de tirer.', 'Neuf d\'entrée. La classe.'],
    bacBanker: ['La Banque gagne. Comme toujours, au fond.', 'Banque ! Je ne dirai pas que je suis content… si, en fait.'],
    bacPlayer: ['Le Joueur gagne. Profitez-en, c\'est rare.', 'Joueur ! Ne vous habituez pas.'],
    bacTie: ['Égalité ! Huit pour un, les rêveurs sont récompensés.', 'Égalité. Ça n\'arrive jamais. Sauf maintenant.'],
    crBets: ['Nouveau lanceur : {n}. Placez vos paris.', 'Les dés sont à {n}. Pass ou Don\'t Pass ?'],
    crNatural: ['Sept ! Naturel pour le lanceur.', 'Onze ! Yo-leven, comme on dit à Vegas.'],
    crCraps: ['Craps ! Les dés sont cruels.', 'Deux, trois ou douze… c\'est la vie.'],
    crPoint: ['Point fixé : {p}. Faut le refaire avant le sept.', 'Le point est {p}. Le sept vous guette.'],
    crSevenOut: ['Seven out ! Le lanceur s\'est planté.', 'Sept. Merci pour les jetons, {n}.'],
    crHit: ['Point refait ! {n} a la main chaude.', 'Bravo {n}, le point est fait. Ça ne durera pas.'],
    revive: ['{n} revient d\'entre les morts. La banque est trop bonne.', 'Miracle ! {n} est ressuscité. Profite, ça ne se reproduira pas.', 'Tiens, {n}… je t\'avais déjà enterré.'],
    poke: ['Ne touchez pas au croupier, s\'il vous plaît.', 'Oui ? Une réclamation ? Le bureau des pleurs est fermé.',
      'Je suis payé pour distribuer, pas pour vous consoler.', 'Un conseil ? Arrête de jouer.', 'Encore toi ? Va plutôt miser.',
      'Je m\'appelle Marcel, trente ans de casino, et jamais vu un jeu pareil.', 'Pas de pourboire, pas de sourire.'],
    pokeRich: ['{me}, tu as {c} jetons. Profites-en, ça ne va pas durer.', 'Avec {c} jetons, {me}, tu peux m\'offrir un café.'],
    pokePoor: ['{me}, avec {c} jetons, je te conseille la machine à café.', '{c} jetons, {me} ? C\'est mignon.'],
    pokeOut: ['Tu es ruiné, {me}. Je peux te prêter un mouchoir, pas des jetons.'],
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clean = n => String(n || '').replace(/ \(IA\)$/, '');
  let last = 0, prev = {}, slowKey = '', hideT = null;

  function say(key, vars = {}, { chance = 1, voice = true, force = false } = {}) {
    if (Math.random() > chance) return;
    const now = Date.now();
    if (!force && now - last < 3500) return;   // pas de logorrhée
    last = now;
    const me = App.game && App.game.seats.find(s => s.id === App.me.id);
    let txt = pick(L[key]).replace(/\{(\w+)\}/g, (_, k) => k === 'me' ? clean(App.me.name) : clean(vars[k] ?? ''));
    if (me && /\{|undefined/.test(txt)) return;
    const b = $('#cbubble');
    b.textContent = txt;
    b.className = 'cbubble show ' + (App.game ? App.game.type : '');
    clearTimeout(hideT); hideT = setTimeout(() => b.classList.remove('show'), Math.max(3200, txt.length * 70));
    const av = document.querySelector('#croupier, .dealer-av.croupier');
    if (av) { av.classList.remove('talk'); void av.offsetWidth; av.classList.add('talk'); }
    if (voice) FX.say(txt, force ? 2 : 1, 0.82, true);
  }

  /* réactions aux changements d'état de la partie */
  function update(g) {
    const p = prev; prev = { type: g.type, hand: g.hand, street: g.street, phase: g.phase, round: g.round, totals: {} };
    const lostN = g.seats.filter(s => s.bet && s.delta < 0).length, wonN = g.seats.filter(s => s.bet && s.delta > 0).length;
    const mood = g.type === 'poker' ? (g.phase === 'showdown' ? 'happy' : 'normal') : g.phase === 'results' ? (lostN > wonN ? 'happy' : lostN < wonN ? 'sad' : 'normal') : 'normal';
    const el = $('#croupier');
    el.classList.remove('hidden');
    if (el.dataset.mood !== mood || !el.firstChild) { el.dataset.mood = mood; el.innerHTML = `${Avatars.html(LOOK, mood)}<b>Marcel</b>`; }
    if (g.type === 'poker') {
      if (p.type !== 'poker') return;
      if (g.hand !== p.hand && g.phase === 'betting') say('newHand', { h: g.hand }, { chance: 0.55 });
      else if (g.street !== p.street && ['flop', 'turn', 'river'].includes(g.street)) say(g.street, {}, { chance: 0.6 });
      if (g.phase === 'showdown' && p.phase !== 'showdown') {
        const w = (g.winners || [])[0], ws = w && g.seats.find(s => s.id === w.id);
        if (w && w.id === App.me.id) say('meWin', {}, { force: true });
        else if (ws) say('showdown', { w: ws.name }, { force: true });
      }
    } else if (g.type !== 'blackjack') bankLines(g, p);
    else {
      g.seats.forEach(s => { prev.totals[s.id] = s.cards.length ? s.total : 0; prev.split = prev.split || {}; prev.split[s.id] = !!s.split; });
      if (p.type === 'blackjack' && g.phase === 'insurance' && p.phase !== 'insurance') say('bjIns', {}, { chance: 0.8 });
      if (p.type === 'blackjack') for (const s of g.seats) if (s.split && !(p.split || {})[s.id]) { say('bjSplit', { n: s.name }, { chance: 0.8 }); break; }
      if (p.type !== 'blackjack') return;
      if (g.phase !== p.phase) {
        if (g.phase === 'betting') say('bjBets', {}, { chance: 0.7 });
        if (g.phase === 'playing') say('bjDeal', {}, { chance: 0.8 });
        if (g.phase === 'results') {
          const won = g.seats.filter(s => s.bet && s.delta > 0).length, lost = g.seats.filter(s => s.bet && s.delta < 0).length;
          if (g.dealerTotal > 21) say('bjDealerBust', {}, { force: true });
          else if (lost >= won) say('bjDealerWin', {}, { chance: 0.8 });
          else say('bjPlayersWin', {}, { chance: 0.8 });
        }
      }
      if (g.phase === 'playing') for (const s of g.seats) {
        const before = (p.totals || {})[s.id] || 0;
        if (s.cards.length && s.total > 21 && before <= 21 && before > 0) { say('bjBust', { n: s.name }, { chance: 0.8 }); break; }
        if (s.cards.length === 2 && s.total === 21 && before !== 21) { say('bjBJ', { n: s.name }, { force: true }); break; }
      }
    }
  }
  function bankLines(g, p) {
    Object.assign(prev, { point: g.point, rollId: g.rollId, shooter: g.shooter, pHand: (g.pHand || []).length });
    if (p.type !== g.type) return;
    const sh = g.seats.find(s => s.id === g.shooter);
    if (g.phase === 'betting' && p.phase !== 'betting') {
      if (g.type === 'craps') say('crBets', { n: sh && sh.name }, { chance: 0.7 }); else say('bacBets', {}, { chance: 0.6 });
    }
    if (g.type === 'baccarat') {
      if (g.pHand.length === 2 && g.bHand.length === 2 && p.pHand < 2 && (g.pTotal >= 8 || g.bTotal >= 8)) say('bacNatural', {}, { chance: 0.7 });
      if (g.phase === 'results' && p.phase !== 'results') say({ banker: 'bacBanker', player: 'bacPlayer', tie: 'bacTie' }[g.winner], {}, { force: g.winner === 'tie', chance: 0.8 });
    } else {
      if (g.point && !p.point) say('crPoint', { p: g.point }, { chance: 0.8 });
      if (g.phase === 'results' && p.phase !== 'results') {
        const sum = g.dice[0] + g.dice[1];
        if (g.outcome === 'pass') say(p.point ? 'crHit' : 'crNatural', { n: sh && sh.name }, { force: true });
        else if (p.point) say('crSevenOut', { n: sh && sh.name }, { force: true });
        else if (sum !== 7) say('crCraps', {}, { chance: 0.9 });
      }
    }
  }
  /* réactions aux événements */
  function onEvent(ev) {
    switch (ev.type) {
      case 'announce': say(ev.kind === 'bet' ? 'raise' : ev.kind, { n: ev.name }, { chance: ev.kind === 'fold' ? 0.3 : 0.5, voice: false }); break;
      case 'bankrupt': setTimeout(() => say('bust', { n: ev.name }, { force: true }), 5600); break;
      case 'revive': setTimeout(() => say('revive', { n: ev.name }, { force: true }), 5600); break;
      case 'drink': setTimeout(() => say('drink', { t: ev.toName }, { chance: 0.7 }), 1500); break;
      case 'gameover': setTimeout(() => say('over', {}, { force: true }), 1200); break;
      case 'toast': if (/rayons X|échange ses cartes|main neuve|boule de cristal/.test(ev.text)) setTimeout(() => say('power', {}, { chance: 0.8 }), 900); break;
    }
  }
  // joueur trop lent : une pique quand il reste un tiers du temps
  setInterval(() => {
    const g = App.game;
    if (!g || !App.room || App.room.phase !== 'playing' || !App.deadline || !g.toAct) return;
    const key = g.toAct + '|' + (g.hand || g.round) + '|' + (g.street || g.phase) + '|' + g.currentBet;
    if (key === slowKey || App.deadline - Date.now() > g.turnTotal * 0.33) return;
    slowKey = key;
    const s = g.seats.find(x => x.id === g.toAct);
    if (s && !s.isAI) say('slow', { n: s.id === App.me.id ? App.me.name : s.name }, { force: true });
  }, 1000);
  function poke() {
    const g = App.game, me = g && g.seats.find(s => s.id === App.me.id);
    const r = Math.random();
    if (me && me.out) say('pokeOut', {}, { force: true });
    else if (me && r < 0.4) say(me.chips >= (g.type === 'poker' ? 1500 : 1200) ? 'pokeRich' : 'pokePoor', { c: fmt(me.chips) }, { force: true });
    else say('poke', {}, { force: true });
    FX.play('chip');
  }
  return { LOOK, update, onEvent, poke, say };
})();
