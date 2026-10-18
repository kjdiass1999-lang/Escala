import { cleanText, truncate } from '../actions/catalog.js';
import { SEARCH_PROMPT, VIDEO_SEARCH_PROMPT } from '../claude/prompts.js';
import { addUsage, emptyUsage } from '../claude/client.js';

const MAX_RESULTS = 5;
const MAX_SUMMARY = 600;
const MAX_CONTINUATIONS = 3;

const SEARCH_ERRORS = {
  too_many_requests: 'O limite de pesquisas foi atingido. Tente daqui a pouco.',
  max_uses_exceeded: 'A pesquisa precisou de mais buscas do que o permitido.',
  query_too_long: 'A consulta ficou longa demais.',
  invalid_tool_input: 'A consulta de pesquisa era inválida.',
  unavailable: 'O serviço de pesquisa está indisponível no momento.',
};

export function searchErrorMessage(code) {
  return SEARCH_ERRORS[code] ?? 'A pesquisa falhou.';
}

// Aceita só URLs http/https; qualquer outra coisa (javascript:, data:, ...) é descartada.
export function safeUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function domainAllowed(hostname, allowedDomains) {
  if (!allowedDomains || allowedDomains.length === 0) return true;
  return allowedDomains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

function cleanSummary(text) {
  const plain = cleanText(text.replace(/[*_#`>]+/g, ' '));
  return plain ? truncate(plain, MAX_SUMMARY) : null;
}

// Extrai resumo e fontes da resposta da ferramenta de busca. As fontes citadas no texto vêm
// primeiro; depois os demais resultados. Tudo é validado antes de chegar às telas.
export function extractSearchResults(blocks, { allowedDomains = null, maxResults = MAX_RESULTS } = {}) {
  const cited = [];
  const found = [];
  let lastResultIndex = -1;
  let errorCode = null;

  blocks.forEach((block, index) => {
    if (block.type !== 'web_search_tool_result') return;
    lastResultIndex = index;
    if (Array.isArray(block.content)) {
      for (const item of block.content) {
        if (item.type === 'web_search_result') found.push({ url: item.url, title: item.title, pageAge: item.page_age });
      }
    } else if (block.content?.error_code) {
      errorCode = block.content.error_code;
    }
  });

  // O texto antes da última busca costuma ser só "vou pesquisar..."; o resumo é o que vem depois.
  let textBlocks = blocks.filter((block, index) => block.type === 'text' && index > lastResultIndex);
  if (textBlocks.length === 0) textBlocks = blocks.filter((block) => block.type === 'text');
  for (const block of textBlocks) {
    for (const citation of block.citations ?? []) {
      if (citation.type === 'web_search_result_location') cited.push({ url: citation.url, title: citation.title });
    }
  }

  const seen = new Set();
  const results = [];
  for (const item of [...cited, ...found]) {
    const url = safeUrl(item.url);
    if (!url) continue;
    const hostname = url.hostname.toLowerCase();
    if (!domainAllowed(hostname, allowedDomains)) continue;
    const key = `${hostname}${url.pathname}${url.search}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const domain = hostname.replace(/^www\./, '');
    results.push({
      title: truncate(cleanText(item.title ?? '') || domain, 200),
      url: url.href,
      domain,
      pageAge: typeof item.pageAge === 'string' ? truncate(cleanText(item.pageAge), 40) : null,
    });
    if (results.length >= maxResults) break;
  }

  return {
    summary: cleanSummary(textBlocks.map((block) => block.text ?? '').join(' ')),
    results,
    errorCode: results.length === 0 ? errorCode : null,
  };
}

function disabledSearch(reason) {
  return {
    available: false,
    unavailableReason: reason,
    async search() {
      throw new Error(reason);
    },
  };
}

export function createClaudeSearch({ claude, config }) {
  if (config.interpreter === 'demo') return disabledSearch('A pesquisa não funciona no modo demonstração.');
  if (!config.searchEnabled) return disabledSearch('A pesquisa web está desativada (SEARCH_ENABLED=false).');

  return {
    available: true,
    unavailableReason: null,
    async search({ query, kind }) {
      const video = kind === 'video';
      const tool = {
        type: config.webSearchTool,
        name: 'web_search',
        max_uses: config.searchMaxUses,
        user_location: { type: 'approximate', country: config.searchCountry, timezone: config.timezone },
      };
      if (video) tool.allowed_domains = config.videoSearchDomains;

      const params = {
        model: config.claudeModel,
        max_tokens: 4096,
        system: video ? VIDEO_SEARCH_PROMPT : SEARCH_PROMPT,
        tools: [tool],
        output_config: { effort: config.claudeEffort },
        messages: [{ role: 'user', content: `Pedido de pesquisa: ${query}` }],
      };

      let usage = emptyUsage();
      let searches = 0;
      let response;
      const blocks = [];
      try {
        // Turnos longos de ferramentas do servidor podem voltar com pause_turn: reenviamos o
        // turno pausado, sem mudanças, para a API continuar de onde parou.
        for (let attempt = 0; attempt < MAX_CONTINUATIONS; attempt += 1) {
          response = await claude.createMessage(params, { timeout: config.searchTimeoutMs });
          usage = addUsage(usage, response.usage);
          searches += response.usage?.server_tool_use?.web_search_requests ?? 0;
          blocks.push(...response.content);
          if (response.stop_reason !== 'pause_turn') break;
          params.messages = [...params.messages, { role: 'assistant', content: response.content }];
        }
      } catch (err) {
        throw Object.assign(err, { usage, searches, model: response?.model ?? config.claudeModel });
      }

      const meta = { usage, searches, model: response.model };
      if (response.stop_reason === 'refusal') {
        return { summary: null, results: [], refused: true, errorCode: null, ...meta };
      }
      const extracted = extractSearchResults(blocks, { allowedDomains: video ? config.videoSearchDomains : null });
      return { ...extracted, refused: false, ...meta };
    },
  };
}
