const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** "Soma de dois números" -> "soma_de_dois_numeros" */
export function sugerirNomeCurto(nomeCompleto: string): string {
  const s = semAcento(nomeCompleto).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const comLetra = s === '' || /^[a-z]/.test(s) ? s : `p_${s}`;
  return comLetra.slice(0, 50).replace(/_+$/, '');
}

const ordem = new Intl.Collator('pt-BR', { numeric: true });
export const compararNomes = (a: string, b: string): number => ordem.compare(a, b);

type Lado = 'entrada' | 'saida';
const EXT_LADO: Record<string, Lado> =
  { in: 'entrada', inp: 'entrada', out: 'saida', sol: 'saida', ans: 'saida', res: 'saida' };
const PALAVRA_LADO: Record<string, Lado> = {
  in: 'entrada', input: 'entrada', inputs: 'entrada', entrada: 'entrada', entradas: 'entrada',
  out: 'saida', output: 'saida', outputs: 'saida', saida: 'saida', saidas: 'saida',
};
const PALAVRAS = '(inputs?|in|entradas?|outputs?|out|saidas?)';
const NO_INICIO = new RegExp(`^${PALAVRAS}(?=[^a-z]|$)[-_. ]*`);
const NO_FIM = new RegExp(`(?:^|[-_. ]+|(?<=\\d))${PALAVRAS}$`);

/** Descobre se o arquivo é entrada ou saída e a chave que o liga ao seu par. */
export function classificar(caminho: string): { lado: Lado; chave: string } | null {
  const partes = semAcento(caminho).toLowerCase().split('/').filter(Boolean);
  let nome = partes.pop() ?? '';
  let lado: Lado | undefined;

  nome = nome.replace(/\.(txt|dat)$/, '');
  const ext = /^(.*)\.([a-z]+)$/.exec(nome);
  if (ext && EXT_LADO[ext[2]!]) {
    lado = EXT_LADO[ext[2]!];
    nome = ext[1]!;
  }
  const palavra = NO_INICIO.exec(nome) ?? NO_FIM.exec(nome);
  if (palavra) {
    const ladoDoNome = PALAVRA_LADO[palavra[1]!];
    if (lado === undefined || lado === ladoDoNome) {
      lado = ladoDoNome;
      nome = palavra.index === 0 ? nome.slice(palavra[0].length) : nome.slice(0, palavra.index);
    }
  }
  lado ??= PALAVRA_LADO[partes.at(-1) ?? ''];
  return lado ? { lado, chave: nome } : null;
}

export interface ArquivoTexto {
  caminho: string;
  texto: string;
}

export interface Pareamento {
  casos: { entrada: string; saida: string }[];
  /** Arquivos que não entraram, com o motivo. */
  problemas: string[];
}

export function parear(arquivos: ArquivoTexto[]): Pareamento {
  const grupos = new Map<string, Partial<Record<Lado, ArquivoTexto>>>();
  const problemas: string[] = [];
  for (const a of arquivos) {
    const c = classificar(a.caminho);
    if (!c) {
      problemas.push(`${a.caminho}: não dá para saber se é entrada ou saída.`);
      continue;
    }
    const g = grupos.get(c.chave) ?? {};
    const repetido = g[c.lado];
    if (repetido) problemas.push(`${a.caminho}: mesmo caso de ${repetido.caminho}; foi ignorado.`);
    else g[c.lado] = a;
    grupos.set(c.chave, g);
  }
  const casos: Pareamento['casos'] = [];
  for (const [, g] of [...grupos].sort(([a], [b]) => compararNomes(a, b))) {
    if (g.entrada && g.saida) casos.push({ entrada: g.entrada.texto, saida: g.saida.texto });
    else if (g.entrada) problemas.push(`${g.entrada.caminho}: falta o arquivo de saída.`);
    else if (g.saida) problemas.push(`${g.saida.caminho}: falta o arquivo de entrada.`);
  }
  return { casos, problemas };
}

/** UTF-8 e, se não for válido, Latin-1 (comum em arquivos antigos do Windows). */
export function decodificar(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
