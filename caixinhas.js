// caixinhas.js: guardar dinheiro para um objetivo e conferir se uma compra grande cabe.

/* ---------- Contas das caixinhas ---------- */

function guardadosDa(idCaixinha) {
  return listar('guardados').filter(g => g.caixinha === idCaixinha)
    .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));
}

function comSinal(g) { return g.tipo === 'guardar' ? g.centavos : -g.centavos; }

function saldoDaCaixinha(c) {
  return guardadosDa(c.id).reduce((total, g) => total + comSinal(g), c.inicial);
}

// O que foi guardado no mês, já descontando o que foi resgatado.
function guardadoNoMes(mes) {
  return listar('guardados').filter(g => mesDe(g.data) === mes).reduce((total, g) => total + comSinal(g), 0);
}

// Quanto guardar por mês para chegar no prazo. Sem prazo, ou se já chegou, é zero.
function guardarPorMes(c) {
  const falta = c.alvo - saldoDaCaixinha(c);
  const atual = mesDe(hoje());
  if (!c.prazo || falta <= 0 || c.prazo < atual) return 0;
  let meses = 0;
  for (let m = atual; m < c.prazo; m = somarMeses(m, 1)) meses++;
  return Math.ceil(falta / Math.max(1, meses));
}

function situacaoDaCaixinha(c) {
  const saldo = saldoDaCaixinha(c);
  const texto = emReais(saldo) + ' de ' + emReais(c.alvo);
  if (saldo >= c.alvo) return texto + '. Você chegou lá!';
  if (!c.prazo) return texto + ', sem prazo';
  if (c.prazo < mesDe(hoje())) return texto + '. O prazo era ' + nomeDoMes(c.prazo) + ', dá para escolher outro';
  if (c.prazo === mesDe(hoje())) return texto + '. Faltam ' + emReais(c.alvo - saldo) + ' neste mês';
  return texto + '. Guarde ' + emReais(guardarPorMes(c)) + ' por mês até ' + nomeDoMes(c.prazo);
}

/* ---------- Telas das caixinhas ---------- */

function progressoDaCaixinha(c) {
  const porcento = Math.max(0, Math.min(100, Math.floor(saldoDaCaixinha(c) / c.alvo * 100)));
  const cheia = criar('div', { classe: 'barra-cheia' });
  cheia.style.width = porcento + '%';
  return { porcento, barra: criar('div', { classe: 'barra barra-caixinha', 'aria-hidden': 'true' }, cheia) };
}

function cartaoCaixinhas() {
  const todas = listar('caixinhas').sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  return cartao('Caixinhas', botaoMais('Nova caixinha', () => formularioCaixinha(null)),
    todas.length ? criar('div', { classe: 'em-duas' }, todas.map(c => {
      const { porcento, barra } = progressoDaCaixinha(c);
      return criar('button', { type: 'button', classe: 'caixinha', aoClicar: () => verCaixinha(c) },
        linhaValor(c.nome, porcento + '%', 'forte'), barra, criar('span', { classe: 'detalhe', texto: situacaoDaCaixinha(c) }));
    })) : vazio('Nada por aqui ainda. Que tal uma caixinha para algo que você quer?'),
    todas.length ? criar('div', { classe: 'lado-a-lado botoes-juntos' },
      botao('Guardar', 'principal', () => formularioGuardado('guardar', todas[0])),
      botao('Resgatar', 'suave', () => formularioGuardado('resgatar', todas.find(c => saldoDaCaixinha(c) > 0) || todas[0]))) : null);
}

