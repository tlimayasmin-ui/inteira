// treino.js: painel, calendário, registro de treinos e histórico.

const MODALIDADES_INICIAIS = [['musculacao', 'Musculação', 'musculacao'], ['caminhada', 'Caminhada', 'cardio'], ['corrida', 'Corrida', 'cardio'],
  ['escada', 'Escada', 'cardio'], ['pilates', 'Pilates', 'outro'], ['yoga', 'Yoga', 'outro'], ['diferente', 'Algo diferente que testei', 'outro']]
  .map(([id, nome, tipo], ordem) => ({ id: 'modalidade:' + id, nome, tipo, ordem }));
const TIPOS_MODALIDADE = { musculacao: 'Musculação (com grupos musculares)', cardio: 'Cardio (com distância)', outro: 'Outro' };
const GRUPOS_MUSCULARES = ['Peito', 'Costas', 'Ombros', 'Bíceps', 'Tríceps', 'Abdômen', 'Glúteos', 'Pernas'];
const LUGARES = { '': 'Não informar', academia: 'Academia', casa: 'Casa', rua: 'Rua', estudio: 'Estúdio' };
const COMO_FICOU = { '': 'Não informar', bem: 'Ficou bem', pouco: 'Incomodou um pouco', muito: 'Incomodou bastante' };
const QUANTAS_CORES = 8; // cores de modalidade no style.css

let periodoTreino = 'semana';
let referenciaTreino = hoje();
let mesDoTreino = mesDe(hoje());
let modalidadeFiltro = '';
let todosTreinos = false;

function modalidades() { return comIniciais('modalidades', MODALIDADES_INICIAIS); }

function acharModalidade(id) {
  return dados.modalidades.find(m => m.id === id) || MODALIDADES_INICIAIS.find(m => m.id === id) || { id, nome: 'Treino', tipo: 'outro' };
}

// Cada modalidade fica sempre com a mesma cor.
function corDaModalidade(id) {
  const novas = dados.modalidades.filter(m => !MODALIDADES_INICIAIS.some(x => x.id === m.id)).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  return Math.max(0, [...MODALIDADES_INICIAIS, ...novas].findIndex(m => m.id === id)) % QUANTAS_CORES;
}

function minutosDo(treino) { return treino.atividades.reduce((total, a) => total + a.minutos, 0); }
function nomeDoTreino(t) { return [...new Set(t.atividades.map(a => acharModalidade(a.modalidade).nome))].join(' e '); }

function telaTreino() {
  return [
    cabecalho('Cada movimento conta', 'Treino', false),
    criar('div', { classe: 'colunas' },
      criar('div', { classe: 'coluna' }, cartaoPainel(), cartaoCalendarioTreino()),
      criar('div', { classe: 'coluna' }, cartaoModalidades(), comClasse(cartaoCorpo(), 'ordem-foco'), comClasse(cartaoHistorico(), 'ordem-humor')))
  ];
}

/* ---------- Painel ---------- */

function limitesDoPeriodo() {
  if (periodoTreino === 'semana') {
    const inicio = inicioDaSemana(referenciaTreino);
    const fim = somarDias(inicio, 6);
    return { inicio, fim, nome: dataCurta(inicio).slice(0, 5) + ' a ' + dataCurta(fim) };
  }
  if (periodoTreino === 'mes') {
    const mes = mesDe(referenciaTreino);
    return { inicio: mes + '-01', fim: dataNoMes(mes, 31), nome: nomeDoMes(mes, true) };
  }
  const ano = referenciaTreino.slice(0, 4);
  return { inicio: ano + '-01-01', fim: ano + '-12-31', nome: ano };
}

function treinosDoPeriodo() {
  const { inicio, fim } = limitesDoPeriodo();
  return listar('treinos').filter(t => t.data >= inicio && t.data <= fim);
}

function mudarPeriodo(quantos) {
  if (periodoTreino === 'semana') referenciaTreino = somarDias(referenciaTreino, 7 * quantos);
  else referenciaTreino = dataNoMes(somarMeses(mesDe(referenciaTreino), quantos * (periodoTreino === 'mes' ? 1 : 12)), Number(referenciaTreino.slice(8)));
  desenhar();
}

