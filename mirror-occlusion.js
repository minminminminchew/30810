import { Vector3 } from './vendor/three.module.min.js';

// Full-height opaque GLB panels, inset from the solid mesh edges. Each
// rectangle ends before the next doorway, including the laundry opening.
const walls = [
  {axis:'z', across:'x', plane:.627, start:-2.31, end:1.12},  // kitchen tall-unit back
  {axis:'z', across:'x', plane:2.795, start:-2.40, end:.10}, // bathroom / wardrobe
  {axis:'z', across:'x', plane:3.777, start:-.05, end:1.18}, // wardrobe right return
  {axis:'x', across:'z', plane:1.20, start:.68, end:1.53},   // shoe cabinet / hall
  {axis:'x', across:'z', plane:1.24, start:2.56, end:3.80}, // pocket door's fixed hall-side wall
  {axis:'x', across:'z', plane:1.20, start:4.75, end:5.38}  // bedroom / hall
];
const corners = Array.from({length:4}, () => new Vector3());
const eye = new Vector3();

export function isMirrorOccluded(mirror, camera) {
  if (!camera.isPerspectiveCamera || mirror.geometry?.type !== 'PlaneGeometry') return false;
  const {width, height} = mirror.geometry.parameters;
  eye.setFromMatrixPosition(camera.matrixWorld);
  for (let i = 0; i < corners.length; i++) {
    corners[i].set((i & 1 ? .5 : -.5)*width, (i & 2 ? .5 : -.5)*height, 0).applyMatrix4(mirror.matrixWorld);
  }
  // Keep walls that intersect the camera's near plane out of the test.
  const projection = camera.projectionMatrix.elements;
  const nearRadius = camera.near * Math.hypot(1, 1/projection[0], 1/projection[5]);
  return behindSolidWall(corners, eye, nearRadius);
}

// The reflected eye sits behind the glass. Only walls entirely on the room
// side of the glass can occlude the reflected scene visible through it.
export function reflectedOccluders(plane, result) {
  result.length = 0;
  for (const wall of walls) {
    const {axis,across,plane:position,start,end} = wall;
    const distance = plane.constant + plane.normal[axis]*position +
      Math.min(plane.normal[across]*start,plane.normal[across]*end) + Math.min(0,plane.normal.y*2.65);
    if (distance > .002) result.push(wall);
  }
  return result;
}

export function behindSolidWall(points, eye, nearRadius, occluders = walls) {
  for (const {axis, across, plane, start, end} of occluders) {
    const offset = plane-eye[axis];
    if (Math.abs(offset) <= nearRadius+.07) continue;
    let covered = true;
    for (const corner of points) {
      const t = offset/(corner[axis]-eye[axis]);
      const horizontal = eye[across] + t*(corner[across]-eye[across]);
      const y = eye.y + t*(corner.y-eye.y);
      if (!(t > 0 && t < 1 && horizontal > start && horizontal < end && y > .04 && y < 2.60)) {
        covered = false;
        break;
      }
    }
    if (covered) return true;
  }
  return false;
}
