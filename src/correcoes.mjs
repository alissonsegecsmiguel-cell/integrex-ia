// Aprender com as correções do Alisson (tarefa 11h), sem gastar IA. Guarda só o tipo de pedido, a escolha e a correção,
// nunca o texto do pedido. Depois de 3 correções iguais, oferece a mudança uma vez; só muda com o clique dele.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { NIVEIS, nomeNivel } from './nivel.mjs';

const arquivo = pasta => join(pasta, 'correcoes.json');
async function ler(pasta) {
  try { const valor = JSON.parse(await readFile(arquivo(pasta), 'utf8')); return { registros: Array.isArray(valor.registros) ? valor.registros : [], oferecidas: Array.isArray(valor.oferecidas) ? valor.oferecidas : [] }; }
  catch { return { registros: [], oferecidas: [] }; }
}
async function gravar(pasta, valor) { await writeFile(arquivo(pasta) + '.tmp', JSON.stringify(valor, null, 2)); await rename(arquivo(pasta) + '.tmp', arquivo(pasta)); }
const chaveDe = (tipo, correcao) => [tipo, correcao.ia ?? '', correcao.nivel ?? ''].join('|');

// correcao: { ia?, nivel? } — o que ele escolheu no lugar. Devolve uma sugestão quando há 3 iguais ainda não oferecidas.
export async function registrarCorrecao(pasta, { tipo, escolha, correcao }, conectores = []) {
  if (!tipo || !correcao || (!correcao.ia && !correcao.nivel)) return null;
  if (correcao.nivel && !NIVEIS.includes(correcao.nivel)) return null;
  const dados = await ler(pasta);
  dados.registros.push({ tipo: String(tipo).slice(0, 60), escolha: { ia: escolha?.ia ?? null, nivel: escolha?.nivel ?? null }, correcao: { ia: correcao.ia ?? null, nivel: correcao.nivel ?? null }, em: new Date().toISOString() });
  dados.registros = dados.registros.slice(-200);
  const chave = chaveDe(tipo, correcao);
  const iguais = dados.registros.filter(item => chaveDe(item.tipo, item.correcao) === chave).length;
  let sugestao = null;
  if (iguais >= 3 && !dados.oferecidas.includes(chave)) {
    dados.oferecidas.push(chave);
    const nomeIa = conectores.find(conector => conector.id === correcao.ia)?.nome;
    sugestao = { chave, tipo, ia: correcao.ia ?? null, nivel: correcao.nivel ?? null, texto: 'Usar ' + [nomeIa ? 'o ' + nomeIa : null, correcao.nivel ? nomeNivel(correcao.nivel) : null].filter(Boolean).join(' ') + ' para ' + tipo + '?' };
  }
  await gravar(pasta, dados);
  return sugestao;
}

// Aceitar a sugestão grava uma regra aprendida em dados/niveis.json; dá para desfazer nas Configurações.
export function aplicarAprendida(regras, { tipo, ia, nivel }) {
  const aprendidas = (regras.aprendidas ?? []).filter(item => item.tipo !== tipo);
  aprendidas.push({ tipo, ...(ia ? { ia } : {}), ...(nivel ? { nivel } : {}) });
  return { ...regras, aprendidas };
}