function cartaoPainel() {
  const treinos = treinosDoPeriodo();
  const dias = new Set(treinos.map(t => t.data)).size;
  const minutos = treinos.reduce((total, t) => total + minutosDo(t), 0);
  return criar('section', { classe: 'cartao' },
    filtros({ semana: 'Semana', mes: 'Mês', ano: 'Ano' }, periodoTreino, v => { periodoTreino = v; referenciaTreino = hoje(); desenhar(); }),
    criar('div', { classe: 'titulo-cartao' }, botaoIcone('voltar', 'Período anterior', () => mudarPeriodo(-1)),
      criar('h2', { texto: limitesDoPeriodo().nome, 'aria-live': 'polite' }), botaoIcone('avancar', 'Próximo período', () => mudarPeriodo(1))),
    criar('div', { classe: 'dois-numeros' },
      criar('div', {}, criar('div', { classe: 'numero-grande', texto: emHoras(minutos) }), 'de treino'),
      criar('div', {}, criar('div', { classe: 'numero-grande', texto: dias }), dias === 1 ? 'dia ativo' : 'dias ativos')),
    metaDaSemana(),
    botao('Registrar treino', 'principal', () => formularioTreino(null, hoje())));
}

function metaDaSemana() {
  const meta = lerConfig('metaTreino', 0);
  const inicio = inicioDaSemana(hoje());
  const feitos = new Set(listar('treinos').filter(t => t.data >= inicio && t.data <= somarDias(inicio, 6)).map(t => t.data)).size;
  if (!meta) return criar('button', { type: 'button', classe: 'atalho', texto: 'Escolher uma meta de dias por semana', aoClicar: () => irPara('configuracoes', 'config-treino') });
  return criar('p', { classe: 'separado', texto: feitos >= meta ? 'Meta da semana cumprida: ' + feitos + (feitos === 1 ? ' dia' : ' dias') + '. Que bom cuidar de você!'
    : 'Nesta semana: ' + feitos + ' de ' + meta + (meta === 1 ? ' dia' : ' dias') + '. Dias curtos também contam.' });
}

/* ---------- Calendário ---------- */

function cartaoCalendarioTreino() {
  return criar('section', { classe: 'cartao' },
    setasDoMes(mesDoTreino, mes => { mesDoTreino = mes; desenhar(); }),
    calendario(mesDoTreino, d => {
      const treinos = listar('treinos').filter(t => t.data === d);
      const feitas = [...new Set(treinos.flatMap(t => t.atividades.map(a => a.modalidade)))];
      const descanso = !feitas.length && estaMarcado('descanso', d);
      const nomes = feitas.map(m => acharModalidade(m).nome).join(', ') || (descanso ? 'descanso' : '');
      return criar('button', { type: 'button', disabled: d > hoje(), classe: 'dia-mes' + (d === hoje() ? ' dia-hoje' : '') + (feitas.length ? ' modalidade-' + corDaModalidade(feitas[0]) : '') + (descanso ? ' dia-descanso' : ''),
        'aria-label': dataPorExtenso(d) + (nomes ? ', ' + nomes : ''), aoClicar: () => verDiaDeTreino(d) },
        criar('span', { texto: Number(d.slice(8)) }),
        criar('span', { classe: 'pontinhos' }, feitas.length > 1 ? feitas.slice(0, 3).map(m => criar('i', { classe: 'ponto modalidade-forte-' + corDaModalidade(m) })) : null));
    }),
    criar('p', { classe: 'detalhe', texto: 'Pontinhos: mais de uma modalidade. Tracejado: descanso.' }));
}

function verDiaDeTreino(d) {
  const treinos = listar('treinos').filter(t => t.data === d).sort((a, b) => a.hora.localeCompare(b.hora));
  const descanso = estaMarcado('descanso', d);
  const fecharE = acao => () => { janela.close(); acao(); };
  const janela = abrirJanela(dataPorExtenso(d),
    treinos.map(t => resumoDoTreino(t, fecharE(() => formularioTreino(t)))),
    !treinos.length ? vazio(descanso ? 'Dia de descanso. Também faz parte.' : 'Nada registrado neste dia.') : null,
    botao('Registrar treino', 'principal', fecharE(() => formularioTreino(null, d))),
    !treinos.length ? botao(descanso ? 'Tirar o descanso' : 'Foi dia de descanso', 'suave', fecharE(() => { salvarMarca('descanso', d, '', !descanso); desenhar(); })) : null,
    botao('Fechar', 'link', () => janela.close()));
}

