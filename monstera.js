// Dimensions in metres. Each split and window clips the blade mesh, including its shadow.
export function createMonstera(THREE, pigmentMap, veinMap) {
  const group = new THREE.Group();
  group.name = 'Monstera deliciosa';
  const tau = Math.PI * 2;
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  const makeMaterial = (color, roughness, extra = {}) =>
    new THREE.MeshStandardMaterial({color, roughness, ...extra});
  const add = (geo, mat, name) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  function turn(profile, material, name) {
    return add(new THREE.LatheGeometry(profile.map(([r,h]) => new THREE.Vector2(r,h)), 64), material, name);
  }
  turn([[0,0],[.098,0],[.102,.004],[.142,.274],[.142,.279],[.140,.281],
    [.136,.281],[.134,.278],[.132,.248],[0,.248]],
    makeMaterial(0x393a36,.83), 'Graphite planter');
  const soil = turn([[0,.25],[.134,.25],[.134,.252],[.101,.255],[.063,.253],[0,.257]],
    makeMaterial(0x30271e,.97), 'Potting mix');
  let state = 7812;
  const random = () => ((state = Math.imul(1664525,state) + 1013904223 | 0) >>> 0) / 4294967296;
  const chips = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0), makeMaterial(0xffffff,.98), 110);
  chips.name = 'Bark and mineral grains';
  const transform = new THREE.Object3D();
  const chipTones = [0x33291f,0x453726,0x534030,0x66513c,0x392c22,0x796e59];
  for (let i=0; i<chips.count; i++) {
    const theta=tau*random(), r=.128*Math.sqrt(random());
    transform.position.set(r*Math.cos(theta),soil.position.y+.256,r*Math.sin(theta));
    transform.rotation.set(random(),theta,random());
    transform.scale.set(.002+random()*.006,.001+random()*.002,.002+random()*.004);
    transform.updateMatrix();
    chips.setMatrixAt(i,transform.matrix);
    chips.setColorAt(i,new THREE.Color(chipTones[i%chipTones.length]));
  }
  chips.receiveShadow = true;
  group.add(chips);

  const freshBuffer = () => ({p:[], c:[], index:[]});
  const foliage=freshBuffer(), stems=freshBuffer();
  foliage.uv=[];
  const vertex = (buffer, p, c) => {
    buffer.p.push(p.x,p.y,p.z);
    if (c) buffer.c.push(c.r,c.g,c.b);
    return buffer.p.length/3-1;
  };
  const finish = (buf, mat, name) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(buf.p,3));
    if (buf.c.length) g.setAttribute('color',new THREE.Float32BufferAttribute(buf.c,3));
    if (buf.uv) g.setAttribute('uv',new THREE.Float32BufferAttribute(buf.uv,2));
    g.setIndex(buf.index);
    g.computeVertexNormals();
    return add(g,mat,name);
  };
  function stalk(points, r0, r1, color, ringCount=22) {
    const curve=new THREE.CatmullRomCurve3(points);
    const frame=curve.computeFrenetFrames(ringCount,false);
    const start=stems.p.length/3, sides=8;
    const tint = new THREE.Color(color);
    for (let j=0;j<=ringCount;j++) {
      const f=j/ringCount, center=curve.getPointAt(f), radius=r0+(r1-r0)*f;
      for(let i=0;i<sides;i++) {
        const a=tau*i/sides;
        const p=center.clone().addScaledVector(frame.normals[j], Math.cos(a)*radius)
          .addScaledVector(frame.binormals[j], Math.sin(a)*radius);
        vertex(stems,p,tint.clone().multiplyScalar(.90+.13*Math.cos(a)));
        if(j) {
          const A=start+(j-1)*sides+i,B=start+(j-1)*sides+(i+1)%sides,C=A+sides,D=B+sides;
          stems.index.push(A,B,C,B,D,C);
        }
      }
    }
  }
  // Two short shoots carry the petioles at staggered nodes. Raised basal lobes
  // grow behind the insertion point while the outer half of the blade droops.
  const shoot = (side, f) => vec(side*(.012+.031*f), .253+.189*f, .015*Math.sin(2.1*f+side));
  for (const side of [-1,1]) {
    stalk([shoot(side,0),shoot(side,.48),shoot(side,1)],.012,.007,0x5f7039);
    const node = shoot(side,.61);
    stalk([node,node.clone().add(vec(.016*side,-.035,.020)),vec(.07*side,.255,.036)],.0036,.0017,0x866948,10);
  }
  // Azimuth, petiole tip height and reach, blade length and breadth, pitch, splits.
  const leaves=[
    [-.35,.798,.117,.322,.256,.88,3], [1.67,.741,.150,.303,.254,.49,3],
    [2.96,.695,.155,.318,.259,.55,4], [-1.56,.662,.105,.251,.220,.96,2],
    [.63,.587,.161,.272,.215,.81,3], [-2.47,.573,.142,.266,.208,.51,2],
    [2.06,.499,.155,.229,.171,1.09,1], [-.75,.477,.110,.219,.158,.93,1],
    [-2.58,.825,.056,.191,.117,-.23,0], [1.16,.414,.084,.150,.108,.76,0]
  ];
  for (let id=0;id<leaves.length;id++) {
    const [theta,height,reach,length,width,pitch,maturity]=leaves[id];
    const sin=Math.sin, abs=Math.abs, pi=Math.PI;
    const dir=vec(Math.cos(theta),0,Math.sin(theta)), side=vec(-dir.z,0,dir.x);
    const base=shoot(id%2?1:-1,Math.max(.07,1-id*.09));
    const root=dir.clone().multiplyScalar(reach).setY(height);
    const elbow=base.clone().lerp(root,.57).addScaledVector(dir,-.044).addScaledVector(side,.023*sin(id));
    const joint=root.clone().addScaledVector(dir,-.024).add(vec(0,-.021,0));
    const stalkColor=id===8?0x899850:id%3===0?0x76833b:0x57743a;
    stalk([base,elbow,joint,root],.0068,.0035,stalkColor);
    const sheath=base.clone().lerp(elbow,.39);
    stalk([base,base.clone().lerp(sheath,.5).addScaledVector(side,.0018),sheath],.0082,.0044,0x778446,10);
    const tilt=sin(id*2.47+.3)*.46;
    function blade(u,t) {
      const a=abs(u), bell=Math.max(.00004,sin(pi*t));
      const w=width*(id===8?.53:.652)*bell**.69*(1.24-.57*t)*(1+.085*u*sin(id+6*t)+.020*a*sin(24*t+id+u));
      const lobe=bell**.48*(1-t)**4.7*a**1.43;
      const along=length*(t-.84*lobe+.039*u*bell*sin(id*2.73));
      const phase=(t-(.167*a+.112*a*a)*(1-.44*t))*6.1+.055*sin(id*2+u*3+t*10)+.105*Math.sign(u)*a;
      const dist=abs(phase-Math.round(phase));
      const ripple=(.0052*Math.exp(-dist*dist/(.19*.19))-.002)*bell*a**.75;
      const arch=.049*sin(pi*t)-.029*t*t;
      const fold=id===8?.028*a**1.25*bell:0;
      const relief=arch+fold+.016*bell*(1-a**1.25)-.014*bell*a*a
        +ripple+.0045*sin(phase*4.8+id)*a**3*bell;
      const p=root.clone().addScaledVector(dir,along*Math.cos(pitch)+relief*sin(pitch))
        .addScaledVector(side,w*u+length*.075*t*t*sin(id+1.3));
      p.y+=-along*sin(pitch)+relief*Math.cos(pitch)+w*u*(tilt+.39*t*sin(id+1))+.013*lobe;
      return p;
    }
    const cuts=[],holes=[];
    for(const sign of [-1,1]) {
      for(let i=0;i<maturity;i++) {
        const f=.22+i*(.52/Math.max(1,maturity-1))+.036*sin(id*4.1+sign+i*2.7);
        cuts.push({sign,f,start:.20+.13*(1+sin(id*2+2*i+sign)),wide:.028+.012*(1+sin(i+id+sign))});
      }
      if(maturity>=2) holes.push({sign,u:.32+.049*sin(id+sign),t:.25+.040*sign,ru:.109,rt:.032});
      if(maturity>=3 && (id+sign)%3!==0) holes.push({sign,u:.37+.05*sin(id*2),t:.44+.027*sign,ru:.099,rt:.026});
    }
    function signed(u,t) {
      let value=1;
      for(const cut of cuts) {
        const a=u*cut.sign, v=Math.max(0,(a-cut.start)/(1-cut.start));
        const distance=abs(t-cut.f-.094*v-.128*v*v) - cut.wide*Math.pow(v,.56)*(1.15-.30*v);
        value=Math.min(value,Math.max(cut.start-a,distance));
      }
      for(const h of holes) {
        const a=u*h.sign-h.u;
        const d=(a/h.ru)**2+((t-h.t-a*.21)/h.rt)**2;
        value=Math.min(value,(Math.sqrt(d)-1)*h.rt);
      }
      return value;
    }
    const cols=40,rows=66,grid=[],edges=new Map();
    const point=(u,t) => ({u,t,s:signed(u,t),i:-1});
    function addPoint(a) {
      if(a.i<0) {
        a.i=vertex(foliage,blade(a.u,a.t));
        foliage.uv.push((id%4+.5+.48*a.u)/4, (2-Math.floor(id/4)+.02+.96*a.t)/3);
      }
      return a.i;
    }
    function intersect(a,b,ai,bi) {
      const key=ai<bi ? ai*4096+bi : bi*4096+ai;
      if(edges.has(key)) return edges.get(key);
      let low=a,high=b;
      for(let k=0;k<7;k++) {
        const mid=point((low.u+high.u)/2,(low.t+high.t)/2);
        if((mid.s>=0)===(low.s>=0)) low=mid; else high=mid;
      }
      const ix=addPoint(point((low.u+high.u)/2,(low.t+high.t)/2));
      edges.set(key,ix);
      return ix;
    }
    function triangle(ids) {
      const poly=[];
      for(let j=0;j<3;j++) {
        const ai=ids[j],bi=ids[(j+1)%3],a=grid[ai],b=grid[bi];
        if(a.s>=0) poly.push(addPoint(a));
        if((a.s>=0)!==(b.s>=0)) poly.push(intersect(a,b,ai,bi));
      }
      for(let i=2;i<poly.length;i++) foliage.index.push(poly[0],poly[i-1],poly[i]);
    }
    for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) grid.push(point(i/cols*2-1,j/rows));
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      const a=j*(cols+1)+i,b=a+1,c=a+cols+1,d=c+1;
      triangle([a,b,c]); triangle([b,d,c]);
    }
    const midrib=[];
    for(let j=0;j<=10;j++) {
      const p=blade(0,.95*j/10); p.y+=.00035;
      midrib.push(p);
    }
    stalk(midrib,.00145,.00012,id===8?0xa6b75d:0x778e43,16);
  }
  finish(stems,makeMaterial(0xffffff,.69,{vertexColors:true}), 'Curved petioles and midribs');
  finish(foliage,makeMaterial(0xffffff,.34,{map:pigmentMap,normalMap:veinMap,normalScale:new THREE.Vector2(.86,.86),side:THREE.DoubleSide}), 'Fenestrated leaf blades');
  return group;
}
