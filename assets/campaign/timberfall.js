// Split the original Forest painting at the blade, then drop the crown behind
// the runner. Only the impact record travels through saves and Rewind.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const bark=0x361d19,wood=0xffba60,cream=0xffefb1;
const settle=340;

export function fallPose(a,terrain){
  const t=clamp(a.ms/a.drop),after=clamp((a.ms-a.drop)/settle);
  const base=terrain.anchorAt(a.cx),advance=46+Math.min(44,a.height*.42);
  const x=a.cx+advance*(1-(1-t)**2);
  // A long crown falls away into the trees. Shorten its projected span
  // gradually so even a portrait oak lands within sight of the player.
  const scale=1-(1-Math.min(1,185/a.length))*ease(t);
  const span=a.length*scale,ground=terrain.anchorAt(x);
  const slope=Math.atan2(terrain.anchorAt(x+span)-ground,span);
  const bounce=Math.max(0,1-after*2.7),lift=4*bounce*(1-bounce);
  const angle=(Math.PI/2+slope)*(.22*t+.78*t*t)-.085*lift;
  const y=base-a.height+(ground-12-base+a.height)*t*t-14*4*t*(1-t)-5*lift;
  return {x,y,angle,scale,base,after,tip:x+span*Math.sin(angle),alpha:1-ease(after)};
}

export class Timberfall {
  constructor(s){this.s=s;}

  cut(ob,y){
    const s=this.s,p=s.player,skin=s.obstacleSkinFor(ob);
    if(!skin||skin.biome!=='forest'||skin.category!=='cut'||!s.textures?.exists(skin.key))return;
    const size=s.obstacleSpriteScaleFor(skin,ob.type),w=ob.width*size.x,h=ob.height*size.y;
    const cx=ob.x+ob.width/2+(skin.treeOffsetX??0),mount=window.GRIM_OBSTACLE_MOUNTS?.[skin.id]?.[0]??.5;
    const inset=s.obstacleVisualInset(ob,skin),origin=skin.groundAnchorY??1;
    const base=s.terrain.groundAt(cx+(mount-.5)*w)??s.terrain.anchorAt(cx);
    const offset=base+inset-s.terrain.anchorAt(cx);
    // The upper 68% of each Forest cut texture is transparent. A high
    // aerial sweep on a short screen must still leave a visible crown.
    const top=h*(origin-.685)-offset;
    const height=Math.max(12,Math.min(top-24,s.terrain.anchorAt(cx)-y));
    const length=Math.max(1,top-height),light=skin.id==='forest_cut_corn-tangle';
    const drop=Math.round(320+Math.min(180,length*.79)+(p.grounded?0:45));
    p.fallingTree={x:ob.x,cx,w,h,key:skin.key,height,length,light,drop,ms:0,
      seam:origin-(height+offset)/h};
    return s.terrain.anchorAt(cx)-height;
  }

  tick(ms){
    const s=this.s,p=s.player,a=p.fallingTree;
    if(s.campaign.guardian||s.graveRush||p.hp<=0){delete p.fallingTree;return;}
    const next=a.ms+ms;
    if(a.ms<a.drop&&next>=a.drop)
      window.GRIM_ACTION_AUDIO?.play(a.light?'crown-rustle':'crown-land');
    if(next>=a.drop+settle)delete p.fallingTree;
    else p.fallingTree={...a,ms:next};
  }

  hide(){
    this.stump?.setVisible(false);
    this.crown?.setVisible(false);
    this.ink?.clear();
  }

