// hoje.js: a tela Hoje e os formulários de compromisso e lembrete.

const HUMORES = [
  ['Muito mal', 'M9 21q6-6 12 0'],
  ['Mal', 'M10 20q5-3 10 0'],
  ['Neutra', 'M10 19h10'],
  ['Bem', 'M10 18q5 3 10 0'],
  ['Muito bem', 'M9 17q6 7 12 0']
];

function saudacao() {
  const hora = new Date().getHours();
  const texto = hora >= 5 && hora < 12 ? 'Bom dia' : hora >= 12 && hora < 18 ? 'Boa tarde' : 'Boa noite';
  const nome = lerConfig('nome', '');
  return nome ? texto + ', ' + nome : texto;
}

function telaHoje() {
  const data = hoje();
  return [
    cabecalho(dataPorExtenso(data), saudacao(), true),
    avisoDeMedida(data), lerConta() ? situacaoSincronizar() : null,
    criar('div', { classe: 'colunas' },
      criar('div', { classe: 'coluna' }, cartaoManha(data), comClasse(cartaoFoco(data), 'ordem-foco')),
      criar('div', { classe: 'coluna' }, cartaoAgenda(data), cartaoLembretes(data), comClasse(cartaoHumor(data), 'ordem-humor')))
  ];
}

/* ---------- Dia de medida ---------- */

function avisoDeMedida(data) {
  const ehDia = areasAtivas().includes('treino') && lerConfig('diaMedida', null) === diaDaSemana(data);
  if (!ehDia || new Date().getHours() >= 12 || estaMarcado('medida', data) ||
    listar('medidas').some(m => m.data === data)) return null;
  const faixa = criar('section', { classe: 'faixa faixa-alta' },
    criar('div', { classe: 'cresce' },
      criar('h2', { texto: 'Hoje é dia de medida' }),
      criar('p', { texto: 'Em jejum, antes do café' })),
    criar('div', { classe: 'lado-a-lado' }, botao('Registrar', 'principal', () => formularioMedida(null)),
      botao('Hoje não', 'link', () => {
        salvarMarca('medida', data, '', true);
        faixa.remove();
      })));
  return faixa;
}

/* ---------- Minha primeira hora do dia ---------- */

function itensDaManha() {
  return listar('itensManha').sort((a, b) => a.ordem - b.ordem);
}

function cartaoManha(data) {
  const itens = itensDaManha();
  if (!itens.length) {
    return cartao('Minha primeira hora do dia', null,
      vazio('Nada por aqui ainda. Que tal montar a sua primeira hora, um passo de cada vez?'),
      botao('Montar minha primeira hora', 'suave', () => irPara('configuracoes', 'config-manha')));
  }
  const contagem = criar('span', { classe: 'detalhe' });
  const barra = criar('div', { classe: 'barra-cheia' });
  const atualizar = () => {
    const feitos = itens.filter(i => estaMarcado('manha', data, i.id)).length;
    contagem.textContent = feitos === itens.length ? 'Tudo feito' : feitos + ' de ' + itens.length;
    barra.style.width = Math.round(feitos / itens.length * 100) + '%';
  };
  atualizar();
  return cartao('Minha primeira hora do dia', contagem,
    criar('div', { classe: 'barra', 'aria-hidden': 'true' }, barra),
    itens.map(i => linhaMarcar(i.nome, estaMarcado('manha', data, i.id), feito => {
      salvarMarca('manha', data, i.id, feito);
      atualizar();
    })));
}

/* ---------- Agenda do dia ---------- */

function cartaoAgenda(data) {
  const puladosHoje = compromissosDoDia(data).filter(c => foiPulado(c, data));
  const pulados = puladosHoje.length;
  // O mesmo que aparece na Agenda. Lembretes e contas ficam em "Para não esquecer", logo abaixo.
  const itens = itensDosDias([data]).get(data).filter(i => !['lembrete', 'conta', 'estudo'].includes(i.tipo));
  return cartao('Agenda do dia', botaoMais('Novo compromisso', () => formularioCompromisso(null, 'compromisso')),
    itens.length
      ? criar('div', { classe: 'agenda' }, itens.map(linhaDoDia))
      : vazio('Nenhum compromisso hoje. O dia é seu.'),
    pulados ? botao(pulados === 1 ? 'Mostrar 1 pulado hoje' : 'Mostrar ' + pulados + ' pulados hoje', 'link', () => {
      puladosHoje.forEach(c => salvarMarca('pular', data, c.id, false));
      desenhar();
    }) : null,
    botao('Ver a semana', 'link', () => { diaAberto = data; irPara('agenda', 'semana'); }));
}

