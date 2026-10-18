/*
 * Claude TV: tela da TV.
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
    idle: 'Pronto. Fale pelo celular.',
    listening: 'Ouvindo…',
    processing: 'Pensando…',
    done: 'Pronto',
    confirm: 'Confirme no celular',
    error: 'Algo deu errado'
  };

  var timer = null;
  var version = 0;
  var failures = 0;
  var pairingId = null;
  var focusables = [];
  var focusIndex = 0;
  var helpOpen = false;
  var hasContent = false;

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
  }

  // --- Pareamento ---

  function startPairing() {
    show($('principal'), false);
    show($('pareamento'), true);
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
    show($('pareamento'), false);
    show($('principal'), true);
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

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function renderResults(results) {
    var list = $('resultados');
    clearChildren(list);
    for (var i = 0; i < results.length; i++) {
      var item = document.createElement('li');
      item.className = 'item focavel';
      item.setAttribute('data-url', results[i].url);
      var title = document.createElement('span');
      setText(title, results[i].title);
      var domain = document.createElement('span');
      domain.className = 'dominio';
      setText(domain, results[i].domain);
      item.appendChild(title);
      item.appendChild(domain);
      list.appendChild(item);
    }
    show(list, results.length > 0);
  }

  function renderExamples(examples) {
    var list = $('exemplos');
    clearChildren(list);
    for (var i = 0; i < examples.length; i++) {
      var item = document.createElement('li');
      setText(item, '“' + examples[i] + '”');
      list.appendChild(item);
    }
    show(list, examples.length > 0);
  }

  function render(state) {
    show($('selo-demo'), state.mode === 'demo');
    var status = $('estado');
    setText(status, STATUS_TEXT[state.status] || state.status);
    status.className = 'estado estado-' + state.status;

    setText($('transcricao'), state.transcript ? 'Você disse: “' + state.transcript + '”' : '');
    var text = state.status === 'error' ? state.error || 'Erro.' : state.response;
    setText($('resposta'), text);

    var actionText = '';
    if (state.pending) actionText = state.pending.description + ' Confirme no celular.';
    else if (state.action && state.action.message && state.action.status !== 'ok' && state.action.message !== text) {
      actionText = state.action.message;
    }
    setText($('acao'), actionText);
    show($('acao'), actionText !== '');

    renderExamples(state.examples || []);
    renderResults(state.results || []);
    hasContent = Boolean(state.transcript || text);
    collectFocusables();
  }

  function clearScreen() {
    setText($('estado'), STATUS_TEXT.idle);
    $('estado').className = 'estado estado-idle';
    setText($('transcricao'), '');
    setText($('resposta'), '');
    show($('acao'), false);
    renderExamples([]);
    renderResults([]);
    hasContent = false;
    collectFocusables();
  }

  // --- Navegação pelo controle remoto ---

  function collectFocusables() {
    var i;
    focusables = [];
    var items = $('resultados').getElementsByTagName('li');
    for (i = 0; i < items.length; i++) focusables.push(items[i]);
    var buttons = $('rodape').getElementsByTagName('span');
    for (i = 0; i < buttons.length; i++) focusables.push(buttons[i]);
    if (focusIndex >= focusables.length) focusIndex = focusables.length - 1;
    if (focusIndex < 0) focusIndex = 0;
    applyFocus();
  }

  function applyFocus() {
    for (var i = 0; i < focusables.length; i++) {
      if (i === focusIndex) addClass(focusables[i], 'foco');
      else removeClass(focusables[i], 'foco');
    }
    var current = focusables[focusIndex];
    var url = current ? current.getAttribute('data-url') : null;
    setText($('detalhe'), url || '');
    show($('detalhe'), Boolean(url));
  }

  function moveFocus(delta) {
    if (focusables.length === 0) return;
    focusIndex = (focusIndex + delta + focusables.length) % focusables.length;
    applyFocus();
  }

  function toggleHelp(open) {
    helpOpen = open;
    show($('ajuda'), open);
  }

  function activate(el) {
    var action = el ? el.getAttribute('data-acao') : null;
    if (action === 'limpar') clearScreen();
    else if (action === 'ajuda') toggleHelp(true);
    else if (action === 'diagnostico') window.location.href = '/diagnostico/';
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
    if (helpOpen) {
      if (isBack(code) || code === KEY_ENTER) {
        toggleHelp(false);
        prevent(event);
      }
      return;
    }
    if (code === KEY_LEFT || code === KEY_UP) {
      moveFocus(-1);
      prevent(event);
    } else if (code === KEY_RIGHT || code === KEY_DOWN) {
      moveFocus(1);
      prevent(event);
    } else if (code === KEY_ENTER) {
      activate(focusables[focusIndex]);
      prevent(event);
    } else if (isBack(code) && hasContent) {
      // Com a tela já limpa, o Voltar segue o comportamento normal do navegador.
      clearScreen();
      prevent(event);
    }
  }

  function onClick(event) {
    event = event || window.event;
    var el = event.target || event.srcElement;
    while (el && el !== document.body) {
      for (var i = 0; i < focusables.length; i++) {
        if (focusables[i] === el) {
          focusIndex = i;
          applyFocus();
          activate(el);
          return;
        }
      }
      el = el.parentNode;
    }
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
    scale();
    tick();
    setInterval(tick, 30000);
    window.onresize = scale;
    document.addEventListener('keydown', onKey, false);
    $('rodape').addEventListener('click', onClick, false);
    $('ajuda').addEventListener('click', function () {
      toggleHelp(false);
    }, false);
    collectFocusables();
    connect();
  }

  init();
})();
