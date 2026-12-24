// Verifica arquivos e pastas pela tela (tarefa 08a), com IA simulada e pastas temporárias. Nunca usa pastas reais.
import assert from 'node:assert/strict';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comNavegador } from './apoio/navegador.mjs';
import { contraste } from './verificar-app.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';

const prints = fileURLToPath(new URL('../relatorios/fila/prints/08a/', import.meta.url));
await mkdir(prints, { recursive: true });
const contar = async pasta => { let total = 0; for (const entrada of await readdir(pasta, { withFileTypes: true })) total += entrada.isDirectory() ? await contar(join(pasta, entrada.name)) : 1; return total; };
const resultado = { prints: 0 };
await comPastaVazia(async raiz => {
  const pastaDados = join(raiz, 'dados'); const documentos = join(raiz, 'Documentos'); const teste = join(documentos, 'Teste');
  await mkdir(teste, { recursive: true });
  for (const nome of ['contrato-maria.pdf', 'orcamento.xlsx', 'foto-evento.jpg', 'setup.exe']) await writeFile(join(teste, nome), nome);
  const conector = criarSimulado({ id: 'claude', nome: 'Claude' });
  conector.responder = async function* ({ instrucoes }) {
    const texto = /ARQUIVO:/.test(instrucoes) ? 'Pronto.\n=== ARQUIVO: copy-curta.md | PASTA: Documentos ===\n# Copy\nCompre hoje.\n=== FIM ===' : '=== PLANO ===\ncontrato-maria.pdf -> 1) CLIENTES\norcamento.xlsx -> 1) CLIENTES\nfoto-evento.jpg -> 2) IMAGENS\n=== FIM ===';
    yield { tipo: 'final', texto, tokens: null };
  };
  const abertos = [];
  const sistema = await criarServidor({ porta: 0, pastaDados, conectores: [conector], abrirPasta: async caminho => { abertos.push(caminho); }, opcoesArquivos: { proibidas: [], sugeridas: async () => [{ nome: 'Documentos', caminho: documentos }], paraLixeira: async () => {} } });
  try {
    await comNavegador(async browser => {
      const esperar = async (condicao, mensagem, limite = 15_000) => { const comeco = Date.now(); while (!await browser.avaliar(condicao)) { if (Date.now() - comeco > limite) throw new Error(mensagem + ' Tela: ' + await browser.avaliar("document.getElementById('erro').textContent + ' | ' + [...document.querySelectorAll('dialog[open] h2')].map(titulo => titulo.textContent).join(', ') + ' | ' + document.getElementById('feedback').textContent")); await new Promise(concluir => setTimeout(concluir, 200)); } };
      for (const [tema, largura] of [['claro', 1440], ['escuro', 390]]) {
        await browser.tema(tema); await browser.tamanho(largura, largura === 390 ? 844 : 1000, largura === 390);
        await browser.abrir(sistema.endereco + '/'); await esperar("document.querySelectorAll('[data-modo]').length >= 2", 'A tela não abriu.');
        if (tema === 'claro') {
          await esperar("Boolean([...document.querySelectorAll('dialog[open] h2')].find(titulo => titulo.textContent.startsWith('Pastas que')))", 'A tela de primeira abertura não apareceu.');
          await browser.capturar(join(prints, `primeira-abertura-${tema}-${largura}.png`)); resultado.prints++;
          await browser.avaliar("document.querySelector('dialog[open] input[type=checkbox]').click(); [...document.querySelectorAll('dialog[open] button')].find(botao => botao.textContent === 'Salvar pastas').click()");
          await esperar("!document.querySelector('dialog[open]')", 'A configuração não fechou.');
        }
        await browser.avaliar(`document.getElementById('pedido').value = ${JSON.stringify(tema === 'claro' ? 'Crie um arquivo com uma copy curta e salve em Documentos' : 'Organize a pasta Teste')}; document.querySelector('form').requestSubmit()`);
        if (tema === 'claro') {
          await esperar("Boolean([...document.querySelectorAll('#mensagens .ix-dev-acoes button')].find(botao => botao.textContent === 'Desfazer'))", 'O relato do arquivo não apareceu.');
          resultado.criado = await readdir(join(documentos, 'INTEGREX.IA')).catch(() => readdir(documentos));
          await browser.avaliar("[...document.querySelectorAll('#mensagens .ix-dev-acoes button')].find(botao => botao.textContent === 'Abrir pasta').click(); new Promise(c => setTimeout(c, 300))");
          await browser.capturar(join(prints, `arquivo-criado-${tema}-${largura}.png`)); resultado.prints++;
        } else {
          await esperar("Boolean(document.querySelector('dialog[open] .ix-plano'))", 'O antes e depois não apareceu.');
          const cores = await browser.avaliar(contraste);
          assert.deepEqual(cores.falhas, [], JSON.stringify(cores.falhas));
          assert.ok(await browser.avaliar("document.documentElement.scrollWidth") <= largura);
          await browser.capturar(join(prints, `antes-e-depois-${tema}-${largura}.png`)); resultado.prints++;
          const antes = await contar(teste);
          await browser.avaliar("[...document.querySelectorAll('dialog[open] button')].find(botao => botao.textContent === 'Organizar').click()");
          await esperar("Boolean([...document.querySelectorAll('dialog[open] h2')].find(titulo => titulo.textContent === 'Pasta organizada'))", 'A organização não terminou.');
          resultado.depois = (await readdir(teste)).sort();
          assert.equal(await contar(teste), antes, 'Nenhum arquivo se perde.');
          await browser.avaliar("[...document.querySelectorAll('dialog[open] button')].find(botao => botao.textContent === 'Desfazer').click(); new Promise(c => setTimeout(c, 500))");
          resultado.desfeito = (await readdir(teste)).filter(nome => nome.includes('.')).sort();
          assert.deepEqual(resultado.desfeito, ['contrato-maria.pdf', 'foto-evento.jpg', 'orcamento.xlsx', 'setup.exe']);
        }
      }
      resultado.abertos = abertos.length;
      resultado.errosJavaScript = browser.erros.length;
      assert.deepEqual(browser.erros, []);
    }, { origemLocal: sistema.endereco });
  } finally { await sistema.fechar(); }
});
console.log(JSON.stringify(resultado, null, 2));
