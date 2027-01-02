// importar.js: lê a fatura do cartão ou o extrato da conta (Excel ou CSV),
// compara com o que já está no app e lança só o que falta.
// O arquivo é lido aqui no aparelho e não é guardado nem enviado.
//
// Para nunca repetir, cada linha do banco tem uma "chave" (de onde veio, data, valor,
// descrição, parcela e quantas vezes já apareceu). O lançamento guarda as chaves que já conferiu.

/* ---------- 1. Entender o arquivo ---------- */

function colunaDoBanco(titulo) {
  if (typeof titulo !== 'string') return '';
  const n = soPalavras(titulo);
  if (!n || /saldo|\bus\b|\busd\b|dolar|cotacao|cambio/.test(n)) return '';
  if (/^(data|date|dt|dia)\b/.test(n)) return /venc|contab|process|pagamento/.test(n) ? 'outraData' : 'data';
  if (/^(d c|c d|dc|debito credito|credito debito|inf|sinal|natureza|tipo.*)$/.test(n)) return 'letra';
  if (/^(entradas?|creditos?)\b/.test(n)) return 'entrada';
  if (/^(saidas?|debitos?)\b/.test(n)) return 'saida';
  if (/^(valor|value|amount|montante|quantia)\b/.test(n)) return 'valor';
  if (/^parcelas?\b/.test(n)) return 'parcela';
  if (/^(descricao|historico|lancamentos?|titulo|title|description|estabelecimento|transacao|detalhes?|memo|favorecido|destinatario|movimentacao|compra|local)\b/.test(n)) return 'descricao';
  return '';
}

// Uma linha é de títulos quando tem data, descrição e algum valor.
function colunasDaLinha(linha) {
  const c = { descricao: [] };
  linha.forEach((titulo, i) => {
    const qual = colunaDoBanco(titulo);
    if (qual === 'descricao') c.descricao.push(i);
    else if (qual && c[qual] === undefined) c[qual] = i;
  });
  if (c.data === undefined) c.data = c.outraData;
  const temValor = c.valor !== undefined || c.entrada !== undefined || c.saida !== undefined;
  return c.data !== undefined && c.descricao.length && temValor ? c : null;
}

// Aceita "1.234,56", "-R$ 75,00", "75,00 D", "(75,00)" e número do Excel.
// "letra" só existe quando o arquivo diz se é débito (D) ou crédito (C).
function lerValorDoBanco(valor) {
  if (typeof valor === 'number') return { centavos: Math.round(Math.abs(valor) * 100), negativo: valor < 0, letra: '' };
  let t = String(valor).replace(/[\u2212\u2013]/g, '-').replace(/r\$|brl|\s/gi, '');
  const letra = (/^.*\d([dc])$/i.exec(t) || [])[1];
  if (letra) t = t.slice(0, -1);
  if (!/^[-+(]?[\d.,]+[-)]?$/.test(t)) return null;
  const negativo = t.includes('-') || t.startsWith('(');
  t = t.replace(/[^\d.,]/g, '');
  if (t.includes(',') && t.lastIndexOf('.') > t.lastIndexOf(',')) t = t.replace(/,/g, ''); // 1,234.56
  const centavos = lerCentavos(t);
  return centavos === null ? null : { centavos, negativo, letra: letra ? letra.toUpperCase() : '' };
}

// Além de dd/mm/aaaa, aceita dd/mm/aa, dd/mm e "5 jan". Sem ano, vale a última vez que essa data passou.
function lerDataDoBanco(valor, base1904) {
  const direta = lerDataDaPlanilha(valor, base1904);
  if (direta || typeof valor === 'number') return direta;
  const t = semAcento(String(valor)).trim();
  const nomes = MESES.map(m => semAcento(m).slice(0, 3)).join('|');
  const achado = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}))?(?!\d)/.exec(t) ||
    new RegExp('^(\\d{1,2})[\\s/.-]*(?:de\\s+)?(' + nomes + ')[a-z]*\\.?(?:[\\s/.-]*(?:de\\s+)?(\\d{4}|\\d{2}))?(?!\\d)').exec(t);
  if (!achado) return '';
  const mes = /\d/.test(achado[2]) ? achado[2] : nomes.split('|').indexOf(achado[2]) + 1;
  const montar = ano => ano + '-' + doisDigitos(mes) + '-' + doisDigitos(achado[1]);
  let data = montar(achado[3] ? achado[3].padStart(4, '20') : hoje().slice(0, 4));
  if (!achado[3] && data > hoje()) data = montar(Number(hoje().slice(0, 4)) - 1);
  return ehData(data) ? data : '';
}

