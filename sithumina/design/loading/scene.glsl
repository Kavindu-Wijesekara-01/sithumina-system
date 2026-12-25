#version 300 es
precision highp float; precision highp int;
// SCENE is defined by render.mjs: 1 house moving, 2 parcels, 3 chilled food, 4 large loads
uniform vec2 uOff; uniform int uFrame, uMode; out vec4 o;
uniform sampler2D uSide, uSticker; uniform mat3 uH; uniform vec2 uSize;
// Each scene's own lorry (metres): W, H, LB body; FLR floor height; RL ramp; K how far the camera stands; AX rear axle;
// ST sticker (distance of its rear edge from the back, middle height, width); PAINT body colour; RIB corrugated
#if SCENE==1
const float W=2.2,H=2.4,LB=5.4,FLR=1.11,RL=3.,K=1.36,AX=2.14,WR=.49,CAB=1.9;const vec3 ST=vec3(1.42,1.42,3.3),PAINT=vec3(.50,.035,.03);const float RIB=1.;
#elif SCENE==2
const float W=1.55,H=1.55,LB=2.5,FLR=.66,RL=2.1,K=.93,AX=1.02,WR=.31,CAB=1.6;const vec3 ST=vec3(.96,.90,1.42),PAINT=vec3(.80,.81,.82);const float RIB=0.;
#elif SCENE==3
const float W=1.95,H=2.05,LB=4.4,FLR=.82,RL=2.6,K=1.17,AX=1.83,WR=.41,CAB=1.6;const vec3 ST=vec3(1.24,1.18,2.6),PAINT=vec3(.80,.81,.82);const float RIB=0.;
#else
const float W=2.3,H=2.45,LB=6.,FLR=1.08,RL=3.1,K=1.38,AX=2.2,WR=.5,CAB=1.9;const vec3 ST=vec3(1.48,1.34,3.9),PAINT=vec3(.80,.81,.82);const float RIB=1.;
#endif
// The camera and the lorry's place were worked out from the photo (metres; F in photo pixels)
const float F=1500.; const vec3 CAM=vec3(0,1.18*K,0), L=vec3(-.36*K,FLR,6.47*K);
const vec3 U=vec3(.89,0,.455), V=vec3(-.455,0,.89);
uint s_; float rnd(){s_=s_*747796405u+2891336453u;uint w=((s_>>((s_>>28u)+4u))^s_)*277803737u;return float((w>>22u)^w)/4294967296.;}
float h1(float n){return fract(sin(n*91.7)*43758.5);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float n=dot(i,vec3(1,57,113));
 return mix(mix(mix(h1(n),h1(n+1.),f.x),mix(h1(n+57.),h1(n+58.),f.x),f.y),mix(mix(h1(n+113.),h1(n+114.),f.x),mix(h1(n+170.),h1(n+171.),f.x),f.y),f.z);}
float rb(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cy(vec3 p,float r,float h){vec2 d=vec2(length(p.xz)-r,abs(p.y)-h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,c=b-a;return length(q-c*clamp(dot(q,c)/dot(c,c),0.,1.))-r;}
vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);}
float R; vec3 C; float G; // distance, colour, gloss
#define ADD(D,K,S) {float d_=D;if(d_<R){R=d_;C=K;G=S;}}
vec3 card(vec3 q,vec3 b,float k){vec3 c=mix(vec3(.66,.47,.29),vec3(.76,.57,.37),h1(k));c*=.94+.1*n3(q*vec3(9,60,9)+k);
 if(abs(q.z)<.028&&(q.y>b.y-.012||q.y>b.y*.45||q.y<-b.y*.7))c=vec3(.80,.64,.42);
 else if(abs(q.z)<.0015+.028&&q.y>b.y-.012)c*=.7;
 if(q.x<-b.x+.006&&abs(q.z-b.z*.5)<b.z*.28&&abs(q.y+b.y*.25)<b.y*.25)c=vec3(.93);
 return c;}
