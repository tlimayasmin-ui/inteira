// financas-calculos.js: as contas de Finanças e a leitura da frase.
// Aqui não tem nada de tela. Todo valor é guardado em centavos (R$ 80,50 = 8050).
// Um mês é um texto "2027-01".

const FORMAS_PAGAMENTO = {
  nao: 'Não informado',
  pix: 'Pix',
  debito: 'Débito',
  dinheiro: 'Dinheiro',
  boleto: 'Boleto',
  cartao: 'Cartão de crédito'
};

const MAXIMO_PARCELAS = 48;

/* ---------- Valores ---------- */

function emReais(centavos) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Lê "80", "80,5", "1.234,56" ou "80.50". Devolve null se não for um valor.
function lerCentavos(texto) {
  const limpo = String(texto).replace(/r\$|\s/gi, '');
  let inteiro, resto;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(limpo) || /^\d+(,\d{1,2})?$/.test(limpo)) {
    [inteiro, resto] = limpo.replace(/\./g, '').split(',');
  } else if (/^\d+\.\d{1,2}$/.test(limpo)) {
    [inteiro, resto] = limpo.split('.');
  } else return null;
  const centavos = Number(inteiro) * 100 + Number((resto || '').padEnd(2, '0'));
  return centavos <= 99999999999 ? centavos : null;
}

/* ---------- Meses ---------- */

function mesDe(data) { return data.slice(0, 7); }

function somarMeses(mes, quantos) {
  const [ano, m] = mes.split('-').map(Number);
  const total = ano * 12 + (m - 1) + quantos;
  return Math.floor(total / 12) + '-' + doisDigitos(total % 12 + 1);
}

// O dia 31 vira o último dia nos meses mais curtos.
function dataNoMes(mes, dia) {
  const [ano, m] = mes.split('-').map(Number);
  return mes + '-' + doisDigitos(Math.min(dia, new Date(Date.UTC(ano, m, 0)).getUTCDate()));
}

function nomeDoMes(mes, sempreComAno) {
  const [ano, m] = mes.split('-');
  return MESES[Number(m) - 1] + (sempreComAno || ano !== hoje().slice(0, 4) ? ' de ' + ano : '');
}

/* ---------- Categorias ---------- */
// As sugestões iniciais só viram registro quando a pessoa muda ou apaga.

const CATEGORIAS_INICIAIS = [
  ['casa', 'Casa'], ['mercado', 'Mercado'], ['saude', 'Saúde'], ['transporte', 'Transporte'], ['lazer', 'Lazer']
].map(([id, nome], ordem) => ({ id: 'categoria:' + id, nome, ordem }));

function categorias() {
  const mexidas = new Set(dados.categorias.map(c => c.id));
  return [...CATEGORIAS_INICIAIS.filter(c => !mexidas.has(c.id)), ...listar('categorias')]
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
}

// Acha também as apagadas, para os lançamentos antigos não perderem o nome.
function nomeDaCategoria(id) {
  const c = dados.categorias.find(x => x.id === id) || CATEGORIAS_INICIAIS.find(x => x.id === id);
  return c ? c.nome : 'Sem categoria';
}

const PALAVRAS_COMUNS = {
  'categoria:casa': 'aluguel|condominio|luz|energia|agua|gas|internet|celular|iptu|faxina|diarista|moveis|eletricista|encanador',
  'categoria:mercado': 'supermercado|mercadinho|mercearia|feira|hortifruti|sacolao|padaria|acougue',
  'categoria:saude': 'farmacia|drogaria|remedio|remedios|medico|medica|consulta|exame|exames|dentista|terapia|plano de saude|hospital|laboratorio|nutricionista|fisioterapia|academia',
  'categoria:transporte': 'uber|99|taxi|onibus|metro|gasolina|etanol|combustivel|posto|estacionamento|pedagio|ipva|mecanico|oficina|passagem',
  'categoria:lazer': 'restaurante|lanchonete|lanche|ifood|pizza|pizzaria|sorvete|bar|cafe|cinema|teatro|show|streaming|netflix|spotify|livro|livraria|viagem|hotel|passeio',
  '': 'mercado livre|mercado pago' // lojas que enganam: ficam sem categoria
};

