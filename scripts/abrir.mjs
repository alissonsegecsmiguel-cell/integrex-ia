// Abre o INTEGREX.IA numa janela própria. Usado pelo ABRIR-INTEGREX.bat, pelo ícone e pelo Win + R.
// Servidor já aberto com a mesma versão: traz a janela. Versão antiga e ociosa: pede para ela encerrar e inicia a nova.
// Versão antiga com trabalho em andamento: abre a antiga e avisa. Dois cliques seguidos não criam dois servidores.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { open, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executar, localizarPrograma } from '../src/processos.mjs';
import { marcaDoDisco } from '../src/versao.mjs';

const raizPadrao = fileURLToPath(new URL('../', import.meta.url));
const esperar = ms => new Promise(concluir => setTimeout(concluir, ms));

export const caminhoEdge = () => [join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'), join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Microsoft/Edge/Application/msedge.exe')].find(existsSync) ?? null;

async function identidade(endereco) {
  try {
    const resposta = await fetch(endereco + '/api/identidade', { signal: AbortSignal.timeout(1500) });
    const valor = await resposta.json();
    return valor?.aplicativo === 'integrex-ia' ? valor : null;
  } catch { return null; }
}

function portaLivre(porta) {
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

function abrirJanelaPadrao(url) {
  const edge = caminhoEdge();
  if (edge) soltar(edge, ['--app=' + url]);
  else soltar('explorer.exe', [url]);
}

function mostrarErroPadrao(texto) {
  const pagina = '<!doctype html><meta charset="utf-8"><title>INTEGREX.IA</title><body style="font:16px system-ui;max-width:520px;margin:48px auto;padding:0 16px;color:#1d2126;background:#fcfcfb"><h1 style="font-size:20px">INTEGREX.IA não abriu</h1><p>' + texto.replace(/[<>&]/g, '') + '</p></body>';
  const edge = caminhoEdge();
  if (edge) soltar(edge, ['--app=data:text/html;charset=utf-8,' + encodeURIComponent(pagina)]);
  console.error(texto);
  process.exitCode = 1;
}

async function trazerJanela() {
  const powershell = localizarPrograma('powershell');
  if (!powershell) return false;
  const resultado = await executar(powershell, ['-NoProfile', '-NonInteractive', '-Command', '-'], { tempoMs: 8000, entrada: "Add-Type -AssemblyName Microsoft.VisualBasic\ntry { [Microsoft.VisualBasic.Interaction]::AppActivate('INTEGREX.IA'); exit 0 } catch { exit 1 }\n" });
  return resultado.codigo === 0;
}

// Trava contra dois cliques seguidos: só um abridor decide de cada vez.
async function comTrava(porta, acao) {
  const arquivo = join(tmpdir(), `integrex-ia-abrir-${porta}.trava`);
  let alca = null;
  for (let tentativa = 0; tentativa < 150 && !alca; tentativa++) {
    try { alca = await open(arquivo, 'wx'); }
    catch {
      // Trava esquecida por um abridor que caiu: vale por 30 segundos.
      try { const { mtimeMs } = await (await import('node:fs/promises')).stat(arquivo); if (Date.now() - mtimeMs > 30_000) await rm(arquivo, { force: true }); } catch {}
      await esperar(100);
    }
  }
  try { return await acao(); }
  finally { if (alca) { await alca.close(); await rm(arquivo, { force: true }); } }
}

export async function abrir({ porta = 5190, raiz = raizPadrao, pastaDados = join(raiz, 'dados'), iniciarServidor, abrirJanela = abrirJanelaPadrao, trazer = trazerJanela, mostrarErro = mostrarErroPadrao } = {}) {
  const endereco = `http://127.0.0.1:${porta}`;
  const iniciar = iniciarServidor ?? (() => { const servidor = spawn(process.execPath, [join(raiz, 'src/servidor.mjs'), '--janela'], { cwd: raiz, detached: true, stdio: 'ignore', windowsHide: true, shell: false }); servidor.once('error', () => {}); servidor.unref(); return servidor.pid; });
  return comTrava(porta, async () => {
    const inicio = Date.now();
    let atual = await identidade(endereco);
    if (atual) {
      const marcaDisco = await marcaDoDisco(raiz);
      if (atual.marca && atual.marca !== marcaDisco) {
        if (atual.ocupado) { abrirJanela(endereco + '/?versao=antiga'); return { acao: 'abriu a versão antiga: há trabalho em andamento', ms: Date.now() - inicio }; }
        // Pede ao servidor antigo que encerre, com o código próprio do abridor.
        let codigo = null;
        try { codigo = JSON.parse(await readFile(join(pastaDados, 'abridor.json'), 'utf8')).codigo; } catch {}
        const pedido = codigo ? await fetch(endereco + '/api/encerrar', { method: 'POST', headers: { origin: endereco, 'content-type': 'application/json', 'x-ix-abridor': codigo }, body: '{}' }).catch(() => null) : null;
        if (!pedido?.ok) { abrirJanela(endereco + '/?versao=antiga'); return { acao: 'abriu a versão antiga: o servidor antigo não encerrou', ms: Date.now() - inicio }; }
        for (let tentativa = 0; tentativa < 80 && !await portaLivre(porta); tentativa++) await esperar(125);
        atual = null;
      } else {
        if (atual.janelas > 0 && await trazer()) return { acao: 'trouxe a janela', ms: Date.now() - inicio };
        abrirJanela(endereco + '/');
        return { acao: 'abriu outra janela no servidor existente', ms: Date.now() - inicio };
      }
    }
    if (!await portaLivre(porta)) { mostrarErro(`A porta ${porta} está sendo usada por outro programa. Feche esse programa ou reinicie o computador e tente de novo.`); return { acao: 'erro', ms: Date.now() - inicio }; }
    const pid = await iniciar();
    for (let tentativa = 0; tentativa < 80 && !atual; tentativa++) { await esperar(125); atual = await identidade(endereco); }
    if (!atual) { mostrarErro('O servidor local não respondeu em 10 segundos. Confira se o Node.js está instalado e tente de novo. Se continuar, rode ABRIR-INTEGREX.bat para ver a mensagem.'); return { acao: 'erro', ms: Date.now() - inicio }; }
    abrirJanela(endereco + '/');
    return { acao: 'iniciou o servidor e abriu a janela', ms: Date.now() - inicio, pid };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  const resultado = await abrir();
  if (process.argv.includes('--relatar')) console.log(JSON.stringify(resultado));
}