function linhaDoDia(item) {
  const partes = [criar('span', { texto: item.nome }),
    item.fim ? criar('span', { classe: 'bloco-fim', texto: 'até ' + horaCurta(item.fim) }) : null];
  const classe = 'bloco cor-' + item.cor + (item.tipo === 'trabalho' ? ' bloco-alto' : '');
  return criar('div', { classe: 'linha-agenda' },
    criar('span', { classe: 'hora', texto: item.inicio ? horaCurta(item.inicio) : item.tipo === 'treino' ? '' : 'Dia todo' }),
    item.abrir ? criar('button', { type: 'button', classe, aoClicar: item.abrir }, partes) : criar('div', { classe }, partes));
}

function opcoesDoCompromisso(c, data) {
  const janela = abrirJanela(c.tipo === 'trabalho' ? 'Trabalho' : c.titulo,
    criar('p', { classe: 'detalhe', texto: resumoDoCompromisso(c) }),
    botao('Editar', 'suave', () => { janela.close(); formularioCompromisso(c, c.tipo); }),
    c.repete !== 'nao' ? botao(data === hoje() ? 'Pular só hoje' : 'Pular só neste dia', 'suave', () => {
      salvarMarca('pular', data, c.id, true);
      janela.close();
      desenhar();
    }) : null,
    botao('Fechar', 'link', () => janela.close()));
}

function resumoDoCompromisso(c) {
  const horario = c.inicio ? horaCurta(c.inicio) + (c.fim ? ' às ' + horaCurta(c.fim) : '') : 'Dia todo';
  let quando;
  if (c.repete === 'nao') quando = dataCurta(c.data);
  else if (c.repete === 'semanal') quando = nomesDosDias(c.diasSemana);
  else quando = REPETICOES[c.repete] + ', desde ' + dataCurta(c.data);
  if (c.repete === 'semanal' && c.data > hoje()) quando += ', a partir de ' + dataCurta(c.data);
  return quando + ' · ' + horario;
}

function nomesDosDias(dias) {
  if (dias.length === 7) return 'Todos os dias';
  const ordem = [1, 2, 3, 4, 5, 6, 0].filter(d => dias.includes(d));
  if (ordem.join() === '1,2,3,4,5') return 'Segunda a sexta';
  return ordem.length === 1 ? 'Toda ' + DIAS_SEMANA[ordem[0]].toLowerCase()
    .replace(/^(sábado|domingo)$/, 'semana, no $1')
    : ordem.map(d => DIAS_SEMANA[d].slice(0, 3)).join(', ');
}

/* ---------- Para não esquecer ---------- */

function cartaoLembretes(data) {
  const lembretes = listar('lembretes')
    .filter(l => !l.feito || l.feitoEm === data)
    .sort((a, b) => (a.data || '0').localeCompare(b.data || '0') || a.criadoEm.localeCompare(b.criadoEm));
  const limite = somarDias(data, 7);
  const deAgora = lembretes.filter(l => !l.data || l.data <= limite);
  const deDepois = lembretes.filter(l => l.data > limite);
  const preparos = preparosPara(data);
  const contas = [...lembretesDeContas(data), ...lembretesDeSaude(data)];

  const linhas = preparos.map(p => linhaMarcar(p.compromisso.preparoTexto, p.feito,
    feito => salvarMarca('preparo', p.dia, p.compromisso.id, feito),
    etiqueta(p.compromisso.titulo + ', ' + quandoE(p.dia, data), corDaArea(p.compromisso.area))));

  const areaDepois = criar('div', { hidden: true }, deDepois.map(l => linhaLembrete(l, data)));
  const botaoDepois = deDepois.length ? botao('Ver ' + deDepois.length + ' para depois', 'link', () => {
    areaDepois.hidden = !areaDepois.hidden;
    botaoDepois.setAttribute('aria-expanded', String(!areaDepois.hidden));
    botaoDepois.textContent = areaDepois.hidden ? 'Ver ' + deDepois.length + ' para depois' : 'Esconder os de depois';
  }) : null;

  return cartao('Para não esquecer', botaoMais('Novo lembrete', () => formularioLembrete(null)),
    contas, linhas, deAgora.map(l => linhaLembrete(l, data)),
    !contas.length && !linhas.length && !deAgora.length ? vazio('Nada para lembrar agora.') : null,
    areaDepois, botaoDepois);
}

