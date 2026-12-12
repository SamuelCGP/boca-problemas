import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { analisarMarkdown, nomeLivreParaImagem } from './markdown';
import { gerarPdf, type Fontes } from './pdf';
import type { Problema } from './tipos';
import { validar } from './validar';

const fonte = async (n: string) => new Uint8Array(await readFile(`node_modules/dejavu-fonts-ttf/ttf/${n}.ttf`));
const fontes = async (): Promise<Fontes> => ({
  normal: await fonte('DejaVuSansCondensed'),
  negrito: await fonte('DejaVuSansCondensed-Bold'),
  italico: await fonte('DejaVuSansCondensed-Oblique'),
  negritoItalico: await fonte('DejaVuSansCondensed-BoldOblique'),
  mono: await fonte('DejaVuSansMono'),
});
const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));

const problema = (texto: string, extra: Partial<Problema> = {}): Problema => ({
  nomeCompleto: 'Teste', nomeCurto: 'teste', limites: { tempo: 1, memoria: 512 },
  enunciado: { tipo: 'markdown', texto, imagens: { 'f.png': PNG } },
  casos: [{ entrada: '1\n', saida: '2\n', exemplo: true }], aceitarDiferencaDeEspacos: false, ...extra,
});

describe('gerarPdf', () => {
  it.each([
    ['todos os elementos', '# T\n\n**a** *b* ~~c~~ `d` 10<sup>5</sup> [l](http://x)\n\n- a\n  1. b\n\n> q\n\n```\nx  y\n```\n\n| a | b |\n|--:|---|\n| 1 | 2 |\n\n---\n\n![](f.png)\n\n<div>html</div>\n'],
    ['texto vazio', ''],
    ['imagem que não existe', '![](nada.png)'],
    ['texto de várias páginas', '## Parte\n\nTexto longo.\n\n'.repeat(150)],
  ])('gera um PDF com %s', async (_, texto) => {
    const pdf = await gerarPdf(problema(texto), await fontes());
    expect(new TextDecoder('latin1').decode(pdf.slice(0, 5))).toBe('%PDF-');
  });
  it('aceita exemplos com linhas enormes', async () => {
    const casos = [{ entrada: 'a'.repeat(5000), saida: '1 '.repeat(3000), exemplo: true }];
    expect((await gerarPdf(problema('x', { casos }), await fontes())).length).toBeGreaterThan(1000);
  });
});

describe('validação do Markdown', () => {
  it('acusa texto só com títulos e imagem que falta', () => {
    expect(validar(problema('## Entrada\n\n## Saída\n')).erros).toEqual(['Escreva o texto do enunciado.']);
    expect(validar(problema('a ![](f.png) ![](g.png)')).erros).toEqual(['A imagem "g.png" citada no enunciado não foi adicionada.']);
  });
  it('avisa quando não há exemplo', () => {
    expect(validar(problema('a', { casos: [{ entrada: '1', saida: '1' }] })).avisos).toHaveLength(1);
  });
  it('encontra imagens em qualquer lugar do texto', () => {
    expect(analisarMarkdown('- a ![](x%20y.png)\n\n| a |\n|---|\n| ![](z.png) |\n').imagens).toEqual(['x y.png', 'z.png']);
  });
  it('limpa e não repete nomes de imagem', () => {
    expect(nomeLivreParaImagem('Fígura 1.PNG', [])).toBe('Figura_1.png');
    expect(nomeLivreParaImagem('a.png', ['a.png', 'a_2.png'])).toBe('a_3.png');
  });
});
