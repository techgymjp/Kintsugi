const HEAD = `#version 300 es
precision highp float; precision highp int;
`;
// 部屋の明かり：障子窓が1つある暗い部屋。つや（うわぐすり・漆・金）はすべてこれを映す
const ROOM = `
vec3 room(vec3 R,vec3 W,float blur){
  vec3 s=normalize(cross(vec3(0.,1.,0.),W)), t=cross(W,s); float k=dot(R,W);
  vec3 c=mix(vec3(.020,.015,.012),vec3(.050,.056,.066),smoothstep(-.3,.9,R.y));
  if(k>.05){ vec2 q=vec2(dot(R,s),dot(R,t))/k; vec2 e=vec2(.40,.52);
    vec2 m=smoothstep(e+blur,e-blur,abs(q)); float w=m.x*m.y;
    vec2 g=abs(fract(q*vec2(3.75,3.85)+.5)-.5); float bar=smoothstep(.0,.05+blur*2.,min(g.x,g.y)-.02+blur*.5);
    c+=vec3(1.,.93,.80)*w*mix(1.,.35+.65*bar,clamp(1.-blur*4.,0.,1.)); }
  return c;
}
vec3 film(vec3 x){ x*=.92; return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.),vec3(.4545)); }
`;
export const potVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aT; layout(location=3) in vec2 aE;
uniform mat4 uVP,uM; out vec3 vP,vN,vO; out vec4 vT; out vec2 vE;
void main(){ vO=aP; vT=aT; vE=aE; vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; gl_Position=uVP*w; }`;

export const potFS = HEAD + `
in vec3 vP,vN,vO; in vec4 vT; in vec2 vE; out vec4 o; // vT=(テクスチャの場所, ふち, 外側) vE=(口からの割合, 角度)
uniform sampler2D uLac,uCrack,uPow,uNoise,uPieceT;
uniform vec3 uCam,uL,uG0,uG1,uPatC; uniform vec4 uTime,uBlow,uPat,uKind; // uTime=(いま,乾く時間,つやの消え始め,TMAX) uKind=(円盤か,貫入,深さの暗さ,高さ)
uniform float uFront; uniform vec2 uDull,uNS; uniform float uAmb,uCrackT,uDim,uPiece;
const float SD=.12047;
${ROOM}
void main(){
  vec2 uv=vT.xy, nu=uv*uNS;
  if(uPiece>0. && abs(texture(uPieceT,uv).r*255.-uPiece)>.5) discard;
  vec3 N0=normalize(vN), V=normalize(uCam-vP), Lv=uL-vP, L=normalize(Lv), W=normalize(uL);
  vec4 n1=texture(uNoise,nu), n2=texture(uNoise,nu*5.);
  float sd=(textureLod(uLac,uv,0.).r-.502)*SD;
  // 表面の細かい起伏：ろくろ目と、うわぐすりのゆらぎ
  vec3 px=dFdx(vP), py=dFdy(vP), r1=cross(py,N0), r2=cross(N0,px); float det=dot(px,r1); det=abs(det)<1e-9?1e-9:det;
  float hh=sin(vE.x*58.+n1.r*11.)*.00075*(.25+n1.b)+n1.b*.016;
  vec3 gh3=(r1*dFdx(hh)+r2*dFdy(hh))/det, gs=(r1*dFdx(sd)+r2*dFdy(sd))/det;
  float flat_=uKind.x*(1.-step(.01,uKind.z)); vec3 N=normalize(N0-clamp(gh3,-.3,.3)*mix(.55,.28,flat_));
  float key=3.4/(1.+.33*dot(Lv,Lv)), nl=dot(N,L);
  vec3 warm=vec3(1.,.89,.74), sky=vec3(.55,.67,.85);
  // かげ：深い内側、机との境目
  float ao=mix(1.,smoothstep(-.1,.55,vO.y/uKind.w+.12),uKind.z*(1.-vT.w)); ao*=mix(1.,.35+.65*smoothstep(0.,.30,vO.y),vT.w);
  float inside=(1.-vT.w)*uKind.z*(1.-uKind.x); ao*=1.-.8*inside*smoothstep(0.,.35,vE.x);
  // うわぐすり。くぼみや下ほど厚くたまって濃く、ふちは薄くて土が透ける
  float pool=smoothstep(.2,.8,n1.r)*.75+.25*n2.r;
  vec3 g=mix(uG0,uG1,pool); g*=.94+.12*n2.r;
  float edge=max(vT.z, uKind.x>.5?smoothstep(.945,1.,vE.x):smoothstep(.035,.0,vE.x));
  float th=vE.y, c=vE.x, wob=(n2.r-.5)*.012;
  if(uPat.x>.5&&uPat.x<1.5){ float a=smoothstep(uPat.z+.006,uPat.z-.006,abs(c-uPat.y+wob)); if(uKind.x>.5||uPat.z<.02) a=max(a,smoothstep(.006,.0,abs(c-uPat.w+wob*.6))); g=mix(g,uPatC,a*(.72+.28*n2.r)*(uKind.x>.5?1.:vT.w)); }
  if(uPat.x>1.5){ float q=abs(fract(th*uPat.y)-.5)*2.; float a=smoothstep(uPat.z,uPat.z-.09,q+wob*3.)*vT.w*smoothstep(.36,.42,c)*smoothstep(.97,.93,c); g=mix(g,uPatC,a*(.62+.38*n2.r)); }
#ifndef LITE
  vec4 n3=texture(uNoise,nu*2.);
  g*=1.-.5*smoothstep(.90,1.,n3.g)*smoothstep(.55,.8,n2.b);          // 鉄の粒
  g*=1.-uKind.y*n3.a;
#endif
//                                    // 貫入
  vec3 clayC=vec3(.27,.155,.085)*(.75+.5*n2.r)*(.85+.3*n2.g);
  g=mix(g,vec3(.20,.105,.052)*(.8+.4*n2.r),edge*.8);
  float bare=vT.w*smoothstep(.115,.095,vO.y+(n1.r-.5)*.035); g=mix(g,clayC,bare);
  float df=max(nl,0.)*.88+pow(max(nl*.5+.5,0.),2.)*.12;                                    // 光が少し中へしみ込む
  vec3 dif=sky*uAmb*(.6+.4*N.y)+warm*df*key;
  vec3 col=g*dif*ao;
  vec3 R=reflect(-V,N); float cv=max(dot(N,V),0.), fr=.035+.965*pow(1.-cv,5.);
  col+=room(R,W,mix(.06,.15,flat_))*fr*(1.-bare)*(1.-edge*.6)*mix(8.5,6.,flat_)*min(ao+.15,1.)*(.35+.65*key/2.);
  col*=uDim;
  // ひび：細い溝。へりに白い欠けが少し見える
  float cd=texture(uCrack,uv).r*.06;
  col=mix(col,vec3(.010,.008,.007),(1.-smoothstep(.0035,.0095,cd))*(uPiece>0.?.25:.96)*uCrackT);
  col+=vec3(.30,.27,.22)*dif*uDim*(1.-smoothstep(.0,.0045,abs(cd-.0115)))*uCrackT*(.12+.5*n2.g*n2.r);
  // 漆と金
  if(sd>-.012 && uPiece==0.){
    vec4 l=textureLod(uLac,uv,0.);
    float m=smoothstep(-.0024,.0024,sd), dome=1.-clamp(sd/.021,0.,1.);
    float gl=length(gs); gs*=gl>1.3?1.3/gl:1.;
    col*=1.-.45*smoothstep(-.012,.0,sd)*(1.-m);                                             // 盛り上がりの影
    vec3 M=normalize(N0-gs*(.06+.80*dome*dome));
    float ml=max(dot(M,L),0.)*key; vec3 Rm=reflect(-V,M), H=normalize(L+V);
    float wet=1.-smoothstep(uTime.z,1.,(uTime.x-l.g*uTime.w)/uTime.y), fm=.045+.955*pow(1.-max(dot(M,V),0.),5.);
    vec3 dryC=vec3(.105,.058,.040)*(sky*uAmb*1.2+warm*ml)*(.85+.3*n2.r);
    vec3 wetC=vec3(.010,.005,.004)*(uAmb+ml)+room(Rm,W,.03)*fm*17.+warm*pow(max(dot(M,H),0.),260.)*3.*key;
    vec3 lc=mix(dryC,wetC,wet);
    col=mix(col,lc,m);
    // 金粉：つぶの粗いつや。線のへりには下の弁柄漆がのぞく
    float gr=n2.g*.6+n2.r*.4, stick=smoothstep(gr*.8,gr*.8+.22,l.a)*step(.02,l.a), dull=smoothstep(uDull.x,uDull.y,l.b);
    vec4 f=texture(uNoise,nu*11.); vec3 G=normalize(M+(vec3(f.g,f.b,f.r)-.5)*vec3(.24,.24,.24));
    vec3 Rg=reflect(-V,G); vec3 e=room(Rg,W,.34)*1.55+vec3(.10,.085,.07)*(.4+uAmb)+warm*ml*.13;
    float sp=pow(max(dot(G,H),0.),60.);
    vec3 F0=mix(vec3(1.02,.655,.205),vec3(1.,.86,.55),pow(1.-max(dot(G,V),0.),5.));
    vec3 gold=F0*(e*1.35+warm*sp*1.7*key)+vec3(.17,.075,.012)*(.5+uAmb);
    gold+=vec3(1.,.88,.58)*smoothstep(.90,.99,f.g)*pow(max(dot(G,H),0.),12.)*2.4*key;
    gold=mix(gold,vec3(.20,.105,.035)*(.45+e*1.1+ml*.3),dull*.85);
    vec3 under=vec3(.20,.035,.018)*(sky*uAmb+warm*ml*.8);
    gold=mix(under,gold,smoothstep(.0002,.0042,sd+(gr-.5)*.003));
    col=mix(col,gold,m*stick);
  }
  // 粉
  if(uBlow.w>0.){
    float p=texture(uPow,uv).r, tq=n2.r*.45+n2.g*.35, c2=smoothstep(tq*.8,tq*.8+.18,p);
    c2*=smoothstep(-.02,.10,dot(vP,uBlow.xyz)-uFront+(n1.r-.5)*.7+(n2.r-.5)*.16);
#ifdef LITE
    vec4 f=n2.gbra;
#else
    vec4 f=texture(uNoise,nu*8.);
#endif
    float lum=f.g*.42+n2.r*.40+n1.b*.30;
    vec3 Np=normalize(N0+(vec3(f.g,f.r,f.b)-.5)*.55-clamp(gh3,-.4,.4));
    vec3 pc=mix(vec3(.23,.125,.030),vec3(.72,.45,.14),lum)*(sky*uAmb*.9+warm*(.10*key+max(dot(Np,L),0.)*key*.95))*ao;
#ifndef LITE
    pc+=vec3(1.,.80,.40)*smoothstep(.88,1.,texture(uNoise,nu*3.).g)*pow(max(dot(Np,normalize(L+V)),0.),9.)*2.2;
#endif
    col=mix(col,pc,c2);
  }
  o=vec4(film(col*1.15),1.);
}`;

// 割れ口の壁（土の断面）
export const wallVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aD;
uniform mat4 uVP,uM; out vec3 vP,vN; out float vD; void main(){ vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; vD=aD; gl_Position=uVP*w; }`;
export const wallFS = HEAD + `
in vec3 vP,vN; in float vD; out vec4 o; uniform vec3 uCam,uL,uG1; uniform float uAmb; uniform sampler2D uNoise;
${ROOM}
void main(){ vec3 V=normalize(uCam-vP),N=normalize(vN); if(dot(N,V)<0.) N=-N; vec3 Lv=uL-vP; float key=3.4/(1.+.33*dot(Lv,Lv));
  vec4 n=texture(uNoise,vP.xz*2.+vP.y*3.), f=texture(uNoise,vP.xz*7.+vP.y*5.); N=normalize(N+(vec3(n.r,f.g,n.b)-.5)*.7);
  vec3 c=mix(vec3(.46,.37,.27),vec3(.60,.52,.41),n.r)*(.8+.35*f.g); c=mix(uG1,c,smoothstep(.0,.10,vD)*smoothstep(1.,.90,vD));
  vec3 L=normalize(Lv); c*=vec3(.55,.67,.85)*uAmb+vec3(1.,.89,.74)*(max(dot(N,L),0.)*.8+.18)*key; o=vec4(film(c*1.05),1.); }`;

