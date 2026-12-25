const HEAD = `#version 300 es
precision highp float; precision highp int;
`;
export const plateVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform mat4 uVP,uM; out vec3 vP; out vec3 vN; out vec3 vO;
void main(){ vO=aP; vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; gl_Position=uVP*w; }`;

export const plateFS = HEAD + `
in vec3 vP; in vec3 vN; in vec3 vO; out vec4 o; // vO=皿の上での場所
uniform sampler2D uLac,uCrack,uPow,uNoise,uPieceT;
uniform vec3 uCam,uL; uniform vec4 uTime; // x=いま y=乾く時間 z=つやの消え始め w=TMAX
uniform vec4 uBlow;  // xy=向き z=前線 w=粉の有無
uniform vec2 uDull; uniform float uAmb,uCrackT,uDim,uPiece;
const float EXT=1.06, SD=.12047;
void main(){
  vec2 uv=vO.xz/EXT*.5+.5;
  if(uPiece>0. && abs(texture(uPieceT,uv).r*255.-uPiece)>.5) discard;
  vec3 N=normalize(vN), V=normalize(uCam-vP), Lv=uL-vP, L=normalize(Lv), H=normalize(L+V);
  float r=length(vO.xz);
  vec4 n1=texture(uNoise,uv*.9), n2=texture(uNoise,uv*5.);
  float key=3.2/(1.+.35*dot(Lv,Lv));
  float nl=max(dot(N,L),0.)*key, nh=max(dot(N,H),0.);
  float fr=pow(1.-max(dot(N,V),0.),4.);
  vec3 warm=vec3(1.,.9,.76), sky=vec3(.55,.68,.85);
  // うわぐすり
  vec3 g=mix(vec3(.150,.205,.178),vec3(.265,.325,.270),smoothstep(.25,.75,n1.r));
  g*=.93+.14*n2.r;
  g=mix(g,vec3(.16,.09,.05),smoothstep(.955,1.,r)*.85);
  vec3 col=g*(sky*uAmb+warm*nl)+warm*pow(nh,70.)*.30*key+sky*fr*.12*uAmb;
  col*=uDim; // 金を見せる時は、器だけ暗くする
  // ひび
  float cd=texture(uCrack,uv).r*.15;
  float ln=(1.-smoothstep(.004,.0105,cd))*uCrackT;
  col=mix(col,vec3(.012,.012,.012),ln*.95);
  col+=vec3(.10,.12,.11)*(1.-smoothstep(.0,.006,abs(cd-.013)))*uCrackT*(uAmb+nl*.3)*.6;
  // 漆と金
  vec4 l=textureLod(uLac,uv,0.);
  float sd=(l.r-.502)*SD;
  if(sd>-.012 && uPiece==0.){
    float aa=.0026, m=smoothstep(-aa,aa,sd);
    const float e=1.6/512.;
    float gx=textureLod(uLac,uv+vec2(e,0.),0.).r-textureLod(uLac,uv-vec2(e,0.),0.).r;
    float gz=textureLod(uLac,uv+vec2(0.,e),0.).r-textureLod(uLac,uv-vec2(0.,e),0.).r;
    float dome=1.-clamp(sd/.02,0.,1.);
    vec3 M=normalize(N-vec3(gx,0.,gz)*(.6+7.*dome));
    float mh=max(dot(M,H),0.), ml=max(dot(M,L),0.)*key;
    vec3 R=reflect(-V,M);
    float wet=1.-smoothstep(uTime.z,1.,(uTime.x-l.g*uTime.w)/uTime.y);
    float strip=smoothstep(.945,.995,dot(R,normalize(vec3(-.62,.62,-.48))));
    vec3 dryC=vec3(.085,.055,.042)*(sky*uAmb*1.5+warm*ml);
    vec3 wetC=vec3(.004)+warm*(pow(mh,120.)*2.2*key+strip*.9)+sky*.022*smoothstep(-.2,.9,R.y);
    vec3 lc=mix(dryC,wetC,wet);
    col=mix(col,lc,m);
    // 金
    float gr=n2.g, stick=smoothstep(gr*.75,gr*.75+.25,l.a)*step(.02,l.a);
    float dull=smoothstep(uDull.x,uDull.y,l.b);
    vec3 G=normalize(M+(vec3(n2.g,.5,n2.b)-.5)*.22);
    float gh=max(dot(G,H),0.), env=.5+.5*dot(reflect(-V,G),normalize(vec3(uL.x,1.6,-1.)));
    vec3 gold=vec3(.40,.17,.018)*(.55+uAmb)+vec3(1.,.50,.075)*(env*env*.62+ml*.16)+vec3(1.,.78,.34)*pow(gh,46.)*1.5*key;
    float tw=smoothstep(.80,.97,texture(uNoise,uv*7.+uL.xz*.02).g);
    gold+=vec3(1.,.9,.6)*tw*pow(gh,9.)*1.5*key;
    gold=mix(gold,vec3(.17,.095,.035)*(.6+env),dull*.85);
    col=mix(col,gold,m*stick);
  }
  // 粉
  if(uBlow.w>0.){
    float p=texture(uPow,uv).r, th=n2.r*.45+n2.g*.35;
    float c=smoothstep(th*.8,th*.8+.18,p);
    float s=dot(vP.xz,uBlow.xy)-uBlow.z+(n1.r-.5)*.7+(n2.r-.5)*.16;
    c*=smoothstep(-.02,.10,s)*step(.0,N.y);
    float lum=n2.g*.35+n2.r*.45+n1.b*.35;
    vec3 pc=mix(vec3(.30,.165,.035),vec3(.80,.51,.14),lum)*(sky*uAmb*.8+warm*(.12*key+nl*.85));
    pc+=vec3(1.,.8,.4)*smoothstep(.90,1.,texture(uNoise,uv*2.1).g)*(.12+pow(nh,8.))*1.3;
    col=mix(col,pc,c);
  }
  col=1.-exp(-col*1.45);
  o=vec4(pow(col,vec3(.4545)),1.);
}`;

export const tableFS = HEAD + `
in vec3 vP; in vec3 vN; in vec3 vO; out vec4 o;
uniform sampler2D uNoise; uniform vec3 uCam,uL; uniform float uAmb,uDim,uShadow; uniform vec4 uBlow;
void main(){
  vec2 p=vP.xz; vec3 V=normalize(uCam-vP), Lv=uL-vP, L=normalize(Lv), H=normalize(L+V);
  vec4 a=texture(uNoise,vec2(p.x*.05,p.y*.55)), b=texture(uNoise,vec2(p.x*.32,p.y*2.6)), c=texture(uNoise,p*2.1);
  float g=a.r*.65+b.r*.35;
  float key=3.0/(1.+.35*dot(Lv,Lv));
  vec3 w=mix(vec3(.008,.0055,.005),vec3(.036,.021,.014),smoothstep(.3,.7,g));
  vec2 off=normalize(uL.xz)*-.16;
  float sh=smoothstep(.50,1.35,length(p-off));
  sh*=.45+.55*smoothstep(.55,1.02,length(p));
  sh=mix(1.,sh,uShadow); // 皿が宙にある間は影を薄く
  vec3 col=w*(vec3(.55,.68,.85)*uAmb+vec3(1.,.9,.76)*key*L.y)*sh+vec3(1.,.85,.65)*pow(max(H.y,0.),26.)*.05*key*sh*(.5+g);
  if(uBlow.w>0.){ float q=smoothstep(1.75,.95,length(p)); float s=smoothstep(1.-q*.17,1.,c.g)*uBlow.w;
    s*=smoothstep(-.1,.2,dot(p,uBlow.xy)-uBlow.z); col=mix(col,vec3(.42,.26,.08),s*.8); }
  col*=smoothstep(4.2,.7,length(p))*.8*uDim;
  col=1.-exp(-col*1.45);
  o=vec4(pow(col+vec3(.0030,.0023,.0021),vec3(.4545)),1.);
}`;

export const toolVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC;
uniform mat4 uVP,uM; out vec3 vP,vN; out vec4 vC;
void main(){ vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; vC=aC; gl_Position=uVP*w; }`;
export const toolFS = HEAD + `
in vec3 vP,vN; in vec4 vC; out vec4 o; uniform vec3 uCam,uL; uniform float uAmb,uAlpha;
void main(){ vec3 N=normalize(vN),L=normalize(uL-vP),H=normalize(L+normalize(uCam-vP));
  vec3 c=vC.rgb*(uAmb*.9+max(dot(N,L)*.7+.3,0.)*1.3)+vC.a*pow(max(dot(N,H),0.),40.)*.8;
  o=vec4(pow(1.-exp(-c*1.4),vec3(.4545)),uAlpha); }`;

export const partVS = HEAD + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC;
uniform mat4 uVP; uniform float uPx; out vec4 vC;
void main(){ gl_Position=uVP*vec4(aP.xyz,1.); gl_PointSize=max(1.,aP.w*uPx/gl_Position.w); vC=aC; }`;
export const partFS = HEAD + `
in vec4 vC; out vec4 o;
void main(){ float d=length(gl_PointCoord-.5)*2.; float a=vC.a*(1.-smoothstep(.25,1.,d)); o=vec4(vC.rgb*a,a); }`;
