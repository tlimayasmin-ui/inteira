// google.js: entrar com o Google, sincronizar com o Drive e ler a agenda.
// Não há servidor: tudo acontece entre este aparelho e a conta da pessoa.

// Identifica o app para o Google. É público, não é senha.
// A "chave secreta do cliente" nunca deve ser colocada aqui.
const ID_CLIENTE_GOOGLE = '444782010177-krl01r9u6jr170tqhltv1d9a1i4a65mr.apps.googleusercontent.com';

// Permissão mínima: o app só enxerga os arquivos que ele mesmo criar no Drive.
const PERMISSAO_DRIVE = 'https://www.googleapis.com/auth/drive.file';
// Só leitura, e só pedida por quem liga o Google Agenda.
const PERMISSOES_AGENDA = ['https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly'];

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const ENVIO_DRIVE = 'https://www.googleapis.com/upload/drive/v3/files';
const CHAVE_CONTA = 'inteira-conta';
const CHAVE_SINCRONIZADO = 'inteira-sincronizado';
const CHAVE_PENDENTE = 'inteira-pendente';
const CHAVE_AGENDA = 'inteira-agenda-google';

let carregandoGoogle = null;
let autorizacao = null; // dura cerca de 1 hora e nunca é gravada no aparelho
let sincronizando = false;
let sincronizarDeNovo = false;
let relogioSincronizar;
let problemaSincronizar = '';

function lerGuardado(chave) {
  try { return localStorage.getItem(chave); } catch (erro) { return null; }
}
function guardar(chave, valor) {
  try { localStorage.setItem(chave, valor); } catch (erro) { /* sem espaço: não é essencial */ }
}

function lerConta() {
  try { return JSON.parse(lerGuardado(CHAVE_CONTA)); } catch (erro) { return null; }
}
function idDaConta() { return (lerConta() || {}).id || ''; }
// A autorização só vale para a conta dona dos dados deste aparelho.
function conectado() { return Boolean(autorizacao && Date.now() < autorizacao.ate && autorizacao.conta && autorizacao.conta === idDaConta()); }

/* ---------- Duas abas abertas ---------- */
// Se a conta mudar em outra aba, esta aba não pode gravar nem enviar mais nada: ela recarrega do zero.

let contaDaTela = idDaConta();
let recarregando = false;

function contaMudou() { return Boolean(contaDaTela) && contaDaTela !== idDaConta(); }

// Devolve verdadeiro se a conta mudou e a aba vai recarregar.
function conferirTrocaDeConta() {
  if (!contaMudou()) {
    contaDaTela = idDaConta(); // de "sem conta" para "com conta", os dados são os mesmos
    return false;
  }
  autorizacao = null;
  if (!recarregando) {
    recarregando = true;
    location.reload();
  }
  return true;
}

// Usada no meio da sincronização, que demora: para tudo se a conta mudou nesse tempo.
function exigirMesmaConta() {
  if (autorizacao && autorizacao.conta && autorizacao.conta !== idDaConta()) autorizacao = null;
  if (!autorizacao) throw erroAmigavel('A conta mudou. Nada foi enviado.');
}
function podeUsarGoogle() { return Boolean(ID_CLIENTE_GOOGLE) && location.protocol.startsWith('http'); }

/* ---------- Página de login ---------- */
// No site publicado, o app só abre depois de entrar com o Google.
// No computador de quem constrói (arquivo ou localhost), o login do Google não funciona e a página não aparece.
function exigeEntrada() { return podeUsarGoogle() && !['localhost', '127.0.0.1'].includes(location.hostname); }

// Num aparelho novo, espera a primeira sincronização: começar antes poderia gravar por cima do que está no Drive.
function precisaEntrar() {
  return exigeEntrada() && (!lerConta() || (!lerGuardado(CHAVE_SINCRONIZADO) && !lerConfig('boasVindas', false)));
}

function temDadosAqui() {
  return Object.keys(FORMATOS).some(c => c !== 'configuracoes' && dados[c].length);
}

