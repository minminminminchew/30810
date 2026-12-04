// Dimensions are in metres. The table is centred on the origin and +Y is up.
export function createBistro(THREE) {
  const root = new THREE.Group();
  root.name = 'BalconyBistro';
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  const euler = (x = 0, y = 0, z = 0) => new THREE.Euler(x, y, z);
  const identity = new THREE.Matrix4();
  const stacks = new Map();
  const face = options => new THREE.MeshStandardMaterial(options);

  // Fine diffuse pores follow the length of each separate board. Several growth
  // bands meander across the grain rather than repeating a straight stripe.
  function woodTexture() {
    const width = 384, height = 192, pixels = new Uint8Array(width * height * 4);
    let seed = 421373;
    function noise() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = x / width * Math.PI * 2, v = y / height * Math.PI * 2;
        const grain = v + .055 * Math.sin(u + v) + .035 * Math.cos(u * 2 - v);
        const pore = Math.pow(Math.max(0, Math.cos(54 * grain + .4 * Math.sin(7 * v))), 12);
        const tone = 4.3 * Math.sin(8 * grain) + 2.7 * Math.sin(15 * grain + Math.cos(u)) - 8 * pore + 3 * (noise() - .5);
        const idx = (y * width + x) * 4;
        pixels.set([183 + tone, 134 + .9 * tone, 85 + .72 * tone, 255], idx);
      }
    }
    const map = new THREE.DataTexture(pixels, width, height);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }

  const wood = face({map: woodTexture(), vertexColors: true, roughness: .67});
  const steel = face({color: 0x272827, roughness: .46, metalness: .46});
  const fastener = face({color: 0x595853, roughness: .39, metalness: .69});
  const rubber = face({color: 0x252523, roughness: .94});
  const cloth = face({color: 0x827875, roughness: .98});
  let family = identity;

  function add(geometry, material, point, rotation = euler(), tint = 0xffffff) {
    const q = rotation.isQuaternion ? rotation : new THREE.Quaternion().setFromEuler(rotation);
    const transform = new THREE.Matrix4().compose(point, q, vec(1, 1, 1));
    geometry.applyMatrix4(transform.premultiply(family));
    const element = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = element.getAttribute('position'), n = element.getAttribute('normal'), uv = element.getAttribute('uv');
    if (!stacks.has(material)) stacks.set(material, {position: [], normal: [], uv: [], color: []});
    const out = stacks.get(material), color = new THREE.Color(tint);
    for (let i = 0; i < p.count; i++) {
      out.position.push(p.getX(i), p.getY(i), p.getZ(i));
      out.normal.push(n.getX(i), n.getY(i), n.getZ(i));
      out.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      if (material.vertexColors) out.color.push(color.r, color.g, color.b);
    }
    if (element !== geometry) element.dispose();
    geometry.dispose();
  }

  // A softly milled board, including rounded plan corners, chamfered arrises
  // and locally oriented grain on top, end and side faces.
  let boardIndex = 0;
  function plank(w, h, d, point, rotation = euler()) {
    const bevel = .00165, x = w / 2 - bevel, z = d / 2 - bevel;
    const r = Math.min(.006, z * .5);
    const path = new THREE.Shape();
    path.moveTo(-x + r, -z); path.lineTo(x - r, -z);
    path.quadraticCurveTo(x, -z, x, -z + r); path.lineTo(x, z - r);
    path.quadraticCurveTo(x, z, x - r, z); path.lineTo(-x + r, z);
    path.quadraticCurveTo(-x, z, -x, z - r); path.lineTo(-x, -z + r);
    path.quadraticCurveTo(-x, -z, -x + r, -z);
    const g = new THREE.ExtrudeGeometry(path, {
      depth: h - 2 * bevel, bevelEnabled: true, bevelSegments: 2,
      bevelSize: bevel, bevelThickness: bevel, curveSegments: 3
    });
    g.rotateX(-Math.PI / 2); g.center();
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 1.31 + boardIndex * .273,
        pos.getZ(i) * 3.8 + pos.getY(i) * 3.1 + boardIndex * .2234);
    }
    const tints = [0xfbf2e2, 0xf2eade, 0xfdf7ee, 0xfaf5ed, 0xf4e8dd];
    add(g, wood, point, rotation, tints[boardIndex++ % tints.length]);
  }

  // Straps are thin in X, with their broad, gently rounded ends in the YZ plane.
  function strap(x, y0, z0, y1, z1, width, thick, material = steel) {
    const dy = y1 - y0, dz = z1 - z0;
    const length = Math.hypot(dy, dz);
    const shape = new THREE.Shape(), r = width * .5;
    shape.moveTo(-r, 0); shape.lineTo(-r, length);
    shape.absarc(0, length, r, Math.PI, 0, true);
    shape.lineTo(r, 0); shape.absarc(0, 0, r, 0, Math.PI, true);
    const g = new THREE.ExtrudeGeometry(shape, {depth: thick, bevelEnabled: false, curveSegments: 4});
    g.translate(0, -length / 2, -thick / 2);
    g.rotateY(Math.PI / 2); g.rotateX(Math.atan2(dz, dy));
    add(g, material, vec(x, (y0 + y1) / 2, (z0 + z1) / 2));
  }

  function rod(a, b, radius, material = steel) {
    const delta = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(radius, radius, delta.length(), 10);
    const rotation = new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), delta.clone().normalize());
    add(g, material, a.clone().lerp(b, .5), rotation);
  }

  function pin(x, y, z, r, axis = 'x') {
    const g = new THREE.CylinderGeometry(r, r, .004, 12);
    add(g, fastener, vec(x, y, z), axis === 'x' ? euler(0, 0, Math.PI / 2) : euler(Math.PI / 2));
  }

  function shoe(x, z, depth) {
    const g = new THREE.CylinderGeometry(.013, .014, .008, 12);
    g.scale(.55, 1, depth / .028);
    add(g, rubber, vec(x, .004, z));
  }

  // Square café table. Two narrow rails carry the slats and crossbars tie
  // the pairs of folded steel legs together below the work surface.
  for (let i = 0; i < 9; i++) plank(.678, .019, .0675, vec(0, .723, (i - 4) * .074));
  for (const side of [-1, 1]) {
    const x = side * .247;
    strap(x, .010, -.286, .696, .255, .021, .006);
    strap(x + side * .008, .010, .286, .696, -.255, .021, .006);
    strap(x, .701, -.283, .701, .283, .020, .008);
    pin(x + side * .013, .373, 0, .0105);
    for (const s of [-1, 1]) {
      pin(x + side * .012, .695, s * .255, .007);
      shoe(x + (s === 1 ? side * .008 : 0), s * .286, .035);
    }
  }
  for (const z of [-.236, .236]) rod(vec(-.247, .074, z), vec(.247, .074, z), .005);
  rod(vec(-.254, .373, 0), vec(.254, .373, 0), .0065);

  // Slightly tufted woven pad with a tapered rounded perimeter. The last ring
  // forms the lower piping fold; the crowns at its quadrants stay soft.
  function pad() {
    const positions = [], indices = [], uv = [];
    const sectors = 80, rings = 18;
    function point(t, a, thickness) {
      const c = Math.cos(a), s = Math.sin(a);
      const x = .184 * t * Math.sign(c) * Math.pow(Math.abs(c), .26);
      const z = .169 * t * Math.sign(s) * Math.pow(Math.abs(s), .26);
      let dimple = 0;
      for (const px of [-.077, .077]) for (const pz of [-.068, .068])
        dimple += .0105 * Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / .00062);
      const h = thickness === null ? .013 + .024 * (1 - t ** 5) - dimple : thickness;
      positions.push(x, h, z); uv.push(x * 3, z * 3);
    }
    // Centre vertex is singular, so start with just one centre and a triangle fan.
    point(0, 0, null);
    for (let j = 1; j <= rings + 2; j++) for (let i = 0; i < sectors; i++) {
      const t = j <= rings ? j / rings : j === rings + 1 ? 1.002 : .976;
      point(t, i * Math.PI * 2 / sectors, j <= rings ? null : j === rings + 1 ? .007 : .001);
      const k = 1 + (j - 1) * sectors + i, next = 1 + (j - 1) * sectors + (i + 1) % sectors;
      if (j === 1) indices.push(0, next, k);
      else indices.push(k - sectors, next - sectors, next, k - sectors, next, k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices); g.computeVertexNormals();
    add(g, cloth, vec(0, .4565, .003));
  }

  function chair(xCenter, yaw, hasPad) {
    family = new THREE.Matrix4().makeRotationY(yaw).setPosition(xCenter, 0, 0);
    for (let i = 0; i < 6; i++) {
      const z = (i - 2.5) * .059;
      plank(.390, .013, .0535, vec(0, .449 + z * .017, z), euler(-.017));
    }
    for (const side of [-1, 1]) {
      const x = side * .168;
      // The continuous back upright passes directly behind both back slats.
      strap(x, .009, .209, .442, -.140, .017, .0045);
      strap(x, .442, -.140, .836, -.211, .017, .0045);
      strap(x + side * .006, .009, -.206, .441, .166, .017, .0045);
      strap(x, .435, -.166, .439, .171, .018, .005);
      pin(x + side * .010, .257, .009, .008);
      for (const z of [-.14, .166]) pin(x + side * .010, .437, z, .006);
      shoe(x, .209, .030); shoe(x + side * .006, -.206, .030);
    }
    rod(vec(-.168, .058, .1695), vec(.168, .058, .1695), .0036);
    rod(vec(-.174, .076, -.1485), vec(.174, .076, -.1485), .0036);
    for (const y of [.738, .814]) {
      const z = -.14 - (y - .442) * .18 + .011;
      plank(.399, .014, .056, vec(0, y, z), euler(Math.PI / 2 - .177));
      for (const x of [-.168, .168]) pin(x, y, z + .007, .0036, 'z');
    }
    if (hasPad) pad();
  }
  chair(-.568, Math.PI / 2 - .10, true);
  chair(.568, -Math.PI / 2 + .13, false);

  // Static geometry is grouped by finish. All three pieces together use only
  // five draw calls, regardless of how many slats and hardware parts they have.
  for (const [material, parts] of stacks) {
    const g = new THREE.BufferGeometry();
    for (const [name, data] of Object.entries(parts)) {
      if (data.length) g.setAttribute(name, new THREE.Float32BufferAttribute(data, name === 'uv' ? 2 : 3));
    }
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}
