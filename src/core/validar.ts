import { analisarMarkdown } from './markdown';
import { LINGUAGENS, NOMES_DAS_LINGUAGENS, type Limites, type Problema } from './tipos';

export interface Resultado {
  erros: string[];
  avisos: string[];
}

// O autojudge grava o executável com o nome curto na pasta de trabalho, junto destes
// arquivos e pastas: um nome igual sobrescreveria (ou seria sobrescrito por) um deles.
const NOMES_DO_AUTOJUDGE = new Set([
  'allerr', 'allout', 'compare', 'compile', 'compout', 'input', 'output', 'problemdata',
  'problemdatalocal', 'run', 'src', 'stderr', 'stderr0', 'stdin0', 'stdout', 'stdout0', 'team', 'tmp',
]);

const PALAVRAS_DO_JAVA = new Set((
  'abstract assert boolean break byte case catch char class const continue default do double else ' +
  'enum extends final finally float for goto if implements import instanceof int interface long ' +
  'native new package private protected public return short static strictfp super switch ' +
  'synchronized this throw throws transient try void volatile while true false null _'
).split(' '));

// Tamanho do nome depois que o BOCA troca caracteres especiais por entidades HTML
// (sanitizeText); a coluna no banco tem 100 caracteres.
function tamanhoNoBanco(texto: string): number {
  const convertido = texto
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/'/g, '&#39;').replace(/`/g, '&#96;');
  return [...convertido].length;
}

function validarLimites(l: Partial<Limites>, onde: string, erros: string[]): void {
  if (l.tempo !== undefined && (!Number.isInteger(l.tempo) || l.tempo < 1))
    erros.push(`${onde}: o tempo deve ser um número inteiro de segundos, no mínimo 1.`);
  if (l.memoria !== undefined && (!Number.isInteger(l.memoria) || l.memoria < 16))
    erros.push(`${onde}: a memória deve ser um número inteiro de MB, no mínimo 16.`);
}

export function validar(p: Problema): Resultado {
  const erros: string[] = [];
  const avisos: string[] = [];

  const nome = p.nomeCompleto.trim();
  if (nome === '') erros.push('Preencha o nome completo.');
  else if (/["\\$\u0000-\u001f\u007f]/.test(nome))
    erros.push('O nome completo não pode ter aspas duplas, barra invertida, cifrão ou quebra de linha.');
  else if (nome.includes('(DEL)'))
    erros.push('O nome completo não pode conter "(DEL)": o BOCA usa isso para marcar problemas apagados.');
  else if (tamanhoNoBanco(nome) > 100) erros.push('O nome completo é longo demais (máximo de 100 caracteres).');

  const curto = p.nomeCurto;
  if (curto === '') erros.push('Preencha o nome curto.');
  else if (!/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(curto))
    erros.push('O nome curto deve começar com letra e ter só letras sem acento, números e "_" (até 50 caracteres).');
  else if (NOMES_DO_AUTOJUDGE.has(curto) || PALAVRAS_DO_JAVA.has(curto))
    erros.push(`O nome curto "${curto}" é reservado. Escolha outro.`);

  if (p.enunciado === null) avisos.push('O problema está sem enunciado.');
  else if (p.enunciado.tipo === 'markdown') {
    const { imagens } = p.enunciado;
    const analise = analisarMarkdown(p.enunciado.texto);
    if (analise.vazio) erros.push('Escreva o texto do enunciado.');
    for (const nome of analise.imagens)
      if (!Object.hasOwn(imagens, nome)) erros.push(`A imagem "${nome}" citada no enunciado não foi adicionada.`);
    if (!p.casos.some((c) => c.exemplo)) avisos.push('Nenhum caso está marcado como exemplo do enunciado.');
  } else if (p.enunciado.conteudo.length === 0) erros.push('O arquivo do enunciado está vazio.');
  else if (!/^[a-z0-9]{1,8}$/.test(p.enunciado.extensao)) erros.push('A extensão do enunciado é inválida.');

  validarLimites(p.limites, 'Limites', erros);
  for (const l of LINGUAGENS) {
    const proprio = p.limitesPorLinguagem?.[l];
    if (proprio) validarLimites(proprio, `Limites de ${NOMES_DAS_LINGUAGENS[l]}`, erros);
  }

  if (p.casos.length === 0) erros.push('Adicione pelo menos um caso de teste.');
  const vistos = new Map<string, number>();
  p.casos.forEach((c, i) => {
    const n = i + 1;
    if (c.saida.trim() === '') erros.push(`Caso ${n}: a saída está vazia.`);
    if (c.entrada.trim() === '') avisos.push(`Caso ${n}: a entrada está vazia.`);
    const anterior = vistos.get(c.entrada);
    if (anterior !== undefined) avisos.push(`Caso ${n}: a entrada é igual à do caso ${anterior}.`);
    else vistos.set(c.entrada, n);
  });

  return { erros, avisos };
}
