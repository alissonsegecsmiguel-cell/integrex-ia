import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';

export function ambienteSeguro(original = process.env) {
  const ambiente = { ...original };
  for (const chave of Object.keys(ambiente)) {
    // Chaves pagas e marcas de sessão de um Claude Code que tenha iniciado o servidor: o filho deve rodar como sessão nova do plano.
    if (/^(ANTHROPIC_(API_KEY|AUTH_TOKEN|BASE_URL)|OPENAI_(API_KEY|BASE_URL)|CODEX_API_KEY|CLAUDE_CODE_USE_(BEDROCK|VERTEX|FOUNDRY)|CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_AGENT_SDK_VERSION|AI_AGENT|CLAUDE_CODE_(ENTRYPOINT|EXECPATH|SESSION_\w+|CHILD_SESSION|MESSAGING_\w+|EMIT_STARTUP_TIMING|STARTUP_FAILURE_RESULTS|ENABLE_SDK_FILE_CHECKPOINTING|ENABLE_TASKS|QUESTION_PREVIEW_FORMAT))$/i.test(chave)) {
      delete ambiente[chave];
    }
  }
  // Marca de origem: um pedido que nasceu no INTEGREX.IA não pode entrar nele de novo pela entrada de agentes de fora.
  ambiente.INTEGREX_ORIGEM = '1';
  return ambiente;
}

export function localizarPrograma(nome, ambiente = process.env) {
  if (!/^[a-z][a-z0-9-]*$/i.test(nome)) return null;
  const pastas = (ambiente.PATH ?? ambiente.Path ?? '').split(delimiter).filter(Boolean);
  for (const pasta of pastas) {
    const nativo = join(pasta, process.platform === 'win32' ? `${nome}.exe` : nome);
    if (existsSync(nativo)) return { comando: resolve(nativo), prefixo: [] };
    if (nome === 'codex') {
      const pacote = join(pasta, 'node_modules', '@openai', 'codex');
      const alvo = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
      const executavel = join(pacote, 'node_modules', '@openai', `codex-win32-${process.arch}`, 'vendor', `${alvo}-pc-windows-msvc`, 'codex', 'codex.exe');
      if (process.platform === 'win32' && existsSync(executavel)) return { comando: executavel, prefixo: [] };
      const script = join(pacote, 'bin', 'codex.js');
      if (existsSync(script)) return { comando: process.execPath, prefixo: [script] };
    }
    if (nome === 'claude') {
      const script = join(pasta, 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js');
      if (existsSync(script)) return { comando: process.execPath, prefixo: [script] };
    }
  }
  return null;
}

export function separarLinhas(receber) {
  const decoder = new StringDecoder('utf8');
  let pendente = '';
  function drenar(final) {
    let indice;
    while ((indice = pendente.indexOf('\n')) !== -1) {
      receber(pendente.slice(0, indice).replace(/\r$/, ''));
      pendente = pendente.slice(indice + 1);
    }
    if (pendente.length > 2_000_000) throw new Error('Saída do programa acima do limite.');
    if (final && pendente) { receber(pendente); pendente = ''; }
  }
  return {
    escrever(pedaco) { pendente += decoder.write(pedaco); drenar(false); },
    terminar() { pendente += decoder.end(); drenar(true); }
  };
}

const ativos = new Map();

export async function encerrarArvore(filho) {
  if (!filho?.pid || filho.exitCode !== null || filho.signalCode !== null) return;
  if (process.platform === 'win32') {
    const comando = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
    await new Promise(concluir => {
      const encerrador = spawn(comando, ['/PID', String(filho.pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore', env: ambienteSeguro() });
      encerrador.once('error', concluir);
      encerrador.once('close', concluir);
    });
  } else {
    try { process.kill(-filho.pid, 'SIGKILL'); } catch { filho.kill('SIGKILL'); }
  }
}

export async function encerrarProcessos() {
  await Promise.all([...ativos.values()].map(encerrarArvore));
}

export function processosAtivos() { return [...ativos.keys()]; }

export async function executar(programa, argumentos = [], opcoes = {}) {
  if (!programa) return { codigo: null, stdout: '', stderr: '', motivo: 'programa_ausente' };
  if (opcoes.sinal?.aborted) return { codigo: null, stdout: '', stderr: '', motivo: 'cancelado' };
  return new Promise(concluir => {
    let stdout = '';
    const decoderSaida = new StringDecoder('utf8');
    let stderr = '';
    let motivo = null;
    let encerramento;
    const filho = spawn(programa.comando, [...programa.prefixo, ...argumentos], {
      cwd: opcoes.cwd,
      env: opcoes.ambiente ?? ambienteSeguro(),
      shell: false,
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    if (filho.pid) ativos.set(filho.pid, filho);
    function parar(razao) {
      if (encerramento) return;
      motivo = razao;
      encerramento = encerrarArvore(filho);
    }
    const linhas = separarLinhas(linha => {
      if (opcoes.linha?.(linha) === 'concluido') parar('concluido');
    });
    const timer = setTimeout(() => parar('tempo_esgotado'), opcoes.tempoMs ?? 300_000);
    const cancelar = () => parar('cancelado');
    opcoes.sinal?.addEventListener('abort', cancelar, { once: true });
    filho.stdout.on('data', pedaco => {
      if (stdout.length + pedaco.length > (opcoes.limiteSaida ?? 4_000_000)) return parar('saida_excessiva');
      stdout += decoderSaida.write(pedaco);
      try { linhas.escrever(pedaco); } catch { parar('saida_invalida'); }
    });
    filho.stderr.on('data', pedaco => { stderr = (stderr + pedaco.toString('utf8')).slice(-32_000); });
    filho.stdin.on('error', () => {});
    filho.once('error', erro => { motivo = erro.code === 'ENOENT' ? 'programa_ausente' : 'falha_processo'; });
    filho.once('close', async codigo => {
      stdout += decoderSaida.end();
      clearTimeout(timer);
      opcoes.sinal?.removeEventListener('abort', cancelar);
      try { linhas.terminar(); } catch { motivo ??= 'saida_invalida'; }
      await encerramento;
      ativos.delete(filho.pid);
      concluir({ codigo, stdout, stderr, motivo });
    });
    if (opcoes.iniciar) opcoes.iniciar(filho.stdin);
    else filho.stdin.end(opcoes.entrada ?? '', 'utf8');
  });
}
