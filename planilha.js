// planilha.js: lê arquivos .xlsx e .csv. Devolve linhas de células (texto ou número).
// Aqui não se sabe nada de balança ou consultório: isso fica em corpo.js.

async function lerPlanilha(arquivo) {
  if (arquivo.size > 20000000) throw new Error('grande');
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4B) return lerXlsx(bytes);
  let texto = new TextDecoder('utf-8').decode(bytes);
  if (texto.includes('\ufffd')) texto = new TextDecoder('windows-1252').decode(bytes);
  return { abas: [lerCsv(texto)], base1904: false };
}

/* ---------- CSV ---------- */

function lerCsv(texto) {
  const limpo = texto.replace(/^\ufeff/, '');
  const comeco = limpo.slice(0, 3000);
  const separador = [';', '\t', ','].sort((a, b) => comeco.split(b).length - comeco.split(a).length)[0];
  const linhas = [[]];
  let celula = '';
  let entreAspas = false;
  const fechar = () => { linhas[linhas.length - 1].push(celula.trim()); celula = ''; };
  for (let i = 0; i < limpo.length; i++) {
    const c = limpo[i];
    if (entreAspas) {
      if (c === '"' && limpo[i + 1] === '"') { celula += '"'; i++; } else if (c === '"') entreAspas = false;
      else celula += c;
    } else if (c === '"') entreAspas = true;
    else if (c === separador) fechar();
    else if (c === '\n') { fechar(); linhas.push([]); } else if (c !== '\r') celula += c;
  }
  fechar();
  return linhas;
}

/* ---------- XLSX ---------- */
// O arquivo é um zip com textos XML dentro.

async function lerXlsx(bytes) {
  const arquivos = listarZip(bytes);
  const abrir = async nome => {
    const a = arquivos.get(nome);
    if (!a) return null;
    return new DOMParser().parseFromString(new TextDecoder().decode(await abrirDoZip(bytes, a)), 'application/xml');
  };
  const achar = (no, nome) => [...no.getElementsByTagNameNS('*', nome)];
  const textoDe = no => achar(no, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const frases = await abrir('xl/sharedStrings.xml');
  const textos = frases ? achar(frases, 'si').map(textoDe) : [];
  const livro = await abrir('xl/workbook.xml');
  const base1904 = Boolean(livro) && achar(livro, 'workbookPr').some(p => /^(1|true)$/.test(p.getAttribute('date1904') || ''));
  const abas = [];
  const nomes = [...arquivos.keys()].filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  for (const nome of nomes) {
    const aba = await abrir(nome);
    abas.push(achar(aba, 'row').map(linha => {
      const celulas = [];
      achar(linha, 'c').forEach(c => {
        const letras = (c.getAttribute('r') || '').replace(/\d/g, '');
        const coluna = letras ? [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : celulas.length;
        if (coluna > 500) return;
        const tipo = c.getAttribute('t');
        const valor = achar(c, 'v')[0];
        if (tipo === 'inlineStr') celulas[coluna] = textoDe(c).trim();
        else if (!valor) return;
        else if (tipo === 's') celulas[coluna] = (textos[Number(valor.textContent)] || '').trim();
        else if (tipo === 'str' || tipo === 'e') celulas[coluna] = tipo === 'e' ? '' : valor.textContent.trim();
        else celulas[coluna] = Number(valor.textContent);
      });
      return Array.from(celulas, c => c === undefined ? '' : c);
    }));
  }
  if (!abas.length) throw new Error('sem abas');
  return { abas, base1904 };
}

// Lê o índice que fica no fim do zip.
function listarZip(bytes) {
  const v = new DataView(bytes.buffer);
  let fim = bytes.length - 22;
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error('zip');
  const arquivos = new Map();
  let p = v.getUint32(fim + 16, true);
  for (let i = 0; i < v.getUint16(fim + 10, true); i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
    const nome = v.getUint16(p + 28, true);
    arquivos.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nome)).replace(/^\//, ''),
      { metodo: v.getUint16(p + 10, true), tamanho: v.getUint32(p + 20, true), onde: v.getUint32(p + 42, true) });
    p += 46 + nome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return arquivos;
}

async function abrirDoZip(bytes, a) {
  const v = new DataView(bytes.buffer);
  const inicio = a.onde + 30 + v.getUint16(a.onde + 26, true) + v.getUint16(a.onde + 28, true);
  const parte = bytes.subarray(inicio, inicio + a.tamanho);
  if (a.metodo === 0) return parte;
  if (a.metodo !== 8) throw new Error('zip');
  if (typeof DecompressionStream === 'undefined') throw new Error('sem descompressor');
  const aberto = new Blob([parte]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(aberto).arrayBuffer());
}