import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, symlink, writeFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { motivoProibido, nomeValido, pastasProibidas, resolverDentro, validarLiberacao } from '../src/arquivos/pastas.mjs';
import { criarArquivos, criarRegistro, csvParaExcel, desfazer, lerArquivosDaResposta, lerPlano, listarParaOrganizar, organizar, pastaSincronizada, validarPlano } from '../src/arquivos/operacoes.mjs';

const semProibidas = [];
async function contar(pasta) { let total = 0; for (const entrada of await readdir(pasta, { withFileTypes: true })) total += entrada.isDirectory() ? await contar(join(pasta, entrada.name)) : 1; return total; }

test('Pastas nunca liberadas: sistema, programas, AppData, raiz, chaves e o próprio INTEGREX.IA', async () => {
  const proibidas = pastasProibidas({ SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', USERPROFILE: 'C:\\Users\\pessoa', LOCALAPPDATA: 'C:\\Users\\pessoa\\AppData\\Local', APPDATA: 'C:\\Users\\pessoa\\AppData\\Roaming' });
  for (const caminho of ['C:\\', 'C:\\Windows\\System32', 'C:\\Program Files\\Algo', 'C:\\Users\\pessoa\\AppData\\Local\\Microsoft\\Edge', 'C:\\Users\\pessoa\\.ssh', 'C:\\Users\\pessoa\\.codex', 'C:\\Users\\pessoa\\Documentos\\senhas', resolve('.')]) assert.ok(motivoProibido(caminho, proibidas), caminho);
  assert.equal(motivoProibido('C:\\Users\\pessoa\\Documentos\\Clientes', proibidas), null);
  await assert.rejects(validarLiberacao(resolve('.')), /não pode ser liberada/);
  await assert.rejects(validarLiberacao('relativo'), /caminho completo/);
});

test('Nomes reservados do Windows e caracteres inválidos são recusados; acentos passam', () => {
  for (const nome of ['CON', 'nul.txt', 'com1', 'a<b', 'a:b', 'fim.', 'fim ', '..']) assert.equal(nomeValido(nome), false, nome);
  for (const nome of ['Orçamento José.md', 'relatório 2026.csv', 'ÁREA']) assert.equal(nomeValido(nome), true, nome);
});

test('Resolver dentro da pasta liberada: fora, "..", junção para fora e caminho longo são recusados', () => comPastaVazia(async raiz => {
  const liberada = join(raiz, 'liberada'); const fora = join(raiz, 'fora');
  await mkdir(liberada); await mkdir(fora);
  await symlink(fora, join(liberada, 'atalho'), 'junction');
  assert.equal(await resolverDentro([liberada], join(liberada, 'Clientes', 'José'), semProibidas), join(liberada, 'Clientes', 'José'));
  for (const caminho of [fora, join(liberada, '..', 'fora'), join(liberada, 'atalho', 'x.md'), join(liberada, 'CON', 'x.md')]) await assert.rejects(resolverDentro([liberada], caminho, semProibidas), /liberada|sai da pasta|inválido/, caminho);
  await assert.rejects(resolverDentro([liberada], join(liberada, 'a'.repeat(120), 'b'.repeat(120)), semProibidas), /longo demais/);
}));

test('Criar arquivos: formato fixo, sem sobrescrever, CSV para Excel sem fórmula, registro antes e Desfazer para a Lixeira', () => comPastaVazia(async raiz => {
  const liberada = join(raiz, 'Documentos'); await mkdir(liberada);
  const registro = criarRegistro(join(raiz, 'dados'));
  const resposta = 'Pronto.\n=== ARQUIVO: copy.md | PASTA: Clientes/José ===\n# Copy\nTexto curto.\n=== FIM ===\n=== ARQUIVO: lista.csv | PASTA: Clientes/José ===\nnome,valor\nAna,=1+1\n"Silva, Bia",@x\n=== FIM ===';
  const arquivos = lerArquivosDaResposta(resposta);
  assert.equal(arquivos.length, 2);
  await mkdir(join(liberada, 'Clientes', 'José'), { recursive: true });
  await writeFile(join(liberada, 'Clientes', 'José', 'copy.md'), 'já existia');
  const operacao = await criarArquivos({ arquivos, liberadas: [liberada], pastaPadrao: liberada, registro, proibidas: semProibidas });
  assert.deepEqual(operacao.itens.map(item => item.nome), ['copy (2).md', 'lista.csv']);
  assert.equal(await readFile(join(liberada, 'Clientes', 'José', 'copy.md'), 'utf8'), 'já existia');
  const csv = await readFile(join(liberada, 'Clientes', 'José', 'lista.csv'), 'utf8');
  assert.equal(csv, '\uFEFFnome;valor\r\nAna;\'=1+1\r\nSilva, Bia;\'@x\r\n');
  assert.equal((await registro.ler(operacao.id)).estado, 'concluida');
  const lixeira = [];
  const desfeito = await desfazer({ operacao, registro, paraLixeira: async caminho => { lixeira.push(caminho); } });
  assert.equal(desfeito.desfeitos, 2); assert.equal(lixeira.length, 2);
  await assert.rejects(criarArquivos({ arquivos: [{ nome: 'x.exe', pasta: '', conteudo: 'x' }], liberadas: [liberada], pastaPadrao: liberada, registro, proibidas: semProibidas }), /não permitido/);
  assert.equal(lerArquivosDaResposta('sem bloco').length, 0);
  assert.equal(csvParaExcel('a;b\n-1;+2').includes("'-1;'+2"), true);
}));

test('Organizar: plano com arquivo inventado, repetido ou destino inválido é recusado; nenhum arquivo se perde', () => comPastaVazia(async raiz => {
  const pasta = join(raiz, 'Downloads'); await mkdir(pasta);
  for (const nome of ['foto.jpg', 'contrato.pdf', 'nota.pdf', 'setup.exe']) await writeFile(join(pasta, nome), nome);
  await mkdir(join(pasta, 'app', '.git'), { recursive: true }); await writeFile(join(pasta, 'app', 'index.js'), 'x');
  const itens = await listarParaOrganizar(pasta);
  assert.ok(itens.find(item => item.nome === 'app').projeto);
  assert.ok(itens.every(item => !('conteudo' in item)));
  assert.throws(() => validarPlano(itens, [{ origem: 'inventado.pdf', destino: '1) PDF' }]), /não existe/);
  assert.throws(() => validarPlano(itens, [{ origem: 'nota.pdf', destino: 'A' }, { origem: 'nota.pdf', destino: 'B' }]), /repetido/);
  assert.throws(() => validarPlano(itens, [{ origem: 'nota.pdf', destino: '../fora' }]), /destino inválido/);
  const plano = validarPlano(itens, lerPlano('=== PLANO ===\ncontrato.pdf -> 1) DOCUMENTOS\nnota.pdf -> 1) DOCUMENTOS\nfoto.jpg -> 2) IMAGENS\napp -> 3) PROJETOS\n=== FIM ==='));
  const antes = await contar(pasta);
  const registro = criarRegistro(join(raiz, 'dados'));
  const feito = await organizar({ pasta, plano, registro, liberadas: [pasta], proibidas: semProibidas });
  assert.equal(await contar(pasta), antes, 'Mesma quantidade de arquivos.');
  assert.ok((await stat(join(pasta, '3) PROJETOS', 'app', 'index.js'))).isFile(), 'Projeto movido inteiro.');
  assert.ok((await stat(join(pasta, 'setup.exe'))).isFile(), 'Fora do plano fica no lugar.');
  // Desfazer parcial: um arquivo mudou depois e fica onde está.
  await writeFile(join(pasta, '1) DOCUMENTOS', 'nota.pdf'), 'mudou depois');
  const desfeito = await desfazer({ operacao: feito, registro, paraLixeira: async () => {} });
  assert.equal(desfeito.desfeitos, 3); assert.equal(desfeito.mantidos.length, 1);
  assert.equal(await contar(pasta), antes);
  assert.ok((await stat(join(pasta, 'contrato.pdf'))).isFile());
}));

test('Queda no meio: a operação fica registrada como em andamento e pode ser desfeita depois', () => comPastaVazia(async raiz => {
  const pasta = join(raiz, 'P'); await mkdir(pasta);
  for (const nome of ['a.txt', 'b.txt']) await writeFile(join(pasta, nome), nome);
  const registro = criarRegistro(join(raiz, 'dados'));
  const operacao = { id: '11111111-2222-3333-4444-555555555555', tipo: 'organizar', estado: 'em andamento', pasta, itens: [{ origem: join(pasta, 'a.txt'), destino: join(pasta, 'X', 'a.txt'), estado: 'pendente' }, { origem: join(pasta, 'b.txt'), destino: join(pasta, 'X', 'b.txt'), estado: 'pendente' }] };
  await registro.gravar(operacao);
  await mkdir(join(pasta, 'X')); const { rename } = await import('node:fs/promises'); await rename(join(pasta, 'a.txt'), join(pasta, 'X', 'a.txt'));
  const info = await stat(join(pasta, 'X', 'a.txt')); Object.assign(operacao.itens[0], { estado: 'feito', tamanho: info.size, alterado: Math.floor(info.mtimeMs) }); await registro.gravar(operacao);
  assert.equal((await registro.pendentes()).length, 1);
  const desfeito = await desfazer({ operacao: await registro.ler(operacao.id), registro, paraLixeira: async () => {} });
  assert.equal(desfeito.desfeitos, 1);
  assert.deepEqual((await readdir(pasta)).sort(), ['X', 'a.txt', 'b.txt']);
  assert.equal((await registro.pendentes()).length, 0);
}));

test('Até 500 itens por vez e aviso de pasta sincronizada', () => comPastaVazia(async raiz => {
  const pasta = join(raiz, 'Muitos'); await mkdir(pasta);
  await Promise.all(Array.from({ length: 520 }, (_, indice) => writeFile(join(pasta, `arquivo-${indice}.txt`), '')));
  assert.equal((await listarParaOrganizar(pasta)).length, 500);
  assert.equal(pastaSincronizada('C:\\Users\\x\\OneDrive\\Documentos'), true);
  assert.equal(pastaSincronizada('C:\\Users\\x\\Documentos'), false);
}));

import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';

async function servidorDeArquivos(acao, respostaIa) {
  return comPastaVazia(async raiz => {
    const pastaDados = join(raiz, 'dados'); const documentos = join(raiz, 'Documentos');
    await mkdir(documentos);
    const entradas = [];
    const conector = criarSimulado({ id: 'claude', nome: 'Claude' });
    conector.responder = async function* (entrada) { entradas.push(entrada); const texto = typeof respostaIa === 'function' ? respostaIa(entrada) : respostaIa; yield { tipo: 'final', texto, tokens: null }; };
    const lixeira = [];
    const sistema = await criarServidor({ porta: 0, pastaDados, conectores: [conector], opcoesArquivos: { proibidas: [], sugeridas: async () => [{ nome: 'Documentos', caminho: documentos }], escolherPasta: async () => null, paraLixeira: async caminho => { lixeira.push(caminho); } } });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = async (rota, metodo = 'GET', corpo) => { const resposta = await fetch(sistema.endereco + '/api/' + rota, { method: metodo, headers, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) }); return { status: resposta.status, corpo: await resposta.text().then(texto => { try { return JSON.parse(texto); } catch { return texto; } }) }; };
      await acao({ raiz, documentos, req, entradas, lixeira, pastaDados });
    } finally { await sistema.fechar(); }
  });
}

