import {bedroomFootprints} from './bedroom.js';
import { coffeeTables } from './coffee-tables.js';
import {laundryFootprint} from './laundry.js';
import {sinkFootprint} from './laundry-sink.js';
import {elephantPose,elephantOutline} from './elephant-stool.js';
import { sideTable } from './side-table.js';

// The mesh was built from this measured drawing scale. The glTF ground plane
// uses +X to the right of the drawing and +Z toward the apartment entrance.
const metresPerPixel = 4.85 / 321;
export const hallInnerX = 421 - 0.10 / metresPerPixel;
export const returnEndY = 1338 - (hallInnerX - 239) * 136 / 182;
const worldX = x => (x - 334.5) * metresPerPixel;
const worldZ = y => (y - 780) * metresPerPixel;
const bodyRadius = 0.185;

// From the open gallery, looking across the frosted panels toward the entrance door.
export const START_POSE = Object.freeze({ x: 3.137, z: 8.501, yaw: .933, pitch: -.058 });

const walls = [];
function placeObstacle(wall, x, z, dx, dz, thickness) {
  const clearance = bodyRadius + thickness / 2;
  Object.assign(wall, {x, z, dx, dz, clearance, lengthSquared: dx * dx + dz * dz,
    minX: Math.min(x, x + dx) - clearance, maxX: Math.max(x, x + dx) + clearance,
    minZ: Math.min(z, z + dz) - clearance, maxZ: Math.max(z, z + dz) + clearance});
}

function segment(x1, y1, x2, y2, thickness = 0.12) {
  const x = worldX(x1), z = worldZ(y1);
  const wall = {};
  placeObstacle(wall, x, z, worldX(x2) - x, worldZ(y2) - z, thickness);
  walls.push(wall);
}

function perimeter(points, thickness) {
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    segment(a[0], a[1], b[0], b[1], thickness);
  }
}

// Outer envelope, balcony railing, and the exposed edge of the common gallery.
segment(174, 332, 495, 102, .10);
segment(495, 102, 495, 406, .10);
segment(174, 332, 174, 406, .10);
segment(495, 406, 495, 1190, .16);
segment(174, 406, 174, 1250, .16);
segment(174, 1250, 239, 1338, .16);
segment(239, 1338, 268, 1370, .12);
// Step onto the tiled walk apron beyond the original presentation-model edge.
segment(268, 1370, 306, 1433, 0);
segment(306, 1433, 360, 1502, 0);
segment(360, 1502, 595, 1318, 0);
segment(595, 1318, 541, 1249, 0);
segment(541, 1249, 495, 1190, 0);

// The right-hand opening clears as the balcony sashes stack beside the left return.
segment(174, 406, 334.5 - 1.671/metresPerPixel, 406, .16);
segment(334.5 + 2.295/metresPerPixel, 406, 495, 406, .16);

// Bedroom front and the landing separating the apartment from the common gallery.
segment(239, 1338, 263.3, 1319.9, .16); // Wall return and lower-left jamb.
segment(262, 1323, 333.8, 1269.4, .045); // Stationary sash on the outer track.
segment(400.4, 1217.4, hallInnerX, returnEndY, .16); // Upper-right jamb and wall return.
segment(hallInnerX, 1093, hallInnerX, returnEndY, .115);
segment(268, 1370, 451, 1225, .05); // Frosted screen and latch jamb.
segment(hallInnerX, 1138, 427.69645, 1138, .15);
segment(480.19583, 1138, 495, 1138, .15);

// Kitchen, storage strip, wet room, wardrobe and open bedroom door.
perimeter([[177, 602], [228, 602], [228, 764], [177, 764]], .035);
segment(178, 764, 410.5, 764, .045); // Full-height appliance and pantry bank.
const vanityReturnY = 780 + 1.42 / metresPerPixel;
segment(hallInnerX, 768, hallInnerX, vanityReturnY, .13);
// The return beside the vanity and the pocket now share the same bathroom face.
const pocketWallX = 334.5 + 1.178 / metresPerPixel;
segment(pocketWallX, vanityReturnY, pocketWallX, 780 + 1.59023 / metresPerPixel, .173);
segment(pocketWallX, 946, pocketWallX, 1034, .173);
segment(174, 848, 393.4, 848, .11);
segment(393.4, 848, 393.4, 874, .035);
segment(393.4, 874, hallInnerX, 874, .035);
segment(174, 965, 343, 965, .11);
segment(406, 965, hallInnerX, 965, .11);
segment(330, 965, 330, 1031, .10);
segment(174, 1031, hallInnerX, 1031, .10);