// Acha "2/10", "Parcela 2 de 10" ou "PARC 02/10" e tira da descrição.
function lerParcelaDoBanco(celula, descricao, base1904) {
  const valida = (n, t) => Number(t) >= 2 && Number(t) <= MAXIMO_PARCELAS && Number(n) >= 1 && Number(n) <= Number(t);
  let n = 0;
  let t = 0;
  let limpa = descricao;
  const usar = (a, b) => { if (!n && valida(a, b)) { n = Number(a); t = Number(b); } };
  if (typeof celula === 'number' && celula > 20000) {
    const data = lerDataDaPlanilha(celula, base1904); // o Excel trocou "02/10" por uma data
    usar(data.slice(8), data.slice(5, 7));
  } else {
    const achado = /(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/.exec(String(celula || ''));
    if (achado) usar(achado[1], achado[2]);
  }
  const escrita = /[\s(-]*\bparc(?:ela)?\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\)?/i.exec(descricao) ||
    /[\s(-]*(\d{1,2})\/(\d{1,2})\)?\s*$/.exec(descricao);
  if (escrita && valida(escrita[1], escrita[2])) {
    usar(escrita[1], escrita[2]);
    limpa = descricao.replace(escrita[0], ' ');
  }
  return { n, t, descricao: limpa.replace(/\s+/g, ' ').trim() || descricao };
}

// "LOJA DO BAIRRO" vira "Loja do Bairro". Quem já tem minúsculas fica como está.
function arrumarDescricao(texto) {
  if (/[a-zà-ÿ]/.test(texto)) return texto;
  return texto.toLowerCase().replace(/(^|[^a-zà-ÿ0-9])([a-zà-ÿ]+)/g, (tudo, antes, palavra) =>
    antes + (antes && /^(d[aeo]s?|e|em|n[ao]|com|para|por)$/.test(palavra) ? palavra : palavra[0].toUpperCase() + palavra.slice(1)));
}

// Devolve { linhas, puladas, semSinal } ou { erro }. "mapa" são as colunas que a pessoa escolheu.
function lerLinhasDoBanco({ abas, base1904 }, fatura, mapa) {
  const linhas = [];
  let puladas = 0;
  let achouTitulos = Boolean(mapa);
  abas.forEach(aba => {
    let c = mapa || null;
    aba.forEach(linha => {
      const titulos = colunasDaLinha(linha);
      if (titulos && !mapa) { c = titulos; achouTitulos = true; return; }
      if (!c) return;
      const celula = i => i === undefined || linha[i] === undefined ? '' : linha[i];
      const textos = c.descricao.map(i => String(celula(i)).replace(/\s+/g, ' ').trim()).filter(Boolean);
      const escrita = textos.filter((x, i) => !textos.some((y, j) => j !== i && (soPalavras(y).includes(soPalavras(x)) && (y.length > x.length || j < i)))).join(' - ');
      if (!escrita || /^(s ?a ?l ?d ?o|sub ?total|total|limite)\b/.test(soPalavras(escrita))) return;
      let v = null;
      let letra = '';
      if (c.valor !== undefined) v = lerValorDoBanco(celula(c.valor));
      const entrou = v ? null : lerValorDoBanco(celula(c.entrada));
      const saiu = v ? null : lerValorDoBanco(celula(c.saida));
      if (saiu && saiu.centavos) { v = saiu; letra = 'D'; } else if (entrou && entrou.centavos) { v = entrou; letra = 'C'; }
      const data = lerDataDoBanco(celula(c.data), base1904);
      if (!v) return;
      if (!v.centavos || !ehCentavos(v.centavos)) return;
      if (!data) { puladas++; return; }
      const marca = soPalavras(String(celula(c.letra)));
      if (!letra) letra = v.letra || (/^(d|debito|saida)$/.test(marca) ? 'D' : /^(c|credito|entrada)$/.test(marca) ? 'C' : '');
      const p = fatura ? lerParcelaDoBanco(celula(c.parcela), escrita, base1904) : { n: 0, t: 0, descricao: escrita };
      linhas.push({ data, centavos: v.centavos, negativo: v.negativo, letra, n: p.n, t: p.t, descricao: arrumarDescricao(p.descricao).slice(0, 120) });
    });
  });
  if (!achouTitulos) return { erro: 'colunas' };
  if (!linhas.length) return { erro: 'vazio' };

  // Na fatura, cada banco usa um sinal: as compras são a maioria das linhas.
  const ehPagamento = l => /\b(pagamento|pgto|pagto|pag)\b/.test(soPalavras(l.descricao));
  const semLetra = linhas.filter(l => !l.letra);
  const comuns = semLetra.filter(l => !ehPagamento(l));
  const comprasNegativas = comuns.filter(l => l.negativo).length > comuns.length / 2;
  const semSinal = !fatura && semLetra.length > 0 && !semLetra.some(l => l.negativo);
  linhas.forEach(l => {
    if (l.letra) l.sentido = l.letra === 'D' ? 'saida' : 'entrada';
    else if (fatura) l.sentido = l.negativo === comprasNegativas ? 'saida' : 'entrada';
    else if (semSinal) l.sentido = /\b(recebid[oa]|credito|salario|rendimentos?|deposito|estorno|reembolso)\b/.test(soPalavras(l.descricao)) ? 'entrada' : 'saida';
    else l.sentido = l.negativo ? 'saida' : 'entrada';
    l.pagamento = fatura && l.sentido === 'entrada' && ehPagamento(l);
  });
  return { linhas, puladas, semSinal };
}

/* ---------- 2. Comparar com o app ---------- */

// Palavras que aparecem em quase todo extrato e não ajudam a reconhecer.
const PALAVRAS_DE_BANCO = new Set(('pix enviado enviada recebido recebida transferencia transf pagamento pgto compra cartao credito debito conta ' +
  'para com dos das por boleto qrcode code qr ted doc ltda loja fatura valor').split(' '));

function palavrasFortes(texto) {
  return soPalavras(texto).split(' ').filter(p => p.length >= 3 && !/\d/.test(p) && !PALAVRAS_DE_BANCO.has(p));
}

function parecidas(a, b) {
  const daOutra = palavrasFortes(b);
  return palavrasFortes(a).some(p => daOutra.some(q => p === q || (p.length >= 5 && q.startsWith(p)) || (q.length >= 5 && p.startsWith(q))));
}

// O que muda dinheiro de lugar, mas não é gasto nem entrada.
function motivoParaNaoEntrar(l, fatura) {
  if (fatura) return l.pagamento ? 'Pagamento da fatura: as compras já contam uma por uma' : '';
  if (l.data > hoje()) return 'Ainda não aconteceu';
  const n = soPalavras(l.descricao);
  if (/\brend(imentos?)?\b/.test(n)) return '';
  if (l.sentido === 'saida' && ehPagamentoDeFatura(l.descricao)) return 'Pagamento de fatura: marque a fatura como paga em Despesas e receitas previstas';
  if (/\b(aplicacao|resgate|poupanca|cdb|rdb)\b/.test(n)) return 'Dinheiro guardado ou resgatado: anote na caixinha';

  if (/\b(entre contas|mesma titularidade|entre suas contas)\b/.test(n)) return 'Transferência entre as suas contas';
  return '';
}

function distanciaEmDias(a, b) { return Math.abs(numeroDoDia(a) - numeroDoDia(b)); }

function distanciaEmMeses(a, b) {
  const n = mes => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5));
  return Math.abs(n(a) - n(b));
}

