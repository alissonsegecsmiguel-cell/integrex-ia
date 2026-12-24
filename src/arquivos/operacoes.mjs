// Criar e organizar arquivos nas pastas liberadas. A IA só devolve conteúdo ou plano em formato fixo; o sistema confere,
// registra em dados/operacoes/ ANTES de mexer e grava ou move. Não existe função de apagar arquivo do Alisson.
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, writeFile, access } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { nomeValido, resolverDentro, dentro } from './pastas.mjs';
import { escreverXlsx, lerAbasDoTexto } from '../visualizar/xlsx.mjs';

export const extensoesPermitidas = ['md', 'txt', 'html', 'csv', 'json', 'pdf', 'xlsx'];
const existe = caminho => access(caminho).then(() => true, () => false);

// Formato fixo para criar: "=== ARQUIVO: nome.ext | PASTA: caminho ===" ... "=== FIM ===". Até 20 arquivos.
export function lerArquivosDaResposta(texto) {
  const arquivos = [];
  const padrao = /^===\s*ARQUIVO:\s*(.+?)\s*(?:\|\s*PASTA:\s*(.*?)\s*)?===\s*\r?\n([\s\S]*?)\r?\n===\s*FIM\s*===/gim;
  for (const item of String(texto).matchAll(padrao)) arquivos.push({ nome: item[1].trim(), pasta: (item[2] ?? '').trim(), conteudo: item[3] });
  if (arquivos.length > 20) throw Object.assign(new Error('Até 20 arquivos por resposta.'), { status: 400 });
  return arquivos;
}

// CSV que abre certo no Excel em português: ponto e vírgula, UTF-8 com BOM e sem fórmula em célula que começa com = + - @.
export function csvParaExcel(texto) {
  const linhas = String(texto).replace(/^﻿/, '').split(/\r?\n/).filter((linha, indice, todas) => linha.length || indice < todas.length - 1);
  const separador = linhas.some(linha => linha.includes(';')) ? ';' : ',';
  const ler = linha => { const celulas = []; let atual = ''; let aspas = false; for (let i = 0; i < linha.length; i++) { const c = linha[i]; if (aspas) { if (c === '"' && linha[i + 1] === '"') { atual += '"'; i++; } else if (c === '"') aspas = false; else atual += c; } else if (c === '"') aspas = true; else if (c === separador) { celulas.push(atual); atual = ''; } else atual += c; } celulas.push(atual); return celulas; };
  const proteger = celula => { let valor = /^[=+\-@\t\r]/.test(celula) ? "'" + celula : celula; return /[;"\n]/.test(valor) ? '"' + valor.replace(/"/g, '""') + '"' : valor; };
  return '﻿' + linhas.map(linha => ler(linha).map(proteger).join(';')).join('\r\n') + '\r\n';
}

async function nomeLivre(pasta, nome) {
  const { name, ext } = /^(?<name>.*?)(?<ext>\.[^.]+)?$/.exec(nome).groups;
  for (let numero = 1; numero <= 1000; numero++) {
    const candidato = numero === 1 ? nome : `${name} (${numero})${ext ?? ''}`;
    if (!await existe(join(pasta, candidato))) return candidato;
  }
  throw new Error('Não há nome livre para ' + nome);
}

const marca = async caminho => { const info = await stat(caminho); return { tamanho: info.size, alterado: Math.floor(info.mtimeMs) }; };

export function criarRegistro(pastaDados) {
  const pasta = join(pastaDados, 'operacoes');
  return {
    async gravar(operacao) { await mkdir(pasta, { recursive: true }); await writeFile(join(pasta, operacao.id + '.json'), JSON.stringify(operacao, null, 2)); return operacao; },
    async ler(id) { if (!/^[a-f0-9-]{36}$/.test(id)) throw Object.assign(new Error('Operação inválida.'), { status: 400 }); return JSON.parse(await readFile(join(pasta, id + '.json'), 'utf8')); },
    async recentes(limite = 10) { try { const nomes = await readdir(pasta); const lista = await Promise.all(nomes.filter(nome => nome.endsWith('.json')).map(nome => readFile(join(pasta, nome), 'utf8').then(JSON.parse).catch(() => null))); return lista.filter(Boolean).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm)).slice(0, limite).map(({ id, tipo, estado, criadaEm }) => ({ id, tipo, estado, criadaEm })); } catch { return []; } },
    async pendentes() { try { const nomes = await readdir(pasta); const lista = await Promise.all(nomes.filter(nome => nome.endsWith('.json')).map(nome => readFile(join(pasta, nome), 'utf8').then(JSON.parse).catch(() => null))); return lista.filter(item => item?.estado === 'em andamento'); } catch { return []; } }
  };
}

