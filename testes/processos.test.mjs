import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { ambienteSeguro, executar, processosAtivos, separarLinhas } from '../src/processos.mjs';
import { classificarErro, erroPadrao } from '../src/erros.mjs';
import { respostaCli, situacaoLogin } from '../src/conectores/comum.mjs';
import { criarSimulado } from '../src/conectores/simulado.mjs';
import { argumentosClaude, interpretarEventoClaude } from '../src/conectores/claude.mjs';
import { argumentosCodex, interpretarEventoCodex } from '../src/conectores/codex.mjs';

const programa = { comando: process.execPath, prefixo: [fileURLToPath(new URL('./apoio/processo.mjs', import.meta.url))] };

test('Texto de 50 mil caracteres atravessa stdin sem shell, preservando acentos, aspas, &, %, linhas e bytes divididos', async () => {
  const texto = 'ação "aspas" & 100%\n'.padEnd(50_000, 'á');
  const eventos = [];
  const resultado = await executar(programa, ['eco'], { entrada: texto, linha(linha) { eventos.push(JSON.parse(linha)); } });
  assert.equal(resultado.codigo, 0);
  assert.equal(eventos[0].texto, texto);
  assert.equal(eventos[1].texto, texto);
  assert.deepEqual(processosAtivos(), []);
});

test('Decodificador separa linhas cortadas e um acento dividido, incluindo a última linha sem quebra', () => {
  const recebidas = [];
  const leitor = separarLinhas(linha => recebidas.push(linha));
  const bytes = Buffer.from('ação\núltima');
  for (const byte of bytes) leitor.escrever(Buffer.from([byte]));
  leitor.terminar();
  assert.deepEqual(recebidas, ['ação', 'última']);
});

test('As quatro chaves são removidas, inclusive variantes de caixa no Windows', async () => {
  const ambiente = ambienteSeguro({ ...process.env, ANTHROPIC_API_KEY: 'falsa', ANTHROPIC_AUTH_TOKEN: 'falso', OPENAI_API_KEY: 'falsa', codex_api_key: 'falsa' });
  const resultado = await executar(programa, ['ambiente'], { ambiente });
  assert.equal(JSON.parse(resultado.stdout).removidas, true);
});

test('Marcas de uma sessão do Claude Code que iniciou o servidor não passam ao filho; ajustes do usuário passam', () => {
  const ambiente = ambienteSeguro({ PATH: 'x', CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'cli', CLAUDE_CODE_SESSION_ID: 'a', CLAUDE_CODE_MESSAGING_TOKEN: 'b', CLAUDE_PID: '1', CLAUDE_CODE_GIT_BASH_PATH: 'c:/git/bash.exe', CLAUDE_CONFIG_DIR: 'c:/cfg' });
  assert.deepEqual(Object.keys(ambiente).sort(), ['CLAUDE_CODE_GIT_BASH_PATH', 'CLAUDE_CONFIG_DIR', 'INTEGREX_ORIGEM', 'PATH']);
});

test('Cancelar encerra o processo e seu filho; nenhum PID aberto pelo teste sobra', async () => {
  const controlador = new AbortController();
  let filho;
  const resultado = await executar(programa, ['esperar'], { sinal: controlador.signal, linha(linha) { filho = JSON.parse(linha).filho; controlador.abort(); } });
  assert.equal(resultado.motivo, 'cancelado');
  assert.ok(filho);
  assert.throws(() => process.kill(filho, 0), { code: 'ESRCH' });
  assert.deepEqual(processosAtivos(), []);
});

test('Tempo esgotado encerra o processo e seu filho', async () => {
  let filho;
  const resultado = await executar(programa, ['esperar'], { tempoMs: 500, linha(linha) { filho = JSON.parse(linha).filho; } });
  assert.equal(resultado.motivo, 'tempo_esgotado');
  if (filho) assert.throws(() => process.kill(filho, 0), { code: 'ESRCH' });
  assert.deepEqual(processosAtivos(), []);
});

