// dados.js: guarda e lê as informações, cuida das datas e do backup.
// Nenhum dado pessoal fica escrito aqui: tudo é cadastrado dentro do app.

const CHAVE_DADOS = 'inteira-dados';
const CHAVE_ULTIMO_BACKUP = 'inteira-ultimo-backup';
const VERSAO_DADOS = 8; // 2: Finanças. 3: caixinhas e contas compartilhadas. 4: saúde, estudos e treino. 5: importação de fatura e extrato. 6: saldo da conta. 7: repetição mensal. 8: despesas e receitas previstas, orçamento

// Áreas do menu. "Hoje" aparece sempre e por isso não está nesta lista.
const AREAS_MENU = ['agenda', 'financas', 'treino', 'saude', 'estudos'];

// Áreas que um compromisso pode ter (definem a cor).
const AREAS_COMPROMISSO = {
  pessoal: 'Pessoal',
  espiritualidade: 'Espiritualidade',
  saude: 'Saúde',
  treino: 'Treino',
  estudos: 'Estudos',
  financas: 'Finanças',
  hobbies: 'Hobbies'
};

const REPETICOES = {
  nao: 'Não se repete',
  semanal: 'Toda semana',
  quinzenal: 'A cada 15 dias',
  mensal: 'Todo mês',
  bimestral: 'A cada 2 meses'
};

/* ---------- Datas ---------- */
// Dentro do app a data é um texto "2027-01-18". Na tela, dd/mm/aaaa.

const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function doisDigitos(n) {
  return String(n).padStart(2, '0');
}

function dataParaTexto(d) {
  return d.getFullYear() + '-' + doisDigitos(d.getMonth() + 1) + '-' + doisDigitos(d.getDate());
}

function hoje() {
  return dataParaTexto(new Date());
}

// Número do dia, para contar a distância entre datas sem erro de horário.
function numeroDoDia(data) {
  const [ano, mes, dia] = data.split('-').map(Number);
  return Math.round(Date.UTC(ano, mes - 1, dia) / 86400000);
}

function somarDias(data, quantos) {
  return new Date((numeroDoDia(data) + quantos) * 86400000).toISOString().slice(0, 10);
}

function diaDaSemana(data) {
  return new Date(numeroDoDia(data) * 86400000).getUTCDay();
}

// A semana começa na segunda.
function inicioDaSemana(data) {
  return somarDias(data, -((diaDaSemana(data) + 6) % 7));
}

function dataCurta(data) {
  return data.split('-').reverse().join('/');
}

function dataPorExtenso(data) {
  const [, mes, dia] = data.split('-').map(Number);
  return DIAS_SEMANA[diaDaSemana(data)] + ', ' + dia + ' de ' + MESES[mes - 1];
}

// "08:30" vira "8h30" e "11:00" vira "11h".
function horaCurta(hora) {
  const [h, m] = hora.split(':');
  return Number(h) + 'h' + (m === '00' ? '' : m);
}

/* ---------- Guardar e ler ---------- */

function ehTexto(v) { return typeof v === 'string'; }
function ehData(v) {
  return ehTexto(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(v)) && somarDias(v, 0) === v;
}
function ehHoraOuVazio(v) { return v === '' || (ehTexto(v) && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)); }
function ehSimNao(v) { return typeof v === 'boolean'; }
function ehDiaSemana(v) { return Number.isInteger(v) && v >= 0 && v <= 6; }
function ehDiaMes(v) { return Number.isInteger(v) && v >= 1 && v <= 31; }
function ehMesOuVazio(v) { return v === '' || (ehTexto(v) && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)); }
function ehTextoOuNada(v) { return v === undefined || ehTexto(v); }
function ehInteiro(v, de, ate) { return Number.isInteger(v) && v >= de && v <= ate; }
function ehNumero(v) { return Number.isFinite(v) && v >= 0 && v < 1000000; }
function ehLinkOuVazio(v) { return v === '' || (ehTexto(v) && /^https?:\/\/\S+$/i.test(v)); }
function ehAtividade(a) {
  return Boolean(a) && ehTexto(a.modalidade) && ehInteiro(a.minutos, 1, 1440) && (a.esforco === null || ehInteiro(a.esforco, 1, 10)) &&
    ehTexto(a.lugar) && ehTexto(a.parte) && (a.distancia === null || ehNumero(a.distancia)) &&
    Array.isArray(a.grupos) && a.grupos.every(ehTexto);
}
function ehCentavos(v) { return Number.isInteger(v) && v > 0 && v <= 99999999999; }

