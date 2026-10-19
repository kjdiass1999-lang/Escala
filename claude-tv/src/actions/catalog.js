// Catálogo fechado de intenções que o Claude pode escolher. Nada fora desta lista é executado.
export const INTENTS = Object.freeze([
  'help',
  'show_answer',
  'clarify',
  'search_web',
  'search_video',
  'open_app',
  'unsupported',
]);

// IDs internos do Claude TV, não são nomes de pacote nem deep links. Cada adaptador de
// plataforma só poderá mapear um ID para um método de abertura depois de testado no aparelho.
export const APPS = Object.freeze({
  youtube: 'YouTube',
  netflix: 'Netflix',
  prime_video: 'Prime Video',
  globoplay: 'Globoplay',
  disney_plus: 'Disney+',
  hbo_max: 'HBO Max',
  spotify: 'Spotify',
});

export const LIMITS = Object.freeze({
  responseDisplay: 400,
  responseMax: 1000,
  query: 200,
});

export const HELP_EXAMPLES = Object.freeze([
  'Pesquise as notícias de hoje',
  'Quero ver vídeos de receita de bolo de cenoura',
  'Quem foi Santos Dumont?',
  'Abra o YouTube',
  'O que você sabe fazer?',
]);

const KEYS = ['intent', 'app_id', 'query', 'speak_response'];
const NEEDS_QUERY = new Set(['search_web', 'search_video']);

// Esquema enviado em output_config.format. A API não aceita minLength/maxLength,
// por isso os tamanhos são conferidos em validateIntent.
export function intentJsonSchema() {
  return {
    type: 'object',
    properties: {
      intent: { type: 'string', enum: [...INTENTS] },
      app_id: { anyOf: [{ type: 'string', enum: Object.keys(APPS) }, { type: 'null' }] },
      query: { anyOf: [{ type: 'string' }, { type: 'null' }] },
      speak_response: { type: 'string' },
    },
    required: [...KEYS],
    additionalProperties: false,
  };
}

// Remove caracteres de controle, junta espaços e normaliza Unicode.
export function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncate(value, max) {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

// Valida a saída do modelo. Campos irrelevantes para a intenção são zerados; campos
// obrigatórios ausentes ou fora do catálogo tornam a resposta inválida.
export function validateIntent(raw) {
  const errors = [];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['a resposta não é um objeto JSON'] };
  }
  for (const key of Object.keys(raw)) {
    if (!KEYS.includes(key)) errors.push(`campo inesperado: ${key}`);
  }

  // A API não garante maiúsculas/minúsculas em valores de enum.
  const intent = typeof raw.intent === 'string' ? raw.intent.trim().toLowerCase() : '';
  if (!INTENTS.includes(intent)) errors.push(`intenção fora do catálogo: ${String(raw.intent)}`);

  let speak = '';
  if (typeof raw.speak_response !== 'string') {
    errors.push('speak_response ausente');
  } else {
    speak = cleanText(raw.speak_response);
    if (!speak) errors.push('speak_response vazio');
    if (speak.length > LIMITS.responseMax) errors.push('speak_response longo demais');
  }

  let query = null;
  if (raw.query !== null && raw.query !== undefined && typeof raw.query !== 'string') {
    errors.push('query deve ser texto ou null');
  } else if (typeof raw.query === 'string') {
    query = cleanText(raw.query) || null;
    if (query && query.length > LIMITS.query) errors.push('query longa demais');
  }

  let appId = null;
  if (raw.app_id !== null && raw.app_id !== undefined && typeof raw.app_id !== 'string') {
    errors.push('app_id deve ser texto ou null');
  } else if (typeof raw.app_id === 'string') {
    appId = raw.app_id.trim().toLowerCase() || null;
  }

  if (NEEDS_QUERY.has(intent) && !query) errors.push(`${intent} exige query`);
  if (intent === 'open_app') {
    if (!appId) errors.push('open_app exige app_id');
    else if (!Object.hasOwn(APPS, appId)) errors.push(`app fora do catálogo: ${appId}`);
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      intent,
      app_id: intent === 'open_app' ? appId : null,
      query: NEEDS_QUERY.has(intent) || intent === 'open_app' ? query : null,
      speak_response: truncate(speak, LIMITS.responseDisplay),
    },
  };
}
