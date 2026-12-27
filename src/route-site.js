// Authored geology, not an invisible class gate. Shape and collision remain in
// Valley's normal renewable vein and physical fragment rules. A body can use the
// central diagonal slot, walk around either end, or mine a real opening.
export const IRON_SADDLE = Object.freeze({
    center: Object.freeze({ x: 1380, y: 1210 }),
    // Ordered after existing deposits; the original two anchors retain IDs on seed 79.
    deposits: Object.freeze([
        Object.freeze([1350, 1180, 1, 18]),
        Object.freeze([1410, 1240, 1, 18]),
        Object.freeze([1298, 1128, 1, 18]),
        Object.freeze([1462, 1292, 1, 18]),
        Object.freeze([1456, 1183, 0, 16]),
    ]),
    // One existing roaming quadruped claims a natural feeding ground on either
    // side. The ordinary territorial AI then moves, fights and gathers.
    guardHomes: Object.freeze([[1390,1120],[1280,1030]].map(Object.freeze)),
    // Painted erosion trails share the site coordinates, but they do not affect movement.
    trails: Object.freeze([
        Object.freeze([[1195,1320],[1310,1280],[1350,1245],[1380,1210],[1430,1170],[1480,1185]].map(Object.freeze)),
        Object.freeze([[1195,1320],[1205,1090],[1260,1030],[1350,1040],[1360,1100],[1410,1120],[1415,1145],[1480,1185]].map(Object.freeze)),
    ]),
    // Exposed pieces belong to the seam at the far side, debited from its actual HP.
    seam: Object.freeze({ x: 1456, y: 1183 }),
    exposed: Object.freeze([[1416,1141],[1429,1136],[1436,1142],[1482,1148],[1487,1200],[1480,1212]].map(Object.freeze)),
});

// A natural quarry face with a resident stone golem. Unlike the saddle this is
// an open combat area, with the mineral itself behind the resident. It is not
// a scenario trigger: the existing territorial AI and finite vein rules apply.
export const SHOVE_QUARRY = Object.freeze({
    deposit: Object.freeze([1260,1540,1,18]),
    repairSeam: Object.freeze([1220,1600,0,12]),
    exposed: Object.freeze([[1188,1575],[1200,1565],[1195,1614]].map(Object.freeze)),
    home: Object.freeze([1190,1540]),
    guardMass: 14,
    territory: 105,
});
