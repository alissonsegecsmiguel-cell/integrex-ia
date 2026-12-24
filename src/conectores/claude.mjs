import { executar, localizarPrograma } from '../processos.mjs';
import { criarCacheUso, normalizarLimites, usoNaoInformado } from '../uso.mjs';

const janelasClaude = { five_hour: 300, seven_day: 10_080 };
import { comPastaVazia, instrucaoArquivo, respostaCli, situacaoLogin, trabalharCli } from './comum.mjs';

export function argumentosClaude({ modelo = 'sonnet', esforco = 'economico' } = {}) {
  return ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--no-session-persistence', '--safe-mode', '--restricted', '--permission-mode', 'dontAsk', '--strict-mcp-config', '--tools', '', '--system-prompt-file', instrucaoArquivo, '--effort', esforco === 'caprichado' ? 'high' : 'low', '--model', modelo];
}

export async function loginClaude(programa = localizarPrograma('claude'), sinal) {
  const resultado = await executar(programa, ['auth', 'status'], { tempoMs: 10_000, sinal });
  try {
    const status = JSON.parse(resultado.stdout);
    if (status.loggedIn && ['claude.ai', 'oauth'].includes(status.authMethod) && !status.apiKeySource) return 'plano';
    if (status.apiKeySource || /api.?key/i.test(status.authMethod ?? '')) return 'chave de API';
  } catch {}
  return 'não logado';
}

// Resposta do get_usage: rate_limits.five_hour e .seven_day, com utilization 0-100 (usado) e resets_at ISO ou nulo.
export function interpretarUsoClaude(resposta, lidoEm = new Date().toISOString()) {
  const limites = resposta?.rate_limits;
  if (!resposta || resposta.rate_limits_available === false || !limites || typeof limites !== 'object') return usoNaoInformado(lidoEm);
  return normalizarLimites(Object.entries(janelasClaude).map(([chave, janelaMinutos]) => {
    const limite = limites[chave];
    if (!limite || typeof limite !== 'object' || limite.utilization == null) return null;
    return { usadoPercentual: limite.utilization, janelaMinutos, renovaEm: typeof limite.resets_at === 'string' ? limite.resets_at : null };
  }), lidoEm);
}

// rate_limit_event: um limite por vez, utilization de 0 a 1 (confirmado no Claude Code 2.1.296) e resetsAt em segundos.
export function interpretarLimiteEventoClaude(info, lidoEm = new Date().toISOString()) {
  const janelaMinutos = janelasClaude[info?.rateLimitType];
  if (!janelaMinutos || !Number.isFinite(info.utilization) || info.utilization < 0 || info.utilization > 1) return null;
  const renovaEm = Number.isFinite(info.resetsAt) ? new Date(info.resetsAt * 1000).toISOString() : null;
  const uso = normalizarLimites([{ usadoPercentual: Math.round(info.utilization * 1e6) / 1e4, janelaMinutos, renovaEm }], lidoEm);
  return uso.limites.length ? uso : null;
}

// Papel de trabalho do Dev. --restricted tira terminal e código e prende as ferramentas de arquivo à pasta do projeto
// (e à pasta extra só de leitura, com o manual). Planejar e conferir: só leitura. Executar (reserva): edita, sem terminal.
export function argumentosTrabalhoClaude({ papel, modelo = 'sonnet', esforco = 'economico', pastaExtra } = {}) {
  const executar = papel === 'executar';
  return ['-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--safe-mode', '--restricted', '--strict-mcp-config',
    '--permission-mode', executar ? 'acceptEdits' : 'dontAsk',
    '--tools', executar ? 'Read,Glob,Grep,Edit,Write' : 'Read,Glob,Grep',
    '--allowedTools', executar ? 'Read Glob Grep Edit Write' : 'Read Glob Grep',
    '--disallowedTools', 'Read(**/.env*) Read(**/*.pem) Read(**/*.key) Edit(**/.env*) Edit(**/*.pem) Edit(**/*.key)',
    ...(pastaExtra ? ['--add-dir', pastaExtra] : []),
    '--effort', esforco === 'caprichado' ? 'high' : 'low', '--model', modelo];
}

export function argumentosUsoClaude() {
  return ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--safe-mode', '--restricted', '--permission-mode', 'dontAsk', '--strict-mcp-config', '--tools', ''];
}

