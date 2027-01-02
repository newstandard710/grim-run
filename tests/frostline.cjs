'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE =')||js.includes('scope.GRIM_TERRAIN='))
    vm.runInNewContext(js,{window});

(async()=>{
  const {FrostCrown}=await import('../assets/campaign/frost-duel.js');
  const {forestRoute}=await import('../assets/campaign/route.js');
  let runs=0,room=Infinity,breaks=0;
  for(const hard of [false,true])for(let seed=1;seed<=128;seed++){
    const route=forestRoute(seed,200,12,'tundra',5,hard);
    const terrain=window.GRIM_TERRAIN.makeTerrain(seed,320,200,12,route);
    const hz=[30,60,90,120][seed%4],scale=[.25,.5,1,1][Math.floor(seed/4)%4];
    const dt=1000*scale/hz,delay=[0,100,250,415][Math.floor(seed/16)%4];
    const bossPath=hard?'LHHL':'HHL';
    for(const [mark,track,path,guard] of [[45,0,'H',0],[1330,1,'LH',2],[2875,2,'HLL',3],[3900,hard?4:3,bossPath,2]]){
      const boss=mark===3900,at=200+mark*12,x=at+348;
      const cases=[['clean',path,guard],['idle','',0],['miss',path.replace(/[HL]/g,k=>k==='L'?'H':'L'),0]];
      if(track)cases.push(['early',path,-1],['late',path,0]);
      if(track===2)cases.push(['spent','HHL',2],['empty','HLH',0]);
      if(boss)cases.push(['last hp',path,guard],['fractured',path.replace(/[HL]/g,k=>k==='L'?'H':'L'),guard]);
      for(const [mode,lanes,cut] of cases){
        const p={x,y:terrain.anchorAt(x),hp:3,grounded:true,holdSlide:true,sliding:true,
          wispMs:1050,nextWisp:route.wisps.indexOf(at)+1};
        const s={player:p,forestRoute:route,terrain,width:344,height:882,elapsed:0,
          coinCount:2,goldCollected:3,bullets:[],tips:[],puff(){},trailCounter(){},refreshTrailFeedback(){},
          swing(){f.cast();}};
        const c=s.campaign={scene:s,hard,frostline:true,icefall:true,iceCurl:true,frostEcho:true,snowball:true};
        const f=new FrostCrown(c),line=f.frostline;
        if(boss){
          f.prepare=()=>{};f.enter();
          Object.assign(c.guardian,{phase:'gather',ms:700,fractured:mode==='fractured',
            hp:mode==='last hp'?1:hard?9:7});
        }else assert(p.nextWisp>0);
        const b=c.guardian,hp=b?.hp;
        assert.equal(line.offer(),track);
        c.frostline=false;assert(!line.begin());c.frostline=true;
        s.graveRush={};assert(!line.begin());s.graveRush=null;
        p.holdSlide=false;assert(!line.begin());p.holdSlide=true;
        s.bullets=[{campaignTarget:f.target().id}];assert(!line.begin());s.bullets=[];
        if(!b){p.x++;assert(!line.begin());p.x--;p.wispMs++;assert(!line.begin());p.wispMs--;}
        assert(line.begin());assert(!line.begin());assert.equal(f.target(),null);
        const start=p.frostline,initial=JSON.stringify(start);
        if(lanes.length>1){line.choose('L');line.cut();assert.equal(p.frostline.path,'');}
        for(const lane of lanes)line.choose(lane);
        if(cut===-1)line.cut();
        const base=p.frostline,planned=JSON.stringify(base);
        let due,paid=0,blocked=false;
        for(let i=0;p.frostline&&i<8000/dt;i++){
          const a=p.frostline;
          if(cut>0&&a.next===cut-1&&a.cut==null){
            if(due==null&&line.cue()[2]==='attack')due=a.ride+delay;
            if(due!=null&&a.ride>=due){line.cut();assert.equal(p.frostline.cut,cut-1);breaks++;}
          }
          // Repeated presses cannot buy a second swing.
          if(a.cut!=null&&i%10===0){line.cut();assert.equal(p.frostline.cut,a.cut);}
          const previous=p.frostline;
          line.move(dt);
          p.y=line.floor();
          assert(terrain.groundAt(p.x)!=null&&Number.isFinite(p.y));
          if(b)f.step(dt);else f.crossing(dt);
          assert.notEqual(previous,p.frostline);
          if(p.frostline){
            const next=p.frostline;
            if(next.paid>paid){
              assert(next.next>a.next&&next.ride>=next.next*780);
              assert(Math.abs(terrain.anchorAt(p.x)-p.y-(lanes[next.next-1]==='H'?126:62))<2);
            }
            blocked||=!!next.blocked;
            paid=next.paid;
            if(i===80||i===275)p.frostline=JSON.parse(JSON.stringify(next));
          }
          assert.equal(s.coinCount,2+(b?0:paid));assert.equal(s.goldCollected,3+(b?0:paid));
          if(b)assert.equal(b.hp,hp-paid);
        }
        const label=JSON.stringify({mark,mode,hz,scale,delay,hard,paid});
        assert(!p.frostline,label);
        assert.equal(p.y,terrain.anchorAt(p.x));
        assert.equal(JSON.stringify(start),initial);assert.equal(JSON.stringify(base),planned);
        assert.equal(p.hp,3);
        const full=path.length+Number(boss);
        const expected=mode==='idle'||mode==='miss'?0:mode==='empty'||mode==='spent'?2:
          mode==='early'||mode==='late'?guard-1:mode==='last hp'?1:full;
        assert.equal(paid,expected,label);
        if(['spent','early','late'].includes(mode))assert(blocked,label);
        if(b)assert.equal(b.phase,b.hp===0?'fall':paid?'struck':'recover');
        else{
          assert.equal(p.wispMs,!paid&&track?0:null);
          p.holdSlide=true;assert(!line.begin());
          const near=Math.min(...[...route.encounters.keys(),...route.twins.map(t=>t.x),...route.gaps.map(g=>g.x)]
            .filter(v=>v>at));
          room=Math.min(room,near-p.x);
          assert(near-p.x>200,label);
        }
        runs++;
      }
    }
  }
  console.log('Frostline passed',runs,'rides and',breaks,'timed cuts across 256 routes. Minimum clearance',room,'px.');
})().catch(e=>{console.error(e);process.exitCode=1;});
