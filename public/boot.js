
/* Diagnóstico independente: informa falhas de módulo/importação diretamente na tela. */
(function () {
  var overlay = document.getElementById('apxLoad');
  var timer = null;
  window.__apxSetStatus = function (message) {
    if (window.__apxBootReady || window.__apxBootFailed) return;
    var msg = document.getElementById('apxLoadTxt');
    if (msg) msg.textContent = message;
  };
  window.__apxFail = function (title, detail) {
    if (window.__apxBootReady || window.__apxBootFailed) return;
    window.__apxBootFailed = true;
    if (timer) clearTimeout(timer);
    var msg = document.getElementById('apxLoadTxt');
    var more = document.getElementById('apxLoadDetail');
    var bar = document.getElementById('apxLoadBar');
    if (msg) { msg.textContent = title || 'Falha na inicialização'; msg.style.color = '#ffd08a'; msg.style.fontWeight = '600'; }
    if (more) { more.style.display = 'block'; more.textContent = detail || 'O navegador não informou detalhes.'; }
    if (bar) { bar.style.width = '100%'; bar.style.background = '#d68a45'; }
    if (overlay && !document.getElementById('apxRetry')) {
      var btn = document.createElement('button');
      btn.id = 'apxRetry'; btn.textContent = 'TENTAR NOVAMENTE';
      btn.style.cssText = 'margin-top:8px;padding:11px 22px;border:1px solid #9184d9;border-radius:8px;background:transparent;color:#fff;font:600 14px system-ui;cursor:pointer';
      btn.onclick = function () { location.reload(); };
      overlay.appendChild(btn);
    }
  };
  window.addEventListener('error', function (e) {
    if (window.__apxBootReady || window.__apxBootFailed) return;
    var where = e.filename ? (' | arquivo: ' + e.filename.split('/').pop() + (e.lineno ? ':' + e.lineno : '')) : '';
    window.__apxFail('Erro JavaScript durante a inicialização', (e.message || 'Erro não identificado') + where);
  });
  window.addEventListener('unhandledrejection', function (e) {
    if (window.__apxBootReady || window.__apxBootFailed) return;
    var r = e.reason, message = r && (r.message || String(r)) || 'Promise rejeitada sem detalhes';
    window.__apxFail('Falha em uma operação assíncrona', message);
  });
  timer = setTimeout(function () {
    if (window.__apxBootReady || window.__apxBootFailed) return;
    window.__apxSetStatus('Ainda aguardando o motor gráfico. Se isso persistir, a tela mostrará a falha detectada.');
    var more = document.getElementById('apxLoadDetail');
    if (more) { more.style.display = 'block'; more.textContent = 'O módulo principal ainda não concluiu a carga. Isso costuma ocorrer quando o navegador não consegue acessar uma CDN externa.'; }
  }, 12000);
})();