// O formato de cada tipo de registro. Serve para recusar um backup estragado.
const FORMATOS = {
  configuracoes: {
    valor: () => true // conferido em configuracaoValida
  },
  itensManha: { nome: ehTexto, ordem: Number.isFinite },
  compromissos: {
    tipo: v => v === 'trabalho' || v === 'compromisso',
    titulo: ehTexto,
    area: ehTexto,
    inicio: ehHoraOuVazio,
    fim: ehHoraOuVazio,
    repete: v => Object.keys(REPETICOES).includes(v),
    diasSemana: v => Array.isArray(v) && v.every(ehDiaSemana),
    data: ehData,
    preparoTexto: ehTexto,
    preparoDias: v => Number.isInteger(v) && v >= 0 && v <= 30
  },
  lembretes: {
    texto: ehTexto,
    data: v => v === '' || ehData(v),
    feito: ehSimNao,
    feitoEm: v => v === '' || ehData(v)
  },
  focos: { semana: ehData, posicao: Number.isInteger, texto: ehTexto, feito: ehSimNao },
  // Marcas de um dia: item da manhã feito, humor, compromisso pulado...
  marcas: { tipo: ehTexto, data: ehData, valor: v => ehSimNao(v) || Number.isInteger(v) || v === null,
    centavos: v => v === undefined || ehCentavos(v), pagoEm: v => v === undefined || ehData(v) }, // só na fatura paga

  // Finanças. Os valores ficam em centavos.
  categorias: { nome: ehTexto, ordem: Number.isFinite, grupo: ehTextoOuNada, tipo: v => v === undefined || v === 'gasto' || v === 'entrada' },
  cartoes: { nome: ehTexto, fechamento: ehDiaMes, vencimento: ehDiaMes },
  movimentos: {
    tipo: v => v === 'gasto' || v === 'entrada',
    descricao: ehTexto,
    centavos: ehCentavos, // o total, mesmo quando é parcelado
    data: ehData,
    forma: v => Object.keys(FORMAS_PAGAMENTO).includes(v),
    cartao: ehTexto,
    parcelas: v => Number.isInteger(v) && v >= 1 && v <= MAXIMO_PARCELAS,
    primeiroMes: ehMesOuVazio, // mês em que vence a primeira fatura
    categoria: ehTexto,
    // Só nas contas divididas (os lançamentos antigos não têm estes campos)
    pessoa: v => v === undefined || ehTexto(v),
    pagou: v => v === undefined || v === 'eu' || v === 'pessoa',
    minhaParte: v => v === undefined || v === 0 || ehCentavos(v),
    // Só no que passou pela importação
    linhas: v => v === undefined || (Array.isArray(v) && v.every(ehTexto)), // as linhas do banco que já foram conferidas
    estorno: v => v === undefined || ehSimNao(v), // devolução: desconta do gasto
    desde: v => v === undefined || ehMesOuVazio(v) // mês da fatura em que a compra parcelada foi importada
  },
  caixinhas: {
    nome: ehTexto,
    alvo: ehCentavos,
    inicial: v => v === 0 || ehCentavos(v), // o que já estava guardado antes do app
    prazo: ehMesOuVazio
  },
  guardados: { caixinha: ehTexto, tipo: v => v === 'guardar' || v === 'resgatar', centavos: ehCentavos, data: ehData },
  saques: { centavos: ehCentavos, data: ehData },
  pessoas: { nome: ehTexto },
  acertos: {
    pessoa: ehTexto,
    sentido: v => v === 'paguei' || v === 'recebi',
    centavos: ehCentavos,
    mes: v => v !== '' && ehMesOuVazio(v), // o mês que foi acertado
    data: ehData
  },
  contas: {
    nome: ehTexto,
    centavos: ehCentavos,
    categoria: ehTexto,
    data: ehData, // primeiro vencimento
    repete: v => ['nao', 'semanal', 'mensal'].includes(v),
    // As contas antigas não têm estes campos: são despesas sem fim marcado.
    tipo: v => v === undefined || v === 'gasto' || v === 'entrada',
    ate: v => v === undefined || ehMesOuVazio(v), // último mês em que se repete
    vezes: v => v === undefined || ehInteiro(v, 0, 600) // número de parcelas (0 = não tem)
  },
  // Quanto quer gastar por mês num grupo de categorias, a partir de "mes"
  orcamentos: { grupo: ehTexto, mes: v => v !== '' && ehMesOuVazio(v), centavos: v => v === 0 || ehCentavos(v) },
  regras: { palavra: ehTexto, categoria: ehTexto }, // o que o app aprendeu quando a pessoa corrigiu

  // Saúde
  consultas: {
    medico: ehTexto, motivo: ehTexto,
    status: v => ['quero', 'agendada', 'feita'].includes(v),
    data: v => v === '' || ehData(v),
    hora: ehHoraOuVazio,
    frequencia: v => ehInteiro(v, 0, 60) // de quantos em quantos meses (0 = não repete)
  },
  exames: { nome: ehTexto, area: ehTexto, tipo: v => ['sangue', 'imagem', 'outro'].includes(v), data: ehData, link: ehLinkOuVazio },
  remedios: {
    nome: ehTexto,
    quantidade: ehNumero, // quantos tinha no dia da contagem
    contadoEm: ehData,
    dose: v => ehNumero(v) && v > 0,
    periodo: v => v === 'dia' || v === 'semana',
    avisarCom: ehNumero
  },

  // Estudos
  cadernos: { nome: ehTexto, ordem: Number.isFinite },
  temas: { nome: ehTexto, caderno: ehTexto, ordem: Number.isFinite },
  paginas: { caderno: ehTexto, tema: ehTexto, titulo: ehTexto, data: ehData, texto: ehTexto },
  fotos: { pagina: ehTexto }, // a imagem fica no banco de fotos, não aqui
  tempos: { data: ehData, minutos: v => ehInteiro(v, 1, 1440) },

  // Treino e corpo
  modalidades: { nome: ehTexto, tipo: v => ['musculacao', 'cardio', 'outro'].includes(v), ordem: Number.isFinite },
  treinos: { data: ehData, hora: ehHoraOuVazio, observacao: ehTexto, atividades: v => Array.isArray(v) && v.length > 0 && v.every(ehAtividade) },
  medidas: {
    data: ehData, hora: ehHoraOuVazio,
    origem: v => v === 'balanca' || v === 'consultorio',
    jejum: v => v === null || ehSimNao(v),
    valores: v => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(ehNumero),
    observacoes: ehTexto, link: ehLinkOuVazio
  },
  metas: { medida: ehTexto, alvo: ehNumero, sentido: v => v === 'diminuir' || v === 'aumentar' }
};

