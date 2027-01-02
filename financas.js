// financas.js: as telas e os formulários de Finanças.
// As contas ficam em financas-calculos.js.

let mesAberto = mesDe(hoje());
let fraseEscrita = '';
let mostrarTodos = false;

function telaFinancas() {
  // Com 3 caixinhas ou mais, o par ficaria desigual: cada bloco ganha a sua linha.
  const parOuLinha = el => listar('caixinhas').length > 2 ? comClasse(el, 'largo') : el;
  return [
    cabecalhoFinancas(),
    // No iPad e no computador, os "largos" ocupam a linha toda e os outros ficam em pares da mesma altura.
    criar('div', { classe: 'grade' },
      comClasse(cartaoFrase(), 'largo'), cartaoSaldo(), lerConfig('saldoConta', null) ? comClasse(cartaoResumo(), 'largo') : cartaoResumo(), comClasse(cartaoAPagar(), 'largo'),
      parOuLinha(cartaoComprometido()), parOuLinha(cartaoCaixinhas()), comClasse(cartaoCompartilhadas(), 'largo'),
      comClasse(cartaoParaOndeFoi(), 'largo'), comClasse(cartaoMovimentacoes(), 'largo'))
  ];
}

function cabecalhoFinancas() {
  const nome = nomeDoMes(mesAberto, true);
  const seta = (id, desenhoSeta, texto, quantos) => {
    const b = botaoIcone(desenhoSeta, texto, () => {
      abrirMes(somarMeses(mesAberto, quantos));
      document.getElementById(id).focus();
    });
    b.id = id;
    return b;
  };
  return criar('header', { classe: 'cabecalho' },
    criar('div', { classe: 'cresce' },
      criar('div', { classe: 'acima', 'aria-live': 'polite', texto: nome.charAt(0).toUpperCase() + nome.slice(1) }),
      criar('h1', { texto: 'Finanças', tabindex: '-1' }),
      mesAberto !== mesDe(hoje()) ? criar('button', { type: 'button', classe: 'atalho', texto: 'Voltar para este mês',
        aoClicar: () => abrirMes(mesDe(hoje())) }) : null),
    seta('mes-antes', 'voltar', 'Mês anterior', -1), seta('mes-depois', 'avancar', 'Próximo mês', 1), botaoConfiguracoes());
}

function abrirMes(mes) {
  mesAberto = mes;
  mostrarTodos = false;
  desenhar();
}

function linhaValor(texto, valor, classe) {
  return criar('div', { classe: 'linha-valor ' + (classe || '') }, criar('span', { classe: 'cresce', texto }), criar('span', { texto: valor }));
}

/* ---------- Lançar por frase ---------- */

function cartaoFrase() {
  const entrada = criar('input', { type: 'text', id: 'frase', maxlength: 200, value: fraseEscrita, autocomplete: 'off',
    enterkeyhint: 'done', placeholder: 'Ex.: farmácia, 80, pix' });
  const conferencia = criar('div', { 'aria-live': 'polite' });
  const atualizar = () => {
    fraseEscrita = entrada.value;
    conferencia.replaceChildren(...(fraseEscrita.trim() ? [conferirFrase(lerFrase(fraseEscrita))] : []));
  };
  entrada.addEventListener('input', atualizar);
  atualizar();
  return criar('section', { classe: 'cartao cartao-frase' },
    criar('form', { aoEnviar: () => entrada.blur() }, campo('Lançar falando ou escrevendo', entrada)),
    conferencia,
    criar('div', { classe: 'acoes-frase' },
      botao('Preencher um formulário', 'link', () => formularioMovimento(null)),
      botao('Importar fatura ou extrato', 'link', () => escolherArquivoDoBanco()),
      botao('Uma compra grande cabe?', 'link', () => simularCompra())));
}

