import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Bed-local metres. Positive Z points from the pillows to the footboard.
const placement={x:-.075,z:.288,angle:.16};
const co=Math.cos(placement.angle),si=Math.sin(placement.angle);
export function bearImpression(x,z) {
  const dx=x-placement.x,dz=z-placement.z;
  const u=co*dx-si*dz,v=si*dx+co*dz;
  if(Math.abs(u)>.38 || Math.abs(v)>.46)return 0;
  const soft=(cx,cz,rx,rz)=>Math.exp(-(((u-cx)/rx)**2+((v-cz)/rz)**2));
  return .016*soft(0,-.035,.111,.205)+.007*soft(.014,.169,.077,.093)
    +.006*soft(-.148,.162,.049,.071)+.006*soft(.155,.187,.047,.064)
    +.007*soft(-.162,-.214,.076,.088)+.007*soft(.154,-.237,.074,.088);
}

export function createSnuttig(T, duvetHeight, nap={}) {
  const root=new T.Group();root.name='SNUTTIG · 60 cm';
  const white=new T.Color(0xf7f3e9);
  const coat=new T.MeshStandardMaterial({color:white,map:nap.color||null,normalMap:nap.normal||null,
    normalScale:new T.Vector2(.62,.62),roughness:.96,vertexColors:true});
  const velour=new T.MeshStandardMaterial({color:0xf2ede3,map:nap.color||null,normalMap:nap.normal||null,
    normalScale:new T.Vector2(.21,.21),roughness:.89,vertexColors:true});
  const graphite=new T.MeshStandardMaterial({color:0x262528,roughness:.92,vertexColors:true});
  const iris=new T.MeshStandardMaterial({color:0x442e23,roughness:.63,vertexColors:true});
  const pupil=new T.MeshStandardMaterial({color:0x191819,roughness:.65,vertexColors:true});
  const glint=new T.MeshStandardMaterial({color:0xe6e4dc,roughness:.78,vertexColors:true});
  const batches=new Map(), furSources=[];
  const identity=new T.Matrix4(),head=new T.Matrix4().makeRotationFromEuler(new T.Euler(.145,.17,-.082,'YXZ')).setPosition(.008,-.005,.085);
  function part(g,material,frame=identity,coatLength=0) {
    g.applyMatrix4(frame);
    if(!batches.has(material))batches.set(material,[]);
    batches.get(material).push(g);
    if(coatLength)furSources.push({g,length:coatLength});
  }
  function oval(center,radii,mat,frame,rotation=[0,0,0],coatLength=0) {
    const g=new T.SphereGeometry(1,30,20);
    g.scale(...radii).rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...center);
    part(g,mat,frame,coatLength);
  }
  const curve=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,'catmullrom',.42);
  function stitch(points,r,mat,frame) {part(new T.TubeGeometry(curve(points),22,r,6,false),mat,frame);}
  // Each ring is a cross-section of a sewn panel: centre, transverse and
  // vertical radii. Endpoints narrow into the adjacent panel or rounded toe.
  function panel(stations,mat,frame,fibreLength,kind='plain',resolution=42) {
    const path=curve(stations.map(p=>p.slice(0,3)));
    const widths=curve(stations.map(p=>[p[3],p[4],0]));
    const ring=48,positions=[],uv=[],index=[];
    const length=path.getLength(), circumference=2*Math.PI*Math.max(...stations.map(p=>p[3]));
    const tile=mat===velour?.031:.125;
    for(let i=0;i<=resolution;i++){
      const t=i/resolution,c=path.getPoint(t),v=path.getTangent(t),r=widths.getPoint(t);
      const h=Math.hypot(v.x,v.z)||1, tx=v.z/h,tz=-v.x/h;
      for(let j=0;j<=ring;j++){
        const a=2*Math.PI*j/ring-Math.PI/2, ca=Math.cos(a),sa=Math.sin(a);
        let relief=0;
        if(kind==='body' || kind==='leg') {
          const phase=kind==='body'? 1.5:3.8;
          // Fabric bunches at the shoulders and the inside bend of each leg.
          const band=kind==='body'?Math.exp(-(((t-.77)/.19)**2)):Math.exp(-(((t-.48)/.27)**2));
          relief+=.0018*band*(Math.sin(42*t+2.7*ca+phase)+.56*Math.sin(63*t-1.7*sa));
          relief+=.0016*Math.sin(20*t+4*ca)*Math.sin(3*a+.8);
          relief+=.0015*Math.sin(31*t+4*Math.sin(2*a)+.6)*Math.sin(4*a-7*t);
          if(kind==='body')relief-=.0018*Math.exp(-(((a-Math.PI/2)/.083)**2))*Math.sin(Math.PI*t);
        }
        relief*=Math.sin(Math.PI*t);
        const w=Math.max(.00008,r.x+relief),height=Math.max(.00008,r.y+relief);
        positions.push(c.x+tx*w*ca,c.y+height*sa,c.z+tz*w*ca);
        uv.push(j/ring*circumference/tile,t*length/tile);
        if(i&&j){
          const d=i*(ring+1)+j,b=d-ring-1;
          index.push(d-1,b-1,b,d-1,b,d);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    // Circle tangent x axial tangent points outward for increasing azimuth.
    g.setIndex(index);g.computeVertexNormals();
    const n=g.attributes.normal,va=new T.Vector3(),vb=new T.Vector3();
    for(let i=0;i<=resolution;i++){
      const a=i*(ring+1),b=a+ring;
      va.fromBufferAttribute(n,a).add(vb.fromBufferAttribute(n,b)).normalize();
      n.setXYZ(a,va.x,va.y,va.z);n.setXYZ(b,va.x,va.y,va.z);
    }
    part(g,mat,frame,fibreLength);
  }
  panel([[0,.061,-.239,.002,.002],[-.004,.067,-.223,.060,.048],[-.006,.077,-.183,.111,.084],
    [-.009,.080,-.122,.123,.091],[-.009,.071,-.048,.113,.084],[-.004,.072,.020,.097,.081],
    [.001,.078,.068,.093,.074],[.006,.083,.107,.068,.063],[.010,.085,.140,.031,.033]],
    coat,identity,.0044,'body',56);
  for(const side of [-1,1]){
    const k=side;
    // The relaxed paws are flattened into the quilt and spread at unequal angles.
    panel([[k*.051,.076,.037,.030,.038],[k*.071,.072,.061,.050,.051],[k*.103,.052,.091,.046,.050],
      [k*.126,.039,k<0?.118:.137,.036,.042],[k*.152,.031,k<0?.145:.173,.043,.036],
      [k*.171,.029,k<0?.172:.200,.041,.032],[k*.179,.026,k<0?.189:.219,.028,.022],
      [k*.183,.027,k<0?.199:.227,.001,.001]],coat,identity,.0038,'leg');
    // Broad haunches narrow at the ankle, before opening out into a much
    // larger round hind foot. The rear photograph shows both soles turned out.
    panel([[k*.041,.077,-.083,.042,.045],[k*.074,.076,-.109,.065,.073],
      [k*.102,.066,-.141,.071,.068],[k*.128,.051,-.172,.058,.054],
      [k*.144,.044,k<0?-.196:-.212,.048,.046],
      [k*.157,.048,k<0?-.217:-.237,.040,.041],
      [k*.161,.052,k<0?-.226:-.246,.020,.023]],coat,identity,.0046,'leg');
    hindPaw(k);
  }
  oval([-.008,.093,-.231],[.034,.031,.026],coat,identity,[.3,0,-.2],.0049);

  function hindPaw(k) {
    const outward=new T.Vector3(k*(k<0?.78:.53),k<0?.39:.35,k<0?-.57:-.78).normalize();
    const across=new T.Vector3(outward.z,0,-outward.x).normalize();
    across.applyAxisAngle(outward,k*(k<0?1.01:1.26));
    const lengthwise=new T.Vector3().crossVectors(outward,across);
    const soleW=.058,soleL=.066;
    const frame=new T.Matrix4().makeBasis(across,lengthwise,outward);
    const depth=.045;
    const h=Math.hypot(across.y*soleW,lengthwise.y*soleL,outward.y*depth)-.006;
    frame.setPosition(k*(k<0?.158:.155),h,k<0?-.217:-.238);
    // Sewn-in sole panel with a rounded furry lip. Coordinates are fractions
    // of the oval sole, so embroidery conforms to the curved fabric surface.
    function face(u,v,lift=0) {
      const r2=u*u+v*v;
      return [(1+.10*v-.035*u)*soleW*u,soleL*(v+.045*u*(1-v*v)),.039-.006*r2-.008*r2*r2+lift];
    }
    const rib=[[-.061,.10],[-.052,.51],[-.037,.78],[-.020,.93],
      [.004,1.0],[.018,.98],[.026,.91],[.031,.84]];
    const profile=curve(rib.map(([z,r])=>[z,r,0]));
    const positions=[],uv=[],index=[];const around=52,depthSteps=20;
    for(let i=0;i<=depthSteps;i++){
      const t=i/depthSteps,p=profile.getPoint(t);
      for(let j=0;j<=around;j++){
        const a=2*Math.PI*j/around,u=p.y*Math.cos(a),v=p.y*Math.sin(a);
        positions.push(soleW*u*(1+.10*v-.035*u),soleL*(v+.045*u*(1-v*v)),p.x+.0008*Math.sin(3*a+.6)*Math.sin(Math.PI*t));uv.push(3*j/around,1.2*t);
        if(i&&j){const d=i*(around+1)+j,b=d-around-1;index.push(d-1,b-1,b,d-1,b,d);}
      }
    }
    function geometry(pos,tex,idx){
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));g.setIndex(idx);g.computeVertexNormals();return g;
    }
    part(geometry(positions,uv,index),coat,frame,.004);
    function disk(shape,m,lift,napLength=0){
      const pos=[],tex=[],idx=[],n=46,rings=12;
      for(let i=0;i<=rings;i++)for(let j=0;j<=n;j++){
        const r=i/rings,a=2*Math.PI*j/n,[u,v]=shape(r*Math.cos(a),r*Math.sin(a));
        pos.push(...face(u,v,lift));tex.push(1.5*u,1.5*v);
        if(i&&j){const d=i*(n+1)+j,b=d-n-1;idx.push(b-1,d-1,b,b,d-1,d);}
      }
      part(geometry(pos,tex,idx),m,frame,napLength);
    }
    disk((u,v)=>[.85*u,.85*v],coat,0,.00125);
    // Lay the embroidery out against gravity on the tilted sole. The two
    // feet roll out at different angles, but both toe fans point at the quilt.
    const downU=-across.y/soleW, downV=-lengthwise.y/soleL;
    const downLength=Math.hypot(downU,downV);
    function stitchPad(shape) {
      disk((x,y)=>{
        const [u,v]=shape(x,y);
        return [(downV*u+downU*v)/downLength,(-downU*u+downV*v)/downLength];
      },graphite,.00115);
    }
    stitchPad((u,v)=>[.55*u,-.245+.143*v+.09*(1-u*u)]);
    for(const [x,y,angle,w] of [[-.52,.17,-.52,.066],[-.30,.34,-.30,.075],[-.045,.417,-.10,.080],
      [.223,.379,.24,.072],[.454,.253,.46,.061]]){
      stitchPad((u,v)=>[x+w*u*Math.cos(angle)-.103*v*Math.sin(angle),
        y+w*u*Math.sin(angle)+.103*v*Math.cos(angle)]);
    }
  }
  const skull=[[0,.090,-.016,.041,.041],[0,.103,.008,.071,.061],[0,.107,.041,.087,.075],
    [0,.104,.077,.089,.076],[0,.100,.104,.077,.066],[0,.094,.130,.060,.052],
    [0,.085,.152,.032,.028],[0,.082,.160,.002,.002]];
  panel(skull,coat,head,.0035);
  const snout=[[0,.088,.106,.039,.034],[0,.088,.119,.049,.041],[0,.087,.133,.052,.045],
    [0,.087,.148,.049,.044],[0,.090,.160,.042,.036],[0,.095,.172,.029,.026],
    [0,.100,.179,.015,.015],[0,.101,.183,.001,.001]];
  panel(snout,velour,head,0);
  function skin(stations){
    const path=curve(stations.map(p=>p.slice(0,3))),radii=curve(stations.map(p=>[p[3],p[4],0]));
    return (t,a)=>{const c=path.getPoint(t),r=radii.getPoint(t);
      return c.add(new T.Vector3(r.x*Math.cos(a),r.y*Math.sin(a),0));};
  }
  const mask=skin(skull),muzzle=skin(snout);
  function embroidery(k,tc,ac,rt,ra,lift,m){
    const positions=[],uv=[],indices=[];
    for(let r=0;r<=5;r++)for(let j=0;j<=32;j++){
      const u=r/5*Math.cos(j*Math.PI/16),v=r/5*Math.sin(j*Math.PI/16);
      const t=tc+rt*u,a=k>0?ac+ra*v:Math.PI-ac-ra*v;
      const point=mask(t,a),normal=mask(t,a+.001).sub(point).cross(mask(t+.001,a).sub(point)).normalize();
      point.addScaledVector(normal,lift+.0008*(1-r*r/25));
      positions.push(point.x,point.y,point.z);uv.push(u*.5+.5,v*.5+.5);
      if(r&&j){const d=r*33+j,b=d-33;indices.push(b-1,d-1,b,b,d-1,d);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
    if(k>0){for(let i=0;i<indices.length;i+=3)[indices[i],indices[i+1]]=[indices[i+1],indices[i]];g.setIndex(indices);}
    g.computeVertexNormals();part(g,m,head);
  }
  for(const k of [-1,1]){
    // Folded semicircular ears with a recessed centre on the face side.
    oval([k*.075,.144,.039],[.024,.026,.015],coat,head,[-.28,k*.45,-k*.60],.0041);
    oval([k*.077,.145,.047],[.012,.015,.005],coat,head,[-.25,k*.45,-k*.62],.0024);
    // Embroidery follows the curvature of the face, with only a thread's relief.
    embroidery(k,.693,.48,.054,.211,.0015,iris);
    embroidery(k,.696,.478,.041,.16,.0019,pupil);
    embroidery(k,.705,.531,.0085,.030,.0026,glint);
  }
  // Project the embroidered smile onto the front-facing short pile under
  // the nose. It curves up toward the two cheeks, as seen in the front photo.
  function snoutFront(x,y) {
    let lo=.38,hi=1;
    for(let j=0;j<22;j++){
      const t=(lo+hi)/2,c=muzzle(t,0),top=muzzle(t,Math.PI/2);
      const cy=c.y,ry=top.y-cy,rx=c.x;
      if((x/rx)**2+((y-cy)/ry)**2<1)lo=t;else hi=t;
    }
    return muzzle(lo,0).z;
  }
  const smile=[];
  for(let i=0;i<=22;i++){
    const u=i/11-1,x=.0265*u,y=.073+.0085*u*u;
    smile.push([x,y,snoutFront(x,y)+.00085]);
  }
  stitch(smile,.00115,graphite,head);
  // The dark nose is set into the muzzle, with rounded, slightly squared
  // upper corners and a narrower lower edge.

  const nose=new T.SphereGeometry(1,32,22),np=nose.attributes.position;
  for(let i=0;i<np.count;i++){
    const x=np.getX(i),y=np.getY(i),z=np.getZ(i);
    const soft=(v,p)=>Math.sign(v)*Math.pow(Math.abs(v),p);
    np.setXYZ(i,soft(x,.86)*.023*(.92+.17*y),.105+.018*soft(y,.85),.173+.010*soft(z,.86)+.001*y);
  }
  nose.computeVertexNormals();part(nose,graphite,head);

  // Fit the posed toy to the catalogue length, then let the underside follow
  // the quilt. Cache the height of the same deformed quilt used by the renderer.
  const box=new T.Box3();
  for(const parts of batches.values())for(const g of parts){g.computeBoundingBox();box.union(g.boundingBox);}
  const scale=.60/(box.max.z-box.min.z);
  const grid=80,extent=.54,table=new Float32Array(grid*grid);
  for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){
    const x=(i/(grid-1)*2-1)*extent+placement.x,z=(j/(grid-1)*2-1)*extent+placement.z;
    table[j*grid+i]=duvetHeight(x,z);
  }
  function quilt(x,z) {
    const u=Math.max(0,Math.min(grid-1.001,((x-placement.x)/extent+1)*.5*(grid-1)));
    const v=Math.max(0,Math.min(grid-1.001,((z-placement.z)/extent+1)*.5*(grid-1)));
    const i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j,k=i+j*grid;
    return (table[k]*(1-fx)+table[k+1]*fx)*(1-fy)+(table[k+grid]*(1-fx)+table[k+grid+1]*fx)*fy;
  }
  for(const parts of batches.values())for(const g of parts){
    const pos=g.attributes.position,n=g.attributes.normal,colors=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i)*scale,y=pos.getY(i)*scale,z=pos.getZ(i)*scale;
      const bx=placement.x+co*x+si*z,bz=placement.z-si*x+co*z;
      pos.setXYZ(i,bx,quilt(bx,bz)+y,bz);
      const nx=n.getX(i),nz=n.getZ(i);n.setXYZ(i,co*nx+si*nz,n.getY(i),-si*nx+co*nz);
      const lower=Math.max(0,1-Math.max(0,y)/.05);
      const shade=1-.16*lower-.035*Math.max(-n.getY(i),0);
      colors.push(shade,shade*.994,shade*.980);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeBoundingSphere();
  }
  // Comb short tapered fibres across the nap. Solid PBR geometry gives a
  // broken silhouette at close range without per-frame simulation or alpha sorting.
  let seed=86731;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const blades=[],normals=[],tints=[],p=new T.Vector3(),n=new T.Vector3(),v0=new T.Vector3(),
    v1=new T.Vector3(),v2=new T.Vector3(),e1=new T.Vector3(),e2=new T.Vector3(),
    direction=new T.Vector3(),side=new T.Vector3(),normalAt=new T.Vector3();
  for(const {g,length} of furSources){
    const pos=g.attributes.position,norm=g.attributes.normal,idx=g.index;
    for(let t=0;t<idx.count;t+=3){
      const ia=idx.getX(t),ib=idx.getX(t+1),ic=idx.getX(t+2);
      v0.fromBufferAttribute(pos,ia);v1.fromBufferAttribute(pos,ib);v2.fromBufferAttribute(pos,ic);
      e1.subVectors(v1,v0);e2.subVectors(v2,v0);
      const count=Math.floor(new T.Vector3().crossVectors(e1,e2).length()*.5*85000+rand());
      for(let j=0;j<count;j++){
        let a=rand(),b=rand();if(a+b>1){a=1-a;b=1-b;}
        p.copy(v0).addScaledVector(e1,a).addScaledVector(e2,b);
        n.fromBufferAttribute(norm,ia).multiplyScalar(1-a-b)
          .addScaledVector(normalAt.fromBufferAttribute(norm,ib),a)
          .addScaledVector(normalAt.fromBufferAttribute(norm,ic),b).normalize();
        if(n.y<-.48 || p.y-quilt(p.x,p.z)<.007)continue;
        const flow=.56*Math.sin(34*p.z+12*p.x)+.26*Math.cos(62*p.x-8*p.z);
        direction.set(flow+.74*(rand()-.5),-.46,-.91);
        direction.addScaledVector(n,-direction.dot(n)).normalize();
        side.crossVectors(n,direction).normalize();
        const l=length*(.69+rand()*1.23),w=.00042+rand()*.00054;
        const tint=.87+rand()*.10;
        const base=p.clone().addScaledVector(n,-.0003);
        const tip=base.clone().addScaledVector(direction,l*.78).addScaledVector(n,l*.61);
        for(const q of [base.clone().addScaledVector(side,w),base.clone().addScaledVector(side,-w),tip]){
          blades.push(q.x,q.y,q.z);normals.push(n.x,n.y,n.z);
          const c=q===tip?Math.min(1,tint+.10):tint;tints.push(c,c*.99,c*.965);
        }
      }
    }
  }
  for(const [mat,parts] of batches){
    const merged=mergeGeometries(parts);root.add(new T.Mesh(merged,mat));
    for(const g of parts)g.dispose();
  }
  const fibres=new T.BufferGeometry();
  for(const [key,buf] of [['position',blades],['normal',normals],['color',tints]])
    fibres.setAttribute(key,new T.Float32BufferAttribute(buf,3));
  const hair=new T.Mesh(fibres,new T.MeshStandardMaterial({color:0xe4e0d5,roughness:.98,vertexColors:true}));
  hair.userData.napDetail=true;
  // The tile still carries the nap once individual fibres are sub-pixel.
  const lod=new T.LOD();
  lod.position.set(placement.x,quilt(placement.x,placement.z)+.08,placement.z);
  hair.position.copy(lod.position).negate();
  lod.addLevel(hair,0);lod.addLevel(new T.Object3D(),2.5,.12);
  lod.userData.napDetail=true;root.add(lod);
  return root;
}

