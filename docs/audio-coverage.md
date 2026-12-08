# Audio coverage

## Rapid Fire and Infernal Boots · v0.19.58

| Contact or action | Sound | Visible feedback |
| --- | --- | --- |
| Fire an upgraded Crossbow | The string releases once. The latch makes a wooden click followed by a higher metal catch when the next shot is available. An early press is silent. | The weapon label gives the equipped reload interval. Shoot counts down in 0.05 s increments and shows a check on the first ready frame. Rapid Fire ranks 1–3 take 850, 700 and 550 ms. |
| Walk into fire with the shield charged | A metal impact marks the block. This applies to Endless fire patches and Imp fireballs, the travelling Ashlands ember when it erupts, and the Keeper’s hot grate and blast. | “Fire shield held” appears with the heart count intact. The shield clock starts at 10, 8, 6 or 4 s for ranks 1–4. |
| The shield recharges | Two rising metal notes mark a lone recharge. Simultaneous passive recoveries share one cue. A hit on the recharge frame plays the block. | A persistent HUD line counts down to “Fire shield ready.” Another fire contact during recharge names the damage source and HP lost. |
| Fall into deep Endless lava | The normal damage impact acquires a cooling hiss when the boots save a heart. A lethal fall keeps its defeat cue. | The HP receipt shows one heart lost and one saved when both are true. The passive reduction also works while the fire shield recharges. Broken basalt in Campaign costs one HP at every rank. |

Run `node tests/browser-forest-campaign.js --rapid-fire-and-boots` in Canvas and with `GRIM_RENDERER=webgl`. Touch checks exercise every rank with effects on and muted, the final frame before and after reload, a same-frame shield recharge and block, both Keeper contacts, and falls with a charged or spent shield. Pausing freezes both clocks. Campaign can reopen the saved reload and shield during a rotation.

## Death’s Reversal · v0.19.57

| Moment | Sound | Visible feedback |
| --- | --- | --- |
| A charged Rewind starts | Three descending glass notes. | The action buttons give way to “Rewinding” and a meter showing seconds traveled through the selected 5–8 seconds of history. Pause stays within reach. |
| Playback passes halfway | One soft downward sweep. | The meter follows playback. Reduced motion covers the passing scenery and keeps the readout and Pause visible. |
| Control returns at the same HP | A short wooden click and glass note. | “Back in control” appears as the action buttons return. |
| Control returns with recovered HP | The rising healing phrase. | “Back in control” includes the number of HP recovered. |

Pause, focus loss and audio interruption freeze the clip. Resuming continues from the same recorded time and only plays cues still ahead. Campaign can also reopen a saved reversal after a rotation. If saving the destination fails, the return cue waits through the retry until the player resumes. The return particles use their own random stream so the next encounter follows the restored seed.

Run `node tests/browser-forest-campaign.js --rewind-feedback` with Canvas and with `GRIM_RENDERER=webgl`. The touch checks cover four ranks in Forest and Endless, audible and muted effects, rotation, mid-clip interruptions, health recovery, charge duration and the first jump after control returns.

## Death’s Delay and Soul Cleave · v0.19.56

| Event | Sound | Visible feedback |
| --- | --- | --- |
| A charged slide or aerial tuck starts Death’s Delay | Three metallic ticks drop in pitch and spread apart. | “Death’s Delay · time slowed” and a meter follow the actual effect timer through release, pause and Campaign resume. |
| The slowdown expires | Two quick returning ticks. | The meter closes and “Normal speed restored” appears. The later recharge still has its own ready cue. |
| Soul Cleave connects within ordinary reach | A short metallic impact over the target’s own sound. | “Soul Cleave · hit” appears on contact. |
| Only the extended blade reaches a target | The impact gains a higher glass ring. | “Soul Cleave · long-reach hit” appears beside the target outcome. Left-facing boss cuts use the same test. |
| The whole active swing passes without contact | A short falling rush of air. | “Soul Cleave · missed” appears when the contact window closes. |

