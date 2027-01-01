// compartilhadas.js: contas divididas com outras pessoas.
// O que eu paguei pela pessoa é crédito. O que ela pagou por mim é dívida.
// Acertar não é gasto: a minha parte já foi contada quando a conta foi lançada.

function metade(centavos) { return Math.ceil(centavos / 2); }

function nomeDaPessoa(id) {
  const p = dados.pessoas.find(x => x.id === id);
  return p ? p.nome : 'Alguém';
}

/* ---------- Quem deve a quem ---------- */
// Positivo: a pessoa me deve. Negativo: eu devo.

function efeitoDaParcela(m, numero) {
  const minha = valorDaParcela(minhaParteDe(m), m.parcelas, numero);
  return m.pagou === 'pessoa' ? -minha : valorDaParcela(m.centavos, m.parcelas, numero) - minha;
}

function divididosDoMes(pessoa, mes) {
  return lancamentosDoMes(mes).filter(i => i.m.pessoa === pessoa).map(i => ({ ...i, efeito: efeitoDaParcela(i.m, i.numero) }));
}

function efeitoDoAcerto(a) { return a.sentido === 'recebi' ? -a.centavos : a.centavos; }

// Soma tudo até o fim do mês, para o que não foi acertado passar para o mês seguinte.
function saldoCom(pessoa, mes) {
  let saldo = 0;
  listar('movimentos').filter(m => m.pessoa === pessoa).forEach(m => {
    mesesDoMovimento(m).forEach((x, i) => { if (x <= mes) saldo += efeitoDaParcela(m, i + 1); });
  });
  listar('acertos').filter(a => a.pessoa === pessoa && a.mes <= mes).forEach(a => { saldo += efeitoDoAcerto(a); });
  return saldo;
}

function fraseDoSaldo(pessoa, saldo) {
  if (!saldo) return 'Tudo acertado com ' + nomeDaPessoa(pessoa);
  return saldo > 0 ? nomeDaPessoa(pessoa) + ' deve ' + emReais(saldo) + ' a você'
    : 'Você deve ' + emReais(-saldo) + ' a ' + nomeDaPessoa(pessoa);
}

/* ---------- Telas ---------- */

function cartaoCompartilhadas() {
  const mais = botaoMais('Nova pessoa', () => formularioPessoa(null));
  // Quem foi excluído continua aparecendo enquanto houver algo a acertar.
  const pessoas = dados.pessoas.map(p => ({ p, saldo: saldoCom(p.id, mesAberto) })).filter(x => !x.p.excluido || x.saldo)
    .sort((a, b) => a.p.nome.localeCompare(b.p.nome));
  if (!pessoas.length) {
    return cartao('Contas compartilhadas', mais, vazio('Divide alguma conta com alguém? Toque no + e cadastre a pessoa.'));
  }
  return cartao('Contas compartilhadas', mais,
    criar('p', { classe: 'detalhe', texto: 'Até o fim de ' + nomeDoMes(mesAberto) }),
    pessoas.map(({ p, saldo }) => criar('div', { classe: 'linha-lista' },
      criar('button', { type: 'button', classe: 'texto-lista', aoClicar: () => verPessoa(p.id) },
        criar('span', { classe: 'forte', texto: fraseDoSaldo(p.id, saldo) }), criar('span', { classe: 'detalhe', texto: 'Ver as contas' })),
      saldo ? criar('button', { type: 'button', classe: 'botao suave botao-curto', texto: 'Acertar',
        'aria-label': 'Acertar com ' + p.nome, aoClicar: () => formularioAcerto(p.id, saldo) }) : null)));
}

