/*
 * Claude TV: tela da TV, com navegação inspirada na interface do Fire TV (menu no topo,
 * área de destaque e fileiras de cartões percorridas pelas setas do controle).
 * Escrito em ES5 puro (sem let/const, arrow functions, fetch, Promise ou classList) e com
 * XMLHttpRequest, para rodar em navegadores antigos de Smart TV, como o do NetCast 4.5
 * (WebKit 537). O teste test/tv-es5.test.js garante que o arquivo continua ES5.
 */
(function () {
  'use strict';

  var KEY_LEFT = 37;
  var KEY_UP = 38;
  var KEY_RIGHT = 39;
  var KEY_DOWN = 40;
  var KEY_ENTER = 13;
  // 461 é o Voltar documentado para o webOS; no NetCast ainda precisa ser confirmado
  // com a página de diagnóstico. 8 e 27 servem para testar no computador.
  var BACK_KEYS = [461, 8, 27];

  var STATUS_TEXT = {
    idle: 'Pronto',
    listening: 'Ouvindo…',
    processing: 'Pensando…',
    done: 'Pronto',
    confirm: 'Confirme no celular',
    error: 'Algo deu errado'
  };

  var WELCOME = 'Olá! Fale pelo celular ou escolha uma sugestão abaixo.';

  // Cartões que enviam um comando pronto ao servidor, como se tivesse sido falado.
  var SUGGESTIONS = [
    { titulo: 'Notícias de hoje', sub: 'Pesquisa na web', cor: '#e8875f', texto: 'Pesquise as principais notícias de hoje no Brasil' },
    { titulo: 'Futebol', sub: 'Resultados do dia', cor: '#46a758', texto: 'Quais são os resultados dos jogos de futebol de hoje no Brasil?' },
    { titulo: 'Filmes e séries', sub: 'Em alta na semana', cor: '#7b3fe4', texto: 'Quais filmes e séries estão em alta nos streamings esta semana?' },
    { titulo: 'Receita rápida', sub: 'Vídeos', cor: '#f5c542', texto: 'Quero ver vídeos de receita rápida para o jantar' },
    { titulo: 'O que você faz?', sub: 'Ajuda do Claude', cor: '#8cc8ff', texto: 'O que você sabe fazer?' }
  ];

  // O sistema desta TV não permite que o Claude TV instale ou abra outros apps.
  // Cada cartão explica onde assistir. Fontes em docs/compatibilidade-lg.md.
  var STREAMING_NOTE = 'O Claude TV não consegue instalar nem abrir apps no sistema desta TV.';
  var STREAMING = [
    {
      nome: 'Netflix',
      cor: '#e50914',
      info: 'A Netflix encerrou o app em muitas TVs fabricadas antes de 2015. Se ele ainda aparecer no menu de apps da TV (botão Home do controle), abra por lá. Senão, use o Fire TV na entrada HDMI.'
    },
    {
      nome: 'Prime Video',
      cor: '#00a8e1',
      info: 'Se o Prime Video aparecer no menu de apps da TV (botão Home do controle), abra por lá. Senão, use o Fire TV na entrada HDMI, onde ele já vem instalado.'
    },
    {
      nome: 'HBO Max',
      cor: '#7b3fe4',
      info: 'O HBO Max não existe para esta TV: ele exige TVs LG com webOS 4.0 ou mais novo. Use o Fire TV na entrada HDMI.'
    },
    {
      nome: 'Disney+',
      cor: '#1f4fe0',
      info: 'O Disney+ não existe para esta TV: a LG informa que TVs com NetCast não são compatíveis. Use o Fire TV na entrada HDMI.'
    }
  ];

  var HELP_TEXT =
    'Fale pelo celular, por exemplo:\n' +
    '“Pesquise as notícias de hoje”\n' +
    '“Quero ver vídeos de receita de bolo”\n' +
    '“Quem foi Santos Dumont?”\n\n' +
    'No controle: setas para navegar, OK para escolher, Voltar para limpar a tela ou fechar uma janela.';

  var timer = null;
  var version = 0;
  var failures = 0;
  var pairingId = null;
  var paired = false;
  var sending = false;
  var hasContent = false;
  var panelOpen = false;
  var scrollTop = 0;

  // Fileiras navegáveis: 0 é o menu do topo; as demais ficam dentro de #conteudo.
  var rows = [];
  var rowIndex = 0;
  var columns = [];

  function $(id) {
    return document.getElementById(id);
  }

  function hasClass(el, name) {
    return (' ' + el.className + ' ').indexOf(' ' + name + ' ') !== -1;
  }

  function addClass(el, name) {
    if (!hasClass(el, name)) el.className = el.className ? el.className + ' ' + name : name;
  }

  function removeClass(el, name) {
    el.className = (' ' + el.className + ' ').replace(' ' + name + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  function show(el, visible) {
    if (visible) removeClass(el, 'oculto');
    else addClass(el, 'oculto');
  }

  function setText(el, value) {
    el.textContent = value === null || value === undefined ? '' : String(value);
  }

  function schedule(fn, ms) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(fn, ms);
  }

  // Mostra erros de script na própria tela: na TV não há console para depurar.
  window.onerror = function (message, source, line) {
    var box = $('erro-js');
    if (box) {
      setText(box, 'Erro de script: ' + message + ' (linha ' + line + ')');
      show(box, true);
    }
    return false;
  };

  function request(method, url, body, timeoutMs, callback) {
    var xhr = new XMLHttpRequest();
    var finished = false;
    var guard = setTimeout(function () {
      if (finished) return;
      finished = true;
      try {
        xhr.abort();
      } catch (e) {}
      callback(0, null);
    }, timeoutMs);

    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || finished) return;
      finished = true;
      clearTimeout(guard);
      var data = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch (e) {
        data = null;
      }
      callback(xhr.status, data);
    };

    xhr.open(method, url, true);
    if (body !== null) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.send(body !== null ? JSON.stringify(body) : null);
  }

  function setConnection(ok, text) {
    var el = $('conexao');
    setText(el, text || (ok ? 'conectado' : 'sem conexão'));
    el.className = 'conexao ' + (ok ? 'ok' : 'falha');
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function tick() {
    var now = new Date();
    setText($('relogio'), pad(now.getHours()) + ':' + pad(now.getMinutes()));
  }

  // Escala as fontes a partir de 1280 px de largura (720p); em 1080p fica 1,5x maior.
  function scale() {
    var width = window.innerWidth || document.documentElement.clientWidth || 1280;
    var size = Math.round((width / 1280) * 24);
    document.body.style.fontSize = (size < 16 ? 16 : size) + 'px';
    scrollToFocus();
  }

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function childrenWithClass(parent, name) {
    var found = [];
    for (var i = 0; i < parent.childNodes.length; i++) {
      var node = parent.childNodes[i];
      if (node.nodeType === 1 && hasClass(node, name)) found.push(node);
    }
    return found;
  }

  // --- Cartões ---

  function makeCard(title, subtitle, color, action, data) {
    var card = document.createElement('div');
    card.className = 'cartao';
    card.setAttribute('data-acao', action);
    for (var key in data) {
      if (data.hasOwnProperty(key)) card.setAttribute('data-' + key, data[key]);
    }
    var stripe = document.createElement('div');
    stripe.className = 'faixa';
    if (color) stripe.style.backgroundColor = color;
    var titleEl = document.createElement('p');
    titleEl.className = 'cartao-titulo';
    setText(titleEl, title);
    var subEl = document.createElement('p');
    subEl.className = 'cartao-sub';
    setText(subEl, subtitle);
    card.appendChild(stripe);
    card.appendChild(titleEl);
    card.appendChild(subEl);
    return card;
  }

  function buildStaticCards() {
    var i;
    var suggestions = $('cartoes-sugestoes');
    for (i = 0; i < SUGGESTIONS.length; i++) {
      var s = SUGGESTIONS[i];
      suggestions.appendChild(makeCard(s.titulo, s.sub, s.cor, 'comando', { texto: s.texto }));
    }
    var apps = $('cartoes-apps');
    for (i = 0; i < STREAMING.length; i++) {
      var app = STREAMING[i];
      apps.appendChild(makeCard(app.nome, 'Onde assistir', app.cor, 'app', { nome: app.nome, info: app.info }));
    }
  }

  function renderResults(results) {
    var list = $('cartoes-resultados');
    clearChildren(list);
    for (var i = 0; i < results.length; i++) {
      var r = results[i];
      list.appendChild(makeCard(r.title, r.domain, '#8cc8ff', 'resultado', { titulo: r.title, dominio: r.domain, url: r.url }));
    }
    show($('fileira-resultados'), results.length > 0);
    rows[1].items = childrenWithClass(list, 'cartao');
  }

  // --- Foco e navegação ---

  function initRows() {
    rows = [
      { el: $('menu'), items: childrenWithClass($('menu'), 'menu-item'), menu: true },
      { el: $('fileira-resultados'), items: [] },
      { el: $('fileira-sugestoes'), items: childrenWithClass($('cartoes-sugestoes'), 'cartao') },
      { el: $('fileira-apps'), items: childrenWithClass($('cartoes-apps'), 'cartao') }
    ];
    for (var i = 0; i < rows.length; i++) columns.push(0);
  }

  function rowAvailable(index) {
    var row = rows[index];
    if (!row || row.items.length === 0) return false;
    if (row.menu) return true;
    return paired && !hasClass(row.el, 'oculto');
  }

  function focusedElement() {
    var row = rows[rowIndex];
    return row ? row.items[columns[rowIndex]] || null : null;
  }

  // Leva a fileira em foco para dentro da área visível, como o Fire TV faz ao descer.
  function scrollToFocus() {
    var content = $('conteudo');
    var row = rows[rowIndex];
    if (!content || !row) return;
    var top = scrollTop;
    if (row.menu) {
      top = 0;
    } else {
      var view = $('palco').offsetHeight;
      var rowTop = row.el.offsetTop;
      var rowBottom = rowTop + row.el.offsetHeight;
      var margin = 16;
      if (rowBottom > top + view) top = rowBottom - view + margin;
      if (rowTop < top) top = rowTop - margin;
      if (rowIndex === firstContentRow()) top = 0;
      if (top < 0) top = 0;
    }
    scrollTop = top;
    content.style.top = -top + 'px';
  }

  function applyFocus() {
    for (var r = 0; r < rows.length; r++) {
      for (var c = 0; c < rows[r].items.length; c++) {
        if (r === rowIndex && c === columns[r]) addClass(rows[r].items[c], 'foco');
        else removeClass(rows[r].items[c], 'foco');
      }
    }
    scrollToFocus();
  }

  function firstContentRow() {
    for (var i = 1; i < rows.length; i++) if (rowAvailable(i)) return i;
    return 0;
  }

  // Garante que o foco está numa fileira visível (por exemplo, depois que os resultados somem).
  function ensureFocus() {
    if (!rowAvailable(rowIndex)) {
      var next = -1;
      var i;
      for (i = rowIndex + 1; i < rows.length && next === -1; i++) if (rowAvailable(i)) next = i;
      for (i = rowIndex - 1; i >= 0 && next === -1; i--) if (rowAvailable(i)) next = i;
      rowIndex = next === -1 ? 0 : next;
    }
    if (columns[rowIndex] >= rows[rowIndex].items.length) columns[rowIndex] = rows[rowIndex].items.length - 1;
    if (columns[rowIndex] < 0) columns[rowIndex] = 0;
    applyFocus();
  }

  function moveRow(delta) {
    var next = rowIndex + delta;
    while (next >= 0 && next < rows.length && !rowAvailable(next)) next += delta;
    if (next < 0 || next >= rows.length) return;
    rowIndex = next;
    ensureFocus();
  }

  function moveColumn(delta) {
    var next = columns[rowIndex] + delta;
    if (next < 0 || next >= rows[rowIndex].items.length) return;
    columns[rowIndex] = next;
    applyFocus();
  }

  // --- Painel de informações ---

  function openPanel(title, text) {
    setText($('painel-titulo'), title);
    setText($('painel-texto'), text);
    show($('painel'), true);
    panelOpen = true;
  }

  function closePanel() {
    show($('painel'), false);
    panelOpen = false;
  }

  // --- Destaque (resposta do Claude) ---

  function setHero(statusKey, transcript, text, examples, actionText) {
    var status = $('estado');
    setText(status, STATUS_TEXT[statusKey] || statusKey);
    status.className = 'estado estado-' + statusKey;
    setText($('transcricao'), transcript ? 'Você disse: “' + transcript + '”' : '');
    var response = $('resposta');
    setText(response, text || WELCOME);
    response.className = text ? 'resposta' : 'resposta boas-vindas';
    var exampleText = '';
    for (var i = 0; i < examples.length; i++) exampleText += (i ? '   ·   ' : '') + '“' + examples[i] + '”';
    setText($('exemplos'), exampleText);
    show($('exemplos'), exampleText !== '');
    setText($('acao'), actionText);
    show($('acao'), Boolean(actionText));
    hasContent = Boolean(transcript || text);
  }

  function render(state) {
    show($('selo-demo'), state.mode === 'demo');

    var busy = state.status === 'listening' || state.status === 'processing';
    setText($('voz-texto'), STATUS_TEXT[state.status] || '');
    show($('voz'), busy);

    var text = state.status === 'error' ? state.error || 'Erro.' : state.response;
    var actionText = '';
    if (state.pending) actionText = state.pending.description + ' Confirme no celular.';
    else if (state.action && state.action.message && state.action.status !== 'ok' && state.action.message !== text) {
      actionText = state.action.message;
    }
    setHero(state.status, state.transcript, text, state.examples || [], actionText);
    renderResults(state.results || []);
    ensureFocus();
  }

  function clearScreen() {
    setHero('idle', null, null, [], '');
    renderResults([]);
    ensureFocus();
  }

  // --- Ações dos cartões e do menu ---

  function sendCommand(text) {
    if (sending || !text) return;
    sending = true;
    setHero('processing', text, 'Enviando…', [], '');
    request('POST', '/api/command', { text: text }, 90000, function (status, data) {
      sending = false;
      if (status === 200) return; // O resultado chega pela atualização de estado.
      var message = data && data.error ? data.error.message : 'Não consegui falar com o servidor.';
      setHero('error', text, message, [], '');
      if (status === 401) startPairing();
    });
  }

  function activate(el) {
    if (!el) return;
    var action = el.getAttribute('data-acao');
    if (action === 'inicio') {
      rowIndex = firstContentRow();
      ensureFocus();
    } else if (action === 'ajuda') {
      openPanel('Como usar', HELP_TEXT);
    } else if (action === 'diagnostico') {
      window.location.href = '/diagnostico/';
    } else if (action === 'comando') {
      sendCommand(el.getAttribute('data-texto'));
    } else if (action === 'app') {
      openPanel(el.getAttribute('data-nome'), el.getAttribute('data-info') + '\n\n' + STREAMING_NOTE);
    } else if (action === 'resultado') {
      openPanel(
        el.getAttribute('data-titulo'),
        el.getAttribute('data-dominio') + '\n' + el.getAttribute('data-url') + '\n\nO link também aparece no celular.'
      );
    }
  }

  function isBack(code) {
    for (var i = 0; i < BACK_KEYS.length; i++) if (BACK_KEYS[i] === code) return true;
    return false;
  }

  function prevent(event) {
    if (event.preventDefault) event.preventDefault();
    event.returnValue = false;
  }

  function onKey(event) {
    event = event || window.event;
    var code = event.keyCode || event.which;
    if (panelOpen) {
      if (isBack(code) || code === KEY_ENTER) {
        closePanel();
        prevent(event);
      }
      return;
    }
    if (code === KEY_UP) {
      moveRow(-1);
      prevent(event);
    } else if (code === KEY_DOWN) {
      moveRow(1);
      prevent(event);
    } else if (code === KEY_LEFT) {
      moveColumn(-1);
      prevent(event);
    } else if (code === KEY_RIGHT) {
      moveColumn(1);
      prevent(event);
    } else if (code === KEY_ENTER) {
      activate(focusedElement());
      prevent(event);
    } else if (isBack(code) && hasContent) {
      // Com a tela já limpa, o Voltar segue o comportamento normal do navegador.
      clearScreen();
      prevent(event);
    }
  }

  // Clique (controle com ponteiro ou mouse no computador): foca e ativa o item.
  function onClick(event) {
    event = event || window.event;
    if (panelOpen) {
      closePanel();
      return;
    }
    var el = event.target || event.srcElement;
    while (el && el !== document.body) {
      for (var r = 0; r < rows.length; r++) {
        for (var c = 0; c < rows[r].items.length; c++) {
          if (rows[r].items[c] === el && rowAvailable(r)) {
            rowIndex = r;
            columns[r] = c;
            applyFocus();
            activate(el);
            return;
          }
        }
      }
      el = el.parentNode;
    }
  }

  // --- Pareamento ---

  function startPairing() {
    paired = false;
    show($('conteudo'), false);
    show($('pareamento'), true);
    rowIndex = 0;
    ensureFocus();
    setText($('codigo'), '...');
    setText($('pareamento-status'), 'Pedindo um código ao servidor…');
    request('POST', '/api/pair/start', {}, 10000, function (status, data) {
      if (status !== 200 || !data || !data.code) {
        setConnection(false);
        setText($('pareamento-status'), 'Não consegui falar com o servidor. Tentando de novo…');
        schedule(startPairing, 8000);
        return;
      }
      setConnection(true);
      pairingId = data.pairingId;
      setText($('codigo'), data.code.substring(0, 3) + ' ' + data.code.substring(3));
      setText($('pareamento-status'), 'Aguardando o celular…');
      schedule(checkPairing, 2000);
    });
  }

  function checkPairing() {
    request('POST', '/api/pair/status', { pairingId: pairingId }, 10000, function (status, data) {
      if (status === 200 && data && data.status === 'approved') {
        startMain();
        return;
      }
      if (status === 200 && data && data.status === 'expired') {
        startPairing();
        return;
      }
      setConnection(status === 200);
      schedule(checkPairing, 2000);
    });
  }

  // --- Tela principal com long-polling ---

  function startMain() {
    paired = true;
    show($('pareamento'), false);
    show($('conteudo'), true);
    clearScreen();
    rowIndex = firstContentRow();
    columns[rowIndex] = 0;
    ensureFocus();
    version = 0;
    failures = 0;
    poll();
  }

  function poll() {
    var url = '/api/state?since=' + version + '&wait=20&_=' + new Date().getTime();
    request('GET', url, null, 30000, function (status, data) {
      if (status === 200 && data) {
        failures = 0;
        setConnection(true);
        if (data.version !== version) {
          version = data.version;
          render(data);
        }
        schedule(poll, 50);
        return;
      }
      if (status === 401) {
        startPairing();
        return;
      }
      failures += 1;
      setConnection(false);
      schedule(poll, Math.min(10000, 1000 * Math.pow(2, failures)));
    });
  }

  function connect() {
    request('GET', '/api/tv/session?_=' + new Date().getTime(), null, 10000, function (status, data) {
      if (status !== 200 || !data) {
        setConnection(false, 'servidor inacessível');
        schedule(connect, 5000);
        return;
      }
      setConnection(true);
      show($('selo-demo'), data.mode === 'demo');
      if (data.paired) startMain();
      else startPairing();
    });
  }

  function init() {
    buildStaticCards();
    initRows();
    scale();
    tick();
    setInterval(tick, 30000);
    window.onresize = scale;
    document.addEventListener('keydown', onKey, false);
    document.addEventListener('click', onClick, false);
    ensureFocus();
    connect();
  }

  init();
})();