// Dining furniture in model metres. Include chair backs projecting past the tabletop.
const furnitureWalls = [];
const furniturePolygons = [];
function addFootprint(corners, fixed = false) {
  const target = fixed ? walls : furnitureWalls;
  if (!fixed) furniturePolygons.push(corners);
  corners.forEach(([x, z], index) => {
    const [endX, endZ] = corners[(index + 1) % corners.length];
    const wall = {};
    placeObstacle(wall, x, z, endX - x, endZ - z, 0);
    target.push(wall);
  });
}
function furnitureFootprint(left, right, zMin, zMax, angle = 0, fixed = false) {
  const cx = (left + right) / 2, cz = (zMin + zMax) / 2;
  const corners = [[left, zMin], [right, zMin], [right, zMax], [left, zMax]].map(([x,z]) => [
    cx + (x-cx)*Math.cos(angle) + (z-cz)*Math.sin(angle),
    cz - (x-cx)*Math.sin(angle) + (z-cz)*Math.cos(angle)
  ]);
  addFootprint(corners, fixed);
}
furnitureFootprint(laundryFootprint.left,laundryFootprint.right,laundryFootprint.front,laundryFootprint.rear,0,true);
furnitureFootprint(sinkFootprint.left,sinkFootprint.right,sinkFootprint.front,sinkFootprint.rear,0,true);
for (const {x,z,w,d,a} of bedroomFootprints) furnitureFootprint(x-w/2,x+w/2,z-d/2,z+d/2,a);
const elephantEdges = elephantOutline.map(([x,z]) => {
  const c=Math.cos(elephantPose.angle), s=Math.sin(elephantPose.angle);
  return [elephantPose.x+c*x+s*z, elephantPose.z-s*x+c*z];
});
addFootprint(elephantEdges);
furnitureFootprint(1.78, 2.08, -5.48, -5.18); // Monstera planter
furnitureFootprint(-.53, 1.09, -7.73, -7.07, .62); // Balcony table and chairs
// Approximate the round tray with short edges so the adjacent passage stays usable.
addFootprint(Array.from({length:16}, (_, i) => {
  const angle = i * Math.PI / 8;
  return [sideTable.x + sideTable.radius * Math.cos(angle), sideTable.z + sideTable.radius * Math.sin(angle)];
}));
furnitureFootprint(1.9505, 2.3155, -2.520, -1.440); // Open display shelves along the dining wall
furnitureFootprint(1.905, 2.271, -3.121, -2.746); // Low bowl uplight on the carpet
furnitureFootprint(1.921, 2.317, -4.945, -3.225); // Media console opposite the sofa
for (const { x, z, width, length } of coffeeTables) {
  furnitureFootprint(x - width/2, x + width/2, z - length/2, z + length/2);
}
furnitureFootprint(-2.335, -1.459, -5.207, -2.963); // Three-seat sofa
furnitureFootprint(-2.255, -1.945, -5.540, -5.230); // Low floor-lamp base
furnitureFootprint(-.735, .765, -1.950, -1.070);
for (const x of [-.350, .380]) {
  furnitureFootprint(x - .211, x + .211, -1.075, -.814);
  furnitureFootprint(x - .212, x + .212, -2.161, -1.945);
}

// Fixed shower glazing, suspended vanity and toilet.
segment(248, 850, 248, 902, .016);
segment(248, 961, 248, 950, .012); // Narrow fixed light at the hinge jamb.
perimeter([[342.6, 852], [381.2, 852], [381.2, 880], [342.6, 880]], .012);
const toilet = [];
for (let i = 0; i < 16; i++) {
  const a = i * Math.PI / 8;
  toilet.push([291 + 12.8 * Math.cos(a), 873 + 17.4 * Math.sin(a)]);
}
perimeter(toilet, .014);
const furnishedWalls = walls.concat(furnitureWalls);

