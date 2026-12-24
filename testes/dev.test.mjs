import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, readdir, symlink, access } from 'node:fs/promises';
import { join } from 'node:path';
import { criarServidor } from '../src/servidor.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { comPastaVazia } from '../src/conectores/comum.mjs';
import { localizarPrograma, executar } from '../src/processos.mjs';
import { pedidoDeConstrucao } from '../src/regras.mjs';
import { criarProjeto, listarProjetos, nomeDePasta, projetoCitado, validarProjeto } from '../src/dev/area.mjs';
import { escolherEquipe } from '../src/dev/tarefa.mjs';
import { indexar } from '../src/dev/manual.mjs';

const programaGit = localizarPrograma('git');
const existe = caminho => access(caminho).then(() => true, () => false);
const git = (pasta, ...argumentos) => executar(programaGit, ['-c', 'core.quotepath=false', ...argumentos], { cwd: pasta, tempoMs: 30_000 });

async function projetoComGit(area, nome, arquivos = { 'README.md': '# Projeto\n', 'HANDOFF.md': '# HANDOFF\n' }) {
  const pasta = join(area, nome);
  await mkdir(pasta, { recursive: true });
  for (const [arquivo, texto] of Object.entries(arquivos)) await writeFile(join(pasta, arquivo), texto);
  await git(pasta, 'init', '-q', '-b', 'main');
  await git(pasta, 'config', 'user.name', 'Teste'); await git(pasta, 'config', 'user.email', 'teste@localhost');
  for (const arquivo of Object.keys(arquivos)) await git(pasta, 'add', '--', arquivo);
  await git(pasta, 'commit', '-q', '-m', 'inicio');
  return pasta;
}

async function preparar(acao, { trabalho = {}, protecao = null, esperaMs = 0, verPagina = null } = {}) {
  return comPastaVazia(async raiz => {
    const area = join(raiz, 'area'); const pastaDados = join(raiz, 'dados');
    await mkdir(area); await mkdir(join(pastaDados, 'agentes'), { recursive: true });
    await writeFile(join(raiz, 'manual.md'), '# Manual\n\n## 1. Papéis\ntexto\n\n## 4. Prompt\ntexto\n');
    await writeFile(join(pastaDados, 'agentes', 'dev.md'), `---\nnome: Dev\ndescricao: Constrói projetos.\ntipo: execucao\nplaneja: claude\nexecuta: chatgpt\nconfere: claude\nmanual: ${join(raiz, 'manual.md')}\narea: ${area}\n---\n\nVocê é o Dev de teste.\n`);
    const chamadas = [];
    const conectores = ['claude', 'codex'].map(id => {
      const conector = criarSimulado({ id, nome: id === 'claude' ? 'Claude' : 'ChatGPT', esperaMs, trabalho: trabalho[id] });
      const original = conector.trabalhar;
      conector.trabalhar = opcoes => { chamadas.push({ id, papel: opcoes.papel, pasta: opcoes.pasta, prompt: opcoes.prompt, esforco: opcoes.esforco }); return original(opcoes); };
      if (id === 'codex' && protecao) conector.testarProtecao = protecao;
      return conector;
    });
    const abertos = [];
    const sistema = await criarServidor({ porta: 0, pastaDados, conectores, programaGit, abrirPasta: async caminho => { abertos.push(caminho); }, verPagina: verPagina ?? (async () => ({ pasta: join(pastaDados, 'prints'), errosJavaScript: [] })), testarProtecao: protecao ? conector => conector.testarProtecao?.() ?? { aprovado: true } : async () => ({ aprovado: true }) });
    try {
      const codigo = (await (await fetch(sistema.endereco + '/api/sessao')).json()).codigo;
      const headers = { 'content-type': 'application/json', origin: sistema.endereco, 'x-ix-sessao': codigo };
      const req = (rota, metodo = 'GET', corpo) => fetch(sistema.endereco + '/api/' + rota, { method: metodo, headers, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) });
      const tarefa = async corpo => { const resposta = await req('dev/tarefa', 'POST', corpo); assert.equal(resposta.status, 200, await (resposta.status === 200 ? '' : resposta.text())); const eventos = (await resposta.text()).trim().split('\n').map(JSON.parse); return { eventos, final: eventos.find(evento => evento.tipo === 'dev-final')?.mensagem }; };
      await acao({ raiz, area, pastaDados, req, tarefa, chamadas, abertos, sistema });
    } finally { await sistema.fechar(); }
  });
}

