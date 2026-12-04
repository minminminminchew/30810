import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

import { createFurnishings } from './furnishings.js';
import { atmospheres, createWalkSky } from './atmosphere.js';
import { shadowLamp } from './furniture-light.js';
import { loadRoomLighting, createStripLights } from './lighting.js';
import { installWardrobe } from './wardrobe.js';
import { installRollerBlinds } from './roller-blinds.js';
import {createWalkCulling, createWalkResolution} from './walk-rendering.js';
import { createWalkController } from './walk.js';
import { createDropDoor, createLaundryBifold, createDrawer, createEntryDoor, createBedroomSlider, createBalconySlider } from './navigation.js';

const clamp = THREE.MathUtils.clamp;
const UP = new THREE.Vector3(0, 1, 0);

function freeModel(model) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  model.traverse(mesh => {
    if (mesh.geometry) geometries.add(mesh.geometry);
    for (const material of [].concat(mesh.material || [])) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}

function prepareModel(source) {
  const root = new THREE.Group();
  const furniture = new THREE.Group();
  furniture.name = 'Freestanding furniture';
  root.add(furniture);
  // Classify authored assemblies before batching. A chair and a fixed cabinet
  // can share a finish, and a multi-material glTF mesh has unnamed children.
  const looseParts = new Set();
  const looseAssembly = /^(?:客厅 · (?:三座布艺沙发|电视柜组合|磨砂深灰落地灯)|餐区 · (?:碗形地灯|黑钢双列架)|黑色长餐桌 |圆孔餐椅 |竖条靠背餐椅 |TOPPIG · 烛灯|电视 · 薄边平板|抱枕 · )/;
  source.traverse(node => {
    if (looseParts.has(node.parent) || looseAssembly.test(node.userData.name)) looseParts.add(node);
  });
  const groups = new Map();
  const bounds = new THREE.Box3();
  // Keep the extra exterior standing area out of the overview and its framing.
  const galleryApron = source.getObjectByName('GalleryWalkApron');
  galleryApron.removeFromParent();
  galleryApron.visible = false;
  galleryApron.traverse(part => { if (part.isMesh) part.receiveShadow = true; });
  root.add(galleryApron);
  const originals = new Set();
  const furnitureMaterials = new Map();
  source.updateMatrixWorld(true);
  source.traverse(mesh => {
    if (/^(Media|Dining) \| charcoal powder coat$/i.test(mesh.material?.name || '')) {
      mesh.material.color.setHex(0x292b2d);
      mesh.material.metalness = .24;
      mesh.material.roughness = .49;
    }
    if (mesh.material?.name === 'Media | open diamond expanded steel') {
      // Preserve the average wire coverage as the lattice becomes subpixel.
      const wire = mesh.material;
      wire.alphaTest = 0;
      wire.transparent = true;
      wire.depthWrite = false;
      wire.forceSinglePass = true;
      wire.map.generateMipmaps = true;
      wire.map.minFilter = THREE.LinearMipmapLinearFilter;
      wire.map.anisotropy = 8;
    }
  });
  // Keep the leaf's exported hierarchy and local hinge. Only stationary objects
  // are baked into the shared material batches below.
  const doors = [], movingGeometry = new Set();
  const assemblies = [
    ['EntryFrostedDoorPivot', createEntryDoor],
    ['HallEntranceHinge', createEntryDoor],
    ['ShowerGlassHinge', createEntryDoor],
    ['PantryDoorHinge', createEntryDoor],
    ['OvenUpperDoorHinge', createEntryDoor],
    ['MicrowaveDrawer', createDrawer],
    ['ShoeCabinetLeaf', createEntryDoor],
    ['LaundryBifold', createLaundryBifold],
    ['BedroomSlidingLeaf', createBedroomSlider],
    ['BalconySlider', createBalconySlider]
  ];
  const motionControllers = { swing:createEntryDoor, slide:createBedroomSlider, tilt:createDropDoor };
  source.traverse(node => {
    const controller = motionControllers[node.userData.motion];
    if (controller) assemblies.push([node.name, controller]);
  });
  for (const [name,controller] of assemblies) {
    const leaf = source.getObjectByName(name);
    if (!leaf) continue;
    const movable = looseParts.has(leaf);
    (movable ? furniture : root).attach(leaf);
    bounds.expandByObject(leaf);
    const door = controller(leaf);
    door.leaf = leaf;
    door.freestanding = movable;
    doors.push(door);
    leaf.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.userData.operatesDoor = name;
      movingGeometry.add(mesh.geometry);
      mesh.castShadow = !mesh.material.transparent;
      mesh.receiveShadow = true;
    });
  }
  const wardrobe = installWardrobe(source, root, bounds, furniture);
  const blinds = installRollerBlinds(source,root);
  source.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    originals.add(mesh.geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    bounds.union(box);
    const parent = looseParts.has(mesh) ? furniture : root;
    let material = mesh.material;
    if (geometry.hasAttribute('_furniturevis')) {
      if (!furnitureMaterials.has(material)) {
        const shaded = material.clone();
        shaded.userData.furnitureVisibility = true;
        furnitureMaterials.set(material, shaded);
      }
      material = furnitureMaterials.get(material);
    }
    if (mesh.userData.name === '厨房实景 · 地柜侧封板.001') {
      material = material.clone();
      material.name = 'Kitchen | sofa-facing end panel';
    }
    if (mesh.name.includes('停靠扇')) {
      const pane = new THREE.Mesh(geometry, material);
      pane.userData.operatesDoor = 'BedroomSlidingLeaf';
      pane.receiveShadow = true;
      pane.castShadow = !material.transparent;
      root.add(pane);
      return;
    }
    if (Array.isArray(material) || material.transparent) {
      const item = new THREE.Mesh(geometry, material);
      item.receiveShadow = true;
      parent.add(item);
      return;
    }
    const layout = Object.keys(geometry.attributes).sort().join('-');
    const key = [parent.id, material.uuid, layout, Boolean(geometry.index)].join(':');
    if (!groups.has(key)) groups.set(key, { parent, material, parts: [] });
    groups.get(key).parts.push(geometry);
  });
  // The model is static. Batching the many cabinet fronts and tiles keeps touch interaction light.
  for (const { parent, material, parts } of groups.values()) {
    const merged = parts.length > 1 ? mergeGeometries(parts) : null;
    for (const geometry of merged ? [merged] : parts) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    if (merged) for (const part of parts) part.dispose();
  }
  for (const geometry of originals) if (!movingGeometry.has(geometry)) geometry.dispose();
  const wallsFor = items => items.flatMap(door => [door.wall, ...(door.sideWalls || [])]);
  return { root, furniture, bounds, doors, wardrobe, blinds, galleryApron,
    slideLeaves: doors.filter(door => door.leadTravel).map(door => door.leaf),
    doorWalls: wallsFor(doors), fixedDoorWalls: wallsFor(doors.filter(d => !d.freestanding)),
    furnitureDoorWalls: wallsFor(doors.filter(d => d.freestanding)) };
}

