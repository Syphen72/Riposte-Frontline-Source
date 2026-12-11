/* Survie en équipe (Breachline 6.4 : src/09ib-survie-equipe.js, 07g-zombies.js, 07-bots.js, 08n-ravitaillement.js) : node survie-coop.js   (PAGE=autre version)
   Sur la ferme, en solo, dans la vraie boucle de partie (matchTick), une page en français et une en anglais :
   - HORDES : une horde forcée (survEventTick) s'annonce par l'un des quatre côtés de la ferme (la lisière nord, le chemin, le maïs, les
     chaumes), dans la langue de la page (les quatre noms attendus, écrits ici) ; ses morts sortent des points d'apparition de ce côté ;
   - LARGAGES : soixante largages tombent tous dans l'une des deux zones (les chaumes, dans le champ ; la cour), jamais dans le maïs, à
     ciel ouvert, sur un sol à plat, sans rien sous la caisse (maison, 4x4, puits, poulailler, balles rondes, clôtures), à plus de 3 m des
     objectifs et des caisses, qu'un chemin rejoint ; les deux zones servent ; quand aucun chemin ne mène aux zones (la galerie aux
     portes closes), un largage manqué cherche au plus 24 chemins, comme avant 6.4 (chacun explore tout le réseau) ;
   - FLASH : cinq marcheurs à 4-8 m d'une grenade aveuglante, face à elle, en marche vers le joueur : sans flash ils avancent (témoin) ;
     avec, moins de 0,5 m dans la première seconde et moins de 1,5 m en 2,5 s ; aucun champ NaN sur un mort ; la croix de touche pour
     cette flash ; ébloui, un mort à moins de 7 m du joueur le garde pour cible (l'odorat), un autre à plus de 7 m le perd ; ébloui parmi
     les derniers morts d'une vague (survStragglers), il ne reçoit pas de proie tant qu'il est ébloui (il la perdait aussitôt et cherchait
     un chemin à chaque image), puis la reçoit ; une flash qui n'éblouit personne (des morts à 14-16 m, de dos) ne donne pas la croix ;
   - TOUT : aucune erreur dans la page. Sortie : « survie en équipe : rien à signaler », sinon ÉCHEC et un code non nul. */
