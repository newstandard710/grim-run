# Grim Run — v0.160.0 · Heart Run

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.160.0) · Home → Campaign → **Start Forest**. No upgrades needed.

At **2,460 m**, leave the golden vines alone. Slide under the Forest Guardian’s charge. When the stag lands, **hold Cut** through the hit to steal its glowing heartwood. You can let go as soon as the heart lifts. A quick tap still gives you the original two-damage Chase Cut.

- **Run through the gold arch.** Follow the lit arrow away from the stag. Each crossing takes one more HP.
- **Jump back over the thorn.** Push the stick diagonally up toward the other arch. The thorn rolls after you if you wait too long.
- **On Hard, slide back under it.** The second arch lifts the thorn. Push diagonally down toward the last arch.

The first charge takes the stag to the left, so go right, up-left and, on Hard, down-right. Reverse the directions for a charge from the other side. On a keyboard use **A** and the arrow keys. A full run including the Chase Cut deals **four damage on Normal or five on Hard**. Getting caught or running out of time ends the run across the clearing. You keep your hearts and every hit you earned.

### Playtest

[Try Heart Run](https://newstandard710.github.io/grim-run/?playtest=forest&session=heart-run&seed=33) or [compare the original Chase Cut](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-heart&route=wraith&seed=33) in separate saves. After the fight, ask **What made you decide when to turn back?**

Run `node tests/heart-run.cjs` to check both directions, missed crossings, slow time, finishing blows and moths. Run `node tests/browser-forest-campaign.js --heart-run` for both difficulties, rotation, reloads, replay and earned rematches. Add `--heart-rewind` to interrupt Rewind. Older attempts keep their original Chase Cut.

---

# Grim Run — v0.159.0 · Chain Reaction

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.159.0) · Home → Campaign → **Start Crystals** after clearing Caves. No upgrades needed.

Jump a low beam or slide under a high one. On Hard, dodge both beams on the trail. Once the lantern opens, **Shoot twice**. The first bolt shatters the facet. The second tap catches its spark, even if the bolt is still flying.

- **52 m** · Watch the gold line. **Cut** when it connects to send a blast through the moving crystal. The hollow diamond shows where the blast will catch it.
- **208 m on Normal or 282 m on Hard** · Start a chain of two. Each crystal stops where the blast hits, then sends out a blast of its own.
- **4,114 m on Normal or 4,075 m on Hard** · The third crystal slips away. Tap **Shoot** as the blast reaches the second crystal to hold it there. Let the last crystal move within reach, then **Cut** on gold. You can hold one blast per chain. Each hit earns one Gold, up to six on the trail. A broken chain keeps the Gold already earned.

At **4,300 m**, dodge the Prism Sentinel’s beam and Shoot twice at the open mirror. Chain up to three hits on Normal or four on Hard. With two HP left, look for the gap after the first hit. One shot still turns the mirror for a normal wick strike. On the keyboard, press **F** to Shoot and **A** to Cut.

### Playtest

[Try Chain Reaction](https://newstandard710.github.io/grim-run/?playtest=crystals&session=chain-reaction&seed=33) or [compare the earlier shot](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-reaction&route=glassfall&seed=33) in separate saves. After the last lantern, ask **What did you watch as the blast moved between crystals?**

Run `node tests/chain-reaction.cjs` to check moving contacts, missed shots, timing and rewards. Run `node tests/browser-forest-campaign.js --chain-reaction` for both difficulties, reloads, replay and rematches. Add `--reaction-rewind` to interrupt Rewind or `--reaction-comparison` to play the earlier route.

---

# Grim Run — v0.158.0 · Silk Spring

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.158.0) · Home → Campaign → **Start Caves** after clearing Tundra. No upgrades needed.

At **65 m**, slide under the spider. Once the fangs are behind you, **Shoot** to stretch the loose web under your boots. Aim to land on each gold cocoon.

- **Tap Jump as the silk dips** to gain one level of height. At the second spider (157 m on Normal or 267 m on Hard), pump twice in a row to reach the high cocoon.
- **Skip a tap** to lose one level. At the third spider (398 m on Normal or 390 m on Hard), build twice, then let the web soften for the last cocoon.
- **Too high?** Cut when the downward arrows turn gold. You can still dive through the cocoon, but the next bounce starts from the lowest level.

Each cocoon pays one Gold, up to six. Missing one costs no health. Leave the strand alone to keep running, or Cut after the first two spiders for Silk Slice.

At **4,100 m**, stand and Shoot the ceiling knot above the Broodmother. Once she lands and the bow is ready, Shoot again. Flick the stick up for each boost. The middle cocoon drops lower after she molts. Each burst takes one HP, up to three per pin on Normal or four on Hard. Keyboard controls are **↓** to Slide, **F** to Shoot, **↑** to boost and **A** to dive.

### Playtest

[Try Silk Spring](https://newstandard710.github.io/grim-run/?playtest=caves&session=silk-spring&seed=33) or [compare the previous slide](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-spring&route=blindside&seed=33) in separate saves. After the third spider, ask **What did you watch to decide how high to bounce?**

Run `node tests/silk-spring.cjs` for bounce timing, damage limits and misses. Run `node tests/browser-forest-campaign.js --silk-spring` for both difficulties, reloads, replay and earned rematches. Add `--spring-rewind` to interrupt Rewind or `--spring-comparison` to check the earlier route.

---

# Grim Run — v0.157.0 · Polar Shift

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.157.0) · Home → Campaign → **Start Tundra** after clearing Foothills. No upgrades needed.

At **3,900 m**, stand and **Shoot** the Frost Crown’s wisp. Tap **Shoot** again before the reflected wisp hits the Crown. Its usual hit now splits ice off the Crown. One field controls every shard in flight.

- **Cut** pushes the blue **+** away from you. **Shoot** pushes the violet **−**. Tap once and the field stays on.
- After the first shard, two come at once. Push the closer one first. The opposite sign gets pulled toward you. Wait for the first hit, then switch buttons to send the second shard back.
- When the Crown cracks, the signs swap. On Hard, the shard with two arrows deals two damage. Send it first for a quick hit if you’re about to lose the other one.

A shard that reaches your shield breaks harmlessly. A clean return deals up to four damage on Normal or five on Hard, including the wisp. To keep Frost Flip, Shoot once and hold Cut on the rebound. On a keyboard use **F** to Shoot and **A** to Cut. Older suspended fights keep their original controls.

### Playtest

[Try Polar Shift](https://newstandard710.github.io/grim-run/?playtest=tundra&session=polar-shift&seed=33) or [compare the previous reflection](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-polar&route=line&seed=33) in separate saves. After the pair, ask **What did you watch to decide when to switch?**

Run `node tests/polar-shift.cjs` for shard motion, misses, sign changes and damage limits. Run `node tests/browser-forest-campaign.js --polar-shift` for both Campaign difficulties, reloads, replay and rematches. Add `--polar-rewind` to interrupt Rewind or `--polar-comparison` to try the old reflection.

---

# Grim Run — v0.156.0 · Quake Clash

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.156.0) · Home → Campaign → **Start Foothills** after clearing Forest. No upgrades needed.

At **3,700 m**, jump the Stone Guardian’s ridge. Land and **Cut** the glowing wrist once. Cut again for a quick second hit, or tap **Slide** to brace the arm for two shockwaves.

- **First wave** · Watch the hollow diamond. It shows where a wave from your Scythe would meet the red wave coming down the arm. **Cut** when the diamond turns gold to crack the seam for one damage.
- **Second wave** · The seam near the elbow is worth one damage. Wait for the diamond to reach the double mark near the wrist for two.
- **Pin the wave** · If you swung early, tap **Slide** as your mint arrow passes over a seam. Your wave stops there and the red wave runs into it. On Hard, pinning the double mark deals three damage.

With the opening wrist hit, that’s up to four damage on Normal or five on Hard. A miss costs only that wave. On a keyboard, use **↑** to Jump, **A** to Cut and **↓** to Slide. Earned rematches include Quake Clash. Suspended climbs keep their original controls.

### Playtest

[Try Quake Clash](https://newstandard710.github.io/grim-run/?playtest=foothills&session=quake-clash&seed=33) or [compare the previous wrist opening](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-quake&route=mill&seed=33) in separate saves. After the second wave, ask **What did you watch to decide when to swing?**

Run `node tests/quake-clash.cjs` for collision timing, contact and damage limits. Run `node tests/browser-forest-campaign.js --quake-clash` for Normal and Hard clears, recovery, replay and rematches. Add `--quake-rewind` to reopen the fight during Rewind and repeat both hits.

---

# Grim Run — v0.155.0 · Soul Rescue

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.155.0) · Home → Campaign → **Start The Last Gate** after clearing Lava. No upgrades needed.

The hound is chasing a line of captive shades. Stand and **Shoot** the mint face as the gate closes. Each shade turns gold when it crosses the hanging chain. **Cut** once before the hound reaches the chain to save everyone who made it across.

- **2,150 m** · Let the first shade cross, then Cut for one Gold. A miss leaves the usual sweep to dodge.
- **4,250 m** · Take one Gold now or wait for the hound to enter the gold stretch. **Shoot** to send it all the way back, then Cut after the second shade crosses for two Gold. You have one shot at the hound. The closer it gets, the more time you gain.
- **4,510 m** · Watch the cage. The third shade leaves late. Wait for the gold ring around the hound before firing and save all three for three Gold.
- **Gatekeeper at 6,666 m** · Land the passing Cut. Stand and Shoot as each set of doors closes. Save every shade to break a seal. Rescue two in the first room and three in the last, or four in the last on Hard. A miss returns you to the shield duel.

On a keyboard use **F** to shoot and **A** to cut. The six possible Gold are for this run. Rescuing shades leaves the Soul wallet alone. Interrupted attempts keep the rules they started with.

### Playtest

[Try Soul Rescue](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=soul-rescue&seed=33) and [compare the previous gates](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-rescue&route=ladder&seed=33) in separate saves. After the pair, ask **What made you decide when to cut the chain?**

Run `node tests/soul-rescue.cjs` for timing, eligibility, outcomes and rewards. Run `node tests/browser-forest-campaign.js --soul-rescue` for Normal and Hard clears, recovery, replay and rematches. Add `--rescue-rewind` to interrupt Rewind after a rescue and repeat the Cut.

---

# Grim Run — v0.154.0 · Meteor Hammer

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.154.0) · Home → Campaign → **Start Lava** after clearing Ashlands. No upgrades needed.

Jump the split at **58 m** and **Cut** as you land. When the stone pops up, **Shoot** to hook it. The chain swings it overhead. **Cut again** when the dotted arc turns gold to throw the stone through the skull.

- **164 m on Normal or 174 m on Hard** · Take one Gold on the first swing or let the stone wind around again. The second swing can smash both seals. On Hard, be ready to jump another gap as soon as you start running again.
- **4,482 m on Normal or 4,558 m on Hard** · The last seal moves. Wait for the third swing and all three gold arrows. The dots show where the stone will go, so you can throw before the seal gets there.
- **Basalt Colossus at 4,700 m** · Cut on landing for up to two damage. Jump onto the hand as before, or Shoot the stone and aim for the seals along the arm. Each seal takes off one more HP. On Hard the shoulder seal slides.

You have three swings before the stone cools. A miss costs the throw. You keep your hearts and the original Death Knell reward. On a keyboard use **↑** to jump, **A** to cut and **F** to shoot. Suspended runs keep their original controls.

### Playtest

[Try Meteor Hammer](https://newstandard710.github.io/grim-run/?playtest=lava&session=meteor-hammer&seed=33) or [try the previous crossing](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-hammer&route=titan&seed=33) in separate saves. After the second gap, ask **What made you decide when to let go of the stone?**

Run `node tests/meteor-hammer.cjs` for flight paths, timing and rewards. Run `node tests/browser-forest-campaign.js --meteor-hammer` for both Campaign clears, misses, replay, reload and rematches. Add `--hammer-rewind` to interrupt Rewind and repeat the first throw.

---

# Grim Run — v0.153.0 · Wraith Loop

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.153.0) · Home → Campaign → **Start Forest**. No unlocks or upgrades needed.

After you **Cut** a pursuing mask, the pieces fly ahead. **Jump** to draw a loop with your boots. Each mask inside when you land is worth one extra Gold. Keep the red thorn outside the loop.

- **Near 168 m** — Slide under the branch, stand up and Cut when the mask behind you turns gold. Hold Jump to clear the high mask. Land to catch it.
- **Near 470 m** — Slide and Cut behind you. Release Slide and tap Jump briefly. The low arc catches both masks under the thorn.
- **Near 1,410 m** — Cut behind you, then Cut the mask again in front. Hold Jump. When all three are inside, time slows. Cut to close the loop before it reaches the thorn. An earlier Cut keeps just the masks already inside.

A thorn tears the loop. You keep your hearts and the original Backcut Gold. To skip the jump, keep running or Cut again on the ground. Stag races and older saves keep their previous timing. Keyboard controls are **↓** for Slide, **A** for Cut and **↑** for Jump.

### Playtest

[Try Wraith Loop](https://newstandard710.github.io/grim-run/?playtest=forest&session=wraith-loop&seed=33) or [compare the earlier trail](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-loop&route=billiards&seed=33) in separate saves. After the first shop, ask **What did you try when the second mask appeared?**

Run `node tests/wraith-loop.cjs` for jump heights, timing and rewards. Run `node tests/browser-forest-campaign.js --wraith-loop` for Normal and Hard clears, misses, replay and resume. Add `--loop-rewind` to reload during Rewind and catch the pair again.

---

# Grim Run — v0.152.0 · Cinder Vise

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.152.0) · Home → Campaign → **Start Ashlands** after clearing Crystals. No upgrades needed.

At **4,500 m**, stand and **Shoot** the Cinder Keeper’s flying coal. Let the crossbow reload. **Shoot** the mint ring on the open furnace to bring down the rams.

- **Take two damage off the Keeper.** Run onto the lit plate. Your boots stop on it and the Reaper turns to face the furnace. **Cut** when the ring turns gold to crush the Keeper against the ram.
- **Go for the return.** Stay on the plate without swinging. The ram shoves the Keeper across the floor. Run through to the opposite plate and **Cut on gold** for three damage on Normal or four on Hard.
- **Watch for a jam.** At half health or less the returning ram catches. Wait for the gold double ring. A miss costs the opening and leaves your hearts intact.

On a keyboard, use **F** to shoot, **←** or **→** to move and **A** to cut. You can still cut the open core or slide through it for Furnace Pin. Suspended runs keep their original shots.

### Playtest

[Try Cinder Vise](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=cinder-vise&seed=33) or [compare the earlier fight](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-vise&route=fireline&seed=33) in separate saves. After the fight, ask **What made you decide when to swing?**

Run `node tests/cinder-vise.cjs` for plate edges, timing and blade contact. Run `node tests/browser-forest-campaign.js --cinder-vise` in Chromium for both difficulties, replay and earned rematches. Add `--vise-rewind` to interrupt Rewind after the first return.

---

# Grim Run — v0.151.0 · Glassfall

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.151.0) · Home → Campaign → **Start Crystals** after clearing Caves. No upgrades needed.

At **52 m**, jump the low beam. On Hard, slide under the second beam too. Let go, land and **Cut the mint chain** while standing. A heavy prism hangs from two links.

- **Cut** to swing right. The dots show where the prism will fall. **Cut again** on gold to drop it through the pane for one Gold.
- **208 m on Normal or 282 m on Hard** · Dodge, stand and Cut. **Shoot** to swing left. Look for two gold rings. Shoot during a swing to hang the prism back up and try again before the timer runs out.
- **Last lantern** · Swing right and let the prism start coming back. One pane moves. The rings show which panes the falling point will break. Take a partial hit or wait for all three.
- **Prism Sentinel at 4,300 m** · Dodge the beam. When the mirror stops moving, Cut the mint chain. A pane costs the Sentinel one health. Hit up to three per drop on Normal or four on Hard. Watch for a change of side after a hit.

Each broken pane pays at impact. Missing costs the opening and leaves your hearts intact. A standing Cut uses **A** on keyboard and Shoot uses **F**. You can still shoot the open facet or switch height for Glass Twin. Suspended attempts keep their original controls.

### Playtest

[Try Glassfall](https://newstandard710.github.io/grim-run/?playtest=crystals&session=glassfall&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-glassfall&route=relay&seed=33) in separate saves. After the last lantern, ask **What made you decide when to let go?**

Run `node tests/glassfall.cjs` for blade contact, physics, timing and payouts. Run `node tests/browser-forest-campaign.js --glassfall` for both Campaign difficulties and earned rematches. Add `--glassfall-rewind` to interrupt Rewind during a throw.

---

# Grim Run — v0.150.0 · Blindside

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.150.0) · Home → Campaign → **Start Caves** after clearing Tundra. No upgrades needed.

At **4,100 m**, let the Broodmother mark the floor. Run clear of the mark. When she lands, **Shoot the mint eye** before you Cut. She leaps away and searches the floor for movement.

- **Freeze** when the red stripes reach your boots. Let go of the stick. Once the light passes, run toward her.
- **Cut on mint** in front of her for two damage, or keep running past her. **Cut on gold** behind her for three damage on Normal or four on Hard. The Scythe turns to meet her.
- **Watch the return sweep.** After she molts, she doubles back. The ring around her eye shows the time left. If she sees you move or swing in the light, she escapes and starts her next attack. Getting spotted costs no hearts.

On keyboard, dodge with **←** or **→**, shoot with **F** and Cut with **A**. You can still walk up and Cut after a dodge. Suspended runs keep their original shots.

### Playtest

[Try Blindside](https://newstandard710.github.io/grim-run/?playtest=caves&session=blindside&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-blindside&route=sling&seed=33) in separate saves. After the second dive, ask **What made you choose where to stop?**

Run `node tests/blindside.cjs` for movement, detection and blade contact. Run `node tests/browser-forest-campaign.js --blindside` for both Campaign difficulties and earned rematches. Add `--blindside-rewind` to interrupt Rewind and repeat the strike.

---

# Grim Run — v0.149.0 · Burr Billiards

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.149.0) · Home → Campaign → **Start Forest**. A fresh save works.

At **294 m**, stand and tap **Cut** when the hanging knot turns gold. As the seeds collide, **Cut again** to catch the two cores. Tap **Cut** once more to drive the amber seed into the green one. A straight shot sends the green seed forward. Clip its edge and both seeds fly.

- **294 m** · Leave the aim centered for a straight shot at one hornet.
- **853 m** · Tap **Jump** twice to raise the amber seed. Look for two gold rings, then Cut. A steeper shot from below also works.
- **1,657 m** · Tap **Slide** twice to lower the seed. Take two hits now or wait for the patrolling hornet. A gold ring means a seed will meet it in flight.

Every hornet pays one Gold. A miss costs no hearts. Keep running by skipping the catch, or let the aim bar run out. On keyboard, use **A** to Cut and **↑** or **↓** to adjust the shot. Earlier saves and Race the Stag keep the original swing.

### Playtest

[Try the split shot](https://newstandard710.github.io/grim-run/?playtest=forest&session=burr-billiards&seed=33) or [compare the earlier Forest route](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-billiards&route=skip&seed=33) in separate saves. After the third knot with hornets, ask **What made you decide when to take the shot?**

Run `node tests/burr-billiards.cjs` for collision and payout checks. Run `node tests/browser-forest-campaign.js --burr-billiards` for both Campaign difficulties, then add `--billiards-rewind` to interrupt Rewind and replay the first shot.

---

# Grim Run — v0.148.0 · Frostline

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.148.0) · Home → Campaign → **Start Tundra** after clearing Foothills. No upgrades needed.

At the first wisp, **45 m** into the run, hold **Slide** and tap **Shoot**. Trace the gold rings from left to right. Lift your finger to skate the rail. You can also tap **Jump** for a high point or **Slide** for a low one. Each ring pays when you reach it.

- **1,330 m** · Start low and climb. When the white arrows close on the red shell, tap **Cut** to crack it.
- **2,875 m** · The middle fork has two gold rings. Take the open one. You only get one Cut and the last ring needs it. If a shell stops you, you keep your hearts and any Gold already collected.
- **Frost Crown** · Hold Slide and Shoot the gathering wisp. Every ring hurts the Crown. Hit the whole line for an extra point on the final ring, up to four damage on Normal or five on Hard. The route flips upside down when the Crown cracks.

On keyboard use **↓ + F** to start, **↑** and **↓** to lay the rail and **A** to Cut. While planning, Cut undoes the last point. Standing shots, the low Piercing Bolt diamonds and suspended runs keep their previous controls.

### Playtest

[Draw a rail](https://newstandard710.github.io/grim-run/?playtest=tundra&session=frostline&seed=33) or [try the previous sliding shot](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-line&route=icefall&seed=33) in separate saves. After the fork, ask **How did you choose which ring to go through?**

Run `node tests/frostline.cjs` for contact, timing, clearance and payouts. Run `node tests/browser-forest-campaign.js --frostline` for both Campaign difficulties and earned rematches. Add `--line-rewind` for a reload during Rewind.

---

# Grim Run — v0.147.0 · Millstone

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.147.0) · Home → Campaign → **Start Foothills** after clearing Forest. No upgrades needed.

At **315 m**, stand and **Cut** the mint loop on the flying stone. While the Sling sight is up, tap **Jump** to ride the stone. Watch the teeth on its left edge.

- **One tooth** · Jump over red. When the gold seam rolls under your boots, **Cut** in the air to lock the wheel. The landing cracks the seam for one Gold. Jump early enough and you can land on gold without braking.
- **Two teeth** · At **1,175 m**, jump both in one leap. Let the wheel roll until you land. The next tooth comes alone.
- **Three landings** · At **3,220 m**, alternate a single, a pair and another single. Each good landing pays immediately. A miss ends the ride and leaves your hearts and earlier Gold intact.
- **Stone Guardian** · Jump the ridge, then hook the throw and Jump. Each gold landing knocks off one HP. A full ride deals four damage on Normal or five on Hard.

On keyboard, press **A** to Cut and **↑** to Jump. You can still Cut at a ring to throw the stone or use Slide at the marked slabs for Shale Tilt. Suspended runs keep the controls they started with.

### Playtest

[Ride the wheel](https://newstandard710.github.io/grim-run/?playtest=foothills&session=millstone&seed=33) or [try the earlier Jump](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-mill&route=tilt&seed=33) in separate saves. After the second ride, ask **How did you decide when to use the Scythe?**

Run `node tests/millstone.cjs` for timing, contact, clearance and reward checks. Run `node tests/browser-forest-campaign.js --millstone` for both Campaign difficulties and earned rematches. Add `--mill-rewind` for interrupted Rewind and a second landing.

---

# Grim Run — v0.146.0 · Bolt Ladder

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.146.0) · Home → Campaign → **Start The Last Gate** after clearing Lava. No upgrades needed.

At **868 m**, hold **Slide** and tap **Shoot** as the second gate closes. The bolt springs you off the ground. **Shoot again** when the ring under your boots turns gold. You’ll land on your own bolt. **Cut** to dive through the seal and earn one Gold per rung.

- **2,390 m** · Take one Gold or **Jump** off the bolt. Wait for the red cross to open and shoot on the way down for two.
- **6,230 m** · Climb again. The last socket closes at the top of the jump, so shoot on the way up for three.
- **Gatekeeper** · After the passing Cut, pull the stick **down** and **Shoot** as the arena doors close. Push **up** to jump from each bolt. Climb all the way and Cut to break the shield. The last court takes three rungs on Normal and four on Hard. Read the arrows before jumping.

A mistimed shot or a crumbling foothold costs the climb. Dodge the next sweep or take on the Keeper’s charge. You keep what you earned at earlier gates. Standing shots still hit the hourglass. On keyboard use **↓** for Slide, **F** for Shoot, **↑** for Jump and **A** for Cut.

### Playtest

[Try Bolt Ladder](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=bolt-ladder&seed=33) or [compare the earlier sliding shot](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-ladder&route=pinball&seed=33) in separate saves. After the fourth gate, ask **What made you decide when to dive?**

Run `node tests/bolt-ladder.cjs` for timing, recovery and reward checks. Run `node tests/browser-forest-campaign.js --bolt-ladder` for both difficulties, replay, saves and earned rematches. Add `--ladder-rewind` to close the game during Rewind and repeat a dive.

---

# Grim Run — v0.145.0 · Titan Feint

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.145.0) · Home → Campaign → **Start Lava** after clearing Ashlands. After two wins against the Basalt Colossus, go straight to **Bosses → Basalt Colossus → Battle**. A Hard Campaign win unlocks the Hard rematch.

At **4,700 m**, jump over the break, then **jump onto the giant’s hand**. When your boots touch stone, **Shoot**. Now you’re riding its fist.

1. **Cut** to land the opening punch.
2. The red sight follows your fist. **Cut** to bait the guard or wait for the bars to snap shut. Once the cross stays put, **Jump** to switch height and **Cut** to punch the open target.
3. The last punch hits twice. On **Hard**, the giant guards the opposite height on the last exchange. Stay put and **Cut**.

The gold ring shows how long you have. You can tap Cut during the height switch. If you hit the guard or run out of time, you land on the road and keep the damage you dealt. A full ride takes up to four HP. To keep climbing, leave Shoot alone and Cut the elbow pin or shoulder as usual. On keyboard use **↑** for Jump, **F** for Shoot and **A** for Cut.

### Playtest

[Try Titan Feint](https://newstandard710.github.io/grim-run/?playtest=lava&session=titan-feint&seed=33) or [compare the earlier shot](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-titan&route=dash&seed=33) in separate saves. After the fight, ask **How did you decide when to switch height?**

Run `node tests/titan-feint.cjs` for guard timing, damage limits and recovery. Run `node tests/browser-forest-campaign.js --titan-feint` for both difficulties through Home, reloads, clears and earned rematches. Add `--titan-rewind` to interrupt Rewind after landing the opening punch.

---

# Grim Run — v0.144.0 · Fireline

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.144.0) · Home → Campaign → **Start Ashlands** after clearing Crystals. No upgrades needed.

At **52 m**, **Jump** as the ember appears and **Cut** in the air. You’ll catch the ember on a line of fire. **Hold Cut** to lift the coal through the first mask. When you see two masks, match the dotted line through both. Gold rings show which masks you’ve caught.

- **168 m** (240 m on Hard) · Let go of Cut, land, then hold Jump. The coal stays down while your end of the line rises.
- **4,355 m** (4,312 m on Hard) · Stay on foot and hold Cut for the first pair. Keep holding Cut and jump to lift both ends through the second pair.
- **Cinder Keeper at 4,500 m** · Wait for the thrown coal to land on a grate. Jump and Cut before it explodes. Each mask costs the Keeper one HP, up to four per throw. The first pair tilts the other way next time. On Hard the second pair pivots while you aim.

Each mask on the road pays one Gold. Miss a pair and you can still catch the next one. Miss both in the furnace and the Keeper winds up again. On a keyboard, use **↑** for Jump and **A** for Cut. Jump and Shoot still starts Skyfire. Suspended runs keep their original swings.

### Playtest

[Try Fireline](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=fireline&seed=33) or [compare the previous swing](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-fireline&route=ravens&seed=33) in separate saves. After the second ember, ask **How did you decide which end to lift?**

Run `node tests/fireline.cjs` for contact, timing, recovery and damage. Run `node tests/browser-forest-campaign.js --fireline` for both difficulties through Home, including replay, reloads and earned rematches. Add `--line-rewind` to interrupt Rewind across a paid hit.

---

# Grim Run — v0.143.0 · Mirror Relay

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.143.0) · Home → Campaign → **Start Crystals** after clearing Caves. No upgrades needed.

At **52 m**, stand and **Shoot** the bracketed lantern. Tap **Slide** to catch the beam, then **Cut** to turn the gold mirror. Leave the light on the gem until its ring fills. Each gem shatters for one Gold.

- At **208 m** (282 m on Hard), break the first gem, then **Shoot** to tilt the violet mirror toward the second.
- At **4,114 m** (4,075 m on Hard), **Cut** switches rows. **Shoot** tilts both violet mirrors together. A red shield blocks one exit at a time. Wait for it to move or switch to another gem.
- At the **Prism Sentinel** (4,300 m), stand and Shoot during the first beam warning, then tap Slide. Each gem takes one HP. Break up to three on Normal or four on Hard. The layout turns upside down on the next cycle.

You keep each hit when time runs out. Miss every gem and the original beam winds up again. Jump over a low beam or slide under a high one. On keyboard, use **F** to Shoot, **Down** to Slide and **A** to Cut. Shoot twice to keep using Shardflight. Suspended attempts keep their original controls.

### Playtest

[Try Mirror Relay](https://newstandard710.github.io/grim-run/?playtest=crystals&session=mirror-relay&seed=33) or [compare the previous hook](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-relay&route=flight&seed=33) in separate saves. After the last lantern, ask **How did you decide which gem to hit next?**

Run `node tests/mirror-relay.cjs` for beam timing, shielding, recovery and damage. Run `node tests/browser-forest-campaign.js --mirror-relay` for Normal and Hard through Home, including saved beams, replay and boss rematches. Add `--relay-rewind` to interrupt Rewind across a paid hit.

---

# Grim Run — v0.142.0 · Silk Sling

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.142.0) · Home → Campaign → **Start Caves** after clearing Tundra. No upgrades needed.

At the **65 m** spider, hold **Slide** and tap **Shoot**. Tap **Cut** to catch the roll in a silk sling. Pull down and left anywhere on the web. The dots show where the spider will fly. When the egg lights up, let go.

- At **398 m** (390 m on Hard), pull farther left for a low shot under the thorn and through both eggs.
- At **4,040 m** (4,020 m on Hard), pull farther down to lob the spider over the thorn and break three eggs.

Each egg earns one Gold. Hit every egg in a shot and the spider keeps rolling into the next rock. Miss one and you keep the Gold you collected, but you’ll need to jump the rock. Leave Cut alone for the original Silk Draw. Earlier saves keep the original controls.

**Buttons or keyboard** · Hold Slide (Down) and Shoot (F), then Cut (A) to catch. Tap Cut to cycle through arcs and Jump (Up) to launch. You have eight seconds to aim.

### Playtest

[Try Silk Sling](https://newstandard710.github.io/grim-run/?playtest=caves&session=silk-sling&seed=33) or [compare the earlier Caves route](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-sling&route=spool&seed=33) in separate saves. After the second shot, ask **How did you decide where to aim?**

Run `node tests/silk-sling.cjs` for shot and recovery checks. Run `node tests/browser-forest-campaign.js --silk-sling` for both difficulties through Home, including interrupted shots, the Broodmother, rewards and replay.

---

# Grim Run — v0.141.0 · Burr Skip

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.141.0) · Home → Campaign → **Start Forest**. No upgrades needed.

At **406 m**, stand and **hold Cut** as the owl’s tether turns gold. The owl lifts a thorn burr. **Release Cut** when the dotted line touches the first pod and the ring turns gold. On a keyboard, hold and release **A**.

- **1,030 m** · Drop the burr on the first pod. Once it bounces, tap **Jump** (Up) to beat the owl’s wings and blow it farther. Watch the dots move to the second pod.
- **1,884 m** · Let the first bounce stay short. Tap **Jump** after the second pod breaks. Smash all three and the owl carries you over the ravine at **1,960 m**.

Each broken pod earns one Gold. Miss and keep the Gold you earned. The owl lands in time for the next obstacle. For the original feather route, tap Cut at the tether. Suspended runs from earlier builds keep Owl Flight.

### Playtest

[Try Burr Skip](https://newstandard710.github.io/grim-run/?playtest=forest&session=burr-skip&seed=33) or [compare the previous Forest route](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-skip&route=antler&seed=33) in separate saves. After the last flight, ask **What told you when to flap?**

Run `node tests/burr-skip.cjs` for timing and landing checks. Run `node tests/browser-forest-campaign.js --burr-skip` for both difficulties, rewards, replay and reloads. Add `--skip-rewind` to interrupt Rewind and resume in portrait.

---

# Grim Run — v0.140.0 · Icefall

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.140.0) · Home → Campaign → **Start Tundra** after clearing Foothills.

At **238 m** on Normal or **246 m** on Hard, stand and **hold Cut** as the lone wisp appears. An ice spire grows beside you. The dotted arc shows where its tip will land. **Release Cut on gold** to topple the spire onto the wisp for one Gold. On a keyboard, hold and release **A**.

- **2,340 m** · Pick either wisp. Each hit plants the next spire. Reach the far one first and the next spire falls back toward you.
- **3,350 m** · Hold past the red shield. Hit the far wisp to drop the shield, then strike back to the left. Each hit pays immediately. If you miss them all here or at 2,340 m, the wisp winds up again. Shoot or dodge.
- **Frost Crown at 3,900 m** · Dodge the volley. At the exposed heart, hold **Slide** (Down) and start growing with **Cut**. Use Cut alone for the rest of the chain. The final wisp deals two damage, for up to four per opening on Normal or five on Hard.

