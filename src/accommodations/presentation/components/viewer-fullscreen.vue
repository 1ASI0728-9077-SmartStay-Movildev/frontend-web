<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({ target: { type: Object, default: null } });
const { t } = useI18n();
const supported = ref(false), active = ref(false), failed = ref(false);

function sync() {
  active.value = document.fullscreenElement === props.target && !!props.target;
}

async function toggle() {
  failed.value = false;
  try {
    if (active.value) await document.exitFullscreen();
    else await props.target.requestFullscreen();
  } catch {
    failed.value = true;
  }
}

onMounted(() => {
  supported.value = document.fullscreenEnabled;
  document.addEventListener('fullscreenchange', sync);
});
onBeforeUnmount(() => document.removeEventListener('fullscreenchange', sync));
</script>

<template>
  <button v-if="supported" type="button" class="secondary" :disabled="!target" @click="toggle">
    {{ t(active ? 'explore.exitFullscreen' : 'explore.fullscreen') }}
  </button>
  <small v-if="failed" role="alert">{{ t('explore.fullscreenError') }}</small>
</template>
