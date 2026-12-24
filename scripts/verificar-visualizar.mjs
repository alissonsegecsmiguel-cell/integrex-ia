// Verifica o painel de visualização (tarefa 08b) pela tela, com IA simulada e pasta temporária.
import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const prints = fileURLToPath(new URL('../relatorios/fila/prints/08b/', import.meta.url));
await mkdir(prints, { recursive: true });
const hostil = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Hostil</title></head><body><h1>Página de teste</h1><p id="r">...</p><script>const r=[];try{r.push("pai:"+parent.document.title)}catch(e){r.push("pai bloqueado")}fetch("/api/conversas").then(x=>r.push("api:"+x.status)).catch(()=>r.push("api bloqueada")).finally(()=>{document.getElementById("r").textContent=r.join(" | ")});try{top.location.href="https://exemplo.com"}catch(e){r.push("navegar bloqueado")}const w=window.open("about:blank");r.push(w?"janela aberta":"janela bloqueada");</script></body></html>';
const jogo = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Jogo</title><style>body{margin:0;font:24px sans-serif}#c{width:200px;height:200px;background:#222;position:relative}#p{position:absolute;width:20px;height:20px;background:#7c4;left:90px;top:90px}</style></head><body><div id="c"><div id="p"></div></div><script>let x=90,y=90;document.addEventListener("keydown",e=>{if(e.key==="ArrowRight")x+=40;if(e.key==="ArrowDown")y+=40;const p=document.getElementById("p");p.style.left=x+"px";p.style.top=y+"px";});</script></body></html>';
const resposta = ['=== ARQUIVO: hostil.html | PASTA: Previa ===', hostil, '=== FIM ===', '=== ARQUIVO: gastos.csv | PASTA: Previa ===', 'Data;Descrição;Valor\n24/12/2026;Mercado;R$ 150,00\n25/12/2026;Padaria;R$ 12,50', '=== FIM ===',
  '=== ARQUIVO: planilha.xlsx | PASTA: Previa ===', '--- ABA: Gastos ---\nData;Item;Valor\n24/12/2026;Mercado;R$ 150,00\n;Total;=SOMA(C2:C2)', '=== FIM ===', '=== ARQUIVO: copy.pdf | PASTA: Previa ===', '<h1>Copy</h1><p>Primeira página.</p><div class="quebra"></div><p>Segunda página.</p>', '=== FIM ===',
  '=== ARQUIVO: notas.md | PASTA: Previa ===', '# Notas\n\n- um\n- dois', '=== FIM ===', '=== ARQUIVO: jogo.html | PASTA: Previa ===', jogo, '=== FIM ==='].join('\n');