// In an empty room the eye can be well inside the outline of an absent object.
export function clearsFurniture(x, z, doorWalls = []) {
  for (let i=0; i<furnitureWalls.length+doorWalls.length; i++) {
    const wall = i<furnitureWalls.length ? furnitureWalls[i] : doorWalls[i-furnitureWalls.length];
    if (x < wall.minX || x > wall.maxX || z < wall.minZ || z > wall.maxZ) continue;
    const along = Math.max(0, Math.min(1, ((x-wall.x)*wall.dx + (z-wall.z)*wall.dz) / wall.lengthSquared));
    if (Math.hypot(x-wall.x-along*wall.dx, z-wall.z-along*wall.dz) < wall.clearance-1e-6) return false;
  }
  for (const polygon of furniturePolygons) {
    let inside = false;
    for (let i=0, j=polygon.length-1; i<polygon.length; j=i++) {
      const [ax,az]=polygon[i], [bx,bz]=polygon[j];
      if ((az>z)!==(bz>z) && x < ax + (z-az)*(bx-ax)/(bz-az)) inside = !inside;
    }
    if (inside) return false;
  }
  return true;
}

// Animate each manual target while keeping its collision geometry in step.
function manualDoor(speed, placeWall, pose, initiallyOpen = false, extraWalls = []) {
  const wall = {};
  const obstacles = [wall, ...extraWalls];
  let fraction = 0, opening = Number(initiallyOpen);

  function place(next) {
    fraction = next;
    placeWall(wall, next);
    pose(next);
  }
  function advance(position, dt) {
    const remaining = Number(opening) - fraction;
    if (!remaining) return false;
    const previous = fraction;
    place(fraction + Math.sign(remaining) * Math.min(Math.abs(remaining), speed * dt));
    if (!position) return true;
    const stopped = obstacles.some(part => {
      const t = ((position.x-part.x)*part.dx + (position.z-part.z)*part.dz) / part.lengthSquared;
      const along = Math.max(0, Math.min(1, t));
      return Math.hypot(position.x-part.x-along*part.dx, position.z-part.z-along*part.dz) < part.clearance-.00001;
    });
    if (stopped) {
      place(previous); // Wait until the occupant moves out of the door's path.
      return false;
    }
    return fraction !== previous;
  }
  place(Number(initiallyOpen));
  return {wall, advance, get fraction() { return fraction; },
    setTarget(value) { opening = Math.max(0, Math.min(1, value)); },
    toggle() { opening = Number(opening) === 1 ? 0 : 1; }};
}

export function createEntryDoor(node) {
  const {doorClosedDx,doorClosedDz,doorWidth,doorOpenRadians} = node.userData;
  const dx = doorClosedDx * doorWidth, dz = doorClosedDz * doorWidth;
  const {x, z} = node.position;
  return manualDoor(4.8 / Math.abs(doorOpenRadians),
    (wall, fraction) => {
      const angle = fraction * doorOpenRadians;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      placeObstacle(wall, x, z, cos * dx + sin * dz, cos * dz - sin * dx, .045);
    },
    fraction => { node.rotation.y = fraction * doorOpenRadians; }, Boolean(node.userData.initiallyOpen));
}

export function createDrawer(node) {
  const {drawerWidth, extension} = node.userData;
  const {x, z} = node.position;
  const left = x - drawerWidth / 2;
  const sides = [{}, {}];
  const drawer = manualDoor(2.4,
    (wall, fraction) => {
      const travel = extension * fraction;
      placeObstacle(wall, left, z - travel, drawerWidth, 0, .018);
      // The rear edge remains inside the cabinet even when fully extended.
      for (let i = 0; i < sides.length; i++) {
        placeObstacle(sides[i], left + i * drawerWidth, z - travel, 0, travel + .01, .018);
      }
    },
    fraction => { node.position.z = z - fraction * extension; }, false, sides);
  drawer.sideWalls = sides;
  return drawer;
}

export function createLaundryBifold(bank) {
  const jamb = bank.getObjectByName('LaundryJambPanel');
  const guide = bank.getObjectByName('LaundryGuidePanel');
  const {panelWidth, maxAngle} = bank.userData;
  const {x, z} = bank.position;
  const travel = panelWidth * (1 - Math.cos(maxAngle));
  const secondWall = {};
  const door = manualDoor(1.8,
    (wall, fraction) => {
      const run = panelWidth - travel * fraction;
      const fold = Math.sqrt(Math.max(0, panelWidth ** 2 - run ** 2));
      const angle = Math.atan2(fold, run);
      jamb.rotation.y = angle;
      guide.position.set(run, 0, -fold);
      guide.rotation.y = -angle;
      placeObstacle(wall, x, z, run, -fold, .044);
      placeObstacle(secondWall, x + run, z - fold, run, fold, .044);
    }, () => {}, Boolean(bank.userData.initiallyOpen), [secondWall]);
  door.sideWalls = [secondWall];
  door.leadTravel = -2 * travel;
  return door;
}

