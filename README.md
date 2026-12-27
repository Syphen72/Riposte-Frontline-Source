<h1 align="center"><img src="assets/logo.webp" alt="Breachline" width="640"></h1>

**Breachline** is a free first-person shooter played in the browser, on desktop and on phones.

It is built on the open-source code of Riposte: Frontline by BenDBSS (https://github.com/BenDBSS/Riposte-Frontline-Source),
version 5.6.0, used under the MIT License (`LICENSE`). Breachline has its own name, logo and icons; `NOTICE.md` lists the other
items of the original that are not under the MIT License (music, soldier animations, some sounds) and their terms.

## What Breachline adds

Breachline 6.0 builds on Riposte: Frontline 5.6 with environmental destruction, vertical movement, deployables and new
killstreaks. Everything is procedural code in `src/`, with no new asset files.

| System | Where | In play |
| --- | --- | --- |
| Breachable walls | `src/04d-breches.js`, `wallOpen` option `breach` | Marked wall sections open under a rocket, two grenades or an airstrike. The opening is real: collision goes, bullets and sight pass, and bots path through it at once (their nav is built with the openings and gated while closed). Khamsin has 8. |
| Decor damage | `src/04c-degats.js` | Facade windows shatter (state kept and synced). Parked cars and trucks smoke, burn, explode and leave wrecks. Red barrels, gas bottles and red jerrycans cook off and chain. Small crates splinter. |
| RPG-7 and Demolition class | `src/06ob-lanceurs.js`, `src/07f-roquettes.js` | Secondary-slot launcher with a visible rocket, smoke trail and backblast. Arms after 6 m (a dud before that), strong against helicopters, mechas, vehicles and walls. New preset class: MP5, RPG-7, mines. |
| Mines | `src/08i-mines.js` | Bounding mine and claymore, placed with the equipment key. Blinking light, red beams and a soft beep give them away; a bullet destroys them, a nearby blast sets them off. |
| Grapple | `src/08k-grappin.js` | V, gamepad LB (B in the bumper layout) or the touch button. Two charges, 9 s recharge. Hooks walls and block tops with somewhere to stand and vaults you onto the top. Jump to let go. |
| Sentry turret (5 kills) | `src/08j-tourelle.js` | Placed in front of you, locks on with a red laser, fires heavy tracers for 75 s or 240 rounds. Bots shoot it. |
| Robot dog (9 kills) | `src/08l-chien.js` | Procedural quadruped with a back turret. Follows you on the bot nav, attacks visible enemies, self-destructs after a short warning when destroyed. |
| Vehicle combat | `src/08d-heli.js`, `src/08f-mecha.js`, `src/04-fx.js` | Heavy tracers on every helicopter and mecha round with near-miss feedback. Explosions hurt helicopters; they smoke, burn, crash into roofs or streets, explode and burn as wrecks. The mecha's death has secondary explosions. |
| Shared unit base | `src/08h-unites.js` | Owner-simulated deployables (mines, turret, dog) with hit rays, blast damage, presence sync for late joiners, and bot reactions. |

Multiplayer follows the existing model: the shooter or owner simulates, decor that changes collision (vehicles, barrels, breach
walls) is decided by the host, and the host's state packets carry the decor state for players who join mid-match.

### Squad command: pings and orders (6.5)

One control, two gestures, the same on every device. A short press marks what you are looking at for you and your team. Holding it opens a
ring of four orders for the bots of your team. It works in every mode with teammates, survival and online included; in free for all there is
nobody to talk to and the control does nothing (the d-pad inspects the weapon, as before).

| Device | Ping | Order | Cancel |
| --- | --- | --- | --- |
| Keyboard and mouse | X (Options, Controls to change it) or middle click | hold 0.22 s, move the mouse towards a sector, release | back to the centre, or right click |
| Gamepad, all three layouts | d-pad left | hold, push the look stick, release (the last sector stays chosen when the stick springs back) | B |
| Touch | the Ping button, beside Grapple | hold, slide, release | slide back to the button |

The ring, clockwise from the top: Follow me (90 s), Go there or Take B, As you were, Hold here, Hold B or Board up. The view stands still
while it is open; walking, jumping and firing go on. Go there and Hold here are dimmed when nobody could stand on the spot you aim at. A
second tap on the same spot within 0.6 s turns the mark into a Danger mark. Downed in survival, a tap calls for help where you lie.

| System | Where | How it works |
| --- | --- | --- |
| Pings and the ring | `src/09mb-pings.js` | What the crosshair rests on (`pingResolve`): enemy, enemy machine, domination point, item, survival opening, breachable panel, place; never through a wall, smoke or the corn, except a domination point, picked by its letter on the screen. An enemy's mark stays where he was. Five shapes, so colour is never the only sign. Eight marks at most, three per player, with a few tokens against spam. The team's bots learn where a marked enemy is and none runs to it, but in Domination a mark less than 20 m from a point you hold can make the team plan send one more bot there; outside survival, a teammate's kill on an enemy you marked less than 6 s ago gives you +25 (Spotted). |
| Orders | `src/07db-ordres.js` | Three bots go or follow, two hold. Bots answer on the radio lines above the chat (in the kill feed on touch), their chevron turns yellow. |
| Look | `shell.html` (`#pingMarks`, `#ordWheel`, `#radioLog`) | On screen, on the edge of the screen with an arrow, and on the minimap. A domination point has no extra mark: its letter is circled. |
| Inputs | `src/08a-binds.js`, `src/08-player.js`, `src/09qc-manette.js`, `src/09q-tactile.js`, `src/09qb-tactile-layout.js` | A key already taken by the player moves the new action to a free one (stored apart, `Settings.pingKey`, so that 6.4 can still read the saved keys); a touch layout saved before 6.5 gets the button on a free spot or, with no room left, in the layout editor, ready to be placed. |
| Online | events `pg`, `or`, `oa` (`src/09c-net.js`) | Every page receives a mark, only those of the author's team show it, with the name (`pingIn`). The host runs the bots, so it answers the orders. Pages older than 6.5 ignore the three events; the protocol number did not change. |

Unticking "Team pings and orders on screen" (Options, Game, under Interface) hides the marks and radio lines of the others; a player muted in
the lobby loses his too. Checks: `tools/dev/visual/designation.js` (targets, inputs, ring, cost) and `ordres-reseau.js` (a host and two guests).

### Survival (6.1 to 6.3)

A co-op mode against waves of the dead, on its own maps (Holloway, an isolated farm at night; Halcyon, a two-storey shopping mall).
It is reached from the main menu (Survie) or by picking a survival map in a lobby; the other modes stay as they were.

| System | Where | In play |
| --- | --- | --- |
| Mode and waves | `src/09ia-survie.js` | Up to 8 survivors online, or one player with up to 3 bot companions. Preparation, then waves that grow with the wave number, the player count and the difficulty, mixing the five kinds. Objectives (generator, pickup) and an escape after the last wave, or endless. Announced events: a horde from one side, a power failure, a supply drop. Downed instead of dead, revived by a teammate (in solo, by a bot companion: the run goes on while one of them can still get you up before you bleed out) or once by adrenaline; dead players watch a teammate and come back when the wave is held. Points, end statistics. The wave title shows the wave over the number to hold (Wave 3 / 10); the night card sits under it, then the drop arrow, the shop crate, the back-in-the-fight banner and the elite bar stack in `#svStack`, and the team score panel is hidden in survival. |
| Team play | `src/09ib-survie-equipe.js` | Host announcements (`survSay`: waves, hordes, walls, drops) travel as dictionary keys and are translated on each guest (a new banner registers its key with `survSayKeys`, from any file); class specialties (medic, engineer, demolition, assault), published by the host and shown in the team list; drop spots kept clear of buildings, vehicles and props. The team list (`#svTeam`) sits in the minimap column, under the zone name, and the kill feed starts below it. |
| Companions | `src/09ib-survie-compagnons.js` | Solo only (`Settings.survMates`). Each one works down the same list: revive the downed player (the nearest one goes, 3.5 s, bleed-out paused meanwhile), then the player's order (`src/07db-ordres.js`; Board up gives an opening to the nearest one who has no other yet), then his own place: an opening of the room where the player has settled (close to it in quiet moments, three metres back when the dead are at it, standing or crouched, whichever sees between the boards), or a spot around him outdoors and on the move, out of his line of fire and out of doorways whenever there is another. The dead on the player come before all that: he turns round and shoots them ahead of any other dead in sight, or runs to the player when a wall, standing corn or smoke is in the way, unless an order has posted him somewhere; only one that is coming at himself and is already within 2.4 m goes first. One that claws at boards from outside holds nobody. With his hands busy (a revive, boards, a door) he does not shoot. Against the dead they take no cover and chase nobody: they stand still and shoot what they see, back away from anything that comes at them within 4 m without leaving the building, and return to their place while shooting. In quiet moments they repair, and nail boards from the shared stock, always leaving four to the player; they never close by themselves a door nobody has boarded. A closed door between a companion and his place: he opens it (or takes the boards down), walks through and puts everything back. Their damage is multiplied by `COMPAGNON.dmg` (0.45), so the player still kills more than either of them. Measured on the farm at Regular with two of them and a player who stays home and shoots one dead every 1.6 s, medians over 24 nights: that player takes 48 damage a minute at wave 5 and 130 at wave 9, against 93 and 380 in 6.4.0, when they wandered off and died outside, and goes down 1.6 times in wave 9 instead of 6.7. Single nights vary a lot (28 to 286 at wave 9), so compare at least twenty. The team list says what each one is doing. Bench `compagnons.js`. |
| Ammunition | `src/08n-ravitaillement.js` | Each weapon gets its own share of its full reserve (launchers half as much). End of wave: a top-up to 70/55/45 % by difficulty, a full refill every fifth wave. Ammo crates placed on the map (`ammo` in the map definition): two takes each (three with three survivors or more), a take comes back over time, all at the end of the wave. Pouches dropped by the dead, more often when the team is low (guests report their reserve). An emergency magazine after 5 s dry. A supply drop every other wave from wave 4, 17-25 m out, a full refill per survivor. Full refill for points at the house crate and for every objective. Online, the host owns crates, pouches and drops and sends each guest its share. |
| The dead | `src/07g-zombies.js` | Ordinary entities of team 2 built on the soldier body (same hit zones and ragdoll), with civilian clothes and their own gait, perception (sight, smell through floors, footsteps in the same building, gunshots, explosions), pathing, separation and melee. Shambler, runner, crawler, brute, screamer. When the open path is closed, a plan (`zombiePlan`) picks the cheapest thing to get through: the first obstacle on a "soft" path (barricade, furniture) or a window, avoiding openings where others already crowd (a dead does not count itself). Its path ends on the floor of the living, never on the one below while theirs has a node (`zombieGoal`). They attack it, shove it, climb over low furniture, push physics props aside, and clamber up to a target perched within 2.1 m. Stuck detection escalates: new path, attack what is in reach, soft path, a detour, and as a last resort (out of sight, never towards the living) a step back onto the network or a return to the woods. |
| Close quarters | `src/07ga-corps-a-corps.js` | The dead wind up before they hit (shorter at higher difficulty) and miss if you step back; only a few wind up on one target at a time, the rest wait in a loose ring. Shamblers rake or grab, runners lunge, brutes slam the ground. Poise replaces the old stagger threshold. In survival a short press of the knife button shoves (staggers, flips crawlers, sends window climbers back out, tips the dead over rails and into the farm well); holding it still draws the knife, which kills a staggered or back-turned dead outright. |
| Barricades | `src/08m-barricades.js` | Planks are real collision boxes nailed one by one on windows and doors (shoot between them, nobody walks through), damaged in visible stages, torn off by the dead. A metal sheet over the boards takes the first blows. A closed door closes its nodes in the bot network (`NAV.bgate`). Heavy furniture (bookcase, wardrobe, dresser, couch) can be carried anywhere; wherever it stands it closes the network nodes it covers (`NAV.pblock`), and it wears down, shoves back and breaks, freeing its collision and its nodes. Caches of planks, tools, nails and metal sheets. One action key for everything. |
| Score and records | `src/09ib-survie-score.js` | Two counts: the wallet (`SVSTAT.points`, spent at the ammo counter through `survSpend`) and the run score (`SVSTAT.score`, only ever goes up: kills, headshots, planks, repairs, revives, objectives, chains), both fed by `survPoints`. Kills less than 1.5 s apart chain: Double +20, Triple +40 (third and fourth), Carnage +80 (fifth on); the machine that simulates the dead counts them for every player and credits guests through the `ss` stat event. Best wave and best score per map, difficulty, solo or team and wave limit are kept in the browser (`bl_surv_rec_v1`), with a New record ribbon on the end screen. Zombie kills (`zKills`) show on the scoreboard, give 25 XP each to a run without an account, weapon XP for one kill in two with that weapon (the first, the third...; all of them count in the class workshop and in the results), and travel in the account summary apart from `kills`. |
| Doors and shutters | `src/08m-barricades.js` | An opening can carry a leaf (`SGATE`, `gate` in `survOpening`): a shop's open-mesh shutter (you shoot through it, nobody walks through), a dock roll-up door (goes up only with power), a steel door, a glass door (blows, bullets and blasts shatter it for good), a fire shutter (only the security office moves it). Closed, it closes the doorway's nodes like a plank and takes blows after the metal sheet and the boards; at zero it gives way for good. Openings carry their floor height (`fl`), so upper-floor doors close the network too. Maps declare their rooms (`rooms`: name, box, height range, building). |
| Lures and the world's blasts | `src/09ib-survie-leurres.js`, `DMG_WORLD` in `src/04c-degats.js` | A short list of lures (`LURE.list`) that the dead read. One with no survivor within 6 m walks to the nearest active lure and mills around it. The farm's field bell (12 s, 60 m, 45 s cooldown) with a red fuel drum at its foot; a damaged car's alarm (12 s, 40 m, hazard lights, once per car); the mall PA in the security office, two zones (12 s, 45 s cooldown). In survival only, a blast with no player behind it (a drum a zombie bursts, a car that burns out) belongs to `DMG_WORLD`, which hurts the dead and the survivors and credits a kill to the last player who hit the hazard. Guests ring and call through `sq`, `lu` plays the lure for them, and a remote survivor takes the world's blast through `wd`. Benches `survie-leurres.js` and, online, `survie-leurres-reseau.js`. |
| Back in the fight | `src/09ib-survie-retour.js` | Dead survivors come back when the wave is held; during the preparation, a vote at the farm bell or the mall PA calls the wave early (+10 points per second skipped); the last survivor standing gets a 45 s last stand (bites x0.7, actions x0.6, points x2). Guests vote through `sq`; the state block carries the votes (`s.rd`) and the last stand (`s.ls`). |
| Named nights | `src/09ib-survie-elite.js` | Waves 5, 10, 15... add one elite: a brute scaled x1.15 (up to x1.3) with 460 x (2.2 + 0.08 x wave) x (0.6 + 0.4 x players) hit points, a boss bar and a minimap marker for everyone. On the farm, Old Holloway carries a storm lantern with its own hit sphere: a bullet in it sets him on fire for good (6 hp/s, +40 % speed, x1.5 damage taken); burning, he sets the dead he touches alight and sets off red drums within 1.5 m (owned by `DMG_WORLD`). He goes for the weakest opening of the building his prey is in and tears off boards and sheets twice as fast. In the mall, the Duty Manager opens a lowered shutter or door with no boards or sheet in 3 s (not a powered roll-up without power or in a blackout, never a fire curtain or fire door). His death drops a key; it opens a stash in 3 s (the gun cabinet upstairs in the farmhouse, the Lumière safe through the back of the shop) that gives every survivor a sentry, full ammo, a grenade and 500 points, and the team two metal sheets each. Bits 8 and 16 of a zombie's flags, `s.bo` for the bar, keys and stash, `sq` for guests, `eg` for a guest's sentry. Benches `survie-boss.js` and, online, `survie-boss-reseau.js`. |
| Shops | `src/09ib-survie-boutiques.js` | Halcyon tills on five shop counters (three guns, adrenaline, energy drink, padded jacket, CCTV): look at an item and use to buy it (0.8 s), or crouch to steal it (2.5 s, free, but the shop's anti-theft gates flash and wail 12 s as a lure, and a theft during preparation brings 3 more dead next wave; the CCTV cannot be stolen). Tills serve only players inside their shop. Neither a till nor a delivered crate gives what the player already has (the jacket worn, adrenaline at three, a turret ready); such a crate waits for a teammate. Two of each, restocked 3 waves after selling out. Holloway's kitchen radio, used from inside the kitchen: 3 offers each preparation, 2 orders at most (the second at 1.25 times its price), parachuted 20 to 30 s later into the stubble or the corn (`survDropSpot`, 8 m from any spawn of the dead and 3 m from other crates), gone after 2 waves if unopened. The host owns stock, offers and crates; a guest publishes its wallet in its presence (`zp`, with the last answer it applied, `zq`), asks through `sq` and pays on the host's answer (`sb`), once; the alarm reaches everyone through `ea`. Benches `survie-boutiques.js` and `survie-boutiques-reseau.js`. |
| The farm | `src/02yo-ferme.js`, `src/02yoa-ferme-kit.js` (the farm's prefabs) | Stone farmhouse (two floors joined by stairs with an open landing, solid attic), barn with a hayloft, tool shed, yard, fields, treeline. Collision defined with the map: nothing walkable above the roofs, bars on the upstairs window over the porch roof. Since 6.4.0 a moonlit night with low mist: dry standing corn to the west, a harvested field with round bales to the east, a silo, a windpump and its trough, a tractor in the barn, a chicken coop, a hollow well, the road's gate, power poles and an abandoned car, woods several rows deep with dead trees, tyre ruts and puddles, fireflies, chimney smoke; a furnished house (floorboards, kitchen floor, plaster, stove, sink, beds) and the barn's roof framing and work lamps. Each prefab sits on y = 0 facing +z and carries its own collision. |
| The corn | `src/09ib-survie-mais.js` | The dry corn west of the Holloway yard (`corn` in the map definition, `FRM.inCorn`) blocks sight for the dead, companions and aim assist (`cornBlocks`), not smell or hearing. Sprinting through it makes a quiet noise every 0.5 s; the dead moving through it rustle the stalks within 18 m of the listener. Nothing new on the network. |
| Night sound | `src/09ib-survie-son.js` | The six nearest dead within 22 m are heard walking (`sfxStep` on the map's ground, 12 steps per second at most): brutes thud and shake the view within 10 m, crawlers scrape, runners howl when they pick a target. A zombie winding up behind you (outside the 100 degree front cone) adds an amber arc and a sharp breath, once per 3 s ("Behind you!" the first time). A tension drone on the music volume follows the dead hunting within 25 m. Holloway's crickets and frogs fall silent while a zombie is within 12 m (said once per run); Halcyon hums, its fountain splashes, its tubes buzz with the power (faintly on emergency light, not at all in a blackout) and its PA plays a warped chime every 90 to 180 s (hum and fountain from the existing packs, the rest synthesized at map load). No new asset file, nothing new on the network: guests make the sounds from the dead they receive. Benches `survie-son.js` and, online, `survie-son-reseau.js`. |
| Night cards | `src/09ib-survie-cartes.js`, sleepers in `src/07gb-dormeurs.js` | Waves 3, 6, 9... draw a card from the map's deck (never the same twice in a row), announced during prep and shown under the wave title. Holloway: Fog (fog x2.5, the dead see 12 m), Harvest (60% come out of the corn, 40% crawl), Hunt (a pack of runners from one named side, all out within 3 s), Scarecrows (sleepers on the four bare crosses). Halcyon: Power cut (blackout with the wave), Sale (every shop grille rolls up, 30% come from the back of the shops), Shop windows (sleepers among the mannequins). A sleeper wakes on a survivor within 4.5 m, a look within 9 m for 1.5 s, a sound within 12 m (shots, blasts, a landing crate, a lure), a hit or the power coming back, twitches 0.6 s before it can strike, and all wake when the last awake dead of the wave falls (announced to everyone; stragglers are counted without sleepers); up close a sleeper gives itself away (a creaking rope, a rattling breath), and companions, turret, dog and aim assist leave it alone. Each card sounds on its announcement and has its own cue when its wave starts. Spikes (horde, wall, blackout, pack) stay 40 s apart. The card rides the state block (`s.cd`), sleepers flag bit 2. Benches `survie-cartes.js` and `survie-cartes-reseau.js`. |
| The mall | `src/02yp-galerie.js`, `src/02yq-galerie-boutiques.js` (shop fittings, poster atlas) | Two public floors around an open atrium (two stopped escalators, a bridge, glass balustrades), nineteen shops with a shutter on the concourse and, on the ground floor and the upper north row, a back door onto the service corridors; a department store (two floors, stockroom, padlocked cage), a food court (four counters and kitchens), a receiving dock (two roll-up doors, service stairs, a mezzanine to the upper corridor, the generator). Fire shutters and fire doors at the limits of the two wings, closed from the security office. Glass entrances, steel emergency exits, a staff entrance, two service corridor walls that give way mid-run. Parking lot, delivery yard and truck (the escape). The map's `surv` block: siege, wave weight, texts, buy point, named entrances for hordes, collapsing walls, drop zones, zombie clothing. |

The bot network links steep stairs (up to 1.05 m per cell, `NAV_RAMP_DH`, only on ramps and only where the climb is continuous),
finds the nearest node by score rather than stopping at the first non-empty ring, and does not let a smoothed path cross a thin wall
between levels. Stairs everywhere have a solid core under their steps.

Online, the host simulates the dead, the waves, the stockpiles, planks and furniture, and sends them in its state packet; guests
send their hits, requests, downed state and revives. If the host leaves, its replacement takes the dead over where they stand. The
state block also carries what only the host decides but a replacement needs: the brutes still due and whether the wave's guaranteed
drop has fallen (`s.wb`), the seconds left before a spike is allowed (`s.sk`), a wave already called by vote (`s.rd` -2), and an elite
that is due or stowed to come back (bits on the kind field of `s.bo`); the wave's mix is rebuilt from its number and the survivors left,
or as the Hunt's pack of runners (`survComp`). Between
two full packets (once a second), the host sends only the openings that changed (`s.bx`).

On a siege map (`surv.siege`), the dead who sense no one walk to one of the exterior entrances of the survivors' building (each its own,
mostly a near one), from the inside: when it is shut, their path goes through it and they force it. Before searching an open path, a
zombie checks the open components of the network (`survOpenComp`, rebuilt when a passage opens or closes): no open path, no search.

The grapple is removed from survival through a per-mode rule (`modeAllows`, `MODES.<id>.ban`), applied to every input and to other
players' ropes.

### A match from start to finish (6.5)

| System | Where | In play |
| --- | --- | --- |
| Pause, leaving, results | `src/09la-parcours.js` | A solo pause stops the match for real (`matchTick` returns 0) and mutes it and hides its HUD (`pauseHold`); the picture behind the menu is redrawn only after a click, a key or a resize, or while the options are open, so the GPU rests. Leaving the window or hiding the tab pauses a solo match. Online the match goes on and the menu says so. Leaving takes two presses and says what is kept. What a match is worth is paid once (`matchPay`), at the end or when leaving; a page closed or killed in mid-match still writes the XP and the survival record (`matchKeep`, `arsFlush`). Solo results wait for the player, with Next map; online, reading them adds time before the lobby (60 s at most). |
| Survival figures | `src/09ib-survie-bilan.js` | The pause summary in survival (wave, dead left or time to the next wave, points and material, own run, record to beat), and the boards of the score key and the results (kills, downs, revives, planks). Each player publishes theirs in their presence (`zx`). Records move forward at every wave held (`survRecSave`) and are compared with those of before the run. The host's `end` message carries the result (`sr`), so guests read the same ending. |
| Guard | `safe`, `botFail` in `src/09la-parcours.js` | Each part of the frame runs under a guard: an error in one is logged once and the picture and the rest go on (before, one error froze the picture until the page was reloaded). A soldier or a dead one that fails 30 frames in a row is taken out. The headless tools set `window.GAME_STRICT`, which lets errors through. |
| Two tabs | `arsRelire`, `arsWrite` in `src/06r-arsenal.js`, `carrAdd` in `src/09jc-carriere.js`, `saveSettings` in `src/01-core.js` | Progress and settings live in the browser and each page holds a copy. The stored progress is read again and merged before every write and whenever another tab writes (the highest of each weapon, the latest class edit). The share of a match under way is stored with the time that match started (`lv`), so the page that plays it takes it back out before adding the whole. A setting this page has not touched stays as the other one stored it. Bench: `onglets.js`. |
| Lost downloads | `packFetch` in `src/01-core.js`, `mapLacks` in `src/09a-loading.js` | A texture or sound pack that fails is tried twice more, after 1 s and 4 s. Still missing: the player is told, the version is checked, the next launch asks for the sounds again and rebuilds the map if its textures can now be fetched. |
| Merged leaves and furniture | `survMerge` in `src/08m-barricades.js` | Shutters, doors, metal sheets and heavy furniture are one mesh per moving part, colours on the vertices. Halcyon went from a median of 1,458 draw calls per frame to 550. |

Benches: `parcours.js` (solo flow, survival flow, guard), `fin-reseau.js` (pause, extraction, stopped run and leaving between two pages), `arrivee-reseau.js` (joining a match already running, the same score and winner on both pages when the clock runs out and on the last Domination point, the host's last kill in free-for-all, a match the host ends early, a launch the host cancels, a match decided while the guest is still getting in, messages that cross at the end of a match, a player who goes back to the lobby first, a host whose tab is hidden, unread messages, then a host who falls silent, removes the guest or leaves during the match, the announcement or the results, and a slow computer whose map takes long to load), `souris.js` (the mouse taken, given back and taken again when the browser refuses it: right after Escape, forever, or without a gesture), `pannes.js` (the
site served locally with textures and sounds failing for a while), `appels.js` (draw calls per frame on each map, with a limit).

### Menus and first contact (6.5)

| System | Where | What the player sees |
| --- | --- | --- |
| Profile without an account | `src/09jc-carriere.js` | Level, next unlock, best weapons, challenges in progress, recent matches and survival records, all kept in the browser (`ACCT.none`: the site has no account server). With a server, the account page of before. |
| Play cards | `src/09ta-amis.js` | Without a server, "With friends" opens the private lobby at once and "Join" asks for the code. Every sentence says what the site can do. |
| First visit on a phone | `src/09r-pwa.js`, `src/09zl-economie.js`, `src/99-start.js` | Two buttons of the same size, play now or install. The choice never expires, an invitation link skips the page. |
| Tips and first controls | `src/09zp-conseils.js` | One line on the loading screen and during the countdown (`Settings.tipN` remembers where the list was). A new player's first three matches show the essential controls under the countdown, with the keys or gamepad buttons in use (someone who already played before 6.5 gets a tip instead, `carr().old`). On touch, the help sheet of the first match does it, and any touch closes it. |
| A map for each family | `soloFamily` in `src/09e-menus.js` | Solo and Survival each keep their own map and mode (`Settings.soloMap`, `soloMode`, `survMap`) and show only their maps. |
| Changing a key | `bindTake`, `bindEditor` in `src/08a-binds.js` | The key list exists twice (menu and pause) and is rebuilt at each visit of the tab, so one listener serves both and answers to the list that was clicked. A row left without choosing lets the next key do its job, and a reserved key is announced in the row itself. |
| Language of the first screen | `shell.html`, `src/00-i18n.js`, `build.py` | Title, descriptions, link preview, manifest and loading text are English in the page. A French browser gets them in French as soon as the script runs. |

### Aim, comfort and fairness (6.5)

| System | Where | In play |
| --- | --- | --- |
| Rate of fire | `src/07c-controller.js` | The part of the interval a frame overshoots is given back to the next shot (one frame at most, so no burst after a pause). The stated rate holds at 30, 60 and 144 frames per second, for players and bots. |
| Weapon families | `BOT_ARM` in `src/07-bots.js` | Both teams draw their weapons from the same families, rank by rank. In a free for all each bot draws alone. |
| Glowing bands | `BAND_GLOW` in `src/06g-body.js` | The coloured bands of enemies give a little light of their own, more on the three maps where an outfit blends into the scenery (Khamsin, Tephra, Val-Blanc), none for allies. |
| Warnings | `src/09-game.js` | The damage arc points at the blast, not at the thrower. The grenade warning ignores smoke and turns amber for your own. An empty weapon says so, and pressing the trigger again takes the other one. |
| Domination letters | `domEdge` in `src/09i-modes.js` | A point out of view keeps its letter at the edge of the screen and of the minimap. |
| Quiet shots | `shotSeen` in `src/09-game.js` | With a suppressor, a shot shows on the minimap only within 12 m. |
| Options | `src/09e-menus.js` | Scope speed, mouse from 0.05 to 3 with the centimetres of a full turn, the horizontal field of view shown under the vertical one, keyboard sprint toggle, killcam (always, last kill, never), softer flashes and shaking. |

### Picture (6.5)

| System | Where | What changes |
| --- | --- | --- |
| Depth | wrap of `gl.renderbufferStorage` in `src/01-core.js` | three r147 gives 16-bit depth buffers to its targets. They now have 24 bits, so surfaces lying almost against one another (far windows, shutters, Tephra's lava flows) no longer turn into stripes. |
| Anti-aliasing | `setupComposer` in `src/01-core.js` | The last pass swaps the composer's two targets, so every other frame used to be drawn into the one without samples, and grids, cables and railings flickered. The world now always goes to the first target; the second one is never used. |
| Glow | `bloomHalf` in `src/01-core.js` | The bloom targets are half float. With 8 bits, the glow of a lamp on a dark background fell off in visible steps. |
| Brightness | `Settings.bright`, `uBright` in the last pass, `brightPatch` in `src/09e-menus.js` | From 70 % to 160 %, with a test patch drawn with the same curve. It never touches the exposure, which every map sets at load and Simoun's storm changes during play. |
| Leaves in the shade | `LEAF_SKY` in `src/02n-flore.js` | Leaves get the diffuse light of the sky. Only their reflections were removed on purpose, and the ambient light went with them. |
| Bodies at night | `skNightPatch` in `src/06e-gear.js`, field `body` of a map's atmosphere | On Holloway and Halcyon a rim of moonlight sets bodies apart from the ground. |

Benches: `accueil.js` (first visit on a computer and on a phone, in both languages), `details.js` (small things players noticed: pause figures and tags on six phone and three tablet sizes, options without empty headings, layout editor buttons, texts of at least 11 px, key names without a keyboard layout, Profile figures, names, a refused lobby code, the survival lobby, tags and prompts that never overlap, update notes left open), `ancien.js` (a player arriving from 6.4 with saved settings, keys and XP), `pwa.js`, `combat.js` (every system of the second table), `cadence.js` (rate of fire at three
frame rates), `image.js` (depth, anti-aliasing, glow, brightness, plants, Tephra's windows, sand veils, bodies at night).

### Collision

Roofs, domes and rooftop equipment get collision taken from their rendered triangles (`Maker.capBegin` / `capEnd` in
`src/02a-kit.js`): solid where they sit on a wall or slab, a shell over an open hall. A ray that starts more than 12 cm inside a solid
box is stopped (no more shooting out of geometry you cannot be hit in). Fast movement is sub-stepped and cannot pass through thin walls
or ceilings; a body that still ends up inside geometry returns to its last safe place. The grapple checks the landing spot, the room to
stand and the body's whole path, and finishes with a short mantle.

Headless benches for these systems are in `tools/dev/visual/`: `degats.js`, `lourdes.js`, `roquettes.js`, `mines.js`,
`tourelle.js`, `grappin.js`, `breches.js`, `chien.js`, `helico.js`; `ordres.js` for the orders given to allied bots (follow, take a point, hold, release, what they cost); for survival and collision, `survie.js`, `compagnons.js` (solo companions: ten falls, the dead on the player, presence, boards, doors, orders, the team list), `survie-nav.js` (the farm: every floor on the network, the dead upstairs and in the hayloft,
furniture across the landing and a doorway, a fully fortified house, a stale path, the barn corridor behind its nailed side door and a lone zombie in it with the door open, and a
search for any place a player can stand that the dead cannot reach), `survie-munitions.js` (every ammo source, then a twelve-wave solo session), `survie-reseau.js` (two game
pages joined through a stand-in for PeerJS), `survie-galerie.js` (the mall: network, shutters and doors, breaking in from the back,
spilling onto the concourse, both routes upstairs, a sealed wing, the siege, the cage, a collapsing wall, the escape, the refuge search, the
cost of 24 dead, a ten-wave session), `survie-galerie-reseau.js` (the mall online: shutters, glass, lockdown, adrenaline, walls, escape,
and the changed-openings packet), `survie-cases-reseau.js` (online, a dead walker's slot reused by the host's next zombie: no ghost
zombie on the guest), `survie-coins.js` (the dead at the free ends of the farm yard's low fences: none stuck, none through),
`survie-mais.js` and `survie-mais-reseau.js` (the corn as cover for both sides, solo and online), `survie-coop.js` (flashbangs on the dead, the farm's named hordes in both languages, airdrop spots), `survie-unites.js` (the turret and the robot dog among the dead, in the real game loop, and the return at wave clear, the early call
vote, also during a Hunt or Power cut preparation, the last stand, and a guest promoted to host in mid-wave, simulated: the rest of the wave, a due
elite, a burning elite's pace, the Hunt side, the last stragglers, a wave already called, the spike clock, the brutes and drop still due, the rebuilt wave mix, a
stowed elite, and the wave title past the limit; on the mall or the farm with `MAP=ferme`), `survie-coups.js` (close quarters on both maps: wind-ups, misses, the ring, grabs, slams, poise, the shove, falls),
`survie-leurres.js`, `survie-son.js`, `survie-cartes.js`, `survie-boss.js` and `survie-boutiques.js` with their online twins in `-reseau.js`
(lures, night sound, night cards, named nights with every banner stacked under the wave title and no overlap, shops; most take `MAP=ferme` or `MAP=galerie`), `toits.js` (roof cavities on a map) and `grappin-toits.js` (grapples, high-speed movement
and ray symmetry on a map). `docs/BREACHLINE-ASSETS.md` lists what remains to replace
before a commercial release.

## What is inside

The whole game: renderer (three.js), maps, scenery, weapons, soldiers and outfits, bots, physics, sound, menus, keyboard, mouse,
gamepad and touch controls, browser to browser multiplayer. All geometry is built by code, with no imported 3D model.

The server side of the official site is not included: accounts, saved progress, leaderboard, friends, community, moderation and the
game server for online lobbies. Without it, the game runs solo and online matches go from browser to browser (PeerJS). The account
screens say that accounts are not available.

## Build and play

Nothing to install, Python 3 is enough:

```bash
python3 build.py
```

The script assembles `dist/breachline.html`, the game page, along with `dist/tex/` and `dist/sfx/` (textures and sounds,
loaded when a map starts). Open `dist/breachline.html` in a recent browser (Chrome, Edge, Firefox) with those folders next to
it. The `dist/` folder of this repository is already built.

## How the code is organized

The game is written in French: code, comments and tool output. `src/*.js` is joined in alphabetical order, then injected into
`shell.html` (page, styles and menus). Each function is declared only once (`python3 tools/dev/check_decl.py`).

| Files | Content |
| --- | --- |
| `src/00-*`, `src/01-*` | translations, startup, rendering and GPU settings |
| `src/02-*` | maps and scenery: terrain, materials, lighting, water, vegetation, each map's kit |
| `src/03-*`, `src/07-*` | bot navigation and AI |
| `src/04-*` | effects, object physics |
| `src/05-*` | sound |
| `src/06-*` | weapons and their models, soldiers, animations, outfits, ragdolls |
| `src/08-*` | player, controls, killstreaks, vehicles |
| `src/09-*` | match, loading, network, menus, touch and gamepad controls, interface |
| `i18n/en.txt` | English texts (the game is written in French, English is the default language) |
| `assets/` | textures, sounds, baked animations, icons |
| `tools/` | asset building (`build_*.py`), checks and visual tests (`tools/dev/`) |

The visual tests in `tools/dev/visual/` open the game in Chromium (`cd tools/dev && npm ci`, then for example
`node tools/dev/visual/menus.js`).