// Tira acentos e maiúsculas sem mudar o tamanho do texto.
function semAcento(texto) {
  return texto.normalize('NFC').split('')
    .map(c => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()[0] || ' ').join('');
}

function soPalavras(texto) {
  return semAcento(texto).replace(/[^a-z0-9]+/g, ' ').trim();
}

// A palavra mais longa vence. No empate, vale o que a pessoa ensinou.
function sugerirCategoria(descricao) {
  const texto = ' ' + soPalavras(descricao) + ' ';
  const ativas = categorias();
  const opcoes = listar('regras').map(r => [r.palavra, r.categoria]);
  ativas.forEach(c => opcoes.push([soPalavras(c.nome), c.id]));
  Object.entries(PALAVRAS_COMUNS).forEach(([id, palavras]) => palavras.split('|').forEach(p => opcoes.push([p, id])));
  let melhor = ['', ''];
  opcoes.forEach(([palavra, id]) => {
    const existe = id === '' || ativas.some(c => c.id === id);
    if (existe && palavra.length > melhor[0].length && texto.includes(' ' + palavra + ' ')) melhor = [palavra, id];
  });
  return melhor[1];
}

function lembrarCategoria(descricao, categoria) {
  const palavra = soPalavras(descricao);
  if (palavra.length < 2 || sugerirCategoria(descricao) === categoria) return;
  salvarRegistro('regras', { id: 'regra:' + palavra, palavra, categoria });
}

/* ---------- Cartão ---------- */

// Em que mês vence a fatura de uma compra. No dia do fechamento já vai para a próxima.
function mesDaFatura(c, data) {
  let mes = mesDe(data);
  if (data >= dataNoMes(mes, c.fechamento)) mes = somarMeses(mes, 1);
  return c.vencimento > c.fechamento ? mes : somarMeses(mes, 1);
}

function acharCartao(id) {
  return dados.cartoes.find(c => c.id === id) || { id, nome: 'Cartão', fechamento: 1, vencimento: 10, criadoEm: '' };
}

// As parcelas são iguais e os centavos que sobram ficam na última.
function valorDaParcela(centavos, parcelas, numero) {
  const base = Math.floor(centavos / parcelas);
  return numero === parcelas ? centavos - base * (parcelas - 1) : base;
}

// Parcela o que foi no cartão e o que outra pessoa pagou por mim.
function mesesDoMovimento(m) {
  if (m.tipo !== 'gasto' || (m.forma !== 'cartao' && m.pagou !== 'pessoa')) return [mesDe(m.data)];
  const primeiro = m.primeiroMes || mesDe(m.data);
  return Array.from({ length: m.parcelas }, (_, i) => somarMeses(primeiro, i));
}

/* ---------- O que conta em cada mês ---------- */
// Compra no cartão conta no mês em que a fatura vence, parcela por parcela.
// Pagar a fatura não é gasto: as compras dela já foram contadas.
// Numa conta dividida, "centavos" é só a minha parte e "total" é a parcela inteira.

function lancamentosDoMes(mes) {
  const itens = [];
  listar('movimentos').forEach(m => {
    const i = mesesDoMovimento(m).indexOf(mes);
    if (i < 0) return;
    const total = valorDaParcela(m.centavos, m.parcelas, i + 1);
    itens.push({ m, numero: i + 1, total, centavos: m.pessoa ? valorDaParcela(minhaParteDe(m), m.parcelas, i + 1) : total });
  });
  return itens.sort((a, b) => b.m.data.localeCompare(a.m.data) || b.m.criadoEm.localeCompare(a.m.criadoEm));
}

function somar(itens) {
  return itens.reduce((total, i) => total + i.centavos, 0);
}

function minhaParteDe(m) {
  return m.pessoa ? Math.min(m.minhaParte || 0, m.centavos) : m.centavos;
}

