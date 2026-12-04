import {chairParts} from './swivel-base.js';

function idekullaCloth(T) {
  const n=128,pixels=new Uint8Array(n*n*4);
  const tau=2*Math.PI;
  let seed=521;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const jitter=seed/4294967296-.5;
    const warp= Math.cos(tau*x/8+.22*Math.sin(tau*y/32));
    const weft= Math.cos(tau*y/8+.28*Math.sin(tau*x/32));
    const over=(Math.floor(x/8)+Math.floor(y/8))%2;
    const yarn=over?(.68*warp+.32*weft):(.35*warp+.65*weft);
    const fleck=4*Math.sin(tau*(3*x+y)/n)*Math.cos(tau*(x-2*y)/n);
    const grey=73+fleck+14*yarn+12*jitter;
    const p=4*(y*n+x);
    pixels[p]=grey+1;pixels[p+1]=grey;pixels[p+2]=grey-1;pixels[p+3]=255;
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
  return new T.MeshStandardMaterial({map,roughness:.94});
}

// Integrate the bedroom window across the real desk tops once, in chair-local
// coordinates. The resulting vertex visibility follows the stationary cushion.
function deskDaylight(pose,desks) {
  const white=desks[1],c=Math.cos(white.a),s=Math.sin(white.a);
  const local=(x,z)=>[(x-white.x)*c-(z-white.z)*s,(x-white.x)*s+(z-white.z)*c];
  const [cx,cz]=local(pose.x,pose.z), angle=pose.a-white.a;
  const ca=Math.cos(angle),sa=Math.sin(angle);
  const sources=[];
  for(let i=0;i<192;i++) {
    const r=Math.sqrt((i+.5)/192),a=i*2.39996323;
    const lateral=.59*r*Math.cos(a);
    const [x,z]=local(-.12+.801*lateral,7.23-.599*lateral);
    sources.push([x,1.72+.52*r*Math.sin(a),z]);
  }
  const tops=desks.map(d=>{
    const [x,z]=local(d.x,d.z);
    return {x,z,w:d.w/2,d:d.d/2};
  });
  return (x,y,z)=>{
    const px=cx+x*ca+z*sa,pz=cz-x*sa+z*ca,py=y+.010;
    let blocked=0;
    for(const [sx,sy,sz] of sources) {
      const t=(.7535-py)/(sy-py);
      const hitX=px+t*(sx-px),hitZ=pz+t*(sz-pz);
      if(tops.some(top=>Math.abs(hitX-top.x)<=top.w && Math.abs(hitZ-top.z)<=top.d))blocked++;
    }
    return 1-blocked/sources.length;
  };
}