function configuracaoValida(id, valor) {
  if (id === 'nome') return ehTexto(valor);
  if (id === 'areas') return Array.isArray(valor) && valor.every(a => AREAS_MENU.includes(a));
  if (id === 'diaMedida') return valor === null || ehDiaSemana(valor);
  if (id === 'boasVindas' || id === 'agendaGoogle') return ehSimNao(valor);
  if (id === 'saldoConta') return Boolean(valor) && Number.isInteger(valor.centavos) && Math.abs(valor.centavos) <= 99999999999 &&
    ehData(valor.data) && (valor.em === '' || (ehTexto(valor.em) && !Number.isNaN(Date.parse(valor.em))));
  if (id === 'metaTreino') return ehInteiro(valor, 0, 7);
  if (id === 'parteCorpo') return ehTexto(valor);
  if (id === 'fonteCaderno') return ['annie', 'caveat', 'simples'].includes(valor);
  return false;
}

function registroValido(colecao, r) {
  if (!r || typeof r !== 'object' || !ehTexto(r.id) || !r.id) return false;
  if (!ehTexto(r.criadoEm) || Number.isNaN(Date.parse(r.criadoEm))) return false;
  if (!ehTexto(r.atualizadoEm) || Number.isNaN(Date.parse(r.atualizadoEm))) return false;
  if (!ehSimNao(r.excluido)) return false;
  if (colecao === 'configuracoes') return configuracaoValida(r.id, r.valor);
  return Object.entries(FORMATOS[colecao]).every(([campo, confere]) => confere(r[campo]));
}

