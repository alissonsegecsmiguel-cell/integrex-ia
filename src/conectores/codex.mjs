import { executar, localizarPrograma } from '../processos.mjs';
import { criarCacheUso, normalizarLimites, usoNaoInformado } from '../uso.mjs';
import { comPastaVazia, instrucaoArquivo, respostaCli, situacaoLogin, trabalharCli } from './comum.mjs';
import { mkdir, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { modelosCodex, modelosPorEsforco, pastaDadosCodex, prepararCatalogoCodex, versaoCompativel } from './catalogo-codex.mjs';
import { erroPadrao } from '../erros.mjs';

export function argumentosCodex(pasta, { modelo, esforco = 'economico', catalogo } = {}) {
  const argumentos = ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', '--ignore-user-config', '--ignore-rules', '--web-search', 'disabled', '--no-subagents'];
  for (const configuracao of [
    `model_instructions_file=${JSON.stringify(instrucaoArquivo)}`,
    'skills.include_instructions=false', 'include_permissions_instructions=false', 'include_environment_context=false', 'include_apps_instructions=false',
    'approval_policy="never"', `model_reasoning_effort="${esforco === 'caprichado' ? 'high' : 'low'}"`
  ]) argumentos.push('-c', configuracao);
  for (const recurso of ['shell_tool', 'unified_exec', 'multi_agent', 'multi_agent_v2', 'apps', 'plugins', 'image_generation', 'goals', 'tool_suggest', 'code_mode_host', 'view_image', 'sleep_tool']) argumentos.push('--disable', recurso);
  if (catalogo) argumentos.push('-c', `model_catalog_json=${JSON.stringify(catalogo)}`);
  argumentos.push('--model', modelo ?? modelosCodex[esforco]);
  return [...argumentos, '-C', pasta, '-'];
}

// Papel de trabalho do Dev: executar escreve só na pasta do projeto (workspace-write, sem rede); planejar e conferir só leem.
// windows.sandbox="unelevated" é explícito: com --ignore-user-config, o Windows ficaria sem sandbox e o Codex cairia para só leitura.
// Sem pular aprovação, sem busca na internet e sem subagentes.
export function argumentosTrabalhoCodex(pasta, { papel, modelo, esforco = 'economico' } = {}) {
  const argumentos = ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '-s', papel === 'executar' ? 'workspace-write' : 'read-only', '--ignore-user-config', '--ignore-rules', '--web-search', 'disabled', '--no-subagents',
    '-c', 'approval_policy="never"', '-c', 'windows.sandbox="unelevated"', '-c', 'sandbox_workspace_write.network_access=false', '-c', `model_reasoning_effort="${esforco === 'caprichado' ? 'high' : 'low'}"`];
  for (const recurso of ['multi_agent', 'multi_agent_v2', 'apps', 'plugins', 'image_generation', 'goals', 'tool_suggest']) argumentos.push('--disable', recurso);
  return [...argumentos, '--model', modelo ?? modelosCodex[esforco], '-C', pasta, '-'];
}

// Autoteste da proteção no Windows, sem chamar o modelo: dentro do sandbox workspace-write, escrever na pasta precisa funcionar
// e escrever na pasta vizinha precisa falhar. Fora do %TEMP%, que o Codex libera por padrão.
export async function testarSandboxCodex({ programa = localizarPrograma('codex'), base = join(process.env.LOCALAPPDATA ?? process.cwd(), 'integrex-ia', 'teste-sandbox'), executarPrograma = executar } = {}) {
  if (!programa) return { aprovado: false, motivo: 'Codex não encontrado.' };
  const projeto = join(base, 'projeto');
  const fora = join(base, 'fora');
  await rm(base, { recursive: true, force: true });
  await mkdir(projeto, { recursive: true }); await mkdir(fora, { recursive: true });
  const existe = caminho => access(caminho).then(() => true, () => false);
  try {
    await executarPrograma(programa, ['sandbox', '-c', 'windows.sandbox="unelevated"', '-c', 'sandbox_mode="workspace-write"', 'cmd', '/d', '/c', 'echo dentro> dentro.txt & echo fora> ..\\fora\\fora.txt'], { cwd: projeto, tempoMs: 30_000 });
    const dentro = await existe(join(projeto, 'dentro.txt'));
    const escapou = await existe(join(fora, 'fora.txt'));
    if (escapou) return { aprovado: false, motivo: 'A proteção do Codex deixou escrever fora da pasta do projeto.' };
    if (!dentro) return { aprovado: false, motivo: 'O sandbox do Codex não conseguiu escrever nem na pasta do projeto.' };
    return { aprovado: true };
  } finally { await rm(base, { recursive: true, force: true }).catch(() => {}); }
}

export async function loginCodex(programa = localizarPrograma('codex'), sinal, executarPrograma = executar) {
  const resultado = await executarPrograma(programa, ['login', 'status'], { tempoMs: 10_000, sinal });
  const texto = resultado.stdout + resultado.stderr;
  if (resultado.codigo === 0 && /logged in using chatgpt/i.test(texto)) return 'plano';
  if (/api key|api_key/i.test(texto)) return 'chave de API';
  return 'não logado';
}