Shoot and the original dodges still work. Hold Cut without Slide at the open heart for Crown Saw. Suspended attempts keep their original controls.

### Playtest

[Try Icefall](https://newstandard710.github.io/grim-run/?playtest=tundra&session=icefall&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-icefall&route=echo&seed=33) in separate saves. After the third group, ask **What made you decide which wisp to hit first?**

Run `node tests/icefall.cjs` for timing, targeting, recovery and rewards. Run `node tests/browser-forest-campaign.js --icefall` for both difficulties, touch, keyboard, reloads, rotation, replay and rematches. Add `--icefall-rewind` for interrupted Rewind.

---

# Grim Run — v0.139.0 · Shale Tilt

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.139.0) · Home → Campaign → **Start Foothills** after clearing Forest.

At **112 m**, stand and **Cut** the mint loop on the flying stone. Tap **Slide** while the Sling sight is up. The stone drops onto a slab. Tap **Cut** to tip it right and roll through the gold crystal. On a keyboard, use **A** for Cut and **Down** for Slide.

- **852 m** · The slab starts tilted right. Cut when the line turns gold. The stone keeps rolling uphill for a moment, then comes back for the left crystal.
- **2,530 m** · Brake before the stone touches each outer crystal. The line above the stone shows where it will turn if you Cut now. Bring it back right for the third crystal.
- **Stone Guardian at 3,700 m** · Hook the thrown slab and tap Slide. Break up to four crystals on Normal or five on Hard. The next throw starts from the other side.

Each crystal earns one Gold on the trail or deals one damage in the fight. Roll off a red edge and you keep every crystal you broke. For the original Sling shot, Cut on a ring instead of tapping Slide. Suspended runs keep their original controls.

### Playtest

[Try Shale Tilt](https://newstandard710.github.io/grim-run/?playtest=foothills&session=shale-tilt&seed=33) or [compare the previous climb](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-tilt&route=geode&seed=33) in separate saves. At the third slab, ask **What told you when to reverse the slope?**

Run `node tests/shale-tilt.cjs` for momentum, course spacing, partial rewards and recovery. Run `node tests/browser-forest-campaign.js --shale-tilt` in Chromium for touch, keyboard, both difficulties, saves, replay and earned rematches. Add `--tilt-rewind` for interrupted Rewind.

---

# Grim Run — v0.138.0 · Iron Pinball

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.138.0) · Home → Campaign → **Start The Last Gate** after clearing Lava.

At **155 m**, jump as the gate closes and **Cut** the hanging iron ball. Watch the dotted line sweep across the lock as the ball rolls down the flipper. Tap **Cut** when the line turns gold. On a keyboard, hold **Space** to jump and tap **A** to swing or flip.

- **2,150 m** · Pick either lock. The ball rebounds to the opposite flipper, so the next shot sweeps the other way.
- **4,510 m** · Break both outside locks to free the center one. Each broken lock earns one Gold, even if you lose the ball. Miss the first shot and you get a full sweep warning.
- **Gatekeeper at 6,666 m** · Break the first seal as usual. Jump and Cut as the arena doors close. Clear both locks to crack the second seal. The last board starts on the right with three locks on Normal or four on Hard. Lose the ball and the shield duel resumes.

Standing and sliding cuts still work. Suspended attempts keep their original controls.

### Playtest

[Try Iron Pinball](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=iron-pinball&seed=33) or [play the previous gates](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-pinball&route=theft&seed=33) in separate saves. After the second gate, ask **What made you choose when to flip on the rebound?**

Run `node tests/iron-pinball.cjs` for timing, missed shots, chains and recovery. Run `node tests/browser-forest-campaign.js --iron-pinball` in Chromium for both difficulties, touch, keyboard, save recovery, replay and rematches. Add `--pinball-rewind` to test interrupted Rewind.

---

# Grim Run — v0.137.0 · Furnace Dash

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.137.0) · Home → Campaign → **Start Lava** after clearing Ashlands.

At **58 m**, hold **Slide** and tap **Shoot** before the striped edge. Let go of Slide. Your slab has a spike on its nose. **Hold Cut** to build speed and drive the gold spike through the seal under the raised hammer. **Release Cut** to brake when you see red crosses.

- **164 m on Normal or 174 m on Hard** · Break the first seal, brake, then hold Cut again as the second hammer lifts.
- **Last marked split** · Start slow. When the arrows turn green, accelerate and keep holding through the close pair.
- **Basalt Colossus at 4,700 m** · Slide and Shoot before the split. Each seal you break deals one damage when you ram the fist. The giant brings up to three hammers on Normal or four on Hard. The second pass starts closed. On a double break, jump the first split and dash at the second.

A miss costs that seal. You still reach the far bank with one Gold per seal you broke on the way across. On a keyboard use **Down** to slide, **F** to shoot and **A** to boost. Shooting after boarding still starts Chain Haul. Suspended attempts keep their original controls.

### Playtest

[Try Furnace Dash](https://newstandard710.github.io/grim-run/?playtest=lava&session=furnace-dash&seed=33) or [compare the earlier crossing](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-dash&route=airburst&seed=33) in separate saves. At the second crossing, ask **When did you decide to slow down?**

Run `node tests/furnace-dash.cjs` for spacing, timing, recovery and damage. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --furnace-dash` for both difficulties, touch and keyboard controls, saves, replay and earned rematches. Add `--dash-rewind` for interrupted Rewind.

---

# Grim Run — v0.136.0 · Raven Guard

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.136.0) · Home → Campaign → **Start Ashlands** after clearing Crystals.

At **52 m**, stand and **Shoot** the ember. Tap **Cut** as the bolt flies or just as the ember goes out. Point the stick **right** toward the diving raven. Keep pointing and **Cut when its ring turns gold**. The raven drops one Gold on its way back.

- **168 m on Normal or 240 m on Hard** · Aim up for the first dive and left for the second. If you miss one, you can still catch the next.
- **Last marked ember** · Start left. Watch the second raven turn from the right to overhead before you swing. Finish right.
- **Cinder Keeper at 4,500 m** · Shoot the flying coal and tap Cut. Each raven you turn strikes the Keeper for one damage, up to three on Normal or four on Hard. The next flock starts from the opposite side.

On a keyboard, use **F** to Shoot, **A** to Cut and the **arrow keys** to aim. A single standing shot still quenches the ember. Suspended runs keep their original controls.

### Playtest

[Try Raven Guard](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=raven-guard&seed=33) or [compare the previous quench](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-ravens&route=skyfire&seed=33) in separate saves. At the last flock, ask **What did you watch to decide when to swing?**

Run `node tests/raven-guard.cjs` for timing, spacing, missed dives and damage. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --raven-guard` for both difficulties, replay, saves and earned rematches. Add `--raven-rewind` for interrupted Rewind.

---

# Grim Run — v0.135.0 · Shardflight

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.135.0) · Home → Campaign → **Start Crystals** after clearing Caves.

At **52 m**, stand and **Shoot** the bracketed lantern. Shoot again while the hook pulls tight to fly the shard. A quick double tap works too. A single shot still lets you Cut the hook as usual.

1. **Steer** with the stick or arrow keys. Go right for two gems at the first lantern. At the second, fly up and turn right. Each gem earns one Gold when the shard returns.
2. **Cut** to bring back what you have, or fly through every gem to send the shard back automatically. Hitting the red saw or running out of time costs the whole load. Watch for the beam and dodge.
3. At **4,300 m**, hook the Prism Sentinel. Each gem now deals one damage, up to three on Normal or four on Hard. The shard starts on the opposite side on the next cycle.

On a keyboard, use **F** to Shoot and **A** to Cut. Suspended attempts keep their original controls.

### Playtest

[Try Shardflight](https://newstandard710.github.io/grim-run/?playtest=crystals&session=shardflight&seed=33) or [compare the earlier hook](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-flight&route=snare&seed=33) in separate saves. At the last lantern, ask **How did you decide when to bring the shard back?**

Run `node tests/shardflight.cjs` for steering, collisions, damage and route spacing. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --shardflight` for both difficulties, saves and earned rematches. Add `--flight-rewind` for interrupted Rewind.

---

# Grim Run — v0.134.0 · Silk Spool

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.134.0) · Home → Campaign → **Start Caves** after clearing Tundra.

At **4,100 m**, wait for the Broodmother to mark the floor under your feet. Push the stick **up** and tap **Cut** in the air. The Scythe catches her silk and pulls her out of the dive.

1. **Circle the stick** either way. Each half-turn wraps another gold band around the queen. Reversing direction unwinds the silk until the last band locks.
2. **Cut again** to yank her down. Every band deals one damage. Take an early hit or go for all three on Normal and four on Hard.
3. Watch the shrinking ring. If it runs out, she shakes loose and marks another dive. Dodge or Shoot the ceiling knot. You can try again after she climbs.

On a keyboard, jump with **↑** and press **A**. Roll through **→ ↓ ← ↑** for two bands. Press **A** to slam. Standing and sliding cuts keep their usual counters. Suspended attempts keep the rules they started with.

### Playtest

[Try Silk Spool](https://newstandard710.github.io/grim-run/?playtest=caves&session=silk-spool&seed=33) or [compare the earlier fight](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-spool&route=wings&seed=33) in separate saves. Watch the second dive. Ask **What made you decide when to swing again?**

Run `node tests/silk-spool.cjs` for wrapping, reversals, timeouts and damage. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --silk-spool` for both difficulties, saves, replays and earned rematches. Add `--spool-rewind` to close the page during Rewind. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.133.0 · Antler Lock

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.133.0) · Home → Campaign → **Start Forest**

Meet the Forest Guardian head on. Leave the golden vines alone. When the diamond appears on the charging thorn, **hold Cut** through contact. The usual counter deals up to two damage. Once the antlers lock, let go of Cut and use the stick.

1. **Push toward the stag** on the mint arrows. Each new mark you force it across breaks one plate for one extra damage.
2. **Let go of the stick** when the red shield appears. Stay centered until the kick lands. Keep pushing and the stag drives you back a mark. Broken plates stay broken.
3. Push again, brace for the second kick and make one last push. You can break three plates before the heart opens. Hard gives you less time to react.

On a keyboard, hold **A** to catch the charge. Use **→** on the first push or **←** when the stag charges from the left. Release the arrow to brace. Slow Time stretches the whole exchange. Tap Cut at the diamond for Thorn Pendulum instead. Suspended runs keep their original counter.

### Playtest

[Try Antler Lock](https://newstandard710.github.io/grim-run/?playtest=forest&session=antler-lock&seed=33) or [compare the earlier counter](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-lock&route=flip&seed=33) with separate saves. Watch the second kick. Ask **What told you when to stop pushing?**

Run `node tests/antler-lock.cjs` for movement, timing, damage and finish checks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --antler-lock` for both Campaign difficulties, replay and earned rematches. Add `--lock-rewind` to close the page during Rewind and replay the counter. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.132.0 · Frost Echo

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.132.0) · Home → Campaign → **Start Tundra** after clearing Foothills.

**Shoot** the lone wisp at **45 m**, then tap **Cut** to bind it. **Hold Jump.** The wisp follows your jump a beat later. Tap **Cut** when the line through a skull turns gold. Each skull caught earns one Gold.

You get two cuts. The first angle comes from your jump. Land and the wisp rises ahead of you, reversing the slope of the line.

| Wisp | How to catch every skull |
| --- | --- |
| 45 m | Cut near the top of your jump. |
| 1,330 m | Wait for your feet to touch down. Cut when the wisp lifts the line through both skulls. |
| 2,875 m | Cut high for the first skull. Stay down and cut through the other two as the wisp rises. |

**Frost Crown** · Dodge the volley and **Shoot** the exposed heart. **Cut** as the bolt flies or as the heart cracks. Each skull you catch deals one extra damage, up to three on Normal or four on Hard. A loaded Ice Quiver still fires its shards first and uses that opening.

On a keyboard use **F** to Shoot, **A** to Cut and **Space** to Jump. Skip the binding cut to keep running. A missed slash costs one cut. You keep any skulls you already caught. Suspended attempts keep their original controls.

### Playtest

[Try Frost Echo](https://newstandard710.github.io/grim-run/?playtest=tundra&session=frost-echo&seed=33) or [compare the previous crossing](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-echo&route=pack&seed=33) on separate saves. Watch what players do after landing at 1,330 m. Ask **How did you choose when to make the second cut?**

Run `node tests/frost-echo.cjs` for aim, timing and damage checks. With Chromium and Playwright run `node tests/browser-forest-campaign.js --frost-echo --timing` for the trail, Crown, reloads and rematches. Replace `--timing` with `--echo-rewind` to interrupt Rewind across the first payout. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.131.0 · Geode Split

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.131.0) · Home → Campaign → **Start Foothills** after clearing Forest.

As the cracked rock at **58 m** approaches, stand and **hold Cut**. Release on gold for the usual Gravebreaker smash. **Tap Slide** while the mint ring lasts to kick the geode into the air.

Watch the blade sweep across the stone. **Tap Cut** when the line turns gold between the gems. Each piece with one intact gem earns **one Gold**. The blade sweeps back for a second chance if you wait.

| Rock | How to free every gem |
| --- | --- |
| 58 m | Split the two gems down the middle. |
| 1,910 m | Cut off the lone gem on the left. The blade turns sideways. Split the pair on the right. |
| 3,110 m | Make two pairs. Cut across both pairs at once for four Gold. On Hard, jump the gap when you land. |

**Stone Guardian** · Break the planted fist the same way, then tap Slide. The layout is mirrored. Each freed gem hits the Guardian for one damage, up to three on Normal and four on Hard. Watch for the exposed wrist afterward.

On a keyboard use **A** for Cut and **↓** for Slide. A red cross marks a gem in the blade’s path. If you crack a piece or run out of time, you keep the gems already freed. Skip Slide to keep moving. Suspended climbs keep their original rules.

### Playtest

[Try Geode Split](https://newstandard710.github.io/grim-run/?playtest=foothills&session=geode-split&seed=33) or [compare the previous climb](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-geode&route=cliff&seed=33) in separate saves. Watch whether a player changes the first cut at the four-gem rock. Ask **How did you choose where to split the stone?**

Run `node tests/geode-split.cjs` for cuts and rewards. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --geode-split --timing` for both difficulties, reloads, replay and rematches. Substitute `--geode-rewind` for `--timing` to interrupt Rewind across a payout. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.130.0 · Blade Theft

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.130.0) · Home → Campaign → **Start The Last Gate** after clearing Lava.

At **155 m**, stay on your feet. When the spinning saw turns gold, tap **Cut**. The gate opens and the blade follows you. You can carry one blade, even through a shop.

| Where | How to spend the blade |
| --- | --- |
| Branch at 260 m | **Shoot** when the gold brackets appear. The saw breaks the branch for **one Gold**. It works on rocks too. |
| High sweep at 2,390 m | Steal the blade before sliding. Keep it through the shops and **Shoot** during the warning at 4,250 m. The gate breaks for **two Gold**. |
| Last sweep at 6,230 m | Cut the saw on the first warning to stop the entire sequence. Jump the gap and slide under the branch to keep the blade for the Keeper. |
| Gatekeeper | When the lantern is bracketed, **Shoot** to break a seal. Empty-handed? Shoot the lock, Cut the gold saw as the Keeper winds up, then Shoot it back before the ring runs out. |

On a keyboard, use **A** to Cut and **F** to Shoot. Jump low sweeps or slide under high ones if you miss the timing. A regular shot still opens an exposed seal. Suspended attempts keep their original controls.

### Playtest

[Try Blade Theft](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=blade-theft&seed=33) or [compare the previous gates](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-theft&route=ghost&seed=33) in separate saves. Watch what players do at the first branch. Ask **What were you saving the blade for?**

Run `node tests/blade-theft.cjs` for gate, obstacle and boss contacts. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --blade-theft --timing` for both difficulties, reloads, Rewind and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.129.0 · Airburst

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.129.0) · Home → Campaign → **Start Lava** after clearing Ashlands.

At the **58 m** split, **Jump** and **Shoot** in the air to ride a cannon across the gap. Tap **Cut** to lob a shell. When the moving ring catches the skull, tap **Cut** again to blow it up for one Gold.

| Split | Aim | When to burst |
| --- | --- | --- |
| 58 m | Tap Cut for a low arc. | Catch the lone skull inside the ring. |
| 164 m on Normal or 174 m on Hard | Hold Cut until the dotted arc reaches the high pair, then release. | Wait for **2 / 2** to take both. |
| 4,247 m on Normal or 4,120 m on Hard | Release halfway up. If you overshoot, keep holding as the arc comes back down. | Burst early for a partial hit or let all three skulls drift into the ring. |

Each skull earns one Gold when the slab lands. A miss still gets you across. Stand and Shoot for Magma Volley, slide to ride the slab or jump and Cut on landing for Death Knell.

**Basalt Colossus** · Jump and Shoot when the giant breaks the road. Fire low on the first punch and high on the second. Each skull takes one HP, up to three per shot on Normal and four on Hard. On a double break, jump the first split and fire at the second.

On a keyboard use **↑** to jump, **F** to shoot and **A** to aim and burst. Older saves keep their original airborne shot.

### Playtest

[Try Airburst](https://newstandard710.github.io/grim-run/?playtest=lava&session=airburst&seed=33) or [compare the previous shot](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-airburst&route=volley&seed=33) in separate saves. Watch whether players change the arc at the high pair. Ask **What made you tap Cut a second time?**

Run `node tests/airburst.cjs` for targeting, timing and payout checks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --airburst --timing` for the full route, both difficulties, rematches and interrupted Rewind. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.128.0 · Skyfire

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.128.0) · Home → Campaign → **Start Ashlands** after clearing Crystals.

At **52 m**, **Jump** and **Shoot** the ember while the mint arrows are up. The blast throws you above a winged mask. As you fall, watch the dotted line from your bow. **Shoot** when it turns gold. The mask bursts for **one Gold**.

| Ember | What to try |
| --- | --- |
| 52 m | Let the line drop to the mask. You have one shot on the way down. |
| 168 m on Normal or 240 m on Hard | Pick either mask. The hit kicks you back up. Shoot the other on the next drop. |
| 4,355 m on Normal or 4,312 m on Hard | Let the red X pass. Shoot the key at the bottom to free the top mask. You can take the middle one before or after the key. |

A missed shot, a shield hit or landing ends the flight. Keep the Gold from every mask you broke. Stand and Shoot to quench an ember or slide and Shoot the snowflake to freeze it.

**Cinder Keeper** · Jump and Shoot as the coal leaves the Keeper’s hand. Each mask takes one HP when you land. On the next throw, the key moves to the middle and frees the bottom mask. On Hard, track a fourth moving mask after the other three break. Miss them all and the Keeper winds up again.

On a keyboard use **↑** to jump and **F** to shoot. Suspended runs keep their original shots.

### Playtest

[Try Skyfire](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=skyfire&seed=33) or [compare the earlier shot](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-skyfire&route=skip&seed=33) in separate saves. Watch which mask players choose after the first rebound. Ask **What made you fire or wait?**

Run `node tests/skyfire.cjs` for shot selection, shields, recoil and rewards. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --skyfire --timing` for touch, keyboard, Rewind, saves, both clears and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.127.0 · Star Snare

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.127.0) · Home → Campaign → **Start Crystals** after clearing Caves.

At **52 m**, jump and **Shoot** the bracketed lantern. A corner of the triangle slides around the ring. **Tap Cut** when the diamond inside turns gold. The triangle snaps shut and the diamond flies back into the lantern for **one Gold**.

| Lantern | What to watch |
| --- | --- |
| 52 m | Two corners are fixed. Pin the moving corner over the diamond. |
| 208 m on Normal or 282 m on Hard | Pin two corners. If the second edge leaves the first diamond outside, **Shoot** to undo the first pin and try again. |
| 4,114 m on Normal or 4,075 m on Hard | Place all three corners. Keep the red X outside or the whole catch breaks. |

The outer ring shows how much time remains. Undo costs time. The last Cut commits the catch. Each enclosed diamond pays one Gold on impact. A total miss or timeout brings back the beam, so be ready to dodge.

**Prism Sentinel** · Jump and Shoot as the brackets appear. Each diamond takes one HP. On Hard, wrap the centre diamond as well for a four-hit strike. The next ring turns, so check which corner moves first.

Use **↑**, **F** and **A** on a keyboard. A standing shot still hooks the lantern. Jump and Cut for Facet Guard. Suspended runs keep their original air shots.

### Playtest

[Try Star Snare](https://newstandard710.github.io/grim-run/?playtest=crystals&session=star-snare&seed=33) or [compare the earlier route](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-snare&route=guard&seed=33) in separate saves. Watch the second corner. Ask **What made you keep the first pin or move it?**

Run `node tests/star-snare.cjs` for geometry, shot locks, timeouts and rewards. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --star-snare --timing` for player controls, Rewind, reload, both clears, replay and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.126.0 · Twin Wings

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.126.0) · Home → Campaign → **Start Caves** after clearing Tundra.

At **65 m**, stay on your feet and **Shoot** the spider in the brackets. Two bats fly ahead. **Hold Cut** to spread them apart. **Release Cut** to bring them together. Watch the lines from their noses to the two rings. When both lines turn gold, the bats are lined up. Keep them there until they fly through.

| Spider | How to fly |
| --- | --- |
| 65 m | Hold Cut through the wide pair. |
| 861 m on Normal or 724 m on Hard | Spread wide, then release for the close pair. |
| 4,040 m on Normal or 4,020 m on Hard | Spread wide, fold in, then wait for the half-spread cue before holding Cut again. |

Each pair earns **one Gold**. Miss one and you can still catch the next. Slide and Shoot for Silk Draw or cut the spider to take the Scythe route.

**Broodmother** · Shoot as she stalks. Each pair deals one damage. Catch every pair to stop the dive. The second flight puts the half spread first after the wide pair. On Hard, finish with a fourth pair out wide. A missed pair leaves the queen free to dive, so watch her landing mark.

On a keyboard, press **F** to shoot and hold **A** to spread the bats. Suspended attempts keep their original shots.

### Playtest

[Try Twin Wings](https://newstandard710.github.io/grim-run/?playtest=caves&session=twin-wings&seed=33) or [compare the earlier route](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-wings&route=slice&seed=33) in separate saves. Watch the first close pair. Ask **What told you when to let go?**

Run `node tests/twin-wings.cjs` for crossings, misses and target locks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --twin-wings --timing` for touch, keyboard, Rewind, recovery, both clears, replay and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.125.0 · Shell Flip

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.125.0) · Home → Campaign → **Start Forest**

At **30 m**, hold **Slide** as the beetle approaches. When its ring turns gold, **hold Cut**. The blade pops the shell under your boots. Let go of Slide and watch the shell spin. **Release Cut** when the flat edge turns gold and the needle points up.

| Beetle | When to release | What a full landing does |
| --- | --- | --- |
| 30 m | First turn | Earn one Gold and smash the rock at 70 m. |
| 1,255 m | First or second turn | Land two for two Gold. The shell follows you past the knot and breaks the rock at 1,375 m. |
| 1,717 m | Any of three turns | Land three for three Gold and break the tree at 1,760 m. Bank one or two to leave the tree standing and cut it yourself for the moth. |

Each turn you land earns one Gold. Spin past the last gold mark or let go between marks and the shell slips away. You land safely, with the next obstacle still ahead. On a keyboard, use Down and A. Standing Cut still launches Shell Spike. Suspended attempts keep their original controls.

### Playtest

[Try Shell Flip](https://newstandard710.github.io/grim-run/?playtest=forest&session=shell-flip&seed=33) or [try the earlier route](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-flip&route=spike&seed=33) in separate saves. Watch the second landing. Ask **What made you decide when to let go?**

Run `node tests/shell-flip.cjs` for turn timing and obstacle checks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --shell-flip --timing` for touch, keyboard, Rewind, recovery, both clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.124.0 · Pack Hunt

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.124.0) · Home → Campaign → **Start Tundra** after clearing Foothills.

Jump at the lone wisp at **45 m** and tap **Cut** in the air to call a spirit wolf. Once you land, **Jump** sends the wolf from the right. **Cut** sends your blade from the left. Start with whichever has farther to go. The floating diamond shows where they'll meet if you send the other one now.

| Where | How to catch the wisp |
| --- | --- |
| 45 m | Tap Jump to send the wolf. When the ring turns gold, tap Cut. |
| 1,330 m | Send the blade first, then the wolf on gold. Reverse the order for the next wisp. |
| 2,875 m | Catch one still wisp and two moving ones. Watch the small white ring to see where each one is heading. |
| Frost Crown | Jump as the wave launches and Cut in the air. Catch up to three wisps on Normal or four on Hard. |

Each catch earns **one Gold** on the trail or drives a shard into the Crown for **one damage**. Miss one and you can still catch the next. Miss the whole volley and the Crown winds up again. Use Space and A on a keyboard. Grounded cuts still roll a Snowball or start Ice Curl from a slide. Suspended runs keep their original controls.

### Playtest

[Try Pack Hunt](https://newstandard710.github.io/grim-run/?playtest=tundra&session=pack-hunt&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-pack&route=curl&seed=33) in separate saves. Watch the first change of sides. Ask **How did you decide which one to send first?**

Run `node tests/pack-hunt.cjs` for crossings, misses and damage. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --pack-hunt --timing` for touch and keyboard input, rotation, Rewind, saved flights, both clears, replay and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.123.0 · Cliffbound

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.123.0) · Home → Campaign → **Start Foothills** after clearing Forest.

Hold **Jump** to land on the flying stone at **112 m**. Release and tap **Jump** again on the rebound to catch the wall. Your boots slip down the rock, lowering the dotted arc. When it turns gold, tap **Jump** to kick through the crystal. Use **Space** on a keyboard.

| Where | When to kick |
| --- | --- |
| 112 m | Wait for the arc to reach the crystal in the middle. |
| 1,510 m | Slip low for the first crystal. Kick back high from the opposite wall. |
| 3,220 m | Start high. Meet the rising crystal on the return, then slip low for the third. |
| Stone Guardian | Bounce on the thrown slab and catch the wall. Break up to three crystals per throw on Normal or four on Hard. Watch for a low start on the next high throw. |

Each crystal lifts you to the other wall and earns **one Gold** on the climb or **one damage** against the Guardian. Miss or lose your grip and you land safely with the rebound and earlier hits intact. You can still Cut on the rebound to orbit where marked or Slide to dive onto a seal. Saved climbs keep their original controls.

### Playtest

[Try Cliffbound](https://newstandard710.github.io/grim-run/?playtest=foothills&session=cliffbound&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-cliff&route=lode&seed=33) in separate saves. Watch what players do when they reach the opposite wall. Ask **How did you decide when to jump back?**

Run `node tests/cliffbound.cjs` for kick timing, misses and damage. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --cliffbound --timing` for the route from Home, rotation, saved kicks, Rewind, clears, replays and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.122.0 · Ghost Step

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.122.0) · Home → Campaign → **Start The Last Gate** after clearing Lava.

At **155 m**, jump over the sweep and land. Hold **Slide** and tap **Cut** at the mint crescent to send a blade through the gate. Let go. When the skull turns gold, tap **Cut** again to blink to the blade. You slice every gold skull on the line in one swing.

| Where | When to blink |
| --- | --- |
| 155 m | Catch one skull as the blade flies out or comes back. |
| 2,150 m | Take one Gold early or wait for the second skull to join the line. |
| 4,510 m | Let the red skull cross. Catch all three gold skulls as the blade returns. |
| Gatekeeper | Slide and Cut at each closed lock. Catch both skulls at the first lock. At the last, take all three **before** red crosses. |

One red skull on the line cancels the strike. A miss costs no hearts. Shoot the exposed seal to keep going. Each gold skull pays **one Gold** on the road. Each complete group breaks **one seal** at the Gatekeeper. Standing Cut still starts Ceiling Run at its marked arrows. Earlier saves keep their original moves.

On a keyboard use **↓ + A** to cast and **A** to blink. Use **F** for the bow.

### Playtest

[Try Ghost Step](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=ghost-step&seed=33) or [compare the earlier route](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-ghost&route=ceiling&seed=33) in separate saves. Watch the third crossing and the last lock. Ask **What made you choose when to blink?**

Run `node tests/ghost-step.cjs` for line contact, partial catches, red skulls and missed locks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --ghost-step --timing` for the player route, save recovery, Rewind snapshots, clears, replays and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.121.0 · Magma Volley

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.121.0) · Home → Campaign → **Start Lava** after clearing Ashlands.

At **58 m**, stand and **Shoot** the coal inside the mint ring before you reach the gap. Hold **Cut** to move the blade right. Release it to drift left. Keep the diamond over the blade until the coal lands. A catch near the tip changes where the next bounce lands. Follow the dotted arc as it banks off the walls.

| Crossing | Normal | Hard | What to try |
| --- | --- | --- | --- |
| First | 58 m | 58 m | Hold Cut all the way right. |
| Second | 164 m | 174 m | Release after the first catch to chase the return. |
| Last striped gap on seed 33 | 4,247 m | 4,120 m | Come back toward the middle for the first catch. Follow two rebounds. |

Each catch earns **one Gold** when you land. Drop the coal and the slab carries you across with what you caught. At the **Basalt Colossus**, Shoot before the split to drive each catch into its fist for **one damage**, up to three on Normal or four on Hard. The next volley starts from the other side.

On a keyboard use **F** to shoot and **A** to steer. Jumping and sliding still work at the gap. Suspended attempts keep their original controls.

### Playtest

[Try Magma Volley](https://newstandard710.github.io/grim-run/?playtest=lava&session=magma-volley&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-volley&route=stack&seed=33) in separate saves. Watch the second crossing. Ask **How did you decide where to move the blade after the first bounce?**

Run `node tests/magma-volley.cjs` for contact, missed catches and finishing blows. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --magma-volley --timing` for touch, keyboard, rotation, saves, Rewind, clears, replays and rematches. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.120.0 · Cinder Skip

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.120.0) · Home → Campaign → **Start Ashlands** after clearing Crystals.

After the first gap, stand and **Cut** the mint link. The chain swings around the Reaper. When the arrow turns gold, jump so the coal passes under your boots. Each coal you clear earns **one Gold**. Miss one and you can still take the next.

| Chain | Normal | Hard | How to clear it |
| --- | --- | --- | --- |
| One arrow | 824 m | 545 m | Jump on gold. |
| Two arrows | After the second shop | After the second shop | Hold Jump for both coals. |
| Red bar, then two arrows | 4,090 m | 4,244 m | Tap Jump under the bar. Land and hold Jump for the pair. |

At the **Cinder Keeper**, jump and **Cut** in the air as the Keeper winds up. Each coal you clear flies back for one damage. On Normal, tap once and hold once. On Hard, hold for the pair first, then make two short hops. A complete miss brings back the throw with a fresh warning.

Use **A** to Cut and **↑** to jump on a keyboard. In the arena, flick the stick up for a short hop or hold it up for a long jump. Shooting the ember, jumping the eruption and the earlier counters still work. Suspended attempts keep their original moves.

### Playtest

[Try a separate Ashlands save](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=cinder-skip&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-skip&route=burrow&seed=33). Watch the second chain and the first low bar. Ask **What told you how long to hold Jump?**

Run `node tests/cinder-skip.cjs` for spacing, hit patterns and finishing blows. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --cinder-skip --timing` for touch and keyboard controls, rotation, reloads, Rewind, clears, replays and rematches. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.119.0 · Facet Guard

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.119.0) · Home → Campaign → **Start Crystals** after clearing Caves.

At **52 m**, **Jump** when the brackets appear around the lantern. Tap **Cut** in the air to raise a shield. The stone on the right needs to match the incoming shape when it lands. **Cut** turns the bottom stone forward. **Shoot** brings the top one around. You can turn again to correct a mistake.

| Lantern | Incoming shapes | How to return them |
| --- | --- | --- |
| 52 m | Triangle | Tap Cut once more after raising the shield. |
| 208 m on Normal or 282 m on Hard | Square, triangle | Shoot for the square. Once it flies back, Shoot again for the triangle. |
| 4,114 m on Normal or 4,075 m on Hard | Triangle, triangle, square | Cut once, leave the shield alone for the second triangle, then Cut for the square. |

Each return earns **one Gold**. Miss one and you can still catch the next. Miss them all and the lantern winds up its beam again. At the **Prism Sentinel**, jump and Cut during the first windup of a volley to reflect up to **three hits on Normal** or **four on Hard**. Watch for repeated shapes.

On a keyboard, use **↑** to jump, **A** to Cut and **F** to Shoot. Standing and sliding cuts still start Forked Light and Light Rail. Suspended attempts keep their original moves.

### Playtest

[Try a separate Crystals save](https://newstandard710.github.io/grim-run/?playtest=crystals&session=facet-guard&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-guard&route=fork&seed=33). Watch what the player does when the same shape comes back. Ask **How did you decide whether to turn the shield?**

Run `node tests/facet-guard.cjs` for gallery spacing, shot priority, hit patterns and finishing blows. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --facet-guard --timing` for touch and keyboard play, rotation, reloads, Rewind, clears, replays and rematches. Set `GRIM_RENDERER=webgl` to check WebGL.

