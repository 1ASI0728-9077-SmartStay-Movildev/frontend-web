<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';
import { MathUtils } from 'three';
import { attachRoomModel } from '../graphics/room-model.js';
import ViewerFullscreen from './viewer-fullscreen.vue';
import { createStage } from '../graphics/viewer-stage.js';
import { buildRoom, updateCutaway } from '../graphics/room-scene.js';
import { createRoomXR } from '../graphics/viewer-xr.js';
import { validScene } from '../../domain/room-scene.js';
import { interiorSpawn, isWalkable } from '../../domain/room-navigation.js';

const props = defineProps({ sceneData: { type: Object, required: true } });
const { t } = useI18n();
const modelError = ref(false);
const shell = ref(null), host = ref(null), error = ref(''), showWalls = ref(true);
const mode = ref('orbit'), xrSupported = ref(false), xrBusy = ref(false), xrError = ref(false);
const spawn = computed(() => validScene(props.sceneData) ? interiorSpawn(props.sceneData) : null);
let stage, walls, xr, pointer, disposed = false;

function reset() {
  if (!stage) return;
  if (mode.value === 'walk' && spawn.value) {
    const { x, y, z, yawDeg } = spawn.value;
    stage.camera.position.set(x, y, z);
    stage.camera.rotation.set(0, MathUtils.degToRad(yawDeg), 0, 'YXZ');
  } else if (mode.value === 'orbit') {
    stage.controls.reset();
  }
  stage.render();
}
function selectMode(next) {
  if (!stage || xrBusy.value || mode.value === 'xr' || next === mode.value) return;
  mode.value = next;
  stage.controls.enabled = next === 'orbit';
  pointer = null;
  reset();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    stage.renderer.domElement.animate?.([{ opacity: .35 }, { opacity: 1 }], { duration: 290, easing: 'ease-out' });
  if (next === 'walk') stage.renderer.domElement.focus();
}
function move(forward, sideways) {
  const { camera } = stage;
  const angle = camera.rotation.y, step = .14;
  const x = camera.position.x + (-Math.sin(angle) * forward + Math.cos(angle) * sideways) * step;
  const z = camera.position.z + (-Math.cos(angle) * forward - Math.sin(angle) * sideways) * step;
  if (isWalkable(props.sceneData, x, z)) camera.position.set(x, camera.position.y, z);
  stage.render();
}
function look(horizontal, vertical) {
  stage.camera.rotation.y -= horizontal;
  stage.camera.rotation.x = MathUtils.clamp(stage.camera.rotation.x - vertical, -1.5, 1.5);
  stage.render();
}
function keyboard(event) {
  if (mode.value !== 'walk' || event.target !== stage.renderer.domElement) return;
  const directions = { w: [1, 0], s: [-1, 0], a: [0, -1], d: [0, 1] };
  const turns = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] };
  const motion = directions[event.key.toLowerCase()], turn = turns[event.key];
  if (!motion && !turn) return;
  event.preventDefault();
  if (motion) move(...motion);
  else look(...turn);
}
function startLook(event) {
  if (mode.value !== 'walk' || event.target !== stage.renderer.domElement || event.button !== 0) return;
  event.target.setPointerCapture(event.pointerId);
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
}
function dragLook(event) {
  if (pointer?.id !== event.pointerId) return;
  look((event.clientX - pointer.x) * .006, (event.clientY - pointer.y) * .006);
  pointer.x = event.clientX;
  pointer.y = event.clientY;
}
function stopLook(event) {
  if (pointer?.id === event.pointerId) pointer = null;
}
async function toggleXR() {
  if (mode.value === 'xr') { await xr.end().catch(() => { xrError.value = true; }); return; }
  xrBusy.value = true;
  xrError.value = false;
  const previous = mode.value;
  mode.value = 'xr';
  stage.controls.enabled = false;
  xr = createRoomXR(stage, spawn.value, props.sceneData.xr, () => {
    if (disposed) return;
    mode.value = previous;
    stage.controls.enabled = previous === 'orbit';
    reset();
    stage.resize();
  });
  try { await xr.start(); }
  catch {
    if (disposed) return;
    await xr.dispose();
    mode.value = previous;
    stage.controls.enabled = previous === 'orbit';
    xrError.value = true;
    reset();
  } finally { xrBusy.value = false; }
}
onMounted(() => {
  if (!validScene(props.sceneData)) { error.value = 'invalidScene'; return; }
  try {
    stage = createStage(host.value, { onLost: () => { error.value = 'webgl'; } });
    walls = buildRoom(stage.scene, props.sceneData);
    attachRoomModel(stage, props.sceneData, () => disposed).catch(() => { if (!disposed) modelError.value = true; });
    const room = props.sceneData.room, size = Math.max(room.widthM, room.lengthM);
    stage.camera.position.set(size * 1.15, size * 1.3, size * 1.35);
    stage.controls.target.set(0, room.heightM * .22, 0);
    stage.controls.minDistance = .5;
    stage.controls.maxDistance = size * 5;
    stage.controls.maxPolarAngle = Math.PI * .49;
    stage.controls.update();
    stage.controls.saveState();
    stage.beforeRender = () => {
      walls.visible = mode.value !== 'orbit' || showWalls.value;
      updateCutaway(walls, stage.camera, mode.value !== 'orbit');
    };
    stage.resize();
    navigator.xr?.isSessionSupported('immersive-vr').then(value => {
      if (!disposed) xrSupported.value = value;
    }).catch(() => {});
  } catch { stage?.dispose(); error.value = 'webgl'; }
});
onBeforeUnmount(() => {
  disposed = true;
  if (xr) void xr.dispose().finally(() => stage?.dispose());
  else stage?.dispose();
});
</script>