function quandoE(dia, data) {
  const faltam = numeroDoDia(dia) - numeroDoDia(data);
  if (faltam < 0) return 'era ' + dataCurta(dia).slice(0, 5);
  if (faltam === 0) return 'hoje';
  if (faltam === 1) return 'amanhã';
  if (faltam < 7) return DIAS_SEMANA[diaDaSemana(dia)].toLowerCase();
  return dataCurta(dia).slice(0, dia.slice(0, 4) === data.slice(0, 4) ? 5 : 10);
}

function linhaLembrete(l, data) {
  const linha = linhaMarcar(l.texto, l.feito,
    feito => salvarRegistro('lembretes', { id: l.id, feito, feitoEm: feito ? hoje() : '' }),
    l.data ? etiqueta(quandoE(l.data, data), 'pessoal') : null);
  return criar('div', { classe: 'linha-editavel' }, linha,
    botaoIcone('editar', 'Editar lembrete: ' + l.texto, () => formularioLembrete(l)));
}

function formularioLembrete(l) {
  const texto = criar('input', { type: 'text', maxlength: 200, value: l ? l.texto : '', autocomplete: 'off' });
  const data = criar('input', { type: 'date', value: l ? l.data : '' });
  abrirFormulario({
    titulo: l ? 'Editar lembrete' : 'Novo lembrete',
    campos: [campo('O que você quer lembrar?', texto), campo('Para quando? (opcional)', data),
      // Lembrete não tem horário nem repetição: leva o que já foi escrito para um compromisso.
      l ? null : botao('Tem horário ou se repete? Criar compromisso', 'suave', () => {
        document.querySelector('dialog[open]').close();
        formularioCompromisso(null, 'compromisso', data.value, texto.value.trim().slice(0, 120));
      })],
    salvar: () => {
      if (!texto.value.trim()) return 'Escreva o lembrete.';
      salvarRegistro('lembretes', {
        id: l ? l.id : undefined, texto: texto.value.trim(), data: data.value,
        feito: l ? l.feito : false, feitoEm: l ? l.feitoEm : ''
      });
      return '';
    },
    excluir: l ? () => excluirComDesfazer('lembretes', l.id, 'Lembrete excluído') : null
  });
}

/* ---------- Foco da semana ---------- */

function cartaoFoco(data) {
  const semana = inicioDaSemana(data);
  const linhas = [1, 2, 3].map(posicao => {
    const id = 'foco:' + semana + ':' + posicao;
    const atual = buscar('focos', id) || { texto: '', feito: false };
    const marcar = criar('input', { type: 'checkbox', checked: atual.feito, disabled: !atual.texto,
      'aria-label': 'Marcar prioridade ' + posicao + ' como feita' });
    const texto = criar('input', { type: 'text', classe: 'campo-foco', value: atual.texto, maxlength: 120,
      placeholder: 'Prioridade ' + posicao, 'aria-label': 'Prioridade ' + posicao, autocomplete: 'off' });
    const guardar = () => {
      const escrito = texto.value.trim();
      if (!escrito) marcar.checked = false;
      marcar.disabled = !escrito;
      salvarRegistro('focos', { id, semana, posicao, texto: escrito, feito: marcar.checked });
    };
    marcar.addEventListener('change', guardar);
    texto.addEventListener('input', guardar); // salva enquanto escreve
    texto.addEventListener('keydown', e => { if (e.key === 'Enter') texto.blur(); });
    return criar('div', { classe: 'linha linha-foco' },
      criar('label', { classe: 'alvo-marcar' }, marcar), texto);
  });
  return cartao('Foco da semana', null,
    criar('p', { classe: 'detalhe', texto: 'Só três. Na segunda, a lista começa de novo.' }), linhas);
}