function telaEntrada() {
  const conta = lerConta();
  const montar = (...partes) => [criar('section', { classe: 'cartao boas-vindas tela-entrada' },
    criar('img', { src: 'icones/icone-192.png', alt: '', width: 84, height: 84 }), partes)];
  if (sincronizando) {
    return montar(criar('h1', { texto: 'Buscando seus dados', tabindex: '-1' }),
      criar('p', { role: 'status', texto: 'Só um instante. Não feche o app.' }));
  }
  carregarGoogle().catch(() => {});
  return montar(
    criar('h1', { texto: 'Inteira', tabindex: '-1' }),
    criar('p', { texto: conta ? 'Falta buscar os dados de ' + conta.email + '.' : 'Entre com a sua conta do Google para abrir o app. Seus dados ficam neste aparelho e no seu Google Drive.' }),
    problemaSincronizar ? criar('p', { role: 'status', texto: problemaSincronizar }) : null,
    botao(conta ? 'Tentar de novo' : 'Entrar com o Google', 'principal', () => (conectado() ? sincronizar() : conectar())),
    conta ? botao('Usar outra conta', 'link', async () => { if (await limparAparelho()) desenhar(); }) : null,
    !conta && temDadosAqui() ? [criar('p', { classe: 'detalhe', texto: 'O que você já anotou neste aparelho continua aqui e vai para a conta que você usar.' }),
      botao('Exportar backup antes', 'link', exportarBackup)] : null,
    criar('p', { classe: 'detalhe', texto: 'O app não recebe a sua senha e não enxerga seus outros arquivos. Para entrar, é preciso internet.' }));
}

/* ---------- Entrar ---------- */

// O programa do Google só é baixado quando a pessoa vai usar.
function carregarGoogle() {
  if (!carregandoGoogle) {
    carregandoGoogle = new Promise((pronto, falhar) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = pronto;
      script.onerror = () => {
        carregandoGoogle = null; // permite tentar de novo
        script.remove();
        falhar(new Error('sem conexão'));
      };
      document.head.append(script);
    });
  }
  return carregandoGoogle;
}

// A janela do Google precisa abrir na hora do toque, por isso o programa já deve estar carregado.
function conectar() {
  if (!window.google || !google.accounts) {
    carregarGoogle().then(() => mostrarAviso('Pronto. Toque em Conectar de novo.'))
      .catch(() => mostrarAviso('Sem conexão com o Google agora. O app continua funcionando.'));
    return;
  }
  const conta = lerConta();
  const querAgenda = lerConfig('agendaGoogle', false);
  const erros = {
    popup_failed_to_open: 'A janela do Google não abriu.',
    popup_closed: 'A janela do Google foi fechada antes de terminar.',
    access_denied: 'A permissão não foi dada.'
  };
  const mostrarErro = codigo => avisarSituacao((erros[codigo] || 'Não deu certo.') + ' Tente de novo. (código: ' + codigo + ')');
  try {
    google.accounts.oauth2.initTokenClient({
      client_id: ID_CLIENTE_GOOGLE,
      scope: [PERMISSAO_DRIVE, ...(querAgenda ? PERMISSOES_AGENDA : [])].join(' '),
      login_hint: conta ? conta.email : undefined,
      callback: resposta => {
        if (resposta.error) { mostrarErro(resposta.error); return; }
        if (!google.accounts.oauth2.hasGrantedAllScopes(resposta, PERMISSAO_DRIVE)) {
          avisarSituacao('Faltou marcar a permissão do Drive. Toque em Conectar e marque a caixinha.');
          return;
        }
        autorizacao = {
          chave: resposta.access_token,
          ate: Date.now() + (Number(resposta.expires_in) - 60) * 1000,
          agenda: google.accounts.oauth2.hasGrantedAllScopes(resposta, ...PERMISSOES_AGENDA)
        };
        conferirConta();
      },
      error_callback: erro => mostrarErro(erro.type)
    }).requestAccessToken({ prompt: conta ? '' : 'select_account' });
  } catch (erro) {
    mostrarErro('erro_ao_abrir');
  }
}

