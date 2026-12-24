// Tela "Tom de voz" (tarefa 11f): edita dados/tom.md. Carregada só ao abrir; vale na mensagem seguinte.
import { nodo, textoBotao, avisar, dialogo } from './ui.mjs';

export async function abrirTom({ api, origem }) {
  const { caixa, corpo } = dialogo('Tom de voz', origem);
  let situacao = await api('tom');
  corpo.append(nodo('p', '', 'Jeito de falar usado nas respostas do chat, na versão final da revisão e no relato do Dev. Não entra em críticas, planos, organização de pastas, triagem de e-mail nem em respostas com formato fixo. O pedido do momento e o agente escolhido valem mais que o tom.'));
  const grupo = nodo('label', 'ix-campo', 'Tom de voz');
  const texto = nodo('textarea');
  texto.rows = 10; texto.value = situacao.texto; texto.placeholder = 'Ex.: Fale de forma próxima e sincera, com frases curtas.';
  grupo.append(texto);
  const contador = nodo('p', 'ix-secundario'); contador.setAttribute('aria-live', 'polite');
  const falha = nodo('p', 'ix-aviso ix-aviso--erro'); falha.hidden = true; falha.setAttribute('role', 'alert');
  const limite = situacao.limite;
  const formatar = numero => numero.toLocaleString('pt-BR');
  const contar = () => {
    const usados = texto.value.trim().length;
    contador.textContent = formatar(usados) + ' de ' + formatar(limite) + ' caracteres' + (usados === 0 ? ' · vazio: as respostas seguem sem tom pessoal' : '');
    falha.hidden = usados <= limite;
    if (usados > limite) falha.textContent = 'Passou de ' + formatar(limite) + ' caracteres. Enquanto estiver assim, o tom não é usado. Corte o texto para salvar.';
    salvar.disabled = usados > limite;
  };
  const voltar = textoBotao('Voltar ao anterior', async () => {
    try { situacao = await api('tom/voltar', 'POST', {}); texto.value = situacao.texto; contar(); voltar.hidden = !situacao.temAnterior; avisar('Tom anterior de volta. Vale a partir da próxima mensagem.'); }
    catch (problema) { falha.textContent = problema.message; falha.hidden = false; }
  });
  voltar.hidden = !situacao.temAnterior;
  const salvar = textoBotao('Salvar tom de voz', async () => {
    try { situacao = await api('tom', 'PUT', { texto: texto.value }); voltar.hidden = !situacao.temAnterior; caixa.close(); avisar('Tom de voz salvo. Vale a partir da próxima mensagem.'); }
    catch (problema) { falha.textContent = problema.message; falha.hidden = false; }
  });
  texto.addEventListener('input', contar);
  corpo.append(grupo, contador, falha, salvar, voltar);
  contar();
}
