import * as THREE from './vendor/three.module.min.js';

// The first two direction vectors point toward the sun photographed in the corresponding panorama.
export const atmospheres = {
  day: {
    background: 0xc1d8ef, direction: [.304, .743, -.596], sun: [0xfff4de, .96],
    sky: [0xeaf2ff, 0xb6ad99, .43], fill: [0xe3edff, .04], environment: .32,
    balcony: [0xfff4df, 49], glazing: [0xeaf1ff, 1.6], bedroom: [0xf1f4ff, 19],
    fixtures: 1, windowWeight: 1
  },
  sunset: {
    background: 0xf7b38d, direction: [-.459, .208, -.864], sun: [0xffb16b, 2.75],
    sky: [0xf2cfdf, 0xb18c83, .26], fill: [0xe6cce6, .024], environment: .225,
    balcony: [0xffc09c, 17], glazing: [0xffc0bc, 1.35], bedroom: [0xc0cce6, 8],
    fixtures: 1.05, windowWeight: .54
  },
  night: {
    background: 0x202a36, direction: [.43, .45, -.78], sun: [0xb2cfff, .028],
    sky: [0x8faace, 0xab9891, .096], fill: [0xabc9f6, .012], environment: .125,
    balcony: [0x95b9ef, 2], glazing: [0x88aee3, .19], bedroom: [0xaac7f2, 1.1],
    fixtures: 1.38, windowWeight: .04
  }
};

// Sky photographs (CC0, Poly Haven): Kloofendal 48d Partly Cloudy, Belfast Sunset,
// and Qwantani Night, all Pure Sky. The night map blends the upper star field
// into a low horizon haze before export.
export function createWalkSky(scene, redraw) {
  const textures = new Map();
  const pending = new Set();
  const loader = new THREE.TextureLoader();
  const fallback = new THREE.Color();
  let active = null, disposed = false;
  const material = new THREE.ShaderMaterial({
    uniforms: { panorama: {value: null} },
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec2 skyUV;
      void main() {
        skyUV = vec2(1.0 - uv.x, uv.y);
        // Rotation only. The sky remains at infinity for the eye and for mirrors.
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      uniform sampler2D panorama;
      varying vec2 skyUV;
      void main() {
        gl_FragColor = texture2D(panorama, skyUV);
        #include <colorspace_fragment>
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), material);
  dome.frustumCulled = false;
  dome.renderOrder = 10000;
  dome.visible = false;
  scene.add(dome);

  function show(name, texture) {
    if (disposed || active !== name || !texture) return;
    material.uniforms.panorama.value = texture;
    dome.visible = true;
  }
  function set(name) {
    active = name;
    dome.visible = false;
    scene.background = name ? fallback.setHex(atmospheres[name].background) : null;
    if (!name) return;
    if (textures.has(name)) show(name,textures.get(name));
    else load(name);
  }
  async function load(name) {
    if (disposed || pending.has(name) || textures.has(name)) return;
    pending.add(name);
    try {
      const url = new URL('./assets/sky-'+name+'.webp',import.meta.url);
      const texture = await loader.loadAsync(url.href);
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.generateMipmaps = false;
      texture.minFilter = THREE.LinearFilter;
      textures.set(name,texture);
      if (active === name) {
        show(name,texture);
        redraw();
      }
    } catch (error) {
      console.warn('Could not load the ' + name + ' sky.', error);
    } finally {
      pending.delete(name);
    }
  }
  function preload() {
    for (const name of Object.keys(atmospheres)) load(name);
  }
  return { set, preload, dispose() {
    disposed = true;
    for (const texture of textures.values()) texture?.dispose();
    dome.removeFromParent();
    dome.geometry.dispose();
    material.dispose();
  }};
}