function dadosVazios() {
  const vazio = { app: 'inteira', versao: VERSAO_DADOS };
  Object.keys(FORMATOS).forEach(c => { vazio[c] = []; });
  return vazio;
}

let dados = dadosVazios();

// Devolve uma mensagem se algo deu errado, ou texto vazio se deu certo.
function carregarDados() {
  let texto = null;
  try {
    texto = localStorage.getItem(CHAVE_DADOS);
  } catch (erro) {
    return 'Este navegador não está deixando guardar dados. O que você anotar pode se perder.';
  }
  dados = dadosVazios();
  if (!texto) return '';
  try {
    const lido = JSON.parse(texto);
    Object.keys(FORMATOS).forEach(c => { if (Array.isArray(lido[c])) dados[c] = lido[c]; });
    return '';
  } catch (erro) {
    // Não joga fora: guarda uma cópia do que não deu para ler.
    try { localStorage.setItem(CHAVE_DADOS + '-com-erro-' + Date.now(), texto); } catch (e) { /* sem espaço */ }
    return 'Não consegui ler os dados deste aparelho. Guardei uma cópia. Se tiver um backup, importe em Configurações.';
  }
}

// "doDrive" é verdadeiro quando a mudança veio da sincronização e não precisa ser enviada de volta.
function gravarDados(doDrive) {
  if (conferirTrocaDeConta()) return false; // outra pessoa entrou em outra aba
  try {
    localStorage.setItem(CHAVE_DADOS, JSON.stringify(dados));
    if (!doDrive) agendarSincronizacao();
    return true;
  } catch (erro) {
    mostrarAviso('Não consegui salvar neste aparelho. Exporte um backup em Configurações.');
    return false;
  }
}

function criarId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

function buscar(colecao, id) {
  return dados[colecao].find(r => r.id === id && !r.excluido);
}

function listar(colecao) {
  return dados[colecao].filter(r => !r.excluido);
}

// Cria um registro novo ou atualiza o que já tem o mesmo id.
function salvarRegistro(colecao, campos) {
  const agora = new Date().toISOString();
  let registro = campos.id && dados[colecao].find(r => r.id === campos.id);
  if (!registro) {
    registro = { id: campos.id || criarId(), criadoEm: agora };
    dados[colecao].push(registro);
  }
  Object.assign(registro, campos, { id: registro.id, atualizadoEm: agora, excluido: false });
  gravarDados();
  return registro;
}