export const tableVS = HEAD + `
layout(location=0) in vec3 aP; uniform mat4 uVP; out vec3 vP; void main(){ vP=aP; gl_Position=uVP*vec4(aP,1.); }`;
export const tableFS = HEAD + `
in vec3 vP; out vec4 o;
uniform sampler2D uNoise; uniform vec3 uCam,uL; uniform float uAmb,uDim,uShadow,uFront; uniform vec4 uBlow; uniform vec3 uR[5]; // uR=(半径,高さ,ぼけ)
${ROOM}
void main(){
  vec2 p=vP.xz; vec3 V=normalize(uCam-vP), Lv=uL-vP, L=normalize(Lv), W=normalize(uL);
  // 古い板の木目
#ifdef LITE
  vec4 b=texture(uNoise,vec2(p.x*.11,p.y*2.1)), c=texture(uNoise,vec2(p.x*.55,p.y*9.)); float g=.11+b.r*.45+c.r*.44;
  vec3 w=mix(vec3(.0085,.0048,.0032),vec3(.060,.031,.017),smoothstep(.22,.82,g))*.9;
#else
  vec4 w0=texture(uNoise,vec2(p.x*.035+floor(p.y*.42+.31)*.37,p.y*.10)); float yy=p.y+(w0.r-.5)*.30+floor(p.y*.42+.31)*.23;
  float ring=.5+.5*sin(yy*30.+w0.b*14.); vec4 b=texture(uNoise,vec2(p.x*.11,yy*2.1)), c=texture(uNoise,vec2(p.x*.55,yy*9.));
  float g=ring*.22+b.r*.36+c.r*.42;
  vec3 w=mix(vec3(.0085,.0048,.0032),vec3(.060,.031,.017),smoothstep(.22,.82,g)); w*=.72+.5*c.g*smoothstep(.3,.7,c.b);
  float seam=abs(fract(p.y*.42+.31)-.5); w*=mix(.2,1.,smoothstep(.0,.010,.5-seam));
#endif
  // 器の影：光へ向かう途中に器があるかを、5つの高さで見る
  float sh=1.; 
#ifdef LITE
  for(int i=0;i<5;i+=2)
#else
  for(int i=0;i<5;i++)
#endif
  { vec3 q=uR[i]; float d=length(p+Lv.xz*(q.y/max(uL.y,.1))); sh=min(sh,mix(1.,smoothstep(q.x-q.z*.8,q.x+q.z,d),.93)); }
  float con=smoothstep(uR[0].x*.80,uR[0].x*1.0+.34,length(p)); con=.18+.82*con;
  sh=mix(1.,sh,uShadow); con=mix(1.,con,uShadow);
  float key=3.4/(1.+.33*dot(Lv,Lv)); vec3 N=normalize(vec3((b.r-.5)*.05,1.,(c.r-.5)*.10));
  vec3 col=w*(vec3(.55,.67,.85)*uAmb*1.1*con+vec3(1.,.89,.74)*key*max(L.y,0.)*sh*(.4+.6*con));
#ifndef LITE
  float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);
  col+=room(reflect(-V,N),W,.30)*fr*(1.1+1.2*g)*sh*con;
#endif
  if(uBlow.w>0.){ float r0=uR[4].x>uR[1].x?uR[4].x:uR[1].x; float q=smoothstep(r0+.75,r0-.05,length(p)); float s=smoothstep(1.-q*.17,1.,texture(uNoise,p*2.1).g)*uBlow.w;
    s*=smoothstep(-.1,.2,dot(vP,uBlow.xyz)-uFront); col=mix(col,vec3(.50,.29,.07)*(.3+.7*sh),s*.8); }
  col*=smoothstep(4.4,.8,length(p))*uDim;
  o=vec4(film(col*1.15+vec3(.0036,.0028,.0025)),1.);
}`;