On a swing through multiple targets, the farthest confirmed contact determines the receipt. Reopening a saved swing restores its recorded result in silence. If an older save starts partway through contact, the game can confirm a new hit but has insufficient history to declare a miss.

Run `node tests/browser-forest-campaign.js --delay-and-cleave` with Canvas and with `GRIM_RENDERER=webgl`. The touch scenarios cover four power ranks, both effects settings, a Crawler approach, overlapping chasm warnings, a left-facing Forest vine and a rotated mid-swing save.

## Raven Wings, Skeletal Wings and Gravewing Ascension · v0.19.55

| Input or contact | Sound | Visible feedback |
| --- | --- | --- |
| Hold Jump through the apex with Raven Wings | A two-stroke feather rustle on entering hover. | The wings open, the bar drains, and “Raven Wings · hovering” stays on screen for the hold. |
| Release during hover, then press again | A short fold on release. Reopening plays the lift from the remaining reserve. | “Hover released” marks a voluntary drop. The wing pose folds and the bar retains its remaining length. |
| Keep holding until hover time runs out | A descending rustle ends in a dry tap. | “Hover spent” accompanies the empty bar. Further presses with both reserves spent stay quiet. |
| Press Jump again with Skeletal Wings | Two rising bone clacks. A short closing click sounds if an early release actually shortens the powered ascent. | “Skeletal Wings · air jump” and a hollow ring mark the spent jump. A cut-short ascent shows “Air jump shortened.” |
| Hold the extra jump with both wings | The bone impulse has a feather tail. The following hover opens with a rustle and a joint tick. | The combined wings stroke and spread. The ring empties on the jump and the hover bar begins draining after the 150 ms hold. Reduced motion or flashes uses a fixed pose for each state. |
| Land after spending a wing ability | The surface footfall, or the single stone contact for a cleared chasm. | The reserves refill on touchdown. A cleared chasm shows “Chasm cleared / Wings ready.” |

Gravewing also supports the opposite order. Holding the first jump to spend hover leaves the bone jump available, even with the bar empty. The later press gives a full powered stroke and empties the ring.

The wing phrases use the effects channel and lower in the mix during hazard warnings. A saved Campaign hover restores the actual remaining time, spent jump and held input. Reconnecting the touch produces another wing sound only when the player changes flight state.

Run `node tests/browser-forest-campaign.js --wing-flight` with the default Canvas renderer and with `GRIM_RENDERER=webgl`. The touch scenarios exercise generated chasms on the Lava road and in Endless with effects audible and muted, plus a rotated mid-hover Campaign save. Physical Android speaker balance and unaided cue recognition remain field checks.

## Grave Rush and Brittle Bones · v0.19.54

| Event | Sound | Visible result |
| --- | --- | --- |
| Launch Grave Rush | Air rises into a short swish. | The landing ring marks the intended exit and the Rush button starts its cooldown. |
| Strike something during Rush | The first contact gives a low thud and a bone click. | The tally increases as the sweep breaks obstacles, defeats enemies or wounds a survivor. The landing has its own footfall. An empty run shows “Rush landed.” |
| Launch is blocked | Two descending taps. Repeated taps during the same notice stay quiet. | The trail identifies a boss, a gate or an unsafe landing and confirms the charge is ready. |
| The exit closes during travel | A falling swish and two ascending metallic notes. | The Reaper returns to the launch point. The trail confirms the refund and keeps any impacts already made. The button can be used again immediately. |
| Brittle Bones triggers on a hit | A dry crack, with a longer series of settling knocks when a new bridge forms. The damage or defeat cue has priority in the mix. | The HP change and the ability result have separate lines. The result counts newly bridged gaps and cleared obstacles. A burst over an existing bridge reports only changes from this hit. |

