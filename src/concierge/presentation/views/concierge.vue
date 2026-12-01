<script setup>
import { computed, reactive, ref, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import { ConciergeApi } from '../../infrastructure/concierge-api.js';
import { agentRequest, validAgentMessage, agentExchange, AGENT_MAX_LENGTH } from '../../domain/chat-message.js';
import { useRequest } from '../../../shared/application/use-request.js';
import { useFormat } from '../../../shared/application/use-format.js';
import RequestState from '../../../shared/presentation/components/request-state.vue';
import RoomOffer from '../../../shared/presentation/components/room-offer.vue';

// Agente conversacional: el usuario escribe libremente; el backend pregunta lo que falta
// o busca (y vuelve a buscar) según lo que responda. No hay formulario de preferencias.
const { t } = useI18n(), api = new ConciergeApi(), { money } = useFormat();
const { loading, error, run } = useRequest();
const suggestions = ['forTwo', 'budget', 'amenities', 'explore', 'plan'];
const message = ref(''), invalid = ref(false), exchanges = ref([]), criteria = ref(null), thread = ref(null), composer = ref(null);

const understood = computed(() => {
  const c = criteria.value;
  if (!c) return [];
  const rows = [];
  if (c.district) rows.push([t('fields.district'), c.district]);
  if (c.checkIn) rows.push([t('fields.checkIn'), c.checkIn]);
  if (c.checkOut) rows.push([t('fields.checkOut'), c.checkOut]);
  if (c.guests) rows.push([t('fields.guests'), String(c.guests)]);
  if (c.budgetTotal) rows.push([t('fields.budgetTotal'), money(c.budgetTotal, 'USD')]);
  if (c.maxNightlyPrice) rows.push([t('concierge.maxNightly'), money(c.maxNightlyPrice, 'USD')]);
  if (c.bedType) rows.push([t('concierge.bed'), c.bedType]);
  if (c.minAreaM2) rows.push([t('concierge.area'), c.minAreaM2 + ' m²']);
  if (c.amenities?.length) rows.push([t('concierge.amenities'), c.amenities.join(', ')]);
  return rows;
});

async function scrollToLatest() {
  await nextTick();
  if (thread.value) thread.value.scrollTop = thread.value.scrollHeight;
}
async function send() {
  if (loading.value) return;
  invalid.value = !validAgentMessage(message.value);
  if (invalid.value) return;
  const text = message.value.trim();
  const body = agentRequest(text, exchanges.value, criteria.value);
  const turn = reactive({ id: crypto.randomUUID(), message: text, pending: true, failed: false });
  exchanges.value.push(turn);
  message.value = '';
  scrollToLatest();
  const response = await run(() => api.chat(body));
  turn.pending = false;
  if (response) {
    Object.assign(turn, agentExchange(text, response));
    criteria.value = turn.criteria;
  } else turn.failed = true;
  await scrollToLatest();
  composer.value?.focus();
}
function chooseSuggestion(key) {
  message.value = t('concierge.prompts.' + key);
  composer.value?.focus();
}
function handleEnter(event) {
  if (event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!loading.value && message.value.trim()) event.target.form.requestSubmit();
}
function recover(turn) {
  message.value = turn.message;
  exchanges.value = exchanges.value.filter(x => x !== turn);
  composer.value?.focus();
}
function clear() { if (!loading.value) { exchanges.value = []; criteria.value = null; error.value = null; } }
</script>
<template>
  <section class="ai-page">
    <div class="feature-heading">
      <span class="tech-badge">IA / AI</span><h1>{{ t('nav.concierge') }}</h1><p>{{ t('concierge.description') }}</p>
    </div>
    <div class="chat-layout">
      <aside class="card preferences">
        <h2>{{ t('concierge.understood') }}</h2>
        <p v-if="!understood.length" class="muted">{{ t('concierge.understoodEmpty') }}</p>
        <dl v-else class="agent-criteria">
          <template v-for="[label, value] in understood" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></template>
        </dl>
        <small>{{ t('concierge.independent') }}</small>
      </aside>
      <div class="chat-panel card">
        <div class="heading"><h2>{{ t('concierge.conversation') }}</h2><button class="secondary" :disabled="loading || !exchanges.length" @click="clear">{{ t('concierge.clear') }}</button></div>
        <div ref="thread" class="chat-thread" role="log" :aria-label="t('concierge.conversation')" aria-live="polite" :aria-busy="loading">
          <div v-if="!exchanges.length" class="chat-welcome">
            <i class="pi pi-sparkles" aria-hidden="true" /><h3>{{ t('concierge.welcome') }}</h3><p>{{ t('concierge.suggestion') }}</p>
            <div class="chat-suggestions">
              <button v-for="key in suggestions" :key="key" type="button" class="secondary" @click="chooseSuggestion(key)">
                {{ t('concierge.prompts.' + key) }}
              </button>
            </div>
          </div>
          <article v-for="turn in exchanges" :key="turn.id" class="chat-turn">
            <div class="chat-bubble user-bubble"><strong>{{ t('concierge.you') }}</strong><p>{{ turn.message }}</p></div>
            <div v-if="turn.pending" class="chat-bubble assistant-bubble" role="status">{{ t('concierge.thinking') }}</div>
            <div v-else-if="turn.failed" class="chat-bubble assistant-bubble">
              <p>{{ t('concierge.failed') }}</p><button class="secondary" :disabled="loading" @click="recover(turn)">{{ t('concierge.recover') }}</button>
            </div>
            <div v-else class="assistant-answer">
              <div class="chat-bubble assistant-bubble"><strong>{{ t('nav.concierge') }}</strong><p>{{ turn.text }}</p>
                <details v-if="turn.steps.length" class="agent-steps">
                  <summary>{{ t('concierge.steps', { n: turn.steps.length }) }}</summary>
                  <ol><li v-for="(step, i) in turn.steps" :key="i">{{ step.summary }}</li></ol>
                </details>
                <span v-if="turn.fallbackUsed" class="fallback-label">{{ t('concierge.fallback') }}</span>
                <span v-else class="tech-badge">{{ t('concierge.aiAssisted') }}</span>
              </div>
              <div v-if="turn.offers.length" class="cards chat-offers"><room-offer v-for="offer in turn.offers" :key="offer.roomId" :room="offer" :dates="turn.dates" /></div>
            </div>
          </article>
        </div>
        <request-state :error="error" />
        <form id="concierge-chat" class="chat-composer" @submit.prevent="send">
          <label for="message">{{ t('fields.message') }}</label>
          <textarea id="message" ref="composer" v-model="message" required :maxlength="AGENT_MAX_LENGTH" @keydown.enter="handleEnter" :placeholder="t('concierge.placeholder')" :disabled="loading" />
          <div class="composer-actions"><small>{{ message.length }}/{{ AGENT_MAX_LENGTH }}</small><button :disabled="loading || !message.trim()">{{ t(loading ? 'concierge.thinking' : 'common.send') }} <i class="pi pi-send" aria-hidden="true" /></button></div>
          <p v-if="invalid" role="alert" class="notice error">{{ t('validation.conciergeAgent') }}</p>
        </form>
      </div>
    </div>
  </section>
</template>
