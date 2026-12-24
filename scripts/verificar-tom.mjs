// Verifica a tela "Tom de voz" (tarefa 11f): contador, limite de 1.500, salvar, Voltar ao anterior e contraste, sem chamada real.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { contraste } from './verificar-app.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const prints = fileURLToPath(new URL('../relatorios/fila/prints/11f/', import.meta.url));
await mkdir(prints, { recursive: true });
const resultado = { prints: 0, errosJavaScript: 0 };
await comPastaVazia(async raiz => {
  const pastaDados = join(raiz, 'dados'); await mkdir(pastaDados);
  await writeFile(join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [], mostrarAntes: true }));
  await writeFile(join(pastaDados, 'tom.md'), 'Tom inicial de teste.');
  const sistema = await criarServidor({ porta: 0, pastaDados, conectores: [criarSimulado({ id: 'claude', nome: 'Claude' }), criarSimulado({ id: 'codex', nome: 'ChatGPT' })] });
  try {
    await comNavegador(async browser => {
      const esperar = async (condicao, mensagem) => { const comeco = Date.now(); while (!await browser.avaliar(condicao)) { if (Date.now() - comeco > 15_000) throw new Error(mensagem); await new Promise(c => setTimeout(c, 200)); } };
      const clicar = nome => browser.avaliar(`[...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === ${JSON.stringify(nome)} && !b.hidden).click()`);
      const abrirTela = async () => {
        await browser.abrir(sistema.endereco + '/');
        await esperar("document.querySelectorAll('[data-modo]').length >= 2", 'A tela não abriu.');
        await browser.avaliar("document.querySelector('[aria-label=\"Configurações\"]').click()");
        await esperar("Boolean([...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Tom de voz'))", 'Sem botão Tom de voz.');
        await clicar('Tom de voz');
        await esperar("Boolean(document.querySelector('dialog[open] textarea'))", 'A tela Tom de voz não abriu.');
      };
      for (const [tema, largura] of [['claro', 1440], ['escuro', 390]]) {
        await browser.tema(tema); await browser.tamanho(largura, largura === 390 ? 844 : 1000, largura === 390);
        await abrirTela();
        if (tema === 'claro') {
          assert.equal(await browser.avaliar("document.querySelector('dialog[open] textarea').value"), 'Tom inicial de teste.');
          // Acima do limite: aviso e Salvar desligado.
          await browser.avaliar("{ const t = document.querySelector('dialog[open] textarea'); t.value = 'x'.repeat(1501); t.dispatchEvent(new Event('input')) }");
          assert.match(await browser.avaliar("[...document.querySelectorAll('dialog[open] .ix-secundario')].at(-1).textContent"), /1\.501 de 1\.500/);
          assert.equal(await browser.avaliar("[...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Salvar tom de voz').disabled"), true);
          assert.equal(await browser.avaliar("document.querySelector('dialog[open] .ix-aviso--erro').hidden"), false);
          await browser.capturar(join(prints, 'tom-limite-claro-1440.png')); resultado.prints++;
          await browser.avaliar("{ const t = document.querySelector('dialog[open] textarea'); t.value = 'Tom novo de teste.'; t.dispatchEvent(new Event('input')) }");
          await clicar('Salvar tom de voz');
          await esperar("!document.querySelector('dialog[open] textarea')", 'Não salvou.');
          assert.equal(await readFile(join(pastaDados, 'tom.md'), 'utf8'), 'Tom novo de teste.');
        } else {
          // Voltar ao anterior aparece depois de salvar e devolve o texto antigo.
          await clicar('Voltar ao anterior');
          await esperar("document.querySelector('dialog[open] textarea').value === 'Tom inicial de teste.'", 'Voltar ao anterior não funcionou.');
          resultado.voltou = true;
        }
        const cores = await browser.avaliar(contraste);
        assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
        assert.equal(await browser.avaliar('document.documentElement.scrollWidth <= window.innerWidth'), true, 'Sem rolagem horizontal.');
        await browser.capturar(join(prints, `tom-${tema}-${largura}.png`)); resultado.prints++;
      }
      resultado.errosJavaScript = browser.erros.length; if (browser.erros.length) console.error(browser.erros);
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
});
assert.equal(resultado.errosJavaScript, 0);
console.log(JSON.stringify({ ...resultado, pastaPrints: 'relatorios/fila/prints/11f/' }, null, 2));