---

# Grim Run — v0.118.0 · Shell Spike

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.118.0) · Home → Campaign → **Start Forest**

At **30 m**, stay on your feet and tap **Cut** when the beetle’s ring turns gold. The Scythe lifts you both into the air. **Cut again** to drive the shell down on the grub for one Gold. Jump the rock ahead.

- **1,255 m** · A second grub runs in from the right. Take one Gold early or wait for both grubs to turn gold inside the ring.
- **1,717 m** · Watch the left edge too. When all three crowd together, Cut for a triple. Get ready to cut the tree on landing.

Use **A** on a keyboard. If you miss the second swing, the beetle flies away and you land safely. You can run past all three beetles. New Forest runs and races on Normal and Hard include Shell Spike. Suspended runs keep their original controls.

### Playtest

[Try Shell Spike](https://newstandard710.github.io/grim-run/?playtest=forest&session=shell-spike&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-spike&route=owl&seed=33). Watch whether the player takes the first hit or waits for the group. Ask **What made you swing the second time?**

Run `node tests/shell-spike.cjs` for targets, misses and landings. Run `node tests/browser-forest-campaign.js --shell-spike --timing` with Playwright and Chromium for touch, keyboard, rotation, saves, Rewind, clears and replay. Set `GRIM_RENDERER=webgl` to check WebGL.

---

# Grim Run — v0.117.0 · Silk Slice

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.117.0) · Home → Campaign → **Start Caves** after clearing Tundra.

At **65 m**, hold **Slide** under the spider. Wait until it passes behind you, then tap **Cut**. Drag a straight line through both gold cocoons and lift your finger. A mint line shows a clean hit. Each cocoon earns one Gold.

- **157 m on Normal · 267 m on Hard** — Slice diagonally through three cocoons. If your line turns red, steer clear of the thorn before lifting. A thorn costs that stroke.
- **4,040 m on Normal · 4,020 m on Hard** — Make two cuts in an X to free all four. Each cocoon pays once. Jump the rock when you start running again.
- **Broodmother** — Hold Down and Cut as she stalks, before the landing mark appears. Slice all three cocoons on Normal or four on Hard to stop her dive. Each hit takes one HP. If any remain, dodge or shoot the knot when she winds up again.

You can use **Cut** alone to aim. Tap when the left arrow reaches the height you want, then tap again when the line turns mint. On a keyboard, use **Down** to slide and **A** to cut. A low Cut before the spider passes still starts Silk Switch. Earlier saves keep their original controls.

### Playtest

[Try a separate Caves save](https://newstandard710.github.io/grim-run/?playtest=caves&session=silk-slice&seed=33) or [compare the earlier route](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-slice&route=recall&seed=33). Watch how the player aims the second stroke. Ask **What did you look at before you let go?**

Run `node tests/silk-slice.cjs` for stroke geometry, hazards and rewards. Run `node tests/browser-forest-campaign.js --silk-slice --timing` with Playwright and Chromium for Campaign entry, touch, keyboard, rotation, reloads, Rewind, clears and rematches. Set `GRIM_RENDERER=webgl` to check WebGL.

---

# Grim Run — v0.116.0 · Ice Curl

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.116.0) · Home → Campaign → **Start Tundra** after clearing Foothills.

At the first wisp, **45 m** in, hold **Slide** and press **Cut**. Let go of Slide once the stone appears. Keep holding Cut to sweep the ice. The diamond shows where the stone will stop if you release now. **Release Cut on gold** for two Gold. If you let go early, sweep again while the stone is moving.

- **1,330 m** · Tap Cut during the slide to stop in the blue ring for one Gold. Hold longer to knock the second stone toward the gold ring for three.
- **2,875 m** · Settle for blue or knock through both stones for four. Miss both rings and the wisp is gone, but you earn nothing.
- **Frost Crown** · Slide as the Crown winds up and press Cut just as the wave leaves its hand. Blue deals one damage. Gold deals three on Normal or four on Hard. If you miss, the Crown winds up again. Dodge or shoot the returning attack.

Use **Down** and **A** on a keyboard. A standing Cut still starts Snowball. A bolt already on its way keeps its target. Earlier saves keep their original controls.

### Playtest

[Try a separate Tundra save](https://newstandard710.github.io/grim-run/?playtest=tundra&session=ice-curl&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-curl&route=flip&seed=33). Ask **What made you stop at blue or go for gold?**

Run `node tests/ice-curl.cjs` for contact, stopping distance, rewards and linked attacks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --ice-curl --timing` for both difficulties, saves, Rewind, rotation and rematches. Set `GRIM_RENDERER=webgl` to check WebGL.

---

# Grim Run — v0.115.0 · Lodestone

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.115.0) · Home → Campaign → **Start Foothills** after clearing Forest.

At **315 m**, hold **Slide** under the flying stone. When the horseshoe turns mint, hold **Cut** too. Keep both down until the magnet catches. Let go of Slide and keep holding Cut to draw in one Gold.

At **615 m**, watch the spiked rock behind you. **Release Cut** when the magnet turns red. The spike retreats while the Gold stays where you pulled it. Hold Cut again for the second piece. At **2,860 m**, try to bring in all three before the field fades. If the spike hits the magnet, you keep what you caught and lose no hearts.

At the **Stone Guardian**, slide under a thrown stone and hold Cut as it passes overhead. Each shard you pull in flies back at the fist for one damage, up to **three on Normal** or **four on Hard**. A tap on the approaching crack still starts Cairn Break. Sliding without Cut still dodges the stone. Older saves keep their original moves.

On a keyboard, use **Down** to slide and **A** to pull.

### Playtest

[Try a separate Foothills save](https://newstandard710.github.io/grim-run/?playtest=foothills&session=lodestone&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-lodestone&route=orbit&seed=33). Ask **What made you let go of Cut?**

Run `node tests/lodestone.cjs` for timing, payouts, interrupted pulls and linked attacks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --lodestone --timing` for both difficulties, touch, keyboard, Rewind, saves and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.114.0 · Ceiling Run

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.114.0) · Home → Campaign → **Start The Last Gate** after clearing Lava.

At **155 m**, jump the low sweep. Land and **Cut** the mint arrow beside the exposed seal. Tap **Jump** again to flip gravity and run upside down. Stay on the ceiling until your boots catch the gold diamond. You drop back to the road automatically.

- **2,390 m** · Take the ceiling diamond, then tap Jump to drop to the floor for the second.
- **6,230 m** · Follow the diamonds up, down, down, up. Stay on the floor for the middle pair. A tap in midair reverses the pull, but you still need time to land.
- **Gatekeeper** · Run up to the locked gate and Cut before shooting. Collect all three diamonds to break the first seal. Fight in the middle court as usual. At the last lock, stay upside down for the first two diamonds, drop for the third and flip up for the fourth.

Each trail diamond earns one Gold. A miss ends the run and you keep what you caught. Miss the first diamond or fall short at a lock and you can still **Shoot**. On a keyboard, use **A** to Cut, **Space** to flip and **F** to Shoot. Suspended attempts keep their original controls.

### Playtest

[Try a separate Last Gate save](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=ceiling-run&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-ceiling&route=duel&seed=33). Ask **What made you decide when to flip?**

Run `node tests/ceiling-run.cjs` for crossings, recoveries and rewards. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --ceiling-run --timing` for touch, keyboard, Rewind, resume, clears and rematches. Set `GRIM_RENDERER=webgl` to check WebGL.

---

# Grim Run — v0.113.0 · Basalt Stack

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.113.0) · Home → Campaign → **Start Lava** after clearing Ashlands.

Look for **two stacked bars** at the first striped gap after the first shop. Hold **Slide** and tap **Cut** before the edge. You can let go of Slide once the stack is ready. A slab moves under your feet. **Cut** again when the white marks line up.

- **Mint** means you can trim the slab. The overhang falls away. The piece you keep sets the width of the next stone.
- **Gold** restores the full width, even after a narrow catch. Each layer lifts you higher and earns one Gold on landing.
- Miss a stone and you still cross with the layers you built. Try three layers after the second shop and four after the third.

At the **Basalt Colossus**, slide and Cut **before** the marked split. Ram the fist for up to **three damage on Normal** or **four on Hard**. Wait until you board the ordinary slab to Cut for Forge Wheel or Shoot for Chain Haul. Older attempts keep their original controls.

On a keyboard, use **Down** for Slide and **A** for Cut.

### Playtest

[Try a separate Lava save](https://newstandard710.github.io/grim-run/?playtest=lava&session=basalt-stack&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-stack&route=haul&seed=33). On seed 33, the first stack is at **1,168 m on Normal** or **1,169 m on Hard**. Ask **What did you try after a narrow cut?**

Run `node tests/basalt-stack.cjs` for route, overlap, recovery and damage checks. Run `node tests/browser-forest-campaign.js --basalt-stack --timing` with Playwright and Chromium for touch, keyboard, Rewind, interrupted attempts, clears and rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.112.0 · Ash Burrow

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.112.0) · Home → Campaign → **Start Ashlands** after clearing Crystals.

Watch for the gold diamond with a mint arrow at **374 m on Normal** or **613 m on Hard**. Stand and **Cut** to open the ash. **Hold Slide** to dive through both diamonds for two Gold. The mint bar above the Reaper shows how much air you have left.

At the next marked ember, a bubble floats above a diamond. Stay deep for the diamond and surface early, or **release Slide** to catch the bubble. Hold Slide again for the two diamonds beyond it. The last tunnel has four Gold within reach if you catch the bubble.

Stand and Cut while the **Cinder Keeper** winds up. Each red diamond sends one spark into the furnace when you surface. A full dive deals **three damage on Normal** or **four on Hard**. Miss them all and the Keeper starts the throw again. Slide before cutting to use Bank Shot instead.

On a keyboard use **A** to Cut and **Down** to dive. A bolt in flight keeps its target. Older suspended runs keep their original controls.

### Playtest

[Practice with a separate Ashlands save](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=ash-burrow&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-burrow&route=bank&seed=33). Watch what happens when the first bubble appears. Ask **What made you stay deep or come up for air?**

Run `node tests/ash-burrow.cjs` for depth, air, route spacing and finishing hits. Run `node tests/browser-forest-campaign.js --ash-burrow --timing` with Playwright and Chromium for touch and keyboard play, Rewind, reloads, rotation, clears and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.111.0 · Forked Light

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.111.0) · Home → Campaign → **Start Crystals** after clearing Caves.

At **52 m**, stand and **Cut** as the brackets appear around the lantern. Watch the dotted lines narrow. Tap **Shoot** when both rings turn gold. The shard splits where you tapped. Hit both crystals for **two Gold**.

- At **208 m on Normal** or **282 m on Hard**, the two crystals send out new shards. Hold fire to keep two Gold. Tap Shoot on gold again to fork the upper shard for three. Miss and the lower shard still earns one.
- After the fourth shop, both shards can split. Take the two Gold or try for four. A complete miss brings the original beam back with a fresh warning. Jump a low beam or slide under a high one.
- When the **Prism Sentinel** lines up its first beam, stand and Cut. A second split can deal three damage on Normal or four on Hard. When it has two hearts or fewer, one split can finish the fight.

On a keyboard, press **A** to Cut and **F** to split. A sliding Cut still starts Light Rail. Shoot first to use Soul Hook, or wait until the beam is about to fire and Cut to catch it. Suspended runs keep their original controls.

### Playtest

[Try Forked Light in a separate save](https://newstandard710.github.io/grim-run/?playtest=crystals&session=forked-light&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-fork&route=rail&seed=33). Watch what the player does when the second pair appears. Ask **What made you keep the two hits or split again?**

Run `node tests/forked-light.cjs` for shot priority, spacing, early and late splits, partial hits and finishing blows. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --forked-light --timing` for touch and keyboard play, rotation, reloads, Rewind, both clears, replay and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.110.0 · Bat Recall

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.110.0) · Home → Campaign → **Start Caves** after clearing Tundra.

At **65 m**, stand and **Cut** the spider. Shoot the fleeing bat for the usual Gold or **Cut again** while the brackets are up. Read the bats from left to right. When the words turn into question marks, tap **Cut**, then **Shoot**. Each correct call earns one Gold.

- At **398 m on Normal** or **390 m on Hard**, cut the spider, jump the rock and tap Cut in the air. Remember three calls this time.
- After the third shop, try four calls at the last bat roost. The gold line shows how long you have. A mistake scatters the remaining bats. You keep what you earned.
- At the **Broodmother**, Cut when the bats flank her, before she marks the floor. Each bat you call dives into her for one damage. Recall the whole flock to stop her dive. If you miss, watch for the landing mark and dodge or shoot the knot.

On a keyboard, use **A** for Cut, **F** for Shoot and **Space** to jump. While the words are hidden, the buttons command the bats, so you can tap Shoot twice without waiting for the crossbow. Suspended runs keep their previous controls.

### Playtest

[Try Bat Recall in a separate save](https://newstandard710.github.io/grim-run/?playtest=caves&session=bat-recall&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-recall&route=switch&seed=33). Watch for a second Cut at the first bat and a change in pace once the words disappear. Ask **What made you try the longer flock or take the shot?**

Run `node tests/bat-recall.cjs` for command order, shot priority, timeouts and lethal hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --bat-recall --timing` for touch and keyboard play, reloads, rotation, Rewind, both clears, missed calls and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.109.0 · Frost Flip

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.109.0) · Home → Campaign → **Start Tundra** after clearing Foothills.

At **108 m** on Normal or **126 m** on Hard, **Shoot** the lower twin and **Slide** under the high sweep. When the wisp comes back, shoot again for the usual Gold or **hold Cut** to spring off the ice. **Release Cut** when the moving dot enters the gold arc under your boots. Stick the landing to earn the shot’s value plus one Gold for each turn.

- **1,756 m** · After the gap, land a single or hold through the first gold arc for a double.
- **3,101 m** · Slide under the branch. This time there’s room for a triple. The shrinking patch of ice shows how much airtime is left.
- **Frost Crown** · Shoot its gathering wisp. Hold Cut while the wisp flies back. Your landing drives ice spikes into the Crown for up to two extra hits, or three on Hard and after the shell cracks.

Let go too early? Hold Cut again to finish the turn. Missing the landing costs the twin reward. You keep your hearts and the Crown still takes the reflected hit. Suspended runs keep their original controls. On a keyboard use **F** to shoot, **Down** to slide and **A** to flip.

### Playtest

[Try Frost Flip in a separate save](https://newstandard710.github.io/grim-run/?playtest=tundra&session=frost-flip&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-flip&route=snow&seed=33). Ask **What made you land early or go for another turn?**

Run `node tests/frost-flip.cjs` for turn counts, misses, committed shots and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --frost-flip --timing` for touch and keyboard controls, rotation, reload, Rewind, both clears, replay and rematches. Set `GRIM_RENDERER=webgl` to test WebGL.

---

# Grim Run — v0.108.0 · Orbit Break

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.108.0) · Home → Campaign → **Start Foothills** after clearing Forest.

At **112 m**, hold **Jump** as the flying stone’s rim lights up. Land on top and tap **Cut** as you bounce. A mint shard starts circling to the left. Tap **Cut** again to turn it back before it hits the red spikes. Break the gold diamond on the right for an extra Gold.

- **1,175 m** · Break a diamond on each side. Try letting the shard hit the left one before you turn it around.
- **2,860 m** · The first diamond you broke lights up again. Double back for a third Gold before the inner ring runs out.
- **Stone Guardian** · Jump the ridge, then bounce off the thrown stone. Cut to send the shard around the Guardian’s fist. Each diamond deals one more damage, up to three on Normal or four on Hard.

Spikes end the orbit. You keep the rebound and every diamond you broke. You can still tap Slide on a paired rebound to dive instead. Suspended runs keep their original controls. On a keyboard use **Space** to jump, **A** to cut and **Down** to slide.

### Playtest

[Try Orbit Break in a separate save](https://newstandard710.github.io/grim-run/?playtest=foothills&session=orbit-break&seed=33) or [compare the previous climb](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-orbit&route=cairn&seed=33). Ask **How did you decide when to turn the shard around?**

Run `node tests/orbit-break.cjs` for both directions, spike collisions, timeouts and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --orbit-break --timing` for touch and keyboard play, rotation, saves, Rewind, both clears, replay and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.107.0 · Shadow Duel

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.107.0) · Home → Campaign → **Start The Last Gate** after clearing Lava.

At **155 m**, hold **Slide** and tap **Cut** as the violet Reaper appears behind you. Release Slide. When the arrow turns gold, **Jump** over your own slash. It flies past you and breaks the lock for one Gold.

- **868 m** · Make two cuts. Stay low to copy the first swing or stand for a high one. Jump over low cuts and slide under high cuts. Change height to earn a second Gold.
- **4,250 m** · Set the pace with three swings. Your shadow leaves room to land between fast cuts and copies longer pauses. Try low, high, low for three Gold.
- **Gatekeeper** · When the arena doors close, hold Down and Cut. Dodge two swings for one seal. The last seal plays three swings in reverse. The arrows show the order to dodge.

If a slash catches you or you take too long to record a swing, the gate or the Keeper gives you a full warning before attacking again. The shadow costs no hearts. A standing Cut still starts Key Shuffle at the first gate. Suspended runs keep their original rules.

On a keyboard, use **Down** to slide, **A** to cut and **Space** to jump.

### Playtest

[Try Shadow Duel in a separate save](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=shadow-duel&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-duel&route=keys&seed=33). Ask **Which swings did you want your shadow to copy?**

Run `node tests/shadow-duel.cjs` for patterns, misses, timing and rewards. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --shadow-duel --timing` for touch and keyboard play, rotation, reloads, Rewind, both clears and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.106.0 · Chain Haul

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.106.0) · Home → Campaign → **Start Lava** after clearing Ashlands.

At **58 m**, hold **Slide** at the stripes and **Shoot** once you’re on the slab. Release Slide to pull the rock closer. Each filled socket is worth one Gold. When the red arrows race down the chain, **hold Slide** until they hit the drum. Release to reel again.

**Cut** to take what you’ve earned early. A missed brace pulls one Gold and your partial progress back down the chain. You can still reel it back before the mint line runs out. Filling the last socket sends the slab straight to the bank.

- **164 m on Normal or 174 m on Hard** · Brace twice to bring in three Gold.
- **Last striped slab** · Watch for two quick pulls in a row. A full load earns four Gold.
- **Basalt Colossus** · Each filled socket takes one HP off the fist. The quick pair comes later on the second pass. On Hard, clear the first half of a double break to reach the chain.

On a keyboard, use **Down** to slide and brace, **F** to shoot and **A** to cut. Jumping off a slab leaves the load behind. You can still release on gold for a quick ram or Cut before shooting for Forge Wheel. Suspended runs keep their original controls.

### Playtest

[Try Chain Haul in a separate save](https://newstandard710.github.io/grim-run/?playtest=lava&session=chain-haul&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-haul&route=wheel&seed=33). Ask **What made you keep pulling or cut the chain?**

Run `node tests/chain-haul.cjs` for crossing, counterpull and damage checks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --chain-haul --timing` for touch and keyboard runs, rotation, reloads, Rewind, both clears, replay and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.105.0 · Bank Shot

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.105.0) · Home → Campaign → **Start Ashlands** after clearing Crystals.

At **52 m**, hold **Slide** and tap **Cut** when the ember enters the gold ring. Release Slide. The dotted line shows where the coal will go. **Shoot** now for one Gold, or tap **Cut** again to bounce it off the upper rail. When both skulls turn gold, **Shoot** to break them both.

- **168 m on Normal or 240 m on Hard** · Tap Cut twice after the catch. The coal banks off both rails and hits three skulls.
- **4,355 m on Normal or 4,312 m on Hard** · Watch the fourth skull move across your line. Shoot for three or wait for all four. If it slips away, it comes back.
- **Cinder Keeper** · Hold Down and Cut as the Keeper winds up. The first shot needs one bounce, the second needs two. Each skull takes one HP on impact. If you miss them all, watch for the throw again.

On a keyboard use **Down**, **A** and **F**. A standing Cut still lights the fuse. Slide and Shoot to freeze the ember. Suspended runs keep their original controls.

### Playtest

[Try Bank Shot in a separate save](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=bank-shot&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-bank&route=wildfire&seed=33). Ask **What made you fire when you did?**

Run `node tests/bank-shot.cjs` for ricochets, partial shots, route spacing and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --bank-shot --timing` for touch and keyboard controls, rotation, reloads, Rewind, both clears and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.104.0 · Light Rail

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.104.0) · Home → Campaign → **Start Crystals** after clearing Caves.

At **52 m**, hold **Slide** and tap **Cut** when the lantern lights up. Keep sliding down the mint slope to build speed. **Release Slide at the white ring** and coast up the gold slope. If the meter under your boots stays past the notch, you’ll smash the pane for one Gold. Holding Slide uphill slows you down.

- At **208 m** on Normal or **282 m** on Hard, press Slide again at the crest. The second dip is shorter. Each pane is worth one Gold, even if you missed the last one.
- At **4,114 m** on Normal or **4,075 m** on Hard, ride three dips in a row. A clean break gives you a head start on the next slope.
- At the **Prism Sentinel**, slide and Cut while the first beam lines up. Each broken pane takes one HP. If you miss every pane, watch for the beam again. Jump low beams and slide under high ones.

On a keyboard use **Down** and **A**. Shoot while standing to hook the lantern or from a slide to sweep the beam. Suspended runs keep their original controls.

### Playtest

[Try Light Rail in a separate save](https://newstandard710.github.io/grim-run/?playtest=crystals&session=light-rail&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-rail&route=sweep&seed=33). Ask **How did you decide when to let go of Slide?**

Run `node tests/light-rail.cjs` for slope timing, missed panes, shot priority and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --light-rail --timing` for both difficulties, touch, keyboard, rotation, saves, Rewind, replay and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.103.0 · Snowball

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.103.0) · Home → Campaign → **Start Tundra** after clearing Foothills.

At **45 m**, stand and tap **Cut** when the lone wisp appears. The gold dots in your snowball show its size. **Shoot** to take two Gold now, or **Cut** once to shave off a layer. When the ball fits, the red cross becomes a mint check. Let it roll under the ice to pick up fresh snow and hit the wisp for three Gold.

- At **1,330 m**, let the ball pass under the first arch untouched. Cut once at the second to earn four Gold.
- At **2,875 m**, the ball starts with three layers. Shoot for three Gold or trim twice to fit through a one-layer gap and earn four.
- At the **Frost Crown**, stand and Cut as the wave flies. Shoot for immediate damage or fit through the ice for up to four damage. If the ball shatters, the Crown winds up again. Shoot the wisp or dodge the wave.

On a keyboard use **A** to cut and **F** to shoot. The original wisp shots, twin encounters, dodges and Frostwheel throws are still available. Suspended runs keep their original controls.

### Playtest

[Try Snowball in a separate save](https://newstandard710.github.io/grim-run/?playtest=tundra&session=snowball&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-snowball&route=quiver&seed=33). Ask **How did you decide whether to shoot or keep rolling?**

Run `node tests/snowball.cjs` for arch limits, early shots, misses and lethal hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --snowball --timing` for both difficulties, touch, keyboard, rotation, saves, Rewind, replay and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.102.0 · Silk Switch

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.102.0) · Home → Campaign → **Start Caves** after clearing Tundra.

At **65 m**, hold **Slide** and tap **Cut** when the loop under the spider turns gold. Let go of Slide. You and the spider now travel on two strands. **Tap Jump to trade places.** Take the gold diamonds yourself and steer the spider into the mint flies. Each catch earns one Gold.

- At **157 m** on Normal or **267 m** on Hard, two targets travel on the same strand. Swap once for the diamond and again to give the spider the fly.
- At **398 m** on Normal or **390 m** on Hard, stay high over the rock. Swap back down after the spider takes the fly. Missing a catch leaves the rest in play.
- At the **Broodmother**, wait for the low loop on her landing mark. Hold **Down** and tap **Cut**, then flick **Up** to swap. Each catch takes one HP. Get all four to stop the dive. Otherwise, dodge or shoot the knot when the warning returns.

On a keyboard use Down, A and Up. A standing Cut still wakes the bats. Slide and Shoot still rolls the spider into a rock. Suspended runs keep their original rules.

### Playtest

[Try a separate Caves save](https://newstandard710.github.io/grim-run/?playtest=caves&session=silk-switch&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-switch&route=fang&seed=33). Ask **How did you decide when to stay on the same strand?**

Run `node tests/silk-switch.cjs` for the three crossings, four boss patterns, late inputs and misses. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --silk-switch --timing` for touch, keyboard, rotation, reloads, Rewind, both clears and earned rematches. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.101.0 · Cairn Break

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.101.0) · Home → Campaign → **Start Foothills** after clearing Forest.

At **112 m**, watch the cracked block under the flying stone. When the arrows close in, **hold Slide and tap Cut**. Release Slide. Two blocks drop in front of you. Start at the bottom and **Cut** the gold crack, then **tap Slide** to kick the mint arrows. On a keyboard use Down and A.

- **On the climb** clear three blocks at **615 m** and four at **2,860 m**. Each is worth one Gold. Read the next symbol while the stack drops. The bar under the stack shows how much time remains.
- **At the Stone Guardian** jump the ridge, then split the flying stone with a sliding Cut. Each block strikes the fist for one damage. Clear all four to stop a follow-up blow. The order changes with each throw.
- **After a mistake** the remaining blocks crumble. You keep the hits you landed. Watch for a second blow on Hard. Sliding underneath, hooking a stone while standing and jumping onto its rim still work.

### Playtest

[Try a separate Foothills save](https://newstandard710.github.io/grim-run/?playtest=foothills&session=cairn-break&seed=33) or [compare the previous climb](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-cairn&route=summit&seed=33). Suspended runs keep their original rules. Ask **What helped you decide which button to press next?**

Run `node tests/cairn-break.cjs` for the four casts, partial stacks, missed inputs and finishing hits. Use `node tests/browser-forest-campaign.js --cairn-break --timing` for both difficulties, touch and keyboard play, rotation, reloads, Rewind, clear rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.100.0 · Key Shuffle

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.100.0) · Home → Campaign → **Start The Last Gate** after clearing Lava.

At **155 m**, stand and **Cut** the gold key. Watch the middle mask hide it. Two masks trade places. When their rims turn mint, cut the mask carrying the key. **Jump and Cut** for the top, **stand and Cut** for the middle or **slide and Cut** for the bottom. On a keyboard, use Space, A and Down.

- **On the road** the key opens the gate for one Gold. Follow two swaps at **2,150 m** for two Gold and three at **4,510 m** for three Gold.
- **At the Gatekeeper** shoot the lock, dodge the blade and cut the passing lantern. Cut the next key as the arena doors close. Track three swaps to send it into the shield. The last seal takes four swaps.
- **If you guess wrong** the real key appears and the full attack warning returns. You can still dodge or counter. Skip the key to play the original encounter. Reduced motion keeps the key visible and moves it in steps.

### Playtest

[Try Key Shuffle in a separate save](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=key-shuffle&seed=33) or [compare the previous gates](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-keys&route=tripwire&seed=33). Suspended attempts keep their original rules. Ask **How did you choose which mask to cut?**

Run `node tests/key-shuffle.cjs` for all 30 swap sequences, misses and payouts. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --key-shuffle --timing` for both difficulties, touch, keyboard, rotation, resume, Rewind, the ending and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.99.0 · Forge Wheel

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.99.0) · Home → Campaign → **Start Lava** after clearing Ashlands.

At **58 m**, hold **Slide** at the stripes. Tap **Cut** once you’re riding the slab. Keep holding Slide to turn the guard. **Release Slide when the tip enters the gold notch** to lock it in the stone’s path. Watch the first socket fill, then hold and release Slide again for the low stone.

- **164 m on Normal or 174 m on Hard** brings three stones, high, low, then high. A miss costs one catch. You can still collect the next stone and coast to safety.
- **The last striped slab** starts in the middle of the arc. Catch the high stone next and finish low. Each stone still on board at the far bank earns one Gold.
- **Basalt Colossus** · Catch high, middle, then low to drive three stones into the fist for three damage. The next volley comes in reverse. You can still jump onto the hand or slide under it after a hit.

On a keyboard, hold **Down**, press **A** on the slab and release **Down** on gold. For a faster crossing, skip Cut and release Slide on the original gold strip for one Gold or one damage. Fresh runs and earned rematches include Forge Wheel. Suspended attempts keep their original rules.

### Playtest

[Try Forge Wheel in a separate save](https://newstandard710.github.io/grim-run/?playtest=lava&session=forge-wheel&seed=33) or [compare the old slabs](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-wheel&route=anvil&seed=33). Ask **What made you choose how to cross the second split?**

Run `node tests/forge-wheel.cjs` for placement, partial catches, impact and the quick ram. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --forge-wheel --timing` for touch, keyboard, rotation, resume, Rewind, both clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.98.0 · Wildfire

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.98.0) · Home → Campaign → **Start Ashlands** after clearing Crystals.

At **52 m**, let the ember come close. Stand and **Cut** when the fuse turns gold. Two firepots spring up. **Shoot** when the gold line joins them. The bolt lights the ringed pot and fire jumps along every connected fuse. Each blast earns one Gold.

- **168 m on Normal or 240 m on Hard** brings three pots. Shoot early to take a short chain, or wait until all three connect. The ring around the first pot shows how long you have.
- **4,355 m on Normal or 4,312 m on Hard** brings four. Watch for a break in the line. Fire stops at the first gap. If the ring runs out, the ember stays quenched and the pots go dark.
- **Cinder Keeper** · Follow the thrown coal to the glowing grate. Stand a blade’s length away. A standing Cut still deals two damage. **Slide and Cut** the seated coal to launch four pots instead. Each blast takes one HP. Watch the ringed end on the next throw, when the far pots link first.

On a keyboard use **A** to cut, **Down + A** for the low cut and **F** to shoot. You can still shoot an approaching ember, freeze it with Slide and Shoot, or jump the eruption. Fresh runs and earned rematches include Wildfire. Suspended attempts keep their previous rules.

### Playtest

[Try Wildfire in a separate save](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=wildfire&seed=33) or [compare the previous embers](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-wildfire&route=pin&seed=33). Ask **What did you watch when deciding when to shoot?**

Run `node tests/wildfire.cjs` for route spacing, fire propagation, damage, rotation and alternative attacks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --wildfire --timing` for both difficulties, touch, keyboard, saves, Rewind, clear rewards and replay. Set `GRIM_RENDERER=webgl` to check WebGL.

---

# Grim Run — v0.97.0 · Prism Sweep

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.97.0) · Home → Campaign → **Start Crystals** after clearing Caves.

At **52 m**, hold **Slide** and tap **Shoot** while the lantern has brackets. Release Slide. One end of a ray sticks to the lantern. The other follows your hand. **Hold Jump** to sweep the ray through the high crystal for one Gold.

- At **208 m on Normal** or **282 m on Hard**, jump for the first crystal and slide for the second.
- At the **last lantern**, jump again for a third. Follow the arrows as each ring appears. You can miss one and still catch the next.
- Against the **Prism Sentinel**, slide and shoot during the first beam warning. Each crystal you split takes one HP. The next volley reverses the pattern. Miss them all and the original beam fires again after a warning.

On a keyboard use **Down + F**, then **Up** and **Down**. Stand and shoot to keep using Soul Hook. New Campaign attempts and earned rematches include Prism Sweep. Suspended attempts keep their previous rules.

### Playtest

[Try Prism Sweep in a separate save](https://newstandard710.github.io/grim-run/?playtest=crystals&session=prism-sweep&seed=33) or [compare the previous lanterns](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-sweep&route=rally&seed=33). Ask **What did you watch to decide when to jump or slide?**

Run `node tests/prism-sweep.cjs` for ray contact, missed crystals, shot identity and damage. Use Playwright and Chromium with `node tests/browser-forest-campaign.js --prism-sweep --timing` for both difficulties, touch, keyboard, interrupted shots, Rewind, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.96.0 · Fang Shot

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.96.0) · Home → Campaign → **Start Caves** after clearing Tundra.

At the Broodmother, **Shoot** the ceiling knot and **Cut** her belly once. A fang breaks loose. Take the second cut for one more damage, or run to the fang and press **Down** before she climbs away.

Move left or right to aim straight up. The brackets show where the queen will be when the fang arrives. You get **one shot**.

- **Shoot on gold** for two damage on the first pass.
- Let her turn around for a chance at **three damage**. She moves faster and the target narrows.
- A miss costs the second cut. Dodge or shoot the next dive to try again.

