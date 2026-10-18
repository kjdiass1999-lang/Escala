'use strict';

// Controle do Claude TV no celular: botão de falar (Web Speech API), envio de comandos,
// confirmação de ações e pareamento da TV. A chave da API nunca passa por aqui.

const TOKEN_KEY = 'claudeTv.codigo';
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const $ = (id) => document.getElementById(id);

const MIC_ERRORS = {
  'not-allowed': 'Permissão do microfone negada. Libere o microfone para este site nas configurações do navegador.',
  'service-not-allowed': 'O navegador bloqueou o reconhecimento de voz.',
  'no-speech': 'Não ouvi nada. Tente falar mais perto do celular.',
  'audio-capture': 'Nenhum microfone encontrado.',
  network: 'O reconhecimento de voz do navegador precisa de internet e falhou.',
  'language-not-supported': 'Português do Brasil não está disponível no reconhecimento de voz deste navegador.',
  aborted: 'Reconhecimento cancelado.',
};

const ACTION_LABELS = {
  unsupported: 'Não suportado',
  unavailable: 'Indisponível',
  error: 'Erro',
  empty: 'Sem resultados',
  needs_confirmation: 'Aguardando confirmação',
  cancelled: 'Cancelado',
};

let token = readToken();
let speechAvailable = false;
let recognition = null;
let listening = false;
let sending = false;
let pendingId = null;

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function writeToken(value) {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Armazenamento indisponível (navegação privada): o código vale só nesta aba.
  }
}

class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function api(path, { method = 'GET', body } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  const init = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError('Sem conexão com o servidor. O computador está ligado e na mesma rede Wi-Fi?', 0, 'network');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    if (res.status === 401) showAccess('Código de acesso inválido ou alterado. Digite de novo.');
    throw new ApiError(data?.error?.message || `Erro ${res.status} no servidor.`, res.status, data?.error?.code);
  }
  return data;
}

function show(element, visible) {
  element.hidden = !visible;
}

function addWarning(text, kind, key) {
  const box = $('avisos');
  if (key && box.querySelector(`[data-chave="${key}"]`)) return;
  const div = document.createElement('div');
  div.className = `aviso ${kind}`;
  if (key) div.dataset.chave = key;
  div.textContent = text;
  box.append(div);
}

function showAccess(message = '') {
  stopListening();
  show($('tela-principal'), false);
  show($('tela-acesso'), true);
  $('erro-acesso').textContent = message;
}

function showMain() {
  show($('tela-acesso'), false);
  show($('tela-principal'), true);
}

// --- Informações do servidor e uso ---

function renderUsage(usage) {
  if (!usage) return;
  const cost = usage.costKnown ? `US$ ${usage.costUsd.toFixed(2)}` : 'indisponível para este modelo';
  $('uso').textContent =
    `Hoje: ${usage.commands} de ${usage.limits.commands} comandos · ${usage.searches} pesquisa(s) · ` +
    `custo estimado ${cost} (limite US$ ${usage.limits.costUsd.toFixed(2)}).`;
}

async function loadInfo() {
  const info = await api('/api/me');
  const selo = $('selo');
  selo.textContent = 'MODO DEMONSTRAÇÃO';
  show(selo, info.mode === 'demo');
  $('campo-comando').maxLength = info.maxInputChars;
  const parts = [
    info.mode === 'demo' ? 'Sem Claude (modo demonstração).' : `Modelo: ${info.model}.`,
    info.search.available ? 'Pesquisa web ativa.' : info.search.reason,
    `TVs pareadas: ${info.displays}.`,
  ];
  $('info-servidor').textContent = parts.join(' ');
  if (info.mode === 'claude' && !info.apiKeyConfigured) {
    addWarning('A chave da API não está configurada no servidor, então os comandos vão falhar. Veja o README.', 'erro', 'chave');
  }
  renderUsage(info.usage);
  return info;
}

// --- Microfone ---

function setMicUi(state, message) {
  const on = state === 'ouvindo';
  const button = $('botao-falar');
  button.classList.toggle('ativo', on);
  button.setAttribute('aria-pressed', String(on));
  $('rotulo-falar').textContent = on ? 'Ouvindo… toque para parar' : 'Pressione para falar';
  const status = $('estado-mic');
  status.textContent = message || (on ? 'Microfone LIGADO' : 'Microfone desligado');
  status.classList.toggle('erro', state === 'erro');
}

