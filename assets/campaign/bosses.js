// Portraits follow the same chapter order as the Campaign selector.
const bosses = {
  forest: ['Forest Guardian', 'Forest', 'A sapling once grew through the latch of the forest gate. When the iron rusted away, the wood stepped free on four hooves. Its oldest branches still grow in the shape of antlers. Two golden vines bind it to the gateposts. When a wanderer cuts one, the snare meant for fleeing Souls closes on its keeper.'],
  foothills: ['Stone Guardian', 'Foothills', 'The cairns along the ridge used to mark a safe road for the dead. When the first Souls fled, the stones pulled themselves out of the earth and went after them. Even now, a traveler who stands perfectly still can hear the missing cairns walking.'],
  tundra: ['Frost Crown', 'Tundra', 'The king fell through the ice long before the Reaper came north. His crown stayed on the surface. On cold nights the little wisps gather beneath it, and for a moment the lake reflects a court with no one on the throne.'],
  caves: ['Broodmother', 'Caves', 'Deep below the ridge, the Broodmother spun her first web across a crack in the ceiling. It held the mountain together for a thousand winters. Each fleeing Soul plucks a strand, and she comes down to mend the tear.'],
  crystals: ['Prism Sentinel', 'Crystals', 'A lamplighter hung a crystal lantern here to guide the dead. After centuries of catching their reflections, it began to turn toward them before they arrived. Six blades of glass now guard the last warm spark of its wick.'],
  ashlands: ['Cinder Keeper', 'Ashlands', 'When the last house on the Cinder Road burned, its keeper carried one coal from the hearth. It put the coal in an iron stove and walked until the stove learned to walk with it. Listen at any of the three hearths under the road and you can hear its little brass bell. When the bell falls silent, the coal is already on its way to the next grate.'],
  lava: ['Basalt Colossus', 'Lava', 'The oldest columns of the causeway bear a single handprint. The ferrymen said the mountain put its hand into the river to give the dead a way across. Now the hand rises to break the road. When its fingers touch stone again, the ferrymen’s path runs from knuckle to elbow and ends at the gold keystone in its shoulder.'],
  finalRealm: ['Gatekeeper', 'The Last Gate', 'For every Soul admitted, the Gatekeeper once cut a notch into the inside of its shield. When the gates were ordered shut, it turned the shield against its chest. Behind the final seal, the waiting Souls still know the sound of that blade counting them in.']
};
const chapters = Object.keys(bosses);
const el = id => document.getElementById(id);

// Older saves awarded three Souls on the first Normal clear and one per replay.
// They preserved the combined payout, but not the difficulty of every replay.
export function bossStats(chapter = {}) {
  if (chapter.bossStats) return { ...chapter.bossStats };
  let normalWins = Number(Boolean(chapter.cleared));
  let hardWins = Number(Boolean(chapter.hardCleared));
  const normalPremium = normalWins ? 2 : 0;
  // The last Normal payout also distinguishes first clears from replays.
  if (normalWins && chapter.bonus === 1) normalWins = 2;
  const wins = Math.max(normalWins + hardWins, (chapter.bonusTotal || 0) - normalPremium);
  if (!hardWins) normalWins = wins;
  else if (!normalWins || chapter.bonus === 3) hardWins = wins - normalWins;
  return { normalWins, hardWins, earlierWins: wins - normalWins - hardWins, normalLosses: 0, hardLosses: 0 };
}
function wins(stats) {
  return stats.normalWins + stats.hardWins + stats.earlierWins;
}
export function canBattle(chapter, hard, admin) {
  return admin || (wins(bossStats(chapter)) >= 2 && (!hard || chapter?.hardCleared === true));
}
export function recordBossResult(chapter, hard, won, attempt) {
  const stats = bossStats(chapter);
  const tier = hard ? 'hard' : 'normal';
  const marker = tier + 'LastResult';
  if (stats[marker] !== attempt) {
    stats[tier + (won ? 'Wins' : 'Losses')]++;
    stats[marker] = attempt;
  }
  return { ...chapter, bossStats: stats };
}
function recordLine(wins, losses) {
  return wins + (wins === 1 ? ' win · ' : ' wins · ') + losses + (losses === 1 ? ' loss' : ' losses');
}
function portrait(chapter, revealed) {
  const frame = chapters.indexOf(chapter);
  const art = document.createElement('span');
  art.className = 'boss-portrait' + (revealed ? '' : ' silhouette');
  art.setAttribute('aria-hidden', 'true');
  if (chapter === 'forest') art.classList.add('forest-portrait');
  else if (chapter === 'foothills') art.classList.add('foothills-portrait');
  else if (chapter === 'tundra') art.classList.add('tundra-portrait');
  else if (chapter === 'caves') art.classList.add('caves-portrait');
  else if (chapter === 'crystals') art.classList.add('crystals-portrait');
  else if (chapter === 'ashlands') art.classList.add('ashlands-portrait');
  else if (chapter === 'lava') art.classList.add('lava-portrait');
  else if (chapter === 'finalRealm') art.classList.add('gatehouse-portrait');
  else art.style.backgroundPosition = (frame % 4 * 100 / 3) + '% ' + (frame < 4 ? '0%' : '100%');
  return art;
}