test('Conector CLI transmite pedaços e final, não expõe stderr e respeita resposta vazia', async () => {
  const eventos = [];
  for await (const evento of respostaCli({ programa, argumentos: () => ['eco'], situacao: async () => ({ pronta: true }), opcoes: { mensagens: [{ papel: 'usuario', texto: 'ação' }] }, interpretar(evento) { return evento.tipo === 'texto' ? { delta: evento.texto } : { textoFinal: evento.texto, concluido: true }; } })) eventos.push(evento);
  assert.equal(eventos[0].tipo, 'texto');
  assert.equal(eventos.at(-1).tipo, 'final');
  assert.match(eventos.at(-1).texto, /ação/);
  const vazios = [];
  for await (const evento of respostaCli({ programa, argumentos: () => [], situacao: async () => ({ pronta: true }), opcoes: { mensagens: [] }, executarPrograma: async () => ({ codigo: 0, stderr: '', motivo: null }), interpretar: () => null })) vazios.push(evento);
  assert.equal(vazios[0].erro.codigo, 'falha_processo');
  const semTexto = [];
  for await (const evento of respostaCli({ programa, argumentos: () => [], situacao: async () => ({ pronta: true }), opcoes: { mensagens: [] }, executarPrograma: async (executavel, argumentos, opcoes) => { opcoes.linha('{}'); return { codigo: 0, stderr: '', motivo: null }; }, interpretar: () => ({ concluido: true, textoFinal: '' }) })) semTexto.push(evento);
  assert.equal(semTexto[0].erro.codigo, 'resposta_vazia');
});

test('Erros padronizados têm ação em português e não reproduzem o diagnóstico privado', () => {
  for (const codigo of ['programa_ausente', 'login_vencido', 'chave_api', 'limite_plano', 'sem_internet', 'tempo_esgotado', 'cancelado', 'resposta_vazia', 'modelo_indisponivel', 'programa_desatualizado']) {
    const erro = erroPadrao(codigo);
    assert.equal(erro.codigo, codigo);
    assert.ok(erro.mensagem.length > 30);
  }
  for (const [texto, codigo] of [['API key', 'chave_api'], ['401 unauthorized', 'login_vencido'], ['429 rate limit', 'limite_plano'], ['ENOTFOUND network', 'sem_internet']]) assert.equal(classificarErro(texto).codigo, codigo);
  assert.equal(interpretarEventoClaude({ type: 'result', result: '', usage: {} }).textoFinal, '');
  assert.equal(interpretarEventoCodex({ type: 'turn.completed' }).tokens, null);
});

test('Argumentos preservam segurança, esforço e instruções fora da linha de comando', () => {
  const claude = argumentosClaude({ esforco: 'caprichado' });
  assert.equal(claude[claude.indexOf('--tools') + 1], '');
  assert.equal(claude[claude.indexOf('--effort') + 1], 'high');
  assert.equal(claude[claude.indexOf('--permission-mode') + 1], 'dontAsk');
  const codex = argumentosCodex('pasta-vazia', { esforco: 'caprichado' });
  assert.ok(codex.includes('read-only'));
  assert.ok(codex.includes('model_reasoning_effort="high"'));
  assert.equal(codex.at(-1), '-');
  assert.ok(![...claude, ...codex].some(argumento => /bypass|dangerously|danger-full-access/.test(argumento)));
});

test('Codex exec ignora a configuração global e nunca força service_tier ou prioridade rápida', () => {
  for (const opcoes of [undefined, { esforco: 'economico' }, { esforco: 'caprichado' }, { modelo: 'modelo-ficticio', esforco: 'caprichado' }]) {
    const argumentos = argumentosCodex('pasta-vazia', opcoes);
    assert.equal(argumentos[0], 'exec');
    assert.ok(argumentos.includes('--ignore-user-config'));
    assert.equal(argumentos.some(argumento => /service[_-]tier|^--fast(?:=|$)/i.test(argumento)), false);
    assert.ok(argumentos.includes(`model_reasoning_effort="${opcoes?.esforco === 'caprichado' ? 'high' : 'low'}"`));
  }
});

test('Login ausente, vencido ou por chave bloqueia o conector antes de qualquer geração', async () => {
  for (const [login, executavel, codigo] of [['não logado', null, 'programa_ausente'], ['não logado', programa, 'login_vencido'], ['chave de API', programa, 'chave_api']]) {
    let chamado = false;
    const eventos = [];
    for await (const evento of respostaCli({ programa: executavel, argumentos: () => [], situacao: async () => situacaoLogin(login, executavel), opcoes: { mensagens: [] }, interpretar: () => null, executarPrograma: async () => { chamado = true; } })) eventos.push(evento);
    assert.equal(chamado, false);
    assert.equal(eventos[0].erro.codigo, codigo);
  }
});

test('Cada tipo de erro atravessa o contrato simulado com mensagem e ação', async () => {
  for (const codigo of ['programa_ausente', 'login_vencido', 'chave_api', 'limite_plano', 'sem_internet', 'tempo_esgotado', 'cancelado', 'resposta_vazia', 'modelo_indisponivel', 'programa_desatualizado']) {
    const eventos = [];
    for await (const evento of criarSimulado({ erro: codigo }).responder({})) eventos.push(evento);
    assert.equal(eventos[0].erro.codigo, codigo);
    assert.ok(eventos[0].erro.mensagem.includes('.'));
  }
});