  draw(){
    const s=this.s,a=s.player.fallingTree;
    if(!s.textures.exists(a.key))return;
    const pose=fallPose(a,s.terrain),{base,alpha,after}=pose;
    const g=this.ink??=s.add.graphics().setDepth(11.8);
    const stump=this.stump??=s.add.image(0,0,a.key).setDepth(11.6);
    const crown=this.crown??=s.add.image(0,0,a.key).setDepth(11.5);
    // Use the same texel boundary on both halves. Crop off the buried roots.
    const frame=s.textures.getFrame(a.key),row=Math.round(frame.height*a.seam);
    const foot=Math.min(frame.height,row+Math.ceil(frame.height*(a.height+2)/a.h));
    const cut=base-a.height;
    const half=(image,start,end,x,y,scale,angle,opacity)=>image.setTexture(a.key)
      .setOrigin(.5,row/frame.height).setCrop(0,start,frame.width,end-start)
      .setDisplaySize(a.w*scale,a.h*scale).setPosition(x,y).setRotation(angle)
      .setAlpha(opacity).setVisible(opacity>0);
    half(stump,row,foot,a.cx,cut,1,0,alpha);
    const radius=a.light?15:Math.max(8,16-a.height*.04);
    // A fresh face and two growth rings stay readable in reduced motion.
    for(const [r,color] of [[1.13,bark],[1,wood],[.69,0x994520],[.54,cream],[.26,0x9c5528]])
      g.fillStyle(color,alpha).fillEllipse(a.cx,cut,2*radius*r,8*r);
    const t=clamp(a.ms/a.drop);
    if(s.reducedMotion){
      half(crown,0,row,a.cx,cut-6,1,0,.58*(1-ease(a.ms/160)));
      return;
    }
    half(crown,0,row,pose.x,pose.y,pose.scale,pose.angle,alpha*(1-.32*t));
    // The rolling log can pass directly in front of the stump. Show the
    // other cut face on the turning crown as it separates from the roots.
    const u=Math.cos(pose.angle),v=Math.sin(pose.angle);
    const glow=alpha*clamp(t*7);
    for(const [width,color,size] of [[7,bark,1.12],[4,wood,1],[2,cream,.67]]){
      const r=radius*pose.scale*size;
      g.lineStyle(width*pose.scale,color,glow).lineBetween(
        pose.x-u*r,pose.y-v*r,pose.x+u*r,pose.y+v*r);
    }
    // Leaves keep their sideways momentum as the crown drops away.
    if(t<1)for(let i=0;i<6;i++){
      const q=clamp((t-.19-i*.065)*2.3),r=(.28+i*.105)*a.length*pose.scale;
      if(q===0||q===1)continue;
      const x=pose.x+v*r+(i%2?1:-1)*(15+29*q);
      const y=pose.y-u*r-31*q+24*q*q;
      const dx=6*Math.cos(i+q*4),dy=6*Math.sin(i+q*4);
      g.fillStyle(i%2?0xffc358:0xb6c978,.95*Math.sin(q*Math.PI))
        .fillTriangle(x-dx,y-dy,x+dx,y+dy,x+dy*.72,y-dx*.72);
    }
    const shade=clamp((t-.52)*2.1)*alpha;
    const middle=(pose.x+pose.tip)*.5;
    g.fillStyle(0x180f1d,.56*shade).fillEllipse(middle,s.terrain.anchorAt(middle)-2,
      Math.max(22,pose.tip-pose.x),11);
    // Torn fibres stretch and snap. No gameplay randomness or new bodies.
    if(t<.44)for(let i=-2;i<=2;i++){
      const stretch=1-t/.44;
      g.lineStyle(1.6,i%2?wood:cream,stretch).lineBetween(a.cx+i*4,cut,
        a.cx+i*4+(pose.x-a.cx)*stretch,cut+(pose.y-cut)*stretch-7);
    }
    if(t<1)return;
    // Chips and leaves fan out along the local surface at touchdown.
    for(let i=0;i<13;i++){
      const f=(i*7%13)/13,side=i%2?1:-1;
      const x=pose.x+(pose.tip-pose.x)*f+side*(16+i*3)*after;
      const y=s.terrain.anchorAt(x)-6-(14+i%4*9)*4*after*(1-after);
      const dx=side*(4+i%4),dy=7*Math.sin(i+after*6);
      g.fillStyle([0xc07a32,0xabc869,0xffd583,0x876637][i%4],alpha)
        .fillTriangle(x-dx,y-dy,x+dx,y+dy,x+dy*.48,y-dx*.48);
    }
  }
}
