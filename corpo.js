// corpo.js: peso, medidas, metas do consultório e importação de planilhas.
// Balança e consultório usam métodos diferentes: nunca ficam na mesma linha do gráfico.
// O app não sugere metas nem diz se um resultado é bom ou ruim.

// chave: [nome, unidade]
const MEDIDAS = {
  peso: ['Peso', 'kg'], gorduraPct: ['Gordura corporal', '%'], gorduraKg: ['Peso da gordura', 'kg'],
  musculoKg: ['Músculo esquelético', 'kg'], musculoPct: ['Músculo esquelético', '%'], aguaPct: ['Água', '%'], aguaL: ['Água', 'litros'],
  gorduraVisceral: ['Gordura visceral', ''], metabolismo: ['Metabolismo basal', 'kcal'],
  cintura: ['Cintura', 'cm'], abdomen: ['Abdômen', 'cm'], quadril: ['Quadril', 'cm'], coxa: ['Coxa', 'cm'],
  imc: ['IMC', ''], livrePct: ['Massa livre de gordura', '%'], livreKg: ['Massa livre de gordura', 'kg'],
  massaMuscularPct: ['Massa muscular', '%'], massaMuscularKg: ['Massa muscular', 'kg'], aguaKg: ['Peso da água', 'kg'],
  obesidade: ['Obesidade', '%'], ossos: ['Ossos', 'kg'], proteina: ['Proteína', '%'], idadeMetabolica: ['Idade metabólica', 'anos'],
  gastoTotal: ['Gasto total', 'kcal'], anguloFase: ['Ângulo de fase', 'graus'], taxaAG: ['Taxa A/G', ''],
  gorduraAndroide: ['Gordura androide', '%'], gorduraGinoide: ['Gordura ginoide', '%'],
  aguaIntra: ['Água intracelular', 'litros'], aguaExtra: ['Água extracelular', 'litros'],
  idadeCelular: ['Idade celular', 'anos'], scoreSaude: ['Score de saúde', ''], imme: ['IMME', ''], ffmi: ['FFMI', ''], fmi: ['FMI', ''],
  gorduraTronco: ['Gordura, tronco', 'kg'], gorduraBracoD: ['Gordura, braço direito', 'kg'], gorduraBracoE: ['Gordura, braço esquerdo', 'kg'],
  gorduraPernaD: ['Gordura, perna direita', 'kg'], gorduraPernaE: ['Gordura, perna esquerda', 'kg'],
  livreTronco: ['Massa livre, tronco', 'kg'], livreBracoD: ['Massa livre, braço direito', 'kg'], livreBracoE: ['Massa livre, braço esquerdo', 'kg'],
  livrePernaD: ['Massa livre, perna direita', 'kg'], livrePernaE: ['Massa livre, perna esquerda', 'kg']
};
const ORIGENS = { balanca: 'Balança', consultorio: 'Consultório' };

// O que cada origem mostra no formulário.
const CAMPOS_MEDIDA = {
  balanca: {
    principais: ['peso', 'gorduraPct', 'musculoKg', 'aguaPct', 'gorduraVisceral', 'metabolismo'],
    mais: ['imc', 'gorduraKg', 'musculoPct', 'massaMuscularPct', 'massaMuscularKg', 'aguaKg', 'obesidade', 'ossos', 'proteina', 'livreKg', 'idadeMetabolica'],
    partes: [], fita: ['cintura', 'abdomen', 'quadril', 'coxa']
  },
  consultorio: {
    principais: ['peso', 'abdomen', 'gorduraPct', 'gorduraKg', 'musculoPct', 'musculoKg', 'aguaPct', 'aguaL', 'metabolismo'],
    mais: ['livrePct', 'livreKg', 'gastoTotal', 'imc', 'anguloFase', 'taxaAG', 'gorduraAndroide', 'gorduraGinoide', 'aguaIntra', 'aguaExtra',
      'idadeMetabolica', 'idadeCelular', 'scoreSaude', 'imme', 'ffmi', 'fmi'],
    partes: Object.keys(MEDIDAS).filter(m => /^(gordura|livre)(Tronco|Braco|Perna)/.test(m)), fita: ['cintura', 'quadril', 'coxa']
  }
};

