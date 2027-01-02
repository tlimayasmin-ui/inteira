// orcamento.js: quanto a pessoa planejou gastar (orçado) e quanto gastou (executado) em cada mês.
// O orçado é por grupo de categorias e vale do mês em que foi definido em diante, até ela mudar.

function orcadoNoMes(grupo, mes) {
  const definidos = listar('orcamentos').filter(o => o.grupo === grupo && o.mes <= mes).sort((a, b) => b.mes.localeCompare(a.mes));
  return definidos.length ? definidos[0].centavos : 0;
}

// O executado usa a mesma conta do "Saiu": cartão no mês da fatura e só a minha parte no que é dividido.
function orcamentoDoMes(mes) {
  const gastos = gastosPorGrupo(mes);
  const grupos = [...new Set([...listar('orcamentos').map(o => o.grupo), ...Object.keys(gastos)])]
    .map(grupo => ({ grupo, orcado: orcadoNoMes(grupo, mes), executado: gastos[grupo] || 0 }))
    .filter(g => g.orcado || g.executado)
    .sort((a, b) => b.orcado - a.orcado || b.executado - a.executado);
  const total = campoDoGrupo => grupos.reduce((t, g) => t + g[campoDoGrupo], 0);
  return { grupos, orcado: total('orcado'), executado: total('executado') };
}

function cartaoOrcamento() {
  const o = orcamentoDoMes(mesAberto);
  if (!o.orcado) {
    return cartao('Orçado e executado', null,
      vazio('Diga quanto quer gastar por mês em cada grupo e acompanhe aqui quanto já gastou.'),
      botao('Definir orçamento', 'suave', () => formularioOrcamento()));
  }
  const numero = (nome, centavos, classe) => criar('div', {}, nome, criar('div', { classe: 'numero-medio ' + (classe || ''), texto: emReais(centavos) }));
  const resta = o.orcado - o.executado;
  const semOrcado = o.grupos.filter(g => !g.orcado);
  return cartao('Orçado e executado', botaoIcone('editar', 'Ajustar orçamento', () => formularioOrcamento()),
    criar('div', { classe: 'tres-numeros' }, numero('Orçado', o.orcado), numero('Executado', o.executado),
      numero(resta < 0 ? 'Passou' : 'Resta', Math.abs(resta), resta < 0 ? 'erro' : '')),
    criar('div', { classe: 'em-duas separado' }, o.grupos.filter(g => g.orcado).map(linhaDoOrcamento)),
    semOrcado.length ? [criar('h3', { texto: 'Gastos sem orçado' }),
      criar('div', { classe: 'em-duas' }, semOrcado.map(g => linhaValor(g.grupo, emReais(g.executado))))] : null);
}

function linhaDoOrcamento(g) {
  const resta = g.orcado - g.executado;
  const parte = Math.round(g.executado / g.orcado * 100);
  const barra = criar('div', { classe: 'barra-orcado' + (resta < 0 ? ' passou' : '') });
  barra.style.width = Math.min(100, Math.max(0, parte)) + '%';
  return criar('div', { classe: 'gasto' },
    linhaValor(g.grupo, emReais(g.executado) + ' de ' + emReais(g.orcado), 'forte'),
    criar('div', { classe: 'trilho-orcado', 'aria-hidden': 'true' }, barra),
    criar('div', { classe: 'detalhe' + (resta < 0 ? ' erro' : ''), texto: parte + '% · ' + (resta < 0 ? 'passou ' + emReais(-resta) : 'resta ' + emReais(resta)) }));
}

function formularioOrcamento() {
  const mes = mesAberto;
  const antes = gastosPorGrupo(somarMeses(mes, -1));
  const nomes = [...new Set([...categoriasPorGrupo('gasto').map(g => g[0]), ...listar('orcamentos').filter(o => orcadoNoMes(o.grupo, mes)).map(o => o.grupo)])];
  const total = criar('p', { classe: 'forte', 'aria-live': 'polite' });
  const campos = nomes.map(grupo => {
    const entrada = campoDeValor(orcadoNoMes(grupo, mes));
    entrada.addEventListener('input', () => somarTudo());
    return { grupo, entrada, ler: () => /^[\s0.,]*$/.test(entrada.value) ? 0 : lerCentavos(entrada.value) };
  });
  const somarTudo = () => { total.textContent = 'Total orçado: ' + emReais(campos.reduce((t, c) => t + (c.ler() || 0), 0)); };
  somarTudo();
  abrirFormulario({
    titulo: 'Orçamento de ' + nomeDoMes(mes),
    campos: [criar('p', { classe: 'detalhe', texto: 'Vale deste mês em diante, até você mudar. Deixe em branco o que não quiser acompanhar.' }),
      ...campos.map(c => campo(c.grupo + (antes[c.grupo] > 0 ? ' (mês anterior: ' + emReais(antes[c.grupo]) + ')' : ''), c.entrada)), total],
    salvar: () => {
      const errado = campos.find(c => c.ler() === null);
      if (errado) return 'Confira o valor de ' + errado.grupo + ', como 80 ou 80,50.';
      const mudou = campos.filter(c => c.ler() !== orcadoNoMes(c.grupo, mes));
      if (mudou.length) {
        salvarVarios('orcamentos', mudou.map(c => ({ id: 'orcamento:' + mes + ':' + c.grupo, grupo: c.grupo, mes, centavos: c.ler() })));
        mostrarAviso('Orçamento salvo');
      }
      return '';
    }
  });
}