// Salva vários de uma vez: ou entram todos, ou nenhum.
function salvarVarios(colecao, registros) {
  const antes = JSON.stringify(dados[colecao]);
  const agora = new Date().toISOString();
  registros.forEach(campos => {
    let registro = dados[colecao].find(r => r.id === campos.id);
    if (!registro) {
      registro = { id: campos.id, criadoEm: agora };
      dados[colecao].push(registro);
    }
    Object.assign(registro, campos, { atualizadoEm: agora, excluido: Boolean(campos.excluido) });
  });
  if (gravarDados()) return true;
  dados[colecao] = JSON.parse(antes);
  return false;
}

// Excluir só marca como excluído, para a sincronização não trazer de volta.
function marcarExcluido(colecao, id, excluido) {
  const registro = dados[colecao].find(r => r.id === id);
  if (!registro) return;
  registro.excluido = excluido;
  registro.atualizadoEm = new Date().toISOString();
  gravarDados();
}

// Sugestões iniciais só viram registro quando a pessoa muda ou apaga.
function comIniciais(colecao, iniciais) {
  const mexidas = new Set(dados[colecao].map(r => r.id));
  return [...iniciais.filter(r => !mexidas.has(r.id)), ...listar(colecao)]
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
}

function excluirInicial(colecao, r, texto) {
  const { id, criadoEm, atualizadoEm, excluido, ...campos } = r;
  salvarRegistro(colecao, { id, ...campos }); // precisa existir para ser marcado como excluído
  excluirComDesfazer(colecao, id, texto);
}

/* ---------- Configurações ---------- */

function lerConfig(id, padrao) {
  const registro = buscar('configuracoes', id);
  return registro ? registro.valor : padrao;
}

function salvarConfig(id, valor) {
  salvarRegistro('configuracoes', { id, valor });
}

function areasAtivas() {
  return lerConfig('areas', AREAS_MENU);
}

/* ---------- Marcas do dia ---------- */
// O id é montado com tipo + dia + item. Assim, a mesma marca feita
// em dois aparelhos continua sendo uma só.

function idDaMarca(tipo, data, item) {
  return [tipo, data, item || ''].join(':');
}

function lerMarca(tipo, data, item) {
  return buscar('marcas', idDaMarca(tipo, data, item));
}

function salvarMarca(tipo, data, item, valor, extras) {
  salvarRegistro('marcas', { id: idDaMarca(tipo, data, item), tipo, data, valor, ...extras });
}

function estaMarcado(tipo, data, item) {
  const marca = lerMarca(tipo, data, item);
  return Boolean(marca && marca.valor);
}

/* ---------- Compromissos ---------- */

function ocorreEm(c, data) {
  if (data < c.data) return false;
  if (c.repete === 'nao') return data === c.data;
  if (c.repete === 'semanal') return c.diasSemana.includes(diaDaSemana(data));
  if (c.repete === 'quinzenal') return (numeroDoDia(data) - numeroDoDia(c.data)) % 14 === 0;
  // Todo mês ou a cada 2 meses, no mesmo dia. Se o mês for mais curto, vale o último dia.
  const [ano, mes, dia] = data.split('-').map(Number);
  const [ano0, mes0, dia0] = c.data.split('-').map(Number);
  const meses = (ano - ano0) * 12 + (mes - mes0);
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return meses % (c.repete === 'mensal' ? 1 : 2) === 0 && dia === Math.min(dia0, ultimoDia);
}

function foiPulado(c, data) {
  return estaMarcado('pular', data, c.id);
}

function compromissosDoDia(data) {
  return listar('compromissos')
    .filter(c => ocorreEm(c, data))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}

// Tarefas de preparo que já devem aparecer: do dia escolhido até o compromisso.
function preparosPara(data) {
  const lista = [];
  listar('compromissos').filter(c => c.preparoTexto).forEach(c => {
    for (let i = 0; i <= c.preparoDias; i++) {
      const dia = somarDias(data, i);
      if (!ocorreEm(c, dia) || foiPulado(c, dia)) continue;
      const marca = lerMarca('preparo', dia, c.id);
      const feito = Boolean(marca && marca.valor);
      // Se já foi feito em outro dia, olha o próximo compromisso.
      if (feito && dataParaTexto(new Date(marca.atualizadoEm)) !== data) continue;
      lista.push({ compromisso: c, dia, feito });
      break;
    }
  });
  return lista;
}

