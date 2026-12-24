import { executar, localizarPrograma } from '../processos.mjs';
import { criarCacheUso, normalizarLimites, usoNaoInformado } from '../uso.mjs';
import { comPastaVazia, instrucaoArquivo, respostaCli, situacaoLogin } from './comum.mjs';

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

export function interpretarUsoClaude(bruto) {
  const limites = bruto?.limites ?? bruto?.usage_limits;
  if (!Array.isArray(limites)) return usoNaoInformado(new Date().toISOString());
  try { return normalizarLimites(limites.map(limite => ({ nome: limite.name ?? limite.nome, usadoPercentual: limite.usedPercent ?? limite.usadoPercentual, janelaMinutos: limite.windowDurationMins ?? limite.janelaMinutos, renovaEm: limite.resetsAt ? new Date(limite.resetsAt * 1000).toISOString() : limite.renovaEm }))); }
  catch { return usoNaoInformado(new Date().toISOString()); }
}

export function interpretarEventoClaude(evento) {
  if (evento.type === 'stream_event' && evento.event?.type === 'content_block_delta' && evento.event.delta?.type === 'text_delta') return { delta: evento.event.delta.text };
  if (evento.type === 'rate_limit_event') return { uso: interpretarUsoClaude(evento.rate_limit_info ?? evento) };
  if (evento.type === 'result') return { concluido: true, textoFinal: evento.result ?? '', tokens: evento.usage ? { entrada: evento.usage.input_tokens ?? null, saida: evento.usage.output_tokens ?? null, cacheLeitura: evento.usage.cache_read_input_tokens ?? null, cacheCriacao: evento.usage.cache_creation_input_tokens ?? null } : null, erro: evento.is_error ? JSON.stringify(evento.errors ?? evento.result ?? evento.subtype) : null };
  return null;
}

export function criarClaude() {
  const programa = localizarPrograma('claude');
  const situacao = async sinal => situacaoLogin(await loginClaude(programa, sinal), programa);
  const cache = criarCacheUso(async () => comPastaVazia(async pasta => {
    const sinal = AbortSignal.timeout(10_000);
    if (!(await situacao(sinal)).pronta) return usoNaoInformado(new Date().toISOString());
    const argumentos = argumentosClaude();
    argumentos[argumentos.indexOf('stream-json')] = 'json';
    argumentos.splice(argumentos.indexOf('--include-partial-messages'), 1);
    const resultado = await executar(programa, argumentos, { cwd: pasta, sinal, tempoMs: 10_000, entrada: '/usage\n' });
    try { return interpretarUsoClaude(JSON.parse(resultado.stdout)); } catch { return usoNaoInformado(new Date().toISOString()); }
  }));
  return {
    id: 'claude', nome: 'Claude', tipo: 'plano', cobranca: 'Incluído no plano', modeloPadrao: 'sonnet',
    situacao,
    responder(opcoes) { return respostaCli({ programa, argumentos: (pasta, parametros) => argumentosClaude(parametros), interpretar: interpretarEventoClaude, opcoes, situacao, guardarUso: cache.guardar }); },
    uso: cache.ler, usoAtual: cache.ver,
    diagnostico: { programa, login: loginClaude, ajuda: ['--help'], obrigatorias: ['--safe-mode', '--tools', '--effort', '--system-prompt'] }
  };
}