// Mostra o que o app entendeu. Só salva depois do toque da pessoa.
function conferirFrase(lido) {
  const partes = [];
  if (lido.tipo === 'entrada') partes.push('Entrada', nomeDaCategoria(lido.categoria));
  else {
    partes.push(nomeDaCategoria(lido.categoria));
    if (lido.pessoa) partes.push((lido.pagou === 'pessoa' ? nomeDaPessoa(lido.pessoa) + ' pagou' : 'dividido com ' + nomeDaPessoa(lido.pessoa)) +
      ', sua parte: ' + emReais(lido.minhaParte));
    if (lido.pagou === 'pessoa') {
      if (lido.parcelas > 1) partes.push(textoDasFaturas(lido));
    } else partes.push(lido.cartao ? acharCartao(lido.cartao).nome + ', ' + textoDasFaturas(lido)
      : lido.forma === 'nao' ? 'pagamento não informado' : FORMAS_PAGAMENTO[lido.forma]);
  }
  if (lido.data !== hoje()) partes.push(dataCurta(lido.data));
  const valor = !lido.centavos ? '' : lido.parcelas > 1
    ? lido.parcelas + 'x de ' + emReais(valorDaParcela(lido.centavos, lido.parcelas, 1)) : emReais(lido.centavos);
  const semCartoes = lido.forma === 'cartao' && !listar('cartoes').length;

  return criar('div', { classe: 'conferencia' },
    criar('div', { classe: 'forte', texto: [lido.descricao, valor].filter(Boolean).join(', ') || 'Continue...' }),
    criar('div', { classe: 'detalhe', texto: partes.join(' · ') }),
    lido.avisos.map(texto => criar('div', { classe: 'detalhe', texto })),
    semCartoes ? criar('div', { classe: 'detalhe', texto: 'Para lançar no crédito, cadastre o cartão primeiro.' })
      : lido.falta.length ? criar('div', { classe: 'detalhe', texto: 'Falta ' + lido.falta.join(' e ') + '.' }) : null,
    criar('div', { classe: 'lado-a-lado' },
      semCartoes ? botao('Cadastrar cartão', 'suave', () => formularioCartao(null))
        : botao('Ajustar', 'suave', () => formularioMovimento(null, lido)),
      lido.falta.length ? null : botao('Salvar', 'principal', () => {
        fraseEscrita = '';
        guardarMovimento(null, lido);
        desenhar();
      })));
}

function textoDasFaturas(m) {
  const meses = mesesDoMovimento(m);
  if (meses.length === 1) return 'fatura de ' + nomeDoMes(meses[0]);
  const ultimo = meses[meses.length - 1];
  const mesmoAno = meses[0].slice(0, 4) === ultimo.slice(0, 4); // aí o ano só aparece uma vez
  return (mesmoAno ? nomeDoMes(meses[0]).split(' ')[0] : nomeDoMes(meses[0])) + (meses.length === 2 ? ' e ' : ' a ') + nomeDoMes(ultimo);
}

function guardarMovimento(id, m) {
  const { tipo, descricao, centavos, data, forma, parcelas, primeiroMes, categoria } = m;
  salvarRegistro('movimentos', { id: id || undefined, tipo, descricao, centavos, data, forma, cartao: m.cartao, parcelas, primeiroMes, categoria,
    pessoa: m.pessoa || '', pagou: m.pessoa ? m.pagou : 'eu', minhaParte: m.pessoa ? m.minhaParte : 0 });
  // Se o lançamento não aparece no mês aberto, conta onde ele foi parar.
  const meses = mesesDoMovimento(m);
  if (meses.includes(mesAberto)) mostrarAviso('Salvo');
  else mostrarAviso(forma === 'cartao' ? 'Salvo: ' + textoDasFaturas(m) : 'Salvo em ' + nomeDoMes(meses[0]), 'Ver', () => abrirMes(meses[0]));
}

/* ---------- Visão do mês ---------- */

function cartaoResumo() {
  const r = resumoDoMes(mesAberto);
  const caixinha = (nome, centavos) => criar('div', {}, nome, criar('div', { classe: 'numero-medio', texto: emReais(centavos) }));
  return criar('section', { classe: 'cartao' },
    criar('h2', { classe: 'acima', texto: 'Livre depois das contas do mês' }),
    r.entrou ? criar('div', { classe: 'numero-grande', texto: emReais(r.livre) })
      : vazio('Lance o que entrou neste mês para ver quanto fica livre.'),
    criar('div', { classe: 'tres-numeros' }, caixinha('Entrou', r.entrou), caixinha('Saiu', r.saiu), caixinha('Sobrou', r.sobrou)),
    r.falta || r.guardou ? criar('div', { classe: 'separado' },
      r.falta ? criar('p', { texto: 'Ainda faltam ' + emReais(r.falta) + ' de contas a pagar.' }) : null,
      r.guardou > 0 ? criar('p', { texto: 'Você guardou ' + emReais(r.guardou) +
        (r.entrou ? ', ' + Math.round(r.guardou / r.entrou * 100) + '% do que entrou.' : '.') }) : null,
      r.guardou < 0 ? criar('p', { texto: 'Você resgatou ' + emReais(-r.guardou) + ' das caixinhas.' }) : null) : null,
    comprometidoNoCartao(mesAberto) ? criar('p', { classe: 'detalhe', texto: 'As compras do cartão contam no mês em que a fatura vence.' }) : null);
}

