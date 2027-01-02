// saldo.js: saldo da conta do banco, saques e conferência.
// A pessoa informa o saldo uma vez. Dali em diante, o app soma o que entra e desconta o que sai.
// O saldo inicial não é entrada: não muda o "Entrou" nem o "Livre" do mês.

/* ---------- Contas ---------- */

// Tudo o que mexe na conta: { grupo, data, quando, centavos (negativo quando sai), doExtrato }
function movimentosDaConta() {
  const itens = [];
  const por = (grupo, r, centavos, data, quando) => itens.push({ grupo, centavos, data: data || r.data, quando: quando || r.criadoEm,
    doExtrato: Boolean(r.doExtrato) || /^(importado|saque):/.test(r.id) });
  listar('movimentos').forEach(m => {
    if (m.tipo === 'entrada') por('Entradas', m, m.centavos);
    // No cartão, só conta quando a fatura é paga. Em dinheiro, quem conta é o saque.
    else if (m.pagou !== 'pessoa' && m.forma !== 'cartao' && m.forma !== 'dinheiro') por('Gastos', m, m.estorno ? m.centavos : -m.centavos);
  });
  listar('marcas').filter(m => m.tipo === 'fatura' && m.valor).forEach(m => {
    const idCartao = m.id.split(':').slice(2).join(':');
    // As marcadas antes de existir o saldo não têm data nem valor do pagamento.
    const centavos = m.centavos || Math.max(0, totalDaFatura(idCartao, mesDe(m.data)));
    por('Faturas pagas', m, -centavos, m.pagoEm || dataParaTexto(new Date(m.atualizadoEm)), m.atualizadoEm);
  });
  listar('guardados').forEach(g => por('Caixinhas', g, g.tipo === 'guardar' ? -g.centavos : g.centavos));
  listar('acertos').forEach(a => por('Acertos', a, efeitoDoAcerto(a) * -1));
  listar('saques').forEach(s => por('Saques', s, -s.centavos));
  return itens;
}

// O saldo informado já inclui tudo o que aconteceu antes dele.
// No mesmo dia, só conta o que foi anotado à mão depois ("em" é a hora em que o saldo foi informado).
function contaDepoisDoSaldo(i, inicial) {
  if (i.data !== inicial.data) return i.data > inicial.data;
  return Boolean(inicial.em) && !i.doExtrato && i.quando > inicial.em;
}

function saldoDaConta() {
  const inicial = lerConfig('saldoConta', null);
  if (!inicial) return null;
  const grupos = {};
  let entrou = 0;
  let saiu = 0;
  let antes = 0; // quantos já estão dentro do saldo informado
  let futuros = 0;
  movimentosDaConta().forEach(i => {
    if (i.data > hoje()) { futuros++; return; }
    if (!contaDepoisDoSaldo(i, inicial)) { antes++; return; }
    if (i.centavos > 0) entrou += i.centavos;
    else saiu += i.centavos;
    grupos[i.grupo] = (grupos[i.grupo] || 0) + i.centavos;
  });
  return { inicial, saldo: inicial.centavos + entrou + saiu, entrou, saiu, antes, futuros, grupos };
}

// O dinheiro disponível de um mês: saldo + entradas - saídas. O que sobra num mês abre o seguinte.
// Do mês atual em diante entram também os previstos e as faturas em aberto.
// Devolve null quando não há saldo informado, ou quando ele foi informado depois deste mês.
function disponivelNoMes(mes) {
  const inicial = lerConfig('saldoConta', null);
  if (!inicial || mes < mesDe(inicial.data)) return null;
  const itens = movimentosDaConta().filter(i => contaDepoisDoSaldo(i, inicial));
  const atual = mesDe(hoje());
  let comeco = inicial.centavos;
  for (let m = mesDe(inicial.data); ; m = somarMeses(m, 1)) {
    const r = { comeco, entrou: 0, saiu: 0, vaiEntrar: 0, vaiSair: 0, informado: m === mesDe(inicial.data) ? inicial.data : '' };
    const por = (centavos, aconteceu) => { r[centavos > 0 ? (aconteceu ? 'entrou' : 'vaiEntrar') : (aconteceu ? 'saiu' : 'vaiSair')] += centavos; };
    itens.filter(i => mesDe(i.data) === m).forEach(i => por(i.centavos, i.data <= hoje()));
    if (m >= atual) contasDoMes(m).filter(c => !c.paga).forEach(c => por(c.entrada ? c.centavos : -c.centavos, false));
    r.livre = comeco + r.entrou + r.saiu + r.vaiEntrar + r.vaiSair;
    if (m === mes) return r;
    comeco = r.livre;
  }
}