const { openGame } = require('./common');
const NOMS = { fr: ['la lisière nord', 'le chemin', 'le maïs', 'les chaumes'], en: ['the north treeline', 'the dirt road', 'the cornfield', 'the stubble field'] };
const PHRASE = { fr: 'Une horde arrive par ', en: 'A horde is coming from ' };
(async () => {
  const fails = [], out = {};
  for (const lang of ['fr', 'en']) {
    const { browser, page, logs } = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: 'ferme', mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1, lang }, noHdri: true, page: process.env.PAGE });
    const R = await page.evaluate(([lang, NOMS, PHRASE]) => {
      const out = { fails: [] }, fail = (m) => out.fails.push(lang + ' : ' + m), r2 = (v) => Math.round(v * 100) / 100;
      LOCK.fallback = true; startMatch({});
      const E = PL.ent, D = survDef();
      const run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { E.health = 1e9; E.alive = true; matchTick(1 / 30, true); if (f) f(i); } };
      const hold = () => { SV.phase = 'prep'; SV.t = 1e9; SV.toSpawn = 0; SV.horde = null; SV.evT = 1e9; for (const z of ZOMBIES) zombieStow(z); };
      hold();
      out.langue = LANG;
      if (LANG !== lang) fail('langue de la page : ' + LANG);
      // messages affichés (hudMsg, la bannière d'une annonce comprise)
      const msgs = []; const hm = hudMsg; window.hudMsg = function (t, ...a) { msgs.push(String(t)); return hm.call(this, t, ...a); };
      let hits = 0; const hf = hitFeedback; window.hitFeedback = function (...a) { hits++; return hf.apply(this, a); };

      // ---------- HORDES ----------
      out.hordes = { sites: (D.hordes || []).map((h) => h.n), vues: {}, sorties: {} };
      if (!D.hordes || D.hordes.length !== 4) fail('la ferme n’a pas ses quatre côtés de horde');
      else {
        D.hordes.forEach((h, i) => { if (h.n !== NOMS[lang][i]) fail('nom du côté ' + i + ' : « ' + h.n + ' » au lieu de « ' + NOMS[lang][i] + ' »'); });
        const Rnd = Math.random;
        for (let k = 0; k < 40; k++) {
          // (les deux premiers tirages : le délai suivant, puis la sorte d'évènement, ici une horde ; le côté est tiré au hasard)
          let n = 0; Math.random = () => (n++ < 2 ? 0.3 : Rnd());
          SV.wave = 3; SV.evT = 0; msgs.length = 0;
          // (chaque horde forcée part d'une partie sans pic récent : les pics gardent 40 s d'écart, 09ib-survie-cartes.js)
          SVC.spikeAt = -1e9; SVC.on = false;
          try { survEventTick(0.01); } finally { Math.random = Rnd; }
          const H = SV.horde, i = H && H.side && H.side.pt ? D.hordes.findIndex((h) => h.x === H.side.pt[0] && h.z === H.side.pt[1]) : -1;
          if (i < 0) { fail('horde forcée : pas de côté nommé (' + JSON.stringify(H && H.side) + ')'); break; }
          const want = PHRASE[lang] + NOMS[lang][i], got = msgs[msgs.length - 1];
          out.hordes.vues[i] = got;
          if (got !== want) { fail('annonce de horde : « ' + got + ' » au lieu de « ' + want + ' »'); break; }
          // ses morts sortent de son côté
          if (out.hordes.sorties[i] === undefined) {
            SV.phase = 'wave'; SV.comp = survWaveComp(3); SV.brutes = 0; SV.toSpawn = H.n;
            for (let t = 0; t < 6; t++) { SV.spawnT = 0; survSpawnTick(0.01); }
            const up = zombiesUp(), far = up.map((z) => r2(hyp(z.pos.x - D.hordes[i].x, z.pos.z - D.hordes[i].z)));
            out.hordes.sorties[i] = { morts: up.length, ecartMax: far.length ? Math.max(...far) : null };
            if (!up.length) fail('horde ' + i + ' : aucun mort ne sort');
            if (far.some((d) => d > (D.hordeR || 34) + 2.5)) fail('horde ' + i + ' : des morts sortent loin de son côté (' + far.join(', ') + ' m)');
          }
          hold();
          if (Object.keys(out.hordes.vues).length === 4 && Object.keys(out.hordes.sorties).length === 4) break;
        }
        if (Object.keys(out.hordes.vues).length < 4) fail('les quatre côtés ne sont pas tous sortis en 40 hordes : ' + Object.keys(out.hordes.vues).join(','));
      }

      // ---------- LARGAGES ----------
      hold(); SV.wave = 3;
      const Z = D.drops || [], c = SURV.caches.find((q) => q.kind === 'drop'), L = [];
      if (Z.length !== 2) fail('la ferme n’a pas ses deux zones de largage');
      const inZ = (x, z, r) => x >= r[0] - 0.01 && x <= r[1] + 0.01 && z >= r[2] - 0.01 && z <= r[3] + 0.01;
      const obst = [[8.5, 1.2, 1.7, '4x4'], [9, 9, 1.4, 'puits'], [-9.4, 7.4, 1.5, 'poulailler'], [19.5, 3.5, 1.3, 'balle'], [21, 3.2, 1.3, 'balle'], [24.5, 9, 1.3, 'balle'], [22.5, 13.5, 1.3, 'balle'], [20.2, 19.5, 1.3, 'balle'], [18.5, 17, 1.3, 'balle'], [26, 4.5, 1.3, 'balle'], [18, 12, 1.3, 'balle']];
      let rate = 0;
      for (let k = 0; k < 60 && c; k++) {
        SV.drop = null; c.left = 0;
        survAirdrop();
        if (!SV.drop) { rate++; continue; }
        const x = c.x, y = c.y, z = c.z, zi = Z.findIndex((r) => inZ(x, z, r)), bad = [];
        if (zi < 0) bad.push('hors des zones');
        if (x < -15.5 && z > -4.5 && z < 30.5) bad.push('dans le maïs');
        if (zi === 0 && !(FRM_IN(x, z) < 0.8)) bad.push('sous les arbres');
        if ((x > -6.5 && x < 6.5 && z > -5 && z < 5) || (x > -6 && x < 2.5 && z > 4 && z < 7.7)) bad.push('contre la maison ou la véranda');
        for (const [ox, oz, rr, nm] of obst) if (hyp(x - ox, z - oz) < rr) bad.push('contre ' + nm);
        // à plus de 3 m de ce qui a son action au même niveau (objectifs, caisses, caisse de munitions de la salle ; pas celle de l'étage) :
        // prendre le largage ne s'y confond pas
        const bp = survBuyPoint(), act = SURV.objs.map((o) => [o.x, o.y, o.z, 'objectif ' + o.kind]).concat(SURV.caches.filter((q) => q.kind !== 'drop').map((q) => [q.x, q.y, q.z, 'caisse ' + q.kind]), [[bp.x, bp.y, bp.z, 'comptoir']]);
        for (const [ox, oy, oz, nm] of act) if (hyp(x - ox, z - oz) < 3 && Math.abs((oy || 0) - y) < 2.5) bad.push('à moins de 3 m : ' + nm);
        // sous la caisse et sa fusée : le sol seul, à plat, et le ciel au-dessus
        for (const [dx, dz] of [[0, 0], [-0.5, -0.35], [0.5, -0.35], [-0.5, 0.35], [0.5, 0.35], [0.65, 0.2]]) {
          const g = groundHeight(x + dx, z + dz, y + 2.5, 0.05);
          if (Math.abs(g - y) > 0.3) { bad.push('quelque chose sous la caisse (' + r2(g - y) + ' m)'); break; }
          if (ceilingAbove(x + dx, z + dz, y + 0.3, 0.1) < y + 30) { bad.push('sous un toit'); break; }
        }
        if (!findPath(new V3(-3, 0, 0), new V3(x, y, z))) bad.push('aucun chemin depuis la maison');
        L.push({ x: r2(x), z: r2(z), zone: zi });
        if (bad.length) fail('largage en ' + r2(x) + ', ' + r2(z) + ' : ' + bad.join(', '));
      }
      out.largages = { tombes: L.length, rates: rate, chaumes: L.filter((q) => q.zone === 0).length, cour: L.filter((q) => q.zone === 1).length, exemples: L.slice(0, 6) };
      if (L.length < 55) fail('trop de largages sans place : ' + rate + ' sur 60');
      if (!out.largages.chaumes || !out.largages.cour) fail('une zone de largage ne sert jamais : ' + JSON.stringify(out.largages));
      if (c) { survDropEnd(c); SV.drop = null; }
      // aucun chemin vers les zones (la galerie aux portes closes, où presque chaque place essayée va jusqu'au chemin) : au plus 24 chemins
      // cherchés, et pas de largage
      if (c) {
        let cherches = 0; const fp = findPath, ok = survDropOk;
        window.findPath = function () { cherches++; return null; }; window.survDropOk = () => true;
        try { c.left = 0; survAirdrop(); } finally { window.findPath = fp; window.survDropOk = ok; }
        out.largageSansChemin = { chemins: cherches, tombe: !!SV.drop };
        if (cherches > 24 || SV.drop) fail('largage sans chemin : ' + JSON.stringify(out.largageSansChemin));
        if (c.left > 0) survDropEnd(c);
        SV.drop = null;
      }

      // ---------- FLASH ----------
      hold(); SV.wave = 1;
      const F = new V3(0, groundHeight(0, 18, 2, 0.3), 18), lat = [-1.6, -0.8, 0, 0.8, 1.6], dist = [4, 5, 6, 7, 8];
      const spawn5 = () => lat.map((s, i) => {
        const x = F.x + s, z = F.z + dist[i], q = zombieSpawn('shambler', x, z, Math.atan2(-(F.x - x), -(F.z - z)));
        if (q) { q.zSpd = 1.45; q.zTgt = E; q.zLostT = MATCH.time; q.zs = 'hunt'; q.zRepT = 0; }
        return q;
      }).filter(Boolean);
      const place = () => { E.pos.set(0, groundHeight(0, 6, 2, 0.3), 6); E.vel.set(0, 0, 0); };
      const moved = (zs, P) => zs.map((q, i) => r2(hyp(q.pos.x - P[i][0], q.pos.z - P[i][1])));
      // témoin : sans flash, ils avancent
      place(); let zs = spawn5(); run(0.7); let P0 = zs.map((q) => [q.pos.x, q.pos.z]); run(1.0);
      const temoin = moved(zs, P0);
      // la flash, en pleine marche
      hold(); place(); zs = spawn5(); run(0.7); P0 = zs.map((q) => [q.pos.x, q.pos.z]);
      hits = 0; flashBang(F, E);
      const forces = zs.map((q) => r2(q.zBlind)), chancelle = zs.map((q) => r2(q.zStag)), hitsFlash = hits;
      run(1.0); const s1 = moved(zs, P0); run(1.5); const s25 = moved(zs, P0);
      const nan = [];
      for (const q of ZOMBIES) { for (const k in q) if (typeof q[k] === 'number' && Number.isNaN(q[k])) nan.push(k); for (const v of [q.pos, q.vel]) if (!Number.isFinite(v.x + v.y + v.z)) nan.push('pos/vel'); }
      out.flash = { morts: zs.length, temoin, eblouis: forces, chancelle, premiereSeconde: s1, en25s: s25, croix: hitsFlash, nan: [...new Set(nan)] };
      if (zs.length !== 5) fail('flash : ' + zs.length + ' morts posés sur 5');
      if (temoin.filter((d) => d > 0.6).length < 4) fail('flash : le témoin n’avance pas (' + temoin.join(', ') + ' m en 1 s)');
      if (forces.some((b) => !(b > 1.5)) || chancelle.some((s) => !(s >= 0.6 && s <= 1.0))) fail('flash : éblouissement ou chancellement hors des bornes : ' + JSON.stringify({ forces, chancelle }));
      if (s1.some((d) => d >= 0.5)) fail('flash : un mort avance de ' + Math.max(...s1) + ' m dans la première seconde');
      if (s25.some((d) => d >= 1.5)) fail('flash : un mort avance de ' + Math.max(...s25) + ' m en 2,5 s');
      if (nan.length) fail('flash : champs NaN sur un mort : ' + out.flash.nan.join(', '));
      if (!(hitsFlash >= 1)) fail('flash : pas de croix de touche pour des morts éblouis');
      // l'odorat : ébloui, un mort à moins de 7 m du joueur le garde pour cible ; un autre, à plus de 7 m, le perd (il ne voit plus)
      hold(); place();
      const F3 = new V3(0, groundHeight(0, 8.5, 2, 0.3), 8.5), nez = zombieSpawn('shambler', 0, 10, 0), loin = zombieSpawn('shambler', 1.5, 16, 0);
      for (const q of [nez, loin]) if (q) { q.zSpd = 1.45; q.zTgt = E; q.zLostT = MATCH.time; q.zs = 'hunt'; q.zRepT = 0; }
      flashBang(F3, E); const b0 = [nez, loin].map((q) => (q ? r2(q.zBlind) : null));
      run(1.0);
      const od = (q) => ({ cible: q.zTgt === E, distance: r2(hyp(q.pos.x - E.pos.x, q.pos.z - E.pos.z)), reste: r2(q.zBlind) });
      out.odorat = { eblouis: b0, pres: nez ? od(nez) : null, loin: loin ? od(loin) : null };
      if (!nez || !loin) fail('odorat : morts non posés');
      else {
        if (!(b0[0] > 0) || !(out.odorat.loin.reste > 0)) fail('odorat : la flash n’éblouit pas assez les deux morts, l’essai ne dit rien ' + JSON.stringify(out.odorat));
        if (!out.odorat.pres.cible) fail('odorat : ébloui à moins de 7 m, le mort perd le joueur ' + JSON.stringify(out.odorat));
        if (out.odorat.loin.cible) fail('odorat : ébloui à plus de 7 m, le mort garde le joueur ' + JSON.stringify(out.odorat));
      }
      // les derniers morts d'une vague (survStragglers donne au mort sans proie le vivant le plus proche) : ébloui à 18 m du joueur, il n'en
      // reçoit pas, sans quoi il la perdait à l'image suivante (hors de l'odeur) et cherchait un chemin à chaque image ; ébloui fini, il la reçoit
      hold(); place();
      const der = zombieSpawn('shambler', 0, 24, 0);
      if (!der) fail('derniers morts : mort non posé');
      else {
        der.zSpd = 1.45; der.zTgt = E; der.zLostT = MATCH.time; der.zs = 'hunt'; der.zRepT = 0;
        SV.phase = 'wave'; SV.wave = 3; SV.comp = survWaveComp(3); SV.brutes = 0; SV.toSpawn = 0; SV.fewT = 20;
        flashBang(F, E); const b1 = r2(der.zBlind);
        let plans = 0; const zp = zombiePlan; window.zombiePlan = function (e, ...a) { if (e === der) plans++; return zp.call(this, e, ...a); };
        try { run(1.0); } finally { window.zombiePlan = zp; }
        out.derniers = { ebloui: b1, chemins1s: plans, cibleEbloui: der.zTgt === E };
        for (let i = 0; i < 120 && der.zBlind > 0; i++) run(1 / 30);
        run(0.2); out.derniers.cibleApres = der.zTgt === E;
        if (!(b1 > 1.2)) fail('derniers morts : la flash n’éblouit pas assez le mort, l’essai ne dit rien ' + JSON.stringify(out.derniers));
        if (plans > 4 || out.derniers.cibleEbloui) fail('derniers morts : ébloui, le mort reçoit une proie qu’il perd aussitôt (' + plans + ' chemins cherchés en 1 s) ' + JSON.stringify(out.derniers));
        if (!out.derniers.cibleApres) fail('derniers morts : ébloui fini, le mort ne reçoit plus de proie ' + JSON.stringify(out.derniers));
      }
      SV.fewT = 0;
      // une flash qui n'éblouit personne : des morts à 14-16 m, de dos (face à la maison)
      hold(); E.pos.set(0, 0, 3); E.vel.set(0, 0, 0);
      const F2 = new V3(0, groundHeight(0, 24, 2, 0.3), 24), dos = [-1.2, 0, 1.2].map((s, i) => zombieSpawn('shambler', s, 9.5 - i * 0.5, 0)).filter(Boolean);
      const vue = dos.map((q) => lineClear(entEye(q, new V3()), new V3(F2.x, F2.y + 0.15, F2.z)));
      hits = 0; flashBang(F2, E);
      out.flashVide = { morts: dos.length, distance: dos.map((q) => r2(q.pos.distanceTo(F2))), vue, croix: hits, eblouis: dos.filter((q) => q.zBlind > 0).length };
      if (vue.filter(Boolean).length < 2) fail('flash vide : les morts ne voient pas la grenade, l’essai ne dit rien (' + vue.join(',') + ')');
      if (hits) fail('flash vide : la croix de touche alors que personne n’est ébloui');
      if (out.flashVide.eblouis) fail('flash vide : ' + out.flashVide.eblouis + ' mort(s) ébloui(s) de dos à 14 m');
      hold();
      window.hudMsg = hm; window.hitFeedback = hf;
      return out;
    }, [lang, NOMS, PHRASE]);
    const errs = logs.filter((l) => l.includes('pageerror'));
    if (errs.length) R.fails.push(lang + ' : erreurs dans la page : ' + errs.slice(0, 3).join(' | '));
    out[lang] = R; fails.push(...R.fails); delete R.fails;
    await browser.close();
  }
  console.log(JSON.stringify(out, null, 1));
  if (fails.length) { console.log('ÉCHEC :\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('survie en équipe : rien à signaler');
})().catch((e) => { console.error(e); console.log('ÉCHEC : exception'); process.exit(1); });
