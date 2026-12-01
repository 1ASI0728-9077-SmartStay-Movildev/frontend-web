import { validStay } from '../../shared/domain/stay.js';

// Keep only fields accepted by the backend. Previous chat turns are UI-only.
export function conciergeRequest(message, preferences) {
  return {
    message: message.trim(), checkIn: preferences.checkIn, checkOut: preferences.checkOut,
    guests: Number(preferences.guests), district: preferences.district.trim(),
    budgetTotal: Number(preferences.budgetTotal), currency: 'USD',
  };
}
export function validConciergeRequest(body) {
  return body.message.length >= 1 && body.message.length <= 500 &&
    validStay(body.checkIn, body.checkOut) && Number.isInteger(body.guests) &&
    body.guests >= 1 && body.guests <= 10 && Number.isFinite(body.budgetTotal) && body.budgetTotal >= 0;
}
// ---- Agente conversacional (/concierge/chat) ----
export const AGENT_MAX_LENGTH = 1000;
const AGENT_MAX_TURNS = 20;

// Builds the history the agent needs: answered turns only (failed ones are skipped), newest last.
export function agentRequest(message, exchanges, criteria) {
  const messages = [];
  for (const turn of exchanges) {
    if (turn.pending || turn.failed) continue;
    messages.push({ role: 'user', content: turn.message });
    if (turn.text) messages.push({ role: 'assistant', content: turn.text });
  }
  messages.push({ role: 'user', content: message.trim() });
  return { messages: messages.slice(-AGENT_MAX_TURNS), criteria: criteria || null };
}
export function validAgentMessage(message) {
  const text = (message || '').trim();
  return text.length >= 1 && text.length <= AGENT_MAX_LENGTH;
}
export function agentExchange(message, response) {
  const criteria = response.criteria || null;
  const dates = criteria?.checkIn && criteria?.checkOut ? { checkIn: criteria.checkIn, checkOut: criteria.checkOut } : {};
  return {
    message,
    text: response.assistantMessage,
    offers: response.offers || [],
    steps: response.steps || [],
    fallbackUsed: !!response.fallbackUsed,
    criteria,
    dates,
  };
}

export function chatExchange(body, response) {
  return {
    message: body.message,
    text: response.assistantMessage,
    offers: response.offers || [],
    fallbackUsed: !!response.fallbackUsed,
    preferences: { ...body },
    dates: { checkIn: body.checkIn, checkOut: body.checkOut },
  };
}
