// saude.js: consultas, exames e remédios.
// O app só organiza. Não dá orientação médica nem sugere dose.

const SITUACOES_CONSULTA = { quero: 'Quero ir', agendada: 'Agendada', feita: 'Feita' };
const FREQUENCIAS = { 0: 'Não repete', 1: 'Todo mês', 2: 'A cada 2 meses', 3: 'A cada 3 meses', 4: 'A cada 4 meses',
  6: 'A cada 6 meses', 12: 'Uma vez por ano', 24: 'A cada 2 anos' };
const TIPOS_EXAME = { sangue: 'Sangue', imagem: 'Imagem', outro: 'Outro' };

let areaDoExame = '';
let todasConsultas = false;
let todosExames = false;

function telaSaude() {
  return [
    cabecalho('Cuidado em ' + hoje().slice(0, 4), 'Saúde', false),
    criar('div', { classe: 'colunas' },
      criar('div', { classe: 'coluna' }, avisosDeRemedio(), cartaoAnoDeConsultas(), cartaoConsultas()),
      criar('div', { classe: 'coluna' }, cartaoRemedios(), cartaoExames()))
  ];
}

/* ---------- Consultas ---------- */

function nomeDaConsulta(c) { return c.medico + (c.motivo ? ', ' + c.motivo : ''); }

// Próxima prevista: conta a frequência a partir da última feita, se ainda não houver outra marcada.
function consultasPrevistas() {
  const ultimas = new Map();
  listar('consultas').filter(c => c.status === 'feita' && c.frequencia).forEach(c => {
    const chave = soPalavras(c.medico);
    if (!ultimas.has(chave) || ultimas.get(chave).data < c.data) ultimas.set(chave, c);
  });
  return [...ultimas.entries()].filter(([chave, c]) => !listar('consultas').some(x => soPalavras(x.medico) === chave && x.id !== c.id &&
    (x.status !== 'feita' || x.data > c.data)))
    .map(([, c]) => ({ consulta: c, mes: somarMeses(mesDe(c.data), c.frequencia) }));
}

function cartaoAnoDeConsultas() {
  const ano = hoje().slice(0, 4);
  const doAno = listar('consultas').filter(c => c.data ? c.data.startsWith(ano) : true);
  const feitas = doAno.filter(c => c.status === 'feita').length;
  const previstas = consultasPrevistas().filter(p => p.mes.startsWith(ano));
  const total = doAno.length + previstas.length;
  const cheia = criar('div', { classe: 'barra-cheia' });
  cheia.style.width = (total ? Math.round(feitas / total * 100) : 0) + '%';
  return cartao('Consultas do ano', total ? criar('span', { classe: 'detalhe', texto: feitas + ' de ' + total + (feitas === 1 ? ' feita' : ' feitas') }) : null,
    criar('div', { classe: 'barra', 'aria-hidden': 'true' }, cheia),
    criar('div', { classe: 'doze-meses' }, MESES.map((nome, i) => {
      const mes = ano + '-' + doisDigitos(i + 1);
      const quantas = doAno.filter(c => c.data && mesDe(c.data) === mes).length;
      const esperadas = previstas.filter(p => p.mes === mes).length;
      return criar('div', { classe: 'mes-ano' + (quantas ? ' tem' : esperadas ? ' prevista' : ''), role: 'img',
        'aria-label': nome + ': ' + quantas + (quantas === 1 ? ' consulta' : ' consultas') + (esperadas ? ' e ' + esperadas + (esperadas === 1 ? ' prevista' : ' previstas') : '') },
        criar('span', { texto: nome.slice(0, 3) }), criar('b', { texto: quantas + esperadas || '' }));
    })),
    previstas.length ? criar('p', { classe: 'detalhe', texto: 'Tracejado: previsão pela frequência que você escolheu.' }) : null);
}

