// Git do projeto feito pelo próprio sistema, sem gastar tokens. Nunca force push, nunca "git add .", nunca reset.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { executar } from '../processos.mjs';

export async function git(programa, pasta, argumentos, { tempoMs = 60_000 } = {}) {
  const resultado = await executar(programa, ['-c', 'core.quotepath=false', ...argumentos], { cwd: pasta, tempoMs, ambiente: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '', SSH_ASKPASS: '' } });
  if (resultado.codigo !== 0) throw Object.assign(new Error((resultado.stderr || resultado.stdout).trim().split(/\r?\n/)[0] || 'Falha no Git.'), { git: true });
  return resultado.stdout;
}

// Alterações pendentes, em caminhos relativos (renomeados contam pelo destino).
export async function pendentes(programa, pasta) {
  const saida = await git(programa, pasta, ['status', '--porcelain=v1', '-uall', '-z']);
  const itens = saida.split('\0').filter(Boolean);
  const lista = [];
  for (let indice = 0; indice < itens.length; indice++) {
    const item = itens[indice];
    lista.push({ estado: item.slice(0, 2), arquivo: item.slice(3) });
    if (/^R|^C/.test(item)) indice++;
  }
  return lista;
}

export async function commitAtual(programa, pasta) {
  try { return (await git(programa, pasta, ['rev-parse', 'HEAD'])).trim(); } catch { return null; }
}

const padroesSegredo = [
  /sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/, /gh[pousr]_[A-Za-z0-9]{30,}/, /AKIA[0-9A-Z]{16}/, /AIza[0-9A-Za-z_-]{35}/, /xox[baprs]-[A-Za-z0-9-]{10,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, /\b(?:password|senha|secret|api[_-]?key|token)\s*[:=]\s*["'][^"'\s]{8,}["']/i,
  /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/
];
const arquivoSensivel = arquivo => /(^|\/)(\.env(\..*)?|.*\.(pem|key|p12|pfx)|id_(rsa|ed25519)(\.pub)?)$/i.test(arquivo);

// Procura chaves e senhas antes do commit, no texto dos arquivos que vão entrar.
export async function procurarSegredos(pasta, arquivos) {
  const achados = [];
  for (const arquivo of arquivos) {
    if (arquivoSensivel(arquivo)) { achados.push({ arquivo, motivo: 'arquivo de chave ou ambiente' }); continue; }
    let texto;
    try { texto = await readFile(join(pasta, arquivo), 'utf8'); } catch { continue; }
    if (texto.length > 2_000_000) continue;
    if (padroesSegredo.some(padrao => padrao.test(texto))) achados.push({ arquivo, motivo: 'parece conter chave ou senha' });
  }
  return achados;
}

// Commit arquivo por arquivo, só do que mudou na tarefa. Arquivo apagado entra com "git rm --cached".
export async function commitArquivos(programa, pasta, arquivos, mensagem) {
  if (!arquivos.length) return null;
  const segredos = await procurarSegredos(pasta, arquivos);
  if (segredos.length) throw Object.assign(new Error('Commit bloqueado: ' + segredos.map(item => `${item.arquivo} (${item.motivo})`).join(', ') + '. Retire a chave do código e use variável de ambiente.'), { segredos });
  for (const arquivo of arquivos) {
    try { await git(programa, pasta, ['add', '--', arquivo]); }
    catch { await git(programa, pasta, ['rm', '--cached', '-q', '--ignore-unmatch', '--', arquivo]); }
  }
  await git(programa, pasta, ['commit', '-q', '-m', mensagem, '--', ...arquivos]);
  return commitAtual(programa, pasta);
}

export async function temRemoto(programa, pasta) {
  try { return Boolean((await git(programa, pasta, ['remote'])).trim()); } catch { return false; }
}

// Push comum, sem força. Recusado: o commit fica local e a tela explica.
export async function enviar(programa, pasta) {
  if (!await temRemoto(programa, pasta)) return { enviado: false, motivo: 'sem-remoto' };
  try { await git(programa, pasta, ['push'], { tempoMs: 120_000 }); return { enviado: true }; }
  catch (erro) { return { enviado: false, motivo: 'recusado', detalhe: erro.message.slice(0, 200) }; }
}

// Desfazer: cria um commit contrário, sem apagar histórico.
export async function desfazer(programa, pasta, commit) {
  if (!/^[0-9a-f]{7,40}$/i.test(commit ?? '')) throw Object.assign(new Error('Commit inválido para desfazer.'), { status: 400 });
  if ((await pendentes(programa, pasta)).length) throw Object.assign(new Error('O projeto tem alterações sem commit. Resolva antes de desfazer.'), { status: 409 });
  await git(programa, pasta, ['revert', '--no-edit', commit]);
  return commitAtual(programa, pasta);
}
