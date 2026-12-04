import * as THREE from './vendor/three.module.min.js';
import { Reflector } from './vendor/Reflector.js';

// The reflected image is a view of the room from behind the glazing plane.
// Apply the dark substrate and optical coating in linear space before tone mapping.
function televisionShader() {
  const shader = Reflector.ReflectorShader;
  return {
    uniforms: shader.uniforms,
    vertexShader: shader.vertexShader.replace('uniform mat4 textureMatrix;', 'uniform mat4 textureMatrix; varying vec3 eyeVector; varying vec3 faceNormal;')
      .replace('vUv =', 'eyeVector = cameraPosition - (modelMatrix * vec4(position,1.)).xyz; faceNormal = mat3(modelMatrix) * normal; vUv ='),
    fragmentShader: `
      uniform sampler2D tDiffuse;
      varying vec4 vUv;
      varying vec3 eyeVector;
      varying vec3 faceNormal;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 uv = vUv.xy/vUv.w;
        vec3 room = texture2D(tDiffuse,uv).rgb;
        float grazing = pow(1.-abs(dot(normalize(eyeVector), normalize(faceNormal))),3.);

          vec2 offset = vec2(.0045,.006);
          room = .32*room + .17*(texture2D(tDiffuse,uv+offset).rgb + texture2D(tDiffuse,uv-offset).rgb
            + texture2D(tDiffuse,uv+vec2(offset.x,-offset.y)).rgb + texture2D(tDiffuse,uv+vec2(-offset.x,offset.y)).rgb);
          gl_FragColor=vec4(vec3(.003,.005,.0065) + room * (.034 + .13*grazing),1.);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  };
}

export function addApplianceGlass(source, root, mirrors, furniture) {
  const faces = [];
  for (const group of [source, root]) group.traverse(mesh => {
    if (mesh.material?.name === 'TV | smoked off-screen glass' || /烤箱观察窗|微波炉透视窗/.test(mesh.name)) faces.push(mesh);
  });
  const appliancePane = new THREE.MeshStandardMaterial({
    name:'Appliance smoked glass',color:0x131a1c,metalness:.07,roughness:.26,envMapIntensity:.48
  });
  for (const face of faces) {
    if (!face.material.name.startsWith('TV')) {
      face.material = appliancePane;
      continue;
    }
    const box = new THREE.Box3().setFromObject(face);
    const size = box.getSize(new THREE.Vector3());
    const pane = new Reflector(new THREE.PlaneGeometry(size.z-.003,size.y-.003),{
      shader:televisionShader(),textureWidth:512,textureHeight:384,multisample:0,clipBias:.0005
    });
    box.getCenter(pane.position);
    pane.position.x = box.min.x-.00035;
    pane.rotation.y = -Math.PI/2;
    furniture.add(pane);
    if (face.userData.operatesDoor) {
      face.attach(pane);
      pane.userData.operatesDoor=face.userData.operatesDoor;
    }
    mirrors.push(pane);
  }
}