// Consulta estruturada, experimental: initialize e get_usage, sem nenhuma mensagem de usuário. Encerra o processo ao receber.
export async function lerUsoClaude({ programa, pasta, sinal, executarPrograma = executar, tempoMs = 10_000 }) {
  let entrada;
  let uso = usoNaoInformado(new Date().toISOString());
  const pedir = (id, pedido) => entrada.write(JSON.stringify({ type: 'control_request', request_id: id, request: pedido }) + '\n');
  await executarPrograma(programa, argumentosUsoClaude(), {
    cwd: pasta, sinal, tempoMs,
    iniciar(stdin) { entrada = stdin; pedir('u1', { subtype: 'initialize' }); },
    linha(linha) {
      let evento;
      try { evento = JSON.parse(linha); } catch { return; }
      if (evento?.type !== 'control_response') return;
      const resposta = evento.response;
      if (resposta?.request_id === 'u1') {
        if (resposta.subtype !== 'success') return 'concluido';
        pedir('u2', { subtype: 'get_usage', skip_behaviors: true });
      }
      if (resposta?.request_id === 'u2') {
        uso = resposta.subtype === 'success' ? interpretarUsoClaude(resposta.response) : usoNaoInformado(new Date().toISOString());
        return 'concluido';
      }
    }
  });
  return uso;
}

export function interpretarEventoClaude(evento) {
  if (evento.type === 'stream_event' && evento.event?.type === 'content_block_delta' && evento.event.delta?.type === 'text_delta') return { delta: evento.event.delta.text };
  if (evento.type === 'rate_limit_event') { const uso = interpretarLimiteEventoClaude(evento.rate_limit_info ?? evento); return uso ? { uso } : null; }
  if (evento.type === 'result') return { concluido: true, textoFinal: evento.result ?? '', tokens: evento.usage ? { entrada: evento.usage.input_tokens ?? null, saida: evento.usage.output_tokens ?? null, cacheLeitura: evento.usage.cache_read_input_tokens ?? null, cacheCriacao: evento.usage.cache_creation_input_tokens ?? null } : null, erro: evento.is_error ? JSON.stringify(evento.errors ?? evento.result ?? evento.subtype) : null };
  return null;
}

// Modelo do nível: objeto { economico, caprichado } ou um nome só (digitado à mão, vale para os dois).
const modeloDoNivel = (modelos, esforco = 'economico') => (modelos && typeof modelos === 'object' ? modelos[esforco] : modelos) ?? (esforco === 'caprichado' ? 'opus' : 'sonnet');

export function criarClaude() {
  const programa = localizarPrograma('claude');
  const situacao = async sinal => situacaoLogin(await loginClaude(programa, sinal), programa);
  const cache = criarCacheUso(async () => comPastaVazia(async pasta => {
    const sinal = AbortSignal.timeout(10_000);
    if (!(await situacao(sinal)).pronta) return usoNaoInformado(new Date().toISOString());
    return lerUsoClaude({ programa, pasta, sinal });
  }));
  return {
    id: 'claude', nome: 'Claude', tipo: 'plano', cobranca: 'Incluído no plano', modelosPadrao: { economico: 'sonnet', caprichado: 'opus' },
    modelosConhecidos: [{ id: 'sonnet', nome: 'Rápido' }, { id: 'opus', nome: 'Mais forte' }],
    situacao,
    responder(opcoes) { return respostaCli({ programa, argumentos: (pasta, parametros) => argumentosClaude({ ...parametros, modelo: parametros.modelo ?? modeloDoNivel(parametros.modelos, parametros.esforco) }), interpretar: interpretarEventoClaude, opcoes, situacao, guardarUso: cache.guardar }); },
    trabalhar(opcoes) { return trabalharCli({ programa, argumentos: argumentosTrabalhoClaude({ ...opcoes, modelo: opcoes.modelo ?? modeloDoNivel(opcoes.modelos, opcoes.esforco) }), interpretar: interpretarEventoClaude, situacao, ...opcoes }); },
    papeis: ['planejar', 'executar', 'conferir'],
    uso: cache.ler, usoAtual: cache.ver,
    diagnostico: { programa, login: loginClaude, ajuda: ['--help'], obrigatorias: ['--safe-mode', '--tools', '--effort', '--system-prompt'] }
  };
}
