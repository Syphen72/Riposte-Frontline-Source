/* L'image (6.5.0) : ce que les yeux ne vérifient qu'une fois est compté ici.
   node image.js [page.html] [dossier de captures]
   - profondeur : toutes les cibles de rendu ont 24 bits (three r147 en donne 16, d'où des rayures au loin) ;
   - anticrénelage : le même à chaque image, avec et sans occlusion ambiante ; deux images d'une scène arrêtée sont identiques ;
   - lueur des lampes : cibles en demi-flottant, et la passe finale lit la bonne texture après un changement de taille ;
   - luminosité (Options, Vidéo) : rangée, mire, effet immédiat, bornes, le noir reste noir ;
   - feuillages : chaque région de l'atlas montre sa plante, la lumière du ciel est dans la matière ;
   - Holloway et Halcyon : le contour de lune éclaire les morts, et seulement là ;
   - Simoun : les voiles de sable s'effacent à leurs deux bouts ; Tephra : on voit à travers les fenêtres, qui ont un cadre ;
   - aucune erreur de shader ni de page. */
const { openGame } = require('./common');
const path = require('path'), fs = require('fs');
const OUT = process.argv[3] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
let bad = 0, n = 0;
const say = (ok, m, d = '') => { n++; if (!ok) bad++; console.log((ok ? 'ok     ' : 'ECHEC  ') + m + (d !== '' ? ' : ' + d : '')); };
const INIT = `(() => { const P = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype; window.__rb = {}; if (!P) return;
  for (const [k, i] of [['renderbufferStorage', 1], ['renderbufferStorageMultisample', 2]]) { const f = P[k]; P[k] = function (...a) { const h = '0x' + a[i].toString(16); window.__rb[h] = (window.__rb[h] || 0) + 1; return f.apply(this, a); }; } })()`;