function guardarSaldo(centavos, data) {
  salvarConfig('saldoConta', { centavos, data, em: data === hoje() ? new Date().toISOString() : '' });
}

/* ---------- Telas ---------- */

function cartaoSaldo() {
  const s = saldoDaConta();
  if (!s) {
    return cartao('Saldo da conta', null,
      vazio('Informe o saldo que o banco mostra e o app calcula dali em diante.'),
      botao('Informar o saldo', 'suave', () => formularioSaldo()),
      botao('Anotar saque', 'link', () => formularioSaque(null)));
  }
  const comSinal = v => (v > 0 ? '+ ' : '') + emReais(v);
  const saques = listar('saques').sort((a, b) => b.data.localeCompare(a.data)).slice(0, 10);
  // No iPad, a conta fica de um lado e as explicações do outro.
  const conta = criar('div', {},
    criar('div', { classe: 'numero-grande' + (s.saldo < 0 ? ' erro' : ''), texto: emReais(s.saldo) }),
    criar('p', { classe: 'detalhe', texto: 'Hoje, pelo que está no app.' }),
    criar('div', { classe: 'conta-do-saldo' },
      linhaValor('Saldo informado em ' + dataCurta(s.inicial.data), emReais(s.inicial.centavos)),
      linhaValor('Entrou depois', comSinal(s.entrou)),
      linhaValor('Saiu depois', emReais(s.saiu))));
  const resto = criar('div', {},
    s.antes ? criar('p', { classe: 'detalhe', texto: (s.antes === 1 ? '1 lançamento de antes do saldo não soma: já está dentro dele.'
      : s.antes + ' lançamentos de antes do saldo não somam: já estão dentro dele.') + ' Se não for o caso, mude o dia do saldo no lápis.' }) : null,
    s.futuros ? criar('p', { classe: 'detalhe', texto: s.futuros === 1 ? '1 lançamento com data futura entra quando chegar o dia.'
      : s.futuros + ' lançamentos com data futura entram quando chegar o dia.' }) : null,
    criar('details', {}, criar('summary', { texto: 'Ver por tipo' }),
      criar('p', { classe: 'detalhe', texto: 'Compra no cartão só desconta quando a fatura é paga. Gasto em dinheiro não desconta: quem desconta é o saque.' }),
      Object.entries(s.grupos).map(([grupo, v]) => linhaValor(grupo, comSinal(v))),
      saques.length ? [criar('h3', { texto: 'Últimos saques' }), saques.map(x =>
        itemDeConfig('Saque de ' + emReais(x.centavos), dataCurta(x.data), () => formularioSaque(x)))] : null),
    criar('div', { classe: 'acoes-saldo' },
      botao('Conferir com o banco', 'suave', () => conferirSaldo()),
      botao('Anotar saque', 'link', () => formularioSaque(null))));
  return comClasse(cartao('Saldo da conta', botaoIcone('editar', 'Mudar o saldo inicial', () => formularioSaldo()),
    criar('div', { classe: 'em-duas' }, conta, resto)), 'largo');
}

// O teclado de números do celular não tem o sinal de menos.
function campoDeSaldo(centavos) {
  const valor = campoDeValor(Math.abs(centavos || 0));
  if (centavos === 0) valor.value = '0,00';
  let negativo = centavos < 0;
  return {
    valor,
    marca: linhaMarcar('Está negativo (no vermelho)', negativo, v => { negativo = v; }),
    ler: () => {
      const lido = lerCentavos(valor.value.replace(/^\s*[-\u2212]/, ''));
      return lido === null ? null : (negativo || /^\s*[-\u2212]/.test(valor.value)) && lido ? -lido : lido;
    }
  };
}

function formularioSaldo() {
  const atual = lerConfig('saldoConta', null);
  const saldo = campoDeSaldo(atual ? atual.centavos : null);
  const data = criar('input', { type: 'date', value: atual ? atual.data : hoje(), max: hoje() });
  abrirFormulario({
    titulo: 'Saldo da conta',
    campos: [campo('Quanto o banco mostra?', saldo.valor), saldo.marca, campo('De que dia?', data),
      criar('p', { classe: 'detalhe', texto: 'Se for de hoje, use o saldo que o banco mostra agora. Se for de outro dia, use o saldo do fim daquele dia.' }),
      criar('p', { classe: 'detalhe', texto: 'O que aconteceu antes já está dentro deste valor. Ele não conta como entrada.' })],
    salvar: () => {
      const centavos = saldo.ler();
      if (centavos === null) return 'Preencha o saldo, como 1.250,00.';
      if (!ehData(data.value) || data.value > hoje()) return 'Escolha uma data até hoje.';
      if (!atual || atual.centavos !== centavos || atual.data !== data.value) guardarSaldo(centavos, data.value);
      return '';
    },
    excluir: atual ? () => excluirComDesfazer('configuracoes', 'saldoConta', 'Saldo retirado. Os lançamentos continuam.') : null
  });
}

