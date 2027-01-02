// estudos.js: cadernos, páginas, fotos, busca e tempo de estudo.
// O endereço diz o que está aberto: #estudos, #estudos/caderno/ID ou #estudos/pagina/ID.

const CADERNOS_INICIAIS = [['trabalho', 'Trabalho'], ['pessoal', 'Pessoal']]
  .map(([id, nome], ordem) => ({ id: 'caderno:' + id, nome, ordem }));
const LETRAS_CADERNO = { annie: 'Annie Use Your Telescope', caveat: 'Caveat', simples: 'Letra comum' };

let buscaNotas = '';
let temaAberto = '';
let lendoPagina = false;
let paginaEmUso = '';
let salvarPaginaAgora = () => {};

function cadernos() { return comIniciais('cadernos', CADERNOS_INICIAIS); }
function temasDo(caderno) { return listar('temas').filter(t => t.caderno === caderno).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome)); }
function paginasDo(caderno) { return listar('paginas').filter(p => p.caderno === caderno).sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm)); }
function fotosDa(pagina) { return listar('fotos').filter(f => f.pagina === pagina).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm)); }
function nomeDoCaderno(id) { return ([...dados.cadernos, ...CADERNOS_INICIAIS].find(c => c.id === id) || { nome: 'Caderno' }).nome; }
function nomeDaPagina(p) { return p.titulo || 'Página sem título'; }
function abrirPagina(id) { lendoPagina = false; irPara('estudos/pagina/' + encodeURIComponent(id)); }
function abrirCaderno(id) { irPara('estudos/caderno/' + encodeURIComponent(id)); }

function telaEstudos() {
  const [, tipo, codigo] = location.hash.slice(1).split('/');
  let id = '';
  try { id = decodeURIComponent(codigo || ''); } catch (erro) { /* endereço estragado: abre o começo */ }
  const pagina = tipo === 'pagina' && buscar('paginas', id);
  salvarPaginaAgora();
  salvarPaginaAgora = () => {};
  descartarPaginaVazia(pagina ? id : '');
  if (pagina) return telaPagina(buscar('paginas', id));
  const caderno = tipo === 'caderno' && cadernos().find(c => c.id === id);
  return caderno ? telaCaderno(caderno) : telaCadernos();
}

// Página criada e deixada em branco não fica guardada.
function descartarPaginaVazia(nova) {
  const p = paginaEmUso && paginaEmUso !== nova && buscar('paginas', paginaEmUso);
  paginaEmUso = nova;
  if (p && !p.titulo && !p.texto.trim() && !fotosDa(p.id).length) marcarExcluido('paginas', p.id, true);
}

// Ao ir para outra área, salva o que faltou.
function sairDeEstudos() {
  salvarPaginaAgora();
  salvarPaginaAgora = () => {};
  descartarPaginaVazia('');
}

/* ---------- Começo ---------- */

function telaCadernos() {
  const resultado = criar('div', { 'aria-live': 'polite' });
  const entrada = criar('input', { type: 'search', maxlength: 80, value: buscaNotas, autocomplete: 'off', placeholder: 'Procurar nas anotações', 'aria-label': 'Procurar nas anotações' });
  const procurar = () => {
    buscaNotas = entrada.value;
    resultado.replaceChildren(...(buscaNotas.trim() ? [cartaoBusca(buscaNotas)] : []));
  };
  entrada.addEventListener('input', procurar);
  procurar();
  return [
    cabecalho('Seus cadernos num lugar só', 'Estudos'),
    criar('form', { classe: 'adicionar busca', aoEnviar: () => entrada.blur() }, entrada), resultado,
    criar('div', { classe: 'colunas' },
      criar('div', { classe: 'coluna' }, cartaoCadernos(), cartaoTempo()),
      criar('div', { classe: 'coluna' }, cartaoUltimas()))
  ];
}

function cartaoCadernos() {
  const todos = cadernos();
  return cartao('Cadernos', botaoMais('Novo caderno', () => formularioCaderno(null)),
    todos.length ? criar('div', { classe: 'cadernos' }, todos.map((c, i) => {
      const quantas = paginasDo(c.id).length;
      return criar('button', { type: 'button', classe: 'caderno cor-' + ['estudos', 'espiritualidade', 'financas', 'treino', 'saude', 'hobbies'][i % 6], aoClicar: () => { temaAberto = ''; abrirCaderno(c.id); } },
        criar('b', { texto: c.nome }), criar('span', { texto: quantas ? quantas + (quantas === 1 ? ' página' : ' páginas') : 'Vazio' }));
    })) : vazio('Nada por aqui ainda. Crie o seu primeiro caderno.'));
}