test('Primeira vez: sugestões do Windows; depois disso não pergunta de novo, e as sugestões continuam à vista', () => servidorDeArquivos(async ({ documentos, req }) => {
  const inicial = await req('arquivos/config');
  assert.equal(inicial.corpo.configurado, false); assert.equal(inicial.corpo.sugestoes[0].caminho, documentos);
  assert.equal((await req('arquivos/config', 'POST', { liberadas: [{ nome: 'Documentos', caminho: documentos }] })).status, 200);
  const depois = await req('arquivos/config');
  assert.equal(depois.corpo.configurado, true); assert.equal(depois.corpo.sugestoes.length, 1, 'Sugestões aparecem sempre.');
}, ''));

test('Criar pelo chat: uma chamada só, com o formato combinado, e o sistema grava em Documentos/INTEGREX.IA', () => servidorDeArquivos(async ({ documentos, req, entradas, lixeira }) => {
  await req('arquivos/config', 'POST', { liberadas: [{ nome: 'Documentos', caminho: documentos }] });
  const envio = await req('enviar', 'POST', { pedido: 'Crie um arquivo com uma copy curta e salve em Documentos', modo: 'automatico', formatoArquivos: true });
  assert.equal(entradas.length, 1); assert.match(entradas[0].instrucoes, /=== ARQUIVO: nome\.ext \| PASTA:/);
  const eventos = envio.corpo.trim().split('\n').map(JSON.parse);
  const final = eventos.find(evento => evento.tipo === 'final');
  const criado = await req('arquivos/criar', 'POST', { texto: final.texto, conversaId: eventos[0].conversaId, respostaId: final.respostaId });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  assert.equal(await readFile(join(documentos, 'INTEGREX.IA', 'copy.md'), 'utf8'), 'Compre agora.');
  const conversa = await req('conversas/' + eventos[0].conversaId);
  assert.equal(conversa.corpo.mensagens.at(-1).arquivos.itens[0].nome, 'copy.md');
  const desfeito = await req('arquivos/desfazer', 'POST', { id: criado.corpo.operacao });
  assert.equal(desfeito.corpo.desfeitos, 1); assert.equal(lixeira.length, 1);
  assert.equal(entradas.length, 1, 'Nenhuma segunda chamada.');
}, '=== ARQUIVO: copy.md | PASTA: ===\nCompre agora.\n=== FIM ==='));

