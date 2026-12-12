import { marked, type Token } from 'marked';

export const lerMarkdown = (texto: string): Token[] => marked.lexer(texto, { gfm: true });

/** Nome do arquivo de uma imagem citada no texto: "figura%201.png" -> "figura 1.png". */
export function nomeDaImagem(href: string): string {
  try {
    return decodeURIComponent(href);
  } catch {
    return href;
  }
}

export interface Analise {
  /** Só há títulos ou nada. */
  vazio: boolean;
  imagens: string[];
}

export function analisarMarkdown(texto: string): Analise {
  const tokens = lerMarkdown(texto);
  const imagens = new Set<string>();
  marked.walkTokens(tokens, (t) => {
    if (t.type === 'image') imagens.add(nomeDaImagem(t.href));
  });
  return { vazio: tokens.every((t) => t.type === 'heading' || t.type === 'space'), imagens: [...imagens] };
}

/** "Figura São João.PNG" -> "Figura_Sao_Joao.png"; evita nomes que já existem. */
export function nomeLivreParaImagem(original: string, usados: Iterable<string>): string {
  const limpo = original.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_');
  const ponto = limpo.lastIndexOf('.');
  const base = (ponto > 0 ? limpo.slice(0, ponto) : limpo).replace(/^[._]+/, '') || 'imagem';
  const extensao = ponto > 0 ? limpo.slice(ponto).toLowerCase() : '';
  const ocupados = new Set(usados);
  let nome = base + extensao;
  for (let n = 2; ocupados.has(nome); n++) nome = `${base}_${n}${extensao}`;
  return nome;
}

export function tipoDaImagem(bytes: Uint8Array): 'png' | 'jpeg' | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  return null;
}
