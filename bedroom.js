import {createSnuttig, bearImpression, quiltVisibility} from './snuttig.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const halfTurn = Math.PI;
const deskAngle = Math.atan2(-.599,-.801);
export const bedroomFootprints = [
  {x:-1.245,z:5.09,w:1.59,d:2.135,a:halfTurn/2},
  {x:-2.103,z:6.152,w:.42,d:.405,a:halfTurn/2},
  // Set both desks 7 cm farther into the room, parallel to the roller blinds.
  {x:-1.162,z:7.680,w:1.18,d:.55,a:deskAngle},
  {x:-.202,z:6.962,w:1.18,d:.55,a:deskAngle}
];
function seatAtDesk(desk,forward,w,d) {
  const offset=-.155, c=Math.cos(desk.a), s=Math.sin(desk.a);
  return {x:desk.x+offset*c+forward*s,z:desk.z-offset*s+forward*c,a:desk.a+Math.PI,w,d};
}
export const deskChair=seatAtDesk(bedroomFootprints[2],.573,.602,.618);
export const whiteDeskChair=seatAtDesk(bedroomFootprints[3],.510,.56,.555);
bedroomFootprints.push(deskChair,whiteDeskChair);

// A seamless swatch in physical UV units. The warp crosses over the weft on
// alternate threads; print and yarn follow the cloth when the surface bends.
function weaveNormals(T) {
  const n=128, data=new Uint8Array(n*n*4);
  function yarn(x,y) {
    const warp=Math.cos(2*Math.PI*x/8), weft=Math.cos(2*Math.PI*y/8);
    return (warp+weft)*.23+.58*warp*weft*Math.cos(Math.PI*(x+y)/8);
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4;
    data[i]=128+48*(yarn(x-1,y)-yarn(x+1,y));
    data[i+1]=128+48*(yarn(x,y-1)-yarn(x,y+1));data[i+2]=251;data[i+3]=255;
  }
  const tex=new T.DataTexture(data,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(8,8);
  tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
  tex.anisotropy=4;tex.needsUpdate=true;return tex;
}
function cotton(T, dark, normalMap) {
  const n=512, data=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const edge=Math.min(i,n-i,j,n-j);
    const line=Math.min(1,Math.max(0,3.9-edge));
    const warp=Math.cos(i*Math.PI/2),weft=Math.cos(j*Math.PI/2);
    const over=(Math.floor(i/4)+Math.floor(j/4))%2;
    const yarn=2.5*(over?warp:weft)+1.6*(over?weft:warp)+1.7*Math.sin(i*.121+j*.049);
    const ground=dark?53:223, ink=dark?230:39;
    const value=ground+(ink-ground)*line+yarn;
    const k=4*(j*n+i);data[k]=value+2;data[k+1]=value+1;data[k+2]=value;data[k+3]=255;
  }
  const tex=new T.DataTexture(data,n,n,T.RGBAFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.anisotropy=4;
  tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;
  return new T.MeshStandardMaterial({map:tex,normalMap,normalScale:new T.Vector2(.52,.52),roughness:.93,side:T.DoubleSide});
}

export function createBedroom(T, nap) {
  const room=new T.Group();
  room.name='主人房 · 床与书桌';
  const mat=(color,roughness=.65)=>new T.MeshStandardMaterial({color,roughness});
  const leather=mat(0x272625,.56), piping=mat(0x393633,.61),steel=mat(0x262728,.46);
  const clothNormals=weaveNormals(T);
  const fitted=mat(0xe8e4da,.94), ivory=cotton(T,false,clothNormals), charcoal=cotton(T,true,clothNormals);
  const ebony=mat(0x343333,.61), porcelain=mat(0xf3f1ec,.65), inset=mat(0x242322,.86);
  const {sin,cos,abs,exp,PI}=Math;
  // Bake local transforms and batch by finish so stitching, panels and feet
  // do not each require a separate draw.
  const batches=new Map();
  let transform;
  function start(index) {
    const {x,z,a}=bedroomFootprints[index];
    transform=new T.Matrix4().makeRotationY(a).setPosition(x,.010,z);
  }
  function add(g,m,x=0,y=0,z=0) {
    g.translate(x,y,z).applyMatrix4(transform);
    if(g.index){const original=g;g=g.toNonIndexed();original.dispose();}
    if(!batches.has(m))batches.set(m,[]);
    batches.get(m).push(g);
  }
  // Six flat panels with circular fillets confined to the actual edge radius.
  function box(w,h,d,x,y,z,m,r=.002) {
    const n=r>.015?9:3, inner=.5/n;
    const g=new T.BoxGeometry(1,1,1,n,n,n);
    const pos=g.attributes.position,norm=g.attributes.normal;
    const size=[w/2,h/2,d/2];r=Math.min(r,...size);
    for(let i=0;i<pos.count;i++){
      const values=[pos.getX(i),pos.getY(i),pos.getZ(i)];
      const edge=values.map(v=>Math.sign(v)*Math.max(0,(Math.abs(v)-inner)/(.5-inner)));
      const len=Math.hypot(...edge);
      const p=values.map((v,k)=>Math.max(-1,Math.min(1,v/inner))*(size[k]-r)+edge[k]*r/len);
      pos.setXYZ(i,...p);norm.setXYZ(i,...edge.map(v=>v/len));
    }
    add(g,m,x,y,z);
  }
  function foot(x,z,r,h,m) {add(new T.CylinderGeometry(r,r,h,20),m,x,h/2,z);}
  function cord(points,r,m,closed=false){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed);
    add(new T.TubeGeometry(curve,points.length*2,r,5,closed),m);
  }
  let duvetVisibility;
  ivory.vertexColors=true;
  function surface(nx,ny,shape,m){
    const pos=[],uv=[],indices=[];
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const [x,y,z,s,t]=shape(i/nx,j/ny);pos.push(x,y,z);uv.push(s,t);
      if(i&&j){const d=j*(nx+1)+i,b=d-nx-1;indices.push(b-1,d-1,b,b,d-1,d);}
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(m===ivory){
      const ambient=new Float32Array(pos.length/3);
      const tint=new Float32Array(pos.length);
      for(let i=0;i<ambient.length;i++){
        const [sky,light]=duvetVisibility(pos[3*i],pos[3*i+1],pos[3*i+2]);
        ambient[i]=sky;tint.fill(light,i*3,i*3+3);
      }
      // Integrate over adjacent fabric samples as well as the point sample.
      // This keeps the penumbra continuous over the quilt's curved triangles.
      const smooth=new Float32Array(tint);
      for(let j=1;j<ny;j++)for(let i=1;i<nx;i++){
        const q=j*(nx+1)+i;
        const near=tint[3*(q-1)]+tint[3*(q+1)]+tint[3*(q-nx-1)]+tint[3*(q+nx+1)];
        const diag=tint[3*(q-nx-2)]+tint[3*(q-nx)]+tint[3*(q+nx)]+tint[3*(q+nx+2)];
        smooth.fill((4*tint[q*3]+2*near+diag)/16,q*3,q*3+3);
      }
      g.setAttribute('color',new T.BufferAttribute(smooth,3));
      g.setAttribute('_furniturevis',new T.BufferAttribute(ambient,1));
    }
    g.setIndex(indices);g.computeVertexNormals();add(g,m);
  }
  start(0);
  const mattressW=1.53,mattressL=2.03;
  box(1.59,.206,2.134,0,.246,0,leather,.025);
  for(const x of [-.737,.737])for(const z of [-.998,0,.998])foot(x,z,.014,.151,steel);
  box(1.59,.87,.095,0,.600,-1.017,leather,.047);
  cord([[0,.28,-.968],[0,.70,-.968],[0,1.003,-.972],[0,1.029,-.99]],.0018,piping);
  box(mattressW,.226,mattressL,0,.419,.017,fitted,.052);
  function gauss(x){return exp(-x*x);}
  // Free edges turn over the mattress, then hang under gravity. The sides and
  // foot share an unbroken UV chart including the heavier pleats at the corners.
  function duvet(s,v,fold=false){
    const u=(s*2-1)*.98, a=abs(u), sign=Math.sign(u);
    let l=fold?-.545+.408*v:-.54+1.85*v;
    l+=.026*sin(3.9*u+1.4)+.012*sin(8*u+2*v)+.014*u;
    // The rounded foot corners have less fabric to gather than the long hems.
    l-=.09*gauss((a-.98)/.135)*v**6*(fold?0:1);
    const side=Math.max(0,a-.708),end=Math.max(0,l-.979);
    const turn=(q,r)=>r*(1-exp(-q/r));
    const x=sign*(Math.min(a,.708)+turn(side,.118));
    const z=Math.min(l,.979)+turn(end,.144);
    const drop=Math.hypot(side-turn(side,.118),end-turn(end,.144));
    const drape=1-exp(-side*17-end*15);
    const ripples=.011*sin(8.2*u+3.3*l)+.010*sin(6.2*l-3.1*u)+.006*sin(13*l+6*u);
    const folds=.028*gauss((u+.51-.15*l)/.095)*gauss((l-.09)/.65)
      +.036*gauss((u-.38+.21*l)/.085)*gauss((l-.55)/.64)
      -.017*gauss((u-.52+.18*l)/.095)*gauss((l-.54)/.70);
    const pleat=.014*drape*(sin(13*l+2*u+1.4*sin(5*l))+.41*sin(27*l-3*u));
    const pulls=.013*gauss((u+.67+.10*sin(4*l))/.054)*gauss((l-.67)/.37)
      -.010*gauss((u+.53+.22*l)/.046)*gauss((l-.19)/.35)
      +.017*gauss((l-.31-.38*u)/.055)*gauss((u+.39)/.26)
      -.009*gauss((l-.36-.38*u)/.051)*gauss((u+.39)/.28);
    let y=.594+.034*(1-Math.min(1,a/.85)**2)+ripples+folds+pulls-drop+.012*drape*sin(16*u+5*l);
    y-=bearImpression(x,l);
    if(fold)y+=.015+.052*sin(PI*v)**.68+.017*gauss((v-.88)/.11)+.008*sin(9*u-2*v)*sin(PI*v);
    return [x+sign*pleat,y,z+.014*drape*sin(12*u+.9*sin(6*u)+2*l),u/.158,(fold?-l:l)/.158];
  }
  function supportHeight(x,z){
    const s=.5+x/1.96;
    let v=(z+.54)/1.85;
    for(let i=0;i<3;i++)v+=(z-duvet(s,v)[2])/1.85;
    return duvet(s,v)[1];
  }
  const bear=createSnuttig(T,supportHeight,nap);
  duvetVisibility=quiltVisibility(bear);
  bear.applyMatrix4(transform);room.add(bear);
  ivory.userData.furnitureVisibility=true;
  surface(96,110,(s,v)=>duvet(s,v),ivory);
  surface(68,26,(s,v)=>duvet(s,v,true),charcoal);
  // A filled rolled edge joins the charcoal face to the white underside.
  // Wrap the print over the roll and return it onto the duvet at the join.
  const rolled=(s,v)=>{
    const p=duvet(s,1,true);
    const a=v*PI, r=.012;
    p[1]-=(1-cos(a))*.011; p[2]+=r*sin(a);
    p[4]-=r*a/.158;return p;
  };
  surface(68,10,rolled,charcoal);
  // Return each exposed side hem underneath the fill.
  for(const side of [0,1]){
    surface(52,6,(v,t)=>{
      const p=duvet(side,v,true);
      p[0]+=(side? -1:1)*.009*sin(t*PI);
      p[1]-=t*(.018+.050*sin(PI*v)**.68);return p;
    },charcoal);
  }
  for(const [m,fold] of [[fitted,false],[piping,true]]){
    const edge=[];
    for(let i=0;i<=48;i++)edge.push(duvet(i/48,1,fold).slice(0,3));
    cord(edge,fold?.0045:.0032,m);
  }
  // Pinch the pillowcase at its stitched perimeter, with small diagonal pulls
  // from the corners and a broad crown that flattens against the mattress.
  for(const handed of [-1,1]){
    const seam=[],cx=handed*.369,cz=-.755+handed*.008,angle=handed*.042;
    function pillow(s,t,upper){
      const u=2*s-1,v=2*t-1;
      const x=.365*u*(1-.152*v**4),z=.215*v*(1-.17*u**4);
      const fullness=Math.max(0,(1-u**4)*(1-v**4))**.63;
      const pinch=.009*sin(30*u+12*v+handed)*abs(v)**6*(1-u*u)+.005*sin(21*v+9*u)*abs(u)**5;
      const crown=.128-.019*gauss((u+.12*handed)/.43)*gauss((v+.15)/.48);
      const gather=.0065*sin(28*u+8*v+1.5*sin(3*v))*gauss((abs(u)-.77)/.24)
        +.006*sin(16*u-11*v+handed)*gauss((abs(v)-.81)/.17);
      const y=.587-.031*v+(upper?crown:-.060)*fullness+pinch+gather*fullness;
      return [cx+x*cos(angle)+z*sin(angle),y,cz-x*sin(angle)+z*cos(angle),x/.158+handed*.2,z/.158+.3];
    }
    surface(44,30,(s,t)=>pillow(s,t,true),ivory);
    surface(32,20,(s,t)=>pillow(1-s,t,false),ivory);
    for(let k=0;k<24;k++)seam.push(pillow(k/24,0,true).slice(0,3));
    for(let k=0;k<14;k++)seam.push(pillow(1,k/14,true).slice(0,3));
    for(let k=0;k<24;k++)seam.push(pillow(1-k/24,1,true).slice(0,3));
    for(let k=0;k<14;k++)seam.push(pillow(0,1-k/14,true).slice(0,3));
    cord(seam,.0028,fitted,true);
  }
  start(1);
  const night=mat(0x343332),glass=mat(0xa8b2aa,.37);
  for(const x of [-.20,.20])box(.018,.58,.40,x,.29,0,night);
  box(.418,.018,.405,0,.583,0,night);box(.38,.52,.014,0,.300,-.188,inset);
  box(.382,.016,.38,0,.365,0,night);box(.381,.295,.017,0,.205,.18,night);
  box(.254,.171,.006,0,.190,.191,glass);box(.139,.014,.022,0,.322,.202,steel);
  box(.382,.035,.36,0,.040,-.01,inset);
  for(const index of [2,3]){
    start(index);const finish=index===2?ebony:porcelain;
    box(1.18,.031,.55,0,.728,0,finish,.003);
    for(const z of [-.217,.217])foot(-.518,z,.019,.713,finish);
    if(index===2){
      for(const z of [-.217,.217])foot(.518,z,.019,.713,finish);
      continue;
    }
    const dx=.395,dw=.346;
    for(const x of [dx-dw/2+.008,dx+dw/2-.008])box(.016,.696,.525,x,.359,0,finish);
    box(dw-.03,.688,.015,dx,.36,-.254,finish);
    box(dw-.022,.667,.012,dx,.355,.240,inset);
    box(dw,.018,.525,dx,.022,0,finish);
    // Routed finger scallops open through the upper edge of each drawer.
    let top=.704;
    for(const h of [.104,.106,.123,.170,.161]){
      const w=dw-.036,bottom=top-h;
      const outline=new T.Shape();
      outline.moveTo(-w/2,0);outline.lineTo(w/2,0);outline.lineTo(w/2,h);
      outline.lineTo(.072,h);outline.bezierCurveTo(.054,h,.057,h-.019,.027,h-.019);
      outline.lineTo(-.027,h-.019);outline.bezierCurveTo(-.057,h-.019,-.054,h,-.072,h);
      outline.lineTo(-w/2,h);outline.closePath();
      add(new T.ExtrudeGeometry(outline,{depth:.014,bevelEnabled:true,bevelThickness:.0007,bevelSize:.0007,bevelSegments:1,curveSegments:7}),finish,dx,bottom,.248);
      top=bottom-.004;
    }
  }
  for(const [material,parts] of batches){
    const mesh=new T.Mesh(mergeGeometries(parts),material);room.add(mesh);
    for(const part of parts)part.dispose();
  }
  return room;
}