function resumoDoTreino(t, abrir) {
  const parte = lerConfig('parteCorpo', '');
  return criar('button', { type: 'button', classe: 'treino', aoClicar: abrir },
    criar('span', { classe: 'detalhe', texto: dataCurta(t.data) + (t.hora ? ', ' + horaCurta(t.hora) : '') }),
    t.atividades.map(a => {
      const detalhes = [LUGARES[a.lugar] && a.lugar ? LUGARES[a.lugar] : '', a.distancia ? emNumero(a.distancia) + ' km' : '', a.grupos.join(', '),
        a.esforco ? 'esforço ' + a.esforco + ' de 10' : '', a.parte ? (parte ? parte + ': ' : '') + (COMO_FICOU[a.parte] || a.parte).toLowerCase() : ''].filter(Boolean);
      return criar('span', { classe: 'atividade' }, criar('i', { classe: 'ponto modalidade-forte-' + corDaModalidade(a.modalidade) }),
        criar('span', { classe: 'cresce' }, criar('b', { texto: acharModalidade(a.modalidade).nome }), detalhes.length ? criar('span', { classe: 'detalhe quebra', texto: detalhes.join(' · ') }) : null),
        criar('span', { texto: emHoras(a.minutos) }));
    }),
    t.observacao ? criar('span', { classe: 'detalhe', texto: t.observacao }) : null);
}

/* ---------- Tempo por modalidade e histórico ---------- */

function cartaoModalidades() {
  const totais = new Map();
  treinosDoPeriodo().forEach(t => t.atividades.forEach(a => totais.set(a.modalidade, (totais.get(a.modalidade) || 0) + a.minutos)));
  const partes = [...totais.entries()].sort((a, b) => b[1] - a[1]);
  const soma = partes.reduce((s, p) => s + p[1], 0);
  if (!soma) return cartao('Tempo por modalidade', null, vazio('Nenhum treino neste período.'));
  const volta = 2 * Math.PI * 40;
  let antes = 0;
  const rosca = desenhoSvg('svg', { viewBox: '0 0 100 100', class: 'rosca', role: 'img', 'aria-label': 'Tempo por modalidade' });
  partes.forEach(([id, minutos]) => {
    const tamanho = minutos / soma * volta;
    rosca.append(desenhoSvg('circle', { cx: 50, cy: 50, r: 40, class: 'fatia modalidade-traco-' + corDaModalidade(id),
      'stroke-dasharray': Math.max(.5, tamanho - (partes.length > 1 ? 1.5 : 0)) + ' ' + volta, 'stroke-dashoffset': -antes }));
    antes += tamanho;
  });
  const meio = desenhoSvg('text', { x: 50, y: 55, class: 'meio-rosca' });
  meio.textContent = emHoras(soma);
  rosca.append(meio);
  return cartao('Tempo por modalidade', criar('span', { classe: 'detalhe', texto: limitesDoPeriodo().nome }),
    criar('div', { classe: 'rosca-e-lista' }, rosca, criar('div', { classe: 'cresce' }, partes.map(([id, minutos]) =>
      criar('div', { classe: 'atividade' }, criar('i', { classe: 'ponto modalidade-forte-' + corDaModalidade(id) }),
        criar('span', { classe: 'cresce', texto: acharModalidade(id).nome }), criar('span', { texto: emHoras(minutos) }))))));
}

function desenhoSvg(tag, atributos) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.entries(atributos).forEach(([nome, valor]) => el.setAttribute(nome, valor));
  return el;
}

function cartaoHistorico() {
  const usadas = [...new Set(listar('treinos').flatMap(t => t.atividades.map(a => a.modalidade)))];
  if (!usadas.includes(modalidadeFiltro)) modalidadeFiltro = '';
  const treinos = listar('treinos').filter(t => !modalidadeFiltro || t.atividades.some(a => a.modalidade === modalidadeFiltro))
    .sort((a, b) => b.data.localeCompare(a.data) || b.hora.localeCompare(a.hora) || b.criadoEm.localeCompare(a.criadoEm));
  const visiveis = todosTreinos ? treinos : treinos.slice(0, 6);
  return cartao('Histórico', null,
    usadas.length > 1 ? filtros({ '': 'Todos', ...Object.fromEntries(usadas.map(m => [m, acharModalidade(m).nome])) }, modalidadeFiltro, v => { modalidadeFiltro = v; todosTreinos = false; desenhar(); }) : null,
    visiveis.map(t => resumoDoTreino(t, () => formularioTreino(t))),
    treinos.length ? null : vazio('Nada por aqui ainda. O primeiro treino pode ser curtinho.'),
    treinos.length > visiveis.length ? botao('Ver todos os ' + treinos.length, 'link', () => { todosTreinos = true; desenhar(); }) : null);
}

