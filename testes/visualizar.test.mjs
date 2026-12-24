import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { escreverXlsx, lerAbasDoTexto, lerXlsx, traduzirFormula } from '../src/visualizar/xlsx.mjs';
import { limparHtml, modeloPdf } from '../src/visualizar/pdf.mjs';
import { tipoDeVisualizacao, usaInternet } from '../src/visualizar/previa.mjs';

test('Planilha: ida e volta com acentos, datas, dinheiro e várias abas; fórmula fora da lista é recusada', () => {
  const buffer = escreverXlsx(lerAbasDoTexto('--- ABA: Gastos ---\nData;Descrição;Valor\n24/12/2026;Padaria São João;R$ 15,90\n25/12/2026;Ceia;R$ 1.234,50\n;Total;=SOMA(C2:C3)\n--- ABA: Notas ---\nItem\nÁgua'));
  const lido = lerXlsx(buffer);
  assert.deepEqual(lido.abas.map(aba => aba.nome), ['Gastos', 'Notas']);
  assert.deepEqual(lido.abas[0].linhas[1], ['24/12/2026', 'Padaria São João', 'R$ 15,90']);
  assert.deepEqual(lido.abas[0].linhas[2], ['25/12/2026', 'Ceia', 'R$ 1.234,50']);
  assert.equal(lido.abas[1].linhas[1][0], 'Água');
  assert.match(lido.avisos.join(), /Fórmulas/);
  for (const formula of ['=HYPERLINK("http://x")', '=WEBSERVICE("x")', '=A1&"x"', '=INDIRETO(A1)']) assert.throws(() => traduzirFormula(formula), /não permitida/, formula);
  assert.equal(traduzirFormula('=MÉDIA(B2:B9)'), 'AVERAGE(B2:B9)');
  assert.equal(traduzirFormula('=A2*B2-C2/2'), 'A2*B2-C2/2');
});

test('Planilha malformada, gigante e com mais de 5.000 linhas: erro claro ou aviso, sem travar', () => {
  assert.throws(() => lerXlsx(Buffer.from('isto não é uma planilha')), /inválido/);
  assert.throws(() => lerXlsx(Buffer.alloc(21 * 1024 * 1024)), /20 MB/);
  const linhas = ['Número', ...Array.from({ length: 5200 }, (_, indice) => String(indice))].join('\n');
  const lido = lerXlsx(escreverXlsx(lerAbasDoTexto(linhas)));
  assert.equal(lido.abas[0].linhas.length, 5000); assert.equal(lido.abas[0].mais, true);
});

test('PDF: HTML da IA perde script, evento e endereço externo; modelo A4 sem data nem endereço no rodapé', () => {
  const limpo = limparHtml('<p onclick="x()">Oi</p><script>alert(1)</script><img src="https://exemplo.com/a.png"><iframe src="x"></iframe>');
  assert.doesNotMatch(limpo, /script|onclick|https:|iframe/);
  const modelo = modeloPdf('<h1>T</h1>');
  assert.match(modelo, /size: A4/); assert.doesNotMatch(modelo, /<script/);
  assert.equal(tipoDeVisualizacao('a.xlsx'), 'planilha'); assert.equal(tipoDeVisualizacao('a.HTML'), 'site'); assert.equal(tipoDeVisualizacao('a.zip'), 'outro');
  assert.equal(usaInternet('<link href="https://fonts.googleapis.com/x">'), true); assert.equal(usaInternet('<img src="foto.png">'), false);
});

async function servidorComPrevia(acao, { respostaIa = '', pdf } = {}) {
  return comPastaVazia(async raiz => {
    const documentos = join(raiz, 'Documentos'); const fora = join(raiz, 'fora');
    await mkdir(documentos); await mkdir(fora); await writeFile(join(fora, 'segredo.txt'), 'segredo');
    const conector = criarSimulado({ id: 'claude', nome: 'Claude' });
    conector.responder = async function* () { yield { tipo: 'final', texto: respostaIa, tokens: null }; };
    const sistema = await criarServidor({ porta: 0, pastaDados: join(raiz, 'dados'), conectores: [conector], opcoesArquivos: { proibidas: [], paraLixeira: caminho => rm(caminho), ...(pdf ? { pdf } : {}) } });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = async (rota, metodo = 'GET', corpo) => { const resposta = await fetch(sistema.endereco + '/api/' + rota, { method: metodo, headers, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) }); return { status: resposta.status, corpo: await resposta.json().catch(() => null) }; };
      await req('arquivos/config', 'POST', { liberadas: [{ nome: 'Documentos', caminho: documentos }] });
      await acao({ raiz, documentos, fora, req, endereco: sistema.endereco });
    } finally { await sistema.fechar(); }
  });
}