function parcelaEscrita(l) { return l.t ? l.n + '/' + l.t : ''; }

// O lançamento já foi conferido com outra linha deste mesmo cartão ou extrato?
// Se a data e o valor são iguais, pode ser a mesma linha com outro texto: aí ainda vale comparar.
function jaFoiConferido(m, origem, l) {
  return (m.linhas || []).some(chave => {
    const [de, data, sentido, centavos, , parcela] = chave.split('|');
    return de === origem && parcela === parcelaEscrita(l) && !(data === l.data && sentido === l.sentido && Number(centavos) === l.centavos);
  });
}

// Usado na lista de movimentações.
function foiConferido(m, numero) {
  return (m.linhas || []).some(chave => {
    const parcela = chave.split('|')[5];
    return !parcela || m.parcelas === 1 || Number(parcela.split('/')[0]) === numero;
  });
}

// Compara uma linha com um lançamento do app. Devolve null quando não pode ser o mesmo.
function compararUm(l, m, origem, idCartao, mes) {
  if (jaFoiConferido(m, origem, l) || m.pagou === 'pessoa') return null;
  const dias = distanciaEmDias(l.data, m.data);
  const parecida = parecidas(l.descricao, m.descricao);
  const sugestao = l.sugestao.id;
  const outraCategoria = Boolean(sugestao && m.categoria && sugestao !== m.categoria && grupoDaCategoria(sugestao) !== grupoDaCategoria(m.categoria));
  const perto = dias <= (m.id.startsWith('pagamento:') ? 10 : 5);
  const reforco = parecida || (dias <= 1 && !outraCategoria);
  const custo = Math.min(dias, 10) + (parecida ? 0 : 4);
  const saida = l.sentido === 'saida';

  if (!idCartao) {
    const mesmoLado = saida ? m.tipo === 'gasto' && !m.estorno : m.tipo === 'entrada' || m.estorno;
    return m.forma !== 'cartao' && mesmoLado && m.centavos === l.centavos && perto ? { custo, certo: reforco } : null;
  }

  if (m.tipo !== 'gasto' || Boolean(m.estorno) === saida) return null;
  const esperado = somarMeses(mes, l.t ? 1 - l.n : 0); // mês da primeira fatura
  const quase = (a, b) => Math.abs(a - b) <= (l.t || 0); // as parcelas podem variar em centavos
  const fatura = 'fatura de ' + nomeDoMes(mes);
  if (m.forma === 'cartao' && m.cartao === idCartao) {
    const primeiro = m.primeiroMes || mesDe(m.data);
    const fora = distanciaEmMeses(primeiro, esperado);
    const mudarMes = fora ? { ajuste: { primeiroMes: esperado }, nota: 'No app está em outra fatura. Vai passar para a ' + fatura } : {};
    if (m.parcelas === (l.t || 1) && fora <= 1 && quase(valorDaParcela(m.centavos, m.parcelas, l.t ? l.n : 1), l.centavos) && (l.t || perto)) {
      return { custo: custo + fora * 5, certo: !fora && (reforco || (Boolean(l.t) && dias <= 5)), ...mudarMes };
    }
    if (l.t && m.parcelas === 1 && perto && !(m.linhas || []).length) {
      const ajuste = { parcelas: l.t, primeiroMes: esperado };
      const nota = 'No app está à vista. Vai passar para ' + l.t + ' parcelas';
      if (quase(m.centavos, l.centavos * l.t)) return { custo: custo + 10, certo: false, ajuste, nota };
      if (m.centavos === l.centavos && !m.pessoa) return { custo: custo + 12, certo: false, ajuste: { ...ajuste, centavos: l.centavos * l.t }, nota };
    }
    const i = mesesDoMovimento(m).indexOf(mes);
    if (!l.t && m.parcelas > 1 && i >= 0 && Math.abs(valorDaParcela(m.centavos, m.parcelas, i + 1) - l.centavos) <= m.parcelas) {
      return { custo: custo + 10, certo: parecida };
    }
    return null;
  }
  // Foi lançado sem dizer como pagou.
  if (m.forma === 'nao' && saida && perto && !(m.linhas || []).length && quase(m.centavos, l.centavos * (l.t || 1))) {
    return { custo: custo + 8, certo: false, ajuste: { forma: 'cartao', cartao: idCartao, parcelas: l.t || 1, primeiroMes: esperado },
      nota: 'No app está sem a forma de pagamento. Vai passar para a ' + fatura };
  }
  return null;
}