// Os dados do aparelho pertencem a uma conta. Nunca mistura com os de outra.
async function conferirConta() {
  avisarSituacao('Conferindo a conta...');
  let pessoa;
  try {
    pessoa = (await (await pedir('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,permissionId)')).json()).user;
  } catch (erro) {
    autorizacao = null;
    avisarSituacao(textoDoErro(erro));
    return;
  }
  if (!autorizacao) return;
  autorizacao.conta = pessoa.permissionId;
  const conta = lerConta();
  if (conta && conta.id === pessoa.permissionId) { sincronizar(); return; }
  if (conta) {
    autorizacao = null;
    avisarSituacao('Você escolheu outra conta. Nada foi enviado.');
    const janela = abrirJanela('Esta é outra conta',
      criar('p', { texto: 'Os dados deste aparelho são de ' + conta.email + ', e você escolheu ' + pessoa.emailAddress + '. Nada foi enviado nem misturado.' }),
      criar('p', { texto: 'Para usar a outra conta aqui, primeiro saia da atual.' }),
      botao('Sair de ' + conta.email, 'suave', () => { janela.close(); confirmarSaida(); }),
      botao('Voltar', 'link', () => janela.close()));
    return;
  }
  const temDados = temDadosAqui();
  const assumirConta = () => {
    if (lerConta() && idDaConta() !== pessoa.permissionId) { conferirTrocaDeConta(); return; } // entraram com outra conta em outra aba
    guardar(CHAVE_CONTA, JSON.stringify({ id: pessoa.permissionId, email: pessoa.emailAddress }));
    contaDaTela = pessoa.permissionId;
    sincronizar();
  };
  // Na página de login, sem nada no aparelho para juntar, não precisa perguntar.
  if (precisaEntrar() && !temDados) { assumirConta(); return; }
  let confirmou = false;
  const janela = abrirJanela('Usar esta conta?',
    criar('p', { classe: 'forte', texto: pessoa.emailAddress }),
    criar('p', { texto: temDados
      ? 'O que está neste aparelho será juntado ao que já existir no Drive dessa conta. Antes, o app guarda sozinho uma cópia de como está agora.'
      : 'Seus dados vão ficar num arquivo na pasta Inteira do seu Google Drive.' }),
    botao('Conectar e sincronizar', 'principal', async () => {
      confirmou = true;
      janela.close();
      try {
        await guardarNoBanco('copias', 'antes', { em: hoje(), texto: textoDoBackup(await fotosParaBackup()) });
      } catch (erro) {
        autorizacao = null;
        avisarSituacao('Não consegui fazer a cópia de segurança, então não sincronizei. Exporte um backup e tente de novo.');
        return;
      }
      assumirConta();
    }),
    temDados ? botao('Exportar backup antes', 'suave', exportarBackup) : null,
    botao('Agora não', 'link', () => janela.close()));
  janela.addEventListener('close', () => {
    if (confirmou) return;
    autorizacao = null;
    avisarSituacao('');
  });
}

/* ---------- Conversa com o Google ---------- */

async function pedir(endereco, opcoes) {
  const o = opcoes || {};
  if (autorizacao && autorizacao.conta) exigirMesmaConta();
  const resposta = await fetch(endereco, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + (autorizacao ? autorizacao.chave : '') } });
  if (resposta.ok) return resposta;
  if (resposta.status === 401) autorizacao = null;
  const erro = new Error('google');
  erro.codigo = resposta.status;
  throw erro;
}

function textoDoErro(erro) {
  if (erro.amigavel) return erro.message;
  if (erro.codigo === 401) return 'A autorização do Google terminou. Toque em Conectar.';
  if (erro.codigo === 403) return 'O Google não autorizou (código 403). Confira as permissões e tente de novo.';
  if (erro.codigo) return 'O Google não respondeu bem (código ' + erro.codigo + '). Tente de novo mais tarde.';
  return 'Sem conexão. Está tudo guardado neste aparelho.';
}