void box(vec3 p,vec3 at,vec3 b,float a){vec3 q=ry(p-at-vec3(0,b.y,0),a);float d=rb(q,b,.012);if(d<R){R=d;C=card(q,b,at.x*7.+at.z*3.+at.y);G=0.;}}
vec3 wood(vec3 q,vec3 c){return c*(.8+.35*n3(vec3(q.x*30.,q.y*2.5,q.z*30.)));}
// Ramp space: x across, y above the ramp, z down along it
const float TH=asin(FLR/RL);
vec3 rs(vec3 p){vec3 q=p-vec3(W*.5,0,0);return vec3(q.x,q.y*cos(TH)-q.z*sin(TH),-q.z*cos(TH)-q.y*sin(TH));}
void ramp(vec3 p){vec3 q=rs(p)-vec3(0,-.03,RL*.5);float d=rb(q,vec3(.58,.028,RL*.5+.03),.01);
 float rib=abs(fract(q.z*9.)-.5);ADD(d,mix(vec3(.33,.34,.36),vec3(.50,.52,.54),step(.2,rib)),.3)
 ADD(rb(vec3(abs(q.x)-.57,q.y-.03,q.z),vec3(.018,.05,RL*.5+.03),.008),vec3(1.,.53,.005),.2)}
bool CABON; // the cab is a photograph; only its shadow comes from here
float corr(float z){return smoothstep(.16,.30,abs(fract(z/.30)-.5));}
void lorry(vec3 p){
 vec3 m=vec3(abs(p.x-W*.5),p.yz);float o=rb(p-vec3(W*.5,H*.5-.05,LB*.5),vec3(W*.5,H*.5+.05,LB*.5),.015);
 if(o<R+.3){float rib=RIB*.022*corr(p.z)*step(.12,p.z)*step(.09,p.y)*step(p.y,H-.09);if(abs(p.z-ST.x-ST.z*.5)<ST.z*.5+.03&&abs(p.y-ST.y)<ST.z*.2143+.03)rib=0.;
  float i=rb(p-vec3(W*.5,(H-.06)*.5,LB*.5-.1),vec3(W*.5-.055,(H-.06)*.5,LB*.5+.02),.0);
  if(i<.03){ // inside
   vec3 k=vec3(.62,.63,.63);if(p.y<.012){k=vec3(.36,.35,.33)*(.75+.3*step(.12,abs(fract(p.x*7.)-.5)));}
   else if(p.y<.42)k=vec3(.40,.41,.42);
   if(RIB<.5&&(abs(p.y-H*.40)<.045||abs(p.y-H*.72)<.045))k=mix(vec3(.16,.17,.17),vec3(.5),step(.35,abs(fract(p.z*14.)-.5))*step(abs(fract(p.y/.09+.5-H*.4/.09)-.5),.3)*.4);
   if(p.z<.06)k=PAINT;ADD(max(o,-i),k,.05)}
  else{vec3 k=PAINT;float x=p.x;
   if(p.y<.0)k=RIB>.5?PAINT*.8:vec3(.42,.43,.44);if(RIB<.5&&(p.y>H-.07||p.z<.07||p.z>LB-.07))k=vec3(.55,.56,.57);
   float d=max(o,-i);if(x<.05)d=max(d,rib-x);
   if(x<.05){vec2 u=vec2((ST.x+ST.z-p.z)/ST.z,(ST.y+ST.z*.2143-p.y)/(ST.z*.4287));if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.)k=pow(textureLod(uSticker,u,1.3).rgb,vec3(2.2))*.92;}
   ADD(d*(RIB>.5?.8:1.),k,.08)}
 }else if(o<R)R=o;
#if SCENE==3
 ADD(rb(p-vec3(W*.5,H-.40,LB+.30),vec3(W*.5-.01,.34,.32),.07),vec3(.78),.2)
