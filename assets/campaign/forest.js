import {clearIce} from './frost-bolt.js?v=15a99760760d';
import {forgetEndingPosition, playPassage} from './passage.js?v=43e4122e46e0';
import {BossGallery, canBattle, recordBossResult} from './bosses.js?v=8e862804b3bd';
import {Gatekeeper} from './gatehouse.js?v=15750a901f98';
import {markSlabs} from './slab-ride.js?v=0d39f01353f8';
import {BasaltColossus} from './basalt-causeway.js?v=b0a73a8b1a8c';
import {CinderKeeper} from './cinder-hearth.js?v=0e7b055ec254';
import {PrismSentinel} from './prism-duel.js?v=e3dca3c0eb11';
import {Broodmother} from './brood-ambush.js?v=194c94c5f529';
import {FrostCrown} from './frost-duel.js?v=8a390179635b';
import {StoneGuardian} from './stone-pursuit.js?v=aeb68ad8ddbe';
import {gameScore, chapterTracks as tracks} from '../audio/forest-score.js?v=2f5a61014c31';
import {ForestGuardian} from './forest-hunt.js?v=8ffca24827e5';

import {validShadow,meters,margin,total} from './shadow-run.js?v=39d972975615';
import {sprints, raceScore, beats, scoreText} from './ghost-stag.js?v=8c9313177346';
import {forestRoute} from './route.js?v=a1fec4cb31df';
import {pruneRewindSlot, RewindHistoryStore} from './rewind-history.js?v=6c48d8ccc39d';

