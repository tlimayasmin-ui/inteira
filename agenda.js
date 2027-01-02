// agenda.js: mês com pontinhos, semana com detalhes e horários livres.

let diaAberto = hoje();

const LETRAS_SEMANA = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

function telaAgenda() {
  return [
    cabecalho('Tudo o que está marcado', 'Agenda'),
    // No iPad, a semana vem em cima, na largura toda. No celular, o mês vem primeiro.
    criar('div', { classe: 'grade' }, cartaoMes(), comClasse(cartaoSemana(), 'largo'),
      criar('div', { classe: 'coluna' }, cartaoLivres(), cartaoGoogleAgenda()))
  ];
}

function abrirDia(data) {
  diaAberto = data;
  desenhar();
}

/* ---------- O que tem em cada dia ---------- */

// Junta todas as áreas. Devolve um Map: data -> lista de itens.
function itensDosDias(dias) {
  const mapa = new Map(dias.map(d => [d, []]));
  const ativas = areasAtivas();
  const por = (data, item) => { if (mapa.has(data)) mapa.get(data).push({ inicio: '', fim: '', ...item }); };

  dias.forEach(d => compromissosDoDia(d).filter(c => !foiPulado(c, d)).forEach(c => {
    const trabalho = c.tipo === 'trabalho';
    por(d, { nome: trabalho ? 'Trabalho' : c.titulo, inicio: c.inicio, fim: c.fim, cor: trabalho ? 'trabalho' : corDaArea(c.area),
      tipo: trabalho ? 'trabalho' : 'compromisso', abrir: () => opcoesDoCompromisso(c, d) });
  }));
  eventosDoGoogle(dias).forEach(({ data, ...item }) => por(data, { ...item, cor: 'google', tipo: 'google' }));
  listar('lembretes').filter(l => l.data && !l.feito).forEach(l => por(l.data, { nome: l.texto, cor: 'pessoal', tipo: 'lembrete', abrir: () => formularioLembrete(l) }));

  if (ativas.includes('saude')) {
    listar('consultas').filter(c => c.data && c.status !== 'quero').forEach(c => por(c.data, { nome: nomeDaConsulta(c), inicio: c.hora,
      cor: 'saude', tipo: 'consulta', abrir: () => formularioConsulta(c) }));
  }
  if (ativas.includes('financas')) {
    [...new Set(dias.map(mesDe))].forEach(mes => contasDoMes(mes).filter(c => !c.paga && mesDe(c.data) === mes).forEach(c =>
      por(c.data, { nome: (c.entrada ? 'Receber: ' : '') + c.nome + ', ' + emReais(c.centavos), cor: 'financas', tipo: 'conta',
        abrir: () => { mesAberto = mes; irPara('financas'); } })));
  }
  if (ativas.includes('treino')) {
    listar('treinos').forEach(t => por(t.data, { nome: nomeDoTreino(t), inicio: t.hora, cor: 'treino', tipo: 'treino', abrir: () => formularioTreino(t) }));
  }
  if (ativas.includes('estudos')) {
    dias.forEach(d => {
      const minutos = minutosEstudados([d]);
      if (minutos) por(d, { nome: 'Estudei ' + emHoras(minutos), cor: 'estudos', tipo: 'estudo' });
    });
  }
  mapa.forEach(itens => itens.sort((a, b) => a.inicio.localeCompare(b.inicio) || a.nome.localeCompare(b.nome)));
  return mapa;
}

// Um evento que passa da meia-noite aparece em cada dia.
function eventosDoGoogle(dias) {
  const itens = [];
  lerAgendaGoogle().eventos.forEach(e => dias.forEach(d => {
    if (d < e.data || d > e.ultimo) return;
    if (!e.diaTodo && d === e.ultimo && d > e.data && e.fim === '00:00') return;
    itens.push({ data: d, nome: e.titulo, livre: e.livre, diaTodo: e.diaTodo,
      inicio: e.diaTodo ? '' : d === e.data ? e.inicio : '00:00', fim: e.diaTodo ? '' : d === e.ultimo ? e.fim : '23:59' });
  }));
  return itens;
}

/* ---------- Calendário (também usado em Treino) ---------- */

// Os dias do mês, com espaços vazios até a segunda-feira. "montar" cria o botão de cada dia.
function calendario(mes, montar) {
  const primeiro = mes + '-01';
  const vazios = (diaDaSemana(primeiro) + 6) % 7;
  return criar('div', { classe: 'calendario' },
    LETRAS_SEMANA.map(l => criar('span', { classe: 'letra-semana', 'aria-hidden': 'true', texto: l })),
    Array.from({ length: vazios }, () => criar('span')), diasDoMes(mes).map(montar));
}

function diasDoMes(mes) {
  return Array.from({ length: Number(dataNoMes(mes, 31).slice(8)) }, (_, i) => mes + '-' + doisDigitos(i + 1));
}