// Cria arquivos direto, sem confirmação, sem sobrescrever (nome repetido ganha número).
// Conteúdo final de cada formato: CSV para Excel, XLSX gerado sem biblioteca e PDF impresso pelo Edge sem janela (injetado).
async function conteudoFinal(item, conversores) {
  if (item.extensao === 'csv') return csvParaExcel(item.conteudo);
  if (item.extensao === 'xlsx') return escreverXlsx(lerAbasDoTexto(item.conteudo));
  if (item.extensao === 'pdf') { if (!conversores.pdf) throw Object.assign(new Error('Criar PDF não está disponível agora.'), { status: 503 }); return conversores.pdf(item.conteudo, item.nome.replace(/\.pdf$/i, '')); }
  return item.conteudo;
}

// substituir: caminho do arquivo aberto no painel. A versão anterior é guardada ao lado ("nome (anterior).ext") e volta no Desfazer.
export async function criarArquivos({ arquivos, liberadas, pastaPadrao, registro, nomesDePastas = {}, proibidas, conversores = {}, substituir = null }) {
  if (!arquivos.length) throw Object.assign(new Error('A resposta não trouxe nenhum arquivo no formato combinado.'), { status: 400 });
  if (substituir) {
    const alvo = await resolverDentro(liberadas, substituir, proibidas);
    if (!await existe(alvo)) throw Object.assign(new Error('O arquivo aberto não existe mais.'), { status: 404 });
    const arquivo = arquivos[0];
    const item = { ...arquivo, nome: basename(alvo), pasta: dirname(alvo), extensao: extname(alvo).slice(1).toLowerCase() };
    const conteudo = await conteudoFinal(item, conversores);
    const { name, ext } = /^(?<name>.*?)(?<ext>\.[^.]+)?$/.exec(item.nome).groups;
    const anterior = join(item.pasta, await nomeLivre(item.pasta, `${name} (anterior)${ext ?? ''}`));
    const operacao = { id: randomUUID(), tipo: 'criar', estado: 'em andamento', criadaEm: new Date().toISOString(), itens: [{ pasta: item.pasta, nome: item.nome, destino: alvo, anterior, estado: 'pendente' }] };
    await registro.gravar(operacao);
    await rename(alvo, anterior);
    await writeFile(alvo, conteudo, { flag: 'wx' });
    Object.assign(operacao.itens[0], { estado: 'feito', ...await marca(alvo) });
    operacao.estado = 'concluida';
    await registro.gravar(operacao);
    return operacao;
  }
  const planejados = [];
  for (const arquivo of arquivos) {
    const extensao = extname(arquivo.nome).slice(1).toLowerCase();
    if (!extensoesPermitidas.includes(extensao)) throw Object.assign(new Error(`Formato .${extensao || '?'} não permitido. Use .md, .txt, .html, .csv, .json, .pdf ou .xlsx; programas só pelo Dev, dentro de projeto.`), { status: 400 });
    if (!nomeValido(arquivo.nome)) throw Object.assign(new Error(`Nome inválido no Windows: ${arquivo.nome}`), { status: 400 });
    let base = pastaPadrao;
    let resto = arquivo.pasta;
    const primeiro = resto.split(/[\\/]/)[0];
    if (/^[a-z]:[\\/]/i.test(resto)) { base = ''; }
    else if (primeiro && nomesDePastas[primeiro.toLowerCase()]) { base = nomesDePastas[primeiro.toLowerCase()]; resto = resto.split(/[\\/]/).slice(1).join(sep); }
    const pasta = await resolverDentro(liberadas, base ? join(base, resto) : resto, proibidas);
    planejados.push({ ...arquivo, pasta, extensao, final: await conteudoFinal({ ...arquivo, extensao }, conversores) });
  }
  const operacao = { id: randomUUID(), tipo: 'criar', estado: 'em andamento', criadaEm: new Date().toISOString(), itens: planejados.map(item => ({ pasta: item.pasta, nome: item.nome, estado: 'pendente' })) };
  await registro.gravar(operacao);
  for (const [indice, item] of planejados.entries()) {
    await mkdir(item.pasta, { recursive: true });
    const nome = await nomeLivre(item.pasta, item.nome);
    const destino = join(item.pasta, nome);
    await writeFile(destino, item.final, { flag: 'wx' });
    Object.assign(operacao.itens[indice], { destino, nome, estado: 'feito', ...await marca(destino) });
    await registro.gravar(operacao);
  }
  operacao.estado = 'concluida';
  await registro.gravar(operacao);
  return operacao;
}

