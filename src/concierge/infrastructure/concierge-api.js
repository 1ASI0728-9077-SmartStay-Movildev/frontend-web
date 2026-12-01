import { BaseApi } from '../../shared/infrastructure/base-api.js';
export class ConciergeApi extends BaseApi {
  send(body) { return this.http.post('/concierge/messages', body, { public: true }); }
  // Agente conversacional: historial + criterios previos -> respuesta, ofertas, criterios y pasos.
  chat(body) { return this.http.post('/concierge/chat', body, { public: true, timeout: 90000 }); }
}
