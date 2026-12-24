import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executar, localizarPrograma, encerrarProcessos } from '../src/processos.mjs';
import { classificarErro } from '../src/erros.mjs';

export const raiz = fileURLToPath(new URL('../', import.meta.url));
export const instrucaoArquivo = resolve(raiz, 'src/instrucao-base.md');
export const instrucaoBase = (await readFile(instrucaoArquivo, 'utf8')).trim();

export function argumentosClaude({ modelo = 'sonnet', esforco = 'economico' } = {}) {
  return ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--no-session-persistence', '--safe-mode', '--strict-mcp-config', '--tools', '', '--system-prompt', '', '--effort', esforco === 'caprichado' ? 'high' : 'low', '--model', modelo];
}

export function argumentosCodex(pasta, { modelo, esforco = 'economico' } = {}) {
  const argumentos = ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', '--ignore-user-config', '--ignore-rules'];
  const configuracoes = [
    `model_instructions_file=${JSON.stringify(instrucaoArquivo)}`,
    'skills.include_instructions=false', 'include_permissions_instructions=false',
    'include_environment_context=false', 'include_apps_instructions=false', 'web_search="disabled"',
    `model_reasoning_effort="${esforco === 'caprichado' ? 'high' : 'low'}"`, 'service_tier="fast"'
  ];
  for (const configuracao of configuracoes) argumentos.push('-c', configuracao);
  for (const recurso of ['shell_tool', 'unified_exec', 'multi_agent', 'apps', 'plugins', 'image_generation', 'goals', 'tool_suggest']) argumentos.push('--disable', recurso);
  if (modelo) argumentos.push('--model', modelo);
  return [...argumentos, '-C', pasta, '-'];
}

export async function loginClaude(programa = localizarPrograma('claude')) {
  const resultado = await executar(programa, ['auth', 'status'], { tempoMs: 10_000 });
  try {
    const status = JSON.parse(resultado.stdout);
    if (status.loggedIn && ['claude.ai', 'oauth'].includes(status.authMethod) && !status.apiKeySource) return 'plano';
    if (status.apiKeySource || /api.?key/i.test(status.authMethod ?? '')) return 'chave de API';
  } catch {}
  return 'não logado';
}

export async function loginCodex(programa = localizarPrograma('codex')) {
  const resultado = await executar(programa, ['login', 'status', '-c', 'service_tier="fast"'], { tempoMs: 10_000 });
  const texto = resultado.stdout + resultado.stderr;
  if (resultado.codigo === 0 && /logged in using chatgpt/i.test(texto)) return 'plano';
  if (/api key|api_key/i.test(texto)) return 'chave de API';
  return 'não logado';
}

export async function conferir() {
  console.log('INTEGREX.IA — conferência dos programas');
  console.log(`Node.js: ${process.version} | ${process.execPath}`);
  for (const nome of ['git', 'claude', 'codex']) {
    const programa = localizarPrograma(nome);
    const versao = await executar(programa, ['--version'], { tempoMs: 10_000 });
    console.log(`${nome}: ${programa ? versao.stdout.trim() || 'versão não informada' : 'programa não encontrado'} | ${programa ? [programa.comando, ...programa.prefixo].join(' ') : 'instale o programa e tente novamente'}`);
  }
  const pasta = await mkdtemp(join(tmpdir(), 'integrex-ia-conferencia-'));
  try {
    for (const conector of [
      { nome: 'Claude', programa: localizarPrograma('claude'), login: loginClaude, ajuda: ['--help'], obrigatorias: ['--safe-mode', '--tools', '--effort', '--system-prompt'], argumentos: argumentosClaude() },
      { nome: 'ChatGPT', programa: localizarPrograma('codex'), login: loginCodex, ajuda: ['exec', '--help'], obrigatorias: ['--ignore-user-config', '--ignore-rules', '--ephemeral', '--sandbox'], argumentos: argumentosCodex(pasta) }
    ]) {
      const login = await conector.login(conector.programa);
      console.log(`${conector.nome}: ${login}`);
      const ajuda = await executar(conector.programa, conector.ajuda, { tempoMs: 10_000 });
      const compativel = conector.obrigatorias.every(opcao => ajuda.stdout.includes(opcao));
      console.log(`Opções de segurança: ${compativel ? 'presentes' : 'não confirmadas; programa bloqueado'}`);
      if (login !== 'plano' || !compativel) { console.log('Resposta real: não testado. Confira a instalação e entre com o seu plano no programa oficial.'); continue; }
      let resposta = '';
      let tokens = null;
      let falha = '';
      const resultado = await executar(conector.programa, conector.argumentos, {
        cwd: pasta, tempoMs: 90_000, entrada: `${instrucaoBase}\n\nResponda apenas: oi`,
        linha(linha) {
          try {
            const evento = JSON.parse(linha);
            if (evento.type === 'result') { resposta = evento.result ?? ''; tokens = evento.usage ?? null; if (evento.is_error) falha = JSON.stringify(evento.errors ?? resposta); return 'concluido'; }
            if (evento.type === 'error' || evento.type === 'turn.failed') falha = JSON.stringify(evento.error ?? evento.message ?? '');
            if (evento.type === 'item.completed' && evento.item?.type === 'agent_message') resposta = evento.item.text;
            if (evento.type === 'turn.completed') { tokens = evento.usage ?? null; return 'concluido'; }
          } catch {}
        }
      });
      const valido = /^oi[.!]?$/i.test(resposta.trim());
      console.log(`Resposta real: ${valido ? 'oi — passou' : `falhou. ${classificarErro(falha + resultado.stderr, resultado.motivo).mensagem}`}`);
      if (!valido) process.exitCode = 1;
      console.log(`Tokens informados: ${tokens ? JSON.stringify(tokens) : 'não informado'}`);
    }
  } finally { await encerrarProcessos(); await rm(pasta, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const sinal of ['SIGINT', 'SIGTERM']) process.once(sinal, async () => { await encerrarProcessos(); process.exit(1); });
  await conferir();
}