<template>
  <div ref="shell" class="viewer-shell">
    <div class="viewer-toolbar" role="group" :aria-label="t('explore.viewMode')">
      <button type="button" class="secondary" :aria-pressed="mode === 'orbit'" :disabled="!!error || mode === 'xr'" @click="selectMode('orbit')">{{ t('explore.orbit') }}</button>
      <button type="button" class="secondary" :aria-pressed="mode === 'walk'" :disabled="!!error || !spawn || mode === 'xr'" @click="selectMode('walk')">{{ t('explore.walk') }}</button>
      <button v-if="xrSupported && spawn && !error" type="button" class="secondary" :disabled="xrBusy" @click="toggleXR">{{ t(mode === 'xr' ? 'explore.exitXR' : 'explore.enterXR') }}</button>
      <template v-if="mode === 'orbit'">
        <label><input v-model="showWalls" type="checkbox" @change="stage?.render()" />{{ t('explore.walls') }}</label>
        <button type="button" class="secondary" :disabled="!!error" :aria-label="t('explore.zoomIn')" @click="stage?.controls.dollyIn(.85)">+</button>
        <button type="button" class="secondary" :disabled="!!error" :aria-label="t('explore.zoomOut')" @click="stage?.controls.dollyIn(1.18)">−</button>
      </template>
      <button type="button" class="secondary" :disabled="!!error || mode === 'xr'" @click="reset">{{ t('explore.reset') }}</button>
      <viewer-fullscreen :target="error || mode === 'xr' ? null : shell" />
    </div>
    <p v-if="error || xrError" role="alert" class="notice error">{{ t(error ? 'explore.' + error : 'explore.xrError') }}</p>
    <p v-if="modelError" class="notice error" role="status">{{ t('explore.modelError') }}</p>
    <div v-show="!error" ref="host" class="scene-host" role="region" :aria-label="t('explore.room3d')" aria-describedby="scene-help"
      @keydown="keyboard" @pointerdown="startLook" @pointermove="dragLook" @pointerup="stopLook" @pointercancel="stopLook" @lostpointercapture="stopLook" />
    <div v-if="mode === 'walk' && !error" class="walk-controls" role="group" :aria-label="t('explore.walk')">
      <button v-for="([key, label, f, s]) in [['left','←',0,-1],['forward','↑',1,0],['back','↓',-1,0],['right','→',0,1]]"
        :key="key" type="button" class="secondary" :aria-label="t('explore.move.' + key)" @click="move(f,s)">{{ label }}</button>
    </div>
    <p id="scene-help" class="viewer-help">{{ t(mode === 'walk' ? 'explore.walkHelp' : 'explore.controls') }}</p>
    <small>{{ t('explore.schematic') }}</small>
  </div>
</template>
