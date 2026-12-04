// Dimensions in metres. Positive X points towards the wall behind the shelving.
export const sideTable = { x: 2.057, z: -1.105, radius: .245 };

export function createSideTable(THREE) {
  const table = new THREE.Group();
  table.name = '餐区 · 三脚托盘边桌';
  table.position.set(sideTable.x, .006, sideTable.z);

  // Revolve the whole tray section so the shallow well, rolled edge and underside
  // remain visible from seated and overhead viewpoints.
  const r = sideTable.radius;
  const section = [[0,.462],[r-.008,.462],[r-.003,.463],[r-.001,.466],
    [r,.488],[r-.0004,.4894],[r-.0017,.490],[r-.003,.4894],
    [r-.0035,.488],[r-.005,.471],[r-.006,.469],[r-.009,.468],[0,.468]];
  const tray = new THREE.Mesh(
    new THREE.LatheGeometry(section.map(([x,y]) => new THREE.Vector2(x,y)), 80),
    new THREE.MeshStandardMaterial({color:0x282321, roughness:.61, metalness:.24})
  );
  table.add(tray);
  const wood = new THREE.MeshStandardMaterial({color:0xd3b38e, roughness:.75});
  const leg = new THREE.CylinderGeometry(.0175,.0105,1,28);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const foot = new THREE.Vector3(.183*dx, .001, .183*dz);
    const joint = new THREE.Vector3(.137*dx, .464, .137*dz);
    const axis = joint.clone().sub(foot);
    const mesh = new THREE.Mesh(leg, wood);
    mesh.position.copy(foot).addScaledVector(axis,.5);
    mesh.scale.y = axis.length();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    table.add(mesh);
  }
  for (const part of table.children) part.castShadow = part.receiveShadow = true;
  return table;
}
