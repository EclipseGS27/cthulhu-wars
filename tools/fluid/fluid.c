// Bakes the game's smoke, fire, ink and splash flipbooks: a small 3D gas solver (MacCormack advection, vorticity confinement,
// red-black SOR pressure) and a ray marcher that writes light instead of colour, so the game can relight and tint each puff.
//   gcc -O3 -march=native -ffast-math fluid.c -o fluid -lm && ./fluid blast out.raw        (kinds: blast dust jet ink splash)
// Output: 64 tiles of 256 px, RGBA = lit from the left, heat (or glint), lit from the right, density.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define N 112
#define S (N*N*N)
#define I(i,j,k) ((i)+N*((j)+N*(k)))
#define TILE 256
typedef float F; static F *u,*v,*w,*d,*T,*p,*dv,*src,*a1,*a2,*cx,*cy,*cz,*cm; static int kind;
static F clampf(F x,F a,F b){return x<a?a:x>b?b:x;}
static F ss(F a,F b,F x){F t=clampf((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static unsigned seed=7; static F rnd(){seed=seed*1664525u+1013904223u;return (seed>>8)/16777216.f;}
static F hash3(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*2147483647u;h=(h^(h>>13))*1274126177u;return ((h^(h>>16))&0xffffff)/16777216.f;}
static F noise(F x,F y,F z){int i=floorf(x),j=floorf(y),k=floorf(z);F f=x-i,g=y-j,h=z-k;f=f*f*(3-2*f);g=g*g*(3-2*g);h=h*h*(3-2*h);F r=0;for(int c=0;c<8;c++)r+=hash3(i+(c&1),j+(c>>1&1),k+(c>>2))*((c&1)?f:1-f)*((c>>1&1)?g:1-g)*((c>>2)?h:1-h);return r;}
static inline F tri(const F*q,F x,F y,F z){x=clampf(x,0,N-1.001f);y=clampf(y,0,N-1.001f);z=clampf(z,0,N-1.001f);int i=x,j=y,k=z;F f=x-i,g=y-j,h=z-k;const F*b=q+I(i,j,k);
  F c0=(b[0]*(1-f)+b[1]*f)*(1-g)+(b[N]*(1-f)+b[N+1]*f)*g,c1=(b[N*N]*(1-f)+b[N*N+1]*f)*(1-g)+(b[N*N+N]*(1-f)+b[N*N+N+1]*f)*g;return c0*(1-h)+c1*h;}
static void advect(F*q,F dt,int sharp){ // q <- advected q
  for(int k=0;k<N;k++)for(int j=0;j<N;j++)for(int i=0;i<N;i++){int c=I(i,j,k);a1[c]=tri(q,i-dt*u[c],j-dt*v[c],k-dt*w[c]);}
  if(!sharp){memcpy(q,a1,S*4);return;}
  for(int k=0;k<N;k++)for(int j=0;j<N;j++)for(int i=0;i<N;i++){int c=I(i,j,k);a2[c]=tri(a1,i+dt*u[c],j+dt*v[c],k+dt*w[c]);}
  for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){int c=I(i,j,k);F x=clampf(i-dt*u[c],0,N-1.001f),y=clampf(j-dt*v[c],0,N-1.001f),z=clampf(k-dt*w[c],0,N-1.001f);const F*b=q+I((int)x,(int)y,(int)z);
    F lo=b[0],hi=b[0];for(int m=1;m<8;m++){F e=b[(m&1)+N*(m>>1&1)+N*N*(m>>2)];if(e<lo)lo=e;if(e>hi)hi=e;}a2[c]=clampf(a1[c]+.5f*(q[c]-a2[c]),lo,hi);}
  for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)memcpy(a1+I(1,j,k),a2+I(1,j,k),(N-2)*4);
  memcpy(q,a1,S*4);}
static void forces(F dt,F buoy,F weight,F eps){
  for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){int c=I(i,j,k);cx[c]=.5f*(w[c+N]-w[c-N]-v[c+N*N]+v[c-N*N]);cy[c]=.5f*(u[c+N*N]-u[c-N*N]-w[c+1]+w[c-1]);cz[c]=.5f*(v[c+1]-v[c-1]-u[c+N]+u[c-N]);cm[c]=sqrtf(cx[c]*cx[c]+cy[c]*cy[c]+cz[c]*cz[c]);}
  for(int k=2;k<N-2;k++)for(int j=2;j<N-2;j++)for(int i=2;i<N-2;i++){int c=I(i,j,k);F gx=cm[c+1]-cm[c-1],gy=cm[c+N]-cm[c-N],gz=cm[c+N*N]-cm[c-N*N],l=1/(sqrtf(gx*gx+gy*gy+gz*gz)+1e-4f);gx*=l;gy*=l;gz*=l;
    u[c]+=dt*eps*(gy*cz[c]-gz*cy[c]);v[c]+=dt*eps*(gz*cx[c]-gx*cz[c]);w[c]+=dt*eps*(gx*cy[c]-gy*cx[c])+dt*(buoy*T[c]-weight*d[c]);}}