// Lista o que vai para a IA: só nome, extensão, tamanho e data (nunca o conteúdo). Até 500 itens.
const pareceProjeto = async pasta => { for (const marcaProjeto of ['.git', 'node_modules', 'package.json', 'pyproject.toml', '.sln', 'Cargo.toml']) if (await existe(join(pasta, marcaProjeto))) return true; return false; };
export async function listarParaOrganizar(pasta, limite = 500) {
  const itens = [];
  for (const entrada of await readdir(pasta, { withFileTypes: true })) {
    if (itens.length >= limite) break;
    const caminho = join(pasta, entrada.name);
    let info;
    try { info = await stat(caminho); } catch { continue; }
    itens.push({ nome: entrada.name, tipo: entrada.isDirectory() ? 'pasta' : 'arquivo', extensao: entrada.isDirectory() ? '' : extname(entrada.name).slice(1).toLowerCase(), tamanho: info.size, data: info.mtime.toISOString().slice(0, 10), projeto: entrada.isDirectory() ? await pareceProjeto(caminho) : false });
  }
  return itens;
}

export function pastaSincronizada(pasta) { return /[\\/](OneDrive|Google Drive|GoogleDrive|Meu Drive|My Drive|Dropbox|iCloudDrive)([\\/ -]|$)/i.test(pasta); }

// Plano em formato fixo: uma linha "nome original -> PASTA/SUBPASTA" dentro de "=== PLANO ===" ... "=== FIM ===".
export function lerPlano(texto) {
  const bloco = /===\s*PLANO\s*===\s*\r?\n([\s\S]*?)\r?\n===\s*FIM\s*===/i.exec(String(texto));
  if (!bloco) throw Object.assign(new Error('A resposta não trouxe um plano no formato combinado.'), { status: 400 });
  return bloco[1].split(/\r?\n/).map(linha => linha.trim()).filter(Boolean).map(linha => { const [origem, destino] = linha.split(/\s*->\s*/); return { origem: origem?.trim(), destino: destino?.trim().replace(/^[\\/]+|[\\/]+$/g, '') }; });
}

// Confere o plano: cada item existe, aparece uma vez, o destino fica dentro da pasta e não há dois iguais no mesmo destino.
export function validarPlano(itens, plano) {
  const nomes = new Set(itens.map(item => item.nome));
  const vistos = new Set(); const destinos = new Set(); const problemas = [];
  for (const linha of plano) {
    if (!linha.origem || !linha.destino) { problemas.push('linha incompleta no plano'); continue; }
    if (!nomes.has(linha.origem)) { problemas.push(`arquivo que não existe na pasta: ${linha.origem}`); continue; }
    if (vistos.has(linha.origem)) { problemas.push(`arquivo repetido no plano: ${linha.origem}`); continue; }
    vistos.add(linha.origem);
    const partes = linha.destino.split(/[\\/]/).filter(Boolean);
    if (!partes.length || partes.length > 3 || partes.some(parte => !nomeValido(parte))) { problemas.push(`destino inválido: ${linha.destino}`); continue; }
    const chave = (partes.join('/') + '/' + linha.origem).toLowerCase();
    if (destinos.has(chave)) { problemas.push(`dois itens com o mesmo destino: ${linha.origem}`); continue; }
    destinos.add(chave);
  }
  if (problemas.length) throw Object.assign(new Error('Plano recusado: ' + problemas.slice(0, 5).join('; ') + '.'), { status: 422, problemas });
  return plano.map(linha => ({ ...linha, destino: linha.destino.split(/[\\/]/).filter(Boolean).join(sep) }));
}