function cartaoConsultas() {
  const todas = listar('consultas');
  const abertas = todas.filter(c => c.status !== 'feita').sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || a.medico.localeCompare(b.medico));
  const feitas = todas.filter(c => c.status === 'feita').sort((a, b) => b.data.localeCompare(a.data));
  const previstas = consultasPrevistas().sort((a, b) => a.mes.localeCompare(b.mes));
  const linha = (c, detalhe) => criar('div', { classe: 'linha-lista' },
    criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => formularioConsulta(c) },
      criar('span', { texto: nomeDaConsulta(c) }), criar('span', { classe: 'detalhe', texto: detalhe })),
    c.status === 'feita' ? null : etiqueta(SITUACOES_CONSULTA[c.status], c.status === 'agendada' ? 'financas' : 'hobbies'));
  return cartao('Consultas', botaoMais('Nova consulta', () => formularioConsulta(null)),
    abertas.map(c => linha(c, c.data ? dataCurta(c.data) + (c.hora ? ' às ' + horaCurta(c.hora) : '') + (c.status === 'agendada' && c.data < hoje() ? '. Já foi? Toque para marcar' : '') : 'Sem data ainda')),
    previstas.map(({ consulta, mes }) => criar('div', { classe: 'linha-lista' },
      criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => formularioConsulta(null, { ...consulta, status: 'quero', data: '', hora: '' }) },
        criar('span', { texto: nomeDaConsulta(consulta) }), criar('span', { classe: 'detalhe', texto: 'Prevista para ' + nomeDoMes(mes) + '. Toque para marcar' })))),
    !todas.length ? vazio('Nada por aqui ainda. Anote a próxima consulta que você quer marcar.') : null,
    feitas.length ? [criar('h3', { texto: 'Feitas' }), (todasConsultas ? feitas : feitas.slice(0, 3)).map(c => linha(c, dataCurta(c.data))),
      feitas.length > 3 && !todasConsultas ? botao('Ver todas as ' + feitas.length, 'link', () => { todasConsultas = true; desenhar(); }) : null] : null);
}

// "modelo" preenche uma consulta nova com o que já se sabe.
function formularioConsulta(c, modelo) {
  const base = c || modelo || { medico: '', motivo: '', status: 'quero', data: '', hora: '', frequencia: 0 };
  const medico = criar('input', { type: 'text', maxlength: 80, value: base.medico, autocomplete: 'off', placeholder: 'Nome ou especialidade' });
  const motivo = criar('input', { type: 'text', maxlength: 120, value: base.motivo, autocomplete: 'off' });
  const status = lista(SITUACOES_CONSULTA, base.status);
  const data = criar('input', { type: 'date', value: base.data });
  const hora = criar('input', { type: 'time', value: base.hora });
  const opcoes = FREQUENCIAS[base.frequencia] ? FREQUENCIAS : { ...FREQUENCIAS, [base.frequencia]: 'A cada ' + base.frequencia + ' meses' };
  const frequencia = lista(opcoes, base.frequencia);
  abrirFormulario({
    titulo: c ? 'Editar consulta' : 'Nova consulta',
    campos: [campo('Com quem?', medico), campo('Motivo (opcional)', motivo), campo('Como está?', status),
      criar('div', { classe: 'lado-a-lado' }, campo('Data', data), campo('Hora (opcional)', hora)),
      campo('De quanto em quanto tempo você costuma ir?', frequencia)],
    salvar: () => {
      if (!medico.value.trim()) return 'Escreva com quem é a consulta.';
      if (data.value && !ehData(data.value)) return 'Confira a data.';
      if (status.value !== 'quero' && !data.value) return 'Escolha a data.';
      if (status.value === 'feita' && data.value > hoje()) return 'Essa data ainda não chegou.';
      if (hora.value && !data.value) return 'Escolha a data também.';
      salvarRegistro('consultas', { id: c ? c.id : undefined, medico: medico.value.trim(), motivo: motivo.value.trim(), status: status.value,
        data: data.value, hora: hora.value.slice(0, 5), frequencia: Number(frequencia.value) });
      return '';
    },
    excluir: c ? () => excluirComDesfazer('consultas', c.id, 'Consulta excluída') : null
  });
}

