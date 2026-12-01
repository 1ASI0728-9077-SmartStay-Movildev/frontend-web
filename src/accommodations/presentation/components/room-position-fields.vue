<script setup>
import { useI18n } from 'vue-i18n';
defineProps({ point: { type: Object, required: true } });
const { t } = useI18n();
</script>

<template>
  <div class="room-designer-fields">
    <label v-for="axis in ['x', 'y', 'z']" :key="axis">{{ axis.toUpperCase() }} (m)
      <input v-model.number="point[axis]" required type="number" step="any">
    </label>
    <label>{{ t('designer.yawDeg') }}<input v-model.number="point.yawDeg" required type="number" min="-180" max="180" step="any"></label>
  </div>
</template>
