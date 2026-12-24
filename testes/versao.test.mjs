import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { marcaDoDisco } from '../src/versao.mjs';
import { abrir } from '../scripts/abrir.mjs';

const raizProjeto = fileURLToPath(new URL('../', import.meta.url));
const portaLivre = () => new Promise(concluir => { const servidor = createServer(); servidor.listen(0, '127.0.0.1', () => { const { port } = servidor.address(); servidor.close(() => concluir(port)); }); });

test('Marca da versão muda quando muda o conteúdo de src/ ou publico/', () => comPastaVazia(async raiz => {
  await mkdir(join(raiz, 'src')); await mkdir(join(raiz, 'publico'));
  await writeFile(join(raiz, 'src', 'a.mjs'), 'um'); await writeFile(join(raiz, 'publico', 'b.mjs'), 'dois');
  const primeira = await marcaDoDisco(raiz);
  assert.equal(await marcaDoDisco(raiz), primeira);
  await writeFile(join(raiz, 'publico', 'b.mjs'), 'três');
  assert.notEqual(await marcaDoDisco(raiz), primeira);
}));

test('Servidor antigo serve a versão que carregou, mesmo com arquivos novos no disco; identidade traz marca e ocupado', () => comPastaVazia(async raiz => {
  const publico = join(raiz, 'publico');
  await cp(join(raizProjeto, 'publico'), publico, { recursive: true });
  const sistema = await criarServidor({ porta: 0, pastaDados: join(raiz, 'dados'), pastaPublico: publico, conectores: [criarSimulado({ id: 'claude', nome: 'Claude' })], marca: 'versao-a' });
  try {
    const original = await (await fetch(sistema.endereco + '/app.mjs')).text();
    await writeFile(join(publico, 'app.mjs'), '// versão nova');
    await writeFile(join(publico, 'novo.mjs'), '// arquivo novo');
    assert.equal(await (await fetch(sistema.endereco + '/app.mjs')).text(), original);
    assert.equal((await fetch(sistema.endereco + '/novo.mjs')).status, 404, 'Arquivo que não existia ao iniciar não aparece.');
    assert.equal((await fetch(sistema.endereco + '/aviso.js')).status, 200);
    const identidade = await (await fetch(sistema.endereco + '/api/identidade')).json();
    assert.equal(identidade.marca, 'versao-a'); assert.equal(identidade.ocupado, false);
    assert.match(JSON.parse(await readFile(join(raiz, 'dados', 'abridor.json'), 'utf8')).codigo, /^[a-f0-9]{64}$/);
  } finally { await sistema.fechar(); }
}));

test('Encerrar exige o código do abridor e a origem local, e recusa com trabalho em andamento', () => comPastaVazia(async raiz => {
  let encerrado = 0;
  const sistema = await criarServidor({ porta: 0, pastaDados: join(raiz, 'dados'), conectores: [criarSimulado({ id: 'claude', nome: 'Claude', esperaMs: 800 })], aoPedirEncerrar: async () => { encerrado++; } });
  try {
    const codigo = JSON.parse(await readFile(join(raiz, 'dados', 'abridor.json'), 'utf8')).codigo;
    const encerrar = cabecalhos => fetch(sistema.endereco + '/api/encerrar', { method: 'POST', headers: { 'content-type': 'application/json', ...cabecalhos }, body: '{}' });
    assert.equal((await encerrar({ origin: sistema.endereco })).status, 403);
    assert.equal((await encerrar({ origin: sistema.endereco, 'x-ix-abridor': 'a'.repeat(64) })).status, 403);
    assert.equal((await encerrar({ origin: 'https://site.invalid', 'x-ix-abridor': codigo })).status, 403);
    const sessao = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
    const envio = fetch(sistema.endereco + '/api/enviar', { method: 'POST', headers: { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': sessao }, body: JSON.stringify({ pedido: 'teste' }) }).then(resposta => resposta.text());
    await new Promise(concluir => setTimeout(concluir, 200));
    assert.equal((await (await fetch(sistema.endereco + '/api/identidade')).json()).ocupado, true);
    assert.equal((await encerrar({ origin: sistema.endereco, 'x-ix-abridor': codigo })).status, 409);
    await envio;
    assert.equal((await encerrar({ origin: sistema.endereco, 'x-ix-abridor': codigo })).status, 200);
    await new Promise(concluir => setTimeout(concluir, 50));
    assert.equal(encerrado, 1);
  } finally { await sistema.fechar(); }
}));

test('Abridor: versão antiga ociosa é trocada pela nova; com trabalho em andamento abre a antiga; dois cliques seguidos criam um servidor só', () => comPastaVazia(async raiz => {
  const porta = await portaLivre();
  const pastaDados = join(raiz, 'dados');
  const janelas = [];
  const servidores = [];
  const iniciarServidor = async () => { servidores.push(await criarServidor({ porta, pastaDados, conectores: [criarSimulado({ id: 'claude', nome: 'Claude', esperaMs: 1500 })], aoPedirEncerrar: async () => { await servidores.at(-1)?.fechar(); } })); };
  try {
    // Dois cliques seguidos, sistema fechado: um servidor só.
    const [primeiro, segundo] = await Promise.all([abrir({ porta, raiz: raizProjeto, pastaDados, iniciarServidor, abrirJanela: url => janelas.push(url), trazer: async () => false }), abrir({ porta, raiz: raizProjeto, pastaDados, iniciarServidor, abrirJanela: url => janelas.push(url), trazer: async () => false })]);
    assert.equal(servidores.length, 1);
    assert.deepEqual([primeiro.acao, segundo.acao].sort(), ['abriu outra janela no servidor existente', 'iniciou o servidor e abriu a janela']);
    await servidores[0].fechar(); servidores.length = 0;
    // Versão antiga ociosa: pede para encerrar e inicia a nova.
    servidores.push(await criarServidor({ porta, pastaDados, marca: 'versao-antiga', conectores: [criarSimulado({ id: 'claude', nome: 'Claude', esperaMs: 1500 })], aoPedirEncerrar: async () => { await servidores[0].fechar(); } }));
    const trocado = await abrir({ porta, raiz: raizProjeto, pastaDados, iniciarServidor, abrirJanela: url => janelas.push(url) });
    assert.equal(trocado.acao, 'iniciou o servidor e abriu a janela');
    assert.equal(servidores.length, 2);
    assert.equal((await (await fetch(`http://127.0.0.1:${porta}/api/identidade`)).json()).marca, await marcaDoDisco(raizProjeto));
    await servidores[1].fechar(); servidores.length = 0;
    // Versão antiga com trabalho em andamento: abre a antiga e avisa.
    servidores.push(await criarServidor({ porta, pastaDados, marca: 'versao-antiga', conectores: [criarSimulado({ id: 'claude', nome: 'Claude', esperaMs: 1500 })] }));
    const sessao = (await (await fetch(`http://127.0.0.1:${porta}/api/sessao`)).json()).codigo;
    const envio = fetch(`http://127.0.0.1:${porta}/api/enviar`, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${porta}`, 'x-ix-sessao': sessao }, body: JSON.stringify({ pedido: 'teste' }) }).then(resposta => resposta.text());
    await new Promise(concluir => setTimeout(concluir, 200));
    const antiga = await abrir({ porta, raiz: raizProjeto, pastaDados, iniciarServidor, abrirJanela: url => janelas.push(url) });
    assert.match(antiga.acao, /versão antiga/);
    assert.match(janelas.at(-1), /\?versao=antiga$/);
    await envio;
  } finally { for (const servidor of servidores) await servidor.fechar().catch(() => {}); }
}));
