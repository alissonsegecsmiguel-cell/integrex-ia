// Verifica na tela o nível automático (tarefa 11h): três posições do esforço, dica com nível e motivo, "Refazer no caprichado"
// uma vez só e modelos com nomes simples nas Configurações. Sem chamada real.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { contraste } from './verificar-app.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const prints = fileURLToPath(new URL('../relatorios/fila/prints/11h/', import.meta.url));
await mkdir(prints, { recursive: true });
const resultado = { prints: 0 };
await comPastaVazia(async raiz => {
  const pastaDados = join(raiz, 'dados'); await mkdir(pastaDados);
  await writeFile(join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [], mostrarAntes: true }));
  const recebidos = [];
  const conectores = [
    Object.assign(criarSimulado({ id: 'claude', nome: 'Claude', texto: 'Canberra.', registro: recebidos }), { modelosPadrao: { economico: 'sonnet', caprichado: 'opus' }, modelosConhecidos: [{ id: 'sonnet', nome: 'Rápido' }, { id: 'opus', nome: 'Mais forte' }] }),
    Object.assign(criarSimulado({ id: 'codex', nome: 'ChatGPT', texto: 'Canberra, capital da Austrália.', registro: recebidos }), { modelosPadrao: { economico: 'gpt-6-luna', caprichado: 'gpt-6.2-sol' }, modelosConhecidos: [{ id: 'gpt-6-luna', nome: 'Rápido' }, { id: 'gpt-6.2-sol', nome: 'Mais forte' }] })
  ];
  const sistema = await criarServidor({ porta: 0, pastaDados, conectores });
  try {
    await comNavegador(async browser => {
      const esperar = async (condicao, mensagem) => { const comeco = Date.now(); while (!await browser.avaliar(condicao)) { if (Date.now() - comeco > 15_000) throw new Error(mensagem); await new Promise(c => setTimeout(c, 200)); } };
      const rotuloEsforco = "document.querySelector('[aria-label^=\"Esforço:\"]').getAttribute('aria-label')";
      for (const [tema, largura] of [['claro', 1440], ['escuro', 390]]) {
        await browser.tema(tema); await browser.tamanho(largura, largura === 390 ? 844 : 1000, largura === 390);
        await browser.abrir(sistema.endereco + '/');
        await esperar("document.querySelectorAll('[data-modo]').length >= 2", 'A tela não abriu.');
        assert.match(await browser.avaliar(rotuloEsforco), /^Esforço: automático/);
        const posicoes = [];
        for (let i = 0; i < 3; i++) { await browser.avaliar("document.querySelector('[aria-label^=\"Esforço:\"]').click()"); posicoes.push((await browser.avaliar(rotuloEsforco)).split('.')[0]); }
        assert.deepEqual(posicoes, ['Esforço: econômico', 'Esforço: caprichado', 'Esforço: automático (o sistema escolhe pelo pedido)']);
        await browser.avaliar("document.querySelector('[data-modo=automatico]').click(); document.getElementById('pedido').value = 'Qual a capital da Austrália?'; document.getElementById('pedido').focus()");
        await browser.tecla('Enter', 'Enter', 13);
        await esperar("document.querySelectorAll('.ix-resposta').length === 1 && Boolean(document.querySelector('[aria-label^=\"Refazer no caprichado\"]'))", 'Sem resposta ou sem Refazer no caprichado.');
        assert.match(await browser.avaliar("document.querySelector('.ix-resposta button').getAttribute('aria-label')"), /^Claude, econômico: pedido simples\./);
        await browser.capturar(join(prints, `nivel-${tema}-${largura}.png`)); resultado.prints++;
        const chamadas = recebidos.length;
        await browser.avaliar("document.querySelector('[aria-label^=\"Refazer no caprichado\"]').click()");
        await esperar("document.querySelectorAll('.ix-resposta').length === 2", 'O refazer não respondeu.');
        await new Promise(c => setTimeout(c, 400));
        assert.equal(recebidos.length, chamadas + 1, 'Uma chamada a mais.');
        assert.equal(recebidos.at(-1).esforco, 'caprichado');
        assert.match(await browser.avaliar("[...document.querySelectorAll('.ix-resposta')].at(-1).querySelector('button').getAttribute('aria-label')"), /^Claude, caprichado: refeito no caprichado por você\./);
        assert.equal(await browser.avaliar("document.querySelectorAll('[aria-label^=\"Refazer no caprichado\"]').length"), 0, 'Refazer no caprichado só uma vez.');
        const cores = await browser.avaliar(contraste);
        assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
        assert.equal(await browser.avaliar('document.documentElement.scrollWidth <= window.innerWidth'), true, 'Sem rolagem horizontal.');
        // Configurações: nomes simples e "Outro" para digitar.
        await browser.avaliar("document.querySelector('[aria-label=\"Configurações\"]').click()");
        await esperar("document.querySelectorAll('dialog[open] select').length >= 5", 'Sem as listas de modelos.');
        resultado.opcoes = await browser.avaliar("[...[...document.querySelectorAll('dialog[open] label')].find(l => l.textContent.startsWith('Modelo — Claude — Caprichado')).querySelectorAll('option')].map(o => o.textContent)");
        assert.deepEqual(resultado.opcoes, ['Padrão do conector', 'Rápido (sonnet)', 'Mais forte (opus)', 'Outro']);
        assert.equal(await browser.avaliar("[...document.querySelectorAll('dialog[open] label')].find(l => l.textContent.startsWith('Modelo — Claude — Caprichado')).querySelector('select').value"), 'opus');
        await browser.capturar(join(prints, `modelos-${tema}-${largura}.png`)); resultado.prints++;
        await browser.avaliar("document.querySelector('dialog[open]').close()");
        await browser.avaliar("document.querySelector('[aria-label=\"Nova conversa\"]').click()");
      }
      resultado.errosJavaScript = browser.erros.length; if (browser.erros.length) console.error(browser.erros);
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
});
assert.equal(resultado.errosJavaScript, 0);
console.log(JSON.stringify({ ...resultado, pastaPrints: 'relatorios/fila/prints/11h/' }, null, 2));
