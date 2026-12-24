// Índice do manual de trabalho: só os títulos e as linhas de cada seção vão para a IA, que lê o trecho que precisar.
import { readFile, stat, writeFile } from 'node:fs/promises';

export function indexar(texto) {
  const linhas = texto.split(/\r?\n/);
  const secoes = [];
  let dentroDeBloco = false;
  linhas.forEach((linha, indice) => {
    if (/^```/.test(linha)) dentroDeBloco = !dentroDeBloco;
    const titulo = !dentroDeBloco && /^(#{2,3})\s+(.+)$/.exec(linha);
    if (titulo) secoes.push({ nivel: titulo[1].length, titulo: titulo[2].trim(), inicio: indice + 1 });
  });
  secoes.forEach((secao, indice) => { secao.fim = (secoes.slice(indice + 1).find(proxima => proxima.nivel <= secao.nivel)?.inicio ?? linhas.length + 1) - 1; });
  return secoes;
}

// Refaz o índice quando o arquivo muda (tamanho ou data); guarda em cache para não reler à toa.
export async function indiceDoManual(caminho, cache) {
  const info = await stat(caminho);
  const chave = `${info.size}-${Math.floor(info.mtimeMs)}`;
  if (cache) {
    try { const guardado = JSON.parse(await readFile(cache, 'utf8')); if (guardado.chave === chave && guardado.caminho === caminho) return guardado.secoes; } catch {}
  }
  const secoes = indexar(await readFile(caminho, 'utf8'));
  if (cache) await writeFile(cache, JSON.stringify({ caminho, chave, secoes })).catch(() => {});
  return secoes;
}

export function textoDoIndice(secoes, caminho) {
  return `Manual de trabalho em "${caminho}". Não leia inteiro: leia só as linhas das seções de que precisar.\n` + secoes.filter(secao => secao.nivel === 2).map(secao => `- ${secao.titulo} (linhas ${secao.inicio}-${secao.fim})`).join('\n');
}
