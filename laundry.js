import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Facing the machines from the bathroom, the left return is at world +X.
// Local +Z points out from the finished rear wall toward the bifold.
const backWall=3.72226, leftWall=1.09150, washerWidth=.596, sideGap=.044;
const center=leftWall-sideGap-washerWidth/2;
export const laundryFootprint={left:center-washerWidth/2,right:center+washerWidth/2,
  rear:backWall,front:backWall-.660};

function outline(T,w,h,r) {
  const s=new T.Shape(),x=w/2,y=h/2;
  s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r);
  s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);s.lineTo(-x+r,y);
  s.quadraticCurveTo(-x,y,-x,y-r);s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y);
  return s;
}

// Screen printing uses one physical coordinate system for the recessed control
// strip, drawer and glass insert. Minification keeps the small legends quiet.
function fasciaTexture(T,dryer) {
  if(typeof document==='undefined')return null;
  const c=document.createElement('canvas');c.width=1536;c.height=320;
  const ctx=c.getContext('2d'),W=.568,H=.109;
  ctx.scale(c.width/W,c.height/H);ctx.translate(W/2,H/2);
  ctx.fillStyle='#f4f4f1';ctx.fillRect(-W/2,-H/2,W,H);
  const text=(str,x,y,size,color='#494c4c',weight=500)=>{
    ctx.save();ctx.scale(.001,.001);ctx.font=weight+' '+size+'px Arial, sans-serif';
    ctx.fillStyle=color;ctx.fillText(str,x*1000,-y*1000);ctx.restore();
  };
  if(dryer){
    text('TUMBLE DRYER',-.260,.021,5.4,'#383d3d',600);
    text('Sensor drying',-.260,.009,4.3);
  }else{
    text('FRONT LOAD',-.258,.018,5.2,'#404646',600);
    text('Detergent',-.258,.005,4.2);
  }
  for(const [i,t] of (dryer?['Cotton','Mixed','Delicate','Cool air']:['Cottons','Eco 40–60','Delicates','Rinse + Spin']).entries())
    text(t,.001,.019-i*.012,4.0);
  const x=.080,y=-.033,w=.193,h=.067;
  const fill=ctx.createLinearGradient(0,y,0,y+h);fill.addColorStop(0,'#252b2d');fill.addColorStop(1,'#13191a');
  ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
  text(dryer?'Dry level':'Temperature',.09,-.016,3.6,'#c0c3c1');text(dryer?'Timer':'Spin',.146,-.016,3.6,'#c0c3c1');
  text('Start / Pause',.211,-.016,3.6,'#c0c3c1');
  // Unlit segmented display sits behind the smoked control glass.
  for(const x of [.105,.122,.133]){
    ctx.strokeStyle='#414a47';ctx.lineWidth=.0011;
    for(const yy of [-.018,-.009,0]){ctx.beginPath();ctx.moveTo(x,yy);ctx.lineTo(x+.0065,yy);ctx.stroke();}
    for(const xx of [x,x+.0065]){ctx.beginPath();ctx.moveTo(xx,-.017);ctx.lineTo(xx,-.001);ctx.stroke();}
  }
  ctx.fillStyle='#c3c8c4';ctx.beginPath();ctx.moveTo(.223,-.017);ctx.lineTo(.223,-.007);ctx.lineTo(.230,-.012);ctx.closePath();ctx.fill();
  ctx.fillRect(.233,-.017,.0013,.010);ctx.fillRect(.236,-.017,.0013,.010);
  if(!dryer){ctx.lineWidth=.0016;ctx.strokeStyle='#6e7978';ctx.beginPath();ctx.arc(-.08,-.001,.005,.12,Math.PI*1.90);ctx.stroke();ctx.fillStyle='#f4f4f1';ctx.fillRect(-.082,-.010,.004,.008);ctx.fillStyle='#6e7978';ctx.fillRect(-.0807,-.0075,.0014,.007);}
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

function perforatedSteel(T) {
  // The staggered punched holes share a filtered tile rather than hundreds of
  // through meshes. The bright lip is on the down-light side of each stamping.
  const n=96,pix=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const row=Math.floor(j/24),dx=((i+12*(row%2))%24)-12,dy=j%24-12;
    const r=Math.hypot(dx,dy);
    const tone=141+7*Math.sin(j*1.31)+4*Math.cos(i*.64+j);
    const value=r<3.4?32:r<5.5?95+51*(dy-dx)/Math.max(1,r):tone;
    const k=4*(j*n+i);pix[k]=value;pix[k+1]=value+2;pix[k+2]=value+3;pix[k+3]=255;
  }
  const t=new T.DataTexture(pix,n,n);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;t.needsUpdate=true;
  return t;
}