Each bridge is solid from the moment the gap fills. Short ribs seat outward from the near bank beneath the walkable surface. Reduced motion or reduced flashes gives the ribs a fixed pose. Rewind restores the earlier gap or the formed span at its recorded age. Reopening an interrupted Rush restores the charge timer and the enemies already struck.

Run `node tests/browser-forest-campaign.js --rush-and-bones` in Canvas and with `GRIM_RENDERER=webgl`. Touch scenarios cover Campaign and Endless, effects on and muted, a genuine gate on The Last Gate road, a late blocker at the vendor boundary and a grounded crossing following a rock hit. The Campaign scenario rotates and reopens the game between striking a Crawler and breaking a rock. The tests count real Web Audio sources and check the captions at both phone sizes. Physical Android speaker balance and unaided recognition remain field observations.

## Flame Bolts, Chain Shot and the automatic blast · v0.19.53

On v0.19.52, firing a Flame Bolt through two bats played the ordinary bow release and two defeat sounds. Only the last bat appeared in the result. An automatic blast that cleared a rock immediately afterward was silent.

| Event | Sound | Visible result |
| --- | --- | --- |
| Flame Bolt fired | A string pluck followed by a rising hiss. Pressing Shoot during reload stays silent. | Two separated cinders trail the bolt. The Shoot control shows reload. |
| Flame Bolt hits | A burning bramble gives a splinter and a hiss. Igniting a surviving Crawler gives a short crackle. The final burn tick sounds the actual hit or defeat. | The bramble is named when it burns. A flame above the Crawler’s shell and “Crawler burning” last into the delayed hit. The Tundra wisp keeps its own dispersal cue. |
| Chain Shot connects | One rising metallic ping per extra flyer actually hit, rendered as one short phrase. | Arcs connect each pair. The first target’s result stays visible alongside the count of additional flyers wounded or downed. |
| Power Shot discharges automatically | A short low impact with a trailing rush of air. An empty area leaves the blast ready and silent. | The result counts cleared obstacles and fallen flyers together. Surviving flyers are counted as wounded. The caption also works with reduced flashes. |

The trail warning stays above the weapon results. A warning lowers the Crossbow mix even if a blast is already playing. The blast can discharge on the same frame as a chain. Their results expire on active game time and restore silently on resume or Rewind.

Run `node tests/browser-forest-campaign.js --crossbow-feedback` in Canvas and with `GRIM_RENDERER=webgl`. The touch cases cover both modes, sound on and muted, the authored Tundra wisp, three chain ranks, rank-specific brambles and a Crawler with enough HP to survive the first hit. A two-channel browser meter measures the chasm warning against a simultaneous blast. The ordinary Crawler has one HP. Physical Android speaker balance and first-time recognition remain field checks.

## Running, sliding and landing · v0.19.52

Both modes use the four boot plants in the Reaper’s painted run cycle. On the live v0.19.51 Forest opening, 65 running frames and a ground slide produced no movement cue. An ordinary touchdown played a triangle tone.

| Contact | Sound and timing | Visible counterpart |
| --- | --- | --- |
| Run | The near and far boots alternate every 101 world pixels. Slow time and arena movement follow distance travelled. The next plant after a landing follows the pose that blends back into the run. | The supporting boot meets the floor. Tundra powder uses the same contact point. |
| Slide | A continuous scrape follows ground travel. Its speed follows the runner, and it fades when the Reaper rises, jumps or leaves a ledge. A held airborne tuck starts scraping on touchdown. | The braced slide, airborne tuck and recovery poses follow the physical state. |
| Land | An ordinary landing produces one impact, with more weight on a harder fall. An open chasm keeps its existing clearance sound. | The landing pose and dust mark ordinary contact. A successful chasm crossing also shows “Chasm cleared.” |

Forest uses leaf litter, Foothills loose gravel, Tundra compressed snow, Caves hollow stone, Crystals a glass-edged tap, Ashlands dry ash, Lava basalt and The Last Gate iron. Merchant floors and raised stone ledges have a hard contact. Brittle Bones bridges have loose bone and stone. The original effects are synthesized into short, reusable mono buffers in `assets/audio/terrain-foley.js`.

