// configuracoes.js: boas-vindas, configurações e backup.

/* ---------- Boas-vindas ---------- */

function telaBoasVindas(passo) {
  const terminar = destino => {
    salvarConfig('boasVindas', true);
    irPara(destino ? 'configuracoes' : 'hoje', destino);
  };
  const pular = botao('Pular', 'link', () => terminar());
  const pontos = criar('div', { classe: 'pontos', role: 'img', 'aria-label': 'Passo ' + passo + ' de 3' },
    [1, 2, 3].map(n => criar('i', { classe: n === passo ? 'ativo' : '' })));
  const montar = (...partes) => [criar('section', { classe: 'cartao boas-vindas' }, pontos, partes)];
  const seguir = n => mostrarPartes(telaBoasVindas(n));

  if (passo === 1) {
    const nome = criar('input', { type: 'text', maxlength: 40, autocomplete: 'given-name', value: lerConfig('nome', '') });
    return montar(
      criar('img', { src: 'icones/icone-192.png', alt: '', width: 84, height: 84 }),
      criar('h1', { texto: 'Que bom ter você aqui', tabindex: '-1' }),
      criar('p', { texto: 'O Inteira junta a sua rotina e as áreas da sua vida num lugar só. ' +
        (lerConta() ? 'Tudo fica neste aparelho e no seu Google Drive.' : 'Tudo fica guardado neste aparelho.') }),
      criar('form', { aoEnviar: () => {
        if (nome.value.trim()) salvarConfig('nome', nome.value.trim());
        seguir(2);
      } }, campo('Como podemos chamar você?', nome), botao('Continuar', 'principal')),
      podeUsarGoogle() && !lerConta() ? botao('Já uso em outro aparelho', 'suave', () => terminar('config-google')) : null,
      botao('Já tenho um backup', 'suave', () => importarBackup(() => terminar())),
      pular);
  }
  if (passo === 2) {
    const caixas = caixasDeAreas();
    return montar(
      criar('h1', { texto: 'O que você quer cuidar por aqui?', tabindex: '-1' }),
      criar('p', { texto: 'Escolha o que aparece no menu. Dá para mudar quando quiser.' }),
      criar('div', {}, caixas.linhas),
      botao('Continuar', 'principal', () => { salvarConfig('areas', caixas.escolhidas()); seguir(3); }),
      pular);
  }
  return montar(
    criar('h1', { texto: 'Tudo pronto', tabindex: '-1' }),
    criar('p', { texto: 'Se quiser, comece pela sua primeira hora do dia: os pequenos passos que você faz ao acordar. Um ou dois já bastam.' }),
    botao('Montar minha primeira hora', 'principal', () => terminar('config-manha')),
    botao('Ir para o Hoje', 'suave', () => terminar()));
}

function caixasDeAreas(aoMudar) {
  const ativas = areasAtivas();
  const caixas = AREAS_MENU.map(a => ({ a, linha: linhaMarcar(NOMES_AREAS[a], ativas.includes(a),
    () => aoMudar && aoMudar(), null, 'sem-risco') }));
  return {
    linhas: caixas.map(c => c.linha),
    escolhidas: () => caixas.filter(c => c.linha.querySelector('input').checked).map(c => c.a)
  };
}

/* ---------- Tela de configurações ---------- */

function telaConfiguracoes() {
  return [
    criar('header', { classe: 'cabecalho' },
      botaoIcone('voltar', 'Voltar', () => irPara(telaAntesDasConfiguracoes)),
      criar('div', { classe: 'cresce' }, criar('h1', { texto: 'Configurações', tabindex: '-1' }))),
    // Por assunto. Os "largos" ocupam a linha toda e os outros ficam em pares da mesma altura.
    criar('div', { classe: 'grade' },
      tituloDeGrupo('Conta e dados'), comId(configGoogle(), 'config-google'), configBackup(),
      tituloDeGrupo('Você e a rotina'), comClasse(configVoce(), 'largo'), comClasse(configManha(), 'largo'),
      configCompromissos('trabalho'), configCompromissos('compromisso'),
      grupoDeConfig('financas', configFinancas), grupoDeConfig('treino', configTreino),
      grupoDeConfig('saude', configSaude), grupoDeConfig('estudos', configEstudos),
      tituloDeGrupo('Apagar'), comClasse(configApagar(), 'largo'),
      criar('p', { classe: 'detalhe centro largo', texto: 'Versão ' + VERSAO_APP }))
  ];
}

function tituloDeGrupo(texto) {
  return criar('h2', { classe: 'titulo-grupo largo', texto });
}

// As configurações de uma área só aparecem se ela estiver no menu.
function grupoDeConfig(area, montar) {
  return areasAtivas().includes(area) ? [tituloDeGrupo(NOMES_AREAS[area]), montar()] : null;
}

function comId(el, id) {
  el.id = id;
  return el;
}

