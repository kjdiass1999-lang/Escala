import { AppError } from '../errors.js';
import { intentJsonSchema, validateIntent } from '../actions/catalog.js';
import { INTERPRETER_PROMPT, buildInterpreterMessage } from './prompts.js';

const REFUSAL_INTENT = Object.freeze({
  intent: 'unsupported',
  app_id: null,
  query: null,
  speak_response: 'Não posso ajudar com esse pedido.',
});

// Interpreta o texto transcrito com o Claude e devolve uma intenção já validada.
// Erros carregam .usage para que o custo da chamada seja contabilizado mesmo assim.
export function createClaudeInterpreter({ claude, config }) {
  const schema = intentJsonSchema();

  return {
    mode: 'claude',
    async interpret(text, { now = new Date() } = {}) {
      const response = await claude.createMessage({
        model: config.claudeModel,
        max_tokens: 2048,
        system: [{ type: 'text', text: INTERPRETER_PROMPT, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: buildInterpreterMessage(text, now, config.timezone) }],
        output_config: { effort: config.claudeEffort, format: { type: 'json_schema', schema } },
      });
      const meta = { usage: response.usage, model: response.model };

      if (response.stop_reason === 'refusal') {
        return { intent: { ...REFUSAL_INTENT }, refused: true, ...meta };
      }

      const fail = (message, details) =>
        Object.assign(new AppError('invalid_model_output', message, 502, { details }), meta);

      if (response.stop_reason === 'max_tokens') {
        throw fail('A resposta do Claude veio incompleta. Tente de novo.', { stop_reason: 'max_tokens' });
      }

      const output = response.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('');
      let raw;
      try {
        raw = JSON.parse(output);
      } catch {
        throw fail('O Claude devolveu uma resposta em formato inválido.', { output: output.slice(0, 300) });
      }

      const result = validateIntent(raw);
      if (!result.ok) {
        throw fail('O Claude devolveu uma intenção que não passou na validação.', { errors: result.errors });
      }
      return { intent: result.value, ...meta };
    },
  };
}
