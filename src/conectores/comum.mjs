import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executar } from '../processos.mjs';
import { linhaAgora, montarEntrada } from '../contexto.mjs';
import { blocoTom } from '../tom.mjs';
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

// baseNaEntrada: false quando o programa já recebe a instrução base por arquivo (Codex), para não mandar duas vezes.
export async function* respostaCli({ programa, argumentos, interpretar, opcoes, situacao, guardarUso, executarPrograma = executar, baseNaEntrada = true }) {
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
      entrada: montarEntrada(opcoes.instrucoes, opcoes.mensagens, baseNaEntrada ? instrucaoBase : '', blocoTom(opcoes.tom), linhaAgora(opcoes.agora)),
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

// Trabalho do agente Dev: roda o programa oficial dentro da pasta do projeto, com o pedido por stdin.
// Devolve o texto final, os tokens e, se falhar, o erro padronizado. As permissões vêm dos argumentos de cada conector.
export async function trabalharCli({ programa, argumentos, interpretar, pasta, prompt, sinal, tempoMs = 900_000, situacao }) {
  if (sinal?.aborted) return { erro: erroPadrao('cancelado') };
  const status = await situacao(sinal);
  if (!status.pronta) return { erro: status.erro };
  let texto = '';
  let textoFinal;
  let tokens = null;
  let falha;
  let concluido = false;
  const resultado = await executar(programa, argumentos, {
    cwd: pasta, sinal, tempoMs, entrada: prompt,
    linha(linha) {
      let bruto;
      try { bruto = JSON.parse(linha); } catch { return; }
      const evento = interpretar(bruto);
      if (!evento) return;
      if (evento.delta) texto += evento.delta;
      if (evento.textoFinal !== undefined) textoFinal = evento.textoFinal;
      if (evento.tokens) tokens = evento.tokens;
      if (evento.erro) falha = classificarErro(evento.erro);
      if (evento.concluido) { concluido = true; return 'concluido'; }
    }
  });
  if (resultado.motivo && resultado.motivo !== 'concluido') falha = classificarErro('', resultado.motivo);
  else if (!concluido) falha ??= classificarErro(resultado.stderr);
  if (falha) return { erro: falha, tokens, texto: textoFinal ?? texto };
  return { texto: (textoFinal ?? texto).trim(), tokens };
}