test('Organizar: a IA recebe só nomes, tipos, tamanhos e datas; antes e depois; organizar e desfazer com um clique cada', () => servidorDeArquivos(async ({ documentos, req, entradas }) => {
  const pasta = join(documentos, 'Teste'); await mkdir(pasta);
  await writeFile(join(pasta, 'contrato.pdf'), 'CONTEÚDO SECRETO DO CONTRATO'); await writeFile(join(pasta, 'foto.jpg'), 'imagem');
  await req('arquivos/config', 'POST', { liberadas: [{ nome: 'Documentos', caminho: documentos }] });
  const plano = await req('arquivos/organizar/plano', 'POST', { pasta, pedido: 'Organize a pasta de teste' });
  assert.equal(plano.status, 200, JSON.stringify(plano.corpo));
  assert.match(entradas[0].mensagens[0].texto, /contrato\.pdf \| arquivo/); assert.doesNotMatch(entradas[0].mensagens[0].texto, /SECRETO/);
  assert.deepEqual(plano.corpo.antes.sort(), ['contrato.pdf', 'foto.jpg']);
  const feito = await req('arquivos/organizar/executar', 'POST', { id: plano.corpo.id });
  assert.equal(feito.corpo.movidos, 2);
  assert.equal(await contar(pasta), 2);
  assert.equal((await req('arquivos/organizar/executar', 'POST', { id: plano.corpo.id })).status, 404, 'Plano usado uma vez só.');
  const desfeito = await req('arquivos/desfazer', 'POST', { id: feito.corpo.operacao });
  assert.equal(desfeito.corpo.desfeitos, 2);
  assert.deepEqual((await readdir(pasta)).sort(), ['1) DOCUMENTOS', '2) IMAGENS', 'contrato.pdf', 'foto.jpg']);
  assert.equal((await req('arquivos/organizar/plano', 'POST', { pasta: resolve('.'), pedido: 'organize' })).status, 403);
}, '=== PLANO ===\ncontrato.pdf -> 1) DOCUMENTOS\nfoto.jpg -> 2) IMAGENS\n=== FIM ==='));

