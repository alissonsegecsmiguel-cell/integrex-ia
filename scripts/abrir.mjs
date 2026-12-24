// Abre o INTEGREX.IA numa janela própria. Usado pelo ABRIR-INTEGREX.bat, pelo ícone e pelo Win + R.
// Se o servidor já estiver aberto, não inicia outro: traz a janela existente ou abre uma nova.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executar, localizarPrograma } from '../src/processos.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const porta = 5190;
const endereco = `http://127.0.0.1:${porta}`;
const esperar = ms => new Promise(concluir => setTimeout(concluir, ms));

export const caminhoEdge = () => [join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'), join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Microsoft/Edge/Application/msedge.exe')].find(existsSync) ?? null;

async function identidade() {
  try {
    const resposta = await fetch(endereco + '/api/identidade', { signal: AbortSignal.timeout(1500) });
    const valor = await resposta.json();
    return valor?.aplicativo === 'integrex-ia' ? valor : null;
  } catch { return null; }
}

function portaLivre() {
  return new Promise(concluir => {
    const teste = createServer();
    teste.once('error', () => concluir(false));
    teste.listen(porta, '127.0.0.1', () => teste.close(() => concluir(true)));
  });
}

function soltar(programa, argumentos) {
  const processo = spawn(programa, argumentos, { detached: true, stdio: 'ignore', windowsHide: false, shell: false });
  processo.once('error', () => {});
  processo.unref();
}

function abrirJanela(url = endereco + '/') {
  const edge = caminhoEdge();
  if (edge) soltar(edge, ['--app=' + url]);
  else soltar('explorer.exe', [url]);
}

// Sem terminal na tela, o erro aparece numa janela simples, com o que fazer.
function mostrarErro(texto) {
  const pagina = '<!doctype html><meta charset="utf-8"><title>INTEGREX.IA</title><body style="font:16px system-ui;max-width:520px;margin:48px auto;padding:0 16px;color:#1d2126;background:#fcfcfb"><h1 style="font-size:20px">INTEGREX.IA não abriu</h1><p>' + texto.replace(/[<>&]/g, '') + '</p></body>';
  const edge = caminhoEdge();
  if (edge) soltar(edge, ['--app=data:text/html;charset=utf-8,' + encodeURIComponent(pagina)]);
  console.error(texto);
  process.exitCode = 1;
}

// Traz para a frente a janela cujo título é INTEGREX.IA. Texto do comando vai por stdin, sem shell.
async function trazerJanela() {
  const powershell = localizarPrograma('powershell');
  if (!powershell) return false;
  const resultado = await executar(powershell, ['-NoProfile', '-NonInteractive', '-Command', '-'], { tempoMs: 8000, entrada: "Add-Type -AssemblyName Microsoft.VisualBasic\ntry { [Microsoft.VisualBasic.Interaction]::AppActivate('INTEGREX.IA'); exit 0 } catch { exit 1 }\n" });
  return resultado.codigo === 0;
}

export async function abrir() {
  const inicio = Date.now();
  let atual = await identidade();
  if (atual) {
    if (atual.janelas > 0 && await trazerJanela()) return { acao: 'trouxe a janela', ms: Date.now() - inicio };
    abrirJanela();
    return { acao: 'abriu outra janela no servidor existente', ms: Date.now() - inicio };
  }
  if (!await portaLivre()) { mostrarErro('A porta 5190 está sendo usada por outro programa. Feche esse programa ou reinicie o computador e tente de novo.'); return { acao: 'erro', ms: Date.now() - inicio }; }
  const servidor = spawn(process.execPath, [join(raiz, 'src/servidor.mjs'), '--janela'], { cwd: raiz, detached: true, stdio: 'ignore', windowsHide: true, shell: false });
  servidor.once('error', () => {});
  servidor.unref();
  for (let tentativa = 0; tentativa < 80 && !atual; tentativa++) { await esperar(125); atual = await identidade(); }
  if (!atual) { mostrarErro('O servidor local não respondeu em 10 segundos. Confira se o Node.js está instalado e tente de novo. Se continuar, rode ABRIR-INTEGREX.bat para ver a mensagem.'); return { acao: 'erro', ms: Date.now() - inicio }; }
  abrirJanela();
  return { acao: 'iniciou o servidor e abriu a janela', ms: Date.now() - inicio, pid: servidor.pid };
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  const resultado = await abrir();
  if (process.argv.includes('--relatar')) console.log(JSON.stringify(resultado));
}