// Uma despesa ou receita prevista que esta linha pode ser. Se houver dúvida entre duas, não escolhe.
function contaQueCombina(l, usadas) {
  const proximas = [-1, 0, 1].flatMap(n => listar('contas').filter(c => ehReceita(c) === (l.sentido === 'entrada')).flatMap(c => contaNoMes(c, somarMeses(mesDe(l.data), n))))
    .filter(i => !i.paga && !usadas.has(idDoPagamento(i.conta, i.chave)) && distanciaEmDias(i.data, l.data) <= 10)
    .sort((a, b) => distanciaEmDias(a.data, l.data) - distanciaEmDias(b.data, l.data));
  const diferenca = i => Math.abs(i.centavos - l.centavos) / i.centavos;
  const unica = itens => new Set(itens.map(i => i.conta.id)).size === 1 ? itens[0] : null;
  const texto = ' ' + soPalavras(l.descricao) + ' ';
  const peloNome = proximas.filter(i => texto.includes(' ' + soPalavras(i.nome) + ' ') && diferenca(i) <= .5);
  if (peloNome.length) return unica(peloNome);
  return unica(proximas.filter(i => diferenca(i) <= .01 && distanciaEmDias(i.data, l.data) <= 5 &&
    (!l.sugestao.id || !i.conta.categoria || l.sugestao.id === i.conta.categoria)));
}

// Dá a cada linha uma situação: 'ok' (já está), 'conferir', 'nova' ou 'fora', e o que fazer com ela ("acao").
function compararComApp(lidas, idCartao, mes) {
  const origem = idCartao ? 'fatura:' + idCartao : 'extrato';
  const vezes = {};
  const linhas = lidas.map(l => {
    const base = [origem, l.data, l.sentido, l.centavos, soPalavras(l.descricao), parcelaEscrita(l)].join('|');
    vezes[base] = (vezes[base] || 0) + 1;
    const sugestao = sugestaoDeCategoria(l.descricao, l.sentido === 'entrada' && !idCartao ? 'entrada' : 'gasto');
    return { ...l, chave: base + '|' + vezes[base], sugestao, categoria: sugestao.id, situacao: '', acao: '', nota: '', par: null };
  });
  const usados = new Set();
  const definir = (l, situacao, acao, nota) => Object.assign(l, { situacao, acao, nota: nota || '' });

  // 1. Linhas que o app já conferiu antes
  const porChave = new Map();
  dados.movimentos.forEach(m => (m.linhas || []).forEach(chave => {
    if (!porChave.has(chave) || porChave.get(chave).excluido) porChave.set(chave, m);
  }));
  linhas.forEach(l => {
    const m = porChave.get(l.chave);
    if (m && !m.excluido) {
      usados.add(m.id);
      l.par = { m, conferido: true };
      definir(l, 'ok', 'igual');
    } else if (m) l.excluida = true;
  });

  // 2. Saques, faturas pagas e o que não é gasto nem entrada
  if (!idCartao) compararSaquesEFaturas(linhas, definir);
  linhas.filter(l => !l.situacao).forEach(l => {
    const motivo = motivoParaNaoEntrar(l, Boolean(idCartao));
    if (motivo) definir(l, 'fora', 'ignorar', motivo);
  });

  // 3. Junta cada linha com um lançamento só, começando pelos pares mais parecidos
  const pares = [];
  const abertas = linhas.filter(l => !l.situacao);
  listar('movimentos').filter(m => !usados.has(m.id)).forEach(m => abertas.forEach(l => {
    const r = compararUm(l, m, origem, idCartao, mes);
    if (r) pares.push({ l, m, ...r });
  }));
  if (!idCartao) {
    const outros = [...listar('acertos').map(a => ({ a, descricao: 'Acerto com ' + nomeDaPessoa(a.pessoa), sai: a.sentido === 'paguei' })),
      ...listar('guardados').map(a => ({ a, descricao: a.tipo === 'guardar' ? 'Guardado na caixinha' : 'Resgate da caixinha', sai: a.tipo === 'guardar' }))];
    outros.forEach(({ a, descricao, sai }) => abertas.forEach(l => {
      const dias = distanciaEmDias(a.data, l.data);
      if (a.centavos === l.centavos && sai === (l.sentido === 'saida') && dias <= 5) {
        pares.push({ l, m: { id: a.id, descricao, data: a.data }, soVer: true, custo: dias + 3, certo: parecidas(l.descricao, descricao) });
      }
    }));
  }
  pares.sort((a, b) => a.custo - b.custo).forEach(p => {
    if (p.l.par || usados.has(p.m.id)) return;
    usados.add(p.m.id);
    p.l.par = p;
    definir(p.l, p.certo ? 'ok' : 'conferir', 'igual', p.nota || (p.certo ? '' : 'Parece que já está no app'));
  });

  // 4. Despesas e receitas previstas, e o que sobrou é novo
  const pagas = new Set();
  const pessoas = listar('pessoas').filter(p => soPalavras(p.nome));
  linhas.filter(l => !l.situacao).forEach(l => {
    if (l.excluida) { definir(l, 'fora', 'ignorar', 'Você já excluiu este lançamento'); return; }
    const conta = (l.sentido === 'saida' || !idCartao) && !l.t ? contaQueCombina(l, pagas) : null;
    if (conta) {
      pagas.add(idDoPagamento(conta.conta, conta.chave));
      l.conta = conta;
      definir(l, 'nova', 'conta');
      return;
    }
    const pessoa = !idCartao && pessoas.find(p => (' ' + soPalavras(l.descricao) + ' ').includes(' ' + soPalavras(p.nome) + ' '));
    if (pessoa) definir(l, 'conferir', 'ignorar', 'Pode ser um acerto com ' + pessoa.nome + '. Se for, anote em Contas compartilhadas');
    else definir(l, 'nova', l.sentido === 'entrada' && !idCartao ? 'entrada' : 'gasto', l.sugestao.ambigua ? 'Confira a categoria' : '');
  });

  // 5. O que está no app e não veio no arquivo
  const datas = lidas.map(l => l.data).sort();
  const sobraram = idCartao
    ? lancamentosDoMes(mes).filter(i => i.m.tipo === 'gasto' && i.m.forma === 'cartao' && i.m.cartao === idCartao && !usados.has(i.m.id))
    : listar('movimentos').filter(m => m.forma !== 'cartao' && m.forma !== 'dinheiro' && m.pagou !== 'pessoa' && !(m.linhas || []).length &&
      m.data >= datas[0] && m.data <= datas[datas.length - 1] && !usados.has(m.id)).map(m => ({ m, total: m.centavos }));
  return { linhas, sobraram };
}