#endif
 // Left door, folded flat along the side, with its bars and hinges
 {vec3 q=p-vec3(-.045,H*.5,W*.25+.02);float d=rb(q,vec3(.022,H*.5-.03,W*.25-.02),.008);if(d<R+.1){
  vec3 k=PAINT*1.0;if(max(abs(q.y)-(H*.5-.06),abs(q.z)-(W*.25-.05))>0.)k=vec3(.06);ADD(d,k,.08)
  if(RIB>.5){ADD(cap(vec3(q.x+.04,q.y,abs(q.z)-W*.10),vec3(0,-H*.47,0),vec3(0,H*.47,0),.014),vec3(.62),.4)
   ADD(rb(vec3(q.x+.045,q.y+H*.12,q.z),vec3(.014,.018,W*.15),.005),vec3(.55),.4)}
  ADD(rb(vec3(p.x+.02,abs(abs(q.y)-H*.22)-H*.17,p.z+.005),vec3(.035,.05,.022),.008),vec3(.5),.4)}}
 // Rear sill, bumper, lamps, flaps, axle and both pairs of rear wheels
 ADD(rb(p-vec3(W*.5,-.085,.03),vec3(W*.5,.075,.05),.008),RIB>.5&&SCENE==1?PAINT:vec3(.60,.61,.62),.1)
 float und=-FLR;ADD(rb(p-vec3(W*.5,-.22,1.5),vec3(W*.23,.10,1.5),.02),vec3(.018),.1)
 ADD(rb(p-vec3(W*.5,und+FLR*.50,.06),vec3(W*.46,.05,.035),.012),vec3(.03),.2)
 ADD(rb(vec3(m.x-W*.28,p.y-(und+FLR*.66),p.z-.14),vec3(.025,FLR*.18,.03),.005),vec3(.03),.1)
 {vec3 q=vec3(m.x-W*.5+.20,p.y+.235,p.z-.03);float d=rb(q,vec3(.17,.055,.03),.012);float x=p.x<W*.5?-q.x:q.x;x=q.x;vec3 k=x>.06?vec3(.95,.25,.01):x>-.06?vec3(.65,.01,.01):vec3(.75);if(abs(q.y)>.045||abs(q.x)>.158)k=vec3(.02);ADD(d,k,.5)}
 {vec3 q=vec3(m.x-W*.5+.24,p.y-und-WR,p.z-AX);float r=length(q.yz);float a=.21;vec2 e=vec2(r-WR*.99,abs(abs(q.x)-.115)-.095);
  float d=length(max(e+.04,0.))+min(max(e.x,e.y)+.04,0.)-.04;float g=r>WR-.03?step(.42,abs(fract(q.x*22.)-.5)):0.;ADD(d,vec3(.022)*(1.-.6*g),.08)
  ADD(rb(vec3(m.x-W*.5+.24,p.y-und-WR*.95,p.z-AX+WR+.16),vec3(.22,WR*.62,.008),.004),vec3(.025),.05)
  ADD(cap(vec3(p.x-W*.5,q.yz),vec3(-W*.4,0,0),vec3(W*.4,0,0),.06),vec3(.03),.1)}
 if(CABON){ADD(rb(p-vec3(W*.5,.30,LB+CAB*.5),vec3(W*.46,FLR*.55+.75,CAB*.5-.05),.1),vec3(.7),0.)
  ADD(rb(vec3(m.x-W*.5+.15,p.y-und-WR,p.z-LB-CAB*.45),vec3(.12,WR,WR),.1),vec3(.05),0.)
  ADD(rb(p-vec3(W*.5,-FLR*.45,LB*.6),vec3(W*.42,FLR*.2,LB*.3),.05),vec3(.05),0.)}
}
void sofa(vec3 q){ // x along the seat, z forwards, stands on y=0
 vec3 k=vec3(.055,.21,.25)*(.93+.14*n3(q*140.));vec3 m=vec3(abs(q.x),q.yz);
 ADD(rb(q-vec3(0,.24,0),vec3(.80,.13,.40),.04),k,0.)
 ADD(rb(q-vec3(0,.55,-.32),vec3(.80,.32,.11),.08),k,0.)
 ADD(rb(m-vec3(.74,.37,.02),vec3(.12,.25,.42),.08),k,0.)
 ADD(rb(m-vec3(.315,.44,.07),vec3(.31,.09,.36),.06),k*1.18,0.)
 ADD(rb(m-vec3(.315,.68,-.17),vec3(.30,.21,.10),.08),k*1.12,0.)
 ADD(rb(ry(q-vec3(-.40,.66,.0),.35),vec3(.19,.17,.06),.06),vec3(1.,.58,.02),0.)
 ADD(cap(m-vec3(.68,0,0),vec3(0,.02,.3),vec3(0,.12,.3),.025),vec3(.20,.11,.05),0.)}
