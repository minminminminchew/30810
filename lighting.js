import { RectAreaLightUniformsLib } from './vendor/RectAreaLightUniformsLib.js';
import { installSoftSpots, shadowLamp } from './furniture-light.js';
import * as THREE from './vendor/three.module.min.js';

// Four visibility coefficients per probe: first-order directional terms and the mean.
// Both layouts use the same sample positions and share shader samplers.
async function lightVolume(file, dimensions, channels) {
  const response = await fetch(new URL('./assets/' + file, import.meta.url));
  if (!response.ok) throw new Error('Could not load ' + file);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const [width,height,depth] = dimensions;
  if (bytes.length !== width*height*depth*channels) throw new Error('Invalid lighting grid: ' + file);
  const texture = new THREE.Data3DTexture(bytes,width,height,depth);
  texture.format = channels === 1 ? THREE.RedFormat : THREE.RGBAFormat;
  texture.unpackAlignment = 1;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
export async function loadRoomLighting() {
  const volumes = await Promise.all(['','empty-'].map(prefix => Promise.all([
    lightVolume(prefix+'room-irradiance.bin',[50,28,179],4),
    lightVolume(prefix+'daylight-access.bin',[26,15,91],1)
  ])));
  const roomProbes = {value:volumes[0][0]};
  const daylightAccess = {value:volumes[0][1]};
  const furniturePresent = {value:1};
  const floor = await new THREE.TextureLoader().loadAsync(new URL('./assets/furniture-floor.png', import.meta.url).href);
  floor.flipY = false;
  const receivers = await new THREE.TextureLoader().loadAsync(new URL('./assets/interior-receivers.png',import.meta.url).href);
  receivers.flipY = false;
  receivers.generateMipmaps = false;
  receivers.minFilter = receivers.magFilter = THREE.LinearFilter;
  const propShadows = await new THREE.TextureLoader().loadAsync(new URL('./assets/furnishing-shadows.png',import.meta.url).href);
  propShadows.flipY = false;
  propShadows.anisotropy = 4;
  const closeShadows = await new THREE.TextureLoader().loadAsync(new URL('./assets/lounge-panel-visibility.png',import.meta.url).href);
  closeShadows.flipY = false;
  closeShadows.anisotropy = 4;
  const kitchenOpening = {value:0};
  const wallVisibility = await new THREE.TextureLoader().loadAsync(new URL('./assets/balcony-wall-visibility.png', import.meta.url).href);
  wallVisibility.flipY = false;
  wallVisibility.anisotropy = 4;
  const walkWeight = {value:0};
  const windowWeight = {value:1};
  const strength = {value:1};
  const installed = new Set();
  function apply(root) {
    root.traverse(object => {
      for (const material of [].concat(object.material || [])) {
        if (!material.isMeshStandardMaterial || installed.has(material)) continue;
        installed.add(material);
        const laundry=!!material.userData.laundrySurface,portGlass=!!material.userData.portGlass;
        const deskDaylight = !!material.userData.deskDaylight;
        const paintedDoor = material.name === 'Architectural doors | Satin white';
        if (paintedDoor) material.roughness = .55;
        const furniture = !!material.userData.furnitureVisibility;
        const plaster = material.name === 'Plaster • chalk';
        const flooring = /^(Warm grey short-pile carpet|Kitchen porcelain [012]|Warm gloss grout)$/.test(material.name);
        const terrace = /^(Terrace[0-3]|Tile • joints)$/.test(material.name);
        const propReceiver = plaster ? 2 : (flooring || terrace || /^Bath[0-9]$/.test(material.name) ? 1 : 0);
        const closeReceiver = material.name === 'Kitchen | sofa-facing end panel' ? 1 : material.name === 'Coffee table | lower shelf' ? 2 : 0;
        const receiver = flooring ? 3 : ({
          'Taupe lacquer':0, 'Appliance pearl':0,
          'Coastal blue backpainted glass':1, 'Shell limestone quartz':2
        })[material.name];
        material.customProgramCacheKey = () => ['room-lighting', paintedDoor, furniture, flooring, plaster, receiver, propReceiver, closeReceiver, deskDaylight, laundry, portGlass].join('-');
        material.onBeforeCompile = shader => {
          installSoftSpots(shader, plaster ? wallVisibility : null);
          if(laundry)shader.defines.LAUNDRY_SURFACE=1;
          if(portGlass){
            shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
              float incidence=abs(dot(normal,normalize(vViewPosition)));
              float edge=pow(1.-clamp(incidence,0.,1.),3.);
              diffuseColor.a=clamp(opacity+.44*edge,0.,.94);
              outgoingLight+=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*(1./diffuseColor.a-1.);
              #include <opaque_fragment>`);
          }
          if (deskDaylight) {
            shader.defines.DESK_DAYLIGHT=1;
            shader.vertexShader='attribute float _deskday; varying float deskDay;\n'+shader.vertexShader
              .replace('#include <begin_vertex>','#include <begin_vertex>\ndeskDay = _deskday;');
            shader.fragmentShader='varying float deskDay;\n'+shader.fragmentShader;
          }
          if (closeReceiver) {
            shader.defines.CLOSE_RECEIVER = closeReceiver;
            shader.uniforms.loungePanelVisibility = {value:closeShadows};
          }
          if (receiver !== undefined) {
            shader.defines.INTERIOR_RECEIVER = receiver;
            shader.uniforms.interiorVisibility = {value:receivers};
            shader.uniforms.kitchenOpening = kitchenOpening;
            shader.fragmentShader = 'uniform sampler2D interiorVisibility; uniform float kitchenOpening;\n' + shader.fragmentShader;
          }
          shader.uniforms.walkWeight = walkWeight;
          shader.uniforms.windowWeight = windowWeight;
          if (furniture) {
            shader.vertexShader = 'attribute float _furniturevis; varying float furnitureVis;\n' + shader.vertexShader.replace('#include <begin_vertex>',
              '#include <begin_vertex>\nfurnitureVis = _furniturevis;');
            shader.fragmentShader = '#define FURNITURE_CONTACT\nvarying float furnitureVis;\n' + shader.fragmentShader;
          }
          if (propReceiver) {
            shader.defines.PROP_RECEIVER = propReceiver;
            shader.uniforms.furnishingShadows = {value:propShadows};
            shader.fragmentShader = 'uniform sampler2D furnishingShadows;\n' + shader.fragmentShader;
          }
          if (flooring) {
            shader.uniforms.floorVisibility = {value:floor};
            shader.fragmentShader = '#define FLOOR_CONTACT\nuniform sampler2D floorVisibility;\n' + shader.fragmentShader;
          }
          if (paintedDoor) shader.defines.PAINTED_DOOR = 1;
          shader.uniforms.daylightAccess = daylightAccess;
          shader.uniforms.furniturePresent = furniturePresent;
          shader.uniforms.roomProbes = roomProbes;
          shader.uniforms.probeStrength = strength;
          shader.vertexShader = 'varying vec3 probeWorldPosition;\n' + shader.vertexShader.replace(
            '#include <project_vertex>', '#include <project_vertex>\nprobeWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          shader.fragmentShader = 'uniform float furniturePresent; uniform float windowWeight; uniform float walkWeight;\nuniform highp sampler3D daylightAccess; uniform highp sampler3D roomProbes;\nuniform float probeStrength;\nvarying vec3 probeWorldPosition;\n' + shader.fragmentShader.replace(
            '#include <aomap_fragment>', `#include <aomap_fragment>
            {
            vec3 probeNormal = inverseTransformDirection(normal, viewMatrix);
            const vec3 gridSize = vec3(50.,28.,179.);
            // Sample in the plane of the surface so narrow joints do not read through the wall.
            vec3 stepSize = 1.0 / (0.11 * gridSize);
            vec3 probeCoord = (probeWorldPosition - vec3(-2.70,-0.15,-9.0)
              + probeNormal * 0.16) * stepSize + 0.5 / gridSize;
            vec3 reference = abs(probeNormal.y) < 0.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.);
            vec3 tangent = normalize(cross(reference, probeNormal));
            vec3 across = cross(probeNormal, tangent);
            vec3 u = 0.16 * tangent * stepSize;
            vec3 v = 0.16 * across * stepSize;
            vec4 probe = 0.32 * texture(roomProbes, probeCoord)
              + 0.17 * (texture(roomProbes, probeCoord + u) + texture(roomProbes, probeCoord - u)
                      + texture(roomProbes, probeCoord + v) + texture(roomProbes, probeCoord - v));
            float visibility = clamp(probe.a + dot(probe.rgb - 0.5, probeNormal), 0.0, 1.0);
            #ifdef PAINTED_DOOR
            // Thin extrusions sit between indoor and outdoor probes. Keep their broad finish even.
            visibility = mix(0.62, visibility, 0.20);
            #endif
            float indirect = mix(1.0, 0.35 + 0.65 * visibility, probeStrength);
            // Incident sky varies with the solid angle of the two real openings
            // and with intervening walls. The smooth volume describes bounced light.
            vec3 accessCoord = ((probeWorldPosition+probeNormal*.10-vec3(-2.70,-.15,-9.0))/.22+.5)/vec3(26,15,91);
            float windowAccess = texture(daylightAccess, accessCoord).r;
            indirect *= mix(1., .60+.47*windowAccess*windowWeight, walkWeight);
            // Diffuse bounce from the enclosed wet room and bedroom downlights.
            // The entrance glazing is diagonal: fade the bedroom contribution
            // before the threshold, and taper each room at the hall partition.
            vec2 plan = probeWorldPosition.xz;
            float bath = smoothstep(.87,1.08,plan.y) * (1.-smoothstep(2.75,3.00,plan.y));
            float laundry = smoothstep(-.11,.00,plan.x) * smoothstep(2.72,2.90,plan.y)
              * (1.-smoothstep(3.71,3.82,plan.y));
            float bedroom = smoothstep(3.76,4.02,plan.y)
              * (1.-smoothstep(7.23,7.42,plan.y+.747*plan.x));
            float insidePartition = 1.-smoothstep(1.11,1.28,plan.x);
            indirect *= 1.+walkWeight*insidePartition*(.53*bath+.45*laundry+.21*bedroom);
            float localVisibility = 1.0;
            #ifdef LAUNDRY_SURFACE
            // The wall-hung unit shades the washer underneath. Project the
            // downlight disk past the lower and upper faces of its casing.
            if(probeWorldPosition.y < .90){
              vec3 p=probeWorldPosition,light=vec3(.56659,2.60,3.29377);
              vec2 mid=vec2(.7495,3.4433),extent=vec2(.291,.253);
              float blocked=0.;
              for(int k=0;k<3;k++){
                float t=(1.063+.364*float(k)-p.y)/(light.y-p.y);
                vec2 q=abs(mix(p.xz,light.xz,t)-mid)-extent;
                float sd=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.);
                float penumbra=.009+.078*t;
                blocked=max(blocked,1.-smoothstep(-penumbra,penumbra,sd));
              }
              reflectedLight.directDiffuse*=1.-.66*blocked;
              reflectedLight.directSpecular*=1.-.55*blocked;
              localVisibility*=1.-.14*blocked;
            }
            #endif
            #ifdef FURNITURE_CONTACT
            localVisibility = mix(1.0, furnitureVis, .91 * walkWeight * furniturePresent);
            #endif
            #ifdef FLOOR_CONTACT
            vec2 floorUV = (probeWorldPosition.xz - vec2(-2.5,-5.8))/vec2(5.,6.);
            if (furniturePresent > .5 && all(greaterThanEqual(floorUV, vec2(0.))) && all(lessThanEqual(floorUV, vec2(1.))) && probeNormal.y > .75) {
              // Ambient illumination arrives predominantly from the balcony and ceiling.
              vec3 blocked = texture2D(floorVisibility,floorUV).rgb;
              localVisibility -= walkWeight * dot(blocked,vec3(.44,.35*windowWeight,.20));
              // The extended emitting surfaces have no hardware shadow map.
              // Weight their diffuse fill by the baked window and ceiling visibility.
              reflectedLight.directDiffuse *= 1. - walkWeight * dot(blocked,vec3(.15,.49*windowWeight,.27));
            }
            #endif
            #ifdef PROP_RECEIVER
            // Static objects share a single filtered lookup for contact, glazing and ceiling light.
            // The balcony already receives directional sunlight shadows, so only attenuate sky fill there.
            vec2 propUV;
            bool propSurface;
            bool terraceZone = plan.y < -5.68;
            bool inLaundry = plan.x>=-.020 && plan.x<=1.094 && plan.y>=2.78 && plan.y<=3.725;
            bool bedZone = !inLaundry && plan.y>=3.65 && plan.y<8.60 && plan.x<1.30;
            #if PROP_RECEIVER == 1
            propSurface = abs(probeWorldPosition.y-(terraceZone ? -.029 : .009))<.019 && probeNormal.y>.65;
            propUV = bedZone ? vec2((plan.x+2.5)/3.8,(1664.+608.*clamp((plan.y-3.65)/4.95,.5/608.,1.-.5/608.))/3072.)
              : vec2((plan.x+2.5)/5.,clamp((plan.y+9.)/9.2,.5/1088.,1.-.5/1088.)*1088./3072.);
            #else
            propSurface = abs(abs(plan.x)-2.345)<.004 && abs(probeNormal.x)>.8;
            float vWall=288.*clamp(probeWorldPosition.y/2.65,.5/288.,1.-.5/288.);
            propUV = bedZone ? vec2((plan.y-3.65)/4.95,(2272.+vWall)/3072.)
              : vec2((plan.y+9.)/9.2,((plan.x>0. ? 1088. : 1376.)+vWall)/3072.);
            #endif
            if (furniturePresent > .5 && propSurface && (bedZone || (plan.y>=-9. && plan.y<.2)) && abs(plan.x)<2.5) {
              vec3 occlusion = texture2D(furnishingShadows,propUV).rgb;
              localVisibility *= 1.-dot(occlusion, terraceZone ? vec3(.91,0.,0.) : vec3(.48,.34*windowWeight,.17));
              reflectedLight.directDiffuse *= 1.-dot(occlusion, terraceZone ? vec3(.12,0.,0.) : vec3(.18,.48*windowWeight,.31));
            }
            // Sample the laundry charts only on the actual alcove faces.
            vec3 lp=probeWorldPosition;
            if(inLaundry && lp.y>=-.002 && lp.y<2.65){
              float chart=-1.;
              vec2 uv=vec2(0.);
              #if PROP_RECEIVER == 1
              if(lp.y<.007 && probeNormal.y>.8){chart=0.;uv=vec2((lp.x+.01799)/1.10949,(lp.z-2.78)/.94226);}
              #else
              if(abs(lp.z-3.72226)<.003 && probeNormal.z<-.8){chart=1.;uv=vec2((lp.x+.01799)/1.10949,lp.y/2.65);}
              else if((abs(lp.x-1.09150)<.003 && probeNormal.x<-.8)||(abs(lp.x+.01799)<.003 && probeNormal.x>.8)){
                chart=lp.x>.5?2.:3.;uv=vec2((lp.z-2.78)/.94226,lp.y/2.65);}
              #endif
              if(chart>=0.){
                uv=clamp(uv,vec2(.5/160.,.5/512.),1.-vec2(.5/160.,.5/512.));
                vec3 occ=texture2D(furnishingShadows,vec2((chart+uv.x)*.25,(2560.+512.*uv.y)/3072.)).rgb;
                localVisibility*=1.-dot(occ,vec3(.62,0.,.21));
                reflectedLight.directDiffuse*=1.-dot(occ,vec3(.10,.67,.12));
              }
            }
            #endif
            #if defined(CLOSE_RECEIVER) && defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
            if (usePanelVisibility) {
              // Window and ceiling fill are also partly occluded near the arm and rails.
              localVisibility *= mix(1.,dot(panelVisibility.rb,vec2(.65*windowWeight,.35))+.65*(1.-windowWeight),walkWeight*.24);
            }
            #endif
            #ifdef USE_SHEEN
            sheenSpecularIndirect *= localVisibility;
            #endif
            reflectedLight.indirectDiffuse *= indirect * localVisibility;
            reflectedLight.indirectSpecular *= mix(1.,localVisibility,.75);
            reflectedLight.indirectSpecular *= mix(1.0, indirect, roughnessFactor * 0.35);
            }`);
        };
        material.needsUpdate = true;
      }
    });
  }
  function setFurnished(show) {
    const [probes,daylight] = volumes[show ? 0 : 1];
    roomProbes.value = probes;
    daylightAccess.value = daylight;
    furniturePresent.value = Number(show);
  }
  return {apply, kitchenOpening, setFurnished, setWalk(walk, apertureWeight) { windowWeight.value = apertureWeight; strength.value = walk ? 1 : .70; walkWeight.value = walk ? 1 : 0; }, dispose() { for (const volume of volumes.flat()) volume.dispose(); floor.dispose(); propShadows.dispose(); closeShadows.dispose(); receivers.dispose(); wallVisibility.dispose(); }};
}

export function createStripLights() {
  const group = new THREE.Group();
  RectAreaLightUniformsLib.init();
  const nicheStrip = new THREE.RectAreaLight(0xffe5c6, 18, 2.184, .022);
  nicheStrip.position.set(-.210, 1.276, .999);
  nicheStrip.lookAt(-.210, 1.036, .89);
  const kitchenStrip = new THREE.RectAreaLight(0xffe8d1, 24, 2.405, .024);
  kitchenStrip.position.set(-2.277, 1.607, -1.4725);
  kitchenStrip.rotation.set(-Math.atan2(1,.15), Math.PI/2, 0, 'YXZ');
  const readingLamp = shadowLamp(0xffb66e, 3.65, 3.8, 1.05, .105, 512);
  readingLamp.name = 'Reading lamp';
  readingLamp.castShadow = false;
  readingLamp.penumbra = .85;
  readingLamp.position.set(-2.067, 1.481, -5.208);
  readingLamp.target.position.set(-1.927, .71, -4.935);
  const shelfUplight = new THREE.RectAreaLight(0xffc17c, 10.5, .30, .30);
  shelfUplight.position.set(2.0648, 0.3482, -2.8978);
  shelfUplight.lookAt(1.5822, 1.0502, -2.3739);
  readingLamp.userData.freestanding = shelfUplight.userData.freestanding = true;
  group.add(nicheStrip,kitchenStrip,readingLamp,readingLamp.target,shelfUplight);
  return group;
}