Movement feeds the Effects control. Foreground cues briefly lower the boots. In a two-channel browser measurement of a sliding Forest runner and an approaching fire patch, the warning was 32.9 dB above the scrape during the measured overlap. Pausing, hiding the game or muting effects stops the movement voices. Physical Android speaker balance remains a field check.

Run `node tests/browser-forest-campaign.js --terrain-audio` in Canvas and with `GRIM_RENDERER=webgl`. The touch scenarios cover all eight Campaign roads and Endless, normal and muted effects, alternating painted contacts at 30 and 60 updates per second, raising a slide, tucking into a landing, and the separate chasm confirmation. Use `--hazard-feedback` for natural chasm, fire and silk encounters.

## Title, menus and the return from a run · v0.19.51

On v0.19.50 the first tap unlocked audio, but the main menu, Chapters and Reliquary had no score. **At the Threshold** is an original 38.4-second loop. A bell carries the Forest call over bowed strings. A lower reed answers, and a harp returns to the opening. The notes and instruments are in `scripts/score-forest.py`.

| Player action | Music and effects |
| --- | --- |
| Open the game, then tap or press a key | The title is silent until a player gesture. With music enabled, the first gesture starts the loop, including while the engine is loading. A muted or zero-volume title makes no recording request. |
| Browse Chapters, Bosses or the Reliquary | One recording continues across screens. Purchase and refund confirmations use the effects volume. |
| Enter Forest or Endless | The Forest opening keeps the title phrase. The chapter score crossfades in over 280 ms once decoded. Endless fades the title out over 180 ms, leaving the opening action effects audible. |
| Return from a result | The menu resumes the loop at its previous position. The chapter victory and ending keep their own music until the player reaches the menu or Chapters. |
| Change volume, test the mix or leave the tab | The Music control adjusts the title independently. Test mix pauses the title while its Forest sample plays. Closing the test, restoring music or returning to the tab resumes the phrase. |

Run `node tests/browser-forest-campaign.js --menu-audio` in Chromium, then repeat with `GRIM_RENDERER=webgl`. The test measures the two audio outputs across all four mute combinations on cover and unfolded layouts. It follows both modes back from a defeat, buys and refunds Boneheart, checks an early title tap during engine loading, and delays or fails a recording request. Use `--sound-settings` for audition cancellation and interrupted fights, and `--victory-audio` for the return from chapter clears and the finale.

## Chapter victories and The Last Gate ending · v0.19.50

| Moment | Music and effects | Visible feedback |
| --- | --- | --- |
| The last hit | The boss’s own defeat sound plays over its fall as the fight score gives way to the shared victory phrase. Resuming a saved fall starts the phrase at the saved position. | The boss falls and its health is empty. |
| A chapter result opens | A rising glass chime confirms the saved clear bonus. A full wallet with zero credit uses the single score-only note. An unsuccessful clear save leaves the receipt silent until a successful retry. | The Soul breakdown lists the bonus actually banked, trail pickups, revival costs and wallet. |
| The iron gate opens | Bowed strings and reed answer the Forest theme. The gate grinds at 0.35 seconds. High harp notes and a breath of wind follow the Souls at 2.6 seconds. | The Reaper yields the path. Two captions follow the gates and the crossing in the film and on the reduced-effects still. |
| The player skips, leaves or reopens the ending | Skipping cuts off the film score and its remaining effects. Losing focus pauses the scene. A pending clear reopens at its last saved position, with the next effect still due at its original time. | The clear is saved before the first frame. Continue works on the still even if the film fails to load. Watch the ending in Chapters replays from the beginning and shows the saved Soul receipt. |