function verCaixinha(c) {
  const historico = guardadosDa(c.id);
  const fecharE = acao => () => { janela.close(); acao(); };
  const janela = abrirJanela(c.nome,
    progressoDaCaixinha(c).barra, criar('p', { texto: situacaoDaCaixinha(c) }),
    criar('div', { classe: 'lado-a-lado' },
      botao('Guardar', 'principal', fecharE(() => formularioGuardado('guardar', c))),
      botao('Resgatar', 'suave', fecharE(() => formularioGuardado('resgatar', c)))),
    historico.length || c.inicial ? criar('h3', { texto: 'Histórico' }) : null,
    historico.map(g => criar('div', { classe: 'linha-lista' },
      criar('button', { type: 'button', classe: 'texto-lista', 'aria-label': 'Editar: ' + (g.tipo === 'guardar' ? 'guardou ' : 'resgatou ') + emReais(g.centavos) + ' em ' + dataCurta(g.data),
        aoClicar: fecharE(() => formularioGuardado(g.tipo, c, g)) },
        linhaValor((g.tipo === 'guardar' ? 'Guardou' : 'Resgatou') + ' em ' + dataCurta(g.data), (g.tipo === 'guardar' ? '+ ' : '- ') + emReais(g.centavos))))),
    c.inicial ? linhaValor('Já tinha antes', emReais(c.inicial)) : null,
    botao('Editar caixinha', 'suave', fecharE(() => formularioCaixinha(c))),
    botao('Fechar', 'link', () => janela.close()));
}

function formularioCaixinha(c) {
  const nome = criar('input', { type: 'text', maxlength: 60, value: c ? c.nome : '', autocomplete: 'off', placeholder: 'Ex.: viagem' });
  const alvo = campoDeValor(c ? c.alvo : 0);
  const inicial = campoDeValor(c ? c.inicial : 0);
  const prazo = lista({ '': 'Sem prazo' }, '');
  const meses = Array.from({ length: 60 }, (_, i) => somarMeses(mesDe(hoje()), i));
  if (c && c.prazo && !meses.includes(c.prazo)) meses.unshift(c.prazo);
  meses.forEach(m => prazo.append(criar('option', { value: m, texto: nomeDoMes(m, true) })));
  prazo.value = c ? c.prazo : '';
  abrirFormulario({
    titulo: c ? 'Editar caixinha' : 'Nova caixinha',
    campos: [campo('Para quê?', nome), campo('Quanto você quer juntar', alvo), campo('Até quando? (opcional)', prazo),
      campo('Já tenho guardado (opcional)', inicial),
      criar('p', { classe: 'detalhe', texto: 'O que você já tinha não conta como guardado neste mês.' })],
    salvar: () => {
      const valorAlvo = lerCentavos(alvo.value);
      const valorInicial = inicial.value.trim() ? lerCentavos(inicial.value) : 0;
      if (!nome.value.trim()) return 'Escreva para que é a caixinha.';
      if (!valorAlvo) return 'Preencha quanto quer juntar, como 800 ou 800,50.';
      if (valorInicial === null) return 'Confira o valor que já tem guardado.';
      if (c && saldoDaCaixinha(c) - c.inicial + valorInicial < 0) return 'Com esse valor, a caixinha ficaria negativa por causa dos resgates.';
      salvarRegistro('caixinhas', { id: c ? c.id : undefined, nome: nome.value.trim(), alvo: valorAlvo, inicial: valorInicial, prazo: prazo.value });
      return '';
    },
    excluir: c ? () => excluirCaixinha(c) : null
  });
}

function excluirCaixinha(c) {
  const saldo = saldoDaCaixinha(c);
  if (!saldo) {
    excluirComDesfazer('caixinhas', c.id, 'Caixinha excluída');
    return;
  }
  const janela = abrirJanela('Excluir ' + c.nome + '?',
    criar('p', { texto: 'Ela ainda tem ' + emReais(saldo) + '. O que aconteceu com esse dinheiro?' }),
    botao('Resgatei: volta para o mês', 'suave', () => {
      janela.close();
      const resgate = salvarRegistro('guardados', { caixinha: c.id, tipo: 'resgatar', centavos: saldo, data: hoje() });
      marcarExcluido('caixinhas', c.id, true);
      desenhar();
      mostrarAviso('Resgatada e excluída', 'Desfazer', () => {
        marcarExcluido('guardados', resgate.id, true);
        marcarExcluido('caixinhas', c.id, false);
        desenhar();
      });
    }),
    botao('Era um teste: apagar com o histórico', 'perigo', () => {
      janela.close();
      const apagados = guardadosDa(c.id).map(g => g.id);
      const marcar = excluido => {
        apagados.forEach(id => marcarExcluido('guardados', id, excluido));
        marcarExcluido('caixinhas', c.id, excluido);
        desenhar();
      };
      marcar(true);
      mostrarAviso('Caixinha e histórico excluídos', 'Desfazer', () => marcar(false));
    }),
    botao('Cancelar', 'link', () => janela.close()));
}

