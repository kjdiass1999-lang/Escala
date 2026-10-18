// Erro com código, status HTTP e mensagem em português pronta para o usuário.
export class AppError extends Error {
  constructor(code, message, statusCode = 500, { cause, details } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ConfigError extends Error {
  constructor(problems) {
    super(`Configuração inválida:\n- ${problems.join('\n- ')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

export function toPublicError(err) {
  return { code: err.code, message: err.message };
}
