import Anthropic from '@anthropic-ai/sdk';
import { AppError } from '../errors.js';

export const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

// Converte erros do SDK em mensagens para o usuário. A ordem importa: no SDK TypeScript,
// APIConnectionTimeoutError herda de APIConnectionError, que herda de APIError.
export function toAppError(err) {
  if (err instanceof AppError) return err;
  const wrap = (code, message, status) => new AppError(code, message, status, { cause: err });
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return wrap('api_timeout', 'A API do Claude demorou demais para responder. Tente de novo.', 504);
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return wrap('api_unavailable', 'Sem conexão com a API do Claude. Verifique a internet do computador.', 503);
  }
  if (err instanceof Anthropic.AuthenticationError) {
    return wrap('api_auth', 'A chave da API foi recusada. Confira ANTHROPIC_API_KEY no .env.', 503);
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return wrap('api_permission', 'A chave da API não tem permissão para este recurso.', 503);
  }
  if (err instanceof Anthropic.NotFoundError) {
    return wrap('api_model', 'Modelo não encontrado. Confira CLAUDE_MODEL no .env.', 503);
  }
  if (err instanceof Anthropic.RateLimitError) {
    return wrap('api_rate_limited', 'A API do Claude limitou os pedidos. Aguarde um pouco e tente de novo.', 429);
  }
  if (err instanceof Anthropic.InternalServerError) {
    return wrap('api_unavailable', 'A API do Claude está indisponível no momento. Tente de novo.', 503);
  }
  if (err instanceof Anthropic.BadRequestError) {
    return wrap('api_rejected', 'A API do Claude recusou o pedido. Veja o log do servidor.', 502);
  }
  if (err instanceof Anthropic.APIError) {
    if (err.status === 402) {
      return wrap('api_billing', 'A conta da API está sem créditos. Verifique o faturamento no Console.', 503);
    }
    return wrap('api_error', `Erro inesperado da API do Claude (${err.status ?? 'sem status'}).`, 502);
  }
  return wrap('internal', 'Erro interno no servidor.', 500);
}

// Encapsula o SDK: exige a chave, ativa o fallback de recusas quando configurado e
// padroniza os erros.
export function createClaudeClient(config, { sdk } = {}) {
  const client =
    sdk ??
    (config.anthropicApiKey
      ? new Anthropic({ apiKey: config.anthropicApiKey, timeout: config.claudeTimeoutMs, maxRetries: 1 })
      : null);

  return {
    configured: Boolean(client),
    async createMessage(params, options) {
      if (!client) {
        throw new AppError('missing_api_key', 'A chave da API (ANTHROPIC_API_KEY) não está configurada no servidor.', 503);
      }
      try {
        if (config.claudeFallbacks) {
          return await client.beta.messages.create(
            { ...params, betas: [FALLBACK_BETA], fallbacks: 'default' },
            options,
          );
        }
        return await client.messages.create(params, options);
      } catch (err) {
        throw toAppError(err);
      }
    },
  };
}

export function emptyUsage() {
  return { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
}

export function addUsage(total, usage) {
  if (!usage) return total;
  return {
    input_tokens: total.input_tokens + (usage.input_tokens ?? 0),
    output_tokens: total.output_tokens + (usage.output_tokens ?? 0),
    cache_creation_input_tokens: total.cache_creation_input_tokens + (usage.cache_creation_input_tokens ?? 0),
    cache_read_input_tokens: total.cache_read_input_tokens + (usage.cache_read_input_tokens ?? 0),
  };
}