/* ---------- Exames ---------- */
// O arquivo fica no Drive da pessoa. Aqui vai só o link.

function areasDosExames() {
  const nomes = new Map();
  listar('exames').forEach(e => { if (e.area) nomes.set(soPalavras(e.area), e.area); });
  return [...nomes.values()].sort((a, b) => a.localeCompare(b));
}

function cartaoExames() {
  const areas = areasDosExames();
  const escolhida = areas.find(a => soPalavras(a) === areaDoExame) || '';
  // Exame de sangue vale para todas as áreas.
  const exames = listar('exames').filter(e => !escolhida || e.tipo === 'sangue' || soPalavras(e.area) === areaDoExame)
    .sort((a, b) => b.data.localeCompare(a.data));
  const visiveis = todosExames ? exames : exames.slice(0, 8);
  return cartao('Exames', botaoMais('Novo exame', () => formularioExame(null)),
    areas.length > 1 ? filtros({ '': 'Todos', ...Object.fromEntries(areas.map(a => [soPalavras(a), a])) }, escolhida ? areaDoExame : '',
      valor => { areaDoExame = valor; todosExames = false; desenhar(); }) : null,
    visiveis.map(e => criar('div', { classe: 'linha-lista' },
      criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => formularioExame(e) }, criar('span', { texto: e.nome }),
        criar('span', { classe: 'detalhe', texto: [dataCurta(e.data), TIPOS_EXAME[e.tipo], e.area].filter(Boolean).join(' · ') })),
      linkExterno(e.link, 'Abrir', 'Abrir ' + e.nome))),
    !exames.length ? vazio('Nada por aqui ainda. O arquivo fica no seu Drive e aqui você guarda o link.') : null,
    exames.length > visiveis.length ? botao('Ver todos os ' + exames.length, 'link', () => { todosExames = true; desenhar(); }) : null);
}

// Botões em que só um fica escolhido.
function filtros(opcoes, escolhido, mudar) {
  return criar('div', { classe: 'filtros' }, Object.entries(opcoes).map(([valor, nome]) =>
    criar('button', { type: 'button', classe: 'filtro', 'aria-pressed': String(valor === escolhido), texto: nome, aoClicar: () => mudar(valor) })));
}

function linkExterno(endereco, texto, descricao) {
  return endereco && ehLinkOuVazio(endereco)
    ? criar('a', { classe: 'atalho', href: endereco, target: '_blank', rel: 'noopener noreferrer', texto, 'aria-label': descricao }) : null;
}

function campoDeLink(valor) {
  return criar('input', { type: 'url', inputmode: 'url', maxlength: 600, value: valor, autocomplete: 'off', placeholder: 'https://' });
}

function formularioExame(e) {
  const nome = criar('input', { type: 'text', maxlength: 100, value: e ? e.nome : '', autocomplete: 'off' });
  const area = criar('input', { type: 'text', maxlength: 60, value: e ? e.area : '', autocomplete: 'off', placeholder: 'Ex.: cardiologia', list: 'areas-exame' });
  const tipo = lista(TIPOS_EXAME, e ? e.tipo : 'sangue');
  const data = criar('input', { type: 'date', value: e ? e.data : hoje() });
  const link = campoDeLink(e ? e.link : '');
  abrirFormulario({
    titulo: e ? 'Editar exame' : 'Novo exame',
    campos: [campo('Qual exame?', nome), criar('div', { classe: 'lado-a-lado' }, campo('Tipo', tipo), campo('Data', data)),
      campo('Área (opcional)', area), criar('datalist', { id: 'areas-exame' }, areasDosExames().map(a => criar('option', { value: a }))),
      campo('Link do arquivo no Drive (opcional)', link),
      criar('p', { classe: 'detalhe', texto: 'No Drive, toque nos três pontinhos do arquivo e em "Copiar link". Não precisa liberar o acesso para ninguém.' })],
    salvar: () => {
      if (!nome.value.trim()) return 'Escreva o nome do exame.';
      if (!ehData(data.value)) return 'Escolha a data.';
      if (!ehLinkOuVazio(link.value.trim())) return 'O link precisa começar com https://';
      salvarRegistro('exames', { id: e ? e.id : undefined, nome: nome.value.trim(), area: area.value.trim(), tipo: tipo.value, data: data.value, link: link.value.trim() });
      return '';
    },
    excluir: e ? () => excluirComDesfazer('exames', e.id, 'Exame excluído. O arquivo continua no Drive.') : null
  });
}