// Rasterize the toy's actual filled silhouette into bed space, then integrate
// the local horizon over the upper hemisphere at each nearby duvet vertex.
export function quiltVisibility(bear) {
  const size=128,span=.96,cell=span/size,top=new Float32Array(size*size);
  const coord=(v,center)=>(v-center)/cell+size/2-.5;
  for(const mesh of bear.children){
    if(mesh.userData.napDetail)continue;
    const g=mesh.geometry,p=g.attributes.position,id=g.index;
    for(let k=0;k<id.count;k+=3){
      const a=id.getX(k),b=id.getX(k+1),c=id.getX(k+2);
      const x=coord(p.getX(a),placement.x),z=coord(p.getZ(a),placement.z),y=p.getY(a);
      const dx=coord(p.getX(b),placement.x)-x,dz=coord(p.getZ(b),placement.z)-z;
      const ex=coord(p.getX(c),placement.x)-x,ez=coord(p.getZ(c),placement.z)-z,det=dx*ez-dz*ex;
      if(Math.abs(det)<1e-8)continue;
      for(let v=Math.max(0,Math.ceil(z+Math.min(0,dz,ez)));v<=Math.min(size-1,z+Math.max(0,dz,ez));v++)
        for(let u=Math.max(0,Math.ceil(x+Math.min(0,dx,ex)));u<=Math.min(size-1,x+Math.max(0,dx,ex));u++){
          const f=((u-x)*ez-(v-z)*ex)/det,h=(dx*(v-z)-dz*(u-x))/det;
          if(f>=0 && h>=0 && f+h<=1){
            const j=v*size+u;top[j]=Math.max(top[j],y+(p.getY(b)-y)*f+(p.getY(c)-y)*h);
          }
        }
    }
  }
  const angles=Array.from({length:20},(_,i)=>[Math.cos(i*Math.PI/10),Math.sin(i*Math.PI/10)]);
  const sources=[];
  for(let i=0;i<32;i++){
    const r=Math.sqrt((i+.5)/32),a=i*2.39996323,ex=r*Math.cos(a),ey=r*Math.sin(a);
    sources.push([-2.14+.66*ex,1.61+.55*ey,1.12+.80*ex,.55/32]);
    sources.push([-.14+.09*ex,2.62,(i%2?1.78:-.258)+.09*ey,.45/32]);
  }
  return (x,y,z)=>{
    const cx=coord(x,placement.x),cz=coord(z,placement.z);
    if(cx< -13 || cz< -13 || cx>=size+13 || cz>=size+13)return [1,1];
    let blocked=0;
    for(const [dx,dz] of angles){
      let horizon=0;
      for(const step of [1,2.5,4.5,7,10,14,19,25]){
        const i=Math.round(cx+dx*step),j=Math.round(cz+dz*step);
        if(i<0 || j<0 || i>=size || j>=size)continue;
        const h=Math.max(0,top[j*size+i]-y),dist=step*cell;
        horizon=Math.max(horizon,h*h/(h*h+dist*dist)*(1-.018*step));
      }
      blocked+=horizon;
    }
    let direct=0;
    for(const [sx,sy,sz,weight] of sources){
      const dx=sx-x,dz=sz-z,dy=sy-y;
      const steps=Math.ceil(Math.hypot(dx,dz)*.21/(dy*cell));
      for(let s=1;s<=Math.max(1,steps);s++){
        const t=.21/dy*s/Math.max(1,steps),i=Math.round(cx+dx*t/cell),j=Math.round(cz+dz*t/cell);
        if(i>=0 && j>=0 && i<size && j<size && top[j*size+i]>y+dy*t+.001){direct+=weight;break;}
      }
    }
    const ambient=blocked/angles.length;
    return [1-.86*ambient,1-.42*direct-.19*ambient];
  };
}