export function createBalconySlider(bank) {
  const leaves = [1,2,3].map(i => bank.getObjectByName('BalconyLeaf' + i));
  const {closedLeft, closedRight, wallZ, initialSlide} = bank.userData;
  const leadTravel = leaves[2].userData.travel;
  const door = manualDoor(1.8 / Math.abs(leadTravel),
    (wall, amount) => placeObstacle(wall, closedLeft, wallZ,
      closedRight + leadTravel * amount - closedLeft, 0, .12),
    amount => {
      for (const leaf of leaves) leaf.position.x = leaf.userData.closedX + amount * leaf.userData.travel;
    }, initialSlide);
  door.leadTravel = leadTravel;
  return door;
}

export function createBedroomSlider(node) {
  const {closedAx,closedAz,closedBx,closedBz,slideDx,slideDz} = node.userData;
  const {x,z} = node.position;
  const distance = Math.hypot(slideDx, slideDz);
  return manualDoor(1.55 / distance,
    (wall, fraction) => placeObstacle(wall, closedAx + slideDx * fraction, closedAz + slideDz * fraction,
      closedBx - closedAx, closedBz - closedAz, .045),
    fraction => {
      node.position.x = x + slideDx * fraction;
      node.position.z = z + slideDz * fraction;
    }, Boolean(node.userData.initiallyOpen));
}

// Bottom-hinged doors project farther into the room as they lower.
export function createDropDoor(node) {
  const {axis, angle, span, height} = node.userData;
  const {x,z} = node.position;
  const sides = [{}, {}];
  const alongX = axis === 'x';
  const startX = x - (alongX ? span/2 : 0);
  const startZ = z - (alongX ? 0 : span/2);
  const door = manualDoor(2.5, (wall, fraction) => {
    const reach = Math.max(.002, height * Math.abs(Math.sin(angle*fraction)));
    const dx = alongX ? 0 : reach, dz = alongX ? -reach : 0;
    const sx = alongX ? span : 0, sz = alongX ? 0 : span;
    placeObstacle(wall, startX+dx, startZ+dz, sx, sz, .02);
    placeObstacle(sides[0], startX, startZ, dx, dz, .02);
    placeObstacle(sides[1], startX+sx, startZ+sz, dx, dz, .02);
  }, fraction => { node.rotation[axis] = angle * fraction; }, false, sides);
  door.sideWalls = sides;
  return door;
}

// Sweep a circular footprint in short steps. Resolving displacement along the
// contact normal preserves the user's tangent motion on oblique walls.
export function moveWithinPlan(x, z, dx, dz, doorWalls = [], furnished = true) {
  const obstacles = furnished ? furnishedWalls : walls;
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(distance) || distance === 0) return { x, z };
  const steps = Math.ceil(distance / (bodyRadius * 0.45));
  const stepX = dx / steps, stepZ = dz / steps;
  for (let n = 0; n < steps; n++) {
    let nextX = x + stepX, nextZ = z + stepZ;
    for (let pass = 0; pass < 4; pass++) {
      let corrected = false;
      for (let i = 0; i < obstacles.length + doorWalls.length; i++) {
        const wall = i < obstacles.length ? obstacles[i] : doorWalls[i - obstacles.length];
        if (nextX < wall.minX || nextX > wall.maxX || nextZ < wall.minZ || nextZ > wall.maxZ) continue;
        const t = Math.max(0, Math.min(1,
          ((nextX - wall.x) * wall.dx + (nextZ - wall.z) * wall.dz) / wall.lengthSquared));
        const nearX = wall.x + t * wall.dx, nearZ = wall.z + t * wall.dz;
        const nx = nextX - nearX, nz = nextZ - nearZ;
        const gap = Math.hypot(nx, nz);
        if (gap >= wall.clearance - 1e-7) continue;
        // Starting from a valid pose and moving less than the body radius means
        // we cannot arrive exactly on the line of a wall.
        if (gap < 1e-8) return { x, z };
        const push = (wall.clearance - gap) / gap;
        nextX += nx * push;
        nextZ += nz * push;
        corrected = true;
      }
      if (!corrected) break;
    }
    x = nextX;
    z = nextZ;
  }
  return { x, z };
}
