import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

// The long table slides towards the dining end (+Z). Its back legs stay inside
// the taller frame, with space above its glass and beside its shelf.
export const coffeeTables = [
  { name: '高几', x: -.60, z: -4.50, width: .55, length: .50, height: .48 },
  { name: '长几', x: -.60, z: -3.995, width: .49, length: .93, height: .425 }
];

// The shelf's baked lighting and the viewer both sample this rectangle in world X/Z.
const longTable = coffeeTables[1];
export const shelfShadowRegion = [longTable.x - longTable.width / 2,
  longTable.z - longTable.length / 2, longTable.width, longTable.length];

export function createCoffeeTables(THREE) {
  const pair = new THREE.Group();
  pair.name = '客厅 · 黑钢玻璃套几';
  pair.position.y = .011; // Top of the living-room carpet.
  const steel = new THREE.MeshStandardMaterial({ color: 0x292a29, roughness: .48, metalness: .49 });
  const shelf = new THREE.MeshStandardMaterial({ color: 0x302e2c, roughness: .74 });
  shelf.name = 'Coffee table | lower shelf';
  const glass = new THREE.MeshStandardMaterial({
    color: 0xc7d9d6, roughness: .10, metalness: .14,
    transparent: true, opacity: .17, depthWrite: false
  });
  const tube = .014;

  for (const [index, spec] of coffeeTables.entries()) {
    const table = new THREE.Group();
    table.name = spec.name;
    table.position.set(spec.x, 0, spec.z);
    pair.add(table);
    const { width, length, height } = spec;
    const x = (width - tube) / 2, z = (length - tube) / 2;
    const top = height - tube / 2;
    const rails = [];
    function rail(w, h, d, cx, cy, cz) {
      rails.push(new THREE.BoxGeometry(w, h, d).translate(cx, cy, cz));
    }
    for (const sign of [-1, 1]) {
      rail(tube, tube, length, sign*x, top, 0);
      rail(width - 2*tube, tube, tube, 0, top, sign*z);
      for (const end of [-1, 1]) {
        const legHeight = height - tube;
        rail(tube, legHeight, tube, sign*x, legHeight/2, end*z);
      }
      const braceHeight = index === 0 ? .068 : .091;
      rail(width - 2*tube, tube, tube, 0, braceHeight, sign*z);
      if (index === 1) rail(tube, tube, length - 2*tube, sign*x, braceHeight, 0);
    }
    const frame = new THREE.Mesh(mergeGeometries(rails), steel);
    for (const geometry of rails) geometry.dispose();
    frame.castShadow = frame.receiveShadow = true;
    table.add(frame);

    const pane = new THREE.Mesh(new THREE.BoxGeometry(width-2*tube, .005, length-2*tube), glass);
    pane.position.y = height - .0035;
    pane.renderOrder = index === 0 ? 2 : 1;
    table.add(pane);
    if (index === 1) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(width-tube*2, .009, length-tube*2), shelf);
      board.position.y = .096;
      board.castShadow = board.receiveShadow = true;
      table.add(board);
    }
  }
  return pair;
}