/* ---------- Remédios ---------- */
// O desconto é calculado pela data, a partir do dia seguinte ao da contagem.

function situacaoDoRemedio(r) {
  const passo = r.periodo === 'semana' ? 7 : 1;
  const vezes = Math.max(0, Math.floor((numeroDoDia(hoje()) - numeroDoDia(r.contadoEm)) / passo));
  const resta = Math.max(0, Math.round((r.quantidade - vezes * r.dose) * 100) / 100);
  const duram = Math.floor(Math.round(r.quantidade / r.dose * 1000) / 1000);
  return { resta, ate: somarDias(r.contadoEm, Math.min(duram, 36500) * passo), acabando: resta <= r.avisarCom };
}

function emNumero(n) { return n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }); }

// Lê "0,5" ou "0.5". Vazio vira null, para nunca confundir com zero.
function lerNumero(texto) {
  const limpo = String(texto).trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(limpo) ? Number(limpo) : null;
}

function campoDeNumero(valor) {
  return criar('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: valor === null || valor === undefined ? '' : String(valor).replace('.', ',') });
}

function textoDoRemedio(r) {
  const s = situacaoDoRemedio(r);
  return s.resta ? emNumero(s.resta) + (s.resta === 1 ? ' resta' : ' restam') + (s.resta >= r.dose ? ', até ' + dataCurta(s.ate) : '') : 'Acabou';
}

function cartaoRemedios() {
  const remedios = listar('remedios').sort((a, b) => a.nome.localeCompare(b.nome));
  return cartao('Remédios', botaoMais('Novo remédio', () => formularioRemedio(null)),
    remedios.map(r => criar('div', { classe: 'linha-lista' },
      criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => formularioRemedio(r) }, criar('span', { texto: r.nome }),
        criar('span', { classe: 'detalhe', texto: textoDoRemedio(r) })),
      criar('button', { type: 'button', classe: 'atalho', texto: 'Comprei mais', 'aria-label': 'Comprei mais: ' + r.nome, aoClicar: () => formularioCompra(r) }))),
    remedios.length ? null : vazio('Nada por aqui ainda. Cadastre quantos você tem e quantos toma, e o app avisa quando estiver acabando.'));
}