(function(scope){
  'use strict';
  const LEGACY_END=900;
  const meta=()=>scope.GRIM_META;
  const slot=chapter=>meta().saveKey('grim-run-'+chapter+'-attempt-v1');
  const attemptSlot=(chapter,hard)=>slot(hard?chapter+'-hard':chapter);
  const title=chapter=>chapter==='finalRealm'?'The Last Gate':chapter[0].toUpperCase()+chapter.slice(1);
  const difficultyButtons={forest:'campaign-primary',foothills:'campaign-secondary',tundra:'campaign-tundra',caves:'campaign-caves',crystals:'campaign-crystals',ashlands:'campaign-ashlands',lava:'campaign-lava',finalRealm:'campaign-final'};
  const supportsHard=chapter=>Object.hasOwn(difficultyButtons,chapter);
  const nextChapter={forest:'foothills',foothills:'tundra',tundra:'caves',caves:'crystals',crystals:'ashlands',ashlands:'lava',lava:'finalRealm',finalRealm:null};
  const openingKey=chapter=>meta().saveKey(chapter==='forest'?'grim-run-forest-opening-seen-v1':'grim-run-'+chapter+'-intro-seen');
  const canEnter=(chapter,record)=>Object.hasOwn(nextChapter,chapter)&&(meta().testSave||chapter==='forest'||(meta().chapterPlaytest===chapter)||
    record[chapter+'Unlocked']||Object.keys(nextChapter).some(previous=>nextChapter[previous]===chapter&&record[previous]?.cleared));
  const progress=()=>JSON.parse(localStorage.getItem(meta().CAMPAIGN_PROGRESS)||'{}');
  const MODES=new Set(['playing','countdown','dying','revive','respawning','vendorIntro','upgrade','rewinding']);
  function savedLastDamage(frame){
    if(frame.lastDamage)return frame.lastDamage;
    const notice=frame.healthNotice, observed=frame.study?.hits?.at(-1);
    if(observed)return {source:observed.source||scope.GRIM_CORE.damageName(observed.cause),
      hp:observed.hp,meters:observed.meters,...notice?.lastHit};
    // Older ordinary saves can retain a caption without an impact distance.
    const caption=/^(?:Fallen · )?([^·]+) · −(\d+) HP(?: · Boots saved 1 HP)?$/.exec(notice?.message||'');
    return caption?{source:caption[1],hp:Number(caption[2]),...notice.lastHit}:notice?.lastHit||null;
  }
  const fields=[
    'runLoadout','soulCount','runSoulsAvailable','freeLifeAvailable','freeLifeUsed','reviveUsed',
    'lastRevivePayment','lastResurrection','openingSoulClaimed','brambleSoulClaimed','rerollsRemaining',
    'lastVendorNumber','nextVendorNumber','vendorType','vendorPhase','vendorPurchased','vendorAcquiredId',
    'pendingOffers','vendorIntroMs','vendorIntroSeen','vendorMusicMs','rushCooldownMs','rushNoticeMs','rushNotice','rewindClockMs',
    'rewindSampleMs','rewindCooldownMs','rewindFlashMs','respawnMs','respawnCamera','respawnNextMode',
    'deathPoseMs','fallCount','countdownMs','goFlashMs','encounterTelemetry'
  ];
  const motionFlags=['registeredAir','registeredAirCut','forwardActive','forwardAir','forwardSwing','forwardAttack'];
  const artAssets=['forwardReady','airReady','airCutReady','cutHandoffReady','cutWeaponReady'];
  const el=id=>document.getElementById(id);
  const visible=(id,on)=>el(id).classList.toggle('hidden',!on);

  // The wallet and the exact frame containing its pickup/debit are committed in
  // one atomic write. Fold the frame into its ordinary slot before clearing the
  // recovery copy. Any interruption between those writes is safe to repeat.
  function walletJournal(){
    let record;
    try{record=JSON.parse(localStorage.getItem(meta().KEY)||'null');}catch(error){
      if(error instanceof SyntaxError)return null; // The wallet has its own legacy fallback.
      throw error;
    }
    if(!record?.forestRecovery)return null;
    const attempt=JSON.parse(record.forestRecovery);
    if(!supportsHard(attempt?.chapter))throw Error('Invalid Campaign recovery record.');
    return {record,attempt,slot:attemptSlot(attempt.chapter,attempt.difficulty==='hard')};
  }
  function recoverWallet(){
    const journal=walletJournal();
    if(!journal)return;
    const {record,attempt,slot}=journal;
    try{localStorage.setItem(slot,record.forestRecovery);}
    catch(error){
      if(error.name!=='QuotaExceededError')throw error;
      // The journal already owns the wallet and exact frame. Free expired
      // history from this slot before asking the player to free more space.
      validateAttempt(attempt,attempt.chapter,attempt.difficulty==='hard');
      pruneRewindSlot(slot,attempt);
      localStorage.setItem(slot,record.forestRecovery);
    }
    delete record.forestRecovery;
    localStorage.setItem(meta().KEY,JSON.stringify(record));
    try{localStorage.setItem(meta().LEGACY,String(record.souls));}catch(_){}
  }
  function validateAttempt(d,chapter,hard){
    if((d.difficulty==='hard')!==hard)throw Error('Unexpected difficulty in this save.');
    const supported=d.routeVersion===undefined||[1,2,3].includes(d.routeVersion)||
      (chapter==='forest'&&d.routeVersion===4)||(chapter==='tundra'&&d.routeVersion===5)||
      (chapter==='foothills'&&d.routeVersion===6)||(chapter==='crystals'&&d.routeVersion===7);
    if(!supported||d.version!==1||d.chapter!==chapter||typeof d.id!=='string'||!Number.isInteger(d.seed)||
      !MODES.has(d.mode)||!Number.isFinite(d.world?.player?.x)||!Array.isArray(d.history))
      throw Error('This '+title(chapter)+' save could not be read.');
  }
  function readAttempt(chapter,hard=false,journal=walletJournal()){
    // Opening the chapter list in a second tab must never write to the active
    // tab's attempt. Only the tab holding the Campaign lock folds the journal.
    const key=attemptSlot(chapter,hard);
    const raw=journal?.slot===key?journal.record.forestRecovery:localStorage.getItem(key);
    if(raw===null)return null;
    const d=journal?.slot===key?journal.attempt:JSON.parse(raw);
    // Completion is authoritative even if cleanup was interrupted during a menu transition.
    const campaignRecord=progress(),record=campaignRecord[chapter];
    if(meta().forestPlaytest && campaignRecord.forestStudy?.some(row=>row.id===d?.id))return null;
    if(typeof d?.id==='string'&&[hard?record?.hardAttempt:record?.attempt,
      record?.bossStats?.[hard?'hardCampaignLoss':'normalCampaignLoss']].includes(d.id))return null;
    validateAttempt(d,chapter,hard);
    return d;
  }

  class ForestCampaign {
    constructor(scene){
      this.scene=scene;
      this.pendingFeedback=[];
      this.score=gameScore;
      this.chapter='forest';
      this.encounters={forest:new ForestGuardian(this),foothills:new StoneGuardian(this),tundra:new FrostCrown(this),caves:new Broodmother(this),crystals:new PrismSentinel(this),ashlands:new CinderKeeper(this),lava:new BasaltColossus(this),finalRealm:new Gatekeeper(this)};
      this.encounter=this.encounters.forest;
      this.active=false;
      this.frozen=false;
      this.actions=[];
      const listen=(node,event,fn,options)=>{
        node.addEventListener(event,fn,options);
        scene.events.once('shutdown',()=>node.removeEventListener(event,fn,options));
      };
      this.encounters.tundra.frostline.bind(listen);
      this.encounters.caves.slice.bind(listen);
      this.encounters.caves.sling.bind(listen);
      listen(el('stag-race'),'click',()=>this.enter('forest',this.stagHard,false,true));
      listen(el('shadow-race'),'click',()=>this.enter('forest',this.stagHard,false,true,true));
      this.gallery=new BossGallery(this,progress,listen);
      for(const [index,id] of Object.values(difficultyButtons).entries())
        listen(el(id),'click',()=>this.actions[index]?.());
      for(const chapter of Object.keys(difficultyButtons))
        listen(el(chapter+'-difficulty'),'change',()=>this.selectDifficulty(chapter));
      listen(el('campaign-save-menu'),'click',()=>{
        if(this.rematch){this.leaveRematch();return;}
        if(!this.active||!this.save())return;
        this.release();
        scene.goToMenu();
      });
      listen(el('campaign-story-replay'),'click',()=>this.playStory(false,()=>this.chapters()));
      listen(el('campaign-ending-replay'),'click',()=>{
        const clear=progress().finalRealm;
        if(!clear?.cleared&&!clear?.hardCleared)return;
        const hard=Boolean(clear.hardAttempt && (clear.lastClearSouls?.attempt===clear.hardAttempt||!clear.attempt));
        this.playEnding(hard?clear.hardAttempt:clear.attempt,hard,true);
      });
      listen(el('forest-story-skip'),'click',()=>this.finishStory?.());
      const suspend=()=>{
        if(this.suspendEnding){this.suspendEnding();return true;}
        this.finishStory?.();
        if(!this.active)return false;
        if(this.frozen&&scene.state==='campaignMenu')return true;
        if(this.guardian?.phase!=='cleared'&&scene.state!=='paused')this.pause();
        return true;
      };
      scene.ui.actions.suspendCampaign=suspend;
      listen(document,'visibilitychange',()=>{if(!document.hidden)this.resumeEnding?.();});
      listen(scope,'pageshow',()=>{if(!document.hidden)this.resumeEnding?.();});
      listen(scope,'focus',()=>this.resumeEnding?.());
      // Button actions can happen between simulation frames (including a
      // purchase, a paid revival or the beginning of a jump).
      const a=scene.ui.actions;
      for(const name of ['jump','jumpEnd','slideStart','slideEnd','attack','fireCrossbow','rush','rewind',
        'chooseUpgrade','reroll','heal','declineDeal','leaveVendor','finishVendorIntro','revive','declineRevive']){
        const perform=a[name];
        a[name]=(...args)=>{
          if(this.active&&this.frozen)return;
          // Touch IDs do not survive a closed tab. Let the first matching
          // press reconnect to a held jump/slide without spending another use.
          if(this.active&&this.reconnect?.delete(name)){
            if(name==='jump'&&scene.player.jumpHeld&&!scene.player.grounded)return;
            if(name==='slideStart'&&scene.player.holdSlide)return;
          }
          const value=perform(...args);
          if(this.active)this.save();
          return value;
        };
      }
      scene.ui.holdActions={jump:[a.jump,a.jumpEnd],slide:[a.slideStart,a.slideEnd]};
      scene.events.once('shutdown',()=>{
        this.stopStory?.();
        this.release();
      });
    }
    syncScore(mode){
      if(this.showingVictory&&(mode==='campaignMenu'||mode==='forestStory')){
        // An ending replay can open directly from Chapters before its film is ready.
        if(this.score.section==='title')this.score.select(null);
        return;
      }
      if(mode==='forestStory'||(mode==='campaignMenu'&&!this.active)){this.score.select('title');return;}
      if(!this.active||this.frozen||mode!=='playing'){this.score.select(null);return;}
      const b=this.guardian;
      if(b?.phase==='fall'||b?.phase==='cleared')this.score.select('victory',b.ms/1000);
      else if(b)this.score.select(tracks[this.chapter][1],this.scene.elapsed-(b.musicStart??this.scene.elapsed),b.overhaul?this.encounter.tier(b):0);
      else this.score.select(tracks[this.chapter][0],this.scene.elapsed);
    }
    playStory(ending,done,chapter='forest',attempt){
      const passage=({finalRealm:'souls-crossing',lava:'final-realm-passage',ashlands:'lava-passage',crystals:'ashlands-passage'})[chapter]
        || (ending?'passage-open':'passage-sealed');
      const caption=chapter==='finalRealm'?'The Reaper steps aside. Freed Souls cross the open gate.':chapter==='lava'?'Beyond the cooling river, the gates of the final realm appear.':chapter==='ashlands'?'The last coals blow across the ash and reveal a river of lava.':chapter==='crystals'?'A seam of ember light opens through the crystals onto the Ashlands.':ending
        ? 'The roots part. Escaped Souls climb into the Foothills.'
        : 'Escaped Souls slip past tangled roots before the passage closes.';
      playPassage(this,passage,caption,done,attempt);
    }
    screen(title,detail,primary,secondary,back){
      const s=this.scene;
      s.state='campaignMenu';s.ui.setMode('campaignMenu');
      visible('campaign-primary',true);
      el('campaign-title').textContent=title;el('campaign-detail').textContent=detail;
      visible('campaign-souls',false);visible('stag-race',false);visible('shadow-race',false);
      el('campaign-title').parentElement.classList.remove('stag-clear');
      el('campaign-detail').classList.remove('shadow-result');
      visible('campaign-ending-replay',false);
      visible('campaign-story-replay',false);visible('campaign-tundra',false);visible('campaign-caves',false);visible('campaign-crystals',false);visible('campaign-ashlands',false);visible('campaign-lava',false);visible('campaign-final',false);
      this.actions=[primary[1],secondary?.[1]];
      this.back=back;
      for(const chapter of Object.keys(difficultyButtons))visible(chapter+'-difficulty',false);
      el('campaign-primary').textContent=primary[0];
      el('campaign-secondary').textContent=secondary?.[0]||'';
      el('campaign-secondary').disabled=!secondary?.[1];
      visible('campaign-secondary',Boolean(secondary));visible('campaign-back',Boolean(back));
      el('campaign-title').focus({preventScroll:true});
    }
    chapters(){
      try{
        const record=progress(),foothills=canEnter('foothills',record);
        if(record.finalRealm?.endingPending){
          const hard=record.finalRealm.endingPending==='hard';
          this.playEnding(hard?record.finalRealm.hardAttempt:record.finalRealm.attempt,hard);
          return;
        }
        const savedLabel=(chapter,fresh,replay)=>{
          try{
            const saved=readAttempt(chapter);
            if(chapter==='forest'&&saved?.shadow)return 'RESUME FOREST · SHADOW';
            if(chapter==='forest'&&saved?.stag)return 'RESUME FOREST · STAG RACE';
            return saved?'RESUME '+title(chapter).toUpperCase():record[chapter]?.cleared?replay:fresh;
          }
          catch{return 'OPEN '+title(chapter).toUpperCase()+' SAVE';}
        };
        const forest=savedLabel('forest','START FOREST','REPLAY FOREST');
        const tundra=canEnter('tundra',record);
        const caves=canEnter('caves',record);
        const crystals=canEnter('crystals',record),ashlands=canEnter('ashlands',record),lava=canEnter('lava',record);
        const detail=meta().chapterPlaytest?title(meta().chapterPlaytest)+' playtest · Separate save.':meta().testSave?'Test save · Choose any playable chapter.':record.finalRealm?.cleared?'Campaign Complete · The Souls have crossed. Replay any unlocked chapter.':canEnter('finalRealm',record)?'Lava cleared. The Last Gate is unlocked.':lava?'Ashlands cleared. Lava is unlocked. Cross the cooling basalt.':ashlands?'Crystals cleared. Ashlands is unlocked. Follow the embers.':crystals?'Caves cleared. Crystals is unlocked. Follow the light.':caves?'Tundra cleared. Caves is unlocked. Follow the silk underground.':tundra?'Foothills cleared. Tundra is unlocked. Cross the ice field.':
          foothills?'Foothills is unlocked. '+(record.forest?.cleared?'Forest Hard is available for replay.':'Follow the Souls up the ridge.'):'A guardian keeps watch at the edge of the woods.';
        this.screen('CAMPAIGN',detail,[forest,()=>this.enter('forest')],
          foothills?[savedLabel('foothills','START FOOTHILLS','REPLAY FOOTHILLS'),()=>this.enter('foothills')]:
            ['FOOTHILLS · LOCKED',null],()=>this.scene.closeCampaignMenu());
        const final=canEnter('finalRealm',record);
        visible('campaign-final',lava||final);
        el('campaign-final').disabled=!final;
        el('campaign-final').textContent=final?savedLabel('finalRealm','START THE LAST GATE','REPLAY THE LAST GATE'):'THE LAST GATE · LOCKED';
        visible('campaign-lava',ashlands||lava);
        el('campaign-lava').disabled=!lava;
        el('campaign-lava').textContent=lava?savedLabel('lava','START LAVA','REPLAY LAVA'):'LAVA · LOCKED';
        visible('campaign-ashlands',crystals||ashlands);
        el('campaign-ashlands').disabled=!ashlands;
        el('campaign-ashlands').textContent=ashlands?savedLabel('ashlands','START ASHLANDS','REPLAY ASHLANDS'):'ASHLANDS · LOCKED';
        visible('campaign-crystals',caves||crystals);
        el('campaign-crystals').disabled=!crystals;
        el('campaign-crystals').textContent=crystals?savedLabel('crystals','START CRYSTALS','REPLAY CRYSTALS'):'CRYSTALS · LOCKED';
        visible('campaign-caves',tundra||caves);
        el('campaign-caves').disabled=!caves;
        el('campaign-caves').textContent=caves?savedLabel('caves','START CAVES','REPLAY CAVES'):'CAVES · LOCKED';
        visible('campaign-tundra',foothills||meta().tundraPlaytest);
        el('campaign-tundra').disabled=!tundra;
        el('campaign-tundra').textContent=tundra?savedLabel('tundra','START TUNDRA','REPLAY TUNDRA'):'TUNDRA · LOCKED';
        this.normalLabels={forest,foothills:el('campaign-secondary').textContent,tundra:el('campaign-tundra').textContent,caves:el('campaign-caves').textContent,crystals:el('campaign-crystals').textContent,ashlands:el('campaign-ashlands').textContent,lava:el('campaign-lava').textContent,finalRealm:el('campaign-final').textContent};
        this.offerStag(false,forest,record);
        this.actions[2]=()=>this.enter('tundra');
        this.actions[3]=()=>this.enter('caves');
        this.actions[4]=()=>this.enter('crystals');
        this.actions[5]=()=>this.enter('ashlands');
        this.actions[6]=()=>this.enter('lava');
        this.actions[7]=()=>this.enter('finalRealm');
        for(const chapter of Object.keys(difficultyButtons)){
          if(!record[chapter]?.cleared&&!meta().testSave)continue;
          visible(chapter+'-difficulty',true);
          el(chapter+'-difficulty').querySelector('[value="normal"]').checked=true;
          el(chapter+'-hard-mark').textContent=record[chapter]?.hardCleared?' · Cleared':'';
          this.selectDifficulty(chapter);
        }
        if(meta().chapterPlaytest){
          for(const [chapter,button] of Object.entries(difficultyButtons)){
            if(chapter!==meta().chapterPlaytest){visible(button,false);visible(chapter+'-difficulty',false);}
          }
        }
        if(meta().forestPlaytest){
          for(const [chapter,button] of Object.entries(difficultyButtons)){
            if(chapter!=='forest')visible(button,false);
            visible(chapter+'-difficulty',false);
          }
        }
        visible('campaign-ending-replay',!meta().forestPlaytest && Boolean(record.finalRealm?.cleared||record.finalRealm?.hardCleared));
        visible('campaign-story-replay',Boolean(forest.startsWith('RESUME FOREST')||record.forest?.cleared||record.foothillsUnlocked||this.openingSeen||localStorage.getItem(openingKey('forest'))==='1'));
      }catch(e){this.unreadable(e);}
    }
    offerStag(hard,label,record){
      const route=meta().forestPlaytest&&new URLSearchParams(scope.location.search).get('route');
      const available=!(route&&['classic','trail','canopy','gale'].includes(route))&&
        (!meta().chapterPlaytest||meta().chapterPlaytest==='forest')&&
        !label.startsWith('RESUME')&&!label.startsWith('OPEN');
      visible('stag-race',available);
      const rival=record.forest?.shadowBest?.[hard?'hard':'normal'];
      const hasShadow=available&&route!=='stag'&&route!=='root'&&validShadow(rival?.legs,sprints);
      visible('shadow-race',hasShadow);
      if(!available)return;
      if(hasShadow){
        el('shadow-title').textContent='RACE YOUR SHADOW'+(hard?' · HARD':'');
        el('shadow-guide').textContent='Beat '+meters(total(rival.legs))+' of boost over 3 sprints';
      }
      this.stagHard=hard;
      const best=record.forest?.stagBest?.[hard?'hard':'normal'];
      el('stag-title').textContent='RACE THE STAG'+(hard?' · HARD':'');
      el('stag-guide').textContent=best?'Forest best · '+scoreText(best):'Forest · Win 2 of 3. Cut bells for speed.';
      if(!hasShadow&&route!=='root'&&route!=='stag')el('stag-guide').textContent=best?
        'Best '+scoreText(best)+' · Clear to race yourself':'Win 2 of 3 flags. Clear to race yourself.';
    }
    selectDifficulty(chapter){
      const hard=el(chapter+'-hard').checked;
      let label=this.normalLabels[chapter];
      if(hard){
        const name=title(chapter).toUpperCase()+' HARD';
        try{
          const saved=readAttempt(chapter,true);
          label=(saved?'RESUME ':'PLAY ')+name+(saved?.shadow?' · SHADOW':saved?.stag?' · STAG RACE':'');
        }
        catch{label='OPEN '+name+' SAVE';}
      }
      if(chapter==='forest')this.offerStag(hard,label,progress());
      const button=difficultyButtons[chapter];
      el(button).textContent=label;
      this.actions[Object.values(difficultyButtons).indexOf(button)]=()=>this.enter(chapter,hard);
    }
    unreadable(error){
      console.warn(title(this.chapter)+' save:',error.message);
      this.screen(title(this.chapter).toUpperCase()+' SAVE UNAVAILABLE','You can retry loading, or discard this attempt and keep your bank and Reliquaries.',
        ['TRY AGAIN',()=>this.chapters()],['DISCARD ATTEMPT…',()=>this.confirmDiscard()],()=>this.scene.goToMenu());
    }
    confirmDiscard(){
      this.screen('DISCARD THIS ATTEMPT?','Your next '+title(this.chapter)+' attempt will start at the beginning.',
        ['KEEP SAVE',()=>this.chapters()],['DISCARD ATTEMPT',async()=>{
          try{
            await navigator.locks.request(slot('forest'),{ifAvailable:true},lock=>{
              if(!lock)throw Error('Another tab has this attempt open.');
              recoverWallet();this.endAttempt();this.chapters();
            });
          }catch(e){this.unreadable(e);}
        }]);
    }
    resetMenu(){
      this.retryForest=false;
      el('campaign-save-menu').textContent='SAVE & RETURN TO MENU';
      el('retry-btn').textContent='RUN AGAIN ↻';
      visible('campaign-save-menu',false);el('resume-btn').disabled=false;
      this.scene.ui.setTeleportChapter(null);
      el('pause-screen').removeAttribute('data-travel-locked');
    }
    async enter(chapter=this.chapter,hard=false,rematch=false,stag=false,shadow=false){
      if(this.busy||this.active)return;
      if(meta().forestPlaytest && (chapter!=='forest'||hard||rematch))return;
      if(meta().chapterPlaytest && (chapter!==meta().chapterPlaytest||rematch))return;
      const record=progress();
      const allowed=rematch?canBattle(record[chapter],hard,meta().testSave)
        :canEnter(chapter,record)&&(!hard||supportsHard(chapter)&&(record[chapter]?.cleared||meta().testSave));
      if(!Object.hasOwn(this.encounters,chapter)||!allowed)return;
      this.hard=hard;
      this.chapter=chapter;this.encounter=this.encounters[chapter];
      scope.GRIM_ACTION_AUDIO?.prepareBoss?.(chapter);
      const name=title(chapter)+(hard?' Hard':''),label=name.toUpperCase();
      this.busy=true;
      try{
        if(!navigator.locks)throw Error('Exclusive save access is unavailable.');
        await navigator.locks.request(slot('forest'),{ifAvailable:true},async lock=>{
          if(!lock){
            this.screen(label+' IS OPEN','Return to the tab with the active Campaign attempt.',
              ['TRY AGAIN',()=>this.enter(chapter,hard,rematch,stag,shadow)],['MAIN MENU',()=>this.scene.goToMenu()]);
            return;
          }
          if(rematch&&!canBattle(progress()[chapter],hard,meta().testSave)){this.gallery.detail(chapter);return;}
          recoverWallet();
          const key=attemptSlot(chapter,hard);
          const d=rematch?null:readAttempt(chapter,hard,null),s=this.scene;
          if(s.reactionLoadFailed||s.portalArtLoadFailed){s.goToMenu();return;}
          const held=new Promise(resolve=>{this.unlock=resolve;});
          try{
            s.meta=meta().load();
            this.id=d?.id||crypto.randomUUID();
            this.study=scope.GRIM_FOREST_STUDY?.begin(d,s.meta);
            this.active=true;this.rematch=rematch;this.frozen=false;this.walletDirty=false;this.retryForest=!rematch;
            this.walletJournalPending=false;
            this.rewindStore=rematch?null:new RewindHistoryStore(key,d);
            if(!rematch&&!d)pruneRewindSlot(key,null);
            this.encounter.prepare?.();
            s.frame=0;
            const trial=new URLSearchParams(scope.location.search);
            const classic=meta().forestPlaytest&&trial.get('route')==='classic';
            // Keep the original beam sequence, even on mid-pulse saves.
            const gallery=chapter==='crystals'&&!(meta().chapterPlaytest==='crystals'&&trial.get('route')==='classic');
            this.routeVersion=d?(d.routeVersion??1):chapter==='forest'&&!classic?4:chapter==='tundra'&&!rematch?5:chapter==='foothills'?6:gallery?7:3;
            // Keep the original response to a dodge in a suspended Gallery run.
            this.glassTwin=this.routeVersion===7&&(d?d.glassTwin===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='light'));
            // Keep pre-hook shots free, including a bolt saved during alignment.
            this.soulHook=this.glassTwin&&(d?d.soulHook===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='twin'));
            // A suspended mirror hit keeps its original recovery.
            this.prismRally=this.soulHook&&(d?d.prismRally===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='hook'));
            // Preserve the original hook on a slide in older attempts.
            this.prismSweep=this.prismRally&&(d?d.prismSweep===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='rally'));
            // Old Gallery saves keep the original sliding Cut.
            this.lightRail=this.prismSweep&&(d?d.lightRail===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='sweep'));
            // An earlier run may already have committed its standing Cut.
            this.forkedLight=this.lightRail&&(d?d.forkedLight===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='rail'));
            // Keep air cuts unchanged on suspended runs and the comparison route.
            this.facetGuard=this.forkedLight&&(d?d.facetGuard===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='fork'));
            // A suspended airborne bolt keeps the launch rules it started with.
            this.starSnare=this.facetGuard&&(d?d.starSnare===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='guard'));
            // A suspended hook keeps the original response to a second shot.
            this.shardflight=this.starSnare&&(d?d.shardflight===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='snare'));
            // A saved hook must retain the original Slide until the run ends.
            this.mirrorRelay=this.shardflight&&(d?d.mirrorRelay===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='flight'));
            // A suspended volley keeps its original standing swing.
            this.glassfall=this.mirrorRelay&&(d?d.glassfall===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='relay'));
            // Preserve the original follow-up to an open facet in suspended attempts.
            this.chainReaction=this.glassfall&&(d?d.chainReaction===true:
              !(meta().chapterPlaytest==='crystals'&&trial.get('route')==='glassfall'));
            // A stone already in flight in an older attempt is still a jump or slide.
            this.stoneSling=chapter==='foothills'&&(d?d.stoneSling===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='classic'));
            // Don't change the meaning of a Cut already pressed in a suspended climb.
            this.gravebreaker=this.stoneSling&&(d?d.gravebreaker===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='sling'));
            // Never turn a midair press in a suspended dodge into a new move.
            this.summitStrike=this.gravebreaker&&(d?d.summitStrike===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='breaker'));
            this.cairnBreak=this.summitStrike&&(d?d.cairnBreak===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='summit'));
            // A Cut during a saved rebound must keep its original meaning.
            this.orbitBreak=this.cairnBreak&&(d?d.orbitBreak===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='cairn'));
            // Slides in suspended climbs still end at the trailing edge.
            this.lodestone=this.orbitBreak&&(d?d.lodestone===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='orbit'));
            // Don't reinterpret a second Jump in a saved rebound.
            this.cliffbound=this.lodestone&&(d?d.cliffbound===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='lode'));
            // An interrupted Gravebreaker keeps its original slide and wrist opening.
            this.geodeSplit=this.cliffbound&&(d?d.geodeSplit===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='cliff'));
            // A suspended Sling shot still owns Slide until the shot has resolved.
            this.shaleTilt=this.geodeSplit&&(d?d.shaleTilt===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='geode'));
            // A Jump during an older Sling sight still takes the ordinary arc.
            this.millstone=this.shaleTilt&&(d?d.millstone===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='tilt'));
            // Slide after a wrist hit still dodges in an older pursuit.
            this.quakeClash=this.millstone&&(d?d.quakeClash===true:
              !(meta().chapterPlaytest==='foothills'&&trial.get('route')==='mill'));
            // Keep a suspended Tundra duel on its original controls.
            this.frostwheel=chapter==='tundra'&&(d?d.frostwheel===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='classic'));
            // A bolt already in flight in an older save keeps its original damage.
            this.piercingBolt=this.frostwheel&&(d?d.piercingBolt===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='wheel'));
            // A suspended duel keeps the attacks it started with.
            this.crownSaw=this.piercingBolt&&(d?d.crownSaw===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='pierce'));
            // No trail shards in a standalone rematch or a pre-Quiver save.
            this.iceQuiver=this.crownSaw&&!rematch&&(d?d.iceQuiver===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='saw'));
            // Older solo wisps and in-flight volleys keep their original inputs.
            this.snowball=this.crownSaw&&(rematch||this.iceQuiver)&&(d?d.snowball===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='quiver'));
            // A Cut in a pre-Flip save must leave the rebound shot available.
            this.frostFlip=this.snowball&&(d?d.frostFlip===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='snow'));
            // Only new runs can sweep. A saved wave keeps the original parry.
            this.iceCurl=this.frostFlip&&(d?d.iceCurl===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='flip'));
            // In suspended runs an aerial Cut still leaves the wisp alone.
            this.packHunt=this.iceCurl&&(d?d.packHunt===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='curl'));
            // A shot in a suspended run keeps its original follow-up.
            this.frostEcho=this.packHunt&&(d?d.frostEcho===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='pack'));
            // Preserve the meaning of a held blade in an older Tundra attempt.
            this.icefall=this.frostEcho&&(d?d.icefall===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='echo'));
            // Don't turn a sliding shot in a suspended run into an ice rail.
            this.frostline=this.icefall&&(d?d.frostline===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='icefall'));
            // Double taps in an older duel still wait for the Crossbow reload.
            this.polarShift=this.frostline&&(d?d.polarShift===true:
              !(meta().chapterPlaytest==='tundra'&&trial.get('route')==='line'));
            // A saved spider or anchor keeps the original projectile rules.
            this.silkDraw=chapter==='caves'&&(d?d.silkDraw===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='classic'));
            // Older fights can resume underneath a committed dive.
            this.crossStitch=this.silkDraw&&(d?d.crossStitch===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='silk'));
            // A suspended spider keeps its original follow-up, even on a new URL.
            this.echoFlock=this.crossStitch&&!rematch&&(d?d.echoFlock===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='stitch'));
            // An airborne save must not acquire a new landing surface on resume.
            this.broodRider=this.crossStitch&&(this.echoFlock||rematch)&&(d?d.broodRider===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='echo'));
            // A saved pin retains the choices available when the fight began.
            this.fangShot=this.broodRider&&(d?d.fangShot===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='rider'));
            // Keep the original meaning of a sliding swing across a suspended run.
            this.silkSwitch=this.fangShot&&(d?d.silkSwitch===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='fang'));
            // Don't change a fleeing bat or a stalk in a suspended fight.
            this.batRecall=this.silkSwitch&&(d?d.batRecall===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='switch'));
            // Older dodges and stalking attacks keep their original follow-ups.
            this.silkSlice=this.batRecall&&(d?d.silkSlice===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='recall'));
            // A standing bolt in a suspended descent keeps its original target.
            this.twinWings=this.silkSlice&&(d?d.twinWings===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='slice'));
            // Preserve the air swing that was available when the attempt started.
            this.silkSpool=this.twinWings&&(d?d.silkSpool===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='wings'));
            // A saved roll keeps its original follow-up on Cut.
            this.silkSling=this.silkSpool&&(d?d.silkSling===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='spool'));
            // Pinned queens in suspended fights keep the previous bow target.
            this.blindside=this.silkSling&&(d?d.blindside===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='sling'));
            // Preserve the meaning of a post-slide shot on suspended descents.
            this.silkSpring=this.blindside&&(d?d.silkSpring===true:
              !(meta().chapterPlaytest==='caves'&&trial.get('route')==='blindside'));
            // A pre-Backdraft jump or furnace fight keeps its original shots.
            this.backdraft=chapter==='ashlands'&&(d?d.backdraft===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='classic'));
            // A suspended throw keeps the Scythe rules it started with.
            this.coalJuggle=this.backdraft&&(d?d.coalJuggle===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='draft'));
            // Lock slide shots to the rules in effect when the attempt began.
            this.frostBolt=this.coalJuggle&&(d?d.frostBolt===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='juggle'));
            // An older quenched core remains a Scythe target only.
            this.furnacePin=this.frostBolt&&(d?d.furnacePin===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='frost'));
            // Older sliding catches still deal two damage at the grate.
            this.wildfire=this.furnacePin&&(d?d.wildfire===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='pin'));
            this.bankShot=this.wildfire&&(d?d.bankShot===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='wildfire'));
            // A saved standing Cut near the Keeper must keep its original target.
            this.ashBurrow=this.bankShot&&(d?d.ashBurrow===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='bank'));
            this.cinderSkip=this.ashBurrow&&(d?d.cinderSkip===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='burrow'));
            // Previously saved aerial shots still quench the coal.
            this.skyfire=this.cinderSkip&&(d?d.skyfire===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='skip'));
            // Do not redirect a Cut in a previously suspended quench.
            this.ravenGuard=this.skyfire&&(d?d.ravenGuard===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='skyfire'));
            // Keep the old airborne swing on a previously suspended approach.
            this.fireline=this.ravenGuard&&(d?d.fireline===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='ravens'));
            // A second shot in an older save must still pass through the open furnace.
            this.cinderVise=this.fireline&&(d?d.cinderVise===true:
              !(meta().chapterPlaytest==='ashlands'&&trial.get('route')==='fireline'));
            // Preserve the original crossing for an attempt saved before Slab Ride.
            this.slabRide=chapter==='lava'&&(d?d.slabRide===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='classic'));
            // The route is locked for the entire attempt, even mid-swing.
            this.faultLine=this.slabRide&&(d?d.faultLine===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='slab'));
            // A suspended causeway keeps the landing rules it started with.
            this.deathKnell=this.faultLine&&(d?d.deathKnell===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='fault'));
            // A saved approach to the hand keeps its original landing rules.
            this.anvilRun=this.deathKnell&&(d?d.anvilRun===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='knell'));
            // Resume a pre-wheel crossing with its original release rules.
            this.forgeWheel=this.anvilRun&&(d?d.forgeWheel===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='anvil'));
            // A suspended ride keeps the old free shot over the split.
            this.chainHaul=this.forgeWheel&&(d?d.chainHaul===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='wheel'));
            // Keep the original sliding Cut on attempts from before Basalt Stack.
            this.basaltStack=this.chainHaul&&(d?d.basaltStack===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='haul'));
            // Earlier attempts keep the ordinary bow shot near the lip.
            this.magmaVolley=this.basaltStack&&(d?d.magmaVolley===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='stack'));
            // Suspended Lava runs keep the free airborne shot they began with.
            this.airburst=this.magmaVolley&&(d?d.airburst===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='volley'));
            // Sliding shots on saved approaches still fire ordinary bolts.
            this.furnaceDash=this.airburst&&(d?d.furnaceDash===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='airburst'));
            // Keep a saved shot from the arm on its original trajectory.
            this.titanFeint=this.furnaceDash&&(d?d.titanFeint===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='dash'));
            // Preserve the ordinary shot after a saved Death Knell.
            this.meteorHammer=this.titanFeint&&(d?d.meteorHammer===true:
              !(meta().chapterPlaytest==='lava'&&trial.get('route')==='titan'));
            // A saved gate keeps its original sequence, including a mid-sweep restart.
            this.bellDrop=chapter==='finalRealm'&&(d?d.bellDrop===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='classic'));
            // A suspended duel keeps the guard it started with.
            this.shieldTurn=this.bellDrop&&(d?d.shieldTurn===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='bells'));
            // A bolt already in flight in a suspended duel keeps its old target.
            this.timeFracture=this.shieldTurn&&(d?d.timeFracture===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='turn'));
            // Earlier duels keep the original sliding Cut, even mid-brace.
            this.tripwire=this.timeFracture&&(d?d.tripwire===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='fracture'));
            this.keyShuffle=this.tripwire&&(d?d.keyShuffle===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='tripwire'));
            // Do not reinterpret a sliding Cut in an interrupted gate or duel.
            this.shadowDuel=this.keyShuffle&&(d?d.shadowDuel===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='keys'));
            // Keep the old exposed seal on a suspended Last Gate attempt.
            this.ceilingRun=this.shadowDuel&&(d?d.ceilingRun===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='duel'));
            // An old seal must not turn a pending low swing into a blink.
            this.ghostStep=this.ceilingRun&&(d?d.ghostStep===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='ceiling'));
            // An interrupted warning keeps its original standing Cut and bow.
            this.bladeTheft=this.ghostStep&&(d?d.bladeTheft===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='ghost'));
            // Keep an interrupted airborne swing on its original gate rules.
            this.ironPinball=this.bladeTheft&&(d?d.ironPinball===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='theft'));
            // Keep the sliding hourglass shot on an interrupted gate.
            this.boltLadder=this.ironPinball&&(d?d.boltLadder===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='pinball'));
            // A standing shot in a suspended gate must still fire the original bolt.
            this.soulRescue=this.boltLadder&&(d?d.soulRescue===true:
              !(meta().chapterPlaytest==='finalRealm'&&trial.get('route')==='ladder'));
            this.focusEnabled=this.routeVersion===4 && (d?d.focusEnabled!==false:trial.get('tempo')!=='normal');
            // Pre-0.23 attempts have no manualFocus flag. Keep their original clock,
            // even if a different comparison link reopened the save.
            this.manualFocus=this.focusEnabled && (d?d.manualFocus===true:trial.get('tempo')!=='auto');
            // V0.23 and earlier can be saved halfway through an ordinary Gold
            // arc. Never substitute a platform for the original follow-up.
            this.canopy=this.routeVersion===4&&!rematch&&(d?d.canopy===true:
              !(meta().forestPlaytest&&trial.get('route')==='trail'));
            // Older saves keep their original jumps and boss, even on a new URL.
            this.gale=this.routeVersion===4&&(d?d.gale===true:
              rematch||this.canopy&&!(meta().forestPlaytest&&trial.get('route')==='canopy'));
            // A rescue belongs to one run. Rematches start in the glade with no companions.
            this.mothlight=this.gale&&!rematch&&(d?d.mothlight===true:
              !(meta().forestPlaytest&&trial.get('route')==='gale'));
            // An interrupted attempt always keeps the original choice of race or solo.
            this.stag=this.mothlight&&(d?d.stag===true:stag);
            // Do not introduce a second target in the middle of a saved dodge.
            this.rootRush=(rematch&&this.gale||this.mothlight)&&(d?d.rootRush===true:
              !(meta().forestPlaytest&&trial.get('route')==='stag'));
            // Keep the dodge and its reward together across saves, even when
            // a previous build was interrupted in the middle of a charge.
            this.chaseCut=this.rootRush&&(d?d.chaseCut===true:
              !(meta().forestPlaytest&&['root','shadow'].includes(trial.get('route'))));
            // Saves from Chase Cut retain their short hops, Gold lanes and split times.
            this.thornVault=this.chaseCut&&!rematch&&(d?d.thornVault===true:
              !(meta().forestPlaytest&&trial.get('route')==='chase'));
            // Keep the original pin length on older attempts, even mid-swing.
            this.heartwoodBreak=(this.thornVault||rematch&&this.chaseCut)&&(d?d.heartwoodBreak===true:
              !(meta().forestPlaytest&&trial.get('route')==='vault'));
            // A fall in a saved run keeps the rules it started with.
            this.lastThread=this.heartwoodBreak&&this.manualFocus&&!rematch&&(d?d.lastThread===true:
              !(meta().forestPlaytest&&trial.get('route')==='heartwood'));
            // Freeze the optional arches with the attempt, including older races.
            this.vineSwing=this.lastThread&&(d?d.vineSwing===true:
              !(meta().forestPlaytest&&trial.get('route')==='thread'));
            // Suspended Forest attempts keep the original slide and rolling thorn.
            this.reapingWave=(this.vineSwing||rematch&&this.heartwoodBreak)&&(d?d.reapingWave===true:
              !(meta().forestPlaytest&&trial.get('route')==='vine'));
            // Crosscut changes the second strike of a pin. Keep suspended fights intact.
            this.crosscut=this.reapingWave&&(d?d.crosscut===true:
              !(meta().forestPlaytest&&trial.get('route')==='wave'));
            // Older jumps, including interrupted races, stay on their original arc.
            this.leafSail=this.crosscut&&!rematch&&(d?d.leafSail===true:
              !(meta().forestPlaytest&&trial.get('route')==='crosscut'));
            // Keep the contact timing of an interrupted run or comparison.
            this.scytheBite=(this.leafSail||rematch&&this.crosscut)&&(d?d.scytheBite===true:
              !(meta().forestPlaytest&&trial.get('route')==='sail'));
            // A suspended run keeps its original landing and race timing.
            this.hareStep=this.scytheBite&&!rematch&&(d?d.hareStep===true:
              !(meta().forestPlaytest&&trial.get('route')==='bite'));
            // The first three collisions of an older run keep their original consequences.
            this.heartReap=this.hareStep&&(d?d.heartReap===true:
              !(meta().forestPlaytest&&trial.get('route')==='hare'));
            // Never change the release timing of a slide saved under earlier rules.
            this.closeShave=this.manualFocus&&(this.heartReap||rematch&&this.scytheBite)&&(d?d.closeShave===true:
              !(meta().forestPlaytest&&trial.get('route')==='reap'));
            // Keep the controls of a previously armed vine on suspended runs.
            this.briarBow=this.closeShave&&(d?d.briarBow===true:
              !(meta().forestPlaytest&&trial.get('route')==='shave'));
            // Only trail attempts can earn a shell to carry into the clearing.
            this.burrGuard=this.briarBow&&!rematch&&(d?d.burrGuard===true:
              !(meta().forestPlaytest&&trial.get('route')==='bow'));
            // Never turn a swing around in a suspended attempt from an older build.
            this.backcut=this.burrGuard&&(d?d.backcut===true:
              !(meta().forestPlaytest&&trial.get('route')==='guard'));
            // A log is released only on an attempt that started with Timber Kick.
            this.timberKick=this.backcut&&(d?d.timberKick===true:
              !(meta().forestPlaytest&&trial.get('route')==='backcut'));
            // An interrupted swing keeps the footwork it started with.
            this.brakeCut=(this.timberKick||rematch&&this.briarBow)&&(d?d.brakeCut===true:
              !(meta().forestPlaytest&&trial.get('route')==='timber'));
            // Rock landings must keep the physics of the original attempt.
            this.mossRun=this.brakeCut&&!rematch&&(d?d.mossRun===true:
              !(meta().forestPlaytest&&trial.get('route')==='brake'));
            // Keep a folded sail committed on attempts begun before Sail Flare.
            this.sailFlare=this.mossRun&&(d?d.sailFlare===true:
              !(meta().forestPlaytest&&trial.get('route')==='moss'));
            // Do not attach a line to a vine cut in an earlier attempt.
            this.snareSlam=(this.sailFlare||rematch&&this.brakeCut)&&(d?d.snareSlam===true:
              !(meta().forestPlaytest&&trial.get('route')==='flare'));
            // A slide saved under the old rules still jumps immediately.
            this.branchSpring=this.snareSlam&&!rematch&&(d?d.branchSpring===true:
              !(meta().forestPlaytest&&trial.get('route')==='slam'));
            // Never intercept a collision in a suspended pre-split swing.
            this.trunkSplit=this.branchSpring&&(d?d.trunkSplit===true:
              !(meta().forestPlaytest&&trial.get('route')==='spring'));
            // A shield already earned in an older run keeps its single block.
            this.shardChase=this.trunkSplit&&(d?d.shardChase===true:
              !(meta().forestPlaytest&&trial.get('route')==='split'));
            // Moths already rescued in an older run remain reserved for echoes.
            this.mothLure=this.shardChase&&(d?d.mothLure===true:
              !(meta().forestPlaytest&&trial.get('route')==='shards'));
            // A suspended chain must keep its original release and rewards.
            this.vineLash=this.mothLure&&(d?d.vineLash===true:
              !(meta().forestPlaytest&&trial.get('route')==='lure'));
            // Earlier saves keep their stored slowdown, even mid-counter.
            this.thornPendulum=(this.vineLash||rematch&&this.snareSlam)&&(d?d.thornPendulum===true:
              !(meta().forestPlaytest&&trial.get('route')==='lash'));
            // A saved airborne tuck keeps its original meaning.
            this.burrBounce=this.thornPendulum&&!rematch&&(d?d.burrBounce===true:
              !(meta().forestPlaytest&&trial.get('route')==='pendulum'));
            this.timberfall=this.burrBounce&&(d?d.timberfall===true:
              !(meta().forestPlaytest&&trial.get('route')==='bounce'));
            // A saved approach to a ravine keeps the crossing it started with.
            this.rootBridge=this.timberfall&&(d?d.rootBridge===true:
              !(meta().forestPlaytest&&trial.get('route')==='timberfall'));
            // Keep a suspended fight's original hit effects and sound.
            this.barkfall=(this.rootBridge||rematch&&this.thornPendulum)&&(d?d.barkfall===true:
              !(meta().forestPlaytest&&trial.get('route')==='bridge'));
            // Keep the original coin lanes on a suspended approach.
            this.goldBraid=this.barkfall&&!rematch&&(d?d.goldBraid===true:
              !(meta().forestPlaytest&&trial.get('route')==='barkfall'));
            // Keep the original rock collision on suspended approaches.
            this.boulderRush=this.goldBraid&&(d?d.boulderRush===true:
              !(meta().forestPlaytest&&trial.get('route')==='braid'));
            // Keep an airborne Slide in a previous save an ordinary tuck.
            this.diveSlide=this.boulderRush&&(d?d.diveSlide===true:
              !(meta().forestPlaytest&&trial.get('route')==='boulder'));
            // Preserve the passive shield on earlier runs, even mid-charge.
            this.burrRam=this.diveSlide&&(d?d.burrRam===true:
              !(meta().forestPlaytest&&trial.get('route')==='dive'));
            // A saved early Cut must still use the reach it started with.
            this.timeCast=this.burrRam&&(d?d.timeCast===true:
              !(meta().forestPlaytest&&trial.get('route')==='ram'));
            // A second tap during an older slowdown must stay a no-op.
            this.timeStep=(this.timeCast||rematch&&this.barkfall)&&(d?d.timeStep===true:
              !(meta().forestPlaytest&&trial.get('route')==='cast'));
            // An old approach must keep its original rock collision.
            this.wallKick=this.timeStep&&!rematch&&(d?d.wallKick===true:
              !(meta().forestPlaytest&&trial.get('route')==='step'));
            // A suspended Wall Kick fight keeps its decorative flowers.
            this.bloomTrap=(this.wallKick||rematch&&this.timeStep)&&(d?d.bloomTrap===true:
              !(meta().forestPlaytest&&trial.get('route')==='wall'));
            // Only new trail runs can turn a Cut into a ride.
            this.owlFlight=this.bloomTrap&&!rematch&&(d?d.owlFlight===true:
              !(meta().forestPlaytest&&trial.get('route')==='bloom'));
            // A resumed run must keep its original grounded Cut.
            this.shellSpike=this.owlFlight&&(d?d.shellSpike===true:
              !(meta().forestPlaytest&&trial.get('route')==='owl'));
            // Preserve the old low swing on resumed runs and comparison profiles.
            this.shellFlip=this.shellSpike&&(d?d.shellFlip===true:
              !(meta().forestPlaytest&&trial.get('route')==='spike'));
            // A tap still sets up Thorn Pendulum. Older saves keep that counter even on a hold.
            this.antlerLock=(this.shellFlip||rematch&&this.bloomTrap)&&(d?d.antlerLock===true:
              !(meta().forestPlaytest&&trial.get('route')==='flip'));
            // The held tether in an older save must still open Owl Flight.
            this.burrSkip=this.antlerLock&&!rematch&&(d?d.burrSkip===true:
              !(meta().forestPlaytest&&trial.get('route')==='antler'));
            // A second swing in an existing run keeps its old meaning.
            this.burrBilliards=this.burrSkip&&!this.stag&&(d?d.burrBilliards===true:
              !(meta().forestPlaytest&&trial.get('route')==='skip'));
            // A suspended Backcut keeps its original exit speed and jump.
            this.wraithLoop=this.burrBilliards&&(d?d.wraithLoop===true:
              !(meta().forestPlaytest&&trial.get('route')==='billiards'));
            // A held Chase Cut on an earlier attempt still ends at the stag.
            this.heartRun=(this.wraithLoop||this.stag&&this.burrSkip||rematch&&this.antlerLock)&&(d?d.heartRun===true:
              !(meta().forestPlaytest&&trial.get('route')==='wraith'));
            // Only fresh, full races record. Load the exact opponent from the
            // attempt, so resuming never switches to a newer personal best.
            const capture=this.stag&&this.rootRush&&(d?Array.isArray(d.recording):
              !(meta().forestPlaytest&&trial.get('route')==='root'));
            this.recording=capture?(d?.recording??[]):null;
            const target=capture&&(d?d.shadow:shadow&&progress().forest?.shadowBest?.[hard?'hard':'normal']?.legs);
            this.shadow=validShadow(target,sprints)?target:null;
            if(this.study && !d)this.study.trail=this.routeVersion!==4?'Classic route':
              this.manualFocus?'Stored slowdown':this.focusEnabled?'Automatic slowdown':'Normal speed';
            if(this.study && !d && this.canopy)this.study.trail+=this.mothlight?' · Mothlight':this.gale?' · Gale Cut':' · Canopy Run';
            if(this.study&&!d&&this.stag)this.study.trail+=this.shadow?' · Race Your Shadow':' · Ghost Stag';
            if(this.study&&!d&&this.rootRush)this.study.trail+=' · Root Rush';
            if(this.study&&!d&&this.vineSwing)this.study.trail+=' · Vine Swing';
            if(this.study&&!d&&this.reapingWave)this.study.trail+=' · Reaping Wave';
            if(this.study&&!d&&this.crosscut)this.study.trail+=' · Crosscut';
            if(this.study&&!d&&this.leafSail)this.study.trail+=' · Leaf Sail';
            if(this.study&&!d&&this.scytheBite)this.study.trail+=' · Scythe Bite';
            if(this.study&&!d&&this.hareStep)this.study.trail+=' · Hare Step';
            if(this.study&&!d&&this.heartReap)this.study.trail+=' · Heart Reap';
            if(this.study&&!d&&this.closeShave)this.study.trail+=' · Close Shave';
            if(this.study&&!d&&this.briarBow)this.study.trail+=' · Briar Bow';
            if(this.study&&!d&&this.burrGuard)this.study.trail+=' · Burr Guard';
            if(this.study&&!d&&this.backcut)this.study.trail+=' · Backcut';
            if(this.study&&!d&&this.timberKick)this.study.trail+=' · Timber Kick';
            if(this.study&&!d&&this.brakeCut)this.study.trail+=' · Brake Cut';
            if(this.study&&!d&&this.mossRun)this.study.trail+=' · Moss Run';
            if(this.study&&!d&&this.sailFlare)this.study.trail+=' · Sail Flare';
            if(this.study&&!d&&this.snareSlam)this.study.trail+=' · Snare Slam';
            if(this.study&&!d&&this.branchSpring)this.study.trail+=' · Branch Spring';
            if(this.study&&!d&&this.trunkSplit)this.study.trail+=' · Trunk Split';
            if(this.study&&!d&&this.shardChase)this.study.trail+=' · Shard Chase';
            if(this.study&&!d&&this.mothLure)this.study.trail+=' · Moth Lure';
            if(this.study&&!d&&this.vineLash)this.study.trail+=' · Vine Lash';
            if(this.study&&!d&&this.thornPendulum)this.study.trail+=' · Thorn Pendulum';
            if(this.study&&!d&&this.burrBounce)this.study.trail+=' · Burr Bounce';
            if(this.study&&!d&&this.timberfall)this.study.trail+=' · Timberfall';
            if(this.study&&!d&&this.rootBridge)this.study.trail+=' · Root Bridge';
            if(this.study&&!d&&this.barkfall)this.study.trail+=' · Barkfall';
            if(this.study&&!d&&this.goldBraid)this.study.trail+=' · Gold Braid';
            if(this.study&&!d&&this.boulderRush)this.study.trail+=' · Boulder Rush';
            if(this.study&&!d&&this.diveSlide)this.study.trail+=' · Dive Slide';
            if(this.study&&!d&&this.burrRam)this.study.trail+=' · Burr Ram';
            if(this.study&&!d&&this.timeCast)this.study.trail+=' · Time Cast';
            if(this.study&&!d&&this.timeStep)this.study.trail+=' · Time Step';
            if(this.study&&!d&&this.wallKick)this.study.trail+=' · Wall Kick';
            if(this.study&&!d&&this.bloomTrap)this.study.trail+=' · Bloom Trap';
            if(this.study&&!d&&this.owlFlight)this.study.trail+=' · Owl Flight';
            if(this.study&&!d&&this.shellSpike)this.study.trail+=' · Shell Spike';
            if(this.study&&!d&&this.shellFlip)this.study.trail+=' · Shell Flip';
            if(this.study&&!d&&this.antlerLock)this.study.trail+=' · Antler Lock';
            if(this.study&&!d&&this.burrSkip)this.study.trail+=' · Burr Skip';
            if(this.study&&!d&&this.burrBilliards)this.study.trail+=' · Burr Billiards';
            if(this.study&&!d&&this.wraithLoop)this.study.trail+=' · Wraith Loop';
            if(this.study&&!d&&this.heartRun)this.study.trail+=' · Heart Run';
            s.startRun(d?.seed);
            // Items and preplaced obstacles in later biomes never enter this chapter.
            const limit=this.entranceX+1500;
            for(const key of ['coins','souls','obstacles'])s[key]=s[key].filter(o=>o.x<limit);
            el('retry-btn').textContent=this.shadow?'RETRY SHADOW RACE':this.stag?'RETRY STAG RACE':'RETRY '+label;
            visible('campaign-save-menu',true);
            s.ui.setTeleportChapter(this.endMeters);
            if(rematch){
              el('campaign-save-menu').textContent='RETURN TO BOSS';
              if(!s.moveToDistance(this.endMeters)||!this.guardian)throw Error('Boss entrance unavailable.');
            }else if(d){
              this.openingSeen=true;this.restore(d);
              pruneRewindSlot(key,d);
              this.pause();
            }else if(this.save()){
              if(['tundra','caves','crystals','ashlands','lava','finalRealm'].includes(chapter)&&!localStorage.getItem(openingKey(chapter)))this.chapterOpening();
              if(chapter==='forest'&&!hard&&!this.openingSeen&&!progress().forest&&localStorage.getItem(openingKey('forest'))!=='1'){
                this.openingSeen=true;
                // The attempt is durable at the starting frame before the first image.
                try{localStorage.setItem(openingKey('forest'),'1');}catch{}
                this.frozen=true;this.resumeMode=s.state;
                this.playStory(false,()=>{
                  this.frozen=false;s.state=this.resumeMode;s.ui.setMode(s.state);
                  s.wakeGameLoop();
                });
              }
            }
            await held;
          }catch(e){this.release();throw e;}
        });
      }catch(e){
        if(rematch){
          this.screen('BATTLE UNAVAILABLE',e.message,['BACK TO BOSS',()=>this.gallery.detail(chapter)]);
        }else this.unreadable(e);
      }finally{this.busy=false;}
    }
    chapterOpening(){
      const s=this.scene;
      const lava=this.chapter==='lava',ash=this.chapter==='ashlands',crystals=this.chapter==='crystals',caves=this.chapter==='caves',sceneArt=this.chapter==='finalRealm'?'gate':lava?'lava':ash?'ash':crystals?'prism':caves?'silk':'crossbow';
      localStorage.setItem(openingKey(this.chapter),'1');
      this.resumeMode=s.state;this.frozen=true;
      const finish=()=>{
        if(this.finishStory!==finish)return;
        clearTimeout(timer);this.finishStory=null;delete el('campaign-screen').dataset[sceneArt];
        this.frozen=false;s.state=this.resumeMode;s.ui.setMode(s.state);s.wakeGameLoop();
      };
      this.finishStory=finish;
      el('campaign-screen').dataset[sceneArt]='1';
      const gateLesson=this.soulRescue?'Stand and Shoot at the third gate. Let the shades cross the chain. Cut before the hound reaches it. For a longer rescue, Shoot the hound on gold to drive it back.':
        this.boltLadder?'At the second gate, hold Slide and Shoot. Shoot again when your boots glow gold. Cut to dive or Jump to climb higher. At the Keeper, hold Down and Shoot as the doors close.':
        this.ironPinball?'Jump and Cut the hanging ball as the gate closes. Tap Cut when the dotted line turns gold. Break the outer locks before the middle. Try it as the arena doors close.':
        this.bladeTheft?'Stand and Cut when the saw turns gold. Shoot it at a branch or rock for one Gold. Save it for two at another sweep or break a Keeper seal.':
        this.ghostStep?'Dodge the sweep. Slide and Cut at the crescent. Cut again to blink through gold skulls. Wait for red to clear. At the Keeper, catch them all. Or shoot the lock.':
        this.ceilingRun?'Dodge the sweep. Stand and Cut at the mint arrow. Tap Jump to switch between ceiling and floor. Catch the diamonds. At the Keeper, Cut before shooting the lock.':
        this.shadowDuel?'Slide and Cut at the violet shadow. It copies your swings. Jump over low cuts and slide under high ones to hit the gate. Change height for more Gold.':
        this.keyShuffle?'Cut the gold key. Track the mask hiding it. Jump, stand or slide to cut that mask when the swaps stop. Try again as the arena doors close. Or dodge and shoot the seal.':
        this.tripwire?'Dodge each sweep and shoot the seal, or shoot the hourglass and Cut the marks. When the Keeper braces, hold Down and Cut. Run behind it and jump. Hold Up for the last seal.':
        this.timeFracture?'Shoot the hourglass to freeze a sweep or a raised shield. Cut every mark in any order. Stand for the line, slide for down and jump for up. Or dodge and shoot the seal.':
        this.shieldTurn?'Jump low blades and slide under high ones. Cut each link for Gold or shoot the seal. In the duel, Cut the shield ring. Push toward it, then pull back on gold.':
        this.bellDrop?'Jump low sweeps and slide under high ones. Cut a link on each dodge to drop the bell for Gold, or shoot the seal afterward.':
        'The Souls are waiting behind three gates. Jump a low sweep, slide under a high one, then shoot the seal.';
      const lavaLesson=this.meteorHammer?'Jump the split. Cut as you land, then Shoot to hook a hot stone. Cut on gold to throw it. Each turn lets you smash one more seal on the giant’s arm.':
        this.titanFeint?'Jump the splits or ride the stripes. At the giant, jump onto its hand and Shoot. Cut to punch. When the guard closes, Jump to switch height and Cut again.':
        this.furnaceDash?'Slide and Shoot before the first gap. Hold Cut to speed through green arrows. Release Cut at red crosses. Each seal you break can crack the giant’s fist.':
        this.airburst?'Jump and Shoot at the first gap. Tap Cut to fire low. Tap Cut again to burst on gold. Hold Cut for a higher arc. Try it at the giant’s fist.':
        this.magmaVolley?'Stand and Shoot at the first gap. Hold Cut to move the blade right. Release to move left. Catch the coal over the diamond. Try it against the giant’s fist.':
        this.basaltStack?'Jump or ride the stripes. At stacked bars, hold Slide and Cut before the edge. Cut again as stones overlap. Center a cut to restore the width. Ram the giant with your stack.':
        this.chainHaul?'Hold Slide at the stripes. Shoot on the slab. Release to reel in Gold. Hold Slide as red arrows hit. Cut to take your haul early or fill every slot to ram the fist.':
        this.forgeWheel?'Hold Slide at the stripes. Cut on the slab. Hold Slide to turn the guard, release on gold to catch each stone. Ram the giant’s fist with your catch. Or jump the split.':
        this.anvilRun?'Jump the split and Cut on landing. At the giant, jump onto the hand or slide under it. Jump from each lit strip to smash the rivets overhead.':
        this.deathKnell?'Jump the split. Tap Cut as your boots land to burst the cinders. Hit gold for a double ring. Do it at the giant, then jump onto its hand.':
        this.faultLine?'Jump or hold Slide at the stripes. Release on gold to ram the fist. At the giant, Cut the brace to raise a ramp. Slide under the fist and Cut the heart.':
        this.slabRide?'Jump the fracture or hold Slide at a striped edge. Release Slide in the gold band to earn Gold. Ram the giant’s fist the same way.':
        'The crust splits from the near edge. Jump the fracture and land on solid basalt.';
      const ashLesson=this.cinderVise?'Jump and Cut at the first ember. At the Keeper, shoot the coal, then the open furnace. Stand on the plate. Cut on gold or wait and switch sides.':
        this.fireline?'Jump and Cut at the first ember. Hold Cut to lift the coal. Jump to lift your end. Catch both masks on the line. Try it when the Keeper’s coal lands.':
        this.ravenGuard?'Stand and Shoot the first ember. Cut to call ravens. Point the stick at each dive and Cut on gold. Watch for a turn. Try it on the Keeper’s throw.':
        this.skyfire?'Jump and Shoot the first ember. Shoot a gold mask as you fall to bounce back up. Break the key to open the red shield. Try it on the Keeper’s throw.':
        this.cinderSkip?'Cut the hanging chain after the first gap. Jump on gold. Tap under a red bar and hold for two coals. Jump and Cut as the Keeper winds up to steal its chain.':
        this.ashBurrow?'Cut the diamond after the first rock. Hold Slide to dig for Gold. Release for air and dive again. Cut as the Keeper winds up to dig for fire.':
        this.bankShot?'Slide and Cut at the ember. Tap Cut to bank the shot off the rails. Shoot when the skulls turn gold. Try it as the Keeper winds up.':
        this.wildfire?'Stand and cut the gold fuse. Shoot when the firepots link. At the Keeper, slide and cut the coal on its grate. Stand for a quick hit or jump the blast.':
        this.furnacePin?'Slide and shoot at snowflakes. Jump the ice for Gold. Stand to shoot the Keeper’s coal. Slide into the core, then shoot at the lit grate. Kick across center for double damage.':
        this.frostBolt?'Slide and Shoot at a snowflake to freeze the ember. Jump over the ice for Gold. Jump again on its return. Try it on the Keeper’s throw.':
        this.coalJuggle?'Shoot an ember or jump it. Shoot down at a blue vent and cut the crown for Gold. At the Keeper, cut the flying coal and chase it to each grate.':
        this.backdraft?'Shoot early to quench an ember. At a blue ring, jump and shoot down as it erupts. Ride the blast and cut the crown for Gold.':
        'An ember moves beneath the ash. Shoot it, or jump as the ring at your feet closes.';
      const crystalLesson=this.chainReaction?'Jump low beams and slide under high ones. Shoot twice after dodging. Cut on gold to start a chain. Shoot once to hold a blast, then Cut to release it.':
        this.glassfall?'Jump low beams and slide under high ones. Stand and Cut the chain after a dodge. Cut to swing right or Shoot to swing left. Cut again when the path turns gold.':
        this.mirrorRelay?'Stand and Shoot at the brackets, then tap Slide. Cut to turn the gold mirror. Shoot to tilt violet mirrors. Keep the beam on each gem until it breaks.':
        this.shardflight?'Stand and Shoot at the brackets. Once hooked, Shoot again. Steer the shard through gems. Cut to return early. Avoid red saws at the Sentinel.':
        this.starSnare?'Jump and Shoot at the brackets. Tap Cut to pin each moving corner around the diamonds. Keep the red X out. Shoot to undo a pin. Try it on the Sentinel.':
        this.facetGuard?'Jump and Cut at a bracketed lantern to raise a shield. Match the shape on the right to the incoming shot. Shoot brings the top stone forward. Cut brings the bottom one forward. Try it on the Sentinel.':
        this.forkedLight?'Stand and Cut at a bracketed lantern. Shoot when both rings turn gold to split the shard. At the next pair, keep two hits or split again. Try it on the Sentinel.':
        this.lightRail?'Slide and Cut at a bracketed lantern. Hold Slide downhill and let go at the bottom. Carry speed uphill to break glass and hit the Sentinel. Jump low beams and slide under high ones.':
        this.prismSweep?'Hold Slide and shoot a bracketed lantern. Release Slide. Hold Jump to sweep the ray up, then slide to cut low. Try it on the Sentinel. Dodge other beams by jumping or sliding.':
        this.prismRally?'Jump low beams and slide under high ones. Shoot a lantern to hook it. At the Sentinel, dodge, shoot the mirror and cut the wick. Cut the bounce, then jump and cut the lob.':
        this.soulHook?'Shoot a bracketed lantern to pull it close. Cut low for one Gold or jump and Cut high for two. If it slips away, jump low beams and slide under high ones.':
        this.glassTwin?'Jump low beams and slide under high ones. A glass blade stays where you dodged. Switch height and Cut to strike together, or Shoot the open facet.':
        this.routeVersion===7?'Jump low beams or slide under high ones. To steal either beam, stand and tap Cut at the gold diamond. Shoot it back or risk a second catch.':
        'A line of light crosses the gallery. Jump a low beam. Slide beneath a high one.';
      const silkLesson=this.silkSpring?'Slide past a spider, then Shoot. Tap Jump when the web dips to bounce higher. Skip a tap to go lower. Shoot the ceiling knot, then Shoot again when the queen lands.':
        this.blindside?'Slide under spiders. Dodge the queen’s dive, then Shoot her eye. Stand still in the red light. Run behind her and Cut on gold.':
        this.silkSling?'Slide and Shoot the first spider. Cut to catch it. Pull down and left, then release through the gold eggs. Hit them all to keep the roll.':
        this.silkSpool?'Slide under spiders. At the nest, jump and Cut on the landing mark. Circle the stick to wrap the queen. Cut again before the ring empties.':
        this.twinWings?'Stand and Shoot a marked spider. Hold Cut to spread the bats through gold rings. Release to fold them in. Shoot as the queen stalks.':
        this.silkSlice?'Slide under the spider. Cut just after you pass. Swipe through gold and avoid red, or tap Cut to aim each end. Down + Cut as the queen stalks.':
        this.batRecall?'Cut the spider, then Cut again at the fleeing bat. Remember the signs. When they hide, repeat them with Cut and Shoot. Cut as the queen stalks.':
        this.silkSwitch?'Slide and Cut the low loop. Jump to swap places. Take Gold and let the spider catch flies. In the nest, use Down + Cut, then flick Up to swap.':
        this.fangShot?'Cut spiders. Shoot fleeing bats and cut divers. In the nest, shoot the knot and cut the belly. Run to the fang and press Down. Aim with your feet.':
        this.broodRider?'Cut the spider. Shoot fleeing bats and cut divers. In the nest, jump onto the pinned queen. Lean with her, then Cut before she throws you.':
        this.echoFlock?'Cut a spider under bats. Shoot fleeing bats and cut diving ones. Slide and shoot to roll the spider instead. In the nest, cut the web and run to a peg.':
        this.crossStitch?'Slide and shoot a spider into a rock. In the nest, cut the web and run to a peg. Cross back for a second hit.':
        this.silkDraw?'Slide and tap Shoot to roll a spider into a rock. In the nest, hold Down and shoot to pull the queen onto her eggs.':
        'A thread trembles in the still air. Something above you lets go.';
      this.screen(this.chapter==='finalRealm'?'THE LAST GATE':lava?'THE BASALT CAUSEWAY':ash?'THE CINDER ROAD':crystals?'THE GLASS GALLERY':caves?'BENEATH THE SILK':this.frostline?'FROSTLINE':this.icefall?'ICEFALL':this.frostEcho?'FROST ECHO':this.packHunt?'PACK HUNT':this.iceCurl?'ICE CURL':this.frostFlip?'FROST FLIP':this.snowball?'SNOWBALL':this.iceQuiver?'ICE QUIVER':this.piercingBolt?'PIERCING BOLT':this.frostwheel?'FROSTWHEEL':'THE BONE CROSSBOW',this.chapter==='finalRealm'?gateLesson:lava?lavaLesson:ash?ashLesson:crystals?crystalLesson:caves?silkLesson:this.frostline?'Hold Slide and Shoot the first wisp. Trace the gold rings from left to right, or tap Jump for high and Slide for low. Cut one red shell per ride. Try it on the Crown’s wisp.':this.icefall?'Hold Cut at the second lone wisp. Grow an ice spire. Release on gold to topple it. A hit plants the next spire. At the Crown’s open heart, hold Slide and Cut.':this.frostEcho?'Shoot the first wisp, then Cut to bind it. Hold Jump. The wisp copies you a beat later. Cut when the line through a skull turns gold. Try it after shooting the Crown’s heart.':this.packHunt?'Jump and Cut at the first wisp. Jump sends the wolf. Cut sends the blade. Send the farther one first, then the other on gold. Try it as the Crown throws a wave.':this.iceCurl?'Slide and hold Cut at the first wisp. Release Cut when the diamond turns gold. Try the same move as the Crown throws a wave.':this.frostFlip?'Shoot one twin. Dodge the other, then hold Cut on the rebound. Release when your boots point down into gold. Try it after shooting the Crown’s wisp.':this.snowball?'Cut at a lone wisp to roll snow. Shoot for Gold or Cut away layers to fit under ice and grow. At the Crown, Cut as the wave flies.':this.iceQuiver?'Shoot one twin. Stand and Cut on gold to store ice, or dodge and shoot again for Gold. Shoot the Crown’s open heart to fire your shards.':this.crownSaw?'Shoot through gold diamonds. Cut low then Jump to catch twins. At the Crown, dodge and hold Cut. Release and press to keep the needle in gold.':this.piercingBolt?'Shoot through a gold diamond to pierce a wisp. Jump or slide to line up the shot. Against twins, cut low and tap Jump or cut high and tap Slide.':this.frostwheel?'Cut low, then Jump to bend the blade up. Cut in the air, then Slide to bend down. Hit the crowned twin first for double Gold. Shoot still works.':'Shoot a framed wisp. Aim low on foot or high in the air. Dodge the surviving twin, then shoot again. Hit the crowned twin first for double Gold.',
        ['SKIP',finish]);
      const timer=setTimeout(finish,4200);
    }
    release(keepVictory=false){
      scope.GRIM_ACTION_AUDIO?.prepareBoss?.(null);
      if(!keepVictory)this.score.select(null);
      this.finalePrepared=false;
      this.active=false;this.rematch=false;this.frozen=false;this.walletDirty=false;this.reconnect=null;
      this.pendingFeedback.length=0;
      this.rewindStore=null;this.walletJournalPending=false;this.revivalOffer=null;
      this.guardian=null;this.study=null;this.encounter.hide();
      this.requiredArt=null;cancelAnimationFrame(this.artWait);
      this.unlock?.();this.unlock=null;
    }
    leaveRematch(result=''){
      const chapter=this.chapter,hard=this.hard;
      const hit=result==='Defeat'?this.scene.lastDamage:null;
      this.release();
      this.scene.goToMenu();
      this.gallery.detail(chapter,result?(hard?'Hard':'Normal')+' · '+result:'',hard,hit);
    }
    saveBossOutcome(won){
      try{
        const record=progress(),chapter=recordBossResult(record[this.chapter],this.hard,won,this.id);
        if(!won&&!this.rematch)chapter.bossStats[this.hard?'hardCampaignLoss':'normalCampaignLoss']=this.id;
        record[this.chapter]=chapter;
        if(this.study&&!won)scope.GRIM_FOREST_STUDY.finish(record,this,'Defeated');
        localStorage.setItem(meta().CAMPAIGN_PROGRESS,JSON.stringify(record));
        return true;
      }catch{
        this.frozen=true;
        this.screen('BOSS RECORD PENDING','Free some browser storage to record this result.',
          ['RETRY SAVE',()=>won?this.finishChapter():this.scene.finishDeath()]);
        return false;
      }
    }
    endAttempt(keepVictory=false,outcome='Abandoned'){
      if(this.study&&!keepVictory){
        try{
          const record=progress();
          if(scope.GRIM_FOREST_STUDY.finish(record,this,outcome))
            localStorage.setItem(meta().CAMPAIGN_PROGRESS,JSON.stringify(record));
        }catch{
          this.frozen=true;
          this.screen('PLAYTEST RECORD PENDING','Free some browser storage, then retry to finish this attempt.',
            ['RETRY SAVE',()=>{
              if(outcome==='Defeated')this.scene.finishDeath();
              else{this.scene.state='abandonConfirm';this.scene.confirmAbandon();}
            }]);
          return false;
        }
      }
      const key=attemptSlot(this.chapter,this.hard);
      try{
        localStorage.removeItem(key);
        pruneRewindSlot(key,null);
      }catch(error){
        if(outcome!=='Defeated')throw error;
        this.frozen=true;
        this.screen(title(this.chapter).toUpperCase()+' RESULT PENDING','Your run has ended. Retry to finish saving the result.',
          ['RETRY SAVE',()=>this.scene.finishDeath()]);
        return false;
      }
      this.release(keepVictory);
    }
    prepareRoute(seed,origin,unit){
      const route=this.routeVersion>=2?forestRoute(seed,origin,unit,this.chapter,this.routeVersion,this.hard,this.canopy,this.gale):null;
      if(this.gravebreaker&&route)this.encounter.breaker.mark(route,origin,unit);
      if(this.echoFlock&&route)this.encounter.markRoosts(route,origin,unit);
      if(this.slabRide&&route)route.slabs=markSlabs(route,origin,unit);
      return route;
    }
    canTeleport(){return !this.rematch&&['playing','countdown'].includes(this.resumeMode)&&!this.requiredArt;}
    get endMeters(){return this.scene.forestRoute?.end??LEGACY_END;}
    get entranceX(){return this.scene.startX+this.endMeters*scope.GRIM_CONFIG.pxPerMeter;}
    resumeAtTeleport(x){
      const s=this.scene,p=s.player,route=s.forestRoute;
      this.guardian=null;this.encounter.hide();
      this.frozen=false;this.reconnect=null;this.resumeMode='playing';
      if(route){
        const upcoming=[...route.encounters.keys()].find(at=>at>x+80);
        s.nextEncounterX=upcoming??this.entranceX+1500;
        for(const [field,markers] of [['nextGate',route.gates],['nextWisp',route.wisps],
          ['nextSpider',route.spiders],['nextEmber',route.embers],['nextPrism',route.prisms]]){
          const next=markers.findIndex(marker=>(marker.x??marker)>x);
          p[field]=next<0?markers.length:next;
        }
        if(route.snares){this.encounter.trail.reset(p);delete p.chaseHits;delete p.heartBreaks;delete p.crosscuts;delete p.briarHits;delete p.brakeCuts;delete p.snareSlams;}
        if(this.silkDraw)delete p.silkWrap;
        if(this.silkSling){delete p.sling;delete p.catchSpider;}
        if(this.echoFlock)delete p.flock;
        if(this.silkSwitch)delete p.silkPair;
        if(this.silkSpring)delete p.silkSpring;
        if(this.batRecall)delete p.recall;
        if(this.silkSlice)delete p.slice;
        if(this.twinWings)delete p.wings;
        if(this.chainReaction){delete p.reaction;delete p.facetSpark;}
        if(this.glassfall)delete p.glassfall;
        if(this.mirrorRelay)delete p.relay;
        if(this.shardflight){delete p.shard;delete p.shardRecovery;}
        if(this.starSnare)delete p.snare;
        if(this.facetGuard)delete p.facets;
        if(this.forkedLight)delete p.fork;
        if(this.lightRail)delete p.rail;
        if(this.snowball)delete p.snowball;
        if(this.frostFlip)delete p.flip;
        if(this.iceCurl)delete p.curl;
        if(this.packHunt)delete p.pack;
        if(this.icefall){delete p.icefall;delete p.icefallSpent;}
        if(this.frostline){delete p.frostline;delete p.frostlineSpent;}
        if(this.frostEcho)delete p.echo;
        if(this.backdraft)delete p.ashVent;
        if(this.frostBolt)clearIce(p);
        if(this.bankShot)delete p.bank;
        if(this.ashBurrow)delete p.burrow;
        if(this.fireline)delete p.fireline;
        if(this.ravenGuard){delete p.ravens;delete p.ravenUntil;}
        if(this.skyfire)delete p.sky;
        if(this.cinderSkip)delete p.skipChain;
        if(this.wildfire)this.encounter.resetWildfire();
        if(this.slabRide){delete p.volleyEdge;delete p.stackEdge;delete p.slab;delete p.slabImpact;}
        if(this.deathKnell){delete p.knell;delete p.knellWave;delete p.hammer;}
        if(this.routeVersion===7){delete p.lightShot;delete p.lightGuard;delete p.stolenLight;delete p.glassCount;delete p.glassStart;delete p.glassHigh;}
        if(route.twins)this.encounter.twins.reset(x);
        if(route.stones)this.encounter.pass.reset(x);
        if(this.gravebreaker)this.encounter.breaker.reset();
        if(this.geodeSplit)delete p.geode;
        if(this.ceilingRun)delete p.ceiling;
        if(this.ghostStep)delete p.ghost;
        if(this.bladeTheft){delete p.stolenSaw;delete p.sawFlight;}
        p.gate=null;p.spiderX=null;p.wispMs=null;p.wispHit=false;p.ashPhase=null;p.prismPhase=null;
      }
      if(x>=this.entranceX)this.encounter.enter();
      this.syncScore('playing');
    }
    afterFrame(){
      if(!this.active)return;
      const s=this.scene;
      if(this.guardian?.phase==='cleared'){this.finishChapter();return;}
      if(!this.guardian&&s.player.x>=this.entranceX&&s.state==='playing'&&!s.graveRush)
        this.encounter.enter();
      if(this.study&&this.guardian)scope.GRIM_FOREST_STUDY.guardian(this.study,this.guardian,s.elapsed);
      if(!this.finalePrepared&&s.player.x>=this.entranceX-200*scope.GRIM_CONFIG.pxPerMeter&&this.score.enabled){
        this.score.prepareFinale(tracks[this.chapter][1]);this.finalePrepared=true;
      }
      s.syncScore(s.state);
      this.save();
    }
    showSoulResult(clear,hard,announce=false){
      const receipt=clear.lastClearSouls;
      const known=receipt&&receipt.attempt===(hard?clear.hardAttempt:clear.attempt);
      const award=hard?1:clear.bonus,credited=known?receipt.bonus:award;
      const label=hard?'Hard clear bonus':award===3?'First clear bonus':'Replay clear bonus';
      this.scene.ui.showSoulResult('campaign-souls',known?receipt:null,{label,award,credited});
      if(announce&&Number.isFinite(credited))scope.GRIM_ACTION_AUDIO?.feedback(credited?'chapter-banked':'soul-score');
    }
    finishChapter(){
      if(!this.active||this.guardian?.phase!=='cleared')return;
      if(this.rematch){
        if(this.saveBossOutcome(true))this.leaveRematch('Victory');
        return;
      }
      const chapter=this.chapter,hard=this.hard,name=title(chapter)+(hard?' Hard':''),label=name.toUpperCase();
      let clear;
      try{
        const record=progress();
        const previous=record[chapter];
        if((hard?previous?.hardAttempt:previous?.attempt)!==this.id){
          const prior=record[chapter]?.bonusTotal||0;
          const paidNormal=previous?.bonus||(!previous?.hardAttempt&&prior);
          const bonus=hard||paidNormal?1:3;
          const result=recordBossResult(previous,hard,true,this.id);
          if(hard){
            record[chapter]={...result,hardCleared:true,hardAttempt:this.id,bonusTotal:prior+bonus};
          }else{
            record[chapter]={...result,cleared:true,attempt:this.id,bonus,bonusTotal:prior+bonus};
            if(nextChapter[chapter])record[nextChapter[chapter]+'Unlocked']=true;
          }
          if(this.stag&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed){
            const race=this.scene.player.race;
            const score=!this.shadow&&raceScore(race);
            const best=record.forest.stagBest??={};
            const tier=hard?'hard':'normal';
            if(beats(score,best[tier]))best[tier]={...score,id:this.id};
            if(race?.finished===3&&validShadow(this.recording,sprints)){
              const rivals=record.forest.shadowBest??={},prior=rivals[tier]?.legs;
              if(!validShadow(prior,sprints)||total(this.recording)>total(prior))
                rivals[tier]={id:this.id,legs:this.recording};
            }
          }
          // Store the breakdown with the winning attempt so a retried save or
          // interrupted ending can show it without recalculating or paying again.
          record[chapter].lastClearSouls={
            attempt:this.id,...this.scene.runSoulResult(),
            bonus:Math.min(bonus,meta().MAX_SOULS-meta().load().souls)
          };
          if(chapter==='finalRealm'){
            const final=record[chapter],s=this.scene;
            final.endingPending=hard?'hard':true;
            if(this.bellDrop&&!s.teleportUsed&&!s.forestPracticeUsed)
              final.lastBells={attempt:this.id,gold:s.player.bellGold||0,hits:s.player.bellHits||0,turns:s.player.shieldTurns||0,
                ...(s.player.rescueGold||s.player.rescueHits?{rescueGold:s.player.rescueGold||0,rescueHits:s.player.rescueHits||0}:{}),
                ...(s.player.ladderGold||s.player.ladderHits?{ladderGold:s.player.ladderGold||0,ladderHits:s.player.ladderHits||0}:{}),
                ...(s.player.pinballGold||s.player.pinballHits?{pinballGold:s.player.pinballGold||0,pinballHits:s.player.pinballHits||0}:{}),
                ...(s.player.theftGold||s.player.theftHits?{theftGold:s.player.theftGold||0,theftHits:s.player.theftHits||0}:{}),
                ...(s.player.ghostGold||s.player.ghostHits?{ghostGold:s.player.ghostGold||0,ghostHits:s.player.ghostHits||0}:{}),
                ...(s.player.ceilingGold||s.player.ceilingHits?{ceilingGold:s.player.ceilingGold||0,ceilingHits:s.player.ceilingHits||0}:{}),
                ...(s.player.duelGold||s.player.duelHits?{duelGold:s.player.duelGold||0,duelHits:s.player.duelHits||0}:{}),
                ...(s.player.keyGold||s.player.keyHits?{keyGold:s.player.keyGold||0,keyHits:s.player.keyHits||0}:{}),
                ...(s.player.wireHits?{wireHits:s.player.wireHits}:{}),
                ...(this.timeFracture?{fractureGold:s.player.fractureGold||0,fractureHits:s.player.fractureHits||0}:{})};
            else delete final.lastBells;
          }
          if(this.study)scope.GRIM_FOREST_STUDY.finish(record,this,'Cleared',bonus);
          localStorage.setItem(meta().CAMPAIGN_PROGRESS,JSON.stringify(record));
        }
        clear=record[chapter];
        // The wallet can derive its balance from the committed chapter record
        // even if the tab closes before the wallet mirror or cleanup finishes.
        this.scene.meta=meta().load();
        meta().save(this.scene.meta);
        this.scene.totalSouls=this.scene.meta.souls;
        el('banked-souls').textContent=String(this.scene.totalSouls);
        this.endAttempt(true);
      }catch(e){
        this.frozen=true;
        this.screen(label+' CLEAR PENDING','Free some browser storage to record your victory.',
          ['RETRY SAVE',()=>this.finishChapter()]);
        return;
      }
      if(chapter==='finalRealm'){
        this.playEnding(this.id,hard);
        return;
      }
      const first=!hard&&clear.bonus===3;
      let destination=first?title(nextChapter[chapter])+' unlocked.':'';
      const firstForest=chapter==='forest'&&first;
      if(firstForest)destination='Foothills and Forest Hard are available in Chapters.';
      if(this.routeVersion===4)destination=[destination,this.encounter.trail.result()].filter(Boolean).join(' ');
      if(this.stag&&clear.stagBest?.[hard?'hard':'normal']?.id===this.id)destination+=' · New race best';
      if(this.recording&&this.scene.player.race?.finished===3&&!this.scene.forestPracticeUsed&&!this.scene.teleportUsed){
        const race=this.scene.player.race;
        const saved=clear.shadowBest?.[hard?'hard':'normal']?.id===this.id;
        if(this.shadow)destination=this.encounter.trail.stag.result();
        if(saved)destination+=' · '+(this.shadow?'New best':'Shadow saved')+' · '+meters(race.banked)+' boost';
      }
      if(this.reapingWave&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed){
        const {buds=0,waveDamage=0}=this.scene.player;
        if(buds||waveDamage)destination+=' · Reaping Wave · '+buds+'/6 buds · '+waveDamage+' damage';
      }
      if(this.lastThread&&this.scene.player.threadSaves&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed)
        destination+=' · Last Thread saves '+this.scene.player.threadSaves;
      if(this.chaseCut&&this.scene.player.chaseHits&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed)
        destination+=' · Chase Cuts '+this.scene.player.chaseHits;
      if(this.heartwoodBreak&&this.scene.player.heartBreaks&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed)
        destination+=' · Heartwood Breaks '+this.scene.player.heartBreaks;
      if(this.crosscut&&this.scene.player.crosscuts&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed)
        destination+=' · Crosscuts '+this.scene.player.crosscuts;
      if(this.snareSlam&&this.scene.player.snareSlams&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed)
        destination+=' · Snare Slams '+this.scene.player.snareSlams;
      if(this.brakeCut&&this.scene.player.brakeCuts&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed)
        destination+=' · Brake Cuts '+this.scene.player.brakeCuts;
      if(this.briarBow&&this.scene.player.briarHits&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed)
        destination+=' · Briar Bow hits '+this.scene.player.briarHits;
      if(this.silkDraw&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed){
        const p=this.scene.player;
        if(meta().chapterPlaytest)destination='Separate playtest save.';
        destination+=' Silk Draws '+(p.silkDraws||0)+' · Rocks smashed '+(p.silkSmashes||0)+
          (p.slingGold?' · Broodmother egg hits ':' · Egg hits ')+(p.silkCrushes||0);
        if(p.slingGold)destination+=' · Silk Sling '+p.slingGold+' Gold';
        if(p.springGold||p.springDamage)destination+=' · Silk Spring '+(p.springGold||0)+' Gold · '+(p.springDamage||0)+' damage';
        if(p.blindsideDamage)destination+=' · Blindside '+p.blindsideDamage+' damage';
        if(p.spoolDamage)destination+=' · Silk Spool '+p.spoolDamage+' damage';
        if(p.wingGold||p.wingDamage)destination+=' · Twin Wings '+(p.wingGold||0)+' Gold · '+(p.wingDamage||0)+' damage';
        if(p.sliceGold||p.sliceDamage)destination+=' · Silk Slice '+(p.sliceGold||0)+' Gold · '+(p.sliceDamage||0)+' damage';
        if(p.recallGold||p.recallDamage)destination+=' · Bat Recall '+(p.recallGold||0)+' Gold · '+(p.recallDamage||0)+' damage';
        if(p.switchGold||p.switchDamage)destination+=' · Silk Switch '+(p.switchGold||0)+' Gold · '+(p.switchDamage||0)+' damage';
        if(p.fangHits)destination+=' · Fang Shots '+p.fangHits+' · Fang damage '+p.fangDamage;
        if(p.rides)destination+=' · Rides '+p.rides+' · Ride damage '+(p.rideDamage||0);
        if(p.echoHits)destination+=' · Bats '+p.echoHits+' · Flocks '+(p.echoClears||0)+' · '+(p.echoGold||0)+' Gold';
        if(p.webCatches)destination+=' · Web traps '+p.webCatches+' · Cross Stitches '+(p.crosses||0)+
          ' · Trap damage '+p.webDamage;
      }
      if(this.slabRide&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed){
        const p=this.scene.player;
        if(meta().chapterPlaytest)destination='Separate playtest save.';
        if(p.hammerGold||p.hammerDamage)destination+=' Meteor Hammer · '+(p.hammerGold||0)+' Gold · '+(p.hammerDamage||0)+' damage';
        if(p.dashGold||p.dashDamage)destination+=' Furnace Dash · '+(p.dashGold||0)+' Gold · '+(p.dashDamage||0)+' damage';
        if(p.burstGold||p.burstDamage)destination+=' Airburst · '+(p.burstGold||0)+' Gold · '+(p.burstDamage||0)+' damage';
        if(p.volleyGold||p.volleyDamage)destination+=' Magma Volley · '+(p.volleyGold||0)+' Gold · '+(p.volleyDamage||0)+' damage';
        if(p.stackGold||p.stackDamage)destination+=' Basalt Stack · '+(p.stackGold||0)+' Gold · '+(p.stackDamage||0)+' damage';
        if(p.haulGold||p.haulDamage)destination+=' Chain Haul · '+(p.haulGold||0)+' Gold · '+(p.haulDamage||0)+' damage';
        if(p.forgeGold||p.forgeDamage)destination+=' Forge Wheel · '+(p.forgeGold||0)+' Gold · '+(p.forgeDamage||0)+' damage';
        if(p.titanDamage)destination+=' Titan Feint · '+p.titanDamage+' damage';
        if(p.anvilDamage)destination+=' Anvil Run · '+p.anvilDamage+' damage';
        if(p.knellGold||p.knellDamage)destination+=' Death Knell · '+(p.knellGold||0)+' Gold · '+(p.knellDamage||0)+' damage';
        if(p.slabGold||p.slabDamage||!(p.dashGold||p.dashDamage||p.burstGold||p.burstDamage||p.volleyGold||p.volleyDamage||p.stackGold||p.stackDamage||p.haulGold||p.haulDamage||p.forgeGold||p.forgeDamage||p.titanDamage||p.anvilDamage||p.faultDamage||p.knellGold||p.knellDamage))
          destination+=' Slab Ride · '+(p.slabGold||0)+' Gold · '+(p.slabDamage||0)+' fist damage';
        if(this.faultLine&&p.faultDamage)destination+=' Fault Line · '+p.faultDamage+' damage';
      }
      if(this.backdraft&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed){
        const p=this.scene.player;
        if(meta().chapterPlaytest)destination='Separate playtest save.';
        if(p.viseDamage)destination+=' Cinder Vise · '+p.viseDamage+' Keeper damage';
        if(p.lineGold||p.lineDamage)destination+=' Fireline · '+(p.lineGold||0)+' Gold · '+(p.lineDamage||0)+' Keeper damage';
        if(p.ravenGold||p.ravenDamage)destination+=' Raven Guard · '+(p.ravenGold||0)+' Gold · '+(p.ravenDamage||0)+' Keeper damage';
        if(p.skyGold||p.skyDamage)destination+=' Skyfire · '+(p.skyGold||0)+' Gold · '+(p.skyDamage||0)+' Keeper damage';
        if(p.skipGold||p.skipDamage)destination+=' Cinder Skip · '+(p.skipGold||0)+' Gold · '+(p.skipDamage||0)+' Keeper damage';
        if(p.burrowGold||p.burrowDamage)destination+=' Ash Burrow · '+(p.burrowGold||0)+' Gold · '+(p.burrowDamage||0)+' Keeper damage';
        if(p.bankGold||p.bankDamage)destination+=' Bank Shot · '+(p.bankGold||0)+' Gold · '+(p.bankDamage||0)+' Keeper damage';
        if(p.wildGold||p.wildDamage)destination+=' Wildfire · '+(p.wildGold||0)+' Gold · '+(p.wildDamage||0)+' Keeper damage';
        if(p.pinDamage)destination+=' Furnace Pin · '+p.pinDamage+' Keeper damage';
        if(p.juggleDamage)destination+=' Coal Juggle · '+p.juggleDamage+' Keeper damage';
        if(p.iceGold||p.iceDamage)destination+=' Frost Bolt · '+(p.iceGold||0)+' Gold · '+(p.iceDamage||0)+' Keeper damage';
        if(p.ashGold||p.ashDamage||!(p.viseDamage||p.lineGold||p.lineDamage||p.ravenGold||p.ravenDamage||p.skyGold||p.skyDamage||p.skipGold||p.skipDamage||p.burrowGold||p.burrowDamage||p.bankGold||p.bankDamage||p.wildGold||p.wildDamage||p.pinDamage||p.juggleDamage||p.iceGold||p.iceDamage))destination+=' Backdraft · '+(p.ashGold||0)+' Gold · '+(p.ashDamage||0)+' Keeper damage';
      }
      if(this.routeVersion===7&&!this.scene.teleportUsed&&!this.scene.forestPracticeUsed){
        const p=this.scene.player;
        if(meta().chapterPlaytest)destination='Separate playtest save.';
        if(p.hookGold||p.hookDamage)destination+=' Soul Hook · '+(p.hookGold||0)+' Gold · '+(p.hookDamage||0)+' damage';
        if(p.glassGold||p.glassDamage)destination+=' Glass Twin · '+(p.glassGold||0)+' Gold · '+(p.glassDamage||0)+' shell damage';
        if(p.reactionGold||p.reactionDamage)destination+=' Chain Reaction · '+(p.reactionGold||0)+' Gold · '+(p.reactionDamage||0)+' damage';
        if(p.glassfallGold||p.glassfallDamage)destination+=' Glassfall · '+(p.glassfallGold||0)+' Gold · '+(p.glassfallDamage||0)+' damage';
        if(p.relayGold||p.relayDamage)destination+=' Mirror Relay · '+(p.relayGold||0)+' Gold · '+(p.relayDamage||0)+' damage';
        if(p.flightGold||p.flightDamage)destination+=' Shardflight · '+(p.flightGold||0)+' Gold · '+(p.flightDamage||0)+' damage';
        if(p.snareGold||p.snareDamage)destination+=' Star Snare · '+(p.snareGold||0)+' Gold · '+(p.snareDamage||0)+' damage';
        if(p.facetGold||p.facetDamage)destination+=' Facet Guard · '+(p.facetGold||0)+' Gold · '+(p.facetDamage||0)+' damage';
        if(p.forkGold||p.forkDamage)destination+=' Forked Light · '+(p.forkGold||0)+' Gold · '+(p.forkDamage||0)+' damage';
        if(p.railGold||p.railDamage)destination+=' Light Rail · '+(p.railGold||0)+' Gold · '+(p.railDamage||0)+' damage';
        if(p.sweepGold||p.sweepDamage)destination+=' Prism Sweep · '+(p.sweepGold||0)+' Gold · '+(p.sweepDamage||0)+' damage';
        if(p.rallyDamage)destination+=' Prism Rally · '+p.rallyDamage+' damage';
        if(p.lightGold||p.lightDamage||!(p.reactionGold||p.reactionDamage||p.glassfallGold||p.glassfallDamage||p.relayGold||p.relayDamage||p.flightGold||p.flightDamage||p.snareGold||p.snareDamage||p.facetGold||p.facetDamage||p.forkGold||p.forkDamage||p.railGold||p.railDamage||p.sweepGold||p.sweepDamage||p.rallyDamage||p.glassGold||p.glassDamage||p.hookGold||p.hookDamage))
          destination+=' Light Thief · '+(p.lightGold||0)+' Gold · '+(p.lightDamage||0)+' shell damage';
      }
      if(this.routeVersion===5 && !this.scene.teleportUsed && !this.scene.forestPracticeUsed){
        const p=this.scene.player;
        if(meta().tundraPlaytest)destination='Separate playtest save.';
        destination+=' Twin finishes '+(p.twinFinishes||0)+' / '+this.scene.forestRoute.twins.length+' · '+(p.twinGold||0)+' Gold';
        if(p.pierceGold||p.pierceDamage)destination+=' · Piercing Bolt '+(p.pierceGold||0)+' Gold, '+(p.pierceDamage||0)+' damage';
        if(p.snowGold||p.snowDamage)destination+=' · Snowball '+(p.snowGold||0)+' Gold, '+(p.snowDamage||0)+' damage';
        if(p.flipGold||p.flipDamage)destination+=' · Frost Flip +'+(p.flipGold||0)+' bonus Gold, '+(p.flipDamage||0)+' damage';
        if(p.polarDamage)destination+=' · Polar Shift · '+p.polarDamage+' damage';
        if(p.frostlineGold||p.frostlineDamage)destination+=' · Frostline '+(p.frostlineGold||0)+' Gold, '+(p.frostlineDamage||0)+' damage';
        if(p.icefallGold||p.icefallDamage)destination+=' · Icefall '+(p.icefallGold||0)+' Gold, '+(p.icefallDamage||0)+' damage';
        if(p.echoGold||p.echoDamage)destination+=' · Frost Echo '+(p.echoGold||0)+' Gold, '+(p.echoDamage||0)+' damage';
        if(p.packGold||p.packDamage)destination+=' · Pack Hunt '+(p.packGold||0)+' Gold, '+(p.packDamage||0)+' damage';
        if(p.curlGold||p.curlDamage)destination+=' · Ice Curl '+(p.curlGold||0)+' Gold, '+(p.curlDamage||0)+' damage';
        if(p.iceDamage)destination+=' · Ice Quiver '+p.iceDamage+' damage';
        if(p.sawDamage)destination+=' · Crown Saw '+p.sawDamage+' damage';
        if(this.frostwheel)destination+=' · Frostwheel '+(p.wheelPairs||0)+' pairs, '+(p.wheelDamage||0)+' damage';
      }
      if(this.routeVersion===6 && !this.scene.teleportUsed && !this.scene.forestPracticeUsed){
        const p=this.scene.player;
        if(meta().chapterPlaytest)destination='Separate playtest save.';
        const counterLabel=p.quakeDamage?' · Rebound hits ':' · Guardian counters ';
        if(this.stoneSling&&p.slingCatches){
          destination+=' Sling '+(p.slingHits||0)+' / '+p.slingCatches+
            ' · '+(p.slingGold||0)+' Gold · '+(p.slingDamage||0)+' damage';
          if(p.skips||p.stoneHits)destination+=' · Rebounds '+(p.skips||0)+' · Dives '+(p.dives||0)+counterLabel+(p.stoneHits||0);
        }else destination+=' Stones '+(p.skips||0)+' / '+this.scene.forestRoute.stones.length+
          ' · Dives '+(p.dives||0)+counterLabel+(p.stoneHits||0);
        if(p.quakeDamage)destination+=' · Quake Clash · '+p.quakeDamage+' damage';
        if(p.millGold||p.millDamage)destination+=' · Millstone '+(p.millGold||0)+' Gold · '+(p.millDamage||0)+' damage';
        if(p.tiltGold||p.tiltDamage)destination+=' · Shale Tilt '+(p.tiltGold||0)+' Gold · '+(p.tiltDamage||0)+' damage';
        if(p.geodeGold||p.geodeDamage)destination+=' · Geode Split · '+(p.geodeGold||0)+' Gold · '+(p.geodeDamage||0)+' damage';
        if(p.cliffGold||p.cliffDamage)destination+=' · Cliffbound '+(p.cliffGold||0)+' Gold · '+(p.cliffDamage||0)+' damage';
        if(p.lodeGold||p.lodeDamage)destination+=' · Lodestone '+(p.lodeGold||0)+' Gold · '+(p.lodeDamage||0)+' damage';
        if(p.orbitGold||p.orbitDamage)destination+=' · Orbit Break '+(p.orbitGold||0)+' Gold · '+(p.orbitDamage||0)+' damage';
        if(p.cairnGold||p.cairnDamage)destination+=' · Cairn Break '+(p.cairnGold||0)+' Gold · '+(p.cairnDamage||0)+' damage';
        if(p.summitDamage)destination+=' · Summit Strike '+p.summitDamage+' damage';
        if(this.gravebreaker&&(p.rocksSplit||p.breakerDamage))
          destination+=' · Gravebreaker · '+(p.rocksSplit||0)+' rocks · '+(p.breakerDamage||0)+' damage';
      }
      const victory=()=>{
        const chapters=['CHAPTERS',()=>this.chapters()];
        const replay=['REPLAY '+label,()=>this.enter(chapter,hard)];
        this.screen(label+' CLEARED',destination,
          firstForest?chapters:replay,firstForest?replay:chapters,()=>this.scene.goToMenu());
        if(chapter==='forest'){
          this.offerStag(hard,label,{forest:clear});
          const race=this.scene.player.race;
          if(this.shadow&&race?.finished===3&&!this.scene.forestPracticeUsed&&!this.scene.teleportUsed){
            const detail=el('campaign-detail'),splits=document.createElement('span');
            detail.classList.add('shadow-result');
            splits.className='shadow-splits';
            race.deltas.split(',').forEach((value,index)=>{
              const cell=document.createElement('span'),number=document.createElement('b');
              number.textContent=+value?margin(+value):'Even';
              cell.dataset.result=race.splits[index];
              cell.append('Flag '+(index+1),number);
              splits.append(cell);
            });
            detail.append(splits);
          }
          if(!el('stag-race').classList.contains('hidden'))el('campaign-title').parentElement.classList.add('stag-clear');
        }
        this.showSoulResult(clear,hard,true);
        this.showingVictory=false;
      };
      this.showingVictory=true;
      if(!hard&&['forest','crystals','ashlands','lava'].includes(chapter))this.playStory(true,victory,chapter);
      else victory();
    }
    playEnding(attempt,hard,replay=false){
      this.showingVictory=true;
      let finishing=false;
      const finish=async()=>{
        if(finishing)return;
        finishing=true;
        this.showingVictory=false;
        let clear,matchingClear,confirmed=false,busy=false;
        const settle=lock=>{
          const record=progress();
          clear=record.finalRealm;
          matchingClear=Boolean(clear&&(hard?clear.hardAttempt:clear.attempt)===attempt);
          if(replay||!matchingClear||clear.endingPending!==(hard?'hard':true))return;
          if(!lock){busy=true;return;}
          delete clear.endingPending;
          localStorage.setItem(meta().CAMPAIGN_PROGRESS,JSON.stringify(record));
          confirmed=true;
        };
        try{
          // Serialize the acknowledgement with chapter writes, including another tab finishing this ending.
          if(!replay&&navigator.locks)await navigator.locks.request(slot('forest'),{ifAvailable:true},settle);
          else settle(true);
        }catch{
          finishing=false;
          this.screen('ENDING SAVE PENDING','Your clear is recorded. Retry to return to Chapters.',
            ['RETRY',finish]);
          return;
        }
        if(busy){
          finishing=false;
          this.screen('CAMPAIGN IS OPEN','Your clear is recorded. Another tab is using Campaign.',
            ['RETRY',finish],['MAIN MENU',()=>this.scene.goToMenu()]);
          return;
        }
        if(!replay)forgetEndingPosition(attempt);
        this.chapters();
        if(matchingClear&&!clear.endingPending){
          const bells=clear.lastBells;
          let result='Campaign Complete · The Souls have crossed.';
          if(bells?.attempt===attempt){
            const fractured=bells.fractureGold||bells.fractureHits;
            if(fractured)result+=' Time Fracture · '+bells.fractureGold+' Gold · '+bells.fractureHits+' Keeper hits';
            const rescue=bells.rescueGold||bells.rescueHits;
            if(rescue)result+=' Soul Rescue · '+bells.rescueGold+' Gold · '+bells.rescueHits+(bells.rescueHits===1?' seal':' seals');
            const ladder=bells.ladderGold||bells.ladderHits;
            if(ladder)result+=' Bolt Ladder · '+bells.ladderGold+' Gold · '+bells.ladderHits+(bells.ladderHits===1?' seal':' seals');
            const pinball=bells.pinballGold||bells.pinballHits;
            if(pinball)result+=' Iron Pinball · '+bells.pinballGold+' Gold · '+bells.pinballHits+(bells.pinballHits===1?' seal':' seals');
            const theft=bells.theftGold||bells.theftHits;
            if(theft)result+=' Blade Theft · '+bells.theftGold+' Gold · '+bells.theftHits+(bells.theftHits===1?' seal':' seals');
            const ghost=bells.ghostGold||bells.ghostHits;
            if(ghost)result+=' Ghost Step · '+bells.ghostGold+' Gold · '+bells.ghostHits+(bells.ghostHits===1?' seal':' seals');
            const ceiling=bells.ceilingGold||bells.ceilingHits;
            if(ceiling)result+=' Ceiling Run · '+bells.ceilingGold+' Gold · '+bells.ceilingHits+(bells.ceilingHits===1?' seal':' seals');
            const duel=bells.duelGold||bells.duelHits;
            if(duel)result+=' Shadow Duel · '+bells.duelGold+' Gold · '+bells.duelHits+(bells.duelHits===1?' seal':' seals');
            if(bells.keyGold||bells.keyHits)result+=' Key Shuffle · '+bells.keyGold+' Gold · '+bells.keyHits+(bells.keyHits===1?' seal':' seals');
            if(bells.wireHits)result+=' Tripwire · '+bells.wireHits+(bells.wireHits===1?' seal':' seals');
            if(bells.gold||bells.hits||(!rescue&&!ladder&&!pinball&&!theft&&!ghost&&!ceiling&&!duel&&!bells.turns&&!fractured&&!bells.wireHits&&!bells.keyGold&&!bells.keyHits))result+=' Bell Drop · '+bells.gold+' Gold · '+bells.hits+' Keeper hits';
            if(bells.turns)result+=' · Shield Turns '+bells.turns;
          }
          el('campaign-detail').textContent=result;
          this.showSoulResult(clear,hard,confirmed);
        }
      };
      this.playStory(true,finish,'finalRealm',replay?undefined:attempt);
    }
    togglePause(){
      if(this.frozen)this.continueAttempt();
      else if(['playing','countdown','vendorIntro','upgrade','rewinding'].includes(this.scene.state)){
        this.scene.ui.joystick.release();
        this.pause();
      }
    }
    pause(){
      if(!this.frozen){
        if(!MODES.has(this.scene.state))return;
        // Freeze first. Detaching the old pointer in setMode must not turn
        // this saved jump or slide into an in-game release.
        this.resumeMode=this.scene.state;this.frozen=true;
      }
      el('pause-screen').toggleAttribute('data-travel-locked',!this.canTeleport());
      this.scene.state='paused';this.scene.ui.setMode('paused');
      this.scene.drawScene();
      this.save();
    }
    continueAttempt(){
      if(!this.frozen||this.scene.state!=='paused'||this.requiredArt)return;
      const s=this.scene;
      this.reconnect=new Set();
      if(s.player.jumpHeld)this.reconnect.add('jump');
      if(s.player.holdSlide)this.reconnect.add('slideStart');
      this.frozen=false;s.state=this.resumeMode;s.cutsceneLastAt=null;
      s.ui.setMode(s.state);
      if(s.state==='upgrade'){s.showVendor();s.ui.focusVendorMenu();}
      if(s.state==='revive')s.ui.offerRevive(s.meta,s.runSoulsAvailable,this,s.lastDamage);
      if(s.state==='countdown')s.ui.updateCountdown(s.countdownMs/1000);
      s.refreshTimeSlow();
      s.ui.showFallNotice(s.godMode&&s.fallFeedbackMs>0);s.refreshHud();s.updateRewindButton();
      s.syncWorldScroll();s.drawScene();s.wakeGameLoop();
      // A successful save retry can leave a control-return cue waiting at Pause.
      if(this.pendingFeedback.length)this.presentSavedFeedback();
    }
    historyId(frame){
      return this.rewindStore.write(frame,this.scene.downhillCamera?.rewindOffsets);
    }
    snapshot(){
      const s=this.scene,r=s.graveRush,clip=s.rewindPlayback;
      return {version:1,chapter:this.chapter,...(this.hard?{difficulty:'hard'}:{}),routeVersion:this.routeVersion,id:this.id,seed:s.seed,mode:this.frozen?this.resumeMode:s.state,
        ...(this.quakeClash?{quakeClash:true}:{}),
        ...(this.millstone?{millstone:true}:{}),
        ...(this.shaleTilt?{shaleTilt:true}:{}),
        ...(this.geodeSplit?{geodeSplit:true}:{}),
        ...(this.cliffbound?{cliffbound:true}:{}),
        ...(this.lodestone?{lodestone:true}:{}),
        ...(this.orbitBreak?{orbitBreak:true}:{}),
        ...(this.cairnBreak?{cairnBreak:true}:{}),
        ...(this.summitStrike?{summitStrike:true}:{}),
        ...(this.gravebreaker?{gravebreaker:true}:{}),
        ...(this.stoneSling?{stoneSling:true}:{}),
        ...(this.frostwheel?{frostwheel:true}:{}),
        ...(this.piercingBolt?{piercingBolt:true}:{}),
        ...(this.crownSaw?{crownSaw:true}:{}),
        ...(this.iceQuiver?{iceQuiver:true}:{}),
        ...(this.snowball?{snowball:true}:{}),
        ...(this.frostFlip?{frostFlip:true}:{}),
        ...(this.iceCurl?{iceCurl:true}:{}),
        ...(this.packHunt?{packHunt:true}:{}),
        ...(this.icefall?{icefall:true}:{}),
        ...(this.frostline?{frostline:true}:{}),
        ...(this.polarShift?{polarShift:true}:{}),
        ...(this.frostEcho?{frostEcho:true}:{}),
        ...(this.silkDraw?{silkDraw:true}:{}),
        ...(this.echoFlock?{echoFlock:true}:{}),
        ...(this.fangShot?{fangShot:true}:{}),
        ...(this.silkSwitch?{silkSwitch:true}:{}),
        ...(this.batRecall?{batRecall:true}:{}),
        ...(this.silkSlice?{silkSlice:true}:{}),
        ...(this.silkSpool?{silkSpool:true}:{}),
        ...(this.silkSling?{silkSling:true}:{}),
        ...(this.blindside?{blindside:true}:{}),
        ...(this.silkSpring?{silkSpring:true}:{}),
        ...(this.twinWings?{twinWings:true}:{}),
        ...(this.broodRider?{broodRider:true}:{}),
        ...(this.glassTwin?{glassTwin:true}:{}),
        ...(this.soulHook?{soulHook:true}:{}),
        ...(this.prismRally?{prismRally:true}:{}),
        ...(this.prismSweep?{prismSweep:true}:{}),
        ...(this.lightRail?{lightRail:true}:{}),
        ...(this.forkedLight?{forkedLight:true}:{}),
        ...(this.facetGuard?{facetGuard:true}:{}),
        ...(this.shardflight?{shardflight:true}:{}),
        ...(this.mirrorRelay?{mirrorRelay:true}:{}),
        ...(this.glassfall?{glassfall:true}:{}),
        ...(this.chainReaction?{chainReaction:true}:{}),
        ...(this.starSnare?{starSnare:true}:{}),
        ...(this.crossStitch?{crossStitch:true}:{}),
        ...(this.coalJuggle?{coalJuggle:true}:{}),
        ...(this.frostBolt?{frostBolt:true}:{}),
        ...(this.furnacePin?{furnacePin:true}:{}),
        ...(this.bankShot?{bankShot:true}:{}),
        ...(this.ashBurrow?{ashBurrow:true}:{}),
        ...(this.cinderSkip?{cinderSkip:true}:{}),
        ...(this.skyfire?{skyfire:true}:{}),
        ...(this.ravenGuard?{ravenGuard:true}:{}),
        ...(this.fireline?{fireline:true}:{}),
        ...(this.cinderVise?{cinderVise:true}:{}),
        ...(this.wildfire?{wildfire:true}:{}),
        ...(this.backdraft?{backdraft:true}:{}),
        ...(this.slabRide?{slabRide:true}:{}),
        ...(this.faultLine?{faultLine:true}:{}),
        ...(this.deathKnell?{deathKnell:true}:{}),
        ...(this.anvilRun?{anvilRun:true}:{}),
        ...(this.forgeWheel?{forgeWheel:true}:{}),
        ...(this.chainHaul?{chainHaul:true}:{}),
        ...(this.basaltStack?{basaltStack:true}:{}),
        ...(this.magmaVolley?{magmaVolley:true}:{}),
        ...(this.airburst?{airburst:true}:{}),
        ...(this.furnaceDash?{furnaceDash:true}:{}),
        ...(this.meteorHammer?{meteorHammer:true}:{}),
        ...(this.titanFeint?{titanFeint:true}:{}),
        ...(this.bellDrop?{bellDrop:true}:{}),
        ...(this.shieldTurn?{shieldTurn:true}:{}),
        ...(this.timeFracture?{timeFracture:true}:{}),
        ...(this.tripwire?{tripwire:true}:{}),
        ...(this.ghostStep?{ghostStep:true}:{}),
        ...(this.bladeTheft?{bladeTheft:true}:{}),
        ...(this.ironPinball?{ironPinball:true}:{}),
        ...(this.boltLadder?{boltLadder:true}:{}),
        ...(this.soulRescue?{soulRescue:true}:{}),
        ...(this.ceilingRun?{ceilingRun:true}:{}),
        ...(this.shadowDuel?{shadowDuel:true}:{}),
        ...(this.keyShuffle?{keyShuffle:true}:{}),
        ...(this.vineSwing?{vineSwing:true}:{}),
        ...(this.reapingWave?{reapingWave:true}:{}),
        ...(this.crosscut?{crosscut:true}:{}),
        ...(this.leafSail?{leafSail:true}:{}),
        ...(this.scytheBite?{scytheBite:true}:{}),
        ...(this.hareStep?{hareStep:true}:{}),
        ...(this.heartReap?{heartReap:true}:{}),
        ...(this.closeShave?{closeShave:true}:{}),
        ...(this.briarBow?{briarBow:true}:{}),
        ...(this.burrGuard?{burrGuard:true}:{}),
        ...(this.backcut?{backcut:true}:{}),
        ...(this.timberKick?{timberKick:true}:{}),
        ...(this.brakeCut?{brakeCut:true}:{}),
        ...(this.mossRun?{mossRun:true}:{}),
        ...(this.sailFlare?{sailFlare:true}:{}),
        ...(this.snareSlam?{snareSlam:true}:{}),
        ...(this.branchSpring?{branchSpring:true}:{}),
        ...(this.trunkSplit?{trunkSplit:true}:{}),
        ...(this.shardChase?{shardChase:true}:{}),
        ...(this.mothLure?{mothLure:true}:{}),
        ...(this.vineLash?{vineLash:true}:{}),
        ...(this.thornPendulum?{thornPendulum:true}:{}),
        ...(this.burrBounce?{burrBounce:true}:{}),
        ...(this.timberfall?{timberfall:true}:{}),
        ...(this.rootBridge?{rootBridge:true}:{}),
        ...(this.barkfall?{barkfall:true}:{}),
        ...(this.goldBraid?{goldBraid:true}:{}),
        ...(this.boulderRush?{boulderRush:true}:{}),
        ...(this.diveSlide?{diveSlide:true}:{}),
        ...(this.burrRam?{burrRam:true}:{}),
        ...(this.timeCast?{timeCast:true}:{}),
        ...(this.timeStep?{timeStep:true}:{}),
        ...(this.wallKick?{wallKick:true}:{}),
        ...(this.bloomTrap?{bloomTrap:true}:{}),
        ...(this.owlFlight?{owlFlight:true}:{}),
        ...(this.shellSpike?{shellSpike:true}:{}),
        ...(this.shellFlip?{shellFlip:true}:{}),
        ...(this.antlerLock?{antlerLock:true}:{}),
        ...(this.burrSkip?{burrSkip:true}:{}),
        ...(this.wraithLoop?{wraithLoop:true}:{}),
        ...(this.heartRun?{heartRun:true}:{}),
        ...(this.burrBilliards?{burrBilliards:true}:{}),
        ...(this.routeVersion===4 ? {focusEnabled:this.focusEnabled,manualFocus:this.manualFocus,canopy:this.canopy,gale:this.gale,mothlight:this.mothlight,rootRush:this.rootRush,chaseCut:this.chaseCut,thornVault:this.thornVault,heartwoodBreak:this.heartwoodBreak,lastThread:this.lastThread,...(this.stag?{stag:true}:{})} : {}),
        ...(this.recording?{recording:this.recording,...(this.shadow?{shadow:this.shadow}:{})}:{}),
        ...(this.study ? {study:this.study} : {}),
        ...(s.lastDamage ? {lastDamage:s.lastDamage} : {}),
        ...(s.healthNotice ? {healthNotice:s.healthNotice} : {}),
        width:s.width,height:s.height,world:s.worldSnapshot(),
        run:Object.fromEntries(fields.map(k=>[k,s[k]])),powers:s.powerManager.levels,
        practice:{enabled:s.godMode,time:s.practiceTimeMode,levels:s.practicePowerLevels,
          teleported:s.teleportUsed,used:s.forestPracticeUsed},
        terrain:[...s.rewindTerrainBase],downhill:s.downhillCamera?.offset||0,
        history:s.rewindFrames.map(f=>this.historyId(f)),
        playback:clip?{elapsedMs:clip.elapsedMs,durationMs:clip.durationMs,lastIndex:clip.lastIndex,
          frames:clip.frames.map(f=>this.historyId(f)),target:this.historyId(clip.target)}:null,
        rush:r?{...r,hit:[...r.hit].map(e=>s.enemies.indexOf(e)).filter(i=>i>=0)}:null,
        motion:Object.fromEntries(motionFlags.map(k=>[k,s.motionArt?.[k]])),
        art:this.requiredArt||artAssets.filter(k=>s.motionArt?.[k]),
        particles:s.particles,chainArcs:s.chainArcs,defeat:s.reactionArt?.defeat,
        tipped:[...s.tipped],tips:s.tips.map(t=>[t.atX,t.baseY,t.label.x,t.label.text]),
        nextHistory:this.rewindStore.nextId};
    }
    refreshRevivalPayment(){
      const s=this.scene,wallet=meta().load();
      s.meta=wallet;
      if(meta().spendSouls(wallet,scope.GRIM_CONFIG.reviveCost,false)){
        s.totalSouls=wallet.souls;el('banked-souls').textContent=String(wallet.souls);
        return true;
      }
      // Another tab spent the balance while the journal write was blocked.
      // Return to the same unspent offer, including its original defeat pose.
      const offer=this.revivalOffer;
      this.revivalOffer=null;this.walletDirty=false;this.pendingFeedback.length=0;
      this.frozen=false;this.restore(offer);
      s.ui.offerRevive(wallet,s.runSoulsAvailable,this,s.lastDamage);
      return false;
    }
    save(){
      if(this.rematch)return true;
      if(!this.active||this.guardian?.phase==='cleared')return false;
      // A failed outcome owns its Retry button. An input or frame ending on
      // that screen must not overwrite the last playable snapshot.
      if(this.frozen&&this.scene.state==='campaignMenu')return false;
      try{
        if(this.walletJournalPending){recoverWallet();this.walletJournalPending=false;}
        if(this.revivalOffer&&!this.refreshRevivalPayment())return false;
        const attempt=this.snapshot(),raw=JSON.stringify(attempt);
        if(this.walletDirty){
          const record=meta().normalize(this.scene.meta);
          record.forestRecovery=raw;
          localStorage.setItem(meta().KEY,JSON.stringify(record));
          this.walletJournalPending=true;
          this.walletDirty=false;this.revivalOffer=null;
        }else localStorage.setItem(attemptSlot(this.chapter,this.hard),raw);
        this.rewindStore.commit(attempt);
        if(this.walletJournalPending){recoverWallet();this.walletJournalPending=false;}
      }catch(e){
        this.rewindStore.rollback();
        if(!this.frozen)this.resumeMode=this.scene.state;
        this.frozen=true;
        this.screen(title(this.chapter).toUpperCase()+' SAVE PAUSED','Free some browser storage, then retry saving this attempt.',
          ['RETRY SAVE',()=>this.pause()]);
        return false;
      }
      if(this.pendingFeedback.length)this.presentSavedFeedback();
      return true;
    }
    presentSavedFeedback(){
      for(const present of this.pendingFeedback.splice(0)){
        if(present()===false)this.pendingFeedback.push(present);
      }
    }
    restore(d){
      const s=this.scene,w=d.world,current={width:s.width,height:s.height};
      // Recreate the seeded geometry in the original coordinate space, then use
      // the standard rotation path once if this device now has another viewport.
      if(d.width!==s.width||d.height!==s.height)s.handleResize({width:d.width,height:d.height});
      s.rewindTerrainBase=new Map(d.terrain);
      Object.assign(s.powerManager.levels,d.powers);
      for(const name of fields)s[name]=d.run[name];
      if(d.mode==='vendorIntro' && !Number.isFinite(s.vendorMusicMs))
        s.vendorMusicMs=scope.GRIM_CONFIG.vendorIntroDurationMs-s.vendorIntroMs;
      const practice=d.practice;
      s.godMode=Boolean(practice?.enabled);s.teleportUsed=Boolean(practice?.teleported);
      s.forestPracticeUsed=Boolean(practice?.used);s.practiceTimeMode=s.godMode?(practice.time||0):0;
      s.practiceSlow=s.practiceTimeMode!==0;s.practicePowerLevels=practice?.levels??null;
      s.powerManager.setPracticeLevels(s.godMode?s.practicePowerLevels:null);
      s.ui.showGodMode(s.godMode);s.ui.showPracticeSlow(s.practiceScale());
      s.applyRewindSnapshot(w);
      if(this.guardian&&!Number.isFinite(this.guardian.musicStart))this.guardian.musicStart=s.elapsed;
      Object.assign(s.player,w.player); // Rewind cancels held actions. A resumed frame preserves them.
      s.healthNotice=d.healthNotice||null;
      s.lastDamage=savedLastDamage(d);
      // Older snapshots know which revival was taken, even without a caption.
      if(!s.healthNotice&&d.mode==='respawning'&&s.respawnNextMode==='countdown'&&s.lastResurrection){
        s.healthNotice={message:s.revivalCaption(),remainingMs:2200};
      }
      s.ui.showHealthNotice(s.healthNotice?.message);
      s.goFlashMs=d.run.goFlashMs;s.downhillCamera&&(s.downhillCamera.offset=d.downhill);
      s.graveRush=null;
      if(d.rush){
        const hit=new Set(d.rush.hit.map(i=>s.enemies[i]).filter(Boolean));
        // Older saves retain struck enemies still on the road, but no obstacle tally.
        const wounded=d.rush.wounded??[...hit].filter(enemy=>!enemy.dead).length;
        s.graveRush={...d.rush,hit,cleared:d.rush.cleared??0,wounded};
      }
      s.particles=d.particles;s.chainArcs=d.chainArcs;
      if(s.reactionArt)s.reactionArt.defeat=d.defeat;
      s.tipped=new Set(d.tipped);
      for(const t of s.tips)t.label.destroy();
      s.tips=d.tips.map(([atX,baseY,x,text])=>{
        const label=s.add.text(x,baseY,s.openingSign(atX,text),{fontFamily:'system-ui,Arial,sans-serif',fontSize:'20px',
          fontStyle:'900',color:'#e2fff7',stroke:'#09101c',strokeThickness:6,align:'center'}).setOrigin(.5).setDepth(35);
        label.setShadow(0,2,'#081017',5,true,true);
        return {label,atX,baseY};
      });
      const frames=new Map();
      const frame=id=>{
        if(!frames.has(id)){
          const [value,offset]=this.rewindStore.load(id);
          frames.set(id,value);s.downhillCamera?.rewindOffsets.set(value,offset);
        }
        return frames.get(id);
      };
      s.rewindFrames=d.history.map(frame);
      s.rewindPlayback=d.playback?{...d.playback,frames:d.playback.frames.map(frame),target:frame(d.playback.target)}:null;
      if(s.rewindPlayback)s.ui.updateRewindPlayback(s.rewindPlayback);
      s.state=d.mode;
      if(s.motionArt){
        Object.assign(s.motionArt,d.motion);
        s.motionArt.airPlayer=s.player;s.motionArt.forwardPlayer=s.player;
      }
      // Some painted swing families own the contact geometry. A cold reload
      // must finish loading the family already in use before accepting Cut.
      if(d.art.some(k=>!s.motionArt?.[k])){
        this.requiredArt=d.art;
        el('resume-btn').disabled=true;
        const ready=()=>{
          if(!this.active)return;
          if(this.requiredArt.some(k=>!s.motionArt?.[k])){
            this.artWait=requestAnimationFrame(ready);return;
          }
          this.requiredArt=null;el('resume-btn').disabled=false;
          el('pause-screen').toggleAttribute('data-travel-locked',!this.canTeleport());s.drawScene();
        };
        this.artWait=requestAnimationFrame(ready);
      }
      if(d.width!==current.width||d.height!==current.height)s.handleResize(current);
      s.totalSouls=s.meta.souls;s.updateRewindButton();s.refreshHud();s.syncWorldScroll();
    }
  }
  scope.GrimForestCampaign=ForestCampaign;
})(window);
