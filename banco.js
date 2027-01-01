// banco.js: guarda as fotos e a cópia automática no IndexedDB, que tem mais espaço.

const NOME_BANCO = 'inteira-banco';
let bancoAberto = null;

function abrirBanco() {
  if (!bancoAberto) {
    bancoAberto = new Promise((pronto, falhar) => {
      const pedido = indexedDB.open(NOME_BANCO, 1);
      pedido.onupgradeneeded = () => ['fotos', 'copias'].forEach(l => pedido.result.createObjectStore(l));
      pedido.onsuccess = () => {
        pedido.result.onversionchange = () => { pedido.result.close(); bancoAberto = null; };
        pronto(pedido.result);
      };
      pedido.onerror = () => { bancoAberto = null; falhar(pedido.error); };
    });
  }
  return bancoAberto;
}

async function usarBanco(loja, modo, acao) {
  const banco = await abrirBanco();
  return new Promise((pronto, falhar) => {
    const t = banco.transaction(loja, modo);
    const pedido = acao(t.objectStore(loja));
    t.oncomplete = () => pronto(pedido.result);
    t.onerror = t.onabort = () => falhar(t.error);
  });
}

function guardarNoBanco(loja, id, valor) { return usarBanco(loja, 'readwrite', l => l.put(valor, id)); }
function lerDoBanco(loja, id) { return usarBanco(loja, 'readonly', l => l.get(id)); }
function chavesDoBanco(loja) { return usarBanco(loja, 'readonly', l => l.getAllKeys()); }

async function limparBanco() {
  await usarBanco('fotos', 'readwrite', l => l.clear());
  await usarBanco('copias', 'readwrite', l => l.clear());
}

/* ---------- Fotos ---------- */
// A imagem fica guardada em bytes, sempre como JPEG.

async function guardarFoto(id, imagem) { await guardarNoBanco('fotos', id, await imagem.arrayBuffer()); }

async function lerFoto(id) {
  const bytes = await lerDoBanco('fotos', id);
  return bytes ? new Blob([bytes], { type: 'image/jpeg' }) : null;
}

// Diminui a foto antes de guardar, para não ocupar espaço demais.
async function reduzirFoto(arquivo) {
  const endereco = URL.createObjectURL(arquivo);
  try {
    const imagem = new Image();
    imagem.src = endereco;
    await imagem.decode();
    const escala = Math.min(1, 1400 / Math.max(imagem.naturalWidth, imagem.naturalHeight));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
    tela.height = Math.max(1, Math.round(imagem.naturalHeight * escala));
    const pincel = tela.getContext('2d');
    pincel.fillStyle = '#fff'; // fundo branco para imagem transparente
    pincel.fillRect(0, 0, tela.width, tela.height);
    pincel.drawImage(imagem, 0, 0, tela.width, tela.height);
    return await new Promise((pronto, falhar) => tela.toBlob(b => b ? pronto(b) : falhar(new Error('foto')), 'image/jpeg', 0.8));
  } finally {
    URL.revokeObjectURL(endereco);
  }
}

// No backup, as fotos vão junto, escritas como texto.
async function fotosParaBackup() {
  const fotos = {};
  for (const f of listar('fotos')) {
    const imagem = await lerFoto(f.id);
    if (!imagem) continue;
    fotos[f.id] = await new Promise((pronto, falhar) => {
      const leitor = new FileReader();
      leitor.onload = () => pronto(leitor.result);
      leitor.onerror = () => falhar(leitor.error);
      leitor.readAsDataURL(imagem);
    });
  }
  return fotos;
}

async function fotosDoBackup(fotos) {
  const inicio = 'data:image/jpeg;base64,';
  for (const [id, texto] of Object.entries(fotos)) {
    if (!buscar('fotos', id) || !ehTexto(texto) || !texto.startsWith(inicio)) continue;
    const bytes = Uint8Array.from(atob(texto.slice(inicio.length)), l => l.charCodeAt(0));
    await guardarFoto(id, new Blob([bytes]));
  }
}