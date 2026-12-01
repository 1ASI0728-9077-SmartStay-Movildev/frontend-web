import { Box3, LoadingManager, MathUtils } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { panoramaUrl } from '../../domain/room-scene.js';
import { disposeGraphics } from './viewer-stage.js';

export async function attachRoomModel(stage, { room, model }, cancelled) {
  if (!model) return;
  const url = panoramaUrl(model.path, new URL(import.meta.env.VITE_MOVILDEV_API_URL).origin);
  const manager = new LoadingManager();
  manager.setURLModifier(resource => {
    if (resource === url || resource.startsWith('blob:') || resource.startsWith('data:')) return resource;
    // Embedded resources only. Never let a model start additional network requests.
    return 'data:application/octet-stream;base64,';
  });
  const { scene } = await new GLTFLoader(manager).loadAsync(url);
  const { x, y, z, yawDeg } = model.placement;
  scene.position.set(x, y, z);
  scene.rotation.y = MathUtils.degToRad(yawDeg);
  scene.scale.setScalar(model.scale);
  scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(scene);
  const fits = !box.isEmpty() &&
    box.min.x >= -room.widthM / 2 && box.max.x <= room.widthM / 2 &&
    box.min.z >= -room.lengthM / 2 && box.max.z <= room.lengthM / 2 &&
    box.min.y >= -.01 && box.max.y <= room.heightM;
  if (cancelled() || !fits) {
    disposeGraphics(scene);
    if (!fits && !cancelled()) throw new Error('modelBounds');
    return;
  }
  stage.scene.add(scene);
  stage.render();
}
