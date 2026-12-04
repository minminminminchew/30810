import * as THREE from './vendor/three.module.min.js';
import { Reflector } from './vendor/Reflector.js';
import { addApplianceGlass } from './appliance-glass.js';
import { isMirrorOccluded } from './mirror-occlusion.js';

// Crop the reflected camera to the visible glass. Each face projects through
// this same cropped matrix when sampling the result, including adjacent doors.
const clipFromLocal = new THREE.Matrix4(), crop = new THREE.Matrix4();
const corner = new THREE.Vector4();
function fitGlass(camera, panels, target) {
  let left = 1, right = -1, bottom = 1, top = -1;
  for (const panel of panels) {
    clipFromLocal.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(panel.matrixWorld);
    const {width,height} = panel.geometry.parameters;
    for (let i=0; i<4; i++) {
      corner.set((i&1 ? .5 : -.5)*width,(i&2 ? .5 : -.5)*height,0,1).applyMatrix4(clipFromLocal);
      // A panel crossing the eye plane can cover the entire viewport.
      if (corner.w <= camera.near) return;
      const x = corner.x/corner.w, y = corner.y/corner.w;
      left = Math.min(left,x); right = Math.max(right,x);
      bottom = Math.min(bottom,y); top = Math.max(top,y);
    }
  }
  const margin = 4/target.width;
  left = Math.max(-1,left-margin); right = Math.min(1,right+margin);
  bottom = Math.max(-1,bottom-margin); top = Math.min(1,top+margin);
  if (right <= left || top <= bottom) return;
  const sx = 2/(right-left), sy = 2/(top-bottom);
  crop.set(sx,0,0,-.5*(left+right)*sx, 0,sy,0,-.5*(top+bottom)*sy, 0,0,1,0, 0,0,0,1);
  camera.projectionMatrix.premultiply(crop);
}