function setasDoMes(mes, mudar) {
  const nome = nomeDoMes(mes, true);
  return criar('div', { classe: 'titulo-cartao' },
    botaoIcone('voltar', 'Mês anterior', () => mudar(somarMeses(mes, -1))),
    criar('h2', { 'aria-live': 'polite', texto: nome.charAt(0).toUpperCase() + nome.slice(1) }),
    botaoIcone('avancar', 'Próximo mês', () => mudar(somarMeses(mes, 1))));
}

function cartaoMes() {
  const mes = mesDe(diaAberto);
  const itens = itensDosDias(diasDoMes(mes));
  const cores = { trabalho: 'Trabalho', google: 'Google Agenda', ...AREAS_COMPROMISSO };
  const usadas = new Set([...itens.values()].flat().map(i => i.cor));
  return criar('section', { classe: 'cartao' },
    setasDoMes(mes, novo => abrirDia(mesDe(hoje()) === novo ? hoje() : novo + '-01')),
    calendario(mes, d => {
      const doDia = [...new Set(itens.get(d).map(i => i.cor))].slice(0, 4);
      const quantos = itens.get(d).length;
      return criar('button', { type: 'button', classe: 'dia-mes' + (d === hoje() ? ' dia-hoje' : ''), 'aria-pressed': String(d === diaAberto),
        'aria-label': dataPorExtenso(d) + (quantos ? ', ' + quantos + (quantos === 1 ? ' item' : ' itens') : ''), aoClicar: () => abrirDia(d) },
        criar('span', { texto: Number(d.slice(8)) }),
        criar('span', { classe: 'pontinhos' }, doDia.map(c => criar('i', { classe: 'ponto ponto-' + c }))));
    }),
    usadas.size ? criar('div', { classe: 'legenda' }, Object.keys(cores).filter(c => usadas.has(c)).map(c =>
      criar('span', {}, criar('i', { classe: 'ponto ponto-' + c }), cores[c]))) : null);
}

/* ---------- Semana ---------- */

function cartaoSemana() {
  const inicio = inicioDaSemana(diaAberto);
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  const itens = itensDosDias(dias);
  const fim = dias[6];
  const titulo = 'Semana de ' + Number(inicio.slice(8)) + (mesDe(inicio) !== mesDe(fim) ? ' de ' + MESES[Number(inicio.slice(5, 7)) - 1] : '') +
    ' a ' + Number(fim.slice(8)) + ' de ' + MESES[Number(fim.slice(5, 7)) - 1];
  // Ao trocar de semana, abre em hoje (se for a semana atual) ou na segunda-feira.
  const mudar = quantos => {
    const outra = somarDias(inicio, quantos);
    abrirDia(inicioDaSemana(hoje()) === outra ? hoje() : outra);
  };
  const colunas = dias.map(d => colunaDoDia(d, itens.get(d)));
  const semana = criar('div', { classe: 'semana', tabindex: '0', role: 'group', 'aria-label': titulo }, colunas);
  // No celular as colunas passam para o lado: começa no dia escolhido.
  const escolhida = colunas[dias.indexOf(diaAberto)];
  setTimeout(() => { semana.scrollLeft = escolhida.offsetLeft; }, 0);
  return criar('section', { classe: 'cartao cartao-semana', id: 'semana' },
    criar('div', { classe: 'titulo-cartao' },
      botaoIcone('voltar', 'Semana anterior', () => mudar(-7)),
      criar('h2', { classe: 'centro', 'aria-live': 'polite', texto: titulo }),
      botaoIcone('avancar', 'Próxima semana', () => mudar(7))),
    semana,
    criar('div', { classe: 'acoes-semana' },
      botao('Novo compromisso', 'suave', () => formularioCompromisso(null, 'compromisso', diaAberto)),
      inicioDaSemana(hoje()) !== inicio ? botao('Voltar para hoje', 'link', () => abrirDia(hoje())) : null));
}

function colunaDoDia(d, itens) {
  return criar('div', { classe: 'coluna-dia' + (d === diaAberto ? ' dia-escolhido' : '') },
    criar('button', { type: 'button', classe: 'nome-dia' + (d === hoje() ? ' eh-hoje' : ''), 'aria-pressed': String(d === diaAberto),
      'aria-label': dataPorExtenso(d), aoClicar: () => abrirDia(d) },
      criar('span', { texto: DIAS_SEMANA[diaDaSemana(d)].slice(0, 3) }), criar('b', { texto: Number(d.slice(8)) })),
    itens.length ? itens.map(blocoDaSemana) : criar('span', { classe: 'detalhe centro', texto: 'Livre' }));
}