/* ---------- 3. Salvar ---------- */

function formaDoExtrato(descricao) {
  const n = soPalavras(descricao);
  return /\bpix\b/.test(n) ? 'pix' : /\bboleto\b/.test(n) ? 'boleto' : /\b(debito|compra)\b/.test(n) ? 'debito' : 'nao';
}

// O lançamento que uma linha vira.
function lancamentoDaLinha(l, idCartao, mes) {
  const vezes = l.t && l.acao === 'gasto' ? l.t : 1;
  const entrada = l.acao === 'entrada' || (l.acao === 'conta' && l.conta.entrada);
  return {
    tipo: entrada ? 'entrada' : 'gasto', descricao: l.conta && l.acao === 'conta' ? l.conta.nome : l.descricao,
    centavos: l.centavos * vezes, data: l.data,
    forma: entrada ? 'nao' : idCartao ? 'cartao' : formaDoExtrato(l.descricao), cartao: entrada ? '' : idCartao,
    parcelas: vezes, primeiroMes: idCartao ? somarMeses(mes, vezes > 1 ? 1 - l.n : 0) : '',
    categoria: l.conta && l.acao === 'conta' ? l.conta.conta.categoria : l.categoria,
    pessoa: '', pagou: 'eu', minhaParte: 0, linhas: [l.chave],
    estorno: Boolean(idCartao) && l.sentido === 'entrada', doExtrato: !idCartao, desde: vezes > 1 && l.n > 1 ? mes : ''
  };
}

// Os registros que vão mudar: os novos e os que só ganham a marca de conferido.
function mudancasDaImportacao(linhas, idCartao, mes) {
  const novos = [];
  const conferidos = [];
  const outros = []; // saques e faturas pagas
  const reservados = new Set();
  linhas.forEach(l => {
    if (l.acao === 'igual') {
      if (l.par.conferido || l.par.soVer) return;
      const { m, ajuste } = l.par;
      conferidos.push({ id: m.id, linhas: [...new Set([...(m.linhas || []), l.chave])], ...ajuste });
    } else if (l.acao === 'saque' || l.acao === 'fatura') outros.push(registroForaDosMovimentos(l));
    else if (l.acao !== 'ignorar') {
      // O id vem da linha: importar o mesmo arquivo em dois aparelhos não repete nada.
      const base = l.acao === 'conta' ? idDoPagamento(l.conta.conta, l.conta.chave) : 'importado:' + l.chave;
      let id = base;
      for (let n = 2; buscar('movimentos', id) || reservados.has(id); n++) id = base + ':' + n;
      reservados.add(id);
      novos.push({ id, ...lancamentoDaLinha(l, idCartao, mes) });
    }
  });
  return { novos, conferidos, outros };
}

