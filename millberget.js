import {chairParts} from './swivel-base.js';

function roundedOutline(T,width,height,radius) {
  const shape=new T.Shape(), x=width/2, y=height/2, r=radius;
  shape.moveTo(x-r,-y);
  shape.quadraticCurveTo(x,-y,x,-y+r);
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y);
  shape.lineTo(-x+r,y);shape.quadraticCurveTo(-x,y,-x,y-r);
  shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y);
  shape.closePath();
  return shape;
}

export function createMillberget(T) {
  const chair=new T.Group();chair.name='MILLBERGET 米博格 · 米白与黑色';
  const finish=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const cover=finish(0xe8e4da,.67), backCover=cover.clone();
  // The welt and parallel rows of stitches are on the cover's UV chart.
  // They follow the padded surface and filter together when seen across the room.
  const backWidth=.486,backHeight=.679;
  const swatchWidth=512,swatchHeight=768;
  const texels=new Uint8Array(swatchWidth*swatchHeight*4);
  let noise=32;
  for(let y=0;y<swatchHeight;y++)for(let x=0;x<swatchWidth;x++) {
    const u=(x+.5)/swatchWidth-.5,v=(y+.5)/swatchHeight-.5;
    const yoke=.165+.026*u*u*4;
    const dy=(v-yoke)*backHeight, dx=u*backWidth;
    const d=Math.min(Math.abs(dy),dy<0?Math.abs(dx):1);
    const along=d===Math.abs(dy)?u*backWidth:v*backHeight;
    noise=(1664525*noise+1013904223)>>>0;
    const grain=(noise/4294967296-.5)*5;
    const stitch=Math.max(0,Math.cos(2*Math.PI*along/.004));
    const groove=Math.exp(-((d/.0011)**2));
    const flank=Math.exp(-(((d-.0026)/.00070)**2));
    const ink=247+grain-41*groove-(7+16*stitch)*flank;
    const i=4*(y*swatchWidth+x);
    texels[i]=texels[i+1]=texels[i+2]=ink;texels[i+3]=255;
  }
  const grainMap=new T.DataTexture(texels,swatchWidth,swatchHeight);
  grainMap.colorSpace=T.SRGBColorSpace;grainMap.generateMipmaps=true;
  grainMap.minFilter=T.LinearMipmapLinearFilter;grainMap.magFilter=T.LinearFilter;
  grainMap.anisotropy=4;grainMap.needsUpdate=true;backCover.map=grainMap;
  const backing=finish(0x282728,.77), frame=finish(0x272729,.43,.28);
  const rubber=finish(0x303031,.86), hardware=finish(0x404044,.44,.44);
  const parts=chairParts(T);
  const {vec,add,cylinder,cord}=parts;
  parts.fiveStarBase({frame,hardware,rubber,backing});

  // The sloping control plate, tilt knob and lever are visible from desk height.
  add(new T.BoxGeometry(.172,.035,.181).rotateX(-.04).translate(0,.403,-.021),frame);
  cylinder(vec(0,.352,.062),vec(0,.399,.054),.023,.026,rubber);
  cord([vec(.035,.399,-.032),vec(.113,.385,-.034),vec(.182,.379,-.012)],.005,hardware);
  add(new T.SphereGeometry(1,16,10).scale(.036,.010,.014).translate(.190,.379,-.010),backing);

  // A continuous shell with shared normals across the upholstered face, rolled
  // edge and black reverse. Rings follow the stitched, radiused cushion outline.
  function cushion(width,height,radius,point,faceFinish,edgeDepth) {
    const boundary=roundedOutline(T,width,height,radius).getSpacedPoints(100).slice(0,-1);
    const rings=[];
    for(let i=1;i<=18;i++)rings.push([.925*i/18,1]);
    rings.push([.965,.91],[.989,.72],[1,.5],[.993,.27],[.977,.12],[.951,.037],[.919,0]);
    for(let i=9;i>=1;i--)rings.push([.919*i/10,0]);
    const positions=[],uv=[],indices=[],materials=[];
    function vertex(x,y,layer) {
      const p=point(x,y,layer);positions.push(p.x,p.y,p.z);uv.push(x/width+.5,y/height+.5);
    }
    vertex(0,0,1);
    for(const [scale,layer] of rings)for(const edge of boundary) {
      const seam=edgeDepth(2*edge.y/height);
      const depth=layer<=.5?2*layer*seam:seam+2*(layer-.5)*(1-seam);
      vertex(edge.x*scale,edge.y*scale,depth);
    }
    const last=positions.length/3;vertex(0,0,0);
    const n=boundary.length;
    function triangle(a,b,c,m){indices.push(a,b,c);materials.push(m);}
    for(let j=0;j<n;j++) {
      const next=(j+1)%n;
      triangle(0,1+j,1+next,faceFinish);
      for(let i=1;i<rings.length;i++) {
        const row=1+i*n,prev=row-n,layer=(rings[i][1]+rings[i-1][1])*.5;
        const material=layer>.5?faceFinish:backing;
        triangle(prev+j,row+j,row+next,material);triangle(prev+j,row+next,prev+next,material);
      }
      triangle(last,last-n+next,last-n+j,backing);
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    mesh.setIndex(indices);mesh.computeVertexNormals();
    for(const material of [faceFinish,backing]) {
      const selected=[];
      for(let i=0;i<materials.length;i++)if(materials[i]===material)selected.push(...indices.slice(i*3,i*3+3));
      const part=mesh.clone();part.setIndex(selected);add(part,material);
    }
    mesh.dispose();
  }

  const seatWidth=.50,seatDepth=.46;
  function seatPoint(x,v,layer) {
    const u=x/(seatWidth/2),t=v/(seatDepth/2);
    const y=.415+.073*layer+.008*u*u-.012*t
      -.009*(1-u*u)*Math.exp(-((t-.18)**2)/.27)*layer;
    return vec(x*(1-.034*t),y,-v+.016);
  }
  cushion(seatWidth,seatDepth,.057,seatPoint,cover,t=>.59-.43*T.MathUtils.smoothstep(-t,.35,.97));

  function backPoint(x,v,layer) {
    const u=x/(backWidth/2),t=v/(backHeight/2);
    const bow=.019*(1-u*u)*Math.exp(-((t+.43)**2)/.28)+.016*u*u;
    const panelSeam=.0018*Math.exp(-((t-.33)**2)/.0009)
      +.0012*Math.exp(-(u*u)/.0005)*Math.min(1,Math.max(0,(.34-t)*18));
    return vec(x*(.955+.05*t+.018*(1-t*t)),.802+v,
      -.192-.070*(t+1)/2+.055*(layer-.5)+bow*layer-panelSeam*layer);
  }
  cushion(backWidth,backHeight,.047,backPoint,backCover,t=>.60-.32*T.MathUtils.smoothstep(t,.35,.97));

  for(const k of [-1,1]) {
    // Moulded side frame in a single piece with a through opening. The top
    // rail carries the cream pad and the bottom rail bolts into the seat pan.
    const outline=roundedOutline(T,.333,.240,.028);
    const inner=roundedOutline(T,.258,.171,.019);
    outline.holes.push(new T.Path(inner.getPoints(12).reverse()));
    const body=new T.ExtrudeGeometry(outline,{depth:.025,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:3,curveSegments:8});
    add(body.translate(0,0,-.0125).rotateY(Math.PI/2).translate(k*.260,.558,-.017),frame);
    const pad=roundedOutline(T,.328,.047,.020);
    const cap=new T.ExtrudeGeometry(pad,{depth:.007,bevelEnabled:true,bevelThickness:.006,bevelSize:.005,bevelSegments:3,curveSegments:8});
    add(cap.translate(0,0,-.0035).rotateX(-Math.PI/2).rotateY(Math.PI/2).translate(k*.260,.682,-.017),cover);
    for(const z of [-.129,.088]) {
      cylinder(vec(k*.271,.458,z),vec(k*.277,.458,z),.008,.007,backing,14);
    }
  }
  parts.finish(chair);
  return chair;
}