Use the arena stick and Shoot, or the arrow keys and **F**. Press **A** to cut. Fresh Normal and Hard fights and earned rematches include Fang Shot. Earlier attempts keep their original rules.

### Playtest

[Try Fang Shot in a separate save](https://newstandard710.github.io/grim-run/?playtest=caves&session=fang-shot&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-fang&route=rider&seed=33). Ask **What did you look at when deciding when to fire?**

Run `node tests/fang-shot.cjs` for timing, movement, rotation and damage checks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --fang-shot --timing` for both difficulties, touch and keyboard controls, interrupted shots, Rewind, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.95.0 · Ice Quiver

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.95.0) · Home → Campaign → **Start Tundra** after clearing Foothills.

The first twins appear at **108 m on Normal** and **126 m on Hard**. Shoot the low twin. When the ring on the survivor’s path turns gold, stay on your feet and tap **Cut**. The blade catches an ice shard that rides behind your shoulder.

- At **561 m on Normal** or **562 m on Hard**, shoot in the air to leave the low wave. Land before cutting the gold ring.
- After the gap at **1,100 m**, take a third shard or dodge and shoot the returning twin for Gold. You can carry three shards. A missed cut leaves the usual dodge available.
- At the **Frost Crown**, dodge the volley and **Shoot** the exposed heart. Each shard follows the bolt for one extra damage. A full quiver turns a two-damage shot into five. Line up a Piercing Bolt for up to seven.

Use **F** to shoot and **A** to cut on a keyboard. Suspended attempts keep their original rules. Standalone rematches start without trail shards.

### Playtest

[Try Ice Quiver in a separate save](https://newstandard710.github.io/grim-run/?playtest=tundra&session=ice-quiver&seed=33) or [compare the previous rules](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-quiver&route=saw&seed=33). Watch which twins players trade for ice on replay. Ask **What made you choose between ice and Gold?**

Run `node tests/ice-quiver.cjs` for blade contact, capacity, damage and interrupted volleys. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --ice-quiver --timing` for both difficulties, touch and keyboard controls, Rewind, reloads and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.94.0 · Owl Flight

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.94.0) · Home → Campaign → **Start Forest**

Look for the white owl tied to a post. Stand and **Cut** when the tether turns gold. Tap **Jump** for one wingbeat. Wait to glide back down. A ring turns gold when your current arc will take you through it. Each feather gives you **one Gold and a burst of speed**.

- **406 m** · Free the first owl. Tap Jump as the high ring approaches.
- **1,030 m** · Flap through the high ring, then wait for the low one.
- **1,884 m** · Climb, glide low and flap again before the ravine. In a race you can stay on foot to cut the blue bell instead.

Missing a ring leaves the next one in play. The owl sets you down on solid ground. Fresh Forest attempts and races include the owls on both difficulties. Suspended runs keep their original rules.

### Playtest

[Try Owl Flight](https://newstandard710.github.io/grim-run/?playtest=forest&session=owl-flight&seed=33) or [compare Bloom Trap](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-owl&route=bloom&seed=33). Watch which rings the player goes for on a second ride. Ask **How did you decide when to flap?**

Run `node tests/owl-flight.cjs` for flight paths, speed, misses and rewards. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --owl-flight --timing` for touch, keyboard, frame rates, Rewind, interrupted flights, clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.93.0 · Bloom Trap

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.93.0) · Home → Campaign → **Start Forest**

Turn a piece of the Forest Guardian’s armor against it. Cut the first golden vine and strike the exposed heart. The second plate that falls from the stag grows into a flower in the middle of the clearing.

1. As the stag gets up, move onto the ring around the center flower.
2. **Hold Down** on the stick or keyboard until the jaws open. Let go. You can move behind the flower while it waits.
3. The flower catches the next rolling thorn. A root travels under the stag and takes off **one plate**. On Hard, the hit also stops the second roll.

Moving away too soon cancels planting. If the thorn reaches you before it reaches the flower, it can still hurt you. You can jump it, cut a Reaping Wave or spend Slow Time as usual. Fresh Forest runs, races and earned rematches include Bloom Trap. Suspended attempts keep their original rules.

### Playtest

[Try Bloom Trap](https://newstandard710.github.io/grim-run/?playtest=forest&session=bloom-trap&seed=33) or [compare Wall Kick](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-bloom&route=wall&seed=33). Watch where the player moves after the heart strike. Ask **What caught your attention when the stag got back up?**

Run `node tests/bloom-trap.cjs` for planting, interceptions, rotation and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --bloom-trap --timing` for touch, keyboard, missed holds, Rewind, interrupted fights, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.92.0 · Wall Kick

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.92.0) · Home → Campaign → **Start Forest**

Jumped late at a rock? Keep **Jump** held as your boot hits the front. Release to kick up and over. On a keyboard, hold and release ↑.

- At **70 m**, try jumping just before the rock. Let go while the grip ring is still lit to save the heart and reach the opening Soul.
- On Normal at **368 m**, release on the double gold arrow for a higher leap. Tap **Cut** in the air to send the wind seed through the next branch.
- On Normal at **977 m** and **1,830 m**, release early to land low and line up the next knot. On Hard, the three rocks are at **70 m**, **1,375 m** and **2,318 m**. Try the high kick into Gale Cut on the last one.

If the ring runs out, your boot slips and the rock hits as usual. You can still jump early to clear the rock or tap Jump on the moss arrows for Moss Run. New Forest runs and races on both difficulties include Wall Kick. Suspended attempts keep their original rules.

### Playtest

[Try Wall Kick](https://newstandard710.github.io/grim-run/?playtest=forest&session=wall-kick&seed=33) or [compare Time Step](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-kick&route=step&seed=33). Watch the first late jump. Ask **What helped you decide when to let go?**

Run `node tests/wall-kick.cjs` for contact, grip timing, rotation and release checks. Run `node tests/browser-forest-campaign.js --wall-kick --timing` with Chromium and Playwright for touch, keyboard, misses, Rewind, interrupted jumps, Gale Cut, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.91.0 · Time Step

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.91.0) · Home → Campaign → **Start Forest**

Cut a gold knot and carry Slow Time into the clearing. Turn the Forest Guardian’s rolling thorn into a chance to strike.

1. Cut the first golden vine. When the stag paws at the ground, move right to make room, then let go of the stick.
2. Tap **Slow Time** as the thorn rolls toward you. When the arrows turn gold, tap the same button again. **Time Step** puts you on the other side of the thorn, within reach of the stag.
3. **Cut** before the ring around the heart runs out. One swing can take off two plates. On Hard, a hit also stops a second roll.

Use F, F and A on a keyboard. The thorn keeps rolling, so running back into it still hurts. An early second tap leaves the slowdown running. You can still jump the thorn or slide and cut a Reaping Wave. New runs, races and earned Forest rematches include Time Step. Suspended fights keep their original controls.

### Playtest

[Try Time Step](https://newstandard710.github.io/grim-run/?playtest=forest&session=time-step&seed=33) or [compare Time Cast](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-step&route=cast&seed=33). Watch where the player goes when the stag paws. Ask **What did you expect the second tap to do?**

Run `node tests/time-step.cjs` for contact, rotation, guard conditions and the Hard follow-up. Use `node tests/browser-forest-campaign.js --time-step --timing` with Chromium and Playwright for both difficulties, Rewind, interrupted fights, sound, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.90.0 · Time Cast

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.90.0) · Home → Campaign → **Start Forest**

Cut the gold knot at **111 m** to save Slow Time. At the first tree near **210 m**, look for an hourglass on the trunk. Tap **Slow Time**, then **Cut** while the mark is gold. A spinning blade flies off your scythe and fells the tree before you reach it.

**Cut again when the returning ring turns gold** to get the charge back. Watch how the return changes along the trail.

| Tree | How to catch the blade |
| --- | --- |
| Near 210 m | Stay upright and tap Cut. The log is still yours to kick. |
| 1,095 m | Hold Slide as the tree splits. Cut low and stay down for the moth. |
| 2,125 m | Hold Jump when the blade turns. Cut in the air and save Slow Time for the clearing. |

Use F for Slow Time and A for Cut on a keyboard. Miss the return and the tree stays down, but you spend the charge. You can still wait for a close swing and keep Slow Time. New Forest runs and races on both difficulties include Time Cast. Suspended attempts keep the rules they started with.

### Playtest

[Try Time Cast](https://newstandard710.github.io/grim-run/?playtest=forest&session=time-cast&seed=33) or [compare Burr Ram](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-cast&route=ram&seed=33). Watch what players do after the first tree falls. Ask **What made you decide when to swing?**

Run `node tests/time-cast.cjs` for range, timing, cancellation and reset checks. Run `node tests/browser-forest-campaign.js --time-cast --timing` with Chromium and Playwright for controls, Rewind, interrupted flights, missed returns, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.89.0 · Burr Ram

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.89.0) · Home → Campaign → **Start Forest**

Turn a shield from the trail into a hit on the Forest Guardian.

1. Slide under the knot at **294 m**, **1,302 m** or **2,400 m**. Cut the rolling seed when its shield turns gold. Keep the shield intact until the clearing.
2. Leave the vines alone. When the Guardian leaps, **hold the stick toward it**. On the first charge, push right or hold →. Each gold arrow adds one damage, up to three.
3. Let go on impact. The shield breaks and the Guardian lands on its knees. **Cut the heart**, then tap Cut as the marks meet for Heartwood Break.

Stopping before contact keeps the usual one-hit block. Sliding under the charge lets you keep the shield. Fresh Forest runs and races on Normal and Hard include Burr Ram. Suspended runs keep their original shield rules.

### Playtest

[Try Burr Ram](https://newstandard710.github.io/grim-run/?playtest=forest&session=burr-ram&seed=33) or [compare Dive Slide](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-ram&route=dive&seed=33). Watch what the player does with a shield in the clearing. Ask **What helped you decide when to run?**

Run `node tests/burr-ram.cjs` for charge contacts, damage, cancellations and resets. Run `node tests/browser-forest-campaign.js --burr-ram --timing` with Playwright and Chromium for the trail, Guardian, Rewind, interrupted attempts, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.88.0 · Dive Slide

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.88.0) · Home → Campaign → **Start Forest**

Jump near **127 m**. As you rise toward the low branch at **143 m**, look for the bent gold arrow. **Tap Slide** in the air. You dive feet first and skid under the branch. You can lift both thumbs as soon as you tap. Dive from higher up for a faster skid.

- At **581 m**, tap **Jump** as you slide under the wood to spring out the other side.
- At **1,576 m**, hold **Cut** as you land to send a Reaping Wave through the buds. Release after the high one.

On a keyboard, hold ↑ and tap ↓ on gold. A late dive can still clip the branch. You can always stay on the ground and slide normally. The clear screen counts completed Dive Slides. Fresh Forest runs and races on Normal and Hard have the new move. Suspended attempts keep their original controls.

### Playtest

[Try Dive Slide](https://newstandard710.github.io/grim-run/?playtest=forest&session=dive-slide&seed=33) or [compare Boulder Rush](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-dive&route=boulder&seed=33). Watch what players do when a jump leaves them high in front of a branch. Ask **When did you decide to slide?**

Run `node tests/dive-slide.cjs` for movement, cancellation and reset checks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --dive-slide --timing` for controls, timing, Rewind, reloads, clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.87.0 · Boulder Rush

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.87.0) · Home → Campaign → **Start Forest**

At the **70 m** rock, **hold Slide**. Tap **Cut** when the wedge at its base turns gold. Let go of Slide as the rock rolls free. When it bounces into a gold ring, **tap Cut again**. The Scythe drives it down the trail and pulls you into a sprint.

- **1,375 m** · Hit two bounces in a row. After the second, watch behind you for the mask.
- **2,318 m** · Drive the stone through the last low branch. Miss the bounce and you can still slide under the branch.

On a keyboard, hold ↓ and tap A, then release ↓ and tap A on gold. A tap or a held Jump still takes you over the rock. Each completed rush counts once on the clear screen. Fresh Forest runs and races on Normal and Hard include all three rocks. Suspended attempts keep their original rules.

### Playtest

[Try Boulder Rush](https://newstandard710.github.io/grim-run/?playtest=forest&session=boulder-rush&seed=33) or [compare Gold Braid](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-boulder&route=braid&seed=33). Watch the second approach. Ask **What made you choose how to get past the rock?**

Run `node tests/boulder-rush.cjs` for movement, impact and reset checks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --boulder-rush --timing` for the Campaign controls, misses, Rewind, reloads, clears and replays. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.86.0 · Gold Braid

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.86.0) · Home → Campaign → **Start Forest**

At **111 m**, stand and **hold Cut** as the gold knot drops. Watch the two mint threads hanging from the upper coins. **Release Cut when they cross in a gold X.** Both coins swing down. Stay on the ground to run through all three.

Try it again after the ravines at **853 m** and **1,657 m**. The window tightens each time. The threads follow the road, so Slow Time gives you longer to release. On a keyboard, hold and release **A**.

A quick cut still leaves one Gold on the ground. Tap Jump as the knot splits to vault through two Gold and gain speed. Missing the release keeps the usual pickup lanes. The clear screen counts complete braids. Fresh Forest runs and races on Normal and Hard include these three knots. Saved attempts keep their original rules.

### Playtest

[Try Gold Braid](https://newstandard710.github.io/grim-run/?playtest=forest&session=gold-braid&seed=33) or [compare Barkfall](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-braid&route=barkfall&seed=33). Watch what players do at the next knot after they land a braid. Ask **When did you decide to stay on the ground or jump?**

Run `node tests/gold-braid.cjs` for the timing and pickup checks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --gold-braid --timing` for the Campaign controls, releases, Rewind, interrupted runs, clears and replays. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.85.0 · Barkfall

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.85.0) · Home → Campaign → **Start Forest**

Watch the amber plates along the Forest Guardian’s back. Each one shows **one point of health**. The stag starts with seven on Normal and nine on Hard.

Cut the first golden vine. When the antlers catch, one plate snaps free. Strike the exposed heart, wait for the red marks to meet and tap **Cut** again. A timed Heartwood Break knocks off two plates together. Each lands and blooms on the forest floor. The last landing rings out as the Guardian falls.

Traps, moths and returned thorns shed plates too. Reduced motion skips the flight. Fresh Forest runs, races and earned rematches use Barkfall. Suspended attempts keep their original effects. Damage, controls, timing and rewards stay the same.

### Playtest

[Try Barkfall](https://newstandard710.github.io/grim-run/?playtest=forest&session=barkfall&seed=33) or [compare Root Bridge](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-barkfall&route=bridge&seed=33). After the fight, ask **How could you tell how much damage a hit did?**

Run `node tests/barkfall.cjs` for the pose, damage and timing checks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --barkfall` for both difficulties, interrupted hits, sound, mute, clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.84.0 · Root Bridge

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.84.0) · Home → Campaign → **Start Forest**

Look for the flower before the **1,170 m** ravine. **Tap Cut when its ring turns gold.** Watch the roots braid across the gap. When the tips catch the far bank, run straight across or jump from the bridge.

At **1,630 m**, hold Slide and cut the low flower. At **1,960 m**, stand up and cut closer to the edge. If you miss, hold Jump at the chasm warning. You can still jump and cut the wind seed to break the next branch at the first and last crossings.

The clear screen counts bridges grown. Fresh Forest runs and races on both difficulties include these crossings. Saved attempts keep their original route.

### Playtest

[Try Root Bridge](https://newstandard710.github.io/grim-run/?playtest=forest&session=root-bridge&seed=33) or [compare Timberfall](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-bridge&route=timberfall&seed=33). Watch the first crossing and the approach to the low flower. Ask **What made you decide whether to jump?**

Run `node tests/root-bridge.cjs` for growth, terrain and restores. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --root-bridge --timing` for the Campaign controls, warnings, slowed cuts, Rewind, reloads and clears. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.83.0 · Timberfall

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.83.0) · Home → Campaign → **Start Forest**

Cut the first tree near **210 m**. Watch the wood split at your blade. The stump stays rooted as the top tips forward, sheds leaves and hits the slope. Pine and oak land with a thud. A tangle of dry stalks makes a softer rustle.

Try a standing Cut, then **hold Slide and tap Cut** at the oak at **635 m**. The low swing leaves a shorter stump. You can run straight through the falling wood, kick the rolling log and follow the moth. Slow Time stretches the fall. Reduced motion keeps the cut face and fades the top in place.

Fresh Forest attempts and races on both difficulties include Timberfall. Saved runs keep the effects they started with. Timing, damage and rewards are unchanged.

### Playtest

[Try Timberfall](https://newstandard710.github.io/grim-run/?playtest=forest&session=timberfall&seed=30) or [compare Burr Bounce](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-timberfall&route=bounce&seed=30). Both start with a pine at 209 m. Watch for a second tap or jump after contact. Ask **When did you know it was safe to run through?**

Run `node tests/timberfall.cjs` to check the split, fall and landing. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --timberfall` for both difficulties, touch, keyboard, audio and mid-fall reloads. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.82.0 · Burr Bounce

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.82.0) · Home → Campaign → **Start Forest**

Slide under the knot at **294 m**. Let go of Slide and hold Jump as the seed rolls toward you. When the arrows turn gold, **tap Slide in the air**. Your boots drive the seed into the ground and you bounce off with one Gold. On a keyboard, use ↓, then ↑, then tap ↓.

| Forest knot | What to watch for |
| --- | --- |
| 294 m | Try one stomp, or stay on the ground and cut the seed for a shield. |
| 1,302 m | The seed skips ahead. Tap Slide again on gold for a second hit. |
| 1,657 m | The last skip is shorter. Catch all three beats for three Gold. |

You can jump straight over the seed. Once you land a stomp, you can let the next skip go and keep the Gold you earned. The clear screen shows your total and longest chain. Fresh Normal and Hard runs and races include Burr Bounce. Saved attempts keep their original rules.

### Playtest

[Try Burr Bounce](https://newstandard710.github.io/grim-run/?playtest=forest&session=burr-bounce&seed=33) or [compare Thorn Pendulum](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-bounce&route=pendulum&seed=33). Watch what players do after sliding under the knot. Ask **What did you expect the seed to do after the first bounce?**

Run `node tests/burr-bounce.cjs` for input windows, interrupted chains and slowed travel. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --burr-bounce --timing` for touch and keyboard controls, Rewind, audio, reloads, both clears and replay. Set `GRIM_RENDERER=webgl` to use WebGL.

---

# Grim Run — v0.81.0 · Thorn Pendulum

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.81.0) · Home → Campaign → **Start Forest**

Leave the golden vines alone. Stand your ground and **tap Cut** when the diamond appears on the charging Guardian’s thorn. The cut fills your hourglass and leaves the thorn swinging over the exposed heart.

| When the ring turns gold | What to do |
| --- | --- |
| First crossing, one arrow | Tap **Slow Time** to drop the thorn for one damage. |
| Return crossing, two arrows | Tap **Slow Time** for two damage. |
| Keep the charge | Cut the heart directly. The thorn falls away. |

Both heart strikes are still yours after the drop. Cut once, then time the next Cut to the red pulse. On Normal, the return swing and both cuts can finish the Guardian on its first charge. On a keyboard, use A for Cut and F for Slow Time.

A mistimed tap still slows the fight. If you spent Slow Time to make the counter, wait for the hourglass to light again. Fresh Forest runs, races and earned rematches on either difficulty include Thorn Pendulum. Saved attempts keep their original rules.

### Playtest

[Try Thorn Pendulum](https://newstandard710.github.io/grim-run/?playtest=forest&session=pendulum&seed=33) or [compare Vine Lash](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-pendulum&route=lash&seed=33). Watch what players do with the hourglass after the counter. Ask **What made you spend it or hold on to it?**

Run `node tests/thorn-pendulum.cjs` for timing, damage limits and interactions with the Scythe and moths. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --thorn-pendulum --timing` for touch and keyboard controls, sound, Rewind, reloads, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.80.0 · Vine Lash

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.80.0) · Home → Campaign → **Start Forest**

At **257 m**, hold Jump and tap Cut to hook the green loop. Watch the striped hornet ahead. **Tap Cut again when its ring turns gold.** The loose vine pulls you into the hornet for an extra Gold and an earlier landing. On a keyboard, use ↑ and A.

| First loop | When to lash | Payoff |
| --- | --- | --- |
| 257 m | As you swing up over the grass | Get back on your feet for the 294 m knot. |
| 789 m | After catching both loops | Catch the rising hornet across the ravine. |
| 2,251 m | After catching all three loops | Send the hornet through the branch at 2,354 m. |

Every hit adds one Gold. If you miss the hornet or let it fly by, the swing still carries you through. Slide under the last branch if it stays up. Fresh Normal and Hard Forest runs and races include Vine Lash. Existing saves keep their original rules.

### Playtest

[Try Vine Lash](https://newstandard710.github.io/grim-run/?playtest=forest&session=vine-lash&seed=33) or [compare Moth Lure](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-lash&route=lure&seed=33). Watch what the player does after the last loop. Ask **What did you expect to happen as you let go?**

Run `node tests/vine-lash.cjs` for catches, missed swings, screen rotation and branch impacts. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --vine-lash --timing` for touch, keyboard, audio, saved attempts, Rewind, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.79.0 · Moth Lure

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.79.0) · Home → Campaign → **Start Forest**

Cut the tree at **635 m** and hold **Jump** to catch the violet moth. In the clearing, leave the vines alone. When the Guardian paws the ground, **jump and tap Cut in the air**. A moth marks the spot under your boots. The Guardian dives at that spot.

**Move out of the ring** before the countdown ends. Once the arrows turn into a check mark, stay clear. The crash deals two damage and leaves time for two heart strikes. Try moving just past the rim so you can strike from there. On a keyboard, use ↑, A and either horizontal arrow.

Stay inside and the dive hits you instead. A Burr Guard can absorb the hit. Either way, the moth is spent. Save a moth for a heart strike and it still echoes the blade for one damage. Fresh Forest runs and races on both difficulties include Moth Lure. Suspended attempts keep their original rules.

### Playtest

[Try Moth Lure](https://newstandard710.github.io/grim-run/?playtest=forest&session=moth-lure&seed=33) or [compare Shard Chase](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-lure&route=shards&seed=33). Watch where the player stops after calling the moth. Ask **How did you decide where to stand?**

Run `node tests/moth-lure.cjs` to check landings, rotation, misses, finishing hits and echoes. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --moth-lure --timing` for touch and keyboard controls, Slow Time, shields, saves, rewards and replay. Set `GRIM_RENDERER=webgl` to run in WebGL.

---

# Grim Run — v0.78.0 · Shard Chase

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.78.0) · Home → Campaign → **Start Forest**

Slide under the knot at **294 m**. Tap **Cut** when the rolling seed’s shield turns gold. Let the shield take the hit at the **368 m rock** on Normal or the **394 m branch** on Hard.

When the shield splits, **hold Jump** to catch the upper half. Then **hold Slide** as you land to scoop up the lower half. A gold seam shows that your shield can block one more hit. Try it against the branch at **445 m**.

At **1,302 m**, take another shell. The rock at **1,375 m** sends the low half first. Slide for it, then jump for the high half. Carry the rebuilt shield to the Guardian to block a charge.

Each fresh shell can be rebuilt once. Miss either half and the original block still counts. The pieces only fly out where there’s room for both moves. Falls ignore the shield. Fresh Forest runs and races on both difficulties include Shard Chase. Saved attempts keep their original rules.

### Playtest

[Try Shard Chase](https://newstandard710.github.io/grim-run/?playtest=forest&session=shard-chase&seed=33) or [compare Trunk Split](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-shards&route=split&seed=33). Watch which half the player follows after the second shield breaks. Ask **What helped you decide when to move?**

Run `node tests/shard-chase.cjs` for both orders, misses and interruption checks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --shard-chase --timing` for touch, keyboard, saves, Rewind, the Guardian, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.77.0 · Trunk Split

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.77.0) · Home → Campaign → **Start Forest**

If you swing late at a tree and the blade sticks, **tap Slide** before the gold ring runs out. The Reaper drives the scythe down through the wood and slides out with the heart intact. On a keyboard, press A and then ↓ when the arrows appear.

The first tree gives you 650 ms to pull free. Let go of Slide, then tap it again to kick the log. At **635 m**, the window tightens to 480 ms. Split the trunk, then jump to catch the moth. A clean swing still cuts straight through. Miss the pull and the tree hits as usual.

Trunk Split works on standing cuts in fresh Normal and Hard Forest runs, including races. Suspended runs keep their original rules.

### Playtest

[Try Trunk Split](https://newstandard710.github.io/grim-run/?playtest=forest&session=trunk-split&seed=33) or [compare Branch Spring](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-split&route=spring&seed=33). On this seed, try Cut at 209 m. Watch whether the player reacts to the grip and tries to kick the log afterward.

Run `node tests/trunk-split.cjs` for catches, missed pulls and interruptions. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --trunk-split --timing` for both difficulties, controls, saves, Rewind, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.76.0 · Branch Spring

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.76.0) · Home → Campaign → **Start Forest**

Slide under the first low branch at **143 m**. When the bent arrow appears, **tap Jump**. The Reaper stays low until the back foot clears the wood, then springs forward in a tuck. Press earlier in the slide for a longer burst. Once you land, tap Cut when the owl mask turns gold behind you.

Tap Slide on gold to earn Close Shave and keep its Slow Time charge through the leap. At 445 m, try the same spring and slide again for the low mask. Sliding through without Jump still works. Fresh Normal and Hard runs and stag races include Branch Spring. A suspended run keeps the jump rules it started with.

### Playtest

[Try Branch Spring](https://newstandard710.github.io/grim-run/?playtest=forest&session=branch-spring&seed=33) or [compare Snare Slam](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-spring&route=slam&seed=33). Watch when the player first presses Jump during a slide and whether they try to land in time for the owl.

Run `node tests/branch-spring.cjs` to check the launch window, travel and interruptions. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --branch-spring --timing` for touch and keyboard inputs, saves, Rewind, Slow Time, both masks, clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.75.0 · Snare Slam

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.75.0) · Home → Campaign → **Start Forest**

In the clearing, **cut the first golden vine** and stay just to its left. Watch the Guardian’s antlers. When they catch, **hold Up** on the stick to lift the stag with the loose vine. **Flick Down** when the arrow turns gold. Your boots hit the ground and pull the Guardian down for one extra damage. On a keyboard, use A, ↑ and ↓.

You can still cut the exposed heart twice. Miss the slam or stay on the ground and the normal opening remains. At the other post, stand on the side the stag is running toward. Only a Scythe cut leaves a loose end.

Fresh Normal and Hard runs, stag races and earned Forest rematches include Snare Slam. Suspended attempts keep their original rules.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=snare-slam&seed=33) or [compare Sail Flare on the same seed](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-slam&route=flare&seed=33). Watch what the player does when the antlers catch and whether they try the move again at the second post.

Run `node tests/snare-slam.cjs` for both posts, interruptions, misses and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --snare-slam --timing` for joystick timing, saves, sound, both clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.74.0 · Sail Flare

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.74.0) · Home → Campaign → **Start Forest**

Hold Jump over the first rock at **70 m**. Hold Cut in the leaves, then release early. When the landing arrow falls short of the gold patch, **tap Cut again before your boots touch down**. The sail snaps open and carries you up and onto the patch for one Gold. On a keyboard, use ↑ and A.

At **683 m**, jump into the leaves to try it again. The rolling log leaves the flight prompts visible. Stay on the ground to kick the log instead.

At **1,523 m**, line up the first patch and release Cut. Let the Reaper land for one Gold, or tap Cut on the way down to fly past it and take two Gold on the far patch. You get one flare per flight. Only the patch you land on pays.

Fresh Normal and Hard runs, including stag races, have Sail Flare. Suspended runs keep their original flight rules.

### Playtest

[Use a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=sail-flare&seed=33) or [compare Moss Run on the same seed](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-flare&route=moss&seed=33). Watch what happens after an early release and which patch the player aims for on the last draft.

Run `node tests/sail-flare.cjs` for the flight paths. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --sail-flare` for the three landings, touch and keyboard input, saves, rewards and replay. Use `--leaf-sail --timing` for the original landings and `--timber-kick --timing` for the ground route.

---

# Grim Run — v0.73.0 · Moss Run

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.73.0) · Home → Campaign → **Start Forest**

Watch the moss on the first rock at **70 m**. When the arrows turn gold, **tap Jump**. The Reaper lands on the moss and sprints across the top. Let the Reaper run off the far edge to pick up the opening Soul, or jump again from the rock.

Hold Jump for the high route. You can still catch the leaves with Cut. Running straight into the rock costs a heart.

Try the low route again at 1,375 m and 2,318 m on either difficulty. Normal has three more rocks at 368 m, 977 m and 1,830 m. Hard keeps its gaps there. Fresh Forest runs and races include Moss Run. Suspended attempts keep their original jumps.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=moss-run&seed=33) or [compare Brake Cut on the same seed](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-moss&route=brake&seed=33). Watch how long players press Jump and which route they try on the next rock.

Run `node tests/moss-run.cjs` for flight paths, exclusions and rotation. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --moss-run --timing` for both routes, touch controls, interrupted jumps, the Guardian, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.72.0 · Brake Cut

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.72.0) · Home → Campaign → **Start Forest**

At the Forest Guardian, **keep the stick pointed toward the golden vine and tap Cut** when the gold mark appears at your feet. The Reaper plants a boot, swings and keeps moving. You can cut the vine without lifting your thumb to stop.

When the heartwood opens, run toward it and do the same for the first hit. Even if you're right against the heart, the Reaper steps back just far enough to swing. You can still time the second cut to the pulse or slide across for a Crosscut.

On a keyboard, hold ← or → and press A. Letting go finishes the step. Reverse, jump or slide to break out of it. Damage still comes from blade contact. Fresh Forest runs, races and Guardian rematches include Brake Cut on Normal and Hard. Existing attempts keep their original movement.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=brake-cut&seed=33) or [compare Timber Kick on the same seed](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-brake&route=timber&seed=33). Watch how often the player runs past the heart, stops to aim or keeps moving through a hit.

Run `node tests/brake-cut.cjs` for movement, contact, cancellations and rotation. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --brake-cut --timing` for both touch layouts, blade timing, interrupted swings, clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.71.0 · Timber Kick

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.71.0) · Home → Campaign → **Start Forest**

Cut the first tree cleanly, just past 200 m. A log rolls toward your boots. **Tap Slide when the ring turns gold** to kick it through the beetle for one Gold. Release Slide and you can still reach the vine.

Cut the tree at **635 m** and follow the moth. When the log rolls back within reach, you have one kick and two targets.

| When to tap Slide | Target | Reward |
| --- | --- | --- |
| While the log rolls along the ground | Mint beetle | 1 Gold |
| After it bounces and the dotted line arcs up | Winged beetle | 2 Gold |

On a keyboard, press A to cut and tap ↓ to kick. Missing a kick costs no hearts. The clear screen shows up to three Gold from Timber Kick. Fresh solo runs and races on Normal and Hard include the move. Suspended attempts keep their original rules.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=timber-kick&seed=33) or [try the same seed with Backcut](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-timber&route=backcut&seed=33). Watch which target the player tries on the second log. Ask **What made you decide when to slide?**

Run `node tests/timber-kick.cjs` for launch boundaries, misses, rotation and single rewards. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --timber-kick --timing` for touch controls, timing, saves, the vine and moth, both clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.70.0 · Backcut

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.70.0) · Home → Campaign → **Start Forest**

Clear the first low branch and look over your shoulder. A wraith in an owl mask flies up behind you. **Tap Cut when its ring turns gold**. The Reaper turns for one swing and keeps running. You get one Gold if the blade connects. A miss costs no hearts.

| First sighting | How to catch it |
| --- | --- |
| 154 m | Stay on your feet. Tap Cut when the ring turns gold at 165 m. If a crow took your heart at the branch, you have time to chase it instead. |
| 456 m | Hold Slide as the wraith skims the ground. Tap Cut on gold. |
| 1,395 m | Cut behind you. The mask flies over your hood. Tap Cut again when the ring turns gold in front of you for a second Gold. |

On a keyboard, use A to cut and ↓ to slide. The clear screen counts up to four Gold. Backcut is available in fresh Normal and Hard Forest runs and races. Suspended attempts keep their original rules.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=backcut&seed=33) or [try Burr Guard on the same seed](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-backcut&route=guard&seed=33). Watch where the player looks after the first branch. Ask **How did you decide when to swing?**