void crate(vec3 p,vec3 at,float a,vec3 k,int what){vec3 q=ry(p-at,a);vec3 b=vec3(.21,.145,.30);
 float bd=rb(q-vec3(0,b.y,0),b+.03,.0);if(bd>R)return; if(bd>.12){if(bd<R){R=bd;C=k;G=.1;}return;}
 vec3 c=q-vec3(0,b.y,0);float d=rb(c,b,.02);d=max(d,-rb(c-vec3(0,.03,0),b-vec3(.016,0,.016),.02));
 float slot=max(abs(abs(c.y+.015)-.045)-.022,abs(fract(c.z*12.)-.5)/12.-.030);if(abs(c.x)>b.x-.03)d=max(d,-slot);
 d=min(d,rb(vec3(c.x,c.y-b.y+.012,c.z),b*vec3(1,0,1)+vec3(.012,.012,.012),.008));
 d=max(d,-rb(c-vec3(0,.1,0),b-vec3(.016,-.0,.016),.01));ADD(d,k,.15)
 if(what==0)return;
 if(what==3){vec2 g=clamp(round(c.xz/.095),vec2(-1.5+.5,-2),vec2(1,2));vec3 e=c-vec3(g.x*.115,.0,g.y*.112);e.x=c.x-clamp(round(c.x/.13),-1.,1.)*.13;
  float bt=min(cy(e-vec3(0,.02,0),.044,.13)-.008,cap(e,vec3(0,.15,0),vec3(0,.20,0),.022));ADD(bt,vec3(.93,.94,.95),.3)
  ADD(cy(e-vec3(0,.225,0),.026,.016),vec3(.02,.16,.62),.2)return;}
 float sz=what==2?.062:.042;vec2 g=round(c.xz/(sz*1.9));g=clamp(g,-floor((b.xz-sz-.01)/(sz*1.9)),floor((b.xz-sz-.01)/(sz*1.9)));
 float j=h1(g.x*3.1+g.y*7.7+at.z);vec3 e=c-vec3(g.x*sz*1.9,.095+.03*j,g.y*sz*1.9);
 vec3 kk=what==1?vec3(.75,.045,.02):vec3(.86,.33,.02);kk*=.8+.4*j;float dd=length(e*vec3(1,1.08,1))-sz;
 if(what==1&&e.y>sz*.72)kk=vec3(.06,.25,.03);ADD(dd*.9,kk,.35)
 ADD(rb(c-vec3(0,.05,0),vec3(b.x-.02,.05,b.z-.02),.01),kk*.5,0.)}