function linhaPagina(p, detalhe) {
  return criar('div', { classe: 'linha-lista' }, criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => abrirPagina(p.id) },
    criar('span', { texto: nomeDaPagina(p) }), criar('span', { classe: 'detalhe', texto: detalhe })));
}

function ondeFica(p) {
  const tema = buscar('temas', p.tema);
  return nomeDoCaderno(p.caderno) + (tema ? ', ' + tema.nome : '') + ' · ' + dataCurta(p.data);
}

function cartaoUltimas() {
  const ultimas = listar('paginas').sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm)).slice(0, 6);
  return cartao('Últimas anotações', null,
    ultimas.length ? ultimas.map(p => linhaPagina(p, ondeFica(p))) : vazio('Nada por aqui ainda. Abra um caderno e comece uma página.'));
}

// Procura todas as palavras no título e no texto, sem ligar para acentos.
function cartaoBusca(texto) {
  const palavras = soPalavras(texto).split(' ').filter(Boolean);
  const achadas = palavras.length ? listar('paginas').filter(p => {
    const onde = soPalavras(p.titulo + ' ' + p.texto);
    return palavras.every(x => onde.includes(x));
  }) : [];
  return cartao(achadas.length === 1 ? '1 página encontrada' : achadas.length + ' páginas encontradas', null,
    achadas.slice(0, 30).map(p => {
      const limpo = p.texto.replace(/\*\*|==|^# |^- /gm, '');
      const ponto = semAcento(limpo).indexOf(palavras[0]);
      const trecho = ponto < 0 ? '' : (ponto > 30 ? '...' : '') + limpo.slice(Math.max(0, ponto - 30), ponto + 70).replace(/\s+/g, ' ');
      return linhaPagina(p, [ondeFica(p), trecho].filter(Boolean).join(' · '));
    }));
}

function formularioCaderno(c) {
  const nome = criar('input', { type: 'text', maxlength: 40, value: c ? c.nome : '', autocomplete: 'off' });
  abrirFormulario({
    titulo: c ? 'Editar caderno' : 'Novo caderno',
    campos: [campo('Nome', nome)],
    salvar: () => {
      const escrito = nome.value.trim();
      if (!escrito) return 'Escreva o nome do caderno.';
      if (cadernos().some(x => (!c || x.id !== c.id) && soPalavras(x.nome) === soPalavras(escrito))) return 'Já existe um caderno com este nome.';
      salvarRegistro('cadernos', { id: c ? c.id : undefined, nome: escrito, ordem: c ? c.ordem : Math.max(-1, ...cadernos().map(x => x.ordem)) + 1 });
      return '';
    },
    excluir: c ? () => {
      const quantas = paginasDo(c.id).length;
      if (quantas) mostrarAviso('Este caderno tem ' + quantas + (quantas === 1 ? ' página' : ' páginas') + '. Mude de caderno ou exclua antes.');
      else {
        if (location.hash.startsWith('#estudos/')) irPara('estudos');
        excluirInicial('cadernos', c, 'Caderno excluído');
      }
    } : null
  });
}

/* ---------- Um caderno ---------- */

function cabecalhoComVolta(acima, titulo, voltar, ...lado) {
  return criar('header', { classe: 'cabecalho' }, botaoIcone('voltar', 'Voltar', voltar),
    criar('div', { classe: 'cresce' }, acima ? criar('div', { classe: 'acima', texto: acima }) : null, criar('h1', { texto: titulo, tabindex: '-1' })), lado, botaoConfiguracoes());
}

function telaCaderno(c) {
  const temas = temasDo(c.id);
  if (temaAberto && !temas.some(t => t.id === temaAberto)) temaAberto = '';
  const paginas = paginasDo(c.id).filter(p => !temaAberto || p.tema === temaAberto);
  const tema = temas.find(t => t.id === temaAberto);
  return [
    cabecalhoComVolta('Caderno', c.nome, () => irPara('estudos'), botaoIcone('editar', 'Editar caderno', () => formularioCaderno(c))),
    criar('section', { classe: 'cartao' },
      criar('div', { classe: 'titulo-cartao' }, criar('h2', { texto: 'Temas' }), botaoMais('Novo tema', () => formularioTema(null, c.id))),
      temas.length ? filtros({ '': 'Todos', ...Object.fromEntries(temas.map(t => [t.id, t.nome])) }, temaAberto, v => { temaAberto = v; desenhar(); })
        : vazio('Temas ajudam a separar os assuntos. São opcionais.'),
      tema ? botao('Editar tema', 'link', () => formularioTema(tema, c.id)) : null),
    criar('section', { classe: 'cartao' },
      criar('div', { classe: 'titulo-cartao' }, criar('h2', { texto: 'Páginas' })),
      paginas.map(p => linhaPagina(p, ondeFica(p))),
      paginas.length ? null : vazio('Nada por aqui ainda. Que tal começar uma página?'),
      botao('Nova página', 'principal', () => {
        const nova = salvarRegistro('paginas', { caderno: c.id, tema: temaAberto, titulo: '', data: hoje(), texto: '' });
        abrirPagina(nova.id);
      }))
  ];
}

function formularioTema(t, caderno) {
  const nome = criar('input', { type: 'text', maxlength: 60, value: t ? t.nome : '', autocomplete: 'off' });
  abrirFormulario({
    titulo: t ? 'Editar tema' : 'Novo tema',
    campos: [campo('Nome', nome)],
    salvar: () => {
      const escrito = nome.value.trim();
      if (!escrito) return 'Escreva o nome do tema.';
      if (temasDo(caderno).some(x => (!t || x.id !== t.id) && soPalavras(x.nome) === soPalavras(escrito))) return 'Já existe um tema com este nome.';
      salvarRegistro('temas', { id: t ? t.id : undefined, nome: escrito, caderno, ordem: t ? t.ordem : temasDo(caderno).length });
      return '';
    },
    excluir: t ? () => excluirComDesfazer('temas', t.id, 'Tema excluído. As páginas continuam no caderno.') : null
  });
}

/* ---------- Uma página ---------- */
// O texto fica guardado como texto comum, com marcas simples:
// **negrito**, ==grifo==, "- item de lista" e "# título".

function telaPagina(p) {
  const letra = 'letra-' + lerConfig('fonteCaderno', 'annie');
  const voltar = () => cadernos().some(c => c.id === p.caderno) ? abrirCaderno(p.caderno) : irPara('estudos');
  const titulo = criar('input', { type: 'text', classe: 'titulo-pagina ' + letra, maxlength: 120, value: p.titulo, autocomplete: 'off', placeholder: 'Título da página', 'aria-label': 'Título da página' });
  const texto = criar('textarea', { classe: 'folha ' + letra, maxlength: 200000, placeholder: 'Escreva aqui, com o teclado ou com a caneta', 'aria-label': 'Texto da página' });
  texto.value = p.texto;
  const salvo = criar('span', { classe: 'detalhe', role: 'status' });
  const leitura = criar('div', { classe: 'folha leitura ' + letra });
  let textoConhecido = p.texto;
  let relogio;
  let mexeu = false; // só salva se a pessoa escreveu algo aqui

  const salvarPagina = () => {
    clearTimeout(relogio);
    const atual = buscar('paginas', p.id);
    if (!mexeu || !atual || (atual.titulo === titulo.value.trim() && atual.texto === texto.value)) return;
    // Se a sincronização trouxe outro texto enquanto a página estava aberta, ele vira uma cópia.
    if (atual.texto !== textoConhecido && atual.texto !== texto.value && !texto.value.includes(atual.texto)) {
      const { id, ...resto } = atual;
      salvarRegistro('paginas', { ...resto, titulo: atual.titulo + ' (outra versão)' });
    }
    salvarRegistro('paginas', { id: p.id, titulo: titulo.value.trim(), texto: texto.value });
    textoConhecido = texto.value;
    salvo.textContent = 'Salvo';
  };
  salvarPaginaAgora = salvarPagina;
  const crescer = () => { texto.style.height = 'auto'; texto.style.height = Math.max(320, texto.scrollHeight + 4) + 'px'; };
  const mudou = () => {
    mexeu = true;
    salvo.textContent = '';
    clearTimeout(relogio);
    relogio = setTimeout(salvarPagina, 700);
  };
  texto.addEventListener('input', () => { crescer(); mudou(); });
  titulo.addEventListener('input', mudou);
  [texto, titulo].forEach(el => el.addEventListener('blur', salvarPagina));
  texto.addEventListener('paste', e => {
    const imagens = [...(e.clipboardData ? e.clipboardData.files : [])].filter(a => a.type.startsWith('image/'));
    if (!imagens.length) return;
    e.preventDefault();
    salvarPagina();
    adicionarFotos(p.id, imagens);
  });
  requestAnimationFrame(crescer);

  const ferramentas = criar('div', { classe: 'ferramentas', role: 'toolbar', 'aria-label': 'Destaques' },
    [['Negrito', () => envolver(texto, '**')], ['Grifo', () => envolver(texto, '==')], ['Lista', () => marcarLinhas(texto, '- ')], ['Título', () => marcarLinhas(texto, '# ')]]
      .map(([nome, acao]) => {
        const b = criar('button', { type: 'button', classe: 'filtro', texto: nome, aoClicar: acao });
        b.addEventListener('pointerdown', e => e.preventDefault()); // não tira o cursor do texto
        return b;
      }));
  const areaDeEscrever = criar('div', { classe: 'grupo', hidden: lendoPagina }, ferramentas, texto);
  leitura.hidden = !lendoPagina;
  const montarLeitura = () => leitura.replaceChildren(...textoFormatado(texto.value));
  if (lendoPagina) montarLeitura();
  const escolha = filtros({ escrever: 'Escrever', ler: 'Ler' }, lendoPagina ? 'ler' : 'escrever', valor => {
    lendoPagina = valor === 'ler';
    salvarPagina();
    if (lendoPagina) montarLeitura();
    areaDeEscrever.hidden = lendoPagina;
    leitura.hidden = !lendoPagina;
    titulo.readOnly = lendoPagina;
    escolha.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === lendoPagina)));
    if (!lendoPagina) crescer();
  });
  titulo.readOnly = lendoPagina;

  return [
    cabecalhoComVolta(ondeFica(p), 'Página', voltar, botaoIcone('editar', 'Organizar página', () => { salvarPagina(); formularioPagina(buscar('paginas', p.id)); })),
    criar('section', { classe: 'cartao pagina' },
      criar('div', { classe: 'titulo-cartao' }, escolha, salvo), titulo, areaDeEscrever, leitura),
    cartaoFotos(p)
  ];
}