The six-second recording uses the instruments in `scripts/score-forest.py`. Music and effects have independent volume controls. The film and still share one timeline. The ending stores its position twice per second and when the tab loses focus. On an interrupted film, the player seeks the downloaded clip before starting its score. Older pending clears open from the beginning. Dismissing the ending records that it was seen. A failed acknowledgement can be retried from the result prompt. Rewatching a settled clear leaves its reward and boss record intact.

Run `node tests/browser-forest-campaign.js --victory-audio` in Chromium, then repeat with `GRIM_RENDERER=webgl`. The touch cases cover both difficulties, all four mute combinations, changing layouts, watching and skipping, interruption, older receipts, failed saves, delayed audio and a missing film. The separate `--last-gate` and `--last-gate-hard` checks cover the full chapter and both orientations. All eight bosses also played their distinct defeat sound and the shared victory phrase on Normal and Hard. The 16 results each confirmed one bonus, totalling 32 Souls.

## Vendors, boss entrances and the Endless summit · v0.19.49

| Scene | Music | Effects and visible cues |
| --- | --- | --- |
| The Lantern Crossing and The Devil’s Mint | Two quiet variations on the Forest call. The same recording continues from the first film through the deal. The chapter recording resumes at its travel time when the player leaves. | The lantern, water, steps and star follow the Angel’s film. The chain, hammer and coin follow the Devil’s. Skipping the film bypasses its remaining sounds. The shop names its vendor and shows purchase receipts. |
| Campaign boss entrance | The chapter score plays until the boss recording is ready, then the two crossfade over 280 ms. | The boss’s entrance pose and its own arrival effect mark the encounter. Reopening the fight resumes the arrangement at its saved position. The entrance effect plays on arrival only. |
| Endless summit shrine at 4,900 m | A four-second harp phrase resolves as the Reaper lifts the Crossbow. | Stone grinds as the shrine opens. The string and latch sound when control returns, including after a skip. “Bone Crossbow ready” accompanies the Shoot control. |
| Endless portal at 5,000 m | A descending string phrase accompanies the crossing. | A rush of air marks entry. The Underworld title stays legible through the reveal. A stone footfall and “Underworld reached” mark the return to play. |

Music and effects use the two Sound controls in all four scenes. Pause freezes the film or passage and silences both channels. Resuming restores its remaining time. Campaign also saves the vendor music position while the player considers the deal. The four original recordings use the instruments and notes in `scripts/score-forest.py`.

Run `node tests/browser-forest-campaign.js --transition-audio` in Chromium with Canvas and with `GRIM_RENDERER=webgl`. The touch scenarios measure both audio channels with four mute combinations, cross the shrine and portal, rotate and reopen a vendor visit, and resume the Guardian entrance. Delayed downloads exercise the first Endless Devil visit, silence on Pause and the crossfade into a boss.

## Tundra, Crystals and The Last Gate roads · v0.19.48

| Crossing | What to listen or look for | What confirms the counter |
| --- | --- | --- |
| Tundra wisp | A glass call announces the wisp. The first Normal wisp passes overhead. Later wisps and the Hard opener name the coming high or low attack. Shoot while the corners mark the wisp, or follow the timed dodge cue. | Shooting disperses it with a glass break. A dangerous shard passing the runner gives an air rush and “Wisp evaded.” |
| Crystals beam | A three-note glass chord and a dashed line announce the lane. Hold Jump for a low beam or Slide for a high one when the action cue appears. Hard adds a second lane before the facet opens. | A clean dodge gives a brief buzz and “Beam cleared.” The open facet chimes. A bolt that breaks it sounds a brittle crack and shows “Facet shattered.” |
| Last Gate sweep and seal | Iron strikes announce the height of each sweep. The lane and action cue follow the portcullis through repeated attempts and multi-sweep gates. | “Sweep cleared” accompanies the passing bar. A bell announces the exposed seal. A bolt that breaks it sounds the lock and opens the gate. |

The timed dodge cue rises for Jump and falls for Slide. It accounts for the slowdown a slide can trigger through Death's Delay. During reload and near the end of an opening, the facet or seal keeps a neutral caption. Four stationary corners identify a target with enough bolt travel time. An incoming hit uses the existing damage cue and names the HP lost.