function graficoDeMeses(meses, valores, destaque) {
  const maior = Math.max(...valores, 1);
  return criar('div', { classe: 'grafico' }, meses.map((mes, i) => {
    const barra = criar('div', { classe: 'coluna-grafico' + (mes === destaque ? ' destaque' : '') });
    barra.style.height = Math.max(3, Math.round(valores[i] / maior * 95)) + 'px';
    return criar('div', { role: 'img', 'aria-label': nomeDoMes(mes) + ': ' + emReais(valores[i]) },
      criar('div', { classe: 'forte', texto: Math.round(valores[i] / 100).toLocaleString('pt-BR') }),
      barra, criar('div', { classe: 'detalhe', texto: nomeDoMes(mes).slice(0, 3) }));
  }));
}

/* ---------- Cartão ---------- */

function cartaoComprometido() {
  const meses = [0, 1, 2, 3, 4].map(n => somarMeses(mesAberto, n));
  const valores = meses.map(comprometidoNoCartao);
  const mais = botaoMais('Novo cartão', () => formularioCartao(null));
  if (!listar('cartoes').length && !cartoesUsados().length) {
    return cartao('Cartão', mais, vazio('Nenhum cartão por aqui ainda. Cadastre o nome e os dias de fechamento e vencimento.'));
  }
  const usados = cartoesUsados().map(id => ({ nome: acharCartao(id).nome, valor: totalDaFatura(id, mesAberto) })).filter(x => x.valor);
  return cartao('Cartão já comprometido', mais,
    criar('p', { classe: 'detalhe', texto: 'Fatura deste mês e parcelas dos próximos, em reais' }),
    valores.some(Boolean) ? graficoDeMeses(meses, valores, mesAberto) : vazio('Nada comprometido de ' + nomeDoMes(mesAberto) + ' em diante.'),
    usados.length > 1 ? usados.map(x => linhaValor(x.nome, emReais(x.valor))) : null);
}

function formularioCartao(c) {
  const nome = criar('input', { type: 'text', maxlength: 40, value: c ? c.nome : '', autocomplete: 'off', placeholder: 'O nome que você usa para ele' });
  const dias = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, 'Dia ' + (i + 1)]));
  const fechamento = lista(dias, c ? c.fechamento : 1);
  const vencimento = lista(dias, c ? c.vencimento : 10);
  abrirFormulario({
    titulo: c ? 'Editar cartão' : 'Novo cartão',
    campos: [campo('Nome', nome),
      criar('div', { classe: 'lado-a-lado' }, campo('A fatura fecha', fechamento), campo('A fatura vence', vencimento)),
      criar('p', { classe: 'detalhe', texto: c ? 'Mudar os dias vale para as próximas compras. As já lançadas ficam na fatura em que estão.'
        : 'Os dois dias aparecem na fatura ou no aplicativo do banco. Não precisa do número do cartão.' })],
    salvar: () => {
      if (!soPalavras(nome.value)) return 'Escreva o nome do cartão.';
      salvarRegistro('cartoes', { id: c ? c.id : undefined, nome: nome.value.trim(),
        fechamento: Number(fechamento.value), vencimento: Number(vencimento.value) });
      return '';
    },
    excluir: c ? () => excluirComDesfazer('cartoes', c.id, 'Cartão excluído. As compras dele continuam.') : null
  });
}

/* ---------- A pagar ---------- */

function cartaoAPagar() {
  const itens = contasDoMes(mesAberto);
  const abertas = itens.filter(i => !i.paga);
  return cartao('A pagar', botaoMais('Nova conta', () => formularioConta(null)),
    abertas.length ? linhaValor('Falta pagar', emReais(somar(abertas)), 'forte') : null,
    criar('div', { classe: 'em-duas' }, abertas.map(linhaAPagar)),
    !itens.length ? vazio('Nenhuma conta neste mês. As contas fixas que você cadastrar aparecem aqui todo mês.')
      : !abertas.length ? vazio('Tudo pago neste mês.') : null,
    criar('div', { classe: 'em-duas' }, itens.filter(i => i.paga).map(linhaAPagar)));
}

function linhaAPagar(item) {
  const atrasada = !item.paga && item.data < hoje();
  const caixa = criar('input', { type: 'checkbox', checked: item.paga });
  caixa.addEventListener('change', () => marcarPaga(item, caixa));
  const quando = atrasada ? 'venceu ' + dataCurta(item.data).slice(0, 5) : 'dia ' + Number(item.data.slice(8));
  return criar('div', { classe: 'linha-editavel' },
    criar('label', { classe: 'linha' }, caixa,
      criar('span', { classe: 'cresce', texto: item.nome + ', ' + quando }),
      criar('span', { classe: 'quantia' + (atrasada ? ' erro' : ''), texto: emReais(item.centavos) })),
    item.tipo === 'conta' ? botaoIcone('editar', 'Editar conta: ' + item.nome, () => formularioConta(item.conta)) : null);
}