Run `node tests/backcut.cjs` for timing boundaries, direction and single rewards. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --backcut --timing` for touch input, blade contact, reloads, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.69.0 · Burr Guard

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.69.0) · Home → Campaign → **Start Forest**

At **294 m**, look for a little shield above a rolling seed. **Slide under the gold knot**. Once the knot passes, **tap Cut when the shield turns gold**. The Scythe peels the shell off the seed and the Reaper wears it until the next hit.

The shell blocks one collision, including a charge or thorn from the Forest Guardian. You can carry one at a time. Falls still cost a heart. If the shell breaks, look for another at **1,302 m** or **2,400 m**. You can also jump over the seed or cut the knot itself for Gold and Slow Time.

Fresh Forest runs and races on Normal and Hard have the marked seeds. Suspended attempts keep their original rules. On a keyboard, hold Down under the knot, then press A on gold.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=burr-guard&seed=33) or [try the same seed in Briar Bow](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-guard&route=bow&seed=33). Watch which target the player chooses the second time. Ask **What did you expect the shield to stop?**

Run `node tests/burr-guard.cjs` for blocking, missed cuts and the carry limit. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --burr-guard --timing` for touch input, saves, the Guardian, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.68.0 · Briar Bow

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.68.0) · Home → Campaign → **Start Forest**

In the clearing, cut the first golden vine while the Forest Guardian paws the ground. **Move left** along the mint arrows. When the string turns gold, **tap Cut** to shoot a thorn. The vine pulls you back toward the post as the thorn flies. The shot takes one heart from the Guardian, and the loop above it still catches the antlers.

When the Guardian starts on the left, draw to the **right**. You can stop at the mark or keep moving as you fire. A ring on the chest shows how long you have. If you let the shot go by, the snare works as usual. You can still cut the exposed heartwood and follow up with Heartwood Break or Crosscut.

On a keyboard, use A to cut, the indicated arrow key to draw, then A to fire. Fresh Forest runs, races and earned Guardian rematches include Briar Bow on Normal and Hard. Suspended attempts keep their original rules.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=briar-bow&seed=33) or [try the Close Shave fight](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-bow&route=shave&seed=33). Watch what the player does between cutting the vine and the first charge. Ask **What did you expect the vine to do?**

Run `node tests/briar-bow.cjs` for both directions, both posts, rotation, missed shots and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --briar-bow` for touch controls, audio, interrupted shots, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.67.0 · Close Shave

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.67.0) · Home → Campaign → **Start Forest**

Look for two down arrows at the first low branch, **143 m** into Forest. Hold Slide early for a safe crossing, or wait for the ring to turn gold and **tap Slide**. Lift your thumb right away. The Reaper stays low until the branch clears, and a clean exit fills an empty Slow Time charge.

Try it again when the Forest Guardian charges without a vine trap. **Flick the stick down** as the ring turns gold above your hood. You can still tap Cut when the Guardian lands to chase it for two damage.

The last 180 ms before contact open the tap window. Release within 150 ms. A longer press is a regular slide, so keep holding until you’re clear. You can save one charge at a time. New Forest runs, races and earned Guardian rematches include Close Shave on Normal and Hard. Suspended attempts keep their original rules.

### Playtest

[Try a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=close-shave&seed=33) or [compare the Heart Reap opening](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-shave&route=reap&seed=33). Watch the player’s thumb as the ring fills. Ask **How did you decide when to let go?**

Run `node tests/close-shave.cjs` for release timing, misses and the charge limit. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --close-shave --timing` for touch controls, saves, both charge directions, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.66.0 · Heart Reap

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.66.0) · Home → Campaign → **Start Forest**

Take a hit at the first rock, overhang or bramble and a crow flies off with the lost heart. **Hold Jump**, then **tap Cut** when the ring turns gold. Land the blade before the ring empties and the heart flies back to you.

You can win back **one heart per run**. If the crow escapes, the next nonlethal hit in those first three obstacles gives you another chance. You still have to clear the rock and cut the bramble cleanly to earn their Souls. A last-heart hit still ends the attempt or brings up your usual revival.

Fresh Forest runs and races on Normal and Hard include Heart Reap. An interrupted run keeps the rules it started with.

### Playtest

[Use a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=heart-reap&seed=33) or [compare the same opening in Hare Step](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-reap&route=hare&seed=33). After a hit, watch whether the player follows the crow. Ask **What did you try when you saw the heart?**

Run `node tests/heart-reap.cjs` for contact and recovery limits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --heart-reap --timing` for touch timing, interrupted flights, rewards, the Guardian and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.65.0 · Hare Step

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.65.0) · Home → Campaign → **Start Forest**

Follow the little white hare. **Tap Jump**, then **tap again as your boots land** on the paw prints. A ring brightens under your feet and the hare turns mint on the first burst. Keep the rhythm to turn it gold. Short taps fit more steps into a clearing. Hold Jump for height, or run straight through.

Each clean landing adds speed for a third of a second. At normal speed the first burst carries you up to 4 extra metres, the next 7, then 10 each. A missed beat ends the chain. A quick tap up to 120 ms before or after landing counts. If you have wings, wait until your boots touch down to save the air move.

| Paw prints | What to try |
| --- | --- |
| Start to 30 m | Link two hops, then get ready for the rock. |
| 1,222–1,258 m | Come out of the slide and gain ground on the stag. |
| 1,676–1,720 m | Try three quick steps before the last moth. |
| 2,133–2,170 m | Beat the last flag. Only the part of a burst before the line counts. |

The clear screen shows your best chain. Fresh Normal and Hard Forest runs, stag races and shadow races include Hare Step. Suspended runs keep their original landing rules.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=hare-step&seed=33) or [compare Scythe Bite timing](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-hare&route=bite&seed=33). Watch whether the player follows the hare and tries to repeat the move after the first shop. Ask **What helped you time the next jump?**

Run `node tests/hare-step.cjs` for burst distances, timing limits and interruptions. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --hare-step --timing` for touch input, saves, race splits, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.64.0 · Scythe Bite

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.64.0) · Home → Campaign → **Start Forest**

Try an empty swing, then **Cut** the first gold knot at 111 m. The blade catches for a beat, wood chips fly along the swing and the split rings out. Tap **Jump** as it splits to vault through the two upper Gold. You can press Jump during the hit.

At the Forest Guardian, cut a vine to pin the stag. Strike the exposed heart, then hit the pulse for a two-point Heartwood Break or slide through and cut back for a three-point Crosscut. Look for one red slash per health point taken. A finishing hit holds longest and rings out as the stag falls.

The road, race and Guardian wait together during contact. A miss costs only the usual swing time. Reduced motion keeps the cut marks still. Fresh solo runs, races and earned Forest rematches get the new timing on Normal and Hard. An interrupted attempt keeps its original timing.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=scythe-bite&seed=33) or [compare the same opening with Leaf Sail timing](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-bite&route=sail&seed=33). Watch the first follow-up after a hit. Ask **How could you tell when the Scythe connected?**

Run `node tests/scythe-bite.cjs` for contact timing, damage, rotation and Rewind frames. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --scythe-bite` for the touch controls, sound, saves, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.63.0 · Leaf Sail

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.63.0) · Home → Campaign → **Start Forest**

At the first rock, **jump** and **hold Cut** in the stream of green leaves. A fan of leaves opens above the Reaper and carries you forward faster. The dotted line shows where your boots will land. **Release Cut** when the arrow reaches the gold leaves. You can still clear the rock with a normal jump.

| Draft | Where to land | Bonus |
| --- | --- | --- |
| 70 m | Beside the opening Soul | 1 Gold |
| 683 m | Farther into the clearing before the first Angel | 1 Gold |
| 1,523 m | Choose the wide patch or sail past it for the narrow one | 1 or 2 Gold |

On a keyboard, jump with ↑ and hold A in the leaves. Let go of A to land. If you resume with the sail open, tap Cut to fold it. Missing the leaves costs no health. Fresh solo runs and races include Leaf Sail on Normal and Hard. Suspended attempts keep their original jumps.

### Playtest

[Start a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=leaf-sail&seed=33) or [compare the previous opening](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-sail&route=crosscut&seed=33). Watch the first jump without prompting. Ask **What made you decide where to land?**

Run `node tests/leaf-sail.cjs` for landing boundaries, exclusions and saved flight state. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --leaf-sail --timing` for touch controls, release timing, rewards, reloads and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.62.0 · Crosscut

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.62.0) · Home → Campaign → **Start Forest**

Cut a golden vine to catch the Forest Guardian. When the stag drops, **Cut** the heart once. You can wait for the pulse or slide through the wound for a stronger return swing.

| After the first hit | Follow-up damage |
| --- | --- |
| Stay put and cut on the red pulse | 2 |
| Slide under the heart along the mint arrows, then cut back on gold | 3 |

For **Crosscut**, push the stick diagonally down toward the arrows. Once your boots cross the stripe, the Reaper skids to a stop and turns back. Tap **Cut** before the gold ring empties. You can let go of the stick or hold the diagonal through the swing. The two slash marks meet in an X when the blade lands.

On a keyboard, use A, then ↓ with ← or →, then A. Fresh solo runs, races and earned Guardian rematches include Crosscut on Normal and Hard. Suspended fights keep their original rules.

### Playtest

[Try a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=crosscut&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-crosscut&route=wave&seed=33). Watch what the player does after the first hit. Ask **What made you choose your next move?**

Run `node tests/crosscut.cjs` for crossings, misses and lethal hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --crosscut --timing` for touch controls, timing, audio, reloads, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.61.0 · Tripwire

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.61.0) · Home → Campaign → **Start The Last Gate** after Lava

Shoot the lock, dodge the blade and cut the passing lantern. When the Gatekeeper plants its shield in the arena, face it and hold **Down** on the stick. Tap **Cut** at the mint pin to anchor a wire.

Run past the Keeper. When your boots reach the far strip, the wire tightens and turns gold. Push **Up** to pull the Keeper off its feet and break a seal.

| Arena | How to lift the wire |
| --- | --- |
| First shield | A quick hop clears the short arrow. |
| Final shield | Hold Up until your boots reach the tall arrow. If you jump too low, land and try again before the bar empties. |

If the wire goes slack, you get the full warning before the charge. Dodge or try another counter. Bell Drop, Shield Turn, Time Fracture and the lantern behind the shield still work.

On a keyboard, hold ↓ and press A, run past with ← or →, then jump with ↑. Fresh Normal and Hard runs and earned rematches include Tripwire. Suspended attempts keep their original rules.

### Playtest

[Try a separate save](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=wire&seed=33) or [compare the previous duel](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-wire&route=fracture&seed=33). Watch where the player jumps. Ask **What made you change your jump at the final shield?**

Run `node tests/tripwire.cjs` for both directions, misses, rotation and older rules. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --tripwire --timing` for touch playthroughs, jump timing, sound, reloads, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.60.0 · Anvil Run

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.60.0) · Home → Campaign → **Start Lava** after Ashlands

When the **Basalt Colossus** plants its hand, hold **Slide** to slip beneath the fingers. Let go and watch the two strips on the road. Tap **Jump** as your boots cross a lit strip to drive the rivet above it through the arm. You bounce straight back to the road.

| Rivets struck in one pass | Damage |
| --- | --- |
| Either rivet alone | 1 |
| First rivet, then the gold rivet | 4 total |

The first hit sends a spark along the arm. Follow it to the gold rivet for three more damage. A miss costs no hearts. If you miss the first, you can still hit the second. On a keyboard, hold ↓ to slide and tap ↑ to jump.

Jump onto the hand to climb as before. Slab Ride, Fault Line and Death Knell still work. Fresh Normal and Hard runs and earned rematches include Anvil Run. Saved attempts keep their original rules.

### Playtest

[Try a separate Lava save](https://newstandard710.github.io/grim-run/?playtest=lava&session=anvil&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-anvil&route=knell&seed=33). Watch which route the player takes when the hand comes down. Ask **What helped you time your jumps?**

Run `node tests/anvil-run.cjs` for rebounds, misses and damage limits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --anvil-run --timing` for touch controls, timing, reloads, audio, both clears, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.59.0 · Furnace Pin

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.59.0) · Home → Campaign → **Start Ashlands** after Crystals

Stand and **Shoot** the Cinder Keeper’s flying coal. When the Keeper kneels, push the stick diagonally down toward the glowing core. Your slide sends the Keeper skidding in the direction you’re moving. **Shoot** again when the ring lights up.

| Where you send the Keeper | Damage |
| --- | --- |
| Into a grate without a follow-up shot | 1 |
| Onto the mint grate, then pin it | 2 |
| Across the center to the gold grate, then pin it | 4 |

For the long kick, run past the Keeper first if you need to switch sides. The dots under each marked grate show its damage. The gold grate can take four health even on Hard, where the ring closes sooner. On a keyboard, use F to shoot and hold ↓ with ← or → to slide.

You can still cut the open core for one damage. Frost Bolt, Coal Juggle and Backdraft keep their own counters. Fresh Normal and Hard runs and earned rematches include Furnace Pin. Saved runs keep their original controls.

### Playtest

[Try a separate Ashlands save](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=pin&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-pin&route=frost&seed=33). Watch where the player stands after shooting the coal. Ask **What made you choose which way to slide?**

Run `node tests/furnace-pin.cjs` for both directions, late shots, damage limits and rotation. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --furnace-pin --timing` for touch controls, reloads during a skid and a shot, audio, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.58.0 · Prism Rally

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.58.0) · Home → Campaign → **Start Crystals** after Caves

Dodge the **Prism Sentinel’s** beam, **Shoot** the open mirror and **Cut** the exposed wick. Watch the shard that comes back. You can squeeze two more hits out of the same opening.

| Return | How to play it |
| --- | --- |
| Mint bounce | Stay on your feet. Tap **Cut** as the shard rises into the ring. |
| Gold lob | Hold **Jump** when the arrow lights up. Tap **Cut** on the way up. |

Each return deals one damage when it reaches the Sentinel. Miss either swing and you keep your hearts and every hit you landed. Dodge both beams before shooting the second mirror to deal four damage in one rally, including the two from the wick. On a keyboard, use F to shoot, A to cut and ↑ to jump.

Fresh Normal and Hard attempts and earned rematches include the rally. Soul Hook, Glass Twin and Light Thief keep their own finishes. A saved fight keeps its original rules.

### Playtest

[Try a separate Crystals save](https://newstandard710.github.io/grim-run/?playtest=crystals&session=rally&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-rally&route=hook&seed=33). Watch what happens after the wick breaks. Ask **What helped you time the second return?**

Run `node tests/prism-rally.cjs` for damage limits, misses and save checks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --prism-rally --timing` for touch controls, swing timing, a mid-flight reload, audio, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.57.0 · Summit Strike

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.57.0) · Home → Campaign → **Start Foothills** after Forest

When the **Stone Guardian** sends a ridge along the ground, hold **Jump** to clear it. Release near the top and tap **Jump** again when the mint stone appears under your boots. The stone kicks you up to the Guardian’s chest.

| Your next move | Result |
| --- | --- |
| Tap **Cut** at the mint heart | Break the chest seal for two damage. |
| Tap **Jump** over the gold stone, then **Cut** at the crown | Break the crown seal for four damage. |
| Miss the seal | Land safely and wait for the next attack. |

The two seals share one opening. If you stay with the original jump, you can land and cut the wrist as before. On a double attack, look for the stone on the last ridge. Fresh Normal and Hard runs and earned rematches include the climb. Saved runs retain their original controls.

### Playtest

[Use a separate Foothills save](https://newstandard710.github.io/grim-run/?playtest=foothills&session=summit&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-summit&route=breaker&seed=33). Watch the second ridge. Ask **What made you choose when to swing?**

Run `node tests/summit-strike.cjs` for step timing, damage limits and interruptions. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --summit-strike --timing` for both touch routes, missed strikes, reloads, sound, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.56.0 · Crown Saw

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.56.0) · Home → Campaign → **Start Tundra** after Foothills

At the **Frost Crown**, jump the low wave or slide under the high sweep. Dodge both when the Crown attacks twice. When the heart opens, hold **Cut** to throw the blade. The first hit deals one damage.

Watch the needle below the heart. Hold **Cut** to speed up, release to coast, then press again as the needle drifts left. On a keyboard, use **A**. Keep the needle in the thick gold band to carve up to **five damage** before the white ring runs out.

| How you use Cut | Damage against a full heart |
| --- | --- |
| Tap once and let the blade stop | 1 |
| Hold all the way to the red end of the dial | 2 |
| Ease off and press again to keep cutting in gold | Up to 5 |

You keep every hit if the blade overheats. A shot already on its way to the heart gets there first. Piercing Bolt, wisp reflections and Frostwheel still work. Fresh Normal and Hard runs and earned rematches include Crown Saw. Suspended fights keep their original rules.

### Playtest

[Use a separate Tundra save](https://newstandard710.github.io/grim-run/?playtest=tundra&session=saw&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-saw&route=pierce&seed=33). Watch what the player does the second time the heart opens. Ask **What made you press or release Cut?**

Run `node tests/crown-saw.cjs` for speed control, damage limits, old rules and bolt priority. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --crown-saw --timing` for touch controls, audio, mid-attack reloads, both clears and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.55.0 · Brood Rider

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.55.0) · Home → Campaign → **Start Caves** after Tundra

When the Broodmother gathers her silk, **Shoot** the ceiling knot. Run to the pinned queen and hold the stick **up** to jump onto her back. The white dot shows your balance. Follow the mint arrows to keep it between the red tips. Each gold pip adds one damage to your next **Cut**.

| When you cut | Damage |
| --- | --- |
| As soon as you land | 1 |
| After leaning with the first dash | 2 |
| After reversing with her and filling all three pips | 3 |

Cut before the gold ring empties. If she shakes you off, you lose this opening and keep your hearts. You can still cut her belly from the ground, shoot her down onto the eggs or weave a trap. On a keyboard, use F to shoot, the arrow keys to jump and balance, and A to cut.

Fresh Normal and Hard Caves fights and earned rematches include Brood Rider. Suspended runs keep their original landing rules.

### Playtest

[Use a separate save](https://newstandard710.github.io/grim-run/?playtest=caves&session=rider&seed=33) or [compare the previous fight](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-rider&route=echo&seed=33). Watch the first pin and the first change of direction. Ask **What made you decide when to swing?**

Run `node tests/brood-rider.cjs` for landing, steering, misses, rotation and damage limits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --brood-rider --timing` for touch play, audio, interrupted rides, clears and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.54.0 · Reaping Wave

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.54.0) · Home → Campaign → **Start Forest**

At the first low branch, hold **Slide** and tap **Cut** when the bud turns gold. A crescent skims along the ground ahead of you. Once it appears, you can lift both thumbs and finish the slide safely.

| Branch | How to steer the wave | Gold available |
| --- | --- | --- |
| 143 m | Tap Cut during the slide. | 1 |
| 916 m | Hold Cut to lift the wave through the second bud. | 2 |
| 1,576 m | Release Cut as the high bud bursts. The wave drops through the last bud. | 3 |

Each bud drops one Gold on the trail. Miss a bud and you keep the earlier drops. You can also slide under any of the three branches without attacking.

At the **Forest Guardian**, push the stick down and hold Cut when the stag paws the ground or the thorn rolls toward you. The wave cuts the thorn for one damage. Keep holding to strike the antlers, then release to hit the heart for three damage in all. Jumping and Gale Cut still work. Use Down and A on a keyboard.

Fresh solo runs, races and earned Guardian rematches include Reaping Wave. Suspended attempts keep their original rules.

### Playtest

[Try a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=wave&seed=33) or [compare the previous trail](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-wave&route=vine&seed=33). Watch the third branch and the Guardian's first stomp. Ask **What made you let go of Cut?**

Run `node tests/reaping-wave.cjs` for wave control, exclusions, rotation and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --reaping-wave --timing` for touch clears, timing, muted play, saved waves, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.53.0 · Time Fracture

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.53.0) · Home → Campaign → **Start The Last Gate** after Lava

**Shoot** the hourglass at **155 m**. The gate freezes, but you can still move. Stay on your feet and tap **Cut** to slash the middle mark. The cuts turn gold and strike together when you finish the set.

| Gate | Marks to cut in any order | Gold |
| --- | --- | --- |
| 155 m | Stand and Cut | 1 |
| 868 m | Stand and Cut, slide and Cut | 1 |
| 2,390 m | Jump and Cut, slide and Cut | 1 |
| 6,230 m | All three | 2 |

The ring around the hourglass shows time left. Release Slide before jumping for the upper mark. If time runs out, dodge the sweep and shoot the seal as usual. On a keyboard use F to shoot, A to cut and the up and down arrows to jump and slide.

At the **Gatekeeper**, wait for the shield to brace and shoot the hourglass. Cut both marks to break a seal. Break the last seal with all three cuts. Bell Drop and Shield Turn still work. Fresh runs and earned rematches include Time Fracture. Suspended attempts keep their original rules.

### Playtest

[Try a separate Last Gate save](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=fracture&seed=33) or [compare the prior rules](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-fracture&route=turn&seed=33). Watch the order at the last gate and the last shield. Ask **Which mark did you go for first, and why?**

Run `node tests/time-fracture.cjs` for the road gates, both shield directions, missed sets and suspended rules. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --time-fracture --timing` for full touch clears, cut order, reloads, audio, rewards, replay and recovery. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.52.0 · Death Knell

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.52.0) · Home → Campaign → **Start Lava** after Ashlands

**Jump** the split at **58 m**. As your boots touch the far bank, tap **Cut**. The cinders burst in a shockwave for one Gold. You can swing just before touchdown or a little after it.

At **164 m on Normal** or **174 m on Hard**, watch for two cinders on the far side. Cut when both pairs turn gold for two Gold. A wider timing window still pays one. Try again at **4,482 m on Normal** or **4,558 m on Hard**.

At the **Basalt Colossus**, jump the break and land the same strike for up to two damage. Jump onto the hand to keep attacking. On Hard, if the road breaks twice, the cinders appear at the second landing.

Use Up and A on a keyboard. Missing the beat costs no hearts. Slab Ride, Fault Line and the arm climb still work. Fresh runs and earned rematches include Death Knell. Suspended attempts keep their original rules.

### Playtest

[Use a separate Lava save](https://newstandard710.github.io/grim-run/?playtest=lava&session=knell&seed=33) or [compare the previous controls](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-knell&route=fault&seed=33). Watch the first two jumps and the first split at the giant. Ask **What helped you time the second landing?**

Run `node tests/death-knell.cjs` for crossings, exclusions, timing and boss damage. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --death-knell --timing` for full touch clears, interrupted landings, receipts, replay and timing across jump and Soul Cleave ranks. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.51.0 · Frost Bolt

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.51.0) · Home → Campaign → **Start Ashlands** after Crystals

At **52 m**, look for a snowflake over the ember. Hold **Slide** and tap **Shoot** to freeze it. Let go of Slide. When the arrows appear over your hood, hold **Jump** to clear the ice for one Gold.

The next marked ember comes at **168 m on Normal** or **240 m on Hard**. Land and watch behind you. When the arrows turn gold, jump again for a second Gold. The final return at **4,355 m on Normal** or **4,312 m on Hard** comes a little later.

At the **Cinder Keeper**, push the stick down and shoot the flying coal. Push up to jump the ice as it crosses the furnace. One clear sends it back for one damage. Clear the return for up to three. Miss the first jump and you can still cut the exposed Keeper. The ice itself costs no hearts.

Use Down, F and Up on a keyboard. Standing shots still quench the ember. Backdraft and Coal Juggle still work. Fresh runs and earned rematches include Frost Bolt. Suspended attempts keep their original shots.

### Playtest

[Use a separate Ashlands save](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=frost&seed=33) or [compare the previous controls](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-frost&route=juggle&seed=33). Watch the first return and the first throw in the furnace. Ask **What told you when to jump again?**

Run `node tests/frost-bolt.cjs` for road spacing, exclusions, rotation and damage. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --frost-bolt --timing` for full touch clears, reloads, missed jumps and timing across jump and slowdown ranks. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.50.0 · Soul Hook

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.50.0) · Home → Campaign → **Start Crystals** after Caves

**Shoot** while the gold brackets are around the lantern at **52 m**. The bolt hooks it and pulls it out of its windup. **Cut** when the ring turns mint for one Gold, or let the lantern rise. Hold **Jump** and tap **Cut** when the ring turns gold for two. One dot marks a ground hit and two mark an air hit.

The second lantern starts high at **208 m on Normal** and **282 m on Hard**. Try the air cut again at the last lantern before the **Prism Sentinel**. Hook the Sentinel’s wick during the first windup of each volley. A ground hit deals one damage and an air hit deals two. Both interrupt the volley.

If the chain slips, watch for the beam again. Jump over a low beam or slide under a high one. The mirror shot, Light Thief and Glass Twin still work. On a keyboard, use F to shoot, Up to jump and A to cut. Fresh runs and earned rematches include Soul Hook. Suspended runs keep their original controls.

### Playtest

[Try a separate Crystals save](https://newstandard710.github.io/grim-run/?playtest=crystals&session=hook&seed=33) or [compare the previous controls](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-hook&route=twin&seed=33). Watch the first low lantern and the first wick. Ask **What made you decide when to swing?**

Run `node tests/soul-hook.cjs` for contact, timing, escape and reward checks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --soul-hook --timing` for touch clears, reloads, replay and missed hooks at both difficulties. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.49.0 · Piercing Bolt

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.49.0) · Home → Campaign → **Start Tundra** after Foothills

At **45 m**, let the ice diamond cross the dotted line between your Crossbow and the wisp. **Shoot** when the line turns solid gold. The bolt shatters the diamond and hits the wisp for one Gold. Shoot early to clear the wisp without the bonus.

| Normal | Hard | How to line up the next shot |
| --- | --- | --- |
| 238 m | 246 m | Hold Jump. Shoot near the top of the jump. |
| 334 m | 376 m | Hold Slide. Shoot from the ice. |
| 2,875 m | 2,875 m | Wait for the later high diamond, then jump and shoot. |
| 3,350 m | 3,350 m | Slide under the low diamond and shoot through it. |

At the **Frost Crown**, dodge the whole volley to reveal a diamond in front of the exposed heart. Line up the shot for up to **four damage**. A direct heart shot still deals two. You can also reflect a wisp or steer Frostwheel during the windup.

Use F to shoot, Up to jump and Down to slide on a keyboard. The move is available on both difficulties and in earned rematches. Suspended attempts keep their original shots.

### Playtest

[Try a separate Tundra save](https://newstandard710.github.io/grim-run/?playtest=tundra&session=pierce&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-pierce&route=wheel&seed=33). Watch the second wisp and the first exposed heart. Ask **What made you decide when to shoot?**

Run `node tests/piercing-bolt.cjs` for target, reward and damage checks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --piercing-bolt --timing` for touch clears, early shots, reloads, audio, replay and timing at 30, 60 and 120 Hz. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.48.0 · Gravebreaker

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.48.0) · Home → Campaign → **Start Foothills** after Forest

Look for a bright crack between two brackets at **58 m**. Stay on your feet and **hold Cut**. When the brackets close and the crack turns gold, **release Cut** to smash the rock for one Gold. On a keyboard, hold and release A. If you let go early, hold Jump to clear the rock.

Five rocks carry the mark on each difficulty. At 482 m on Hard, jump the gap after the smash. At 1,138 m, cut the tree before winding up. The last two rocks are at 1,910 and 3,110 m. Jump unmarked rocks as usual.

When the Stone Guardian plants a fist to lift a ridge, use the same hold and release. A hit stops the ridge and any linked blow, deals up to two damage and staggers the Guardian. Watch for the exposed wrist. Flying stones still offer Stone Sling, a rebound or a slide. Gravebreaker works in fresh runs and earned rematches. Suspended climbs keep their original rules.

### Playtest

[Try a separate Foothills save](https://newstandard710.github.io/grim-run/?playtest=foothills&session=breaker&seed=33) or [compare the earlier climb](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-breaker&route=sling&seed=33). Watch the second rock and the first ridge. Ask **What told you when to let go?**

Run `node tests/gravebreaker.cjs` for charge, target and damage checks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --gravebreaker --timing` for touch clears, missed releases, reloads, audio, rewards and blade contact at three frame rates. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.47.0 · Echo Flock

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.47.0) · Home → Campaign → **Start Caves** after Tundra

Look for two bats above a descending spider. **Cut** the spider to wake the flock. **Shoot** a fleeing bat when the gold brackets appear. **Cut** a diving bat when the mint ring appears. On a keyboard, use A to cut, F to shoot and Up to jump.

| Spider | Normal | Hard | How to clear the flock | Gold |
| --- | --- | --- | --- | --- |
| First | 65 m | 65 m | Shoot the fleeing bat. | 1 |
| Second | 157 m | 267 m | Cut the diver, then shoot. | 1 |
| Third | 398 m | 390 m | Jump the rock, shoot in the air and cut after landing. | 1 |
| After the second shop | Varies | Varies | Jump, shoot, cut and shoot again. | 2 |
| After the third shop | Varies | Varies | Jump, shoot and cut both divers. | 2 |

Each dot fills on a hit. If a bat escapes, the rest scatter without costing a heart. The rock is still there, so keep an eye on the ground. Sliding under the spider and using Silk Draw still work. Saved runs keep their original encounters.

### Playtest

[Try a separate Caves save](https://newstandard710.github.io/grim-run/?playtest=caves&session=echo&seed=33) or [compare the previous route](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-echo&route=stitch&seed=33). Watch the first spider over a rock. Ask **What made you decide which weapon to use next?**

Run `node tests/echo-flock.cjs` for route spacing, flight timing, misses and rewards. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --echo-flock --timing` for touch controls, reloads, audio, both difficulties, the Broodmother and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.46.0 · Vine Swing

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.46.0) · Home → Campaign → **Start Forest**

After the first cuttable tree, look up for a green loop. **Hold Jump**, then tap **Cut** when the ring turns gold. The Scythe hooks the vine and carries you through an arc. Let the vine fling you forward. Cut the next loop before landing to keep flying. On keyboard, use Up and A.

| First loop | Where the swing takes you | Gold on the last swing |
| --- | --- | --- |
| 257 m | Try one loop over grass. | 1 |
| 789 m | Link two loops to cross the ravine at 823 m. | 2 |
| 2,251 m | Link three loops to clear the rock at 2,318 m. Land ready to slide under the branch. | 3 |

The gold dots count the loops left. Miss a link and you can still land and jump the hazard. The clear screen shows your catch count and longest chain. Try it in fresh solo runs or races on either difficulty. A saved attempt keeps the route it started on.

### Playtest

[Try a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=vine&seed=33) or [compare the previous trail](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-vine&route=thread&seed=33). Watch the approach to the first ravine. Ask **How did you decide where to jump?**

Run `node tests/vine-swing.cjs` for targeting, release, rewards and snapshot isolation. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --vine-swing --timing` for touch runs, missed links, reloads, audio, both difficulties and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.45.0 · Shield Turn

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.45.0) · Home → Campaign → **Start The Last Gate** after Lava

Shoot the lock, dodge the blade and cut the passing lantern. When the doors shut, leave the bell alone and face the Gatekeeper. Stand your ground and tap **Cut** when the shield ring turns mint.

Push the stick **toward** the Keeper to force the shield back. When the rim turns gold and the arrow flips, **pull the other way**. The Keeper goes flying past you into the post, breaking one seal. On a keyboard, use A to cut and the left and right arrow keys to push and pull.

A raised shield takes longer to turn. On Hard the Keeper recovers sooner. If your grip slips, try again on the next guard. You can still spring the bell trap or dodge and cut the lantern from behind. Both arena seals can fall to Shield Turn in fresh Campaign runs and earned rematches. Suspended attempts keep their original rules.

### Playtest

[Try a separate save](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=turn&seed=33) or [compare the previous duel](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-turn&route=bells&seed=33). Watch the second guard. Ask **What made you decide which way to move?**

Run `node tests/shield-turn.cjs` for catches, releases, misses and older rules. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --shield-turn --timing` for both difficulties, stick reversals, audio, reloads, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.44.0 · Fault Line

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.44.0) · Home → Campaign → **Start Lava** after Ashlands

When the Basalt Colossus raises its fist, look for a diamond at the near edge of the break. Stand and tap **Cut** as it turns mint. With the brace gone, the giant’s own blow lifts the road into a ramp.

Cut the returning fist for one damage, or **hold Slide** beneath it. Once the fist passes, release Slide and **Cut** the gold heart for up to three damage. If the fist blocks you, the ramp settles and you keep your hearts.

On Hard, watch for a later sweep. When the road breaks twice, jump or ride the first split and look for the brace on the second. Leave the brace alone to use Slab Ride or climb the arm as before. New attempts and earned rematches include Fault Line. Suspended attempts keep their original rules.

### Playtest