// "g" é um registro do histórico que está sendo editado.
function formularioGuardado(tipo, caixinha, g) {
  const guardar = tipo === 'guardar';
  const todas = listar('caixinhas');
  const qual = lista(Object.fromEntries(todas.map(c => [c.id, c.nome])), caixinha.id);
  const valor = campoDeValor(g ? g.centavos : 0);
  const data = criar('input', { type: 'date', value: g ? g.data : hoje() });
  const tem = criar('p', { classe: 'detalhe' });
  const atualizar = () => { tem.textContent = 'Tem ' + emReais(saldoDaCaixinha(buscar('caixinhas', qual.value))) + ' agora.'; };
  qual.addEventListener('change', atualizar);
  atualizar();
  const verbo = guardar ? 'Guardar' : 'Resgatar';
  abrirFormulario({
    titulo: g ? 'Editar: ' + verbo.toLowerCase() : verbo + (todas.length === 1 ? ': ' + caixinha.nome : ''),
    campos: [todas.length > 1 && !g ? campo('Qual caixinha?', qual) : null, tem,
      criar('div', { classe: 'lado-a-lado' }, campo('Valor', valor), campo('Data', data)),
      !guardar ? criar('p', { classe: 'detalhe', texto: 'O valor volta a ficar livre no mês. Se for usar para comprar, lance a compra também.' }) : null],
    salvar: () => {
      const centavos = lerCentavos(valor.value);
      if (!centavos) return 'Preencha o valor, como 80 ou 80,50.';
      if (!ehData(data.value)) return 'Escolha a data.';
      const semEste = saldoDaCaixinha(buscar('caixinhas', qual.value)) - (g ? comSinal(g) : 0);
      if (semEste + (guardar ? centavos : -centavos) < 0) {
        return guardar ? 'Com esse valor, a caixinha ficaria negativa por causa dos resgates.' : 'Ela só tem ' + emReais(semEste) + '.';
      }
      salvarRegistro('guardados', { id: g ? g.id : undefined, caixinha: qual.value, tipo, centavos, data: data.value });
      mostrarAviso(mesDe(data.value) === mesAberto ? 'Salvo' : 'Salvo em ' + nomeDoMes(mesDe(data.value)));
      return '';
    },
    excluir: g ? () => {
      if (saldoDaCaixinha(caixinha) - comSinal(g) < 0) {
        mostrarAviso('Não dá para excluir: já houve um resgate desse dinheiro.');
        return;
      }
      excluirComDesfazer('guardados', g.id, 'Registro excluído');
    } : null
  });
}

/* ---------- Compra grande: cabe nos próximos meses? ---------- */

function ehParcelado(m) { return m.parcelas > 1; }

// Gastos que variam: tudo que não é conta a pagar nem parcela.
function diaADiaNoMes(mes) {
  return somar(lancamentosDoMes(mes).filter(i => i.m.tipo === 'gasto' && !i.m.id.startsWith('pagamento:') && !ehParcelado(i.m)));
}

// Médias dos últimos 3 meses que têm lançamentos. Sem nenhum, usa o mês atual.
function mediasRecentes() {
  const atual = mesDe(hoje());
  let meses = [1, 2, 3].map(n => somarMeses(atual, -n)).filter(m => lancamentosDoMes(m).length);
  if (!meses.length) meses = [atual];
  const comEntrada = meses.map(m => resumoDoMes(m).entrou).filter(Boolean);
  if (!comEntrada.length && resumoDoMes(atual).entrou) comEntrada.push(resumoDoMes(atual).entrou);
  const media = l => l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : 0;
  return { entra: media(comEntrada), diaADia: media(meses.map(diaADiaNoMes)) };
}

