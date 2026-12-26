/* Contrôle de ce que le combat dit au joueur (6.5.0) : node combat.js [page=dist/breachline.html] [dossier de captures]
   Partie solo pilotée par matchTick, sur Khamsin :
   - tirage des armes des bots (botArmForMap) : par équipes, les mêmes familles rang par rang dans les deux camps, au plus un tireur d'élite par camp sur une carte
     moyenne ; en match à mort, chacun le sien ;
   - bandes des ennemis (bandGlow) : une lumière propre pour l'ennemi, selon la carte, aucune pour l'allié ;
   - arc du coup reçu : une explosion montre le souffle et non le lanceur, ma propre grenade a son arc, une balle montre le tireur, un ordre de distance compris ;
   - grenade proche : rouge pour l'ennemie, ambre pour la mienne (mais pas à l'instant du lancer), rien pour un fumigène, la frag avant la flash ;
   - arme vide, réserve comprise : la touche et le nom de l'autre arme, presser la détente y passe ; les deux vides : le conseil, sans changer d'arme ; un bot à
     sec ne touche pas à l'arme du joueur ;
   - vitesse du regard en lunette (scopeMul) : pour le fusil de précision seulement, à la souris et à la manette ;
   - silencieux : l'ennemi qui tire n'est sur la mini-carte qu'à moins de 12 m ;
   - course en bascule (kbRun) : un appui la lance, un autre l'arrête, s'arrêter, viser ou tirer aussi, s'accroupir également ; l'appui compte dès que
     l'on ne vise plus en lunette ; touche tenue : comme avant ; une touche lâchée pendant la killcam ne reste pas tenue ;
   - tir automatique au doigt : devant l'ennemi, une arme vide cède la place à l'autre, une seule fois ; série suivante annoncée seulement si elle n'est
     pas déjà prête ;
   - killcam au choix ; éclairs réduits : un éblouissement gris sombre aussi couvrant ;
   - domination : la lettre d'un point hors de la vue reste au bord, sans saut quand on tourne sur soi, avec sa flèche du bon côté ; sur la mini-carte aussi ;
   - réticule : liseré net, taille qui suit le HUD ; options : les rangées nouvelles, leurs valeurs en entier. */