function erroAmigavel(texto) {
  const erro = new Error(texto);
  erro.amigavel = true;
  return erro;
}

async function listarDoDrive(tipo, campos) {
  const arquivos = [];
  let pagina = '';
  do {
    const busca = new URLSearchParams({ q: "appProperties has { key='inteira' and value='" + tipo + "' } and trashed = false",
      orderBy: 'createdTime', pageSize: '1000', spaces: 'drive', fields: 'nextPageToken,files(' + campos + ')' });
    if (pagina) busca.set('pageToken', pagina);
    const lido = await (await pedir(DRIVE + '?' + busca)).json();
    arquivos.push(...(lido.files || []));
    pagina = lido.nextPageToken;
  } while (pagina);
  return arquivos;
}

async function criarNoDrive(informacoes, tipo, conteudo) {
  const corte = 'inteira' + Math.random().toString(36).slice(2);
  const corpo = new Blob(['--' + corte + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n', JSON.stringify(informacoes),
    '\r\n--' + corte + '\r\nContent-Type: ' + tipo + '\r\n\r\n', conteudo, '\r\n--' + corte + '--']);
  return (await pedir(ENVIO_DRIVE + '?uploadType=multipart&fields=id', {
    method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + corte }, body: corpo
  })).json();
}

async function pastaNoDrive() {
  const [pasta] = await listarDoDrive('pasta', 'id');
  if (pasta) return pasta.id;
  const nova = await pedir(DRIVE + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Inteira', mimeType: 'application/vnd.google-apps.folder', appProperties: { inteira: 'pasta' } }) });
  return (await nova.json()).id;
}

/* ---------- Sincronizar ---------- */

// Chamada toda vez que algo é salvo. Se estiver conectado, envia depois de alguns segundos.
function agendarSincronizacao() {
  if (!lerConta()) return;
  guardar(CHAVE_PENDENTE, '1');
  clearTimeout(relogioSincronizar);
  if (conectado()) relogioSincronizar = setTimeout(sincronizar, 4000);
}

async function sincronizar() {
  if (!conectado() || !lerConta()) return;
  if (sincronizando) { sincronizarDeNovo = true; return; }
  sincronizando = true;
  sincronizarDeNovo = false;
  clearTimeout(relogioSincronizar);
  const naEntrada = Boolean(document.querySelector('.tela-entrada'));
  avisarSituacao('');
  let mudou = false;
  try {
    mudou = await trocarDados();
    exigirMesmaConta();
    guardar(CHAVE_SINCRONIZADO, new Date().toISOString());
    if (await trocarFotos()) mudou = true;
    if (lerConfig('agendaGoogle', false) && autorizacao && autorizacao.agenda) {
      await buscarAgendaGoogle();
      mudou = true;
    }
  } catch (erro) {
    problemaSincronizar = textoDoErro(erro);
    mudou = true; // algo pode ter chegado antes do erro
  }
  sincronizando = false;
  if ((mudou || naEntrada) && !estaOcupada()) desenhar();
  else atualizarSituacao();
  if (sincronizarDeNovo) agendarSincronizacao();
}

// Baixa, junta com o que está aqui e, se faltar algo no Drive, envia.
async function trocarDados(tentativa) {
  const vez = tentativa || 1;
  const arquivos = await listarDoDrive('dados', 'id,version');
  const desde = lerGuardado(CHAVE_SINCRONIZADO);
  const antes = JSON.stringify(dados);
  const naoEntendidos = [];
  let precisaEnviar = arquivos.length !== 1;
  for (const arquivo of arquivos) {
    const lido = lerBackup(await (await pedir(DRIVE + '/' + arquivo.id + '?alt=media')).text());
    exigirMesmaConta();
    if (lido.erro) {
      throw erroAmigavel(lido.erro.includes('mais nova') ? 'O outro aparelho está com uma versão mais nova do app. Feche e abra o app aqui para atualizar.'
        : 'O arquivo do Drive está com problema. Não mudei nada nele nem aqui.');
    }
    if (juntarBackup(lido.colecoes, true, desde) < 0) throw erroAmigavel('Faltou espaço neste aparelho para sincronizar.');
    if (temNovidade(lido.colecoes)) precisaEnviar = true;
    naoEntendidos.push(lido.recusados);
  }
  if (precisaEnviar) {
    exigirMesmaConta();
    // Se outro aparelho enviou neste meio tempo, começa de novo.
    if (arquivos.length && vez < 3) {
      const agora = await (await pedir(DRIVE + '/' + arquivos[0].id + '?fields=version')).json();
      if (agora.version !== arquivos[0].version) return (await trocarDados(vez + 1)) || antes !== JSON.stringify(dados);
    }
    const tudo = JSON.parse(textoDoBackup());
    // Registros que este app não entendeu voltam como estavam, para não sumirem do Drive.
    naoEntendidos.forEach(r => Object.keys(r).forEach(c => {
      const daqui = new Set(tudo[c].map(x => x.id));
      tudo[c].push(...r[c].filter(x => !x || !daqui.has(x.id)));
    }));
    const texto = JSON.stringify(tudo);
    const pendente = lerGuardado(CHAVE_PENDENTE);
    guardar(CHAVE_PENDENTE, '');
    try {
      if (arquivos.length) {
        await pedir(ENVIO_DRIVE + '/' + arquivos[0].id + '?uploadType=media', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: texto });
      } else {
        await criarNoDrive({ name: 'inteira-dados.json', parents: [await pastaNoDrive()], appProperties: { inteira: 'dados' } }, 'application/json', texto);
      }
    } catch (erro) {
      guardar(CHAVE_PENDENTE, pendente || '1');
      throw erro;
    }
    // Se dois aparelhos criaram o arquivo ao mesmo tempo, os repetidos (já juntados) vão para a lixeira.
    for (const repetido of arquivos.slice(1)) {
      await pedir(DRIVE + '/' + repetido.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' });
    }
  } else guardar(CHAVE_PENDENTE, '');
  return antes !== JSON.stringify(dados);
}

function temNovidade(doDrive) {
  return Object.keys(FORMATOS).some(c => {
    const la = new Map(doDrive[c].map(r => [r.id, r.atualizadoEm]));
    return dados[c].some(r => !la.has(r.id) || r.atualizadoEm > la.get(r.id));
  });
}

async function trocarFotos() {
  const fotos = listar('fotos');
  if (!fotos.length) return false;
  const aqui = new Set(await chavesDoBanco('fotos'));
  const la = new Map((await listarDoDrive('foto', 'id,appProperties')).map(a => [a.appProperties.foto, a.id]));
  const enviar = fotos.filter(f => aqui.has(f.id) && !la.has(f.id));
  const pasta = enviar.length ? await pastaNoDrive() : '';
  for (const f of enviar) {
    await criarNoDrive({ name: 'foto-' + f.id + '.jpg', parents: [pasta], appProperties: { inteira: 'foto', foto: f.id } }, 'image/jpeg', await lerFoto(f.id));
  }
  const baixar = fotos.filter(f => !aqui.has(f.id) && la.has(f.id));
  for (const f of baixar) {
    const imagem = await (await pedir(DRIVE + '/' + la.get(f.id) + '?alt=media')).blob();
    exigirMesmaConta();
    await guardarFoto(f.id, imagem);
  }
  return baixar.length > 0;
}

/* ---------- Google Agenda ---------- */
// Fica uma cópia só neste aparelho, para ver sem internet. Ela não vai para o backup nem para o Drive.

function lerAgendaGoogle() {
  if (!lerConfig('agendaGoogle', false)) return { eventos: [] };
  try { return JSON.parse(lerGuardado(CHAVE_AGENDA)) || { eventos: [] }; } catch (erro) { return { eventos: [] }; }
}

async function buscarAgendaGoogle() {
  const raiz = 'https://www.googleapis.com/calendar/v3/';
  const de = somarMeses(mesDe(hoje()), -1);
  const ate = somarMeses(mesDe(hoje()), 5); // até o fim do mês anterior a este
  const agendas = (await (await pedir(raiz + 'users/me/calendarList?maxResults=250&fields=items(id,selected)')).json()).items || [];
  const eventos = new Map();
  for (const agenda of agendas.filter(a => a.selected)) {
    let pagina = '';
    do {
      const busca = new URLSearchParams({ singleEvents: 'true', maxResults: '2500',
        timeMin: new Date(de + '-01T00:00:00').toISOString(), timeMax: new Date(ate + '-01T00:00:00').toISOString(),
        fields: 'nextPageToken,items(id,status,summary,start,end,transparency,attendees(self,responseStatus))' });
      if (pagina) busca.set('pageToken', pagina);
      const lido = await (await pedir(raiz + 'calendars/' + encodeURIComponent(agenda.id) + '/events?' + busca)).json();
      (lido.items || []).forEach(e => { const pronto = lerEvento(e); if (pronto) eventos.set(pronto.id, pronto); });
      pagina = lido.nextPageToken;
    } while (pagina);
  }
  exigirMesmaConta();
  guardar(CHAVE_AGENDA, JSON.stringify({ de, ate, eventos: [...eventos.values()] }));
}

// Deixa só o que a tela usa: nada de convidados, links ou descrições.
function lerEvento(e) {
  if (e.status === 'cancelled' || !e.start || !e.end) return null;
  if ((e.attendees || []).some(a => a.self && a.responseStatus === 'declined')) return null;
  const titulo = e.summary || 'Ocupado';
  const livre = e.transparency === 'transparent';
  if (e.start.date) return { id: e.id, titulo, livre, diaTodo: true, data: e.start.date, ultimo: somarDias(e.end.date, -1), inicio: '', fim: '' };
  const a = new Date(e.start.dateTime);
  const b = new Date(e.end.dateTime);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  const hora = d => doisDigitos(d.getHours()) + ':' + doisDigitos(d.getMinutes());
  return { id: e.id, titulo, livre, diaTodo: false, data: dataParaTexto(a), ultimo: dataParaTexto(b), inicio: hora(a), fim: hora(b) };
}

/* ---------- O que aparece na tela ---------- */

function textoDaSincronizacao() {
  if (sincronizando) return 'Sincronizando...';
  const quando = lerGuardado(CHAVE_SINCRONIZADO);
  if (!quando) return 'Ainda não sincronizou.';
  const d = new Date(quando);
  const dia = dataParaTexto(d);
  const quandoFoi = dia === hoje() ? 'hoje' : dia === somarDias(hoje(), -1) ? 'ontem' : dataCurta(dia);
  return 'Última sincronização: ' + quandoFoi + ' às ' + horaCurta(doisDigitos(d.getHours()) + ':' + doisDigitos(d.getMinutes())) +
    (lerGuardado(CHAVE_PENDENTE) ? '. Há mudanças para enviar.' : '.');
}

function avisarSituacao(texto) {
  problemaSincronizar = texto;
  atualizarSituacao();
}

function atualizarSituacao() {
  if (document.querySelector('.tela-entrada')) { mostrarPartes(telaEntrada()); return; }
  document.querySelectorAll('.situacao-sincronizar').forEach(el => el.replaceWith(situacaoSincronizar()));
}

// Aparece no Hoje (depois que a pessoa conectou a conta), na Agenda e nas Configurações.
function situacaoSincronizar() {
  const conta = lerConta();
  return criar('div', { classe: 'situacao-sincronizar', role: 'status' },
    criar('span', { classe: 'cresce detalhe' },
      conta ? criar('span', { texto: textoDaSincronizacao() }) : null,
      problemaSincronizar ? criar('span', { classe: 'quebra', texto: problemaSincronizar }) : null),
    conta ? (conectado() ? criar('button', { type: 'button', classe: 'atalho', texto: 'Sincronizar', disabled: sincronizando, aoClicar: sincronizar })
      : criar('button', { type: 'button', classe: 'atalho', texto: 'Conectar', aoClicar: conectar })) : null);
}

function configGoogle() {
  const conta = lerConta();
  if (!podeUsarGoogle()) {
    return cartao('Sua conta Google', null, criar('p', { classe: 'detalhe', texto: 'A sincronização só funciona no endereço publicado do app.' }));
  }
  carregarGoogle().catch(() => {});
  return cartao('Sua conta Google', null,
    conta ? criar('p', { texto: 'Conta: ' + conta.email })
      : criar('p', { texto: 'Entre com o Google para ver os mesmos dados nos dois aparelhos. Eles ficam num arquivo no seu Drive, e o app não enxerga seus outros arquivos.' }),
    situacaoSincronizar(),
    conta ? null : botao('Entrar com o Google', 'principal', conectar),
    conta ? linhaMarcar('Mostrar meu Google Agenda', lerConfig('agendaGoogle', false), ligarAgendaGoogle, null, 'sem-risco') : null,
    conta ? criar('p', { classe: 'detalhe', texto: 'A autorização do Google dura cerca de 1 hora. Depois disso, o app segue funcionando e guarda tudo aqui até você tocar em Conectar.' }) : null,
    conta ? botao('Sair da conta', 'suave', confirmarSaida) : null);
}

function ligarAgendaGoogle(ligar) {
  salvarConfig('agendaGoogle', ligar);
  if (!ligar) {
    try { localStorage.removeItem(CHAVE_AGENDA); } catch (erro) { /* já não existe */ }
    desenhar();
  } else if (autorizacao && autorizacao.agenda) sincronizar();
  else conectar(); // abre a janela para pedir a permissão de leitura
}

function confirmarSaida() {
  const falta = Boolean(lerGuardado(CHAVE_PENDENTE) || problemaSincronizar || !lerGuardado(CHAVE_SINCRONIZADO));
  const sair = async () => {
    if (!await limparAparelho()) return;
    janela.close();
    irPara('hoje');
    desenhar();
  };
  const janela = abrirJanela('Sair da conta?',
    criar('p', { texto: 'O app apaga os dados deste aparelho e volta para a página de login. O que já foi sincronizado continua no seu Google Drive e volta quando você entrar de novo.' }),
    falta ? criar('p', { classe: 'erro', texto: 'Há mudanças que ainda não foram enviadas. Se sair agora sem enviar, elas se perdem.' }) : null,
    falta ? (conectado() ? botao('Enviar e sair', 'principal', async () => {
      await sincronizar();
      if (!sincronizando && !lerGuardado(CHAVE_PENDENTE) && !problemaSincronizar) sair();
      else mostrarAviso('Ainda não terminei de enviar. Tente de novo em instantes.');
    }) : botao('Conectar para enviar', 'principal', () => { janela.close(); conectar(); }))
      : botao('Sair', 'principal', sair),
    botao('Exportar backup', 'suave', exportarBackup),
    falta ? botao('Sair sem enviar', 'perigo', sair) : null,
    botao('Cancelar', 'link', () => janela.close()));
}

// Apaga tudo deste aparelho. Não mexe no Drive.
async function limparAparelho() {
  clearTimeout(relogioSincronizar);
  if (sincronizando) { mostrarAviso('Espere a sincronização terminar.'); return false; }
  try {
    await limparBanco();
    Object.keys(localStorage).filter(k => k.startsWith('inteira-')).forEach(k => localStorage.removeItem(k));
  } catch (erro) {
    mostrarAviso('Não consegui apagar.');
    return false;
  }
  autorizacao = null;
  contaDaTela = '';
  problemaSincronizar = '';
  carregarDados();
  return true;
}

// Ao voltar para o app, atualiza se a autorização ainda vale.
function prepararGoogle() {
  if (!podeUsarGoogle()) return;
  if (lerConta()) carregarGoogle().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (lerGuardado(CHAVE_PENDENTE)) sincronizar(); } else sincronizar(); });
  window.addEventListener('online', sincronizar);
}