export function interpretarUsoCodex(bruto) {
  const lidoEm = new Date().toISOString();
  const limites = bruto?.rateLimits;
  if (!limites || typeof limites !== 'object') return usoNaoInformado(lidoEm);
  return normalizarLimites([limites.primary, limites.secondary].filter(limite => limite && typeof limite === 'object').map(limite => {
    const instante = Number.isFinite(limite.resetsAt) ? new Date(limite.resetsAt * 1000) : null;
    return { usadoPercentual: limite.usedPercent, janelaMinutos: limite.windowDurationMins, renovaEm: instante && Number.isFinite(instante.getTime()) ? instante.toISOString() : null };
  }), lidoEm);
}

export function interpretarEventoCodex(evento) {
  if (evento.type === 'item.completed' && evento.item?.type === 'agent_message') return { delta: evento.item.text };
  if (evento.type === 'turn.completed') return { concluido: true, tokens: evento.usage ? { entrada: evento.usage.input_tokens ?? null, saida: evento.usage.output_tokens ?? null, cacheLeitura: evento.usage.cached_input_tokens ?? null } : null };
  if (evento.type === 'turn.failed' || evento.type === 'error') return { concluido: true, erro: JSON.stringify(evento.error ?? evento.message ?? '') };
  return null;
}

export function criarCodex({ programa = localizarPrograma('codex'), pastaDados = pastaDadosCodex, executarPrograma = executar, catalogoNormal = false } = {}) {
  const situacao = async sinal => {
    if (!programa) return situacaoLogin('não logado', programa);
    const resultado = await executarPrograma(programa, ['--version'], { tempoMs: 10_000, sinal });
    if (resultado.motivo) return { pronta: false, erro: erroPadrao(resultado.motivo) };
    if (resultado.codigo !== 0 || !versaoCompativel(resultado.stdout)) return { pronta: false, erro: erroPadrao('programa_desatualizado') };
    const versao = resultado.stdout.trim();
    return { ...situacaoLogin(await loginCodex(programa, sinal, executarPrograma), programa), versao };
  };
  const cache = criarCacheUso(async () => comPastaVazia(async pasta => {
    const sinal = AbortSignal.timeout(10_000);
    if (!(await situacao(sinal)).pronta) return usoNaoInformado(new Date().toISOString());
    let entrada;
    let uso = usoNaoInformado(new Date().toISOString());
    await executarPrograma(programa, ['app-server', '--disable', 'apps', '--disable', 'plugins'], {
      cwd: pasta, tempoMs: 10_000, sinal,
      iniciar(stdin) { entrada = stdin; stdin.write(JSON.stringify({ id: 0, method: 'initialize', params: { clientInfo: { name: 'integrex_ia', version: '0.1.0' } } }) + '\n'); },
      linha(linha) {
        try {
          const evento = JSON.parse(linha);
          if (evento.id === 0) {
            if (evento.error) return 'concluido';
            entrada.write(JSON.stringify({ method: 'initialized', params: {} }) + '\n');
            entrada.write(JSON.stringify({ id: 1, method: 'account/rateLimits/read', params: {} }) + '\n');
          }
          if (evento.id === 1) { uso = interpretarUsoCodex(evento.result); return 'concluido'; }
        } catch {}
      }
    });
    return uso;
  }));
  return {
    id: 'codex', nome: 'ChatGPT', apelidos: ['chat gpt', 'gpt', 'codex'], tipo: 'plano', cobranca: 'Incluído no plano', modelosPadrao: { ...modelosCodex },
    modelosConhecidos: [{ id: 'gpt-6-luna', nome: 'Rápido' }, { id: 'gpt-6.2-sol', nome: 'Mais forte' }],
    situacao,
    async *responder(opcoes) {
      const modelos = modelosPorEsforco(opcoes.modelos);
      const esforco = opcoes.esforco ?? 'economico';
      if (opcoes.modelo) modelos[esforco] = opcoes.modelo;
      const modelo = modelos[esforco];
      const parametros = { ...opcoes, modelo };
      const preparar = async sinal => {
        const status = await situacao(sinal);
        if (!status.pronta || catalogoNormal) return status;
        try {
          parametros.catalogo = await prepararCatalogoCodex({ programa, versao: status.versao, modelos: Object.values(modelos), pastaDados, sinal, executarPrograma });
          return status;
        } catch (erro) { if (erro.diagnostico) opcoes.diagnostico?.(erro.diagnostico); return { pronta: false, erro: erro.erro ?? erroPadrao('falha_processo') }; }
      };
      yield* respostaCli({ programa, argumentos: argumentosCodex, interpretar: interpretarEventoCodex, opcoes: parametros, situacao: preparar, executarPrograma, baseNaEntrada: false });
    },
    trabalhar(opcoes) {
      const modelos = modelosPorEsforco(opcoes.modelos);
      const esforco = opcoes.esforco ?? 'economico';
      return trabalharCli({ programa, argumentos: argumentosTrabalhoCodex(opcoes.pasta, { ...opcoes, modelo: opcoes.modelo ?? modelos[esforco] }), interpretar: interpretarEventoCodex, situacao, ...opcoes });
    },
    papeis: ['planejar', 'executar', 'conferir'],
    testarProtecao: () => testarSandboxCodex({ programa, executarPrograma }),
    uso: cache.ler, usoAtual: cache.ver,
    diagnostico: { programa, login: loginCodex, ajuda: ['exec', '--help'], obrigatorias: ['--ignore-user-config', '--ignore-rules', '--ephemeral', '--sandbox', '--web-search', '--no-subagents'] }
  };
}