void foam(vec3 p,vec3 at,float a,bool lid){vec3 q=ry(p-at,a);vec3 b=vec3(.24,.16,.33);vec3 c=q-vec3(0,b.y,0);
 float d=rb(c,b,.025);vec3 k=vec3(.90,.93,.95)*(.96+.06*n3(q*90.));
 if(lid){float sl=abs(c.y-.085)-.004;d=max(d,-max(sl,-(rb(c,b-.012,.02))));}
 else d=max(d,-rb(c-vec3(0,.08,0),b-vec3(.04,.0,.04),.01));
 // A blue snowflake on the sides
 vec2 f=vec2(c.z,c.y+.03);if(c.x<-b.x+.01||c.z<-b.z+.01){if(c.z<-b.z+.01)f.x=c.x;float an=atan(f.y,f.x),r=length(f);an=mod(an+.5236,1.0472)-.5236;vec2 g=r*vec2(cos(an),abs(sin(an)));
  float fl=min(max(g.y-.006,g.x-.075),max(abs(dot(g-vec2(.045,0),vec2(-.7,.7)))-.005,max(g.x-.068,.045-g.x)));if(fl<0.)k=vec3(.02,.22,.68);}
 ADD(d,k,.05)
 if(!lid){vec3 e=c;vec2 g=clamp(round(e.xz/.07),vec2(-2,-3),vec2(2,3));float j=h1(g.x*5.+g.y*11.);e.xz-=g*.07;e.y-=.105+.035*j;
  ADD(rb(ry(vec3(e.x,e.y*.9+e.z*.4*(j-.5),e.z),j*3.),vec3(.026),.007)*.85,vec3(.74,.88,.97),.9)
  ADD(rb(c-vec3(0,.02,0),vec3(b.x-.05,.07,b.z-.05),.01),vec3(.6,.76,.88),.2)}}
void tyre(vec3 q,float k){ // axle along x
 float r=length(q.yz)/k,w=q.x/k;if(max(r-.86,abs(w)-.34)*k>R)return;float an=atan(q.z,q.y);
 vec2 e=abs(vec2(r-.545,w))-vec2(.235,.265)+.09;float d=length(max(e,0.))+min(max(e.x,e.y),0.)-.09;
 float sd=w>0.?.5:0.,ph=fract(an*22./6.28318+sd+abs(w)*1.7)-.5;
 float lug=smoothstep(.27,.2,abs(ph))*smoothstep(.66,.72,r)*smoothstep(.0,.03,abs(w)-.012);d-=.04*lug;
 vec3 c=vec3(.022,.022,.024)*(.8+.5*n3(q*50.));if(r>.8&&lug>.5)c=vec3(.05,.048,.045);
 if(abs(r-.5)<.007||abs(r-.62)<.004)c*=1.9;ADD(d*.55*k,c,.12)
 float rim=max(abs(r-.31)-.035,abs(w)-.2);float dish=max(r-.32,abs(w)-.07-.05*smoothstep(.2,.3,r));
 float ba=mod(an+.314,.6283)-.314;vec3 bo=vec3(abs(w)-.075,r*sin(ba),r*cos(ba)-.19);
 ADD(min(rim,dish)*.8*k,vec3(1.,.55,.01),.45)ADD((length(bo)-.022)*k,vec3(.35),.6)
 ADD(max(r-.09,abs(w)-.10)*k,vec3(.10),.4)}
