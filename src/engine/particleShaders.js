export const vertex = /* glsl */`
attribute vec3 aTarget;
attribute vec3 aBurst;
attribute vec3 aHeart;
attribute vec3 aTint;
attribute vec4 aSeed;
attribute float aBuild;
uniform vec4 uWeights;
uniform float uTime, uSize, uKick, uTrail, uPhoto, uHeartYaw, uWarm, uHeartGain, uBuild;
varying vec3 vTint;
varying vec4 vSpark;
mat2 turn(float a){float c=cos(a),s=sin(a); return mat2(c,-s,s,c);}

void main() {
  float phase = aSeed.x * 65.0;
  float t = uTime - uTrail * .081;
  vec3 flow = vec3(sin(t*.58+phase),cos(t*.43+phase*1.3),sin(t*.49+phase*1.7));
  float glitter = pow(.5+.5*sin(t*(1.7+aSeed.y*4.3)+phase), 11.);
  float large=pow(aSeed.w,14.0);
  vec3 dust=aBurst*(.68+.13*sin(t*.28+phase))+flow*.31;
  dust.xz=turn(t*.069)*dust.xz;
  vec3 form=aTarget+flow*(.014+.04*aSeed.y);
  float flight=max(0.,t-uKick);
  float rush=1.-exp(-flight*(1.28+1.75*aSeed.z));
  vec3 burst=mix(aTarget,aBurst,rush);
  burst.xz=turn(rush*(aSeed.y-.5)*1.78 + flight*.072)*burst.xz;
  burst.y-=.58*(1.-exp(-flight*.58))+.15*sin(flight*.45+phase)*rush;
  burst+=flow*(.12+.25*rush)*rush;
  float beat=1.+pow(.5+.5*sin(t*4.8),10.)*.078;
  vec3 heart=aHeart*beat+flow*.033;
  heart.xz=turn(uHeartYaw)*heart.xz;
  float transit=4.*uWeights.y*(1.-uWeights.y);
  vec3 center=dust*uWeights.x+form*uWeights.y+burst*uWeights.z+heart*uWeights.w;
  center.xz=turn(transit*(.45+.37*aSeed.x))*center.xz;
  center+=flow*transit*.28;
  // 出场构建：树顶先成形，随后逐段向下推进到树底。
  // 未构建的粒子压暗缩小，避免和已经成形的树混在一起看不出顺序。
  float buildMask=1.;
  if(uBuild>.0001){
    float built=smoothstep(aBuild*.80,aBuild*.80+.20,uBuild);
    center=mix(dust,form,built);
    buildMask=mix(.22,1.,built);
  }
  vec4 eye=modelViewMatrix*vec4(center,1.);
  gl_Position=projectionMatrix*eye;
  float depth=1./max(2.8,-eye.z);
  float fog=1.-smoothstep(6.,22.,-eye.z);
  float coming=(1.-smoothstep(4.,8.5,-eye.z))*(.66+.34*large);
  float size=(1.08+pow(aSeed.z,2.15)*3.2+large*7.8+glitter*.92);
  gl_PointSize=clamp(uSize*size*depth*(1.+coming*.4)*mix(1.,.7,uTrail*.5)*mix(.55,1.,buildMask),.8,20.);
  float stream = pow(.5+.5*sin(aHeart.y*5.5+aHeart.z*3.4+aHeart.x*3.2-t*2.95),11.);
  float heartFacing=clamp(heart.z*.58+.57,.24,1.);
  vec3 rose=mix(vec3(.45,.009,.083),vec3(1.,.27,.48),heartFacing);
  rose=mix(rose,vec3(1.38,.63,.31),stream*.79+large*.28);
  vec3 flare=mix(vec3(.26,.62,1.15),vec3(1.37,.54,.25),uWarm);
  // 生日主题爆散时保留蛋糕主体色，不再被暖色覆盖成粉色。
  vec3 ember=mix(aTint,flare, uWeights.z*(.30 + large*.31)*(1.-uWarm*.88));
  ember*=1.+uWeights.z*.32;
  vTint=mix(ember,rose,uWeights.w);
  vTint=mix(vTint,vec3(1.25,.88,.49),(.24*transit+uPhoto*.09)*(.5+.5*sin(t*3.5-aTarget.y*4.+phase)));
  float moving=uWeights.z*exp(-flight*.66)+transit;
  float light=(.27+aSeed.y*.62+glitter*.62+large*.30)*(.35+.65*fog);
  light*=mix(1.,.52+.7*heartFacing+stream*.55,uWeights.w);
  light*=mix(1.,.45*moving/max(1.,uTrail),clamp(uTrail,0.,1.));
  light*=mix(1.,.52,uWarm*uWeights.y*(1.-large));
  light*=mix(1.,uHeartGain,uWeights.w);
  light*=buildMask;
  vSpark=vec4(light,step(.975,aSeed.w)*(1.-clamp(uTrail,0.,1.)),coming,.3+large*.9);
}`;

export const fragment = /* glsl */`
varying vec3 vTint;
varying vec4 vSpark;
void main() {
  vec2 p=abs(gl_PointCoord*2.-1.);
  float r=dot(p,p);
  if(r>1.||vSpark.x<.006) discard;
  float fade=1.-smoothstep(.53,1.,r);
  float glow=exp(-r*mix(8.,3.,vSpark.z));
  float core=exp(-r*mix(34.,9.,vSpark.z));
  float rays=vSpark.y*exp(-min(p.x,p.y)*21.)*pow(max(0.,1.-max(p.x,p.y)),2.8)*.58;
  vec3 color=mix(vTint,vec3(1.36,1.15,.97),core*vSpark.w*.41);
  gl_FragColor=vec4(color*(1.05+core*.78),fade*(core*.63+glow*.86+rays)*vSpark.x);
}`;
