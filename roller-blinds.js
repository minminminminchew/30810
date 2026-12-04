import * as THREE from './vendor/three.module.min.js';

// A small repeating cloth swatch in physical units. Mipmaps keep the threads
// from shimmering as the visitor moves away from the window.
const swatchWidth = .066;
const bracketAllowance = .009;
function blindFabric() {
  const size = 128, data = new Uint8Array(size*size*4);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const warp = Math.cos(x*Math.PI/2), weft = Math.cos(y*Math.PI/2);
    const grain = Math.sin(2*Math.PI*(x+3*y)/size) * Math.cos(2*Math.PI*(4*x-y)/size);
    const shade = Math.round(239 + 4*warp + 5*weft + 3*warp*weft + 2*grain);
    data.set([shade,shade,shade,255],4*(x+y*size));
  }
  const map = new THREE.DataTexture(data,size,size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({color:0xc9c4b9,map,roughness:.97,side:THREE.DoubleSide});
}

export function installRollerBlinds(source,root) {
  const fabric = blindFabric();
  const enamel = new THREE.MeshStandardMaterial({color:0xcecbc2,roughness:.52});
  const hemFinish = new THREE.MeshStandardMaterial({color:0x797770,roughness:.66,metalness:.18});
  const cordFinish = new THREE.MeshStandardMaterial({color:0xdad6ca,roughness:.74});
  const panels = new Map();
  const blinds = new THREE.Group();
  blinds.name = 'Window roller blinds';
  root.add(blinds);

  function addPanel(bank,name,x,span,axleHeight,controlEnd,room) {
    const group = new THREE.Group();
    group.name = name;
    group.position.x = x;
    bank.add(group);
    function mesh(geometry,material,x,y,z) {
      const part = new THREE.Mesh(geometry,material);
      part.position.set(x,y,z);
      part.castShadow = part.receiveShadow = true;
      group.add(part);
      return part;
    }
    const core = .022, axleZ = room==='Balcony' ? .152 : .135, hemHeight = .018;
    const openDrop = .042, fullDrop = axleHeight-.022-hemHeight/2;
    const width = span-bracketAllowance;
    mesh(new THREE.BoxGeometry(span-.003,.053,.022),enamel,0,axleHeight+.010,.085);
    for (const end of [-1,1]) {
      mesh(new THREE.BoxGeometry(.009,.068,axleZ-.055),enamel,end*(width/2+.001),axleHeight+.005,(axleZ+.099)/2);
    }
    const rollerGeom = new THREE.CylinderGeometry(1,1,width,32);
    const rollerUV = rollerGeom.attributes.uv;
    for (let i=0; i<rollerUV.count; i++) rollerUV.setXY(i,rollerUV.getX(i)*3,rollerUV.getY(i)*width/swatchWidth);
    const roller = mesh(rollerGeom,fabric,0,axleHeight,axleZ);
    roller.rotation.z = Math.PI/2;
    const clothGeom = new THREE.PlaneGeometry(width,1,1,1);
    clothGeom.translate(0,-.5,0);
    const uv = clothGeom.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setX(i,uv.getX(i)*width/swatchWidth);
    const cloth = mesh(clothGeom,fabric,0,axleHeight,0);
    cloth.name = 'Blind fabric';
    const hem = mesh(new THREE.BoxGeometry(width,hemHeight,.014),hemFinish,0,0,0);
    hem.name = 'Blind hem';
    const loopX = controlEnd*(width/2-.014), loopZ = axleZ+.025, length = .59;
    const loop = new THREE.CurvePath();
    loop.add(new THREE.LineCurve3(new THREE.Vector3(-.008,0,0),new THREE.Vector3(-.008,-length,0)));
    loop.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.008,-length,0),new THREE.Vector3(0,-length-.019,0),new THREE.Vector3(.008,-length,0)));
    loop.add(new THREE.LineCurve3(new THREE.Vector3(.008,-length,0),new THREE.Vector3(.008,0,0)));
    mesh(new THREE.TubeGeometry(loop,72,.0017,6,false),cordFinish,loopX,axleHeight,loopZ);
    mesh(new THREE.CapsuleGeometry(.005,.032,3,8),enamel,loopX,axleHeight-length+.003,loopZ);
    // Enlarge only the cord's picking area. Exposed glass remains operable.
    const cordHit = mesh(new THREE.BoxGeometry(.045,length+.04,.018),enamel,loopX,axleHeight-length/2,loopZ);
    cordHit.visible = false;

    function pose(fraction) {
      const drop = openDrop+(fullDrop-openDrop)*fraction;
      const radius = Math.sqrt(core*core+(fullDrop-drop)*.00075/Math.PI);
      roller.scale.set(radius,1,radius);
      cloth.scale.y = drop;
      cloth.position.z = hem.position.z = axleZ-radius;
      // Anchor UVs at the weighted hem as new cloth unwinds at the top.
      for (let i=0; i<uv.count; i++) uv.setY(i,clothGeom.attributes.position.getY(i)===0 ? drop/swatchWidth : 0);
      uv.needsUpdate = true;
      hem.position.y = axleHeight-drop;
    }
    pose(0);
    panels.set(group,{room,span,pose,stage:0,value:0,start:0,since:0,duration:0});
  }

  function mount(headerName,room,reverse,shares) {
    const header = source.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(headerName));
    const geom = header.geometry;
    geom.computeBoundingBox();
    const box = geom.boundingBox, size = box.getSize(new THREE.Vector3());
    const center = header.localToWorld(box.getCenter(new THREE.Vector3()));
    const bank = new THREE.Group();
    bank.position.set(center.x,0,center.z);
    header.getWorldQuaternion(bank.quaternion);
    if (reverse) bank.rotateY(Math.PI);
    blinds.add(bank);
    let span = size.x;
    if (room==='Balcony') {
      const {closedLeft,closedRight} = root.getObjectByName('BalconySlider').userData;
      bank.position.x = (closedLeft+closedRight)/2;
      span = closedRight-closedLeft+.024;
    }
    const axleHeight = center.y+size.y/2+.050;
    const fabricSpan = span-shares.length*bracketAllowance;
    let edge = -span/2;
    shares.forEach((share,i)=>{
      const width = fabricSpan*share+bracketAllowance;
      addPanel(bank,room+' blind '+(i+1),edge+width/2,width,axleHeight,i===0?-1:1,room);
      edge+=width;
    });
  }
  mount('阳台门 · 上框','Balcony',false,[2/3,1/3]);
  mount('卧室推拉门 · 上门框','Bedroom',true,[.5,.5]);

  function select(object) {
    const panel = panels.get(object.parent);
    if (!panel) return false;
    panel.stage = (panel.stage+1)%4;
    panel.start = panel.value;
    panel.since = performance.now();
    panel.duration = 150+780*Math.abs(panel.stage/3-panel.start);
    return true;
  }
  function step(now) {
    let moving = false;
    for (const panel of panels.values()) {
      if (!panel.duration) continue;
      moving = true;
      const t = Math.min(1,Math.max(0,(now-panel.since)/panel.duration));
      panel.value = THREE.MathUtils.lerp(panel.start,panel.stage/3,t*t*(3-2*t));
      panel.pose(panel.value);
      if (t===1) panel.duration=0;
    }
    return moving;
  }
  function openness(room) {
    let area = 0, exposed = 0;
    for (const p of panels.values()) if (p.room===room) {
      area+=p.span; exposed+=p.span*(1-p.value);
    }
    return exposed/area;
  }
  return {select,step,openness};
}
