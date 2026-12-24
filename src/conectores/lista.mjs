import { criarClaude } from './claude.mjs';
import { criarCodex } from './codex.mjs';

export const conectores = [criarClaude(), criarCodex()];

export function modosDisponiveis(lista) {
  return [
    { id: 'automatico', nome: 'Automático', chamadas: 1 },
    ...lista.map(conector => ({ id: `ia:${conector.id}`, nome: conector.nome, chamadas: 1 })),
    ...(lista.length >= 2 ? [{ id: 'comparar', nome: 'Os dois', chamadas: 2 }, { id: 'revisar', nome: 'Um faz, o outro revisa', chamadas: 3 }] : [])
  ];
}