const path = require('path'), fs = require('fs');
const { openGame } = require('./common');
const fails = [], OUT = process.argv[3]; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const ok = (c, msg, extra) => { console.log((c ? 'ok    ' : 'ECHEC ') + msg + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!c) fails.push(msg); };
(async () => {
  const { browser, page, logs } = await openGame({ page: process.argv[2] || process.env.PAGE, w: 1280, h: 720, settings: { quality: 'low', map: 'sable', mode: 'tdm', lang: process.env.LANGUE || 'fr' }, noHdri: true });
  const E = (f, a) => page.evaluate(f, a);
  // ---------- outils dans la page ----------
  await E(() => {
    LOCK.fallback = true; GPUX.halt = true; startMatch({}); const me = PL.ent;
    window.B = {
      foes: () => entities.filter((x) => !x.isPlayer && !allied(x, me) && !x.off), mates: () => entities.filter((x) => !x.isPlayer && allied(x, me) && !x.off),
      // tous les bots hors jeu, sauf ceux qu'on pose
      park() { for (const b of entities) if (!b.isPlayer) { b.alive = false; b.respawnT = Infinity; b.model.root.visible = false; } },
      put(b, x, z) { b.alive = true; b.health = 100; b.protT = 0; b.pos.set(x, groundHeight(x, z, 1), z); b.respawnT = Infinity; b.arms = b.arms || makeArms([b.weapon.id], 60); },
      stand(x, z, yaw) { me.alive = true; me.health = 100; me.protT = 0; me.pos.set(x, groundHeight(x, z, 1), z); me.vel.set(0, 0, 0); PL.yaw = me.yaw = yaw; PL.pitch = me.pitch = 0; },
      // un endroit dégagé à r mètres dans les quatre directions
      open(r) {
        for (let k = 0; k < 4000; k++) {
          const id = Math.floor(Math.random() * NAV.count), x = NAV.nx[id], y = NAV.ny[id], z = NAV.nz[id]; if (y > 0.4 || y < -0.2) continue;
          const o = new V3(x, y + 1.1, z); let good = true;
          for (let i = 0; i < 8 && good; i++) { const a = (i / 8) * TAU, p = new V3(x + Math.cos(a) * r, y + 1.1, z + Math.sin(a) * r); good = lineClear(o, p) && lineClear(new V3(x, y + 0.4, z), new V3(p.x, y + 0.4, p.z)) && Math.abs(groundHeight(p.x, p.z, y + 1) - y) < 0.3; }
          if (good) return { x, z };
        }
        return null;
      },
      dirOf() { const k = PL.dmgInd[PL.dmgInd.length - 1]; if (!k) return null; const dx = k.x - me.pos.x, dz = k.z - me.pos.z, l = Math.hypot(dx, dz); return { x: +(dx / l).toFixed(2), z: +(dz / l).toFixed(2), d: +l.toFixed(1) }; },
      run(n, dt = 1 / 60) { for (let i = 0; i < n; i++) { MATCH.timeLeft = 600; matchTick(dt, false); } },
      gun(i, id, mag, res) { const w = PL.weapons[i]; w.def = WEAPONS[id]; w.mag = mag; w.reserve = res; },
    };
    B.park();
  });

  // ---------- armes des bots ----------
  const arms = await E(() => {
    const ST = MATCH.mode, cats = (t) => entities.filter((b) => !b.isPlayer && !b.isRemote && !b.isZombie && b.team === t).map((b) => b.weapon.cat), out = { pareil: 0, n: 60, sn: 0, armes: new Set(), ffaPareil: 0 };
    for (let i = 0; i < out.n; i++) { MATCH.mode = 'tdm'; botArmForMap(); const a = cats(0), b = cats(1), m = Math.min(a.length, b.length); if (a.slice(0, m).join() === b.slice(0, m).join()) out.pareil++; for (const L of [a, b]) out.sn = Math.max(out.sn, L.filter((c) => c === 'sniper').length); for (const x of entities) if (!x.isPlayer) out.armes.add(x.weapon.id); }
    for (let i = 0; i < out.n; i++) { MATCH.mode = 'ffa'; botArmForMap(); const a = cats(0), b = cats(1), m = Math.min(a.length, b.length); if (a.slice(0, m).join() === b.slice(0, m).join()) out.ffaPareil++; }
    MATCH.mode = ST; botArmForMap(); out.armes = out.armes.size; return out;
  });
  ok(arms.pareil === arms.n, 'par équipes, les deux camps ont les mêmes familles d\'armes', arms); ok(arms.sn <= 1 && arms.armes >= 9, 'un tireur d\'élite par camp au plus, des armes toujours variées', { sn: arms.sn, armes: arms.armes });
  ok(arms.ffaPareil < arms.n / 4, 'en match à mort, chacun son tirage', arms.ffaPareil);

  // ---------- bandes ----------
  const glow = await E(() => { const e = soldierMaterial(SKIN_IDS[0], 1).userData.skU, a = soldierMaterial(SKIN_IDS[0], 0).userData.skU, k = CURMAP.id, r = { sable: e.glow.value, ami: a.glow.value }; CURMAP.id = 'meltem'; bandGlowMap(); r.meltem = e.glow.value; r.amiMeltem = a.glow.value; CURMAP.id = k; bandGlowMap(); r.retour = e.glow.value; return r; });
  ok(glow.sable === 1 && glow.retour === 1 && glow.meltem > 0.2 && glow.meltem < 0.7 && glow.ami === 0 && glow.amiMeltem === 0, 'bandes des ennemis : leur lumière suit la carte, rien pour les alliés', glow);

  // ---------- arc du coup reçu ----------
  const arc = await E(() => {
    const me = PL.ent, o = B.open(5), f = B.foes()[0], out = {}; B.stand(o.x, o.z, 0); B.put(f, o.x, o.z + 30);
    const boom = (dx, dz, owner) => { PL.dmgInd = []; me.health = 100; explode(new V3(o.x + dx, me.pos.y + 0.1, o.z + dz), owner, 'Frag', 6, 60); return B.dirOf(); };
    out.devant = boom(0, -3, f); out.gauche = boom(-3, 0, f); out.mienne = boom(3, 0, me);
    PL.dmgInd = []; me.health = 100; B.put(f, o.x + 20, o.z); applyDamage(me, 20, f, 'M4A1', false, new V3(-1, 0, 0)); out.balle = B.dirOf();
    PL.dmgInd = []; me.health = 100; applyDamage(me, 20, f, 'x', false, new V3(0, 0, 1), new V3(o.x, 1, o.z - 12)); out.lieu = B.dirOf();
    PL.dmgInd = []; me.health = 100; applyDamage(me, 20, me, 'x', false, null); out.sans = B.dirOf(); me.health = 100; B.park(); return out;
  });
  ok(arc.devant && arc.devant.z < -0.9, 'explosion devant, lanceur derrière : l\'arc est devant', arc.devant); ok(arc.gauche && arc.gauche.x < -0.9, 'explosion à gauche : l\'arc est à gauche', arc.gauche);
  ok(arc.mienne && arc.mienne.x > 0.9, 'ma propre grenade a son arc', arc.mienne); ok(arc.balle && arc.balle.x > 0.98 && Math.abs(arc.balle.d - 20) < 1, 'une balle : le tireur, à sa distance', arc.balle);
  ok(arc.lieu && arc.lieu.z < -0.98, 'un lieu donné (hélicoptère, tourelle) reste celui-là', arc.lieu); ok(!arc.sans, 'un coup sans direction ni auteur (chute) : pas d\'arc', arc.sans);

  // ---------- grenade proche ----------
  const nade = await E(() => {
    const me = PL.ent, o = B.open(5), f = B.foes()[0], m = B.mates()[0]; B.stand(o.x, o.z, 0); B.put(f, o.x, o.z + 40);
    const see = (list) => { for (const n of NADES) scene.remove(n.mesh); NADES.length = 0; for (const [ow, type, dx, dz, age] of list) { spawnNade(ow, new V3(o.x + dx, me.pos.y + 0.2, o.z + dz), new V3(), 3, type); NADES[NADES.length - 1].age = age; } updateHud(1 / 60); const w = $('nadeWarn'); return { on: w.classList.contains('on') && getComputedStyle(w).opacity !== '0', mine: w.classList.contains('mine'), a: Math.round(parseFloat(w.style.getPropertyValue('--a')) * 57.3) }; };
    const r = { ennemie: see([[f, 'frag', 0, -4, 1]]), fumigene: see([[f, 'smoke', 0, -4, 1]]), mienne: see([[me, 'frag', 4, 0, 1]]), lancer: see([[me, 'frag', 0, -1, 0.1]]), alliee: see([[m, 'frag', 0, -4, 1]]), deux: see([[f, 'flash', -3, 0, 1], [f, 'frag', 5, 0, 1]]), flash: see([[f, 'flash', -3, 0, 1]]) };
    see([]); B.park(); return r;
  });
  ok(nade.ennemie.on && !nade.ennemie.mine && nade.ennemie.a === 0, 'frag ennemie devant : rouge, vers elle', nade.ennemie); ok(!nade.fumigene.on, 'un fumigène ne prévient pas', nade.fumigene);
  ok(nade.mienne.on && nade.mienne.mine && nade.mienne.a === 90, 'la mienne à droite : ambre', nade.mienne); ok(!nade.lancer.on, 'pas à l\'instant où elle quitte la main', nade.lancer);
  ok(!nade.alliee.on, 'celle d\'un allié ne blesse pas : rien', nade.alliee); ok(nade.deux.on && nade.deux.a === 90, 'une flash et une frag : la frag d\'abord', nade.deux); ok(nade.flash.on && nade.flash.a === -90, 'une flash seule prévient', nade.flash);

  // ---------- arme vide ----------
  const dry = await E(() => {
    const me = PL.ent, o = B.open(4); B.stand(o.x, o.z, 0); giveLoadout(); B.run(90); PL.noFireT = 0; const out = {}, hint = () => ({ op: $('reloadHint').style.opacity, t: $('reloadHint').textContent, r: $('reloadHint').classList.contains('empty') });
    B.gun(0, 'm4', 0, 0); B.gun(1, 'm9', 15, 60); PL.cur = 0; me.arms.autoReload = 0; B.run(2); out.une = hint();
    // un bot à sec qui presse la détente : l'arme du joueur ne bouge pas
    const b = B.mates()[0]; B.put(b, o.x + 1, o.z); b.arms = makeArms(['m4'], 60); b.input = makeInput(); const w = armsW(b); w.mag = 0; w.reserve = 0; b.arms.fireCd = 0; b.input.fire = b.input.firePressed = true; ctlWeapon(b, 1 / 60, MATCH.time); out.bot = [PL.cur, me.arms.switching > 0]; B.park();
    PL.queued = true; B.run(1); PL.queued = false; out.lance = me.arms.switching > 0 || PL.cur === 1; B.run(60); out.cur = PL.cur; out.nom = curW().def.name; out.apres = hint();
    B.gun(0, 'm4', 0, 0); B.gun(1, 'm9', 0, 0); B.run(2); out.deux = hint(); PL.queued = true; B.run(1); PL.queued = false; B.run(40); out.reste = PL.cur;
    B.gun(0, 'm4', 5, 60); PL.cur = 0; B.run(2); out.charge = hint(); B.gun(0, 'm4', 30, 60); B.run(2); out.plein = hint(); return out;
  });
  ok(dry.une.op === '1' && dry.une.r && /M9/.test(dry.une.t), 'arme vide : l\'autre arme et sa touche, en rouge', dry.une); ok(dry.bot[0] === 0 && !dry.bot[1], 'un bot à sec ne change pas l\'arme du joueur', dry.bot);
  ok(dry.lance && dry.cur === 1 && dry.nom === 'M9', 'presser la détente passe à l\'autre arme', [dry.lance, dry.cur, dry.nom]); ok(dry.apres.op === '0', 'l\'invite s\'efface', dry.apres);
  ok(dry.deux.op === '1' && dry.deux.r && dry.reste === 1, 'les deux vides : le conseil, sans changer d\'arme', [dry.deux, dry.reste]); ok(dry.charge.op === '1' && dry.charge.r === false && dry.plein.op === '0', 'le rappel de rechargement est inchangé', [dry.charge, dry.plein]);

  // ---------- lunette ----------
  const scope = await E(() => {
    const me = PL.ent, o = B.open(3); B.stand(o.x, o.z, 0); const keep = Settings.scopeMul, turn = (id, mul) => { Settings.scopeMul = mul; B.gun(0, id, 5, 5); PL.cur = 0; VM.ads = 1; const y = PL.yaw; mouseDX = 200; mouseDY = 0; updatePlayer(0.0001, MATCH.time); return Math.abs(PL.yaw - y); };
    const pad = (id, mul) => { Settings.scopeMul = mul; B.gun(0, id, 5, 5); VM.ads = 1; PAD.lx = 1; PAD.ly = 0; const y = PL.yaw; padLook(0.01); PAD.lx = 0; return Math.abs(PL.yaw - y); };
    const f = camera.fov, r = { l96: +(turn('l96', 0.6) / turn('l96', 1)).toFixed(2), m4: +(turn('m4', 0.6) / turn('m4', 1)).toFixed(2), padL96: +(pad('l96', 0.6) / pad('l96', 1)).toFixed(2), padM4: +(pad('m4', 0.6) / pad('m4', 1)).toFixed(2), defaut: keep, fov: f };
    Settings.scopeMul = keep; VM.ads = 0; B.gun(0, 'm4', 30, 60); return r;
  });
  ok(Math.abs(scope.l96 - 0.6) < 0.03 && scope.m4 === 1 && Math.abs(scope.padL96 - 0.6) < 0.03 && scope.padM4 === 1, 'visée en lunette : 60 % au fusil de précision, rien pour les autres, à la souris et à la manette', scope);

  ok(scope.defaut === 1, 'joueur connu : sa lunette garde sa vitesse d\'avant (60 % pour un nouveau joueur, accueil.js)', scope.defaut);

  // ---------- silencieux ----------
  const quiet = await E(() => {
    const me = PL.ent, o = B.open(3), f = B.foes()[0], out = {}; B.stand(o.x, o.z, 0); const sil = Object.keys(ATT).find((a) => ATT[a].flags && ATT[a].flags.silent) || 'sil', D = { ...WEAPONS.m4, silent: true };
    const fire = (def, d) => { B.put(f, o.x, o.z - d); f.arms = makeArms([def], 60); f.lastShotT = -9; ctlShoot(f, MATCH.time); return [f.shotQuiet, shotSeen(f, me, 1.4)]; };
    out.loin = fire(WEAPONS.m4, 25); out.loinSil = fire(D, 25); out.presSil = fire(D, 9); B.park(); return out;
  });
  ok(quiet.loin.join() === 'false,true' && quiet.loinSil.join() === 'true,false' && quiet.presSil.join() === 'true,true', 'un tir au silencieux ne se voit sur la mini-carte que de près', quiet);

  // ---------- course ----------
  const run = await E(() => {
    const me = PL.ent, o = B.open(6), keep = Settings.kbRun, out = {}, clr = () => { for (const k in KEYS) KEYS[k] = false; PL.adsWant = PL.held = false; }, tap = () => { KEYS.ShiftLeft = true; B.run(2); KEYS.ShiftLeft = false; }, go = (y) => { clr(); B.stand(o.x, o.z, y); PL.runOn = false; B.run(5); };
    PL.noFireT = 0; Settings.kbRun = 'toggle';
    go(0); KEYS.KeyW = true; tap(); B.run(20); out.lance = PL.sprinting; tap(); B.run(12); out.arret = PL.sprinting;
    go(1.5); KEYS.KeyW = true; tap(); B.run(15); KEYS.KeyW = false; B.run(8); KEYS.KeyW = true; B.run(15); out.immobile = PL.sprinting;
    go(3); tap(); B.run(10); KEYS.KeyW = true; B.run(15); out.avant = PL.sprinting; // demandée à l'arrêt, elle part au premier pas
    go(4.5); KEYS.KeyW = true; tap(); B.run(15); PL.adsWant = true; B.run(15); PL.adsWant = false; B.run(20); out.vise = PL.sprinting;
    go(0); KEYS.KeyW = true; tap(); B.run(15); B.gun(0, 'm4', 30, 60); PL.held = true; B.run(20); out.tir = curW().mag < 30; PL.held = false; B.run(15); out.apresTir = PL.sprinting;
    // glissade, Ctrl gardé : il reste accroupi ; C sans élan : accroupi, la course s'arrête ; en lunette, l'appui ne compte pas tant que l'on vise, il compte dès qu'on lâche la visée
    go(0); KEYS.KeyW = true; tap(); B.run(25); const wasRun = PL.sprinting; onKey({ code: 'ControlLeft', preventDefault() {} }, true); B.run(3); out.glisse = [wasRun, me.slideT > 0]; B.run(110); out.apresGlisse = [me.crouch, PL.sprinting]; onKey({ code: 'ControlLeft', preventDefault() {} }, false); B.run(20); out.ctrlLache = [me.crouch, PL.sprinting];
    go(1.5); PL.crouchToggle = false; KEYS.KeyW = true; tap(); onKey({ code: 'KeyC', preventDefault() {} }, true); onKey({ code: 'KeyC', preventDefault() {} }, false); B.run(25); out.accroupi = [PL.crouchToggle, PL.runOn]; PL.crouchToggle = false;
    go(3); B.gun(0, 'l96', 5, 5); PL.cur = 0; PL.adsWant = true; B.run(40); const zoom = VM.ads; tap(); out.souffle = [zoom > 0.9, PL.runOn]; B.run(2); PL.adsWant = false; KEYS.KeyW = true; tap(); out.lunetteLachee = PL.runOn; out.zoomEncore = VM.ads > 0.5; B.run(20); B.gun(0, 'm4', 30, 60);
    // visée en bascule : en lunette, Maj retient le souffle ; avec une autre arme, il range la visée et court
    const maj = (t) => dispatchEvent(new KeyboardEvent(t, { code: 'ShiftLeft' })), tog = Settings.adsToggle; Settings.kbRun = 'hold'; Settings.adsToggle = true; go(3); B.gun(0, 'l96', 5, 5); PL.cur = 0; PL.adsWant = true; B.run(40); PL.breath = 1; maj('keydown'); B.run(3); out.bascule = [PL.adsWant, !!PL.holding]; maj('keyup'); B.run(2);
    B.gun(0, 'm4', 30, 60); PL.adsWant = true; B.run(20); maj('keydown'); B.run(2); out.bascule.push(PL.adsWant); maj('keyup'); Settings.adsToggle = tog;
    Settings.kbRun = 'hold'; go(1.5); KEYS.KeyW = true; KEYS.ShiftLeft = true; B.run(15); out.tenue = PL.sprinting; KEYS.ShiftLeft = false; B.run(10); out.lache = PL.sprinting; clr(); Settings.kbRun = keep; return out;
  });
  ok(run.lance && !run.arret && !run.immobile && run.avant && !run.vise && run.tir && !run.apresTir, 'course en bascule : un appui la lance, un autre, l\'arrêt, la visée et le tir l\'arrêtent', run); ok(run.tenue && !run.lache, 'touche tenue : comme avant', [run.tenue, run.lache]);
  ok(run.glisse.join() === 'true,true' && run.apresGlisse.join() === 'true,false' && run.ctrlLache.join() === 'true,false', 'course en bascule, glissade avec Ctrl gardé : il reste accroupi, puis aussi (C ou Maj le relèvent)', [run.glisse, run.apresGlisse, run.ctrlLache]);
  ok(run.bascule.join() === 'true,true,false', 'visée en bascule : en lunette, Maj retient le souffle sans ranger l\'arme ; ailleurs il la range pour courir', run.bascule);
  ok(run.accroupi.join() === 'true,false', 'course en bascule, C avant d\'avoir pris de l\'élan : accroupi, plus de course', run.accroupi); ok(run.souffle.join() === 'true,false' && run.lunetteLachee === true && run.zoomEncore, 'en lunette, Maj retient le souffle ; dès qu\'on ne vise plus, sans attendre la fin du geste, il lance la course', [run.souffle, run.lunetteLachee, run.zoomEncore]);
  const touches = await E(() => { const st = MATCH.state; KEYS.KeyW = true; MATCH.state = 'killcam'; onKey({ code: 'KeyW', preventDefault() {} }, false); const r = KEYS.KeyW; KEYS.KeyW = false; MATCH.state = st; return r; });
  ok(touches === false, 'touche lâchée pendant la killcam : elle ne reste pas tenue', touches);
  const auto = await E(() => {
    const me = PL.ent, o = B.open(5), f = B.foes()[0], out = {}, tc = TOUCH.on, keep = Settings.tcAuto; B.stand(o.x, o.z, 0); B.put(f, o.x, o.z - 5); B.gun(0, 'm4', 0, 0); B.gun(1, 'm9', 15, 45); PL.cur = 0; PL.switching = 0; PL.noFireT = 0; PL.reload = null; PL.knifeOut = false; B.run(2); let n = 0; const real = window.quickSwap; window.quickSwap = function () { n++; return real(); };
    TOUCH.on = true; Settings.tcAuto = true; const T = { e: f, ang: 0.005, rad: 0.05, yaw: 0, pitch: 0 }; aimAutoFire({ ...T, ang: 0.2 }); out.aCote = n; for (let i = 0; i < 60; i++) { aimAutoFire(T); MATCH.timeLeft = 600; me.health = 100; f.health = 1e9; matchTick(1 / 60, false); } out.n = n; out.arme = curW().def.id;
    B.gun(1, 'm9', 0, 0); PL.cur = 0; PL.switching = 0; n = 0; for (let i = 0; i < 20; i++) aimAutoFire(T); out.rien = n; window.quickSwap = real; TOUCH.on = tc; Settings.tcAuto = keep; AIM.auto = false; PL.held = PL.queued = false; B.gun(0, 'm4', 30, 60); B.gun(1, 'm9', 15, 45); PL.cur = 0; B.park(); return out;
  });
  ok(auto.aCote === 0 && auto.n === 1 && auto.arme === 'm9' && auto.rien === 0, 'tir automatique, arme vide face à l\'ennemi : l\'autre arme, une seule fois ; rien si les deux sont vides', auto);
  const serie = await E(async () => {
    const me = PL.ent, f = B.foes()[0], id = PL.ksSel.slice().sort((a, b) => KSDEF[a].n - KSDEF[b].n)[0], keep = { ks: PL.ks, streak: me.streak }, L = [], real = window.xpPopup; window.xpPopup = (a, b) => { L.push([a, b]); };
    const go = async (ready) => { L.length = 0; PL.ks = ready ? { [id]: true } : {}; me.streak = KSDEF[id].n - 2; B.stand(me.pos.x, me.pos.z, 0); B.put(f, me.pos.x + 3, me.pos.z); killEnt(f, me, 'M4A1', false, new V3(0, 0, 1)); await new Promise((r) => setTimeout(r, 700)); return L.some((x) => x[0] === KSDEF[id].name); };
    const out = [await go(false), await go(true)];
    // deux éliminations d'affilée : la série est prête, plus rien à annoncer ; trois lignes déjà là : l'annonce attend qu'il y ait une place
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), f2 = B.foes()[1], nm = KSDEF[id].name; L.length = 0; PL.ks = {}; me.streak = KSDEF[id].n - 2; B.put(f, me.pos.x + 3, me.pos.z); B.put(f2, me.pos.x + 4, me.pos.z); killEnt(f, me, 'M4A1', false, new V3(0, 0, 1)); killEnt(f2, me, 'M4A1', false, new V3(0, 0, 1)); await w(1500); out.push(!!PL.ks[id], L.some((x) => x[0] === nm));
    window.xpPopup = real; $('xpbox').innerHTML = ''; await w(1800); PL.ks = {}; me.streak = KSDEF[id].n - 1; for (const t of ['un', 'deux', 'trois']) real(t, ''); ksNext(id, 4); await w(700); out.push($('xpbox').textContent); let vu = ''; for (let i = 0; i < 40 && !vu.includes(nm); i++) { await w(100); vu = $('xpbox').textContent; } out.push(vu.includes(nm));
    window.xpPopup = real; PL.ks = keep.ks; me.streak = keep.streak; B.park(); return out;
  });
  ok(serie[0] && !serie[1], 'série suivante : annoncée une élimination avant, pas quand elle est déjà prête', serie); ok(serie[2] && !serie[3], 'deux éliminations d\'affilée : la série est prête, on n\'annonce plus rien', serie); ok(serie[4] === 'undeuxtrois' && serie[5], 'trois lignes à l\'écran : l\'annonce attend, sans en chasser une', serie);

  // ---------- killcam ----------
  const kc = await E(() => {
    const me = PL.ent, o = B.open(4), f = B.foes()[0], out = {}, keep = Settings.killcam;
    for (const v of ['all', 'final', 'none']) { Settings.killcam = v; B.stand(o.x, o.z, 0); B.put(f, o.x, o.z - 10); KC.pending = null; killEnt(me, f, 'M4A1', false, new V3(0, 0, 1)); out[v] = [!!KC.pending, $('death').classList.contains('kcnext')]; KC.pending = null; spawnEntity(me); hideDeathScreen(); }
    Settings.killcam = keep; B.park(); return out;
  });
  ok(kc.all[0] && kc.all[1] && !kc.final[0] && !kc.final[1] && !kc.none[0], 'killcam : à chaque mort, ou seulement la dernière, ou jamais', kc);
  const fin = await E(() => {
    const out = {}, keep = Settings.killcam, f = B.foes()[0], real = window.startKillcam; let n = 0; const end = window.endMatch; window.startKillcam = () => { n++; return true; }; let ends = 0; window.endMatch = () => { ends++; };
    for (const v of ['all', 'final', 'none']) { Settings.killcam = v; n = ends = 0; MATCH.finalPending = { killer: f, victim: PL.ent, t: MATCH.time, info: '' }; finDone(); out[v] = [n, ends]; MATCH.finalPending = null; }
    window.startKillcam = real; window.endMatch = end; Settings.killcam = keep; MATCH.state = 'playing'; return out;
  });
  ok(fin.all.join() === '1,0' && fin.final.join() === '1,0' && fin.none.join() === '0,1', 'killcam finale : gardée, sauf « Jamais »', fin);

  // ---------- éblouissement ----------
  const soft = await E(async () => {
    const o = B.open(4), keep = Settings.softFlash, out = {}; B.stand(o.x, o.z, 0); B.run(2);
    const lum = async (s, f) => { Settings.softFlash = s; const U = FinalShader.uniforms; U.uSoftFlash.value = s ? 1 : 0; U.uFlash.value = f; U.uDamage.value = 0; composer.render(); const im = new Image(); im.src = renderer.domElement.toDataURL('image/png'); await im.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; let t = 0, lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; t += v; lo = Math.min(lo, v); hi = Math.max(hi, v); } return [Math.round(t / (d.length / 4)), Math.round(lo), Math.round(hi)]; };
    out.sans = await lum(false, 0); out.blanc = await lum(false, 1.05); out.gris = await lum(true, 1.05); FinalShader.uniforms.uFlash.value = 0; FinalShader.uniforms.uSoftFlash.value = 0;
    Settings.softFlash = false; PL.shake = 1; PL.suppress = 0; const sway = (s) => { Settings.softFlash = s; let m = 0; for (let i = 0; i < 40; i++) { PL.shake = 1; applyCamera(1 / 60, i / 60, false); m = Math.max(m, Math.abs(angDiff(camera.rotation.y, PL.yaw)) + Math.abs(camera.rotation.x - PL.pitch)); } PL.shake = 0; return m; };
    out.secousse = [+sway(false).toFixed(4), +sway(true).toFixed(4)]; Settings.softFlash = keep; return out;
  });
  ok(soft.blanc[1] > 240 && soft.gris[2] < 70 && soft.gris[2] - soft.gris[1] < 12, 'éblouissement : blanc, ou gris sombre aussi couvrant', soft); ok(soft.secousse[1] < soft.secousse[0] * 0.5, 'secousses réduites', soft.secousse);

  // ---------- réticule ----------
  const xh = await E(() => {
    const hud = $('hud'), r = {}, get = () => { const i = $('xhair').querySelector('.t'), l = $('xhair').querySelector('.l'), h = $('hitmarker').querySelector('i'), a = getComputedStyle(i), b = getComputedStyle(l), c = getComputedStyle(h); return { t: [a.width, a.height, a.left, a.top], l: [b.width, b.height, b.left, b.top], ombre: a.boxShadow, croix: [c.width, c.height, c.boxShadow] }; };
    const k = hud.style.getPropertyValue('--hud-k'); hud.style.setProperty('--hud-k', '1'); r.un = get(); hud.style.setProperty('--hud-k', '3'); r.grand = get(); hud.style.setProperty('--hud-k', k); return r;
  });
  const px = (s) => parseFloat(s); ok(px(xh.un.t[1]) === 11 && px(xh.un.t[0]) === 2 && px(xh.un.t[2]) === -1 && px(xh.un.t[3]) === -11, 'réticule à 720 lignes : 2 sur 11 pixels, centré', xh.un.t); ok(/0px 0px 0px 1px/.test(xh.un.ombre), 'liseré net d\'un pixel', xh.un.ombre);
  const xw = px(xh.grand.t[0]); ok(px(xh.grand.t[1]) >= 22 && px(xh.grand.t[1]) % 1 === 0 && xw >= 4 && xw % 2 === 0 && px(xh.grand.t[2]) === -xw / 2 && px(xh.grand.croix[0]) > 30, 'il grandit avec le HUD, en pixels entiers', [xh.grand.t, xh.grand.croix]);

  // ---------- domination ----------
  const dom = await E(async () => {
    Settings.mode = 'dom'; startMatch({}); B.park(); const me = PL.ent, out = { saut: 0, hors: 0, dedans: 0, cote: 0, dos: 0, visible: 0, pts: DOM.pts.length };
    const P = DOM.pts[0], a = NAV.count; let spot = null; for (let k = 0; k < 5000 && !spot; k++) { const i = Math.floor(Math.random() * a), d = Math.hypot(NAV.nx[i] - P.x, NAV.nz[i] - P.z); if (d > 18 && d < 26 && NAV.ny[i] < 0.5) spot = i; }
    B.stand(NAV.nx[spot], NAV.nz[spot], 0); B.run(1); let prev = null; const want = Math.atan2(-(P.x - me.pos.x), -(P.z - me.pos.z)); out.angles = [];
    for (let g = 0; g <= 360; g++) {
      PL.yaw = me.yaw = want + (g * Math.PI) / 180; camera.rotation.set(0, PL.yaw, 0); camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      const edge = domEdge(P.x, P.y + 3.4, P.z), x = _dv.x, y = _dv.y, z = _dv.z; if (prev) out.saut = Math.max(out.saut, Math.hypot(x - prev[0], y - prev[1])); prev = [x, y];
      if (edge) { out.hors++; if (Math.hypot(x / 0.9, y / 0.8) > 1.001) out.visible++; } else { out.dedans++; if (Math.abs(x) > 1 || Math.abs(y) > 1) out.visible++; }
      // on a tourné la tête de g degrés vers la gauche : le point est à droite, puis dans le dos, puis à gauche
      if (g === 90) out.angles.push(['droite', edge, +x.toFixed(2), Math.round(z * 57.3)]); if (g === 180) out.angles.push(['dos', edge, +y.toFixed(2), Math.round(Math.abs(z) * 57.3)]); if (g === 270) out.angles.push(['gauche', edge, +x.toFixed(2), Math.round(z * 57.3)]);
    }
    // la vraie mise à jour du HUD, une image par degré : la lettre glisse, et une fois au bord elle reste sous le score
    out.saut2 = out.haut = 0; for (const pitch of [0.35, 0, -0.6]) for (let g = 0, q = null; g <= 480; g++) {
      PL.yaw = me.yaw = want + (g * Math.PI) / 180; camera.rotation.set(pitch, PL.yaw, 0); camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); domHud(1 / 60);
      const m = /translate\((-?\d+)px, (-?\d+)px\)/.exec(P.el.style.transform), x = m[1] / VIEW.w * 2 - 1, y = 1 - m[2] / VIEW.h * 2; if (q) out.saut2 = Math.max(out.saut2, Math.hypot(x - q[0], y - q[1])); q = [x, y]; if (P.edge && P.em > 0.98) out.haut = Math.max(out.haut, y);
    }
    // classe, flèche, lettre de la mini-carte dans son cadre
    PL.yaw = me.yaw = want + Math.PI / 2; applyCamera(1 / 60, MATCH.time, false); camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); domHud(1 / 60);
    out.cls = P.el.className; out.op = P.el.style.opacity; out.a = P.el.style.getPropertyValue('--a');
    const G = CanvasRenderingContext2D.prototype, di = G.drawImage, at = []; G.drawImage = function (im) { const p = DOM.pts.find((q) => q.mmCv === im); if (p) { const m = this.getTransform(), k = this.canvas.width / 240; at.push([p.name, Math.round(m.e / k), Math.round(m.f / k)]); } return di.apply(this, arguments); };
    for (const y of [0, 1.1, 2.4, 4]) { PL.yaw = me.yaw = y; drawMinimap(); } G.drawImage = di; out.mm = at;
    // sur le point lui-même, regard ailleurs : rien au bord
    B.stand(P.x, P.z, 0); PL.pitch = me.pitch = -0.9; B.run(3); out.dessus = [P.el.className, P.el.style.opacity, P.n[0]]; PL.pitch = 0; return out;
  });
  ok(dom.saut < 0.16, 'repère d\'un point : aucun saut quand on tourne sur soi (part de la demi-largeur, par degré)', +dom.saut.toFixed(3)); ok(dom.visible === 0 && dom.hors > 180 && dom.dedans > 60, 'toujours sur l\'écran, au bord hors de la vue', { hors: dom.hors, dedans: dom.dedans, dehors: dom.visible }); ok(dom.saut2 < 0.16 && dom.haut > 0.52 && dom.haut < 0.6, 'dans le HUD, elle glisse vers le bord et reste sous le score', [+dom.saut2.toFixed(3), +dom.haut.toFixed(2)]);
  const A = Object.fromEntries(dom.angles.map((x) => [x[0], x.slice(1)]));
  ok(A.droite[0] && A.droite[1] > 0.6 && Math.abs(A.droite[2] - 90) < 25 && A.gauche[0] && A.gauche[1] < -0.6 && Math.abs(A.gauche[2] + 90) < 25 && A.dos[0] && A.dos[1] < -0.7 && A.dos[2] > 165, 'flèche à droite, dans le dos (en bas), à gauche', A);
  ok(/ edge/.test(dom.cls) && dom.op === '0.7' && /deg$/.test(dom.a), 'le HUD montre la lettre au bord', [dom.cls, dom.op, dom.a]);
  ok(dom.mm.length >= dom.pts * 4 && dom.mm.every(([, x, y]) => x >= 12 && x <= 228 && y >= 12 && y <= 228), 'les lettres restent dans la mini-carte', dom.mm.slice(0, 8)); ok(!/ edge/.test(dom.dessus[0]) || dom.dessus[1] === '0', 'sur le point, regard au sol : rien au bord', dom.dessus);

  // ---------- options ----------
  const opt = await E(() => {
    Settings.lang = Settings.lang; pauseGame(); const b = [...document.querySelectorAll('#pause button')].find((x) => x.dataset.pm === 'options'); if (b) b.click();
    const host = document.querySelector('#optPause') || document.querySelector('.orows'), rows = [...host.querySelectorAll('.orow')].map((r) => { const o = r.querySelector('output'), n = r.querySelector('span'); return { t: n ? n.firstChild && n.firstChild.textContent : '', s: n && n.querySelector('small') ? n.querySelector('small').textContent : '', v: o ? o.textContent : '', large: o ? o.scrollWidth - o.clientWidth : 0 }; });
    return rows;
  });
  const row = (re) => opt.find((r) => re.test(r.t)); console.log('  rangées', opt.length);
  ok(row(/^Sensibilité$/) && /cm$/.test(row(/^Sensibilité$/).v), 'sensibilité : la distance d\'un tour', row(/^Sensibilité$/)); ok(row(/^Champ de vision$/) && (row(/^Champ de vision$/).v.match(/°/g) || []).length === 2, 'champ de vision : vertical et horizontal', row(/^Champ de vision$/));
  ok(['Visée en lunette', 'Course au clavier', 'Killcam', 'Éclairs adoucis'].every((t) => opt.some((r) => r.t === t)), 'les rangées nouvelles sont là'); ok(opt.every((r) => r.large <= 1), 'aucune valeur coupée', opt.filter((r) => r.large > 1));
  if (OUT) { await E(() => { GPUX.halt = false; }); await page.screenshot({ path: path.join(OUT, 'options.png'), timeout: 180000 }).catch((e) => console.log('capture manquée', String(e).slice(0, 80))); }
  const err = logs.filter((l) => /pageerror/.test(l)); ok(!err.length, 'aucune erreur de page', err.length ? err : undefined);
  await browser.close();
  console.log(fails.length ? `\n${fails.length} échec(s)` : '\nTout est bon.'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