function blocoDaSemana(item) {
  const horario = item.inicio ? horaCurta(item.inicio) + (item.fim ? ' às ' + horaCurta(item.fim) : '') : item.diaTodo ? 'Dia todo' : '';
  const partes = [horario ? criar('span', { classe: 'bloco-fim', texto: horario }) : null, criar('span', { texto: item.nome })];
  const classe = 'bloco cor-' + item.cor;
  return item.abrir ? criar('button', { type: 'button', classe, aoClicar: item.abrir }, partes) : criar('div', { classe }, partes);
}

/* ---------- Horários livres ---------- */

function emMinutos(hora) { return Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)); }
function emHora(minutos) { return doisDigitos(Math.floor(minutos / 60)) + ':' + doisDigitos(minutos % 60); }

// Dentro dos blocos de trabalho, o que não está ocupado. Sem blocos, vale segunda a sexta, das 9h às 18h.
function horariosLivres(dias) {
  const itens = itensDosDias(dias);
  const temBlocos = listar('compromissos').some(c => c.tipo === 'trabalho');
  const agora = new Date();
  return dias.filter(d => d >= hoje()).map(d => {
    const doDia = itens.get(d);
    const janelas = temBlocos ? doDia.filter(i => i.tipo === 'trabalho' && i.inicio && i.fim).map(i => [emMinutos(i.inicio), emMinutos(i.fim)])
      : [0, 6].includes(diaDaSemana(d)) ? [] : [[540, 1080]];
    const ocupados = doDia.filter(i => ['compromisso', 'google', 'consulta'].includes(i.tipo) && i.inicio && !i.livre)
      .map(i => [emMinutos(i.inicio), i.fim ? emMinutos(i.fim) : emMinutos(i.inicio) + 60]);
    if (doDia.some(i => i.diaTodo && !i.livre)) ocupados.push([0, 1440]); // dia inteiro marcado como ocupado no Google
    // No dia de hoje, só conta daqui para a frente, arredondando para a próxima meia hora.
    if (d === hoje()) ocupados.push([0, Math.ceil((agora.getHours() * 60 + agora.getMinutes()) / 30) * 30]);
    ocupados.sort((a, b) => a[0] - b[0]);
    const livres = [];
    janelas.forEach(([inicio, fim]) => {
      let ponto = inicio;
      ocupados.forEach(([a, b]) => {
        if (a - ponto >= 30 && a <= fim) livres.push([ponto, a]);
        else if (a > fim && fim - ponto >= 30) { livres.push([ponto, fim]); ponto = fim; }
        ponto = Math.max(ponto, b);
      });
      if (fim - ponto >= 30) livres.push([ponto, fim]);
    });
    return { data: d, livres };
  }).filter(x => x.livres.length);
}

function textoDosLivres(x) {
  const faixas = x.livres.map(([a, b]) => horaCurta(emHora(a)) + ' às ' + horaCurta(emHora(b)));
  return DIAS_SEMANA[diaDaSemana(x.data)] + ' (' + dataCurta(x.data).slice(0, 5) + '): ' + faixas.join(', ');
}

function cartaoLivres() {
  const inicio = inicioDaSemana(diaAberto);
  const livres = horariosLivres(Array.from({ length: 7 }, (_, i) => somarDias(inicio, i)));
  const linhas = livres.map(textoDosLivres);
  return comClasse(cartao('Horários livres para reunião', null,
    criar('p', { classe: 'detalhe', texto: listar('compromissos').some(c => c.tipo === 'trabalho')
      ? 'Dentro dos seus blocos de trabalho, na semana aberta.' : 'De segunda a sexta, das 9h às 18h, na semana aberta.' }),
    linhas.length ? linhas.map(texto => criar('p', { classe: 'linha-livre', texto })) : vazio('Nenhum horário livre nesta semana.'),
    linhas.length ? botao('Copiar', 'suave', async () => {
      try {
        await navigator.clipboard.writeText(linhas.join('\n'));
        mostrarAviso('Copiado');
      } catch (erro) {
        mostrarAviso('Não consegui copiar. Segure o dedo no texto para selecionar.');
      }
    }) : null), 'cartao-claro');
}

/* ---------- Google Agenda ---------- */

function cartaoGoogleAgenda() {
  const ligado = lerConfig('agendaGoogle', false) && lerConta();
  const { de, ate } = lerAgendaGoogle();
  const fora = ligado && de && (mesDe(diaAberto) < de || mesDe(diaAberto) >= ate);
  return cartao('Google Agenda', null,
    ligado ? [criar('p', { classe: 'detalhe', texto: 'Só para ver: o app não muda nada lá. Aparecem as agendas que estão marcadas no seu Google Agenda.' }),
      fora ? criar('p', { texto: 'O app traz do mês passado até 4 meses para a frente.' }) : null, situacaoSincronizar()]
      : [criar('p', { texto: 'Veja aqui os seus eventos do Google, só para leitura.' }),
        botao('Ligar nas Configurações', 'suave', () => irPara('configuracoes', 'config-google'))]);
}