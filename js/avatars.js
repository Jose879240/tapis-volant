/* Avatars comiques en 3D low-poly (Three.js) rendus une fois en images */
const Avatars = (() => {
  const LIST = [
    { k: 'bob', n: 'Gros Bob', e: '🤠', skin: 0xf1c27d, shirt: 0xd64545, hat: 'cowboy', hatC: 0x8b5a2b, extra: ['mustache'], hairC: 0x5a3415 },
    { k: 'robot', n: 'Robo-Croupier', e: '🤖', skin: 0xa8b5c4, shirt: 0x3a4a5c, shape: 'box', eyes: 'led', extra: ['antenna'] },
    { k: 'alien', n: 'Zorg', e: '👽', skin: 0x7fd66b, shirt: 0x6b3fa0, shape: 'egg', eyes: 'three' },
    { k: 'mamie', n: 'Mamie Bluff', e: '👵', skin: 0xf6d0b1, shirt: 0x8e6bbf, hair: 'bun', hairC: 0xe6e6e6, extra: ['glasses'] },
    { k: 'pirate', n: 'Capitaine Tapis', e: '🏴‍☠️', skin: 0xe0ac69, shirt: 0x7a1f1f, hat: 'pirate', hatC: 0x1d1d1d, extra: ['eyepatch', 'beard'], hairC: 0x3b2412 },
    { k: 'king', n: 'Roi de Cœur', e: '👑', skin: 0xf5cba7, shirt: 0xb22234, hat: 'crown', extra: ['beard'], hairC: 0xf2f2f2 },
    { k: 'chef', n: 'Chef Flambé', e: '👨‍🍳', skin: 0xf1c27d, shirt: 0xf4f4f4, hat: 'chef', extra: ['mustache'], hairC: 0x2b2b2b },
    { k: 'cat', n: 'Minou Mise', e: '🐱', skin: 0xf39c38, shirt: 0x2e86c1, ears: 'cat', extra: ['whiskers'] },
    { k: 'frog', n: 'Crapaud Royal', e: '🐸', skin: 0x58b04a, shirt: 0xe67e22, shape: 'wide', eyes: 'top' },
    { k: 'vamp', n: 'Comte Dracarte', e: '🧛', skin: 0xe8e4f0, shirt: 0x151515, hair: 'slick', hairC: 0x111111, extra: ['fangs', 'cape'] },
    { k: 'clown', n: 'Bozo Blinde', e: '🤡', skin: 0xfbeee6, shirt: 0xf1c40f, hair: 'afro', hairC: 0xe74c3c, extra: ['rednose'] },
    { k: 'boss', n: 'Don Jetoni', e: '🕴️', skin: 0xd9a066, shirt: 0x2c2c2c, hat: 'fedora', hatC: 0x333333, extra: ['shades', 'cigar'] },
  ];
  const cache = {};
  let renderer = null, failed = false;

  function init() {
    if (renderer || failed) return !!renderer;
    try {
      if (typeof THREE === 'undefined') throw new Error('three absent');
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(220, 220);
      renderer.setClearColor(0x000000, 0);
      if ('outputEncoding' in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
    } catch (e) { failed = true; renderer = null; }
    return !!renderer;
  }

  function build(a, mood) {
    const T = THREE, g = new T.Group();
    const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.65, ...o });
    const add = (geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
    };
    const skin = M(a.skin), dark = M(0x111111), white = M(0xffffff);
    const hairM = M(a.hairC || 0x333333);
    // corps
    add(new T.CylinderGeometry(0.7, 1.1, 1.2, 7), M(a.shirt), 0, -1.45, 0);
    // tête
    let headY = 0, top = 0.9;
    if (a.shape === 'box') { add(new T.BoxGeometry(1.5, 1.35, 1.3), skin); top = 0.7; }
    else if (a.shape === 'egg') { add(new T.IcosahedronGeometry(0.9, 1), skin, 0, 0.1, 0, 0.85, 1.25, 0.85); top = 1.2; }
    else if (a.shape === 'wide') { add(new T.IcosahedronGeometry(0.9, 1), skin, 0, -0.1, 0, 1.3, 0.8, 1); top = 0.65; }
    else add(new T.IcosahedronGeometry(0.92, 1), skin);
    const fz = a.shape === 'box' ? 0.66 : 0.78;
    // yeux
    const eyePos = a.eyes === 'three' ? [[-0.36, 0.25], [0, 0.42], [0.36, 0.25]] : a.eyes === 'top' ? [[-0.42, 0.42], [0.42, 0.42]] : [[-0.32, 0.18], [0.32, 0.18]];
    eyePos.forEach(([x, y], i) => {
      if (a.extra && a.extra.includes('eyepatch') && i === 1) {
        add(new T.CylinderGeometry(0.24, 0.24, 0.08, 8), dark, x, y, fz + 0.02).rotation.x = Math.PI / 2;
        return;
      }
      if (a.eyes === 'led') { add(new T.BoxGeometry(0.34, 0.16, 0.05), M(0x33e6ff, { emissive: 0x22aaff, emissiveIntensity: 0.8 }), x, y, fz); return; }
      const r = a.eyes === 'top' ? 0.27 : 0.23;
      const ez = a.eyes === 'top' ? 0.45 : fz - 0.05;
      add(new T.IcosahedronGeometry(r, 1), white, x, y, ez);
      const off = (Math.random() - 0.5) * 0.08;
      add(new T.IcosahedronGeometry(r * 0.45, 0), dark, x + off, y - (mood === 'sad' ? 0.06 : 0) + off, ez + r * 0.85);
      // sourcils selon l'humeur
      const brow = add(new T.BoxGeometry(0.32, 0.06, 0.06), hairM.color ? M(a.hairC || 0x2b1a0f) : dark, x, y + r + 0.08, ez + 0.12);
      brow.rotation.z = (mood === 'sad' ? 0.35 : mood === 'happy' ? -0.15 : 0) * (x < 0 ? -1 : 1);
    });
    if (a.extra && (a.extra.includes('glasses'))) {
      eyePos.forEach(([x, y]) => { const r = add(new T.TorusGeometry(0.26, 0.04, 5, 10), M(0x8a6d3b), x, y, fz + 0.12); });
      add(new T.BoxGeometry(0.2, 0.04, 0.04), M(0x8a6d3b), 0, 0.18, fz + 0.12);
    }
    if (a.extra && a.extra.includes('shades')) {
      add(new T.BoxGeometry(1.15, 0.26, 0.08), M(0x050505, { roughness: 0.2, metalness: 0.6 }), 0, 0.2, fz + 0.14);
    }
    // nez
    if (a.extra && a.extra.includes('rednose')) add(new T.IcosahedronGeometry(0.22, 1), M(0xff2020), 0, -0.05, fz + 0.15);
    else if (a.shape !== 'box' && a.shape !== 'wide') add(new T.IcosahedronGeometry(0.15, 0), M(a.skin, { color: new T.Color(a.skin).multiplyScalar(0.85) }), 0, -0.05, fz + 0.1);
    // bouche
    const mouthM = M(0x5a1010);
    const my = a.shape === 'wide' ? -0.2 : -0.38;
    if (mood === 'normal') add(new T.BoxGeometry(0.42, 0.07, 0.07), mouthM, 0, my, fz - 0.02);
    else {
      const t = add(new T.TorusGeometry(0.26, 0.06, 5, 10, Math.PI), mouthM, 0, mood === 'happy' ? my + 0.06 : my - 0.14, fz - 0.03);
      if (mood === 'happy') t.rotation.z = Math.PI;
    }
    const ex = a.extra || [];
    if (ex.includes('mustache')) {
      add(new T.IcosahedronGeometry(0.2, 0), hairM, -0.18, -0.22, fz + 0.05, 1.3, 0.5, 0.6).rotation.z = 0.3;
      add(new T.IcosahedronGeometry(0.2, 0), hairM, 0.18, -0.22, fz + 0.05, 1.3, 0.5, 0.6).rotation.z = -0.3;
    }
    if (ex.includes('beard')) add(new T.IcosahedronGeometry(0.6, 0), hairM, 0, -0.62, 0.45, 1.1, 0.8, 0.7);
    if (ex.includes('whiskers')) [-1, 1].forEach(s => [0, 0.12].forEach(dy => {
      add(new T.BoxGeometry(0.6, 0.025, 0.025), dark, s * 0.55, -0.12 - dy, fz - 0.05).rotation.z = s * dy * 1.5;
    }));
    if (ex.includes('fangs')) [-0.1, 0.1].forEach(x => add(new T.ConeGeometry(0.05, 0.16, 4), white, x, my - 0.1, fz).rotation.x = Math.PI);
    if (ex.includes('cigar')) {
      const c = add(new T.CylinderGeometry(0.06, 0.06, 0.55, 6), M(0x6b3e1e), 0.3, my - 0.02, fz + 0.15); c.rotation.z = Math.PI / 2.3;
      add(new T.IcosahedronGeometry(0.07, 0), M(0xff6a00, { emissive: 0xff3300, emissiveIntensity: 1 }), 0.55, my + 0.1, fz + 0.15);
    }
    if (ex.includes('antenna')) {
      add(new T.CylinderGeometry(0.03, 0.03, 0.5, 5), M(0x555555), 0, top + 0.25, 0);
      add(new T.IcosahedronGeometry(0.11, 1), M(0xff3030, { emissive: 0xff0000, emissiveIntensity: 0.6 }), 0, top + 0.55, 0);
    }
    if (ex.includes('cape')) [-1, 1].forEach(s => add(new T.ConeGeometry(0.45, 1.1, 3), M(0x8b0000), s * 0.85, -0.55, -0.2).rotation.z = s * 0.4);
    // cheveux / chapeaux
    if (a.hair === 'bun') { add(new T.IcosahedronGeometry(0.95, 1), hairM, 0, 0.2, -0.12, 1, 0.85, 0.95); add(new T.IcosahedronGeometry(0.4, 1), hairM, 0, 1.05, -0.3); }
    if (a.hair === 'slick') { add(new T.IcosahedronGeometry(0.96, 1), hairM, 0, 0.28, -0.1, 1, 0.75, 0.95); add(new T.ConeGeometry(0.18, 0.4, 4), hairM, 0, 0.75, 0.68).rotation.x = Math.PI * 0.8; }
    if (a.hair === 'afro') for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2;
      add(new T.IcosahedronGeometry(0.42, 0), hairM, Math.cos(ang) * 0.95, 0.35 + Math.sin(ang) * 0.55, -0.2);
    }
    if (a.ears === 'cat') [-1, 1].forEach(s => add(new T.ConeGeometry(0.3, 0.55, 4), skin, s * 0.55, 0.85, 0).rotation.z = -s * 0.35);
    const hatM = M(a.hatC || 0x333333);
    if (a.hat === 'cowboy') { add(new T.CylinderGeometry(1.45, 1.45, 0.08, 10), hatM, 0, 0.62, 0).rotation.x = -0.12; add(new T.CylinderGeometry(0.6, 0.72, 0.65, 8), hatM, 0, 0.95, -0.05); }
    if (a.hat === 'fedora') { add(new T.CylinderGeometry(1.15, 1.15, 0.07, 10), hatM, 0, 0.66, 0); add(new T.CylinderGeometry(0.62, 0.68, 0.55, 8), hatM, 0, 0.95, 0); add(new T.CylinderGeometry(0.69, 0.69, 0.12, 8), M(0xaa2222), 0, 0.75, 0); }
    if (a.hat === 'pirate') { const h = add(new T.ConeGeometry(1.25, 0.75, 3), hatM, 0, 0.95, 0); h.rotation.y = Math.PI / 6; add(new T.IcosahedronGeometry(0.14, 0), white, 0, 0.95, 0.62); }
    if (a.hat === 'crown') {
      const gold = M(0xffcc33, { metalness: 0.7, roughness: 0.3 });
      add(new T.CylinderGeometry(0.62, 0.62, 0.3, 8, 1, true), gold, 0, 0.88, 0);
      for (let i = 0; i < 6; i++) { const ang = (i / 6) * Math.PI * 2; add(new T.ConeGeometry(0.12, 0.3, 4), gold, Math.cos(ang) * 0.6, 1.17, Math.sin(ang) * 0.6); }
      add(new T.IcosahedronGeometry(0.09, 0), M(0xff1744), 0, 0.88, 0.63);
    }
    if (a.hat === 'chef') { add(new T.CylinderGeometry(0.55, 0.5, 0.6, 9), white, 0, 1.0, 0); add(new T.IcosahedronGeometry(0.62, 1), white, 0, 1.45, 0, 1, 0.75, 1); }
    g.rotation.y = 0.32; g.rotation.x = 0.08;
    if (mood === 'sad') g.rotation.z = 0.12;
    if (mood === 'happy') g.rotation.z = -0.08;
    return g;
  }

  function get(k, mood = 'normal') {
    const key = k + ':' + mood;
    if (cache[key] !== undefined) return cache[key];
    const a = LIST.find(x => x.k === k) || LIST[0];
    if (!init()) return (cache[key] = null);
    try {
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.85));
      const dl = new THREE.DirectionalLight(0xffffff, 0.9); dl.position.set(3, 4, 5); scene.add(dl);
      const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
      cam.position.set(0, 0.05, 7.4); cam.lookAt(0, -0.15, 0);
      const g = build(a, mood);
      scene.add(g);
      renderer.render(scene, cam);
      cache[key] = renderer.domElement.toDataURL('image/png');
      g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    } catch (e) { console.warn(e); cache[key] = null; }
    return cache[key];
  }
  function html(k, mood = 'normal', cls = 'av') {
    const src = get(k, mood);
    const a = LIST.find(x => x.k === k) || LIST[0];
    return src ? `<img class="${cls}" src="${src}" alt="${a.n}" draggable="false">` : `<div class="${cls} av-emoji">${a.e}</div>`;
  }
  return { LIST, get, html };
})();
