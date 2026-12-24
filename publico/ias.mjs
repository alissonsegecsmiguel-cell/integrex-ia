// Tela "Outras IAs" (tarefa 06): lista de dados/ias.json com ligar, desligar e testar. Carregada só ao abrir.
import { nodo, textoBotao, avisar, dialogo, campo } from './ui.mjs';

export async function abrirIas({ api, origem }) {
  const { corpo } = dialogo('Outras IAs', origem, 'ix-uso-painel');
  const falha = nodo('p', 'ix-aviso ix-aviso--erro'); falha.hidden = true; falha.setAttribute('role', 'alert');
  const mostrarFalha = problema => { falha.textContent = problema.message; falha.hidden = false; };
  // Ao ligar ou desligar, a tela recarrega para a IA entrar ou sair dos modos.
  const recarregar = mensagem => { avisar(mensagem); setTimeout(() => location.reload(), 600); };

  function confirmarCusto(ia) {
    const { caixa, corpo: confirmacao } = dialogo('Ligar ' + ia.nome);
    const teto = campo('Teto de pedidos por dia (1 a 1.000)', 'number', '20'); teto.controle.min = '1'; teto.controle.max = '1000';
    const erroLocal = nodo('p', 'ix-aviso ix-aviso--erro'); erroLocal.hidden = true;
    confirmacao.append(nodo('p', 'ix-aviso', ia.nome + ' cobra por uso, fora dos planos do Claude e do ChatGPT. Cada pedido gasta da sua conta nesse serviço. O INTEGREX.IA para de enviar quando o teto do dia é atingido.'), teto.grupo, erroLocal,
      textoBotao('Aceito o custo e quero ligar', async () => {
        try { await api('ias/ligar', 'POST', { id: ia.id, aceitoCusto: true, limiteDiario: Number(teto.controle.value) }); caixa.close(); recarregar(ia.nome + ' ligada.'); }
        catch (problema) { erroLocal.textContent = problema.message; erroLocal.hidden = false; }
      }), textoBotao('Cancelar', () => caixa.close()));
  }

  function desenhar(lista) {
    const itens = lista.map(ia => {
      const bloco = nodo('div', 'ix-email-item');
      bloco.append(nodo('p', '', ia.nome + (ia.ligado ? ' · ligada' : ' · desligada')));
      const info = nodo('ul', 'ix-dev-info');
      if (ia.invalida) { const linha = nodo('li', '', 'Configuração inválida em dados/ias.json: ' + ia.invalida); linha.dataset.nivel = 'erro'; info.append(linha); }
      else {
        info.append(nodo('li', '', (ia.local ? 'No computador, sem custo' : 'Cobrança por uso, fora dos planos') + ' · ' + ia.servidor + ' · modelo ' + ia.modelo + (ia.limiteDiario ? ' · teto de ' + ia.limiteDiario + ' por dia' : '')));
        if (ia.pago && !ia.chaveConfigurada) { const linha = nodo('li', '', 'Chave não encontrada nas variáveis de ambiente do Windows.'); linha.dataset.nivel = 'atencao'; info.append(linha); }
      }
      const acoes = nodo('div', 'ix-dev-acoes');
      if (!ia.invalida) {
        acoes.append(textoBotao('Testar', async alvo => { alvo.disabled = true; try { const resultado = await api('ias/testar', 'POST', { id: ia.id }); avisar(resultado.mensagem); } catch (problema) { mostrarFalha(problema); } finally { alvo.disabled = false; } }));
        acoes.append(ia.ligado ? textoBotao('Desligar', async () => { try { await api('ias/desligar', 'POST', { id: ia.id }); recarregar(ia.nome + ' desligada.'); } catch (problema) { mostrarFalha(problema); } })
          : textoBotao('Ligar', async () => { if (ia.pago) return confirmarCusto(ia); try { await api('ias/ligar', 'POST', { id: ia.id }); recarregar(ia.nome + ' ligada.'); } catch (problema) { mostrarFalha(problema); } }));
      }
      bloco.append(info, acoes); return bloco;
    });
    corpo.replaceChildren(nodo('p', '', 'IAs extras ficam em dados/ias.json. A chave de um serviço pago fica só numa variável de ambiente do Windows; o arquivo guarda o nome dela, nunca o valor. O passo a passo está em docs/CONECTORES.md.'), falha, ...(itens.length ? itens : [nodo('p', 'ix-secundario', 'Nenhuma IA extra em dados/ias.json.')]));
  }
  try { desenhar(await api('ias')); } catch (problema) { mostrarFalha(problema); corpo.append(falha); }
}
