import {Box3, Vector3} from './vendor/three.module.min.js';
import {behindSolidWall, reflectedOccluders} from './mirror-occlusion.js';

// Only cache bounds of fixed objects. Door leaves and mirrors retain their own transforms.
export function createWalkCulling(shell, furnishings, laundry) {
  shell.updateWorldMatrix(true, true);
  const objects = shell.children.filter(node => node.isMesh && !node.isReflector && !node.userData.operatesDoor);
  const candidates = [];
  for (const object of objects.concat(laundry, furnishings.children.filter(node => !node.isReflector && !node.userData.motion))) {
    const box = new Box3().setFromObject(object);
    if (box.isEmpty()) continue;
    const corners = Array.from({length:8}, (_,i) => new Vector3(
      (i&1 ? box.max : box.min).x, (i&2 ? box.max : box.min).y, (i&4 ? box.max : box.min).z));
    candidates.push({object,corners});
  }
  const hidden = [];
  const mirrorWalls = [];
  function restore() {
    for (const object of hidden) object.visible = true;
    hidden.length = 0;
  }
  function cull(camera, mirrorPlane) {
    const walls = mirrorPlane ? reflectedOccluders(mirrorPlane,mirrorWalls) : undefined;
    for (const {object,corners} of candidates) {
      if (object.parent === furnishings && !furnishings.parent) continue;
      if (object.visible && behindSolidWall(corners, camera.position, camera.near * 3,walls)) {
        object.visible = false;
        hidden.push(object);
      }
    }
  }
  return {cull,restore};
}

// Measure sustained frame intervals. Keep the learned moving resolution between gestures
// and restore the still image once, after the last input / door animation.
export function createWalkResolution(setPixelBudget, redraw) {
  const budgets = [420000, 620000, 880000, 1250000, 1750000, 2400000];
  let level = 3, last = 0, elapsed = 0, samples = 0, idleTimer = 0, moving = false;
  function reset() {
    clearTimeout(idleTimer);
    moving = false; last = 0; elapsed = 0; samples = 0;
    setPixelBudget(budgets.at(-1));
  }
  function step(now) {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { reset(); redraw(); }, 220);
    const dt = now - last;
    moving = true;
    if (last) {
      elapsed += Math.min(dt, 200); samples++;
      if (samples >= 8 && elapsed >= 230) {
        const avg = elapsed / samples;
        if (avg > 24 || elapsed >= 850) {
          if (avg > 24) level = Math.max(0, level-1);
          else if (avg < 17.6) level = Math.min(budgets.length-1, level+1);
          elapsed = 0; samples = 0;
        }
      }
    } else { elapsed = 0; samples = 0; }
    last = now;
    setPixelBudget(budgets[level]);
  }
  return {step,reset,get moving() { return moving; }};
}