let medidaAberta = 'peso';

function nomeDaMedida(m) { return MEDIDAS[m][0] + (['%', 'kg', 'litros'].includes(MEDIDAS[m][1]) && m !== 'peso' ? ' (' + MEDIDAS[m][1] + ')' : ''); }
function comUnidade(m, valor) { return emNumero(valor) + (MEDIDAS[m][1] === '%' ? '%' : MEDIDAS[m][1] ? ' ' + MEDIDAS[m][1] : ''); }

// Registros que têm esta medida, do mais antigo para o mais novo.
function medicoes(medida, origem) {
  return listar('medidas').filter(r => r.valores[medida] !== undefined && (!origem || r.origem === origem))
    .sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora));
}

/* ---------- Cartão Corpo ---------- */

function cartaoCorpo() {
  const mais = botaoMais('Registrar medidas', () => formularioMedida(null));
  if (!listar('medidas').length) {
    return cartao('Corpo', mais, vazio('Nada por aqui ainda. Registre à mão ou traga o arquivo da balança.'),
      botao('Registrar medidas', 'principal', () => formularioMedida(null)), botao('Importar arquivo', 'suave', escolherImportacao));
  }
  const comDados = Object.keys(MEDIDAS).filter(m => medicoes(m).length);
  if (!comDados.includes(medidaAberta)) medidaAberta = comDados[0] || 'peso';
  const escolha = lista(Object.fromEntries((comDados.length ? comDados : ['peso']).map(m => [m, nomeDaMedida(m)])), medidaAberta);
  escolha.addEventListener('change', () => { medidaAberta = escolha.value; desenhar(); });
  return cartao('Corpo', mais, campo('O que ver', escolha),
    criar('div', { classe: 'dois-numeros' }, ['balanca', 'consultorio'].map(o => resumoDaOrigem(medidaAberta, o))),
    graficoDaMedida(medidaAberta), textoDaMeta(medidaAberta),
    criar('div', { classe: 'lado-a-lado botoes-juntos' }, botao('Importar', 'suave', escolherImportacao), botao('Metas', 'suave', verMetas)),
    botao('Ver registros', 'link', verMedidas));
}

function resumoDaOrigem(medida, origem) {
  const todas = medicoes(medida, origem);
  if (!todas.length) return null;
  const ultima = todas[todas.length - 1];
  const primeira = todas[0];
  const variou = Math.round((ultima.valores[medida] - primeira.valores[medida]) * 100) / 100;
  return criar('div', {}, ORIGENS[origem], criar('div', { classe: 'numero-medio', texto: comUnidade(medida, ultima.valores[medida]) }),
    criar('div', { classe: 'detalhe', texto: 'em ' + dataCurta(ultima.data) }),
    todas.length > 1 ? criar('div', { classe: 'detalhe', texto: (variou > 0 ? '+' : '') + emNumero(variou) + ' desde ' + dataCurta(primeira.data) }) : null);
}

