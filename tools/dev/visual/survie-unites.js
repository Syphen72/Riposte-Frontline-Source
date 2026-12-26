/* Survie : la tourelle et le chien robot au milieu des morts (Breachline 6.3.1), les spécialités (6.4) : node survie-unites.js   (MAP=ferme ; la galerie par défaut)
   Jusqu'en 6.3.1, unitsBotsTick (08h-unites.js) prenait les morts pour des bots armés : dès qu'un mort voyait la tourelle ou le chien, armsW
   levait une erreur à chaque image, le reste de l'image sautait (en solo : écran figé, plus d'image rendue) jusqu'à la fin de l'unité, et
   la horde tuait le joueur. Ici, en vraie boucle de partie (matchTick, comme une image du jeu) :
   - TOURELLE : posée face à cinq morts qui avancent vers le joueur : aucune erreur, elle tire, des morts tombent ;
   - CHIEN : même chose avec le chien robot ;
   - IMAGES : la tourelle en plein tir, la boucle d'images du navigateur tourne trois secondes sans erreur ;
   - SPÉCIALITÉS (6.4, src/09ib-survie-equipe.js), dans une page en français puis dans une page en anglais : la classe 1 (Nettoyeur) est
     médecin, la 3 (Brèche) ingénieur, la 4 (Démolition) explosifs, la 0 et la 2 assaut (jusqu'en 6.3, la spécialité se lisait dans le nom
     traduit de la classe : jamais médecin ni ingénieur) ; l'ingénieur répare et remplit les objectifs en 0,6 fois le temps (survToolK) ; le
     médecin relève un équipier à terre en 1,8 s, un autre en 3 s (l'action entière : survUse, puis survActTick image par image) ; une classe
     personnalisée prend la spécialité de ses armes (pistolet-mitrailleur en principale : médecin ; fusil à pompe : ingénieur ;
     lance-roquettes dans l'une ou l'autre : explosifs ; le reste : assaut) ; la liste de l'équipe montre la sienne, dans la langue de la page.
   - RETOUR AU COMBAT (6.4.0, src/09ib-survie-retour.js), avec un joueur distant de banc (netMakeRemote) quand il en faut deux :
     RETOUR : à terre par un souffle du décor (DMG_WORLD) pendant la vague 4, il saigne jusqu'au bout et meurt du souffle (pas d'un mort) ;
     mort, il le reste pendant la vague (l'écran dit qu'il revient à la fin de la vague) ; la vague tenue, il est debout dès le début de la
     préparation de la vague 5 ;
     VOTE : préparation gelée (bancs), l'endroit (cloche ou sono) garde son leurre ; seul, un vote (l'action entière) met la préparation à 5 s
     et paie 10 points par seconde sautée ; à deux, le premier vote ne change rien (l'action dit le compte, s.rd porte son bit), le second
     (celui de l'invité, comme l'hôte le reçoit) met la préparation à 5 s et paie les deux (le distant par 'ss') ; ni leurre ni attente de
     leurre ; un vote de loin refusé ; un équipier à terre n'attend pas de vote ; une vague appelée clôt le vote jusqu'à la préparation
     suivante ; avec une carte à pic, rien à voter tant que la carte tirée n'est pas annoncée, puis l'appel ne saute que ce que permet la
     fin du pic (la préparation ne finit pas avant), l'annonce dit ce qu'il reste, un seul paiement, le vote clos (s.rd -2 : la vague appelée) jusqu'au départ ;
     DERNIER CARRÉ : seul, il vient quand la vie passe sous 25 pendant une vague (pas à 30, pas en préparation), une fois par vague ; morsure
     x0,7, survToolK x0,6, points x2, uDesat 0,35 et le bandeau ; il finit à 45 s, à la vague tenue, quand il tombe ; à deux, il vient
     quand l'autre est à terre (pas tous deux debout, pas en préparation), relever prend 0,6 fois le temps (1,8 s pour 3) et rapporte le
     double, il finit au relevé ; l'hôte à terre, c'est le distant qui le tient (s.ls) et son coup part réduit ('zb') ;
     HÔTE REMPLACÉ : un invité devenu hôte (aucune phase vue chez lui) garde le dernier carré qu'il recevait, où il en est, sans message de
     fin ; fini, il ne repart pas de 45 s ; en pleine vague, sans la composition de la vague (l'hôte seul la tenait), il fait sortir les
     morts qui restent, sans erreur ; l'élite d'une vague d'élite pas encore sortie, il la sait due d'après le paquet et la fait sortir, une
     fois ; l'élite en feu qu'il reprend garde l'allure du feu ; l'entrée de la Battue annoncée lui vient avec la carte (s.cs) ; la vague
     toute sortie quand l'hôte part, les derniers morts viennent quand même chercher les vivants (survComp) ; une vague déjà appelée
     (s.rd -2) le reste chez lui, le vote rouvre à la préparation suivante ; l'horloge des pics lui vient avec le paquet (s.sk) ; les
     brutes encore dues et le largage garanti tombé aussi (s.wb : il ne largue pas une seconde fois, le témoin sans largage largue dès la
     première image) ; la composition qu'il refait compte les vivants d'à présent, et la Battue, sa meute de coureurs ;
     l'élite rangée coincée qui ressort 2 s plus tard, il la fait ressortir, sa vie d'alors, son feu si c'est la lanterne ; passé
     la limite de vagues, le titre dit le numéro seul ;
     PERDUE À TERRE : seul, à terre sans adrénaline pendant une vague, la partie est perdue ; la suivante commence debout (il peut voter à
     la cloche ou à la sono) et sa vague 1 ne se perd pas d'emblée. */
