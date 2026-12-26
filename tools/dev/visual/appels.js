/* Appels de dessin par image, carte par carte : node appels.js [cartes séparées par des virgules]   (PAGE=autre version, QUALITE=high)
   Le coût d'une image pour le processeur suit le nombre d'appels de dessin (caméra et ombres), que ni la résolution ni la qualité ne rattrapent :
   Halcyon en demandait 1 350 en médiane jusqu'en 6.4.0, contre 320 à 410 sur Khamsin, Val-Blanc et Holloway (audit de décembre 2026).
   Relève renderer.info.render.calls sur une vraie image (frame) depuis des places du réseau de navigation, quatre regards par place, vantaux dans
   l'état du début de la partie puis tous fermés ; sort avec un code d'erreur si la médiane dépasse la limite de la carte. */
const { openGame } = require('./common');
const LIM = { galerie: 900, ferme: 700, sable: 600, givre: 600 }, SURVIE = ['galerie', 'ferme'];
(async () => {
  let bad = 0;
  for (const map of (process.argv[2] || 'galerie,ferme').split(',')) {
    const sv = SURVIE.includes(map);
    const { browser, page, logs } = await openGame({ w: 1280, h: 720, noHdri: true, settings: { quality: process.env.QUALITE || 'high', lang: 'fr', map, mode: sv ? 'zombie' : 'tdm', limitZombie: 10, survMates: 0, difficulty: 1, dynres: false }, page: process.env.PAGE });
    const r = await page.evaluate((sv) => {
      LOCK.fallback = true; startMatch({}); const E = PL.ent;
      if (sv) { SV.phase = 'prep'; SV.t = 1e9; }
      for (let i = 0; i < 20; i++) matchTick(1 / 30, false);
      // des places réparties sur le réseau principal, toujours les mêmes d'une version à l'autre
      const L = []; for (let i = 0; i < NAV.count; i++) if (NAV.comp[i] === NAV.mainComp) L.push(i);
      const P = []; for (let k = 0; k < 14; k++) P.push(L[Math.floor(((k + 0.5) / 14) * L.length)]);
      const view = (n, yaw) => {
        E.pos.set(NAV.nx[n], NAV.ny[n], NAV.nz[n]); E.vel.set(0, 0, 0); E.health = 1e9; E.alive = true; PL.yaw = E.yaw = yaw; PL.pitch = E.pitch = 0;
        frame(performance.now()); const c = renderer.info.render.calls, t = renderer.info.render.triangles; return [c, t];
      };
      const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], out = {};
      const all = (k) => { const C = [], T = []; for (const n of P) for (const y of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { view(n, y); const v = view(n, y); C.push(v[0]); T.push(v[1]); } out[k] = { mediane: med(C), max: Math.max(...C), triangles: Math.round(med(T) / 1000) + 'k' }; };
      all('debut');
      if (sv) {
        for (const op of SURV.open) if (op.gate) { survGateSet(op, true); op.gate.k = 1; survGateLook(op); } all('fermes');
        const hide = []; scene.traverse((o) => { for (const op of SURV.open) if (op.gate && op.gate.mesh === o) hide.push(o); for (const p of SURV.props) if (p.mesh === o) hide.push(o); });
        let n = 0; for (const o of hide) o.traverse((m) => { if (m.isMesh) n++; }); out.maillages = n; out.objets = hide.length;
        for (const o of hide) o.visible = false; all('sans'); for (const o of hide) o.visible = true;
      }
      return out;
    }, sv);
    console.log(map + ' : ' + JSON.stringify(r));
    const m = r.debut.mediane; if (m > (LIM[map] || 700)) { bad++; console.log('ÉCHEC ' + map + ' : ' + m + ' appels en médiane, plus de ' + (LIM[map] || 700)); } else console.log('ok    ' + map + ' : ' + m + ' appels en médiane (limite ' + (LIM[map] || 700) + ')');
    const er = logs.filter((l) => l.includes('pageerror')); if (er.length) { bad++; console.log('ÉCHEC erreurs de page : ' + er[0]); }
    await browser.close();
  }
  process.exit(bad ? 1 : 0);
})();
