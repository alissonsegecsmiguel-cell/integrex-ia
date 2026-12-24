// Verifica a tela "Outras IAs" (tarefa 06): lista, aviso de custo ao ligar IA paga e contraste, sem chamada real.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { contraste } from './verificar-app.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const prints = fileURLToPath(new URL('../relatorios/fila/prints/06/', import.meta.url));
await mkdir(prints, { recursive: true });
const resultado = { prints: 0 };
await comPastaVazia(async raiz => {
  const pastaDados = join(raiz, 'dados'); await mkdir(pastaDados);
  await writeFile(join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [], mostrarAntes: true }));
  const sistema = await criarServidor({ porta: 0, pastaDados, conectores: [criarSimulado({ id: 'claude', nome: 'Claude' }), criarSimulado({ id: 'codex', nome: 'ChatGPT' })], buscarIa: async () => { throw new Error('Nenhuma chamada real.'); } });
  try {
    await comNavegador(async browser => {
      const esperar = async (condicao, mensagem) => { const comeco = Date.now(); while (!await browser.avaliar(condicao)) { if (Date.now() - comeco > 15_000) throw new Error(mensagem); await new Promise(c => setTimeout(c, 200)); } };
      for (const [tema, largura] of [['claro', 1440], ['escuro', 390]]) {
        await browser.tema(tema); await browser.tamanho(largura, largura === 390 ? 844 : 1000, largura === 390);
        await browser.abrir(sistema.endereco + '/');
        await esperar("document.querySelectorAll('[data-modo]').length >= 2", 'A tela não abriu.');
        await browser.avaliar("document.querySelector('[aria-label=\"Configurações\"]').click()");
        await esperar("Boolean([...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Outras IAs'))", 'Sem botão Outras IAs.');
        await browser.avaliar("[...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Outras IAs').click()");
        await esperar("document.querySelectorAll('dialog[open] .ix-email-item').length === 2", 'A lista não apareceu.');
        resultado.lista = await browser.avaliar("[...document.querySelectorAll('dialog[open] .ix-email-item > p')].map(p => p.textContent)");
        assert.deepEqual(resultado.lista, ['Modelo local · desligada', 'Serviço pago · desligada']);
        await browser.avaliar("[...[...document.querySelectorAll('dialog[open] .ix-email-item')][1].querySelectorAll('button')].find(b => b.textContent === 'Ligar').click()");
        await esperar("Boolean([...document.querySelectorAll('dialog[open] h2')].find(h => h.textContent === 'Ligar Serviço pago'))", 'O aviso de custo não apareceu.');
        assert.match(await browser.avaliar("[...document.querySelectorAll('dialog[open]')].at(-1).textContent"), /cobra por uso, fora dos planos/);
        const cores = await browser.avaliar(contraste);
        assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
        await browser.capturar(join(prints, `outras-ias-${tema}-${largura}.png`)); resultado.prints++;
      }
      // Agentes de fora (tarefa 07): ligar, criar agente, senha mostrada uma vez e some ao reabrir.
      for (const [tema, largura] of [['claro', 1440], ['escuro', 390]]) {
        await browser.tema(tema); await browser.tamanho(largura, largura === 390 ? 844 : 1000, largura === 390);
        await browser.abrir(sistema.endereco + '/');
        await esperar("document.querySelectorAll('[data-modo]').length >= 2", 'A tela não abriu.');
        await browser.avaliar("document.querySelector('[aria-label=\"Configurações\"]').click()");
        await esperar("Boolean([...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Agentes de fora'))", 'Sem botão Agentes de fora.');
        await browser.avaliar("[...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Agentes de fora').click()");
        await esperar("Boolean([...document.querySelectorAll('dialog[open] button')].find(b => /Ligar a entrada|Desligar tudo/.test(b.textContent)))", 'A tela de agentes não abriu.');
        if (tema === 'claro') {
          await browser.avaliar("[...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Ligar a entrada').click()");
          await esperar("Boolean([...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Desligar tudo'))", 'Não ligou.');
          await browser.avaliar("const campo = [...document.querySelectorAll('dialog[open] input')].find(i => i.closest('label')?.textContent.startsWith('Nome do agente')); campo.value = 'Agente de teste'; [...document.querySelectorAll('dialog[open] button')].find(b => b.textContent === 'Criar agente').click()");
          await esperar("Boolean([...document.querySelectorAll('dialog[open] pre')].find(p => p.textContent.startsWith('ix_')))", 'A senha não apareceu.');
          resultado.senhaMostrada = true;
        } else {
          resultado.senhaSumiu = !(await browser.avaliar("[...document.querySelectorAll('dialog[open] pre')].some(p => p.textContent.startsWith('ix_'))"));
          assert.equal(resultado.senhaSumiu, true, 'A senha só aparece uma vez.');
        }
        const cores = await browser.avaliar(contraste);
        assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
        await browser.capturar(join(prints, `agentes-de-fora-${tema}-${largura}.png`)); resultado.prints++;
      }
      resultado.errosJavaScript = browser.erros.length;
      assert.deepEqual(browser.erros, []);
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
});
console.log(JSON.stringify(resultado, null, 2));