static void calm(F*q,F a){memcpy(a1,q,S*4);for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){int c=I(i,j,k);q[c]=a1[c]*(1-a)+a/6*(a1[c+1]+a1[c-1]+a1[c+N]+a1[c-N]+a1[c+N*N]+a1[c-N*N]);}}
static void project(){
  for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){int c=I(i,j,k);F wd=k==1?0:w[c-N*N];dv[c]=.5f*(u[c+1]-u[c-1]+v[c+N]-v[c-N]+w[c+N*N]-wd)-src[c];}
  for(int it=0;it<44;it++)for(int r=0;r<2;r++)for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1+((j+k+r)&1);i<N-1;i+=2){int c=I(i,j,k);F dn=k==1?p[c]:p[c-N*N];p[c]+=1.75f*((p[c+1]+p[c-1]+p[c+N]+p[c-N]+p[c+N*N]+dn-dv[c])/6-p[c]);}
  for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){int c=I(i,j,k);u[c]-=.5f*(p[c+1]-p[c-1]);v[c]-=.5f*(p[c+N]-p[c-N]);w[c]-=.5f*(p[c+N*N]-(k==1?p[c]:p[c-N*N]));}
  for(int j=0;j<N;j++)for(int i=0;i<N;i++)w[I(i,j,0)]=0;}
#define L (N/2)
static F *lgt[2]; static F ld[L*L*L];
static void light(F ext){
  for(int k=0;k<L;k++)for(int j=0;j<L;j++)for(int i=0;i<L;i++){int c=I(2*i,2*j,2*k);ld[i+L*(j+L*k)]=.125f*(d[c]+d[c+1]+d[c+N]+d[c+N+1]+d[c+N*N]+d[c+N*N+1]+d[c+N*N+N]+d[c+N*N+N+1]);}
  F dir[2][3]={{-.62f,-.42f,.66f},{.8f,-.45f,.4f}};
  for(int q=0;q<2;q++)for(int k=0;k<L;k++)for(int j=0;j<L;j++)for(int i=0;i<L;i++){F s=0,x=i,y=j,z=k;for(int m=0;m<34;m++){x+=dir[q][0]*1.3f;y+=dir[q][1]*1.3f;z+=dir[q][2]*1.3f;if(x<0||y<0||z<0||x>L-1||y>L-1||z>L-1)break;s+=ld[(int)x+L*((int)y+L*(int)z)];}
    s*=ext*2.6f;lgt[q][i+L*(j+L*k)]=.72f*expf(-s)+.28f*expf(-s*.22f);}}
static inline F lt(const F*q,F x,F y,F z){x=clampf(x*.5f-.25f,0,L-1.001f);y=clampf(y*.5f-.25f,0,L-1.001f);z=clampf(z*.5f-.25f,0,L-1.001f);int i=x,j=y,k=z;F f=x-i,g=y-j,h=z-k;const F*b=q+i+L*(j+L*k);
  F c0=(b[0]*(1-f)+b[1]*f)*(1-g)+(b[L]*(1-f)+b[L+1]*f)*g,c1=(b[L*L]*(1-f)+b[L*L+1]*f)*(1-g)+(b[L*L+L]*(1-f)+b[L*L+L+1]*f)*g;return c0*(1-h)+c1*h;}