function configSaude() {

  const remedios = listar('remedios');
  return comClasse(cartao('Remédios', botaoMais('Novo remédio', () => formularioRemedio(null)),
    remedios.length ? criar('div', { classe: 'em-duas' }, remedios.map(r => itemDeConfig(r.nome, 'Avisa quando restarem ' + emNumero(r.avisarCom), () => formularioRemedio(r))))
      : vazio('Nada por aqui ainda.')), 'largo');
}

function configVoce() {
  const nome = criar('input', { type: 'text', maxlength: 40, value: lerConfig('nome', ''), autocomplete: 'given-name' });
  nome.addEventListener('change', () => { salvarConfig('nome', nome.value.trim()); mostrarAviso('Nome salvo'); });
  const caixas = caixasDeAreas(() => {
    salvarConfig('areas', caixas.escolhidas());
    desenharMenu();

  });
  return cartao('Você', null, campo('Seu nome', nome),
    criar('h3', { texto: 'O que aparece no menu' }),
    criar('p', { classe: 'detalhe', texto: 'Esconder uma área não apaga o que está nela.' }), criar('div', { classe: 'varias-colunas' }, caixas.linhas));
}

function configManha() {
  const itens = itensDaManha();
  const novo = criar('input', { type: 'text', maxlength: 120, placeholder: 'Ex.: tomar água',
    'aria-label': 'Novo item da primeira hora', autocomplete: 'off' });
  const trocar = (i, j) => {
    // Troca de lugar e renumera os que mudaram.
    const ordem = itens.slice();
    [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
    ordem.forEach((item, n) => { if (item.ordem !== n) salvarRegistro('itensManha', { id: item.id, ordem: n }); });
    desenhar();
  };
  const c = cartao('Minha primeira hora do dia', null,
    itens.length ? itens.map((item, i) => criar('div', { classe: 'linha-lista' },
      criar('button', { type: 'button', classe: 'texto-lista', texto: item.nome,
        'aria-label': 'Editar: ' + item.nome, aoClicar: () => formularioItemManha(item) }),
      i > 0 ? botaoIcone('subir', 'Subir: ' + item.nome, () => trocar(i, i - 1)) : null,
      i < itens.length - 1 ? botaoIcone('descer', 'Descer: ' + item.nome, () => trocar(i, i + 1)) : null))
      : vazio('Nada por aqui ainda. Escreva o primeiro passo do seu dia.'),
    criar('form', { classe: 'adicionar', aoEnviar: () => {
      if (!novo.value.trim()) return;
      salvarRegistro('itensManha', { nome: novo.value.trim(), ordem: itens.length ? itens[itens.length - 1].ordem + 1 : 0 });
      desenhar();
      document.querySelector('#config-manha form input').focus();
    } }, novo, botao('Adicionar', 'suave')));
  c.id = 'config-manha';
  return c;
}

function formularioItemManha(item) {
  const nome = criar('input', { type: 'text', maxlength: 120, value: item.nome, autocomplete: 'off' });
  abrirFormulario({
    titulo: 'Editar item da primeira hora',
    campos: [campo('Nome', nome)],
    salvar: () => {
      if (!nome.value.trim()) return 'Escreva o nome do item.';
      salvarRegistro('itensManha', { id: item.id, nome: nome.value.trim() });
      return '';
    },
    excluir: () => excluirComDesfazer('itensManha', item.id, 'Item excluído')
  });
}

// Aparece dentro do bloco Treino.
function campoDiaDeMedida() {
  const opcoes = { '': 'Não quero aviso' };
  const atual = lerConfig('diaMedida', null);
  const dia = lista(opcoes, '');
  [1, 2, 3, 4, 5, 6, 0].forEach(d => dia.append(criar('option', { value: d, texto: DIAS_SEMANA[d] })));
  dia.value = atual === null ? '' : String(atual);
  dia.addEventListener('change', () => {
    salvarConfig('diaMedida', dia.value === '' ? null : Number(dia.value));
    mostrarAviso('Salvo');
  });
  return campo('Aviso de dia de medida, de manhã', dia);
}

function configCompromissos(tipo) {
  const trabalho = tipo === 'trabalho';
  // Compromisso único que já passou sai da lista, mas não é apagado.
  const itens = listar('compromissos')
    .filter(c => c.tipo === tipo && (c.repete !== 'nao' || c.data >= hoje()))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  return cartao(trabalho ? 'Blocos de trabalho' : 'Compromissos',
    botaoMais(trabalho ? 'Novo bloco de trabalho' : 'Novo compromisso', () => formularioCompromisso(null, tipo)),
    itens.length ? itens.map(c => criar('div', { classe: 'linha-lista' },
      criar('i', { classe: 'bolinha cor-' + (trabalho ? 'trabalho' : corDaArea(c.area)) }),
      criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => formularioCompromisso(c, tipo) },
        criar('span', { texto: trabalho ? 'Trabalho' : c.titulo }),
        criar('span', { classe: 'detalhe', texto: resumoDoCompromisso(c) }))))
      : vazio(trabalho ? 'Nada por aqui ainda. No Hoje, o trabalho aparece só como um bloco fechado.' : 'Nada por aqui ainda.'));
}

/* ---------- Backup ---------- */

