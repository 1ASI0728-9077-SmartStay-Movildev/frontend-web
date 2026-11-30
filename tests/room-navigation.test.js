import test from 'node:test';
import assert from 'node:assert/strict';
import { interiorSpawn, isWalkable } from '../src/accommodations/domain/room-navigation.js';

test('first-person navigation respects room bounds and rotated bed footprints', () => {
  const scene = {
    room: { widthM: 4, lengthM: 6, heightM: 2.8 },
    beds: [{ x: 0, z: 0, widthM: 1, lengthM: 2, rotationDeg: 90 }],
    spawn: { x: 0, y: 1.6, z: 2, yawDeg: 0 },
  };
  assert.equal(isWalkable(scene, 1.9, 0), false);
  assert.equal(isWalkable(scene, .9, 0), false);
  assert.equal(isWalkable(scene, 0, .9), true);
  assert.equal(interiorSpawn(scene), scene.spawn);
  const relocated = interiorSpawn({ ...scene, spawn: { ...scene.spawn, z: 0 } });
  assert.ok(isWalkable(scene, relocated.x, relocated.z));
});
