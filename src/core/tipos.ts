export const LINGUAGENS = ['c', 'cpp', 'java', 'kt', 'py2', 'py3'] as const;
export type Linguagem = (typeof LINGUAGENS)[number];

/**
 * Extensões que cada linguagem pode ter no cadastro da prova. O BOCA procura os scripts e os
 * limites por esse nome: C++ era "cc" por padrão até março de 2024 e depois passou a "cpp".
 */
export const EXTENSOES: Record<Linguagem, readonly string[]> = {
  c: ['c'],
  cpp: ['cpp', 'cc'],
  java: ['java'],
  kt: ['kt'],
  py2: ['py2'],
  py3: ['py3'],
};

export interface Limites {
  /** Segundos. Os scripts do BOCA só aceitam números inteiros. */
  tempo: number;
  /** Megabytes. */
  memoria: number;
}

export type LimitesPorLinguagem = Partial<Record<Linguagem, Partial<Limites>>>;

export function limitesDe(p: Pick<Problema, 'limites' | 'limitesPorLinguagem'>, l: Linguagem): Limites {
  const proprio = p.limitesPorLinguagem?.[l] ?? (l === 'py2' ? p.limitesPorLinguagem?.py3 : undefined);
  return { tempo: proprio?.tempo ?? p.limites.tempo, memoria: proprio?.memoria ?? p.limites.memoria };
}

export const NOMES_DAS_LINGUAGENS: Record<Linguagem, string> = {
  c: 'C', cpp: 'C++', java: 'Java', kt: 'Kotlin', py2: 'Python 2', py3: 'Python 3',
};

export interface CasoDeTeste {
  entrada: string;
  saida: string;
  /** Aparece no enunciado escrito em Markdown. */
  exemplo?: boolean;
}

export type Enunciado =
  /** Extensão sem ponto: "pdf", "txt"... */
  | { tipo: 'arquivo'; extensao: string; conteudo: Uint8Array }
  /** Vira PDF ao gerar o pacote. As imagens são citadas no texto pelo nome. */
  | { tipo: 'markdown'; texto: string; imagens: Record<string, Uint8Array> };

export interface Problema {
  nomeCompleto: string;
  /** Também é o nome da classe principal exigida em Java. */
  nomeCurto: string;
  enunciado: Enunciado | null;
  limites: Limites;
  /** Só os valores diferentes dos gerais. Python 2 sem valor próprio usa os do Python 3. */
  limitesPorLinguagem?: LimitesPorLinguagem;
  casos: CasoDeTeste[];
  aceitarDiferencaDeEspacos: boolean;
}