function verPessoa(id) {
  const itens = divididosDoMes(id, mesAberto);
  const antes = saldoCom(id, somarMeses(mesAberto, -1));
  const saldo = saldoCom(id, mesAberto);
  const acertos = listar('acertos').filter(a => a.pessoa === id && a.mes === mesAberto);
  const nome = nomeDaPessoa(id);
  const fecharE = acao => () => { janela.close(); acao(); };
  const comMais = v => (v > 0 ? '+ ' : '') + emReais(v);
  const janela = abrirJanela('Contas com ' + nome,
    criar('p', { classe: 'forte', texto: fraseDoSaldo(id, saldo) }),
    criar('p', { classe: 'detalhe', texto: 'Com + é o que ' + nome + ' deve a você. Com - é o que você deve.' }),
    antes ? linhaValor('De meses anteriores', comMais(antes)) : null,
    itens.map(i => criar('div', { classe: 'linha-lista' },
      criar('button', { type: 'button', classe: 'texto-lista', aoClicar: fecharE(() => formularioMovimento(i.m)) },
        linhaValor(i.m.descricao, comMais(i.efeito)),
        criar('span', { classe: 'detalhe', texto: dataCurta(i.m.data) + ' · ' + (i.m.pagou === 'pessoa' ? nome + ' pagou' : 'você pagou') +
          ' ' + emReais(i.total) + (i.m.parcelas > 1 ? ' (' + i.numero + ' de ' + i.m.parcelas + ')' : '') })))),
    acertos.map(a => criar('div', { classe: 'linha-lista' },
      criar('button', { type: 'button', classe: 'texto-lista', aoClicar: fecharE(() => formularioAcerto(id, saldo, a)) },
        linhaValor('Acerto: você ' + (a.sentido === 'recebi' ? 'recebeu' : 'pagou'), comMais(efeitoDoAcerto(a))),
        criar('span', { classe: 'detalhe', texto: dataCurta(a.data) })))),
    !itens.length && !acertos.length && !antes ? vazio('Nenhuma conta dividida em ' + nomeDoMes(mesAberto) + '.') : null,
    buscar('pessoas', id) ? botao('Nova conta dividida', 'suave', fecharE(() => formularioMovimento(null, null, id))) : null,
    saldo ? botao('Acertar', 'principal', fecharE(() => formularioAcerto(id, saldo))) : null,
    botao('Fechar', 'link', () => janela.close()));
}

// "a" é um acerto já feito que está sendo editado.
function formularioAcerto(pessoa, saldo, a) {
  const aberto = a ? saldo - efeitoDoAcerto(a) : saldo;
  const sentido = aberto > 0 ? 'recebi' : 'paguei';
  const mes = a ? a.mes : mesAberto;
  const valor = campoDeValor(a ? a.centavos : Math.abs(aberto));
  const data = criar('input', { type: 'date', value: a ? a.data : hoje() });
  abrirFormulario({
    titulo: a ? 'Editar acerto' : 'Acertar com ' + nomeDaPessoa(pessoa),
    campos: [criar('p', { texto: fraseDoSaldo(pessoa, aberto) + ', até o fim de ' + nomeDoMes(mes) + '.' }),
      criar('div', { classe: 'lado-a-lado' }, campo(sentido === 'recebi' ? 'Você recebeu' : 'Você pagou', valor), campo('Quando?', data)),
      criar('p', { classe: 'detalhe', texto: 'O app só anota, o dinheiro você transfere pelo banco. O acerto não entra como gasto nem como entrada.' })],
    salvar: () => {
      const centavos = lerCentavos(valor.value);
      if (!centavos) return 'Preencha o valor, como 80 ou 80,50.';
      if (centavos > Math.abs(aberto)) return 'O valor em aberto é ' + emReais(Math.abs(aberto)) + '.';
      if (!ehData(data.value)) return 'Escolha a data.';
      salvarRegistro('acertos', { id: a ? a.id : undefined, pessoa, sentido, centavos, mes, data: data.value });
      mostrarAviso('Acerto anotado');
      return '';
    },
    excluir: a ? () => excluirComDesfazer('acertos', a.id, 'Acerto excluído') : null
  });
}

/* ---------- Pessoas ---------- */

