import type { Token, Tokens } from 'marked';
import pdfMake from 'pdfmake/build/pdfmake';
import type { Content, ContentTable, TDocumentDefinitions } from 'pdfmake/interfaces';
import { lerMarkdown, nomeDaImagem, tipoDaImagem } from './markdown';
import { lf } from './pacote';
import { limitesDe, LINGUAGENS, NOMES_DAS_LINGUAGENS, type Problema } from './tipos';

/** Arquivos TTF: texto normal, negrito, itálico, negrito itálico e monoespaçado. */
export type Fontes = Record<'normal' | 'negrito' | 'italico' | 'negritoItalico' | 'mono', Uint8Array>;

const LARGURA = 495;
const MONO = 'Mono';

type Estilo = { bold?: boolean; italics?: boolean; font?: string; background?: string; sup?: boolean; sub?: boolean; link?: string; color?: string; decoration?: 'underline' | 'lineThrough' };
type Trecho = Estilo & { text: string };

const ENTIDADES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', nbsp: ' ', '#39': "'" };
const semEntidades = (t: string) => t.replace(/&(lt|gt|amp|quot|nbsp|#39);/g, (_, e: string) => ENTIDADES[e]!);

/** Converte o texto de uma linha. Imagens viram blocos e por isso quebram o parágrafo. */
function emLinha(tokens: Token[], imagens: Record<string, Uint8Array>): (Trecho | Content)[][] {
  const partes: (Trecho | Content)[][] = [[]];
  const por = (text: string, e: Estilo) => partes.at(-1)!.push({ text, ...e });

  const percorrer = (lista: Token[], herdado: Estilo) => {
    let e = herdado;
    for (const t of lista) {
      switch (t.type) {
        case 'strong': percorrer(t.tokens ?? [], { ...e, bold: true }); break;
        case 'em': percorrer(t.tokens ?? [], { ...e, italics: true }); break;
        case 'del': percorrer(t.tokens ?? [], { ...e, decoration: 'lineThrough' }); break;
        case 'link': percorrer(t.tokens ?? [], { ...e, link: t.href, color: '#1f5f8b', decoration: 'underline' }); break;
        case 'codespan': por(t.text, { ...e, font: MONO }); break;
        case 'br': por('\n', e); break;
        case 'image': {
          const bloco = imagem(t as Tokens.Image, imagens);
          if (bloco) partes.push([bloco], []);
          break;
        }
        case 'html': {
          const marca = /^<(\/?)(sup|sub|br)\s*\/?>$/i.exec(t.text.trim());
          if (!marca) por(t.text, e);
          else if (marca[2]!.toLowerCase() === 'br') por('\n', e);
          else e = marca[1] ? herdado : { ...e, [marca[2]!.toLowerCase()]: true };
          break;
        }
        case 'escape': por(t.text, e); break;
        default:
          if ('tokens' in t && t.tokens) percorrer(t.tokens, e);
          // No Markdown, uma quebra de linha simples dentro do parágrafo é só um espaço.
          else if ('text' in t) por(semEntidades(t.text as string).replace(/\n/g, ' '), e);
      }
    }
  };
  percorrer(tokens, {});
  return partes.filter((p) => p.some((x) => typeof x !== 'object' || !('text' in x) || String(x.text).trim() !== ''));
}

function imagem(t: Tokens.Image, imagens: Record<string, Uint8Array>): Content | null {
  const bytes = imagens[nomeDaImagem(t.href)];
  const tipo = bytes && tipoDaImagem(bytes);
  if (!bytes || !tipo) return null;
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { image: `data:image/${tipo};base64,${btoa(binario)}`, maxWidth: LARGURA, maxHeight: 500, alignment: 'center', margin: [0, 4, 0, 10] };
}

const paragrafo = (tokens: Token[], imagens: Record<string, Uint8Array>, margem: number): Content[] =>
  emLinha(tokens, imagens).map((p) => {
    const unico = p[0];
    if (p.length === 1 && typeof unico === 'object' && 'image' in unico) return unico;
    return { text: p as Content[], margin: [0, 0, 0, margem] } as Content;
  });

const LINHAS_DA_TABELA = { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#8799a5', vLineColor: () => '#8799a5' };

/** Espaços são mantidos como espaços comuns, para o aluno poder copiar o exemplo do PDF. */
function textoFixo(texto: string, colunas: number): Content {
  const linhas = lf(texto).replace(/\n+$/, '').replace(/\t/g, '    ');
  const palavraLonga = linhas.split(/\s+/).some((p) => p.length > colunas);
  return { text: linhas, font: MONO, fontSize: 9, preserveLeadingSpaces: true, ...(palavraLonga ? { wordBreak: 'break-all' } : {}) } as Content;
}

function blocos(tokens: Token[], imagens: Record<string, Uint8Array>): Content[] {
  return tokens.flatMap((t): Content[] => {
    switch (t.type) {
      case 'space': case 'def': return [];
      case 'heading': {
        const [texto] = paragrafo(t.tokens ?? [], imagens, 0);
        return texto ? [{ stack: [texto], fontSize: [16, 13, 11.5][t.depth - 1] ?? 10.5, bold: true, headlineLevel: t.depth, margin: [0, 8, 0, 4] }] : [];
      }
      case 'paragraph': return paragrafo(t.tokens ?? [], imagens, 7);
      case 'text': return paragrafo(t.tokens ?? [t], imagens, 2);
      case 'code': return [{ table: { widths: ['*'], body: [[textoFixo(t.text, 85)]] }, layout: LINHAS_DA_TABELA, margin: [0, 2, 0, 9] }];
      case 'blockquote': return [{ stack: blocos(t.tokens ?? [], imagens), italics: true, margin: [16, 0, 0, 2] }];
      case 'hr': return [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: LARGURA, y2: 0, lineWidth: 0.5 }], margin: [0, 4, 0, 10] }];
      case 'list': {
        const l = t as Tokens.List;
        const itens = l.items.map((i): Content => ({ stack: blocos(i.tokens, imagens) }));
        return [l.ordered ? { ol: itens, start: Number(l.start) || 1, margin: [0, 0, 0, 7] } : { ul: itens, margin: [0, 0, 0, 7] }];
      }
      case 'table': {
        const tab = t as Tokens.Table;
        const celula = (c: Tokens.TableCell, bold: boolean): Content =>
          ({ stack: paragrafo(c.tokens, imagens, 0), bold, alignment: c.align ?? 'left' });
        return [{
          table: { headerRows: 1, body: [tab.header.map((c) => celula(c, true)), ...tab.rows.map((r) => r.map((c) => celula(c, false)))] },
          layout: LINHAS_DA_TABELA, margin: [0, 2, 0, 9],
        }];
      }
      default: return 'text' in t ? [{ text: String(t.text), margin: [0, 0, 0, 7] }] : [];
    }
  });
}

