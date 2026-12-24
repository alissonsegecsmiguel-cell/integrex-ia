import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executar } from '../processos.mjs';
import { montarEntrada } from '../contexto.mjs';
import { classificarErro, erroPadrao } from '../erros.mjs';

export const instrucaoArquivo = fileURLToPath(new URL('../instrucao-base.md', import.meta.url));
export const instrucaoBase = (await readFile(instrucaoArquivo, 'utf8')).trim();

export async function comPastaVazia(acao) {
  const base = resolve(tmpdir());
  const pasta = await mkdtemp(join(base, 'integrex-ia-'));
  try { return await acao(pasta); }
  finally {
    if (!resolve(pasta).startsWith(base + sep) || !pasta.split(sep).at(-1).startsWith('integrex-ia-')) throw new Error('Pasta temporária fora do local esperado.');
    await rm(pasta, { recursive: true, force: true });
  }
}

export async function* respostaCli({ programa, argumentos, interpretar, opcoes, situacao, guardarUso, executarPrograma = executar }) {
  const inicio = Date.now();
  const prazo = opcoes.tempoMs ?? 300_000;
  if (opcoes.sinal?.aborted) { yield { tipo: 'erro', erro: erroPadrao('cancelado') }; return; }
  const status = await situacao(opcoes.sinal);
  if (!status.pronta) { yield { tipo: 'erro', erro: status.erro }; return; }
  const controlador = new AbortController();
  const sinal = opcoes.sinal ? AbortSignal.any([opcoes.sinal, controlador.signal]) : controlador.signal;
  const fila = [];
  let acordar;
  let terminou = false;
  let texto = '';
  let textoFinal;
  let tokens = null;
  let falha;
  let diagnosticoOriginal;
  let finalRecebido = false;
  function adicionar(evento) { fila.push(evento); acordar?.(); }
  const trabalho = comPastaVazia(async pasta => {
    const resultado = await executarPrograma(programa, argumentos(pasta, opcoes), {
      cwd: pasta, sinal, tempoMs: Math.max(1, prazo - (Date.now() - inicio)),
      entrada: montarEntrada(opcoes.instrucoes, opcoes.mensagens, instrucaoBase),
      linha(linha) {
        let bruto;
        try { bruto = JSON.parse(linha); } catch { return; }
        const evento = interpretar(bruto);
        if (!evento) return;
        if (evento.delta) { texto += evento.delta; adicionar({ tipo: 'texto', texto: evento.delta }); }
        if (evento.textoFinal !== undefined) textoFinal = evento.textoFinal;
        if (evento.tokens) tokens = evento.tokens;
        if (evento.uso) guardarUso?.(evento.uso);
        if (evento.erro) { falha = classificarErro(evento.erro); diagnosticoOriginal = evento.erro; }
        if (evento.concluido) { finalRecebido = true; return 'concluido'; }
      }
    });
    if (resultado.motivo && resultado.motivo !== 'concluido') falha = classificarErro('', resultado.motivo);
    else if (!finalRecebido || (resultado.codigo !== 0 && resultado.motivo !== 'concluido')) falha ??= classificarErro(resultado.stderr);
    if (falha) { opcoes.diagnostico?.(diagnosticoOriginal || resultado.stderr); adicionar({ tipo: 'erro', erro: falha, tokens }); return; }
    const final = textoFinal ?? texto;
    if (!final.trim()) { adicionar({ tipo: 'erro', erro: erroPadrao('resposta_vazia') }); return; }
    adicionar({ tipo: 'final', texto: final, tokens });
  }).catch(() => adicionar({ tipo: 'erro', erro: erroPadrao('falha_processo') })).finally(() => { terminou = true; acordar?.(); });
  try {
    while (!terminou || fila.length) {
      if (fila.length) yield fila.shift();
      else await new Promise(concluir => { acordar = concluir; });
    }
  } finally { controlador.abort(); await trabalho; }
}

export function situacaoLogin(login, programa) {
  if (!programa) return { pronta: false, login: 'não logado', erro: erroPadrao('programa_ausente') };
  return login === 'plano' ? { pronta: true, login } : { pronta: false, login, erro: erroPadrao(login === 'chave de API' ? 'chave_api' : 'login_vencido') };
}
