/* Boutique (bonus), garde-robe, sac en partie, l'Associé, les boissons et les gains de pépites */
const Shop = (() => {
  let tab = 'bonus', wardCat = 'hat';
  const CATS = [['hat', '🎩 Chapeaux'], ['shirt', '👕 Tenues'], ['skin', '🎨 Peau'], ['glasses', '🕶️ Lunettes'], ['extra', '✨ Accessoires']];
  const hex = v => '#' + Number(v).toString(16).padStart(6, '0');

  /* ---------- Apparence ---------- */
  // un objet est utilisable s'il est gratuit, acheté, ou fait partie du look d'origine du personnage
  const usable = (base, cat, it) => it.price === 0 || Wallet.owns(it.id) || Avatars.native(base, cat, it.val);
  function cleanLook(base, look) {
    const l = { ...(look || {}) };
    for (const cat of ['shirt', 'skin', 'hat', 'glasses']) {
      if (l[cat] == null) continue;
      const it = Avatars.WARDROBE[cat].find(x => x.val === l[cat]);
      if (!it || !usable(base, cat, it)) delete l[cat];
    }
    if (Array.isArray(l.extra)) l.extra = l.extra.filter(v => { const it = Avatars.WARDROBE.extra.find(x => x.val === v); return it && usable(base, 'extra', it); });
    return l;
  }
  const myAvatar = () => Avatars.sanitize({ ...cleanLook(App.me.avatar, Wallet.look), base: App.me.avatar });

  /* ---------- Écrans annexes (boutique, garde-robe, casino) ---------- */
  function openSide(which) {
    if (App.room && App.room.phase !== 'lobby') return;
    if (which === 'casino') { Slots.open(); return; }
    App.sideScreen = 'shop'; tab = which === 'wardrobe' ? 'wardrobe' : 'bonus';
    show('shop'); renderShop();
  }
  function closeSide() {
    App.sideScreen = null;
    if (App.room) {
      if (App.room.phase === 'lobby') App.send({ t: 'avatar', avatar: myAvatar() });
      render();
    } else { show('home'); renderAvatarGrid(); refreshCoins(); }
  }
  const refreshCoins = () => document.querySelectorAll('.coins').forEach(e => { e.textContent = fmt(Wallet.coins); });
  Wallet.onChange(refreshCoins);

  function renderShop() {
    const head = `<div class="casino-head">
      <button class="btn ghost" data-shop="close">← Retour</button>
      <h2>${tab === 'bonus' ? '🛍️ Boutique' : '👕 Garde-robe'}</h2>
      <div class="wallet">💰 <b class="coins">${fmt(Wallet.coins)}</b> pépites</div>
    </div>
    <div class="tabs">
      <button class="${tab === 'bonus' ? 'sel' : ''}" data-shop="tab" data-v="bonus">🛍️ Bonus de jeu</button>
      <button class="${tab === 'wardrobe' ? 'sel' : ''}" data-shop="tab" data-v="wardrobe">👕 Garde-robe</button>
    </div>`;
    $('#shopInner').innerHTML = head + (tab === 'bonus' ? bonusHTML() : wardrobeHTML());
  }
  function bonusHTML() {
    return `<div class="shop-grid">${Wallet.BONUS.map(b => `
      <div class="item">
        <div class="ico">${b.ico}</div>
        <b>${b.name}</b>
        <p>${b.desc}</p>
        <div class="stock">En stock : <b>${Wallet.inv(b.id)}</b></div>
        <button class="btn gold" data-shop="buy" data-id="${b.id}" ${Wallet.coins < b.price ? 'disabled' : ''}>Acheter · 💰 ${b.price}</button>
      </div>`).join('')}</div>
      <div class="howto">
        <h3>Comment gagner des pépites ?</h3>
        <ul>
          <li>🥇 1<sup>re</sup> place : 150 + 50 par joueur à la table</li>
          <li>🥈 2<sup>e</sup> place : 80 + 20 par joueur · 🥉 3<sup>e</sup> : 50 + 10 par joueur</li>
          <li>🎟️ Participation : 30 pépites, même si tu finis ruiné</li>
          <li>⏱️ Partie arrêtée avant 5 mains (poker) ou 3 manches (autres jeux) : 10 pépites seulement</li>
          <li>🎰 Le casino solo : tes gains aux machines à sous</li>
        </ul>
        <p class="small">Les bonus s'utilisent en partie avec le bouton 🎒 en haut de la table. Les pépites n'ont aucune valeur réelle et ne s'achètent pas.</p>
      </div>`;
  }
  function wardrobeHTML() {
    const base = App.me.avatar, look = cleanLook(base, Wallet.look);
    const items = Avatars.WARDROBE[wardCat];
    const worn = it => wardCat === 'extra'
      ? (look.extra ? look.extra.includes(it.val) : Avatars.native(base, 'extra', it.val))
      : look[wardCat] === it.val;
    const pills = items.map(it => {
      const ok = usable(base, wardCat, it), on = worn(it);
      const sw = wardCat === 'shirt' || wardCat === 'skin' ? `<i class="sw" style="background:${hex(it.val)}"></i>` : '';
      const state = on ? '✔ Porté' : ok ? (it.price === 0 || Avatars.native(base, wardCat, it.val) ? 'Gratuit' : 'À toi') : `💰 ${it.price}`;
      return `<button class="wpill ${on ? 'on' : ''} ${ok ? '' : 'locked'}" data-shop="wear" data-id="${it.id}">${sw}<span>${it.name}</span><small>${state}</small></button>`;
    }).join('');
    const orig = wardCat !== 'extra' && look[wardCat] == null;
    return `<div class="wardrobe">
      <div class="wprev">
        ${Avatars.html(myAvatar(), 'happy', 'av big')}
        <div class="small">Personnage de base</div>
        <div class="wbases">${Avatars.LIST.map(a => `<button class="${a.k === base ? 'sel' : ''}" data-shop="base" data-k="${a.k}" title="${esc(a.n)}">${a.e}</button>`).join('')}</div>
      </div>
      <div class="wside">
        <div class="tabs small-tabs">${CATS.map(([c, l]) => `<button class="${c === wardCat ? 'sel' : ''}" data-shop="cat" data-v="${c}">${l}</button>`).join('')}</div>
        <div class="wpills">
          <button class="wpill ${orig || (wardCat === 'extra' && !look.extra) ? 'on' : ''}" data-shop="orig"><span>↺ D'origine</span><small>Gratuit</small></button>
          ${pills}
        </div>
        <p class="small">Un objet acheté est à toi pour toujours, sur tous les personnages.</p>
      </div>
    </div>`;
  }
  function wear(id) {
    const it = Avatars.WARDROBE[wardCat].find(x => x.id === id); if (!it) return;
    const base = App.me.avatar;
    if (!usable(base, wardCat, it)) {
      if (Wallet.coins < it.price) { FX.toast(`💸 Il te manque ${fmt(it.price - Wallet.coins)} pépites. Gagne des parties ou tente le casino !`); return; }
      if (!confirm(`Acheter « ${it.name} » pour ${it.price} pépites ?`)) return;
      Wallet.spend(it.price); Wallet.own(it.id); FX.play('win');
    }
    const look = cleanLook(base, Wallet.look);
    if (wardCat === 'extra') {
      const cur = look.extra || Avatars.resolve(base).extra.filter(e => Avatars.WARDROBE.extra.some(x => x.val === e));
      look.extra = cur.includes(it.val) ? cur.filter(e => e !== it.val) : cur.concat(it.val);
    } else look[wardCat] = it.val;
    Wallet.setLook(look); FX.play('chip'); renderShop();
  }

  /* ---------- Sac en partie ---------- */
  function openBag(pickDrink) {
    const g = App.game; if (!g) return;
    const box = $('#bag');
    const pw = pickDrink && Wallet.BONUS.find(b => b.id === pickDrink && b.power);
    if (pw) {
      const opp = g.seats.filter(s => s.id !== App.me.id && !s.out && !s.folded);
      box.innerHTML = `<div class="over-box bag">
        <h2>${pw.ico} ${pw.name}</h2><p>Sur qui ?</p>
        <div class="targets">${opp.map(s => `
          <button data-bag="power" data-item="${pw.id}" data-to="${s.id}">${Avatars.html(s.avatar, 'normal')}<span>${esc(s.name)}</span></button>`).join('') || '<p class="small">Personne à viser.</p>'}</div>
        <button class="btn ghost" data-bag="back">← Retour</button></div>`;
    } else if (pickDrink) {
      const d = Wallet.DRINKS[pickDrink];
      box.innerHTML = `<div class="over-box bag">
        <h2>${d.ico} ${d.name}</h2><p>À qui l'offres-tu ? (au bar, on ne refuse jamais)</p>
        <div class="targets">${g.seats.filter(s => !s.out).map(s => `
          <button data-bag="give" data-item="${d.id}" data-to="${s.id}">${Avatars.html(s.avatar, 'happy')}<span>${s.id === App.me.id ? 'Moi 🫵' : esc(s.name)}</span></button>`).join('')}</div>
        <button class="btn ghost" data-bag="back">← Retour</button></div>`;
    } else {
      const a = App.assoc;
      const rows = Wallet.BONUS.map(b => {
        const n = Wallet.inv(b.id);
        let btn = `<button class="btn sm" disabled>Aucun</button>`;
        if (b.id === 'associe' && a && a.left > 0) btn = `<span class="tag gold">Actif · ${a.left} ${g.type === 'poker' ? 'mains' : 'manches'}</span>`;
        else if (n > 0 && b.only && b.only !== g.type) btn = `<span class="tag">Poker seulement</span>`;
        else if (n > 0) btn = `<button class="btn gold sm" data-bag="use" data-item="${b.id}">${b.drink ? 'Offrir…' : b.id === 'eau' ? 'Boire' : b.power ? 'Utiliser' : 'Engager'}</button>`;
        return `<div class="bag-row"><span class="ico">${b.ico}</span><div><b>${b.name}</b> × ${n}<small>${b.desc}</small></div>${btn}</div>`;
      }).join('');
      box.innerHTML = `<div class="over-box bag">${bagTabs('bag')}${rows}
        <button class="btn ghost" data-bag="close">Fermer</button></div>`;
    }
    box.classList.remove('hidden');
  }
  const closeBag = () => $('#bag').classList.add('hidden');
  const bagTabs = cur => `<div class="bag-top"><div class="wallet">💰 <b class="coins">${fmt(Wallet.coins)}</b> pépites</div>
    <div class="tabs">${[['bag', '🎒 Mon sac'], ['shop', '🛍️ Boutique'], ['tip', '💸 Donner']].map(([k, l]) => `<button class="${k === cur ? 'sel' : ''}" data-bag="tab" data-v="${k}">${l}</button>`).join('')}</div></div>`;
  /* boutique en pleine partie : mêmes bonus, même prix, sans quitter la table */
  function openShopTab() {
    const rows = Wallet.BONUS.map(b => `<div class="bag-row"><span class="ico">${b.ico}</span><div><b>${b.name}</b> <small class="own">× ${Wallet.inv(b.id)} en stock</small><small>${b.desc}</small></div>
      <button class="btn gold sm" data-bag="buy" data-item="${b.id}" ${Wallet.coins < b.price ? 'disabled' : ''}>💰 ${b.price}</button></div>`).join('');
    $('#bag').innerHTML = `<div class="over-box bag">${bagTabs('shop')}${rows}<button class="btn ghost" data-bag="close">Fermer</button></div>`;
    $('#bag').classList.remove('hidden');
  }
  /* don de pépites aux joueurs humains présents à la table */
  let tipTo = null, tipAmt = 100, lastTip = 0;
  function openTipTab() {
    const humans = (App.room ? App.room.players : []).filter(p => !p.isAI && p.id !== App.me.id && p.connected !== false);
    if (!humans.some(p => p.id === tipTo)) tipTo = humans[0] ? humans[0].id : null;
    $('#bag').innerHTML = `<div class="over-box bag">${bagTabs('tip')}
      ${humans.length ? `<p class="small">Tes pépites perso (boutique, garde-robe, casino) passent directement dans la réserve de l'autre.</p>
        <div class="targets">${humans.map(p => `<button class="${p.id === tipTo ? 'sel' : ''}" data-bag="tipto" data-to="${p.id}">${Avatars.html(p.avatar, 'happy')}<span>${esc(p.name)}</span></button>`).join('')}</div>
        <div class="tip-amts">${[50, 100, 500, 1000, 5000].map(v => `<button class="btn sm ${v === tipAmt ? 'gold' : ''}" data-bag="tipamt" data-v="${v}">${fmt(v)}</button>`).join('')}
          <input id="tipCustom" type="number" min="1" placeholder="Autre" value="${[50, 100, 500, 1000, 5000].includes(tipAmt) ? '' : tipAmt}"></div>
        <button class="btn gold" data-bag="tipsend" ${Wallet.coins < 1 ? 'disabled' : ''}>💸 Donner ${fmt(tipAmt)} pépites</button>`
      : '<p>Aucun autre joueur humain à la table (les IA n\'ont pas de poches).</p>'}
      <button class="btn ghost" data-bag="close">Fermer</button></div>`;
    $('#bag').classList.remove('hidden');
  }
  function sendTip() {
    const c = $('#tipCustom'); if (c && +c.value > 0) tipAmt = Math.floor(+c.value);
    if (!tipTo) return;
    if (Date.now() - lastTip < 3000) return FX.toast('⏳ Doucement, un don toutes les 3 secondes.');
    if (!Wallet.spend(tipAmt)) return FX.toast('💸 Tu n\'as pas assez de pépites.');
    lastTip = Date.now();
    App.send({ t: 'tip', to: tipTo, amount: tipAmt });
    FX.play('chip'); openTipTab();
  }
  function onTip(ev) {
    if (ev.to === App.me.id) { Wallet.add(ev.amount); FX.play('slotwin'); FX.confetti(60); }
    FX.toast(ev.to === App.me.id ? `💸 ${ev.fromName} t'offre ${fmt(ev.amount)} pépites !` : `💸 ${ev.fromName} offre ${fmt(ev.amount)} pépites à ${ev.toName}`);
  }
  let lastGive = 0;
  function useItem(id) {
    const g = App.game;
    if (Wallet.DRINKS[id]) return openBag(id);
    const pw = Wallet.BONUS.find(b => b.id === id && b.power);
    if (pw) return pw.target === g.type ? openBag(id) : power(id);
    if (id === 'eau') {
      if (!App.drunk) { FX.toast('💧 Tu es déjà sobre comme un chameau.'); return; }
      Wallet.useItem('eau'); sober(); FX.play('gulp'); FX.toast('💧 Glou glou… les idées reviennent !'); closeBag(); return;
    }
    if (id === 'associe') {
      Wallet.useItem('associe');
      App.assoc = { left: 10, hand: g.type === 'poker' ? g.hand : g.round, type: g.type };
      saveAssoc(); FX.toast('🕵️ L\'Associé s\'installe derrière toi. « Je compte, tu gagnes. »'); closeBag(); afterRender(g);
    }
  }
  /* ---------- Coups tordus ---------- */
  function power(item, to) {
    if (!Wallet.useItem(item)) return;
    App.send({ t: 'power', item, to }); closeBag();
  }
  function onPowerFail(ev) {
    Wallet.addItem(ev.item);   // refusé par l'arbitre : bonus rendu
    FX.toast('🚫 ' + ev.text + ' (bonus rendu)');
  }
  // cartes vues en secret : gardées à l'écran jusqu'à la main suivante
  App.secrets = [];
  function onSecret(ev) {
    App.secrets = App.secrets.filter(s => s.key === ev.key).concat(ev);
    FX.play('turn');
    const b = Wallet.BONUS.find(x => x.id === ev.item);
    const box = $('#bag');
    box.innerHTML = `<div class="over-box bag secret-box"><h2>${b.ico} ${esc(ev.label)}</h2>
      <div class="secret-cards">${ev.cards.map(c => cardHTML(c, 'sec' + Math.random(), '')).join('')}</div>
      <p class="small">Chut… toi seul le vois.</p><button class="btn gold" data-bag="close">Compris 🤫</button></div>`;
    box.classList.remove('hidden');
    if (App.game) renderSecrets(App.game);
  }
  function renderSecrets(g) {
    const key = g.type + (g.type === 'poker' ? g.hand : g.round);
    App.secrets = App.secrets.filter(s => s.key === key);
    const el = $('#secret');
    if (!App.secrets.length || g.phase === 'over') { el.classList.add('hidden'); return; }
    const card = c => `<b class="${Cards.isRed(c) ? 'red' : ''}">${Cards.RANKS[Cards.rank(c)]}${Cards.SUITS[Cards.suit(c)]}</b>`;
    el.innerHTML = '🤫 ' + App.secrets.map(s => `<span>${Wallet.BONUS.find(x => x.id === s.item).ico} ${esc(s.label)} : ${s.cards.map(card).join(' ')}</span>`).join(' · ');
    el.classList.remove('hidden');
  }
  function give(item, to) {
    if (Date.now() - lastGive < 6000) { FX.toast('🍸 Le barman est débordé, patiente quelques secondes.'); return; }
    if (!Wallet.useItem(item)) return;
    lastGive = Date.now();
    App.send({ t: 'gift', item, to }); closeBag();
  }

  /* ---------- Boissons ---------- */
  App.drunkSeats = {};
  function onDrink(ev) {
    const d = Wallet.DRINKS[ev.item]; if (!d) return;
    App.drunkSeats[ev.to] = Date.now() + d.drink.sec * 1000;
    const self = ev.from === ev.to;
    FX.toast(self ? `${d.ico} ${ev.fromName} s'offre ${d.name.toLowerCase()}. Santé !` : `${d.ico} ${ev.fromName} offre ${d.name.toLowerCase()} à ${ev.toName} !`);
    showEmote(ev.to, d.ico + ' Santé !', 'shout k-drink');
    if (ev.to === App.me.id) getDrunk(d.drink.lvl, d.drink.sec);
    if (App.game) renderGame();
  }
  function getDrunk(lvl, sec) {
    const cur = App.drunk;
    const now = Date.now();
    const level = Math.min(4, cur ? Math.max(cur.lvl + 1, lvl) : lvl);
    const until = (cur && cur.until > now ? cur.until : now) + sec * 1000;
    App.drunk = { lvl: level, until };
    FX.play('gulp'); FX.setDrunk(level);
    document.body.classList.remove('drunk-1', 'drunk-2', 'drunk-3', 'drunk-4');
    document.body.classList.add('drunk-' + level);
    drunkTick();
  }
  function sober() {
    App.drunk = null; FX.setDrunk(0);
    document.body.classList.remove('drunk-1', 'drunk-2', 'drunk-3', 'drunk-4');
    $('#drunkFx').innerHTML = '';
    delete App.drunkSeats[App.me.id];
  }
  let dTimer = null;
  function drunkTick() {
    clearTimeout(dTimer);
    if (!App.drunk) return;
    const left = Math.ceil((App.drunk.until - Date.now()) / 1000);
    if (left <= 0) { sober(); FX.toast('😮‍💨 Tu dessoûles enfin.'); return; }
    $('#drunkFx').innerHTML = `<div class="drunk-chip">🥴 Pompette niveau ${App.drunk.lvl} · ${left} s</div>`;
    dTimer = setTimeout(drunkTick, 1000);
  }
  const seatTag = id => (App.drunkSeats[id] || 0) > Date.now() ? '<div class="drunk-tag" title="A un coup dans le nez">🥴</div>' : '';

  /* ---------- L'Associé ---------- */
  App.assoc = (() => { try { return JSON.parse(sessionStorage.getItem('tv-assoc')); } catch (e) { return null; } })();
  const saveAssoc = () => sessionStorage.setItem('tv-assoc', JSON.stringify(App.assoc));
  const cnt = { shoe: null, seen: new Set(), run: 0 };
  let eqCache = { key: '', eq: 0 };
  const pct = x => Math.round(x * 100);

  function afterRender(g) {
    renderSecrets(g);
    if (g.type === 'blackjack') countCards(g);
    const el = $('#hint');
    const a = App.assoc;
    if (a && a.type !== g.type) { App.assoc = null; saveAssoc(); }
    if (!App.assoc || g.phase === 'over') { el.classList.add('hidden'); return; }
    const num = g.type === 'poker' ? g.hand : g.round;
    if (num !== a.hand) {
      a.hand = num; a.left--; saveAssoc();
      if (a.left <= 0) { App.assoc = null; saveAssoc(); el.classList.add('hidden'); FX.toast('🕵️ L\'Associé a fini son service. Il en a assez vu.'); return; }
    }
    const txt = g.type === 'poker' ? pokerHint(g) : g.type === 'blackjack' ? bjHint(g) : g.type === 'baccarat'
      ? 'Mise sur la <b>Banque</b> : c\'est le pari le moins cher (1,06 % pour la maison). L\'Égalité est un piège (14 %).'
      : 'Reste sur <b>Pass</b> ou <b>Don\'t Pass</b> (environ 1,4 % pour la maison). Le Field coûte 5,6 %.';
    el.innerHTML = `<span class="who">🕵️ L'Associé <small>${a.left} ${g.type === 'poker' ? 'main(s)' : 'manche(s)'}</small></span><span class="what">${txt}</span>`;
    el.classList.remove('hidden');
  }
  function pokerHint(g) {
    const me = g.seats.find(s => s.id === App.me.id);
    if (!me || me.out) return '« T\'es plus dans le coup, mon vieux. »';
    if (me.folded) return '« On s\'est couché, on observe et on apprend. »';
    if (!me.cards.length || me.cards[0] < 0) return '« J\'attends les cartes… »';
    const opp = g.seats.filter(s => s.id !== me.id && !s.out && !s.folded).length;
    if (!opp) return '« Plus personne en face, le pot est pour toi. »';
    const key = g.hand + '|' + g.board.length + '|' + opp;
    if (eqCache.key !== key) eqCache = { key, eq: Cards.equity(me.cards, g.board, opp, 700) };
    const eq = eqCache.eq;
    const pot = g.pot + g.seats.reduce((s, x) => s + x.bet, 0);
    const toCall = Math.min(g.currentBet - me.bet, me.chips);
    const need = toCall > 0 ? toCall / (pot + toCall) : 0;
    const strong = eq > Math.max(0.5, 1.7 / (opp + 1));
    let adv;
    if (strong) adv = toCall > 0 ? '💪 Relance, t\'es devant !' : '💪 Mise pour la valeur.';
    else if (toCall === 0) adv = eq > 1 / (opp + 1) ? '🙂 Petite mise ou parole, au choix.' : '🤐 Parole, c\'est gratuit.';
    else if (eq >= need * 1.1) adv = `✅ Suis : il te faut ${pct(need)} %, tu as ${pct(eq)} %.`;
    else adv = `🙈 Couche-toi : il te faudrait ${pct(need)} % pour suivre.`;
    return `« ${pct(eq)} % de chances de gagner contre ${opp} adversaire${opp > 1 ? 's' : ''}. » <b>${adv}</b>`;
  }
  function countCards(g) {
    if (cnt.shoe !== g.shoeId) { cnt.shoe = g.shoeId; cnt.seen.clear(); cnt.run = 0; }
    const add = (k, c) => { if (c >= 0 && !cnt.seen.has(k)) { cnt.seen.add(k); cnt.run += Cards.hiLo(c); } };
    g.seats.forEach(s => s.cards.forEach((c, i) => add(`${g.round}-${s.id}-${i}`, c)));
    g.dealer.forEach((c, i) => add(`${g.round}-d-${i}`, c));
  }
  function bjHint(g) {
    const decks = Math.max(0.5, (g.shoeLeft || 312) / 52);
    const tc = cnt.run / decks;
    const count = `Compte : ${cnt.run > 0 ? '+' : ''}${cnt.run} (vrai ${tc > 0 ? '+' : ''}${tc.toFixed(1)})`;
    const me = g.seats.find(s => s.id === App.me.id);
    if (!me || me.out) return `« ${count}. Dommage que tu sois ruiné… »`;
    if (g.phase === 'betting') {
      const adv = tc >= 2 ? '🔥 Sabot chaud, plein de figures à venir : mise gros !' : tc <= -1 ? '🧊 Sabot froid : mise le minimum.' : '😐 Sabot neutre : mise normale.';
      return `« ${count}. » <b>${adv}</b>`;
    }
    if (g.toAct === me.id && me.cards.length >= 2 && g.dealer.length) {
      const mv = AI.bjMove(3, me.cards, g.dealer[0], me.cards.length === 2 && me.chips >= me.bet);
      const lab = { hit: '🃏 Tire une carte', stand: '✋ Reste', double: '✖️2 Double !' }[mv];
      return `« ${count}. Ton ${Cards.bjTotal(me.cards).total} contre le ${Cards.RANKS[Cards.rank(g.dealer[0])]} de la banque… » <b>${lab}</b>`;
    }
    return `« ${count}. Je garde l'œil ouvert. »`;
  }

  /* ---------- Gains de fin de partie ---------- */
  function reward(ev) {
    const rk = ev.ranking || [];
    const i = rk.findIndex(p => p.id === App.me.id); if (i < 0) return;
    const n = rk.length;
    const broke = ev.game !== 'poker' && !(rk[i].chips > 0);
    // partie écourtée (moins de 5 mains de poker ou 3 manches de blackjack) : petite prime seulement, pas de farm
    const g = App.game || {};
    const short = ev.game === 'poker' ? (g.hand || 0) < 5 : (g.round || 0) < 3;
    let amt = 30;
    if (!broke) amt = i === 0 ? 150 + 50 * n : i === 1 ? 80 + 20 * n : i === 2 ? 50 + 10 * n : 30;
    if (short) amt = 10;
    Wallet.add(amt); Wallet.record(i === 0 && !broke && !short);
    App.lastReward = { amt, place: short ? 99 : i + 1 };
    setTimeout(injectReward, 50);
  }
  function rewardHTML() {
    const r = App.lastReward; if (!r) return '';
    return `<div class="reward">💰 +${fmt(r.amt)} pépites ${r.place === 99 ? '(partie trop courte pour la prime complète)' : r.place <= 3 ? `pour ta ${r.place === 1 ? '1re' : r.place + 'e'} place` : 'de participation'} · total ${fmt(Wallet.coins)}</div>`;
  }
  function injectReward() {
    const box = document.querySelector('#over .over-box');
    if (box && App.lastReward && !box.querySelector('.reward')) box.querySelector('h2').insertAdjacentHTML('afterend', rewardHTML());
  }

  /* ---------- Clics ---------- */
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-side]');
    if (s) { if (s.dataset.side === 'close') closeSide(); else { if (!App.room && $("#name").value.trim()) readName(); openSide(s.dataset.side); } return; }
    const b = e.target.closest('[data-shop]');
    if (b) {
      switch (b.dataset.shop) {
        case 'close': closeSide(); break;
        case 'tab': tab = b.dataset.v; renderShop(); break;
        case 'cat': wardCat = b.dataset.v; renderShop(); break;
        case 'buy': {
          const it = Wallet.BONUS.find(x => x.id === b.dataset.id);
          if (it && Wallet.spend(it.price)) { Wallet.addItem(it.id); FX.play('chip'); FX.toast(`${it.ico} ${it.name} ajouté à ton sac !`); renderShop(); }
          break;
        }
        case 'base': App.me.avatar = b.dataset.k; localStorage.setItem('tv-avatar', App.me.avatar); renderShop(); break;
        case 'wear': wear(b.dataset.id); break;
        case 'orig': {
          const look = cleanLook(App.me.avatar, Wallet.look);
          delete look[wardCat]; Wallet.setLook(look); renderShop(); break;
        }
      }
      return;
    }
    const g = e.target.closest('[data-bag]');
    if (g) {
      switch (g.dataset.bag) {
        case 'close': closeBag(); break;
        case 'back': openBag(); break;
        case 'tab': g.dataset.v === 'shop' ? openShopTab() : g.dataset.v === 'tip' ? openTipTab() : openBag(); break;
        case 'buy': {
          const it = Wallet.BONUS.find(x => x.id === g.dataset.item);
          if (it && Wallet.spend(it.price)) { Wallet.addItem(it.id); FX.play('chip'); FX.toast(`${it.ico} ${it.name} ajouté à ton sac !`); openShopTab(); }
          break;
        }
        case 'tipto': tipTo = g.dataset.to; openTipTab(); break;
        case 'tipamt': tipAmt = +g.dataset.v; openTipTab(); break;
        case 'tipsend': sendTip(); break;
        case 'use': useItem(g.dataset.item); break;
        case 'give': give(g.dataset.item, g.dataset.to); break;
        case 'power': power(g.dataset.item, g.dataset.to); break;
      }
      return;
    }
    if (e.target.id === 'bag') closeBag();
  });
  $('#btnBag').onclick = () => openBag();
  $('#btnShopIn').onclick = () => openShopTab();
  refreshCoins();

  return { onTip, onSecret, onPowerFail, myAvatar, openSide, closeSide, onDrink, afterRender, seatTag, reward, rewardHTML, cleanLook };
})();