function salvarImportacao(linhas, idCartao, mes) {
  const { novos, conferidos, outros } = mudancasDaImportacao(linhas, idCartao, mes);
  const antes = [...novos, ...conferidos].map(r => {
    const m = buscar('movimentos', r.id);
    return m ? { ...JSON.parse(JSON.stringify(m)), linhas: m.linhas || [] } : { id: r.id, linhas: [], excluido: true };
  });
  if (!salvarVarios('movimentos', [...novos, ...conferidos])) return false;
  const desfazerMovimentos = () => salvarVarios('movimentos', antes);
  const das = colecao => outros.filter(o => o.colecao === colecao).map(o => o.r);
  if (outros.length && !(salvarVarios('saques', das('saques')) && salvarVarios('marcas', das('marcas')))) {
    desfazerMovimentos();
    salvarVarios('saques', das('saques').map(r => ({ ...r, excluido: true })));
    return false;
  }
  // Aprende com as categorias que a pessoa trocou.
  linhas.filter(l => l.trocou && l.categoria && ['gasto', 'entrada', 'unico'].includes(l.acao))
    .forEach(l => lembrarCategoria(trechoEstavel(l.descricao), l.categoria, l.acao === 'entrada' ? 'entrada' : 'gasto'));
  desenhar();
  const quantos = novos.length + outros.length;
  const partes = [quantos ? contar(quantos, 'lançado', 'lançados') : '', conferidos.length ? contar(conferidos.length, 'conferido', 'conferidos') : ''];
  mostrarAviso(partes.filter(Boolean).join(' e '), 'Desfazer', () => {
    desfazerMovimentos();
    // O saque desfeito some de vez desta lista, para poder ser importado de novo.
    salvarVarios('saques', das('saques').map(r => ({ ...r, excluido: true, desfeito: true })));
    salvarVarios('marcas', das('marcas').map(r => ({ ...r, valor: false })));
    desenhar();
  });
  return true;
}

// O maior pedaço da descrição sem números: serve de regra para as próximas vezes.
function trechoEstavel(descricao) {
  const trechos = [[]];
  soPalavras(descricao).split(' ').forEach(p => { if (/\d/.test(p)) trechos.push([]); else trechos[trechos.length - 1].push(p); });
  const maior = trechos.map(t => t.join(' ')).sort((a, b) => b.length - a.length)[0];
  return palavrasFortes(maior).length ? maior : soPalavras(descricao);
}

function contar(n, um, muitos) { return n + ' ' + (n === 1 ? um : muitos); }

/* ---------- 4. Telas ---------- */

function escolherArquivoDoBanco() {
  const cartoes = listar('cartoes');
  const opcoes = { extrato: 'Extrato da conta' };
  cartoes.forEach(c => { opcoes['cartao:' + c.id] = 'Fatura do cartão ' + c.nome; });
  const oQue = lista(opcoes, 'extrato');
  const janela = abrirJanela('Importar fatura ou extrato',
    criar('p', { texto: 'Baixe o arquivo no site ou no aplicativo do banco, em Excel (.xlsx) ou CSV. Antes de salvar, você confere tudo.' }),
    campo('O que é o arquivo?', oQue),
    cartoes.length ? null : criar('p', { classe: 'detalhe', texto: 'Para importar uma fatura, cadastre o cartão primeiro.' }),
    botao('Escolher o arquivo', 'principal', () => {
      const idCartao = oQue.value.startsWith('cartao:') ? oQue.value.slice(7) : '';
      janela.close();
      abrirArquivoDoBanco(idCartao);
    }),
    cartoes.length ? null : botao('Cadastrar cartão', 'suave', () => { janela.close(); formularioCartao(null); }),
    criar('p', { classe: 'detalhe', texto: 'O arquivo é lido só neste aparelho. O app não guarda nem envia o arquivo.' }),
    botao('Cancelar', 'link', () => janela.close()));
}

function abrirArquivoDoBanco(idCartao) {
  const seletor = criar('input', { type: 'file', accept: '.xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', hidden: true });
  document.body.append(seletor);
  seletor.addEventListener('cancel', () => seletor.remove());
  seletor.addEventListener('change', async () => {
    const arquivo = seletor.files[0];
    seletor.remove();
    if (!arquivo) return;
    const problema = texto => abrirJanelaDeProblema(texto, idCartao);
    try {
      const comeco = new Uint8Array(await arquivo.slice(0, 4).arrayBuffer());
      if (comeco[0] === 0xD0 && comeco[1] === 0xCF) {
        problema('Este arquivo é do Excel antigo (.xls) ou tem senha. Abra no Excel ou no Google Planilhas, salve como .xlsx e tente de novo.');
        return;
      }
      if (comeco[0] === 0x25 && comeco[1] === 0x50) { problema('Este arquivo é um PDF. Baixe do banco em Excel ou CSV.'); return; }
      const planilha = await lerPlanilha(arquivo);
      const lido = lerLinhasDoBanco(planilha, Boolean(idCartao));
      if (lido.erro === 'colunas') escolherColunas(planilha, idCartao);
      else if (lido.erro) problema('Entendi as colunas, mas não achei nenhum lançamento neste arquivo.');
      else conferirComApp(lido, idCartao);
    } catch (erro) {
      problema(erro.message === 'sem descompressor' ? 'Este aparelho não abre .xlsx. Salve a planilha como .csv e tente de novo.'
        : 'Não consegui abrir este arquivo. Confira se é Excel (.xlsx) ou CSV.');
    }
  });
  seletor.click();
}

function abrirJanelaDeProblema(texto, idCartao) {
  const janela = abrirJanela('Não deu para importar', criar('p', { texto }),
    botao('Escolher outro arquivo', 'principal', () => { janela.close(); abrirArquivoDoBanco(idCartao); }),
    botao('Fechar', 'link', () => janela.close()));
}

