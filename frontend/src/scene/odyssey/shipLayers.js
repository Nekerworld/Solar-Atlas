export const FLIGHT_VIEW = 0;
export const CABIN_VIEW = 1;

const CABIN_SCALE = { sparrow: .48, tundra: .8, orbiter: .64 };
// These solid fairings surround the eye point. The interior canopy frame
// takes over their silhouette from inside the ship.
const CABIN_FAIRING = /^(Cockpit_(?:Canopy|Capsule|Block|Window|Tub|Frame|Mullion)|canopy$|Gear|Decal_)/i;

export function configureShipLayers(root) {
  root.traverse(node => {
    node.layers.set(FLIGHT_VIEW);
    if (!CABIN_FAIRING.test(node.name) && node.isMesh) node.layers.enable(CABIN_VIEW);
  });
}

export function mountShipCockpit(parent, cockpit, design) {
  cockpit.name = "Ship_Cockpit";
  cockpit.scale.setScalar(CABIN_SCALE[design] ?? CABIN_SCALE.sparrow);
  parent.add(cockpit);
}