static unsigned char out[TILE*TILE*4];
static void render(F ext,F heat){
  light(ext); F e=.42f,ce=cosf(e),se=sinf(e);
  for(int y=0;y<TILE;y++)for(int x=0;x<TILE;x++){F sx=(x+.5f)/TILE-.5f,sy=.5f-(y+.5f)/TILE;F X=N*(.5f+sx),oy=N*.5f+N*sy*se,oz=N*(.44f)+N*sy*ce;F Tr=1,A=0,B=0,H=0;
    for(F s=-N*.72f;s<N*.72f;s+=.8f){F Y=oy+s*ce,Z=oz-s*se;if(Y<1||Z<0||Y>N-2||Z>N-2)continue;F q=tri(d,X,Y,Z);F h=tri(T,X,Y,Z);if(h>.02f)H+=Tr*h*heat*.8f;if(q<.002f)continue;F al=1-expf(-q*ext*.8f);A+=Tr*al*lt(lgt[0],X,Y,Z);B+=Tr*al*lt(lgt[1],X,Y,Z);Tr*=1-al;if(Tr<.01f)break;}
    F al=1-Tr,ed=ss(0,.09f,fminf(fminf(x,TILE-1-x),fminf(y,TILE-1-y))/(F)TILE);unsigned char*o=out+4*(y*TILE+x);F n=al>1e-3f?1/al:0;
    o[0]=255*clampf(A*n,0,1);o[1]=255*clampf(H*ed,0,1);o[2]=255*clampf(B*n,0,1);o[3]=255*clampf(al*ed,0,1);}}
// ---- a crown of water: droplets that hold together while they are close, drawn as one wet skin
#define PN 150000
static void splash(FILE*f){
  static F P[PN][3],V[PN][3],R[PN];static F th[TILE*TILE],t2[TILE*TILE];
  for(int i=0;i<PN;i++){F a=rnd()*6.2832f,fin=powf(noise(cosf(a)*3.2f+9,sinf(a)*3.2f+9,3),1.4f)+.35f*noise(cosf(a)*11+5,sinf(a)*11+5,8),h=powf(rnd(),.75f),sp=(.35f+1.55f*fin)*h;P[i][0]=cosf(a)*(.1f+.02f*rnd());P[i][1]=sinf(a)*(.1f+.02f*rnd());P[i][2]=0;
    F out_=.34f+.26f*h+.06f*rnd();V[i][0]=cosf(a+.05f*(rnd()-.5f))*out_;V[i][1]=sinf(a+.05f*(rnd()-.5f))*out_;V[i][2]=1.12f*sp*(.93f+.14f*rnd());R[i]=1.1f+1.5f*rnd()*rnd();if(rnd()<.06f){V[i][2]*=1.25f;V[i][0]*=1.35f;V[i][1]*=1.35f;R[i]*=1.5f;}}
  F e=.42f,ce=cosf(e),se=sinf(e);
  for(int fr=0;fr<64;fr++){F t=(fr+.6f)/64*1.15f;memset(th,0,sizeof th);
    for(int i=0;i<PN;i++){F x=P[i][0]+V[i][0]*t*(1-.25f*t),y=P[i][1]+V[i][1]*t*(1-.25f*t),z=V[i][2]*t-1.9f*t*t;F rr=R[i];if(z<0){z=0;rr*=.55f;if(t>.75f)continue;}
      F sx=.5f+x*.68f,sy=.86f-(z*ce+y*se)*.68f;int cx_=sx*TILE,cy_=sy*TILE;int r=(int)(rr+2);for(int yy=-r;yy<=r;yy++)for(int xx=-r;xx<=r;xx++){int X=cx_+xx,Y=cy_+yy;if(X<0||Y<0||X>=TILE||Y>=TILE)continue;F q=1-(xx*xx+yy*yy)/(rr*rr+1.5f);if(q>0)th[Y*TILE+X]+=q*.26f;}}
    for(int i=0;i<TILE*TILE;i++)th[i]=th[i]/(1+.22f*th[i]);
    for(int q=0;q<5;q++){for(int y=0;y<TILE;y++)for(int x=0;x<TILE;x++){int a=x?x-1:x,b=x<TILE-1?x+1:x;t2[y*TILE+x]=.25f*th[y*TILE+a]+.5f*th[y*TILE+x]+.25f*th[y*TILE+b];}for(int y=0;y<TILE;y++)for(int x=0;x<TILE;x++){int a=y?y-1:y,b=y<TILE-1?y+1:y;th[y*TILE+x]=.25f*t2[a*TILE+x]+.5f*t2[y*TILE+x]+.25f*t2[b*TILE+x];}}
    F life=1-ss(.8f,1.15f,t);
    for(int y=0;y<TILE;y++)for(int x=0;x<TILE;x++){int c=y*TILE+x;F h=th[c],gx=(x?th[c-1]:0)-(x<TILE-1?th[c+1]:0),gy=(y<TILE-1?th[c+TILE]:0)-(y?th[c-TILE]:0);F l=1/sqrtf(gx*gx+gy*gy+.35f);gx*=l;gy*=l;F gz=.59f*l;unsigned char*o=out+4*c;F al=ss(.22f,.5f,h)*life,sp=powf(clampf(-gx*.42f+gy*.55f+gz*.72f,0,1),14);
      o[0]=255*clampf(.35f+.65f*(-gx*.6f+gy*.5f+gz*.4f),0,1);o[1]=255*clampf(sp*al,0,1);o[2]=255*clampf(.35f+.65f*(gx*.7f+gy*.4f+gz*.3f),0,1);o[3]=255*clampf(al*(.55f+.45f*ss(.3f,2.2f,h)),0,1);}
    fwrite(out,1,sizeof out,f);}}
