import { randomUUID } from 'node:crypto';
import { AppError } from '../errors.js';
import { toAppError } from '../claude/client.js';
import { searchErrorMessage } from '../search/claude-search.js';
import { APPS, HELP_EXAMPLES } from './catalog.js';

const CONFIRM_TTL_MS = 60_000;

// Executa uma intenção validada. Ações com efeito na TV ficam pendentes até o usuário
// confirmar no celular, e só são marcadas como concluídas se o adaptador confirmar.
export function createExecutor({ search, platform, clock = Date.now, confirmTtlMs = CONFIRM_TTL_MS }) {
  const pending = new Map();

  function prune() {
    const now = clock();
    for (const [id, item] of pending) if (item.expiresAt <= now) pending.delete(id);
  }

  async function runSearch(intent) {
    const kind = intent.intent === 'search_video' ? 'video' : 'web';
    if (!search.available) {
      return { status: 'unavailable', kind: 'search', message: search.unavailableReason, results: [] };
    }
    try {
      const found = await search.search({ query: intent.query, kind });
      const meta = { usage: found.usage, searches: found.searches, model: found.model };
      if (found.refused) {
        return { status: 'unsupported', kind: 'search', message: 'Não posso pesquisar isso.', results: [], ...meta };
      }
      if (found.results.length === 0 && found.errorCode) {
        return { status: 'error', kind: 'search', message: searchErrorMessage(found.errorCode), results: [], ...meta };
      }
      if (found.results.length === 0 && !found.summary) {
        return { status: 'empty', kind: 'search', message: 'A pesquisa não encontrou resultados.', results: [], ...meta };
      }
      return { status: 'ok', kind: 'search', summary: found.summary, results: found.results, ...meta };
    } catch (err) {
      const appErr = toAppError(err);
      return {
        status: 'error',
        kind: 'search',
        message: appErr.message,
        code: appErr.code,
        results: [],
        usage: err.usage,
        searches: err.searches,
        model: err.model,
        cause: appErr,
      };
    }
  }

  async function execute(intent) {
    switch (intent.intent) {
      case 'help':
        return { status: 'ok', kind: 'help', examples: [...HELP_EXAMPLES] };
      case 'show_answer':
        return { status: 'ok', kind: 'answer' };
      case 'clarify':
        return { status: 'ok', kind: 'clarify' };
      case 'unsupported':
        return { status: 'unsupported', kind: 'unsupported' };
      case 'search_web':
      case 'search_video':
        return runSearch(intent);
      case 'open_app': {
        const appName = APPS[intent.app_id];
        if (!platform.canOpenApp(intent.app_id)) {
          return {
            status: 'unsupported',
            kind: 'open_app',
            message: `Ainda não consigo abrir o ${appName}: não há ${platform.label} nesta configuração.`,
          };
        }
        prune();
        const id = randomUUID();
        pending.set(id, { id, appId: intent.app_id, query: intent.query, expiresAt: clock() + confirmTtlMs });
        return {
          status: 'needs_confirmation',
          kind: 'open_app',
          message: `Confirme no celular para abrir o ${appName}.`,
          pending: { id, description: `Abrir o ${appName} na TV?` },
        };
      }
      default:
        throw new AppError('invalid_intent', 'Intenção desconhecida.', 500);
    }
  }

  function take(id) {
    prune();
    const item = pending.get(id);
    if (!item) throw new AppError('action_expired', 'Essa ação expirou ou já foi respondida.', 404);
    pending.delete(id);
    return item;
  }

  async function confirm(id) {
    const item = take(id);
    const appName = APPS[item.appId];
    let outcome;
    try {
      outcome = await platform.openApp(item.appId, { query: item.query });
    } catch {
      outcome = { ok: false };
    }
    if (outcome?.ok === true) {
      return { status: 'ok', kind: 'open_app', message: outcome.message || `${appName} aberto.` };
    }
    return {
      status: 'error',
      kind: 'open_app',
      message: outcome?.message || `Não foi possível confirmar a abertura do ${appName}.`,
    };
  }

  function cancel(id) {
    take(id);
    return { status: 'cancelled', kind: 'open_app', message: 'Ação cancelada.' };
  }

  return { execute, confirm, cancel };
}
