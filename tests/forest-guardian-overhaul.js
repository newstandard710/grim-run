'use strict';
// Run with: node tests/forest-guardian-overhaul.js
// This is a controller-only test. Browser touch and render tests remain required.
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../assets/campaign/guardian.js'),'utf8');
function verify(source){
  const game={GRIM_CONFIG:{reaperXRatio:.28,damageInvulnerabilityMs:1100},GRIM_CORE:{
    collisionBox:(x,y,low)=>(low?{x:x-27,y:y-29,width:56,height:29}:{x:x-20,y:y-79,width:42,height:79}),
    overlaps:(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y
  }};
  const code=source.replace(/^import .*?;\n/,'').replace(/export class ForestGuardian/,'class ForestGuardian').replace("import.meta.url","'https://example.invalid/'");
  const C=new Function('touchesOutline','window',code+'\nreturn ForestGuardian;')(()=>false,game);
  let checks=0;
  const assert=(v,m)=>{checks++;if(!v)throw Error(m);};
  function fixture(width,hard){
    const g=Object.create(C.prototype),p={x:1000,y:500,invulMs:0,hp:3};
    const s={width,height:390,player:p,ui:{arenaDirection:1},terrain:{anchorAt:()=>500},
      state:'playing',puff(){},swingSequence:0,takeDamage(n){p.hp-=n;}};
    const b={overhaul:1,arena:true,standX:1000,bossX:1100,bossFacing:-1,facing:1,phase:'arrival',
      hp:24,maxHp:24,ms:0,attack:'',lastAttack:'',serial:0,seed:123,stagger:0,lastSwing:-1,
      vx:0,damageFlash:0,impact:0,lockX:1000,originX:1000,attackDir:-1};
    g.scene=s;g.campaign={guardian:b,hard};return {g,p,s,b};
  }
  for(const width of [344,390,680,844,1280])for(const hard of [false,true]){
    const {g,p,s,b}=fixture(width,hard);
    for(let i=0;i<600;i++)g.move(1/60);
    const bounds=g.bounds(b);
    assert(p.x===bounds.right,'right endpoint');
    s.ui.arenaDirection=-1;for(let i=0;i<600;i++)g.move(1/60);
    assert(p.x===bounds.left,'left endpoint');
    assert(bounds.right-bounds.left>=width-50,'screen width');
    s.ui.arenaDirection=0;const x=p.x;g.move(.016);assert(p.x===x,'release');
    let previous='';const types=new Set();
    for(let i=0;i<300;i++){
      g.choose(b);assert(b.attack!==previous,'repeat');previous=b.attack;types.add(b.attack);
      for(const t of [0,.2,.5,.8,.99]){
        b.phase='live';b.ms=t*g.length(b);
        for(const h of g.hazards(b))assert(h.x>=bounds.left-.001&&h.x+h.width<=bounds.right+.001&&h.height>0,'hazard bounds');
      }
      p.x=i%2?b.bossX-60:bounds.right;b.hp=i%3===0?6:18;
    }
    assert(types.size>=5,'attack variety');
    b.phase='rest';b.hp=24;b.stagger=0;
    for(let i=0;i<12;i++){
      s.swingSequence++;b.phase='rest';g.cut(()=>true);g.cut(()=>true);
    }
    assert(b.hp===0&&b.phase==='fall','twelve recovery hits, duplicate swing ignored');
    g.step(1600);assert(b.phase==='cleared','fall resolves to campaign completion');
    // Mid-wind save/load selection is deterministic (all state is scalar).
    const a=fixture(width,hard),c=fixture(width,hard);
    a.g.choose(a.b);Object.assign(c.b,JSON.parse(JSON.stringify(a.b)));
    for(let j=0;j<20;j++){
      a.g.choose(a.b);c.g.choose(c.b);
      assert(a.b.attack===c.b.attack&&a.b.seed===c.b.seed,'save parity');
    }
    const d=fixture(width,hard);
    d.b.phase='wind';d.b.attack='roots';d.b.originX=1100;d.b.lockX=1000;d.b.attackDir=-1;
    d.g.step(d.g.length(d.b));assert(d.b.phase==='live','wind commits');
    const hazard=d.g.hazards(d.b)[0];d.p.x=hazard.x+hazard.width/2;
    d.g.step(1);assert(d.p.hp===2,'visible root contact');
    d.p.invulMs=0;d.g.step(1);assert(d.p.hp===2,'one hit per attack');
    const e=fixture(width,hard);e.b.phase='wind';e.b.attack='sweep';
    e.b.originX=1100;e.b.attackDir=-1;e.g.step(e.g.length(e.b));
    e.p.x=1090;e.s.lowProfile=true;e.g.step(10);assert(e.p.hp===3,'slide clears overhead');
    const standing=fixture(width,hard);standing.b.phase='wind';standing.b.attack='sweep';
    standing.b.originX=1100;standing.b.attackDir=-1;standing.g.step(standing.g.length(standing.b));
    const sweep=standing.g.hazards(standing.b)[0];standing.p.x=sweep.x+sweep.width/2;
    standing.g.step(10);assert(standing.p.hp===2,'standing contact at actual 79px height');
    const combo=fixture(width,hard);combo.b.hp=6;
    combo.g.choose(combo.b);assert(combo.b.chainLeft===(hard?2:1),'final phase combo budget');
    combo.b.attack='roots';combo.b.phase='live';combo.b.hit=true;combo.g.step(combo.g.length(combo.b));
    assert(combo.b.phase==='link','non-overlapping follow-up transition');
    combo.g.step(combo.g.length(combo.b));assert(combo.b.phase==='wind'&&combo.b.linked,'fresh windup before follow-up');
    assert(combo.b.chainLeft===(hard?1:0),'follow-up budget decreases');
  }
  return {checks,scope:'controller simulation only'};
}
console.log(verify(source));
