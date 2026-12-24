// Verifica a tela real do chat no navegador instalado, com IAs simuladas. Nenhuma IA real é chamada.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { apresentarUso, normalizarLimites } from '../src/uso.mjs';
import { erroPadrao } from '../src/erros.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const pastaPrints = join(raiz, 'relatorios/fila/prints/04');

const perigoso = 'Teste de segurança: <script>window.__xss=1</script> e <img src=x onerror="window.__xss=2">.';
const formatado = ['## Resumo', '', 'Texto com **negrito** e `código`.', '', '- item um', '- item dois', '', '| Coluna | Valor |', '|---|---|', '| a | 1 |', '', '[Site](https://exemplo.invalid/caminho)', '', '```', 'const largo = "' + 'x'.repeat(220) + '";', '```', '', perigoso].join('\n');

export function conectorSimulado(id, nome, janelas) {
  const base = criarSimulado({ id, nome });
  const uso = apresentarUso(normalizarLimites(janelas.map(([janelaMinutos, usadoPercentual, horas]) => ({ usadoPercentual, janelaMinutos, renovaEm: new Date(Date.now() + horas * 3_600_000).toISOString() }))));
  return {
    ...base, tipo: 'plano',
    usoAtual: () => uso, uso: async () => uso,
    async *responder({ mensagens, sinal }) {
      const pedido = mensagens.at(-1)?.texto ?? '';
      if (pedido.includes('demore')) {
        await new Promise(concluir => { const timer = setTimeout(concluir, 30_000); sinal?.addEventListener('abort', () => { clearTimeout(timer); concluir(); }, { once: true }); });
        yield { tipo: 'erro', erro: erroPadrao('cancelado') }; return;
      }
      if (pedido.includes('falhe') && id === 'codex') { yield { tipo: 'erro', erro: erroPadrao('falha_processo') }; return; }
      const texto = pedido.includes('Crítica:') ? 'Versão final de ' + nome + '.' : pedido.includes('Primeira resposta:') ? '- Falta um exemplo concreto.' : formatado;
      yield { tipo: 'texto', texto };
      yield { tipo: 'final', texto, tokens: { entrada: 120, saida: 40 } };
    }
  };
}

const esperarLivre = "new Promise((concluir, falhar) => { const inicio = Date.now(); (function ver() { if (document.querySelector('.ix-enviar').getAttribute('aria-label') === 'Enviar pedido' && document.getElementById('situacao').hidden) return concluir(true); if (Date.now() - inicio > 15000) return falhar(new Error('A resposta não terminou.')); setTimeout(ver, 50); })(); })";
export const esperarAbertura = "new Promise((concluir, falhar) => { const inicio = Date.now(); (function ver() { if (document.querySelectorAll('[data-modo]').length >= 5) return concluir(true); if (Date.now() - inicio > 10000) return falhar(new Error('A tela não abriu.')); setTimeout(ver, 50); })(); })";
export const contraste = String.raw`(() => {
  function rgb(texto) { const numeros = texto.match(/[\d.]+/g)?.map(Number) ?? [0,0,0]; return [...numeros.slice(0,3), numeros[3] ?? 1]; }
  function fundo(elemento) { if (!elemento) return [255,255,255,1]; const cor = rgb(getComputedStyle(elemento).backgroundColor); if (cor[3] === 1) return cor; const anterior = fundo(elemento.parentElement); return cor.slice(0,3).map((canal, indice) => canal * cor[3] + anterior[indice] * (1-cor[3])).concat(1); }
  function luminancia(cor) { return cor.slice(0,3).map(canal => { const valor = canal/255; return valor <= .04045 ? valor/12.92 : ((valor+.055)/1.055)**2.4; }).reduce((soma, canal, indice) => soma + canal * [.2126,.7152,.0722][indice], 0); }
  const falhas = []; let menor = Infinity;
  const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (textos.nextNode()) {
    const nodo = textos.currentNode; const elemento = nodo.parentElement;
    if (!nodo.textContent.trim() || !elemento || elemento.closest('script,style,[hidden],dialog:not([open])') || !elemento.getClientRects().length) continue;
    const estilo = getComputedStyle(elemento); if (estilo.visibility !== 'visible' || Number(estilo.opacity) === 0) continue;
    const razao = (a => (Math.max(...a)+.05)/(Math.min(...a)+.05))([luminancia(rgb(estilo.color)), luminancia(fundo(elemento))]);
    menor = Math.min(menor, razao); if (razao + .01 < 4.5) falhas.push({ texto: nodo.textContent.trim().slice(0,60), razao: Math.round(razao*100)/100 });
  }
  return { menor: Math.round(menor*100)/100, falhas };
})()`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await verificar();