/* ---------- Humor ---------- */

function cartaoHumor(data) {
  const marca = lerMarca('humor', data);
  let escolhido = marca && marca.valor !== null ? marca.valor : -1;
  const legenda = criar('p', { classe: 'detalhe centro' });
  const botoes = HUMORES.map(([nome, boca], i) => {
    const b = criar('button', { type: 'button', classe: 'humor', 'aria-label': nome, title: nome, aoClicar: () => {
      escolhido = escolhido === i ? -1 : i; // tocar de novo desmarca
      salvarMarca('humor', data, '', escolhido < 0 ? null : escolhido);
      atualizar();
    } });
    b.append(desenho('0 0 30 30', ['M10 11.5v1M20 11.5v1', boca]));
    return b;
  });
  function atualizar() {
    botoes.forEach((b, i) => b.setAttribute('aria-pressed', String(i === escolhido)));
    legenda.textContent = HUMORES[escolhido] ? HUMORES[escolhido][0] : 'Toque em um rostinho';
  }
  atualizar();
  return cartao('Como você está?', null, criar('div', { classe: 'humores' }, botoes), legenda);
}

/* ---------- Formulário de compromisso e de bloco de trabalho ---------- */

// "Todos os dias", "Dias da semana" e "Personalizada" são guardados como repetição semanal, com os dias escolhidos.
const DIAS_PRONTOS = { diario: [1, 2, 3, 4, 5, 6, 0], uteis: [1, 2, 3, 4, 5] };
const OPCOES_REPETIR = { nao: REPETICOES.nao, diario: 'Todos os dias', uteis: 'Dias da semana (segunda a sexta)',
  semanal: 'Toda semana, no mesmo dia', quinzenal: REPETICOES.quinzenal, mensal: REPETICOES.mensal, bimestral: REPETICOES.bimestral,
  personalizada: 'Personalizada: escolher os dias' };

function repeticaoNaTela(c) {
  if (c.repete !== 'semanal') return c.repete;
  const pronto = Object.keys(DIAS_PRONTOS).find(k =>
    DIAS_PRONTOS[k].length === c.diasSemana.length && DIAS_PRONTOS[k].every(d => c.diasSemana.includes(d)));
  return pronto || (c.diasSemana.join() === String(diaDaSemana(c.data)) ? 'semanal' : 'personalizada');
}