export const toolVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aT;
uniform mat4 uVP,uM; out vec3 vP,vN,vO; out vec4 vC;
void main(){ vec4 w=uM*vec4(aP,1.); vO=aP; vP=w.xyz; vN=mat3(uM)*aN; vC=aT; gl_Position=uVP*w; }`;
export const toolFS = HEAD + `
in vec3 vP,vN,vO; in vec4 vC; out vec4 o; uniform vec3 uCam,uL; uniform float uAmb,uAlpha; uniform sampler2D uNoise;
${ROOM}
void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP),L=normalize(uL-vP); float a=atan(vO.z,vO.x);
  float hair=step(vC.a,.01); float s=texture(uNoise,vec2(a*2.6,vO.y*.25)).r, st=texture(uNoise,vec2(a*.32,vO.y*.12)).r;
  vec3 b=vC.rgb*mix(.75+.5*st,.55+.9*s,hair); N=normalize(N+hair*(s-.5)*vec3(.5,.0,.5));
  vec3 c=b*(vec3(.55,.67,.85)*uAmb*1.1+vec3(1.,.89,.74)*max(dot(N,L)*.75+.25,0.)*1.35);
  float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.); c+=room(reflect(-V,N),normalize(uL),.12)*fr*vC.a*7.;
  o=vec4(film(c*1.15),uAlpha); }`;

export const partVS = HEAD + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC;
uniform mat4 uVP; uniform float uPx; out vec4 vC;
void main(){ gl_Position=uVP*vec4(aP.xyz,1.); gl_PointSize=max(1.,aP.w*uPx/gl_Position.w); vC=aC; }`;
export const partFS = HEAD + `
in vec4 vC; out vec4 o;
void main(){ float d=length(gl_PointCoord-.5)*2.; float a=vC.a*(1.-smoothstep(.25,1.,d)); o=vec4(vC.rgb*a,a); }`;
