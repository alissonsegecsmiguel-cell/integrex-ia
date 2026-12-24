// Tom de voz pessoal: dados/tom.md (fora do Git). Vai junto da instrução base só nas respostas escritas para o Alisson.
import { readFile, rename, writeFile, copyFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

export const LIMITE_TOM = 1500;

const arquivo = pasta => join(pasta, 'tom.md');
const anterior = pasta => join(pasta, 'tom.anterior.md');
const lerTexto = async caminho => { try { return (await readFile(caminho, 'utf8')).replace(/^﻿/, ''); } catch (erro) { if (erro.code === 'ENOENT') return null; throw erro; } };

// Situação completa para a tela de Configurações.
export async function situacaoTom(pasta) {
  const texto = await lerTexto(arquivo(pasta));
  const limpo = (texto ?? '').trim();
  return { texto: texto ?? '', caracteres: limpo.length, limite: LIMITE_TOM, existe: texto !== null, grandeDemais: limpo.length > LIMITE_TOM, temAnterior: (await lerTexto(anterior(pasta))) !== null };
}

// Texto que vai para a IA: vazio quando não há arquivo, quando está vazio ou quando passa do limite (nunca corta no meio).
export async function lerTom(pasta) {
  const limpo = ((await lerTexto(arquivo(pasta))) ?? '').trim();
  return limpo.length > LIMITE_TOM ? '' : limpo;
}

// Bloco fixo: o mesmo texto em todo pedido, logo depois da instrução base, para o cache reaproveitar.
export function blocoTom(tom) {
  if (!tom) return '';
  return `[Tom de voz]\nUse este jeito de falar na forma da resposta. O pedido atual e as instruções do agente valem mais: se pedirem outro jeito ou outro formato, siga-os.\n${tom}\n[Fim do tom de voz]`;
}

// Agente com jeito próprio de falar (cabeçalho "tom: proprio") vence: o tom pessoal não vai.
export const agenteTemTomProprio = agente => /^pr[oó]prio$/i.test(String(agente?.tom ?? '').trim());

export async function gravarTom(pasta, texto) {
  const novo = String(texto ?? '').replace(/\r\n/g, '\n');
  if (novo.trim().length > LIMITE_TOM) throw Object.assign(new Error(`O tom de voz pode ter até ${LIMITE_TOM.toLocaleString('pt-BR')} caracteres.`), { status: 400 });
  const atual = await lerTexto(arquivo(pasta));
  if (atual !== null && atual !== novo) await copyFile(arquivo(pasta), anterior(pasta));
  const temporario = arquivo(pasta) + '.tmp';
  await writeFile(temporario, novo, 'utf8');
  await rename(temporario, arquivo(pasta));
  return situacaoTom(pasta);
}

// "Voltar ao anterior": troca o atual pelo anterior (e guarda o atual como anterior, para poder voltar de novo).
export async function voltarTom(pasta) {
  const antes = await lerTexto(anterior(pasta));
  if (antes === null) throw Object.assign(new Error('Não há versão anterior do tom de voz.'), { status: 404 });
  const atual = await lerTexto(arquivo(pasta));
  await writeFile(arquivo(pasta) + '.tmp', antes, 'utf8');
  await rename(arquivo(pasta) + '.tmp', arquivo(pasta));
  if (atual === null) await rm(anterior(pasta), { force: true });
  else await writeFile(anterior(pasta), atual, 'utf8');
  return situacaoTom(pasta);
}
