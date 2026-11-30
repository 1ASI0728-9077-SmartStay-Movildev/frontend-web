export function isWalkable(scene, x, z) {
  const margin = .2;
  if (Math.abs(x) > scene.room.widthM / 2 - margin || Math.abs(z) > scene.room.lengthM / 2 - margin)
    return false;

  return scene.beds.every(bed => {
    const angle = bed.rotationDeg * Math.PI / 180;
    const dx = x - bed.x, dz = z - bed.z;
    const localX = Math.cos(angle) * dx - Math.sin(angle) * dz;
    const localZ = Math.sin(angle) * dx + Math.cos(angle) * dz;
    return Math.abs(localX) > bed.widthM / 2 + margin || Math.abs(localZ) > bed.lengthM / 2 + margin;
  });
}

export function interiorSpawn(scene) {
  const entry = scene.spawn;
  if (entry && [entry.x, entry.y, entry.z, entry.yawDeg].every(Number.isFinite) &&
    isWalkable(scene, entry.x, entry.z)) return entry;

  const valid = [];
  for (let x = 1; x <= 7; x++) {
    for (let z = 1; z <= 7; z++) {
      const px = (x / 8 - .5) * scene.room.widthM, pz = (z / 8 - .5) * scene.room.lengthM;
      if (isWalkable(scene, px, pz)) valid.push({ x: px, z: pz });
    }
  }
  valid.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  if (valid.length) {
    const { x, z } = valid[0];
    return { x, y: Math.min(1.6, scene.room.heightM - .15), z, yawDeg: Math.atan2(x, z) * 180 / Math.PI };
  }
  return null;
}
