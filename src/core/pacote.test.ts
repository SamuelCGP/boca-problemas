import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { gerarPacote, ProblemaInvalido } from './pacote';
import { EXTENSOES, LINGUAGENS, type Problema } from './tipos';
import { validar } from './validar';

const base = (extra: Partial<Problema> = {}): Problema => ({
  nomeCompleto: 'Soma (fácil)!',
  nomeCurto: 'soma',
  enunciado: { tipo: 'arquivo', extensao: 'pdf', conteudo: new Uint8Array([37, 80, 68, 70, 0, 255]) },
  limites: { tempo: 1, memoria: 512 },
  casos: [{ entrada: '1 2\r\n', saida: '3' }],
  aceitarDiferencaDeEspacos: false,
  ...extra,
});
const abrir = async (p: Problema) => JSZip.loadAsync(await gerarPacote(p));
const ler = (z: JSZip, f: string) => z.file(f)!.async('string');

describe('gerarPacote', () => {
  it('inclui os scripts de todas as linguagens, com quebras de linha do Linux', async () => {
    const z = await abrir(base());
    for (const l of LINGUAGENS.flatMap((x) => EXTENSOES[x]))
      for (const d of ['compile', 'run', 'compare', 'limits']) {
        const s = await ler(z, `${d}/${l}`);
        expect(s.startsWith('#!/bin/bash\n')).toBe(true);
        expect(s).not.toContain('\r');
      }
    expect(Object.keys(z.files).some((f) => f.startsWith('tests/'))).toBe(false);
  });
  it('escreve problem.info com aspas e o enunciado intacto', async () => {
    const z = await abrir(base());
    expect(await ler(z, 'description/problem.info'))
      .toBe('basename="soma"\nfullname="Soma (fácil)!"\ndescfile="soma.pdf"\n');
    expect([...await z.file('description/soma.pdf')!.async('uint8array')]).toEqual([37, 80, 68, 70, 0, 255]);
  });
  it('normaliza os textos e mantém entradas e saídas pareadas e em ordem', async () => {
    const casos = Array.from({ length: 120 }, (_, i) => ({ entrada: `${i}\r\n`, saida: `r${i}` }));
    const z = await abrir(base({ casos }));
    const nomes = (d: string) => Object.keys(z.files).filter((f) => f.startsWith(d)).map((f) => f.slice(d.length)).sort();
    expect(nomes('input/')).toEqual(nomes('output/'));
    const ordem = await Promise.all(nomes('input/').map((n) => ler(z, `input/${n}`)));
    expect(ordem).toEqual(casos.map((_, i) => `${i}\n`));
    expect(await ler(z, 'output/001')).toBe('r0\n');
  });
  it('aplica limites por linguagem e aumenta o limite de saída quando preciso', async () => {
    const z = await abrir(base({
      limitesPorLinguagem: { py3: { tempo: 5, memoria: 256 } },
      casos: [{ entrada: '1', saida: 'x'.repeat(3 * 1024 * 1024) }],
    }));
    const nums = async (l: string) => [...(await ler(z, `limits/${l}`)).matchAll(/^echo (\d+)$/gm)].map((m) => Number(m[1]));
    expect((await nums('c')).slice(0, 3)).toEqual([1, 1, 512]);
    expect((await nums('py3')).slice(0, 3)).toEqual([5, 1, 256]);
    expect((await nums('py2')).slice(0, 3)).toEqual([5, 1, 256]);
    expect((await nums('c'))[3]).toBeGreaterThan(6 * 1024);
  });
  it('usa o interpretador certo em cada versão do Python', async () => {
    const z = await abrir(base());
    for (const [ext, outro] of [['py2', 'python3'], ['py3', 'python2']] as const)
      for (const d of ['compile', 'run']) {
        const s = await ler(z, `${d}/${ext}`);
        expect(s).toContain(`python${ext.slice(2)}`);
        expect(s).not.toContain(outro);
      }
  });
  it('atende C++ cadastrado como cpp ou como cc, com os mesmos limites', async () => {
    const z = await abrir(base({ limitesPorLinguagem: { cpp: { tempo: 3, memoria: 256 } } }));
    for (const d of ['compile', 'run', 'compare', 'limits'])
      expect(await ler(z, `${d}/cc`)).toBe(await ler(z, `${d}/cpp`));
    expect(await ler(z, 'limits/cc')).toContain('echo 3\n');
  });
  it('recusa problemas com erro', async () => {
    await expect(gerarPacote(base({ casos: [] }))).rejects.toBeInstanceOf(ProblemaInvalido);
  });
});

describe('validar', () => {
  it('aceita um problema correto', () => expect(validar(base())).toEqual({ erros: [], avisos: [] }));
  it.each([
    ['nome com aspas', { nomeCompleto: 'a "b"' }],
    ['nome com (DEL)', { nomeCompleto: 'a(DEL)' }],
    ['nome longo', { nomeCompleto: 'a'.repeat(101) }],
    ['nome curto com acento', { nomeCurto: 'maçã' }],
    ['nome curto do autojudge', { nomeCurto: 'input' }],
    ['nome curto do Java', { nomeCurto: 'class' }],
    ['tempo quebrado', { limites: { tempo: 0.5, memoria: 512 } }],
    ['limite por linguagem inválido', { limitesPorLinguagem: { kt: { tempo: NaN, memoria: 512 } } }],
    ['saída vazia', { casos: [{ entrada: '1', saida: ' \n' }] }],
  ] as [string, Partial<Problema>][])('recusa %s', (_, extra) => expect(validar(base(extra)).erros).toHaveLength(1));
  it('avisa sobre entradas repetidas e falta de enunciado', () => {
    const c = { entrada: '1', saida: '1' };
    expect(validar(base({ enunciado: null, casos: [c, c] })).avisos).toHaveLength(2);
  });
});