export class BossGallery {
  constructor(campaign, progress, listen) {
    this.campaign = campaign;
    this.progress = progress;
    listen(el('boss-grid'), 'click', event => {
      const card = event.target.closest('button[data-chapter]');
      if (card) this.detail(card.dataset.chapter);
    });
    listen(el('boss-battle'), 'click', () => campaign.enter(this.selected, el('boss-hard').checked, true));
  }
  show(title) {
    const scene = this.campaign.scene;
    scene.state = 'bossMenu';
    scene.ui.setMode(scene.state);
    el('boss-title').textContent = title;
    el('boss-screen').querySelector('.modal').scrollTop = 0;
    el('boss-title').focus({preventScroll: true});
  }
  back() {
    if (this.selected) {
      const previous = this.selected;
      this.open();
      el('boss-grid').querySelector('[data-chapter="' + previous + '"]').focus();
    } else {
      this.campaign.scene.goToMenu();
      el('bosses-btn').focus();
    }
  }
  open() {
    const record = this.progress();
    this.selected = null;
    this.show('Bosses');
    el('boss-detail').hidden = true;
    const grid = el('boss-grid');
    grid.hidden = false;
    grid.replaceChildren();
    for (const chapter of chapters) {
      const [name, realm] = bosses[chapter];
      const revealed = window.GRIM_META.testSave || wins(bossStats(record[chapter])) > 0;
      const card = document.createElement('button');
      card.type = 'button';
      card.dataset.chapter = chapter;
      card.setAttribute('aria-label', revealed ? name : realm + ' · Unknown boss');
      const caption = document.createElement('strong');
      caption.textContent = revealed ? name : '???';
      card.append(portrait(chapter, revealed), caption);
      grid.append(card);
    }
    el('boss-back').textContent = 'Main menu';
  }
  detail(chapter, result = '', hard = false, notice) {
    const [name, realm, lore] = bosses[chapter];
    const record = this.progress()[chapter];
    const stats = bossStats(record), count = wins(stats);
    const admin = window.GRIM_META.testSave, revealed = admin || count > 0;
    this.selected = chapter;
    this.show(revealed ? name : '???');
    el('boss-grid').hidden = true;
    el('boss-detail').hidden = false;
    el('boss-figure').replaceChildren(portrait(chapter, revealed));
    el('boss-realm').textContent = realm;
    el('boss-lore').textContent = revealed ? lore : 'Defeat this boss to uncover its story.';
    el('boss-wins').textContent = count;
    el('boss-losses').textContent = stats.normalLosses + stats.hardLosses;
    el('boss-normal-record').textContent = recordLine(stats.normalWins, stats.normalLosses);
    el('boss-hard-record').textContent = recordLine(stats.hardWins, stats.hardLosses);
    el('boss-earlier').textContent = stats.earlierWins ? 'Earlier wins of unrecorded difficulty · ' + stats.earlierWins : '';
    el('boss-result').textContent = result;
    this.campaign.scene.ui.showLastHit('boss-last-hit',notice);
    el('boss-battle').disabled = !canBattle(record, false, admin);
    if (!el('boss-battle').disabled) window.GRIM_ACTION_AUDIO?.prepareBoss?.(chapter);
    el('boss-hard').disabled = !canBattle(record, true, admin);
    el('boss-hard').checked = hard && !el('boss-hard').disabled;
    el('boss-hint').textContent = !admin && count < 2
      ? (2 - count) + (count === 1 ? ' more win unlocks Battle.' : ' wins unlock Battle.')
      : el('boss-hard').disabled ? 'Defeat this boss in Hard Campaign to unlock Hard Mode.' : '';
    el('boss-back').textContent = 'All bosses';
  }
}
