import * as THREE from 'three';
import { COMMON_FRAG, COMMON_VERT, U } from './env.ts';
import { DAMAGE, DAMAGE_GLSL } from './destruction.ts';

export const quake = { value: new THREE.Vector4() };
/** What a tile's roofs read where no air photograph has come for it: a clear pixel, so the drawn roof stays. */
export const NO_ROOF = new THREE.DataTexture(new Uint8Array(4), 1, 1); NO_ROOF.needsUpdate = true;
const VERT = COMMON_VERT + DAMAGE_GLSL + /* glsl */ `
uniform vec4 uQuake;
attribute vec4 pos4; attribute vec4 attr; attribute vec4 yr4; uniform float uYear; varying vec3 vW; varying vec3 vP; varying vec3 vV; varying float vH; varying vec4 vA; varying vec2 vL;
// yr4 holds the year a building was built, low byte then high; a tile without it reads as zero, which always shows
attribute vec2 damageCenter; varying float vDamage;
void main(){ vec4 w=modelMatrix*vec4(pos4.xyz,1.); vDamage=damageAt(damageCenter); w.xyz=collapseBuilding(w.xyz,pos4.w*4095.875,damageCenter); vW=w.xyz; vP=pos4.xyz*2047.9375; vL=vP.xz; vH=pos4.w*4095.875; vA=floor(attr*255.+.5); gl_Position=projectionMatrix*viewMatrix*w;
  if(uQuake.w>0.){
    float d=distance(w.xz,uQuake.xy);
    float t=max(0.,uQuake.z-d/1400.);
    float envelope=smoothstep(0.,.35,t)*exp(-.49*t)*uQuake.w/(1.+d/2400.);
    float phase=t*clamp(14.-vA.z*.055,3.,14.);
    w.xz+=max(vH,0.)*.036*envelope*vec2(sin(phase),.62*sin(phase*1.35));
    vW=w.xyz;
    gl_Position=projectionMatrix*viewMatrix*w;
  }
  vV=vW-cameraPosition;
  if(floor(yr4.x*255.+.5)+floor(yr4.y*255.+.5)*256.>uYear) gl_Position=vec4(2.,2.,2.,1.); }`;