function formularioPessoa(p) {
  const nome = criar('input', { type: 'text', maxlength: 40, value: p ? p.nome : '', autocomplete: 'off' });
  abrirFormulario({
    titulo: p ? 'Editar pessoa' : 'Com quem você divide contas?',
    campos: [campo('Nome', nome), p ? null : criar('p', { classe: 'detalhe',
      texto: 'Depois, ao lançar um gasto, escolha com quem dividir. Na frase, diga "dividido com" e o nome. A pessoa não recebe nenhum aviso.' })],
    salvar: () => {
      const escrito = nome.value.trim();
      if (!soPalavras(escrito)) return 'Escreva o nome.';
      if (listar('pessoas').some(x => (!p || x.id !== p.id) && soPalavras(x.nome) === soPalavras(escrito))) return 'Já existe uma pessoa com este nome.';
      salvarRegistro('pessoas', { id: p ? p.id : undefined, nome: escrito });
      return '';
    },
    excluir: p ? () => excluirComDesfazer('pessoas', p.id, 'Pessoa excluída. As contas divididas continuam.') : null
  });
}

function configPessoas() {
  const pessoas = listar('pessoas').sort((a, b) => a.nome.localeCompare(b.nome));
  return cartao('Com quem divido contas', botaoMais('Nova pessoa', () => formularioPessoa(null)),
    pessoas.length ? pessoas.map(p => itemDeConfig(p.nome, '', () => formularioPessoa(p))) : vazio('Nada por aqui ainda.'));
}

/* ---------- Parte do formulário de gasto ---------- */

// Só aparece para quem já cadastrou alguém. "valor" é o campo com o total da conta.
function camposDeDivisao(valor, base) {
  const opcoes = { '': 'Não dividir' };
  listar('pessoas').forEach(p => { opcoes[p.id] = 'Com ' + p.nome; });
  if (base.pessoa && !opcoes[base.pessoa]) opcoes[base.pessoa] = 'Com ' + nomeDaPessoa(base.pessoa);
  const comQuem = lista(opcoes, base.pessoa || '');
  const quem = lista({ eu: 'Eu', pessoa: 'A outra pessoa' }, base.pagou || 'eu');
  const minha = campoDeValor(0);
  const texto = centavos => (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const temParte = Boolean(base.pessoa) && Number.isInteger(base.minhaParte);
  let escolheuParte = temParte && base.minhaParte !== metade(base.centavos);
  if (temParte) minha.value = texto(base.minhaParte);

  const detalhes = criar('div', { classe: 'lado-a-lado' }, campo('Quem pagou?', quem), campo('Minha parte', minha));
  const el = criar('div', { classe: 'grupo', hidden: Object.keys(opcoes).length === 1 }, campo('Dividir com alguém?', comQuem), detalhes);

  const pagouPessoa = () => Boolean(comQuem.value) && quem.value === 'pessoa';
  let avisar = () => {};
  let antes = pagouPessoa();
  // Enquanto a pessoa não mudar, a minha parte é a metade.
  const atualizar = () => {
    detalhes.hidden = !comQuem.value;
    if (comQuem.value) quem.options[1].textContent = nomeDaPessoa(comQuem.value);
    if (!escolheuParte) {
      const total = lerCentavos(valor.value);
      minha.value = total ? texto(metade(total)) : '';
    }
    if (pagouPessoa() !== antes) {
      antes = pagouPessoa();
      avisar();
    }
  };
  minha.addEventListener('input', () => { escolheuParte = Boolean(minha.value.trim()); });
  valor.addEventListener('input', atualizar);
  [comQuem, quem].forEach(x => x.addEventListener('change', atualizar));
  atualizar();

  return {
    el, pagouPessoa,
    aoMudar: acao => { avisar = acao; },
    ler: total => {
      if (!comQuem.value) return { pessoa: '', pagou: 'eu', minhaParte: 0 };
      const minhaParte = lerCentavos(minha.value);
      if (minhaParte === null) return { erro: 'Preencha a sua parte. Se não tiver parte, use 0.' };
      if (minhaParte > total) return { erro: 'A sua parte não pode ser maior que o total.' };
      if (quem.value === 'pessoa' && !minhaParte) return { erro: 'Se a outra pessoa pagou, preencha a sua parte.' };
      return { pessoa: comQuem.value, pagou: quem.value, minhaParte };
    }
  };
}
