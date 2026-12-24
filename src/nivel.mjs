// Nível automático (tarefa 11h): Econômico ou Caprichado por regras locais, sem gastar IA. Na dúvida, Econômico.
// Regras editáveis em dados/niveis.json (exemplo em exemplos/niveis.json), como as regras de IA.

export const NIVEIS = ['economico', 'caprichado'];
export const nomeNivel = nivel => nivel === 'caprichado' ? 'caprichado' : 'econômico';
const normalizar = texto => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const tem = (texto, palavra) => {
  const expressao = normalizar(palavra).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}_])${expressao}(?![\\p{L}\\p{N}_])`, 'u').test(texto);
};
const achar = (texto, grupos = []) => grupos.find(grupo => (grupo.palavras ?? []).some(palavra => tem(texto, palavra)));

// Tamanho sozinho não decide: em texto longo colado, o pedido costuma estar no começo ou no fim.
export function trechoDoPedido(texto) {
  const bruto = String(texto ?? '');
  return bruto.length > 600 ? bruto.slice(0, 300) + '\n' + bruto.slice(-300) : bruto;
}

export function validarNiveis(regras) {
  const lista = valor => Array.isArray(valor) && valor.length <= 100 && valor.every(item => typeof item === 'string' && item.length <= 80);
  const grupos = valor => Array.isArray(valor) && valor.length <= 50 && valor.every(grupo => grupo && typeof grupo.tipo === 'string' && grupo.tipo.length <= 60 && lista(grupo.palavras));
  if (!regras || !lista(regras.explicito?.caprichado ?? []) || !lista(regras.explicito?.economico ?? []) || !grupos(regras.economico ?? []) || !grupos(regras.caprichado ?? [])) throw new Error('Regras de nível inválidas.');
  const aprendidas = (regras.aprendidas ?? []).filter(item => item && typeof item.tipo === 'string' && (item.nivel == null || NIVEIS.includes(item.nivel))).slice(0, 50);
  return { explicito: { caprichado: regras.explicito?.caprichado ?? [], economico: regras.explicito?.economico ?? [] }, economico: regras.economico ?? [], caprichado: regras.caprichado ?? [], aprendidas };
}

// Devolve { nivel, motivo, tipo }. "tipo" é o tipo de pedido (sem o texto), usado para aprender com as correções.
export function decidirNivel(texto, regras) {
  const trecho = normalizar(trechoDoPedido(texto));
  if ((regras?.explicito?.caprichado ?? []).some(palavra => tem(trecho, palavra))) return { nivel: 'caprichado', motivo: 'você pediu capricho', tipo: achar(trecho, regras.caprichado)?.tipo ?? 'geral' };
  if ((regras?.explicito?.economico ?? []).some(palavra => tem(trecho, palavra))) return { nivel: 'economico', motivo: 'você pediu algo rápido', tipo: achar(trecho, regras.economico)?.tipo ?? 'geral' };
  const simples = achar(trecho, regras?.economico);
  const forte = achar(trecho, regras?.caprichado);
  const tipo = (simples ?? forte)?.tipo ?? 'geral';
  const aprendida = (regras?.aprendidas ?? []).find(item => item.tipo === tipo && item.nivel);
  if (aprendida) return { nivel: aprendida.nivel, motivo: tipo + ', como você preferiu', tipo };
  if (simples) return { nivel: 'economico', motivo: simples.tipo, tipo };
  if (forte) return { nivel: 'caprichado', motivo: forte.tipo, tipo };
  return { nivel: 'economico', motivo: 'pedido simples', tipo };
}

// Perto do fim do limite (mesmo ponto em que o uso fica vermelho): o Automático não gasta no Caprichado.
export const pertoDoFim = uso => ['perto', 'esgotado'].includes(uso?.nivel);
