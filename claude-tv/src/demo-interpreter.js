import { APPS, LIMITS, cleanText, validateIntent } from './actions/catalog.js';

// Interpretador por palavras-chave, sem chamar a API. Serve só para testar o caminho
// celular → servidor → TV sem gastar créditos. A interface mostra "modo demonstração".
const APP_WORDS = {
  youtube: ['youtube', 'you tube'],
  netflix: ['netflix'],
  prime_video: ['prime video', 'amazon prime', 'prime'],
  globoplay: ['globoplay', 'globo play'],
  disney_plus: ['disney plus', 'disney'],
  hbo_max: ['hbo max', 'hbo', 'max'],
  spotify: ['spotify'],
};

// Os testes de palavras usam o texto sem acentos; as consultas são extraídas do texto original.
const HELP = /\b(ajuda|socorro|comandos)\b|o que (voce|vc) (sabe|faz|pode)/;
const UNSUPPORTED = /\b(deslig\w*|volume|canal|instal\w*|desinstal\w*|apag\w*|delet\w*|configur\w*|compr\w*)\b/;
const OPEN = /\b(abr[aei]r?|coloc\w*|lig\w*|entr[ae]r?|inici\w*)\b/;
const VIDEO = /\bv[ií]deos?\b|\bclipes?\b/;
const SEARCH_PREFIX = /^(pesquis\w*|procur\w*|busc\w*|mostr\w*)\s+(sobre\s+|por\s+)?/;
const VIDEO_FILLER =
  /\b(quero|queria|ver|assistir|pesquis\w*|procur\w*|busc\w*|me|mostr\w*|uns|umas|alguns|algum|v[ií]deos?|clipes?)\b|\b(no|na|do|da)\s+youtube\b/g;

function withoutAccents(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function findApp(plain) {
  for (const [id, words] of Object.entries(APP_WORDS)) {
    if (words.some((word) => new RegExp(`\\b${word}\\b`).test(plain))) return id;
  }
  return null;
}

function videoQuery(lower) {
  return lower
    .replace(VIDEO_FILLER, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(de|sobre)\s+/, '')
    .replace(/[.!?]+$/, '')
    .slice(0, LIMITS.query)
    .trim();
}

export function interpretDemo(text) {
  const lower = cleanText(text).toLowerCase();
  const plain = withoutAccents(lower);
  let raw;

  if (HELP.test(plain)) {
    raw = { intent: 'help', speak_response: 'Posso pesquisar na web, buscar vídeos e responder perguntas.' };
  } else if (UNSUPPORTED.test(plain)) {
    raw = { intent: 'unsupported', speak_response: 'Isso o Claude TV ainda não consegue fazer.' };
  } else if (OPEN.test(plain) && findApp(plain)) {
    const appId = findApp(plain);
    raw = { intent: 'open_app', app_id: appId, speak_response: `Vou tentar abrir o ${APPS[appId]}.` };
  } else if (VIDEO.test(lower) && videoQuery(lower)) {
    const query = videoQuery(lower);
    raw = { intent: 'search_video', query, speak_response: `Vou procurar vídeos de ${query}.` };
  } else if (SEARCH_PREFIX.test(lower) && lower.replace(SEARCH_PREFIX, '').trim()) {
    const query = lower.replace(SEARCH_PREFIX, '').replace(/[.!?]+$/, '').slice(0, LIMITS.query).trim();
    raw = { intent: 'search_web', query, speak_response: `Vou pesquisar: ${query}.` };
  } else {
    raw = {
      intent: 'show_answer',
      speak_response:
        'Modo demonstração: recebi o seu comando, mas sem a API do Claude não consigo responder perguntas.',
    };
  }

  const result = validateIntent({ app_id: null, query: null, ...raw });
  if (result.ok) return result.value;
  return validateIntent({ intent: 'clarify', app_id: null, query: null, speak_response: 'Não entendi. Pode repetir?' })
    .value;
}

export function createDemoInterpreter() {
  return {
    mode: 'demo',
    async interpret(text) {
      return { intent: interpretDemo(text), usage: null, model: null };
    },
  };
}