function marcarPaga(item, caixa) {
  if (item.tipo === 'fatura') {
    const marcar = valor => { salvarMarca('fatura', item.mes + '-01', item.idCartao, valor); desenhar(); };
    if (caixa.checked) {
      caixa.checked = false; // só marca depois de confirmar o valor e o dia
      formularioPagamentoDeFatura(item);
    } else {
      marcar(false);
      mostrarAviso('Pagamento desmarcado', 'Desfazer', () => marcar(true));
    }
  } else if (caixa.checked) {
    caixa.checked = false; // só marca depois de confirmar o valor
    formularioPagamento(item);
  } else {
    excluirComDesfazer('movimentos', idDoPagamento(item.conta, item.mes), 'Pagamento desmarcado');
  }
}

// Marcar como paga cria o lançamento, com o valor que foi pago de verdade.
function formularioPagamento(item) {
  const valor = campoDeValor(item.centavos);
  const data = criar('input', { type: 'date', value: hoje() });
  const forma = criarListaDeFormas('nao', '');
  // Se no mês passado esta conta foi dividida, já vem dividida com a mesma pessoa.
  const anterior = buscar('movimentos', idDoPagamento(item.conta, somarMeses(item.mes, -1)));
  const divisao = camposDeDivisao(valor, { pessoa: anterior ? anterior.pessoa : '', pagou: anterior ? anterior.pagou : 'eu' });
  const campoForma = campo('Como pagou?', forma);
  const ajustar = () => { campoForma.hidden = divisao.pagouPessoa(); };
  divisao.aoMudar(ajustar);
  ajustar();
  abrirFormulario({
    titulo: 'Pagar: ' + item.nome,
    campos: [criar('div', { classe: 'lado-a-lado' }, campo('Quanto foi?', valor), campo('Quando?', data)), divisao.el, campoForma],
    salvar: () => {
      const centavos = lerCentavos(valor.value);
      if (!centavos) return 'Preencha o valor, como 80 ou 80,50.';
      if (!ehData(data.value)) return 'Escolha a data.';
      const dividido = divisao.ler(centavos);
      if (dividido.erro) return dividido.erro;
      const pagamento = divisao.pagouPessoa() ? { forma: 'nao', cartao: '' } : lerForma(forma);
      guardarMovimento(idDoPagamento(item.conta, item.mes), { tipo: 'gasto', descricao: item.nome, centavos, data: data.value,
        ...pagamento, ...dividido, parcelas: 1, categoria: item.conta.categoria,
        primeiroMes: pagamento.cartao ? mesDaFatura(acharCartao(pagamento.cartao), data.value) : '' });
      return '';
    }
  });
}

function formularioConta(conta) {
  const nome = criar('input', { type: 'text', maxlength: 80, value: conta ? conta.nome : '', autocomplete: 'off', placeholder: 'Ex.: luz' });
  const valor = campoDeValor(conta ? conta.centavos : 0);
  const repete = lista({ mensal: 'Todo mês', nao: 'Só uma vez' }, conta ? conta.repete : 'mensal');
  const data = criar('input', { type: 'date', value: conta ? conta.data : hoje() });
  const categoria = listaDeCategorias(conta ? conta.categoria : '');
  ligarSugestao(nome, categoria, Boolean(conta));
  const campoData = campo('', data);
  const ajustar = () => { campoData.firstChild.textContent = repete.value === 'mensal' ? 'Primeiro vencimento' : 'Vencimento'; };
  repete.addEventListener('change', ajustar);
  ajustar();
  abrirFormulario({
    titulo: conta ? 'Editar conta' : 'Nova conta',
    campos: [campo('Nome', nome), campo('Valor (se varia, uma média)', valor),
      criar('div', { classe: 'lado-a-lado' }, campo('Repete?', repete), campoData), campo('Categoria', categoria),
      conta ? criar('p', { classe: 'detalhe', texto: 'O que já foi pago não muda.' }) : null],
    salvar: () => {
      const centavos = lerCentavos(valor.value);
      if (!nome.value.trim()) return 'Escreva o nome da conta.';
      if (!centavos) return 'Preencha o valor, como 80 ou 80,50.';
      if (!ehData(data.value)) return 'Escolha o vencimento.';
      if (categoria.value) lembrarCategoria(nome.value, categoria.value);
      salvarRegistro('contas', { id: conta ? conta.id : undefined, nome: nome.value.trim(), centavos,
        repete: repete.value, data: data.value, categoria: categoria.value });
      return '';
    },
    excluir: conta ? () => excluirComDesfazer('contas', conta.id, 'Conta excluída. O que já foi pago continua.') : null
  });
}