On v0.19.47, jumping at the first low-beam or low-sweep caption let the runner land before contact and cost a heart. Shooting the first Hard Tundra wisp produced only the bow release. The current warnings distinguish preparing, acting and clearing the lane. They redraw silently when an attempt resumes.

Run `node tests/browser-forest-campaign.js --road-feedback` in Canvas and with `GRIM_RENDERER=webgl`. The touch scenarios exercise Normal and Hard with effects on and muted, screen rotation and resume, early and late shots, successful dodges, and damage from a missed counter.

## Endless bats, crawlers and snapping brambles · v0.19.47

| Encounter | Approach and attack | Outcome |
| --- | --- | --- |
| Cavern bat and skeletal bat | A high double call marks the windup. The skeletal variant adds a bone rattle. A rush of air starts with the dive. The cavern bat banks and the skeletal bat takes its warning pose. The HUD names the bat and its phase. | A surviving hit gives a clipped cry and a hit receipt. A defeat gives a falling wing sound and a “down” receipt. Contact with the runner uses the HP-loss cue. |
| Ground crawler | Paired claw taps announce the approach. A closer scrape and three marks at the leading claw signal closing distance. A stopped crawler can still hurt the runner at a ledge. | The shell cracks on a hit and rattles apart on defeat. An ordinary crawler falls in one hit. A collision names the crawler and the HP lost. |
| Snapping bramble | A creak marks windup and a sharp crack marks the start of the jaw strike. The caption follows the jaws, then calls out the root if it still lies ahead. | A successful Scythe cut snaps the stem and shows “Bramble cut.” Other destructive powers show “Bramble broken.” Taking a hit names the plant and the HP lost. |

The Shoot hint uses the Crossbow's current target and clears during reload. The grounded Cut hint checks the blade's reach while the runner and target advance. An airborne threat, a ground threat and a terrain warning can appear together. Air and ground hits also have separate receipts. Same-frame defeats of identical enemies in one lane share a sound and show a count. Pause and Rewind restore the display silently.

Run `node tests/browser-forest-campaign.js --enemy-feedback` with Canvas and with `GRIM_RENDERER=webgl`. The touch scenarios cover simultaneous threats, actual audio playback and mute, a surviving skeletal bat, contact damage, early and late Scythe input, a screen rotation and a restored Rewind frame.

## Fire, silk and chasms · v0.19.46

| Encounter | Warning | Successful counter | Impact |
| --- | --- | --- | --- |
| An open chasm in Campaign or Endless | Loose stone rattles on approach. The trail shows “Chasm ahead” and “Chasm · hold Jump” near the rim. The takeoff cue accounts for the gap width and the height of the far bank. A hanging bramble or tuck gate names the second action. | A solid landing beyond the open gap plays a single stone footfall and shows “Chasm cleared.” | A fall uses the existing HP-loss or defeat sound and names the abyss, broken basalt or lava. The next warning waits until the Reaper can act again. |
| Ground fire in Endless | Two crackles announce the patch. “Flames ahead” changes to “Fire · hold Jump” on approach. | Clearing the back of the flames from above leaves a brief hiss and “Flames cleared.” Infernal Boots ring on a block and show “Fire shield held.” | Unblocked contact names the fire and the HP lost. Immunity alone earns no clearance cue. |
| Ember Imp in Endless | The rising charge and “Imp charging” precede the bolt. The incoming fireball gives a Cut prompt at close range. | A reflected fireball rings off the blade and the HUD names the deflection. A shield block uses the Boots cue. | The HP notice identifies a fireball. A reflected bolt that hits its owner also uses the existing enemy hit or defeat sound. |
| Cave spider on the Caves road | A plucked strand and “Silk ahead” precede the drop. The label offers Cut while the blade can reach the spider and Hold Slide through its passage. | A cut snaps the silk. Sliding under the fangs produces a softer brush once the spider has passed. The HUD names each outcome. | The HP notice identifies the cave spider. The slide confirmation requires avoiding an otherwise standing-height contact. |
| Roadside ember in Ashlands | The fire crackles once when the ember starts travelling. A ready Crossbow gets a Shoot prompt. An unloaded bow shows the approaching ember. The final approach calls for a jump. | Shooting the ember produces a quench. Jumping the eruption produces a brief hiss. The HUD distinguishes the two. | A wraith eruption uses the HP-loss or defeat cue. The old generic impact is gone. |