// A balança é a linha de tendência. O consultório são pontos soltos.
function graficoDaMedida(medida) {
  const balanca = medicoes(medida, 'balanca');
  const consultorio = medicoes(medida, 'consultorio');
  const todas = [...balanca, ...consultorio];
  if (todas.length < 2) return criar('p', { classe: 'detalhe', texto: 'O gráfico aparece a partir do segundo registro.' });
  const meta = buscar('metas', 'meta:' + medida);
  const valores = todas.map(r => r.valores[medida]).concat(meta ? [meta.alvo] : []);
  const dias = todas.map(r => numeroDoDia(r.data));
  const [menorDia, maiorDia] = [Math.min(...dias), Math.max(...dias)];
  const folga = (Math.max(...valores) - Math.min(...valores)) * 0.1 || 1;
  const [menor, maior] = [Math.min(...valores) - folga, Math.max(...valores) + folga];
  const x = r => 8 + (maiorDia === menorDia ? 0.5 : (numeroDoDia(r.data) - menorDia) / (maiorDia - menorDia)) * 304;
  const y = v => 142 - (v - menor) / (maior - menor) * 134;
  const svg = desenhoSvg('svg', { viewBox: '0 0 320 150', class: 'grafico-linha', role: 'img',
    'aria-label': nomeDaMedida(medida) + ', de ' + comUnidade(medida, Math.min(...todas.map(r => r.valores[medida]))) + ' a ' + comUnidade(medida, Math.max(...todas.map(r => r.valores[medida]))) });
  if (meta) svg.append(desenhoSvg('line', { x1: 8, x2: 312, y1: y(meta.alvo), y2: y(meta.alvo), class: 'linha-meta' }));
  if (balanca.length > 1) svg.append(desenhoSvg('polyline', { points: balanca.map(r => x(r).toFixed(1) + ',' + y(r.valores[medida]).toFixed(1)).join(' '), class: 'linha-balanca' }));
  if (balanca.length === 1) svg.append(desenhoSvg('circle', { cx: x(balanca[0]), cy: y(balanca[0].valores[medida]), r: 3, class: 'ponto-balanca' }));
  consultorio.forEach(r => svg.append(desenhoSvg('circle', { cx: x(r), cy: y(r.valores[medida]), r: 5, class: 'ponto-consultorio' })));
  const dataDe = n => dataCurta(new Date(n * 86400000).toISOString().slice(0, 10));
  return criar('div', {}, svg, criar('div', { classe: 'linha-valor detalhe' }, criar('span', { texto: dataDe(menorDia) }), criar('span', { texto: dataDe(maiorDia) })),
    criar('div', { classe: 'legenda' },
      balanca.length ? criar('span', {}, criar('i', { classe: 'traco-legenda' }), 'Balança') : null,
      consultorio.length ? criar('span', {}, criar('i', { classe: 'ponto ponto-saude-forte' }), 'Consultório') : null,
      meta ? criar('span', {}, criar('i', { classe: 'traco-legenda tracejado' }), 'Meta') : null));
}

/* ---------- Metas ---------- */
// A pessoa digita a meta que recebeu. Ela só é comparada com o consultório.

function textoDaMeta(medida) {
  const meta = buscar('metas', 'meta:' + medida);
  if (!meta) return null;
  const todas = medicoes(medida, 'consultorio');
  const inicio = 'Meta do consultório: ' + comUnidade(medida, meta.alvo) + '. ';
  if (!todas.length) return criar('p', { classe: 'detalhe', texto: inicio + 'Falta um registro do consultório para comparar.' });
  const atual = todas[todas.length - 1].valores[medida];
  const falta = Math.round((meta.sentido === 'diminuir' ? atual - meta.alvo : meta.alvo - atual) * 100) / 100;
  return criar('p', { classe: 'detalhe', texto: inicio + (falta > 0 ? 'Diferença até ela: ' + comUnidade(medida, falta) + '.' : 'O último registro já está nela.') });
}

function verMetas() {
  const metas = listar('metas').filter(m => MEDIDAS[m.medida]);
  const fecharE = acao => () => { janela.close(); acao(); };
  const janela = abrirJanela('Metas do consultório',
    criar('p', { classe: 'detalhe', texto: 'Anote aqui as metas que você recebeu na consulta. O app não sugere metas.' }),
    metas.map(m => itemDeConfig(nomeDaMedida(m.medida), (m.sentido === 'diminuir' ? 'Diminuir até ' : 'Aumentar até ') + comUnidade(m.medida, m.alvo), fecharE(() => formularioMeta(m)))),
    metas.length ? null : vazio('Nenhuma meta por aqui ainda.'),
    botao('Nova meta', 'principal', fecharE(() => formularioMeta(null))), botao('Fechar', 'link', () => janela.close()));
}