function formularioCompromisso(c, tipo, dia, texto) {
  const trabalho = tipo === 'trabalho';
  const titulo = criar('input', { type: 'text', maxlength: 120, value: c ? c.titulo : texto || '', autocomplete: 'off' });
  const area = lista(AREAS_COMPROMISSO, c ? c.area : 'pessoal');
  const repete = lista(OPCOES_REPETIR, trabalho ? 'personalizada' : c ? repeticaoNaTela(c) : 'nao');
  const data = criar('input', { type: 'date', value: c ? c.data : dia || hoje() });
  const inicio = criar('input', { type: 'time', value: c ? c.inicio : '' });
  const fim = criar('input', { type: 'time', value: c ? c.fim : '' });
  const preparo = criar('input', { type: 'text', maxlength: 200, value: c ? c.preparoTexto : '', autocomplete: 'off' });
  const preparoDias = lista({ 0: 'No mesmo dia', 1: '1 dia antes', 2: '2 dias antes', 3: '3 dias antes',
    5: '5 dias antes', 7: '1 semana antes', 14: '2 semanas antes' }, c ? c.preparoDias : 1);

  const marcados = c ? c.diasSemana : (trabalho ? [1, 2, 3, 4, 5] : [diaDaSemana(dia || hoje())]);
  const dias = [1, 2, 3, 4, 5, 6, 0].map(d => {
    const caixa = criar('input', { type: 'checkbox', value: d, checked: marcados.includes(d) });
    return { d, caixa, item: criar('label', { classe: 'dia', 'aria-label': DIAS_SEMANA[d] }, caixa,
      criar('span', { texto: DIAS_SEMANA[d].slice(0, 3) })) };
  });

  const campoDias = criar('fieldset', {}, criar('legend', { texto: 'Em quais dias? Marque um ou mais.' }),
    criar('div', { classe: 'dias' }, dias.map(x => x.item)));
  const campoData = campo('Data', data);
  const ajustar = () => {
    campoDias.hidden = repete.value !== 'personalizada';
    campoData.firstChild.textContent = repete.value === 'nao' ? 'Data'
      : repete.value === 'personalizada' || DIAS_PRONTOS[repete.value] ? 'A partir de' : 'Primeira data';
  };
  // No compromisso novo, o dia já marcado acompanha a data, até a pessoa mexer nos dias.
  let mexeuNosDias = Boolean(c) || trabalho;
  campoDias.addEventListener('change', () => { mexeuNosDias = true; });
  data.addEventListener('change', () => {
    if (!mexeuNosDias && data.value) dias.forEach(x => { x.caixa.checked = x.d === diaDaSemana(data.value); });
  });
  repete.addEventListener('change', ajustar);
  ajustar();

  abrirFormulario({
    titulo: (c ? 'Editar ' : 'Novo ') + (trabalho ? 'bloco de trabalho' : 'compromisso'),
    campos: [
      trabalho ? null : campo('O que é?', titulo),
      trabalho ? null : campoData,
      criar('div', { classe: 'lado-a-lado' },
        campo('Horário de início', inicio), campo('Horário de término', fim)),
      trabalho ? null : criar('p', { classe: 'detalhe', texto: 'Sem horário, aparece como dia todo.' }),
      trabalho ? null : campo('Repete?', repete),
      campoDias,
      trabalho ? null : campo('Área', area),
      trabalho ? criar('p', { classe: 'detalhe',
        texto: 'Se você para no meio do dia, crie um bloco para antes e outro para depois.' }) : null,
      trabalho ? null : campo('Preciso preparar algo? (opcional)', preparo),
      trabalho ? null : campo('Quando lembrar do preparo', preparoDias)
    ],
    salvar: () => {
      const escolhidos = DIAS_PRONTOS[repete.value] || (repete.value === 'semanal' && data.value ? [diaDaSemana(data.value)]
        : dias.filter(x => x.caixa.checked).map(x => x.d));
      const comoRepete = DIAS_PRONTOS[repete.value] || repete.value === 'personalizada' ? 'semanal' : repete.value;
      if (!trabalho && !titulo.value.trim()) return 'Escreva o que é o compromisso.';
      if (repete.value === 'personalizada' && !escolhidos.length) return 'Escolha pelo menos um dia da semana.';
      if (!ehData(data.value)) return 'Escolha a data.';
      if (trabalho && (!inicio.value || !fim.value)) return 'Preencha a hora em que começa e a que termina.';
      if (fim.value && !inicio.value) return 'Preencha a hora em que começa.';
      if (fim.value && fim.value <= inicio.value) return 'A hora em que termina precisa ser depois do começo.';
      salvarRegistro('compromissos', {
        id: c ? c.id : undefined, tipo, titulo: trabalho ? '' : titulo.value.trim(),
        area: trabalho ? 'trabalho' : area.value, repete: comoRepete,
        diasSemana: comoRepete === 'semanal' ? [...escolhidos] : [], data: data.value,
        inicio: inicio.value.slice(0, 5), fim: fim.value.slice(0, 5),
        preparoTexto: trabalho ? '' : preparo.value.trim(), preparoDias: Number(preparoDias.value)
      });
      return '';
    },
    excluir: c ? () => excluirComDesfazer('compromissos', c.id,
      trabalho ? 'Bloco excluído' : 'Compromisso excluído') : null
  });
}
