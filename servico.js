// servico.js: guarda uma cópia do app no aparelho, para abrir sem internet.
// Só guarda os arquivos do app e as letras (fontes). Nunca guarda dados da pessoa.

// A cada publicação, aumentar este número aqui e em VERSAO_APP (app.js).
const GUARDADOS = 'inteira-arquivos-17';
const ARQUIVOS = [
  './', 'index.html', 'style.css', 'manifest.json',
  'dados.js', 'banco.js', 'google.js', 'financas-calculos.js', 'financas.js', 'caixinhas.js', 'compartilhadas.js', 'hoje.js', 'agenda.js', 'saude.js', 'estudos.js',
  'treino.js', 'planilha.js', 'corpo.js', 'importar.js', 'saldo.js', 'orcamento.js', 'configuracoes.js', 'app.js',
  'icones/icone.svg', 'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png'
];

self.addEventListener('install', evento => {
  evento.waitUntil(caches.open(GUARDADOS)
    .then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', evento => {
  evento.waitUntil(caches.keys()
    .then(nomes => Promise.all(nomes
      .filter(n => n.startsWith('inteira-arquivos-') && n !== GUARDADOS)
      .map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', evento => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const endereco = new URL(pedido.url);
  if (endereco.href.startsWith(self.registration.scope)) evento.respondWith(arquivoDoApp(evento));
  else if (endereco.hostname === 'fonts.gstatic.com' || endereco.hostname === 'fonts.googleapis.com') {
    evento.respondWith(fonte(pedido));
  }
  // O resto (login e Drive) segue direto, sem passar por aqui.
});

// Com internet, usa sempre a versão nova. Sem internet, ou se demorar 4 segundos, usa a guardada.
async function arquivoDoApp(evento) {
  const guardados = await caches.open(GUARDADOS);
  const chave = evento.request.mode === 'navigate' ? 'index.html' : evento.request;
  const daInternet = fetch(evento.request, { cache: 'no-cache' }).then(async resposta => {
    if (resposta.ok) await guardados.put(chave, resposta.clone());
    return resposta;
  });
  evento.waitUntil(daInternet.catch(() => {}));
  const espera = new Promise((_, falhar) => setTimeout(() => falhar(new Error('demorou')), 4000));
  try {
    return await Promise.race([daInternet, espera]);
  } catch (erro) {
    return (await guardados.match(chave)) || daInternet;
  }
}

async function fonte(pedido) {
  const guardados = await caches.open(GUARDADOS);
  const guardada = await guardados.match(pedido);
  if (guardada) return guardada;
  const resposta = await fetch(pedido);
  if (resposta.ok || resposta.type === 'opaque') await guardados.put(pedido, resposta.clone());
  return resposta;
}