/* ---------- Backup ---------- */

function textoDoBackup(fotosArquivos) {
  return JSON.stringify({ ...dados, versao: VERSAO_DADOS, exportadoEm: new Date().toISOString(), fotosArquivos }, null, 2);
}

// Lê o texto do arquivo. Devolve { erro } ou { colecoes, total, ignorados, recusados, exportadoEm, fotosArquivos }.
function lerBackup(texto) {
  let lido;
  try { lido = JSON.parse(texto); } catch (erro) { lido = null; }
  if (!lido || typeof lido !== 'object' || lido.app !== 'inteira') {
    return { erro: 'Este arquivo não é um backup do Inteira.' };
  }
  if (lido.versao > VERSAO_DADOS) {
    return { erro: 'Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.' };
  }
  const agora = new Date().toISOString();
  const colecoes = {};
  const recusados = {};
  let total = 0;
  let ignorados = 0;
  Object.keys(FORMATOS).forEach(c => {
    const todos = Array.isArray(lido[c]) ? lido[c] : [];
    colecoes[c] = todos.filter(r => registroValido(c, r));
    recusados[c] = todos.filter(r => !colecoes[c].includes(r));
    ignorados += recusados[c].length;
    total += colecoes[c].filter(r => !r.excluido).length;
    colecoes[c].forEach(r => {
      // Usa sempre o mesmo formato de data e não aceita data no futuro.
      r.atualizadoEm = new Date(r.atualizadoEm).toISOString();
      if (r.atualizadoEm > agora) r.atualizadoEm = agora;
    });
  });
  const data = ehTexto(lido.exportadoEm) && !Number.isNaN(Date.parse(lido.exportadoEm))
    ? dataCurta(dataParaTexto(new Date(lido.exportadoEm))) : '';
  const fotosArquivos = lido.fotosArquivos && typeof lido.fotosArquivos === 'object' ? lido.fotosArquivos : {};
  return { colecoes, total, ignorados, recusados, exportadoEm: data, fotosArquivos };
}

// Junta o backup com o que já existe. No mesmo item, vale a alteração mais recente.
// Na sincronização, "desde" é a hora da última. Se a mesma página foi escrita nos dois
// aparelhos depois disso, a versão que perde vira uma cópia, para nenhum texto sumir.
function juntarBackup(colecoes, doDrive, desde) {
  const antes = JSON.stringify(dados);
  let mudancas = 0;
  Object.keys(FORMATOS).forEach(c => {
    const porId = new Map(dados[c].map(r => [r.id, r]));
    const copiar = (perdeu, ganhou) => {
      if (c !== 'paginas' || !desde || perdeu.excluido || perdeu.atualizadoEm <= desde || ganhou.texto.includes(perdeu.texto)) return;
      const id = 'copia:' + perdeu.id + ':' + perdeu.atualizadoEm;
      if (!porId.has(id)) porId.set(id, { ...perdeu, id, titulo: perdeu.titulo + ' (outra versão)' });
    };
    colecoes[c].forEach(r => {
      const atual = porId.get(r.id);
      if (atual && r.atualizadoEm > atual.atualizadoEm) copiar(atual, r);
      if (atual && r.atualizadoEm < atual.atualizadoEm) copiar(r, atual);
      if (!atual || r.atualizadoEm > atual.atualizadoEm) {
        porId.set(r.id, r);
        mudancas++;
      }
    });
    dados[c] = [...porId.values()];
  });
  if (!gravarDados(doDrive)) {
    dados = JSON.parse(antes);
    return -1;
  }
  return mudancas;
}