/* ---------- Registrar treino ---------- */

function formularioTreino(t, dia) {
  const data = criar('input', { type: 'date', value: t ? t.data : dia || hoje(), max: hoje() });
  const hora = criar('input', { type: 'time', value: t ? t.hora : '' });
  const observacao = criar('input', { type: 'text', maxlength: 300, value: t ? t.observacao : '', autocomplete: 'off' });
  const area = criar('div', { classe: 'grupo' });
  let blocos = [];
  const arrumar = () => {
    area.replaceChildren(...blocos.map(b => b.el));
    blocos.forEach((b, i) => { b.titulo.textContent = blocos.length > 1 ? 'Atividade ' + (i + 1) : 'Atividade'; b.tirar.hidden = blocos.length === 1; });
  };
  const adicionar = a => {
    const bloco = camposDaAtividade(a, () => { blocos = blocos.filter(b => b !== bloco); arrumar(); });
    blocos.push(bloco);
    arrumar();
  };
  (t ? t.atividades : [null]).forEach(adicionar);
  abrirFormulario({
    titulo: t ? 'Editar treino' : 'Registrar treino',
    campos: [criar('div', { classe: 'lado-a-lado' }, campo('Data', data), campo('Hora (opcional)', hora)), area,
      botao('Adicionar outra atividade', 'suave', () => adicionar(null)), campo('Observação (opcional)', observacao)],
    salvar: () => {
      if (!ehData(data.value)) return 'Escolha a data.';
      if (data.value > hoje()) return 'Esse dia ainda não chegou.';
      const atividades = [];
      for (const b of blocos) {
        const lida = b.ler();
        if (lida.erro) return lida.erro;
        atividades.push(lida);
      }
      salvarRegistro('treinos', { id: t ? t.id : undefined, data: data.value, hora: hora.value.slice(0, 5), observacao: observacao.value.trim(), atividades });
      mostrarAviso(t ? 'Treino salvo' : 'Treino registrado. Muito bem!');
      return '';
    },
    excluir: t ? () => excluirComDesfazer('treinos', t.id, 'Treino excluído') : null
  });
}

