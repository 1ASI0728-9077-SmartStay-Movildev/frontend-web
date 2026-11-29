<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { IamApi } from '../../infrastructure/iam-api.js';
import { useRequest } from '../../../shared/application/use-request.js';
import RequestState from '../../../shared/presentation/components/request-state.vue';

const { t } = useI18n(), api = new IamApi();
const { error, loading, run } = useRequest();
const username = ref(''), password = ref(''), confirmation = ref('');
const mismatch = ref(false), registered = ref(false);

async function submit() {
  if (loading.value || registered.value) return;
  mismatch.value = password.value !== confirmation.value;
  if (mismatch.value) return;
  const result = await run(() => api.signUp({ username: username.value, password: password.value }));
  password.value = '';
  confirmation.value = '';
  registered.value = !!result;
}
</script>

<template>
  <section class="card login-card">
    <h1>{{ t('auth.register') }}</h1>
    <p>{{ t('auth.registerDescription') }}</p>
    <p v-if="registered" role="status" class="notice">{{ t('auth.registerSuccess') }}</p>
    <form v-else @submit.prevent="submit">
      <label for="register-username">{{ t('fields.username') }}</label>
      <input id="register-username" v-model="username" autocomplete="username" required
        minlength="3" maxlength="100" pattern="[a-zA-Z0-9_.@]+" :disabled="loading" />
      <label for="register-password">{{ t('fields.password') }}</label>
      <input id="register-password" v-model="password" type="password" autocomplete="new-password"
        required minlength="6" :disabled="loading" />
      <label for="register-confirmation">{{ t('auth.confirmPassword') }}</label>
      <input id="register-confirmation" v-model="confirmation" type="password" autocomplete="new-password"
        required minlength="6" :disabled="loading" />
      <p v-if="mismatch" class="notice error" role="alert">{{ t('auth.passwordMismatch') }}</p>
      <p v-else-if="error?.status === 409" class="notice error" role="alert">{{ t('auth.registerConflict') }}</p>
      <request-state v-else :error="error" />
      <button type="submit" :disabled="loading">{{ t(loading ? 'common.loading' : 'auth.register') }}</button>
    </form>
    <div class="toolbar"><router-link :to="{ name: 'login' }">{{ t('nav.login') }}</router-link></div>
  </section>
</template>
