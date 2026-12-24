import { executar, localizarPrograma } from '../processos.mjs';
import { criarCacheUso, normalizarLimites, usoNaoInformado } from '../uso.mjs';
import { comPastaVazia, instrucaoArquivo, respostaCli, situacaoLogin } from './comum.mjs';

export function argumentosCodex(pasta, { modelo, esforco = 'economico' } = {}) {
  const argumentos = ['exec', '--json', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', '--ignore-user-config', '--ignore-rules'];
  for (const configuracao of [
    `model_instructions_file=${JSON.stringify(instrucaoArquivo)}`,
    'skills.include_instructions=false', 'include_permissions_instructions=false', 'include_environment_context=false', 'include_apps_instructions=false',
    'web_search="disabled"', `model_reasoning_effort="${esforco === 'caprichado' ? 'high' : 'low'}"`
  ]) argumentos.push('-c', configuracao);
  for (const recurso of ['shell_tool', 'unified_exec', 'multi_agent', 'apps', 'plugins', 'image_generation', 'goals', 'tool_suggest']) argumentos.push('--disable', recurso);
  if (modelo) argumentos.push('--model', modelo);
  return [...argumentos, '-C', pasta, '-'];
}

export async function loginCodex(programa = localizarPrograma('codex'), sinal) {
  const resultado = await executar(programa, ['login', 'status', '-c', 'service_tier="fast"'], { tempoMs: 10_000, sinal });
  const texto = resultado.stdout + resultado.stderr;
  if (resultado.codigo === 0 && /logged in using chatgpt/i.test(texto)) return 'plano';
  if (/api key|api_key/i.test(texto)) return 'chave de API';
  return 'não logado';
}

export function interpretarUsoCodex(bruto) {
  const limites = bruto?.rateLimits;
  if (!limites || typeof limites !== 'object') return usoNaoInformado(new Date().toISOString());
  const selecionados = [['Algumas horas', limites.primary], ['Semana', limites.secondary]].filter(([, limite]) => limite != null);
  return normalizarLimites(selecionados.map(([nome, limite]) => {
    const instante = Number.isFinite(limite.resetsAt) ? new Date(limite.resetsAt * 1000) : null;
    return { nome, usadoPercentual: limite.usedPercent, janelaMinutos: limite.windowDurationMins, renovaEm: instante && Number.isFinite(instante.getTime()) ? instante.toISOString() : null };
  }));
}

export function interpretarEventoCodex(evento) {
  if (evento.type === 'item.completed' && evento.item?.type === 'agent_message') return { delta: evento.item.text };
  if (evento.type === 'turn.completed') return { concluido: true, tokens: evento.usage ? { entrada: evento.usage.input_tokens ?? null, saida: evento.usage.output_tokens ?? null, cacheLeitura: evento.usage.cached_input_tokens ?? null } : null };
  if (evento.type === 'turn.failed' || evento.type === 'error') return { concluido: true, erro: JSON.stringify(evento.error ?? evento.message ?? '') };
  return null;
}

export function criarCodex() {
  const programa = localizarPrograma('codex');
  const situacao = async sinal => situacaoLogin(await loginCodex(programa, sinal), programa);
  const cache = criarCacheUso(async () => comPastaVazia(async pasta => {
    const sinal = AbortSignal.timeout(10_000);
    if (!(await situacao(sinal)).pronta) return usoNaoInformado(new Date().toISOString());
    let entrada;
    let uso = usoNaoInformado(new Date().toISOString());
    await executar(programa, ['app-server', '-c', 'service_tier="fast"', '--disable', 'apps', '--disable', 'plugins'], {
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
    id: 'codex', nome: 'ChatGPT', tipo: 'plano', cobranca: 'Incluído no plano', modeloPadrao: null,
    situacao,
    responder(opcoes) { return respostaCli({ programa, argumentos: argumentosCodex, interpretar: interpretarEventoCodex, opcoes, situacao }); },
    uso: cache.ler, usoAtual: cache.ver,
    diagnostico: { programa, login: loginCodex, ajuda: ['exec', '--help'], obrigatorias: ['--ignore-user-config', '--ignore-rules', '--ephemeral', '--sandbox'] }
  };
}
