/*
 * Claude TV: diagnóstico do navegador da TV.
 * ES5 puro, como a tela da TV. Coleta evidências (user agent, recursos de JavaScript e CSS,
 * rede, HTTPS e códigos das teclas do controle) e envia um relatório para o servidor.
 */
(function () {
  'use strict';

  var report = {
    versao: 1,
    pagina: 'diagnostico',
    coletadoEm: new Date().toISOString(),
    ambiente: {},
    recursos: {},
    sintaxe: {},
    css: {},
    rede: {},
    tls: {},
    teclas: [],
    erros: []
  };
  var focusIndex = 0;
  var buttons = [];

  function $(id) {
    return document.getElementById(id);
  }

  function now() {
    return new Date().getTime();
  }

  function setText(el, value) {
    el.textContent = value === null || value === undefined ? '' : String(value);
  }

  window.onerror = function (message, source, line) {
    report.erros.push(String(message) + ' (linha ' + line + ')');
    return false;
  };

  function addRow(group, name, value, ok) {
    var row = document.createElement('tr');
    var cells = [group, name, value];
    for (var i = 0; i < cells.length; i++) {
      var cell = document.createElement('td');
      setText(cell, cells[i]);
      row.appendChild(cell);
    }
    if (ok === true) row.className = 'ok';
    else if (ok === false) row.className = 'falha';
    $('resultados').appendChild(row);
  }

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

  // --- Ambiente ---

  function collectEnvironment() {
    var nav = window.navigator || {};
    var env = report.ambiente;
    env.userAgent = nav.userAgent || '';
    env.plataforma = nav.platform || '';
    env.idioma = nav.language || nav.userLanguage || '';
    env.tela = screen.width + 'x' + screen.height;
    env.janela = (window.innerWidth || 0) + 'x' + (window.innerHeight || 0);
    env.pixelRatio = window.devicePixelRatio || 1;
    env.endereco = location.protocol + '//' + location.host;
    env.cookiesHabilitados = nav.cookieEnabled === true;
    env.fusoHorarioMinutos = new Date().getTimezoneOffset();

    setText($('agente'), 'User agent: ' + env.userAgent);
    addRow('Ambiente', 'Tela', env.tela, null);
    addRow('Ambiente', 'Janela do navegador', env.janela, null);
    addRow('Ambiente', 'Pixel ratio', env.pixelRatio, null);
    addRow('Ambiente', 'Plataforma', env.plataforma, null);
    addRow('Ambiente', 'Idioma', env.idioma, null);
    addRow('Ambiente', 'Endereço', env.endereco, null);
    addRow('Ambiente', 'Cookies habilitados', env.cookiesHabilitados ? 'sim' : 'não', env.cookiesHabilitados);
  }

  // --- Recursos de JavaScript ---

  function feature(name, fn) {
    var ok;
    try {
      ok = Boolean(fn());
    } catch (e) {
      ok = false;
    }
    report.recursos[name] = ok;
    addRow('JavaScript', name, ok ? 'sim' : 'não', ok);
  }

  function storageWorks(storage) {
    var key = '__claudeTvTeste';
    storage.setItem(key, '1');
    var value = storage.getItem(key);
    storage.removeItem(key);
    return value === '1';
  }

  function collectFeatures() {
    feature('JSON', function () {
      return window.JSON && typeof JSON.parse === 'function';
    });
    feature('XMLHttpRequest', function () {
      return typeof XMLHttpRequest !== 'undefined';
    });
    feature('Function.prototype.bind (ES5)', function () {
      return typeof Function.prototype.bind === 'function';
    });
    feature('Array.prototype.forEach (ES5)', function () {
      return typeof Array.prototype.forEach === 'function';
    });
    feature('localStorage', function () {
      return storageWorks(window.localStorage);
    });
    feature('sessionStorage', function () {
      return storageWorks(window.sessionStorage);
    });
    feature('addEventListener', function () {
      return Boolean(document.addEventListener);
    });
    feature('querySelector', function () {
      return Boolean(document.querySelector);
    });
    feature('classList', function () {
      return 'classList' in document.documentElement;
    });
    feature('Promise', function () {
      return typeof Promise !== 'undefined';
    });
    feature('fetch', function () {
      return typeof window.fetch === 'function';
    });
    feature('EventSource', function () {
      return typeof window.EventSource !== 'undefined';
    });
    feature('WebSocket', function () {
      return typeof window.WebSocket !== 'undefined';
    });
    feature('requestAnimationFrame', function () {
      return Boolean(window.requestAnimationFrame || window.webkitRequestAnimationFrame);
    });
    feature('history.pushState', function () {
      return Boolean(window.history && window.history.pushState);
    });
    feature('Intl', function () {
      return typeof Intl !== 'undefined';
    });
    feature('speechSynthesis (voz)', function () {
      return 'speechSynthesis' in window;
    });
    feature('isSecureContext', function () {
      return window.isSecureContext === true;
    });

    var syntax = [
      ['ES2015 (const, arrow, class)', window.__claudeTvEs2015 === true],
      ['ES2017 (async/await)', window.__claudeTvEs2017 === true],
      ['ES2020 (?. e ??)', window.__claudeTvEs2020 === true]
    ];
    for (var i = 0; i < syntax.length; i++) {
      report.sintaxe[syntax[i][0]] = syntax[i][1];
      addRow('Sintaxe', syntax[i][0], syntax[i][1] ? 'sim' : 'não', syntax[i][1]);
    }
  }

  // --- CSS ---

  function cssFeature(name, ok) {
    report.css[name] = ok;
    addRow('CSS', name, ok ? 'sim' : 'não', ok);
  }

  function collectCss() {
    var style = document.createElement('div').style;
    cssFeature('flexbox moderno', 'flexWrap' in style || 'webkitFlexWrap' in style || 'WebkitFlexWrap' in style);
    cssFeature('flexbox antigo (-webkit-box)', 'WebkitBoxFlex' in style || 'webkitBoxFlex' in style);
    cssFeature('grid', 'gridTemplateColumns' in style);
    cssFeature('transições', 'transition' in style || 'webkitTransition' in style || 'WebkitTransition' in style);
    cssFeature('border-radius', 'borderRadius' in style || 'webkitBorderRadius' in style);
    style.width = '1rem';
    cssFeature('unidade rem', style.width === '1rem');
  }

  // --- Rede (servidor Claude TV) ---

  function pingSeries(remaining, times, done) {
    var started = now();
    request('GET', '/api/ping?_=' + started, null, 10000, function (status) {
      times.push(status === 200 ? now() - started : -1);
      if (remaining > 1) pingSeries(remaining - 1, times, done);
      else done(times);
    });
  }

  function testNetwork(done) {
    pingSeries(3, [], function (times) {
      var ok = times[0] >= 0 && times[1] >= 0 && times[2] >= 0;
      report.rede.pingMs = times;
      addRow('Rede', 'Servidor responde (3 pings, ms)', times.join(', '), ok);

      // Simula o long-polling da tela da TV: a resposta só chega depois de 8 segundos.
      var started = now();
      request('GET', '/api/ping?delay=8000&_=' + started, null, 20000, function (status) {
        var elapsed = now() - started;
        var held = status === 200 && elapsed >= 7000;
        report.rede.requisicaoLonga = { status: status, ms: elapsed };
        addRow('Rede', 'Requisição longa de 8 s (long-polling)', held ? 'funcionou (' + elapsed + ' ms)' : 'falhou (status ' + status + ')', held);
        done();
      });
    });
  }

  // --- HTTPS / TLS ---

  function testImage(name, url, done) {
    var image = new Image();
    var finished = false;
    var guard = setTimeout(function () {
      finish(false, 'não carregou em 10 s');
    }, 10000);
    function finish(ok, detail) {
      if (finished) return;
      finished = true;
      clearTimeout(guard);
      report.tls[name] = { url: url, ok: ok, detalhe: detail };
      addRow('HTTPS', name, detail, ok);
      done();
    }
    image.onload = function () {
      finish(true, 'carregou');
    };
    image.onerror = function () {
      finish(false, 'falhou (certificado, TLS ou rede)');
    };
    image.src = url + (url.indexOf('?') === -1 ? '?' : '&') + '_=' + now();
  }

  function testTls(done) {
    request('GET', '/api/info?_=' + now(), null, 10000, function (status, info) {
      var tests = [];
      if (status === 200 && info && info.https && info.https.enabled) {
        tests.push([
          'Servidor Claude TV em HTTPS (certificado local)',
          'https://' + location.hostname + ':' + info.https.port + '/diagnostico/probe.png'
        ]);
      } else {
        addRow('HTTPS', 'Servidor Claude TV em HTTPS', 'não configurado no servidor', null);
      }
      tests.push(['Site público com TLS moderno (google.com)', 'https://www.google.com/favicon.ico']);

      var index = 0;
      function next() {
        if (index >= tests.length) {
          done();
          return;
        }
        var test = tests[index];
        index += 1;
        testImage(test[0], test[1], next);
      }
      next();
    });
  }

  // --- Relatório ---

  function sendReport(final) {
    report.enviadoEm = new Date().toISOString();
    request('POST', '/api/diagnostics', report, 15000, function (status, data) {
      if (status === 200 && data && data.id) {
        setText($('status'), (final ? 'Testes concluídos. ' : '') + 'Relatório salvo no computador: ' + data.id);
        $('status').className = 'status ok';
      } else {
        setText($('status'), 'Não consegui enviar o relatório (status ' + status + '). Fotografe esta tela.');
        $('status').className = 'status falha';
      }
    });
  }

  // --- Teclas e navegação ---

  function applyFocus() {
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].className = i === focusIndex ? 'botao foco' : 'botao';
    }
  }

  function activate(button) {
    var action = button.getAttribute('data-acao');
    if (action === 'enviar') sendReport(false);
    else if (action === 'voltar') window.location.href = '/tv/';
  }

  function logKey(event) {
    var code = event.keyCode || event.which;
    var entry = { keyCode: code, key: event.key || null, keyIdentifier: event.keyIdentifier || null };
    report.teclas.push(entry);
    if (report.teclas.length > 80) report.teclas.shift();

    var row = document.createElement('tr');
    var values = [entry.keyCode, entry.key || '-', entry.keyIdentifier || '-'];
    for (var i = 0; i < values.length; i++) {
      var cell = document.createElement('td');
      setText(cell, values[i]);
      row.appendChild(cell);
    }
    var body = $('teclas');
    body.insertBefore(row, body.firstChild);
    while (body.childNodes.length > 15) body.removeChild(body.lastChild);
    return code;
  }

  function onKey(event) {
    event = event || window.event;
    var code = logKey(event);
    var handled = true;
    if (code === 37 || code === 38) focusIndex = (focusIndex + buttons.length - 1) % buttons.length;
    else if (code === 39 || code === 40) focusIndex = (focusIndex + 1) % buttons.length;
    else if (code === 13) activate(buttons[focusIndex]);
    else handled = false;
    applyFocus();
    if (handled) {
      if (event.preventDefault) event.preventDefault();
      event.returnValue = false;
    }
  }

  function init() {
    var spans = $('botoes').getElementsByTagName('span');
    for (var i = 0; i < spans.length; i++) buttons.push(spans[i]);
    applyFocus();
    document.addEventListener('keydown', onKey, false);
    $('botoes').addEventListener('click', function (event) {
      var target = event.target || event.srcElement;
      if (target && target.getAttribute && target.getAttribute('data-acao')) activate(target);
    }, false);

    collectEnvironment();
    collectFeatures();
    collectCss();
    setText($('status'), 'Testando a rede e o HTTPS… (leva uns 20 segundos)');
    testNetwork(function () {
      testTls(function () {
        sendReport(true);
      });
    });
  }

  init();
})();