// styles: 0 wood 1 brick 2 brownstone 3 stone 4 concrete 5 glass 6 industrial 7 civic 8 structure 9 modern
const FRAG = COMMON_FRAG + /* glsl */ `
varying vec3 vW; varying vec3 vP; varying vec3 vV; varying float vH; varying vec4 vA; varying vec2 vL; uniform float uMode,uMaskLo,uRoofOn; uniform sampler2D uRoof;
varying float vDamage;
vec3 pick(vec3 a,vec3 b,vec3 c,vec3 d,float r){return r<.25?a:r<.5?b:r<.75?c:d;}
void main(){
  REFLCLIP
  if(uMode>1.5&&farMasked(vL,uMaskLo)) discard;
  ${'' /* the face normal from the position relative to the camera: small numbers, so its derivatives stay exact close up, where those of vP are
          mostly rounding and the windows, laid out along the wall's bearing, broke into speckle */}
  ${'' /* read before any branch: inside one the GPU cannot tell how finely to sample, and the photograph came out a blur */}
  vec4 ph=texture2D(uRoof,vL/1000.+.5);
  vec3 N=normalize(cross(dFdx(vV),dFdy(vV))); vec3 V=normalize(cameraPosition-vW); if(dot(N,V)<0.) N=-N;
  int st=int(vA.x+.5); float r=floor(vA.y+.5)/255., H=floor(vA.z+.5); int tint=int(vA.w+.5); float r2=fract(r*7.31+.13), r3=fract(r*17.7+.41); float px=max(length(dFdx(vP)),length(dFdy(vP)));
  vec3 wall,roof; float fh=3.3, ww=2.6, wf=.46, wfh=.5; float glass=0.;
  if(st==0){ wall=pick(vec3(.72,.69,.60),vec3(.62,.64,.60),vec3(.76,.72,.65),vec3(.50,.55,.57),r); wall=mix(wall,pick(vec3(.62,.47,.36),vec3(.66,.60,.42),vec3(.44,.50,.43),vec3(.80,.79,.75),r2),step(.55,r3)); roof=pick(vec3(.30,.28,.27),vec3(.37,.33,.30),vec3(.34,.35,.36),vec3(.42,.34,.29),r2); fh=2.9; ww=2.9; wf=.3; wfh=.42; }
  else if(st==1){ wall=pick(vec3(.43,.235,.18),vec3(.50,.295,.225),vec3(.39,.225,.18),vec3(.54,.37,.29),r); roof=pick(vec3(.34,.32,.31),vec3(.46,.44,.42),vec3(.28,.27,.27),vec3(.52,.50,.47),r2); fh=3.2; ww=2.3; wf=.38; wfh=.52; }
  else if(st==2){ wall=pick(vec3(.40,.25,.20),vec3(.46,.30,.23),vec3(.52,.36,.28),vec3(.42,.22,.17),r); roof=pick(vec3(.30,.29,.29),vec3(.36,.36,.38),vec3(.41,.38,.35),vec3(.27,.26,.27),r2); fh=3.4; ww=2.2; wf=.42; wfh=.56; }
  else if(st==3){ wall=pick(vec3(.72,.67,.58),vec3(.66,.61,.53),vec3(.76,.72,.65),vec3(.60,.56,.50),r); roof=vec3(.48,.47,.45); fh=3.6; ww=2.4; wf=.42; wfh=.55; }
  else if(st==4){ wall=pick(vec3(.60,.58,.54),vec3(.66,.63,.57),vec3(.54,.53,.51),vec3(.58,.52,.46),r); roof=vec3(.50,.49,.47); fh=3.5; ww=2.2; wf=.62; wfh=.5; }
  else if(st==5){ wall=pick(vec3(.22,.30,.36),vec3(.28,.36,.40),vec3(.18,.24,.30),vec3(.34,.38,.40),r); roof=vec3(.42,.43,.44); fh=3.9; ww=1.6; wf=.88; wfh=.84; glass=1.; }
  else if(st==6){ wall=pick(vec3(.60,.59,.56),vec3(.52,.42,.35),vec3(.66,.64,.60),vec3(.48,.50,.52),r); roof=pick(vec3(.60,.60,.59),vec3(.70,.70,.69),vec3(.50,.50,.50),vec3(.44,.43,.42),r2); fh=4.6; ww=5.5; wf=.4; wfh=.28; }
  else if(st==7){ wall=pick(vec3(.70,.66,.58),vec3(.55,.31,.24),vec3(.64,.62,.58),vec3(.73,.70,.64),r); roof=pick(vec3(.40,.39,.38),vec3(.38,.46,.42),vec3(.45,.43,.41),vec3(.32,.33,.35),r2); fh=3.9; ww=3.; wf=.4; wfh=.56; }
  else if(st==8){ wall=vec3(.62,.60,.57); roof=vec3(.60,.585,.56); wf=0.; }
  else { wall=pick(vec3(.56,.55,.53),vec3(.64,.60,.55),vec3(.40,.38,.37),vec3(.58,.40,.31),r); roof=vec3(.52,.51,.49); fh=3.4; ww=2.1; wf=.6; wfh=.62; glass=.35; }
  if(tint==2){ wall=vec3(.13,.21,.30); fh=3.8; ww=1.5; wf=.97; wfh=.9; glass=1.; }
  if(tint==9){ wall=vec3(.84,.84,.82); roof=vec3(.80,.80,.78); }
  wall=mix(vec3(dot(wall,vec3(.333))),wall,.92); wall*=.92+.18*r3;
  float up=N.y, spec=0., metal=0.; vec3 alb; vec3 emit=vec3(0.); float ao=1.;
  if(up>.32){ alb=roof*(.9+.2*r3); float pitched=1.-smoothstep(.93,.985,up); alb*=.94+.1*noise(vP.xz*.07+r);
    if(pitched>.5&&px<.5) alb*=.93+.09*step(.5,fract(vP.y*3.2));
    if(pitched<.5&&st!=0&&st!=8){ float g=h21(floor(vP.xz/5.)+r*91.); alb=mix(alb,alb*.72,step(.94,g)*smoothstep(3.,.8,px)); } ao=1.;
    ${'' /* the roof as it was photographed from the air, laid over the tile's 1000 m (tiles.ts hands each tile its own picture). A tall roof
            lies metres off its walls in such a photograph, so the tall keep their drawn roof */}
    if(uRoofOn>0.&&st!=8){ alb=mix(alb,ph.rgb,ph.a*uRoofOn*(1.-smoothstep(25.,40.,H))); }
  } else {
    ${'' /* the facade tangent comes from a quantized bearing, so windows hold still however noisy the derivative normal is */}
    ${'' /* in sixteen steps a turn, no finer: a wall whose bearing falls on the line between two steps flips between them from pixel to
            pixel and its windows break into speckle (the great door of the Brussels Palace of Justice did). Fewer lines, fewer such walls; a
            flat wall up to 11 degrees off its step only has its windows 2% wider */}
    float th=floor(atan(N.x,-N.z)*2.5464791+.5)/2.5464791; vec2 tq=vec2(cos(th),sin(th)); float u=dot(vP.xz,tq); float v=vH; alb=wall;
    float win=0., lum=0., id=0.; float top=step(v,H-.5);
    if(wf>.01&&v>0.){
      float fu=u/ww, fv=v/fh; vec2 ce=floor(vec2(fu,fv)); vec2 fr=fract(vec2(fu,fv))-.5; float ax=px/ww, ay=px/fh; float lod=smoothstep(.95,.34,max(ax,ay*.8)), lodF=smoothstep(1.25,.5,ay);
      float wx=smoothstep(wf*.5+ax*.5,wf*.5-ax*.5,abs(fr.x)), wy=smoothstep(wfh*.5+ay*.5,wfh*.5-ay*.5,abs(fr.y-.04)); if(st==5&&r2<.4) wx=1.; if(st==4&&r2>.6) wx=1.;
      ${'' /* close up, the ground floor of a street of shops is glazed wall to wall under a signboard */}
      bool shop=(st==1||st==3||st==9)&&ce.y<.5&&r3>.45&&H>6.; float nr=smoothstep(.14,.05,px)*lod, sgn=0.;
      if(shop){ wx=mix(wx,smoothstep(.46+ax*.5,.46-ax*.5,abs(fr.x)),nr); wy=mix(wy,smoothstep(.33+ay*.5,.33-ay*.5,abs(fr.y+.07)),nr); sgn=nr*smoothstep(.30,.32,fr.y)*smoothstep(.46,.44,fr.y); }
      ${'' /* too far to resolve windows, a facade still shows its floors as bands of glazing */}
      win=mix(mix(wf*wfh*.92,wy*wf*.96,lodF),wx*wy,lod)*top; id=h21(ce+vec2(r*311.,floor(th*20.)));
      vec3 gl=mix(vec3(.13,.15,.17),vec3(.26,.31,.35),r3); alb=mix(alb,mix(gl,wall*.55,glass*.35),win*(.86));
      if(st!=5&&px<.45&&lod>.5) alb*=1.-.18*smoothstep(wf*.5+.06,wf*.5,abs(fr.x))*smoothstep(wfh*.5+.02,wfh*.5+.10,-(fr.y-.04)+.02)*(1.-win);
      if(sgn>0.) alb=mix(alb,pick(vec3(.10,.24,.19),vec3(.46,.12,.10),vec3(.10,.15,.30),vec3(.76,.72,.62),h21(vec2(floor(fu/3.),r*57.))),sgn*.9);
      ${'' /* close up, a window is a frame with a mullion, set back in the wall: the lintel and the jamb on the sun's side shade it, a sill catches the light */}
      nr*=top; bool ribbon=(st==4&&r2>.6);
      if(nr>.01&&st!=5&&!shop&&!ribbon){
        vec2 q=vec2(fr.x*ww,(fr.y-.04)*fh), hw=vec2(wf*ww,wfh*fh)*.5, d=hw-abs(q); float inside=step(0.,min(d.x,d.y));
        float bars=max(1.-smoothstep(.02,.035,abs(q.x)),(1.-smoothstep(.02,.035,abs(q.y-hw.y*.35)))*step(1.3,hw.y*2.));
        float fm=inside*max(1.-smoothstep(.05,.07,min(d.x,d.y)),bars)*nr;
        alb=mix(alb,mix(vec3(.86,.85,.81),vec3(.19,.20,.21),step(.6,r2)),fm*.92);
        float sh=max(smoothstep(.24,.07,d.y)*step(0.,q.y),smoothstep(.18,.05,d.x)*step(0.,q.x*dot(uSunDir.xz,tq)));
        alb*=1.-.4*inside*sh*nr*(1.-fm);
        alb=mix(alb,min(wall*1.22,vec3(1.)),step(abs(q.x),hw.x+.08)*step(q.y,0.)*smoothstep(0.,.02,-d.y)*smoothstep(.13,.11,-d.y)*nr);
        win*=1.-fm;
        ${'' /* balconies on some columns of the flats: a slab at the floor, a railing of bars in front of the window */}
        if((st==9||st==4||st==0&&H>12.)&&r2<.55&&ce.y>.5&&h21(vec2(ce.x,r*77.))>.45&&abs(fr.x)<.47){
          float by=(fr.y+.5)*fh, rail=step(.16,by)*step(by,1.1)*max(step(.72,fract(q.x/.11)),step(1.02,by))*nr;
          alb=mix(alb,vec3(.78,.77,.74),step(by,.16)*nr); alb=mix(alb,vec3(.16,.17,.18),rail*.85); win*=1.-max(rail,step(by,.16)*nr);
        }
      }
      ${'' /* who is awake: homes peak in the evening, offices in the day with a sparse late floor */}
      float hr=uHour, home=smoothstep(16.,19.5,hr)*(1.-smoothstep(21.8,25.,hr))+(1.-smoothstep(0.,1.2,hr))*.28+smoothstep(5.2,7.,hr)*(1.-smoothstep(7.5,9.5,hr))*.6, off=smoothstep(6.,8.5,hr)*(1.-smoothstep(17.5,21.5,hr))+.11;
      bool office=H>42.||st==5||st==4||st==7||st==6; float occ=office?off*.56+.06:home*.42+.03; if(st==6) occ*=.35; if(st==3) occ*=.8;
      occ*=mix(.12,1.15,smoothstep(.12,.55,fract(r*29.3))); ${'' /* some buildings are simply dark tonight */}
      float fl=h21(vec2(ce.y,r*97.)); float oc=office?occ*(.25+1.15*step(.45,fl)*fl)*(.45+.75*r3):occ*(.5+r3); float on=step(id,oc); float flick=h21(ce+r*13.);
      vec3 lc=office?mix(vec3(1.,.83,.60),vec3(.80,.89,1.),step(.62,h21(vec2(ce.y*.37,r*71.)))*.85):mix(vec3(1.,.58,.26),vec3(1.,.77,.50),flick); if(flick>.965&&!office) lc=vec3(.45,.6,1.);
      float blk=h21(floor(vec2(u/11.,v/(fh*3.)))+r*53.); float Lf=office?step(h21(vec2(ce.y,r*191.)),oc*1.15)*(.3+.6*blk):oc*(.3+1.2*blk*blk);
      float L=mix(mix(oc*(.25+1.3*blk*blk),Lf,lodF),on*(.35+1.1*flick*flick),lod); lum=win*L*uLamps*(tint==2?.4:1.); emit+=lc*lum*(office?.95:1.05);
      float floorLine=smoothstep(.06,.0,abs(fract(fv)-.02))*lod; if(st==4||st==3||st==9) alb*=1.-.1*floorLine;
      ${'' /* ground-floor glow for shops */}
      if((st==1||st==3||st==9||st==5)&&v<4.&&r3>.45) emit+=vec3(1.,.78,.5)*uLamps*.3*smoothstep(.2,1.,v)*(h21(vec2(floor(u/7.),r*31.))>.45?1.:.1)*(1.-smoothstep(1.5,6.,px)*.6);
      spec=win*(.35+glass*.5);
    }
    if(st==0&&px<.25) alb*=.95+.07*step(.5,fract(v*4.));
    ${'' /* from the pavement brick is courses of bricks, each its own shade, in pale mortar */}
    if(st==1||st==2){ float bk=smoothstep(.03,.012,px)*(1.-win); if(bk>.01){ float row=floor(v/.075), bu=u/.22+.5*mod(row,2.); alb*=1.+.14*(h21(vec2(floor(bu),row))-.5)*bk; alb=mix(alb,alb*1.25+.06,max(smoothstep(.84,.94,fract(v/.075)),smoothstep(.93,.98,fract(bu)))*bk); } }
    ${'' /* the cornice throws a line of shadow on the wall under it */}
    if(st!=0&&st!=8&&H>6.) alb*=1.-.22*smoothstep(H-1.,H-.74,v)*step(v,H-.7)*smoothstep(.3,.1,px);
    if(st==2&&v<1.4) alb*=.85; if(v>H-.7&&st!=0&&st!=8&&H>6.) alb*=1.1;
    ao=mix(.52,1.,smoothstep(-1.,9.,v)); if(glass>.5) ao=mix(ao,1.,.3);
  }
  if(tint==1&&H>40.&&up>.12&&up<.93&&vH>H*.72){ alb=vec3(.93,.66,.17); spec=.6; emit+=vec3(1.,.72,.28)*uLamps*.3; } ${'' /* only the curved dome is gilded */}
  if(tint==3&&vH>H*.6){ alb=vec3(.88,.87,.83); emit*=0.; spec=0.; }
  if(tint==5&&up<=.32) alb=mix(alb,vec3(.09,.23,.16),.85);
  if(tint==6){ alb=vec3(.92,.92,.94); emit=mix(vec3(1.,.96,.92),vec3(1.,.12,.08),smoothstep(.22,.3,abs(vH/max(H,1.)-.55)))*uLamps*1.4; }
  if(st==8){ ao=.95; if(up>.93){ alb=mix(alb,vec3(.235,.235,.24),.72); emit+=vec3(1.,.72,.42)*uLamps*.12*(.6+.8*noise(vP.xz*.02)); } else emit+=vec3(1.,.8,.55)*uLamps*(tint==9?.09:.03); }
  if(tint==4){ alb=vec3(.60,.62,.64); spec=1.; metal=1.; } ${'' /* polished steel mirrors the sky from every side, not only at a glance (the Atomium) */}
  if(uPlain>0.){ vec3 pc=up>.32?vec3(.80,.78,.73):vec3(.72,.70,.65); alb=mix(alb,pc,uPlain); spec*=1.-uPlain; }
  float sn=uSnow*smoothstep(.45,.8,up)*(st==8?.3:.94); alb=mix(alb,vec3(.88,.90,.94),sn); alb*=1.-.2*uWet*(1.-sn);
  vec3 c=lit(alb,N,vW,ao);
  if(spec>.01){ vec3 R=reflect(-V,N); float fr=mix(.06+.82*pow(1.-max(dot(N,V),0.),4.),.8,metal); vec3 s=sky(vec3(R.x,max(R.y,.02),R.z)); float skyK=mix(.55,1.,smoothstep(-.1,.4,R.y)); s=mix(uGndCol*1.2,s,skyK);
    c=mix(c,s*(.75+.25*r3),spec*fr*(st==5?.95:.6+.35*metal)); c+=uSunCol*pow(max(dot(R,uSunDir),0.),90.)*spec*.55*(1.-uCloud); }
  c+=emit*1.15;
  ${'' /* aviation beacons on the tallest roofs */}
  if(H>120.&&vH>H-3.5&&up<.5) c+=vec3(1.,.05,.02)*uLamps*.22*(.35+.65*smoothstep(-.2,.8,sin(uTime*1.6+r*20.)));
  if(uXray>.01){ c=mix(c,c*.28+vec3(.012,.018,.026),uXray); }
  c=mix(c,lit(vec3(.16,.14,.12),N,vW,.65),vDamage);
  gl_FragColor=vec4(fog(c,vW,cameraPosition),1.);
}`;
export function buildingMaterial(far: boolean) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...DAMAGE, uQuake: quake, uMode: { value: far ? 2 : 0 }, uMaskLo: { value: 0 }, uRoof: { value: NO_ROOF }, uRoofOn: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
}