test('Seletor de pastas: escolheu, cancelou, falhou, demorou (um por vez, Cancelar encerra), proibida, repetida e caminho colado com aspas e acento', () => comPastaVazia(async raiz => {
  const documentos = join(raiz, 'Documentos'); const clientes = join(raiz, 'Ação Clientes'); const dentroDeDocs = join(documentos, 'Sub');
  await mkdir(documentos); await mkdir(clientes); await mkdir(dentroDeDocs);
  const respostas = [];
  const escolherPasta = ({ sinal }) => { const proxima = respostas.shift(); if (proxima === 'demorar') return new Promise(concluir => sinal.addEventListener('abort', () => concluir({ estado: 'cancelada' }), { once: true })); return Promise.resolve(proxima); };
  const sistema = await criarServidor({ porta: 0, pastaDados: join(raiz, 'dados'), conectores: [criarSimulado({ id: 'claude', nome: 'Claude' })], opcoesArquivos: { proibidas: [join(raiz, 'Proibida')], sugeridas: async () => [{ nome: 'Documentos', caminho: documentos }], escolherPasta } });
  await mkdir(join(raiz, 'Proibida'));
  try {
    const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
    const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
    const req = async (rota, corpo) => { const r = await fetch(sistema.endereco + '/api/' + rota, { method: corpo ? 'POST' : 'GET', headers, ...(corpo ? { body: JSON.stringify(corpo) } : {}) }); return { status: r.status, corpo: await r.json() }; };
    respostas.push({ estado: 'escolhida', caminho: clientes }, { estado: 'cancelada' }, { estado: 'falhou', mensagem: 'A janela de escolha do Windows não abriu.' }, { estado: 'escolhida', caminho: join(raiz, 'Proibida') });
    assert.deepEqual((await req('arquivos/escolher-pasta', {})).corpo, { estado: 'escolhida', caminho: clientes, sincronizada: false, aviso: null });
    assert.equal((await req('arquivos/escolher-pasta', {})).corpo.estado, 'cancelada');
    assert.equal((await req('arquivos/escolher-pasta', {})).corpo.estado, 'falhou');
    const proibida = (await req('arquivos/escolher-pasta', {})).corpo;
    assert.equal(proibida.estado, 'proibida'); assert.match(proibida.mensagem, /não pode ser liberada/);
    // Demorou: um seletor por vez; Cancelar encerra só ele.
    respostas.push('demorar');
    const demorado = req('arquivos/escolher-pasta', {});
    await new Promise(concluir => setTimeout(concluir, 100));
    assert.equal((await req('arquivos/escolher-pasta', {})).status, 409);
    assert.equal((await req('arquivos/escolher-pasta/cancelar', {})).corpo.cancelado, true);
    assert.equal((await demorado).corpo.estado, 'cancelada');
    // Caminho colado com aspas e acento.
    assert.equal((await req('arquivos/validar-pasta', { caminho: '"' + clientes + '"' })).corpo.caminho, clientes);
    assert.equal((await req('arquivos/validar-pasta', { caminho: 'relativo\pasta' })).status, 400);
    // Repetida ou uma dentro da outra: não duplica.
    assert.match((await req('arquivos/config', { liberadas: [{ nome: 'A', caminho: documentos }, { nome: 'B', caminho: documentos }] })).corpo.erro, /duas vezes/);
    assert.match((await req('arquivos/config', { liberadas: [{ nome: 'A', caminho: documentos }, { nome: 'B', caminho: dentroDeDocs }] })).corpo.erro, /dentro de outra/);
    assert.equal((await req('arquivos/config', { liberadas: [{ nome: 'Documentos', caminho: documentos }] })).status, 200);
    assert.match((await req('arquivos/validar-pasta', { caminho: dentroDeDocs })).corpo.aviso, /dentro de outra/);
    // Sugestões aparecem sempre, mesmo depois de salvar.
    assert.equal((await req('arquivos/config')).corpo.sugestoes[0].caminho, documentos);
  } finally { await sistema.fechar(); }
}));

test('A pasta que contém o INTEGREX.IA é recusada com explicação; um projeto vizinho é aceito', async () => {
  const raizSistema = resolve('.');
  const pai = resolve(raizSistema, '..');
  await assert.rejects(validarLiberacao(pai), /Esta pasta contém o INTEGREX\.IA e não pode ser liberada inteira\. Para criar ou mudar projetos, peça ao Dev\. Para arquivos, escolha a pasta de um projeto\./);
  await assert.rejects(validarLiberacao(raizSistema), /pasta do próprio INTEGREX\.IA/);
  // Projeto vizinho: só leitura de uma pasta que já existe ao lado do sistema (nada é criado nem alterado).
  const { readdir: listar } = await import('node:fs/promises');
  const vizinho = (await listar(pai, { withFileTypes: true })).find(entrada => entrada.isDirectory() && resolve(pai, entrada.name) !== raizSistema && !entrada.name.startsWith('.'));
  if (!vizinho) return;
  assert.equal(await validarLiberacao(resolve(pai, vizinho.name)), resolve(pai, vizinho.name));
});
