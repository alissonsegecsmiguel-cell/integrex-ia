import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ambienteSeguro, encerrarArvore } from '../../src/processos.mjs';
import { comPastaVazia } from '../../src/conectores/comum.mjs';

export async function comNavegador(acao, { origemLocal } = {}) {
  const executavel = [join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'), join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')].find(existsSync);
  if (!executavel) throw new Error('Edge ou Chrome não encontrado para a verificação visual.');
  return comPastaVazia(async perfil => {
    let socket;
    const browser = spawn(executavel, ['--headless=new', '--disable-background-networking', '--disable-sync', '--no-first-run', '--no-default-browser-check', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--force-device-scale-factor=1', `--user-data-dir=${perfil}`, 'about:blank'], { shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], env: ambienteSeguro() });
    const encerrado = new Promise(concluir => browser.once('close', concluir));
    try {
      const endereco = await new Promise((concluir, rejeitar) => {
        const timer = setTimeout(() => rejeitar(new Error('Navegador não iniciou.')), 10000);
        let saida = '';
        browser.stderr.on('data', parte => { saida = (saida + parte).slice(-8000); const resultado = /DevTools listening on (ws:\/\/[^\s]+)/.exec(saida); if (resultado) { clearTimeout(timer); concluir(resultado[1]); } });
        browser.once('error', erro => { clearTimeout(timer); rejeitar(erro); });
        browser.once('exit', () => { clearTimeout(timer); rejeitar(new Error('Navegador encerrou antes de iniciar.')); });
      });
      socket = new WebSocket(endereco);
      await new Promise((concluir, rejeitar) => { socket.addEventListener('open', concluir, { once: true }); socket.addEventListener('error', rejeitar, { once: true }); });
      let sequencia = 0;
      let sessionId;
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
          if (mensagem.error) pendente.rejeitar(new Error(mensagem.error.message)); else pendente.concluir(mensagem.result);
        } else {
          if (mensagem.method === 'Runtime.exceptionThrown') erros.push(mensagem.params.exceptionDetails.exception?.description ?? mensagem.params.exceptionDetails.text);
          if (mensagem.method === 'Network.requestWillBeSent' && /^https?:/.test(mensagem.params.request.url) && (!origemLocal || new URL(mensagem.params.request.url).origin !== origemLocal)) externas.push(mensagem.params.request.url);
          ouvintes.get(mensagem.method)?.(mensagem.params);
        }
      });
      function enviar(method, params = {}, sessao = sessionId) {
        return new Promise((concluir, rejeitar) => {
          const id = ++sequencia;
          const timer = setTimeout(() => { pendentes.delete(id); rejeitar(new Error('Tempo esgotado: ' + method)); }, 10000);
          pendentes.set(id, { concluir, rejeitar, timer });
          socket.send(JSON.stringify({ id, method, params, ...(sessao ? { sessionId: sessao } : {}) }));
        });
      }
      const alvo = await enviar('Target.createTarget', { url: 'about:blank' });
      ({ sessionId } = await enviar('Target.attachToTarget', { targetId: alvo.targetId, flatten: true }));
      const avaliar = async expressao => {
        const resultado = await enviar('Runtime.evaluate', { expression: expressao, returnByValue: true, awaitPromise: true });
        if (resultado.exceptionDetails) throw new Error(resultado.exceptionDetails.exception?.description ?? 'Erro no JavaScript da página.');
        return resultado.result.value;
      };
      await enviar('Page.enable');
      await enviar('Runtime.enable');
      await enviar('Network.enable');
      if (origemLocal) {
        if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origemLocal)) throw new Error('Origem de teste não local.');
        ouvintes.set('Fetch.requestPaused', evento => {
          const permitida = new URL(evento.request.url).origin === origemLocal;
          void enviar(permitida ? 'Fetch.continueRequest' : 'Fetch.failRequest', { requestId: evento.requestId, ...(permitida ? {} : { errorReason: 'BlockedByClient' }) }).catch(() => {});
        });
        await enviar('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] });
      } else await enviar('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] });
      const abrir = async arquivo => {
        const carregado = new Promise(concluir => ouvintes.set('Page.loadEventFired', concluir));
        await enviar('Page.navigate', { url: /^http:\/\/127\.0\.0\.1:\d+\//.test(arquivo) ? arquivo : pathToFileURL(arquivo).href });
        await carregado;
        await avaliar('document.fonts.ready.then(() => true)');
      };
      const tamanho = (width, height = 1000, toque = false) => enviar('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: toque });
      const tema = nome => enviar('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: nome === 'escuro' ? 'dark' : 'light' }] });
      const tecla = async (key, code, numero, shift = false) => {
        await enviar('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: numero, modifiers: shift ? 8 : 0, ...(key === 'Enter' ? { text: '\r' } : {}) });
        await enviar('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: numero, modifiers: shift ? 8 : 0 });
        await avaliar('new Promise(concluir => requestAnimationFrame(() => requestAnimationFrame(concluir)))');
      };
      const capturar = async arquivo => {
        await avaliar('new Promise(concluir => requestAnimationFrame(() => requestAnimationFrame(concluir)))');
        const resultado = await enviar('Page.captureScreenshot', { format: 'png' });
        const bytes = Buffer.from(resultado.data, 'base64');
        await writeFile(arquivo, bytes);
        return resultado.data;
      };
      return await acao({ enviar, avaliar, abrir, tamanho, tema, tecla, capturar, erros, externas });
    } finally {
      socket?.close();
      await encerrarArvore(browser);
      await encerrado;
    }
  });
}