[Try a separate Lava save](https://newstandard710.github.io/grim-run/?playtest=lava&session=fault&seed=33) or [compare the earlier fight](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-fault&route=slab&seed=33). Watch what the player does on the ramp the second time. Ask **What made you choose where to strike?**

Run `node tests/fault-line.cjs` for ramp contact, blocked swings, damage limits and older rules. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --fault-line --timing` for touch controls, time powers, reloads, both difficulties, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.43.0 · Coal Juggle

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.43.0) · Home → Campaign → **Start Ashlands** after Crystals

At the Cinder Keeper, run into reach of the flying coal. Tap **Cut** when the ring turns mint. The Scythe sends the coal up and across the room to the farther grate.

Follow the dotted arc to the double arrows. Leave a little room for your blade. **Cut** as the coal drops to crack it and send it back across the furnace. If you miss, jump the eruption.

A cracked coal deals one damage when it lands. Chase it to the other side and **Cut** the gold ring for a three-damage smash. Release the stick before a swing to turn toward the coal automatically.

You can still shoot the original throw, cut the coal at the grate or jump and shoot into the eruption for Backdraft. Coal Juggle works on fresh Normal and Hard runs and unlocked rematches. Older saves keep their original rules.

### Playtest

[Try a separate Ashlands save](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=juggle&seed=33) or [compare the Glass Twin build’s furnace](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-juggle&route=draft&seed=33). Watch where the player runs after the first strike. Ask **What made you decide whether to chase the cracked coal?**

Run `node tests/coal-juggle.cjs` for volleys, drops, other counters and finishing blows. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --coal-juggle --timing` for touch controls, reloads, both difficulties, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.42.0 · Glass Twin

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.42.0) · Home → Campaign → **Start Crystals** after Caves

At 52 m on Normal, hold **Jump** to clear the low beam. A glass Scythe stays in the air. Land, hold **Slide** and tap **Cut** before the ring closes. The two blades meet at the lantern for one Gold.

At 208 m, slide under the high beam. This time the glass blade stays low. Jump and cut in the air. On Hard, dodge both beams for two Gold. Match your cut to the empty ring after the last beam. A miss still leaves time to **Shoot** if the facet is open.

At the Prism Sentinel, strike with your twin for one damage or dodge a second beam first for two. Cut the exposed wick for one more. Shooting the mirror and catching a beam with a standing Cut still work. Fresh runs and earned rematches get the new move. Older saves keep their original rules.

### Playtest

