// Nunca tela muda: se a tela não montar em 5 segundos (por exemplo, um arquivo de versão diferente falhou), mostra o aviso.
// Script comum, sem depender do app.mjs. Um único temporizador.
setTimeout(function () {
  if (document.documentElement.dataset.montado === '1') return;
  var aviso = document.getElementById('aviso-versao');
  if (aviso) aviso.hidden = false;
}, 5000);
