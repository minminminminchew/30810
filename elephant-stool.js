import {chairParts} from './swivel-base.js';

// +X follows the trunk. Turn it slightly towards the dining end of the rug.
export const elephantPose = {x:.32, z:-5.07, angle:-.48};
export const elephantOutline = [
  [-.295,-.070],[-.248,-.134],[-.105,-.153],[.092,-.196],[.153,-.199],[.181,-.105],
  [.240,-.063],[.353,-.031],[.353,.031],[.240,.063],[.181,.105],[.153,.199],
  [.092,.196],[-.105,.153],[-.248,.134],[-.295,.070]
];

export function createElephantStool(T, shell) {
  const stool = new T.Group();
  stool.name = '客厅 · 灰布小象凳';
  stool.position.set(elephantPose.x,.011,elephantPose.z);
  stool.rotation.y = elephantPose.angle;
  const {add,vec,finish} = chairParts(T);
  const tau = 2*Math.PI;
  const cloth = new T.MeshStandardMaterial({color:0xb1ada6,roughness:.95});
  const wood = new T.MeshStandardMaterial({color:0xc89f73,roughness:.66});
  const eye = new T.MeshStandardMaterial({color:0x201d1a,roughness:.24});
  // Share the lounge's already loaded swatches. The stool has a lighter grey dye,
  // less pronounced weave and its own UVs measured in upholstery-panel space.
  shell?.traverse(({material}) => {
    if (material?.name === 'Lounge | heathered umber fabric' && material.map && !cloth.map) {
      cloth.map = material.map;
      cloth.normalMap = material.normalMap;
      cloth.normalScale.set(.18,.18);
      cloth.color.setRGB(2.04,2.10,2.24);
    }
    if (material?.name === 'Lounge | pale timber feet' && material.map && !wood.map) {
      wood.map = material.map;
      wood.color.setRGB(1.18,1.18,1.15);
    }
  });
  const welt = new T.MeshStandardMaterial({color:0x96918b,roughness:.96});
  function piping(points,radius,closed=false) {
    const path = new T.CatmullRomCurve3(points,closed);
    add(new T.TubeGeometry(path,points.length*(closed?1:2),radius,5,closed),welt);
  }

  // Stitch successive closed profiles; share normals across each wraparound UV seam.
  function skin(rows, sides, sample, texCoord, reverse=false) {
    const positions=[], uv=[], faces=[];
    for (let i=0;i<=rows;i++) {
      for (let j=0;j<=sides;j++) {
        const u=j/sides, p=sample(i,u*tau);
        positions.push(p.x,p.y,p.z);
        uv.push(...texCoord(i,u,p));
        if (i===rows || j===sides) continue;
        const a=i*(sides+1)+j,b=a+sides+1;
        if (reverse) faces.push(a,b,a+1,a+1,b,b+1);
        else faces.push(a,a+1,b,a+1,b+1,b);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(faces);g.computeVertexNormals();
    const n=g.attributes.normal, a=vec(0,0,0), b=vec(0,0,0);
    for(let i=0;i<=rows;i++) {
      const j=i*(sides+1);
      a.fromBufferAttribute(n,j).add(b.fromBufferAttribute(n,j+sides)).normalize();
      n.setXYZ(j,a.x,a.y,a.z);n.setXYZ(j+sides,a.x,a.y,a.z);
    }
    return g;
  }

  // The seat has a broad, gently crowned top, a sewn welt and a rounded lower hem.
  const profile=[[.001,.109],[.68,.109],[.87,.112],[.95,.119],[.982,.132],
    [.998,.154],[1,.196],[1,.259],[.996,.300],[.982,.320],[.961,.329],
    [.941,.333],[.88,.337],[.72,.341],[.49,.344],[.25,.346],[.001,.347]];
  const signedPower=v=>Math.sign(v)*Math.pow(Math.abs(v),.83);
  function bodyPoint(i,a) {
    const [r,y]=profile[i];
    return vec(-.104+.193*r*signedPower(Math.cos(a)),y,.153*r*signedPower(Math.sin(a)));
  }
  add(skin(11,48,bodyPoint,(i,u,p)=>[u*14,p.y/.072],true),cloth);
  add(skin(profile.length-12,48,(i,a)=>bodyPoint(i+11,a),(i,u,p)=>[p.x/.072,p.z/.072],true),cloth);
  piping(Array.from({length:52},(_,j)=>bodyPoint(11,j*tau/52)),.0013,true);

  // The forehead, cheeks and upswept trunk are one continuous stuffed panel.
  const sections=[
    [-.035,.232,.041,.058],[.019,.237,.085,.103],[.066,.242,.094,.117],
    [.110,.237,.101,.121],[.151,.222,.088,.106],[.192,.202,.067,.083],
    [.233,.178,.047,.062],[.269,.162,.035,.046],[.298,.160,.030,.035],
    [.319,.170,.028,.031],[.332,.189,.025,.027],[.338,.208,.019,.020],
    [.340,.217,.012,.013],[.341,.221,.001,.001]];
  const center=new T.CatmullRomCurve3(sections.map(([x,y])=>vec(x,y,0)));
  const radii=new T.CatmullRomCurve3(sections.map(([x,y,h,w])=>vec(h,w,0)),false,'catmullrom',.34);
  function headPoint(t,a) {
    const p=center.getPoint(t), axis=center.getTangent(t), r=radii.getPoint(t);
    const height=r.x*Math.cos(a);
    return p.add(vec(-axis.y*height,axis.x*height,r.y*Math.sin(a)));
  }
  const headRows=41;
  add(skin(headRows,36,(i,a)=>headPoint(i/headRows,a),
    (i,u)=>[u*7.8,i/headRows*6.1]),cloth);
  for (const sign of [-1,1]) {
    const seam=Array.from({length:27},(_,j)=>{
      const u=j/26,t=.10+.58*u;
      const stitch=headPoint(t,sign*(.50+.48*u+1.1*u*u));
      return stitch.lerp(center.getPoint(t),.035*Math.pow(u,9));
    });
    piping(seam,.00068);
    const bead=headPoint(.323,sign*1.33);
    add(new T.SphereGeometry(1,18,12).scale(.0093,.0103,.0069)
      .rotateY(sign*.30).translate(bead.x+.001,bead.y,bead.z+sign*.0012),eye);
  }

  // Cut the ears as forward-facing fabric panels. The medial edge follows the
  // cheek; the outer lobe fans sideways and turns gently towards the trunk.
  // Coordinates in this pattern are lateral distance from the head centre and height.
  const earPattern=new T.CatmullRomCurve3([
    [.047,.321],[.068,.339],[.107,.362],[.139,.373],[.155,.374],
    [.171,.364],[.186,.344],[.198,.309],[.200,.273],[.192,.238],
    [.173,.205],[.153,.185],[.137,.179],[.122,.184],[.104,.201],
    [.103,.225],[.107,.250],[.098,.277],[.082,.302],[.061,.316]
  ].map(([lateral,y])=>vec(lateral,y,0)),true);
  for (const sign of [-1,1]) {
    function earPoint(i,a) {
      const phi=Math.PI*i/20, r=Math.sin(phi);
      const edge=earPattern.getPoint((a/tau)%1);
      const lateral=.141+r*(edge.x-.141), y=.274+r*(edge.y-.274);
      const across=(lateral-.103)/.097, height=(y-.274)/.10;
      // Broad shallow hollow towards the face, with a slight forward roll at
      // the free edge. Both faces meet around a softly rounded padded hem.
      const x=.083+(.025+.020*height)*across+.008*across*across
        +.023*height*height+.0078*Math.cos(phi);
      return vec(x,y,sign*(.103+.95*(lateral-.103)));
    }
    add(skin(20,48,earPoint,(i,u,p)=>[p.z/.072,p.y/.072],sign>0),cloth);
    // The attachment edge is buried in the head. Topstitch just inside the exposed hem.
    const stitch=Array.from({length:39},(_,j)=>earPoint(8.6,tau*(.035+.62*j/38)));
    piping(stitch,.00065);
  }

  for (const x of [-.224,.010]) for (const z of [-.089,.089]) {
    const footX=x+(x<0?-.020:.016), footZ=z+Math.sign(z)*.014;
    const rings=[[.00001,.000],[.024,.000],[.026,.0015],[.0265,.004],
      [.029,.136],[.028,.147],[.00001,.147]];
    add(skin(rings.length-1,24,(i,a)=>{
      const [r,y]=rings[i], f=y/.147;
      return vec(footX+(x-footX)*f+r*Math.cos(a),y,footZ+(z-footZ)*f+r*Math.sin(a));
    },(i,u,p)=>[p.y/.22+.3*(x+z),u*.74],true),wood);
  }
  finish(stool);
  return stool;
}
