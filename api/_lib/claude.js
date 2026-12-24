// Ett ställe för alla anrop till Claude: väljer modell per steg, kör vidare vid pause_turn och räknar kostnaden.
import Anthropic from '@anthropic-ai/sdk';

// Billigaste modell som räcker för varje steg (ägaren vill hålla nere kostnaden, 2026-12-18).
// Kan ändras per steg med MODEL_<STEG>, t.ex. MODEL_SKRIVA=claude-opus-5-5.
// Ägaren har en begränsad API-kredit (hobbyprojekt): Haiku överallt utom själva skrivandet.
const DEFAULTS = {
  skriva: 'claude-sonnet-5-5',    // nyhetsstjärnan och utkastet: det läsaren ser
  granska: 'claude-haiku-5-5',    // regel 6–11 mot originalet
  avstamma: 'claude-haiku-5-5',   // regel 13, webbsökning
  utreda: 'claude-haiku-5-5',     // utredning av avvikelser
  hitta: 'claude-haiku-5-5',      // bevakningen letar nyheter
  hamta: 'claude-haiku-5-5',      // hämtar källtexten
  facebook: 'claude-haiku-5-5',   // kort text till Facebook-inlägget
};
export const modelFor = (steg) => process.env[`MODEL_${steg.toUpperCase()}`] || DEFAULTS[steg];

// USD per miljon tokens (in, ut, cacheläsning) och per webbsökning.
const PRICE = {
  'claude-opus-5-5': [4, 20, 0.2],
  'claude-sonnet-5-6': [2, 10, 0.1],
  'claude-sonnet-5-5': [2, 10, 0.1],
  'claude-haiku-5-5': [0.1, 0.5, 0.01],
};
const SEARCH_USD = 0.01;
const FALLBACK_OK = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-opus-5', 'claude-fable-5-2']);

export function costOf(model, u) {
  const [i, o, c] = PRICE[model] ?? PRICE['claude-opus-5-5'];
  return ((u.input_tokens ?? 0) * i + (u.cache_creation_input_tokens ?? 0) * i * 1.25 + (u.cache_read_input_tokens ?? 0) * c + (u.output_tokens ?? 0) * o) / 1e6
    + (u.server_tool_use?.web_search_requests ?? 0) * SEARCH_USD;
}

// meter = objekt som samlar kostnaden, t.ex. sub.kostnad. Returnerar sista svaret.
export async function ask(steg, params, meter, { maxTurns = 5 } = {}) {
  const client = new Anthropic();
  const model = modelFor(steg);
  const messages = [...params.messages];
  let response, container, usd = 0, searches = 0;
  for (let i = 0; i < maxTurns; i++) {
    response = await client.beta.messages.create({
      model, max_tokens: 16000,
      ...(FALLBACK_OK.has(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
      ...params, ...(container ? { container } : {}), messages,
    });
    usd += costOf(response.model?.startsWith('claude-') && PRICE[response.model] ? response.model : model, response.usage ?? {});
    searches += response.usage?.server_tool_use?.web_search_requests ?? 0;
    if (response.container?.id) container = response.container.id;
    if (response.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: response.content });
  }
  if (meter) {
    meter.usd = Math.round(((meter.usd ?? 0) + usd) * 10000) / 10000;
    (meter.steg ??= []).push({ steg, model, usd: Math.round(usd * 10000) / 10000, searches });
  }
  if (response.stop_reason === 'refusal') throw new Error(`Claude avböjde (${response.stop_details?.category ?? 'okänd'})`);
  return response;
}

export const textOf = (response) => response.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
export const jsonTail = (text) => {
  const m = text.match(/```json\s*([\s\S]*?)```/g);
  if (!m) return null;
  return JSON.parse(m[m.length - 1].replace(/```json|```/g, ''));
};

// Dagsbudget för AI-anrop (USD). Bevakningen startar inget nytt när dagens kostnad nått taket. Ändras med AI_DAGSBUDGET_USD.
import { put, get } from '@vercel/blob';
export const DAGSBUDGET = Number(process.env.AI_DAGSBUDGET_USD) || 0.1;
const BUDGET = 'kostnad/dagar.json';
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
export async function loadSpend() {
  const r = await get(BUDGET, { access: 'private', useCache: false }).catch(() => null);
  return r && r.statusCode === 200 ? JSON.parse(await new Response(r.stream).text()) : {};
}
export async function spentToday() { return (await loadSpend())[today()] ?? 0; }
export async function addSpend(usd) {
  if (!usd) return;
  const d = await loadSpend();
  const keys = Object.keys(d).sort().slice(-60);
  const out = Object.fromEntries(keys.map((k) => [k, d[k]]));
  out[today()] = Math.round(((out[today()] ?? 0) + usd) * 10000) / 10000;
  await put(BUDGET, JSON.stringify(out), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
}
