import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { LogController } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { cleanText } from './actions/catalog.js';
import { DISPLAY_COOKIE, bearerToken, displayCookieHeader, parseCookies, safeEqual } from './auth.js';
import { toAppError } from './claude/client.js';
import { saveDiagnosticReport } from './diagnostics.js';
import { AppError, toPublicError } from './errors.js';
import { CLEARED } from './state.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public/', import.meta.url));
export const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

const MAX_WAIT_MS = 25_000;
const CSP = [
  "default-src 'self'",
  "img-src 'self' data: https:",
  "style-src 'self'",
  "script-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

// Texto principal mostrado na TV e no celular para cada resultado.
function displayText(intent, result) {
  if (result.kind === 'search') {
    return result.status === 'ok' ? result.summary ?? 'Encontrei estes resultados.' : result.message;
  }
  if (result.kind === 'open_app' && result.status !== 'needs_confirmation') return result.message;
  return intent.speak_response;
}

function publicResult(result) {
  const { usage, searches, model, cause, ...rest } = result;
  return rest;
}

function stateStatus(resultStatus) {
  if (resultStatus === 'needs_confirmation') return 'confirm';
  if (resultStatus === 'error') return 'error';
  return 'done';
}

export async function buildApp(config, services, options = {}) {
  const app = Fastify({
    logger: options.logger ?? { level: config.logLevel },
    // Sem uma linha de log por requisição: a TV consulta o servidor o tempo todo.
    // Os eventos importantes (comandos, erros, diagnósticos) são registrados nas rotas.
    logController: new LogController({ disableRequestLogging: true }),
    bodyLimit: 32 * 1024,
    forceCloseConnections: true,
    ...(options.https ? { https: options.https } : {}),
  });

  const isPhone = (request) => safeEqual(bearerToken(request) ?? '', config.accessToken);
  const isDisplay = (request) => services.displays.verify(parseCookies(request.headers.cookie)[DISPLAY_COOKIE]);
  const requirePhone = async (request) => {
    if (!isPhone(request)) {
      throw new AppError('unauthorized', 'Código de acesso inválido. Entre de novo no celular.', 401);
    }
  };
  // Comandos podem vir do celular ou de uma TV pareada (cartões de sugestão).
  // Confirmar ações com efeito continua sendo exclusivo do celular. A rota só aceita corpo JSON
  // (objeto), então um formulário de outro site não consegue usar o cookie da TV para enviar comandos.
  const requirePhoneOrDisplay = async (request) => {
    if (!isPhone(request) && !isDisplay(request)) {
      throw new AppError('unauthorized', 'Aparelho não autorizado. Entre com o código no celular ou pareie a TV.', 401);
    }
  };

  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (request, context) =>
      new AppError('rate_limited', `Muitos pedidos seguidos. Tente de novo em ${Math.ceil(context.ttl / 1000)} s.`, 429),
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
    if (request.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
    const type = reply.getHeader('content-type');
    if (typeof type === 'string' && type.startsWith('text/html')) reply.header('Content-Security-Policy', CSP);
    return payload;
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      if (error.statusCode >= 500 || error.cause) {
        request.log.warn({ code: error.code, cause: error.cause?.message, details: error.details }, error.message);
      }
      return reply.code(error.statusCode).send({ error: toPublicError(error) });
    }
    if (error.validation) {
      return reply.code(400).send({ error: { code: 'invalid_request', message: 'Pedido inválido.' } });
    }
    if (error.statusCode === 413) {
      return reply.code(413).send({ error: { code: 'too_large', message: 'Pedido grande demais.' } });
    }
    if (error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: { code: 'invalid_request', message: 'Pedido inválido.' } });
    }
    request.log.error(error);
    return reply.code(500).send({ error: { code: 'internal', message: 'Erro interno no servidor.' } });
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404);
    if (request.url.startsWith('/api/')) {
      return reply.send({ error: { code: 'not_found', message: 'Rota não encontrada.' } });
    }
    return reply.type('text/plain; charset=utf-8').send('Página não encontrada.');
  });

  await app.register(fastifyStatic, { root: PUBLIC_DIR, prefix: '/', redirect: true });

  // --- Rotas públicas (diagnóstico e informações sem segredos) ---

  app.get(
    '/api/ping',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: { querystring: { type: 'object', properties: { delay: { type: 'integer', minimum: 0, maximum: 10000 } } } },
    },
    async (request) => {
      const delay = request.query.delay ?? 0;
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      return { ok: true, now: new Date().toISOString() };
    },
  );

  app.get('/api/info', async (request) => ({
    name: 'Claude TV',
    version: VERSION,
    mode: services.interpreter.mode,
    protocol: request.protocol,
    https: { enabled: Boolean(config.httpsCertFile), port: config.httpsCertFile ? config.httpsPort : null },
  }));

  app.post(
    '/api/diagnostics',
    { bodyLimit: 64 * 1024, config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, schema: { body: { type: 'object' } } },
    async (request) => {
      const saved = saveDiagnosticReport(join(config.dataDir, 'diagnosticos'), request.body, {
        em: new Date().toISOString(),
        ip: request.ip,
        protocolo: request.protocol,
        userAgent: String(request.headers['user-agent'] ?? '').slice(0, 500),
      });
      request.log.info({ id: saved.id }, 'relatório de diagnóstico salvo');
      return { ok: true, id: saved.id };
    },
  );

  // --- Celular (código de acesso no cabeçalho Authorization) ---

  app.get('/api/me', { preHandler: requirePhone }, async () => ({
    ok: true,
    mode: services.interpreter.mode,
    model: services.interpreter.mode === 'claude' ? config.claudeModel : null,
    apiKeyConfigured: services.claude.configured,
    search: { available: services.search.available, reason: services.search.unavailableReason },
    platform: { name: services.platform.name, label: services.platform.label },
    displays: services.displays.count,
    maxInputChars: config.maxInputChars,
    usage: services.usage.summary(),
  }));

  app.post(
    '/api/command',
    {
      preHandler: requirePhoneOrDisplay,
      config: { rateLimit: { max: config.rateLimitPerMinute, timeWindow: '1 minute' } },
      schema: {
        body: {
          type: 'object',
          required: ['text'],
          properties: { text: { type: 'string', maxLength: 5000 } },
        },
      },
    },
    async (request) => {
      const { state, usage, interpreter, executor } = services;
      const text = cleanText(request.body.text);
      if (!text) throw new AppError('empty_command', 'O comando está vazio. Fale ou digite alguma coisa.', 400);
      if (text.length > config.maxInputChars) {
        throw new AppError(
          'command_too_long',
          `O comando é longo demais (máximo de ${config.maxInputChars} caracteres).`,
          400,
        );
      }
      usage.checkAllowed();
      usage.recordCommand();

      const id = randomUUID();
      const started = Date.now();
      state.update({ ...CLEARED, status: 'processing', transcript: text });

      let interpretation;
      try {
        interpretation = await interpreter.interpret(text, { now: new Date() });
      } catch (err) {
        const appErr = toAppError(err);
        usage.recordApiUsage(err.usage, err.model);
        state.update({ status: 'error', error: appErr.message });
        throw appErr;
      }
      usage.recordApiUsage(interpretation.usage, interpretation.model);

      const { intent } = interpretation;
      let result;
      try {
        result = await executor.execute(intent);
      } catch (err) {
        const appErr = toAppError(err);
        state.update({ status: 'error', error: appErr.message });
        throw appErr;
      }
      if (result.usage || result.searches) usage.recordApiUsage(result.usage, result.model, result.searches ?? 0);
      if (result.cause) {
        request.log.warn({ code: result.cause.code, cause: result.cause.cause?.message }, 'falha na pesquisa');
      }

      const response = displayText(intent, result);
      state.update({
        status: stateStatus(result.status),
        intent: intent.intent,
        response,
        results: result.results ?? [],
        examples: result.examples ?? [],
        action: { status: result.status, message: result.message ?? null },
        pending: result.pending ?? null,
        error: result.status === 'error' ? result.message : null,
      });
      state.addHistory({ id, at: new Date().toISOString(), transcript: text, intent: intent.intent, response });

      request.log.info(
        {
          intent: intent.intent,
          status: result.status,
          origem: isPhone(request) ? 'celular' : 'tv',
          ms: Date.now() - started,
          ...(config.logTranscripts ? { text } : {}),
        },
        'comando processado',
      );
      return {
        id,
        mode: interpreter.mode,
        transcript: text,
        intent,
        response,
        result: publicResult(result),
        usage: usage.summary(),
      };
    },
  );

  const actionParams = { type: 'object', properties: { id: { type: 'string', maxLength: 64 } } };

  app.post('/api/actions/:id/confirm', { preHandler: requirePhone, schema: { params: actionParams } }, async (request) => {
    const result = await services.executor.confirm(request.params.id);
    services.state.update({
      status: result.status === 'ok' ? 'done' : 'error',
      response: result.message,
      action: { status: result.status, message: result.message },
      pending: null,
      error: result.status === 'error' ? result.message : null,
    });
    return { result };
  });

  app.post('/api/actions/:id/cancel', { preHandler: requirePhone, schema: { params: actionParams } }, async (request) => {
    const result = services.executor.cancel(request.params.id);
    services.state.update({
      status: 'done',
      response: result.message,
      action: { status: result.status, message: result.message },
      pending: null,
    });
    return { result };
  });

  // Mostra "Ouvindo..." na TV enquanto o microfone do celular está ativo.
  app.post(
    '/api/activity',
    {
      preHandler: requirePhone,
      schema: {
        body: {
          type: 'object',
          required: ['status'],
          properties: { status: { type: 'string', enum: ['listening', 'idle'] } },
        },
      },
    },
    async (request) => {
      const { state } = services;
      if (request.body.status === 'listening') state.update({ ...CLEARED, status: 'listening', transcript: null });
      else if (state.snapshot().status === 'listening') state.update({ status: 'idle' });
      return { ok: true };
    },
  );

  app.delete('/api/history', { preHandler: requirePhone }, async () => {
    services.state.clear();
    return { ok: true };
  });

  // --- Pareamento da TV ---

  app.post('/api/pair/start', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async () =>
    services.pairing.start(),
  );

  app.post(
    '/api/pair/status',
    {
      schema: {
        body: { type: 'object', required: ['pairingId'], properties: { pairingId: { type: 'string', maxLength: 64 } } },
      },
    },
    async (request, reply) => {
      const status = services.pairing.consume(request.body.pairingId);
      if (status === 'approved') {
        const token = services.displays.issue();
        reply.header('Set-Cookie', displayCookieHeader(token, { secure: request.protocol === 'https' }));
      }
      return { status };
    },
  );

  app.post(
    '/api/pair/approve',
    {
      preHandler: requirePhone,
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      schema: { body: { type: 'object', required: ['code'], properties: { code: { type: 'string', maxLength: 16 } } } },
    },
    async (request) => {
      if (!services.pairing.approve(request.body.code)) {
        throw new AppError('pairing_invalid', 'Código não encontrado ou expirado. Confira o número na TV.', 404);
      }
      return { ok: true };
    },
  );

  app.get('/api/tv/session', async (request) => ({ paired: isDisplay(request), mode: services.interpreter.mode }));

  app.delete('/api/displays', { preHandler: requirePhone }, async () => ({
    ok: true,
    removed: services.displays.revokeAll(),
  }));

  // --- Estado (TV pareada ou celular) com long-polling ---

  app.get(
    '/api/state',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            since: { type: 'integer', minimum: 0 },
            wait: { type: 'integer', minimum: 0, maximum: 25 },
          },
        },
      },
    },
    async (request, reply) => {
      const phone = isPhone(request);
      if (!phone && !isDisplay(request)) throw new AppError('unauthorized', 'Esta tela não está pareada.', 401);
      const { since, wait = 0 } = request.query;
      if (since !== undefined && wait > 0) {
        const controller = new AbortController();
        reply.raw.once('close', () => controller.abort());
        await services.state.waitForChange(since, Math.min(wait * 1000, MAX_WAIT_MS), controller.signal);
      }
      return { ...services.state.snapshot({ withHistory: phone }), mode: services.interpreter.mode };
    },
  );

  return app;
}