async function verificar() {
await mkdir(pastaPrints, { recursive: true });
const resultado = { cenarios: 0, menorContraste: Infinity, prints: 0 };
await comPastaVazia(async pastaDados => {
  // Pastas de arquivos já escolhidas (nenhuma): a tela de primeira abertura não entra no caminho do teste.
  await (await import('node:fs/promises')).writeFile((await import('node:path')).join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [], mostrarAntes: true })).catch(() => {});
  const sistema = await criarServidor({ porta: 0, pastaDados, conectores: [conectorSimulado('claude', 'Claude', [[300, 36, 2], [10_080, 41, 80]]), conectorSimulado('codex', 'ChatGPT', [[300, 85, 1], [10_080, 30, 90]])], abrirPasta: async () => { resultado.pastaAberta = true; } });
  try {
    await comNavegador(async browser => {
      async function perguntar(modo, texto) {
        await browser.avaliar(`document.querySelector('[data-modo="${modo}"]').click(); document.getElementById('pedido').value = ${JSON.stringify(texto)}; document.getElementById('pedido').focus()`);
        await browser.tecla('Enter', 'Enter', 13);
        await browser.avaliar(esperarLivre);
      }
      for (const tema of ['claro', 'escuro']) {
        await browser.tema(tema);
        for (const largura of [1440, 1024, 760, 390]) {
          const altura = largura === 390 ? 844 : 1000;
          await browser.tamanho(largura, altura, largura === 390);
          await browser.abrir(sistema.endereco + '/');
          await browser.avaliar(esperarAbertura);
          for (const [modo, texto] of [['automatico', 'Escreva um texto curto'], ['ia:claude', 'Explique em uma frase'], ['ia:codex', 'Corrija este código'], ['comparar', 'Compare as duas'], ['revisar', 'Revise este texto']]) {
            await perguntar(modo, texto);
            resultado.cenarios++;
            const visivel = await browser.avaliar(`({ largura: document.documentElement.scrollWidth, erro: document.getElementById('erro').hidden ? '' : document.getElementById('erro').textContent })`);
            assert.ok(visivel.largura <= largura, `${tema} ${largura} ${modo}: página mais larga que a tela (${visivel.largura}).`);
            assert.equal(visivel.erro, '', `${tema} ${largura} ${modo}: ${visivel.erro}`);
            if (largura === 1440 || modo === 'comparar') {
              await browser.avaliar("document.querySelector('.ix-app-conversa').scrollTop = 1e9");
              await browser.capturar(join(pastaPrints, `chat-${modo.replace(':', '-')}-${tema}-${largura}.png`)); resultado.prints++;
            }
          }
          const seguranca = await browser.avaliar("({ xss: window.__xss ?? null, imagens: document.querySelectorAll('#mensagens img, #mensagens script').length, texto: document.getElementById('mensagens').textContent.includes('<img src=x onerror=') })");
          assert.deepEqual(seguranca, { xss: null, imagens: 0, texto: true });
          const automatico = await browser.avaliar("document.querySelector('#mensagens .ix-resposta button').getAttribute('aria-label')");
          assert.match(automatico, /^Claude, /);
          assert.match(automatico, /entrada: 120/);
          const cores = await browser.avaliar(contraste);
          assert.deepEqual(cores.falhas, [], `${tema} ${largura}: ${JSON.stringify(cores.falhas)}`);
          resultado.menorContraste = Math.min(resultado.menorContraste, cores.menor);
        }
      }
      // Fluxos: aviso de uso baixo, falha isolada, cancelamento, salvar, refazer, preferir, conversas e configurações.
      await browser.tema('claro'); await browser.tamanho(1440, 1000);
      await browser.abrir(sistema.endereco + '/'); await browser.avaliar(esperarAbertura);
      assert.equal(await browser.avaliar("new Promise(concluir => setTimeout(() => concluir(document.getElementById('uso-baixo').hidden), 300))"), false, 'Aviso de uso abaixo de 20% não apareceu perto do campo.');
      await perguntar('comparar', 'falhe agora');
      const falha = await browser.avaliar("({ erro: document.getElementById('erro').textContent, respostas: document.querySelectorAll('.ix-comparacao .ix-resposta').length })");
      assert.match(falha.erro, /^ChatGPT:/); assert.equal(falha.respostas, 1);
      await browser.avaliar("document.querySelector('[data-modo=automatico]').click(); document.getElementById('pedido').value = 'demore bastante'; document.querySelector('form').requestSubmit()");
      await browser.avaliar("new Promise(concluir => { (function ver() { if (document.querySelector('.ix-enviar').getAttribute('aria-label') === 'Cancelar pedido' && !document.getElementById('situacao').hidden) return concluir(); setTimeout(ver, 50); })(); })");
      await browser.avaliar("new Promise(concluir => setTimeout(concluir, 300))");
      await browser.avaliar("document.querySelector('.ix-enviar').click()");
      await browser.avaliar(esperarLivre);
      assert.match(await browser.avaliar("document.getElementById('erro').textContent"), /cancel/i);
      await perguntar('ia:claude', 'Uma resposta para salvar');
      await browser.avaliar("[...document.querySelectorAll('#mensagens .ix-resposta')].at(-1).querySelector('[aria-label=\"Salvar resposta\"]').click()");
      await browser.avaliar("document.querySelector('dialog[open] input').value = 'minha resposta'; [...document.querySelectorAll('dialog[open] button')].find(botao => botao.textContent === 'Salvar').click()");
      await browser.avaliar("new Promise(concluir => { (function ver() { if (document.querySelector('dialog[open]')?.textContent.includes('Salvo em')) return concluir(); setTimeout(ver, 50); })(); })");
      assert.match(await browser.avaliar("document.querySelector('dialog[open]').textContent"), /dados\/salvos\/minha resposta\.md/);
      await browser.capturar(join(pastaPrints, 'salvar-claro-1440.png')); resultado.prints++;
      await browser.avaliar("[...document.querySelectorAll('dialog[open] button')].find(botao => botao.textContent === 'Abrir pasta').click(); new Promise(concluir => setTimeout(concluir, 200))");
      assert.equal(resultado.pastaAberta, true);
      assert.deepEqual(await readdir(join(pastaDados, 'salvos')), ['minha resposta.md']);
      assert.equal(await readFile(join(pastaDados, 'salvos', 'minha resposta.md'), 'utf8'), formatado);
      await browser.tecla('Escape', 'Escape', 27);
      const antes = await browser.avaliar("document.querySelectorAll('#mensagens .ix-resposta').length");
      await browser.avaliar("[...document.querySelectorAll('#mensagens .ix-resposta')].at(-1).querySelector('[aria-label=\"Refazer com a outra IA\"]').click()");
      await browser.avaliar(esperarLivre);
      assert.equal(await browser.avaliar("document.querySelectorAll('#mensagens .ix-resposta').length"), antes + 1, 'Refazer deveria manter a resposta anterior.');
      assert.match(await browser.avaliar("[...document.querySelectorAll('#mensagens .ix-resposta')].at(-1).querySelector('button').getAttribute('aria-label')"), /^ChatGPT/);
      await perguntar('comparar', 'Compare de novo');
      await browser.avaliar("[...document.querySelectorAll('.ix-comparacao')].at(-1).querySelectorAll('[aria-label^=\"Preferi esta\"]')[1].click(); new Promise(concluir => setTimeout(concluir, 300))");
      assert.equal(await browser.avaliar("[...document.querySelectorAll('.ix-comparacao')].at(-1).querySelectorAll('[aria-pressed=true][aria-label^=\"Preferi esta\"]').length"), 1);
      assert.equal(JSON.parse(await readFile(join(pastaDados, 'preferencias.json'), 'utf8')).at(-1).ia, 'codex');
      await browser.avaliar("document.querySelector('[aria-label=\"Abrir conversas\"]').click(); new Promise(concluir => setTimeout(concluir, 300))");
      assert.ok(await browser.avaliar("document.querySelectorAll('dialog[open] li').length") >= 1);
      assert.equal(await browser.avaliar("document.querySelectorAll('.ix-trilho .ix-uso-icone').length"), 2);
      await browser.capturar(join(pastaPrints, 'conversas-claro-1440.png')); resultado.prints++;
      await browser.avaliar("document.querySelector('dialog[open] [aria-label^=\"Apagar conversa\"]').click()");
      assert.equal(await browser.avaliar("[...document.querySelectorAll('dialog[open] h2')].at(-1).textContent"), 'Apagar conversa?');
      await browser.tecla('Escape', 'Escape', 27); await browser.tecla('Escape', 'Escape', 27);
      await browser.avaliar("document.querySelector('[aria-label=\"Configurações\"]').click(); new Promise(concluir => setTimeout(concluir, 300))");
      assert.match(await browser.avaliar("document.querySelector('dialog[open]').textContent"), /Situação das IAs[\s\S]*Claude: pronta/);
      await browser.tema('escuro'); await browser.capturar(join(pastaPrints, 'configuracoes-escuro-1440.png')); resultado.prints++;
      // Cores: protótipo aprovado e catálogo atual lado a lado, claro e escuro em 1440 px.
      const ref = join(raiz, 'relatorios/fila/prints/03a');
      if (existsSync(join(ref, 'referencia-automatico-claro-1440.png'))) {
        for (const tema of ['claro', 'escuro']) {
          await browser.tamanho(1440, 520);
          const imagem = async nome => 'data:image/png;base64,' + (await readFile(join(ref, nome))).toString('base64');
          const [prototipo, atual] = await Promise.all([imagem(`referencia-automatico-${tema}-1440.png`), imagem(`chat-automatico-${tema}-1440.png`)]);
          await browser.enviar('Page.navigate', { url: 'about:blank' });
          await browser.avaliar("new Promise(concluir => setTimeout(concluir, 300))");
          await browser.avaliar(`document.documentElement.innerHTML = '<body style="margin:0;display:flex;gap:8px;background:#888;overflow:hidden"></body>'; for (const fonte of ${JSON.stringify([prototipo, atual])}) { const figura = document.createElement('img'); figura.style.width = '716px'; figura.src = fonte; document.body.append(figura); } Promise.all([...document.images].map(figura => figura.decode()))`);
          await browser.capturar(join(pastaPrints, `cores-lado-a-lado-${tema}-1440.png`)); resultado.prints++;
        }
      }
      resultado.errosJavaScript = browser.erros.length;
      resultado.pedidosExternos = browser.externas.length;
      assert.deepEqual(browser.erros, []); assert.deepEqual(browser.externas, []);
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
});
console.log(JSON.stringify({ ...resultado, pastaPrints: 'relatorios/fila/prints/04/' }, null, 2));
}
