import { Group, MathUtils } from 'three';

export function createRoomXR(stage, spawn, settings, onEnd) {
  const manager = stage.renderer.xr;
  const rig = new Group();
  let session, pending, closed = false;
  stage.scene.add(rig);

  function restore() {
    manager.removeEventListener('sessionend', restore);
    stage.renderer.setAnimationLoop(null);
    rig.remove(stage.camera);
    stage.scene.remove(rig);
    manager.enabled = false;
    onEnd();
  }

  async function start() {
    const referenceSpace = settings?.referenceSpace ?? 'local-floor';
    session = await navigator.xr.requestSession('immersive-vr', {
      requiredFeatures: settings?.requiredFeatures ?? [referenceSpace],
      optionalFeatures: settings?.optionalFeatures ?? [],
    });
    if (closed) { await session.end(); return; }
    rig.position.set(spawn.x, 0, spawn.z);
    rig.rotation.y = MathUtils.degToRad(spawn.yawDeg);
    stage.camera.position.set(0, 0, 0);
    stage.camera.rotation.set(0, 0, 0);
    stage.camera.updateMatrixWorld(true);
    rig.add(stage.camera);
    manager.enabled = true;
    manager.setReferenceSpaceType(referenceSpace);
    manager.addEventListener('sessionend', restore);
    try {
      await manager.setSession(session);
      if (closed || !manager.isPresenting) return;
      stage.renderer.setAnimationLoop(stage.render);
    } catch (error) {
      await session.end().catch(() => {});
      if (stage.camera.parent === rig) restore();
      throw error;
    }
  }

  return {
    start() {
      pending = start();
      return pending;
    },
    async end() { await session?.end(); },
    async dispose() {
      closed = true;
      manager.removeEventListener('sessionend', restore);
      await pending?.catch(() => {});
      await session?.end().catch(() => {});
      stage.renderer.setAnimationLoop(null);
      rig.remove(stage.camera);
      stage.scene.remove(rig);
    },
  };
}