// Quando os títulos do banco são diferentes, a pessoa mostra qual coluna é qual.
function escolherColunas(planilha, idCartao) {
  const ehLinhaComData = linha => linha.some(c => c !== '' && lerDataDoBanco(c, planilha.base1904) && typeof c === 'string') ||
    linha.some(c => typeof c === 'number' && c > 40000 && c < 60000 && Number.isInteger(c));
  const aba = planilha.abas.find(a => a.some(ehLinhaComData));
  if (!aba) { abrirJanelaDeProblema('Não achei datas neste arquivo. Confira se é a fatura ou o extrato.', idCartao); return; }
  const exemplo = aba.find(ehLinhaComData);
  const ehDataAqui = c => typeof c === 'number' ? c > 40000 && c < 60000 : Boolean(lerDataDoBanco(c, planilha.base1904));
  const opcoes = {};
  exemplo.forEach((c, i) => {
    if (c !== '') opcoes['c' + i] = 'Coluna ' + (i + 1) + ': ' + (ehDataAqui(c) ? dataCurta(lerDataDoBanco(c, planilha.base1904)) : String(c).slice(0, 30));
  });
  const achar = regra => { const i = exemplo.findIndex(c => c !== '' && regra(c)); return 'c' + i; };
  const data = lista(opcoes, achar(ehDataAqui));
  const descricao = lista(opcoes, achar(c => typeof c === 'string' && !ehDataAqui(c) && !lerValorDoBanco(c)));
  const valor = lista(opcoes, achar(c => !ehDataAqui(c) && lerValorDoBanco(c)));
  const saida = lista({ '': 'Não tem', ...opcoes }, '');
  const numero = el => el.value ? Number(el.value.slice(1)) : undefined;
  const erro = criar('p', { classe: 'erro', role: 'alert' });
  const janela = abrirJanela('Qual coluna é qual?',
    criar('p', { texto: 'Não reconheci os títulos deste arquivo. Escolha pelo exemplo de uma linha.' }),
    campo('Data', data), campo('Descrição', descricao), campo('Valor (ou só as entradas)', valor), campo('Saídas, se ficarem em outra coluna', saida), erro,
    botao('Continuar', 'principal', () => {
      const mapa = { data: numero(data), descricao: [numero(descricao)] };
      if (saida.value) { mapa.entrada = numero(valor); mapa.saida = numero(saida); } else mapa.valor = numero(valor);
      const lido = lerLinhasDoBanco(planilha, Boolean(idCartao), mapa);
      if (lido.erro) { erro.textContent = 'Com estas colunas não achei nenhum lançamento. Confira as escolhas.'; return; }
      janela.close();
      conferirComApp(lido, idCartao);
    }),
    botao('Cancelar', 'link', () => janela.close()));
}

// A fatura mais provável é a que mais aparece nas datas das compras.
function mesProvavel(linhas, idCartao) {
  const conta = {};
  const semParcela = linhas.filter(l => !l.t && !l.pagamento);
  (semParcela.length ? semParcela : linhas).forEach(l => {
    const mes = mesDaFatura(acharCartao(idCartao), l.data);
    conta[mes] = (conta[mes] || 0) + 1;
  });
  return Object.entries(conta).sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0][0];
}

function conferirComApp(lido, idCartao) {
  const corpo = criar('div', { classe: 'grupo' });
  const provavel = idCartao ? mesProvavel(lido.linhas, idCartao) : '';
  const meses = {};
  if (idCartao) [-3, -2, -1, 0, 1, 2, 3].forEach(n => { const m = somarMeses(provavel, n); meses[m] = nomeDoMes(m, true); });
  const mes = lista(meses, provavel);
  mes.addEventListener('change', () => preencherConferencia(corpo, lido, idCartao, mes.value, () => janela.close()));
  const janela = abrirJanela(idCartao ? 'Conferir a fatura' : 'Conferir o extrato',
    idCartao ? campo('Mês em que esta fatura vence', mes) : null, corpo,
    botao('Cancelar', 'link', () => janela.close()));
  preencherConferencia(corpo, lido, idCartao, idCartao ? mes.value : '', () => janela.close());
}