function formularioMeta(m) {
  const { principais, mais, fita, partes } = CAMPOS_MEDIDA.consultorio;
  const medida = lista(Object.fromEntries([...principais, ...fita, ...mais, ...partes].map(x => [x, nomeDaMedida(x)])), m ? m.medida : medidaAberta);
  medida.disabled = Boolean(m);
  const alvo = campoDeNumero(m ? m.alvo : null);
  const sentido = lista({ diminuir: 'Diminuir', aumentar: 'Aumentar' }, m ? m.sentido : 'diminuir');
  abrirFormulario({
    titulo: m ? 'Editar meta' : 'Nova meta',
    campos: [campo('Medida', medida), criar('div', { classe: 'lado-a-lado' }, campo('É para', sentido), campo('Até quanto?', alvo))],
    salvar: () => {
      const valor = lerNumero(alvo.value);
      if (!valor || !ehNumero(valor)) return 'Preencha o valor da meta.';
      salvarRegistro('metas', { id: 'meta:' + medida.value, medida: medida.value, alvo: valor, sentido: sentido.value });
      return '';
    },
    excluir: m ? () => excluirComDesfazer('metas', m.id, 'Meta excluída') : null
  });
}

/* ---------- Registros ---------- */

function verMedidas() {
  const todas = listar('medidas').sort((a, b) => b.data.localeCompare(a.data) || b.hora.localeCompare(a.hora));
  const caixa = criar('div');
  const mostrar = quantas => caixa.replaceChildren(...todas.slice(0, quantas).map(r => {
    const resumo = ['peso', 'gorduraPct', 'cintura'].filter(m => r.valores[m] !== undefined).map(m => comUnidade(m, r.valores[m])).join(' · ');
    return itemDeConfig(dataCurta(r.data) + (r.hora ? ', ' + horaCurta(r.hora) : ''), ORIGENS[r.origem] + (resumo ? ' · ' + resumo : ''), () => { janela.close(); formularioMedida(r); });
  }), ...(todas.length > quantas ? [botao('Ver mais', 'link', () => mostrar(quantas + 50))] : []));
  const janela = abrirJanela('Registros do corpo', caixa, botao('Fechar', 'link', () => janela.close()));
  mostrar(20);
}

function formularioMedida(r) {
  const origem = lista(ORIGENS, r ? r.origem : 'balanca');
  const data = criar('input', { type: 'date', value: r ? r.data : hoje(), max: hoje() });
  const hora = criar('input', { type: 'time', value: r ? r.hora : '' });
  const jejum = lista({ '': 'Não informar', sim: 'Sim', nao: 'Não' }, r && r.jejum !== null ? (r.jejum ? 'sim' : 'nao') : '');
  const observacoes = criar('input', { type: 'text', maxlength: 500, value: r ? r.observacoes : '', autocomplete: 'off' });
  const link = campoDeLink(r ? r.link : '');
  // Um campo por medida, para não perder o que foi digitado ao trocar a origem.
  const campos = {};
  const campoDa = m => {
    if (!campos[m]) campos[m] = campoDeNumero(r ? r.valores[m] : null);
    return campo(MEDIDAS[m][0] + (MEDIDAS[m][1] ? ', ' + MEDIDAS[m][1] : ''), campos[m]);
  };
  const grade = lista => criar('div', { classe: 'lado-a-lado' }, lista.map(campoDa));
  const dobra = (nome, lista) => lista.length ? criar('details', {}, criar('summary', { texto: nome }), grade(lista)) : null;
  const area = criar('div', { classe: 'grupo' });
  const campoJejum = campo('Em jejum?', jejum);
  const campoLink = campo('Link do laudo no Drive (opcional)', link);
  const visiveis = () => {
    const c = CAMPOS_MEDIDA[origem.value];
    const lista = [...c.principais, ...c.fita, ...c.mais, ...c.partes];
    // Algo que veio de outro lugar e não está na lista desta origem também aparece.
    return { ...c, outras: Object.keys(r ? r.valores : {}).filter(m => MEDIDAS[m] && !lista.includes(m)) };
  };
  const montar = () => {
    const c = visiveis();
    campoLink.hidden = origem.value !== 'consultorio';
    area.replaceChildren(...[grade(c.principais), dobra('Medidas com a fita', c.fita), dobra('Ver mais', [...c.mais, ...c.outras]), dobra('Por parte do corpo', c.partes)].filter(Boolean));
  };
  origem.addEventListener('change', montar);
  montar();
  abrirFormulario({
    titulo: r ? 'Editar medidas' : 'Registrar medidas',
    campos: [campo('De onde vêm os dados?', origem), criar('div', { classe: 'lado-a-lado' }, campo('Data', data), campo('Hora (opcional)', hora)), campoJejum,
      area, campo('Observações (opcional)', observacoes), campoLink,
      criar('p', { classe: 'detalhe', texto: 'Só a data é obrigatória. O que ficar vazio continua em branco.' })],
    salvar: () => {
      if (!ehData(data.value)) return 'Escolha a data.';
      if (data.value > hoje()) return 'Essa data ainda não chegou.';
      if (!ehLinkOuVazio(link.value.trim())) return 'O link precisa começar com https://';
      const c = visiveis();
      const valores = {};
      for (const m of [...c.principais, ...c.fita, ...c.mais, ...c.partes, ...c.outras]) {
        if (!campos[m] || !campos[m].value.trim()) continue;
        const valor = lerNumero(campos[m].value);
        if (valor === null || !ehNumero(valor)) return 'Confira o valor de "' + nomeDaMedida(m) + '".';
        valores[m] = valor;
      }
      if (!Object.keys(valores).length && !observacoes.value.trim() && !link.value.trim()) return 'Preencha pelo menos uma medida.';
      salvarRegistro('medidas', { id: r ? r.id : undefined, data: data.value, hora: hora.value.slice(0, 5), origem: origem.value,
        jejum: jejum.value ? jejum.value === 'sim' : null, valores, observacoes: observacoes.value.trim(), link: origem.value === 'consultorio' ? link.value.trim() : '' });
      return '';
    },
    excluir: r ? () => excluirComDesfazer('medidas', r.id, 'Registro excluído') : null
  });
}

