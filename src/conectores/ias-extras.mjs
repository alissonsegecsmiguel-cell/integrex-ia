// IAs extras de dados/ias.json (tarefa 06): entram na mesma lista de conectores, então funcionam em regras, modos e uso
// sem código novo na tela. Paga por uso nasce desligada; ligar exige aceitar o custo e um teto de pedidos por dia.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { criarApiCompativel, validarIa } from './api-compativel.mjs';

export function criarIasExtras({ pastaDados, conectores, buscar, ambiente = process.env, problema, ocupado = () => false }) {
  const arquivo = join(pastaDados, 'ias.json');
  const lerLista = async () => { try { const lista = JSON.parse(await readFile(arquivo, 'utf8')); return Array.isArray(lista) ? lista : []; } catch { return []; } };
  const gravarLista = lista => writeFile(arquivo, JSON.stringify(lista, null, 2) + '\n');
  const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  // Teto diário contado no próprio computador.
  async function contarPedido(ia) {
    if (!ia.pago) return true;
    const caminho = join(pastaDados, 'ias-uso.json');
    let uso; try { uso = JSON.parse(await readFile(caminho, 'utf8')); } catch { uso = {}; }
    if (uso.data !== hoje()) uso = { data: hoje(), contagem: {} };
    const atual = uso.contagem[ia.id] ?? 0;
    if (!ia.limiteDiario || atual >= ia.limiteDiario) return false;
    uso.contagem[ia.id] = atual + 1;
    await writeFile(caminho, JSON.stringify(uso));
    return true;
  }
  const criar = definicao => criarApiCompativel(definicao, { buscar, ambiente, contarPedido });
  const remover = id => { const indice = conectores.findIndex(conector => conector.id === id); if (indice >= 0) conectores.splice(indice, 1); };

  return {
    // Na abertura: só as ligadas entram. Definição inválida fica de fora, sem derrubar o sistema.
    async carregar() {
      for (const definicao of await lerLista()) {
        try { const ia = validarIa(definicao); if (ia.ligado && !conectores.some(conector => conector.id === ia.id) && (!ia.pago || ia.limiteDiario)) conectores.push(criar(definicao)); } catch {}
      }
    },
    async listar() {
      return (await lerLista()).map(definicao => {
        try { const ia = validarIa(definicao); return { id: ia.id, nome: ia.nome, modelo: ia.modelo, servidor: new URL(ia.endereco).host, local: ia.local, pago: ia.pago, ligado: ia.ligado, limiteDiario: ia.limiteDiario, chaveConfigurada: ia.local ? null : Boolean(ambiente[ia.variavelChave]) }; }
        catch (erro) { return { id: String(definicao?.id ?? '?'), nome: String(definicao?.nome ?? 'IA'), invalida: erro.message }; }
      });
    },
    async ligar({ id, aceitoCusto, limiteDiario }) {
      if (ocupado()) throw problema(409, 'Aguarde o pedido atual terminar.');
      const lista = await lerLista();
      const definicao = lista.find(item => item?.id === id);
      if (!definicao) throw problema(404, 'IA não encontrada em dados/ias.json.');
      const ia = validarIa(definicao);
      if (ia.pago) {
        if (aceitoCusto !== true) throw problema(400, 'Esta IA cobra por uso, fora dos planos. Confirme que aceita o custo.');
        if (!Number.isInteger(limiteDiario) || limiteDiario < 1 || limiteDiario > 1000) throw problema(400, 'Informe um teto de 1 a 1.000 pedidos por dia.');
        definicao.limiteDiario = limiteDiario;
      }
      definicao.ligado = true;
      await gravarLista(lista);
      remover(id); conectores.push(criar(definicao));
      return this.listar();
    },
    async desligar({ id }) {
      if (ocupado()) throw problema(409, 'Aguarde o pedido atual terminar.');
      const lista = await lerLista();
      const definicao = lista.find(item => item?.id === id);
      if (!definicao) throw problema(404, 'IA não encontrada.');
      definicao.ligado = false;
      await gravarLista(lista);
      remover(id);
      return this.listar();
    },
    async testar({ id }) {
      const definicao = (await lerLista()).find(item => item?.id === id);
      if (!definicao) throw problema(404, 'IA não encontrada.');
      return criar(definicao).testar();
    }
  };
}