const { openGame } = require('./common');
const MAP = process.env.MAP || 'galerie';
/* Les spécialités, dans la page (après startMatch) : { out, fails } */
const ROLES = () => {
  const out = { langue: LANG }, fails = [], fail = (m) => fails.push(LANG + ' : ' + m), E = PL.ent, r2 = (v) => Math.round(v * 100) / 100;
  const load0 = Settings.loadout, tools0 = SURV_RES.tools;
  const use = (i) => { Settings.loadout = i; giveLoadout(); return PL.classIdx; };
  // les cinq classes préconçues : leur spécialité tient à leur numéro (pas à leur nom, qui se traduit)
  const want = ['assault', 'medic', 'assault', 'engineer', 'demo'];
  out.preconcues = want.map((w, i) => { const k = use(i); return { classe: CLASSES[k].name, role: survRoleOf(E), nom: survRoleName(survRoleOf(E)) }; });
  out.preconcues.forEach((c, i) => { if (c.role !== want[i]) fail('classe ' + i + ' (' + c.classe + ') : ' + c.role + ' au lieu de ' + want[i]); });
  // l'ingénieur (Brèche) : survToolK x 0,6, avec ou sans la caisse à outils
  out.outils = [false, true].map((t) => { SURV_RES.tools = t; use(0); const a = survToolK(E); use(3); const b = survToolK(E); return { outils: t, assaut: r2(a), ingenieur: r2(b), rapport: r2(b / a) }; });
  for (const o of out.outils) if (Math.abs(o.rapport - 0.6) > 0.001) fail('ingénieur : survToolK x' + o.rapport + ' (outils : ' + o.outils + ')');
  SURV_RES.tools = tools0;
  // la liste de l'équipe montre la spécialité, dans la langue de la page
  use(1); out.equipe = survTeamHtml().replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!out.equipe.includes(LANG === 'en' ? 'Medic' : 'Médecin')) fail('liste de l’équipe sans la spécialité : ' + out.equipe);
  // le relevé : un équipier distant à terre posé devant soi, là où rien d'autre ne se fait ; l'action entière, image par image
  const spot = () => {
    const C = CURMAP.def.spawns.map((s) => [s[0], s[1]]);
    for (const r of [6, 10, 14, 18]) for (let a = 0; a < 12; a++) C.push([Math.cos((a / 12) * TAU) * r, Math.sin((a / 12) * TAU) * r]);
    for (const [x, z] of C) {
      const id = navNode(x, 0, z); if (id < 0) continue;
      const p = new V3(NAV.nx[id], NAV.ny[id], NAV.nz[id]);
      for (let k = 0; k < 4; k++) {
        const yaw = (k / 4) * TAU, q = new V3(p.x - Math.sin(yaw) * 0.7, p.y, p.z - Math.cos(yaw) * 0.7);
        E.pos.copy(p); E.vel.set(0, 0, 0); E.yaw = yaw;
        if (survActionAt(E) || Math.abs(groundHeight(q.x, q.z, p.y + 0.5, 0.2) - p.y) > 0.2 || !lineClear(new V3(p.x, p.y + 1, p.z), new V3(q.x, q.y + 1, q.z))) continue;
        return { p, q, yaw };
      }
    }
    return null;
  };
  const S = spot();
  if (!S) fail('aucun endroit sans action pour l’essai du relevé');
  else {
    out.releve = { ou: [r2(S.p.x), r2(S.p.y), r2(S.p.z)] };
    for (const [i, nm] of [[1, 'medecin'], [0, 'assaut']]) {
      use(i); E.pos.copy(S.p); E.vel.set(0, 0, 0); E.yaw = S.yaw; SACT.cur = null;
      const mate = { isRemote: true, alive: true, downed: true, off: false, name: 'Banc', team: E.team, peer: 'banc', health: 1, pos: S.q.clone() };
      entities.push(mate);
      try {
        const a = survActionAt(E), n0 = SVSTAT.revives; let t = 0;
        if (!a || a.k !== 'revive') fail(nm + ' : pas d’action pour relever (' + (a ? a.k : 'aucune') + ')');
        else {
          survUse();
          while (SVSTAT.revives === n0 && t < 6) { survActTick(1 / 30); t += 1 / 30; }
          out.releve[nm] = { duree: r2(t), annoncee: a.dur, releve: SVSTAT.revives > n0 };
        }
      } finally { entities.splice(entities.indexOf(mate), 1); SACT.cur = null; }
    }
    const m = out.releve.medecin, s = out.releve.assaut;
    if (!m || !m.releve || Math.abs(m.duree - 1.8) > 0.05) fail('médecin : relevé en ' + (m ? m.duree : '?') + ' s au lieu de 1,8 s');
    if (!s || !s.releve || Math.abs(s.duree - 3) > 0.05) fail('assaut : relevé en ' + (s ? s.duree : '?') + ' s au lieu de 3 s');
  }
  // une classe personnalisée (le premier emplacement, après les préconçues) : la spécialité de ses armes
  const C = CLASSES[PRESETS], keep = { p: C.primary, s: C.secondary }, idx = PL.classIdx;
  out.personnalisees = [['mp7', 'm9', 'medic'], ['vector', 'usp', 'medic'], ['rem870', 'm9', 'engineer'], ['aa12', 'glock18', 'engineer'], ['m4', 'rpg7', 'demo'], ['mp5', 'rpg7', 'demo'], ['ak47', 'm9', 'assault'], ['l96', 'deagle', 'assault']]
    .map(([p, s, w]) => { C.primary = p; C.secondary = s; PL.classIdx = PRESETS; return { armes: p + '+' + s, role: survRoleOf(E), attendu: w }; });
  C.primary = keep.p; C.secondary = keep.s; PL.classIdx = idx;
  for (const c of out.personnalisees) if (c.role !== c.attendu) fail('classe personnalisée ' + c.armes + ' : ' + c.role + ' au lieu de ' + c.attendu);
  Settings.loadout = load0; giveLoadout();
  return { out, fails };
};
/* Le retour au combat, dans la page (src/09ib-survie-retour.js) : { out, fails } */
const RETOUR = () => {
  const out = {}, fails = [], fail = (m) => fails.push('retour : ' + m), E = PL.ent, r2 = (v) => Math.round(v * 100) / 100;
  const run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f) f(); matchTick(1 / 30, false); } };
  let M = null;
  // le joueur distant de banc (hors ligne, rien ne le déplace ni ne le blesse : les coups des morts partent dans 'zb')
  const pair = (p) => { M = netMakeRemote('banc-pair', { t: E.team, n: 'Banc', s: [p.x, p.y, p.z, 0, 0, 0, 0, 0, 0, 1] }); return M; };
  const drop = () => { if (M) { netRemoveRemote(M); NET.remotes.delete(M.peer); M = null; } };
  const fresh = () => { drop(); LOCK.fallback = true; startMatch({}); SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null; SV.evT = 1e9; for (const z of ZOMBIES) zombieStow(z); E.health = 100; run(0.3); };
  // une vague qui dure : un mort encore à venir, qui ne vient pas
  // (sans carte de la nuit : les dormeurs, la meute ou le brouillard d'une carte tirée à la fin de la vague d'avant changeraient la vague que
  // le banc règle, 09ib-survie-cartes.js)
  const wave = (w) => { SVC.id = ''; SVC.show = false; SV.phase = 'wave'; SV.wave = w; SV.comp = survWaveComp(w); SV.toSpawn = 1; SV.spawnT = 1e9; SV.evT = 1e9; SV.horde = null; SV.dirty = true; };
  const low = (h) => () => { E.health = h; PL.lastDmgT = MATCH.time; };
  const banner = () => { const b = document.querySelector('#survHud .sv-ret'); return b && b.classList.contains('on') ? b.firstChild.textContent + ' | ' + b.lastChild.textContent : ''; };
  const blast = (d) => applyDamage(E, d, DMG_WORLD, NET_WSPECIAL.boom, false, new V3(0, 0.25, 1).normalize(), E.pos.clone());
  // l'endroit du vote, comme survie-leurres.js : au pupitre de la sono, à la corde de la cloche
  const S0 = LURE.sites[0];
  const atSite = () => {
    if (S0.k === 'pa') { E.pos.set(S0.x - 0.25, S0.y, S0.z); E.yaw = PL.yaw = -Math.PI / 2; } else { E.pos.set(S0.x - 0.6, S0.y, S0.z - 0.5); E.yaw = PL.yaw = Math.atan2(-(S0.x - E.pos.x), -(S0.z - E.pos.z)); }
    E.vel.set(0, 0, 0);
  };
  // un endroit sans autre action, un équipier posé 0,7 m devant (comme ROLES)
  const spot = () => {
    const C = CURMAP.def.spawns.map((s) => [s[0], s[1]]);
    for (const r of [6, 10, 14, 18]) for (let a = 0; a < 12; a++) C.push([Math.cos((a / 12) * TAU) * r, Math.sin((a / 12) * TAU) * r]);
    for (const [x, z] of C) {
      const id = navNode(x, 0, z); if (id < 0) continue;
      const p = new V3(NAV.nx[id], NAV.ny[id], NAV.nz[id]);
      for (let k = 0; k < 4; k++) {
        const yaw = (k / 4) * TAU, q = new V3(p.x - Math.sin(yaw) * 0.7, p.y, p.z - Math.cos(yaw) * 0.7);
        E.pos.copy(p); E.vel.set(0, 0, 0); E.yaw = yaw;
        if (survActionAt(E) || Math.abs(groundHeight(q.x, q.z, p.y + 0.5, 0.2) - p.y) > 0.2 || !lineClear(new V3(p.x, p.y + 1, p.z), new V3(q.x, q.y + 1, q.z))) continue;
        return { p, q, yaw };
      }
    }
    return null;
  };
  if (!S0) { fail('aucun endroit de leurre (cloche, sono) sur la carte'); return { out, fails }; }
  const evs = [], gives = [], msgs = [], kills = [], W = { netEvent, survGive, hudMsg, killEnt };
  netEvent = (ev, ent) => { evs.push(ev); return W.netEvent(ev, ent); };
  survGive = (by, n, fr) => { gives.push((by === E ? 'moi' : netIdOf(by)) + ' ' + Math.round(n)); return W.survGive(by, n, fr); };
  hudMsg = (t, ...r) => { msgs.push(t); return W.hudMsg(t, ...r); };
  killEnt = (v, a, w, ...r) => { if (v === E) kills.push({ decor: a === DMG_WORLD, arme: w }); return W.killEnt(v, a, w, ...r); };
  try {
    // ---- RETOUR : à terre par un souffle du décor pendant la vague 4, mort au bout du saignement, debout dès la préparation suivante ----
    fresh(); pair(new V3(E.pos.x + 1.5, E.pos.y, E.pos.z + 1.5)); wave(4); run(2);
    SURV_DOWN.self = 0; E.health = 5; blast(60);
    const down = SURV_DOWN.me && E.downed;
    SURV_DOWN.t = 0.05; run(0.2);
    const R1 = { aTerre: down, mort: !E.alive, coup: kills[0] || null, arme: $('deathWeap').textContent, carre: SVCARRE.who ? SVCARRE.who.name : null };
    run(3);
    R1.pendant = { vivant: E.alive, phase: SV.phase, ecran: $('deathBy').textContent, bandeau: banner() };
    // (la partie finie, une extraction réussie : plus de retour promis ; survSpectate seule, la phase remise aussitôt)
    { const ph = SV.phase; SV.phase = 'over'; survSpectate(1 / 30); R1.pendant.fini = $('deathBy').textContent; SV.phase = ph; }
    msgs.length = 0; SV.toSpawn = 0; run(0.1);
    R1.apres = { vivant: E.alive, phase: SV.phase, vague: SV.wave, prep: Math.round(SV.t), carre: SVCARRE.who ? SVCARRE.who.name : null, message: msgs.includes(_t('De retour parmi les vivants')) };
    out.retour = R1;
    if (!R1.aTerre || !R1.mort) fail('le souffle puis le saignement ne tuent pas le joueur : ' + JSON.stringify(R1));
    if (!R1.coup || !R1.coup.decor || R1.coup.arme !== NET_WSPECIAL.boom || R1.arme !== NET_WSPECIAL.boom) fail('mort au bout du saignement : ' + JSON.stringify(R1.coup) + ', écran ' + R1.arme + ' au lieu du souffle du décor');
    if (R1.carre !== 'Banc') fail('le dernier debout (le distant) ne tient pas le dernier carré : ' + R1.carre);
    if (R1.pendant.vivant || R1.pendant.phase !== 'wave') fail('mort pendant la vague : revenu avant la fin de la vague ' + JSON.stringify(R1.pendant));
    if (!R1.pendant.ecran.includes(_t('Vous revenez à la fin de la vague'))) fail('l’écran du mort ne dit pas qu’il revient à la fin de la vague : ' + R1.pendant.ecran);
    if (R1.pendant.fini !== 'Banc') fail('la partie finie, l’écran du mort promet encore un retour : ' + R1.pendant.fini);
    if (!R1.pendant.bandeau.includes('Banc')) fail('le mort ne voit pas le dernier carré de l’équipier : ' + R1.pendant.bandeau);
    if (!R1.apres.vivant || R1.apres.phase !== 'prep' || R1.apres.vague !== 4 || !R1.apres.message) fail('mort à la vague 4, pas debout au début de la préparation de la vague 5 : ' + JSON.stringify(R1.apres));
    if (R1.apres.carre) fail('la vague tenue n’arrête pas le dernier carré');

    // ---- VOTE, seul ----
    fresh(); atSite();
    const cd0 = LURE.cd[S0.k], a0 = survActionAt(E);
    SV.t = 25; run(0.2, atSite);
    const a1 = survActionAt(E), b1 = banner(), p0 = SVSTAT.points;
    gives.length = 0; survUse(); run(0.7, atSite);
    const a2 = survActionAt(E);
    const V1 = { gelee: a0 && a0.k, action: a1 && a1.k + ' / ' + a1.label, bandeau: b1, t: r2(SV.t), points: SVSTAT.points - p0, dons: gives.slice(), apres: a2 && a2.k, leurres: LURE.list.length, attente: LURE.cd[S0.k] === cd0 };
    out.voteSeul = V1;
    if (V1.gelee !== S0.k) fail('préparation gelée : l’endroit ne garde pas son leurre (' + V1.gelee + ')');
    if (!a1 || a1.k !== 'vote' || a1.label !== _t('Lancer la vague maintenant')) fail('seul, à l’endroit pendant la préparation : ' + V1.action);
    if (!b1.includes(S0.k === 'bell' ? _t('La cloche lance la vague plus tôt') : _t('La sono lance la vague plus tôt'))) fail('le bandeau ne dit pas où voter : ' + b1);
    if (!(SV.t <= 5 && SV.t > 4.5)) fail('seul, un vote ne met pas la préparation à 5 s : ' + V1.t);
    if (V1.points !== 200 || V1.dons.join() !== 'moi 200') fail('seul, 20 s sautées : ' + V1.points + ' points ' + JSON.stringify(V1.dons) + ' au lieu de 200');
    if (V1.leurres || !V1.attente) fail('le vote lance un leurre ou touche à son attente');
    if (V1.apres !== S0.k) fail('à 5 s du départ, l’endroit ne rend pas son leurre (' + V1.apres + ')');

    // ---- VOTE, à deux : le premier ne change rien, le second (l'invité) appelle la vague et paie les deux ----
    fresh(); atSite(); pair(new V3(E.pos.x + 0.3, E.pos.y, E.pos.z + 0.3));
    SV.t = 25; run(0.2, atSite);
    const p1 = SVSTAT.points; gives.length = 0;
    survUse(); run(0.7, atSite);
    const pk = {}; survRetourNetOut(pk);
    const a3 = survActionAt(E);
    const V2 = { un: { t: r2(SV.t), points: SVSTAT.points - p1, dons: gives.slice(), rd: pk.rd, action: a3 && a3.k + ' / ' + a3.label, bandeau: banner() } };
    const mp = M.pos.clone(); M.pos.set(S0.x + 12, S0.y, S0.z);
    survNetEvent(M, { k: 'sq', a: 'vote', o: 0 });
    V2.deLoin = SVVOTE.set.has(M) ? 'accepté' : 'refusé'; M.pos.copy(mp);
    const tv = SV.t; evs.length = 0;
    survNetEvent(M, { k: 'sq', a: 'vote', o: 0 });
    V2.deux = { avant: r2(tv), t: r2(SV.t), points: SVSTAT.points - p1, dons: gives.slice(), envois: evs.filter((e) => e.k === 'ss' && e.s === 'pts').map((e) => e.to + ' ' + e.n) };
    out.voteDeux = V2;
    if (V2.un.t <= 5 || V2.un.points || V2.un.dons.length) fail('à deux, un seul vote change la préparation ou paie : ' + JSON.stringify(V2.un));
    if (V2.un.rd !== 1) fail('s.rd après le vote de l’hôte : ' + V2.un.rd + ' au lieu de 1 (l’hôte en tête de l’ordre)');
    if (!a3 || a3.k !== 'voteWait' || a3.label !== _t('Vous avez voté, {0} sur {1}', 1, 2)) fail('après son vote, l’action ne dit pas le compte : ' + V2.un.action);
    if (!V2.un.bandeau.includes(_t('Votes pour lancer la vague, {0} sur {1}', 1, 2))) fail('le bandeau ne dit pas le compte : ' + V2.un.bandeau);
    if (V2.deLoin !== 'refusé') fail('un vote à 12 m de l’endroit est compté');
    if (!(SV.t === 5) || V2.deux.points !== 200 || V2.deux.dons.join() !== 'moi 200,banc-pair 200' || V2.deux.envois.join() !== 'banc-pair 200') fail('le second vote : ' + JSON.stringify(V2.deux) + ' au lieu de 5 s et 200 points chacun');
    if (LURE.list.length) fail('le vote à deux lance un leurre');
    // ---- un équipier à terre n'attend pas de vote ----
    // (une autre préparation : la vague appelée plus haut clôt le vote jusqu'à la suivante)
    SVVOTE.w = -1; SV.t = 25; run(0.2, atSite);
    const p2 = SVSTAT.points; gives.length = 0;
    survUse(); run(0.7, atSite);
    // (24,5 s : les secondes sautées ne dépendent pas de l'image où le vote finit)
    const t2 = SV.t; SV.t = 24.5; M.downed = true; run(0.3, atSite);
    out.voteATerre = { avant: r2(t2), t: r2(SV.t), points: SVSTAT.points - p2, dons: gives.slice() };
    M.downed = false;
    if (!(t2 > 5) || !(SV.t <= 5) || out.voteATerre.dons.join() !== 'moi 200') fail('l’équipier à terre : ' + JSON.stringify(out.voteATerre) + ' au lieu de la vague appelée, 200 points au seul votant');
    // ---- VOTE et carte à pic : rien à voter tant que la carte tirée n'est pas annoncée ; l'appel ne saute que ce que permet la fin du pic,
    // paie une fois et clôt le vote (s.rd -2 : la vague appelée) ; la vague part à la fin du pic, sans autre appel ----
    {
      fresh(); atSite();
      const ck = (survDef().cards || []).find((k) => SVCARDS[k] && SVCARDS[k].spike);
      if (!ck) fail('pas de carte à pic dans le paquet de la carte');
      else {
        const ann = [], sa = survAnnounce;
        survAnnounce = (t, ...r) => { ann.push(String(t)); return sa(t, ...r); }; // eslint-disable-line no-global-assign
        try {
          // (le pic précédent il y a 10 s : la préparation ne finit pas avant 30 s ; la carte tirée s'annonce au bout de 5 s, SVC_T.sayAt)
          SVC.spikeAt = MATCH.time - 10; SV.t = 45; survCardDraw(ck); run(0.2, atSite);
          const c0 = survActionAt(E);
          survCardSay(); run(0.2, atSite);
          const pp = SVSTAT.points; gives.length = 0; ann.length = 0;
          survUse(); run(0.7, atSite);
          // (l'annonce dit la préparation arrondie au moment de l'appel, quelque part dans ces 0,7 s : le nombre lu, pas le texte refait)
          const [pre, post] = _t('Vague appelée, elle arrive dans {0} s', '§').split('§'), am = ann.find((m) => m.startsWith(pre) && m.endsWith(post));
          const VP = { avant: c0 && c0.k, t: r2(SV.t), reste: r2(survSpikeLeft()), points: SVSTAT.points - pp, dons: gives.slice(), annonce: am || ann.join(' | '), annonceS: am ? +am.slice(pre.length, am.length - post.length) : null };
          run(2, atSite);
          const pk = {}; survRetourNetOut(pk); const c1 = survActionAt(E);
          VP.apres = c1 && c1.k; VP.rd = pk.rd;
          for (let i = 0; i < 40 * 30 && SV.phase === 'prep'; i++) run(1 / 30, atSite);
          VP.depart = { phase: SV.phase, dons: gives.length };
          out.votePic = VP;
          if (VP.avant === 'vote' || VP.avant === 'voteWait') fail('carte à pic tirée, pas encore annoncée : le vote est ouvert');
          if (!(Math.abs(VP.t - VP.reste) < 0.1) || !(VP.points >= 140 && VP.points <= 160) || VP.dons.length !== 1) fail('l’appel pendant une carte à pic : ' + JSON.stringify(VP) + ' au lieu de la préparation mise à la fin du pic, 150 points environ, un don');
          if (!(VP.annonceS >= Math.ceil(VP.t) && VP.annonceS <= Math.ceil(VP.t + 0.7))) fail('l’annonce de l’appel ne dit pas ce qu’il reste : ' + VP.annonce + ' (préparation ' + VP.t + ' s, 0,7 s après)');
          if (VP.apres === 'vote' || VP.rd !== -2) fail('après l’appel, le vote se rouvre : ' + JSON.stringify({ action: VP.apres, rd: VP.rd }));
          if (VP.depart.phase !== 'wave' || VP.depart.dons !== 1) fail('la vague appelée pendant une carte à pic : ' + JSON.stringify(VP.depart) + ' au lieu de son départ à la fin du pic, payée une fois');
        } finally { survAnnounce = sa; SVC.id = ''; SVC.show = false; } // eslint-disable-line no-global-assign
      }
    }

    // ---- DERNIER CARRÉ, seul ----
    fresh(); wave(2); run(2);
    const k0 = survToolK(E);
    let z = zombieSpawn('shambler', E.pos.x + 1, E.pos.z + 1, 0);
    const bite = () => { if (!z) return null; z.zAtkK = 'rake'; E.health = 100; const h = E.health; zombieHit(z, E); return r2(h - E.health); };
    const ref = bite(); E.health = 100;
    if (z) zombieStow(z);
    SV.phase = 'prep'; run(0.5, low(20));
    const C1 = { prep: SVCARRE.who };
    wave(2); run(2, low(30));
    C1.a30 = SVCARRE.who;
    msgs.length = 0; run(0.1, low(20));
    C1.a20 = SVCARRE.who === E; C1.t = r2(SVCARRE.t); C1.message = msgs.includes(_t('Dernier carré'));
    E.health = 100;
    const pk2 = {}; survRetourNetOut(pk2); C1.ls = pk2.ls;
    C1.outils = r2(survToolK(E) / k0);
    const pts = SVSTAT.points, pops = [], xp0 = xpPopup;
    xpPopup = (b, s, c) => { pops.push(b + ' ' + s); return xp0(b, s, c); };
    try { survPoints(100, 'banc'); } finally { xpPopup = xp0; }
    C1.points = SVSTAT.points - pts; C1.affiche = pops[0];
    z = zombieSpawn('shambler', E.pos.x + 1, E.pos.z + 1, 0);
    C1.morsure = { ref, carre: bite() }; C1.morsure.rapport = C1.morsure.ref ? r2(C1.morsure.carre / C1.morsure.ref) : null;
    if (z) zombieStow(z);
    run(0.5, low(60));
    C1.couleur = r2(FinalShader.uniforms.uDesat.value); C1.bandeau = banner();
    msgs.length = 0; SVCARRE.t = 0.05; run(0.2, low(20));
    C1.fin45 = SVCARRE.who; C1.finMessage = msgs.includes(_t('Fin du dernier carré'));
    run(1, low(20)); C1.encore = SVCARRE.who;
    // une autre vague : de nouveau, puis il finit à la vague tenue
    SV.phase = 'prep'; run(0.1); wave(3); run(2, low(20));
    C1.vague3 = SVCARRE.who === E;
    SV.toSpawn = 0; run(0.1, low(20));
    C1.tenue = { phase: SV.phase, qui: SVCARRE.who };
    run(0.5, low(20)); C1.couleurApres = r2(FinalShader.uniforms.uDesat.value);
    // il tombe : fini ; relevé par l'adrénaline, pas de second dans la vague
    SV.t = 1e9; wave(4); run(2, low(20));
    C1.vague4 = SVCARRE.who === E;
    SURV_DOWN.self = 1; E.health = 5; blast(60); run(0.1);
    C1.tombe = SVCARRE.who;
    run(5.5); C1.releve = E.alive && !E.downed;
    run(0.5, low(20)); C1.second = SVCARRE.who;
    out.carreSeul = Object.assign({}, C1, { prep: !!C1.prep, a30: !!C1.a30, fin45: !!C1.fin45, encore: !!C1.encore, tombe: !!C1.tombe, second: !!C1.second, tenue: { phase: C1.tenue.phase, qui: !!C1.tenue.qui } });
    if (C1.prep) fail('dernier carré pendant la préparation');
    if (C1.a30) fail('seul, dernier carré à 30 de vie');
    if (!C1.a20 || Math.abs(C1.t - 45) > 0.2 || !C1.message) fail('seul, pas de dernier carré à 20 de vie pendant une vague : ' + JSON.stringify({ a20: C1.a20, t: C1.t, message: C1.message }));
    if (!Array.isArray(C1.ls) || C1.ls[0] !== NET.me || Math.abs(C1.ls[1] - 450) > 3) fail('s.ls : ' + JSON.stringify(C1.ls));
    if (Math.abs(C1.outils - 0.6) > 0.001) fail('dernier carré : survToolK x' + C1.outils + ' au lieu de x0,6');
    if (C1.points !== 200 || C1.affiche !== '+200 banc x2') fail('dernier carré : 100 points donnent ' + C1.points + ' (' + C1.affiche + ')');
    if (!C1.morsure.ref || Math.abs(C1.morsure.rapport - 0.7) > 0.02) fail('dernier carré : morsure ' + JSON.stringify(C1.morsure) + ' au lieu de x0,7');
    if (Math.abs(C1.couleur - 0.35) > 0.005) fail('dernier carré : uDesat ' + C1.couleur + ' au lieu de 0,35');
    if (!C1.bandeau.includes(_t('Moins de dégâts, actions plus rapides, points x2'))) fail('dernier carré : bandeau ' + C1.bandeau);
    if (C1.fin45 || !C1.finMessage) fail('le dernier carré ne finit pas au bout de 45 s');
    if (C1.encore) fail('seul, un second dernier carré dans la même vague');
    if (!C1.vague3) fail('seul, pas de dernier carré dans la vague suivante');
    if (C1.tenue.phase !== 'prep' || C1.tenue.qui) fail('la vague tenue n’arrête pas le dernier carré : ' + JSON.stringify(out.carreSeul.tenue));
    if (C1.couleurApres > 0.005) fail('la couleur ne revient pas après le dernier carré : ' + C1.couleurApres);
    if (!C1.vague4 || C1.tombe) fail('le dernier carré ne finit pas quand son survivant tombe');
    if (!C1.releve || C1.second) fail('seul, relevé par l’adrénaline : ' + JSON.stringify({ releve: C1.releve, second: !!C1.second }));

    // ---- DERNIER CARRÉ, à deux ----
    fresh();
    const S = spot();
    if (!S) fail('aucun endroit sans action pour le dernier carré à deux');
    else {
      const hold = () => { E.pos.copy(S.p); E.vel.set(0, 0, 0); E.yaw = PL.yaw = S.yaw; };
      hold(); pair(S.q); wave(3); run(2, hold);
      const C2 = { debout: !!SVCARRE.who };
      msgs.length = 0; M.downed = true; run(0.1, hold);
      C2.aTerre = SVCARRE.who === E;
      const ra = survActionAt(E), base = survRoleOf(E) === 'medic' ? 1.8 : 3, pr = SVSTAT.points, n0 = SVSTAT.revives;
      let tr = 0;
      if (ra && ra.k === 'revive') { survUse(); while (SVSTAT.revives === n0 && tr < 5) { hold(); matchTick(1 / 30, false); tr += 1 / 30; } }
      C2.releve = { action: ra && ra.k, base, annoncee: ra && r2(ra.dur), duree: r2(tr), points: SVSTAT.points - pr };
      M.downed = false; run(0.1, hold);
      C2.apres = !!SVCARRE.who; C2.finMessage = msgs.includes(_t('Fin du dernier carré'));
      // l'hôte à terre : le distant tient le sien, publié, et ses coups partent réduits
      SURV_DOWN.self = 0; E.health = 5; blast(60); run(0.1);
      const pk3 = {}; survRetourNetOut(pk3);
      C2.distant = { qui: SVCARRE.who === M, ls: pk3.ls, bandeau: banner(), message: msgs.includes(_t('{0} tient le dernier carré', 'Banc')) };
      const z2 = zombieSpawn('shambler', M.pos.x + 1, M.pos.z + 1, 0);
      if (z2) { evs.length = 0; z2.zAtkK = 'rake'; zombieHit(z2, M); const zb = evs.find((e) => e.k === 'zb'); C2.distant.zb = { envoye: zb ? zb.d : null, plein: Math.round(z2.zDmg), attendu: Math.round(z2.zDmg * 0.7) }; zombieStow(z2); }
      out.carreDeux = C2;
      if (C2.debout) fail('dernier carré avec deux survivants debout');
      if (!C2.aTerre) fail('à deux, l’autre à terre : pas de dernier carré');
      if (C2.releve.action !== 'revive' || Math.abs(C2.releve.annoncee - base * 0.6) > 0.01 || Math.abs(C2.releve.duree - base * 0.6) > 0.05 || C2.releve.points !== 200) fail('relevé en dernier carré : ' + JSON.stringify(C2.releve) + ' au lieu de ' + r2(base * 0.6) + ' s et 200 points');
      if (C2.apres || !C2.finMessage) fail('le relevé n’arrête pas le dernier carré');
      if (!C2.distant.qui || !Array.isArray(C2.distant.ls) || C2.distant.ls[0] !== 'banc-pair' || !C2.distant.message || !C2.distant.bandeau.includes('Banc')) fail('l’hôte à terre, le distant ne tient pas le dernier carré : ' + JSON.stringify(C2.distant));
      if (!C2.distant.zb || C2.distant.zb.envoye !== C2.distant.zb.attendu || C2.distant.zb.envoye >= C2.distant.zb.plein) fail('le coup d’un mort sur le distant en dernier carré : ' + JSON.stringify(C2.distant.zb));
    }

    // ---- HÔTE REMPLACÉ : un invité devenu hôte reprend le dernier carré qu'il recevait (s.ls), où il en est ----
    fresh(); pair(new V3(E.pos.x + 1.5, E.pos.y, E.pos.z + 1.5)); wave(3); run(2);
    M.downed = true; run(0.1);
    const G = { avant: SVCARRE.who === E };
    // (chez un invité, survCarreHote n'a jamais tourné : aucune phase vue ; le temps restant est celui du paquet)
    SVCARRE.ph = ''; SVCARRE.used.clear(); SVCARRE.t = 20; msgs.length = 0; run(0.5);
    G.repris = { qui: SVCARRE.who === E, t: r2(SVCARRE.t), fin: msgs.includes(_t('Fin du dernier carré')) };
    SVCARRE.t = 0.05; run(2);
    G.apres = { qui: SVCARRE.who ? SVCARRE.who.name : null, fin: msgs.includes(_t('Fin du dernier carré')), relance: msgs.includes(_t('Dernier carré')) };
    M.downed = false;
    out.carreRepris = G;
    if (!G.avant || !G.repris.qui || G.repris.fin || Math.abs(G.repris.t - 19.5) > 0.1) fail('hôte remplacé : le dernier carré en cours ne continue pas : ' + JSON.stringify(G));
    if (G.apres.qui || !G.apres.fin || G.apres.relance) fail('hôte remplacé : le dernier carré repris ne finit pas, ou repart de 45 s : ' + JSON.stringify(G.apres));

    // ---- HÔTE REMPLACÉ EN PLEINE VAGUE : l'invité promu n'a que ce que les paquets lui ont appris (ni SV.comp ni SV.brutes, l'élite à venir
    // ni l'entrée de la Battue) ; devenu l'hôte, il fait sortir les morts qui restent, l'élite due, la meute du côté annoncé, et l'élite en
    // feu garde son allure (jusqu'en 6.3.1, SV.comp.mix levait une erreur à chaque sortie de morts : le reste de la vague ne sortait
    // plus, et elle ne finissait plus) ----
    {
      drop(); fresh(); wave(4); const HV = {};
      // les morts qui restent : la composition de la vague manque (le largage garanti déjà tombé : seul survSpawnTick la refait ici, le
      // déclencheur du largage, qui passe avant lui, la referait sinon)
      SV.comp = undefined; SV.brutes = undefined; SV.toSpawn = 3; SV.spawnT = 0; SV.airDone = true;
      const n0 = zombiesUp().length; let err = null;
      try { run(4); } catch (x) { err = String(x); }
      HV.sortie = { erreur: err, sortis: zombiesUp().length - n0, composee: !!(SV.comp && SV.comp.mix) };
      // l'élite d'une vague d'élite, pas encore sortie quand l'hôte part : l'invité la sait due (le paquet s.bo : aucune case, la vague d'avant)
      fresh(); wave(5); SV.toSpawn = 5; ELITE.wave = 0; ELITE.z = null; ELITE.slot = -1; ELITE.due = false;
      { const o0 = MATCH.online, r0 = NET.role; MATCH.online = true; NET.role = 'client';
        try { eliteNetIn([-1, 0, 0, 0, 0, 0, 0, 0]); } finally { MATCH.online = o0; NET.role = r0; } }
      const due = ELITE.due; run(3);
      HV.elite = { due, sorties: ZOMBIES.filter((z) => z.alive && !z.off && z.zElite).length };
      // l'élite en feu reprise : comme l'invité l'avait (zombieSpawn sans multiplicateur, zElite par zombieNetIn), l'allure du feu en plus
      fresh(); wave(5); for (const z of ZOMBIES) if (z.zElite) z.zElite = false;
      const zb = zombieSpawn('brute', E.pos.x + 9, E.pos.z, 0);
      if (zb) {
        zb.pos.y = E.pos.y; zb.zElite = true; const s0 = zb.zSpd;
        Object.assign(ELITE, { z: null, slot: ZOMBIES.indexOf(zb), ph: 1, kind: 'lantern', hp: 0.5, wave: 5 });
        eliteTick(1 / 30);
        HV.feu = { reprise: ELITE.z === zb, brule: zb.zBurn > 0, allure: r2(zb.zSpd / s0), attendu: ELITE_K.fireSpd };
        eliteClear(); zombieStow(zb);
      } else HV.feu = null;
      // la Battue annoncée : son entrée suit la carte (s.cs) ; une entrée hors du paquet de la carte, aucune
      const Hs = survDef().hordes || [];
      survCardNetIn('battue', Hs.length - 1); const cA = SVC.site; survCardNetIn('battue', Hs.length + 3); const cB = SVC.site; survCardNetIn('', undefined);
      HV.battue = { entrees: Hs.length, annoncee: cA, horsPaquet: cB };
      SVC.id = ''; SVC.show = false; SVC.on = false; SVC.site = -1;
      out.hoteVague = HV;
      if (HV.sortie.erreur || HV.sortie.sortis < 1 || !HV.sortie.composee) fail('hôte remplacé en pleine vague : les morts qui restent ne sortent pas : ' + JSON.stringify(HV.sortie));
      if (!HV.elite.due || HV.elite.sorties !== 1) fail('hôte remplacé avant la sortie de l’élite : ' + JSON.stringify(HV.elite) + ' au lieu de l’élite due, sortie une fois');
      if (!HV.feu || !HV.feu.reprise || !HV.feu.brule || Math.abs(HV.feu.allure - HV.feu.attendu) > 0.01) fail('hôte remplacé, l’élite en feu : ' + JSON.stringify(HV.feu));
      if (Hs.length < 2 || HV.battue.annoncee !== Hs.length - 1 || HV.battue.horsPaquet !== -1) fail('hôte remplacé, l’entrée de la Battue : ' + JSON.stringify(HV.battue));
    }

    // ---- (6.4.0) HÔTE REMPLACÉ, LA SUITE : la vague toute sortie quand l'hôte part (sans SV.comp, les derniers morts ne venaient plus chercher
    // les vivants : survComp) ; la vague déjà appelée (s.rd -2, gardée par l'invité : devenu l'hôte, il ne rouvre pas le vote) ; l'horloge des
    // pics (s.sk) ; le titre passé la limite (« Vague 11 », pas « Vague 11 / 10 ») ----
    {
      const HS = {}, asGuest = (f) => { const o0 = MATCH.online, r0 = NET.role; MATCH.online = true; NET.role = 'client'; try { f(); } finally { MATCH.online = o0; NET.role = r0; } };
      // deux morts restants, à deux points d'apparition de la carte, sans proie ; plus rien à sortir, la composition manque
      // (le largage tombé : sans quoi survAmmoTick refaisait la composition avant survStragglers, et le contrôle ne la voyait pas manquer)
      drop(); fresh(); wave(4); SV.airDone = true; SV.comp = undefined; SV.toSpawn = 0; SV.fewT = 0;
      const far = (CURMAP.def.zspawns || []).slice(0, 2).map((p) => zombieSpawn('shambler', p[0], p[1], 0)).filter(Boolean);
      for (const z of far) z.zTgt = null;
      run(16, () => { E.health = 100; });
      HS.trainards = { composee: !!(SV.comp && SV.comp.mix), morts: far.length, vises: far.filter((z) => z.alive && z.zTgt === E).length, fewT: r2(SV.fewT || 0), phase: SV.phase };
      for (const z of far) if (z.alive) zombieStow(z);
      // la vague appelée : l'hôte publie -2 ; l'invité garde la vague appelée ; devenu l'hôte, le vote reste clos, puis rouvre à la suivante
      fresh(); SVC.id = ''; SVC.show = false; SV.phase = 'prep'; SV.wave = 5; SV.t = 20; SVVOTE.w = 5;
      const s1 = {}; survRetourNetOut(s1);
      SVVOTE.w = -1; SVVOTE.shut = false;
      asGuest(() => survRetourNetIn({ rd: s1.rd }));
      const v = { rd: s1.rd, garde: SVVOTE.w, ferme: !survVoteOuvert() };
      SV.wave = 6; SV.t = 20; v.suivante = survVoteOuvert();
      // fermé pour une autre raison (plus une seconde à gagner) : -1, et l'invité ne croit pas la vague appelée
      SV.wave = 7; SV.t = 3; SVVOTE.w = -1; const s2 = {}; survRetourNetOut(s2); v.rdTemps = s2.rd;
      asGuest(() => survRetourNetIn({ rd: s2.rd })); v.gardeTemps = SVVOTE.w;
      HS.vote = v;
      // l'horloge des pics : ce qu'il reste (s.sk) ; l'invité la refait ; 0 : un pic permis ; le paquet de l'hôte la porte
      SV.phase = 'prep'; SV.t = 1e9; SVC.spikeAt = MATCH.time - 15; const sk = survSpikeNetOut();
      SVC.spikeAt = -1e9; asGuest(() => survSpikeNetIn(sk)); const reste = survSpikeLeft();
      survSpikeNetIn(0); const zero = survSpikeLeft();
      SV.bT = 0; const sn = survNetSnap(performance.now());
      HS.pics = { sk, reste: r2(reste), zero: r2(zero), paquet: !!sn && sn.sk === 0 };
      // le titre : sur la limite tant qu'on ne l'a pas passée, le numéro seul ensuite
      const L0 = SV.limit; SV.phase = 'wave'; SV.limit = 10;
      SV.wave = 9; survHud(); const t9 = document.getElementById('svWave').textContent;
      SV.wave = 11; survHud(); const t11 = document.getElementById('svWave').textContent;
      SV.limit = L0;
      HS.titre = { t9, t11, a9: _t('Vague {0}', 9) + ' / 10', a11: _t('Vague {0}', 11) };
      // les brutes dues et le largage garanti : le paquet les porte (s.wb) ; repris par l'invité devenu l'hôte, sans composition de la vague
      // (survComp), il ne largue pas une seconde fois ; le témoin, le même état sans largage tombé, largue dès la première image (la
      // composition, le déclencheur se la fait lui-même : survStragglers ne la refait qu'après lui) ; survAirdrop compté, pas lancé. Par le
      // même paquet entier, l'horloge des pics (s.sk) : l'invité, la sienne effacée, la refait dans survNetSnapIn
      {
        fresh(); wave(6); SV.toSpawn = 2; SV.brutes = 2; SV.airDone = true; SV.bT = 0; SVC.spikeAt = MATCH.time - 15; const pic0 = survSpikeNetOut();
        const sn2 = survNetSnap(performance.now()), g = Object.assign({}, sn2); delete g.z; delete g.bo;
        SV.brutes = 0; SV.airDone = false; SVC.spikeAt = -1e9; asGuest(() => survNetSnapIn(g));
        const wb = { paquet: sn2 && sn2.wb, brutes: SV.brutes, largue: SV.airDone, pic: [pic0, r2(survSpikeLeft())] }, oa = survAirdrop; let na = 0;
        survAirdrop = () => { na++; };
        try { SV.comp = undefined; run(1); wb.second = na; SV.airDone = false; SV.comp = undefined; matchTick(1 / 30, false); wb.temoin = na - wb.second; } finally { survAirdrop = oa; }
        HS.vague = wb;
      }
      // la composition refaite, pour les vivants d'à présent : un compte resté d'une partie d'avant (7) chez un invité qui n'a jamais tenu de
      // vague, deux survivants là ; la Battue, sa meute (des coureurs, dans la limite des morts debout, comme survCardPackStart)
      {
        fresh(); pair(E.pos); wave(8); SV.comp = undefined; SV.players = 7;
        const c8 = survComp(), p8 = SV.players; SV.players = 2; const r8 = survWaveComp(8);
        fresh(); wave(6); SVC.id = 'battue'; SVC.on = true; SV.comp = undefined; SV.toSpawn = 3;
        const cb = survComp(), nb = Math.max(1, Math.min(survWaveComp(6).n, ZOMBIE.max, 12 + SV.players * 3 + 3));
        HS.compo = { joueurs: p8, n: c8.n, attendu: r8.n, battue: { n: cb.n, attendu: nb, coureurs: cb.mix.runner, marcheurs: cb.mix.shambler, brutes: cb.brutes } };
        SVC.id = ''; SVC.on = false;
      }
      // l'élite rangée coincée, qui ressort 2 s plus tard (ELITE.due, ELITE.keep) : le paquet de l'élite le dit ; l'invité devenu l'hôte
      // entre-temps la fait ressortir, à 40 % de sa vie comme elle l'était, en feu si c'est la lanterne (vague 7 : pas une vague d'élite,
      // seul le paquet la dit due)
      {
        fresh(); wave(7); SV.toSpawn = 5; for (const z of ZOMBIES) if (z.zElite) z.zElite = false;
        const lant = ELITE.kind === 'lantern';
        ELITE.z = null; ELITE.slot = -1; ELITE.wave = 7; ELITE.ph = 0; ELITE.due = true; ELITE.dueT = 2; ELITE.keep = [0.4, lant ? 1 : 0]; ELITE.dirty = true;
        const bo = eliteNetOut(performance.now());
        ELITE.due = false; ELITE.keep = null;
        asGuest(() => eliteNetIn(bo));
        const ee = { paquet: Array.isArray(bo) ? bo.slice(0, 3) : bo, due: ELITE.due, garde: ELITE.keep && ELITE.keep.slice(), lanterne: lant }, os = eliteSpawn; let got = null;
        eliteSpawn = () => { const z = os(); if (z && !got) got = { vie: r2(z.health / Math.max(1, z.maxHp)), feu: z.zBurn > 0 }; return z; };
        try { run(3); } finally { eliteSpawn = os; }
        ee.sortie = got;
        HS.eliteRangee = ee;
      }
      out.hoteSuite = HS;
      if (!HS.trainards.composee || HS.trainards.fewT < 15 || HS.trainards.vises !== HS.trainards.morts || HS.trainards.morts !== 2) fail('hôte remplacé, la vague toute sortie : les derniers morts ne viennent pas chercher les vivants : ' + JSON.stringify(HS.trainards));
      if (v.rd !== -2 || v.garde !== 5 || !v.ferme || !v.suivante || v.rdTemps !== -1 || v.gardeTemps !== -1) fail('hôte remplacé après l’appel de la vague : ' + JSON.stringify(v) + ' (attendu : -2, la vague 5 gardée, le vote clos, rouvert à la suivante ; -1 sans vague appelée)');
      if (HS.pics.sk !== 25 || Math.abs(HS.pics.reste - 25) > 0.05 || HS.pics.zero !== 0 || !HS.pics.paquet) fail('hôte remplacé, l’horloge des pics : ' + JSON.stringify(HS.pics) + ' (attendu : 25 s restantes, refaites chez l’invité ; 0 ensuite ; s.sk dans le paquet)');
      if (t9 !== HS.titre.a9 || t11 !== HS.titre.a11) fail('le titre de la vague autour de la limite : ' + JSON.stringify(HS.titre));
      { const V = HS.vague; if (!Array.isArray(V.paquet) || V.paquet[0] !== 2 || V.paquet[1] !== 1 || V.brutes !== 2 || !V.largue || V.second !== 0 || V.temoin !== 1 || !(V.pic[0] > 0) || Math.abs(V.pic[1] - V.pic[0]) > 0.05) fail('hôte remplacé, les brutes dues, le largage garanti et l’horloge des pics : ' + JSON.stringify(V) + ' (attendu : [2, 1] dans le paquet et repris ; aucun second largage ; le témoin largue une fois ; l’horloge des pics refaite par le paquet)'); }
      { const C = HS.compo; if (C.joueurs !== 2 || C.n !== C.attendu || C.battue.coureurs !== 1 || C.battue.marcheurs !== 0 || C.battue.brutes !== 0 || C.battue.n !== C.battue.attendu) fail('hôte remplacé, la composition refaite : ' + JSON.stringify(C) + ' (attendu : 2 survivants comptés, pas 7 ; la Battue, des coureurs dans la limite des morts debout)'); }
      { const R = HS.eliteRangee; if (!R.due || !R.garde || Math.abs(R.garde[0] - 0.4) > 0.01 || !R.sortie || Math.abs(R.sortie.vie - 0.4) > 0.02 || R.sortie.feu !== R.lanterne) fail('hôte remplacé, l’élite rangée coincée : ' + JSON.stringify(R) + ' (attendu : due, ressortie à 40 % de sa vie, en feu si c’est la lanterne)'); }
    }

    // ---- PERDUE À TERRE : la partie suivante commence debout ----
    fresh(); wave(1); run(2);
    SURV_DOWN.self = 0; E.health = 5; blast(60); run(0.3);
    const P = { perdue: SV.phase, aTerre: !!E.downed };
    fresh(); atSite(); SV.t = 25; run(0.2, atSite);
    const av = survActionAt(E);
    P.suivante = { aTerre: !!E.downed, action: av && av.k };
    wave(1); run(2);
    P.suivante.phase = SV.phase;
    out.perdueATerre = P;
    if (P.perdue !== 'over' || !P.aTerre) fail('la partie perdue à terre n’a pas eu lieu : ' + JSON.stringify(P));
    else if (P.suivante.aTerre || P.suivante.action !== 'vote' || P.suivante.phase !== 'wave') fail('perdue à terre, la partie suivante : ' + JSON.stringify(P.suivante));
  } finally { netEvent = W.netEvent; survGive = W.survGive; hudMsg = W.hudMsg; killEnt = W.killEnt; drop(); }
  return { out, fails };
};
(async () => {
  // (la page en français : les spécialités, puis la tourelle et le chien)
  const { browser, page } = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: MAP, mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'fr' }, noHdri: true, page: process.env.PAGE });
  const perr = []; page.on('pageerror', (e) => perr.push(String(e))); // (la liste de openGame est une copie prise au chargement)
  await page.evaluate(() => { LOCK.fallback = true; startMatch({}); SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null; });
  const roles = { fr: await page.evaluate(ROLES) };
  const R = await page.evaluate(() => {
    const out = { fails: [] }, fail = (m) => out.fails.push(m);
    LOCK.fallback = true; startMatch({});
    const E = PL.ent, hold = () => { SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null; };
    hold();
    // un endroit dégagé : la tourelle se pose, cinq morts à 8-10 m devant la voient (galerie : le mail, face à l'atrium)
    const pick = () => {
      // (les départs de la ferme sont dans la maison : on cherche aussi dans la cour, sur des anneaux autour du centre)
      const ring = []; for (const r of [10, 14, 18]) for (let a = 0; a < 8; a++) { const x = Math.cos((a / 8) * TAU) * r, z = Math.sin((a / 8) * TAU) * r, id = navNode(x, 0, z); if (id >= 0 && NAV.ny[id] < 0.3) ring.push([NAV.nx[id], NAV.ny[id], NAV.nz[id]]); }
      const starts = (CURMAP.id === 'galerie' ? [[0, 0, 2]] : []).concat(CURMAP.def.spawns.map((s) => [s[0], 0, s[1]]), ring);
      for (const st of starts) for (let a = 0; a < 16; a++) {
        const yaw = (a / 16) * TAU; E.pos.set(st[0], st[1], st[2]); E.vel.set(0, 0, 0); E.yaw = yaw; E.pitch = 0;
        const p = sentryPlaceAt(E, new V3()); if (!p) continue;
        const eye = new V3(p.x, p.y + SENTRY.eye, p.z), fx = -Math.sin(yaw), fz = -Math.cos(yaw), zs = [];
        for (let i = 0; i < 5; i++) { const s = (i - 2) * 1.2, d = 8 + (i % 2) * 1.5, x = p.x + fx * d - fz * s, z = p.z + fz * d + fx * s, id = navNode(x, p.y, z); if (id < 0 || Math.abs(NAV.ny[id] - p.y) > 0.4 || !lineClear(eye, new V3(x, p.y + 1.2, z))) break; zs.push([x, z]); }
        if (zs.length === 5) return { st, yaw, zs };
      }
      return null;
    };
    const run = (sec, check) => { const errs = []; for (let i = 0; i < Math.round(sec * 30); i++) { E.health = 1e9; E.alive = true; try { matchTick(1 / 30, false); } catch (e) { errs.push(String(e && e.message || e)); if (errs.length > 2) break; } if (check && check() === false) break; } return errs; };
    const deploy = (kind) => {
      for (const z of ZOMBIES) zombieStow(z); hold();
      const s = pick(); if (!s) { fail(kind + ' : aucun endroit dégagé pour la poser'); return null; }
      E.pos.set(s.st[0], s.st[1], s.st[2]); E.vel.set(0, 0, 0); E.yaw = s.yaw;
      if (kind === 'turret') { PL.ks.sentry = true; useSentry(); } else { PL.ks.dog = true; useDog(); }
      const u = UNITS.find((q) => q.kind === kind && !q.dead); if (!u) { fail(kind + ' : non posée'); return null; }
      const zs = s.zs.map(([x, z]) => { const q = zombieSpawn('shambler', x, z, s.yaw); if (q) { q.zTgt = E; q.zRepT = 0; } return q; }).filter(Boolean);
      return { u, zs };
    };
    for (const kind of ['turret', 'dog']) {
      const D = deploy(kind); if (!D) continue;
      const a0 = D.u.ammo, errs = run(kind === 'turret' ? 14 : 18, () => D.zs.some((z) => z.alive));
      const dead = D.zs.filter((z) => !z.alive).length;
      out[kind] = { erreurs: errs.slice(0, 2), morts: dead + '/' + D.zs.length, coups: a0 !== undefined ? a0 - D.u.ammo : undefined, etat: D.u.state };
      if (errs.length) fail(kind + ' : erreur dans la boucle de partie (' + errs[0] + ')');
      if (kind === 'turret' && !(a0 - D.u.ammo > 0)) fail('la tourelle ne tire pas sur les morts');
      if (dead < 3) fail(kind + ' : ' + dead + ' morts sur ' + D.zs.length + ' tombés');
      for (const u of UNITS) if (!u.dead) unitKill(u);
      run(3);
    }
    // une tourelle en plein tir pour la boucle d'images du navigateur
    const D = deploy('turret'); if (D) { run(3); out.pret = { etat: D.u.state, cible: !!D.u.tgt }; }
    return out;
  });
  await page.waitForTimeout(3000);
  const st = await page.evaluate(() => { const u = UNITS.find((q) => q.kind === 'turret'); return u ? { etat: u.state, munitions: u.ammo } : null; });
  R.images = st;
  // ---------- SCORE ET BOURSE, CHAÎNES, XP DES MORTS, RECORDS (6.4, src/09ib-survie-score.js) ----------
  // Après la boucle d'images, des parties neuves ; les morts sont abattus à la main (applyDamage), matchTick entre deux.
  // - BOURSE : un achat de munitions retire son prix de la bourse (SVSTAT.points), rien du score (SVSTAT.score) ;
  // - CHAÎNE D'UN INVITÉ, chez l'hôte : trois morts d'un joueur distant en 1,5 s lui envoient deux crans ('ss' chain2 puis chain3, une fois
  //   chacun) et ne créditent rien à l'hôte (le vrai chemin, deux pages : survie-reseau.js) ;
  // - XP : quatre morts à la M4A1 appellent arsKill deux fois, avec son identifiant ; arsLocalXp les compte (25 chacun, la moitié hors ligne) ;
  // - CHAÎNES : cinq morts à 0,5 s d'écart rapportent 0, +20 (Doublé), +40 (Triplé), +40, +80 (Carnage), un sixième 2,5 s plus tard rien ; le
  //   tableau des scores montre le score et les morts abattus, sans les soldats hors jeu ;
  // - COMPTE : le résumé de fin (acctMatchEnd) d'une partie sans joueur éliminé porte zKills, et kills à 0 ;
  // - RECORDS : une vraie partie (la vague 1 tenue, puis à terre deux fois) pose le record de sa clé (carte|1|solo|10), sans bandeau ; une
  //   meilleure le bat (bandeau, tuiles des vagues et du score marquées), une moins bonne ne montre rien et ne le change pas ; l'écran de fin
  //   tient dans la largeur ; en équipe (un compagnon ou un autre joueur), une autre clé.
  {
    const A = await page.evaluate(() => {
      const out = {}, fails = [], fail = (m) => fails.push('score : ' + m), E = PL.ent;
      const H = (window.__sc = {
        fresh: () => { LOCK.fallback = true; startMatch({}); SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null; for (const z of ZOMBIES) zombieStow(z); },
        tick: (sec) => { for (let i = 0; i < Math.round(sec * 30); i++) { E.health = 1e9; E.alive = true; matchTick(1 / 30, false); } },
        // un mort à 3 m du joueur, abattu d'un coup par who
        kill: (who, w, head) => { const z = zombieSpawn('shambler', E.pos.x + 2, E.pos.z + 2, 0); if (z) applyDamage(z, 999, who, w, !!head, new V3(0, 0, -1), E.pos.clone()); return z; },
      });
      // la bourse et le score
      H.fresh(); survPoints(600, 'banc');
      for (const w of E.arms.slots.filter(ammoUsable)) { w.mag = 0; w.reserve = 0; }
      PL.nades = 0;
      const cost = survBuyPoint().cost, p0 = SVSTAT.points, s0 = SVSTAT.score;
      survBuyAmmo();
      const spent = survSpend(1e6);
      out.bourse = { prix: cost, points: [p0, SVSTAT.points], score: [s0, SVSTAT.score], depenseRefusee: !spent };
      if (SVSTAT.points !== p0 - cost) fail('l’achat de munitions ne retire pas son prix de la bourse (' + p0 + ' puis ' + SVSTAT.points + ')');
      if (s0 !== 600 || SVSTAT.score !== s0) fail('l’achat de munitions touche au score (' + s0 + ' puis ' + SVSTAT.score + ')');
      if (spent) fail('survSpend dépense plus que la bourse');
      // la chaîne d'un invité, chez l'hôte (le joueur distant : un simple objet, l'envoi 'ss' capté)
      H.fresh();
      const mate = { isRemote: true, alive: true, off: false, name: 'Banc', team: E.team, peer: 'banc-pair', pos: E.pos.clone(), dmgBy: new Map() };
      const evs = [], ne = netEvent, sc1 = SVSTAT.score;
      netEvent = (ev) => { evs.push(ev); };
      try { for (let i = 0; i < 3; i++) { H.kill(mate, 'net', false); MATCH.time += 0.4; } } finally { netEvent = ne; }
      const ss = evs.filter((e) => e.k === 'ss');
      out.chaineInvite = { envois: ss.map((e) => e.to + ' ' + e.s), scoreHote: SVSTAT.score - sc1, mortsHote: E.zKills };
      if (ss.length !== 2 || ss[0].s !== 'chain2' || ss[1].s !== 'chain3' || ss.some((e) => e.to !== 'banc-pair')) fail('chaîne d’un invité : ' + JSON.stringify(out.chaineInvite.envois) + ' au lieu de chain2 puis chain3');
      if (SVSTAT.score !== sc1 || E.zKills) fail('les morts d’un invité créditent l’hôte : ' + JSON.stringify(out.chaineInvite));
      // l'XP des armes, l'XP de la partie
      H.fresh(); H.tick(0.5);
      const calls = [], ak = arsKill;
      arsKill = (wid, head) => { calls.push([wid, !!head]); return ak(wid, head); };
      try { for (let i = 0; i < 4; i++) { H.kill(E, 'M4A1', i === 3); H.tick(2); } } finally { arsKill = ak; }
      const wid = WEAPON_ID_BY_NAME.M4A1;
      out.xpArmes = { appels: calls, attendu: wid, morts: E.zKills, sess: ARS.sess[wid] && ARS.sess[wid].k };
      if (calls.length !== 2 || calls.some((c) => c[0] !== wid)) fail('quatre morts à la M4A1 : arsKill ' + JSON.stringify(calls) + ' au lieu de deux fois ' + wid);
      ARS.t0 = MATCH.time - 120;
      const zk = E.zKills;
      arsLocalXp('loss'); const g1 = ARS.gain ? ARS.gain.xp : -1;
      E.zKills = 0; arsLocalXp('loss'); const g0 = ARS.gain ? ARS.gain.xp : -1; E.zKills = zk;
      out.xpPartie = { avecMorts: g1, sansMorts: g0, morts: zk };
      if (zk !== 4 || Math.abs(g1 - g0 - zk * 25 * 0.5) > 1) fail('arsLocalXp ne compte pas les morts abattus : ' + JSON.stringify(out.xpPartie));
      // les chaînes, le tableau des scores
      H.fresh(); H.tick(0.5);
      const pops = [], xp0 = xpPopup, bonus = [];
      xpPopup = (b, s, c) => { pops.push([b, s, c || '']); return xp0(b, s, c); };
      try {
        for (let i = 0; i < 6; i++) {
          if (i === 5) H.tick(2);
          const s = SVSTAT.score, z = H.kill(E, 'M4A1', false);
          bonus.push(z ? SVSTAT.score - s - ZKIND[z.zk].score : null);
          H.tick(0.5);
        }
      } finally { xpPopup = xp0; }
      out.chaines = { bonus, crans: pops.filter((p) => p[2] === 'chain').map((p) => p[0] + ' ' + p[1]) };
      if (bonus[0] !== 0 || bonus[1] !== 20 || bonus[2] !== 40) fail('trois morts en 1,5 s : ' + bonus.slice(0, 3) + ' au lieu de 0, 20, 40');
      if (bonus[3] !== 40 || bonus[4] !== 80 || bonus[5] !== 0) fail('chaîne de cinq puis un mort 2,5 s après : ' + bonus + ' au lieu de 0, 20, 40, 40, 80, 0');
      const want = [[20, 'Doublé'], [40, 'Triplé'], [40, 'Triplé'], [80, 'Carnage']].map(([p, n]) => '+' + p + ' ' + _t(n));
      if (out.chaines.crans.join('|') !== want.join('|')) fail('crans affichés : ' + out.chaines.crans.join(', ') + ' au lieu de ' + want.join(', '));
      fillScoreboard();
      const trs = [...document.querySelectorAll('#board0 tbody tr')], me = trs.find((r) => r.classList.contains('me')), cells = me ? [...me.children].map((c) => c.textContent) : null;
      out.tableau = { lignes: trs.length, moi: cells, unSeulCamp: $('board').classList.contains('one') };
      if (!cells || +cells[1] !== SVSTAT.score || +cells[2] !== E.zKills || E.zKills !== 6) fail('tableau des scores : ' + JSON.stringify(cells) + ' au lieu du score ' + SVSTAT.score + ' et de ' + E.zKills + ' morts abattus');
      if (trs.length !== 1 || !out.tableau.unSeulCamp) fail('tableau des scores en solo : ' + trs.length + ' lignes, un seul camp : ' + out.tableau.unSeulCamp);
      // un compagnon (un bot allié remis en jeu le temps d'un mort) : son mort abattu et ses points au tableau, rien au score du joueur
      const bot = entities.find((e) => !e.isPlayer && !e.isZombie && !e.isRemote && e.team === E.team);
      if (bot) {
        const s1 = SVSTAT.score, k1 = E.zKills; bot.off = false;
        try {
          H.kill(bot, 'M4A1', true); fillScoreboard();
          const row = [...document.querySelectorAll('#board0 tbody tr')].map((r) => [...r.children].map((c) => c.textContent)).find((c) => c[0] === boardName(bot));
          out.compagnon = { ligne: row, score: bot.svScore, morts: bot.zKills };
          if (!row || +row[1] !== bot.svScore || +row[2] !== 1 || !(bot.svScore > 40) || SVSTAT.score !== s1 || E.zKills !== k1) fail('compagnon au tableau des scores : ' + JSON.stringify(out.compagnon));
        } finally { bot.off = true; }
      }
      return { out, fails };
    });
    // le résumé envoyé au serveur des comptes (l'appel capté) : les morts abattus de la partie, aucun joueur éliminé
    const B = await page.evaluate(async () => {
      const E = PL.ent, sent = [], api = acctApi, keep = { user: ACCT.user, state: ACCT.state, match: ACCT.match };
      acctApi = async (name, body) => { sent.push([name, JSON.parse(JSON.stringify(body === undefined ? null : body))]); return { ok: false, status: 0, data: null }; };
      try {
        ACCT.user = { username: 'banc' }; ACCT.state = 'ready'; ACCT.match = { t0: 0, token: 'banc', online: false, map: CURMAP.id, mode: MATCH.mode };
        await acctMatchEnd('loss', false);
      } finally { acctApi = api; Object.assign(ACCT, keep); }
      const m = sent.find((x) => x[0] === 'match-end');
      return { resume: m && m[1] ? m[1].summary : null, morts: E.zKills };
    });
    A.out.compte = B;
    if (!B.resume) A.fails.push('score : acctMatchEnd n’envoie pas de résumé');
    else {
      if (B.resume.zKills !== B.morts || !(B.morts > 0)) A.fails.push('score : le résumé de fin porte zKills ' + B.resume.zKills + ' au lieu de ' + B.morts);
      if (B.resume.kills !== 0) A.fails.push('score : le résumé de fin porte kills ' + B.resume.kills + ' dans une partie sans joueur éliminé');
    }
    const C = await page.evaluate(() => {
      const out = {}, fails = [], fail = (m) => fails.push('records : ' + m), E = PL.ent, H = window.__sc, KEY = 'bl_surv_rec_v1';
      const rec = () => JSON.parse(localStorage.getItem(KEY) || '{}');
      const run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f && f() === false) break; matchTick(1 / 30, false); } };
      const tile = (l) => { const t = [...document.querySelectorAll('#endStats .st')].find((q) => q.querySelector('span') && q.querySelector('span').textContent === l); return t && t.querySelector('b') ? t.querySelector('b').textContent : null; };
      const screen = () => ({ ruban: !!document.querySelector('#endStats .sv-rec'), marques: [...document.querySelectorAll('#endStats .st.rec span')].map((s) => s.textContent), vagues: tile(_t('Vagues tenues')), score: tile(_t('Score')) });
      const ending = () => { if (MATCH.state === 'finish') finDone(); return MATCH.state; };
      localStorage.removeItem(KEY);
      // 1. une vraie partie : la vague 1 et ses morts abattus, puis à terre deux fois, seul : la fin
      H.fresh(); SV.t = 0.05; run(0.2);
      run(90, () => { E.health = 1e9; E.alive = true; for (const z of zombiesUp()) applyDamage(z, 999, E, 'M4A1', true, new V3(0, 0, -1), E.pos.clone()); if (SV.phase === 'prep') return false; });
      SV.t = 1e9; run(1);
      const sc = SVSTAT.score, key = CURMAP.id + '|1|solo|10';
      E.health = 20; applyDamage(E, 50, ZOMBIES[0], 'Zombie', false, new V3(0, 0, 1), E.pos.clone()); run(6);
      E.health = 10; applyDamage(E, 50, ZOMBIES[0], 'Zombie', false, new V3(0, 0, 1), E.pos.clone()); run(1.5);
      out.partie = { phase: SV.phase, resultat: SV.result, vagues: SVSTAT.bestWave, score: sc, morts: SVSTAT.kills, etat: MATCH.state };
      if (SV.phase !== 'over' || SVSTAT.bestWave !== 1) { fail('la partie ne finit pas, une vague tenue : ' + JSON.stringify(out.partie)); return { out, fails }; }
      out.partie.etat = ending();
      const r1 = rec(); out.premiere = { cles: Object.keys(r1), record: r1[key], ecran: screen() };
      if (!r1[key] || r1[key].wave !== 1 || r1[key].score !== sc || !(sc > 0)) fail('la partie finie n’écrit pas son record sous ' + key + ' : ' + JSON.stringify(r1));
      if (out.premiere.ecran.ruban) fail('la première partie de la clé montre le bandeau du record');
      if (out.premiere.ecran.score.replace(/\s/g, '') !== String(sc)) fail('l’écran de fin ne montre pas le score de la partie : ' + out.premiere.ecran.score + ' au lieu de ' + sc);
      // 2. une meilleure partie, puis 3. une moins bonne (finies comme la vraie : survOver, l'annonce, l'écran de fin)
      const end = (w, s) => { H.fresh(); SV.wave = w + 1; SVSTAT.bestWave = w; SVSTAT.score = s; survOver('loss'); ending(); return screen(); };
      const b = end(3, sc + 500), r2 = rec();
      out.meilleure = { ecran: b, record: r2[key] };
      if (!b.ruban) fail('une meilleure partie ne montre pas le bandeau du record');
      if (b.marques.length !== 2) fail('tuiles marquées : ' + JSON.stringify(b.marques) + ' au lieu des vagues et du score');
      if (!r2[key] || r2[key].wave !== 3 || r2[key].score !== sc + 500) fail('une meilleure partie ne change pas le record : ' + JSON.stringify(r2[key]));
      // (lisible : la grille, chaque tuile et le bandeau tiennent dans leur largeur)
      const g = $('endStats'), over = [...g.querySelectorAll('.st, .st span, .st b')].filter((q) => q.scrollWidth > q.clientWidth + 1 && getComputedStyle(q).overflow !== 'hidden').length;
      out.meilleure.largeur = { grille: [g.scrollWidth, g.clientWidth], debordent: over, fenetre: [innerWidth, innerHeight] };
      if (g.scrollWidth > g.clientWidth + 1 || over) fail('l’écran de fin déborde : ' + JSON.stringify(out.meilleure.largeur));
      const c = end(1, 100), r3 = rec();
      out.moinsBonne = { ecran: c, record: r3[key] };
      if (c.ruban || c.marques.length) fail('une moins bonne partie montre le bandeau du record');
      if (c.score !== '100') fail('une moins bonne partie : le score affiché est ' + c.score);
      if (!r3[key] || r3[key].wave !== 3 || r3[key].score !== sc + 500) fail('une moins bonne partie change le record : ' + JSON.stringify(r3[key]));
      // 4. en équipe : un compagnon, ou un autre joueur vu dans la partie
      H.fresh(); SV.mates = 1; const k1 = survRecKey(); SV.mates = 0; SVSC.team = true; const k2 = survRecKey(); SVSC.team = false;
      out.equipe = [k1, k2];
      if (k1 !== CURMAP.id + '|1|team|10' || k2 !== k1) fail('clé en équipe : ' + k1 + ', ' + k2);
      return { out, fails };
    });
    R.score = Object.assign(A.out, { records: C.out });
    R.fails.push(...A.fails, ...C.fails);
  }
  // ---------- RETOUR AU COMBAT (6.4.0, src/09ib-survie-retour.js) ----------
  {
    const D = await page.evaluate(RETOUR);
    R.retour = D.out; R.fails.push(...D.fails);
  }
  if (perr.length) { R.fails.push('erreurs dans la page'); console.log(perr.slice(0, 5).join('\n')); }
  await browser.close();
  // (la page en anglais : les spécialités seules)
  {
    const P = await openGame({ w: 480, h: 270, settings: { quality: 'low', map: MAP, mode: 'zombie', limitZombie: 10, survMates: 0, difficulty: 1, lang: 'en' }, noHdri: true, page: process.env.PAGE });
    await P.page.evaluate(() => { LOCK.fallback = true; startMatch({}); SV.phase = 'prep'; SV.t = 1e9; SV.wave = 0; SV.toSpawn = 0; SV.horde = null; });
    roles.en = await P.page.evaluate(ROLES);
    // le bandeau du vote et du dernier carré, en anglais
    const enRet = await P.page.evaluate(() => {
      const E = PL.ent, run = (sec, f) => { for (let i = 0; i < Math.round(sec * 30); i++) { if (f) f(); matchTick(1 / 30, false); } };
      const banner = () => { const b = document.querySelector('#survHud .sv-ret'); return b && b.classList.contains('on') ? b.firstChild.textContent + ' | ' + b.lastChild.textContent : ''; };
      SV.t = 25; run(0.3); const vote = banner();
      SV.phase = 'wave'; SV.wave = 2; SV.comp = survWaveComp(2); SV.toSpawn = 1; SV.spawnT = 1e9; SV.evT = 1e9; SV.horde = null;
      run(2, () => { E.health = 20; PL.lastDmgT = MATCH.time; });
      return { vote, carre: banner() };
    });
    roles.en.out.retour = enRet;
    if (!/^ \| The (bell|PA) starts the wave early$/.test(enRet.vote)) roles.en.fails.push('en : bandeau du vote ' + JSON.stringify(enRet.vote));
    if (!/^Last stand \d+ s \| Less damage, faster actions, points x2$/.test(enRet.carre)) roles.en.fails.push('en : bandeau du dernier carré ' + JSON.stringify(enRet.carre));
    const errs = P.logs.filter((l) => l.includes('pageerror'));
    if (errs.length) { roles.en.fails.push('en : erreurs dans la page'); console.log(errs.slice(0, 5).join('\n')); }
    await P.browser.close();
  }
  R.specialites = {};
  for (const [k, v] of Object.entries(roles)) { R.specialites[k] = v.out; R.fails.push(...v.fails); }
  if (roles.fr.out.langue !== 'fr' || roles.en.out.langue !== 'en') R.fails.push('langues des pages : ' + roles.fr.out.langue + ', ' + roles.en.out.langue);
  console.log(JSON.stringify(R, null, 1));
  console.log(R.fails.length ? 'ÉCHEC\n  ' + R.fails.join('\n  ') : 'OK');
  process.exit(R.fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
