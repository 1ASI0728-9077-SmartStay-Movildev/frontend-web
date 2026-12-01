<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';
import { attachRoomModel } from '../graphics/room-model.js';
import ViewerFullscreen from './viewer-fullscreen.vue';
import * as THREE from 'three';
import { buildRoom, updateCutaway } from '../graphics/room-scene.js';
import { createStage } from '../graphics/viewer-stage.js';
import { panoramaUrl } from '../../domain/room-scene.js';

const props = defineProps({ tour: { type: Object, required: true }, sceneData: Object });
const { t } = useI18n();
const modelError = ref(false);
const shell = ref(null), host = ref(null), loading = ref(false), error = ref(''), selected = ref('');
const rendered = props.tour.source === 'rendered-layout';
const hotspots = ref([]);
const node = computed(() => props.tour.nodes?.find(item => item.id === selected.value));
let stage, sphere, transition, pinchDistance = 0, request = 0, disposed = false;
const point = new THREE.Vector3(), direction = new THREE.Vector3();

function projectHotspots() {
  stage.camera.updateMatrixWorld();
  stage.camera.getWorldDirection(direction);
  const visible = [];
  const { clientWidth, clientHeight } = host.value;
  for (const link of node.value?.links || []) {
    const { yaw, pitch } = link;
    point.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    if (point.dot(direction) <= .01) continue;
    point.add(stage.camera.position).project(stage.camera);
    const x = (point.x + 1) * clientWidth / 2;
    const y = (1 - point.y) * clientHeight / 2;
    if (x < 24 || y < 24 || x > clientWidth - 24 || y > clientHeight - 24) continue;
    if (visible.some(spot => Math.hypot(x - spot.x, y - spot.y) < 48)) continue;
    visible.push({ id: link.nodeId, x, y });
  }
  hotspots.value = visible;
}
function fadeIn() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !host.value.animate) return;
  transition?.cancel();
  transition = host.value.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 390, easing: 'ease-out' });
}
function nameOf(id) { return props.tour.nodes.find(item => item.id === id)?.name || id; }
const origin = new URL(import.meta.env.VITE_MOVILDEV_API_URL).origin;
async function load(id) {
  const current = ++request;
  selected.value = id; loading.value = true; error.value = '';
  // Never display a previous panorama under the new node's name.
  if (sphere) { stage.scene.remove(sphere); sphere.geometry.dispose(); sphere.material.map?.dispose(); sphere.material.dispose(); sphere = null; stage.render(); }
  try {
    if (rendered) {
      if (!node.value?.viewpoint) throw new Error('invalidTour');
      reset();
      fadeIn();
      return;
    }
    const url = panoramaUrl(node.value.panorama, origin);
    const texture = await new THREE.TextureLoader().loadAsync(url);
    if (disposed || current !== request) { texture.dispose(); return; }
    texture.colorSpace = THREE.SRGBColorSpace;
    const geometry = new THREE.SphereGeometry(20, 64, 32);
    geometry.scale(-1, 1, 1);
    sphere = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture }));
    stage.scene.add(sphere);
    reset();
    fadeIn();
  } catch { if (!disposed && current === request) error.value = 'textureError'; }
  finally { if (!disposed && current === request) loading.value = false; }
}
function reset() {
  if (!stage) return;
  const view = node.value?.viewpoint;
  if (rendered && view) {
    const yaw = THREE.MathUtils.degToRad(view.yawDeg);
    stage.camera.position.set(view.x, view.y, view.z);
    stage.controls.target.set(view.x - Math.sin(yaw) * .01, view.y, view.z - Math.cos(yaw) * .01);
  } else {
    const yaw = THREE.MathUtils.degToRad(view?.yawDeg ?? 0);
    stage.camera.position.set(Math.sin(yaw) * .01, 0, Math.cos(yaw) * .01);
    stage.controls.target.set(0, 0, 0);
  }
  stage.camera.fov = 70;
  stage.camera.updateProjectionMatrix();
  stage.controls.update();
  stage.render();
}
function zoom(amount) {
  stage.camera.fov = THREE.MathUtils.clamp(stage.camera.fov + amount, 30, 100);
  stage.camera.updateProjectionMatrix();
  stage.render();
}
function pinch(event) {
  const [a, b] = event.touches;
  if (!a || !b || event.touches.length !== 2) { pinchDistance = 0; return; }
  const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  if (pinchDistance && distance && !loading.value && !error.value)
    zoom(stage.camera.fov * (pinchDistance / distance - 1));
  pinchDistance = distance;
}
onMounted(() => {
  if (!props.tour.nodes?.length || !props.tour.nodes.some(item => item.id === props.tour.startNodeId)) {
    error.value = 'invalidTour'; return;
  }
  try {
    stage = createStage(host.value, { panorama: !rendered, onLost: () => { error.value = 'webgl'; } });
    stage.controls.enablePan = false;
    stage.controls.enableZoom = false;
    stage.controls.rotateSpeed = -0.4;
    stage.controls.minDistance = 0.01; stage.controls.maxDistance = 0.01;
    if (rendered) {
      const walls = buildRoom(stage.scene, props.sceneData);
      updateCutaway(walls, stage.camera, true);
      attachRoomModel(stage, props.sceneData, () => disposed).catch(() => { if (!disposed) modelError.value = true; });
    }
    stage.beforeRender = projectHotspots;
    stage.resize();
    load(props.tour.startNodeId);
  } catch { stage?.dispose(); error.value = 'webgl'; }
});
onBeforeUnmount(() => { disposed = true; request++; transition?.cancel(); stage?.dispose(); });
</script>
<template>
  <div ref="shell" class="viewer-shell">
    <div class="viewer-toolbar">
      <span class="tech-badge">360°</span>
      <label for="tour-node">{{ t('explore.location') }}</label>
      <select id="tour-node" :value="selected" :disabled="loading || !stage" @change="load($event.target.value)">
        <option v-for="item in tour.nodes" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
      <button class="secondary" :disabled="!!error || loading" :aria-label="t('explore.zoomIn')" @click="zoom(-10)">+</button>
      <button class="secondary" :disabled="!!error || loading" :aria-label="t('explore.zoomOut')" @click="zoom(10)">−</button>
      <button class="secondary" :disabled="!!error || loading" @click="reset">{{ t('explore.reset') }}</button>
      <viewer-fullscreen :target="error ? null : shell" />
    </div>
    <p v-if="loading" role="status" class="notice">{{ t('common.loading') }}</p>
    <div v-if="error" class="notice error" role="alert">
      <p>{{ t('explore.' + error) }}</p>
      <p v-if="error === 'textureError'" class="asset-path">{{ node?.panorama }}</p>
      <button v-if="error === 'textureError'" class="secondary" @click="load(selected)">{{ t('common.refresh') }}</button>
    </div>
    <p v-if="rendered" class="viewer-help">{{ t('explore.illustrativeTour') }}</p>
    <p v-if="modelError" class="notice error" role="status">{{ t('explore.modelError') }}</p>
    <div v-show="!error" class="panorama-stage">
      <div ref="host" class="scene-host" role="region" :aria-label="t('explore.tour')"
        @touchstart.passive="pinch" @touchmove.passive="pinch" @touchend.passive="pinch" @touchcancel.passive="pinch" />
      <button v-for="spot in loading ? [] : hotspots" :key="spot.id" type="button" class="tour-hotspot"
        :style="{ left: spot.x + 'px', top: spot.y + 'px' }" :aria-label="nameOf(spot.id)" :title="nameOf(spot.id)" @click="load(spot.id)">
        <span aria-hidden="true">⌖</span>
      </button>
    </div>
    <div v-if="node?.links?.length" class="toolbar">
      <button v-for="link in node.links" :key="link.nodeId" class="secondary" :disabled="loading" @click="load(link.nodeId)">
        {{ nameOf(link.nodeId) }} →
      </button>
    </div>
    <small>{{ t('explore.panoramaControls') }}</small>
  </div>
</template>