(async () => {
  const t0 = Date.now(), el = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
  const { browser, page, logs } = await openGame({ page: process.argv[2] || process.env.PAGE, w: 1100, h: 620, init: INIT, settings: { quality: 'high', map: 'sable', difficulty: 1 } });
  const E = (f, a) => page.evaluate(f, a);
  const DRAW = (k) => E((k) => new Promise((r) => { GPUX.halt = false; let i = 0; const f = () => { if (++i > k) { GPUX.halt = true; requestAnimationFrame(() => r()); } else requestAnimationFrame(f); }; requestAnimationFrame(f); }), k);
  const lum = async () => { const b = (await page.screenshot({ timeout: 240000 })).toString('base64'); return E(async (u) => { const im = new Image(); im.src = 'data:image/png;base64,' + u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, im.width, im.height).data; let s = 0, lo = 255; for (let i = 0; i < D.length; i += 4) { const v = 0.2126 * D[i] + 0.7152 * D[i + 1] + 0.0722 * D[i + 2]; s += v; if (v < lo) lo = v; } return { moy: +(s / (D.length / 4)).toFixed(2), min: +lo.toFixed(1) }; }, b); };
  try {
    // ---------- rangée de luminosité, au menu ----------
    let r = await E(() => { GPUX.halt = true; uiGo('options'); const tabs = [...document.querySelectorAll('#scr-options [role=tab]')], out = { onglets: tabs.map((b) => b.textContent) };
      for (const b of tabs) { b.click(); const m = document.querySelector('#scr-options .mire'); if (!m) continue; const row = m.closest('.orow'), inp = row.querySelector('input'), o = row.querySelector('output'), bg = () => [getComputedStyle(m).backgroundColor, getComputedStyle(m.firstChild).backgroundColor];
        out.onglet = b.textContent; out.val = o.textContent; out.b0 = bg(); inp.value = '1.4'; inp.dispatchEvent(new Event('input', { bubbles: true })); out.b1 = bg(); out.regle = Settings.bright; out.val1 = o.textContent; out.ecrit = JSON.parse(localStorage.getItem('dc_settings') || '{}').bright; const R = row.getBoundingClientRect(), M = m.getBoundingClientRect(), O = o.getBoundingClientRect(); out.dedans = M.left >= R.left - 1 && O.right <= R.right + 1 && o.scrollWidth <= o.clientWidth + 1;
        inp.value = '1'; inp.dispatchEvent(new Event('input', { bubbles: true })); break; }
      return out; });
    const G = (s) => +(/(\d+)/.exec(s || '') || [0, 0])[1];
    say(!!r.onglet && r.regle === 1.4 && r.ecrit === 1.4, 'la luminosité se règle dans les options et s\u0027enregistre', JSON.stringify([r.onglet, r.val, r.val1, r.regle, r.ecrit]));
    say(r.b0 && G(r.b0[1]) > G(r.b0[0]) && G(r.b0[1]) - G(r.b0[0]) < 40 && G(r.b1[0]) > G(r.b0[0]), 'la mire montre un carré à peine visible, qui s\u0027éclaircit avec le réglage', JSON.stringify([r.b0, r.b1]));
    say(r.dedans === true, 'la rangée tient sans être coupée');
    // ---------- profondeur et lueur, en partie ----------
    await E(async () => { await mapEnsure('sable'); LOCK.fallback = true; startMatch({}); for (let i = 0; i < 6; i++) matchTick(1 / 30, false); document.querySelectorAll('body > *:not(canvas)').forEach((e) => { e.style.display = 'none'; }); MATCH.state = 'capture'; VM.root.visible = false; for (const e of entities) if (e.model) e.model.root.visible = false; camera.position.set(0.5, 1.62, 31); camera.lookAt(6, 3.2, 33.6); camera.fov = 58; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); const U = FinalShader.uniforms; U.uDamage.value = U.uHurt.value = U.uFlash.value = U.uDesat.value = 0; });
    await DRAW(3);
    r = await E(() => ({ rb: window.__rb, wgl2: renderer.capabilities.isWebGL2, msaa: resolveQuality().msaa }));
    say(!r.rb['0x81a5'] && (r.rb['0x81a6'] || r.rb['0x88f0'] || r.rb['0x8cac'] || 0) > 0, 'aucune cible en profondeur 16 bits', JSON.stringify(r));
    r = await E(() => {
      const gl = renderer.getContext(), c = renderer.domElement, v0 = vmPass.render, ao0 = Settings.ao, S = [], out = {}; vmPass.render = function (rd, wb, rb) { S.push(rb.samples); return v0.apply(this, arguments); };
      const shot = () => { renderFrame(0); renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null); const b = new Uint8Array(c.width * c.height * 4); gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      for (const ao of [false, true]) { Settings.ao = ao; applyQuality(); S.length = 0; shot(); const I = [shot(), shot(), shot()]; let d = 0, lit = 0; for (let i = 0; i < I[0].length; i++) { if (I[0][i] > 40) lit++; if (Math.abs(I[1][i] - I[0][i]) > 8 || Math.abs(I[2][i] - I[0][i]) > 8) d++; } out[ao ? 'avec occlusion ambiante' : 'sans occlusion ambiante'] = { echantillons: S.slice(), differents: d, dessinee: lit > c.width * c.height }; }
      vmPass.render = v0; Settings.ao = ao0; applyQuality(); return { attendus: RQ.q.msaa, out };
    });
    for (const k in r.out) say(r.attendus > 0 && r.out[k].dessinee && r.out[k].echantillons.length === 4 && r.out[k].echantillons.every((s) => s === r.attendus) && !r.out[k].differents, `${k}, chaque image a le même anticrénelage et une scène arrêtée ne bouge pas`, JSON.stringify([r.attendus, r.out[k]]));
    r = await E(() => { const b = bloomPass, L = [b.renderTargetBright, ...b.renderTargetsHorizontal, ...b.renderTargetsVertical]; return { n: L.length, types: [...new Set(L.map((t) => t.texture.type))], demi: THREE.HalfFloatType, lue: FinalShader.uniforms.tBloom.value === b.renderTargetsHorizontal[0].texture || (FinalShader.uniforms.tBloom.value || {}).uuid === b.renderTargetsHorizontal[0].texture.uuid }; });
    say(r.n === 11 && r.types.length === 1 && r.types[0] === r.demi, 'la lueur des lampes se calcule en demi-flottant', JSON.stringify(r));
    await page.setViewportSize({ width: 940, height: 540 }); await DRAW(3);
    r = await E(() => { const b = bloomPass, t = FinalShader.uniforms.tBloom.value; return { lue: !!t && t === b.renderTargetsHorizontal[0].texture, l: b.renderTargetsHorizontal[0].width, type: b.renderTargetsHorizontal[0].texture.type === THREE.HalfFloatType }; });
    say(r.lue && r.type, 'après un changement de taille, la passe finale lit toujours la bonne lueur', JSON.stringify(r));
    // ---------- effet du réglage sur l'image ----------
    const L = {}; for (const b of [0.7, 1, 1.6]) { await E((b) => { Settings.bright = b; }, b); await DRAW(2); L[b] = await lum(); if (OUT) await page.screenshot({ path: path.join(OUT, `luminosite-${b}.png`), timeout: 240000 }); }
    await E(() => { Settings.bright = 1; });
    say(L[0.7].moy < L[1].moy * 0.9 && L[1.6].moy > L[1].moy * 1.15, 'l\u0027image fonce à 70 % et s\u0027éclaircit à 160 %', JSON.stringify(L));
    say(L[1.6].min < 40, 'le noir reste noir à 160 %', L[1.6].min);
    r = await E(() => { const v = []; for (const b of ['', null, undefined, -3, 0, 99, 'x']) { Settings.bright = b; v.push(brightOf()); } Settings.bright = 1; return v; });
    say(r.every((v) => v >= 0.7 && v <= 1.6), 'une valeur abîmée ne casse pas l\u0027image', r.join(' '));
    // ---------- feuillages ----------
    r = await E(() => { const im = foliageAtlas().map.image, S = im.width, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const out = {};
      for (const k of ['bush', 'grass', 'flower']) { const [u, v, w, h] = FOL[k], D = g.getImageData(Math.round(u * S) + 6, Math.round(v * S) + 6, Math.round(w * S) - 12, Math.round(h * S) - 12).data; let t = 0, rose = 0, jaune = 0, vert = 0; for (let i = 0; i < D.length; i += 4) { if (D[i + 3] < 128) continue; t++; const [R, G, B] = [D[i], D[i + 1], D[i + 2]]; if (R > G * 1.35 && B > G) rose++; else if (R >= G * 0.9 && G > B * 1.4) jaune++; else if (G > R * 1.05) vert++; } out[k] = { plein: +(t / (D.length / 4)).toFixed(2), rose: +(rose / t).toFixed(2), jaune: +(jaune / t).toFixed(2), vert: +(vert / t).toFixed(2) }; }
      return out; });
    say(r.flower.rose > 0.12 && r.bush.rose < 0.01 && r.grass.rose < 0.03, 'les fleurs sont des fleurs, ni buisson ni herbe', JSON.stringify(r));
    say(r.bush.vert > 0.6 && r.grass.jaune > 0.5, 'les buissons sont verts et les herbes sèches');
    r = await E(() => { const m = MAT.foliage, s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s, renderer); return { ciel: /iblIrradiance \* RECIPROCAL_PI \* material\.diffuseColor/.test(s.fragmentShader), env: !!(scene.environment || m.envMap), force: m.envMapIntensity }; });
    say(r.ciel && r.env, 'les feuilles reçoivent la lumière du ciel', JSON.stringify(r));
    say(await E(() => WMU.uBody.value.getHex() === 0 && WMU.uBody.value.r === 0), 'pas de contour de lune en plein jour');
    // ---------- Simoun : bouts des voiles ----------
    r = await E(async () => { await mapEnsure('simoun'); const v = (SMP.life || []).find((q) => q.k === 'veil'); if (!v) return null; const a = v.g.geometry.attributes.color, N = a.count / 26; let bouts = 0, coeur = 1; for (let i = 0; i < N; i++) { const at = (k) => a.getW(i * 26 + k * 2); bouts = Math.max(bouts, at(0), at(12)); coeur = Math.min(coeur, at(6)); } return { voiles: N, bouts, coeur, prise: v.mats[0].vertexColors }; });
    say(r && r.voiles > 5 && r.bouts === 0 && r.coeur > 0.95 && r.prise, 'les voiles de sable s\u0027effacent à leurs deux bouts', JSON.stringify(r));
    // ---------- Tephra : fenêtres ----------
    r = await E(async () => { await mapEnsure('tephra'); let vitres = 0, faces = 0; scene.traverse((o) => { if (o.isMesh && o.material === MAT.glassTp) { vitres++; faces += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); const m = MAT.glassTp;
      const vue = (x0, z0, x1, z1, y) => lineClear(new V3(x0, y, z0), new V3(x1, y, z1)); return { vitres, faces, clair: m.transparent && m.opacity < 0.4 && m.side === THREE.DoubleSide && !m.depthWrite, salle: vue(4, 15.25, 10, 15.25, 1.6), mur: vue(4, 18.2, 10, 18.2, 1.6), pas: COL.filter((c) => c.m === 'glass').length }; });
    say(r.vitres > 0 && r.faces >= 40 && r.clair, 'les fenêtres de Tephra ont un verre clair, visible des deux côtés', JSON.stringify(r));
    say(r.salle === true && r.mur === false, 'le regard passe par la fenêtre de la salle de contrôle, pas par son mur');
    // ---------- nuit : un mort à 8 m se détache mieux avec le contour ----------
    await E(async () => { Settings.mode = 'zombie'; Settings.limitZombie = 10; Settings.survMates = 0; await mapEnsure('ferme'); startMatch({}); for (let i = 0; i < 10; i++) matchTick(1 / 30, false); for (const z of ZOMBIES) zombieStow(z); for (const e of entities) if (e.model) e.model.root.visible = false; MATCH.state = 'capture'; VM.root.visible = false; document.querySelectorAll('body > *:not(canvas)').forEach((e) => { e.style.display = 'none'; }); window.CORPS = WMU.uBody.value.clone(); });
    say(await E(() => CORPS.r > 0.01 && CORPS.b >= CORPS.r), 'Holloway a son clair de lune sur les corps', await E(() => [CORPS.r, CORPS.g, CORPS.b].map((v) => v.toFixed(3)).join(' ')));
    const spot = await E(() => { let s = 4242; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let k = 0; k < 6000; k++) { const i = Math.floor(R() * NAV.count); if (NAV.comp[i] !== NAV.mainComp) continue; const a = new V3(NAV.nx[i], NAV.ny[i], NAV.nz[i]), t = R() * TAU, x = a.x + Math.sin(t) * 8, z = a.z + Math.cos(t) * 8, j = navNode(x, a.y, z); if (j < 0 || Math.abs(NAV.ny[j] - a.y) > 0.4 || Math.hypot(NAV.nx[j] - x, NAV.nz[j] - z) > 0.6 || ![1.6, 0.9, 0.3].every((h) => lineClear(new V3(a.x, a.y + 1.62, a.z), new V3(x, NAV.ny[j] + h, z)))) continue;
        const e = zombieSpawn('shambler', x, z, Math.atan2(-(a.x - x), -(a.z - z))); e.vel.set(0, 0, 0); for (let q = 0; q < 8; q++) zombiePose(e, 1 / 30); layoutSoldier(e.model, true); window.ZZ = e; camera.position.set(a.x, a.y + 1.62, a.z); camera.lookAt(x, a.y + 1, z); camera.fov = 40; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); const pr = (h) => { const v = new V3(x, NAV.ny[j] + h, z).project(camera); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }, T = pr(1.85), B = pr(0), q = (B[1] - T[1]) * 0.3; window.CADRE = [T[0] - q, T[1], T[0] + q, B[1]].map(Math.round); return [a.x, a.z, x, z].map((v) => +v.toFixed(1)); } return null; });
    const im = {}; for (const [k, vis, on] of [['vide', 0, 0], ['sans', 1, 0], ['avec', 1, 1]]) { await E(([vis, on]) => { ZZ.model.root.visible = !!vis; WMU.uBody.value.copy(CORPS).multiplyScalar(on); for (const l of csm.lights) l.shadow.needsUpdate = true; }, [vis, on]); await DRAW(2); im[k] = (await page.screenshot({ timeout: 240000, path: OUT ? path.join(OUT, `mort-${k}.png`) : undefined })).toString('base64'); }
    r = await E(async ([v, a, b]) => { const load = async (u) => { const im = new Image(); im.src = 'data:image/png;base64,' + u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); load.w = im.width; return x.getImageData(0, 0, im.width, im.height).data; }; const V = await load(v), A = await load(a), B = await load(b), l = (D, k) => 0.2126 * D[k] + 0.7152 * D[k + 1] + 0.0722 * D[k + 2]; let px = 0, sa = 0, sb = 0, na = 0, nb = 0; const [x0, y0, x1, y1] = CADRE; /* (le corps seulement : autour, l'herbe bouge d'une image à l'autre) */ for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = (y * load.w + x) * 4, v = l(V, k), p = l(A, k), q = l(B, k); if (Math.abs(p - v) < 3 && Math.abs(q - v) < 3) continue; px++; sa += p; sb += q; if (Math.abs(p - v) > 14) na++; if (Math.abs(q - v) > 14) nb++; } return { px, sans: +(sa / px).toFixed(1), avec: +(sb / px).toFixed(1), nets: [na, nb] }; }, [im.vide, im.sans, im.avec]);
    say(spot && r.px > 300 && r.avec > r.sans + 1 && r.avec < r.sans + 40, 'le contour éclaire un mort à 8 m sans le rendre fluorescent', JSON.stringify([spot, r]));
    const e = logs.filter((l) => /pageerror|WebGLProgram|ERROR:/.test(l)); say(!e.length, 'aucune erreur de page ni de shader', e.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { bad++; console.log('ECHEC  le banc s\u0027est arrêté : ' + String((e && e.stack) || e).slice(0, 900)); } finally { await browser.close(); }
  console.log(bad ? `\n${bad} échec(s) sur ${n} (${el()})` : `\ntout est bon : ${n} vérifications (${el()})`); process.exit(bad ? 1 : 0);
})();
