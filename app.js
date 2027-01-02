// app.js: peças de tela usadas em todo o app, menu e início.

const NOMES_AREAS = {
  hoje: 'Hoje', agenda: 'Agenda', financas: 'Finanças', treino: 'Treino', saude: 'Saúde', estudos: 'Estudos'
};

// Desenhos de traço fino.
const ICONES = {
  hoje: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4'],
  agenda: ['M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z', 'M4 10h16M8 3v4M16 3v4'],
  financas: ['M6 6h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z', 'M3 10h18M16 15h2'],
  treino: ['M8 12h8M8 7v10M16 7v10M5 9v6M19 9v6'],
  saude: ['M12 20s-8-4.8-8-10.4A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.6C20 15.2 12 20 12 20z'],
  estudos: ['M12 7c-2-1.5-5-2-8-1.5v12c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-12c-3-.5-6 0-8 1.5zM12 7v12'],
  configuracoes: ['M4 7h9M17 7h3M4 17h3M11 17h9', 'M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  voltar: ['M15 5l-7 7 7 7'],
  avancar: ['M9 5l7 7-7 7'],
  mais: ['M12 5v14M5 12h14'],
  editar: ['M5 19l1-4L16 5l3 3L9 18l-4 1z'],
  subir: ['M6 14l6-6 6 6'],
  descer: ['M6 10l6 6 6-6']
};

/* ---------- Peças de tela ---------- */

// Cria um elemento. O texto entra sempre como texto, nunca como código HTML.
function criar(tag, opcoes, ...filhos) {
  const el = document.createElement(tag);
  Object.entries(opcoes || {}).forEach(([nome, valor]) => {
    if (valor === undefined || valor === null) return;
    if (nome === 'texto') el.textContent = valor;
    else if (nome === 'classe') el.className = valor;
    else if (nome === 'aoClicar') el.addEventListener('click', valor);
    else if (nome === 'aoEnviar') el.addEventListener('submit', e => { e.preventDefault(); valor(); });
    else if (['value', 'checked', 'hidden', 'disabled'].includes(nome)) el[nome] = valor;
    else el.setAttribute(nome, valor);
  });
  el.append(...filhos.flat(Infinity).filter(Boolean));
  return el;
}

function desenho(caixa, caminhos) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', caixa);
  svg.setAttribute('aria-hidden', 'true');
  caminhos.forEach(d => {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  });
  return svg;
}

function icone(nome) {
  return desenho('0 0 24 24', ICONES[nome]);
}

// Estilos: principal, suave, link e perigo. Sem ação, o botão envia o formulário.
function botao(texto, estilo, acao) {
  return criar('button', { type: acao ? 'button' : 'submit', classe: 'botao ' + estilo, texto, aoClicar: acao });
}

function botaoIcone(nome, descricao, acao) {
  return criar('button', { type: 'button', classe: 'botao-icone', 'aria-label': descricao, title: descricao, aoClicar: acao }, icone(nome));
}

function botaoMais(descricao, acao) {
  return botaoIcone('mais', descricao, acao);
}

function cartao(titulo, lado, ...conteudo) {
  return criar('section', { classe: 'cartao' },
    criar('div', { classe: 'titulo-cartao' }, criar('h2', { texto: titulo }), lado), conteudo);
}

function comClasse(el, classe) {
  el.classList.add(classe);
  return el;
}

function vazio(texto) {
  return criar('p', { classe: 'vazio', texto });
}

function campo(nome, entrada) {
  return criar('label', { classe: 'campo' }, criar('span', { texto: nome }), entrada);
}

function lista(opcoes, escolhida) {
  const el = criar('select', {}, Object.entries(opcoes).map(([value, texto]) => criar('option', { value, texto })));
  el.value = String(escolhida);
  if (el.selectedIndex < 0) el.selectedIndex = 0;
  return el;
}

function linhaMarcar(texto, marcado, aoMudar, lado, classe) {
  const caixa = criar('input', { type: 'checkbox', checked: marcado });
  caixa.addEventListener('change', () => aoMudar(caixa.checked));
  return criar('label', { classe: 'linha ' + (classe || '') }, caixa,
    criar('span', { classe: 'cresce', texto }), lado);
}

