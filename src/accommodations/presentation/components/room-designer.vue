<script setup>
import { defineAsyncComponent, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { AccommodationsApi } from '../../infrastructure/accommodations-api.js';
import { useRequest } from '../../../shared/application/use-request.js';
import RequestState from '../../../shared/presentation/components/request-state.vue';
import RoomPositionFields from './room-position-fields.vue';

const RoomViewer = defineAsyncComponent(() => import('./room-viewer.vue'));
const PanoramaViewer = defineAsyncComponent(() => import('./panorama-viewer.vue'));
const props = defineProps({ roomId: { type: Number, required: true } });
defineEmits(['close']);
const { t } = useI18n(), api = new AccommodationsApi();
const load = useRequest(), catalog = useRequest(), action = useRequest();
const draft = ref(null), result = ref(null), status = ref(''), previewKey = ref(0), view = ref('scene');
const walls = ['N', 'S', 'E', 'W'];
const bedToPlace = ref(0);
const position = () => ({ x: 0, y: 1.6, z: 0, yawDeg: 0 });
const numberFields = ['widthM', 'lengthM', 'heightM'];

async function reload() {
  const state = await load.run(() => api.exploration(props.roomId));
  if (!state) { draft.value = null; return; }
  const config = state.configuration;
  draft.value = {
    revision: state.revision,
    layout: state.layout,
    configuration: { spawn: config?.spawn ?? null, model: config?.model ?? null,
      startNodeId: config?.startNodeId ?? null, nodes: config?.nodes ?? [] },
  };
  result.value = state;
  action.error.value = null;
  status.value = '';
  previewKey.value++;
}
onMounted(() => {
  reload();
  catalog.run(() => api.layoutCatalog());
});
function newLayout() {
  const values = catalog.data.value;
  if (!values) return;
  draft.value.layout = { widthM: 4, lengthM: 5, heightM: 2.7,
    floor: values.floors[0], wallColor: '#efe9df',
    door: { wall: 'S', offset: 1, width: .9 }, windows: [], beds: [] };
  addBed();
  addWindow();
}
function addBed() {
  draft.value.layout.beds.push({ type: catalog.data.value.beds[0].type, x: 2, z: 2, rotationDeg: 0 });
}
function placeBed(event) {
  const layout = draft.value.layout, bed = layout.beds[bedToPlace.value];
  if (!bed) return;
  const bounds = event.currentTarget.getBoundingClientRect();
  bed.x = Math.round((event.clientX - bounds.left) / bounds.width * layout.widthM * 100) / 100;
  bed.z = Math.round((event.clientY - bounds.top) / bounds.height * layout.lengthM * 100) / 100;
}
function addWindow() { draft.value.layout.windows.push({ wall: 'N', offset: 1, width: 1 }); }
function nodes() { return draft.value.configuration.nodes; }
function addScene() {
  let suffix = 1;
  while (nodes().some(node => node.id === 'scene-' + suffix)) suffix++;
  const id = 'scene-' + suffix;
  nodes().push({ id, name: t('designer.scene') + ' ' + suffix, panorama: null, viewpoint: position(), links: [] });
  draft.value.configuration.startNodeId ||= id;
}
function removeScene(index) {
  const [removed] = nodes().splice(index, 1);
  for (const node of nodes()) node.links = node.links.filter(link => link.nodeId !== removed.id);
  if (draft.value.configuration.startNodeId === removed.id)
    draft.value.configuration.startNodeId = nodes()[0]?.id ?? null;
}
function addLink(node) {
  const other = nodes().find(candidate => candidate.id !== node.id && !node.links.some(link => link.nodeId === candidate.id));
  if (other) node.links.push({ nodeId: other.id, yaw: 0, pitch: 0 });
}
function setPhoto(node, value) {
  node.panorama = value.trim() || null;
  node.viewpoint = node.panorama ? null : node.viewpoint ?? position();
}
function adoptTour() {
  const tour = result.value?.tour;
  if (!tour?.nodes?.length) return;
  draft.value.configuration.startNodeId = tour.startNodeId;
  draft.value.configuration.nodes = structuredClone(JSON.parse(JSON.stringify(tour.nodes)));
}
async function submit(save) {
  status.value = '';
  const payload = JSON.parse(JSON.stringify(draft.value));
  const config = payload.configuration;
  if (!config.spawn && !config.model && !config.nodes.length) payload.configuration = null;
  const response = await action.run(() => save
    ? api.saveExploration(props.roomId, payload) : api.previewExploration(props.roomId, payload));
  if (!response) return;
  result.value = response;
  previewKey.value++;
  if (save) draft.value.revision = response.revision;
  status.value = t(save ? 'designer.saved' : 'designer.validated');
}
</script>

<template>
  <section class="room-designer">
    <header class="heading">
      <h2>{{ t('designer.open') }} · #{{ roomId }}</h2>
      <button type="button" class="secondary" @click="$emit('close')">{{ t('common.back') }}</button>
    </header>
    <request-state :loading="load.loading.value || catalog.loading.value" :error="load.error.value || catalog.error.value" />
    <button v-if="load.error.value" type="button" @click="reload">{{ t('common.refresh') }}</button>
    <template v-if="draft && catalog.data.value">
      <button v-if="!draft.layout" type="button" @click="newLayout">{{ t('designer.newLayout') }}</button>
      <template v-else>
        <div class="room-designer-grid">
          <form @submit.prevent="submit(false)">
            <fieldset :disabled="action.loading.value || load.loading.value">
              <legend>{{ t('designer.layout') }}</legend>
              <p>{{ t('designer.layoutCoordinates') }}</p>
              <div class="room-designer-fields">
                <label v-for="key in numberFields" :key="key">{{ t('designer.' + key) }}
                  <input v-model.number="draft.layout[key]" required type="number" step="any">
                </label>
                <label>{{ t('designer.floor') }}
                  <select v-model="draft.layout.floor"><option v-for="floor in catalog.data.value.floors" :key="floor">{{ floor }}</option></select>
                </label>
                <label>{{ t('designer.wallColor') }}<input v-model="draft.layout.wallColor" type="color"></label>
              </div>
              <fieldset v-for="([name, list]) in [['door', [draft.layout.door]], ['windows', draft.layout.windows]]" :key="name">
                <legend>{{ t('designer.' + name) }}</legend>
                <div v-for="(opening, index) in list" :key="index" class="room-designer-fields">
                  <label>{{ t('designer.wall') }}
                    <select v-model="opening.wall"><option v-for="wall in walls" :key="wall">{{ wall }}</option></select>
                  </label>
                  <label>{{ t('designer.offset') }}<input v-model.number="opening.offset" required type="number" step="any"></label>
                  <label>{{ t('designer.widthM') }}<input v-model.number="opening.width" required type="number" step="any"></label>
                  <button v-if="name === 'windows'" type="button" class="secondary" @click="list.splice(index, 1)">{{ t('designer.remove') }}</button>
                </div>
                <button v-if="name === 'windows'" type="button" class="secondary" :disabled="list.length >= catalog.data.value.maxWindows" @click="addWindow">{{ t('designer.addWindow') }}</button>
              </fieldset>
              <fieldset>
                <legend>{{ t('designer.beds') }}</legend>
                <div v-for="(bed, index) in draft.layout.beds" :key="index" class="room-designer-fields">
                  <label>{{ t('designer.bed') }}<select v-model="bed.type"><option v-for="item in catalog.data.value.beds" :key="item.type" :value="item.type">{{ item.label }}</option></select></label>
                  <label>X (m)<input v-model.number="bed.x" required type="number" step="any"></label>
                  <label>Z (m)<input v-model.number="bed.z" required type="number" step="any"></label>
                  <label>{{ t('designer.yawDeg') }}<select v-model.number="bed.rotationDeg"><option v-for="angle in [0,90,180,270]" :key="angle">{{ angle }}</option></select></label>
                  <button type="button" class="secondary" @click="draft.layout.beds.splice(index, 1)">{{ t('designer.remove') }}</button>
                </div>
                <button type="button" class="secondary" :disabled="draft.layout.beds.length >= catalog.data.value.maxBeds" @click="addBed">{{ t('designer.addBed') }}</button>
                <template v-if="draft.layout.beds.length">
                  <label>{{ t('designer.placeBed') }}
                    <select v-model.number="bedToPlace"><option v-for="(bed, i) in draft.layout.beds" :key="i" :value="i">{{ i + 1 }} · {{ bed.type }}</option></select>
                  </label>
                  <div class="room-plan" aria-hidden="true" @click="placeBed">
                    <span v-for="(bed, i) in draft.layout.beds" :key="i" :class="{ active: bedToPlace === i }"
                      :style="{ left: 100 * bed.x / draft.layout.widthM + '%', top: 100 * bed.z / draft.layout.lengthM + '%' }">{{ i + 1 }}</span>
                  </div>
                </template>
              </fieldset>
            </fieldset>
            <fieldset :disabled="action.loading.value || load.loading.value">
              <legend>{{ t('designer.tour') }}</legend>
              <p>{{ t('designer.sceneCoordinates') }}</p>
              <label><input type="checkbox" :checked="!!draft.configuration.spawn" @change="draft.configuration.spawn = $event.target.checked ? position() : null"> {{ t('designer.customSpawn') }}</label>
              <room-position-fields v-if="draft.configuration.spawn" :point="draft.configuration.spawn" />
              <label><input type="checkbox" :checked="!!draft.configuration.model" @change="draft.configuration.model = $event.target.checked ? { path: '', scale: 1, placement: { ...position(), y: 0 } } : null"> {{ t('designer.model') }}</label>
              <template v-if="draft.configuration.model">
                <label>{{ t('designer.assetPath') }}<input v-model.trim="draft.configuration.model.path" placeholder="/tours/room/model.glb" required></label>
                <label>{{ t('designer.scale') }}<input v-model.number="draft.configuration.model.scale" required type="number" min=".01" max="10" step="any"></label>
                <room-position-fields :point="draft.configuration.model.placement" />
              </template>
              <button v-if="!nodes().length && result?.tour?.nodes?.length" type="button" class="secondary" @click="adoptTour">{{ t('designer.copyTour') }}</button>
              <label v-if="nodes().length">{{ t('designer.start') }}
                <select v-model="draft.configuration.startNodeId"><option v-for="node in nodes()" :key="node.id" :value="node.id">{{ node.name }}</option></select>
              </label>
              <fieldset v-for="(node, index) in nodes()" :key="node.id">
                <legend>{{ t('designer.scene') }} · {{ node.id }}</legend>
                <label>{{ t('designer.name') }}<input v-model.trim="node.name" required maxlength="100"></label>
                <label>{{ t('designer.photo') }}<input :value="node.panorama" placeholder="/tours/room/entry.jpg" @input="setPhoto(node, $event.target.value)"></label>
                <room-position-fields v-if="node.viewpoint" :point="node.viewpoint" />
                <div v-for="(link, linkIndex) in node.links" :key="linkIndex" class="room-designer-fields">
                  <label>{{ t('designer.target') }}
                    <select v-model="link.nodeId"><option v-for="other in nodes().filter(item => item.id !== node.id)" :key="other.id" :value="other.id">{{ other.name }}</option></select>
                  </label>
                  <label>{{ t('designer.yawRad') }}<input v-model.number="link.yaw" required type="number" step="any"></label>
                  <label>{{ t('designer.pitchRad') }}<input v-model.number="link.pitch" required type="number" step="any"></label>
                  <button type="button" class="secondary" @click="node.links.splice(linkIndex, 1)">{{ t('designer.remove') }}</button>
                </div>
                <button type="button" class="secondary" :disabled="node.links.length >= nodes().length - 1" @click="addLink(node)">{{ t('designer.addHotspot') }}</button>
                <button type="button" class="secondary" @click="removeScene(index)">{{ t('designer.removeScene') }}</button>
              </fieldset>
              <button type="button" class="secondary" :disabled="nodes().length >= 20" @click="addScene">{{ t('designer.addScene') }}</button>
            </fieldset>
            <div class="toolbar">
              <button :disabled="action.loading.value" type="submit">{{ t('designer.preview') }}</button>
              <button :disabled="action.loading.value" type="button" @click="event => event.currentTarget.form.reportValidity() && submit(true)">{{ t('designer.save') }}</button>
              <button v-if="action.error.value?.status === 409" type="button" class="secondary" @click="reload">{{ t('common.refresh') }}</button>
            </div>
            <request-state :loading="action.loading.value" :error="action.error.value" />
            <p v-if="status" role="status">{{ status }}</p>
          </form>
          <div class="room-designer-preview">
            <div class="toolbar">
              <button :aria-pressed="view === 'scene'" type="button" class="secondary" @click="view = 'scene'">3D</button>
              <button :aria-pressed="view === 'tour'" :disabled="!result?.tour" type="button" class="secondary" @click="view = 'tour'">360°</button>
            </div>
            <room-viewer v-if="view === 'scene' && result?.scene" :key="previewKey" :scene-data="result.scene" />
            <panorama-viewer v-else-if="view === 'tour' && result?.tour" :key="previewKey" :scene-data="result.scene" :tour="result.tour" />
          </div>
        </div>
      </template>
    </template>
  </section>
</template>
