import * as THREE from './vendor/three.module.min.js';
import {shelfShadowRegion} from './coffee-tables.js';

// Three r170's built-in area lights have no shadow map. Use a perspective shadow
// from each emitting surface, filtered continuously in receiver space.
export function shadowLamp(color, intensity, reach, angle, radius, resolution) {
  const lamp = new THREE.SpotLight(color, intensity, reach, angle, .72, 2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(resolution, resolution);
  lamp.shadow.camera.near = .08;
  lamp.shadow.camera.far = reach;
  lamp.shadow.normalBias = .0035;
  lamp.shadow.bias = -.000045;
  // Store the projected emitter radius in UV units at one metre from the light.
  lamp.shadow.radius = radius / (2 * Math.tan(angle));
  return lamp;
}

const softSpot = `
#if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
#ifdef BALCONY_WALL_VISIBILITY
uniform sampler2D balconyWallVisibility;
#endif
#ifdef CLOSE_RECEIVER
uniform sampler2D loungePanelVisibility;
vec4 panelVisibility;
bool usePanelVisibility;
void sampleLoungePanel() {
  vec3 p=probeWorldPosition;
  #if CLOSE_RECEIVER == 1
    vec2 uv=(p.xy-vec2(-2.35,.09))/vec2(.75,.80);
    usePanelVisibility=abs(p.z+2.6894)<.0015;
    const float tile=0.;
  #else
    const vec4 shelf=vec4(${shelfShadowRegion.map(n=>n.toFixed(6)).join(',')});
    vec2 uv=(p.xz-shelf.xy)/shelf.zw;
    usePanelVisibility=abs(p.y-.1115)<.0003;
    const float tile=1.;
  #endif
  usePanelVisibility=furniturePresent>.5 && usePanelVisibility && all(greaterThanEqual(uv,vec2(0.))) && all(lessThanEqual(uv,vec2(1.)));
  if(usePanelVisibility) {
    vec2 inset=vec2(.5/256.,.5/320.);
    uv=clamp(uv,inset,1.-inset);
    panelVisibility=texture2D(loungePanelVisibility,vec2(uv.x,(tile+uv.y)*.5));
    panelVisibility.a=clamp((panelVisibility.a*255.-128.)/127.,0.,1.);
  }
}
#endif
// Packed perspective depths cannot be interpolated before comparison.
// Interpolate four receiver-plane comparisons to keep moving edges subpixel-stable.
float filteredVisibility(sampler2D depths, vec2 mapSize, vec3 p, vec2 slope,
                         vec2 offset, float depthBias) {
  vec2 grid = (p.xy + offset) * mapSize - .5;
  vec2 uv = (floor(grid) + .5) / mapSize;
  vec2 t = fract(grid), stepUV = 1. / mapSize;
  float reference = p.z + dot(slope,uv-p.xy) + depthBias;
  vec2 delta = slope*stepUV;
  vec4 d = vec4(
    unpackRGBAToDepth(texture2D(depths,uv)),
    unpackRGBAToDepth(texture2D(depths,uv+vec2(stepUV.x,0.))),
    unpackRGBAToDepth(texture2D(depths,uv+vec2(0.,stepUV.y))),
    unpackRGBAToDepth(texture2D(depths,uv+stepUV)));
  vec4 v = step(reference+vec4(0.,delta.x,delta.y,delta.x+delta.y),d);
  return mix(mix(v.x,v.y,t.x),mix(v.z,v.w,t.x),t.y);
}
float indoorSpotVisibility(sampler2D depths, vec2 mapSize, float intensity, float bias,
                           float emitter, vec4 coord, vec3 lightPosition) {
  vec3 p = coord.xyz / coord.w;
  vec3 dx = dFdx(p), dy = dFdy(p);
  if (coord.w <= 0.0 || p.z >= 1.0 || any(lessThan(p.xy,vec2(0.))) || any(greaterThan(p.xy,vec2(1.)))) return 1.;
  #ifdef CLOSE_RECEIVER
  if(usePanelVisibility) {
    if(distance(lightPosition,(viewMatrix*vec4(.62,2.13,-5.55,1.)).xyz)<.015) return mix(1.,panelVisibility.r,intensity);
    if(distance(lightPosition,(viewMatrix*vec4(.015,2.568,-1.51,1.)).xyz)<.015) return mix(1.,panelVisibility.g,intensity);
    if(distance(lightPosition,(viewMatrix*vec4(.07,2.568,-4.33,1.)).xyz)<.015) return mix(1.,panelVisibility.b,intensity);
    if(distance(lightPosition,(viewMatrix*vec4(-2.067,1.481,-5.208,1.)).xyz)<.015) return mix(1.,panelVisibility.a,intensity);
  }
  #endif
  #ifdef DESK_DAYLIGHT
  if(deskDay>=0. && distance(lightPosition,(viewMatrix*vec4(-.12,1.72,7.23,1.)).xyz)<.015)
    return mix(1.,deskDay,intensity);
  #endif
  #ifdef PROP_RECEIVER
  // Large grazing projections from the bedroom glazing are integrated in
  // receiver space. Reuse that wall/floor visibility for the actual spot.
  vec3 bp=probeWorldPosition;
  if(furniturePresent>.5 && !(bp.x>=-.020 && bp.x<=1.094 && bp.z<=3.725) && bp.z>=3.65 && bp.z<8.6 && bp.x> -2.5 && bp.x<1.30 && bp.z+.747*bp.x<7.34 &&
     distance(lightPosition,(viewMatrix*vec4(-.12,1.72,7.23,1.)).xyz)<.015) {
    #if PROP_RECEIVER == 1
    bool recv=abs(bp.y-.009)<.019;
    vec2 bUV=vec2((bp.x+2.5)/3.8,(1664.+608.*clamp((bp.z-3.65)/4.95,.5/608.,1.-.5/608.))/3072.);
    #else
    bool recv=abs(bp.x+2.345)<.004;
    vec2 bUV=vec2((bp.z-3.65)/4.95,(2272.+288.*clamp(bp.y/2.65,.5/288.,1.-.5/288.))/3072.);
    #endif
    if(recv) return mix(1.,1.-texture2D(furnishingShadows,bUV).g,intensity);
  }
  #endif
  #ifdef INTERIOR_RECEIVER
  vec2 uv;
  bool onSurface;
  #if INTERIOR_RECEIVER == 0
    uv=vec2((probeWorldPosition.x+2.35)/3.63,probeWorldPosition.y/2.65);
    onSurface=min(abs(probeWorldPosition.z+.249),abs(probeWorldPosition.z+.265))<.005;
  #elif INTERIOR_RECEIVER == 1
    uv=vec2((probeWorldPosition.z+2.685)/2.426,(probeWorldPosition.y-.904)/.719);
    onSurface=abs(probeWorldPosition.x+2.3263)<.005;
  #elif INTERIOR_RECEIVER == 2
    uv=vec2((probeWorldPosition.x+2.335)/.72,(probeWorldPosition.z+2.70)/2.455);
    onSurface=abs(probeWorldPosition.y-.903)<.004;
  #else
    uv=(probeWorldPosition.xz+vec2(2.43,5.67))/vec2(4.86,5.50);
    onSurface=abs(probeWorldPosition.y)<.013;
  #endif
  if(furniturePresent>.5 && onSurface && all(greaterThanEqual(uv,vec2(0.))) && all(lessThanEqual(uv,vec2(1.))) &&
     !(kitchenOpening>.001 && probeWorldPosition.z> -1.25)) {
    vec2 tile=clamp(uv,vec2(.5/448.,.5/256.),vec2(1.-.5/448.,1.-.5/256.));
    vec3 vis=texture2D(interiorVisibility,vec2(tile.x,(float(INTERIOR_RECEIVER)+tile.y)*.25)).rgb;
    if(distance(lightPosition,(viewMatrix*vec4(.62,2.13,-5.55,1.)).xyz)<.015) return mix(1.,vis.r,intensity);
    if(distance(lightPosition,(viewMatrix*vec4(.015,2.568,-1.51,1.)).xyz)<.015) return mix(1.,vis.g,intensity);
    if(distance(lightPosition,(viewMatrix*vec4(.07,2.568,-4.33,1.)).xyz)<.015) return mix(1.,vis.b,intensity);
  }
  #endif
  #ifdef BALCONY_WALL_VISIBILITY
  // The wide aperture rakes these entire walls. Shading a stationary receiver
  // in wall coordinates avoids the grazing projection's enormous shadow texels.
  if (furniturePresent>.5 && abs(abs(probeWorldPosition.x)-2.345)<.002 &&
      probeWorldPosition.z >= -5.664 && probeWorldPosition.z < 5.54 &&
      distance(lightPosition, (viewMatrix*vec4(.62,2.13,-5.55,1.)).xyz)<.01) {
    vec2 uv = vec2((probeWorldPosition.z+5.664)/11.204,probeWorldPosition.y/2.65);
    vec2 visibility = texture2D(balconyWallVisibility,uv).rg;
    return mix(1.,probeWorldPosition.x>0. ? visibility.r : visibility.g,intensity);
  }
  #endif
  float determinant = dx.x*dy.y - dx.y*dy.x;
  vec2 slope = abs(determinant) > 1e-12
    ? vec2(dx.z*dy.y-dy.z*dx.y, dx.x*dy.z-dy.x*dx.z)/determinant : vec2(0.);
  slope = clamp(slope,vec2(-1.),vec2(1.));
  float texel = 1. / mapSize.x;
  float depthBias = bias - min(.002,texel*(abs(slope.x)+abs(slope.y))*.45);
  // A continuous kernel in shadow texels. The old binary blocker count
  // changed the entire footprint whenever one tap hit a chair slat.
  float radius = clamp(emitter * .14 * mapSize.x / max(coord.w,.35), 1., 3.5);
  float lit = 0.;
  for (int y=-1; y<=1; ++y) {
    for (int x=-1; x<=1; ++x) {
      vec2 offset = vec2(float(x),float(y))*texel*radius;
      float weight = (x==0 ? .5 : .25)*(y==0 ? .5 : .25);
      lit += weight*filteredVisibility(depths,mapSize,p,slope,offset,depthBias);
    }
  }
  return mix(1.,lit,intensity);
}
#endif
`;

// WebGL requires constant sampler indices for shadow maps. Only expand the shadowed
// spots; the eleven plain downlights can share one small loop in every surface shader.
const stockLights = THREE.ShaderChunk.lights_fragment_begin;
const spotStart = stockLights.indexOf('#if ( NUM_SPOT_LIGHTS');
const spotEnd = stockLights.indexOf('#if ( NUM_DIR_LIGHTS', spotStart);
const softMappedSpots = stockLights.slice(spotStart,spotEnd)
  .replace('getShadow( spotShadowMap', 'indoorSpotVisibility( spotShadowMap')
  .replace('spotLightShadow.shadowRadius, vSpotLightCoord[ i ] )',
           'spotLightShadow.shadowRadius, vSpotLightCoord[ i ], spotLight.position )');
const directSpot = 'RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);';
const lightLoops = stockLights.slice(0,spotStart) + `
#if NUM_SPOT_LIGHT_MAPS > 0
${softMappedSpots}
#elif NUM_SPOT_LIGHTS > 0 && defined(RE_Direct)
  #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
      getSpotLightInfo(spotLights[ i ], geometryPosition, directLight);
      if (directLight.visible) {
        SpotLightShadow sh = spotLightShadows[ i ];
        if (receiveShadow) directLight.color *= indoorSpotVisibility(spotShadowMap[ i ], sh.shadowMapSize,
          sh.shadowIntensity, sh.shadowBias, sh.shadowRadius, vSpotLightCoord[ i ], spotLights[ i ].position);
        ${directSpot}
      }
    }
    #pragma unroll_loop_end
    #define FIRST_PLAIN_SPOT NUM_SPOT_LIGHT_SHADOWS
  #else
    #define FIRST_PLAIN_SPOT 0
  #endif
  for (int j = FIRST_PLAIN_SPOT; j < NUM_SPOT_LIGHTS; ++j) {
    SpotLight lamp = spotLights[j];
    vec3 delta = lamp.position - geometryPosition;
    if (lamp.distance > 0. && dot(delta,delta) >= lamp.distance*lamp.distance) continue;
    getSpotLightInfo(lamp, geometryPosition, directLight);
    if (directLight.visible) { ${directSpot} }
  }
  #undef FIRST_PLAIN_SPOT
#endif
` + stockLights.slice(spotEnd);

export function installSoftSpots(shader, wallVisibility) {
  if (wallVisibility) {
    shader.defines.BALCONY_WALL_VISIBILITY = 1;
    shader.uniforms.balconyWallVisibility = {value:wallVisibility};
  }
  shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',
    '#include <shadowmap_pars_fragment>\n' + softSpot).replace('#include <lights_fragment_begin>',
    '#if defined(CLOSE_RECEIVER) && defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0\nsampleLoungePanel();\n#endif\n' + lightLoops);
}
