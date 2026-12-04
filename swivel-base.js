import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

export function chairParts(T) {
  const pieces=new Map();
  function add(geometry,material) {
    const g=geometry.index?geometry.toNonIndexed():geometry;
    if(g!==geometry)geometry.dispose();
    if(!pieces.has(material))pieces.set(material,[]);
    pieces.get(material).push(g);
  }
  const vec=(x,y,z)=>new T.Vector3(x,y,z);
  function cylinder(bottom,top,r0,r1,material,segments=20) {
    const direction=top.clone().sub(bottom);
    const g=new T.CylinderGeometry(r1,r0,direction.length(),segments);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),direction.normalize()));
    const mid=top.clone().lerp(bottom,.5);add(g.translate(mid.x,mid.y,mid.z),material);
  }
  function cord(points,r,material) {
    const path=new T.CatmullRomCurve3(points);
    add(new T.TubeGeometry(path,Math.max(12,points.length*2),r,5,false),material);
  }
  function fiveStarBase({frame,hardware,rubber,backing}, covered=false) {
    // Wheel axes stay horizontal through every swivel angle.
    cylinder(vec(0,.076,0),vec(0,.25,0),.027,.027,frame);
    cylinder(vec(0,.235,0),vec(0,.403,0),.019,.017,hardware);
    cylinder(vec(0,.231,0),vec(0,.246,0),.030,.029,rubber);
    cylinder(vec(0,.07,0),vec(0,.135,0),.044,.035,frame);
    for(let i=0;i<5;i++) {
      const a=.22+2*Math.PI*i/5, radial=vec(Math.sin(a),0,Math.cos(a));
      const leg=new T.Shape();
      leg.moveTo(0,.091);leg.lineTo(.295,.057);leg.quadraticCurveTo(.311,.055,.315,.065);
      leg.lineTo(.315,.084);leg.quadraticCurveTo(.315,.091,.306,.093);
      leg.lineTo(.025,.133);leg.lineTo(0,.127);leg.closePath();
      const g=new T.ExtrudeGeometry(leg,{depth:.022,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:2});
      add(g.translate(0,0,-.011).scale(covered?1.03:1,1,1).rotateY(a-Math.PI/2),frame);
      const reach=covered?.312:.303;
      const pivot=radial.clone().multiplyScalar(reach);
      cylinder(vec(pivot.x,.041,pivot.z),vec(pivot.x,.073,pivot.z),.012,.011,hardware,14);
      const swivel=a+[.22,-.36,.13,.39,-.26][i];
      const rolling=vec(Math.sin(swivel),0,Math.cos(swivel));
      const axis=vec(Math.cos(swivel),0,-Math.sin(swivel));
      const axle=pivot.clone().addScaledVector(rolling,.013);axle.y=.026;
      cylinder(axle.clone().addScaledVector(axis,-.021),axle.clone().addScaledVector(axis,.021),.010,.010,hardware);
      if(covered) {
        const hood=new T.SphereGeometry(1,20,8,0,Math.PI*2,0,Math.PI/2);
        add(hood.scale(.024,.029,.030).rotateY(swivel).translate(axle.x,axle.y+.003,axle.z),frame);
      }
      for(const k of [-1,1]) {
        const wheel=axle.clone().addScaledVector(axis,k*.0145);
        cylinder(wheel.clone().addScaledVector(axis,-.0067),wheel.clone().addScaledVector(axis,.0067),.026,.026,rubber,24);
        cylinder(wheel.clone().addScaledVector(axis,k*.0065),wheel.clone().addScaledVector(axis,k*.0082),.020,.0185,backing);
      }
    }
  }
  function finish(chair) {
    for(const [material,parts] of pieces) {
      const mesh=new T.Mesh(mergeGeometries(parts),material);chair.add(mesh);
      for(const part of parts)part.dispose();
    }
  }
  return {add,vec,cylinder,cord,fiveStarBase,finish};
}