function setupSpeech() {
  const button = $('botao-falar');
  if (!window.isSecureContext) {
    button.disabled = true;
    $('estado-mic').textContent = 'Microfone do navegador indisponível nesta conexão';
    addWarning(
      'O microfone do navegador só funciona com HTTPS. Use o microfone do teclado no campo abaixo ou configure o HTTPS (veja o README).',
      'aviso',
      'https',
    );
    return;
  }
  if (!SpeechRecognition) {
    button.disabled = true;
    $('estado-mic').textContent = 'Reconhecimento de voz indisponível neste navegador';
    addWarning(
      'Este navegador não tem reconhecimento de voz. Use o microfone do teclado no campo abaixo (no Android, o Chrome costuma ter).',
      'aviso',
      'voz',
    );
    return;
  }
  speechAvailable = true;
}

function notifyActivity(status) {
  api('/api/activity', { method: 'POST', body: { status } }).catch(() => {});
}

function startListening() {
  if (!speechAvailable || sending || listening) return;
  const rec = new SpeechRecognition();
  rec.lang = 'pt-BR';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = '';
  let failed = false;

  rec.onstart = () => {
    listening = true;
    setMicUi('ouvindo');
    notifyActivity('listening');
  };
  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (result.isFinal) finalText += result[0].transcript;
      else interim += result[0].transcript;
    }
    $('campo-comando').value = `${finalText}${interim}`.trim();
  };
  rec.onerror = (event) => {
    failed = true;
    setMicUi('erro', MIC_ERRORS[event.error] || `Erro no reconhecimento de voz (${event.error}).`);
  };
  rec.onend = () => {
    listening = false;
    recognition = null;
    const text = finalText.trim();
    if (text) {
      setMicUi('desligado');
      send(text);
      return;
    }
    if (!failed) setMicUi('desligado', 'Não ouvi nada. Tente de novo.');
    notifyActivity('idle');
  };

  recognition = rec;
  try {
    rec.start();
  } catch {
    recognition = null;
    setMicUi('erro', 'Não foi possível ligar o microfone.');
  }
}

function stopListening() {
  if (!recognition) return;
  try {
    recognition.stop();
  } catch {
    // Já estava parado.
  }
}

// --- Comandos e respostas ---

function resetCard(transcript) {
  show($('resposta'), true);
  $('resposta').classList.remove('com-erro');
  $('resp-transcricao').textContent = transcript;
  $('resp-acao').textContent = '';
  show($('resp-acao'), false);
  show($('resp-confirmacao'), false);
  show($('resp-exemplos'), false);
  show($('resp-resultados'), false);
  pendingId = null;
}

// Mostra o status da ação; se a mensagem já é o texto da resposta, mostra só o rótulo.
function showAction(result) {
  const label = ACTION_LABELS[result.status];
  const element = $('resp-acao');
  if (!label) {
    show(element, false);
    return;
  }
  const repeated = !result.message || result.message === $('resp-texto').textContent;
  element.textContent = repeated ? `Status: ${label}` : `${label}: ${result.message}`;
  element.className = `acao ${result.status}`;
  show(element, true);
}

function renderList(element, items, build) {
  element.textContent = '';
  for (const item of items) {
    const li = build(item);
    if (li) element.append(li);
  }
  show(element, element.children.length > 0);
}

