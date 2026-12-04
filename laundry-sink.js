import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {laundryFootprint} from './laundry.js';

// The basin is in the opposite rear corner from the machines. Local +Z
// runs from the tap ledge to the cabinet door, facing the bifold opening.
const width=.365, depth=.558, rear=laundryFootprint.rear-.002;
const rightReturn=-.01799, side=rightReturn+.003;
export const sinkFootprint={left:side,right:side+width,front:rear-depth-.025,rear};

// Corresponding corners let the pressed rim, bowl radii and circular waste
// share a continuous surface. Each ring starts at the same tangent point.
function roundedRing(w,d,r,cy,cz,tone) {
  const vertices=[];
  for(let quadrant=0;quadrant<4;quadrant++){
    const cx=(quadrant===0||quadrant===3?1:-1)*(w/2-r);
    const cornerZ=cz+(quadrant<2?1:-1)*(d/2-r);
    for(let j=0;j<=12;j++){
      const a=(quadrant+j/12)*Math.PI/2;
      vertices.push([cx+r*Math.cos(a),cy,cornerZ+r*Math.sin(a),tone]);
    }
  }
  return vertices;
}

function pressedTop(T) {
  const d=depth/2,b=.302,drain=.265;
  const rings=[
    [width-.006,depth-.006,.011,.872,d,.87],
    [width,depth,.012,.875,d,.96],
    [width,depth,.012,.891,d,1],
    [width-.004,depth-.004,.012,.894,d,1],
    [width-.010,depth-.010,.012,.894,d,1],
    [.285,.446,.034,.894,b,1],
    [.279,.440,.033,.894,b,1],
    [.269,.430,.038,.891,b,.99],
    [.260,.420,.041,.883,b,.97],
    [.255,.414,.044,.870,b,.95],
    [.246,.397,.047,.802,b,.90],
    [.236,.377,.050,.720,b,.86],
    [.231,.368,.051,.697,b,.83],
    [.217,.350,.049,.682,b,.81],
    [.192,.322,.048,.675,b,.80],
    [.132,.203,.048,.668,(b+drain)/2,.81],
    [.080,.080,.0399,.661,drain,.83],
    [.070,.070,.0349,.658,drain,.80]
  ].map(spec=>roundedRing(...spec));
  const pos=[],norm=[],col=[],uv=[],faces=[],n=rings[0].length;
  for(const [i,ring] of rings.entries()){
    for(const [j,[x,y,z,t]] of ring.entries()){
      pos.push(x,y,z);col.push(t,t,t);uv.push(x*6,(z+.27*y)*6);
      // Straight runs meet small corner arcs. Equal-weight profile normals
      // keep the wide flat deck free of diagonal triangle highlights.
      const angle=(Math.floor(j/13)+(j%13)/12)*Math.PI/2, nx=Math.cos(angle),nz=Math.sin(angle);
      let radial=0,up=0;
      for(const k of [i-1,i]){
        if(k<0||k+1>=rings.length)continue;
        const lo=rings[k][j],hi=rings[k+1][j];
        const dr=(hi[0]-lo[0])*nx+(hi[2]-lo[2])*nz,dy=hi[1]-lo[1];
        const len=Math.hypot(dr,dy);
        if(len){radial+=dy/len;up-=dr/len;}
      }
      const len=Math.hypot(radial,up);
      norm.push(radial*nx/len,up/len,radial*nz/len);
      if(i===0)continue;
      const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n;
      faces.push(a,a+n,b,b,a+n,b+n);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(col,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  return geometry;
}

function brushedRoughness(T) {
  const n=128,data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=2*Math.PI*x/n,v=2*Math.PI*y/n;
    const grain=207+13*Math.sin(35*v+Math.sin(u))+8*Math.cos(49*v+2*u)+4*Math.cos(6*v-u);
    data.set([grain,grain,grain,255],4*(y*n+x));
  }
  const map=new T.DataTexture(data,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
  return map;
}

export function createLaundrySink(T) {
  const group=new T.Group();group.name='洗衣房 · 不锈钢水池与单门柜';
  group.position.set(side+width/2,.003,rear);group.rotation.y=Math.PI;
  const finish=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const white=finish(0xf2f0e9,.49),shadow=finish(0x8c8982,.75);
  const brushed=finish(0xc5cccb,.32,.80),chrome=finish(0xd5dad9,.19,.91),dark=finish(0x44494a,.54,.36);
  const basin=brushed.clone();basin.vertexColors=true;
  basin.roughness=.43;basin.roughnessMap=brushedRoughness(T);
  const batches=new Map();
  function add(g,m,x=0,y=0,z=0){
    g.translate(x,y,z);
    const flat=g.index?g.toNonIndexed():g;
    if(flat!==g)g.dispose();
    if(!batches.has(m))batches.set(m,[]);
    batches.get(m).push(flat);
  }
  function box(w,h,d,x,y,z,m){add(new T.BoxGeometry(w,h,d),m,x,y,z);}
  function cylinder(r1,r2,h,x,y,z,m){
    add(new T.CylinderGeometry(r1,r2,h,48),m,x,y,z);
  }
  function ring(radius,tube,y,z,m){
    add(new T.TorusGeometry(radius,tube,8,64).rotateX(-Math.PI/2),m,0,y,z);
  }
  function stroke(points,r,m){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    add(new T.TubeGeometry(curve,36,r,14,false),m);
  }

  // Recessed plinth and one inset door. The cabinet is hollow behind the
  // steel, so the bowl can drop its full depth below the counter.
  box(width-.035,.072,depth-.068,0,.036,(depth-.060)/2,white);
  for(const s of [-1,1])box(.013,.801,depth-.016,s*(width/2-.010),.4725,depth/2,white);
  box(width-.018,.014,depth-.018,0,.080,depth/2,white);
  for(const z of [.027,depth-.017])box(width-.024,.016,.024,0,.867,z,white);
  box(width-.023,.776,.009,0,.476,depth-.025,shadow);
  const doorWidth=width-.032,dh=.776;
  const doorShape=new T.Shape();
  const l=-doorWidth/2,r=doorWidth/2;
  doorShape.moveTo(l,0);doorShape.lineTo(r,0);doorShape.lineTo(r,dh);doorShape.lineTo(l,dh);doorShape.closePath();
  add(new T.ExtrudeGeometry(doorShape,{depth:.013,bevelEnabled:true,bevelSize:.0013,bevelThickness:.0013,bevelSegments:3}),white,0,.083,depth-.019);
  const front=depth-.0045;
  stroke([[-.060,.801,front],[-.060,.801,front+.012],[-.057,.801,front+.022],
    [-.047,.801,front+.024],[.047,.801,front+.024],[.057,.801,front+.022],
    [.060,.801,front+.012],[.060,.801,front]],.004,brushed);
  add(pressedTop(T),basin);

  // Rolled waste flange with open drain slots over a dark tailpiece.
  const waste=.265;
  cylinder(.036,.032,.005,0,.655,waste,dark);
  ring(.0343,.0020,.660,waste,brushed);
  const strainer=new T.Shape();strainer.absarc(0,0,.0326,0,Math.PI*2,false);
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,slot=new T.Path();
    slot.absellipse(.022*Math.cos(a),.022*Math.sin(a),.0060,.0025,0,Math.PI*2,true,a+Math.PI/2);
    strainer.holes.push(slot);
  }
  add(new T.ShapeGeometry(strainer,18).rotateX(-Math.PI/2),brushed,0,.659,waste);
  cylinder(.0068,.0075,.002,0,.660,waste,chrome);
  box(.007,.0005,.0012,0,.6613,waste,dark);

  // Single-lever deck mixer on the rear ledge. The outlet turns down over
  // the bowl and has a recessed aerator distinct from the chrome sleeve.
  const tap=.047;
  cylinder(.025,.027,.004,0,.896,tap,dark);
  cylinder(.024,.027,.007,0,.901,tap,chrome);
  cylinder(.0185,.021,.097,0,.951,tap,chrome);
  ring(.0182,.0012,.994,tap,brushed);
  const spout=new T.CurvePath();
  const p=(y,z)=>new T.Vector3(0,y,z);
  spout.add(new T.LineCurve3(p(.993,tap),p(1.080,tap)));
  spout.add(new T.CubicBezierCurve3(p(1.080,tap),p(1.150,tap),p(1.155,.206),p(1.091,.206)));
  spout.add(new T.LineCurve3(p(1.091,.206),p(1.078,.206)));
  add(new T.TubeGeometry(spout,52,.0090,20,false),chrome);
  cylinder(.0106,.011,.012,0,1.077,.206,brushed);
  cylinder(.0084,.0084,.001,0,1.0709,.206,dark);
  add(new T.CylinderGeometry(.014,.016,.018,32).rotateZ(Math.PI/2),chrome,-.022,.975,tap);
  stroke([[-.029,.975,tap],[-.031,.983,tap+.005],[-.033,1.005,tap+.019],[-.036,1.029,tap+.036]],.0043,chrome);
  add(new T.SphereGeometry(.0043,14,8),chrome,-.036,1.029,tap+.036);
  for(const [m,parts] of batches){
    group.add(new T.Mesh(mergeGeometries(parts),m));
    for(const part of parts)part.dispose();
  }
  return group;
}
