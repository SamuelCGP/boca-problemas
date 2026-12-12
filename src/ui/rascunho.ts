import type { Enunciado, Problema } from '../core/tipos';
import { validar, type Resultado } from '../core/validar';

/** Um problema em edição. Nada disto é gravado: some ao fechar a aba. */
export interface Rascunho extends Problema {
  id: number;
  /** Depois que a pessoa edita o nome curto, ele deixa de seguir o nome completo. */
  curtoEditado: boolean;
  /** O enunciado do outro modo (PDF ou Markdown), para trocar de modo sem perder nada. */
  outroEnunciado: Enunciado | null;
  /** Tem alterações que ainda não foram baixadas. */
  alterado: boolean;
  /** Avisos de quando o ZIP foi aberto. */
  recados: string[];
  /** Resultado dos últimos arquivos de casos adicionados. */
  recadosDosCasos: string[];
}

let proximoId = 1;

const problemaVazio = (): Problema => ({
  nomeCompleto: '',
  nomeCurto: '',
  enunciado: null,
  limites: { tempo: 1, memoria: 512 },
  limitesPorLinguagem: {},
  casos: [{ entrada: '', saida: '' }],
  aceitarDiferencaDeEspacos: false,
});

export function novoRascunho(p?: Problema, recados: string[] = []): Rascunho {
  return { ...(p ?? problemaVazio()), id: proximoId++, curtoEditado: !!p?.nomeCurto, outroEnunciado: null, alterado: false, recados, recadosDosCasos: [] };
}

/** Validação do problema somada ao que só dá para ver olhando a lista inteira. */
export function conferir(r: Rascunho, todos: Rascunho[]): Resultado {
  const resultado = validar(r);
  if (r.nomeCurto !== '' && todos.some((o) => o.id !== r.id && o.nomeCurto === r.nomeCurto))
    resultado.erros.push(`Outro problema da lista usa o nome curto "${r.nomeCurto}". No BOCA, os limites de um valeriam para o outro.`);
  return resultado;
}

/** 0 -> A, 25 -> Z, 26 -> AA */
export const letra = (i: number): string =>
  (i >= 26 ? letra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