void map(vec3 p,bool inside){R=1e3;C=vec3(1);G=0.;lorry(p);vec3 g=p;g.y+=FLR; float X=W-1.955; // g: height above the road
#if SCENE==1
 ramp(p);vec3 q=rs(p);
 sofa(ry(vec3(q.x,q.y,q.z-1.45),-1.5708));
 box(g,vec3(-.55,0,-1.0),vec3(.24,.20,.27),.2);box(g,vec3(-.52,.40,-1.02),vec3(.19,.15,.21),-.15);box(g,vec3(-.02,0,-1.25),vec3(.17,.14,.19),.5);
 // Pot plant
 {vec3 e=g-vec3(2.30+X,0,-1.35);ADD((length(vec2(length(e.xz)-.0,0.))-(.13+.12*e.y))*.9>abs(e.y-.17)-.17?(length(e.xz)-(.13+.12*e.y))*.9:abs(e.y-.17)-.17,vec3(.9,.9,.88),.2)
  if(length(e-vec3(0,.75,0))<.75+R){for(int i=0;i<9;i++){float f=float(i),t=f*2.4,l=.38+.22*h1(f);vec3 dir=vec3(cos(t),1.3+h1(f+3.)*1.4,sin(t));dir=normalize(dir);
   vec3 a=e-vec3(0,.32,0);vec3 top=dir*l;ADD(cap(a,vec3(0),top,.007),vec3(.12,.22,.05),0.)
   vec3 m=a-top;vec3 sd=normalize(cross(dir,vec3(0,1,0)));vec3 nn=cross(sd,dir);vec3 le=vec3(dot(m,sd),dot(m,nn)+.8*dot(m,dir)*dot(m,dir),dot(m,dir)-.13);
   ADD((length(le/vec3(.085,.012,.19))-1.)*.010,mix(vec3(.03,.20,.05),vec3(.10,.34,.08),h1(f+9.)),.25)}}}
 // Floor lamp
 {vec3 e=g-vec3(2.0+X,0,-.75);ADD(cy(e-vec3(0,.02,0),.14,.018),vec3(.05),.4)ADD(cap(e,vec3(0),vec3(0,1.45,0),.012),vec3(.05),.4)
  float sh=max(abs(length(e.xz)-(.20-.28*(e.y-1.35)))-.005,abs(e.y-1.45)-.15);ADD(sh*.9,vec3(1.,.86,.62),0.)}
 if(inside){vec3 e=p-vec3(1.66,.825,.80);vec3 k=wood(e,vec3(.42,.22,.10));if(abs(e.z)<.006||abs(abs(e.z)-.44)<.006&&false)k*=.25; // wardrobe, doors facing the camera side
  float d=rb(e,vec3(.30,.82,.52),.012);d=max(d,-max(max(abs(e.z)-.004,-.29-e.x),e.x+.27));if(e.x<-.29&&abs(e.z)<.006)k=vec3(.03);ADD(d,k,.12)
  ADD(cap(vec3(e.x+.32,e.y,abs(e.z)-.06),vec3(0,-.10,0),vec3(0,.10,0),.012),vec3(.7),.6)
  box(p,vec3(.50,0,.55),vec3(.27,.23,.28),.05);box(p,vec3(.50,.46,.55),vec3(.23,.19,.26),-.1);box(p,vec3(.52,.84,.6),vec3(.20,.15,.21),.15);
  box(p,vec3(1.0,0,1.9),vec3(.40,.38,.36),0.);box(p,vec3(1.02,.76,1.9),vec3(.36,.30,.33),.06);box(p,vec3(.55,0,1.25),vec3(.30,.32,.30),0.);box(p,vec3(.55,.64,1.25),vec3(.28,.28,.30),.08);}
#elif SCENE==2
 ramp(p);vec3 q=rs(p);
 {vec3 e=ry(q-vec3(0,0,1.02),0.);float t=.42;e.yz=mat2(cos(t),sin(t),-sin(t),cos(t))*(e.yz-vec2(.10,.0)); // hand truck leaning back down the ramp
  vec3 m=vec3(abs(e.x),e.yz);vec3 red=vec3(.62,.03,.03);
  ADD(cap(m,vec3(.17,0,.0),vec3(.17,1.30,.0),.019),red,.4)ADD(cap(e,vec3(-.17,1.30,0),vec3(.17,1.30,0),.019),red,.4)
  for(int i=0;i<4;i++){float y=.2+.3*float(i);ADD(cap(e,vec3(-.17,y,0),vec3(.17,y,0),.012),red,.4)}
  ADD(rb(e-vec3(0,.0,-.16),vec3(.23,.010,.18),.005),vec3(.45),.5)
  {vec3 w=(m-vec3(.25,.03,.10)).yxz;ADD(cy(w,.115,.028)-.008,vec3(.03),.1)ADD(cy(w,.05,.04),vec3(.8),.5)}
  box(e,vec3(0,.02,-.25),vec3(.27,.19,.22),0.);box(e,vec3(.01,.40,-.24),vec3(.25,.17,.21),.05);box(e,vec3(-.01,.74,-.22),vec3(.21,.14,.19),-.08);}
 box(g,vec3(-.60,0,-.95),vec3(.26,.22,.28),.15);box(g,vec3(-.60,.44,-.95),vec3(.21,.15,.23),-.12);box(g,vec3(-.05,0,-1.3),vec3(.18,.13,.21),.5);
 box(g,vec3(2.12+X,0,-.95),vec3(.28,.24,.28),-.2);box(g,vec3(2.10+X,.48,-.95),vec3(.24,.19,.25),.1);box(g,vec3(2.2+X,0,-1.62),vec3(.19,.15,.20),.35);
 for(int c=0;c<3;c++)for(int a=0;a<3;a++){float y=0.;for(float i=0.;i<3.;i++){float k=h1(float(c*17+a*5)+i*3.);vec3 b=vec3(.215,.15+.055*k,.23);
   if(y+2.*b.y<1.36-.38*h1(float(a*3+c)+2.))box(p,vec3(.30+.475*float(a),y,.42+.52*float(c)),b,.08*(k-.5));y+=2.*b.y+.004;}}
#elif SCENE==3
 ramp(p);vec3 q=rs(p);
 vec3 blu=vec3(.02,.16,.55),grn=vec3(.03,.36,.12);
 crate(q,vec3(-.02,0,1.12),1.5708,blu,0);crate(q,vec3(-.02,.29,1.12),1.5708,grn,0);crate(q,vec3(-.02,.58,1.12),1.5708,blu,1);
 crate(g,vec3(-.60,0,-.95),.12,grn,0);crate(g,vec3(-.60,.29,-.95),.12,grn,2);foam(g,vec3(.02,0,-1.35),.45,false);
 foam(g,vec3(2.10,0,-.95),-.15,true);foam(g,vec3(2.10,.32,-.95),-.05,true);crate(g,vec3(2.0,0,-1.62),.05,blu,3);
 if(inside){for(int c=0;c<3;c++){float z=.55+.68*float(c);for(int i=0;i<4;i++){float y=.325*float(i);foam(p,vec3(1.62,y,z),.0,true);if(i<3||c>0)foam(p,vec3(1.10,y,z),.03,true);}
   for(int i=0;i<4;i++)crate(p,vec3(.45,.292*float(i),z),0.,(i+c)%2==0?blu:grn,i==3?(c==0?3:2):0);}}
#else
 ramp(p);vec3 q=rs(p);
 tyre(q-vec3(0,.95,1.62),1.1);
 tyre(ry(g-vec3(2.95,.74,-.75),.55),.90);
 {vec3 e=ry(g-vec3(-.45,.40,-1.15),.15);vec3 b=vec3(.45,.40,.48);float d=rb(e,b,.008);vec3 k=wood(e.yxz,vec3(.70,.47,.24)); // timber crate
  float pl=abs(fract(e.y*5.)-.5);d=max(d,-(max(.47-pl,-(rb(e,b-.012,0.)))/5.));vec3 f=abs(e)-b;
  float fr=rb(vec3(abs(e.x)-b.x,abs(e.y)-b.y+.04,e.z),vec3(.014,.045,b.z+.01),.004);fr=min(fr,rb(vec3(e.x,abs(e.y)-b.y+.04,abs(e.z)-b.z),vec3(b.x+.01,.045,.014),.004));
  fr=min(fr,rb(vec3(abs(e.x)-b.x+.03,e.y,abs(e.z)-b.z+.03),vec3(.047,b.y,.047),.004));ADD(d,k,0.)ADD(fr,wood(e.yxz+3.,vec3(.78,.55,.30)),0.)}
 if(inside){tyre(p-vec3(1.72,.95,1.12),1.1);tyre(p-vec3(.70,.95,1.35),1.1);tyre(p-vec3(1.2,.95,3.3),1.1);}
#endif
}
vec3 toL(vec3 w){vec3 d=w-L;return vec3(dot(d,U),d.y,dot(d,V));}
vec3 dL(vec3 d){return vec3(dot(d,U),d.y,dot(d,V));}
bool march(vec3 ro,vec3 rd,bool ins,float tm,int n,out float t){t=0.;for(int i=0;i<n;i++){map(ro+rd*t,ins);if(R<.0006*(1.+t*.3))return true;t+=R*.92;if(t>tm)break;}return false;}
vec3 nor(vec3 p,bool ins){vec2 e=vec2(.0012,-.0012);vec3 n=vec3(0);map(p+e.xyy,ins);n+=e.xyy*R;map(p+e.yyx,ins);n+=e.yyx*R;map(p+e.yxy,ins);n+=e.yxy*R;map(p+e.xxx,ins);n+=e.xxx*R;return normalize(n);}
vec3 cosd(vec3 n){float a=6.28318*rnd(),z=rnd()*2.-1.;return normalize(n+vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z)*.999);}
vec3 sun(){vec3 r=vec3(rnd(),rnd(),rnd())-.5;return dL(normalize(vec3(-.55,1.05,-.75)+r*.75));}
vec3 sky(vec3 d){return vec3(.98,1.,1.03)*mix(.62,1.12,smoothstep(-.2,.8,d.y));}
void main(){ivec2 ip=ivec2(gl_FragCoord.xy);s_=uint(ip.x*1973+ip.y*9277+uFrame*26699)|1u;for(int i=0;i<3;i++)rnd();
 vec2 px=vec2(gl_FragCoord.x-.5+rnd(),SIZE.y-gl_FragCoord.y-.5+rnd())/SCALE-uOff;
 vec3 rd=dL(normalize(vec3((px.x-489.)/F,-(px.y-380.)/F,1.))),ro=toL(CAM);
 bool ins=true;CABON=uMode==1;float t;
 if(uMode==1){ // how much light the road loses
  o=vec4(0,0,0,1);float tf=(-FLR-ro.y)/rd.y;if(tf<0.)return;vec3 p=ro+rd*tf;if(length(p.xz-vec2(W*.5,LB*.4))>9.)return;p.y+=.004;float x;
  float a=march(p,cosd(vec3(0,1,0)),ins,5.,60,x)?1.:0.,b=march(p,sun(),ins,7.,80,x)?1.:0.;o.r=a*.55+b*.45;return;}
 bool hit=march(ro,rd,ins,24.,220,t);float ts=-ro.x/rd.x;
 if(ts>0.&&(!hit||ts<t+.05)){vec3 p=ro+rd*ts;vec3 h=uH*vec3(p.z,p.y,1);vec2 u=h.xy/h.z/uSize;
  if(h.z>0.&&p.z>-.2&&p.z<LB+CAB+1.&&min(u.x,u.y)>0.&&max(u.x,u.y)<1.&&(p.y<-.04||p.z>LB-.0)&&!(hit&&t<ts-.05)){vec4 c=textureLod(uSide,u,0.);if(rnd()<c.a){vec3 k=pow(c.rgb/1.,vec3(2.2));o=vec4(k,1);return;}}}
 if(!hit){o=vec4(0);return;}
 vec3 p=ro+rd*t;map(p,ins);vec3 al=C;float gl=G;vec3 n=nor(p,ins);bool deep=p.z>.06&&p.x>.04&&p.x<W-.04&&p.y>-.01&&p.y<H-.05;p+=n*.004;vec3 c=vec3(0);float x;
 vec3 l=sun();float nl=max(dot(n,l),0.);if(nl>0.&&!march(p,l,ins||deep,5.,60,x)){c+=al*nl*1.0;c+=gl*.5*pow(max(dot(n,normalize(l-rd)),0.),40.);}
 vec3 d=cosd(n);if(march(p,d,ins||deep,4.,55,x)){c+=al*C*.42;}else if(d.y<0.&&p.y+.64<-d.y*3.)c+=al*vec3(.60,.59,.56);else c+=al*sky(d)*.72;
 vec3 rf=reflect(rd,n);float fr=gl*(.05+.5*pow(1.-max(dot(-rd,n),0.),4.));if(fr>.01&&!march(p,rf,ins||deep,3.,40,x))c+=fr*sky(rf);
 if(deep)c+=al*.30*mix(1.,.55,clamp(p.z/LB,0.,1.));CABON=false;
 o=vec4(c*.84,1.);}
