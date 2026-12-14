/* Effets : sons synthétisés, toasts, confettis, animations d'élimination */
const FX = (() => {
  let ctx = null;
  let muted = localStorage.getItem('tv-muted') === '1';
  const ensure = () => {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  document.addEventListener('pointerdown', ensure, { once: true });

  function tone(f, dur, { type = 'sine', vol = 0.15, at = 0, to = null, vib = 0 } = {}) {
    const c = ensure(); if (!c || muted) return;
    const t0 = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    if (vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = 6; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = o;
    if (type === 'sawtooth') { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 900; o.connect(f2); node = f2; }
    node.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol = 0.12, at = 0, freq = 3000, toFreq = null, fadeIn = false) {
    const c = ensure(); if (!c || muted) return;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (fadeIn ? Math.sin(Math.PI * i / d.length) : 1 - i / d.length);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    const t0 = c.currentTime + at;
    s.buffer = b; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t0); g.gain.value = vol;
    if (toFreq) f.frequency.exponentialRampToValueAtTime(toFreq, t0 + dur);
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(t0);
  }
  const SOUNDS = {
    chip: () => { tone(2600, 0.05, { type: 'triangle', vol: 0.12 }); tone(3300, 0.05, { type: 'triangle', vol: 0.1, at: 0.045 }); },
    deal: () => { noise(0.07, 0.25, 0, 2500); noise(0.07, 0.2, 0.09, 2800); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'square', vol: 0.06, at: i * 0.09 })),
    allin: () => { tone(110, 0.5, { type: 'sawtooth', vol: 0.2, to: 440 }); noise(0.4, 0.15, 0, 600); },
    bust: () => tone(400, 0.45, { type: 'square', vol: 0.07, to: 90 }),
    turn: () => { tone(880, 0.15, { vol: 0.12 }); tone(1320, 0.25, { vol: 0.1, at: 0.12 }); },
    trombone: () => {
      [[392, 0.35], [370, 0.35], [349, 0.35], [330, 1.3]].reduce((t, [f, d], i) => {
        tone(f / 2, d, { type: 'sawtooth', vol: 0.22, at: t, vib: i === 3 ? 6 : 0, to: i === 3 ? f / 2 * 0.97 : null });
        return t + d + 0.05;
      }, 0);
    },
    vote: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.1, at: i * 0.08 })),
    // éliminations
    strike: () => {
      noise(1.1, 0.12, 0, 180, 400, true);                       // la boule roule
      noise(0.5, 0.45, 1.15, 2200); noise(0.35, 0.3, 1.25, 3500); // quilles qui volent
      [0, 0.08, 0.17, 0.3].forEach(t => tone(900 + Math.random() * 900, 0.08, { type: 'triangle', vol: 0.12, at: 1.2 + t }));
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.15, { type: 'square', vol: 0.05, at: 1.7 + i * 0.07 }));
    },
    anvil: () => {
      tone(2200, 1.1, { vol: 0.1, to: 380 });                    // sifflement de chute
      tone(70, 0.5, { type: 'square', vol: 0.3, at: 1.15, to: 40 }); noise(0.4, 0.5, 1.15, 300);
      [0, 0.25, 0.5].forEach(t => tone(1800, 0.12, { type: 'triangle', vol: 0.06, at: 1.6 + t, to: 2400 })); // petites étoiles
    },
    vulture: () => {
      [0.6, 0.85, 1.9, 2.2].forEach(t => tone(700, 0.18, { type: 'sawtooth', vol: 0.18, at: t, to: 380, vib: 30 }));
      noise(1.2, 0.1, 1.9, 800, 300, true);                       // battements d'ailes
    },
    flush: () => {
      tone(500, 0.12, { type: 'square', vol: 0.06 });             // la manette
      noise(2.6, 0.35, 0.2, 1800, 160, true);
      tone(300, 0.6, { vol: 0.15, at: 2.6, to: 1200 });           // "bloup"
    },
    rocket: () => {
      [0, 0.3, 0.6].forEach((t, i) => tone(660, 0.12, { type: 'square', vol: 0.06, at: t + 0.2 }));
      tone(880, 0.25, { type: 'square', vol: 0.07, at: 1.1 });
      noise(1.8, 0.4, 1.3, 400, 2500, true); tone(80, 1.6, { type: 'sawtooth', vol: 0.18, at: 1.3, to: 600 });
      tone(2093, 0.6, { vol: 0.1, at: 3.1 }); tone(2637, 0.6, { vol: 0.08, at: 3.2 }); // ding !
    },
    rain: () => {
      noise(4, 0.06, 0, 5000, 4000, true);
      [[440, 0.5], [415, 0.5], [392, 0.5], [349, 1.4]].reduce((t, [f, d]) => { tone(f, d + 0.3, { type: 'triangle', vol: 0.12, at: t }); return t + d; }, 0.5);
    },
    gameover: () => {
      [784, 740, 698, 659, 622, 587, 554, 523].forEach((f, i) => tone(f, 0.11, { type: 'square', vol: 0.06, at: i * 0.1 }));
      tone(500, 0.7, { type: 'square', vol: 0.07, at: 1.3, to: 60 });   // chute dans la trappe
      [262, 196, 131].forEach((f, i) => tone(f, 0.35, { type: 'square', vol: 0.07, at: 2.3 + i * 0.35 }));
    },
  };
  const play = n => { try { SOUNDS[n] && SOUNDS[n](); } catch (e) { /* audio non dispo */ } };
  const toggleMute = () => { muted = !muted; localStorage.setItem('tv-muted', muted ? '1' : '0'); return muted; };

  function toast(text) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3700);
  }
  function confetti(n = 120) {
    const colors = ['#ffd23f', '#ff4f7b', '#3bceac', '#4d8bff', '#ff8c42', '#b072ff'];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw';
      c.style.background = colors[i % colors.length];
      c.style.animationDuration = 2 + Math.random() * 2.5 + 's';
      c.style.animationDelay = Math.random() * 0.8 + 's';
      c.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 5500);
    }
  }

  /* --- Éliminations : 8 scènes, la même pour tout le monde (choisie par l'hôte) --- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const GENERIC = ['Les jetons sont partis sans laisser d\'adresse.', 'Son banquier vient de faire un malaise.', 'All-in ? All-OUT !',
    'Fauché comme les blés.', 'Prochaine étape : jouer aux allumettes.', 'Même son ombre lui réclame des sous.'];
  const SCENES = {
    barrel: {
      title: 'BANQUEROUTE !', sound: 'trombone',
      jokes: ['Il a misé la maison… et le chien.', 'Le tonneau, c\'est très tendance cette saison.', 'Plan B : vendre ses chaussettes.', 'On organise une quête à la sortie.'],
      stage: p => `
        ${rep(10, i => `<span class="bk-bill" style="left:${8 + i * 9}%;animation-delay:${0.9 + Math.random() * 1.2}s">💸</span>`)}
        <div class="bk-hero">${Avatars.html(p.avatar, 'sad', 'bk-av')}
          <div class="bk-barrel"><i class="hoop h1"></i><i class="hoop h2"></i><i class="strap l"></i><i class="strap r"></i></div></div>
        <div class="bk-wallet">👛<span class="bk-fly">🪰</span></div>
        <div class="bk-chip"></div><div class="bk-tumble"></div>`,
    },
    strike: {
      title: 'STRIKE !', sound: 'strike',
      jokes: ['10 quilles, 0 jeton.', 'Renversé comme une quille.', 'La gouttière l\'attendait.', 'Même au bowling, il aurait perdu.'],
      stage: p => {
        const pins = [[-95, 30], [95, 30], [-60, 0], [60, 0], [-125, 60], [125, 60], [-30, -25], [30, -25], [0, -45]];
        return `<div class="st-lane"></div>
          ${pins.map(([x, y], i) => `<i class="st-pin" style="--x:${x}px;--y:${y}px;--tx:${(x >= 0 ? 1 : -1) * (180 + Math.random() * 260)}px;--ty:${-200 - Math.random() * 260}px;--r:${(x >= 0 ? 1 : -1) * (300 + Math.random() * 500)}deg;--z:${10 - i}"></i>`).join('')}
          <div class="st-hero">${Avatars.html(p.avatar, 'sad', 'bk-av')}</div>
          <div class="st-ball"></div>
          <div class="st-bolt l">⚡</div><div class="st-bolt r">⚡</div>`;
      },
    },
    anvil: {
      title: 'ÉCRASÉ !', sound: 'anvil',
      jokes: ['100 tonnes de dettes, livrées à domicile.', 'Aplati comme une crêpe de la Chandeleur.', 'Il voit des étoiles… mais plus de jetons.', 'Format galette, prix réduit.'],
      stage: p => `
        <div class="an-hero">${Avatars.html(p.avatar, 'sad', 'bk-av')}</div>
        <div class="an-anvil"><span>DETTES<br><small>100 T</small></span></div>
        <div class="an-dust">${rep(6, i => `<i style="--dx:${(i - 2.5) * 45}px"></i>`)}</div>
        <div class="an-stars">${rep(4, i => `<span style="--a:${i * 90}deg">${i % 2 ? '⭐' : '💫'}</span>`)}</div>`,
    },
    vulture: {
      title: 'PLUMÉ !', sound: 'vulture',
      jokes: ['Le vautour du casino passe toujours à la caisse.', 'Plumé jusqu\'à la dernière plume.', 'Livraison express vers le nid des perdants.', 'Les rapaces adorent les tapis.'],
      stage: p => `
        <div class="vu-hero">${Avatars.html(p.avatar, 'sad', 'bk-av')}</div>
        <div class="vu-bird">🦅</div>
        ${rep(7, i => `<span class="vu-feather" style="left:${30 + Math.random() * 40}%;animation-delay:${2.1 + i * 0.18}s">🪶</span>`)}`,
    },
    drain: {
      title: 'TOUT À L\'ÉGOUT !', sound: 'flush',
      jokes: ['Ses jetons ont pris la chasse d\'eau.', 'Direction les égouts de Las Vegas.', 'Tiré la chasse sur sa fortune.', 'Glouglou, plus de sous.'],
      stage: p => `
        <div class="dr-swirl"></div>
        ${rep(8, i => `<i class="dr-chip" style="--a:${i * 45}deg;animation-delay:${0.3 + i * 0.12}s"></i>`)}
        <div class="dr-hero">${Avatars.html(p.avatar, 'sad', 'bk-av')}</div>`,
    },
    rocket: {
      title: 'SIÈGE ÉJECTABLE !', sound: 'rocket',
      jokes: ['Envoyé en orbite par la banque.', 'Houston, on a un problème de jetons.', 'Prochain arrêt : la Lune (sans un rond).', 'Il a vraiment tout fait décoller… sauf son tapis.'],
      stage: p => `
        <div class="ro-count"><span>3</span><span>2</span><span>1</span></div>
        <div class="ro-hero">${Avatars.html(p.avatar, 'sad', 'bk-av')}<div class="ro-chair"><i class="flame"></i></div></div>
        <div class="ro-smoke">${rep(7, i => `<i style="--dx:${(i - 3) * 50}px;animation-delay:${1.3 + Math.random() * 0.3}s"></i>`)}</div>
        <div class="ro-star">✨</div>`,
    },
    rain: {
      title: 'SEUL AU MONDE…', sound: 'rain',
      jokes: ['Même le nuage a pitié de lui.', 'Une pièce, une seule, svp.', 'Il pleut sur son compte en banque.', 'Le froid, la pluie… et zéro jeton.'],
      stage: p => `
        <div class="ra-cloud">☁️${rep(16, i => `<i style="left:${10 + i * 5}%;animation-delay:${Math.random()}s"></i>`)}</div>
        <div class="ra-hero">${Avatars.html(p.avatar, 'sad', 'bk-av')}</div>
        <div class="ra-sign">Un jeton<br>svp 🥺</div>
        <div class="ra-can">🥫</div>`,
    },
    gameover: {
      title: 'GAME OVER', sound: 'gameover',
      jokes: ['Insérez une pièce pour continuer… ah, plus de pièce.', 'Niveau atteint : la cave.', 'Vies restantes : 0. Jetons : 0.', 'Le boss final, c\'était la banque.'],
      stage: p => `
        <div class="go-hero">${Avatars.html(p.avatar, 'sad', 'bk-av')}</div>
        <div class="go-floor"><i class="door l"></i><i class="door r"></i></div>
        <div class="go-hud"><span>SCORE 000000</span><span>VIES 0</span></div>
        <div class="go-coin">INSERT COIN ▶</div>`,
    },
  };
  const SCENE_KEYS = Object.keys(SCENES);

  const queue = []; let busy = false;
  function bankrupt(p) { queue.push(p); if (!busy) nextBk(); }
  function nextBk() {
    const p = queue.shift();
    if (!p) { busy = false; return; }
    busy = true;
    const key = SCENES[p.scene] ? p.scene : SCENE_KEYS[Math.floor(Math.random() * SCENE_KEYS.length)];
    const sc = SCENES[key];
    const title = sc.title.split('').map((ch, i) => `<span style="animation-delay:${0.05 * i}s">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
    const jokes = sc.jokes.concat(GENERIC.slice(0, 2));
    const el = document.createElement('div');
    el.className = 'bk-overlay bk-' + key;
    el.innerHTML = `
      <div class="bk-rays"></div>
      <div class="bk-title">${title}</div>
      <div class="bk-stage">${sc.stage(p)}</div>
      <div class="bk-name">${esc(p.name)}</div>
      <div class="bk-joke">${esc(jokes[Math.floor(Math.random() * jokes.length)])}</div>`;
    document.body.appendChild(el);
    play(sc.sound);
    setTimeout(() => el.classList.add('out'), 4600);
    setTimeout(() => { el.remove(); nextBk(); }, 5100);
  }

  return { play, toggleMute, isMuted: () => muted, toast, confetti, bankrupt, SCENES: SCENE_KEYS };
})();