/* ---------- Para onde foi ---------- */

// Soma as categorias de cada grupo.
function gastosPorGrupo(mes) {
  const totais = {};
  Object.entries(gastosPorCategoria(mes)).forEach(([id, centavos]) => {
    const g = grupoDaCategoria(id);
    totais[g] = (totais[g] || 0) + centavos;
  });
  return totais;
}

function cartaoParaOndeFoi() {
  const totais = Object.entries(gastosPorGrupo(mesAberto)).sort((a, b) => b[1] - a[1]);
  const maior = Math.max(1, ...totais.map(x => x[1]));
  const porCategoria = Object.entries(gastosPorCategoria(mesAberto)).sort((a, b) => b[1] - a[1]);
  // Compara com os 3 meses anteriores, sem contar os de antes do primeiro lançamento.
  // Compra que foi importada no meio das parcelas conta a partir da fatura importada.
  const primeiro = listar('movimentos').map(m => m.desde || mesesDoMovimento(m)[0]).sort()[0] || mesAberto;
  const anteriores = [3, 2, 1].map(n => somarMeses(mesAberto, -n)).filter(m => m >= primeiro);
  const gastosAnteriores = anteriores.map(gastosPorGrupo);
  const meses = [...anteriores, mesAberto];
  const somaDoMes = g => Object.values(g).reduce((a, b) => a + b, 0);
  const comparar = id => {
    if (!anteriores.length) return '';
    const media = Math.round(gastosAnteriores.reduce((t, g) => t + (g[id] || 0), 0) / anteriores.length);
    return anteriores.length === 1 ? 'Mês anterior: ' + emReais(media) : 'Média dos ' + anteriores.length + ' meses anteriores: ' + emReais(media);
  };
  return cartao('Para onde foi', null,
    totais.length ? criar('div', { classe: 'lista-gastos' }, totais.map(([id, centavos]) => {
      const barra = criar('div', { classe: 'barra-gasto', 'aria-hidden': 'true' });
      barra.style.width = Math.max(2, Math.round(centavos / maior * 100)) + '%';
      const detalhe = comparar(id);
      const dentro = porCategoria.filter(x => grupoDaCategoria(x[0]) === id);
      const mostrar = id !== 'Sem categoria' && !(dentro.length === 1 && nomeDaCategoria(dentro[0][0]) === id);
      return criar('div', { classe: 'gasto' }, linhaValor(id, emReais(centavos), 'forte'), barra,
        mostrar ? dentro.map(x => linhaValor(nomeDaCategoria(x[0]), emReais(x[1]), 'detalhe')) : null,
        detalhe ? criar('div', { classe: 'detalhe', texto: detalhe }) : null);
    })) : vazio('Nenhum gasto neste mês.'),
    anteriores.length ? [criar('h3', { texto: 'Total por mês, em reais' }),
      graficoDeMeses(meses, [...gastosAnteriores.map(somaDoMes), totais.reduce((t, x) => t + x[1], 0)], mesAberto)] : null);
}

/* ---------- Movimentações ---------- */

function cartaoMovimentacoes() {
  const itens = lancamentosDoMes(mesAberto);
  const visiveis = mostrarTodos ? itens : itens.slice(0, 10);
  return cartao('Movimentações', botaoMais('Novo lançamento', () => formularioMovimento(null)),
    visiveis.map(linhaMovimento),
    !itens.length ? vazio('Nada por aqui ainda.') : null,
    itens.length > visiveis.length ? botao('Ver todas as ' + itens.length, 'link', () => { mostrarTodos = true; desenhar(); }) : null);
}

function linhaMovimento({ m, numero, centavos, total }) {
  const entrada = m.tipo === 'entrada';
  const detalhes = [dataCurta(m.data), entrada && !m.categoria ? 'Entrada' : nomeDaCategoria(m.categoria)];
  if (m.estorno) detalhes.push('Estorno');
  if (!entrada && m.forma === 'cartao') detalhes.push(acharCartao(m.cartao).nome + (m.parcelas > 1 ? ', ' + numero + ' de ' + m.parcelas : ''));
  else if (!entrada && m.forma !== 'nao') detalhes.push(FORMAS_PAGAMENTO[m.forma]);
  if (m.pessoa) {
    const parcela = m.pagou === 'pessoa' && m.parcelas > 1 ? ', ' + numero + ' de ' + m.parcelas : '';
    detalhes.push((m.pagou === 'pessoa' ? nomeDaPessoa(m.pessoa) + ' pagou' : 'dividido com ' + nomeDaPessoa(m.pessoa)) + parcela + ', total ' + emReais(total));
  }
  if (foiConferido(m, numero)) detalhes.push('conferido');
  return criar('div', { classe: 'linha-lista' },
    criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => formularioMovimento(m) },
      linhaValor(m.descricao, (entrada ? '+ ' : '') + emReais(centavos), entrada ? 'entrada' : ''),
      criar('span', { classe: 'detalhe', texto: detalhes.join(' · ') })));
}