function defaultDirection() {
  // Look along the front gallery, with the bedroom in front and balcony beyond.
  return new THREE.Vector3(.79,3.12,1).normalize();
}

// The authored ceiling and its fixtures are shown together in walk mode.
function createInteriorCeiling(maxTextures) {
  const root = new THREE.Group();
  const scale = 4.85 / 321;
  const point = ([x, y]) => new THREE.Vector2((x - 334.5) * scale, (y - 780) * scale);
  // Broad daylight enters below the balcony lintel and reaches into the open kitchen.
  const balcony = shadowLamp(0xfff4df, 49, 11, 1.16, .58, 1024);
  balcony.position.set(.62, 2.13, -5.55);
  balcony.target.position.set(-.25, .57, -1.38);
  root.add(balcony, balcony.target);
  // Window-sized emitters give long edges a broad, directional reflection.
  const glazing = new THREE.RectAreaLight(0xeaf1ff, 1.6, 3.75, 1.82);
  glazing.position.set(.12, 1.32, -5.56);
  glazing.lookAt(.12, .95, -1.12);
  root.add(glazing);
  const bedroomDay = shadowLamp(0xf1f4ff, 19, 5.4, 1.17, .52, 512);
  bedroomDay.position.set(-.12, 1.72, 7.23);
  bedroomDay.target.position.set(-.84, .52, 5.31);
  root.add(bedroomDay, bedroomDay.target);

  const rimGeometry = new THREE.RingGeometry(0.035, 0.043, 20);
  const rimMaterial = new THREE.MeshStandardMaterial({color: 0xa9a69b, roughness: .43});
  const lampGeometry = new THREE.CircleGeometry(0.035, 20);
  const lampMaterial = new THREE.MeshBasicMaterial({color: 0xffefd0, toneMapped: false});
  const hallLightsX = 459 - .05 / scale;
  const recessed = [
    [247,635],[247,722],[hallLightsX,858],[hallLightsX,1088],[265,497],[410,497],[235,1126],[370,1126]
  ].map(([x,y]) => ({x,y, intensity: y === 1126 ? 3.2 : 1.65}));
  recessed.push(
    {x: 216, y: 904, intensity: 15, room: 'shower'},
    {x: 358, y: 905, intensity: 17, room: 'vanity'},
    {x: 372, y: 998, intensity: 11, room: 'laundry'},
    {x: 454, y: 1180, intensity: 18, room: 'entry'}
  );
  for (const {x,y,intensity,room} of recessed) {
    const pos = point([x,y]);
    for (const fixture of [new THREE.Mesh(rimGeometry, rimMaterial), new THREE.Mesh(lampGeometry, lampMaterial)]) {
      fixture.rotation.x = Math.PI / 2;
      fixture.position.set(pos.x, 2.642, pos.y);
      root.add(fixture);
    }
    let lamp;
    if (room === 'entry') {
      lamp = shadowLamp(0xffe7ce, intensity, 3.4, .53, .035, 256);
      // The carpet already uses all 16 fragment samplers on smaller GPUs.
      lamp.castShadow = maxTextures > 16;
      lamp.name = 'Entry recessed spotlight';
    } else {
      lamp = room ? new THREE.SpotLight(0xffe7ce, intensity, 4.3, 1.12, .72, 2)
        : new THREE.SpotLight(0xffe7ce, intensity, 3.35, .93, .86, 2);
    }
    lamp.position.set(pos.x, 2.60, pos.y);
    lamp.target.position.set(pos.x, .20, pos.y);
    root.add(lamp,lamp.target);
  }
  return {root, balcony, glazing, bedroomDay};
}