// Revolve a rounded-rectangle outline through the thickness of the foam.
// Front, wrapped edges and reverse share normals; both cushions are upholstered
// on all sides, including the back seen when approaching from the bed.
function upholsteredPad(T,width,height,exponent,form) {
  const pos=[],uv=[],indices=[],sectors=72,rows=32;
  function vertex(u,v,loft,rim) {
    const p=form(u,v,loft,rim);
    pos.push(p.x,p.y,p.z);
    uv.push(u*width/.045,(v*height+.026*loft*v)/.045);
  }
  vertex(0,0,1,0);
  for(let i=1;i<rows;i++) {
    const lat=Math.PI*i/rows,depth=Math.cos(lat);
    const r=Math.sin(lat)*(1-.007*Math.exp(-(((lat-1.84)/.072)**2)));
    for(let j=0;j<sectors;j++) {
      const angle=2*Math.PI*j/sectors,c=Math.cos(angle),s=Math.sin(angle);
      const rho=(Math.abs(c)**exponent+Math.abs(s)**exponent)**(-1/exponent);
      const u=r*c*rho,v=r*s*rho;
      vertex(u,v,Math.sign(depth)*Math.abs(depth)**.83,r);
    }
  }
  const last=pos.length/3;vertex(0,0,-1,0);
  for(let j=0;j<sectors;j++) {
    const next=(j+1)%sectors;
    indices.push(0,1+j,1+next);
    for(let i=1;i<rows-1;i++) {
      const row=1+i*sectors,prev=row-sectors;
      indices.push(prev+j,row+j,row+next,prev+j,row+next,prev+next);
    }
    indices.push(last,last-sectors+next,last-sectors+j);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

export function createBleckberget(T,pose,desks) {
  const group=new T.Group();group.name='BLECKBERGET · 深灰织物转椅';
  const parts=chairParts(T);
  const {add,vec,cord,cylinder}=parts;
  const metal=new T.MeshStandardMaterial({color:0x494947,metalness:.30,roughness:.55});
  const graphite=new T.MeshStandardMaterial({color:0x363638,roughness:.74});
  const rubber=new T.MeshStandardMaterial({color:0x292a2a,roughness:.88});
  const fabric=idekullaCloth(T);
  parts.fiveStarBase({frame:metal,hardware:graphite,rubber,backing:graphite},true);
  // Domed cap over the spoke roots, sliding sleeve, and the seat control plate.
  const hub=[[.052,.071],[.053,.097],[.047,.120],[.037,.138],[.029,.144],[.026,.147]];
  add(new T.LatheGeometry(hub.map(([r,y])=>new T.Vector2(r,y)),32),metal);
  cylinder(vec(0,.126,0),vec(0,.292,0),.025,.025,metal);
  cylinder(vec(0,.272,0),vec(0,.405,0),.0165,.0165,graphite);
  cylinder(vec(0,.394,0),vec(0,.423,0),.024,.036,metal);
  add(new T.SphereGeometry(1,24,12).scale(.138,.019,.125).translate(0,.429,-.004),graphite);

  // Bent tubular back support enters the lower centre of the back cushion.
  cord([vec(0,.426,-.085),vec(0,.419,-.154),vec(0,.432,-.211),
        vec(0,.477,-.233),vec(0,.553,-.249),vec(0,.614,-.246),vec(0,.669,-.246)],.0125,metal);
  cord([vec(-.044,.427,.012),vec(-.054,.408,.030),vec(-.073,.401,.038),
        vec(-.152,.395,.052),vec(-.182,.393,.057)],.0036,metal);
  add(new T.SphereGeometry(1,12,8).scale(.026,.0048,.0075).rotateY(.14).translate(-.174,.393,.056),graphite);

  const seatW=.46,seatD=.43;
  const seat=upholsteredPad(T,seatW,seatD,2.85,(u,v,h,r)=>{
    const crown=.452+.036*h-.004*v+.011*u*u+.005*v*v;
    const tuck=.0012*Math.sin(16*u+9*v)*r**7;
    return vec(.5*seatW*u*(1-.038*v),crown+tuck,-.5*seatD*v+.018);
  });
  const visibility=deskDaylight(pose,desks);
  const positions=seat.attributes.position;
  const windowLight=new Float32Array(positions.count);
  for(let i=0;i<windowLight.length;i++) {
    windowLight[i]=visibility(positions.getX(i),positions.getY(i),positions.getZ(i));
  }
  seat.setAttribute('_deskday',new T.BufferAttribute(windowLight,1));
  fabric.userData.deskDaylight=true;
  add(seat,fabric);

  const backW=.355,backH=.249;
  const back=upholsteredPad(T,backW,backH,3.75,(u,v,h)=>{
    const width=.5*backW*(1-.055*v);
    const wing=.024*u*u+.005*v*v;
    return vec(width*u,.707+.5*backH*v-.002*u*u,
      -.234-.019*v+wing+.027*h+.004*(1-v*v));
  });
  // The separate back cushion keeps the room's ordinary shadow lookup.
  back.setAttribute('_deskday',new T.BufferAttribute(new Float32Array(back.attributes.position.count).fill(-1),1));
  add(back,fabric);
  parts.finish(group);
  return group;
}
