/* Panneau admin secret : 5 clics rapides sur le compteur de pépites (ou Ctrl+Maj+A), puis code admin.
   Seule l'empreinte SHA-256 du code est dans le source : lire le code source ne révèle pas le code. */
const Admin = (() => {
  const HASH = 'ec912c59143b5890e0509311c4a778041c45683b74ab2c11265a79fc0b054c04';
  const KEY = 'tv-admin';
  let unlocked = localStorage.getItem(KEY) === HASH;
  const log = [];

  async function sha256(t) {
    if (!(window.crypto && crypto.subtle)) return null;
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const allWardrobe = () => Object.values(Avatars.WARDROBE).flat().map(x => x.id);
  const num = s => { const n = Number(String(s || '').replace(/[\s_]/g, '').replace(/k$/i, '000')); return Number.isFinite(n) ? n : NaN; };

  /* ---------- Commandes ---------- */
  const HELP = [
    ['pepites 5000', 'ajoute des pépites (négatif pour en retirer, « 10k » accepté)'],
    ['solde 2500', 'fixe le solde exact'],
    ['bonus associe 5', 'ajoute des bonus (associe, biere, mojito, whisky, tequila, eau, ou « tout »)'],
    ['garde-robe', 'débloque tous les objets de la garde-robe'],
    ['reset', 'remet le portefeuille à zéro (500 pépites, rien d\'acheté)'],
    ['verrouiller', 'referme l\'accès admin sur cet appareil'],
  ];
  function run(line) {
    const [cmd, a, b] = line.trim().replace(/^\//, '').split(/\s+/);
    const c = (cmd || '').toLowerCase();
    if (!c) return '';
    if (c === 'aide' || c === 'help' || c === '?') return HELP.map(([k, d]) => `${k} → ${d}`).join('\n');
    if (c === 'pepites' || c === 'pépites' || c === 'give' || /^[+-]?\d/.test(c)) {
      const n = num(/^[+-]?\d/.test(c) ? c : a);
      if (isNaN(n)) return '❌ Montant invalide. Exemple : pepites 5000';
      Wallet.set(Wallet.coins + n);
      return `✅ ${n >= 0 ? '+' : ''}${fmt(n)} pépites → solde ${fmt(Wallet.coins)}`;
    }
    if (c === 'solde' || c === 'set') {
      const n = num(a); if (isNaN(n)) return '❌ Montant invalide. Exemple : solde 2500';
      Wallet.set(n); return `✅ Solde fixé à ${fmt(Wallet.coins)}`;
    }
    if (c === 'bonus') {
      const n = Math.max(1, Math.min(999, num(b) || 1));
      const ids = (a || '').toLowerCase() === 'tout' ? Wallet.BONUS.map(x => x.id) : [(a || '').toLowerCase()];
      if (!ids.every(id => Wallet.BONUS.some(x => x.id === id))) return '❌ Bonus inconnu : ' + Wallet.BONUS.map(x => x.id).join(', ') + ', tout';
      ids.forEach(id => Wallet.addItem(id, n));
      return `✅ +${n} ${ids.join(', ')}`;
    }
    if (c === 'garde-robe' || c === 'garderobe' || c === 'unlock') { Wallet.ownAll(allWardrobe()); return '✅ Toute la garde-robe est débloquée'; }
    if (c === 'reset') { if (!confirm('Remettre le portefeuille à zéro ?')) return 'Annulé.'; Wallet.reset(); return '✅ Portefeuille remis à zéro'; }
    if (c === 'verrouiller' || c === 'lock') { unlocked = false; localStorage.removeItem(KEY); setTimeout(close, 600); return '🔒 Accès admin refermé'; }
    return '❓ Commande inconnue. Tape « aide ».';
  }

  /* ---------- Interface ---------- */
  function open() {
    const box = $('#over');
    if (!unlocked) {
      box.innerHTML = `<div class="over-box admin"><h2>🔐 Accès admin</h2>
        <input id="admCode" type="password" placeholder="Code admin" autocomplete="off">
        <p class="err" id="admErr"></p>
        <div class="adm-row"><button class="btn ghost" data-adm="close">Annuler</button><button class="btn gold" data-adm="login">Entrer</button></div></div>`;
      box.classList.remove('hidden'); $('#admCode').focus(); return;
    }
    box.innerHTML = `<div class="over-box admin"><h2>🛠️ Console admin</h2>
      <div class="wallet">💰 <b class="coins">${fmt(Wallet.coins)}</b> pépites</div>
      <div class="adm-quick">
        <button class="btn sm" data-adm="cmd" data-c="pepites 1000">+1 000</button>
        <button class="btn sm" data-adm="cmd" data-c="pepites 10000">+10 000</button>
        <button class="btn sm" data-adm="cmd" data-c="pepites 100000">+100 000</button>
        <button class="btn sm" data-adm="cmd" data-c="bonus tout 5">5 de chaque bonus</button>
        <button class="btn sm" data-adm="cmd" data-c="garde-robe">Tout débloquer</button>
      </div>
      <pre id="admLog">${esc(log.slice(-8).join('\n')) || 'Tape « aide » pour la liste des commandes.'}</pre>
      <div class="adm-row"><input id="admCmd" placeholder="ex. pepites 5000" autocomplete="off"><button class="btn gold" data-adm="run">OK</button></div>
      <button class="btn ghost" data-adm="close">Fermer</button></div>`;
    box.classList.remove('hidden'); $('#admCmd').focus();
  }
  function close() { $('#over').classList.add('hidden'); $('#over').innerHTML = ''; }
  function exec(line) {
    const r = run(line); if (!r) return;
    log.push('> ' + line, r);
    if ($('#admLog')) { $('#admLog').textContent = log.slice(-8).join('\n'); $('#admLog').scrollTop = 1e9; }
    if ($('#admCmd')) $('#admCmd').value = '';
    if (unlocked === false) return;
    if (App.sideScreen === 'shop') Shop.openSide(document.querySelector('#shopInner .tabs .sel')?.dataset.v === 'wardrobe' ? 'wardrobe' : 'shop');
  }
  async function login() {
    const h = await sha256($('#admCode').value.trim());
    if (h === null) { $('#admErr').textContent = 'Navigateur trop ancien (ou page ouverte en fichier local).'; return; }
    if (h !== HASH) { $('#admErr').textContent = 'Code incorrect.'; $('#admCode').select(); return; }
    unlocked = true; localStorage.setItem(KEY, HASH); open();
  }

  // 5 clics rapides sur un compteur de pépites
  let taps = [];
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-adm]');
    if (b) {
      if (b.dataset.adm === 'close') close();
      else if (b.dataset.adm === 'login') login();
      else if (b.dataset.adm === 'run') exec($('#admCmd').value);
      else if (b.dataset.adm === 'cmd') exec(b.dataset.c);
      return;
    }
    if (e.target.closest('.wallet-chip, .wallet, .lobby-side .coins')) {
      const now = Date.now(); taps = taps.filter(t => now - t < 2000); taps.push(now);
      if (taps.length >= 5) { taps = []; open(); }
    }
  });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); open(); }
    if (e.key === 'Enter' && e.target.id === 'admCmd') exec(e.target.value);
    if (e.key === 'Enter' && e.target.id === 'admCode') login();
    if (e.key === 'Escape' && document.querySelector('#over .admin')) close();
  });
  return { open, run };
})();
