/* Effets : sons synthétisés, toasts, confettis, animation de banqueroute */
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
  function noise(dur, vol = 0.12, at = 0, freq = 3000) {
    const c = ensure(); if (!c || muted) return;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + at);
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

  /* --- Banqueroute (façon écran de bowling) --- */
  const JOKES = [
    'Il a misé la maison… et le chien.', 'Même le croupier a pitié.', 'Les jetons sont partis sans laisser d\'adresse.',
    'Plan B : vendre ses chaussettes.', 'Le tonneau, c\'est très tendance cette saison.', 'Son banquier vient de faire un malaise.',
    'All-in ? All-OUT !', 'Fauché comme les blés.', 'On organise une quête à la sortie.', 'Prochaine étape : jouer aux allumettes.',
    'Même son ombre lui réclame des sous.', 'Le portefeuille est en grève illimitée.',
  ];
  const queue = []; let busy = false;
  function bankrupt(p) { queue.push(p); if (!busy) nextBk(); }
  function nextBk() {
    const p = queue.shift();
    if (!p) { busy = false; return; }
    busy = true;
    const title = 'BANQUEROUTE !'.split('').map((ch, i) => `<span style="animation-delay:${0.05 * i}s">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
    const notes = Array.from({ length: 10 }, (_, i) => `<span class="bk-bill" style="left:${8 + i * 9}%;animation-delay:${0.9 + Math.random() * 1.2}s">💸</span>`).join('');
    const el = document.createElement('div');
    el.className = 'bk-overlay';
    el.innerHTML = `
      <div class="bk-rays"></div>
      <div class="bk-title">${title}</div>
      <div class="bk-stage">
        ${notes}
        <div class="bk-hero">
          ${Avatars.html(p.avatar, 'sad', 'bk-av')}
          <div class="bk-barrel"><i class="hoop h1"></i><i class="hoop h2"></i><i class="strap l"></i><i class="strap r"></i></div>
        </div>
        <div class="bk-wallet">👛<span class="bk-fly">🪰</span></div>
        <div class="bk-chip"></div>
        <div class="bk-tumble"></div>
      </div>
      <div class="bk-name">${p.name}</div>
      <div class="bk-joke">${JOKES[Math.floor(Math.random() * JOKES.length)]}</div>`;
    document.body.appendChild(el);
    play('trombone');
    setTimeout(() => el.classList.add('out'), 4600);
    setTimeout(() => { el.remove(); nextBk(); }, 5100);
  }

  return { play, toggleMute, isMuted: () => muted, toast, confetti, bankrupt };
})();
