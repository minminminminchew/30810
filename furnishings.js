import {createBedroom,deskChair,whiteDeskChair,bedroomFootprints} from './bedroom.js';
import {createBleckberget} from './bleckberget.js';
import {createMillberget} from './millberget.js';
// The viewer and the shadow baker use these same objects and world transforms.
import {createLaundry} from './laundry.js';
import {createLaundrySink} from './laundry-sink.js';
import {createMonstera} from './monstera.js';
import {createBistro} from './bistro.js';
import {createCoffeeTables} from './coffee-tables.js';
import {createElephantStool} from './elephant-stool.js';
import {createSideTable} from './side-table.js';

export function createFurnishings(THREE, pigmentMap = null, veinMap = null, bearNap, shell) {
  const group = new THREE.Group();
  const plant = createMonstera(THREE, pigmentMap, veinMap);
  plant.position.set(1.93, .007, -5.33);
  const bistro = createBistro(THREE);
  bistro.position.set(.28, -.029, -7.40);
  bistro.rotation.y = .62;
  const chair=createMillberget(THREE);
  chair.position.set(deskChair.x,.010,deskChair.z);
  chair.rotation.y=deskChair.a;
  const greyChair=createBleckberget(THREE,whiteDeskChair,bedroomFootprints.slice(2,4));
  greyChair.position.set(whiteDeskChair.x,.010,whiteDeskChair.z);
  greyChair.rotation.y=whiteDeskChair.a;
  group.add(greyChair,createBedroom(THREE, bearNap), chair, plant, bistro, createSideTable(THREE), createCoffeeTables(THREE), createElephantStool(THREE, shell));
  const laundry=new THREE.Group();
  laundry.name='Laundry fixtures';
  laundry.add(createLaundry(THREE),createLaundrySink(THREE));
  group.add(laundry);
  group.traverse(part => {
    if (!part.isMesh) return;
    part.receiveShadow = true;
    part.castShadow = !part.userData.napDetail && ![].concat(part.material).every(m => m.transparent);
  });
  return group;
}