function corDaArea(area) {
  return Object.keys(AREAS_COMPROMISSO).includes(area) ? area : 'pessoal';
}

function etiqueta(texto, cor) {
  return criar('b', { classe: 'etiqueta cor-' + cor, texto });
}

let telaAntesDasConfiguracoes = 'hoje';

// Fica no topo de todas as telas.
function botaoConfiguracoes() {
  return botaoIcone('configuracoes', 'Configurações', () => irPara('configuracoes'));
}

function cabecalho(acima, titulo) {
  return criar('header', { classe: 'cabecalho' },
    criar('div', { classe: 'cresce' },
      acima ? criar('div', { classe: 'acima', texto: acima }) : null,
      criar('h1', { texto: titulo, tabindex: '-1' })),
    botaoConfiguracoes());
}

/* ---------- Janelas e avisos ---------- */

function abrirJanela(titulo, ...conteudo) {
  const h2 = criar('h2', { texto: titulo, id: 'titulo-janela' });
  const janela = criar('dialog', { classe: 'janela', 'aria-labelledby': 'titulo-janela' }, h2, conteudo);
  janela.addEventListener('close', () => janela.remove());
  document.body.append(janela);
  janela.showModal();
  return janela;
}

// salvar() devolve uma mensagem de erro, ou texto vazio se deu certo.
function abrirFormulario({ titulo, campos, salvar, excluir }) {
  const erro = criar('p', { classe: 'erro', role: 'alert' });
  const janela = abrirJanela(titulo,
    criar('form', { novalidate: '', aoEnviar: () => {
      const mensagem = salvar();
      erro.textContent = mensagem;
      if (mensagem) return;
      janela.close();
      desenhar();
    } }, campos, erro,
      botao('Salvar', 'principal'),
      botao('Cancelar', 'link', () => janela.close()),
      excluir ? botao('Excluir', 'perigo', () => { janela.close(); excluir(); }) : null));
}

let relogioDoAviso;

function mostrarAviso(texto, nomeAcao, acao) {
  const aviso = document.getElementById('aviso');
  clearTimeout(relogioDoAviso);
  const esconder = () => aviso.replaceChildren();
  aviso.replaceChildren(criar('div', { classe: 'aviso' }, criar('span', { texto }),
    acao ? criar('button', { type: 'button', texto: nomeAcao, aoClicar: () => { esconder(); acao(); } }) : null));
  relogioDoAviso = setTimeout(esconder, 7000);
}

function excluirComDesfazer(colecao, id, texto) {
  marcarExcluido(colecao, id, true);
  desenhar();
  mostrarAviso(texto, 'Desfazer', () => {
    marcarExcluido(colecao, id, false);
    desenhar();
  });
}

/* ---------- Menu e telas ---------- */

function telaAtual() {
  const pedida = location.hash.slice(1).split('/')[0];
  if (pedida === 'configuracoes' || areasAtivas().includes(pedida)) return pedida;
  return 'hoje';
}

function irPara(tela, idCartao) {
  // Guarda de onde a pessoa saiu, para o "voltar" das Configurações levar de volta.
  if (tela === 'configuracoes' && telaAtual() !== tela) telaAntesDasConfiguracoes = location.hash.slice(1) || 'hoje';
  history.pushState(null, '', '#' + tela);
  abrirTela();
  const alvo = idCartao && document.getElementById(idCartao);
  if (alvo) alvo.scrollIntoView({ block: 'start' });
}

// Troca de tela: desenha, volta ao topo e leva a leitura para o título.
function abrirTela() {
  desenhar();
  window.scrollTo(0, 0);
  const titulo = document.querySelector('#conteudo h1');
  if (titulo) titulo.focus({ preventScroll: true });
}

function mostrarPartes(partes) {
  document.getElementById('conteudo').replaceChildren(...[temVersaoNova ? faixaDeVersaoNova() : null, ...partes].filter(Boolean));
}

/* ---------- Versão nova ---------- */
// A cada publicação, aumentar este número aqui e em servico.js.
const VERSAO_APP = 15;
let temVersaoNova = false;