function camposDaAtividade(a, aoTirar) {
  const opcoes = Object.fromEntries(modalidades().map(m => [m.id, m.nome]));
  if (a && !opcoes[a.modalidade]) opcoes[a.modalidade] = acharModalidade(a.modalidade).nome;
  const modalidade = lista(opcoes, a ? a.modalidade : Object.keys(opcoes)[0]);
  const minutos = criar('input', { type: 'number', inputmode: 'numeric', min: 1, max: 1440, value: a ? a.minutos : '' });
  const esforco = lista({ 0: 'Não informar', ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, i + 1 + (i === 0 ? ' (bem leve)' : i === 9 ? ' (máximo)' : '')])) }, a && a.esforco ? a.esforco : 0);
  const lugar = lista(LUGARES, a ? a.lugar : '');
  const distancia = campoDeNumero(a ? a.distancia : null);
  const nomeParte = lerConfig('parteCorpo', '');
  const parte = lista(COMO_FICOU, a ? a.parte : '');
  const caixas = GRUPOS_MUSCULARES.map(g => ({ g, caixa: criar('input', { type: 'checkbox', checked: Boolean(a && a.grupos.includes(g)) }) }));
  const campoDistancia = campo('Distância em km (opcional)', distancia);
  const campoGrupos = criar('fieldset', {}, criar('legend', { texto: 'Grupos musculares (opcional)' }),
    criar('div', { classe: 'dias grupos-musculares' }, caixas.map(x => criar('label', { classe: 'dia' }, x.caixa, criar('span', { texto: x.g })))));
  const ajustar = () => {
    const tipo = acharModalidade(modalidade.value).tipo;
    campoDistancia.hidden = tipo !== 'cardio';
    campoGrupos.hidden = tipo !== 'musculacao';
  };
  modalidade.addEventListener('change', ajustar);
  ajustar();
  const titulo = criar('h3', { classe: 'cresce' });
  const tirar = criar('button', { type: 'button', classe: 'atalho', texto: 'Tirar', aoClicar: aoTirar });
  const el = criar('div', { classe: 'grupo bloco-atividade' }, criar('div', { classe: 'linha-valor' }, titulo, tirar), campo('O que você fez?', modalidade),
    criar('div', { classe: 'lado-a-lado' }, campo('Minutos', minutos), campo('Esforço', esforco)), campoDistancia, campoGrupos,
    criar('div', { classe: nomeParte || (a && a.parte) ? 'lado-a-lado' : '' }, campo('Lugar', lugar), nomeParte || (a && a.parte) ? campo('Como ficou: ' + (nomeParte || 'parte do corpo'), parte) : null));
  return { el, titulo, tirar, ler: () => {
    const tipo = acharModalidade(modalidade.value).tipo;
    const km = tipo === 'cardio' ? lerNumero(distancia.value) : null;
    if (!modalidade.value) return { erro: 'Cadastre uma modalidade nas Configurações.' };
    if (!ehInteiro(Number(minutos.value), 1, 1440)) return { erro: 'Preencha os minutos de cada atividade.' };
    if (tipo === 'cardio' && distancia.value.trim() && km === null) return { erro: 'Confira a distância, como 3 ou 3,5.' };
    return { modalidade: modalidade.value, minutos: Number(minutos.value), esforco: Number(esforco.value) || null, lugar: lugar.value,
      parte: parte.value, distancia: km, grupos: tipo === 'musculacao' ? caixas.filter(x => x.caixa.checked).map(x => x.g) : [] };
  } };
}

/* ---------- Configurações ---------- */

function configTreino() {

  const meta = lista({ 0: 'Sem meta', ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(n => [n, n + (n === 1 ? ' dia' : ' dias')])) }, lerConfig('metaTreino', 0));
  meta.addEventListener('change', () => { salvarConfig('metaTreino', Number(meta.value)); mostrarAviso('Salvo'); });
  const parte = criar('input', { type: 'text', maxlength: 30, value: lerConfig('parteCorpo', ''), autocomplete: 'off', placeholder: 'Ex.: o joelho' });
  parte.addEventListener('change', () => { salvarConfig('parteCorpo', parte.value.trim()); mostrarAviso('Salvo'); });
  const c = cartao('Treino', null, criar('div', { classe: 'varias-colunas com-espaco' }, campo('Meta de dias por semana', meta), campoDiaDeMedida(),
      campo('Parte do corpo para acompanhar', parte)),
    criar('div', { classe: 'titulo-cartao separado' }, criar('h3', { texto: 'Modalidades' }), botaoMais('Nova modalidade', () => formularioModalidade(null))),
    criar('div', { classe: 'em-duas' }, modalidades().map(m => itemDeConfig(m.nome, '', () => formularioModalidade(m)))));
  c.id = 'config-treino';
  return comClasse(c, 'largo');
}

function formularioModalidade(m) {
  const nome = criar('input', { type: 'text', maxlength: 40, value: m ? m.nome : '', autocomplete: 'off' });
  const tipo = lista(TIPOS_MODALIDADE, m ? m.tipo : 'outro');
  abrirFormulario({
    titulo: m ? 'Editar modalidade' : 'Nova modalidade',
    campos: [campo('Nome', nome), campo('Tipo', tipo)],
    salvar: () => {
      const escrito = nome.value.trim();
      if (!escrito) return 'Escreva o nome.';
      if (modalidades().some(x => (!m || x.id !== m.id) && soPalavras(x.nome) === soPalavras(escrito))) return 'Já existe uma modalidade com este nome.';
      salvarRegistro('modalidades', { id: m ? m.id : undefined, nome: escrito, tipo: tipo.value, ordem: m ? m.ordem : Math.max(-1, ...modalidades().map(x => x.ordem)) + 1 });
      return '';
    },
    excluir: m ? () => excluirInicial('modalidades', m, 'Modalidade excluída. Os treinos continuam.') : null
  });
}