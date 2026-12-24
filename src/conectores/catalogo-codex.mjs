import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { executar } from '../processos.mjs';
import { gravarAtomico } from '../dados.mjs';
import { comPastaVazia } from './comum.mjs';
import { erroPadrao } from '../erros.mjs';

export const pastaDadosCodex = fileURLToPath(new URL('../../dados/', import.meta.url));
export const modelosCodex = { economico: 'gpt-6-luna', caprichado: 'gpt-6.2-sol' };

export function modelosPorEsforco(configurados) {
  if (typeof configurados === 'string') return { economico: configurados, caprichado: configurados };
  return Object.fromEntries(Object.entries(modelosCodex).map(([esforco, modelo]) => [esforco, configurados?.[esforco] ?? modelo]));
}

export function versaoCompativel(versao) {
  const partes = /\b(\d+)\.(\d+)\.(\d+)\b/.exec(versao);
  return Boolean(partes && (Number(partes[1]) > 0 || Number(partes[2]) >= 180));
}

export function ajustarCatalogo(catalogo, modelos) {
  if (!Array.isArray(catalogo?.models)) throw new Error('Catálogo do Codex inválido. Confira o programa oficial.');
  const selecionados = [...new Set(modelos)].sort().map(slug => {
    const modelo = catalogo.models.find(item => item.slug === slug);
    if (!modelo) throw Object.assign(new Error('Modelo ausente do catálogo do programa.'), { erro: erroPadrao('modelo_indisponivel') });
    // Sem ferramentas experimentais (perguntar ao usuário, relógio, busca) nem busca de ferramentas: o chat não usa e cada uma pesa no envio.
    return { ...modelo, tool_mode: null, apply_patch_tool_type: null, experimental_supported_tools: [], supports_search_tool: false };
  });
  return { models: selecionados };
}

export async function prepararCatalogoCodex({ programa, versao, modelos, pastaDados = pastaDadosCodex, sinal, executarPrograma = executar }) {
  const arquivo = join(pastaDados, 'codex-catalogo.json');
  const nomes = [...new Set(modelos)].sort();
  try {
    const existente = JSON.parse(await readFile(arquivo, 'utf8'));
    if (existente?.integrex?.versao === versao && Array.isArray(existente.models) && existente.models.every(modelo => modelo && typeof modelo.slug === 'string' && modelo.tool_mode === null && modelo.apply_patch_tool_type === null && Array.isArray(modelo.experimental_supported_tools) && modelo.experimental_supported_tools.length === 0 && modelo.supports_search_tool === false) && JSON.stringify(existente.models.map(modelo => modelo.slug).sort()) === JSON.stringify(nomes)) return arquivo;
  } catch (erro) { if (erro.code !== 'ENOENT' && !(erro instanceof SyntaxError)) throw erro; }
  const resultado = await comPastaVazia(pasta => executarPrograma(programa, ['debug', 'models', '--bundled'], { cwd: pasta, tempoMs: 10_000, sinal }));
  if (resultado.codigo !== 0 || resultado.motivo) throw Object.assign(new Error('Não foi possível preparar o catálogo do Codex.'), { erro: erroPadrao(resultado.motivo ?? 'falha_processo'), diagnostico: resultado.stderr });
  const catalogo = ajustarCatalogo(JSON.parse(resultado.stdout), nomes);
  await gravarAtomico(arquivo, JSON.stringify({ ...catalogo, integrex: { versao } }, null, 2));
  return arquivo;
}