function renderResult(data) {
  resetCard(data.transcript);
  $('resp-texto').textContent = data.response;
  const { result } = data;
  showAction(result);

  if (result.status === 'needs_confirmation' && result.pending) {
    pendingId = result.pending.id;
    $('resp-confirmacao-texto').textContent = result.pending.description;
    show($('resp-confirmacao'), true);
  }

  renderList($('resp-exemplos'), result.examples || [], (example) => {
    const li = document.createElement('li');
    li.textContent = `“${example}”`;
    return li;
  });

  renderList($('resp-resultados'), result.results || [], (item) => {
    if (!/^https?:\/\//i.test(item.url)) return null;
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = item.title;
    const domain = document.createElement('span');
    domain.className = 'dominio';
    domain.textContent = item.pageAge ? `${item.domain} · ${item.pageAge}` : item.domain;
    li.append(link, domain);
    return li;
  });
}

function renderError(transcript, message) {
  resetCard(transcript);
  $('resposta').classList.add('com-erro');
  $('resp-texto').textContent = message;
}

function setBusy(busy) {
  sending = busy;
  $('botao-enviar').disabled = busy;
  $('botao-enviar').textContent = busy ? 'Enviando…' : 'Enviar';
  $('botao-falar').disabled = busy || !speechAvailable;
}

async function send(text) {
  const clean = text.trim();
  if (!clean || sending) return;
  setBusy(true);
  resetCard(clean);
  $('resp-texto').textContent = 'Pensando…';
  try {
    const data = await api('/api/command', { method: 'POST', body: { text: clean } });
    renderResult(data);
    renderUsage(data.usage);
    refreshHistory();
  } catch (err) {
    renderError(clean, err.message);
  } finally {
    setBusy(false);
  }
}

async function answerPending(kind) {
  if (!pendingId) return;
  const id = pendingId;
  pendingId = null;
  show($('resp-confirmacao'), false);
  try {
    const { result } = await api(`/api/actions/${encodeURIComponent(id)}/${kind}`, { method: 'POST' });
    $('resp-texto').textContent = result.message;
    showAction(result);
  } catch (err) {
    showAction({ status: 'error', message: err.message });
  }
}

// --- Histórico e pareamento ---

function renderHistory(items) {
  const list = $('historico');
  list.textContent = '';
  if (items.length === 0) {
    const li = document.createElement('li');
    li.className = 'vazio';
    li.textContent = 'Nada por enquanto.';
    list.append(li);
    return;
  }
  for (const item of items) {
    const li = document.createElement('li');
    const question = document.createElement('strong');
    question.textContent = item.transcript;
    const answer = document.createElement('span');
    answer.textContent = item.response || '';
    li.append(question, answer);
    list.append(li);
  }
}

async function refreshHistory() {
  try {
    const state = await api('/api/state');
    renderHistory(state.history || []);
  } catch {
    // O histórico é opcional; os erros já aparecem nas outras ações.
  }
}

function pairMessage(text) {
  $('msg-parear').textContent = text;
}

function bindEvents() {
  $('form-acesso').addEventListener('submit', async (event) => {
    event.preventDefault();
    const value = $('campo-acesso').value.trim();
    if (!value) return;
    token = value;
    try {
      await loadInfo();
      writeToken(value);
      $('campo-acesso').value = '';
      showMain();
      refreshHistory();
    } catch (err) {
      token = '';
      if (err.status !== 401) $('erro-acesso').textContent = err.message;
    }
  });

  $('botao-falar').addEventListener('click', () => (listening ? stopListening() : startListening()));

  $('form-comando').addEventListener('submit', (event) => {
    event.preventDefault();
    send($('campo-comando').value);
  });
  $('campo-comando').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send($('campo-comando').value);
    }
  });

  $('botao-confirmar').addEventListener('click', () => answerPending('confirm'));
  $('botao-cancelar').addEventListener('click', () => answerPending('cancel'));

  $('botao-limpar').addEventListener('click', async () => {
    try {
      await api('/api/history', { method: 'DELETE' });
      renderHistory([]);
      show($('resposta'), false);
    } catch (err) {
      addWarning(err.message, 'erro');
    }
  });

  $('form-parear').addEventListener('submit', async (event) => {
    event.preventDefault();
    const code = $('campo-codigo').value.replace(/\D/g, '');
    if (code.length !== 6) {
      pairMessage('Digite os 6 dígitos que aparecem na TV.');
      return;
    }
    try {
      await api('/api/pair/approve', { method: 'POST', body: { code } });
      $('campo-codigo').value = '';
      pairMessage('TV pareada! Em alguns segundos ela mostra a tela principal.');
      loadInfo().catch(() => {});
    } catch (err) {
      pairMessage(err.message);
    }
  });

  $('botao-desparear').addEventListener('click', async () => {
    if (!window.confirm('Desparear todas as TVs? Elas vão pedir um novo código.')) return;
    try {
      const result = await api('/api/displays', { method: 'DELETE' });
      pairMessage(`${result.removed} TV(s) despareada(s).`);
      loadInfo().catch(() => {});
    } catch (err) {
      pairMessage(err.message);
    }
  });

  $('botao-sair').addEventListener('click', () => {
    writeToken('');
    token = '';
    showAccess('O código foi esquecido neste celular.');
  });
}

async function start() {
  setupSpeech();
  bindEvents();
  if (!token) {
    showAccess();
    return;
  }
  try {
    await loadInfo();
    showMain();
    refreshHistory();
  } catch (err) {
    if (err.status === 401) return;
    showMain();
    addWarning(err.message, 'erro', 'conexao');
  }
}

start();