/* ---------- Importar ---------- */

function escolherImportacao() {
  const janela = abrirJanela('Importar arquivo',
    criar('p', { texto: 'De onde é o arquivo? Aceita .xlsx e .csv. Antes de salvar, o app mostra o que encontrou.' }),
    botao('Da balança', 'principal', () => { janela.close(); abrirPlanilha('balanca'); }),
    botao('Planilha do consultório', 'suave', () => { janela.close(); abrirPlanilha('consultorio'); }),
    botao('Cancelar', 'link', () => janela.close()));
}

function abrirPlanilha(origem) {
  const seletor = criar('input', { type: 'file', accept: '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', hidden: true });
  document.body.append(seletor);
  seletor.addEventListener('cancel', () => seletor.remove());
  seletor.addEventListener('change', async () => {
    const arquivo = seletor.files[0];
    seletor.remove();
    if (!arquivo) return;
    let lido;
    try { lido = lerMedidas(await lerPlanilha(arquivo), origem); } catch (erro) {
      lido = { erro: erro.message === 'sem descompressor' ? 'Este aparelho não abre .xlsx. Salve a planilha como .csv e tente de novo.' : 'Não consegui abrir este arquivo.' };
    }
    if (lido.erro) mostrarAviso(lido.erro);
    else conferirImportacao(lido);
  });
  seletor.click();
}

