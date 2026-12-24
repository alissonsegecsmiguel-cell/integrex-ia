// Verifica na tela a troca de IA pelo nome (tarefa 11g): a resposta vem da IA pedida, a frase aparece mas não vai para a IA,
// o aviso do próprio sistema sai como INTEGREX.IA e "Sem histórico" fica marcado no ícone. Sem chamada real.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { contraste } from './verificar-app.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const prints = fileURLToPath(new URL('../relatorios/fila/prints/11g/', import.meta.url));
await mkdir(prints, { recursive: true });
const resultado = { prints: 0 };
await comPastaVazia(async raiz => {
  const pastaDados = join(raiz, 'dados'); await mkdir(pastaDados);
  await writeFile(join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [], mostrarAntes: true }));
  const recebidos = [];
  const conectores = [criarSimulado({ id: 'claude', nome: 'Claude', texto: 'Hoje é quinta-feira, 24 de dezembro de 2026.', registro: recebidos }), Object.assign(criarSimulado({ id: 'codex', nome: 'ChatGPT', texto: 'Hoje é quinta-feira, 24 de dezembro de 2026, segundo o horário do computador.', registro: recebidos }), { apelidos: ['chat gpt', 'gpt', 'codex'] })];
  const sistema = await criarServidor({ porta: 0, pastaDados, conectores });
  try {
    await comNavegador(async browser => {
      const esperar = async (condicao, mensagem) => { const comeco = Date.now(); while (!await browser.avaliar(condicao)) { if (Date.now() - comeco > 15_000) throw new Error(mensagem); await new Promise(c => setTimeout(c, 200)); } };
      const enviar = async texto => {
        const antes = await browser.avaliar("document.querySelectorAll('.ix-resposta').length");
        await browser.avaliar(`document.getElementById('pedido').value = ${JSON.stringify(texto)}; document.getElementById('pedido').focus()`);
        await browser.tecla('Enter', 'Enter', 13);
        await esperar(`document.querySelectorAll('.ix-resposta').length > ${antes} && !document.getElementById('pedido').value`, 'Sem resposta para: ' + texto);
        await new Promise(c => setTimeout(c, 400));
      };
      const autorUltima = "[...document.querySelectorAll('.ix-resposta')].at(-1).querySelector('button').getAttribute('aria-label')";
      for (const [tema, largura] of [['claro', 1440], ['escuro', 390]]) {
        await browser.tema(tema); await browser.tamanho(largura, largura === 390 ? 844 : 1000, largura === 390);
        await browser.abrir(sistema.endereco + '/');
        await esperar("document.querySelectorAll('[data-modo]').length >= 2", 'A tela não abriu.');
        await browser.avaliar("document.querySelector('[data-modo=automatico]').click()");
        await enviar('Me diga, que dia é hoje?');
        assert.match(await browser.avaliar(autorUltima), /^Claude/);
        await enviar('Quero que o chat gpt responda agora.');
        assert.match(await browser.avaliar(autorUltima), /^ChatGPT, você pediu o ChatGPT/);
        assert.ok(await browser.avaliar("document.querySelector('.ix-mensagens, main').textContent.includes('Quero que o chat gpt responda agora.')"), 'A frase aparece na conversa.');
        assert.ok(!JSON.stringify(recebidos.map(item => item.mensagens)).includes('responda agora'), 'A frase não foi para nenhuma IA.');
        const cores = await browser.avaliar(contraste);
        assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
        assert.equal(await browser.avaliar('document.documentElement.scrollWidth <= window.innerWidth'), true, 'Sem rolagem horizontal.');
        await browser.capturar(join(prints, `troca-${tema}-${largura}.png`)); resultado.prints++;
        // Conversa nova, sem pergunta anterior: aviso do próprio sistema, sem gastar.
        await browser.avaliar("document.querySelector('[aria-label=\"Nova conversa\"]').click()");
        await esperar("document.querySelectorAll('.ix-resposta').length === 0", 'A conversa nova não abriu.');
        const chamadas = recebidos.length;
        await enviar('passa pro ChatGPT');
        assert.equal(recebidos.length, chamadas, 'O aviso não chamou IA.');
        assert.match(await browser.avaliar(autorUltima), /^INTEGREX\.IA/);
        assert.equal(await browser.avaliar("[...document.querySelectorAll('.ix-resposta')].at(-1).textContent.includes('Certo, a próxima vai para o ChatGPT.')"), true);
        assert.equal(await browser.avaliar("[...[...document.querySelectorAll('.ix-resposta')].at(-1).querySelectorAll('button')].some(b => b.getAttribute('aria-label') === 'Refazer com a outra IA')"), false, 'Aviso do sistema sem Refazer.');
        // Sem histórico: marcado no ícone (estado pressionado e ponto de alterado).
        await browser.avaliar("document.querySelector('[aria-label^=\"Enviando com histórico\"]').click()");
        resultado['semHistorico-' + tema] = await browser.avaliar("(() => { const b = document.querySelector('[aria-label^=\"Sem histórico\"]'); return b && b.getAttribute('aria-pressed') === 'true' && b.classList.contains('ix-alterado') && getComputedStyle(b, '::after').content !== 'none'; })()");
        assert.equal(resultado['semHistorico-' + tema], true, 'Sem histórico não ficou visível no ícone.');
        await browser.capturar(join(prints, `sistema-${tema}-${largura}.png`)); resultado.prints++;
      }
      resultado.errosJavaScript = browser.erros.length; if (browser.erros.length) console.error(browser.erros);
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
});
assert.equal(resultado.errosJavaScript, 0);
console.log(JSON.stringify({ ...resultado, pastaPrints: 'relatorios/fila/prints/11g/' }, null, 2));