function lerUltimoBackup() {
  try { return localStorage.getItem(CHAVE_ULTIMO_BACKUP); } catch (erro) { return null; }
}

function configBackup() {
  const ultimo = lerUltimoBackup();
  return cartao('Backup', null,
    criar('p', { texto: (lerConta() ? 'Mesmo sincronizando, vale guardar' : 'Seus dados ficam só neste aparelho. Guarde') + ' uma cópia de vez em quando, num lugar seguro: o arquivo pode ser lido por quem o abrir.' }),
    criar('p', { classe: 'detalhe', texto: ultimo ? 'Último backup: ' + dataCurta(ultimo) : 'Você ainda não fez backup.' }),
    botao('Exportar backup', 'principal', exportarBackup),
    botao('Importar backup', 'suave', () => importarBackup(desenhar)), copiaAutomatica());
}

// A cópia que o app guardou sozinho antes da primeira sincronização.
function copiaAutomatica() {
  const lugar = criar('div');
  lerDoBanco('copias', 'antes').then(copia => {
    if (copia) lugar.append(botao('Exportar a cópia de ' + dataCurta(copia.em), 'link', () => entregarArquivo(copia.texto, 'inteira-copia-' + copia.em + '.json')));
  }).catch(() => {});
  return lugar;
}

async function exportarBackup() {
  let fotos;
  try { fotos = await fotosParaBackup(); } catch (erro) {
    mostrarAviso('Não consegui ler as fotos. O backup não foi feito.');
    return;
  }
  if (!await entregarArquivo(textoDoBackup(fotos), 'inteira-backup-' + hoje() + '.json')) return;
  try { localStorage.setItem(CHAVE_ULTIMO_BACKUP, hoje()); } catch (erro) { /* só a data do backup */ }
  mostrarAviso('Backup exportado');
  if (telaAtual() === 'configuracoes' && !document.querySelector('dialog')) desenhar();
}

// Devolve falso se a pessoa desistiu.
async function entregarArquivo(texto, nome) {
  const arquivo = new File([texto], nome, { type: 'application/json' });
  // No iPad e no iPhone, abre a janela de compartilhar (Salvar em Arquivos).
  const aparelhoApple = /iPad|iPhone/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
  let compartilhado = false;
  if (aparelhoApple && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
      compartilhado = true;
    } catch (erro) {
      if (erro.name === 'AbortError') return false;
    }
  }
  if (!compartilhado) {
    const endereco = URL.createObjectURL(arquivo);
    const link = criar('a', { href: endereco, download: arquivo.name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(endereco), 60000);
  }
  return true;
}

function importarBackup(aoTerminar) {
  const seletor = criar('input', { type: 'file', accept: '.json,application/json', hidden: true });
  document.body.append(seletor);
  seletor.addEventListener('cancel', () => seletor.remove());
  seletor.addEventListener('change', async () => {
    const arquivo = seletor.files[0];
    seletor.remove();
    if (!arquivo) return;
    let backup;
    try { backup = lerBackup(await arquivo.text()); } catch (erro) { backup = { erro: 'Não consegui abrir este arquivo.' }; }
    if (backup.erro) {
      mostrarAviso(backup.erro);
      return;
    }
    const janela = abrirJanela('Importar este backup?',
      criar('p', { texto: (backup.exportadoEm ? 'Feito em ' + backup.exportadoEm + ', com ' : 'Tem ') +
        backup.total + (backup.total === 1 ? ' registro.' : ' registros.') }),
      criar('p', { texto: 'Ele será somado ao que já está aqui. Se o mesmo item existir nos dois, fica a versão mais recente.' }),
      backup.ignorados ? criar('p', { classe: 'erro', texto: backup.ignorados + ' com problema não serão importados.' }) : null,
      botao('Importar', 'principal', async () => {
        const mudancas = juntarBackup(backup.colecoes);
        janela.close();
        if (mudancas < 0) return; // o aviso de erro já apareceu
        let fotosOk = true;
        try { await fotosDoBackup(backup.fotosArquivos); } catch (erro) { fotosOk = false; }
        aoTerminar();
        mostrarAviso(!fotosOk ? 'Backup importado, mas algumas fotos não entraram' : mudancas ? 'Backup importado' : 'Tudo deste backup já estava aqui');
      }),
      botao('Cancelar', 'link', () => janela.close()));
  });
  seletor.click();
}

function configApagar() {
  return cartao('Começar do zero', null,
    criar('p', { classe: 'detalhe', texto: 'Apaga tudo o que está no app neste aparelho.' + (lerConta() ? ' O arquivo no seu Google Drive continua lá.' : '') }),
    botao('Apagar tudo', 'perigo', () => {
      const janela = abrirJanela('Apagar tudo deste aparelho?',
        criar('p', { texto: 'Não dá para desfazer. Se quiser guardar seus dados, exporte um backup antes.' }),
        botao('Exportar backup', 'suave', exportarBackup),
        botao('Apagar tudo', 'perigo', async () => {
          if (!await limparAparelho()) return;
          janela.close();
          irPara('hoje');
        }),
        botao('Cancelar', 'link', () => janela.close()));
    }));
}
