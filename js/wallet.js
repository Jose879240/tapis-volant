/* Portefeuille du joueur (pépites, monnaie du jeu sans valeur réelle) + catalogue de la boutique.
   Tout est stocké dans le navigateur (localStorage) : rien ne s'achète avec de l'argent réel. */
const Wallet = (() => {
  const KEY = 'tv-wallet';
  const def = () => ({ coins: 500, inv: {}, owned: [], look: null, lastHelp: 0, stats: { games: 0, wins: 0 } });
  let st;
  try { st = Object.assign(def(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { st = def(); }
  const listeners = [];
  const save = () => { localStorage.setItem(KEY, JSON.stringify(st)); listeners.forEach(f => { try { f(st); } catch (e) { /* ignore */ } }); };

  /* Bonus utilisables en partie */
  const BONUS = [
    { id: 'associe', ico: '🕵️', name: 'L\'Associé', price: 250, desc: 'Compte les cartes et te souffle quoi faire pendant 10 mains (poker) ou 10 manches (blackjack).' },
    { id: 'biere', ico: '🍺', name: 'Bière tiède', price: 40, drink: { lvl: 1, sec: 40 }, desc: 'À offrir : vision un peu floue, son étouffé pendant 40 s.' },
    { id: 'mojito', ico: '🍹', name: 'Mojito XXL', price: 80, drink: { lvl: 2, sec: 60 }, desc: 'À offrir : flou + la table tangue pendant 60 s.' },
    { id: 'whisky', ico: '🥃', name: 'Whisky sec', price: 130, drink: { lvl: 3, sec: 80 }, desc: 'À offrir : vision double, oreilles dans le coton, 80 s.' },
    { id: 'tequila', ico: '🌵', name: 'Tequila paf', price: 200, drink: { lvl: 4, sec: 100 }, desc: 'À offrir : tout tourne, hoquet garanti, 100 s.' },
    { id: 'rayonx', ico: '🔍', name: 'Rayon X', price: 120, power: true, target: 'poker', desc: 'Poker : vois une carte d\'un adversaire. Blackjack : vois la carte cachée de la banque.' },
    { id: 'boule', ico: '🔮', name: 'Boule de cristal', price: 150, power: true, desc: 'Poker : vois les prochaines cartes du tableau. Blackjack : la prochaine carte du sabot.' },
    { id: 'mulligan', ico: '🎲', name: 'Main neuve', price: 180, power: true, only: 'poker', desc: 'Poker : jette tes 2 cartes et reçois-en 2 nouvelles.' },
    { id: 'echange', ico: '🔄', name: 'Grand Échange', price: 300, power: true, only: 'poker', target: 'poker', desc: 'Poker : échange tes 2 cartes avec celles d\'un adversaire (il le saura !).' },
    { id: 'eau',ico: '💧', name: 'Grand verre d\'eau', price: 30, desc: 'Pour toi : dessaoule instantanément.' },
  ];
  const DRINKS = Object.fromEntries(BONUS.filter(b => b.drink).map(b => [b.id, b]));

  return {
    BONUS, DRINKS,
    get coins() { return st.coins; },
    get stats() { return st.stats; },
    onChange(f) { listeners.push(f); },
    add(n) { st.coins += Math.max(0, Math.round(n)); save(); },
    spend(n) { n = Math.round(n); if (n < 0 || st.coins < n) return false; st.coins -= n; save(); return true; },
    inv: k => st.inv[k] || 0,
    addItem(k, n = 1) { st.inv[k] = (st.inv[k] || 0) + n; save(); },
    useItem(k) { if (!st.inv[k]) return false; st.inv[k]--; save(); return true; },
    owns: id => st.owned.includes(id),
    own(id) { if (!st.owned.includes(id)) { st.owned.push(id); save(); } },
    get look() { return st.look; },
    setLook(l) { st.look = l; save(); },
    canHelp() { return st.coins < 20 && Date.now() - st.lastHelp > 3600e3; },
    help() { if (!this.canHelp()) return false; st.lastHelp = Date.now(); st.coins += 150; save(); return true; },
    set(n) { st.coins = Math.max(0, Math.round(n) || 0); save(); },
    ownAll(ids) { ids.forEach(id => { if (!st.owned.includes(id)) st.owned.push(id); }); save(); },
    reset() { st = def(); save(); },
    record(win) { st.stats.games++; if (win) st.stats.wins++; save(); },
  };
})();