/* ---------- Peças dos formulários ---------- */

function campoDeValor(centavos) {
  return criar('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00',
    value: centavos ? (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '' });
}

// Cada cartão é uma opção da lista: "Cartão Azul".
function criarListaDeFormas(forma, idCartao) {
  const opcoes = {};
  Object.entries(FORMAS_PAGAMENTO).forEach(([id, nome]) => { if (id !== 'cartao') opcoes[id] = nome; });
  listar('cartoes').forEach(c => { opcoes['cartao:' + c.id] = 'Cartão ' + c.nome; });
  if (forma === 'cartao' && !idCartao) opcoes['cartao:'] = 'Cartão (escolha qual)';
  if (idCartao && !opcoes['cartao:' + idCartao]) opcoes['cartao:' + idCartao] = 'Cartão ' + acharCartao(idCartao).nome;
  return lista(opcoes, forma === 'cartao' ? 'cartao:' + idCartao : forma);
}

function lerForma(el) {
  return el.value.startsWith('cartao:') ? { forma: 'cartao', cartao: el.value.slice(7) } : { forma: el.value, cartao: '' };
}

function listaDeCategorias(escolhida, tipo) {
  const el = criar('select');
  preencherCategorias(el, escolhida, tipo);
  return el;
}

function preencherCategorias(el, escolhida, tipo) {
  const opcao = id => criar('option', { value: id, texto: nomeDaCategoria(id) });
  const grupos = categoriasPorGrupo(tipo);
  el.replaceChildren(opcao(''), ...grupos.map(([grupo, itens]) => criar('optgroup', { label: grupo }, itens.map(c => opcao(c.id)))));
  // Já apagada, mas usada aqui
  if (escolhida && !grupos.some(g => g[1].some(c => c.id === escolhida))) el.append(opcao(escolhida));
  el.value = escolhida;
}

// Enquanto a pessoa não escolher a categoria, o app sugere pelo que ela escreve.
function ligarSugestao(texto, categoria, jaEscolhida, tipo) {
  let escolhida = jaEscolhida;
  categoria.addEventListener('change', () => { escolhida = true; });
  texto.addEventListener('input', () => { if (!escolhida) categoria.value = sugerirCategoria(texto.value, tipo ? tipo.value : 'gasto'); });
}

/* ---------- Formulário de lançamento ---------- */