function formularioSaque(s) {
  const valor = campoDeValor(s ? s.centavos : 0);
  const data = criar('input', { type: 'date', value: s ? s.data : hoje() });
  abrirFormulario({
    titulo: s ? 'Editar saque' : 'Anotar saque',
    campos: [criar('div', { classe: 'lado-a-lado' }, campo('Quanto sacou?', valor), campo('Quando?', data)),
      criar('p', { classe: 'detalhe', texto: 'O saque sai do saldo, mas não é gasto. Quando gastar, lance com "Dinheiro" em "Como pagou?".' })],
    salvar: () => {
      const centavos = lerCentavos(valor.value);
      if (!centavos) return 'Preencha o valor, como 80 ou 80,50.';
      if (!ehData(data.value)) return 'Escolha a data.';
      salvarRegistro('saques', { id: s ? s.id : undefined, centavos, data: data.value });
      mostrarAviso('Saque anotado');
      return '';
    },
    excluir: s ? () => excluirComDesfazer('saques', s.id, 'Saque excluído') : null
  });
}

function conferirSaldo() {
  const s = saldoDaConta();
  const banco = campoDeSaldo(null);
  const resposta = criar('div', { 'aria-live': 'polite', classe: 'grupo' });
  const conferir = () => {
    const centavos = banco.ler();
    if (centavos === null) {
      resposta.replaceChildren(criar('p', { classe: 'erro', texto: 'Preencha o saldo, como 1.250,00.' }));
      return;
    }
    const diferenca = centavos - s.saldo;
    if (!diferenca) {
      resposta.replaceChildren(criar('p', { classe: 'forte', texto: 'Bateu! O app e o banco estão iguais.' }));
      return;
    }
    resposta.replaceChildren(
      criar('p', { classe: 'forte', texto: 'O banco tem ' + emReais(Math.abs(diferenca)) + (diferenca > 0 ? ' a mais' : ' a menos') + ' que o app.' }),
      criar('p', { texto: diferenca > 0 ? 'Pode faltar uma entrada, ou um gasto entrou repetido ou não saiu desta conta.'
        : 'Pode faltar um gasto, um saque, uma fatura paga ou dinheiro que você guardou.' }),
      botao('Importar o extrato', 'suave', () => { janela.close(); escolherArquivoDoBanco(); }),
      criar('p', { classe: 'detalhe', texto: 'Se não achar a diferença, recomece pelo saldo do banco. Nenhum lançamento muda.' }),
      botao('Usar o saldo do banco', 'link', () => {
        const antes = s.inicial;
        guardarSaldo(centavos, hoje());
        janela.close();
        desenhar();
        mostrarAviso('Saldo atualizado', 'Desfazer', () => { salvarConfig('saldoConta', antes); desenhar(); });
      }));
  };
  const janela = abrirJanela('Conferir com o banco',
    linhaValor('Saldo no app', emReais(s.saldo), 'forte'),
    criar('form', { novalidate: '', aoEnviar: conferir }, campo('Quanto o banco mostra agora?', banco.valor), banco.marca, botao('Conferir', 'principal')),
    resposta, botao('Fechar', 'link', () => janela.close()));
}

// Marcar a fatura como paga pergunta o valor e o dia, para o saldo bater.
function formularioPagamentoDeFatura(item) {
  const valor = campoDeValor(Math.max(0, item.centavos));
  const data = criar('input', { type: 'date', value: hoje(), max: hoje() });
  abrirFormulario({
    titulo: 'Pagar: ' + item.nome,
    campos: [criar('div', { classe: 'lado-a-lado' }, campo('Quanto pagou?', valor), campo('Quando?', data)),
      criar('p', { classe: 'detalhe', texto: 'Sai do saldo da conta, mas não entra de novo como gasto: as compras já contam uma por uma.' })],
    salvar: () => {
      const centavos = lerCentavos(valor.value);
      if (!centavos) return 'Preencha o valor, como 80 ou 80,50.';
      if (!ehData(data.value) || data.value > hoje()) return 'Escolha uma data até hoje.';
      salvarMarca('fatura', item.mes + '-01', item.idCartao, true, { centavos, pagoEm: data.value, doExtrato: false });
      mostrarAviso(item.nome + ' paga');
      return '';
    }
  });
}

