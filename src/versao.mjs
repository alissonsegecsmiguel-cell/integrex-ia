// Marca da versão: resumo do conteúdo de src/ e publico/. O servidor guarda a marca ao iniciar; o abridor compara com o disco.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

async function arquivosDe(pasta, base = pasta) {
  const lista = [];
  let entradas;
  try { entradas = await readdir(pasta, { withFileTypes: true }); } catch { return lista; }
  for (const entrada of entradas) {
    const caminho = join(pasta, entrada.name);
    if (entrada.isDirectory()) lista.push(...await arquivosDe(caminho, base));
    else if (entrada.isFile()) lista.push(caminho);
  }
  return lista;
}

export async function marcaDoDisco(raiz, pastas = ['src', 'publico']) {
  const resumo = createHash('sha256');
  for (const pasta of pastas) {
    const base = join(raiz, pasta);
    for (const arquivo of (await arquivosDe(base)).sort()) {
      resumo.update(relative(raiz, arquivo).replace(/\\/g, '/') + '\0');
      resumo.update(await readFile(arquivo));
      resumo.update('\0');
    }
  }
  return resumo.digest('hex').slice(0, 16);
}