test('Pedido de construção vai para o Dev; texto, explicação e código para ver ficam no chat', () => {
  for (const frase of ['Me ajude a construir um jogo de cobrinha', 'Crie um site para a padaria', 'Desenvolva um painel de vendas', 'Monte uma ferramenta de orçamento', 'Programe uma extensão para o navegador']) assert.equal(pedidoDeConstrucao(frase), 'sim', frase);
  for (const frase of ['crie um roteiro', 'faça a copy da página', 'crie um texto para o site', 'como funciona um jogo de cobrinha?', 'me mostre o código', 'Qual é a capital da Austrália?']) assert.equal(pedidoDeConstrucao(frase), 'nao', frase);
  assert.equal(pedidoDeConstrucao('um site para a padaria'), 'talvez');
});

test('Nome de pasta curto, minúsculo, sem acento e com hífen; nome repetido ganha número', () => comPastaVazia(async area => {
  assert.equal(nomeDePasta('Me ajude a construir um jogo de cobrinha'), 'jogo-cobrinha');
  assert.equal(nomeDePasta('Crie uma página de orçamento!'), 'pagina-orcamento');
  const primeiro = await criarProjeto(area, 'Me ajude a construir um jogo de cobrinha', { programaGit });
  const segundo = await criarProjeto(area, 'Me ajude a construir um jogo de cobrinha', { programaGit });
  assert.deepEqual([primeiro.nome, segundo.nome], ['jogo-cobrinha', 'jogo-cobrinha-2']);
  assert.equal(primeiro.tamanho, 'pequeno');
  assert.deepEqual((await readdir(primeiro.pasta)).sort(), ['.git', '.gitignore', 'AGENTS.md', 'HANDOFF.md', 'README.md']);
  assert.match(await readFile(join(primeiro.pasta, 'README.md'), 'utf8'), /# jogo-cobrinha/);
  assert.match((await git(primeiro.pasta, 'log', '--oneline')).stdout, /Cria a base do projeto/);
  const completo = await criarProjeto(area, 'Crie um sistema com login para clientes', { programaGit });
  assert.equal(completo.tamanho, 'completo');
  assert.ok(await existe(join(completo.pasta, 'docs', 'DESIGN-SYSTEM.md')) && await existe(join(completo.pasta, 'fila', '00-LEIA-PRIMEIRO.md')));
}));

test('Caminho real: fora da área, "..", junção para fora e a própria pasta do sistema são recusados', () => comPastaVazia(async raiz => {
  const area = join(raiz, 'area'); const fora = join(raiz, 'fora');
  await mkdir(join(area, 'certo'), { recursive: true }); await mkdir(fora);
  await symlink(fora, join(area, 'atalho-para-fora'), 'junction');
  assert.ok((await validarProjeto(area, 'certo')).endsWith('certo'));
  for (const nome of ['..', '../fora', 'atalho-para-fora', 'certo/../../fora', 'C:\\Windows']) await assert.rejects(validarProjeto(area, nome), /área|inválido|não encontrado/i, nome);
  assert.deepEqual((await listarProjetos(area)).map(projeto => projeto.nome), ['certo']);
}));

test('Projeto citado: um nome claro é usado; dois parecidos pedem escolha; nenhum é projeto novo', () => {
  const projetos = [{ nome: 'sistema-rose' }, { nome: 'sistema-tio-carlinhos' }, { nome: 'kemuel-app' }];
  assert.deepEqual(projetoCitado('ajuste o botão do kemuel-app', projetos), { projeto: 'kemuel-app' });
  assert.ok(projetoCitado('mude a cor no projeto sistema', projetos).ambiguos.length === 2);
  assert.deepEqual(projetoCitado('Me ajude a construir um jogo de cobrinha', projetos), {});
});

test('Equipe pelo uso: ChatGPT esgotado, Claude executa; Claude esgotado, ChatGPT faz tudo; os dois, guarda o pedido', () => {
  const agente = { planeja: 'claude', executa: 'chatgpt', confere: 'claude' };
  const conectores = [{ id: 'claude', nome: 'Claude' }, { id: 'codex', nome: 'ChatGPT' }];
  const nomes = equipe => [equipe.planeja.id, equipe.executa.id, equipe.confere.id];
  assert.deepEqual(nomes(escolherEquipe(agente, conectores, {})), ['claude', 'codex', 'claude']);
  assert.deepEqual(nomes(escolherEquipe(agente, conectores, { codex: { nivel: 'esgotado' } })), ['claude', 'claude', 'claude']);
  assert.deepEqual(nomes(escolherEquipe(agente, conectores, { claude: { nivel: 'esgotado' } })), ['codex', 'codex', 'codex']);
  const guardado = escolherEquipe(agente, conectores, { claude: { nivel: 'esgotado', renovaEm: '2026-12-24T20:00:00Z' }, codex: { nivel: 'esgotado' } });
  assert.equal(guardado.guardar, true); assert.equal(guardado.volta, '2026-12-24T20:00:00Z');
});

test('Índice do manual traz só títulos e linhas de cada seção', () => {
  const secoes = indexar('# Título\n\n## 1. Papéis\na\nb\n```\n## não é título\n```\n## 2. Ciclo\nc\n');
  assert.deepEqual(secoes.map(secao => [secao.titulo, secao.inicio, secao.fim]), [['1. Papéis', 3, 8], ['2. Ciclo', 9, 11]]);
});

test('Projeto novo pequeno do pedido ao commit: pasta criada, página feita, Rápido em 1 chamada, relato com Abrir', () => preparar(async ({ area, tarefa, chamadas, req, pastaDados, abertos }) => {
  const { eventos, final } = await tarefa({ pedido: 'Me ajude a construir um jogo de cobrinha' });
  assert.ok(eventos.some(evento => evento.tipo === 'dev-etapa' && /Criando a pasta/.test(evento.texto)));
  assert.deepEqual(chamadas.map(chamada => `${chamada.id}:${chamada.papel}`), ['codex:executar']);
  assert.ok(chamadas.every(chamada => chamada.pasta === join(area, 'jogo-cobrinha')));
  assert.ok(chamadas[0].prompt.includes('linhas') && !chamadas[0].prompt.includes('## 4. Prompt\ntexto'), 'Manual vai só como índice.');
  assert.equal(final.dev.projeto, 'jogo-cobrinha'); assert.equal(final.dev.ritmo, 'rapido'); assert.equal(final.dev.tamanho, 'pequeno');
  assert.match(final.texto, /O que ficou pronto/); assert.doesNotMatch(final.texto, /<html/);
  assert.equal(final.dev.pagina, true); assert.ok(final.dev.commit);
  const pasta = join(area, 'jogo-cobrinha');
  assert.equal((await git(pasta, 'status', '--porcelain')).stdout.trim(), '');
  assert.match((await git(pasta, 'log', '--name-only', '-1', '--format=%s')).stdout, /Dev: Me ajude[\s\S]*HANDOFF\.md[\s\S]*index\.html|Dev: Me ajude[\s\S]*index\.html[\s\S]*HANDOFF\.md/);
  assert.equal(final.dev.envio.motivo, 'sem-remoto');
  const conversa = JSON.parse(await readFile(join(pastaDados, 'conversas', (await readdir(join(pastaDados, 'conversas')))[0]), 'utf8'));
  assert.equal(conversa.mensagens.at(-1).agente, 'dev');
  assert.equal((await req('dev/abrir', 'POST', { projeto: 'jogo-cobrinha', alvo: 'pagina' })).status, 200);
  assert.equal(abertos.at(-1), join(pasta, 'index.html'));
  assert.equal((await req('dev/abrir', 'POST', { projeto: '..', alvo: 'pasta' })).status, 400);
  assert.equal((await req('dev', 'GET')).status, 200);
}));

test('Projeto existente com alteração pendente: para antes de chamar IA e mostra os arquivos', () => preparar(async ({ area, tarefa, chamadas }) => {
  const pasta = await projetoComGit(area, 'site-antigo');
  await writeFile(join(pasta, 'README.md'), '# Mudado por outra pessoa\n');
  const { final } = await tarefa({ pedido: 'ajuste o título', projeto: 'site-antigo' });
  assert.match(final.texto, /alterações que não são desta tarefa[\s\S]*README\.md/);
  assert.equal(chamadas.length, 0);
}));

test('Teste do projeto falhando: nada vai para o Git', () => preparar(async ({ area, tarefa }) => {
  const pasta = await projetoComGit(area, 'com-teste', { 'package.json': JSON.stringify({ scripts: { test: 'node -e "process.exit(1)"' } }), 'HANDOFF.md': '# H\n' });
  const { final } = await tarefa({ pedido: 'mude a página', projeto: 'com-teste' });
  assert.equal(final.dev.commit, null); assert.match(final.dev.bloqueio, /Teste falhou/);
  assert.equal(final.dev.testes[0].ok, false);
  assert.match((await git(pasta, 'status', '--porcelain')).stdout, /index\.html/);
}));

test('Chave falsa no código bloqueia o commit', () => preparar(async ({ area, tarefa }) => {
  await projetoComGit(area, 'com-chave');
  const { final } = await tarefa({ pedido: 'adicione a integração', projeto: 'com-chave' });
  assert.equal(final.dev.commit, null); assert.match(final.dev.bloqueio, /Commit bloqueado: config\.js/);
}, { trabalho: { codex: async ({ pasta }) => { await writeFile(join(pasta, 'config.js'), 'const chave = "sk-proj-abcdefghijklmnopqrstuvwxyz123456";\n'); return { texto: '**O que ficou pronto**\nFeito.', tokens: null }; } } }));

test('Cancelar preserva o que foi feito, sem commit, e lista os arquivos; dois pedidos ao mesmo tempo: o segundo é recusado', () => preparar(async ({ area, req }) => {
  const pasta = await projetoComGit(area, 'demorado');
  const resposta = await req('dev/tarefa', 'POST', { pedido: 'mude tudo', projeto: 'demorado' });
  const leitor = resposta.body.getReader(); const decodificador = new TextDecoder();
  let texto = '';
  while (!texto.includes('\n')) texto += decodificador.decode((await leitor.read()).value, { stream: true });
  const inicio = JSON.parse(texto.split('\n')[0]);
  // Cancela só depois de a IA ter começado a trabalhar (o arquivo parcial existe).
  for (let tentativa = 0; tentativa < 100 && !await existe(join(pasta, 'parcial.txt')); tentativa++) await new Promise(concluir => setTimeout(concluir, 50));
  assert.equal((await req('dev/tarefa', 'POST', { pedido: 'outro pedido', projeto: 'demorado' })).status, 409);
  assert.equal((await req('cancelar', 'POST', { id: inicio.id })).status, 200);
  for (;;) { const parte = await leitor.read(); if (parte.done) break; texto += decodificador.decode(parte.value, { stream: true }); }
  const final = texto.trim().split('\n').map(JSON.parse).find(evento => evento.tipo === 'dev-final').mensagem;
  assert.equal(final.dev.cancelado, true); assert.equal(final.dev.commit, null);
  assert.match(final.texto, /cancelado[\s\S]*parcial\.txt/);
  assert.equal(await existe(join(pasta, 'parcial.txt')), true);
}, { trabalho: { codex: ({ pasta, sinal }) => new Promise(concluir => { void writeFile(join(pasta, 'parcial.txt'), 'parcial'); sinal.addEventListener('abort', () => concluir({ erro: { codigo: 'cancelado', mensagem: 'Pedido cancelado.' } }), { once: true }); }) } }));

test('Push recusado deixa o commit local e avisa; Desfazer cria commit contrário sem apagar histórico', () => preparar(async ({ raiz, area, tarefa, req }) => {
  const pasta = await projetoComGit(area, 'com-remoto');
  await git(pasta, 'remote', 'add', 'origin', join(raiz, 'remoto-que-nao-existe'));
  const { final } = await tarefa({ pedido: 'crie a página', projeto: 'com-remoto' });
  assert.ok(final.dev.commit); assert.equal(final.dev.envio.enviado, false); assert.equal(final.dev.envio.motivo, 'recusado');
  const antes = (await git(pasta, 'rev-list', '--count', 'HEAD')).stdout.trim();
  const resposta = await req('dev/desfazer', 'POST', { projeto: 'com-remoto', commit: final.dev.commit });
  assert.equal(resposta.status, 200);
  assert.equal((await git(pasta, 'rev-list', '--count', 'HEAD')).stdout.trim(), String(Number(antes) + 1));
  assert.equal(await existe(join(pasta, 'index.html')), false);
  assert.match((await git(pasta, 'log', '-1', '--format=%s')).stdout, /^Revert/);
}));

test('Proteção reprovada: o executor não é liberado e outra IA executa sem terminal', () => preparar(async ({ area, tarefa, chamadas }) => {
  await projetoComGit(area, 'protegido');
  const { final } = await tarefa({ pedido: 'crie a página', projeto: 'protegido' });
  assert.deepEqual(chamadas.map(chamada => `${chamada.id}:${chamada.papel}`), ['claude:executar']);
  assert.ok(final.dev.avisos.some(aviso => /não foi liberado/.test(aviso)));
}, { protecao: async () => ({ aprovado: false, motivo: 'escreveu fora da pasta no teste' }) }));

test('Limite do executor acaba no meio: a outra IA assume a etapa, com aviso, e o trabalho termina', () => preparar(async ({ area, tarefa, chamadas }) => {
  await projetoComGit(area, 'sem-limite');
  const { final } = await tarefa({ pedido: 'crie a página', projeto: 'sem-limite' });
  assert.deepEqual(chamadas.map(chamada => `${chamada.id}:${chamada.papel}`), ['codex:executar', 'claude:executar']);
  assert.ok(final.dev.commit);
  assert.ok(final.dev.avisos.some(aviso => /ficou sem limite durante o trabalho; Claude assumiu/.test(aviso)));
}, { trabalho: { codex: async () => ({ erro: { codigo: 'limite_plano', mensagem: 'O limite do plano foi atingido.' } }) } }));

test('Ritmo pelo tamanho: projeto novo com login usa o Completo; a escolha manual vale nos dois sentidos', () => preparar(async ({ area, tarefa, chamadas, req }) => {
  const papeis = () => chamadas.splice(0).map(chamada => `${chamada.id}:${chamada.papel}`);
  assert.equal((await req('dev/previsao', 'POST', { pedido: 'Crie um sistema com login para clientes' })).corpo?.chamadas ?? null, null, 'previsão devolve JSON');
  const completo = await tarefa({ pedido: 'Crie um sistema com login para clientes' });
  assert.equal(completo.final.dev.ritmo, 'completo'); assert.equal(completo.final.dev.tamanho, 'completo');
  assert.deepEqual(papeis(), ['claude:planejar', 'codex:executar', 'claude:conferir']);
  const manual = await tarefa({ pedido: 'Me ajude a construir um jogo de cobrinha', ritmo: 'completo' });
  assert.equal(manual.final.dev.ritmo, 'completo'); assert.equal(papeis().length, 3);
  await projetoComGit(area, 'existente');
  const rapido = await tarefa({ pedido: 'mude o título', projeto: 'existente' });
  assert.equal(rapido.eventos.find(evento => evento.tipo === 'inicio').chamadas, 1);
  assert.deepEqual(papeis(), ['codex:executar']);
}));

test('Correção única: só um erro encontrado nos testes do sistema gera uma correção; se continuar, não envia', async () => {
  let vistas = 0;
  await preparar(async ({ tarefa, chamadas }) => {
    const { final } = await tarefa({ pedido: 'Me ajude a construir um jogo de cobrinha' });
    assert.deepEqual(chamadas.map(chamada => chamada.papel), ['executar', 'executar']);
    assert.match(chamadas[1].prompt, /Erro de JavaScript na página: ReferenceError/);
    assert.ok(final.dev.commit, 'Corrigido na segunda tentativa: commit feito.');
  }, { verPagina: async () => ({ errosJavaScript: vistas++ === 0 ? ['ReferenceError: x is not defined'] : [] }) });
  await preparar(async ({ tarefa, chamadas }) => {
    const { final } = await tarefa({ pedido: 'Me ajude a construir um jogo de cobrinha' });
    assert.equal(chamadas.length, 2, 'No máximo uma correção.');
    assert.equal(final.dev.commit, null); assert.match(final.dev.bloqueio, /Teste falhou/);
  }, { verPagina: async () => ({ errosJavaScript: ['TypeError: sempre quebrado'] }) });
});

test('Projeto existente recebe a árvore resumida, sem node_modules, dist, imagens e .env', () => preparar(async ({ area, tarefa, chamadas }) => {
  const pasta = await projetoComGit(area, 'com-arvore', { 'README.md': '# R\n', 'HANDOFF.md': '# H\n', 'src.js': 'x', 'logo.png': 'x', '.gitignore': 'node_modules\ndist\n.env\n' });
  for (const sub of ['node_modules/pacote', 'dist', 'componentes']) await mkdir(join(pasta, sub), { recursive: true });
  await writeFile(join(pasta, 'node_modules', 'pacote', 'index.js'), 'x'); await writeFile(join(pasta, 'dist', 'app.js'), 'x'); await writeFile(join(pasta, 'componentes', 'botao.js'), 'x'); await writeFile(join(pasta, '.env'), 'CHAVE=1');
  await git(pasta, 'add', '--', 'componentes/botao.js'); await git(pasta, 'commit', '-q', '-m', 'componentes');
  await tarefa({ pedido: 'ajuste o botão', projeto: 'com-arvore' });
  const prompt = chamadas[0].prompt;
  assert.match(prompt, /Arquivos do projeto[\s\S]*componentes\/[\s\S]*botao\.js[\s\S]*src\.js/);
  const arvore = prompt.split('Arquivos do projeto')[1].split('Regras desta tarefa')[0];
  assert.doesNotMatch(arvore, /node_modules|dist\/|logo\.png|\.env\b/);
}));

test('Conferência à outra IA só quando pedida: 1 chamada de leitura, mensagem nova, nada alterado', () => preparar(async ({ area, tarefa, chamadas, req, pastaDados }) => {
  const { eventos, final } = await tarefa({ pedido: 'Me ajude a construir um jogo de cobrinha' });
  assert.equal(chamadas.length, 1, 'Sem conferência automática.');
  const pasta = join(area, 'jogo-cobrinha');
  const antes = (await git(pasta, 'log', '--oneline')).stdout;
  const conferido = await req('dev/conferir', 'POST', { conversaId: eventos[0].conversaId, mensagemId: final.id });
  assert.equal(conferido.status, 200);
  assert.deepEqual(chamadas.slice(1).map(chamada => `${chamada.id}:${chamada.papel}`), ['claude:conferir'], 'A outra IA confere.');
  assert.equal((await git(pasta, 'log', '--oneline')).stdout, antes);
  const conversa = JSON.parse(await readFile(join(pastaDados, 'conversas', (await readdir(join(pastaDados, 'conversas')))[0]), 'utf8'));
  assert.match(conversa.mensagens.at(-1).texto, /^\*\*Conferência\*\*/); assert.equal(conversa.mensagens.at(-1).dev.conferencia, true);
}));

test('Tom de voz só no relato do Dev: entra no pedido de execução, nunca no plano nem na conferência', () => preparar(async ({ area, pastaDados, tarefa, chamadas }) => {
  await writeFile(join(pastaDados, 'tom.md'), 'Fale como amigo, frases curtas.');
  await projetoComGit(area, 'com-tom');
  await tarefa({ pedido: 'melhore a página', projeto: 'com-tom', ritmo: 'completo' });
  const executar = chamadas.filter(item => item.papel === 'executar');
  assert.ok(executar.length >= 1);
  for (const item of executar) assert.match(item.prompt, /Escreva só o relato final neste tom de voz[\s\S]*Fale como amigo, frases curtas\./);
  const outros = chamadas.filter(item => item.papel !== 'executar');
  assert.ok(outros.some(item => item.papel === 'planejar'));
  for (const item of outros) assert.doesNotMatch(item.prompt, /Fale como amigo/);
}));

test('Nível no Dev: Automático deixa ajuste claro no econômico e código no caprichado; manual vence', () => preparar(async ({ area, tarefa, chamadas }) => {
  await projetoComGit(area, 'com-nivel');
  await tarefa({ pedido: 'Mude a cor do botão para azul', projeto: 'com-nivel', esforco: 'automatico' });
  assert.equal(chamadas.at(-1).esforco, 'economico');
  await tarefa({ pedido: 'Escreva uma função em JavaScript que valide o formulário', projeto: 'com-nivel', esforco: 'automatico' });
  assert.equal(chamadas.at(-1).esforco, 'caprichado');
  await tarefa({ pedido: 'Mude a cor do título para verde', projeto: 'com-nivel', esforco: 'caprichado' });
  assert.equal(chamadas.at(-1).esforco, 'caprichado');
}));
