'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
global.window={};
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)){
  if(js.includes('window.GRIM_CONFIG =')||js.includes('scope.GRIM_CORE ='))vm.runInNewContext(js,{window});
}

(async()=>{
  const {forestRoute}=await import('../assets/campaign/route.js');
  const {ThornTrail}=await import('../assets/campaign/thorn-trail.js');
  const {pose}=await import('../assets/campaign/shell-flip.js');
  const marks=[[30,1,70],[1255,2,1375],[1717,3,1760]];
  const unit=window.GRIM_CONFIG.pxPerMeter;
  for(const hard of [false,true])for(let seed=0;seed<128;seed++){
    const route=forestRoute(seed,200,unit,'forest',4,hard,true,true);
    for(const [m,n,target] of marks){
      assert.equal(route.encounters.get(200+target*unit).type,n===3?'bramble':'rock');
      assert(!route.gaps.some(q=>q.x>200+m*unit&&q.x<200+target*unit));
    }
  }

  const s={startX:200,speed:320,forestRoute:{snares:[]},ui:{cutting:true},
    terrain:{anchorAt:x=>s.floor+35*Math.sin(x/403)},puff(){},trailCounter(){},
    destroyObstacle(o,_,cause){
      assert.equal(cause,'area');if(o.destroyed)return false;
      o.destroyed=true;return true;
    },removeCutSign(o){assert(o.destroyed);s.hits++;}};
  const trail=new ThornTrail(s),flip=trail.flip;
  function setup(m){
    Object.assign(s,{elapsed:10,floor:370,distance:m,graveRush:null,lowProfile:true,
      campaign:{shellSpike:true,shellFlip:true,study:{}},coins:[],hits:0});
    const x=200+m*unit;
    s.player={hp:3,x,y:s.terrain.anchorAt(x),sliding:true,grounded:true};
    return s.player;
  }
  for(const [key,cases] of Object.entries({
    campaign:[{shellFlip:false},{guardian:{}}],
    player:[{hp:0},{sliding:false},{grounded:false},{onSoulPlatform:'moss'},
      {hare:{}},{cast:{}},{spike:{}},{lastShell:30},{heartCrow:{}}],
    scene:[{graveRush:{}}]
  }))for(const change of cases){
    const p=setup(30);Object.assign(key==='scene'?s:s[key],change);
    trail.cut(()=>true);assert(!p.shellFlip);
  }
  let outcomes=0;
  for(const [m,n,target] of marks)for(const hz of [30,60,90,120])
  for(const dy of [-180,0,200])for(const delta of [-5,0,5])
  for(const time of [null,.04,.45,.63,.92,1.12,1.35,1.61,1.88,2.05,2.34,2.39]){
    const p=setup(m+delta);
    assert.equal(flip.cue().control,'attack');
    flip.cut(()=>false);assert(!p.shellFlip);
    s.ui.cutting=false;flip.cut(()=>true);assert(!p.shellFlip);
    s.ui.cutting=true;flip.cut(()=>true);
    const initial=p.shellFlip,frozen=JSON.stringify(initial);
    assert.equal(initial.n,n);
    const expected=time==null?0:time>=.61&&time<=.95?1:
      n>=2&&time>=1.32&&time<=1.66?2:n===3&&time>=2.03&&time<=2.37?3:0;
    if(time!=null)assert.equal(pose(n,time).count,expected);
    for(let frame=0;p.shellFlip&&frame<4*hz;frame++){
      if(frame===5)s.floor+=dy;
      const t=s.elapsed-initial.at;
      if(time!=null&&t>=time-1e-8){flip.release();flip.release();}
      const dt=time!=null&&t<time-1e-8?Math.min(1/hz,time-t):1/hz;
      s.elapsed+=dt;p.x+=dt*s.speed*trail.speed(dt);flip.ride();
      if(p.shellFlip)assert(s.terrain.anchorAt(p.x)-p.y>1.5);
    }
    assert(!p.shellFlip&&p.velocityY>0&&p.y>=s.terrain.anchorAt(p.x));
    assert.equal(s.coins.length,expected);assert.equal(p.flipGold||0,expected);
    assert.equal(JSON.stringify(initial),frozen);
    assert.equal(!!p.shellShot,n===expected);
    assert(p.x<200+(m+18)*unit);
    if(expected)assert.match(trail.result(),new RegExp('Shell Flip · '+expected+' Gold'));
    const rock={x:200+target*unit,type:n===3?'bramble':'rock'};
    const other={x:p.x+32,type:'rock'};
    s.obstacles=[other,rock];
    if(p.shellShot){
      const shot=p.shellShot;
      while(p.x<rock.x-150){
        const q=flip.shot(shot);
        assert(Number.isFinite(q.x+q.y));
        p.x+=s.speed/hz;
        flip.advance();
      }
      assert(rock.destroyed&&!other.destroyed&&s.hits===1);
      assert(!shot.hit);
      s.elapsed+=.4;flip.advance();assert(!p.shellShot);
      // A different power may already have cleared the target.
      p.shellShot=shot;flip.advance();assert(!p.shellShot&&s.hits===1);
    }else assert(!rock.destroyed&&!other.destroyed);
    trail.reset(p);assert(!p.shellShot&&!p.lastShell&&!p.flipGold);
    outcomes++;
  }
  console.log('Shell Flip passed',outcomes,'landings, 256 routes, exclusion and obstacle checks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