function faixaDeVersaoNova() {
  return criar('div', { classe: 'versao-nova', role: 'status' },
    criar('span', { classe: 'cresce', texto: 'Tem versão nova do Inteira.' }),
    botao('Atualizar', 'suave', () => { salvarPaginaAgora(); location.reload(); }));
}

// O servico.js novo guarda os arquivos numa pasta com número maior que o desta tela.
async function conferirVersao() {
  const numeros = (await caches.keys()).filter(n => n.startsWith('inteira-arquivos-')).map(n => Number(n.slice(17)));
  if (temVersaoNova || !numeros.some(n => n > VERSAO_APP)) return;
  temVersaoNova = true;
  document.getElementById('conteudo').prepend(faixaDeVersaoNova()); // não redesenha, para não atrapalhar quem escreve
}

const TELAS = { hoje: () => telaHoje(), configuracoes: () => telaConfiguracoes(), agenda: () => telaAgenda(), financas: () => telaFinancas(),
  treino: () => telaTreino(), saude: () => telaSaude(), estudos: () => telaEstudos() };

let desenhadoEm = '';

function momento() {
  return hoje() + saudacao();
}

function desenhar() {
  desenhadoEm = momento();
  if (precisaEntrar()) {
    document.body.dataset.area = 'hoje';
    document.getElementById('menu').hidden = true;
    document.getElementById('menu').replaceChildren();
    mostrarPartes(telaEntrada());
    return;
  }
  if (!lerConfig('boasVindas', false)) {
    document.body.dataset.area = 'hoje';
    document.getElementById('menu').hidden = true;
    mostrarPartes(telaBoasVindas(1));
    return;
  }
  const tela = telaAtual();
  document.body.dataset.area = tela === 'configuracoes' ? 'hoje' : tela;
  if (tela !== 'estudos') sairDeEstudos();
  mostrarPartes(TELAS[tela]());
  desenharMenu();
}

function desenharMenu() {
  const menu = document.getElementById('menu');
  const tela = telaAtual();
  menu.hidden = false;
  menu.replaceChildren(...['hoje', ...AREAS_MENU.filter(a => areasAtivas().includes(a))].map(a =>
    criar('a', { href: '#' + a, 'aria-current': a === tela ? 'page' : null }, icone(a), criar('span', { texto: NOMES_AREAS[a] }))));
}

/* ---------- Início ---------- */

// Com uma janela aberta ou alguém escrevendo, a tela não pode ser redesenhada sozinha.
function estaOcupada() {
  return Boolean(document.querySelector('dialog[open]') || document.activeElement.matches('textarea, input:not([type=checkbox])'));
}

// Se virou o dia ou mudou o período, atualiza (sem atrapalhar quem está escrevendo).
function atualizarSeMudou() {
  if (document.hidden || estaOcupada() || !lerConfig('boasVindas', false)) return;
  if (momento() !== desenhadoEm) desenhar();
}

const problemaAoAbrir = carregarDados();
desenhar();
if (problemaAoAbrir) mostrarAviso(problemaAoAbrir);

window.addEventListener('hashchange', abrirTela);
document.addEventListener('visibilitychange', atualizarSeMudou);
setInterval(atualizarSeMudou, 60000);
window.addEventListener('pagehide', () => salvarPaginaAgora());
window.addEventListener('pageshow', conferirTrocaDeConta);
document.addEventListener('visibilitychange', conferirTrocaDeConta);
prepararGoogle();

// Se o app estiver aberto em outra aba, pega o que mudou lá.
window.addEventListener('storage', e => {
  if (conferirTrocaDeConta()) return;
  if (e.key !== CHAVE_DADOS && e.key !== null) return;
  carregarDados();
  if (!estaOcupada()) desenhar();
});

// Pede ao navegador para não apagar os dados sozinho.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// Guarda uma cópia do app para abrir sem internet (só funciona publicado).
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const verVersao = () => conferirVersao().catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', verVersao);
  navigator.serviceWorker.register('servico.js').then(registro => {
    verVersao();
    // Ao voltar para o app, procura versão nova.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) registro.update().then(verVersao).catch(() => {}); });
  }).catch(() => {});
}