export function installWardrobe(source, root, bounds, furniture) {
  const leaves = [], mirrors = [], glassPanels = [];
  for (const side of ['Left','Right']) {
    const leaf = source.getObjectByName('Wardrobe' + side);
    const glass = leaf.getObjectByName('WardrobeMirror' + side);
    glassPanels.push(glass);
    root.attach(leaf);
    bounds.expandByObject(leaf);
    const box = new THREE.Box3().setFromObject(glass);
    const size = box.getSize(new THREE.Vector3());
    const mirror = new Reflector(new THREE.PlaneGeometry(size.x, size.y), {
      color:0xbcbcbc, textureWidth:768, textureHeight:768, multisample:0, clipBias:0.0001
    });
    const center = box.getCenter(new THREE.Vector3());
    center.z = box.max.z + .0006;
    mirror.position.copy(leaf.worldToLocal(center));
    mirror.name = 'WardrobeReflection' + side;
    leaf.add(mirror);
    mirrors.push(mirror);
    leaves.push({leaf, closed:leaf.position.x, target:0, amount:0});
  }
  const bathPairs = [];
  for (let pairIndex = 0; pairIndex < 2; pairIndex++) {
    const pair = {doors: [], amount: 0, target: 0};
    for (let side = 0; side < 2; side++) {
      const index = pairIndex * 2 + side + 1;
      const hinge = source.getObjectByName('BathMirrorHinge' + index);
      const panel = hinge.getObjectByName('BathMirrorPanel' + index);
      root.attach(hinge);
      bounds.expandByObject(hinge);
      const box = new THREE.Box3().setFromObject(panel);
      const size = box.getSize(new THREE.Vector3());
      const mirror = new Reflector(new THREE.PlaneGeometry(size.x,size.y), {
        color:0xbcbcbc, textureWidth:512, textureHeight:512, multisample:0, clipBias:.0001
      });
      const face = box.getCenter(new THREE.Vector3());
      face.z = box.max.z + .0008;
      mirror.position.copy(hinge.worldToLocal(face));
      hinge.add(mirror);
      mirror.name = 'BathMirrorFace' + index;
      mirrors.push(mirror);
      hinge.traverse(object => {
        if (object.isMesh && !object.isReflector) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      pair.doors.push(hinge);
    }
    bathPairs.push(pair);
  }
  addApplianceGlass(source, root, mirrors, furniture);
  // Closed cabinet leaves reflect the same view. Reuse that capture with
  // each leaf's own texture projection; opened leaves get their own plane.
  const captures = [];
  let walkMoving = false, frameTime = 0;
  const normal = new THREE.Vector3(), center = new THREE.Vector3(), direction = new THREE.Vector3();
  const inverseWorld = new THREE.Matrix4();
  const reflectiveParts = mirrors.concat(glassPanels);
  const bathFaces = mirrors.filter(mirror => mirror.name.startsWith('BathMirrorFace'));
  const panelNormal = new THREE.Vector3(), panelCenter = new THREE.Vector3();
  for (const mirror of mirrors) {
    const reflect = mirror.onBeforeRender;
    const bath = bathFaces.includes(mirror);
    const cabinet = bath || mirror.name.startsWith('WardrobeReflection');
    const capture = {normal:new THREE.Vector3(), offset:0, projection:new THREE.Matrix4(), texture:mirror.getRenderTarget().texture};
    const hidden = [];
    if (cabinet) {
      const stillSize = mirror.getRenderTarget().width;
      const movingSize = bath ? 320 : 384;
      const panels = [mirror];
      const plane = new THREE.Plane();
      mirror.fitCapture = (camera,target) => {
        camera.userData.mirrorPlane = plane.setFromNormalAndCoplanarPoint(normal,center);
        const size = walkMoving ? movingSize : stillSize;
        if (target.width !== size) target.setSize(size,size);
        if (!walkMoving) return;
        if (bath) {
          // Closed coplanar leaves share a capture. Include their whole span;
          // after a hinge rotates, only panels on the new plane belong here.
          panels.length = 0;
          for (const panel of bathFaces) {
            panelNormal.set(0,0,1).transformDirection(panel.matrixWorld);
            panelCenter.setFromMatrixPosition(panel.matrixWorld);
            if (normal.distanceToSquared(panelNormal)<1e-10 && Math.abs(plane.distanceToPoint(panelCenter))<.00005)
              panels.push(panel);
          }
        }
        fitGlass(camera,panels,target);
      };
    }
    const lastEye = new THREE.Vector3(), lastOrientation = new THREE.Quaternion();
    const lastMirror = new THREE.Matrix4();
    let lastCapture = -Infinity;
    mirror.onBeforeRender = function(renderer, scene, camera, ...args) {
      normal.set(0,0,1).transformDirection(this.matrixWorld);
      center.setFromMatrixPosition(this.matrixWorld);
      if (camera.isOrthographicCamera) camera.getWorldDirection(direction);
      else direction.subVectors(center, camera.getWorldPosition(direction));
      if (direction.dot(normal) >= 0 || isMirrorOccluded(this, camera)) return;
      const offset = center.dot(normal);
      const uniforms = this.material.uniforms;
      if (!cabinet) {
        if (walkMoving && frameTime-lastCapture < 110 && lastEye.distanceToSquared(camera.position) < .0225 &&
            Math.abs(lastOrientation.dot(camera.quaternion)) > .998 && lastMirror.equals(this.matrixWorld)) return;
        lastCapture = frameTime;
        lastEye.copy(camera.position); lastOrientation.copy(camera.quaternion); lastMirror.copy(this.matrixWorld);
      }
      if (bath) {
        const match = captures.find(item => item.normal.distanceToSquared(normal) < 1e-10 && Math.abs(item.offset-offset) < .00005);
        if (match) {
          uniforms.tDiffuse.value = match.texture;
          uniforms.textureMatrix.value.multiplyMatrices(match.projection,this.matrixWorld);
          return;
        }
      }
      uniforms.tDiffuse.value = capture.texture;
      hidden.length = 0;
      for (const part of reflectiveParts) {
        if (part !== this && part.visible) { hidden.push(part); part.visible = false; }
      }
      try { reflect.call(this,renderer,scene,camera,...args); }
      finally { for (const part of hidden) part.visible = true; }
      if (bath) {
        capture.normal.copy(normal);
        capture.offset = offset;
        capture.projection.multiplyMatrices(uniforms.textureMatrix.value,inverseWorld.copy(this.matrixWorld).invert());
        captures.push(capture);
      }
    };
  }
  let last = 0;
  return {
    setReflectionsVisible(visible) {
      for (const mirror of mirrors) mirror.visible = visible;
    },
    beginFrame(moving) { captures.length = 0; walkMoving = moving; frameTime = performance.now(); },
    select(hit) {
      const pair = bathPairs.find(pair => pair.doors.includes(hit.parent));
      if (pair) {
        pair.target = 1 - pair.target;
        last = performance.now();
        return true;
      }
      const picked = leaves.find(({leaf}) => hit === leaf || hit.parent === leaf);
      if (!picked) return false;
      const open = leaves.find(leaf => leaf.target === 1);
      if (open) open.target = 0;
      else picked.target = 1;
      last = performance.now();
      return true;
    },
    step(now) {
      const dt = Math.min((now-last)/1000,.12);
      last = now;
      let moved = false;
      for (const item of leaves) {
        const remaining = item.target - item.amount;
        if (!remaining) continue;
        item.amount += Math.sign(remaining)*Math.min(Math.abs(remaining),dt*1.7);
        item.leaf.position.x = item.closed + item.amount*item.leaf.userData.travel;
        moved = true;
      }
      for (const pair of bathPairs) {
        const remaining = pair.target - pair.amount;
        if (!remaining) continue;
        pair.amount += Math.sign(remaining) * Math.min(Math.abs(remaining),dt * 1.7);
        const eased = pair.amount * pair.amount * (3 - 2 * pair.amount);
        for (const hinge of pair.doors) hinge.rotation.y = hinge.userData.swingRadians * eased;
        moved = true;
      }
      return moved;
    },
    dispose() { for (const mirror of mirrors) mirror.getRenderTarget().dispose(); }
  };
}
