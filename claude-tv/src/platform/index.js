// Adaptadores de plataforma: única camada que executa ações na TV.
//
// Só existe o adaptador "nenhum". Adaptadores reais (por exemplo, para o Fire TV ou para a LG)
// só devem ser escritos depois que o método de abertura de apps for comprovado no aparelho
// e registrado em docs/matriz-capacidades.md. Interface esperada de um adaptador:
//   name, label, canOpenApp(appId) -> boolean,
//   openApp(appId, { query }) -> Promise<{ ok: boolean, message: string }>
//   (ok só pode ser true se o aparelho confirmou a execução)
const ADAPTERS = {
  nenhum: () => ({
    name: 'nenhum',
    label: 'nenhum método comprovado de abrir apps',
    canOpenApp: () => false,
    async openApp() {
      return { ok: false, message: 'Nenhum adaptador de plataforma configurado.' };
    },
  }),
};

export function createPlatformAdapter(name = 'nenhum') {
  const factory = ADAPTERS[name];
  if (!factory) {
    throw new Error(
      `Adaptador de plataforma "${name}" não existe. Disponíveis: ${Object.keys(ADAPTERS).join(', ')}.`,
    );
  }
  return factory();
}
