// Pastas liberadas para criar e organizar arquivos. Caminho real conferido antes de cada operação.
// A IA nunca recebe acesso ao disco: quem grava, cria e move é o INTEGREX.IA.
import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raizSistema = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const dentro = (base, alvo) => { const caminho = relative(base.toLowerCase(), alvo.toLowerCase()); return caminho === '' || (!!caminho && !caminho.startsWith('..') && !isAbsolute(caminho)); };

// Nunca liberadas, mesmo que peçam: sistema, programas, AppData, raiz de disco, perfis, chaves, o próprio INTEGREX.IA e os dados do Claude e do Codex.
export function pastasProibidas(ambiente = process.env) {
  const perfil = ambiente.USERPROFILE ?? '';
  return [ambiente.SystemRoot ?? 'C:\\Windows', ambiente.ProgramFiles, ambiente['ProgramFiles(x86)'], ambiente.ProgramData, ambiente.APPDATA, ambiente.LOCALAPPDATA,
    perfil && join(perfil, 'AppData'), perfil && join(perfil, '.ssh'), perfil && join(perfil, '.gnupg'), perfil && join(perfil, '.claude'), perfil && join(perfil, '.codex'), perfil && join(perfil, '.aws'), perfil && join(perfil, '.config'),
    raizSistema].filter(Boolean).map(caminho => resolve(caminho));
}
const nomeSensivel = /(^|[\\/])(\.ssh|\.gnupg|\.aws|\.claude|\.codex|senhas?|passwords?|chaves?|keys?|credenciais|credentials|login|cookies)([\\/]|$)/i;

export function motivoProibido(caminho, proibidas = pastasProibidas()) {
  const alvo = resolve(caminho);
  if (parse(alvo).root.toLowerCase() === alvo.toLowerCase() || parse(alvo).root.toLowerCase() === (alvo + sep).toLowerCase()) return 'raiz de disco';
  const proibida = proibidas.find(pasta => dentro(pasta, alvo) || (pasta === raizSistema && dentro(alvo, pasta)));
  if (proibida === raizSistema && !dentro(raizSistema, alvo)) return 'contém o INTEGREX.IA';
  if (proibida) return proibida === raizSistema ? 'pasta do próprio INTEGREX.IA' : 'pasta de sistema, programa ou dados internos';
  if (nomeSensivel.test(alvo)) return 'pasta de senha, chave ou login';
  return null;
}

// Libera uma pasta escolhida pelo Alisson: precisa existir, ser pasta e não ser proibida (pelo caminho real).
export async function validarLiberacao(caminho, proibidas = pastasProibidas()) {
  if (typeof caminho !== 'string' || !isAbsolute(caminho)) throw Object.assign(new Error('Escolha uma pasta com caminho completo.'), { status: 400 });
  let real;
  try { real = await realpath(caminho); } catch { throw Object.assign(new Error('Pasta não encontrada.'), { status: 404 }); }
  if (!(await stat(real)).isDirectory()) throw Object.assign(new Error('Escolha uma pasta, não um arquivo.'), { status: 400 });
  const motivo = motivoProibido(real, proibidas);
  if (motivo === 'contém o INTEGREX.IA') throw Object.assign(new Error('Esta pasta contém o INTEGREX.IA e não pode ser liberada inteira. Para criar ou mudar projetos, peça ao Dev. Para arquivos, escolha a pasta de um projeto.'), { status: 403 });
  if (motivo) throw Object.assign(new Error(`Essa pasta não pode ser liberada (${motivo}).`), { status: 403 });
  return real;
}

// Resolve um caminho pedido dentro das pastas liberadas. Atalhos, junções e ".." são conferidos pelo caminho real
// do maior trecho que já existe; o resto precisa ter nomes válidos no Windows.
const reservados = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
export function nomeValido(nome) {
  return typeof nome === 'string' && nome.length > 0 && nome.length <= 180 && !/[<>:"/\\|?*\u0000-\u001f]/.test(nome) && !reservados.test(nome) && !/[. ]$/.test(nome) && nome !== '.' && nome !== '..';
}

export async function resolverDentro(liberadas, caminho, proibidas = pastasProibidas()) {
  if (typeof caminho !== 'string' || !caminho.trim()) throw Object.assign(new Error('Caminho vazio.'), { status: 400 });
  const absoluto = resolve(caminho);
  const base = liberadas.find(pasta => dentro(pasta, absoluto));
  if (!base) throw Object.assign(new Error('Essa pasta não está liberada. Libere nas configurações de arquivos.'), { status: 403 });
  const partes = relative(base, absoluto).split(sep).filter(Boolean);
  if (partes.some(parte => !nomeValido(parte))) throw Object.assign(new Error('Nome de pasta ou arquivo inválido no Windows.'), { status: 400 });
  // Caminho real do trecho que existe.
  let existente = base; let indice = 0;
  for (; indice < partes.length; indice++) {
    const proximo = join(existente, partes[indice]);
    try { existente = await realpath(proximo); } catch { break; }
  }
  const real = join(existente, ...partes.slice(indice));
  if (!dentro(await realpath(base), existente) || motivoProibido(real, proibidas)) throw Object.assign(new Error('Esse caminho sai da pasta liberada.'), { status: 403 });
  if (real.length > 250) throw Object.assign(new Error('Caminho longo demais para o Windows. Use nomes mais curtos.'), { status: 400 });
  return real;
}

export { dentro };