[Try a separate Crystals save](https://newstandard710.github.io/grim-run/?playtest=crystals&session=twin&seed=33) or [compare Cross Stitch rules](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-twin&route=light&seed=33). Watch the first change of height and the choice to wait for a second beam. Ask **What made you choose where to swing?**

Run `node tests/glass-twin.cjs` for blade contact, misses, damage and shot priority. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --glass-twin --timing` for touch controls, reloads, Normal and Hard clears, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.41.0 · Cross Stitch

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.41.0) · Home → Campaign → **Start Caves** after Tundra

Stand near the middle of the nest so the Broodmother marks a spot with room on both sides. When the mint loop appears, tap **Cut**. Run to either peg and stay clear of the fangs. The web catches her for one damage and stops a second dive.

Want a stronger trap? Reverse direction and reach the other peg before the ring empties. A gold X deals two damage, stops the bursting cocoon on Hard and leaves time for two cuts to the belly. If her fangs catch you on the way back, the web breaks. Setting the trap over the eggs can earn an extra hit.

Moving away, shooting the ceiling anchor and holding Down to use Silk Draw still work. A shot that severs the anchor cancels the trap. Try Cross Stitch on Normal or Hard, including unlocked rematches. Older attempts keep their original rules.

### Playtest

[Use a separate Caves save](https://newstandard710.github.io/grim-run/?playtest=caves&session=stitch&seed=33) or [compare Stone Sling rules](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-stitch&route=silk&seed=33). Watch the first turn and where players stand before the next dive. Ask **What made you decide whether to cross back?**

Run `node tests/cross-stitch.cjs` for traps, double dives, wall positions, misses and alternate counters. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --cross-stitch --timing` for touch controls, moving swings, reloads, both difficulties, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.40.0 · Stone Sling

[Play Foothills](https://newstandard710.github.io/grim-run/?release=0.40.0) · Home → Campaign → **Start Foothills** after Forest

At the first flying stone near 112 m, stand and tap **Cut** when the brass loop turns mint. The Scythe catches the stone. Watch the dotted path rise and tap **Cut** again when the ring lights up. A hit earns one Gold. The first stone on Normal is safe to miss.

At 315 m, aim higher for two Gold. From 615 m on Normal, or from the start on Hard, choose between the wide lower ring and the smaller upper ring. On higher stones the sight sweeps down. The first one comes at 852 m. You can still slide under a stone or land on its rim and dive.

At the Stone Guardian, hook a cast the same way. Hit the fist for one damage or the heart for up to three. Either hit interrupts a linked attack. If you miss, watch for the next blow. Saved runs keep the rules they started with.

### Playtest

[Try a separate Foothills save](https://newstandard710.github.io/grim-run/?playtest=foothills&session=sling&seed=33) or [compare the Frostwheel rules](https://newstandard710.github.io/grim-run/?playtest=foothills&session=before-sling&route=classic&seed=33). Watch the first two-ring choice and the Guardian's first cast. Ask **How did you decide when to throw?**

Run `node tests/stone-sling.cjs` for shot timing, rewards, misses and linked attacks. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --stone-sling` for touch, reloads, both difficulties, the Guardian and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.39.0 · Frostwheel

[Play Tundra](https://newstandard710.github.io/grim-run/?release=0.39.0) · Home → Campaign → **Start Tundra** after Foothills

At 108 m on Normal, tap **Cut** on the ground. An ice blade splits the low twin. Tap **Jump** before the arrow ring runs out to steer the blade back through the high twin. The blade turns gold when it locks on. At 561 m, jump and tap **Cut** in the air, then tap **Slide** to steer down.

Each of the ten pairs pays one Gold, or two if you hit the crowned twin first. Miss the return and the survivor attacks. Dodge and shoot it on the rebound to finish the pair.

At the Frost Crown, cut a low wisp on foot or a high wisp in the air as it gathers. Bend the blade through the heart for up to three damage. A straight return stops that cast but misses the heart. Watch for a second wisp on Hard. Crossbow shots, dodges and opening the heart still work. Saved attempts keep the controls they started with.

### Playtest

[Try a separate Tundra save](https://newstandard710.github.io/grim-run/?playtest=tundra&session=wheel&seed=33) or [compare the Bell Drop rules](https://newstandard710.github.io/grim-run/?playtest=tundra&session=before-wheel&route=classic&seed=33). Watch the second pair and the Crown's first high cast. Ask **What made you choose which twin to hit first?**

Run `node tests/frostwheel.cjs` for timing, shot priority and missed returns. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --frostwheel` for touch controls, both difficulties, reloads, the Crown, replay and recovery. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.38.0 · Bell Drop

[Play The Last Gate](https://newstandard710.github.io/grim-run/?release=0.38.0) · Home → Campaign → **Start The Last Gate** after Lava

At 155 m, jump the low blade and tap **Cut** on the way up. The mint link snaps and a brass bell smashes the seal for one Gold. At 868 m, hold **Slide** and cut the low link instead.

All seven road gates have bells. On a double or triple sweep, cut one link per dodge. The dots below the bell count the links left. Miss a link and you can still dodge the blades and **Shoot** the seal. The last gate on Hard takes a jump cut, a slide cut and another jump cut.

Cut the Gatekeeper’s passing lantern to reach the arena. **Shoot** a bell to draw the Keeper to that post. Face the link and cut it while jumping or sliding before the charge starts. The chain pulls the shield under the bell for one damage. Both arena seals can break this way. The original lantern attacks still work. Attempts in progress keep their original rules.

### Playtest

[Try a separate Last Gate save](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=bells&seed=33) or [compare Slab Ride rules](https://newstandard710.github.io/grim-run/?playtest=finalRealm&session=before-bells&route=classic&seed=33). Watch the second gate and the first arena charge. Ask **What made you choose where to swing?**

Run `node tests/bell-drop.cjs` for link order, missed cuts, rewards and both arena posts. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --bell-drop --timing` for touch, timing, reloads, both difficulties and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.37.0 · Slab Ride

[Play Lava](https://newstandard710.github.io/grim-run/?release=0.37.0) · Home → Campaign → **Start Lava** after Ashlands

At 58 m, jump the fracture or hold **Slide** as you reach the mint stripes. A slab breaks loose under your boots. Release **Slide** when the white tick enters the gold band to smash through the far lip for one Gold. An early or late release carries you across without the bonus.

The next band comes later in the ride, at the 164 m crossing on Normal or 174 m on Hard. Each stretch has two marked crossings. Jump the unmarked gaps, including both overhead Souls.

At the Basalt Colossus, a well-timed release rams the planted fist for one damage. You can still jump onto the arm and cut the elbow pin or the shoulder keystone. On Hard, watch for a second split and a later release. Attempts already underway keep their original rules.

### Playtest

[Try Lava with a separate save](https://newstandard710.github.io/grim-run/?playtest=lava&session=slab&seed=33) or [compare the previous rules](https://newstandard710.github.io/grim-run/?playtest=lava&session=before-slab&route=classic&seed=33). Watch the second crossing and the first break in the boss fight. Ask **How did you decide what to do at the edge?**

Run `node tests/slab-ride.cjs` for route placement, missed releases and Colossus damage. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --slab-ride --timing` for touch, upgrades, interrupted rides, clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.36.0 · Backdraft

[Play Ashlands](https://newstandard710.github.io/grim-run/?release=0.36.0) · Home → Campaign → **Start Ashlands** after Crystals

An ember starts toward you at 52 m. Shoot early to put it out, or wait for the ring to close and hold **Jump**. When the blue arrow points down, tap **Shoot**. The blast throws you upward. Tap **Cut** to split the crown for one Gold.

At 168 m on Normal or 240 m on Hard, the crown sweeps in from farther out. Wait for it to come within reach for two Gold. Only blue rings offer a lift. Miss the crown and you can still land safely.

At the Cinder Keeper, move to the glowing grate. Jump as the coal lands and shoot into the eruption to stop the fire and deal one damage. Cut the crown in the air for two more. The earlier coal shot and the two-damage cut at the grate still work. Saved attempts keep their original rules.

### Playtest

[Start with a separate Ashlands save](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=backdraft&seed=33) or [compare the previous rules](https://newstandard710.github.io/grim-run/?playtest=ashlands&session=before-draft&route=classic&seed=33). Watch the second blue ring and the first grate. Ask **What made you decide when to shoot?**

Run `node tests/backdraft.cjs` for route spacing, shot timing, misses and Keeper damage. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --backdraft --timing` for touch input, upgrades, reloads, clears and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.35.0 · Light Thief

[Play Crystals](https://newstandard710.github.io/grim-run/?release=0.35.0) · Home → Campaign → **Start Crystals** after Caves

At 52 m, watch the two gold points on the beam. When they meet, stand and tap **Cut**. The Scythe raises a mirror for the flash. Tap **Shoot** to fire the stolen light back for one Gold. You can still jump a low beam, slide under a high one and shoot the open facet.

At 208 m on Normal, try letting the first shot pass. Catch the opposite beam and shoot for two Gold. Miss the second catch and you lose the first charge. The last lantern at 4,114 m offers the same choice. On Hard every lantern offers the choice if you catch its first beam.

The Prism Sentinel offers a second beam if you wait. Each beam you catch deals one damage when your bolt turns the mirror and the light strikes the shell. Cut the exposed wick for one more. The ordinary double reflection still gives you a two-damage wick. Saved attempts keep the rules they started with.

### Playtest

[Try a separate Crystals save](https://newstandard710.github.io/grim-run/?playtest=crystals&session=light&seed=33) or [compare the previous rules](https://newstandard710.github.io/grim-run/?playtest=crystals&session=before-light&route=classic&seed=33). Watch the second lantern and the first mirror in the duel. Ask **What made you shoot or wait?**

Run `node tests/light-thief.cjs` for beam timing, misses, late bolts, route spacing and damage. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --light-thief --timing` to test touch, reloads, both difficulties, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL.

---

# Grim Run — v0.34.0 · Silk Draw

[Play Caves](https://newstandard710.github.io/grim-run/?release=0.34.0) · Home → Campaign → **Start Caves** after Tundra

Hold **Slide** as a spider drops. Tap **Shoot** when the brackets appear. The spider rolls ahead in a ball of silk. If it hits a rock within 50 m, it breaks the rock and earns one Gold. On Normal, practice at 65 m and try the spider at 398 m against the rock at 432 m. On Hard, the first spider already has a rock behind it.

When the Broodmother tightens her web, hold the joystick down and shoot the anchor. The glowing strand pulls her onto the eggs for one damage. Move to her exposed belly and land up to two Scythe hits. A standing shot still drops her straight down. Older attempts keep their original rules.

### Playtest

[Try a separate Caves save](https://newstandard710.github.io/grim-run/?playtest=caves&session=silk&seed=33) or [compare the previous rules](https://newstandard710.github.io/grim-run/?playtest=caves&session=before-silk&route=classic&seed=33). Watch the second approach to a spider and the first web in the nest. Ask **What made you choose where to shoot?**

Run `node tests/silk-draw.cjs` for shot locks, rolling hits and clutch damage. Run `node tests/browser-forest-campaign.js --silk-draw --timing` with Playwright and Chromium for touch controls, slowdown ranks, interrupted shots, both difficulty levels, clear rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.33.0 · Last Thread

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.33.0) · Home → Campaign → **Start Forest**

Cut a gold knot and keep the Slow Time charge. If you fall short at a ravine, a glowing thread catches your boots. Tap **Cut** as the hourglass runs down. The Scythe snaps the thread and pulls you onto the far bank. You keep your heart and spend the charge when the blade connects.

You have 800 ms to decide. Let the thread go and the fall costs a heart, but you keep the charge. A swing started before the catch cannot spend it. A clean jump still lets you go for the wind seed, and a rescue earns no race boost.

The first ravine is at 823 m on Normal and 368 m on Hard. Try it in solo Forest, Race the Stag or Race Your Shadow. The clear screen counts your saves. Earlier attempts keep their original rules.

### Playtest

[Start a separate Forest run](https://newstandard710.github.io/grim-run/?playtest=forest&session=thread&seed=33). Watch what the player does after missing a jump and at the next gold knot. Ask **What would you save your next charge for?** Compare with [Heartwood Break rules](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-thread&route=heartwood&seed=33) in a separate save.

Run `node tests/last-thread.cjs` for eligibility, timeout, charge use and return arcs. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --last-thread --timing` for touch input, landings, reloads, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.32.0 · Heartwood Break

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.32.0) · Home → Campaign → **Start Forest**

Trap the Forest Guardian in a golden vine or stop its charge. Move into reach and cut the exposed heart once. Watch the two red marks close. When the ring appears and the chime sounds, tap **Cut** again. A hit on the beat cracks the heartwood for two damage. The stag recoils and the health bar shows the two points you took.

A late first hit keeps the stag pinned long enough to try the second. The pulse starts half a second after contact and lasts 400 ms at normal speed. Slow Time stretches the window. An early or late swing still deals one damage if it connects. A missed swing or a Crossbow bolt cannot earn the bonus. Slide under an untrapped stag to use Chase Cut as before.

Try it on Normal or Hard in solo Forest, either race or an earned rematch. The Campaign clear screen counts Heartwood Breaks. Older saves keep their original timing and damage.

### Playtest

[Start with a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=heartwood&seed=33). Watch what the player does after the first hit and whether the timing changes on the next opening. Afterward, ask **Which hit, if any, would you like to try again?** Use [Thorn Vault rules](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-heartwood&route=vault&seed=33) for a separate comparison.

Run `node tests/heartwood-break.cjs` for timing boundaries, misses, moths and finishing hits. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --heartwood-break --timing` for blade contact, touch, reloads, rewards and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.31.0 · Thorn Vault

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.31.0) · Home → Campaign → **Start Forest**

Cut the gold knot standing up, then tap **Jump** as it splits. Two gold arrows mark the timing. The broken vine springs you forward, even if you release Jump right away. Try it at the safe first snare at 111 m. Vault at 294 m to fly through both Gold pickups while the cut thorn smashes the roller below. At 502 m, land on the bough and cut the wind seed to finish the shortcut.

A tap during the swing works if the blade connects. The arrows last 220 ms after contact. Wait for them to fade for an ordinary jump, stay low for one Gold, or slide and cut the red root for Root Rush. All ten snares work on Normal and Hard, solo or racing. The flying start counts toward your lead in both races. The clear screen counts vaults. Resuming an older run preserves its original jumps and race timing.

### Playtest

[Start with a separate save](https://newstandard710.github.io/grim-run/?playtest=forest&session=vault&seed=33). Watch what the player tries after their first standing cut and which route they take at the leafy knot. After the run, ask **Which jump, if any, would you try again?** Use [Chase Cut rules](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-vault&route=chase&seed=33) for a separate comparison.

Run `node tests/thorn-vault.cjs` for contact and movement checks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --thorn-vault --timing` for both difficulties, timing, touch, saved flights, Gold and replay. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.30.0 · Chase Cut

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.30.0) · Home → Campaign → **Start Forest**

When the Forest Guardian charges, leave the golden vines alone and slide under the hanging thorn. Let the stag go past. As it lands, look for two mint arrows at its heart. Tap **Cut** before the ring runs out. The Reaper steps into striking distance and swings for two damage. A rescued moth can follow up if the stag survives.

You can keep holding Slide or release it before tapping Cut. Jump to break off the chase. Miss the ring and you can still move in for an ordinary strike. To stop the stag earlier, cut the red root while it charges. Both choices work in solo runs, races and earned Forest rematches on Normal and Hard. In-progress runs from older builds keep their original rules.

### Playtest

[Start with a separate save](https://newstandard710.github.io/grim-run/?playtest=forest&session=chase&seed=33). Watch what the player does after dodging a charge and what they try the next time. After the fight, ask **Which opening would you try for on another run?** Keep the [v0.29.0 comparison](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-chase&route=shadow&seed=33) separate from unaided attempts.

Run `node tests/chase-cut.cjs` for contact, misses, rotation and finishing hits. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --chase-cut --timing` for simulated timing, touch, recovery and rewards. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.29.0 · Race Your Shadow

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.29.0) · Home → Campaign → **Race the Stag**

Clear the Forest Guardian after a new stag race, even if you lose every flag. Choose **Race Your Shadow** on the clear screen or in Campaign. A violet Reaper races you through the three flag stretches. Watch where it slides, jumps and swings. Can you pull ahead by changing one move?

Each sprint starts level. The number beside the diamonds shows how far ahead (+) or behind (−) you are in that sprint. At the flag it switches to your total margin. Beat the shadow by gaining more distance from boosts across all three sprints combined. A big comeback can erase two small losses. Bells, midair cuts, canopy shortcuts and low root strikes all count. Slow Time slows both runners.

Beating the Guardian saves a better performance on this browser. The shadow replays one complete set of sprints, with separate records for Normal and Hard. It's a sampled replay of movement and actions, spaced every two meters of ordinary travel. Scoring uses actual boost travel rounded to a tenth of a meter at each flag. A tie keeps the earlier run. The original stag still races for two of three flags and keeps its own records. Your solo trail and attempts saved in earlier builds keep their original rules.

### Playtest

[Start on a separate Forest save](https://newstandard710.github.io/grim-run/?playtest=forest&session=shadow&seed=33). Watch what the player chooses after clearing a stag race. Give them time to stop. If they race the shadow, note which move they change and what they do at the next finish. Ask **Which part of that race, if any, would you want to try again?** Keep prompted replays and [the earlier Root Rush comparison](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-shadow&route=root&seed=33) separate from voluntary retries.

Run `node tests/shadow-run.cjs` for timing, scoring and Rewind. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --shadow` for a full touch run, a faster replay, a slower replay and a retry. Set `GRIM_RENDERER=webgl` to repeat in WebGL.

---

# Grim Run — v0.28.0 · Root Rush

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.28.0) · Home → Campaign → **Start Forest** or **Race the Stag**

A slide used to leave you with a rolling thorn to jump. Now you can turn it into a sprint. Hold Slide as you approach a gold knot. When a red root lights up, tap Cut.

- At **111 m**, try the low strike. It gives you a burst of speed and one Gold. Missing this knot costs no health.
- At **294 m**, stay on the ground and watch the rolling thorn curl back toward your blade. Tap Cut again as it lights up to extend the sprint and fill an empty hourglass. Once the first cut lands, missing the second is safe.
- At the **leafy knots**, choose the ground sprint or cut standing and jump for the canopy. The upper route offers more Gold and a way through the next obstacle. The ground sprint leaves that obstacle in place.
- In the **Guardian fight**, leave the vines alone for a charge. Pull the stick down to slide, then cut the red root for one hit. A second cut deals two more and gives you a longer opening if the Guardian survives. Both hits can finish the fight.

There are ten roots. Six have a second cut on Normal and nine on Hard. The sprint counts toward the race. A saved attempt keeps its original rules. Replays and earned Guardian rematches start fresh.

### Playtest

Start on [a separate save](https://newstandard710.github.io/grim-run/?playtest=forest&session=root-rush&seed=33). Let the player choose how to get past the first knot. Watch what changes at the rolling thorn and whether they choose another attempt. At a natural pause ask **Which move, if any, would you try again?** For a returning player, offer [the previous route](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-root&route=stag&seed=33) separately. Change the session name for each player. Keep prompted comparisons separate from voluntary replays.

Run `node tests/root-rush.cjs` for attack, recovery and reward boundaries. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --root-rush` for the touch route, saves, audio, a Guardian clear and retry. Set `GRIM_RENDERER=webgl` to repeat in WebGL. Use `--root-timing` to test different reaction times, slide releases, Death’s Delay and the first race bell at 30, 60 and 120 simulated frames per second.

---

# Grim Run — v0.27.0 · Ghost Stag

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.27.0) · Home → Campaign → **Race the Stag**
[Forest with a separate save](https://newstandard710.github.io/grim-run/?playtest=forest&session=ghost-stag&seed=33)

In Mothlight, three perfect canopy rides shaved about two seconds off the trail. Could you tell? Now a blue stag runs alongside you. Beat it to two of three flags. Each sprint starts even, so losing the first one still leaves a way back.

| Sprint | Cut the blue bell | Jump and cut the wind seed | Climb for a shortcut | Flag |
| --- | --- | --- | --- | --- |
| 1 | 332 m | 368 m | 502 m · Cut | 600 m |
| 2 | 1,135 m | 1,170 m | 1,302 m · Slide | 1,418 m |
| 3 | 1,910 m | 1,960 m | 2,060 m · Cut | 2,170 m |

Swing on the ground as the bell's rim turns gold. An early hit gives you more of the straight to accelerate. A Gale Cut earns another burst through the broken branch. At a leafy knot, cut and hold Jump to reach the canopy. Slow Time slows both racers together. The stag sets a tougher pace on Hard.

The three diamonds show each finish. Win or lose, keep running to the Guardian. A chapter clear records your best result separately for Normal and Hard. Most sprints won comes first, then the sum of the three winning or losing margins in meters. The race pays the usual chapter rewards. Retry starts a fresh race. **Replay Forest** returns to the solo trail. If a run is already in progress, resume it before choosing a different route.

### Playtest

Let a player choose between the solo trail and the race. Watch what changes between the first and last flag, and whether they choose a second run. At a natural pause ask **Which part of that run, if any, would you want another shot at?** Keep prompted comparisons separate from voluntary replays. Change the session name between players.

Run `node tests/ghost-stag.cjs` for pace, spacing, contact and records. With Playwright and Chromium, run `node tests/browser-forest-campaign.js --stag` for touch controls, interrupted play, race results, the Guardian and retry. Set `GRIM_RENDERER=webgl` for WebGL. Use `--stag-timing` for six routes across both difficulties, 30/60/120 simulated frames per second, two jump ranks, normal and slowed approaches and three reaction times. Human playtests and physical phone performance are pending.

---

# Grim Run — v0.26.0 · Mothlight

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.26.0) · Home → Campaign → Forest
[Try it with a separate save](https://newstandard710.github.io/grim-run/?playtest=forest&session=mothlight&seed=33)

The trees you cut on the way to the clearing can now send help into the fight. Look for a violet moth tangled in the trunk. Cut it free, then follow its flight. A moth you catch travels at your shoulder. Let one fly away and you can carry on unharmed.

| Bramble | How to catch the moth |
| --- | --- |
| 635 m | Collect the Gold, then hold Jump as the moth rises. |
| 1,095 m | Hold Slide as the moth dives toward the trail. |
| 1,760 m | Slide to meet the moth, release Slide and hold Jump when it takes off again. |

**In the clearing**, land a Scythe hit on the exposed heartwood. If the Guardian survives the swing, one moth flies in for another point of damage. The echo can end the fight. A trap, a returned thorn or a charge counter leaves your moths available for the next heartwood cut.

Normal and Hard each offer three rescues. You can see rescues and echo hits on the results screen. Each replay starts fresh, and a rematch starts in the clearing without moths. Interrupted runs keep their original rules, including a flight or echo in progress.

### Playtest

Give a new player an uninterrupted Forest attempt. Watch what they do after the first marked tree, how they approach the last one and whether they choose another run. At a natural stopping point ask **What, if anything, would you try differently on the way to the clearing?** Returning players can compare [Gale Cut](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-mothlight&route=gale&seed=33) on another profile. Change the session name between players.

Run `node tests/mothlight.cjs` for contact, save and echo checks. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --mothlight` for touch play, mute, reload, rewards and replay. Set `GRIM_RENDERER=webgl` for WebGL. Use `--mothlight-timing` to test 1,080 catches and 480 missed or skipped chases at 30, 60 and 120 simulated frames per second. Independent play and physical phone performance remain open.

---

# Grim Run — v0.25.0 · Gale Cut

[Play Forest](https://newstandard710.github.io/grim-run/?release=0.25.0) · Home → Campaign → Forest
[Try it with a separate save](https://newstandard710.github.io/grim-run/?playtest=forest&session=gale&seed=33)

The jump at 368 m used to end with a landing and another branch to duck. Now a wind seed rises above the jump. Keep Jump held and tap Cut when the two arcs close around the seed. Your swing sends a gust ahead to break the next branch and fills an empty hourglass. Miss it and you can still land and slide.

| Jump | What to look for | Branch in reach |
| --- | --- | --- |
| 368 m | A rock on Normal, a gap on Hard | 445 m on Normal, 394 m on Hard |
| 1,170 m | A rising seed above a gap | 1,212 m |
| 1,960 m | A seed blowing back across the gap | 2,010 m |
| 2,318 m | One last swing over a rock before the glade | 2,354 m |

**Turn the Guardian's stomp against it.** Push the stick up as the thorn rolls toward you. A strand connects the thorn to a wind seed. Tap Cut in the air to send the thorn back. The impact takes one point of health, can finish the fight and cancels the second stomp on Hard. A normal jump, vine traps, sliding and the charging-thorn counter still work. The clear screen counts broken branches and returned thorns.

Fresh Normal and Hard attempts and Forest rematches get the new move. An interrupted attempt keeps the rules it started with. The three shops, Gold, Souls and chapter unlocks are unchanged.

### Playtest

Let a new player try Forest unaided. Watch the next jump after they see a seed, their first response to the stomp and whether they choose to replay. At a natural stop ask **Which jump, if any, would you try differently next time?** Compare [the previous Canopy route](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-gale&route=canopy&seed=33) on a separate profile. Change the session name for each player sharing a browser.

Run `node tests/gale.cjs` to check both routes, branch selection and single hits. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --gale` for two-thumb play, pause and reload, sound, the Guardian, rewards and replay. Use `--gale-timing` for 864 swings and 288 skipped swings on the trail and `--gale-rematches` for 576 Guardian cases. Set `GRIM_RENDERER=webgl` for WebGL. These scripted runs leave independent first impressions and physical phone checks open.

---

# Grim Run — v0.24.0 · Canopy Run

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.24.0) · Home → Campaign → Forest
[Try Forest with a separate save](https://newstandard710.github.io/grim-run/?playtest=forest&session=canopy&seed=33)

Three leafy knots open a path through the trees. Cut the knot and hold Jump to land on the glowing bough. Stay on the ground for one Gold and take the familiar trail, or climb for one Gold and try for a second.

| Knot | In the canopy | On the ground |
| --- | --- | --- |
| 502 m | Cut the wind seed when its diamond lights up. | Slide under the branch. |
| 1,302 m | Hold Slide through the wind arch. | Jump over the rock. |
| 2,060 m | Cut the swinging seed. Spend Slow Time up here and a clean cut refills it. | Cut through the bramble. |

Finish the move to send a gust down the trail. It breaks the obstacle ahead and extends the bough. Sprint across and drop back onto the path before the shop. Miss the move and you keep your climbing Gold. The fall is safe, with the ground obstacle still ahead.

New Normal and Hard runs have all three shortcuts. Older attempts keep the route they started on. The three shops, two Soul trials, Guardian and chapter rewards keep their existing rules.

### Playtest

Let a new player explore without instructions. Watch what happens at the second leafy knot and whether the player chooses another attempt. At a natural stop ask **Which part of that run, if any, would you want to try again?** The notebook records climbs, misses and completed shortcuts by distance. For a returning player, compare [the previous trail](https://newstandard710.github.io/grim-run/?playtest=forest&session=before-canopy&route=trail&seed=33) on a separate save. Change the session name for each person sharing a browser.

On seed 33 at 844 × 390, the ground route and v0.23.0 both took 93.2 simulation seconds to reach the Guardian with 23 Gold. Taking all three shortcuts and slowing the last seed took 91.0 seconds with 26 Gold. All three runs arrived with three hearts and two Souls. An actual v0.23.0 save resumed at 500.13 m and cleared with five Souls and Foothills unlocked.

Run `node tests/canopy.cjs` for route and reward rules. With Chromium and Playwright, use `node tests/browser-forest-campaign.js --canopy` for touch, resume, misses, replay and boss clears. Use `--canopy-timing` for the 576 successful follow-ups and 288 recoveries across both difficulties, all four jump ranks, normal and slowed time, and 30, 60 and 120 simulated frames per second. Human impressions, return visits and physical phone checks are still open.

---

# Grim Run — v0.23.0 · Borrowed Time

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.23.0) · Home → Campaign → Forest
[Try Forest with a separate save](https://newstandard710.github.io/grim-run/?playtest=forest&session=borrowed&seed=33)

The first gold knot at 111 m used to spend your slowdown the instant you cut it. Now the cut fills an hourglass. Take the high Gold, slow the next snare or keep that first charge all the way to the Guardian.

- **Save one charge.** Cut a hanging gold knot or interrupt the Guardian’s charge. A full hourglass stays full through dodges and shop visits. You can clear the whole chapter without touching it.
- **Tap Slow Time above Cut, or press F.** While standing, you get up to 1.3 seconds at 48% world speed. Your blade still swings at full speed. Jump or Slide releases the slowdown so you can use your usual timing. Death’s Delay keeps its own cooldown.
- **Win it back.** At 294 m, try slowing the falling knot and cutting it before the ring drains. The cut smashes the rolling seed and refills the hourglass. Spend the next charge once the current slowdown ends.
- **Turn the charge against the Guardian.** Slow the moving thorn and cut when the diamond lights up. A counter takes up to two health off the Guardian and exposes the heartwood. A successful cut earns time in rematches, too.

New Normal and Hard Forest runs use this rule. A saved run keeps the timing it started with. The 2,460 m route, Gold paths, Souls, shops, revival prices and Foothills unlock are unchanged.

### Playtest

Give a new player the separate-save link and let them choose when to stop. Watch their next move after the hourglass appears. Ask **Which moment, if any, would you play differently on another run?** Record voluntary retries separately from requests to compare builds. For returning players, use [automatic slowdown](https://newstandard710.github.io/grim-run/?playtest=forest&session=borrowed-auto&tempo=auto&seed=33) and [normal speed](https://newstandard710.github.io/grim-run/?playtest=forest&session=borrowed-normal&tempo=normal&seed=33) with separate saves. Change the session name for each player sharing a browser.

On seed 33 at 844 × 390, scripted runs reached the Guardian with three hearts, two Souls and 23 Gold. Keeping the charge took 93.2 simulation seconds, matching normal speed. Automatically spending every cut took 97.3 seconds, matching v0.22.0. Reclaiming time on all nine following snares took 99.3 seconds. A v0.22.0 save reopened mid-slowdown at 106.17 m and completed the chapter with five Souls.

The first charge was countered in 90 of 90 scripted timing cases with Slow Time and 68 of 90 without it. The cases cover five viewport sizes, both difficulties, 30/60/120 Hz and three delays after the Cut cue. These are repeatable timing checks. Independent player impressions, return visits and physical phone checks remain open.

Run `node tests/borrowed-time.cjs` for the clock and charge rules. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --borrowed-time` for the touch route, saves, sounds and Guardian. Use `--borrowed-timing` for the charge comparison, `--thorn-trail` for the other two clocks and `--forest-playtest` for failure, retry and the notebook.

---

# Grim Run — v0.22.0 · Skystone Pass

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.22.0) · Home → Campaign → Foothills
[Try Foothills with a separate save](https://newstandard710.github.io/grim-run/?playtest=foothills&session=skystone&seed=33) · No Forest clear required

The cairns are coming loose. The first stone crosses the trail at 112 m. On Normal you can miss it safely. Watch the gold rim and choose how to cross.

- **Slide underneath.** Stay low until the stone passes. Look for Gold underneath the stones marked with a second diamond.
- **Land on top.** Hold Jump as the rim lights up. Land on it on the way down to shatter the stone, collect one Gold and bounce. With Raven Wings, release Jump before hovering.
- **Break the seal.** On a marked stone, tap Slide during the rebound to dive onto the seal for another Gold. Missing the seal costs you the bonus. Your first Gold is safe.
- **Return the Guardian’s stone.** A rebound strikes the Guardian and interrupts its next blow. Break the seal to land a second hit. You can also slide past the cast and cut the exposed wrist. Jump over the ground ridge as before.

Twelve encounters on each difficulty build from a single jump to a second takeoff just after a ravine. The results screen counts rebounds, seals broken and hits returned to the Guardian. The pursuit also changes in earned rematches. The route remains 3,700 m with three shops. The low path offers five Gold per shop stretch. Souls, clear bonuses, revival prices and the Tundra unlock keep their existing rules. Earlier saves finish their original Foothills route and fight.

### Playtest

Give a first-time player the separate-save link and let them play without coaching. Use a different session name for each player on the same browser. Watch their second approach to a stone and what happens after a rebound. At a natural stop ask **Which part of the climb, if any, would you try differently on another run?**

In scripted runs at 844 × 390 on seed 33, the old and new approaches took 139.7 simulation seconds with three hearts and two Souls. The v0.21.0 run collected 16 Gold. Sliding under every stone collected 15. Landing on 11 stones and diving onto 10 seals collected 28. Some Gold comes after the last shop. Check whether earlier bonuses change what players can afford. A v0.21.0 save resumed at 43.41 m and finished on its earlier route. Independent player impressions and physical phone checks remain open.

Run `node tests/skystone.cjs` for the jump and dive timing matrix. With Chromium and Playwright, run `node tests/browser-forest-campaign.js --skystone` for the touch route, sound, saves, failure, retry and boss counter. Use `--foothills`, `--foothills-hard` and `--stone-rematches` separately for low-route clears and rematches.

---

# Grim Run — v0.21.0 · The Rime Twins

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.21.0) · Campaign → Tundra
[Try Tundra with a separate save](https://newstandard710.github.io/grim-run/?playtest=tundra&session=rime&seed=33) · No previous chapters or upgrades required

The Frost Crown has sent two wisps down the pass. Look for a gold crown on one of them. Start a new Normal run and the first pair arrives at 108 m. That pair is safe to miss.

- **Choose a shot.** Fire on the ground to break the lower wisp, or jump and fire to break the upper one. The brackets follow your stance until you fire. Landing won't pull a bolt off its target.
- **Dodge the survivor.** Slide under the purple sweep or jump the ice teeth. If you leave both alone, jump the combined wave.
- **Catch the rebound.** Shoot again for one Gold. Breaking the crowned wisp first makes the finish worth two. A tap in the last 150 ms before the rebound carries into the shot.
- **Try Death’s Delay.** The first Angel offers it for five Gold. Slide to slow time, then shoot while both targets light up. One bolt shatters the linked pair.

Ten pairs appear on both difficulties, including at gaps and under branches. Two loose Gold pickups per shop stretch have moved into combat. Gold and temporary abilities last for the run. The three shops, the 3,900 m approach, the Frost Crown, Soul rewards and Caves unlock keep their existing rules. Saved attempts from earlier builds finish on their original route.

### Playtest

For a first impression, share only the separate-save link. Let the player start from Home, choose Campaign and play without coaching. At a natural stop ask **Which shot, if any, would you try differently on another run?** Use a different session name in the link for each new player on a shared browser. The playtest leaves the regular Campaign save alone.

In a scripted seed 33 run at 844 × 390, both this build and v0.20.0 reached the Crown in 147.2 seconds with three hearts and two Souls. The new run finished all ten pairs and collected 27 Gold, including 17 from twins. The earlier run collected 15. An interrupted v0.20.0 attempt resumed at 49.27 m and reached the Crown on the old route. Player impressions and physical phone checks are still open.

With Playwright and Chromium available, run `node tests/browser-forest-campaign.js --rime-twins` for targeting, dodge timing, reward and retry checks. Use `--tundra` and `--tundra-hard` separately for full chapter runs.

---

# Grim Run — v0.20.0 · The Thorn Trail

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.20.0) · Home → Campaign → Forest

Look for the gold knot hanging from a tree. Slide under it or cut it as it drops. The first knot is safe to miss. Later, a second seed rolls ahead of you. A well-timed swing sends the first knot into the second. If you slide, be ready to jump.

A clean cut slows the trail for just under a second. Stay low for one Gold or hold Jump for two. Jumping releases the slowdown. At the Guardian, you can still set a vine or slide under a charge. When the stag carries an untrapped thorn toward you, cut the marked thorn to stop the charge and expose the heartwood.

New Forest attempts reach the clearing at 2,460 m. All three shops and both early Soul trials remain. Interrupted games finish on their original route. The new Gold is for the current run. The permanent Soul rewards and unlock rules are unchanged.

### Try the opening with a fresh profile

These links use separate local playtest saves and the same seed. Each profile keeps its attempts. For another player, use the notebook's fresh participant option.

- [Forest with earned slowdown](https://newstandard710.github.io/grim-run/?playtest=forest&session=thorn-focus&tempo=auto&seed=33)
- [Same Forest at normal speed](https://newstandard710.github.io/grim-run/?playtest=forest&session=thorn-normal&tempo=normal&seed=33)
- [Earlier Forest route and Guardian](https://newstandard710.github.io/grim-run/?playtest=forest&session=thorn-classic&route=classic&seed=33) in the current engine. The [original v0.19.67 source](https://github.com/newstandard710/grim-run/tree/906a6bf751d0ddfba9fff5fbcff498e118bc9ffc) remains the reference build.

For a first impression, share only the play link and let the player try Forest for five minutes without coaching. At the first natural stop, leave the choice to replay to them. Then ask **Which moment, if any, would you want to try again?** The optional notebook shows the route, play time, actions at each snare, damage and Guardian counters. It stays on that device.

---

# Grim Run — v0.19.67

In the Forest Guardian fight, a diamond marks the golden vine you can set or the exposed heartwood you can strike. Follow the highlighted joystick arrow to get into Scythe range. If you're standing against the knot, the prompt can ask you to step back. Release the stick and tap **Cut** when the button lights up.

Jump and Slide cues take priority as a thorn approaches. The same guidance appears in the Campaign and in earned Guardian rematches.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.67) · [Forest playtest](https://newstandard710.github.io/grim-run/?playtest=forest)

---

# Grim Run — v0.19.66

The Forest Guardian’s raised hoof warns of a rolling thorn burr. Hold Jump when the prompt appears. If you’re standing close to the hoof, the prompt comes before the burr drops. When the stag charges, Hold Slide appears as its hanging thorn approaches your position.

The matching direction lights up on the joystick. If a slowed attack would take too long to pass, look for a diagonal toward it. A golden vine can still catch the stag before it reaches you and open the heartwood to a Scythe strike.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.66) · [Forest playtest](https://newstandard710.github.io/grim-run/?playtest=forest)

---

# Grim Run — v0.19.65

At the start of Forest, the first rock, low overhang and bramble each give you time to prepare. Watch for **Hold Jump now**, **Hold Slide now** or **Tap Cut now**. A steady outline marks the matching button while the move can clear the obstacle. Keep Slide held until you pass under the overhang.

If your slide timer runs out while you are holding Slide under an overhang, the Reaper stays low until the far edge. This also works when Death’s Delay slows the road.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.65) · [Forest playtest](https://newstandard710.github.io/grim-run/?playtest=forest)

---

# Grim Run — v0.19.64

On phones and browsers using Canvas, the game now draws the stretch of each painted cliff around the camera. This reduces the work of scrolling through layered terrain, especially where Caves gives way to Crystals in Endless. The camera still reveals the painted cliff face during a fall. In WebGL, each new terrain tile is uploaded once when it appears.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.64)

---

# Grim Run — v0.19.63

Open **Last hit** in Pause to see what cost you health, how much you lost, and how to counter it. The entry remembers the impact even after you heal, revive, or reopen the chapter. Starting another attempt clears it.

In the Forest and Endless playtest notebooks, open an attempt and choose **Review damage**. Pick a hit by distance and time, mark whether you recognized the cause, and add an optional observation. **Show recorded cause** reveals the hazard and its counter. The copied report pairs each response with that hit and records whether you opened its cause before or after rating it.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.63) · [Forest playtest](https://newstandard710.github.io/grim-run/?playtest=forest) · [Endless playtest](https://newstandard710.github.io/grim-run/?playtest=endless)

---

# Grim Run — v0.19.62

At a revival offer or after a defeat, open **Last hit** to see how to counter the attack that took your final heart. Campaign, Endless and boss rematches show the hazard and the distance where it hit. A high prism beam calls for Slide. A low one calls for Jump. A fall records where you fell, even if the Reaper is carried to the far bank.

An interrupted Campaign brings the same hit back with its revival offer. Older saves with a fatal damage caption can still show its source.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.62)

---

# Grim Run — v0.19.61

At a paid revival, each choice shows how many Souls you’ll keep. The offer also shows the price of the cheapest permanent Reliquary upgrade you can still buy. A new Endless run begins at 0 m, a Campaign retry begins at the start of the chapter, and ending a boss rematch returns you to Bosses.

During the Endless playtest, choose **Review this revival choice** on the results screen to leave a reason in your own words. You can also open an earlier attempt in **Playtest notebook**. The comparison shows how many finished runs included each voluntary choice and the average net Souls per run. Each run counts its banked pickups minus any revival payment. The copied report includes the reasons beside their attempts.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.61) · [Endless playtest](https://newstandard710.github.io/grim-run/?playtest=endless)

---

# Grim Run — v0.19.60

The [Endless playtest](https://newstandard710.github.io/grim-run/?playtest=endless) starts with its own zero-Soul save. Play as you normally would. From the main menu, open **Playtest notebook** to see when you first had enough Souls for a revival, what you chose at the offer, and what you finished with.

Each attempt shows banked pickups, any free revival, the price paid, and its net effect on the wallet. A closed tab leaves an unfinished entry with the last recorded balance. You can add your reason for a choice and copy the report. **Start a new participant** opens a fresh notebook and wallet.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.60) · [Forest playtest](https://newstandard710.github.io/grim-run/?playtest=forest)

---

# Grim Run — v0.19.59

In Endless, each stretch of road now plays its biome’s original theme. Listen for the change from Forest to Foothills at 900 m. The biome name appears beside the distance, and approaching hazards briefly lower the music so their warnings come through.

Vendors and the summit shrine return you to the same place in the road music. The portal leads into the Caves theme. When the castle comes into view at 9,819 m, The Last Gate begins. Reaching the gate at 9,999 m plays the victory phrase.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.59) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.58

**Rapid Fire** reloads in 0.85, 0.70 or 0.55 seconds. Shoot shows the remaining time, then a check appears and a double click marks the first frame the next bolt can fire.

**Infernal Boots** now catch the Ashlands wraith’s eruption, the Cinder Keeper’s hot grate and its blast. A blocked hit costs no HP and starts a 10, 8, 6 or 4 second recharge. The HUD shows the time left and when the shield is ready. In Endless, the boots also reduce a deep lava fall from two HP to one, even while the shield recharges.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.58) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.57

**Death’s Reversal** shows how many seconds you’ve rewound. Listen for the falling notes at the start and a soft sweep halfway back. When Jump, Cut and the other controls return, the HUD says **Back in control**. If the rewind restored hearts, it also shows the HP you recovered.

You can pause during Rewind in Campaign and Endless. Switching away freezes playback, and rotating the screen keeps the destination aligned with the ground. A saved Campaign reversal resumes from the same point on its meter.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.57) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.56

**Death’s Delay** ticks more slowly as a charged slide or airborne tuck slows the road. A small meter shows how long the effect will last. When full speed returns, two quick ticks sound and the HUD confirms it.

**Soul Cleave** rings when the added Scythe reach catches a target. A close hit gives a lower impact. An empty swing trails off in the air. All three outcomes appear in the HUD with effects muted. In Endless, the Cut prompt can now appear while a Crawler is still approaching if the upgraded blade can reach it.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.56) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.55

Raven Wings rustle when a hover catches. Release Jump to fold them and save the remaining hover time. If that time runs out while you hold Jump, a falling two-note cue marks the drop.

Skeletal Wings give the midair jump a bone clack. The small ring above the Reaper is filled while that jump is available and hollow once spent. With **Gravewing Ascension**, tap Jump again in the air for the extra jump, then keep holding to hover. The ring and bar show the two reserves separately. A wing-assisted landing on the far bank confirms **Chasm cleared / Wings ready**, including with effects muted.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.55) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.54

Grave Rush now has distinct sounds for launch, impact and landing. The trail counts obstacles or enemies cleared and enemies wounded. When a boss, a gate or an unsafe landing blocks the path, the game explains why the charge is still ready. If the exit closes during travel, the Reaper returns to the launch point and the game confirms the refund.

Brittle Bones now shows how many bridges it formed when the Reaper took a hit. Ivory ribs settle under each new span, and the rattle ends with a stone knock. You can run across as soon as the bones appear. With effects muted, the bridge count and the HP lost are both visible.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.54) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.53

Flame Bolts leave twin cinders behind the bolt and add a hiss to the Crossbow’s string. A bramble splinters and burns. If a Crawler survives the impact, a flame above its shell and a short caption show it burning until the last tick of damage.

Chain Shot rings once for each extra flyer it reaches. The trail shows how many went down or were wounded alongside the first target’s result. The automatic Power Shot blast has a low report and shows what it cleared. A nearby hazard briefly lowers the weapon sounds. Both modes show the same outcomes with effects muted.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.53) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.52

The Reaper’s boots now sound different on leaf litter, loose gravel, snow and the roads below the portal. Each footfall follows the planted boot. A ground slide scrapes for as long as the Reaper is moving on the surface, and an ordinary landing carries the weight of the drop. Hazard warnings briefly lower these sounds so the next counter stays audible.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.52) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.51

The first tap or keypress brings in **At the Threshold**. A bell plays the four-note Forest call, a low reed answers, and a harp carries it back to the beginning. The theme keeps its place through Chapters, Bosses and the Reliquary.

In Campaign, the theme carries through the Forest opening and gives way to the chapter score. Starting Endless fades it out. Returning to the menu brings the music back where you left it. The Music slider controls the theme, and **Test mix** pauses it while the sample plays.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.51) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.50

The final blow carries the boss’s defeat sound into the Campaign victory theme. A glass chime marks the chapter’s saved Soul bonus when the result appears.

In The Last Gate ending, the iron doors sound as they open, and a six-second arrangement follows the Souls through. Captions follow the scene with either sound channel muted. Returning to an interrupted ending resumes the film or its reduced-motion still. After a clear, choose **Watch the ending** in Chapters to see it again and revisit the saved reward.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.50) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.49

The Angel plays a quiet harp variation of the Forest theme. The Devil answers it with low reeds and a struck drum. Their music carries from the introduction into the shop. Leaving a Campaign vendor brings the chapter score back where you left it. At a boss entrance the two scores crossfade as the boss makes its first sound.

In Endless, the summit shrine has a four-second melody and a distinct sound when the Bone Crossbow is ready. At 5,000 m, a descending phrase accompanies the portal. You can pause during either passage and resume where you stopped.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.49) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.48

On the Tundra, Crystals and Last Gate roads, watch the attack form, then hold Jump for a low lane or Slide for a high one. A rising pair of notes calls for Jump. A falling pair calls for Slide. On Hard, listen or look for the next lane in a sequence.

Four steady corners mark the wisp, open facet or exposed seal while the loaded Crossbow has time to hit it. A shot that lands, a clean dodge and a hit to the Reaper each have their own feedback. The same information is visible with effects muted.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.48) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.47

In Endless, listen for the bat's paired call before its dive, the crawler's claws drawing close, and the crack as a snapping bramble bites. With effects muted, the same moments appear on the HUD. When a bat and a crawler approach together, you can see which one the Crossbow will shoot and when a grounded Scythe cut can reach the other in time.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.47) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.46

Watch the chasm warning as you approach the rim. “Hold Jump” marks the takeoff window for an open gap. Tuck gates and hanging brambles name the extra move. Landing on the far side has its own sound.

In Caves, the silk tightens before the spider drops. Cut while it is in reach or hold Slide underneath it. In Ashlands, shoot the approaching ember or wait for the jump cue. Endless ground fire, fireballs and the fire shield also have visible feedback with sound muted.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.46) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.45

Hits name the hazard and show how much HP it took. A falling three-note sound marks a lethal hit. When Rewind brings back lost hearts, it shows how many you recovered.

Death Denied returns you with 3 HP for free. A paid revival shows the 3 Souls spent. You can read either caption through the return countdown, including after reopening a Campaign attempt.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.45) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.44

Shoot, Rush and Rewind show a check when charged. Listen for the Crossbow latch or the distinct Rush and Rewind chimes. Time slow, fire shield and the automatic Crossbow blast briefly name themselves when available again.

Gold and Soul pickups show what you collected. The Angel and Devil show what you bought and whether you paid in Gold or HP. Permanent purchases and refunds also have distinct sounds. You can read the same results with effects muted.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.44) · [Audio coverage](docs/audio-coverage.md)

---

# Grim Run — v0.19.43

In Tundra, four gold corners mark the wisp or exposed heart you can shoot. When the Frost Crown releases a wave, its caption tells you whether to jump or hold Slide. A reflected wisp has its own confirmation. You can follow these cues with the sound muted and visual effects reduced.

The first Jump, Slide and Cut warnings in Hard Forest now come fully into view on narrow screens. Portrait play also keeps the middle of the trail clear.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.43)

---

# Grim Run — v0.19.42

At the end of an Endless run or a Campaign defeat, the results show banked pickups, any free or paid revival, the net Souls from that attempt and your wallet. A pickup at the wallet limit still counts toward your score. The results show it separately.

If your browser runs out of storage while collecting an Endless Soul, the run pauses at the pickup. Choose **Retry save** to bank it after freeing space, or **Leave Soul** to continue. The retry credits the pickup once.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.42)

---

# Grim Run — v0.19.41

Campaign clears now show trail pickups, the clear bonus, revivals, the net Souls from the run and the wallet balance. Each chapter awards 3 bonus Souls for its first Normal clear and 1 for every Normal replay or Hard clear. A paid revival costs 3 Souls. Death Denied shows as free.

The revival offer shows how much spending 3 Souls would leave. Reliquary purchases and refunds now confirm when the wallet save succeeds. If storage is full, you can retry the transaction with your original balance and rank.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.41)

---

# Grim Run — v0.19.40

Canvas now paints mist straight onto open ground. At chasms and the snow line, it blends only the visible part of each fog bank.

Open the [frame pacing playtest](https://newstandard710.github.io/grim-run/?pacing=1) to measure your device. Play Campaign or Endless, then open **Frame pacing** from Pause or the main menu. **Copy report** includes frame intervals for chapter approaches, boss fights, Endless and the first two seconds of play after returning to the tab. Measurements stay in that tab.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.40)

---

# Grim Run — v0.19.39

Campaign saves now release expired Rewind frames as you play. Opening a chapter saved by an earlier version frees the space used by its old frames and keeps the full playable Rewind, including a reversal already in progress.

If a save is interrupted while you rotate the screen, the last saved Rewind still opens with its original positions. Opening Chapters in another tab can show an interrupted attempt while the playing tab keeps control of its save.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.39)

---

# Grim Run — v0.19.38

Open **Visual effects** from the main menu or Pause. **Motion** and **Flashes** each follow your device’s reduced-motion preference until you choose Full or Reduced. The game remembers each choice.

Reduce motion to steady the scenery, remove particle trails and cover reverse travel with a still screen. Reduce flashes to replace screen-wide hits with edge marks and keep the Reaper at a steady opacity during protection. Boss attack lanes, target outlines and prompts stay visible. With either setting reduced, the chapter films use captioned stills you can advance with **Continue**.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.38)

---

# Grim Run — v0.19.37

Open **Sound** from the main menu, or adjust the mix in **Pause**. Sound effects and Campaign music each have their own volume and mute control. **Test mix** plays a short passage of Forest music with two Scythe swings. Your levels carry into the next session.

If the browser interrupts audio during a fight, the game pauses. Press **Resume** when you are ready. A Campaign interruption during a held joystick jump or slide preserves that move in the saved attempt.

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.37)

---

# Grim Run — v0.19.36

[Play Grim Run](https://newstandard710.github.io/grim-run/) · [Start the Forest playtest](https://newstandard710.github.io/grim-run/?playtest=forest)

The Forest playtest opens Normal Campaign and the Reliquary with a separate save. Reopening the link resumes that playtest. Play a few attempts, then open **Playtest notebook** from the main menu. It records Souls collected, revival spending, damage, the first Forest clear, and when the first permanent upgrade becomes affordable and gets purchased. Add player or device observations and use **Copy report** to share them. **Start a new participant** opens another fresh save on the same device.

---

# Grim Run — v0.19.20

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.20)

Each biome rotates five ground-slide paintings. Sixteen towering structures join the original twenty-four, from the Forest’s rooted cedar to the Ossuary aqueduct. Slide beneath the lowest solid edge.

---

# Grim Run — v0.19.19

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.19)

Each biome has three painted ground-slide obstacles. Forest roots wrap a single erratic, fossil ribs curve through a Caves reef, a glacial cornice breaks across Tundra ice, and Ashlands basalt drops into a bed of cooling columns. The Reaper slides under the projecting edge while the same structure continues behind him into the ground.

---

# Grim Run — v0.19.10

[Play Grim Run](https://newstandard710.github.io/grim-run/index.html?release=0.19.10)

The Home Bone Crawler faces left toward the Reaper. Both vendor introductions settle in three seconds, hold the full scene for five seconds, and open the vendor menu automatically. A tap, Enter, or Space opens the menu early. Reduced motion shows the settled composition from entry.

The Reaper run holds each boot in place through stance, then lifts it into the next step. Cadence follows traveled distance and Tundra powder uses the same contacts. [Implementation and validation notes](docs/home-vendor-run-release.md).

---

# Grim Run — v0.19.8 · Steady Hands

[Play Grim Run](https://newstandard710.github.io/grim-run/index.html?release=0.19.8)

The summit retrieval corrects compressed arm artwork, an elbow bend reversal during the lift, and hands bunched onto the rear stock. Uniformly scaled painted sleeves and bracers now pivot at the cloth elbow, follow one continuous bend, and meet the actual rear and forward crossbow grips. Shoulder pivots stay attached to the torso armor.

The complete 169-pose sequence retains the deep chest reach, rise, and exact one-second glowing overhead hold before ending at four seconds. [Rig calibration, timing and review](assets/cutscenes/v0197/README.md). Rollback base: v0.19.7 (`1b1408081316ddd13555c50d298933f6cb0c5bac`).

---

# Grim Run — v0.19.7 · Relics & Reckonings

[Play Grim Run](https://newstandard710.github.io/grim-run/?release=0.19.7)

Both first-vendor introductions now give the Reaper a gripped scythe, a planted walking/settling sequence and quiet breathing. The accepted Angel and Devil paintings articulate their shoulders, cloak and hood, turning a menacing gaze down toward the Reaper near the end of the ten-second encounter.

The summit scene bends physically into the chest, grips and raises the Bone Crossbow, then ends after exactly one second overhead with a restrained glow. Dense solid poses, registered palms and a foreground chest rim keep the retrieval connected to the character and chest.

[Artwork, timing, production prompts and review](assets/cutscenes/v0197/README.md). Rollback base: v0.19.6 (`07c002ba618948228563f15d956a7a32b31b0ef6`).

---

# Grim Run — v0.19.6 · Deepening Mist

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.19.6)

Mist banks are 50% larger in both dimensions, bringing their airy upper edges toward the Reaper's hips while keeping the painted proportions and grounded base. Spacing grows with the artwork to preserve the bank overlap pattern. Both layers receive the same opacity correction, targeting the original single-layer density through standard alpha blending.

[Rendering and opacity calibration](assets/visuals/ground-fog/README.md). Gameplay, terrain and accepted source artwork are unchanged. Rollback base: v0.19.5 (`08ee4ea6f390c15f3502b2d620dcccba4196e97c`).

---

# Grim Run — v0.19.5 · Grounded Mist

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.19.5)

Fog now keeps the painting's natural wide proportions and rests against the ground. Correct alpha bounds remove the transparent gutter beneath each bank; a textured strip follows rounded hills and the continuous virtual surface over gaps. The approved opacity, two-layer order, biome colors and gameplay remain unchanged.

[Cause, correction, exports and validation](assets/visuals/ground-fog/README.md). Rollback base: v0.19.4 (`3366484519393974b03ce857ebb9a1b584a784ce`).

---

# Grim Run — v0.19.4 · Through the Mist

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.19.4)

Ground fog now passes behind and in front of the Reaper, with each layer at **50% of the former opacity**. Four softer painted mist sprites replace the outlined cloud shapes. Offset silhouettes, varied widths, gentle slope alignment and independent drift keep the banks natural while making the Reaper easier to read. Localized wisps stay anchored to terrain as the camera moves. Biome colors, heavier lower fog and continuous coverage across open gaps are retained.

[Source artwork, exact built-in Imagegen prompt and reproducible exports](assets/visuals/ground-fog/README.md). Movement, combat, terrain and collisions are unchanged. Rollback base: v0.19.3 (`557d8b0b22e29d3327eacdb7be6bd80e242c04e0`).

---

# Grim Run — v0.19.3 · The Steady Stride

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.19.3)

Running now starts at **300 px/s** and reaches **425 px/s** at 5,000m. The accepted Reaper artwork has 192 solid, registered playback frames, removing the opacity pulse and doubled silhouettes from whole-character crossfades. The mismatched contact drawing is bridged with its accepted neighbours. Cadence stays tied to actual world distance through acceleration, slow time, pause and rewind. Character scale and the rigid cutting scythe are retained.

[Movement review](assets/motion/v0180/review.html) · [Reproducible preparation and asset hashes](assets/motion/v0193/README.md). Rollback base: v0.19.2 (`0e93e56ec94ec744d6e58235e406c87ba45f724a`).

---

# Grim Run — v0.19.2 · Fluid Bat Flight

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.19.2)

The bat now uses a stable painted body with articulated wing poses instead of blending inconsistent full-body drawings. Its single flap lasts 1.6 seconds, 40% slower than before, with 96 closely spaced poses, delayed wrist motion and a folded return stroke. Home and gameplay share the same phase mapping and displayed scale. A single solid drawing removes the opacity pulse from overlapping crossfades.

[Review at home/game sizes](assets/bat/v0192/review.html) · [Rig, reproducible build and exact source/runtime hashes](assets/bat/v0192/README.md). Rollback base: v0.19.1 (`6fb1afe5320d12776ab20a978bef93e6209981a7`).

---

# Grim Run — v0.19.1 · Scythe & Stride

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.19.1)

The basic cut now uses one fixed, carry-matched scythe size through windup, strike and recovery. A separate spectral swing arc supplies the previous attack reach; damage timing and collision geometry are retained. Grounded and aerial basic cuts share the same immutable weapon scale.

The accepted 24-pose run animation is unchanged, with its full sheet advanced over 752 world pixels instead of 188. This reduces playback cadence by 75% at every movement speed while preserving automatic synchronization to actual distance, acceleration, slow time and rewind. The v0.19.0 movement-speed curve is unchanged.

The [motion review](assets/motion/v0180/review.html) uses the same runtime tuning. Rollback base: v0.19.0 (`af313d437c5881ccb106ec031e9b28b94bdfe495`).

---

# Grim Run — v0.19.0 · Gravewing Ascension

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.19.0)

Carnivorous plants now face the approaching Reaper and deliver a telegraphed, proximity-triggered bite with sixteen rooted drawings and synchronized jaw collision. First Angel and Devil introductions last ten seconds and skip with any screen tap; repeat vendor menus wait until the merchant is reached.

God Mode cycles normal / half / quarter / paused world time. Running is 30% slower, accelerating from 197.4 to 325.5 through 5,000m; gaps that exceed the new base-jump range are capped conservatively. The distance-linked running gait follows automatically.

Gravewing Ascension names the Raven + Skeletal Wings combination, with a dedicated integrated ivory-bone/black-feather wing set and twelve flap/tuck drawings. It activates through the ordinary second-wing purchase, retaining the two existing power ranks and costs. The active build shows both ranks. Crossbow bolts and chain visuals are 3× larger. Brittle Bones fragments are 3× larger and move at half speed over a doubled lifetime, retaining their offscreen reach and ability effect. Two incorrect bat eye registrations are corrected without replacing its accepted wing drawings.

[Production assets, exact built-in Imagegen prompts and registration](assets/encounters/v0190/README.md). Rollback base: v0.18.0 (`d0437520bd76e53b33540243561e80e7782998eb`).

---

# Grim Run — v0.18.0

The Reaper in Motion adds 24-pose running, physical jump/landing phases, a rebuilt point-leading standard scythe cut, slower shared bat flight and rendering/frame-pacing fixes.

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.18.0) · [Review the movement](https://newstandard710.github.io/grim-run/assets/motion/v0180/review.html) · [Motion artwork and exact prompts](assets/motion/v0180/README.md)

Running follows distance traveled, so animation cadence automatically matches pace changes. Jump controls and physics remain responsive; landing recovery is interruptible. The standard cut keeps its existing action/cooldown timing and uses the same rigid blade path for art, trail and refined hit detection. Special cuts and existing powers remain available.

Rollback base: v0.17.0, `590af511776d94bbddfa4f83c1e191f90fc1e58d`. See `PROJECT_STATUS.md` for current scope and validation.

---

## v0.17.0 — Bone & Shadow

Painted combat now includes full low slide strikes, Soul Cleave, standing/sliding/airborne crossbow cycles, distinct crossbow-upgrade FX, all four enemies’ hit/defeat sequences and Reaper hurt/defeat. The Cavern Bat has a new shared sixteen-pose flight loop on the opening screen and in gameplay. Defeat views continue after combat collision ends; Reaper defeat freezes the world briefly before the established resurrection/results flow.

Vendor encounters begin on grounded shrine-floor contact. Both merchants keep the original three cards visible and crossed out after purchase, with healing and Continue in the same panel. Carnivorous plants are 3× their prior painted dimensions, Souls 2×, and Brittle Bones radiates beyond all screen edges. Existing physics, pickup ranges and plant hitboxes are preserved.

[Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.17.0). [Artwork, prompts and registration](assets/combat/v0170/README.md). Other basic movement/idle polish remains deferred.

## v0.16.0 — Beyond Death

A painted forest entrance now welcomes the Reaper and accepted enemy cast, with **Tap to Cross the Veil** leading into the main menu. All menus share locally hosted gothic headings, readable body lettering, painted stone and aged bronze frames. Main action controls are 15% larger with 15% wider gaps: Jump and Slide on the left, Shoot and Cut on the right.

Angel vendors offer separate **1 HP / 8 Gold** healing before or after their one reward purchase. **Fate’s Bargain** grants 1/2/3 vendor rerolls per run (5/10/25 Souls); **Grave Wealth** retains its existing 2/4/6 starting Gold and saved ranks; **Death Denied** costs 15 Souls once and grants one free resurrection per run. The paid 3-Soul resurrection remains available separately. Both death resurrections play the approved paused smoke formation, then the existing countdown.

Speed rises from 282 to 465 through 5,000m and holds there for the remaining route. New-game, teleport, obstacle fairness and resurrection use the same distance calculation. [Artwork, exact prompts and font licenses](assets/ui/v0160/README.md). [Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.16.0).

## v0.15.3 — Souls & Shadows

Spinning illustrated coins and softly breathing Souls are 75% larger. Soul-encounter ledges now float, with eight biome material sets. Rounded hills share one profile across art and collision. Long-rooted cut obstacles sit deeper, the legacy dark abyss backing is removed, and four material families animate when cut. Surviving abyss falls receive a smooth, paused 1.5-second smoke reformation before immediate play resumes.

Artwork, source prompts and reproducible preparation: `assets/world-polish/`, `scripts/prepare-world-polish.py`. All pickup collection rules, Soul encounter layouts, vendor sanctuaries and accepted character artwork are preserved.

# Grim Run

## v0.15.2 — Merchant Sanctuaries

Angel vendors stand on marble tile between worn columns; Devil vendors stand on red hellstone brick between ominous statues. Each decorated sanctuary extends 25m to either side, on real level ground. Enemies and hazards are excluded from the new approach and the existing 50m exit corridor. Vendor sprites and their auras are 75% larger.

The first Angel and first Devil encountered each run receive a smooth, skippable three-second introduction before selection. The shrine crossbow is smaller, attached at its stock to the Reaper’s palms, and held still for a 1.4-second glow.

[Sanctuary assets and Imagegen prompts](assets/vendors/v0152/README.md). [Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.15.2).

## v0.15.1 — Cloak Wings & Living Thorns

Wings are 50% larger and emerge beneath matching cloak folds. Brittle Bones throws visible tumbling bone fragments; the moving mountain bramble is an animated toothed carnivorous plant. The summit reward has 24 registered motion poses and a hand-following crossbow path. Foreground fog crosses abyss openings, and all six airborne bramble supports use curved organic artwork.

[Revision assets and exact generation prompts](assets/powers/revision-v2/README.md). [Play Grim Run](https://newstandard710.github.io/grim-run/?v=0.15.1).


## v0.15.0 — Wings, Powers & Summit Relic

New painted action poses animate airborne tuck and scythe combinations. Raven and Skeletal Wings have articulated cycles, with a second skeletal set for the combined loadout. All vendor powers and healing purchases receive short effects, and higher levels add subtle color accents during use.

The Bone Crossbow now comes from a snowy mountain shrine at **4,900m** in a six-second skippable scene. The **5,000m** portal keeps the acquired weapon and resumes without a second chest. Controls, attack windows, ability balance and collision geometry are preserved.

[Power art and production prompts](assets/powers/README.md). [Play Grim Run](https://newstandard710.github.io/grim-run/).


A landscape, mobile-first side-scrolling action roguelike starring the Grim Reaper.

**Current build: v0.19.8 — Steady Hands**

The jump-plus-attack brambles draw larger and have six dedicated biome sprites, including new Tundra, Caverns, and Ashlands variants. Each has a unique darkened cliff tether behind the ground. Both rare jump-plus-tuck gates draw larger, with their actual lower artwork aligned to the original ducking line and distinct ceiling-chain mounts behind the terrain. Angel and Demon Vendors have softly pulsing holy and sinister auras behind their figures. Collision geometry, clearance, obstacle and vendor placements, spawn rates, and mechanics remain unchanged. [Play on Android](https://newstandard710.github.io/grim-run/).

## v0.14.8 — Ground Fog and Vendors

Four irregular mist paintings form two semi-transparent ground-level fog layers in every biome, one behind the Reaper and one in front, each at half the former opacity. World-anchored variation changes each bank's silhouette, width, height, position and opacity. Mist follows the terrain and continues across open gaps without filling their collisions. Biome colors blend through existing transitions. Thin upper wisps taper above the heavier lower banks. Foreground obstacle art sits ahead of both fog layers; vendors retain their separate layer. New Angel and Demon Vendor cutouts replace their procedural silhouettes at the same existing stops. Vendor offers, timing, positions, obstacle collisions, spawns, and all mechanics are unchanged. The earlier abyss fog remains inside the gaps on its original layer.

## v0.14.7 — Slide Backdrops Across All Biomes

All 24 slide variants now have a unique painted support paired with their respective foreground obstacle. Each support follows its obstacle's material and contours, reaches into the terrain, and draws behind the ground and slide front; the Reaper and solid ducking point stay visually foremost. The three forest supports retain their v0.14.6 art, along with the forest tree, corn, and ground contact improvements. Hitboxes, slide clearance, spawn rates, placement, and mechanics are unchanged.

Ground jump and cut obstacle art keeps the terrain overlap approved in v0.14.2.

- Jump sprites display at 2.5×. Forest cuttable trees display at 3× and forest corn at 1.3× wide and 1.69× tall; other biomes retain their previous scales. Slide art retains its wide 3.25× footprint and extends into the upper visible scene from the unchanged clearance line.
- Keeps the biome-exclusive obstacle art set: three jump, slide, and cut visuals per biome, three fire visuals in each fire biome, plus the air-tuck, air-bramble, and snapping-bramble sprites.
- Obstacle selection, hitboxes, types, placements, spawn timing/rates, route progression, and gameplay RNG are unchanged. Optional sprite-load failures use a short ledge fallback for slide obstacles.
- [Obstacle art catalog](assets/obstacles/README.md) lists all skins by biome. The matching runtime metadata is in `assets/visuals/obstacle-catalog.js`.
- The playable update is ready for Android device testing. [Open the game](https://newstandard710.github.io/grim-run/).

## v0.14.1 — Obstacle Scale Pass

- Enlarged jump art to 2.5× its former display size and grounded each sprite to the existing obstacle location.
- Enlarged named tree and sapling cut art to 2×; other cuttable sprites are 1.3× taller to keep corn and similar plants proportional.
- Enlarged slide art to 3.25×, removed the old full-height pillar and rim, and aligned each sprite's lowest illustrated point with the existing slide-clearance contour. The art rotates slightly with nearby terrain.
- Gameplay collision boxes, spawn selection and rates, obstacle positions, timing, and mechanics are unchanged. Chromium checks cover all 93 skins, their display scales, ground anchors, and the slide rendering path.

## v0.14.0 — Biome Obstacle Variety

- Added 24 jump, 24 slide-under, 24 cuttable, and 15 fire sprites, plus 2 air-tuck, 3 air-bramble, and 1 snapping-bramble sprites. Assets are transparent PNGs authored at three times their intended display size and organized by biome.
- The three core visual families have three choices in each biome. Fire has three choices in Caves, Crystals, Ashlands, Lava, and Boss. Dedicated air-bramble skins use the biome's cuttable artwork where no dedicated air-bramble skin is assigned; Air Tuck art is assigned to Ashlands and Lava, and snapping bramble art is assigned to Tundra.
- Obstacle skin selection uses biome and world position only; it does not consume gameplay RNG or read gameplay variants. Existing hitboxes, obstacle placements, spawn rates, timing, movement, combat rules, and progression are unchanged.
- All 93 PNGs pass catalog, biome, uniqueness, alpha-channel, size, and decode checks. Existing gameplay regression suites pass; Chromium also checks texture loading, biome selection, and phone-size rendering. Physical Android appearance and performance remain the device playtest.
- [Open the playable update](https://newstandard710.github.io/grim-run/).

- The Reaper, Cavern Bat, Skeletal Bat, Bone Crawler and Ember Imp art are approved and enabled by default. The procedural fallback remains available if an art file fails to load.
- Approved forest, foothills, and mountain concept art now covers the full above-ground route through 5,000m.
- The Underworld now moves through caves (5,000–6,000m), crystal caverns (6,000–7,000m), skyless Ashlands (7,000–8,000m), lava (8,000–9,999m), and the lava-lit castle Boss Biome (9,999–20,000m).
- Eight biome materials cover generated terrain and foreground platforms. v0.13.5 reframes all eight ravine paintings below the rim, aligns each art top edge to its own real terrain lip, and keeps the images behind the ground. v0.13.6 adds restrained, biome-tinted fog over the ravine art and beneath real terrain. Terrain generation, the running surface, collisions, hazards, and route progression stay unchanged.
- All eight approved biome concepts remain the only background art. The old procedural sky, mountain, tree, cave, ash, and lava overlays have been removed. Image and ground materials share the gently drifting 360m crossfades; at 5,000m the portal switches directly from Tundra to Caves.
- Biome crossfades define their own easing helper, preventing an out-of-scope function error from aborting background and ground rendering at fade boundaries.
- Surface backgrounds load first. Underworld backgrounds are loaded during the portal sequence, then replace and release the Surface textures to reduce memory use on phones.
- The game wakes Phaser's frame loop when returning to the page and before pause, resume, menu, new-run, and vendor-exit transitions. A visible-page watchdog restarts Phaser if active gameplay stops receiving update heartbeats. Starting a run also resets the camera to the Reaper's starting position.
- Terrain requests for already-generated ground now return without adding more chunks; God Mode extends the world in bounded chunks beyond the pre-generated normal course.
- Normal runs still finish at 9,999m. God Mode can continue past the finish and teleport in 500m steps through 20,000m.
- v0.12.2 adds a more visible, biome-matched surface cap beneath the Reaper's feet. It follows each terrain segment's exact top profile and stops at gaps; terrain and collision geometry stay unchanged.
- v0.12.2 caches each visible terrain section's texture mask and surface cap. Material phase and biome color are anchored to the section's world position, reducing repeated per-frame drawing during play.
- v0.12.3 gives the surface cap a fading, irregular lower edge with restrained biome-specific detail while keeping its top contour fixed to the existing run surface.
- v0.12.3 anchors ground masks and abyss fills to world-space terrain bounds, restoring Crystal and Boss art at deep underworld heights without changing terrain or collisions.
- [Open the production game](https://newstandard710.github.io/grim-run/).

- [Game HTML](index.html)
- [Development status and playtest checklist](PROJECT_STATUS.md)
- [v0.9.1 rollback branch](https://github.com/newstandard710/grim-run/tree/backup/v0.9.1)
- [v0.10.2 stable fallback](https://github.com/newstandard710/grim-run/tree/backup/v0.10.2)

## v0.13.6 — Abyss Fog (current production)

- Adds one transparent painterly fog layer inside abyss openings. It uses the same jagged, sloped terrain mask as the ravine painting, sits above the painting and beneath the real ground, and drifts only a few pixels over time.
- Fog color crossfades with the matching biome across Forest, Foothills, Tundra, Caves, Crystals, Ashlands, Lava, and Boss. It leaves the walkable surface, terrain geometry, collisions, enemies, and route progression unchanged.
- Actual Chromium checks cover all eight biome openings, fog tint and mask alignment, draw order, and phone-scale screenshots. The Android build is ready for device playtesting.
- [Open the production game](https://newstandard710.github.io/grim-run/).

## v0.13.5 — Ravine Art Reframe

- Crops the upper 35% from each of the eight biome-specific abyss paintings, removing above-ground sky and moon imagery while preserving the normal biome backgrounds.
- Positions the cropped art about one Reaper head-height below each ravine rim. Both sides follow their own terrain endpoint, including sloped openings, while an irregular inset edge and an underlapping mask keep the transition covered.
- Preserves the artwork's proportions while zooming it into the gap. Terrain still draws over the image; the running surface, generated terrain, collisions, fall rules, hazards, and 9,999m finish are unchanged.
- Gameplay regressions pass, including seed 1 winning at 9,999m. Actual Chromium rendering checks cover all eight biomes, the sloped-edge case, and phone-size screenshots. Android device appearance and play-feel are ready for playtesting.
- [Open the production game](https://newstandard710.github.io/grim-run/).

## v0.13.4 — Biome-Specific Ravines

- Adds a distinct deep-abyss painting for each of the eight biomes. The art is clipped to the seeded ravine opening, widened beneath the real terrain, and crossfades with the existing biome palette.
- Removes the shared canyon/lava plates and separate procedural cliff-face band. The painted opening forms a small irregular lip, while the terrain covers the overlap and hides seams.
- Keeps terrain, collisions, hazards, route progression, and the 9,999m finish unchanged. Local gameplay regressions and the phone-size Chromium render checks pass; Android device appearance and play-feel are ready for playtesting.
- [Open the production game](https://newstandard710.github.io/grim-run/).

## v0.13.3 — Biome Cliff Edges

- Fixed the side gaps around abyss paintings by extending each backplate and its mask beneath the ground on both sides. Real terrain and cliff faces draw above the overlap.
- Added cached jagged cliff faces with a small overhang. Their rock, ice, roots, crystal, ash, and ember details change with the biome and remain visually separate from the walkable ground texture.
- Kept the collision edge and player run surface unchanged. All eight biome gaps are covered by phone-scale Chromium checks, including side overlap, lip coverage, and biome material identity.
- The eight local gameplay regression suites pass. Actual Chromium and Pages checks gate deployment; Android device play-feel remains for the playtest.
- [Open the production game](https://newstandard710.github.io/grim-run/).

## v0.13.2 — Gap-Fitted Abyss Art

- Fixed the canyon and lava openings that showed only a narrow dark slot. The prior panoramic scenes were scaled to the full screen even though the terrain mask revealed only a much narrower gap, hiding the painted cliffs.
- Added four portrait depth paintings, two rock canyon scenes and two lava scenes. Each plate is sized from its actual generated gap, centered on it, and places the painted near cliff lips at the real terrain edge.
- Keep the images behind the exact gap mask and draw terrain above them. The walls frame the opening, narrow into dark distance, and continue below the phone viewport without exposing a floor.
- Removed the previous canyon and lava depth paintings. Terrain shape, surfaces, collisions, movement, fall rules, controls, and the 9,999m finish are unchanged.
- Regression tests and actual Chromium rendering checks gate deployment; Android device play-feel remains for the playtest.
- [Open the production game](https://newstandard710.github.io/grim-run/).

## v0.13.1 — Receding Canyon Depths

- Replaced the previous repeated canyon and lava-wall treatment with four original painted depth illustrations: two rock canyon scenes and two dark lava canyon scenes.
- The canyon artwork is a background layer shown only through generated gaps. Its opening starts at the real terrain endpoints; actual ground and platform faces cover the lips and remain the foreground.
- The scenes darken and narrow into unseen distance, with irregular canyon sides and no visible floor. Their world-space masks follow the generated gaps as the camera moves.
- Lava scenes fade in with the Lava biome and continue into the Boss Biome. Old tiled canyon/lava artwork and detached lava marks are removed from the active build.
- Terrain generation, surface art, ledges, collisions, fall rules, controls, and the 9,999m finish are unchanged. Local gameplay regression checks pass; the GitHub Chromium workflow checks the new artwork before deployment.
- [Open the production game](https://newstandard710.github.io/grim-run/).

## v0.13.0 — Painted Canyon & Lava Chasms

- Added two original 768px terrain textures: layered shadowed canyon rock and fractured basalt with restrained molten seams.
- Gap art follows seeded, world-space opening shapes. Ragged rock lips meet the existing terrain profile; the walls narrow far below the phone view, with no visible canyon floor.
- Generated jump ledges and Soul-step platforms now carry irregular biome material faces below the camera. Their walkable tops, gap widths, and collision rules remain unchanged.
- The previous rectangle abyss fill, flat lava band, hard lava edge, and detached surface crack marks are removed. Lava texture fades in with the biome and remains clipped to actual gaps.
- Cached art masks stay anchored to world coordinates and are reused during camera movement. Gameplay and phone-size Chromium checks cover the existing seed 1 win and all route systems.
- [Open the production game](https://newstandard710.github.io/grim-run/).

## v0.12.0 — Biome Ground Materials

- Replaced the flat procedural ground fills with eight biome-specific materials, clipped to existing ground, slope, rubble, and platform profiles.
- Kept generated terrain, cliffs, gaps, collision, hazards, controls, and the normal 9,999m finish unchanged. Abyss fills remain visible behind open gaps.
- Fixed the Ember Imp visual check to measure the decoded atlas silhouette; the long-run regression now turns God Mode off before testing victory, and the God Mode range check covers the documented 20,000m teleport limit.

## v0.12.3 — Natural Ground & Underworld Rendering Fixes

- Replace the even-looking cap seam with a lightly varied, translucent edge and restrained biome-specific surface marks; keep the run contact contour exact.
- Extend material masks and abyss fills from each terrain section's world-space height. This prevents deep Crystal and Boss sections from being clipped by the normal screen ground line.
- Phone-scale Chromium checks pass for all eight biome materials and surface caps. Crystal and Boss backdrops show detailed imagery across all three screen sections, and both terrain and ledge faces retain their painted material.
- Gameplay regression also passes, including 300 seeded terrain cases, the seed 1 9,999m win, five complete seeded wins, and 72 God Mode teleports through 20,000m.
- No terrain generation, collision, controls, hazards, or route progression changes.

## v0.12.2 — Biome Surface & Performance Pass

- Added a readable, narrow biome-matched cap: moss and soil in Forest, gravel and stone in Foothills, frost in Tundra, layered rock in Caves, mineral color in Crystals, ash and embers in Ashlands, volcanic crust in Lava, and dark stone in the Boss Biome.
- Kept the cap entirely within the existing walkable profile. It follows slopes, rubble, and ledges, and ends at every gap and platform edge. No collision or route geometry changes.
- Cached each terrain section's material mask and surface cap instead of rebuilding them as the camera moves. Material phase and biome colors stay fixed to world position.
- GitHub Actions passed gameplay regression and phone-sized Chromium checks across all eight biomes, including surface alignment, open gaps, ledges, and cache reuse. The live GitHub Pages build is v0.12.2. Real-device Android frame rate and play feel remain for playtesting.

## v0.12.1 — Terrain Surface Pass

- World-locked non-Tundra material texture phase across visible section clipping, anchored rubble accents to the local slope, softened the concept art beneath the run lane, and replaced the hard surface stroke with a subtle biome-colored rim.
- Preserved terrain shape, collision, gaps, and abyss fills.

## Current Reaper art

- The eight-pose Reaper run cycle and the new slide and four-beat scythe attack appear in the main game. Bat wing animation and the approved standard poses remain unchanged.
- The run cycle adds a subtle 1.75px up/down bob, twice per stride, to keep the Reaper's head from appearing locked in place. This only moves the drawn sprite; it does not change its size, collision, or speed.
- The slide pose preserves the Reaper's head and torso size and is about 74px tall. Low branches are raised to a 76px opening; the 79px standing collider still hits them, so the player must slide. The existing 56×29 slide collider is unchanged.
- The scythe attack plays four drawn poses over the existing 260ms action window, with the pointed edge leading the forward sweep. Attack timing and damage remain unchanged.
- The [interactive pose preview](assets/visuals/review/character-overhaul-v2/preview.html), [Reaper dark](assets/visuals/review/character-overhaul-v2/reaper_static_pose_review_dark.jpg) and [light](assets/visuals/review/character-overhaul-v2/reaper_static_pose_review_light.jpg) sheets, and [Bat dark](assets/visuals/review/character-overhaul-v2/bat_static_pose_review_dark.jpg) and [light](assets/visuals/review/character-overhaul-v2/bat_static_pose_review_light.jpg) sheets show the poses at review scale.
- [Run-cycle review board and source image](assets/visuals/review/character-motion-cycle-v3/reaper_run_cycle_balanced_phone_scale.jpg) show the redesigned Reaper poses at phone scale. The [earlier motion-cycle review](assets/visuals/review/character-motion-cycle-v1/README.md) remains available.

## Approved Skeletal Bat art

- The eight-pose Skeletal Bat atlas is now the default after phone review. The regular Cavern Bat and Reaper remain unchanged.
- Its target visible height is about 58px, slightly larger than the regular Cavern Bat's 52px target.
- The atlas changes only the Skeletal Bat drawing. Its existing 2 HP, flight and dive behavior, telegraph timing, and collision box stay unchanged. Procedural art remains the fallback.
- [Open the current game](https://newstandard710.github.io/grim-run/).

## Approved Bone Crawler art

- The four-pose crawl cycle is approved and enabled by default. The `?enemyReview=bone-crawler` link remains available as a focused review alias.
- At 2.5× its first review size, the animated silhouette is about 85–93px high and 112–131px wide, close to a large dog beside the 120px Reaper. Its hitbox is now 95×105px, also 2.5× larger, and shares the art's ground baseline.
- The game mirrors each pose horizontally so the crawler faces right as it moves. The source PNGs remain unchanged.
- One HP, ground movement, ledge stopping, spawn schedule and attack logic remain unchanged.
- To reach a crawler quickly, use Pause → God Mode → Teleport to 5,000m, confirm, then continue until one enters view. Crawlers appear in the Underworld.
- [Open the Bone Crawler phone-review build](https://newstandard710.github.io/grim-run/?enemyReview=bone-crawler).

## Approved Ember Imp art

- The six-pose atlas is approved and enabled by default; its four running poses face right, followed by the existing fire-warning and release poses.
- The visible target is about 55px tall. The atlas shares one foot line and keeps the existing 38×42 hitbox, 2 HP, movement, 470ms warning and fireball timing unchanged.
- The warning and release are character poses; the launched fireball remains a separate effect. Missing or invalid art keeps the procedural Imp visible.
- To reach one quickly, use Pause → God Mode → Teleport to 7,500m, then continue into the Underworld until an Imp enters view.
- [Open the Ember Imp phone-review build](https://newstandard710.github.io/grim-run/?enemyReview=ember-imp).

## Enemy art

- Both ground enemies now appear with their approved sprites during regular play. Their former single-enemy and combined review links remain available.
- [Open the combined Bone Crawler and Ember Imp route](https://newstandard710.github.io/grim-run/?enemyReview=both).

## v0.10.9: Subtle Reaper Run Head Bob

- Adds a small, smooth vertical bob to the Reaper during the eight-pose run cycle so the head does not look locked in place.
- The bob is 1.75px in either direction and follows both steps of the stride. It changes only the drawn sprite; character size, collision, world speed, and the 0.67-second cycle stay unchanged.
- Chromium checks measure the bob across the complete run cycle at phone dimensions, alongside the existing rendered-pixel and registration checks.

## v0.10.8: Reaper Run Cycle Rework

- Replaced the visibly uneven run drawings with eight balanced poses. The eye and ground anchors stay registered; the torso and scythe hold steady while the legs alternate more clearly.
- The eight poses play at 12fps for the same approximately 0.67-second stride as the former twelve-pose, 18fps cycle. The 24fps experiment is removed; world speed and gameplay timing do not change.
- The new transparent runtime frames total about 233KB. Browser checks measure decoded character pixels, anchors, visible height and all eight poses on the mobile-sized game canvas.

## v0.10.7: Smoother Reaper Motion

- The damage pose now renders at the same 120px visible height as the normal Reaper, so the Reaper no longer appears to shrink when hit.
- The existing twelve-pose run cycle now plays at 24 frames per second instead of 18. The same artwork is reused; this changes only the visual cadence, not player speed or gameplay timing.
- Chromium checks measure decoded hurt/run pixels at phone gameplay scale and verify all twelve running poses. Damage rules, controls, collisions, and progression remain unchanged.

## v0.10.6: Tip-First Scythe Swing

- Corrected the first forward scythe sweep so the pointed cutting tip leads into the attack and the blunt spine trails. The Reaper pose, size, and four-beat timing remain stable.
- The previous 260ms attack timing, reach, damage, controls, slide fix, run cycle, and other art are unchanged.
- The browser check verifies the replacement PNG and captures all four swing poses at phone gameplay scale.

## v0.10.5: Reaper Action Polish

- Replaced the too-small slide drawing with a natural knee-bent pose that keeps the hood, head and torso at normal game scale. Raised low branch openings from 48px to 76px; standing still collides while the unchanged 56×29 ground-slide collider clears.
- Rebuilt the scythe strike with four distinct wind-up, sweep, impact and follow-through drawings. The sequence uses the existing 260ms action window; attack timing, reach and damage are unchanged.
- The twelve-pose run cycle, Bat art, controls and progression are unchanged. New action PNGs have transparent backgrounds and per-file size/SHA-256 checks.
- Regression and real-Chromium tests verify slide clearance, unchanged collision boxes, each scythe frame's pixels, anchors and visible movement on a phone-sized game canvas.

## v0.10.4: Sprite Motion Polish

- The illustrated Reaper now cycles through four distinct running poses, and Cavern Bats use a four-pose wing flap while flying. Jump, fall and hurt artwork is preserved.
- Replaced the flat slide silhouette with a compact 40px crouch, leaving 8px of visual margin inside the existing 48px overhead clearance. The 56×29 collision box is unchanged.
- Scythe attack now uses a cleaned pose without a second slash effect; its visible height is normalized to the standard Reaper scale to prevent an attack-only size jump.
- Startup loads 18 character textures for state poses and the new movement cycles. PNG detail is retained; the new slide and attack sources have transparent alpha.
- No gameplay mechanics, controls, progression or God Mode behavior changed. `?art=procedural` restores the v0.10.2 fallback; `?art=experimental` opens the legacy SVG art.
- Regression and Chromium smoke checks cover run/flap frame changes, ground anchors, slide clearance, fallback behavior and God Mode. Android readability and performance still need device playtesting.

## v0.10.3: Character Visual Overhaul

The approved illustrated Reaper and Cavern Bat became the default visual set, with transparent PNG poses for the Reaper's gameplay states and Bat neutral/dive states. The prior procedural presentation remains available with `?art=procedural`. The v0.10.4 update adds motion poses and corrects the slide and attack scale issues reported during playtesting.

## v0.10.2: God Mode Playtest Tools

- **Half speed:** Enable God Mode in Pause, then toggle the **0.5× SPEED** button at bottom center. Slows gameplay physics, enemy/projectile movement, cooldowns and animation to half speed. Free, unlimited and instantly toggled. Turning off God Mode restores normal speed.
- **Distance Teleport:** While God Mode is enabled, Pause displays a slider and buttons for **500m–20,000m in 500m steps**. Requires confirmation; cancelling remains paused; confirming places the Reaper on safe solid ground and resumes immediately **without a countdown**. Teleporting to 5,000m or beyond initializes the Underworld and Bone Crossbow, marks earlier vendors as passed and clears Rewind history. Skipped Souls/vendors give no rewards, and any Souls subsequently collected in a teleport-assisted test run are visual-only (not permanently banked).
- **Best-score protection:** Runs that use teleport cannot write a legitimate personal-best score.
- **Visual-art safeguard:** The v0.10.1 painted-style SVG character art is not aesthetically accepted. Until an actual illustrated frame set passes gameplay-scale art review, the older procedural Reaper and Bat are the **default**; use `?art=experimental` to opt into the rejected SVG version for A/B comparison.
- **Tests:** `tests/godmode-tools.cjs` covers 64 teleports, simulation-wide half-speed, confirmations, score safety and save preservation. Other gameplay tests and the real Chromium browser UI suite also run in CI.

**Note:** Reaper and Bat visual replacement is still in production, not included in v0.10.2. The God Mode tools are being released first so subsequent art testing can be substantially faster.

## v0.10.1: Green-square sprite hotfix

Fixes a live Android Chrome bug where the illustrated Reaper was replaced by Phaser's green missing-texture placeholder. The Phaser loader now slices sprite atlases from the actual raster image rather than passing the Phaser Texture object. Frames and sprite keys are verified before suppressing the previous procedural renderer; if art is unavailable, the game continues with the original Reaper.

A new actual Chromium smoke test (`tests/browser-visual-smoke.js`) runs in GitHub Actions and checks that the Reaper and Bat are real, nonblank Phaser sprite sheets. Use `?art=off` to force the prior renderer if diagnosing visual performance.

## v0.10.0: The Reaper Reborn

Our first major visual refresh establishes **Macabre Storybook Fantasy**, an original illustrated dark-fantasy style with strong silhouettes, bone/teal Reaper accents and moody violet bats.

- A **16-frame SVG Reaper atlas** includes five run poses, two idle poses, jump, fall, low-profile slide, scythe strikes, crossbow, hit, death and hover poses.
- An **eight-frame Cavern Bat atlas** adds wing flaps and dive frames.
- The new `assets/visuals/visual-system.js` loads and rasterizes the atlases once in Phaser, maps animation poses to existing gameplay, and pools up to 12 bats.
- Rewind animates historical art poses deterministically from its saved time and states. Scythe trails, wings and bat warnings remain tied to the original gameplay logic.
- New art does not change collision boxes, controls, power balance or saved Souls. If an asset fails, the original geometric graphics remain a fallback; optional **`?art=off`** forces fallback for comparisons.
- **[View the animation showcase](assets/visuals/showcase.html)** or see the [art guide](assets/ART_DIRECTION.md). The showcase uses the actual game SVG frame sheets.
- The other enemies and scenery still use prototype drawings pending further visual updates.

## v0.9.1: Polish & Fairness

- Rewind now **plays real snapshot history backward at 3× speed**, with tinted time-reversal effects and temporarily disabled gameplay input. Five seconds of history animates in about 1.7 seconds.
- **God Mode ignores the Rewind cooldown**, but still needs a fresh eight-second history and respects all irreversible vendor/Soul/portal boundaries.
- **Reliquary Reset All** refunds the full invested Soul cost and charges a 1-Soul fee. You must have **at least 1 unspent Soul already in your wallet**; an explicit confirmation is required, and the save is updated immediately.
- Pause → **Quit Run** now asks for confirmation before abandoning a run.
- **Bow and Jump** are 12px higher; Attack and Slide stay in place.
- **Brittle Bones** gains 50m per added level: 150 / 200 / 250 / 300m.
- Uphill **rock and fire** obstacles now require a basic-jump trajectory to be physically clearable before they can spawn; procedural hill shape and other obstacle mechanics are preserved.

## v0.9.0: Death's Reversal

**Rewind Time** is now an Angel vendor power with a dedicated upper-left control (desktop: **R**). The first level moves the run back **5 seconds** with a **60-second** cooldown; each added level increases rewind by 1 second and decreases cooldown by 5 seconds:

- Level 1: 5 seconds / 60-second cooldown
- Level 2: 6 seconds / 55-second cooldown
- Level 3: 7 seconds / 50-second cooldown
- Level 4: 8 seconds / 45-second cooldown

Rewind restores the Reaper's physics, HP, active enemy and projectile state, obstacles, gold, and the mutable terrain bridges made by Brittle Bones. Souls, vendor purchases and portal transitions are irreversible timeline boundaries; rewind cannot undo them. Rewind cooldown itself is never reversed.

**God Mode** temporarily grants max-level Rewind to facilitate tests and returns to the real level when toggled off. The button shows a history-ready or cooldown counter when Rewind is unavailable. Snapshots are collected only when the ability is active.

## v0.8.3 enemy patch

The enemy system was reworked following Android playtesting:

- Bats enter at the far-right **visible** edge and move toward the Reaper at a much slower *screen-relative* speed than the terrain, with a longer, telegraphed swoop.
- Bats spawn every **55–78m** through the Underworld, with normal bats initially and two-hit skeletal bats in late Hell.
- A separate ground-enemy schedule produces **Bone Crawlers** and later **Ember Imps** every **115–165m**, independently of bat encounters.
- Ground enemies approach more slowly and have brighter, easier-to-recognize silhouettes.
- Fixed a cleanup bug where enemies could spawn beyond the screen and be removed without ever being seen.
- Validated with 300 seeded generation checks and five instrumented simulated full runs in `tests/encounter-reliability.cjs`.

The manual Bone Crossbow, 3-Soul revival, Grave Glide and chest cutscene are unchanged.

## Controls and objective

- **Attack**: lower left, swing your scythe.
- **Bone Crossbow Fire**: upper left, appears after obtaining the crossbow at the 5,000m portal. **Manual fire**, with priority auto-aim. F on desktop.
- **Jump / Slide**: upper/lower right; sliding then jumping enables air-tuck.
- **Rewind**: upper-left when unlocked; desktop R.
- **Pause**: upper right; God Mode grants temporary fully upgraded Rewind and invulnerability.

Survive hazards, vendors and combat across procedural terrain to the 5,000m Underworld portal, collect Souls near 4,850m and 9,500m, and reach the 9,999m final gate. In God Mode, continue through the extended Boss Biome to explore its scenery through 20,000m.

## v0.8.2 changes

- **Revival:** Once per run on death, spend **3 banked Souls** (current-run collected Souls first) to recover at **3/3 HP**, keep run progress and powers, and resume after a **3-second countdown**. Decline or insufficient Souls results in ordinary game over.
- **Grave Glide:** Fourth permanent Reliquary tree, adding +0.15, +0.30 or +0.45 seconds of maximum slide duration. Levels cost 5, 10, and 25 Souls. Existing saved Souls and upgrade trees are preserved.
- **Bone Crossbow:** Replaces the Soulcaster gun's appearance and automatic firing. Open an ancient chest in a skippable portal-acquisition scene; then use the new button above Attack to manually shoot. Aiming automatically prioritizes flying enemies; Rapid Fire, Power Shot and Chain Shot still work.

## Existing gameplay

- Guaranteed 2–3 late air-tuck obstacles and reliable bat/crawler/imp spawns from v0.8.1.
- Infernal Boots provide lava reduction and timed fire shield. Devil purchases remain 2 HP for initial boots/wings and 1 HP for later levels and all crossbow upgrades.
- Three prior permanent Reliquary trees: Boneheart (3–6 starting HP), Grave Wealth (0–6 starting gold), Death's Leap (+5/+10/+15% jump height).
- Collected Souls immediately banked into browser-local storage; best score is also saved.

## Running and testing

Serve `index.html` with GitHub Pages to load the external art folders and the Phaser 3.90.0 CDN dependency. Opening a bare HTML file without the companion `assets/` folder leaves the old art fallback. This is not yet a packaged Android APK.

Regression checks (Node.js, no dependencies):

```sh
node tests/encounter-reliability.cjs
node tests/survival-crossbow.cjs
node tests/rewind.cjs
node tests/polish-fairness.cjs
node tests/visual-foundation.cjs
node tests/godmode-tools.cjs
```

The source and simulated logic tests pass; actual Android landscape playtesting is still required to validate visual presentation, input positions, and pacing.

Next: review the complete surface-to-Underworld art sequence and smooth transitions on a landscape phone, check the 5,000–6,000m crash fix, and confirm God Mode travel beyond 9,999m.