export function createLaundry(T) {
  const root=new T.Group();root.name='Laundry appliance pair';root.position.set(center,.003,backWall);root.rotation.y=Math.PI;
  const mat=(color,roughness,metalness=0,opts={})=>new T.MeshStandardMaterial({color,roughness,metalness,...opts});
  const enamel=mat(0xd4d9d7,.35,.12),edge=mat(0xb5bcb9,.48,.15),porcelain=mat(0xe2e4e0,.34,.10);
  const black=mat(0x252a2a,.43,.08),rubber=mat(0x414446,.82),trim=mat(0xa6aba8,.34,.72);
  const steel=mat(0x929c9c,.38,.65,{side:T.DoubleSide}),recess=mat(0x575e60,.6,.28,{side:T.DoubleSide});
  const drum=mat(0x929c9a,.38,.59,{map:perforatedSteel(T),side:T.DoubleSide});
  const glass=new T.MeshPhysicalMaterial({color:0x384d50,metalness:.28,roughness:.105,
    clearcoat:.8,clearcoatRoughness:.105,ior:1.52,envMapIntensity:1.5,
    transparent:true,opacity:.40,depthWrite:false});
  glass.userData.portGlass=true;
  function build(name,base,builder){
    const group=new T.Group(),batches=new Map();group.name=name;group.position.y=base;
    function add(g,m,x=0,y=0,z=0){
      g.translate(x,y,z);const flat=g.index?g.toNonIndexed():g;
      if(flat!==g)g.dispose();
      if(!batches.has(m))batches.set(m,[]);batches.get(m).push(flat);
    }
    function extrude(shape,depth,r=.0015){
      return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:r>0,bevelSegments:3,bevelSize:r,bevelThickness:r,curveSegments:12});
    }
    function panel(x,y,z,w,h,depth,r,m,bevel=.0012){
      add(extrude(outline(T,w,h,r),depth,bevel),m,x,y,z);
    }
    function box(x,y,z,w,h,d,m){add(new T.BoxGeometry(w,h,d),m,x,y,z);}
    function spin(x,y,z,profile,m,n=72) {
      add(new T.LatheGeometry(profile.map(([r,d])=>new T.Vector2(r,d)),n).rotateX(Math.PI/2),m,x,y,z);
    }
    function torus(x,y,z,rad,tube,m){add(new T.TorusGeometry(rad,tube,10,88),m,x,y,z);}
    function rod(from,to,r,m) {
      const a=new T.Vector3(...from),b=new T.Vector3(...to),dir=b.clone().sub(a),mid=a.clone().lerp(b,.5);
      const g=new T.CylinderGeometry(r,r,dir.length(),14);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
      add(g,m,mid.x,mid.y,mid.z);
    }
    builder({add,extrude,panel,box,spin,torus,rod});
    for(const [m,p] of batches){m.userData.laundrySurface=true;const mesh=new T.Mesh(mergeGeometries(p),m);group.add(mesh);for(const g of p)g.dispose();}
    root.add(group);
  }

  for(const dryer of [false,true]) {
    const w=dryer?.582:washerWidth,h=dryer?.742:.846, rear=dryer?.030:.049;
    const face=dryer?.528:.593,cy=dryer?.428:.427;
    const rad=dryer?.214:.202,low=dryer?.008:.029;
    build(dryer?'独立壁挂滚筒烘干机':'前置滚筒洗衣机',dryer?1.051:0,({add,extrude,panel,box,spin,torus,rod})=>{
      // Hollow folded cabinet. The punched port is open all the way to the drum.
      const mid=(h+low)/2,shape=outline(T,w-.014,h-low-.012,.014);
      const aperture=new T.Path();aperture.absarc(0,cy-mid,rad,0,2*Math.PI,true);shape.holes.push(aperture);
      add(extrude(shape,.007,.002),enamel,0,mid,face-.008);
      for(const k of [-1,1]){
        box(k*(w/2-.004),mid,(face+rear)/2,.008,h-low-.010,face-rear-.008,enamel);
        // Pressed channels stiffen each steel side panel.
        for(const dy of [-.097,0,.097]){
          const g=extrude(outline(T,(face-rear)*.68,.020,.009),.0012,.002).rotateY(k*Math.PI/2);
          add(g,edge,k*(w/2-.0018),mid+dy,(face+rear)/2);
        }
      }
      box(0,mid,rear,w-.015,h-low-.01,.008,edge);
      box(0,low+.006,(face+rear)/2,w-.010,.012,face-rear,enamel);
      box(0,h-.012,(face+rear)/2,w-.006,.014,face-rear-.004,edge);
      const lid=extrude(outline(T,w-.008,face-rear-.006,.011),.010,.0025).rotateX(-Math.PI/2);
      add(lid,porcelain,0,h-.011,(face+rear)/2);
      if(!dryer)for(const x of [-.236,.236])for(const z of [rear+.043,face-.054]){
        add(new T.CylinderGeometry(.022,.024,.019,24),rubber,x,.0095,z);
        add(new T.CylinderGeometry(.014,.013,.016,20),steel,x,.024,z);
      }

      // Barrel and stamped rear disc. The concave back has three raised lobes
      // with recessed sectors between them. Lifters protrude from the side wall.
      const depth=dryer?.285:.247,inside=rad-.030;
      const barrel=new T.CylinderGeometry(inside,inside,depth,80,1,true).rotateX(Math.PI/2);
      const uv=barrel.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*26,uv.getY(i)*7);
      add(barrel,drum,0,cy,face-depth/2-.029);
      const tail=face-depth-.029;
      const pos=[],tex=[],ix=[],n=84,rows=14;
      for(let i=0;i<=rows;i++)for(let j=0;j<=n;j++){
        const f=i/rows,a=2*Math.PI*j/n,r=f*inside;
        const x=Math.cos(a)*r,y=Math.sin(a)*r;
        const lobe=Math.max(0,Math.cos(3*a+(dryer?.7:0)))**2;
        const z=dryer?.005+.0025*Math.cos(8*Math.PI*f)*f:
          .008+.008*lobe*Math.sin(Math.PI*f)**2+.002*Math.cos(7*Math.PI*f)*f;
        pos.push(x,y,z);tex.push(x*27,y*27);
        if(i&&j){const q=i*(n+1)+j,b=q-n-1;ix.push(b-1,q-1,q,b-1,q,b);}
      }
      const disc=new T.BufferGeometry();disc.setAttribute('position',new T.Float32BufferAttribute(pos,3));disc.setAttribute('uv',new T.Float32BufferAttribute(tex,2));disc.setIndex(ix);disc.computeVertexNormals();
      add(disc,drum,0,cy,tail);torus(0,cy,tail+.006,inside-.006,.003,steel);
      if(dryer) {
        torus(0,cy,tail+.007,inside*.76,.0022,steel);
      }else{
        spin(0,cy,tail+.008,[[.025,0],[.024,.002],[.017,.003],[0,.003]],recess);
      }
      for(let i=0;i<3;i++){
        const angle=2*Math.PI*i/3+(dryer?.15:.53),points=[],faces=[],coords=[];
        // Moulded lifters are fixed along their full length to the drum wall.
        // Their raised ribs taper into the barrel at both ends.
        for(let j=0;j<=18;j++)for(let k=0;k<=10;k++){
          const s=j/18,v=k/5-1,rise=.12+.88*Math.sin(Math.PI*s)**.54;
          const x=.025*v*rise, y=inside+.001-.023*rise*(1-Math.abs(v)**1.55);
          const z=tail+.013+s*(depth-.022);
          points.push(x,y,z);coords.push((x+.025)*25,z*25);
          if(j&&k){const q=j*11+k;faces.push(q-12,q-11,q,q-12,q,q-1);}
        }
        const rib=new T.BufferGeometry();rib.setAttribute('position',new T.Float32BufferAttribute(points,3));
        rib.setAttribute('uv',new T.Float32BufferAttribute(coords,2));rib.setIndex(faces);rib.computeVertexNormals();
        add(rib.rotateZ(angle),dryer?recess:steel,0,cy,0);
      }

      // Distinct gasket folds, metal bezel, and a slightly dished glass window.
      const opening=dryer?rad-.028:rad-.043;
      spin(0,cy,face,[[inside,-.054],[inside+.001,-.028],[inside+.004,-.012],[rad-.020,-.005],
        [rad-.015,.006],[rad-.006,.008],[rad+.001,.004]],rubber);
      torus(0,cy,face+.005,rad-.014,.006,rubber);
      spin(0,cy,face,[[rad-.023,-.001],[rad+.006,-.001],[rad+.021,.000],[rad+.026,.007],[rad+.026,.018],
        [rad+.022,.027],[rad+.011,.032],[rad+.002,.033],[rad-.008,.031]],dryer?porcelain:trim);
      if(dryer){
        spin(0,cy,face,[[rad+.017,.016],[rad+.021,.026],[rad+.017,.038],[rad+.009,.043],
          [rad-.003,.045],[rad-.012,.041],[rad-.017,.033]],porcelain);
        spin(0,cy,face,[[rad-.009,.032],[rad-.013,.036],[opening+.003,.036],[opening,.029],[opening,.014]],black);
        // Mesh lint cassette under the interior lip of the dryer door.
        const filterWidth=.129;
        const tray=new T.Shape();tray.moveTo(-filterWidth,-.129);tray.quadraticCurveTo(0,-.148,filterWidth,-.129);
        tray.quadraticCurveTo(.081,-.187,0,-.189);tray.quadraticCurveTo(-.080,-.187,-filterWidth,-.129);
        add(extrude(tray,.009,.002),rubber,0,cy,face-.028);
        for(let j=0;j<4;j++){
          const span=.084-.011*j;
          for(const side of [-1,1])rod([side*.005,cy-.149-j*.006,face-.016],
            [side*span,cy-.144-j*.006,face-.016],.0011,edge);
        }
      }else{
        spin(0,cy,face,[[rad-.009,.030],[rad+.002,.033],[rad-.004,.039],[rad-.014,.045],
          [rad-.024,.048],[opening+.006,.044],[opening,.037],[opening-.002,.025],[opening+.002,.012]],black);
        torus(0,cy,face+.034,rad+.002,.0016,trim);
      }
      // Thick inner bowl on the washer and a shallower lens on the dryer.
      spin(0,cy,face,[[opening-.014,-(dryer?.008:.034)],[opening-.010,-.014],
        [opening-.003,.017],[opening,.026]],glass);
      const lens=new T.SphereGeometry(1,80,24,0,Math.PI*2,0,Math.PI/2).rotateX(Math.PI/2)
        .scale(opening+.001,opening+.001,dryer?.018:.029);
      add(lens,glass,0,cy,face+.025);
      const gripRadius=rad+(dryer?.004:-.003);
      const grip=new T.TorusGeometry(gripRadius,.006,10,28,.69).rotateZ(-.345);
      add(grip,dryer?edge:black,0,cy,face+(dryer?.043:.041));

      const panelY=dryer?.082:.774, overlay=mat(0xdfe2df,.43,.07,{map:fasciaTexture(T,dryer)});
      panel(0,panelY,face-.0004,.572,.113,.005,.007,edge);
      panel(0,panelY,face+.004,.569,.109,.002,.005,porcelain,.0008);
      function print(x,y,width,height,z){
        const g=new T.PlaneGeometry(width,height),uv=g.attributes.uv;
        for(let i=0;i<uv.count;i++)uv.setXY(i,.5+(x+(uv.getX(i)-.5)*width)/.568,.5+(y+(uv.getY(i)-.5)*height)/.109);
        add(g,overlay,x,panelY+y,z);
      }
      print(0,0,.568,.108,face+.0073);
      panel(.176, panelY,face+.0076,.197,.071,.003,.003,black,.0005);
      print(.176,.0001,.192,.065,face+.0114);
      const knobX=-.036;
      spin(knobX,panelY,face+.007,[[0,0],[.029,0],[.032,.001],[.031,.005],[.028,.005]],edge,56);
      spin(knobX,panelY,face+.011,[[.026,0],[.027,.002],[.026,.014],[.024,.018],[0,.018]],dryer?black:trim,64);
      panel(knobX,panelY+.015,face+.0293,.0019,.008,.0007,.0007,dryer?edge:black,.0001);
      if(!dryer){
        panel(-.188,panelY,face+.0079,.177,.084,.001,.004,edge,.0005);
        print(-.188,0,.172,.078,face+.010);
        panel(-.186,panelY-.024,face+.0105,.121,.009,.001,.004,rubber,.0004);
        panel(.213,.106,face+.0008,.100,.102,.0018,.012,edge);
        panel(.213,.106,face+.0028,.095,.097,.0018,.010,porcelain);
        panel(.213,.150,face+.005,.021,.0025,.0005,.001,edge,.0002);
      }else{
        for(let i=0;i<4;i++)panel(-.203,panelY-.016-i*.0048,face+.0077,.107-i*.006,.0021,.001,.001,black,.0003);
      }
    });
  }
  // Rear cleat and two lower cantilever brackets tie only the upper unit to the wall.
  build('烘干机金属壁挂托架',1.051,({box,rod,add})=>{
    box(0,.55,.012,.511,.055,.024,steel);
    for(const x of [-.202,.202]){
      box(x,.062,.010,.042,.218,.020,steel);
      box(x,-.006,.107,.042,.014,.214,steel);
      box(x,.0045,.156,.041,.009,.100,rubber);
      box(x,.561,.027,.058,.023,.018,steel);
      rod([x,-.044,.014],[x,-.010,.123],.007,steel);
      for(const y of [.14,-.024,.555]){
        add(new T.CylinderGeometry(.007,.007,.004,6).rotateX(Math.PI/2),trim,x,y,y>.50?.025:.022);
      }
    }
  });
  return root;
}