const resultado = { prints: 0 };
await comPastaVazia(async raiz => {
  const documentos = join(raiz, 'Documentos'); await mkdir(documentos);
  const pastaDados = join(raiz, 'dados'); await mkdir(pastaDados);
  await writeFile(join(pastaDados, 'arquivos-config.json'), JSON.stringify({ liberadas: [{ nome: 'Documentos', caminho: documentos }], mostrarAntes: true }));
  const conector = criarSimulado({ id: 'claude', nome: 'Claude' });
  conector.responder = async function* () { yield { tipo: 'final', texto: resposta, tokens: null }; };
  const sistema = await criarServidor({ porta: 0, pastaDados, conectores: [conector], abrirPasta: async () => {}, opcoesArquivos: { proibidas: [], paraLixeira: caminho => rm(caminho) } });
  try {
    await comNavegador(async browser => {
      const esperar = async (condicao, mensagem, limite = 20_000) => { const comeco = Date.now(); while (!await browser.avaliar(condicao)) { if (Date.now() - comeco > limite) throw new Error(mensagem + ' Tela: ' + await browser.avaliar("document.getElementById('erro').textContent + ' | ' + document.getElementById('feedback').textContent")); await new Promise(concluir => setTimeout(concluir, 200)); } };
      await browser.tema('claro'); await browser.tamanho(1440, 1000);
      await browser.abrir(sistema.endereco + '/');
      await esperar("document.querySelectorAll('[data-modo]').length >= 2", 'A tela não abriu.');
      resultado.painelAntes = await browser.avaliar("performance.getEntriesByType('resource').some(item => item.name.includes('painel.mjs'))");
      assert.equal(resultado.painelAntes, false, 'O painel não pode carregar antes de abrir.');
      await browser.avaliar("document.getElementById('pedido').value = 'Crie um arquivo com estes exemplos e salve em Documentos'; document.querySelector('form').requestSubmit()");
      await esperar("Boolean(document.querySelector('.ix-painel iframe'))", 'O painel não abriu sozinho.', 60_000);
      resultado.abas = await browser.avaliar("[...document.querySelectorAll('.ix-painel-aba')].map(aba => aba.textContent)");
      assert.equal(resultado.abas.length, 6);
      resultado.sandbox = await browser.avaliar("document.querySelector('.ix-painel iframe').getAttribute('sandbox')");
      assert.equal(resultado.sandbox, 'allow-scripts');
      await browser.avaliar("new Promise(c => setTimeout(c, 1500))");
      resultado.isolado = await browser.avaliar("({ conteudo: document.querySelector('.ix-painel iframe').contentDocument === null, endereco: location.href.startsWith(document.querySelector('.ix-painel iframe').src.split('/previa')[0]), mensagens: document.querySelectorAll('#mensagens .ix-resposta').length })");
      assert.deepEqual(resultado.isolado, { conteudo: true, endereco: true, mensagens: 1 });
      for (const [tema, largura] of [['claro', 1440], ['escuro', 1440], ['claro', 760], ['escuro', 760], ['claro', 390], ['escuro', 390]]) {
        await browser.tema(tema); await browser.tamanho(largura, largura === 390 ? 844 : 1000, largura === 390);
        await browser.avaliar("new Promise(c => setTimeout(c, 400))");
        assert.ok(await browser.avaliar('document.documentElement.scrollWidth') <= largura);
        await browser.capturar(join(prints, `painel-site-${tema}-${largura}.png`)); resultado.prints++;
      }
      await browser.tema('claro'); await browser.tamanho(1440, 1000);
      const aba = async nome => { await browser.avaliar(`[...document.querySelectorAll('.ix-painel-aba')].find(aba => aba.textContent === ${JSON.stringify(nome)}).click()`); await browser.avaliar("new Promise(c => setTimeout(c, 700))"); };
      await aba('gastos.csv');
      resultado.csv = await browser.avaliar("({ linhas: document.querySelectorAll('.ix-painel-tabela tbody tr').length, cabecalho: [...document.querySelectorAll('.ix-painel-tabela th')].map(th => th.textContent), fixo: getComputedStyle(document.querySelector('.ix-painel-tabela th')).position, numero: document.querySelector('.ix-painel-tabela td.ix-num')?.textContent })");
      assert.deepEqual(resultado.csv, { linhas: 2, cabecalho: ['Data', 'Descrição', 'Valor'], fixo: 'sticky', numero: 'R$ 150,00' });
      await aba('planilha.xlsx');
      resultado.planilha = await browser.avaliar("[...document.querySelectorAll('.ix-painel-tabela tbody tr')].map(tr => [...tr.children].map(td => td.textContent))");
      assert.deepEqual(resultado.planilha[0], ['24/12/2026', 'Mercado', 'R$ 150,00']);
      await browser.capturar(join(prints, 'painel-planilha-claro-1440.png')); resultado.prints++;
      await aba('copy.pdf');
      assert.equal(await browser.avaliar("document.querySelector('.ix-painel-conteudo iframe')?.hasAttribute('sandbox')"), false);
      await browser.avaliar("new Promise(c => setTimeout(c, 1500))");
      await browser.capturar(join(prints, 'painel-pdf-claro-1440.png')); resultado.prints++;
      await aba('notas.md');
      assert.equal(await browser.avaliar("document.querySelectorAll('.ix-painel-conteudo li').length"), 2);
      // Jogo: clique no painel e setas; a imagem da área do jogo muda.
      await aba('jogo.html');
      await browser.avaliar("new Promise(c => setTimeout(c, 800))");
      const area = await browser.avaliar("document.querySelector('.ix-painel-conteudo iframe').getBoundingClientRect().toJSON()");
      await browser.enviar('Input.dispatchMouseEvent', { type: 'mousePressed', x: area.x + 100, y: area.y + 100, button: 'left', clickCount: 1 });
      await browser.enviar('Input.dispatchMouseEvent', { type: 'mouseReleased', x: area.x + 100, y: area.y + 100, button: 'left', clickCount: 1 });
      const recorte = { x: area.x, y: area.y, width: 300, height: 300, scale: 1 };
      const antes = (await browser.enviar('Page.captureScreenshot', { format: 'png', clip: recorte })).data;
      await browser.tecla('ArrowRight', 'ArrowRight', 39); await browser.tecla('ArrowDown', 'ArrowDown', 40);
      await browser.avaliar("new Promise(c => setTimeout(c, 400))");
      const depois = (await browser.enviar('Page.captureScreenshot', { format: 'png', clip: recorte })).data;
      resultado.jogoResponde = antes !== depois;
      assert.ok(resultado.jogoResponde, 'O jogo no painel não respondeu ao teclado.');
      await browser.capturar(join(prints, 'painel-jogo-claro-1440.png')); resultado.prints++;
      // Arquivo apagado com o painel aberto: mensagem clara ao atualizar.
      await rm(join(documentos, 'INTEGREX.IA', 'Previa', 'gastos.csv'));
      await aba('gastos.csv');
      resultado.apagado = await browser.avaliar("document.querySelector('.ix-painel-conteudo .ix-aviso--erro')?.textContent ?? ''");
      assert.match(resultado.apagado, /não foi encontrado/);
      // Estreito: cobre a conversa e fecha com Esc; ao fechar, o painel sai da página.
      await browser.tamanho(390, 844, true);
      assert.equal(await browser.avaliar("getComputedStyle(document.querySelector('.ix-painel')).position"), 'fixed');
      await browser.avaliar("document.querySelector('.ix-painel-aba').focus()");
      await browser.tecla('Escape', 'Escape', 27);
      assert.equal(await browser.avaliar("Boolean(document.querySelector('.ix-painel'))"), false);
      resultado.errosJavaScript = browser.erros.length;
      resultado.pedidosExternos = browser.externas.length;
      assert.deepEqual(browser.erros, []);
      assert.deepEqual(browser.externas, [], 'Nenhum pedido à internet (a página hostil tentou).');
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
});
console.log(JSON.stringify(resultado, null, 2));