// Coloca a marca em volta do que está selecionado. Tocar de novo tira.
function envolver(campoTexto, marca) {
  const { selectionStart: a, selectionEnd: b, value } = campoTexto;
  const n = marca.length;
  if (value.slice(a - n, a) === marca && value.slice(b, b + n) === marca) campoTexto.setRangeText(value.slice(a, b), a - n, b + n, 'select');
  else {
    // Espaços nas pontas ficam fora da marca, e cada linha ganha a sua.
    const novo = value.slice(a, b).split('\n').map(l => l.trim() ? l.replace(/^(\s*(?:- |# )?)(.*?)(\s*)$/, '$1' + marca.replace(/\$/g, '$$$$') + '$2' + marca + '$3') : l).join('\n');
    campoTexto.setRangeText(a === b ? marca + marca : novo, a, b, 'end');
    if (a === b) campoTexto.setSelectionRange(a + n, a + n);
  }
  campoTexto.focus();
  campoTexto.dispatchEvent(new Event('input'));
}

function marcarLinhas(campoTexto, marca) {
  const { selectionStart: a, selectionEnd: b, value } = campoTexto;
  const inicio = value.lastIndexOf('\n', a - 1) + 1;
  const proxima = value.indexOf('\n', b);
  const fim = proxima < 0 ? value.length : proxima;
  const linhas = value.slice(inicio, fim).split('\n');
  const tirar = linhas.every(l => l.startsWith(marca));
  campoTexto.setRangeText(linhas.map(l => tirar ? l.slice(marca.length) : marca + l.replace(/^(- |# )/, '')).join('\n'), inicio, fim, 'end');
  campoTexto.focus();
  campoTexto.dispatchEvent(new Event('input'));
}

// Transforma as marcas em elementos. O que a pessoa escreveu entra sempre como texto.
function textoFormatado(texto) {
  const partes = linha => linha.split(/(\*\*.+?\*\*|==.+?==)/).filter(Boolean).map(t => {
    if (t.length > 4 && t.startsWith('**') && t.endsWith('**')) return criar('strong', {}, partes(t.slice(2, -2)));
    if (t.length > 4 && t.startsWith('==') && t.endsWith('==')) return criar('mark', {}, partes(t.slice(2, -2)));
    return t;
  });
  const saida = [];
  let itens = null;
  texto.split('\n').forEach(linha => {
    if (linha.startsWith('- ')) {
      if (!itens) { itens = criar('ul'); saida.push(itens); }
      itens.append(criar('li', {}, partes(linha.slice(2))));
      return;
    }
    itens = null;
    if (linha.startsWith('# ')) saida.push(criar('h3', {}, partes(linha.slice(2))));
    else saida.push(criar('p', {}, linha ? partes(linha) : '\u00a0'));
  });
  return texto.trim() ? saida : [vazio('Esta página ainda está em branco.')];
}

function formularioPagina(p) {
  const data = criar('input', { type: 'date', value: p.data });
  const opcoes = Object.fromEntries(cadernos().map(c => [c.id, c.nome]));
  if (!opcoes[p.caderno]) opcoes[p.caderno] = nomeDoCaderno(p.caderno);
  const caderno = lista(opcoes, p.caderno);
  const tema = criar('select');
  const montarTemas = escolhido => {
    tema.replaceChildren(criar('option', { value: '', texto: 'Sem tema' }), ...temasDo(caderno.value).map(t => criar('option', { value: t.id, texto: t.nome })));
    tema.value = escolhido;
    if (tema.selectedIndex < 0) tema.value = '';
  };
  caderno.addEventListener('change', () => montarTemas(''));
  montarTemas(p.tema);
  abrirFormulario({
    titulo: 'Organizar página',
    campos: [campo('Data', data), campo('Caderno', caderno), campo('Tema', tema)],
    salvar: () => {
      if (!ehData(data.value)) return 'Escolha a data.';
      salvarRegistro('paginas', { id: p.id, data: data.value, caderno: caderno.value, tema: tema.value });
      return '';
    },
    excluir: () => {
      paginaEmUso = '';
      salvarPaginaAgora = () => {};
      const fotos = fotosDa(p.id).map(f => f.id);
      const marcar = valor => {
        marcarExcluido('paginas', p.id, valor);
        fotos.forEach(id => marcarExcluido('fotos', id, valor));
      };
      marcar(true);
      if (cadernos().some(c => c.id === p.caderno)) abrirCaderno(p.caderno);
      else irPara('estudos');
      mostrarAviso('Página excluída', 'Desfazer', () => { marcar(false); desenhar(); });
    }
  });
}

/* ---------- Fotos ---------- */

function cartaoFotos(p) {
  const fotos = fotosDa(p.id);
  const seletor = criar('input', { type: 'file', accept: 'image/*', multiple: '', hidden: true });
  seletor.addEventListener('change', () => { adicionarFotos(p.id, [...seletor.files]); seletor.value = ''; });
  return cartao('Fotos', null, seletor,
    fotos.length ? criar('div', { classe: 'fotos' }, fotos.map((f, i) => {
      const quadro = criar('button', { type: 'button', classe: 'foto', 'aria-label': 'Abrir foto ' + (i + 1), aoClicar: () => verFoto(f) });
      mostrarFoto(f, quadro);
      return quadro;
    })) : null,
    botao('Adicionar foto', 'suave', () => seletor.click()),
    criar('p', { classe: 'detalhe', texto: 'Use a câmera, escolha uma imagem ou cole no texto.' }));
}

async function mostrarFoto(f, onde) {
  let imagem = null;
  try { imagem = await lerFoto(f.id); } catch (erro) { /* mostra o aviso abaixo */ }
  if (!imagem) {
    onde.replaceChildren(criar('span', { classe: 'detalhe', texto: 'A foto chega quando sincronizar' }));
    return;
  }
  const endereco = URL.createObjectURL(imagem);
  const img = criar('img', { alt: 'Foto da página' });
  img.onload = () => URL.revokeObjectURL(endereco);
  img.src = endereco;
  onde.replaceChildren(img);
}

function verFoto(f) {
  const quadro = criar('div', { classe: 'foto-grande' });
  mostrarFoto(f, quadro);
  const janela = abrirJanela('Foto', quadro,
    botao('Fechar', 'suave', () => janela.close()),
    botao('Excluir foto', 'perigo', () => { janela.close(); excluirComDesfazer('fotos', f.id, 'Foto excluída'); }));
}

async function adicionarFotos(pagina, arquivos) {
  let falhas = 0;
  for (const arquivo of arquivos) {
    try {
      const id = criarId();
      await guardarFoto(id, await reduzirFoto(arquivo));
      salvarRegistro('fotos', { id, pagina });
    } catch (erro) { falhas++; }
  }
  const onde = document.activeElement;
  if (onde && onde.classList.contains('folha')) onde.blur(); // salva o texto antes de redesenhar
  desenhar();
  mostrarAviso(falhas ? 'Não consegui guardar ' + (falhas === 1 ? 'uma foto.' : falhas + ' fotos.') : arquivos.length === 1 ? 'Foto guardada' : 'Fotos guardadas');
}

/* ---------- Tempo de estudo ---------- */

function emHoras(minutos) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h ? h + 'h' + (m ? doisDigitos(m) : '') : m + 'min';
}

function minutosEstudados(dias) {
  return listar('tempos').filter(t => dias.includes(t.data)).reduce((total, t) => total + t.minutos, 0);
}

function cartaoTempo() {
  const inicio = inicioDaSemana(hoje());
  const resumo = comeco => {
    const dias = Array.from({ length: 7 }, (_, i) => somarDias(comeco, i));
    const ativos = dias.filter(d => minutosEstudados([d])).length;
    return ativos ? emHoras(minutosEstudados(dias)) + ' em ' + ativos + (ativos === 1 ? ' dia' : ' dias') : '';
  };
  const passada = resumo(somarDias(inicio, -7));
  const registrar = minutos => {
    const novo = salvarRegistro('tempos', { data: hoje(), minutos });
    desenhar();
    mostrarAviso('Anotado: ' + emHoras(minutos), 'Desfazer', () => { marcarExcluido('tempos', novo.id, true); desenhar(); });
  };
  const deHoje = minutosEstudados([hoje()]);
  return cartao('Estudei hoje', deHoje ? criar('span', { classe: 'detalhe', texto: emHoras(deHoje) }) : null,
    criar('p', { classe: 'detalhe', texto: 'Opcional. Um toque registra o tempo.' }),
    criar('div', { classe: 'filtros' }, [15, 30, 60].map(m => criar('button', { type: 'button', classe: 'filtro', texto: emHoras(m), aoClicar: () => registrar(m) })),
      criar('button', { type: 'button', classe: 'filtro', texto: 'Outro', aoClicar: () => formularioTempo(null) })),
    criar('p', { classe: 'separado', texto: 'Nesta semana: ' + (resumo(inicio) || 'nada anotado ainda') + '.' + (passada ? ' Na passada: ' + passada + '.' : '') }),
    listar('tempos').length ? botao('Ver registros', 'link', verTempos) : null);
}

function verTempos() {
  const janela = abrirJanela('Tempo de estudo', listar('tempos').sort((a, b) => b.data.localeCompare(a.data)).slice(0, 30).map(t =>
    criar('div', { classe: 'linha-lista' }, criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => { janela.close(); formularioTempo(t); } },
      linhaValor(dataCurta(t.data), emHoras(t.minutos))))), botao('Fechar', 'link', () => janela.close()));
}

function formularioTempo(t) {
  const minutos = criar('input', { type: 'number', inputmode: 'numeric', min: 1, max: 1440, value: t ? t.minutos : '' });
  const data = criar('input', { type: 'date', value: t ? t.data : hoje() });
  abrirFormulario({
    titulo: t ? 'Editar tempo de estudo' : 'Quanto você estudou?',
    campos: [criar('div', { classe: 'lado-a-lado' }, campo('Minutos', minutos), campo('Data', data))],
    salvar: () => {
      if (!ehInteiro(Number(minutos.value), 1, 1440)) return 'Preencha os minutos, de 1 a 1440.';
      if (!ehData(data.value) || data.value > hoje()) return 'Escolha uma data até hoje.';
      salvarRegistro('tempos', { id: t ? t.id : undefined, minutos: Number(minutos.value), data: data.value });
      return '';
    },
    excluir: t ? () => excluirComDesfazer('tempos', t.id, 'Registro excluído') : null
  });
}

/* ---------- Configurações ---------- */

function configEstudos() {
  const letra = lista(LETRAS_CADERNO, lerConfig('fonteCaderno', 'annie'));
  const exemplo = criar('p', { classe: 'exemplo-letra letra-' + letra.value, texto: 'ação, ervas, lírio, você, pão' });
  letra.addEventListener('change', () => {
    salvarConfig('fonteCaderno', letra.value);
    exemplo.className = 'exemplo-letra letra-' + letra.value;
  });
  return comClasse(cartao('Cadernos', botaoMais('Novo caderno', () => formularioCaderno(null)),
    criar('div', { classe: 'em-duas' }, cadernos().map(c => itemDeConfig(c.nome, '', () => formularioCaderno(c)))),
    criar('div', { classe: 'varias-colunas com-espaco' }, campo('Letra do caderno', letra), exemplo)), 'largo');
}