// ---- ink: threads drawn out of a few sources by curling air, as a swarm of points
#define KN 340000
static F pot(int c,F x,F y,F z,F t){return noise(x*3.1f+c*31.7f,y*3.1f+t*1.1f,z*3.1f+c*7.f)+.42f*noise(x*7.3f+c*13.1f,y*7.3f,z*7.3f-t*2.f);}
static void ink(FILE*f){
  static F P[KN][3],B[KN];static F th[TILE*TILE],hot[TILE*TILE],t2[TILE*TILE];
  for(int i=0;i<KN;i++){int m=i%11;F a=m*.5712f+rnd()*.05f,r=.05f+.035f*(m%4);P[i][0]=cosf(a)*r+.012f*(rnd()-.5f);P[i][1]=sinf(a)*r+.012f*(rnd()-.5f);P[i][2]=.05f+.03f*(m%3)+.012f*(rnd()-.5f);B[i]=.30f*(i/(F)KN)*(1+0*m);}
  for(int fr=0;fr<64;fr++){F t=fr/64.f;
    for(int i=0;i<KN;i++)for(int q=0;q<2;q++){F tt=t+q/128.f;if(tt<B[i])continue;F*p=P[i],e=.012f,age=tt-B[i];
      F ax=pot(0,p[0],p[1]+e,p[2],tt),ay=pot(1,p[0]+e,p[1],p[2],tt),x0=pot(0,p[0],p[1],p[2],tt),y0=pot(1,p[0],p[1],p[2],tt),z0=pot(2,p[0],p[1],p[2],tt),zx=pot(2,p[0]+e,p[1],p[2],tt),zy=pot(2,p[0],p[1]+e,p[2],tt),xz=pot(0,p[0],p[1],p[2]+e,tt),yz=pot(1,p[0],p[1],p[2]+e,tt);
      F vx=(zy-z0-yz+y0)/e,vy=(xz-x0-zx+z0)/e,vz=(ay-y0-ax+x0)/e,s=.0048f*(1-.45f*t),sw=.031f*expf(-2.2f*age);
      p[0]+=vx*s-p[1]*sw*3+p[0]*.012f*expf(-3*age);p[1]+=vy*s+p[0]*sw*3+p[1]*.012f*expf(-3*age);p[2]+=vz*s+.0042f;}
    memset(th,0,sizeof th);memset(hot,0,sizeof hot);F e=.42f,ce=cosf(e),se=sinf(e);
    for(int i=0;i<KN;i++){if(t<B[i])continue;F*p=P[i],age=t-B[i],x=(.5f+p[0]*.8f)*TILE,y=(.66f-(p[2]*ce+p[1]*se)*.8f)*TILE;int X=x,Y=y;if(X<1||Y<1||X>TILE-3||Y>TILE-3)continue;F fx=x-X,fy=y-Y,al=ss(1.f,.45f,t+age*.25f)*ss(0,.02f,age),h=al*expf(-3.4f*age);
      th[Y*TILE+X]+=al*(1-fx)*(1-fy);th[Y*TILE+X+1]+=al*fx*(1-fy);th[Y*TILE+TILE+X]+=al*(1-fx)*fy;th[Y*TILE+TILE+X+1]+=al*fx*fy;hot[Y*TILE+X]+=h*(1-fx)*(1-fy);hot[Y*TILE+X+1]+=h*fx*(1-fy);hot[Y*TILE+TILE+X]+=h*(1-fx)*fy;hot[Y*TILE+TILE+X+1]+=h*fx*fy;}
    for(int g=0;g<2;g++){F*q=g?hot:th;for(int y=0;y<TILE;y++)for(int x=0;x<TILE;x++){int a=x?x-1:x,b=x<TILE-1?x+1:x;t2[y*TILE+x]=.25f*q[y*TILE+a]+.5f*q[y*TILE+x]+.25f*q[y*TILE+b];}for(int y=0;y<TILE;y++)for(int x=0;x<TILE;x++){int a=y?y-1:y,b=y<TILE-1?y+1:y;q[y*TILE+x]=.25f*t2[a*TILE+x]+.5f*t2[y*TILE+x]+.25f*t2[b*TILE+x];}}
    for(int y=0;y<TILE;y++)for(int x=0;x<TILE;x++){int c=y*TILE+x;F l=logf(1+th[c]),lx=logf(1+(x>2?th[c-3]:0)),rx=logf(1+(x<TILE-3?th[c+3]:0)),uy=logf(1+(y>2?th[c-3*TILE]:0)),g=(l-lx)*.5f+(l-uy)*.5f,g2=(l-rx)*.6f+(l-uy)*.2f;unsigned char*o=out+4*c;F ed=ss(0,.12f,fminf(fminf(x,TILE-1-x),fminf(y,TILE-1-y))/(F)TILE),al=(1-expf(-th[c]*.075f))*ed;
      o[0]=255*clampf(.55f+.5f*g,0,1);o[1]=255*clampf((1-expf(-hot[c]*.085f))*ed,0,1);o[2]=255*clampf(.5f+.5f*g2,0,1);o[3]=255*clampf(al,0,1);}
    fwrite(out,1,sizeof out,f);}}