/** Depth-only material used by the shadow pass for static meshes. */
export const depthMaterial = new THREE.ShaderMaterial({
  uniforms: { uYear: U.uYear }, vertexShader: 'attribute vec4 pos4; attribute vec4 yr4; uniform float uYear; void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(pos4.xyz,1.); if(floor(yr4.x*255.+.5)+floor(yr4.y*255.+.5)*256.>uYear) gl_Position=vec4(2.,2.,2.,1.); }', fragmentShader: 'void main(){}', side: THREE.DoubleSide, colorWrite: false,
  polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 2,
});
/** Only buildings collapse; bridge and terrain shadow meshes keep the static material. */
export const buildingDepth = new THREE.ShaderMaterial({
  uniforms: { uYear: U.uYear, ...DAMAGE },
  vertexShader: DAMAGE_GLSL + 'attribute vec4 pos4; attribute vec4 yr4; attribute vec2 damageCenter; uniform float uYear; void main(){ vec3 w=(modelMatrix*vec4(pos4.xyz,1.)).xyz; w=collapseBuilding(w,pos4.w*4095.875,damageCenter); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(floor(yr4.x*255.+.5)+floor(yr4.y*255.+.5)*256.>uYear) gl_Position=vec4(2.,2.,2.,1.); }',
  fragmentShader: 'void main(){}', side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 2,
});
