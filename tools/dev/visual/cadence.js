/* Contrôle de la cadence de tir (ctlWeapon et ctlShoot, src/07c-controller.js) : node cadence.js [page=dist/breachline.html]
   La détente reste enfoncée pendant 3 s de jeu à 30, 60 et 144 images par seconde (durée d'image irrégulière de 4 %), et on compte les balles :
   - chaque arme automatique tire à la cadence écrite dans son modèle (def.rpm), à 5 % près, à toutes ces cadences d'image : avant la 6.5.0, chaque intervalle
     était arrondi à l'image suivante (une M4 à 780 coups par minute en tirait 600 sur un téléphone à 30 images par seconde, 720 à 60) ;
   - une arme coup par coup pressée à chaque image ne dépasse pas sa cadence ; une arme à verrou ou à pompe garde le temps de son réarmement ;
   - pas de rafale après une pause : les deux premiers coups restent espacés d'un intervalle, à une image près ;
   - un bot tire à la même cadence que le joueur (même contrôleur). */
const { openGame } = require('./common');
const fails = [];
const ok = (c, msg, extra) => { console.log((c ? 'ok    ' : 'ECHEC ') + msg + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!c) fails.push(msg); };
(async () => {
  const { browser, page, logs } = await openGame({ page: process.argv[2] || process.env.PAGE, w: 480, h: 270, settings: { quality: 'low', map: 'sable', mode: 'tdm' }, noHdri: true });
  const R = await page.evaluate(() => {
    LOCK.fallback = true; GPUX.halt = true; startMatch({}); const e = PL.ent;
    for (const b of entities) if (!b.isPlayer) { b.alive = false; b.respawnT = Infinity; b.off = true; b.model.root.visible = false; }
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const arm = (def) => { const A = e.arms, w = curW(); w.def = def; w.mag = 999; w.reserve = 99; e.alive = true; e.health = 100; MATCH.timeLeft = 600; MATCH.state = 'playing'; Object.assign(A, { fireCd: 0, reload: null, switching: 0, boltT: 0, autoReload: 0 }); PL.adsWant = false; PL.noFireT = 0; return w; };
    // instants des coups, détente tenue (auto) ou pressée à chaque image (coup par coup) pendant secs, avec une pause entre pause[0] et pause[1]
    const shots = (def, hz, secs, pause) => {
      const w = arm(def), T = []; let t = 0, mag = w.mag;
      while (t < secs) {
        const dt = (1 / hz) * (1 + (rnd() - 0.5) * 0.04), on = !(pause && t >= pause[0] && t < pause[1]);
        PL.held = on; PL.queued = on && !def.auto; matchTick(dt, true); t += dt; e.health = 100;
        if (w.mag < mag) T.push(t); w.mag = mag = 999;
      }
      PL.held = false; PL.queued = false; matchTick(1 / hz, true); return T;
    };
    const rate = (T) => (T.length > 1 ? (60 * (T.length - 1)) / (T[T.length - 1] - T[0]) : 0), out = { auto: [], semi: [], lent: [], pause: [], bot: [] };
    for (const d of Object.values(WEAPONS)) {
      if (d.rocket) continue;
      const row = { id: d.id, rpm: d.rpm, r: [30, 60, 144].map((hz) => +rate(shots(d, hz, d.auto ? 3 : 4)).toFixed(0)) };
      (d.auto ? out.auto : d.bolt || d.pump ? out.lent : out.semi).push(row);
    }
    for (const id of ['m4', 'vector', 'ak47']) for (const hz of [30, 60]) {
      const T = shots(WEAPONS[id], hz, 3, [1, 2.2]), k = T.findIndex((x) => x > 2.2); out.pause.push({ id, hz, ecart: +(T[k + 1] - T[k]).toFixed(3), un: +(60 / WEAPONS[id].rpm).toFixed(3), image: +(1 / hz).toFixed(3) });
    }
    const b = entities.find((x) => !x.isPlayer && !x.isZombie);
    for (const id of ['m4', 'mp5']) for (const hz of [30, 60]) {
      b.arms = makeArms([id], 60); b.input = makeInput(); b.busy = false; b.sprinting = false; const w = armsW(b), T = []; let t = 0;
      while (t < 3) { const dt = 1 / hz; b.input.fire = true; b.input.firePressed = false; w.mag = 30; ctlWeapon(b, dt, MATCH.time + t); t += dt; if (w.mag < 30) T.push(t); }
      out.bot.push({ id, hz, rpm: WEAPONS[id].rpm, r: +rate(T).toFixed(0) });
    }
    return out;
  });
  const near = (v, rpm, k) => Math.abs(v / rpm - 1) <= k;
  for (const w of R.auto) ok(w.r.every((v) => near(v, w.rpm, 0.05)), `${w.id} : ${w.rpm} coups par minute à 30, 60 et 144 images par seconde`, w.r);
  for (const w of R.semi) ok(w.r.every((v) => v <= w.rpm * 1.05 && v >= w.rpm * 0.85), `${w.id} : coup par coup, au plus ${w.rpm} coups par minute`, w.r);
  for (const w of R.lent) ok(w.r.every((v) => v <= Math.min(w.rpm, 60 / 0.55) * 1.05) && Math.max(...w.r) / Math.min(...w.r) < 1.12, `${w.id} : le réarmement garde son temps`, w.r);
  for (const p of R.pause) ok(p.ecart >= p.un - p.image * 1.1, `${p.id} à ${p.hz} images par seconde : pas de rafale après une pause`, p);
  for (const b of R.bot) ok(near(b.r, b.rpm, 0.05), `un bot au ${b.id}, ${b.hz} images par seconde : la même cadence`, b);
  const err = logs.filter((l) => /pageerror/.test(l)); ok(!err.length, 'aucune erreur de page', err.length ? err : undefined);
  await browser.close();
  console.log(fails.length ? `\n${fails.length} échec(s)` : '\nTout est bon.'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