function exemplos(p: Problema): Content[] {
  const marcados = p.casos.filter((c) => c.exemplo);
  if (marcados.length === 0) return [];
  return [
    { text: marcados.length === 1 ? 'Exemplo' : 'Exemplos', fontSize: 13, bold: true, headlineLevel: 2, margin: [0, 8, 0, 4] },
    ...marcados.map((c, i): Content => {
      const n = marcados.length === 1 ? '' : ` ${i + 1}`;
      const cabecalho = (t: string): Content => ({ text: t + n, bold: true });
      const maior = Math.max(...lf(`${c.entrada}\n${c.saida}`).split('\n').map((l) => l.length));
      // Linhas largas não cabem lado a lado: nesse caso a saída fica embaixo da entrada.
      const table: ContentTable['table'] = maior <= 42
        ? { widths: ['*', '*'], headerRows: 1, keepWithHeaderRows: 1, body: [[cabecalho('Entrada'), cabecalho('Saída')], [textoFixo(c.entrada, 42), textoFixo(c.saida, 42)]] }
        : { widths: ['*'], body: [[cabecalho('Entrada')], [textoFixo(c.entrada, 85)], [cabecalho('Saída')], [textoFixo(c.saida, 85)]] };
      return { table, layout: LINHAS_DA_TABELA, margin: [0, 2, 0, 9] };
    }),
  ];
}

function resumoDosLimites(p: Problema): string {
  const resumo = (campo: 'tempo' | 'memoria', unidade: string) => {
    const geral = p.limites[campo];
    const outros = LINGUAGENS.filter((l) => l !== 'py2' && limitesDe(p, l)[campo] !== geral)
      .map((l) => `${NOMES_DAS_LINGUAGENS[l]}: ${limitesDe(p, l)[campo]} ${unidade}`);
    return `${geral} ${unidade}${outros.length > 0 ? ` (${outros.join(', ')})` : ''}`;
  };
  return `Tempo limite: ${resumo('tempo', 's')}. Memória: ${resumo('memoria', 'MB')}.`;
}

export async function gerarPdf(p: Problema, fontes: Fontes): Promise<Uint8Array> {
  if (p.enunciado?.tipo !== 'markdown') throw new Error('O enunciado não está em Markdown.');
  pdfMake.addVirtualFileSystem(
    Object.fromEntries(Object.entries(fontes).map(([nome, data]) => [`${nome}.ttf`, { data }])) as never,
  );
  pdfMake.addFonts({
    Texto: { normal: 'normal.ttf', bold: 'negrito.ttf', italics: 'italico.ttf', bolditalics: 'negritoItalico.ttf' },
    [MONO]: { normal: 'mono.ttf', bold: 'mono.ttf', italics: 'mono.ttf', bolditalics: 'mono.ttf' },
  });
  const titulo = p.nomeCompleto.trim() || 'Sem nome';
  const documento: TDocumentDefinitions = {
    info: { title: titulo },
    pageSize: 'A4',
    pageMargins: [50, 50, 50, 55],
    defaultStyle: { font: 'Texto', fontSize: 10.5, lineHeight: 1.2 },
    content: [
      { text: titulo, fontSize: 18, bold: true, margin: [0, 0, 0, 4] },
      { text: `${resumoDosLimites(p)}${p.nomeCurto ? ` Classe principal em Java: ${p.nomeCurto}.` : ''}`, fontSize: 9, color: '#4a5864', margin: [0, 0, 0, 12] },
      ...blocos(lerMarkdown(p.enunciado.texto), p.enunciado.imagens),
      ...exemplos(p),
    ],
    footer: (pagina, total) => (total > 1 ? { text: `${pagina} / ${total}`, alignment: 'center', fontSize: 9, margin: [0, 20, 0, 0] } : ''),
    // Um título não fica sozinho no fim da página.
    pageBreakBefore: (no, vizinhos) => no.headlineLevel !== undefined && vizinhos.getFollowingNodesOnPage().length === 0 && vizinhos.getPreviousNodesOnPage().length > 0,
  };
  return new Uint8Array(await (pdfMake.createPdf(documento) as unknown as { getBuffer(): Promise<Uint8Array> }).getBuffer());
}