Each approach sounds once. Approaching a second ledge in a chain can produce another warning while the previous landing receipt is still visible. A filled rubble bridge produces neither a warning nor a chasm landing. The effects volume applies to all the new sounds. The short landing and counter captions use active play time. Campaign preserves their remaining time, the warning already given and the state of an unfinished crossing. Restoring a frame redraws the cues silently.

On v0.19.45, jumping an Ashlands eruption played the generic impact. The first Lava crossing had one early world label and an ordinary landing sound. Shooting or slipping past other roadside hazards often gave no named confirmation. On the cover layout, reopening a cave warning in landscape could also put the label below the visible playfield. The camera now keeps the runner and warning framed across that rotation, including in stored Rewind frames.

Run `node tests/browser-forest-campaign.js --hazard-feedback` with Canvas and again with `GRIM_RENDERER=webgl`. The suite uses touch input in Normal and Hard Caves, Ashlands and Lava, plus controlled Endless encounters. It checks Web Audio output, visible warnings, actual HP, failed counters, a rubble bridge and Campaign resume at a different orientation.

## Damage, recovery and revival · v0.19.45

In v0.19.44, a hit and a lethal blow played the same sound. In both modes, Rewind could restore HP silently. Free and paid revivals shared an animation and gave no immediate confirmation of the price. A lethal Endless lava fall could display a loss of 2 HP when only 1 HP remained.

| Event | Sound | Visible result and timing |
| --- | --- | --- |
| A hazard, enemy or boss takes HP | One short, low impact | The HUD names the source and actual HP lost. A multi-heart hit gives one impact and one vibration. Overlapping a spent hazard, a blocked fire hit and God Mode give no HP-loss cue. |
| HP reaches zero | Three descending metal tones | “Fallen” accompanies the source and actual HP loss through the defeat animation. Opening the offer and accepting death are silent. |
| Rewind restores HP | A rising glass phrase at the end of the reversal | The HUD shows the net HP restored between activation and the destination frame. Rewinding through an old hit does not repeat it. The v0.19.57 entry above covers the return at full health. |
| Death Denied revives the Reaper | Three rising notes with a sustained upper ring | “Death Denied · Free · 3 HP” stays visible through the return countdown. The wallet keeps its balance and the paid revival remains available. |
| The player buys a revival | Two short metallic strikes followed by a lower rising pair | “Revived · −3 Souls · 3 HP” confirms the debit. The offer shows the wallet and the projected balance before the player accepts. |

The effects volume and mute setting apply to all five sounds. Each caption lasts through the relevant animation and countdown, then expires after 2.2 seconds of active play. Pausing freezes its remaining time. Campaign saves the caption with its frame and confirms the sound after the save succeeds. A retry can confirm the event once. Reopening restores the caption silently. Older Campaign saves made during a revival can reconstruct the caption from the recorded revival type.

If another tab spends Souls while a Campaign revival is waiting to save, the retry checks the current wallet. If fewer than 3 Souls remain, the original offer returns with the updated balance. A later payment retains purchases made in the other tab.

Run `node tests/browser-forest-campaign.js --health-feedback` for effects-on and muted touch checks in Campaign and Endless. Use `GRIM_RENDERER=webgl` for the second renderer. The suite counts real Web Audio starts and checks HP, wallet balances, rotation, Rewind, both revivals, the defeat result and interrupted saves.