// Reconhece a coluna pelo título, sem depender da ordem nem do jeito de escrever.
function medidaDoTitulo(titulo) {
  const t = semAcento(titulo);
  const n = soPalavras(titulo);
  const tem = regra => regra.test(n);
  const pct = t.includes('%') || tem(/\bpercentual\b/);
  const kg = tem(/\bkg\b|\bquilos?\b|\bpeso\b|\bmassa\b/);
  const escolher = (emPct, emKg) => pct ? emPct : kg ? emKg : '';
  const parte = tem(/\btronco\b/) ? 'Tronco' : tem(/\bbraco d/) ? 'BracoD' : tem(/\bbraco e/) ? 'BracoE' : tem(/\bperna d/) ? 'PernaD' : tem(/\bperna e/) ? 'PernaE' : '';
  if (parte) return pct ? '' : tem(/livre|magra|muscul|mlg/) ? 'livre' + parte : tem(/gord/) ? 'gordura' + parte : '';
  const diretas = [[/androide/, 'gorduraAndroide'], [/ginoide|ginecoide/, 'gorduraGinoide'], [/\ba g\b/, 'taxaAG'], [/angulo/, 'anguloFase'],
    [/intracelular/, 'aguaIntra'], [/extracelular/, 'aguaExtra'], [/idade metab/, 'idadeMetabolica'], [/idade cel/, 'idadeCelular'],
    [/score|pontuacao/, 'scoreSaude'], [/\bimme\b/, 'imme'], [/\bffmi\b/, 'ffmi'], [/\bfmi\b/, 'fmi'], [/\bimc\b/, 'imc'],
    [/gasto|\bget\b/, 'gastoTotal'], [/visceral/, 'gorduraVisceral'], [/obesidade/, 'obesidade'], [/\bosso|ossea/, 'ossos'], [/proteina/, 'proteina'],
    [/metabol|basal|\btmb\b/, 'metabolismo'], [/cintura/, 'cintura'], [/abdom/, 'abdomen'], [/quadril/, 'quadril'], [/coxa/, 'coxa']];
  const direta = diretas.find(([regra]) => tem(regra));
  if (direta) return ['aguaIntra', 'aguaExtra'].includes(direta[1]) && pct ? '' : direta[1];
  if (tem(/livre|magra|\blbm\b|\bmlg\b/)) return escolher('livrePct', 'livreKg');
  if (tem(/esquelet/) || tem(/^musculo/)) return escolher('musculoPct', 'musculoKg');
  if (tem(/muscul/)) return escolher('massaMuscularPct', 'massaMuscularKg');
  if (tem(/gord/)) return escolher('gorduraPct', 'gorduraKg');
  if (tem(/\bagua\b/)) return pct ? 'aguaPct' : tem(/\bl\b|litro/) ? 'aguaL' : kg ? 'aguaKg' : '';
  return tem(/^(peso|massa) ?(corporal|total|atual)? ?(kg|em kg)?$/) ? 'peso' : '';
}

function lerDataDaPlanilha(valor, base1904) {
  if (typeof valor === 'number') {
    if (valor < 1 || valor > 100000) return '';
    return new Date((Math.floor(valor) - 25569 + (base1904 ? 1462 : 0)) * 86400000).toISOString().slice(0, 10);
  }
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(valor);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);
  const data = br ? br[3] + '-' + doisDigitos(br[2]) + '-' + doisDigitos(br[1]) : iso ? iso[0] : '';
  return ehData(data) ? data : '';
}

function lerHoraDaPlanilha(valor) {
  if (typeof valor === 'number') return valor === 0 ? '' : emHora(Math.round(valor % 1 * 1440) % 1440);
  const achado = /(\d{1,2}):(\d{2})/.exec(valor || '');
  const hora = achado ? doisDigitos(achado[1]) + ':' + achado[2] : '';
  return ehHoraOuVazio(hora) ? hora : '';
}

// Valor vazio ou estranho vira null: fica em branco, nunca zero.
function lerValorDaPlanilha(valor) {
  if (typeof valor === 'number') return ehNumero(valor) ? Math.round(valor * 1000) / 1000 : null;
  const limpo = valor.replace(/[^\d.,]/g, '');
  const numero = lerNumero(/,\d+$/.test(limpo) ? limpo.replace(/\./g, '') : /\.\d+$/.test(limpo) ? limpo.replace(/,/g, '') : limpo);
  return numero !== null && ehNumero(numero) ? numero : null;
}