// "rascunho" é o que a frase preencheu; "m" é um lançamento que já existe.
// "comQuem" já deixa marcada a pessoa com quem dividir.
function formularioMovimento(m, rascunho, comQuem) {
  const base = m || rascunho || { tipo: 'gasto', descricao: '', centavos: 0, data: hoje(), forma: 'nao', cartao: '', parcelas: 1, primeiroMes: '', categoria: '', pessoa: comQuem || '' };
  const pagamentoDeConta = Boolean(m) && m.id.startsWith('pagamento:');
  const tipo = lista({ gasto: 'Saiu', entrada: 'Entrou' }, base.tipo);
  const descricao = criar('input', { type: 'text', maxlength: 120, value: base.descricao, autocomplete: 'off' });
  const valor = campoDeValor(base.centavos);
  const data = criar('input', { type: 'date', value: base.data });
  const forma = criarListaDeFormas(base.forma, base.cartao);
  const vezes = { 1: 'À vista' };
  for (let n = 2; n <= MAXIMO_PARCELAS; n++) vezes[n] = n + ' vezes';
  const parcelas = lista(vezes, base.parcelas);
  const fatura = criar('select');
  const categoria = listaDeCategorias(base.categoria, base.tipo);
  ligarSugestao(descricao, categoria, Boolean(m), tipo);
  // Entradas e gastos têm categorias diferentes.
  tipo.addEventListener('change', () => preencherCategorias(categoria, sugerirCategoria(descricao.value, tipo.value), tipo.value));

  const divisao = camposDeDivisao(valor, base);
  const campoForma = campo('Como pagou?', forma);
  const campoFatura = campo('Primeira fatura', fatura);
  const camposDoCartao = criar('div', { classe: 'lado-a-lado' }, campo('Parcelas', parcelas), campoFatura);
  const camposDoGasto = criar('div', { classe: 'grupo' }, divisao.el, campoForma, camposDoCartao);
  const parcelaTexto = criar('p', { classe: 'detalhe' });
  const estorno = Boolean(m && m.estorno);
  if (estorno) divisao.el.hidden = true;

  // Sugere a fatura pela data. A pessoa pode trocar, porque cada banco fecha de um jeito.
  const sugerirFatura = manter => {
    const { cartao: idCartao } = lerForma(forma);
    const dela = divisao.pagouPessoa(); // sem fatura minha: conta a partir do mês da compra
    if ((!idCartao && !dela) || !ehData(data.value)) return;
    const certo = dela ? mesDe(data.value) : mesDaFatura(acharCartao(idCartao), data.value);
    const meses = [-1, 0, 1, 2].map(n => somarMeses(certo, n));
    if (manter && !meses.includes(manter)) meses.push(manter);
    fatura.replaceChildren(...meses.sort().map(x => criar('option', { value: x, texto: nomeDoMes(x) })));
    fatura.value = manter || certo;
  };
  const ajustar = () => {
    camposDoGasto.hidden = tipo.value === 'entrada';
    const dela = divisao.pagouPessoa();
    campoForma.hidden = dela;
    campoFatura.firstChild.textContent = dela ? 'Primeira parcela' : 'Primeira fatura';
    camposDoCartao.hidden = !dela && !lerForma(forma).cartao;
    const n = Number(parcelas.value);
    const centavos = lerCentavos(valor.value);
    parcelaTexto.hidden = camposDoGasto.hidden || camposDoCartao.hidden || n < 2 || !centavos;
    if (parcelaTexto.hidden) return;
    const primeira = valorDaParcela(centavos, n, 1);
    const ultima = valorDaParcela(centavos, n, n);
    parcelaTexto.textContent = n + ' parcelas de ' + emReais(primeira) + (ultima !== primeira ? ' (a última, de ' + emReais(ultima) + ')' : '') +
      '. O valor acima é o total da compra.';
  };
  [forma, data].forEach(el => el.addEventListener('change', () => { sugerirFatura(); ajustar(); }));
  [tipo, parcelas].forEach(el => el.addEventListener('change', ajustar));
  valor.addEventListener('input', ajustar);
  divisao.aoMudar(() => { sugerirFatura(); ajustar(); });
  sugerirFatura(base.primeiroMes);
  ajustar();

  abrirFormulario({
    titulo: m ? 'Editar lançamento' : 'Novo lançamento',
    campos: [
      pagamentoDeConta ? criar('p', { classe: 'detalhe', texto: 'Este é o pagamento de uma conta. Se excluir, ela volta para A pagar.' })
        : estorno ? criar('p', { classe: 'detalhe', texto: 'Este é um estorno: o valor desconta dos gastos e da fatura.' }) : campo('Entrou ou saiu?', tipo),
      campo('O que foi?', descricao),
      criar('div', { classe: 'lado-a-lado' }, campo('Valor total', valor), campo('Data', data)),
      camposDoGasto, parcelaTexto, campo('Categoria', categoria)
    ],
    salvar: () => {
      const centavos = lerCentavos(valor.value);
      if (!descricao.value.trim()) return 'Escreva o que foi.';
      if (!centavos) return 'Preencha o valor, como 80 ou 80,50.';
      if (!ehData(data.value)) return 'Escolha a data.';
      const gasto = tipo.value === 'gasto';
      const dela = gasto && divisao.pagouPessoa();
      const pagamento = gasto && !dela ? lerForma(forma) : { forma: 'nao', cartao: '' };
      const dividido = gasto ? divisao.ler(centavos) : {};
      if (dividido.erro) return dividido.erro;
      if (pagamento.forma === 'cartao' && !pagamento.cartao) return 'Escolha o cartão em "Como pagou?".';
      if (categoria.value) lembrarCategoria(descricao.value, categoria.value, tipo.value);
      if (rascunho) fraseEscrita = '';
      guardarMovimento(m ? m.id : null, {
        tipo: tipo.value, descricao: descricao.value.trim(), centavos, data: data.value, ...pagamento, ...dividido,
        parcelas: pagamento.cartao || dela ? Number(parcelas.value) : 1, primeiroMes: pagamento.cartao || dela ? fatura.value : '',
        categoria: categoria.value
      });
      return '';
    },
    excluir: m ? () => excluirComDesfazer('movimentos', m.id, m.parcelas > 1 ? 'Compra excluída, com todas as parcelas' : 'Lançamento excluído') : null
  });
}

/* ---------- Partes que aparecem no Hoje e nas Configurações ---------- */

function lembretesDeContas(data) {
  return areasAtivas().includes('financas') ? contasVencendo(data).map(linhaAPagar) : [];
}