function gastosPorCategoria(mes) {
  const totais = {};
  lancamentosDoMes(mes).filter(i => i.m.tipo === 'gasto' && i.centavos).forEach(i => {
    totais[i.m.categoria] = (totais[i.m.categoria] || 0) + i.centavos;
  });
  return totais;
}

function resumoDoMes(mes) {
  const itens = lancamentosDoMes(mes);
  const entrou = somar(itens.filter(i => i.m.tipo === 'entrada'));
  const saiu = somar(itens.filter(i => i.m.tipo === 'gasto'));
  // As faturas em aberto não entram aqui: as compras delas já estão em "saiu".
  const falta = somar(contasDoMes(mes).filter(c => !c.paga && c.tipo === 'conta'));
  // Guardar na caixinha não é gasto, mas deixa de ficar livre.
  const guardou = guardadoNoMes(mes);
  return { entrou, saiu, sobrou: entrou - saiu, falta, guardou, livre: entrou - saiu - falta - guardou };
}

// A fatura cobra a compra inteira, mesmo quando ela é dividida com alguém.
function comprasNoCartao(mes) {
  return lancamentosDoMes(mes).filter(i => i.m.tipo === 'gasto' && i.m.forma === 'cartao')
    .map(i => ({ cartao: i.m.cartao, centavos: i.total }));
}

function totalDaFatura(idCartao, mes) {
  return somar(comprasNoCartao(mes).filter(i => i.cartao === idCartao));
}

function comprometidoNoCartao(mes) {
  return somar(comprasNoCartao(mes));
}

/* ---------- A pagar ---------- */

function idDoPagamento(conta, mes) {
  return 'pagamento:' + conta.id + ':' + mes;
}

// A conta está paga quando existe o lançamento do pagamento dela.
function contaNoMes(conta, mes) {
  const inicio = mesDe(conta.data);
  if (conta.repete === 'mensal' ? mes < inicio : mes !== inicio) return null;
  const pagamento = buscar('movimentos', idDoPagamento(conta, mes));
  return {
    tipo: 'conta', conta, mes, nome: conta.nome, paga: Boolean(pagamento),
    data: dataNoMes(mes, Number(conta.data.slice(8))),
    centavos: pagamento ? pagamento.centavos : conta.centavos
  };
}

function faturaNoMes(idCartao, mes) {
  const centavos = totalDaFatura(idCartao, mes);
  if (!centavos) return null;
  const c = acharCartao(idCartao);
  const data = dataNoMes(mes, c.vencimento);
  const marca = lerMarca('fatura', mes + '-01', idCartao);
  // Fatura que venceu antes de o cartão ser cadastrado já deve ter sido paga.
  const antiga = Boolean(c.criadoEm) && data < dataParaTexto(new Date(c.criadoEm));
  return { tipo: 'fatura', idCartao, mes, nome: 'Fatura ' + c.nome, data, centavos,
    paga: marca ? Boolean(marca.valor) : antiga };
}

function cartoesUsados() {
  return [...new Set(listar('movimentos').filter(m => m.forma === 'cartao' && m.tipo === 'gasto').map(m => m.cartao))];
}

// Contas e faturas de um mês. No mês atual entram também as atrasadas.
function contasDoMes(mes) {
  const usados = cartoesUsados();
  const itens = [...listar('contas').map(c => contaNoMes(c, mes)), ...usados.map(id => faturaNoMes(id, mes))];
  const atual = mesDe(hoje());
  if (mes === atual) {
    const atrasadas = (inicio, montar) => {
      for (let m = inicio; m < atual; m = somarMeses(m, 1)) {
        const item = montar(m);
        if (item && !item.paga) itens.push(item);
      }
    };
    const criadoNoMes = r => r.criadoEm ? mesDe(dataParaTexto(new Date(r.criadoEm))) : atual;
    listar('contas').forEach(c => {
      // Conta fixa só atrasa a partir do mês em que foi cadastrada.
      const inicio = mesDe(c.data);
      const cadastro = criadoNoMes(c);
      atrasadas(c.repete === 'mensal' && cadastro > inicio ? cadastro : inicio, m => contaNoMes(c, m));
    });
    usados.forEach(id => atrasadas(criadoNoMes(acharCartao(id)), m => faturaNoMes(id, m)));
  }
  return itens.filter(Boolean).sort((a, b) => a.data.localeCompare(b.data) || a.nome.localeCompare(b.nome));
}