function formularioRemedio(r) {
  const nome = criar('input', { type: 'text', maxlength: 80, value: r ? r.nome : '', autocomplete: 'off' });
  const tem = campoDeNumero(r ? situacaoDoRemedio(r).resta : null);
  const dose = campoDeNumero(r ? r.dose : null);
  const periodo = lista({ dia: 'Por dia', semana: 'Por semana' }, r ? r.periodo : 'dia');
  const avisar = campoDeNumero(r ? r.avisarCom : 10);
  abrirFormulario({
    titulo: r ? 'Editar remédio' : 'Novo remédio',
    campos: [campo('Nome', nome), campo('Quantos você tem agora?', tem),
      criar('div', { classe: 'lado-a-lado' }, campo('Quantos você toma?', dose), campo('Com que frequência?', periodo)),
      campo('Avisar quando restarem', avisar),
      criar('p', { classe: 'detalhe', texto: 'Conte depois de tomar o de hoje. O app desconta sozinho a partir de amanhã. Se a conta sair do lugar, é só corrigir aqui.' })],
    salvar: () => {
      const quantidade = lerNumero(tem.value);
      const cada = lerNumero(dose.value);
      const limite = lerNumero(avisar.value);
      if (!nome.value.trim()) return 'Escreva o nome do remédio.';
      if (quantidade === null || !ehNumero(quantidade)) return 'Preencha quantos você tem.';
      if (!cada || !ehNumero(cada)) return 'Preencha quantos você toma, como 1 ou 0,5.';
      if (limite === null || !ehNumero(limite)) return 'Preencha com quantos o app deve avisar.';
      // Se só mudou o nome ou o aviso, a contagem continua de onde estava.
      const mesmaConta = r && quantidade === situacaoDoRemedio(r).resta && cada === r.dose && periodo.value === r.periodo;
      salvarRegistro('remedios', { id: r ? r.id : undefined, nome: nome.value.trim(), quantidade: mesmaConta ? r.quantidade : quantidade,
        contadoEm: mesmaConta ? r.contadoEm : hoje(), dose: cada, periodo: periodo.value, avisarCom: limite });
      return '';
    },
    excluir: r ? () => excluirComDesfazer('remedios', r.id, 'Remédio excluído') : null
  });
}

function formularioCompra(r) {
  const mais = campoDeNumero(null);
  abrirFormulario({
    titulo: 'Comprei mais: ' + r.nome,
    campos: [criar('p', { texto: 'Hoje: ' + textoDoRemedio(r) + '.' }), campo('Quantos chegaram?', mais)],
    salvar: () => {
      const chegaram = lerNumero(mais.value);
      if (!chegaram) return 'Preencha quantos chegaram.';
      const s = situacaoDoRemedio(r);
      // Mantém o dia da contagem, para não mudar o dia da próxima dose semanal.
      const passo = r.periodo === 'semana' ? 7 : 1;
      const vezes = Math.max(0, Math.floor((numeroDoDia(hoje()) - numeroDoDia(r.contadoEm)) / passo));
      if (!ehNumero(s.resta + chegaram)) return 'Confira a quantidade.';
      salvarRegistro('remedios', { id: r.id, quantidade: s.resta + chegaram, contadoEm: somarDias(r.contadoEm, vezes * passo) });
      return '';
    }
  });
}

/* ---------- Avisos ---------- */

function avisosDeRemedio() {
  return listar('remedios').map(r => ({ r, s: situacaoDoRemedio(r) })).filter(x => x.s.acabando).map(({ r, s }) =>
    criar('section', { classe: 'faixa faixa-alta' },
      criar('div', { classe: 'cresce' }, criar('h2', { texto: 'Hora de pedir a receita' }),
        criar('p', { texto: r.nome + ': ' + (s.resta ? textoDoRemedio(r) + '.' : 'pela conta do app, acabou.') })),
      criar('div', { classe: 'lado-a-lado' },
        botao('Marcar consulta', 'principal', () => formularioConsulta(null, { medico: '', motivo: 'Receita: ' + r.nome, status: 'quero', data: '', hora: '', frequencia: 0 })),
        botao('Comprei mais', 'suave', () => formularioCompra(r)))));
}

// Linhas do "Para não esquecer", no Hoje.
function lembretesDeSaude(data) {
  if (!areasAtivas().includes('saude')) return [];
  const linha = (texto, lado) => criar('button', { type: 'button', classe: 'linha linha-botao', aoClicar: () => irPara('saude') },
    criar('span', { classe: 'cresce', texto }), etiqueta(lado, 'saude'));
  return [
    ...listar('remedios').filter(r => situacaoDoRemedio(r).acabando).map(r => linha('Pedir receita: ' + r.nome, textoDoRemedio(r).split(',')[0])),
    ...listar('consultas').filter(c => c.status === 'agendada' && c.data > data && c.data <= somarDias(data, 7))
      .sort((a, b) => a.data.localeCompare(b.data)).map(c => linha(nomeDaConsulta(c), quandoE(c.data, data)))
  ];
}