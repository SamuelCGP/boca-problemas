import JSZip from 'jszip';
import { compararNomes, decodificar } from './nomes';
import { ARQUIVO_EXTRAS, lf, MARCA_ESPACOS, PASTA_IMAGENS, scriptComparacao, type Extras } from './pacote';
import { EXTENSOES, LINGUAGENS, type Limites, type LimitesPorLinguagem, type Linguagem, type Problema } from './tipos';

export interface Importado {
  problema: Problema;
  avisos: string[];
}

function lerInfo(texto: string): Record<string, string> {
  const info: Record<string, string> = {};
  for (const linha of lf(texto).split('\n')) {
    const m = /^\s*([a-z]+)\s*=\s*(.*?)\s*$/i.exec(linha);
    if (m) info[m[1]!.toLowerCase()] = m[2]!.replace(/^(["'])(.*)\1$/, '$2');
  }
  return info;
}

/** Só entende limites fixos ("echo N"); scripts que calculam o valor devolvem null. */
function lerLimites(script: string): Limites | null {
  const linhas = lf(script).split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));
  const numeros: number[] = [];
  for (const l of linhas) {
    if (/^exit 0$/.test(l)) break;
    const m = /^echo "?(\d+)"?$/.exec(l);
    if (!m) return null;
    numeros.push(Number(m[1]));
  }
  const [tempo, , memoria] = numeros;
  return tempo === undefined || memoria === undefined ? null : { tempo, memoria };
}

function lerExtras(json: string | null): Extras | null {
  if (json === null) return null;
  try {
    const e = JSON.parse(json) as Partial<Extras> | null;
    return typeof e?.markdown === 'string' && Array.isArray(e.exemplos) ? (e as Extras) : null;
  } catch {
    return null;
  }
}

/** Abre um pacote do BOCA, gerado por este app ou não. */
export async function importarPacote(bytes: Uint8Array): Promise<Importado> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new Error('O arquivo não é um ZIP válido.');
  }
  const caminhos = Object.values(zip.files).filter((f) => !f.dir).map((f) => f.name);
  const achado = caminhos.find((c) => /^([^/]+\/)?description\/problem\.info$/.test(c));
  if (!achado) throw new Error('O ZIP não é um problema do BOCA (falta description/problem.info).');
  const raiz = achado.slice(0, -'description/problem.info'.length);
  const avisos: string[] = [];
  const ler = async (c: string) => {
    const f = zip.file(raiz + c);
    return f ? f.async('uint8array') : null;
  };
  const lerTexto = async (c: string) => {
    const b = await ler(c);
    return b ? decodificar(b) : null;
  };

  const info = lerInfo((await lerTexto('description/problem.info')) ?? '');
  let enunciado: Problema['enunciado'] = null;
  if (info.descfile) {
    const conteudo = await ler(`description/${info.descfile}`);
    const extensao = /\.([A-Za-z0-9]+)$/.exec(info.descfile)?.[1]?.toLowerCase() ?? 'txt';
    if (conteudo) enunciado = { tipo: 'arquivo', extensao, conteudo };
    else avisos.push(`O enunciado (${info.descfile}) não está no ZIP.`);
  }

  const extras = lerExtras(await lerTexto(`description/${ARQUIVO_EXTRAS}`));
  const markdown = extras && (await lerTexto(`description/${extras.markdown}`));
  if (extras && markdown !== null) {
    const pasta = `${raiz}description/${PASTA_IMAGENS}/`;
    const imagens: Record<string, Uint8Array> = {};
    for (const c of caminhos.filter((x) => x.startsWith(pasta))) imagens[c.slice(pasta.length)] = await zip.file(c)!.async('uint8array');
    enunciado = { tipo: 'markdown', texto: markdown, imagens };
  }

  // O limite mais comum vira o geral; o resto fica como ajuste da linguagem.
  const lidos = new Map<Linguagem, Limites>();
  let calculados = false;
  for (const l of LINGUAGENS)
    for (const ext of EXTENSOES[l]) {
      const script = lidos.has(l) ? null : await lerTexto(`limits/${ext}`);
      if (script === null) continue;
      const lim = lerLimites(script);
      if (lim) lidos.set(l, lim);
      else calculados = true;
    }
  if (calculados) avisos.push('Alguns limites são calculados por um script próprio e não puderam ser lidos. Confira os limites.');
  else if (lidos.size === 0) avisos.push('O ZIP não tem limites legíveis. Confira os limites.');
  const maisComum = (campo: keyof Limites, padrao: number) => {
    const contagem = new Map<number, number>();
    for (const lim of lidos.values()) contagem.set(lim[campo], (contagem.get(lim[campo]) ?? 0) + 1);
    return [...contagem].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? padrao;
  };
  const limites: Limites = { tempo: maisComum('tempo', 1), memoria: maisComum('memoria', 512) };
  const limitesPorLinguagem: LimitesPorLinguagem = {};
  for (const [l, lim] of lidos) {
    const proprio: Partial<Limites> = {};
    if (lim.tempo !== limites.tempo) proprio.tempo = lim.tempo;
    if (lim.memoria !== limites.memoria) proprio.memoria = lim.memoria;
    if (Object.keys(proprio).length > 0) limitesPorLinguagem[l] = proprio;
  }

  const casos: Problema['casos'] = [];
  const entradas = caminhos.filter((c) => c.startsWith(`${raiz}input/`)).map((c) => c.slice(raiz.length + 6)).sort(compararNomes);
  for (const nome of entradas) {
    if (nome.endsWith('.link')) {
      avisos.push(`O caso ${nome} aponta para um arquivo do servidor e não foi importado.`);
      continue;
    }
    const saida = await lerTexto(`output/${nome}`);
    if (saida === null) avisos.push(`O caso ${nome} não tem saída no ZIP.`);
    casos.push({ entrada: (await lerTexto(`input/${nome}`)) ?? '', saida: saida ?? '' });
  }

  if (enunciado?.tipo === 'markdown')
    for (const i of extras!.exemplos) if (casos[i]) casos[i].exemplo = true;

  let aceitarDiferencaDeEspacos = false;
  let comparacaoPropria = false;
  for (const l of LINGUAGENS)
    for (const ext of EXTENSOES[l]) {
      const script = await lerTexto(`compare/${ext}`);
      if (script === null) continue;
      if (script.includes(MARCA_ESPACOS)) aceitarDiferencaDeEspacos = true;
      else if (lf(script).trim() !== scriptComparacao(false).trim()) comparacaoPropria = true;
    }
  if (comparacaoPropria)
    avisos.push('Este problema usa um script de comparação diferente do padrão. Ao baixar, ele será trocado pelo padrão do BOCA.');

  return {
    problema: {
      nomeCompleto: info.fullname ?? '',
      nomeCurto: info.basename ?? '',
      enunciado, limites, limitesPorLinguagem, casos, aceitarDiferencaDeEspacos,
    },
    avisos,
  };
}
