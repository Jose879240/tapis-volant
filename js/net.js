/* Réseau pair-à-pair gratuit (PeerJS + serveur public de mise en relation) */
const Net = (() => {
  const PREFIX = 'tapisvolant-v1-';
  const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const genCode = () => Array.from({ length: 5 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join('');
  const offline = code => ({ code, offline: true, send() {}, close() {} });

  function host(h) {
    return new Promise(resolve => {
      if (typeof Peer === 'undefined') return resolve(offline('SOLO'));
      let tries = 0, done = false;
      const finish = v => { if (!done) { done = true; resolve(v); } };
      setTimeout(() => finish(offline('SOLO')), 9000);
      const attempt = () => {
        const code = genCode();
        const peer = new Peer(PREFIX + code, { debug: 0 });
        const conns = new Map();
        let opened = false;
        peer.on('open', () => {
          opened = true;
          finish({
            code, peer,
            send: (pid, msg) => { const c = conns.get(pid); if (c && c.open) try { c.send(msg); } catch (e) { /* ignore */ } },
            close: () => peer.destroy(),
          });
        });
        peer.on('connection', conn => {
          // identifiant préfixé : un client ne peut jamais se faire passer pour 'host' ou une IA
          const pid = 'p:' + conn.peer;
          let win = 0, count = 0;
          conn.on('open', () => conns.set(pid, conn));
          conn.on('data', d => {
            const now = Date.now();
            if (now - win > 1000) { win = now; count = 0; }
            if (++count > 20) return;                                   // anti-flood
            if (!d || typeof d !== 'object') return;
            try { if (JSON.stringify(d).length > 2000) return; } catch (e) { return; }
            h.data(pid, d);
          });
          conn.on('close', () => { if (conns.get(pid) === conn) conns.delete(pid); h.close(pid); });
          conn.on('error', () => {});
        });
        peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* ignore */ } });
        peer.on('error', err => {
          if (opened) return;
          peer.destroy();
          if (err.type === 'unavailable-id' && tries++ < 5) attempt();
          else finish(offline('SOLO'));
        });
      };
      attempt();
    });
  }

  function join(code, h) {
    return new Promise((resolve, reject) => {
      if (typeof Peer === 'undefined') return reject(new Error('Module réseau indisponible (connexion internet ?)'));
      const peer = new Peer({ debug: 0 });
      let ok = false;
      const timer = setTimeout(() => { if (!ok) { peer.destroy(); reject(new Error('Délai dépassé : code introuvable, ou réseau qui bloque le pair-à-pair (4G, Wi-Fi d\'entreprise).')); } }, 12000);
      peer.on('open', id => {
        const conn = peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: 'json' });
        conn.on('open', () => {
          ok = true; clearTimeout(timer);
          window.addEventListener('pagehide', () => { try { conn.close(); peer.destroy(); } catch (e) { /* ignore */ } });
          resolve({ id: 'p:' + id, send: m => { if (conn.open) conn.send(m); }, close: () => peer.destroy() });
        });
        conn.on('data', h.data);
        conn.on('close', () => { if (ok) h.close(); });
      });
      peer.on('error', err => {
        if (ok) return;
        clearTimeout(timer); peer.destroy();
        reject(new Error(err.type === 'peer-unavailable' ? 'Aucune partie avec ce code.'
          : 'Connexion impossible (' + err.type + '). Certains réseaux (4G, Wi-Fi d\'entreprise) bloquent le pair-à-pair : essayez un autre réseau.'));
      });
    });
  }
  return { host, join };
})();
