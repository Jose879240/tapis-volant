/* Effets : sons synthétisés, toasts, confettis, animations d'élimination */
const FX = (() => {
  let ctx = null;
  let muted = localStorage.getItem('tv-muted') === '1';
  /* Sortie générale : un filtre qu'on ferme quand le joueur a trop bu (son étouffé) */
  let master = null, drunkLvl = 0, hicTimer = null;
  const out = () => {
    if (!master) {
      master = ctx.createBiquadFilter(); master.type = 'lowpass'; master.frequency.value = 20000; master.Q.value = 0.7;
      master.connect(ctx.destination);
    }
    return master;
  };
  function setDrunk(lvl) {
    drunkLvl = lvl;
    const c = ensure();
    if (c) out().frequency.setTargetAtTime([20000, 1500, 950, 650, 420][lvl] || 20000, c.currentTime, 0.4);
    clearInterval(hicTimer);
    if (lvl >= 3) hicTimer = setInterval(() => play('hic'), lvl === 4 ? 5000 : 9000);
  }
  const ensure = () => {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  document.addEventListener('pointerdown', e => { ensure(); if (!e.target.closest('.musicbtn')) musicStart(); }, { once: true });

  /* --- Musique d'ambiance : jazz lounge généré en direct (aucun fichier, aucun droit d'auteur) --- */
  let musicOn = localStorage.getItem('tv-music') !== '0';
  let mBus = null, mTimer = null, mNext = 0, mBeat = 0, mNoiseBuf = null, mDuck = null;
  const MUSIC_VOL = 0.55, BPM = 92, BEAT = 60 / BPM, SWING = 0.66;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  // grille de 8 mesures : Dm9 – G13 – Cmaj9 – A7 – Fmaj7 – Em7 – Dm9 – G7
  const PROG = [[38, [53, 57, 60, 64]], [43, [53, 59, 64]], [36, [52, 55, 59, 62]], [45, [55, 61, 65]],
    [41, [52, 57, 60, 64]], [40, [50, 55, 59, 62]], [38, [53, 57, 60, 64]], [43, [53, 59, 62, 65]]];
  function mNote(f, t, dur, { type = 'sine', vol = 0.1, attack = 0.01, bell = 0, cutoff = 0 } = {}) {
    const c = ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = o;
    if (cutoff) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff; o.connect(fl); n = fl; }
    n.connect(g); g.connect(mBus); o.start(t); o.stop(t + dur + 0.05);
    if (bell) { // harmonique douce façon piano électrique
      const o2 = c.createOscillator(), g2 = c.createGain();
      o2.frequency.value = f * 2.002;
      g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(vol * bell, t + attack); g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.35);
      o2.connect(g2); g2.connect(mBus); o2.start(t); o2.stop(t + dur);
    }
  }
  function mNoise(t, dur, vol, freq) {
    const c = ctx;
    if (!mNoiseBuf) {
      mNoiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = mNoiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = mNoiseBuf; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(mBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function scheduleBeat(beat, t) {
    const bar = Math.floor(beat / 4) % PROG.length, b = beat % 4, r = Math.random;
    const [root, voic] = PROG[bar], next = PROG[(bar + 1) % PROG.length][0];
    const off = t + BEAT * SWING;                                    // contretemps swingué
    // piano : accord posé sur le 1, relances syncopées au hasard
    if (b === 0) voic.forEach((m, i) => mNote(mtof(m), t + i * 0.015, BEAT * 3.4, { vol: 0.04, bell: 0.35 }));
    if (b === 1 && r() < 0.45) voic.forEach(m => mNote(mtof(m), off, BEAT * 1.1, { vol: 0.028, bell: 0.3 }));
    if (b === 3 && r() < 0.3) voic.forEach(m => mNote(mtof(m), off, BEAT * 0.8, { vol: 0.025, bell: 0.3 }));
    // contrebasse : ligne qui marche vers l'accord suivant
    const walk = [root, root + (r() < 0.5 ? 3 : 4), root + 7, next + (r() < 0.5 ? -1 : 1)];
    mNote(mtof(walk[b]), t, BEAT * 0.95, { type: 'triangle', vol: 0.13, attack: 0.006, cutoff: 650 });
    // batterie aux balais : ride swing, charleston sur 2 et 4, grosse caisse feutrée
    mNoise(t, 0.14, 0.022, 7000);
    if (r() < 0.75) mNoise(off, 0.09, 0.015, 7500);
    if (b === 1 || b === 3) mNoise(t, 0.06, 0.035, 9500);
    if (b === 0 || (b === 2 && r() < 0.5)) mNote(58, t, 0.22, { vol: 0.12, attack: 0.004 });
    // vibraphone : petites notes éparses tirées de l'accord
    if (r() < 0.32) {
      const m = voic[Math.floor(r() * voic.length)] + 12;
      mNote(mtof(m), r() < 0.5 ? t : off, BEAT * 1.6, { vol: 0.03, bell: 0.15, attack: 0.004 });
    }
  }
  function musicStart() {
    const c = ensure();
    if (!c || !musicOn || mTimer || document.hidden) return;
    if (!mBus) {
      mBus = c.createGain(); mBus.gain.value = 0.0001;
      const comp = c.createDynamicsCompressor(); mBus.connect(comp); comp.connect(out());
    }
    mBus.gain.cancelScheduledValues(c.currentTime);
    mBus.gain.setTargetAtTime(MUSIC_VOL, c.currentTime, 0.8);
    mNext = c.currentTime + 0.1;
    mTimer = setInterval(() => {
      while (mNext < c.currentTime + 0.25) { scheduleBeat(mBeat++, mNext); mNext += BEAT; }
    }, 60);
  }
  function musicStop() {
    if (!mTimer) return;
    clearInterval(mTimer); mTimer = null;
    if (mBus) { mBus.gain.cancelScheduledValues(ctx.currentTime); mBus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25); }
  }
  function duck(sec) { // la musique s'efface pendant une animation, puis revient
    if (!mBus || !mTimer) return;
    mBus.gain.cancelScheduledValues(ctx.currentTime);
    mBus.gain.setTargetAtTime(MUSIC_VOL * 0.15, ctx.currentTime, 0.15);
    clearTimeout(mDuck);
    mDuck = setTimeout(() => { if (mTimer) mBus.gain.setTargetAtTime(MUSIC_VOL, ctx.currentTime, 0.6); }, sec * 1000);
  }
  const toggleMusic = () => {
    if (musicOn && !mTimer) { musicStart(); return true; } // 1er clic : la lancer plutôt que la couper
    musicOn = !musicOn; localStorage.setItem('tv-music', musicOn ? '1' : '0');
    if (musicOn) musicStart(); else musicStop();
    return musicOn;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) musicStop(); else musicStart(); });

  /* --- Commentateur : synthèse vocale intégrée au navigateur (gratuite) --- */
  let voiceOn = localStorage.getItem('tv-voice') !== '0';
  let curPrio = 0, frVoice = null;
  const hasSpeech = 'speechSynthesis' in window;
  const pickVoice = () => {
    if (!hasSpeech) return null;
    const vs = speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang));
    return vs.find(v => /fr-FR/i.test(v.lang) && /Thomas|Google|Paul|Henri/i.test(v.name)) || vs.find(v => /fr-FR/i.test(v.lang)) || vs[0] || null;
  };
  if (hasSpeech) speechSynthesis.onvoiceschanged = () => { frVoice = pickVoice(); };
  // priorité : 1 = couché (sauté si le commentateur parle déjà), 2 = grosse relance, 3 = tapis (coupe la parole)
  let altVoice = null;
  const pickAlt = () => {
    const vs = speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang)), main = frVoice || pickVoice();
    return vs.find(v => v !== main && /thomas|daniel|nicolas|jacques|male/i.test(v.name)) || vs.find(v => v !== main) || main;
  };
  function say(text, prio = 1, pitch = 1, alt = false) {
    if (!voiceOn || !hasSpeech) return;
    if (speechSynthesis.speaking || speechSynthesis.pending) {
      if (prio > curPrio) speechSynthesis.cancel();
      else if (prio === 1 || speechSynthesis.pending) return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR'; frVoice = frVoice || pickVoice(); if (frVoice) u.voice = frVoice;
    if (alt) { altVoice = altVoice || pickAlt(); if (altVoice) u.voice = altVoice; }
    u.rate = drunkLvl ? 0.95 - drunkLvl * 0.07 : 1.08; u.pitch = drunkLvl ? pitch * (0.85 - drunkLvl * 0.05) : pitch;
    if (drunkLvl >= 2) u.text = text.replace(/ /, " hic ! ");
    u.onend = u.onerror = () => { curPrio = 0; };
    curPrio = prio;
    if (prio > 1) duck(2.2);
    speechSynthesis.speak(u);
  }
  const toggleVoice = () => {
    voiceOn = !voiceOn; localStorage.setItem('tv-voice', voiceOn ? '1' : '0');
    if (!voiceOn && hasSpeech) speechSynthesis.cancel();
    return voiceOn;
  };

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
    node.connect(g); g.connect(out());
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
    s.connect(f); f.connect(g); g.connect(out()); s.start(t0);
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
    reel: () => { noise(0.05, 0.35, 0, 900); tone(140, 0.08, { type: "square", vol: 0.08 }); },
    slotwin: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.18, { type: "square", vol: 0.06, at: i * 0.07 })),
    jackpot: () => { for (let i = 0; i < 14; i++) tone([523, 659, 784, 1047][i % 4] * (i > 7 ? 2 : 1), 0.16, { type: "square", vol: 0.06, at: i * 0.08 }); [0.2, 0.5, 0.8].forEach(t => noise(0.3, 0.15, t, 6000)); },
    hic: () => tone(380, 0.12, { type: "triangle", vol: 0.18, to: 900 }),
    gulp: () => [0, 0.18, 0.36].forEach(t => tone(220, 0.12, { vol: 0.15, at: t, to: 120 })),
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

  /* Réanimation : défibrillateur, électrocardiogramme qui repart, le joueur se relève */
  function reviveScene(p) {
    const el = document.createElement('div');
    el.className = 'rv-overlay';
    const title = 'RÉANIMATION'.split('').map((ch, i) => `<span style="animation-delay:${0.05 * i}s">${ch}</span>`).join('');
    el.innerHTML = `
      <div class="rv-flash"></div>
      <div class="bk-title rv-title">${title}</div>
      <div class="rv-stage">
        <div class="rv-bed"></div>
        <div class="rv-body">${Avatars.html(p.avatar, 'sad', 'rv-dead')}${Avatars.html(p.avatar, 'happy', 'rv-alive')}<div class="rv-halo"></div></div>
        <div class="rv-pad l">⚡</div><div class="rv-pad r">⚡</div>
        <div class="rv-clear">DÉGAGEZ !</div>
      </div>
      <svg class="rv-ecg" viewBox="0 0 600 80" preserveAspectRatio="none"><path d="M0 40 H170 L180 40 L190 40 H260 L270 12 L282 70 L292 28 L300 40 H360 L370 8 L382 74 L392 24 L400 40 H460 L470 10 L482 72 L492 26 L500 40 H600"/></svg>
      <div class="bk-name">${esc(p.name)}</div>
      <div class="bk-joke rv-joke">est de retour à la table ! ${p.amount > 0 ? `+${fmt(p.amount)} jetons` : ''}</div>`;
    document.body.appendChild(el);
    duck(5.4);
    play('turn');
    setTimeout(() => play('bust'), 900);                  // 1er choc
    setTimeout(() => play('bust'), 1900);                 // 2e choc
    setTimeout(() => { play('turn'); }, 2500);           // le cœur repart
    setTimeout(() => { play('turn'); }, 2850);
    setTimeout(() => { play('jackpot'); confetti(90); }, 3100);
    setTimeout(() => el.classList.add('out'), 4900);
    setTimeout(() => { el.remove(); nextBk(); }, 5400);
  }
  const queue = []; let busy = false;
  function bankrupt(p) { queue.push(p); if (!busy) nextBk(); }
  function revive(p) { queue.push({ ...p, revive: true }); if (!busy) nextBk(); }
  function nextBk() {
    const p = queue.shift();
    if (!p) { busy = false; return; }
    busy = true;
    if (p.revive) return reviveScene(p);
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
    play(sc.sound); duck(5.2);
    setTimeout(() => el.classList.add('out'), 4600);
    setTimeout(() => { el.remove(); nextBk(); }, 5100);
  }

  return { play, toggleMute, isMuted: () => muted, toggleMusic, isMusicOn: () => musicOn, setDrunk, say, toggleVoice, isVoiceOn: () => voiceOn, hasSpeech, toast, confetti, bankrupt, revive, SCENES: SCENE_KEYS };
})();