// Move conforme o plano. Arquivo aberto ou protegido é pulado e listado. Registro antes de cada movimento.
export async function organizar({ pasta, plano, registro, liberadas, proibidas }) {
  const base = await resolverDentro(liberadas, pasta, proibidas);
  const operacao = { id: randomUUID(), tipo: 'organizar', estado: 'em andamento', pasta: base, criadaEm: new Date().toISOString(), itens: plano.map(linha => ({ origem: join(base, linha.origem), destino: join(base, linha.destino, linha.origem), estado: 'pendente' })) };
  await registro.gravar(operacao);
  const pulados = [];
  for (const item of operacao.itens) {
    try {
      if (!dentro(base, item.destino)) throw new Error('fora da pasta');
      await mkdir(dirname(item.destino), { recursive: true });
      if (await existe(item.destino)) { item.estado = 'pulado'; item.motivo = 'já existe no destino'; pulados.push(item); continue; }
      await rename(item.origem, item.destino);
      Object.assign(item, { estado: 'feito', ...await marca(item.destino) });
    } catch (erro) { item.estado = 'pulado'; item.motivo = ['EBUSY', 'EPERM', 'EACCES'].includes(erro.code) ? 'aberto ou protegido' : erro.code === 'ENOENT' ? 'não encontrado' : 'não foi possível mover'; pulados.push(item); }
    await registro.gravar(operacao);
  }
  operacao.estado = 'concluida';
  await registro.gravar(operacao);
  return { ...operacao, pulados };
}

// Terminar uma operação interrompida: move o que ficou pendente. Criação pela metade não é refeita (o conteúdo não fica guardado).
export async function terminar({ operacao, registro }) {
  const resultado = { feitos: 0, pulados: [] };
  for (const item of operacao.itens) {
    if (item.estado !== 'pendente') continue;
    if (operacao.tipo !== 'organizar') { item.estado = 'cancelado'; continue; }
    try {
      if (await existe(item.destino)) throw Object.assign(new Error(), { code: 'EEXIST' });
      await mkdir(dirname(item.destino), { recursive: true });
      await rename(item.origem, item.destino);
      Object.assign(item, { estado: 'feito', ...await marca(item.destino) }); resultado.feitos++;
    } catch (erro) { item.estado = 'pulado'; resultado.pulados.push({ arquivo: item.origem, motivo: erro.code === 'ENOENT' ? 'não encontrado' : 'não foi possível mover' }); }
    await registro.gravar(operacao);
  }
  operacao.estado = 'concluida';
  await registro.gravar(operacao);
  return resultado;
}

// Desfazer: devolve ao lugar só o que não mudou desde a operação. Arquivo criado vai para a Lixeira (função injetada).
export async function desfazer({ operacao, registro, paraLixeira }) {
  const resultado = { desfeitos: 0, mantidos: [] };
  for (const item of [...operacao.itens].reverse()) {
    if (item.estado !== 'feito') continue;
    const atual = item.destino;
    try {
      const agora = await marca(atual);
      if (agora.tamanho !== item.tamanho || agora.alterado !== item.alterado) { resultado.mantidos.push({ arquivo: atual, motivo: 'mudou depois da operação' }); continue; }
      if (operacao.tipo === 'criar') {
        await paraLixeira(atual);
        if (item.anterior && await existe(item.anterior) && !await existe(atual)) await rename(item.anterior, atual);
      }
      else {
        if (await existe(item.origem)) { resultado.mantidos.push({ arquivo: atual, motivo: 'já existe outro arquivo no lugar original' }); continue; }
        await mkdir(dirname(item.origem), { recursive: true });
        await rename(atual, item.origem);
      }
      item.estado = 'desfeito'; resultado.desfeitos++;
    } catch { resultado.mantidos.push({ arquivo: atual, motivo: 'não encontrado ou em uso' }); }
  }
  operacao.estado = resultado.mantidos.length ? 'desfeita em parte' : 'desfeita';
  await registro.gravar(operacao);
  return resultado;
}

export { basename, relative, resolve };