## Ability readiness, pickups and shops · v0.19.44

On v0.19.43, collecting Gold and a Soul, recharging the Crossbow and Grave Rush, and buying an Angel upgrade produced no action sound in either mode. The wallet, Gold counter and acquired card updated. The shop's status line stayed empty after the purchase. During a Crossbow recharge the countdown could round down to 0.0 s before the next shot was available.

The following events use the effects volume and mute control. The HUD uses steady marks and text with either visual-effects setting.

| Event | When the cue plays | Sound and repetition | Visible feedback |
| --- | --- | --- | --- |
| Crossbow shot and reload | An accepted shot releases a bolt. The active reload timer then reaches zero. | A string release followed by one quieter latch when the next shot is available. Pressing Shoot during reload is silent. | The firing pose and bolt show the shot. The countdown rounds up to a tenth of a second. A check appears on Shoot when ready. |
| Grave Rush | The spent charge completes its recharge during play. | Two rising metallic notes. A refused launch or a refunded landing produces no recharge cue. | Countdown, then a check on Rush. A blocked boss path shows BOSS. |
| Rewind | The recorded history covers the selected duration and the recharge has expired. Starting a reversal is a separate event. | Two rising glass notes when ready. Three falling notes on activation. HUD refreshes, save restoration and reverse playback emit no readiness sounds. | The longer of the history and cooldown waits counts down. A check marks readiness. RUSH identifies a temporary lock during Grave Rush. The playback indicator identifies the reversal. |
| Time slow, fire shield and automatic Crossbow blast | A previously spent timer expires and the owned effect is still available after contacts in that frame. | A quiet paired tap. Simultaneous recoveries share one cue. | A brief line names each newly available effect. |
| Gold | A collectible enters reach and increases the run's Gold count. | A short metallic tick. Gold collected in the same frame shares a receipt. Ticks less than 65 ms apart share one sound. | Gold counter and a numbered pickup receipt. |
| Soul | A pickup scores and increases the wallet. A full wallet or a score-only practice pickup uses a separate cue. | A rising glass pair for a banked Soul, one note for score only. A Soul takes sound priority over Gold collected in the same frame. The receipt includes both. | +1 Soul or Soul · score only. Rejected pickups produce no credit or receipt. |
| Angel and Devil purchases | An offered upgrade is applied and the quoted currency is debited. | One ascending purchase phrase. Spent cards, redrawing the shop and reopening a saved deal are silent. | Acquired card, new balance and a receipt naming the upgrade and its price in Gold or HP. |
| Vendor healing | The player pays for one restored heart. | One softer rising pair per paid heal. | Restored health, remaining Gold and the healing receipt. At full health the button is disabled. |
| Vendor reroll | An available reroll is spent and the offers change. | Three short wooden strikes per reroll. | New offers and remaining rerolls. |
| Rejected transaction | A vendor quote cannot be met, a Reliquary price changed, or a permanent purchase or refund cannot be saved. | Two low, falling taps. Repeated refusals within 220 ms share a sound. | The shop gives the reason. |
| Reliquary purchase or refund | The wallet and rank change is durably accepted. | An ascending purchase phrase or the descending refund phrase. Opening or cancelling the confirmation is silent. | Rank, wallet and a written price or refund including the fee. |

Campaign releases pickup and vendor confirmations after its save succeeds. A storage retry presents a pending confirmation once. Reloading a committed attempt restores the inventory and balances without replaying receipts. Endless confirms a banked Soul after the wallet write, including when the player chooses Retry save. Leaving a failed Soul pickup produces no Soul cue.

Run `node tests/browser-forest-campaign.js --run-feedback` for the touch, mute, Web Audio and save-retry checks. Use `GRIM_RENDERER=webgl` for the WebGL path. The separate `--sound-settings` pass measures both volume channels and verifies interruption recovery.

Physical phone speaker balance and first-time recognition remain field measurements.