// Quanto deve sobrar num mês, antes da compra nova.
function previsaoDoMes(mes, entra, diaADia) {
  const r = resumoDoMes(mes);
  const contas = contasDoMes(mes).filter(c => c.tipo === 'conta' && !c.entrada)
    .reduce((total, c) => total + (c.paga ? minhaParteDe(buscar('movimentos', idDoPagamento(c.conta, c.chave))) : c.centavos), 0);
  const parcelas = somar(lancamentosDoMes(mes).filter(i => i.m.tipo === 'gasto' && ehParcelado(i.m)));
  return Math.max(r.entrou + r.aReceber, entra) - contas - parcelas - Math.max(diaADiaNoMes(mes), diaADia) - r.guardou;
}

function simularCompra() {
  const medias = mediasRecentes();
  const valor = campoDeValor(0);
  const forma = lista({ vista: 'À vista, agora' }, 'vista');
  listar('cartoes').forEach(c => forma.append(criar('option', { value: c.id, texto: 'Cartão ' + c.nome })));
  const vezes = {};
  for (let n = 1; n <= MAXIMO_PARCELAS; n++) vezes[n] = n === 1 ? '1 vez' : n + ' vezes';
  const parcelas = lista(vezes, 1);
  const entra = campoDeValor(medias.entra);
  const diaADia = campoDeValor(medias.diaADia);
  const campoParcelas = campo('Em quantas vezes?', parcelas);
  const resultado = criar('div', { 'aria-live': 'polite' });

  const atualizar = () => {
    const noCartao = forma.value !== 'vista';
    campoParcelas.hidden = !noCartao;
    const total = lerCentavos(valor.value);
    const renda = lerCentavos(entra.value);
    const gastos = diaADia.value.trim() ? lerCentavos(diaADia.value) : 0;
    if (!total || !renda || gastos === null) {
      resultado.replaceChildren(vazio(!total ? 'Preencha o valor da compra para ver se cabe.' : 'Preencha quanto costuma entrar e quanto gasta por mês.'));
      return;
    }
    const n = noCartao ? Number(parcelas.value) : 1;
    const primeiro = noCartao ? mesDaFatura(acharCartao(forma.value), hoje()) : mesDe(hoje());
    const meses = Array.from({ length: Math.min(12, Math.max(3, n)) }, (_, i) => {
      const mes = somarMeses(primeiro, i);
      return { mes, sobra: previsaoDoMes(mes, renda, gastos) - (i < n ? valorDaParcela(total, n, i + 1) : 0) };
    });
    const apertados = meses.filter(m => m.sobra < 0);
    const pior = Math.min(...meses.map(m => m.sobra));
    const planejado = listar('caixinhas').reduce((t, c) => t + guardarPorMes(c), 0);
    resultado.replaceChildren(
      criar('p', { classe: 'forte', texto: !apertados.length ? 'Pela previsão, cabe.'
        : 'Pela previsão, não cabe em ' + apertados.length + (apertados.length === 1 ? ' mês' : ' meses') + '. No mais apertado, faltam ' + emReais(-pior) + '.' }),
      criar('h3', { texto: 'Quanto sobraria, já com a compra' }),
      ...meses.map(m => linhaValor(nomeDoMes(m.mes), emReais(m.sobra), m.sobra < 0 ? 'erro' : '')),
      criar('p', { classe: 'detalhe', texto: 'É uma estimativa: conta os dois valores acima, as contas a pagar e as parcelas já lançadas. Não soma o que sobra de um mês para o outro.' +
        (planejado ? ' Também não desconta os ' + emReais(planejado) + ' por mês das caixinhas com prazo.' : '') }));
  };
  [valor, entra, diaADia].forEach(el => el.addEventListener('input', atualizar));
  [forma, parcelas].forEach(el => el.addEventListener('change', atualizar));
  atualizar();

  const janela = abrirJanela('Essa compra cabe?',
    criar('div', { classe: 'grupo' },
      campo('Valor da compra', valor), campo('Como vai pagar?', forma), campoParcelas,
      criar('div', { classe: 'lado-a-lado' }, campo('Costuma entrar por mês', entra), campo('Gastos do dia a dia por mês', diaADia)),
      criar('p', { classe: 'detalhe', texto: 'Esses dois vêm da média dos seus lançamentos. Ajuste se quiser. Nada aqui é salvo.' }),
      resultado),
    botao('Fechar', 'link', () => janela.close()));
}