int main(int c,char**a){
  const char*K[]={"blast","dust","jet","ink","splash"};kind=-1;for(int i=0;i<5;i++)if(!strcmp(a[1],K[i]))kind=i;FILE*f=fopen(a[2],"wb");if(kind>2){(kind==4?splash:ink)(f);fclose(f);return 0;}
  F**all[]={&u,&v,&w,&d,&T,&p,&dv,&src,&a1,&a2,&cx,&cy,&cz,&cm};for(int i=0;i<14;i++)*all[i]=calloc(S,4);lgt[0]=calloc(L*L*L,4);lgt[1]=calloc(L*L*L,4);
  const F C=N*.5f; int sub=kind==0?4:3; 
  for(int fr=0;fr<64;fr++){
    for(int q=0;q<sub;q++){F t=(fr+(F)q/sub)/64,dt=1.f/sub*(kind==0?2.4f:2.f); // cells per unit velocity
      memset(src,0,S*4);
      if(kind<2){ // thrown out as many separate lumps: that is what makes an explosion lumpy. Fire flies in all directions, dust along the ground
        int M=kind==0?26:30; seed=11+kind; for(int m=0;m<M;m++){ F an=(m+rnd())/M*6.2832f,el=kind==0?rnd()*1.35f:.05f+.3f*rnd()*rnd(),sp=(kind==0?.5f+.7f*rnd():.45f+.85f*rnd()),rad=(kind==0?6.5f:5.f)*(.6f+.8f*rnd()),end=kind==0?.05f+.07f*rnd():.08f+.14f*rnd();
          if(t>end)continue; F go=(1-expf(-t*(kind==0?16:11)))*N*(kind==0?.23f:.36f)*sp,sl=expf(-t*(kind==0?16:11)),X=C+cosf(an)*cosf(el)*go,Y=C+sinf(an)*cosf(el)*go,Z=(kind==0?N*.13f:2.5f)+sinf(el)*go,V=(kind==0?5.2f:6.f)*sp*sl,on=ss(end,end*.5f,t);
          int R=rad+2;for(int k=-R;k<=R;k++)for(int j=-R;j<=R;j++)for(int i=-R;i<=R;i++){int xi=X+i,yi=Y+j,zi=Z+k;if(xi<2||yi<2||zi<1||xi>N-3||yi>N-3||zi>N-3)continue;F q=sqrtf(i*i+j*j+k*k)*(.75f+.6f*noise(xi*.23f,yi*.23f,zi*.23f+t*9)),b=ss(rad,rad*.25f,q)*on;if(b<=0)continue;int o=I(xi,yi,zi);
            d[o]=fmaxf(d[o],(kind==0?1.25f:1.2f)*b);if(kind==0)T[o]=fmaxf(T[o],1.7f*b);u[o]+=(cosf(an)*cosf(el)*V-u[o])*b*.7f;v[o]+=(sinf(an)*cosf(el)*V-v[o])*b*.7f;w[o]+=(sinf(el)*V-w[o])*b*.7f;}}
        if(kind==0&&t<.05f)for(int k=1;k<N*.32f;k++)for(int j=0;j<N;j++)for(int i=0;i<N;i++){F x=i-C,y=j-C,z=k-N*.14f,r=sqrtf(x*x+y*y+z*z)/N;if(r<.1f)src[I(i,j,k)]=.9f*ss(.1f,.02f,r);}
        if(kind==0)forces(dt,.075f,.002f,.3f);else forces(dt,0,-.004f,.3f);
      } else if(kind==2){ // a tongue of flame or breath: fed for a third of its life
        F on=1-ss(.3f,.5f,t);for(int k=1;k<N*.12f;k++)for(int j=0;j<N;j++)for(int i=0;i<N;i++){F x=(i-C)/N+.03f*sinf(t*40),y=(j-C)/N+.03f*cosf(t*33),r=sqrtf(x*x+y*y);if(r>.13f)continue;F n=noise(x*22+5,y*22+5,t*60),b=ss(.1f,.03f,r*(.6f+.8f*n))*ss(.13f,.08f,r)*ss(N*.12f,N*.05f,k)*on;int o=I(i,j,k);if(b>0){d[o]=fmaxf(d[o],.9f*b);T[o]=fmaxf(T[o],1.3f*b);w[o]+=(4.2f*b-w[o])*.6f*b;u[o]+=1.8f*(n-.5f)*b;v[o]+=1.8f*(noise(x*22+9,y*22+1,t*60)-.5f)*b;}}
        forces(dt,.1f,0,.26f);
      }
      calm(u,.3f);calm(v,.3f);calm(w,.3f);project();
      int sh=1; F*U=malloc(S*4),*V=malloc(S*4),*W=malloc(S*4);memcpy(U,u,S*4);memcpy(V,v,S*4);memcpy(W,w,S*4);
      advect(d,dt,sh);advect(T,dt,sh);advect(U,dt,sh);advect(V,dt,sh);advect(W,dt,sh);memcpy(u,U,S*4);memcpy(v,V,S*4);memcpy(w,W,S*4);free(U);free(V);free(W);
      F kd=(kind==3?.018f:kind==2?.02f:.012f)*(1+2.6f*t),kt=kind==0?.028f+.03f*t:kind==2?.032f:.03f,kv=kind==1?.022f:kind==0?.012f:.008f;
      for(int o=0;o<S;o++){d[o]*=1-kd*dt;if(d[o]<.004f)d[o]=0;else d[o]=fmaxf(0,d[o]-.0012f*dt*(1+3*t));T[o]=fmaxf(0,T[o]*(1-kt*dt)-.004f*dt);u[o]*=1-kv*dt;v[o]*=1-kv*dt;w[o]*=1-kv*dt;}
    }
    render(kind==3?.16f:kind==2?.13f:.2f,kind==0?.075f:kind==2?.085f:.11f);
    fwrite(out,1,sizeof out,f);fflush(f);
  }
  fclose(f);return 0;}