function preencherConferencia(corpo, lido, idCartao, mes, fechar) {
  const { linhas, sobraram } = compararComApp(lido.linhas, idCartao, mes);
  const quais = situacao => linhas.filter(l => l.situacao === situacao);
  const resumo = criar('p', { 'aria-live': 'polite' });
  const salvar = botao('', 'principal', () => { if (salvarImportacao(linhas, idCartao, mes)) fechar(); });
  const atualizar = () => {
    const { novos, conferidos, outros } = mudancasDaImportacao(linhas, idCartao, mes);
    const quantos = novos.length + outros.length;
    salvar.hidden = !quantos && !conferidos.length;
    salvar.textContent = quantos ? 'Lançar ' + quantos : 'Salvar a conferência';
    resumo.textContent = salvar.hidden ? 'Nada para lançar.' : 'Nada é salvo antes de você tocar no botão.';
  };
  // Trocar a categoria de uma linha vale para as outras iguais que ainda não foram mexidas.
  const seletores = [];
  const aoTrocar = l => {
    l.trocou = true;
    seletores.forEach(s => {
      if (s.l === l || s.l.trocou || s.l.acao !== l.acao || trechoEstavel(s.l.descricao) !== trechoEstavel(l.descricao)) return;
      s.l.categoria = l.categoria;
      s.el.value = l.categoria;
    });
  };
  const desenhadas = itens => itens.map(l => linhaDaConferencia(l, idCartao, atualizar, aoTrocar, seletores));
  const fechada = (titulo, itens) => itens.length ? criar('details', {}, criar('summary', { texto: titulo + ' (' + itens.length + ')' }), itens) : null;
  const totalDoArquivo = linhas.filter(l => !l.pagamento).reduce((t, l) => t + (l.sentido === 'saida' ? l.centavos : -l.centavos), 0);

  corpo.replaceChildren(...[
    criar('div', {},
      criar('p', { classe: 'forte', texto: [contar(linhas.length, 'linha no arquivo', 'linhas no arquivo'), quais('ok').length + ' já no app',
        contar(quais('nova').length, 'nova', 'novas'), quais('conferir').length + ' para conferir'].join(' · ') }),
      idCartao ? linhaValor('Total desta fatura no arquivo', emReais(totalDoArquivo)) : null,
      idCartao ? linhaValor('Total dela no app hoje', emReais(totalDaFatura(idCartao, mes))) : null,
      lido.puladas ? criar('p', { classe: 'detalhe', texto: contar(lido.puladas, 'linha sem data ficou de fora.', 'linhas sem data ficaram de fora.') }) : null,
      lido.semSinal ? criar('p', { classe: 'erro', texto: 'Este arquivo não diz o que entrou e o que saiu. Confira linha por linha.' }) : null),
    quais('conferir').length ? criar('div', {}, criar('h3', { texto: 'Confira estas' }), desenhadas(quais('conferir'))) : null,
    quais('nova').length ? criar('div', {}, criar('h3', { texto: 'Faltam no app' }), desenhadas(quais('nova'))) : null,
    criar('div', {},
      fechada('Já estão no app', desenhadas(quais('ok'))),
      fechada('Não entram', desenhadas(quais('fora'))),
      fechada('Só no app, não no arquivo', sobraram.length ? [
        criar('p', { classe: 'detalhe', texto: idCartao ? 'Podem estar em outra fatura ou ter outro valor. Nada é apagado.' : 'Podem ser de outra conta ou ter outro valor ou data. Nada é apagado.' }),
        ...sobraram.map(i => criar('div', { classe: 'importada' }, linhaValor(i.m.descricao, emReais(i.total)), criar('div', { classe: 'detalhe', texto: dataCurta(i.m.data) })))] : [])),
    resumo, salvar
  ].filter(Boolean));
  atualizar();
}

function linhaDaConferencia(l, idCartao, atualizar, aoTrocar, seletores) {
  const estorno = Boolean(idCartao) && l.sentido === 'entrada';
  const acoes = {};
  if (l.par) acoes.igual = 'Já está: ' + l.par.m.descricao + ', ' + dataCurta(l.par.m.data);
  if (l.conta) acoes.conta = (l.conta.entrada ? 'Lançar e marcar como recebida: ' : 'Lançar e pagar a conta: ') + l.conta.nome;
  if (l.saque) acoes.saque = 'Anotar como saque';
  if (l.fatura) acoes.fatura = 'Marcar como paga: ' + l.fatura.nome;
  if (idCartao) acoes.gasto = estorno ? 'Lançar como estorno' : l.t ? 'Lançar em ' + l.t + ' parcelas' : 'Lançar';
  else { acoes.gasto = 'Lançar como gasto'; acoes.entrada = 'Lançar como entrada'; }
  if (l.t) acoes.unico = 'Lançar só este valor';
  acoes.ignorar = 'Não lançar';
  const acao = lista(acoes, l.acao);
  acao.setAttribute('aria-label', 'O que fazer com ' + l.descricao);
  const tipo = () => l.acao === 'entrada' ? 'entrada' : 'gasto';
  const categoria = listaDeCategorias(l.categoria, tipo());
  categoria.setAttribute('aria-label', 'Categoria de ' + l.descricao);
  seletores.push({ l, el: categoria });
  const mostrar = () => { categoria.hidden = !['gasto', 'entrada', 'unico'].includes(l.acao); };
  acao.addEventListener('change', () => {
    const antes = tipo();
    l.acao = acao.value;
    if (tipo() !== antes) {
      l.categoria = sugerirCategoria(l.descricao, tipo());
      l.trocou = false;
      preencherCategorias(categoria, l.categoria, tipo());
    }
    mostrar();
    atualizar();
  });
  categoria.addEventListener('change', () => { l.categoria = categoria.value; aoTrocar(l); });
  mostrar();
  const entrou = l.sentido === 'entrada';
  return criar('div', { classe: 'importada' },
    linhaValor(l.descricao, (entrou ? '+ ' : '') + emReais(l.centavos), entrou ? 'entrada' : ''),
    criar('div', { classe: 'detalhe', texto: [dataCurta(l.data), l.t ? 'parcela ' + l.n + ' de ' + l.t : ''].filter(Boolean).join(' · ') }),
    l.nota ? criar('div', { classe: 'detalhe nota', texto: l.nota + '.' }) : null,
    criar('div', { classe: 'lado-a-lado' }, acao, categoria));
}