/* ---------- Saques e faturas pagas que vêm no extrato ---------- */

function ehPagamentoDeFatura(descricao) {
  const n = soPalavras(descricao);
  return /\b(pagamento|pgto|pagto|pag)\b.*\b(fatura|cartao de credito|cartao credito)\b/.test(n) || /^fatura\b/.test(n);
}

// Coloca a situação nas linhas de saque e de pagamento de fatura.
function compararSaquesEFaturas(linhas, definir) {
  const usados = new Set();
  const saidas = linhas.filter(l => !l.situacao && l.sentido === 'saida' && l.data <= hoje());
  const jaEsta = (l, id, descricao, data) => {
    usados.add(id);
    l.par = { m: { id, descricao, data }, soVer: true };
    definir(l, 'ok', 'igual');
  };

  const deSaque = saidas.filter(l => /\bsaque\b/.test(soPalavras(l.descricao)));
  // Primeiro os que vieram desta mesma linha, depois os anotados à mão.
  deSaque.forEach(l => {
    const s = dados.saques.find(x => x.id === 'saque:' + l.chave);
    if (s && !s.excluido) jaEsta(l, s.id, 'Saque', s.data);
    else if (s && !s.desfeito) l.excluida = true;
  });
  deSaque.filter(l => !l.situacao).forEach(l => {
    const s = listar('saques').filter(x => !usados.has(x.id) && x.centavos === l.centavos && distanciaEmDias(x.data, l.data) <= 3 &&
      (!x.id.startsWith('saque:') || x.data === l.data))
      .sort((a, b) => distanciaEmDias(a.data, l.data) - distanciaEmDias(b.data, l.data))[0];
    if (s) { jaEsta(l, s.id, 'Saque', s.data); return; }
    l.saque = true;
    if (l.excluida) definir(l, 'fora', 'ignorar', 'Você já excluiu este saque');
    else definir(l, 'nova', 'saque');
  });

  saidas.filter(l => !l.situacao && ehPagamentoDeFatura(l.descricao)).forEach(l => {
    const proximas = listar('cartoes').flatMap(c => [-1, 0, 1].map(n => {
      const mes = somarMeses(mesDe(l.data), n);
      const marca = lerMarca('fatura', mes + '-01', c.id);
      return { id: idDaMarca('fatura', mes + '-01', c.id), idCartao: c.id, mes, nome: 'Fatura ' + c.nome + ' de ' + nomeDoMes(mes),
        marca: marca && marca.valor ? marca : null, total: totalDaFatura(c.id, mes), dias: distanciaEmDias(dataNoMes(mes, c.vencimento), l.data) };
    })).filter(f => !usados.has(f.id) && f.dias <= 12);
    const quandoPagou = f => f.marca.pagoEm || dataParaTexto(new Date(f.marca.atualizadoEm));
    const paga = proximas.find(f => f.marca && (!f.marca.centavos || f.marca.centavos === l.centavos) && (!f.marca.pagoEm || distanciaEmDias(quandoPagou(f), l.data) <= 5));
    if (paga) { jaEsta(l, paga.id, paga.nome, quandoPagou(paga)); return; }
    const abertas = proximas.filter(f => !f.marca).sort((a, b) => Math.abs(a.total - l.centavos) - Math.abs(b.total - l.centavos) || a.dias - b.dias);
    const f = abertas.find(x => x.total && Math.abs(x.total - l.centavos) <= l.centavos * .01) ||
      (new Set(abertas.map(x => x.idCartao)).size === 1 ? abertas.sort((a, b) => a.dias - b.dias)[0] : null);
    if (!f) return;
    usados.add(f.id);
    l.fatura = f;
    definir(l, 'nova', 'fatura');
  });
}

// O registro que um saque ou uma fatura paga do extrato vira.
function registroForaDosMovimentos(l) {
  if (l.acao === 'saque') return { colecao: 'saques', r: { id: 'saque:' + l.chave, centavos: l.centavos, data: l.data, desfeito: false } };
  return { colecao: 'marcas', r: { id: l.fatura.id, tipo: 'fatura', data: l.fatura.mes + '-01', valor: true, centavos: l.centavos, pagoEm: l.data, doExtrato: true } };
}