function projectedBounds(model, right, up) {
  let left = Infinity, bottom = Infinity, rightmost = -Infinity, top = -Infinity;
  const vertex = new THREE.Vector3();
  // The long tapered balcony and front facade put empty space in bounding-box corners.
  // Use the batched vertices themselves; this is only called on initial fit and resize.
  model.root.updateMatrixWorld(true);
  model.root.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const xyz = mesh.geometry.getAttribute('position');
    for (let i = 0; i < xyz.count; i++) {
      vertex.fromBufferAttribute(xyz, i).applyMatrix4(mesh.matrixWorld);
      const x = right.dot(vertex), y = up.dot(vertex);
      if (x < left) left = x;
      if (x > rightmost) rightmost = x;
      if (y < bottom) bottom = y;
      if (y > top) top = y;
    }
  });
  return { left, bottom, right: rightmost, top };
}

export function mountViewer(container, { fullUrl, movePad, onReady, onError, onListenerPosition }) {
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true, powerPreference:'high-performance'});
  const canvas = renderer.domElement;
  canvas.className = 'apartment-viewer-canvas';
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab;';
  canvas.tabIndex = 0;
  canvas.setAttribute('role','application');
  container.append(canvas);

  const scene = new THREE.Scene();
  const outside = new THREE.OrthographicCamera(-10,10,10,-10,.1,100);
  outside.position.set(18,30,10);
  const inside = new THREE.PerspectiveCamera(72,1,.035,80);
  const controls = new OrbitControls(outside,canvas);
  controls.enabled = false;
  controls.maxPolarAngle = Math.PI/2 - .035;
  controls.minPolarAngle = .0001;
  controls.minZoom = .45;
  controls.maxZoom = 12;
  controls.rotateSpeed = .74;
  controls.zoomSpeed = .88;
  controls.enableDamping = false;
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;

  renderer.setClearColor(0xffffff, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .97;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room,.06);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();

  const sky = new THREE.HemisphereLight(0xfffbf3,0xb3aa96,.92);
  const sun = new THREE.DirectionalLight(0xfff6e4,1.9);
  sun.castShadow = true;
  const shadowSize = Math.min(renderer.capabilities.maxTextureSize,2048);
  sun.shadow.mapSize.set(shadowSize,shadowSize);
  sun.shadow.bias = -.00016;
  sun.shadow.normalBias = .012;
  const fill = new THREE.DirectionalLight(0xe3edff,.45);
  fill.position.set(6,7,-4);
  scene.add(sky,sun,sun.target,fill);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160,160),new THREE.ShadowMaterial({opacity:.14,color:0x615f57,depthWrite:false}));
  ground.rotation.x = -Math.PI/2;
  ground.receiveShadow = true;
  scene.add(ground);

  const loader = new GLTFLoader();
  const {root:interiorCeiling, balcony, glazing, bedroomDay} = createInteriorCeiling(renderer.capabilities.maxTextures);
  const strips = createStripLights();
  const walkSky = createWalkSky(scene);
  const fixtures = [];
  let entryGlass, entryGlassEmission;
  let timeOfDay = 'day', furnished = true;
  interiorCeiling.visible = false;
  scene.add(interiorCeiling, strips);
  let roomLighting, visibility;
  let model = null, loading = null;
  scene.onBeforeRender = (renderer, scene, camera) => {
    // Mirrors build a new draw list from their virtual eye. Restore the scene first.
    visibility?.restore();
    if (renderer.getRenderTarget()) {
      if (mode === 'walk' && camera.userData.mirrorPlane && !renderer.shadowMap.needsUpdate)
        visibility?.cull(camera,camera.userData.mirrorPlane);
      return;
    }
    model?.wardrobe.beginFrame(camera === inside && walkResolution.moving);
    // A shadow map sees the scene from a lamp. Only cull on cached-shadow frames.
    if (camera === inside && !renderer.shadowMap.needsUpdate) visibility?.cull(camera);
  };
  scene.onAfterRender = () => visibility?.restore();
  let mode = null, requested = 'global', walkWarmup = null;
  let walkPrepared = false, entered = false;
  let disposed = false, adjusted = false;
  let requestId = 0, raf = 0, width = 0, height = 0;
  const walkResolution = createWalkResolution(setPixelBudget, render);
  const walker = createWalkController({camera:inside,canvas,movePad,onChange:draw,
    furnitureDoorWalls: () => model.furnitureDoorWalls,
    doorWalls: () => furnished ? model.doorWalls : model.fixedDoorWalls});
  const picker = new THREE.Raycaster();
  let slideGesture;
  function pointAt(e) {
    const rect = canvas.getBoundingClientRect();
    picker.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,
      1-(e.clientY-rect.top)/rect.height*2), mode === 'walk' ? inside : outside);
  }
  function startSlide(e) {
    if (!model || !mode || !e.isPrimary || e.button !== 0) return;
    pointAt(e);
    const candidate = picker.intersectObjects(model.slideLeaves,true)[0];
    if (!candidate) return;
    picker.far = candidate.distance + .001;
    const hit = picker.intersectObject(model.root,true)[0];
    picker.far = Infinity;
    if (hit?.object !== candidate.object) return;
    const door = model.doors.find(d => d.leaf.name === hit.object.userData.operatesDoor);
    const plane = new THREE.Plane(new THREE.Vector3(0,0,1), -hit.point.z);
    slideGesture = {door, id:e.pointerId, plane, x:hit.point.x, startX:e.clientX, startY:e.clientY,
      fraction:door.fraction, dragged:false};
    door.setTarget(door.fraction);
    canvas.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation();
  }
  function moveSlide(e) {
    const g = slideGesture;
    if (!g || g.id !== e.pointerId) return;
    e.stopImmediatePropagation();
    if (!g.dragged && Math.hypot(e.clientX-g.startX,e.clientY-g.startY) < 5) return;
    g.dragged = true;
    pointAt(e);
    const point = picker.ray.intersectPlane(g.plane, new THREE.Vector3());
    if (point) g.door.setTarget(g.fraction + (point.x-g.x)/g.door.leadTravel);
    draw();
  }
  function endSlide(e) {
    const g = slideGesture;
    if (!g || g.id !== e.pointerId) return;
    slideGesture = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    e.stopImmediatePropagation();
    if (e.type === 'pointerup' && !g.dragged) g.door.toggle();
    lastDoorTime = performance.now();
    draw();
  }
  canvas.addEventListener('pointerdown',startSlide,true);
  canvas.addEventListener('pointermove',moveSlide,true);
  canvas.addEventListener('pointerup',endSlide,true);
  canvas.addEventListener('pointercancel',endSlide,true);
  canvas.addEventListener('lostpointercapture',endSlide,true);
  let press;
  function pressStart(e) {
    press = e.isPrimary && e.button === 0 ? [e.clientX,e.clientY,e.pointerId] : null;
  }
  function pressEnd(e) {
    const start = press;
    press = null;
    if (!start || !model || !mode || start[2] !== e.pointerId ||
        Math.hypot(e.clientX-start[0],e.clientY-start[1]) > 5) return;
    pointAt(e);
    const hit = picker.intersectObject(model.root,true)[0];
    if (!hit) return;
    const pickedDoor = model.doors.find(door => hit.object.parent === door.leaf || hit.object.userData.operatesDoor === door.leaf.name);
    if (pickedDoor) {
      pickedDoor.toggle();
      lastDoorTime = performance.now();
      draw();
    } else if (model.blinds.select(hit.object) || model.wardrobe.select(hit.object)) draw();
  }
  canvas.addEventListener('pointerdown',pressStart);
  canvas.addEventListener('pointerup',pressEnd);
  const panKeys = new Set();
  const panRight = new THREE.Vector3();
  const panForward = new THREE.Vector3();
  const panOffset = new THREE.Vector3();
  let lastPanTime = 0;
  let lastDoorTime = 0;

  function advanceDoors(now) {
    const dt = clamp((now - lastDoorTime) / 1000, 0, 0.05);
    lastDoorTime = now;
    let moving = false;
    for (const door of model.doors) {
      if (!furnished && door.freestanding) continue;
      if (door.advance(mode === 'walk' ? inside.position : null, dt)) moving = true;
    }
    if (moving) {
      if (roomLighting) roomLighting.kitchenOpening.value = model.doors.some(door =>
        /PantryDoorHinge|OvenUpperDoorHinge|MicrowaveDrawer|OvenDoor|Fridge|Dishwasher/i.test(door.leaf.name) && door.fraction>.001) ? 1 : 0;
    }
    return moving;
  }

  function advancePan(now) {
    if (!panKeys.size) return;
    const dt = clamp((now - lastPanTime) / 1000, 0, 0.1);
    lastPanTime = now;
    const side = Number(panKeys.has('KeyD')) - Number(panKeys.has('KeyA'));
    const forward = Number(panKeys.has('KeyW')) - Number(panKeys.has('KeyS'));
    if (!side && !forward) return;
    // Use the camera's horizontal axes so orbiting changes the travel direction.
    panRight.setFromMatrixColumn(outside.matrixWorld, 0).setY(0).normalize();
    panForward.crossVectors(UP, panRight);
    const visibleHeight = (outside.top - outside.bottom) / outside.zoom;
    panOffset.copy(panRight).multiplyScalar(side).addScaledVector(panForward, forward)
      .normalize().multiplyScalar(visibleHeight * 0.48 * dt);
    outside.position.add(panOffset);
    controls.target.add(panOffset);
    adjusted = true;
    controls.update();
  }

  function startPan(event) {
    if (!entered || mode !== 'global' || !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    if (event.repeat || panKeys.has(event.code)) return;
    const now = performance.now();
    advancePan(now);
    panKeys.add(event.code);
    lastPanTime = now;
    draw();
  }

  function endPan(event) {
    if (!panKeys.has(event.code)) return;
    // Account for taps that begin and end between two display frames.
    advancePan(performance.now());
    panKeys.delete(event.code);
    draw();
  }

  function stopPan() { panKeys.clear(); }
  function onVisibilityChange() { if (document.hidden) stopPan(); }

  function render() {
    if (!mode || !model || !width || !height || disposed || (mode === 'walk' && walkWarmup)) return;
    const walking = mode === 'walk';
    if (entered && walking) onListenerPosition?.(inside.position);
    renderer.render(scene, walking ? inside : outside);
  }
  let doorsWereMoving = false, lastShadowFrame = -Infinity;
  function draw() {
    if (disposed || !mode || !model || raf) return;
    raf = requestAnimationFrame(() => {
      const now = performance.now();
      advancePan(now);
      const walking = mode === 'walk' && walker.advance(now);
      const movingDoor = advanceDoors(now);
      const sliding = model.wardrobe.step(now);
      const rolling = model.blinds.step(now);
      if (rolling) setWindowLights(atmospheres[mode === 'walk' ? timeOfDay : 'day']);
      const animating = sliding || movingDoor || rolling;
      // Refresh moving shadows at a bounded rate and render the exact final pose.
      if ((animating && now-lastShadowFrame >= 85) || (!animating && doorsWereMoving)) {
        renderer.shadowMap.needsUpdate = true;
        lastShadowFrame = now;
      }
      doorsWereMoving = animating;
      raf = 0;
      if (mode === 'walk') walkResolution.step(now);
      render();
      if (panKeys.size || walking || animating) draw();
    });
  }
  function frameGlobal(reset = false) {
    if (!model || !width || !height) return;
    const aspect = width / height;
    const view = adjusted ? outside.position.clone().sub(controls.target).normalize() : defaultDirection();
    const right = UP.clone().cross(view).normalize(), up = view.clone().cross(right);
    const ext = projectedBounds(model,right,up);
    const span = Math.max((ext.top-ext.bottom) * 1.235, (ext.right-ext.left)/aspect*1.069, .1);
    if (!adjusted || reset) {
      const target = model.bounds.getCenter(new THREE.Vector3());
      target.addScaledVector(right, (ext.left+ext.right)/2-right.dot(target));
      target.addScaledVector(up, (ext.top+ext.bottom)/2-up.dot(target));
      // Slightly off centre on wide screens, matching the reference framing.
      const inset = clamp((aspect-.9)/.7,0,1);
      target.addScaledVector(right,-.03*span*aspect*inset);
      target.addScaledVector(up,.015*span*inset);
      controls.target.copy(target);
      outside.position.copy(target).addScaledVector(view,42);
    }
    if (reset) outside.zoom = 1;
    outside.top = span/2;
    outside.bottom = -span/2;
    outside.right = span*aspect/2;
    outside.left = -outside.right;
    outside.updateProjectionMatrix();
    controls.update();
  }
  function setPixelBudget(budget) {
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (width*height)));
    if (canvas.width !== Math.floor(width*ratio) || canvas.height !== Math.floor(height*ratio))
      renderer.setDrawingBufferSize(width,height,ratio);
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h || (w===width && h===height)) return;
    width=w; height=h;
    // Budget physical pixels so high-density full-screen displays stay responsive.
    walkResolution.reset();
    inside.aspect = w/h;
    inside.updateProjectionMatrix();
    frameGlobal();
    draw();
  }
  function positionLight(bounds, direction) {
    const center = bounds.getCenter(new THREE.Vector3());
    const halfSize = bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
    const sunOffset = new THREE.Vector3().fromArray(direction).normalize().multiplyScalar(29);
    const right = new THREE.Vector3().crossVectors(sun.up,sunOffset).normalize();
    const up = new THREE.Vector3().crossVectors(sunOffset,right).normalize();
    // Fit each shadow axis independently, with room for shadows on the exterior ground.
    const extent = axis => Math.abs(axis.x)*halfSize.x + Math.abs(axis.y)*halfSize.y + Math.abs(axis.z)*halfSize.z + 1;
    const halfWidth = extent(right), halfHeight = extent(up);
    sun.position.copy(center).add(sunOffset);
    sun.target.position.copy(center);
    Object.assign(sun.shadow.camera,{left:-halfWidth,right:halfWidth,top:halfHeight,bottom:-halfHeight,near:.5,far:57});
    sun.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    sun.shadow.needsUpdate = true;
    ground.position.set(center.x,bounds.min.y-.007,center.z);
  }
  function loadModel() {
    if (model) return;
    if (!loading) {
      loading = Promise.all([
        loader.loadAsync(fullUrl),
        loadRoomLighting(),
        loader.loadAsync(new URL('./assets/ceiling-lamps.glb', import.meta.url).href),
        ...['monstera-pigment.webp','monstera-veins.webp','snuttig-nap.webp','snuttig-nap-normal.webp'].map(name =>
          new THREE.TextureLoader().loadAsync(new URL('./assets/'+name, import.meta.url).href))
      ]).then(([gltf, lighting, lamps, pigmentMap, veinMap, bearColor, bearNormal]) => {
        if (disposed) {
          lighting?.dispose();
          freeModel(gltf.scene);
          freeModel(lamps.scene);
          pigmentMap.dispose();
          veinMap.dispose();
          bearColor.dispose();bearNormal.dispose();
          return;
        }
        const ceiling = gltf.scene.getObjectByName('WalkCeiling');
        // The solid slab blocks sunlight at its roof face. Sampling its underside
        // instead lets grazing rays leak through the wall joint in the shadow map.
        ceiling.material.shadowSide = THREE.FrontSide;
        ceiling.castShadow = ceiling.receiveShadow = true;
        interiorCeiling.add(ceiling);
        const prepared = prepareModel(gltf.scene);
        // One downward area source per opal diffuser, attached to its mounting point.
        for (const fixture of lamps.scene.children) {
          fixture.traverse(part => {
            if (part.material?.name === '吸顶灯 · 暖白乳光罩') {
              part.material.emissive.setRGB(1, .84, .66);
            }
          });
          const light = new THREE.RectAreaLight(0xffe8cf, 6, .337, .337);
          light.position.y = -.057;
          light.rotation.x = -Math.PI / 2;
          const down = shadowLamp(0xffe7cc, 5.2, 6.2, 1.24, .165, 1024);
          down.position.y = -.082;
          down.target.position.y = -1.1;
          fixture.add(light, down, down.target);
        }
        interiorCeiling.add(lamps.scene);
        pigmentMap.colorSpace = THREE.SRGBColorSpace;
        for (const map of [pigmentMap, veinMap]) map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        bearColor.colorSpace=THREE.SRGBColorSpace;
        for(const map of [bearColor,bearNormal]){
          map.wrapS=map.wrapT=THREE.RepeatWrapping;
          map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
        }
        const furnishings = createFurnishings(THREE, pigmentMap, veinMap,{color:bearColor,normal:bearNormal},prepared.root);
        const laundry = furnishings.getObjectByName('Laundry fixtures');
        prepared.root.add(laundry);
        prepared.furniture.add(...furnishings.children.slice());
        visibility = createWalkCulling(prepared.root, prepared.furniture, laundry);
        model = prepared;
        roomLighting = lighting;
        roomLighting?.apply(model.root);
        roomLighting?.apply(interiorCeiling);
        scene.add(model.root);
        for (const group of [interiorCeiling, strips]) group.traverse(light => {
          if (light.isLight && light !== balcony && light !== glazing && light !== bedroomDay)
            fixtures.push({light, intensity:light.intensity});
        });
        model.root.traverse(part => {
          if (part.material?.name === 'Entry | Milk white acid-etched glass') {
            entryGlass = part.material;
            entryGlassEmission = entryGlass.emissiveIntensity;
          }
        });
      }).finally(() => { loading = null; });
    }
    return loading;
  }

  function setLight(light, [color, intensity]) {
    light.color.setHex(color);
    light.intensity = intensity;
  }
  function setWindowLights(profile) {
    const living = .09+.91*model.blinds.openness('Balcony');
    const bedroom = .09+.91*model.blinds.openness('Bedroom');
    setLight(balcony,profile.balcony);
    setLight(glazing,profile.glazing);
    setLight(bedroomDay,profile.bedroom);
    balcony.intensity *= living;
    glazing.intensity *= living;
    bedroomDay.intensity *= bedroom;
  }
  function setFixtureIntensities(profile) {
    for (const {light, intensity} of fixtures) {
      light.intensity = light.userData.freestanding && !furnished ? 0 : intensity * profile.fixtures;
    }
  }
  function applyAtmosphere(walking) {
    const profile = atmospheres[walking ? timeOfDay : 'day'];
    walkSky.set(walking ? timeOfDay : null);
    scene.environmentIntensity = walking ? profile.environment : .48;
    const [upper, lower, intensity] = walking ? profile.sky : [0xfffbf3, 0xb3aa96, .78];
    sky.color.setHex(upper);
    sky.groundColor.setHex(lower);
    sky.intensity = intensity;
    setLight(fill, walking ? profile.fill : [0xe3edff, .28]);
    setLight(sun, walking ? profile.sun : [0xfff6e4, 1.58]);
    setWindowLights(profile);
    setFixtureIntensities(profile);
    if (entryGlass) entryGlass.emissiveIntensity = entryGlassEmission * profile.windowWeight;
    roomLighting?.setWalk(walking, profile.windowWeight);
    positionLight(model.bounds, walking ? profile.direction : [-8,27,6]);
  }
  function toggleFurniture() {
    furnished = !furnished;
    if (furnished) model.root.add(model.furniture);
    else model.furniture.removeFromParent();
    walker.setFurnished(furnished);
    setFixtureIntensities(atmospheres[mode === 'walk' ? timeOfDay : 'day']);
    roomLighting?.setFurnished(furnished);
    renderer.shadowMap.needsUpdate = true;
    render();
    return furnished;
  }
  function setAtmosphere(name) {
    if (!Object.hasOwn(atmospheres, name) || name === timeOfDay || disposed) return;
    timeOfDay = name;
    if (mode === 'walk') {
      applyAtmosphere(true);
      render();
    }
  }

  async function setMode(next, warmup = false) {
    if (disposed || (next !== 'global' && next !== 'walk')) return;
    const id = ++requestId;
    requested = next;
    try {
      // After preload, finish the switch within the user's gesture so audio can start.
      if (!model) await loadModel();
      if (disposed || id !== requestId) return;
      if (mode !== next) {
        stopPan();
        if (mode === 'walk') { walker.deactivate(); walkResolution.reset(); }
        controls.enabled = false;
        mode = next;
        const walking = next === 'walk';
        lastDoorTime = performance.now();
        interiorCeiling.visible = walking;
        model.galleryApron.visible = walking;
        scene.getObjectByName('Reading lamp').castShadow = walking;
        ground.visible = !walking;
        applyAtmosphere(walking);
        if (walking) {
          canvas.setAttribute('aria-label', 'Walk mode. Use WASD or the on-screen joystick to move. Drag to look around. The up and down arrows move forward and back. The left and right arrows turn.');
        } else {
          canvas.setAttribute('aria-label', 'Overview. Use WASD to pan. Drag or use the arrow keys to rotate. Scroll or press plus or minus to zoom.');
          canvas.style.cursor='grab';
          controls.enabled = entered;
          if (!adjusted) frameGlobal(true);
        }
      }
      if (mode === 'walk') {
        // Link the indoor materials together so the first pan into a new room
        // does not synchronously compile each newly visible surface.
        if (!walkPrepared) {
          if (!walkWarmup) walkWarmup = renderer.compileAsync(scene, inside)
            .then(() => { walkPrepared = true; })
            .finally(() => { walkWarmup = null; });
          await walkWarmup;
          if (disposed || id !== requestId) return;
        }
        if (entered) walker.activate();
      }
      render();
      if (!warmup) onReady?.(mode);
    } catch (error) {
      if (warmup) throw error;
      if (!disposed && id===requestId) onError?.(error,next);
    }
  }
  function keydown(event) {
    if (!entered || mode!=='global') return;
    const delta={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.10],ArrowDown:[0,.10]}[event.key];
    if (delta) {
      const s = new THREE.Spherical().setFromVector3(outside.position.clone().sub(controls.target));
      s.theta+=delta[0];
      s.phi=clamp(s.phi+delta[1],controls.minPolarAngle,controls.maxPolarAngle);
      outside.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s));
      adjusted=true;controls.update();
    } else if (['+','=','-'].includes(event.key)) {
      adjusted=true;
      outside.zoom=clamp(outside.zoom*(event.key==='-'?1/1.2:1.2),controls.minZoom,controls.maxZoom);
      outside.updateProjectionMatrix();
    } else if (event.key==='Home') {
      adjusted=false;frameGlobal(true);
    } else return;
    event.preventDefault();draw();
  }
  function start() { adjusted=true;canvas.style.cursor='grabbing'; }
  function end() { if (mode==='global') canvas.style.cursor='grab'; }
  function loseContext(event) {
    event.preventDefault();
    stopPan();
    if (!disposed) onError?.(new Error('The 3D graphics context is temporarily unavailable.'),requested);
  }
  function restoreContext() {
    if (disposed) return;
    walkPrepared = false;
    renderer.shadowMap.needsUpdate=true;
    if (entered) setMode(requested);
    else location.reload();
  }
  controls.addEventListener('change',draw);
  controls.addEventListener('start',start);
  controls.addEventListener('end',end);
  window.addEventListener('keydown',startPan);
  window.addEventListener('keyup',endPan);
  window.addEventListener('blur',stopPan);
  document.addEventListener('visibilitychange',onVisibilityChange);
  canvas.addEventListener('keydown',keydown);
  canvas.addEventListener('webglcontextlost',loseContext);
  canvas.addEventListener('webglcontextrestored',restoreContext);
  const observer=new ResizeObserver(resize);
  observer.observe(container);
  resize();

  async function prepareEntry() {
    await Promise.all([loadModel(), walkSky.preload(renderer)]);
    if (disposed) return;
    // Prime the actual walk lighting, reflections and first camera frame behind
    // the opaque cover. Restore the overview before offering entry.
    await setMode('walk', true);
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (!disposed) await setMode('global');
  }
  function enableInput() {
    entered = true;
    controls.enabled = mode === 'global';
    if (mode === 'walk') walker.activate();
  }

  function dispose() {
    if (disposed) return;
    disposed=true;
    walkResolution.reset();
    stopPan();
    window.removeEventListener('keydown',startPan);
    window.removeEventListener('keyup',endPan);
    window.removeEventListener('blur',stopPan);
    document.removeEventListener('visibilitychange',onVisibilityChange);
    cancelAnimationFrame(raf);
    observer.disconnect();
    controls.removeEventListener('change',draw);
    controls.removeEventListener('start',start);
    controls.removeEventListener('end',end);
    controls.dispose();
    walker.dispose();
    canvas.removeEventListener('keydown',keydown);
    canvas.removeEventListener('webglcontextlost',loseContext);
    canvas.removeEventListener('webglcontextrestored',restoreContext);
    canvas.removeEventListener('pointerdown',startSlide,true);
    canvas.removeEventListener('pointermove',moveSlide,true);
    canvas.removeEventListener('pointerup',endSlide,true);
    canvas.removeEventListener('pointercancel',endSlide,true);
    canvas.removeEventListener('lostpointercapture',endSlide,true);
    canvas.removeEventListener('pointerdown',pressStart);
    canvas.removeEventListener('pointerup',pressEnd);
    if (model) {
      if (!model.furniture.parent) model.root.add(model.furniture);
      model.wardrobe.dispose();
      freeModel(model.root);
    }
    scene.traverse(object => { if (object.isSpotLight) object.shadow.dispose(); });
    walkSky.dispose();
    freeModel(interiorCeiling);
    roomLighting?.dispose();
    environment.dispose();
    sun.shadow.dispose();
    ground.geometry.dispose();
    ground.material.dispose();
    renderer.dispose();
    canvas.remove();
  }
  return {prepareEntry,enableInput,setMode,setAtmosphere,toggleFurniture,dispose};
}
