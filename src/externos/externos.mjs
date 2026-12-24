// Entrada para agentes de fora (tarefa 07). Desligada por padrão, só em 127.0.0.1, senha por agente guardada como hash,
// limite diário, um pedido por vez, modos de uma chamada e pausa automática com uso baixo ou ilegível.
// O agente de fora não lê conversas, configurações nem a lista de agentes pessoais.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { escolherConector } from '../regras.mjs';

const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const gerarHash = senha => { const sal = randomBytes(16).toString('hex'); return 'scrypt:' + sal + ':' + scryptSync(senha, sal, 32).toString('hex'); };
const conferirHash = (senha, guardado) => { const [, sal, hash] = String(guardado).split(':'); if (!sal || !hash) return false; const calculado = scryptSync(senha, sal, 32); const esperado = Buffer.from(hash, 'hex'); return esperado.length === calculado.length && timingSafeEqual(calculado, esperado); };

export function criarExternos({ pastaDados, dados, conectores, pedidos, problema }) {
  const arquivo = join(pastaDados, 'externos.json');
  const ler = async () => { try { return JSON.parse(await readFile(arquivo, 'utf8')); } catch { return { ligado: false, agentes: [], registro: [], uso: {} }; } };
  const gravar = valor => writeFile(arquivo, JSON.stringify(valor, null, 2));
  const publico = config => {
    const uso = config.uso?.data === hoje() ? config.uso.contagem : {};
    return { ligado: config.ligado, agentes: config.agentes.map(agente => ({ id: agente.id, nome: agente.nome, limiteDiario: agente.limiteDiario, usadosHoje: uso[agente.id] ?? 0 })), registro: config.registro.slice(0, 100) };
  };

  return {
    async estado() { return publico(await ler()); },
    async ligar(ligado) { const config = await ler(); config.ligado = ligado === true; await gravar(config); return publico(config); },
    // A senha aparece uma vez só; fica guardada apenas como hash.
    async criarAgente({ nome, limiteDiario = 20 }) {
      if (typeof nome !== 'string' || !nome.trim() || nome.length > 40) throw problema(400, 'Nome do agente inválido.');
      if (!Number.isInteger(limiteDiario) || limiteDiario < 1 || limiteDiario > 500) throw problema(400, 'Limite por dia inválido. Use de 1 a 500.');
      const config = await ler();
      if (config.agentes.length >= 20) throw problema(400, 'Até 20 agentes de fora.');
      const senha = 'ix_' + randomBytes(24).toString('base64url');
      const agente = { id: randomBytes(6).toString('hex'), nome: nome.trim(), limiteDiario, hash: gerarHash(senha), criadoEm: new Date().toISOString() };
      config.agentes.push(agente); await gravar(config);
      return { ...publico(config), senha, agente: agente.id };
    },
    async removerAgente(id) { const config = await ler(); config.agentes = config.agentes.filter(agente => agente.id !== id); await gravar(config); return publico(config); },

    // Pedido de um agente de fora. Toda recusa acontece antes de chamar qualquer IA.
    async perguntar({ cabecalhos, corpo }) {
      const config = await ler();
      if (!config.ligado) throw problema(403, 'A entrada para agentes de fora está desligada. Ligue no INTEGREX.IA, em Configurações → Agentes de fora.');
      if (cabecalhos['x-integrex-origem']) throw problema(508, 'Pedido recusado: ele nasceu dentro do INTEGREX.IA e voltaria para ele (volta infinita).');
      const senha = /^Bearer (\S+)$/.exec(cabecalhos.authorization ?? '')?.[1];
      if (!senha) throw problema(401, 'Informe a senha do agente no cabeçalho Authorization: Bearer <senha>.');
      const agente = config.agentes.find(item => conferirHash(senha, item.hash));
      if (!agente) throw problema(401, 'Senha de agente inválida.');
      if (typeof corpo?.pedido !== 'string' || !corpo.pedido.trim() || corpo.pedido.length > 20_000) throw problema(400, 'Pedido inválido: envie "pedido" com até 20.000 caracteres.');
      const modo = corpo.modo ?? 'automatico';
      if (!(modo === 'automatico' || /^ia:[a-z0-9-]+$/.test(modo))) throw problema(400, 'Modo não permitido para agentes de fora: use Automático ou uma IA (modos de uma chamada só).');
      if (config.uso?.data !== hoje()) config.uso = { data: hoje(), contagem: {} };
      if ((config.uso.contagem[agente.id] ?? 0) >= agente.limiteDiario) throw problema(429, `Limite de ${agente.limiteDiario} pedidos por dia deste agente atingido. Volta amanhã.`);
      if (pedidos.size) throw problema(409, 'Há um pedido em andamento no INTEGREX.IA. Tente de novo em instantes.');
      const lista = conectores.filter(conector => !['api'].includes(conector.tipo));
      const agentePessoal = corpo.agente ? await dados.ler('agentes', String(corpo.agente)).catch(() => null) : null;
      const escolha = modo.startsWith('ia:') ? { id: modo.slice(3), motivo: 'IA escolhida pelo agente de fora' } : agentePessoal && lista.some(conector => conector.id === agentePessoal.ia) ? { id: agentePessoal.ia, motivo: 'pelo agente ' + agentePessoal.nome } : escolherConector(corpo.pedido, await dados.ler('regras'), lista, null);
      const conector = lista.find(item => item.id === escolha.id);
      if (!conector) throw problema(400, 'IA não encontrada.');
      // Pausa automática: uso restante abaixo de 20% ou ilegível. IA local não tem limite de plano.
      if (conector.tipo !== 'local') {
        const uso = conector.usoAtual?.();
        if (!Number.isFinite(uso?.restantePercentual)) throw problema(429, `Pausado: o uso restante de ${conector.nome} não pôde ser lido. Abra o INTEGREX.IA para atualizar o uso.`);
        if (uso.restantePercentual < 20) throw problema(429, `Pausado: ${conector.nome} está com menos de 20% de uso restante.`);
      }
      config.uso.contagem[agente.id] = (config.uso.contagem[agente.id] ?? 0) + 1;
      await gravar(config);
      const id = 'externo-' + randomBytes(6).toString('hex');
      const controlador = new AbortController();
      pedidos.set(id, controlador);
      let final = null; let tokens = null; let falha = null;
      try {
        for await (const evento of conector.responder({ instrucoes: agentePessoal?.instrucoes ?? '', mensagens: [{ papel: 'usuario', texto: corpo.pedido }], esforco: 'economico', sinal: AbortSignal.any([controlador.signal, AbortSignal.timeout(300_000)]) })) {
          if (evento.tipo === 'final') { final = evento.texto; tokens = evento.tokens ?? null; }
          if (evento.tipo === 'erro') falha = evento.erro;
        }
      } finally { pedidos.delete(id); }
      const registro = { agente: agente.nome, em: new Date().toISOString(), ia: conector.nome, modo, tokens, situacao: final ? 'respondido' : 'erro' };
      const atual = await ler(); atual.registro = [registro, ...(atual.registro ?? [])].slice(0, 200); atual.uso = config.uso; await gravar(atual);
      if (!final) throw problema(502, (falha?.mensagem ?? 'A IA não respondeu.'));
      return { resposta: final, ia: conector.nome, regra: escolha.motivo, tokens };
    }
  };
}