// Para o Hoje: o que está atrasado ou vence nos próximos 7 dias.
function contasVencendo(data) {
  const limite = somarDias(data, 7);
  const itens = contasDoMes(mesDe(data));
  if (mesDe(limite) !== mesDe(data)) itens.push(...contasDoMes(mesDe(limite)));
  return itens.filter(i => !i.paga && i.data <= limite);
}

/* ---------- Lançamento por frase ---------- */
// "farmácia, 80, cartão Azul, 2 vezes". São regras simples: cada parte
// reconhecida é retirada da frase, e o que sobra é a descrição.

const NUMEROS_FALADOS = { uma: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6,
  sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const PALAVRAS_SOLTAS = ('gastei paguei comprei fiz foi no na nos nas em de do da dos das com por pelo pela ' +
  'um uma o a os as e pra para').split(' ');
// Na frase, a vírgula dos centavos vira "§", para não se confundir com a que separa as partes.
const TRECHO_VALOR = '(\\d{1,3}(?:\\.\\d{3})+(?:§\\d{1,2})?|\\d+(?:[.§]\\d{1,2})?)(?![\\d])';
const TRECHO_ANTES = '(?:\\b(?:no|na|com|em|de|do|da|por|pelo|pela)\\s+)?';

function lerFrase(texto) {
  let original = texto.normalize('NFC').replace(/\s+/g, ' ').trim();
  let limpo = semAcento(original).replace(/(\d),(?=\d{1,2}(?!\d))/g, '$1§');
  const lerValor = t => lerCentavos(t.replace('§', ','));
  const avisos = [];

  // Procura um trecho e, se achar, tira da frase (no lugar fica ";").
  const tirar = regra => {
    const achado = new RegExp(regra).exec(limpo);
    if (!achado) return null;
    const fim = achado.index + achado[0].length;
    const cobrir = t => t.slice(0, achado.index) + ';'.repeat(achado[0].length) + t.slice(fim);
    original = cobrir(original);
    limpo = cobrir(limpo);
    return achado;
  };
  const oQueSobrou = () => original.split(/[,;]/).map(parte => {
    const palavras = parte.trim().split(' ').filter(Boolean);
    const solta = p => PALAVRAS_SOLTAS.includes(semAcento(p));
    while (palavras.length && solta(palavras[0])) palavras.shift();
    while (palavras.length && solta(palavras[palavras.length - 1])) palavras.pop();
    return palavras.join(' ');
  }).filter(p => /[a-z0-9]/.test(semAcento(p))).join(', ');

  // 1. Entrou ou saiu?
  const entrada = Boolean(tirar('\\b(?:recebi|ganhei|entrou)\\b')) || /\bsalario\b/.test(limpo);

  // Dividiu com alguém cadastrado? "dividido com Ana", "metade com a Ana" ou "Ana pagou"
  let pessoa = '';
  let pagou = 'eu';
  const pessoas = listar('pessoas').map(p => ({ p, nome: soPalavras(p.nome).split(' ').join('\\s+') }))
    .filter(x => x.nome).sort((a, b) => b.nome.length - a.nome.length);
  const palavraDividir = '\\b(?:dividid[oa]s?|dividi|dividimos|dividir|rachad[oa]|rachei|rachamos|metade|meio a meio)\\b';
  const quisDividir = new RegExp(palavraDividir).test(limpo);
  if (!entrada) {
    const pagouPorMim = pessoas.find(x => tirar('(?:\\b[ao]\\s+)?\\b' + x.nome + '\\s+pagou\\b') ||
      tirar('\\bpag[ao]\\s+(?:pel[ao]|por)\\s+' + x.nome + '\\b'));
    if (pagouPorMim) pagou = 'pessoa';
    const comQuem = pagouPorMim || (quisDividir && pessoas.find(x => tirar('\\bcom\\s+(?:[ao]\\s+)?' + x.nome + '\\b')));
    if (comQuem) pessoa = comQuem.p.id;
    if (quisDividir) tirar(palavraDividir);
  }

  // 2. Como pagou
  let forma = 'nao';
  let idCartao = '';
  let desconhecido = '';
  if (tirar(TRECHO_ANTES + '\\b(?:cartao\\s+(?:de\\s+)?)?debito\\b')) forma = 'debito';
  else if (tirar(TRECHO_ANTES + '\\bpix\\b')) forma = 'pix';
  else if (tirar(TRECHO_ANTES + '\\bdinheiro\\b')) forma = 'dinheiro';
  else if (tirar(TRECHO_ANTES + '\\bboleto\\b')) forma = 'boleto';

  const cartoes = listar('cartoes').map(c => ({ c, nome: soPalavras(c.nome).replace(/ /g, '').split('').join('\\s*') }))
    .filter(x => x.nome).sort((a, b) => b.nome.length - a.nome.length);
  if (forma === 'nao') {
    const palavraCartao = '\\b(?:cartao(?:\\s+de\\s+credito)?|credito)';
    const achado = cartoes.find(x => tirar(TRECHO_ANTES + palavraCartao + '\\s+(?:d[oa]\\s+)?' + x.nome + '\\b')) ||
      cartoes.find(x => tirar(TRECHO_ANTES + '\\b' + x.nome + '\\s+(?:no\\s+)?credito\\b'));
    if (achado) {
      forma = 'cartao';
      idCartao = achado.c.id;
    } else {
      const naoENome = '(?!(?:em|no|na|de|a|e|por|com|dia|hoje|ontem|anteontem|' + Object.keys(NUMEROS_FALADOS).join('|') + ')\\b)';
      const generico = tirar(TRECHO_ANTES + palavraCartao + '\\b(?:\\s+(?:d[oa]\\s+)?' + naoENome + '([a-z][a-z0-9]*))?');
      if (generico) {
        forma = 'cartao';
        desconhecido = generico[1] || '';
      }
    }
  }

  // 3. Parcelas: "2x", "duas vezes", "3 parcelas" ou "2x de 40"
  let parcelas = 1;
  let centavos = null;
  const vezes = tirar(TRECHO_ANTES + '\\b(\\d{1,2}|' + Object.keys(NUMEROS_FALADOS).join('|') +
    ')\\s*(?:x|vezes|vez|parcelas?|prestacoes)\\b(?:\\s+(?:iguais\\s+)?de\\s+(?:r\\$\\s*)?' + TRECHO_VALOR + '(?:\\s*reais)?)?');
  if (vezes) {
    parcelas = Math.min(MAXIMO_PARCELAS, Math.max(1, NUMEROS_FALADOS[vezes[1]] || Number(vezes[1])));
    if (vezes[2]) centavos = lerValor(vezes[2]) * parcelas;
  }
  tirar('\\ba vista\\b');

  // 4. Data. Sem data, vale hoje. Dia que ainda não chegou é o do mês passado.
  let data = hoje();
  const relativo = tirar('\\b(anteontem|ontem|hoje)\\b');
  if (relativo) data = somarDias(data, { hoje: 0, ontem: -1, anteontem: -2 }[relativo[1]]);
  else {
    const nomesMeses = MESES.map(semAcento);
    const porDia = tirar(TRECHO_ANTES + '\\bdia\\s+(\\d{1,2})(?:\\s+de\\s+(' + nomesMeses.join('|') + '))?(?![\\d/])');
    const porBarra = porDia ? null : tirar(TRECHO_ANTES + '(?:\\bdia\\s+)?\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?![\\d/])');
    const achado = porDia || porBarra;
    if (achado) {
      const dia = doisDigitos(achado[1]);
      const mes = porBarra ? Number(achado[2]) : porDia[2] ? nomesMeses.indexOf(porDia[2]) + 1 : 0;
      const ano = porBarra && achado[3] ? achado[3].padStart(4, '20') : '';
      let pedida;
      if (mes) {
        pedida = (ano || data.slice(0, 4)) + '-' + doisDigitos(mes) + '-' + dia;
        if (!ano && pedida > data) pedida = Number(data.slice(0, 4)) - 1 + pedida.slice(4);
      } else {
        pedida = mesDe(data) + '-' + dia;
        if (pedida > data) pedida = somarMeses(mesDe(data), -1) + '-' + dia;
      }
      if (ehData(pedida)) data = pedida;
      else avisos.push('Não entendi a data, usei a de hoje.');
    }
  }

  // 5. Valor: primeiro o que tem R$ ou "reais", depois um número sozinho, depois o último número.
  if (centavos === null) {
    const v = tirar(TRECHO_ANTES + 'r\\$\\s*' + TRECHO_VALOR + '(\\s+mil\\b)?') ||
      tirar(TRECHO_ANTES + '\\b' + TRECHO_VALOR + '(\\s+mil)?\\s*(?:reais|real)\\b(?:\\s+e\\s+(\\d{1,2})(?:\\s+centavos)?\\b)?') ||
      tirar('(?:^|[,;])\\s*' + TRECHO_VALOR + '(\\s+mil)?\\s*(?=[,;]|$)') ||
      tirar(TRECHO_ANTES + '\\b' + TRECHO_VALOR + '(\\s+mil)?\\b(?![\\s\\S]*\\b\\d)');
    if (v) {
      centavos = lerValor(v[1]);
      if (centavos !== null) centavos = centavos * (v[2] ? 1000 : 1) + Number(v[3] || 0);
    }
  }

  // 6. Nome do cartão sozinho: "farmácia, 80, Azul"
  if (forma === 'nao' && !entrada) {
    const guardado = [original, limpo];
    const achado = cartoes.find(x => tirar(TRECHO_ANTES + '\\b' + x.nome + '\\b'));
    if (achado && oQueSobrou()) {
      forma = 'cartao';
      idCartao = achado.c.id;
    } else [original, limpo] = guardado;
  }

  // 7. A descrição é o que sobrou
  let descricao = oQueSobrou();
  if (!descricao && desconhecido) {
    descricao = desconhecido;
    desconhecido = '';
  }
  descricao = descricao.slice(0, 120);
  descricao = descricao.charAt(0).toUpperCase() + descricao.slice(1);

  if (entrada) {
    forma = 'nao';
    idCartao = '';
    parcelas = 1;
  } else {
    if (quisDividir && !pessoa && parcelas === 1) avisos.push('Para dividir, cadastre a pessoa em Contas compartilhadas.');
    if (pagou === 'pessoa') {
      forma = 'nao'; // não importa como a outra pessoa pagou
      idCartao = '';
    } else if (parcelas > 1 && forma === 'nao') forma = 'cartao'; // só o cartão parcela
    if (forma !== 'cartao' && pagou === 'eu') {
      if (parcelas > 1) avisos.push('Só o cartão de crédito aceita parcelas. Vai entrar como um valor só.');
      parcelas = 1;
    }
    if (forma === 'cartao' && !idCartao && !desconhecido && cartoes.length === 1) idCartao = cartoes[0].c.id;
  }

  const falta = [];
  if (!centavos) falta.push('o valor');
  if (!descricao) falta.push('o que foi');
  if (forma === 'cartao' && !idCartao) falta.push('qual é o cartão');
  return {
    tipo: entrada ? 'entrada' : 'gasto', descricao, centavos: centavos || 0, data, forma, cartao: idCartao, parcelas,
    primeiroMes: idCartao ? mesDaFatura(acharCartao(idCartao), data) : pagou === 'pessoa' ? mesDe(data) : '',
    categoria: entrada ? '' : sugerirCategoria(descricao),
    pessoa, pagou, minhaParte: pessoa ? metade(centavos || 0) : 0, falta, avisos
  };
}