test('Prévia: página isolada (sandbox sem allow-same-origin, sem conexões), nunca .env, .git, chave, "..", junção para fora; código expira ao fechar', () => servidorComPrevia(async ({ documentos, fora, req, endereco }) => {
  const criado = await req('arquivos/criar', 'POST', { texto: '=== ARQUIVO: site.html | PASTA: Site ===\n<!doctype html><title>x</title><script>fetch("/api/conversas")</script><p>Oi</p>\n=== FIM ===' });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  const pasta = join(documentos, 'INTEGREX.IA', 'Site');
  await writeFile(join(pasta, 'estilo.css'), 'p{color:red}'); await writeFile(join(pasta, '.env'), 'CHAVE=1'); await writeFile(join(pasta, 'chave.pem'), 'x');
  await mkdir(join(pasta, '.git')); await writeFile(join(pasta, '.git', 'config'), 'x');
  await symlink(fora, join(pasta, 'atalho'), 'junction');
  const previa = await req('arquivos/previa', 'POST', { operacao: criado.corpo.operacao });
  const arquivo = previa.corpo.arquivos[0];
  assert.equal(arquivo.tipo, 'site');
  const pagina = await fetch(endereco + arquivo.url);
  assert.equal(pagina.status, 200);
  const politica = pagina.headers.get('content-security-policy');
  assert.match(politica, /sandbox allow-scripts;/); assert.doesNotMatch(politica, /allow-same-origin|allow-popups|allow-top-navigation/);
  assert.match(politica, /connect-src 'none'/); assert.match(politica, /form-action 'none'/); assert.doesNotMatch(politica, /https:/);
  assert.equal(pagina.headers.get('x-frame-options'), 'SAMEORIGIN');
  const base = endereco + '/previa/' + arquivo.token + '/';
  assert.equal((await fetch(base + 'estilo.css')).status, 200);
  for (const caminho of ['.env', 'chave.pem', '.git/config', '%2e%2e/%2e%2e/fora/segredo.txt', '..%2F..%2Ffora%2Fsegredo.txt', 'atalho/segredo.txt', 'nao-existe.html']) assert.ok([403, 404].includes((await fetch(base + caminho)).status), caminho);
  assert.equal((await fetch(base + 'site.html', { method: 'POST' })).status, 405);
  // A página não chama as rotas do sistema: sem código de sessão, tudo é recusado.
  assert.equal((await fetch(endereco + '/api/conversas', { headers: { origin: 'null' } })).status, 403);
  assert.equal((await req('previa/' + arquivo.token + '/internet', 'POST', {})).corpo.liberada, true);
  assert.match((await fetch(base + 'site.html')).headers.get('content-security-policy'), /img-src 'self' data: blob: https:/);
  assert.equal((await req('previa/' + arquivo.token, 'DELETE')).corpo.fechada, true);
  assert.equal((await fetch(base + 'site.html')).status, 404);
}));

test('Planilha e PDF entram nos formatos da 08a; alterar o arquivo aberto guarda a versão anterior e o Desfazer devolve', () => servidorComPrevia(async ({ documentos, req, endereco }) => {
  const criado = await req('arquivos/criar', 'POST', { texto: '=== ARQUIVO: gastos.xlsx | PASTA: ===\n--- ABA: Gastos ---\nData;Item;Valor\n24/12/2026;Mercado;R$ 150,00\n;Total;=SOMA(C2:C2)\n=== FIM ===\n=== ARQUIVO: copy.pdf | PASTA: ===\n<h1>Copy</h1><p>Uma</p><div class="quebra"></div><p>Duas</p>\n=== FIM ===' });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  const pasta = join(documentos, 'INTEGREX.IA');
  assert.equal((await readFile(join(pasta, 'gastos.xlsx'))).subarray(0, 2).toString(), 'PK');
  assert.equal((await readFile(join(pasta, 'copy.pdf'))).subarray(0, 4).toString(), '%PDF');
  const previa = await req('arquivos/previa', 'POST', { operacao: criado.corpo.operacao });
  const [planilha, pdf] = previa.corpo.arquivos;
  assert.deepEqual([planilha.tipo, pdf.tipo], ['planilha', 'pdf']);
  const lida = await req('previa/' + planilha.token + '/planilha');
  assert.deepEqual(lida.corpo.abas[0].linhas[1], ['24/12/2026', 'Mercado', 'R$ 150,00']);
  const respostaPdf = await fetch(endereco + pdf.url);
  assert.equal(respostaPdf.headers.get('content-type'), 'application/pdf'); assert.equal(respostaPdf.headers.get('x-content-type-options'), 'nosniff');
  assert.doesNotMatch(respostaPdf.headers.get('content-security-policy'), /sandbox/);
  const alterado = await req('arquivos/criar', 'POST', { texto: '=== ARQUIVO: gastos.xlsx | PASTA: ===\n--- ABA: Gastos ---\nData;Item;Valor;Categoria\n24/12/2026;Mercado;R$ 150,00;Casa\n=== FIM ===', substituir: planilha.caminho });
  assert.equal(alterado.status, 200, JSON.stringify(alterado.corpo));
  assert.deepEqual((await readdir(pasta)).sort(), ['copy.pdf', 'gastos (anterior).xlsx', 'gastos.xlsx']);
  assert.equal(lerXlsx(await readFile(join(pasta, 'gastos.xlsx'))).abas[0].linhas[0].length, 4);
  await req('arquivos/desfazer', 'POST', { id: alterado.corpo.operacao });
  assert.deepEqual((await readdir(pasta)).sort(), ['copy.pdf', 'gastos.xlsx']);
  assert.equal(lerXlsx(await readFile(join(pasta, 'gastos.xlsx'))).abas[0].linhas[0].length, 3);
}, { pdf: async () => Buffer.from('%PDF-1.4 simulado') }));