function itemDeConfig(nome, detalhe, acao) {
  return criar('div', { classe: 'linha-lista' }, criar('button', { type: 'button', classe: 'texto-lista', aoClicar: acao },
    criar('span', { texto: nome }), detalhe ? criar('span', { classe: 'detalhe', texto: detalhe }) : null));
}

function configFinancas() {

  const cartoes = listar('cartoes');
  // Conta única já paga sai da lista, mas não é apagada.
  const contas = listar('contas').filter(c => c.repete === 'mensal' || !buscar('movimentos', idDoPagamento(c, mesDe(c.data))))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  return [
    comClasse(cartao('Categorias', botaoMais('Nova categoria', () => formularioCategoria(null)),
      criar('p', { classe: 'detalhe', texto: 'Toque num grupo para ver, mudar ou apagar.' }),
      ['gasto', 'entrada'].map(tipo => [criar('h3', { texto: tipo === 'gasto' ? 'Gastos' : 'Entradas' }),
        criar('div', { classe: 'em-duas' }, categoriasPorGrupo(tipo).map(([grupo, itens]) => criar('details', {}, criar('summary', { texto: grupo }),
          itens.map(c => itemDeConfig(c.nome, '', () => formularioCategoria(c))))))])), 'largo'),
    cartao('Cartões', botaoMais('Novo cartão', () => formularioCartao(null)),
      cartoes.length ? cartoes.map(c => itemDeConfig(c.nome, 'Fecha dia ' + c.fechamento + ' · vence dia ' + c.vencimento, () => formularioCartao(c)))
        : vazio('Nada por aqui ainda.')),
    configPessoas(),
    comClasse(cartao('Contas', botaoMais('Nova conta', () => formularioConta(null)),
      contas.length ? criar('div', { classe: 'em-duas' }, contas.map(c => itemDeConfig(c.nome, emReais(c.centavos) + ' · ' +
        (c.repete === 'mensal' ? 'todo mês, dia ' + Number(c.data.slice(8)) : dataCurta(c.data)), () => formularioConta(c))))
        : vazio('Nada por aqui ainda.')), 'largo')
  ];
}

function formularioCategoria(c) {
  const nome = criar('input', { type: 'text', maxlength: 40, value: c ? c.nome : '', autocomplete: 'off' });
  const tipo = lista({ gasto: 'Gastos', entrada: 'Entradas' }, c ? tipoDaCategoria(c) : 'gasto');
  const grupo = criar('select');
  const novoGrupo = criar('input', { type: 'text', maxlength: 40, autocomplete: 'off' });
  const campoNovo = campo('Nome do grupo novo', novoGrupo);
  const ajustar = () => { campoNovo.hidden = grupo.value !== ''; };
  const preencherGrupos = atual => {
    const nomes = categoriasPorGrupo(tipo.value).map(g => g[0]);
    if (atual && !nomes.includes(atual)) nomes.push(atual);
    grupo.replaceChildren(...nomes.map(n => criar('option', { value: n, texto: n })), criar('option', { value: '', texto: 'Criar um grupo novo' }));
    if (atual) grupo.value = atual;
    ajustar();
  };
  preencherGrupos(c ? grupoDaCategoria(c.id) : '');
  tipo.addEventListener('change', () => preencherGrupos(''));
  grupo.addEventListener('change', ajustar);
  abrirFormulario({
    titulo: c ? 'Editar categoria' : 'Nova categoria',
    campos: [campo('Nome', nome), c ? null : campo('Para quê?', tipo), campo('Grupo', grupo), campoNovo].filter(Boolean),
    salvar: () => {
      const escrito = nome.value.trim();
      if (!escrito) return 'Escreva o nome da categoria.';
      if (categorias(tipo.value).some(x => (!c || x.id !== c.id) && soPalavras(x.nome) === soPalavras(escrito))) return 'Já existe uma categoria com este nome.';
      const noGrupo = grupo.value || novoGrupo.value.trim();
      if (!noGrupo) return 'Escreva o nome do grupo.';
      const ordem = c ? c.ordem : Math.max(-1, ...categorias(tipo.value).map(x => x.ordem)) + 1;
      salvarRegistro('categorias', { id: c ? c.id : undefined, nome: escrito, ordem, grupo: noGrupo, tipo: tipo.value });
      return '';
    },
    excluir: c ? () => {
      // A sugestão inicial precisa virar registro antes de ser marcada como excluída.
      salvarRegistro('categorias', { id: c.id, nome: c.nome, ordem: c.ordem, grupo: grupoDaCategoria(c.id), tipo: tipoDaCategoria(c) });
      excluirComDesfazer('categorias', c.id, 'Categoria excluída. Os lançamentos continuam.');
    } : null
  });
}
