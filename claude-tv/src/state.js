// Estado mostrado na TV, só em memória. A TV busca atualizações por long-polling
// (uma requisição fica aberta até o estado mudar ou o tempo acabar), o que funciona
// com XMLHttpRequest em navegadores antigos.
export const CLEARED = Object.freeze({
  response: null,
  intent: null,
  results: [],
  examples: [],
  action: null,
  error: null,
  pending: null,
});

const EMPTY = Object.freeze({ status: 'idle', transcript: null, ...CLEARED });

export function createStateStore({ historySize = 10, clock = () => new Date() } = {}) {
  let state = { ...EMPTY, version: 1, updatedAt: clock().toISOString() };
  let history = [];
  const waiters = new Set();

  function notify() {
    for (const waiter of waiters) waiter();
  }

  function update(patch) {
    state = { ...state, ...patch, version: state.version + 1, updatedAt: clock().toISOString() };
    notify();
    return state;
  }

  return {
    get version() {
      return state.version;
    },
    snapshot({ withHistory = false } = {}) {
      return withHistory ? { ...state, history: [...history] } : { ...state };
    },
    update,
    addHistory(entry) {
      history = [entry, ...history].slice(0, historySize);
    },
    clear() {
      history = [];
      return update({ ...EMPTY });
    },
    // Resolve quando a versão passar de `since` ou quando o tempo acabar.
    waitForChange(since, timeoutMs, signal) {
      if (state.version !== since || timeoutMs <= 0) return Promise.resolve();
      return new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          waiters.delete(finish);
          signal?.removeEventListener('abort', finish);
          resolve();
        };
        const timer = setTimeout(finish, timeoutMs);
        waiters.add(finish);
        signal?.addEventListener('abort', finish);
      });
    },
    get waiting() {
      return waiters.size;
    },
  };
}