function lerMedidas({ abas, base1904 }, origem) {
  const balanca = origem === 'balanca';
  const ehTitulo = linha => {
    const nomes = linha.map(c => typeof c === 'string' ? soPalavras(c) : '');
    return balanca ? nomes.includes('data') && nomes.includes('tempo') : nomes.some(n => /^data\b/.test(n)) && linha.some(c => typeof c === 'string' && medidaDoTitulo(c));
  };
  const aba = abas.find(a => a.some(ehTitulo));
  if (!aba) return { erro: 'Não achei a linha com os títulos das colunas. Confira se é o arquivo certo.' };
  const inicio = aba.findIndex(ehTitulo);
  const colunas = [];
  const naoReconhecidas = [];
  const usadas = new Set();
  aba[inicio].forEach((titulo, i) => {
    const nome = soPalavras(String(titulo));
    if (!nome) return;
    const especial = /^data\b/.test(nome) ? 'data' : /^(tempo|hora|horario)$/.test(nome) ? 'hora' : /jejum/.test(nome) ? 'jejum' : /^(observac|obs\b|notas?$)/.test(nome) ? 'observacoes' : /\b(link|laudo|url)\b/.test(nome) ? 'link' : '';
    const chave = especial || medidaDoTitulo(String(titulo));
    if (!chave || usadas.has(chave)) naoReconhecidas.push(String(titulo));
    else { usadas.add(chave); colunas.push({ i, chave }); }
  });
  const conhecidas = new Set(dados.medidas.filter(r => r.origem === origem).map(r => r.data + (balanca ? r.hora : '')));
  const novas = [];
  let repetidas = 0;
  let comProblema = 0;
  aba.slice(inicio + 1).forEach(linha => {
    if (!linha.some(c => c !== '')) return;
    const r = { origem, data: '', hora: '', jejum: null, valores: {}, observacoes: '', link: '' };
    colunas.forEach(({ i, chave }) => {
      const valor = linha[i] === undefined ? '' : linha[i];
      if (valor === '') return;
      if (chave === 'data') r.data = lerDataDaPlanilha(valor, base1904);
      else if (chave === 'hora') r.hora = lerHoraDaPlanilha(valor);
      else if (chave === 'jejum') r.jejum = /^(sim|s|x|1|true)$/.test(semAcento(String(valor)).trim()) ? true : /^(nao|n|0|false)$/.test(semAcento(String(valor)).trim()) ? false : null;
      else if (chave === 'observacoes') r.observacoes = String(valor).slice(0, 500);
      else if (chave === 'link') r.link = ehLinkOuVazio(String(valor)) ? String(valor) : '';
      else {
        const numero = lerValorDaPlanilha(valor);
        if (numero !== null) r.valores[chave] = numero;
      }
    });
    if (!r.data || r.data > hoje() || !Object.keys(r.valores).length) { comProblema++; return; }
    const marca = r.data + (balanca ? r.hora : '');
    if (conhecidas.has(marca)) { repetidas++; return; }
    conhecidas.add(marca);
    // O id vem da data: importar o mesmo arquivo nos dois aparelhos não repete nada.
    novas.push({ id: 'medida:' + origem + ':' + r.data + (balanca ? ':' + r.hora : ''), ...r });
  });
  return { novas, repetidas, comProblema, naoReconhecidas, reconhecidas: colunas.filter(c => MEDIDAS[c.chave]).map(c => nomeDaMedida(c.chave)) };
}

function conferirImportacao(lido) {
  const quantas = (n, um, muitos) => n + ' ' + (n === 1 ? um : muitos);
  const janela = abrirJanela('O que encontrei',
    criar('p', { classe: 'forte', texto: quantas(lido.novas.length, 'medição nova', 'medições novas') }),
    lido.repetidas ? criar('p', { texto: quantas(lido.repetidas, 'já existia', 'já existiam') + ' (ou você já tinha excluído).' }) : null,
    lido.comProblema ? criar('p', { texto: quantas(lido.comProblema, 'linha sem data válida ou sem valores', 'linhas sem data válida ou sem valores') + ' ficou de fora.' }) : null,
    criar('p', { classe: 'detalhe', texto: 'Colunas que entendi: ' + (lido.reconhecidas.join(', ') || 'nenhuma') + '.' }),
    lido.naoReconhecidas.length ? criar('p', { classe: 'detalhe', texto: 'Colunas que não reconheci: ' + lido.naoReconhecidas.join(', ') + '.' }) : null,
    lido.novas.length ? botao('Salvar', 'principal', () => {
      const agora = new Date().toISOString();
      dados.medidas.push(...lido.novas.map(r => ({ ...r, criadoEm: agora, atualizadoEm: agora, excluido: false })));
      const salvou = gravarDados();
      if (!salvou) dados.medidas.splice(-lido.novas.length);
      janela.close();
      desenhar();
      if (salvou) mostrarAviso(quantas(lido.novas.length, 'medição salva', 'medições salvas'));
    }) : null,
    botao(lido.novas.length ? 'Cancelar' : 'Fechar', 'link', () => janela.close()));
}