import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ambienteSeguro, encerrarArvore } from '../src/processos.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const arquivo = join(raiz, 'docs/catalogo/design-system__integrex-ia.html');
const pastaPrints = join(raiz, 'relatorios/fila/prints');
const navegador = [join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'), join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')].find(existsSync);
if (!navegador) throw new Error('Navegador não encontrado. Instale Edge ou Chrome para verificar o catálogo.');

function conectar(endereco) {
  return new Promise((concluir, rejeitar) => {
    const socket = new WebSocket(endereco);
    socket.addEventListener('open', () => concluir(socket), { once: true });
    socket.addEventListener('error', rejeitar, { once: true });
  });
}

await comPastaVazia(async perfil => {
  let socket;
  const browser = spawn(navegador, ['--headless=new', '--disable-background-networking', '--disable-sync', '--no-first-run', '--no-default-browser-check', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, 'about:blank'], { shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], env: ambienteSeguro() });
  const navegadorEncerrado = new Promise(concluir => browser.once('close', concluir));
  try {
    const endereco = await new Promise((concluir, rejeitar) => {
      const timer = setTimeout(() => rejeitar(new Error('O navegador não iniciou em dez segundos.')), 10_000);
      let saida = '';
      browser.stderr.on('data', parte => { saida = (saida + parte).slice(-8000); const encontrado = /DevTools listening on (ws:\/\/[^\s]+)/.exec(saida); if (encontrado) { clearTimeout(timer); concluir(encontrado[1]); } });
      browser.once('error', erro => { clearTimeout(timer); rejeitar(erro); });
      browser.once('exit', () => { clearTimeout(timer); rejeitar(new Error('O navegador encerrou antes da verificação.')); });
    });
    socket = await conectar(endereco);
    let sequencia = 0;
    const pendentes = new Map();
    const ouvintes = new Map();
    const erros = [];
    const externas = [];
    socket.addEventListener('message', evento => {
      const mensagem = JSON.parse(String(evento.data));
      if (mensagem.id) {
        const pendente = pendentes.get(mensagem.id);
        if (!pendente) return;
        pendentes.delete(mensagem.id);
        clearTimeout(pendente.timer);
        if (mensagem.error) pendente.rejeitar(new Error(mensagem.error.message));
        else pendente.concluir(mensagem.result);
      } else {
        if (mensagem.method === 'Runtime.exceptionThrown') erros.push(mensagem.params.exceptionDetails.text);
        if (mensagem.method === 'Network.requestWillBeSent' && /^https?:/.test(mensagem.params.request.url)) externas.push(mensagem.params.request.url);
        ouvintes.get(mensagem.method)?.(mensagem.params);
      }
    });
    function enviar(method, params = {}, sessionId) {
      return new Promise((concluir, rejeitar) => {
        const id = ++sequencia;
        const timer = setTimeout(() => { pendentes.delete(id); rejeitar(new Error(`Tempo esgotado: ${method}`)); }, 10_000);
        pendentes.set(id, { concluir, rejeitar, timer });
        socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    }
    const alvo = await enviar('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await enviar('Target.attachToTarget', { targetId: alvo.targetId, flatten: true });
    const comando = (metodo, parametros) => enviar(metodo, parametros, sessionId);
    const avaliar = async expressao => {
      const resultado = await comando('Runtime.evaluate', { expression: expressao, returnByValue: true, awaitPromise: true });
      if (resultado.exceptionDetails) throw new Error(resultado.exceptionDetails.exception?.description ?? 'Erro no JavaScript do catálogo.');
      return resultado.result.value;
    };
    await comando('Page.enable');
    await comando('Runtime.enable');
    await comando('Network.enable');
    await comando('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] });
    const carregado = new Promise(concluir => ouvintes.set('Page.loadEventFired', concluir));
    await comando('Page.navigate', { url: pathToFileURL(arquivo).href });
    await carregado;
    await avaliar('document.fonts.ready.then(() => true)');
    await avaliar("document.documentElement.style.overflowAnchor = 'none'");
    await mkdir(pastaPrints, { recursive: true });
    const contraste = String.raw`(() => {
      function rgb(texto) { const numeros = texto.match(/[\d.]+/g)?.map(Number) ?? [0,0,0]; return [...numeros.slice(0,3), numeros[3] ?? 1]; }
      function fundo(elemento) {
        if (!elemento) return [255,255,255,1];
        const cor = rgb(getComputedStyle(elemento).backgroundColor);
        if (cor[3] === 1) return cor;
        const anterior = fundo(elemento.parentElement);
        return cor.slice(0,3).map((canal, indice) => canal * cor[3] + anterior[indice] * (1-cor[3])).concat(1);
      }
      function luminancia(cor) { return cor.slice(0,3).map(canal => { const valor = canal/255; return valor <= .04045 ? valor/12.92 : ((valor+.055)/1.055)**2.4; }).reduce((soma, canal, indice) => soma + canal * [.2126,.7152,.0722][indice], 0); }
      const falhas = [];
      let menor = Infinity;
      const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (textos.nextNode()) {
        const nodo = textos.currentNode;
        const elemento = nodo.parentElement;
        if (!nodo.textContent.trim() || !elemento || elemento.closest('script,style,[hidden],template') || !elemento.getClientRects().length) continue;
        const estilo = getComputedStyle(elemento);
        if (estilo.visibility !== 'visible') continue;
        const frente = luminancia(rgb(estilo.color));
        const atras = luminancia(fundo(elemento));
        const razao = (Math.max(frente,atras)+.05)/(Math.min(frente,atras)+.05);
        const tamanho = parseFloat(estilo.fontSize);
        const minimo = tamanho >= 24 || (tamanho >= 18.66 && Number(estilo.fontWeight) >= 700) ? 3 : 4.5;
        menor = Math.min(menor,razao);
        if (razao + .01 < minimo) falhas.push({ texto:nodo.textContent.trim().slice(0,70), razao:Math.round(razao*100)/100, minimo });
      }
      return { menor:Math.round(menor*100)/100, falhas };
    })()`;
    const medidas = [];
    const contrastes = [];
    const modos = ['automatico', 'claude', 'chatgpt', 'comparar', 'revisar'];
    async function capturar(nome, seletor) {
      await avaliar("document.getElementById('retorno-catalogo').textContent = ''");
      await avaliar('window.scrollTo(0,0)');
      await avaliar('new Promise(concluir => requestAnimationFrame(() => requestAnimationFrame(concluir)))');
      let clip;
      if (seletor) clip = await avaliar(`(() => { const area = document.querySelector(${JSON.stringify(seletor)}).getBoundingClientRect(); return { x:Math.max(0,area.left+scrollX), y:Math.max(0,area.top+scrollY), width:area.width, height:area.height, scale:1 }; })()`);
      else await avaliar('window.scrollTo(0,0)');
      await avaliar('Promise.all(document.getAnimations().map(animacao => animacao.finished)).then(() => true)');
      const captura = await comando('Page.captureScreenshot', { format: 'png', captureBeyondViewport: Boolean(clip), ...(clip ? { clip } : {}) });
      await writeFile(join(pastaPrints, nome), Buffer.from(captura.data, 'base64'));
    }
    for (const tema of ['claro', 'escuro']) {
      await avaliar(`if (document.documentElement.dataset.tema !== ${JSON.stringify(tema)}) document.getElementById('trocar-tema').click()`);
      assert.equal(await avaliar('document.documentElement.dataset.tema'), tema);
      for (const largura of [1440, 1024, 760, 390]) {
        await comando('Emulation.setDeviceMetricsOverride', { width: largura, height: 1000, deviceScaleFactor: 1, mobile: false });
        await capturar(`visao-geral-${tema}-${largura}.png`);
        for (const modo of modos) {
          await avaliar(`selecionarModo(${JSON.stringify(modo)})`);
          const medidasModo = await avaliar(String.raw`(() => {
            const paragrafo = document.querySelector('[data-painel-modo]:not([hidden]) [data-texto-resposta]');
            const original = paragrafo?.textContent;
            if (paragrafo) paragrafo.textContent = 'Texto longo para leitura. '.repeat(80) + 'palavramuitolonga'.repeat(50);
            const codigo = document.querySelector('.ix-codigo code');
            const codigoOriginal = codigo.textContent;
            codigo.textContent += '\n' + 'codigo_largo_'.repeat(100);
            const fora = [...document.querySelectorAll('body *')].filter(elemento => {
              if (!elemento.getClientRects().length || elemento.closest('pre,script,style,template,[hidden]') || elemento.classList.contains('ix-pular')) return false;
              const area = elemento.getBoundingClientRect();
              return area.width > 0 && (area.right > innerWidth+1 || area.left < -1);
            }).slice(0,8).map(elemento => ({ tag:elemento.tagName,classe:elemento.className }));
            const resultado = { largura:innerWidth, documento:document.documentElement.scrollWidth, fora };
            if (paragrafo) paragrafo.textContent = original;
            codigo.textContent = codigoOriginal;
            return resultado;
          })()`);
          medidas.push({ tema, largura, modo, ...medidasModo });
          assert.ok(medidasModo.documento <= largura, `Página alargada: ${JSON.stringify(medidas.at(-1))}`);
          assert.deepEqual(medidasModo.fora, [], `Elemento fora da tela: ${JSON.stringify(medidas.at(-1))}`);
          const contrasteModo = await avaliar(contraste);
          assert.deepEqual(contrasteModo.falhas, [], `Contraste: ${JSON.stringify(contrasteModo.falhas)}`);
          if (largura === 1440) contrastes.push({ tema, modo, ...contrasteModo });
          if (modo === 'automatico' || largura === 1440) await capturar(`chat-${modo}-${tema}-${largura}.png`, `[data-painel-modo="${modo}"] .ix-app`);
        }
      }
    }
    await avaliar("selecionarModo('automatico'); document.getElementById('aba-automatico').focus()");
    async function tecla(key, code, numero) { await comando('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: numero, ...(key === 'Enter' ? { text: '\r' } : {}) }); await comando('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: numero }); }
    await tecla('ArrowRight', 'ArrowRight', 39);
    assert.equal(await avaliar('document.activeElement.dataset.abaModo'), 'claude');
    await tecla('End', 'End', 35);
    assert.equal(await avaliar('document.activeElement.dataset.abaModo'), 'revisar');
    await tecla('Home', 'Home', 36);
    assert.equal(await avaliar('document.activeElement.dataset.abaModo'), 'automatico');
    await avaliar("document.querySelector('#painel-automatico [data-modo]').value = 'comparar'; document.querySelector('#painel-automatico [data-modo]').dispatchEvent(new Event('change', { bubbles:true })); selecionarModo('automatico')");
    assert.equal(await avaliar("document.querySelector('#painel-automatico [data-modo]').value"), 'automatico');
    assert.equal(await avaliar("document.querySelector('#painel-automatico form [data-contador]').textContent"), '1 chamada');
    await avaliar("document.querySelector('#painel-automatico [data-acao=historico]').focus()");
    await tecla(' ', 'Space', 32);
    assert.equal(await avaliar("document.activeElement.getAttribute('aria-pressed')"), 'true');
    await avaliar("document.querySelector('#painel-automatico form').requestSubmit()");
    assert.equal(await avaliar("document.querySelector('#painel-automatico textarea').getAttribute('aria-invalid')"), 'true');
    await avaliar("document.querySelector('#painel-automatico textarea').value = '<img src=x onerror=alert(1)> ação & 100%'; document.querySelector('#painel-automatico form').requestSubmit()");
    assert.equal(await avaliar("document.querySelector('#painel-automatico [data-conversa] img') === null"), true);
    assert.ok(await avaliar("document.querySelector('#painel-automatico [data-conversa]').textContent.includes('<img src=x onerror=alert(1)>')"));
    await avaliar("document.querySelector('#painel-automatico [data-acao=nova]').click()");
    assert.equal(await avaliar("document.querySelector('#painel-automatico [data-conversa] h3').textContent"), 'Uma conversa nova.');
    await avaliar("document.querySelector('#conjunto [data-acao=preferir]').click()");
    assert.equal(await avaliar("document.querySelector('#conjunto [data-acao=preferir]').getAttribute('aria-pressed')"), 'true');
    await avaliar("document.querySelector('#retorno [data-acao=cancelar]').click()");
    assert.match(await avaliar("document.querySelector('[data-espera]').textContent"), /cancelado/);
    await avaliar("document.querySelector('#acoes [data-acao=indisponivel]').click()");
    assert.match(await avaliar("document.getElementById('retorno-catalogo').textContent"), /indisponível/);
    await avaliar("Object.defineProperty(navigator, 'clipboard', { configurable:true, value:{ writeText:async () => { throw new Error('Cópia indisponível no teste'); } } }); document.querySelector('#respostas [data-acao=copiar]').click(); new Promise(concluir => queueMicrotask(concluir))");
    assert.equal(await avaliar("document.getElementById('copiar-manual').open"), true);
    await tecla('Escape', 'Escape', 27);
    assert.equal(await avaliar("document.getElementById('copiar-manual').open"), false);
    await avaliar("Object.defineProperty(navigator, 'clipboard', { configurable:true, value:{ writeText:async () => {} } }); document.querySelector('#respostas [data-acao=copiar]').click(); new Promise(concluir => queueMicrotask(concluir))");
    assert.equal(await avaliar("document.getElementById('retorno-catalogo').textContent"), 'Resposta copiada.');
    await avaliar("document.querySelector('#painel-automatico .ix-uso summary').focus()");
    await tecla('Enter', 'Enter', 13);
    assert.equal(await avaliar("document.querySelector('#painel-automatico .ix-uso').open"), true);
    const teclado = [];
    await avaliar("document.activeElement.blur(); document.body.tabIndex = -1; document.body.focus(); window.scrollTo(0,0)");
    const quantidade = await avaliar("[...document.querySelectorAll('a[href],button,input,textarea,select,summary,[tabindex]')].filter(elemento => elemento.getClientRects().length && elemento.tabIndex >= 0 && !elemento.closest('[hidden],dialog:not([open])')).length");
    for (let indice = 0; indice < quantidade; indice++) {
      await tecla('Tab', 'Tab', 9);
      const foco = await avaliar("({ visivel:document.activeElement.matches(':focus-visible'), contorno:parseFloat(getComputedStyle(document.activeElement).outlineWidth), nome:document.activeElement.tagName })");
      assert.equal(foco.visivel, true);
      assert.ok(foco.contorno >= 2);
      teclado.push(foco.nome);
    }
    const rotulos = await avaliar("[...document.querySelectorAll('textarea:not([readonly]),select,input')].filter(elemento => !elemento.labels?.length).map(elemento => elemento.id)");
    assert.deepEqual(rotulos, []);
    assert.deepEqual(erros, []);
    assert.deepEqual(externas, []);
    const resultado = { arquivo: 'docs/catalogo/design-system__integrex-ia.html', bytes: (await stat(arquivo)).size, cenarios: medidas.length, medidas, contrastes, controlesPercorridos: teclado.length, errosJavaScript: erros, pedidosExternos: externas, interacoes: 'abas, setas, Enter, Espaço, envio vazio e seguro, nova conversa, preferência, cancelamento, indisponível e detalhes passaram' };
    await writeFile(join(raiz, 'relatorios/fila/03-verificacao.json'), JSON.stringify(resultado, null, 2));
    console.log(JSON.stringify({ cenarios: resultado.cenarios, bytes: resultado.bytes, controlesPercorridos: teclado.length, menorContraste: Math.min(...contrastes.map(item => item.menor)), errosJavaScript: erros.length, pedidosExternos: externas.length, prints: 'relatorios/fila/prints/' }, null, 2));
  } catch (erro) {
    console.error(erro);
    throw erro;
  } finally {
    socket?.close();
    await encerrarArvore(browser);
    await navegadorEncerrado;
  }
});
