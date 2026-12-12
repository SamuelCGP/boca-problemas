import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { importarPacote } from './importar';
import { classificar, decodificar, parear, sugerirNomeCurto } from './nomes';
import { gerarPacote } from './pacote';
import type { Problema } from './tipos';

const problema: Problema = {
  nomeCompleto: "Caixa d'água (fácil)!",
  nomeCurto: 'caixa',
  enunciado: { tipo: 'arquivo', extensao: 'pdf', conteudo: new Uint8Array([37, 80, 0, 255]) },
  limites: { tempo: 2, memoria: 512 },
  limitesPorLinguagem: { java: { tempo: 4 }, kt: { tempo: 6, memoria: 1024 } },
  casos: Array.from({ length: 12 }, (_, i) => ({ entrada: `${i}\n`, saida: `r${i}\n` })),
  aceitarDiferencaDeEspacos: true,
};

describe('importarPacote', () => {
  it('reabre sem perdas um pacote gerado aqui', async () => {
    expect(await importarPacote(await gerarPacote(problema))).toEqual({ problema, avisos: [] });
  });
  it('reabre o enunciado em Markdown com imagens e exemplos', async () => {
    const p: Problema = {
      ...problema,
      enunciado: { tipo: 'markdown', texto: 'Olá ![](fig.png)\n', imagens: { 'fig.png': new Uint8Array([1, 2, 255]) } },
      casos: problema.casos.map((c, i) => (i === 1 ? { ...c, exemplo: true } : c)),
    };
    const zip = await gerarPacote(p, async () => new Uint8Array([37, 80]));
    expect(await importarPacote(zip)).toEqual({ problema: p, avisos: [] });
    expect([...await (await JSZip.loadAsync(zip)).file('description/caixa.pdf')!.async('uint8array')]).toEqual([37, 80]);
  });
  it('aceita o conteúdo dentro de uma pasta e avisa sobre o que não dá para manter', async () => {
    const z = new JSZip();
    z.file('p/description/problem.info', 'basename=x\r\nfullname=Nome X\r\n');
    z.file('p/input/a', '1');
    z.file('p/input/b.link', '/tmp/b');
    z.file('p/limits/c', '#!/bin/bash\necho $(calcula)\n');
    z.file('p/compare/c', '#!/bin/bash\nexit 4\n');
    const r = await importarPacote(await z.generateAsync({ type: 'uint8array' }));
    expect(r.problema).toMatchObject({ nomeCurto: 'x', nomeCompleto: 'Nome X', casos: [{ entrada: '1', saida: '' }] });
    expect(r.avisos).toHaveLength(4);
  });
  it('recusa o que não é pacote do BOCA', async () => {
    await expect(importarPacote(new Uint8Array([1, 2]))).rejects.toThrow('ZIP válido');
    await expect(importarPacote(await new JSZip().file('a', 'b').generateAsync({ type: 'uint8array' }))).rejects.toThrow('problem.info');
  });
});

describe('arquivos em lote', () => {
  it.each([
    ['1.in', 'entrada', '1'], ['1.out', 'saida', '1'], ['caso.sol', 'saida', 'caso'],
    ['input/file1', 'entrada', 'file1'], ['x/output/file1.txt', 'saida', 'file1'],
    ['entrada1.txt', 'entrada', '1'], ['Saída_02.txt', 'saida', '02'], ['1-entrada.txt', 'entrada', '1'],
    ['entrada1.in', 'entrada', '1'], ['in1', 'entrada', '1'], ['input.txt', 'entrada', ''], ['1.in.txt', 'entrada', '1'],
  ])('%s é %s do caso "%s"', (c, lado, chave) => expect(classificar(c)).toEqual({ lado, chave }));
  it.each(['inverno.txt', 'outro.txt', 'leia-me.md'])('%s não é classificado', (c) => expect(classificar(c)).toBeNull());
  it('pareia em ordem numérica e diz o que ficou de fora', () => {
    const a = (caminho: string) => ({ caminho, texto: caminho });
    const r = parear(['10.in', '2.in', '2.out', '10.out', '3.in', 'x.md', 'a/2.in'].map(a));
    expect(r.casos).toEqual([{ entrada: '2.in', saida: '2.out' }, { entrada: '10.in', saida: '10.out' }]);
    expect(r.problemas).toHaveLength(3);
  });
  it('lê arquivos em Latin-1', () => {
    expect(decodificar(new Uint8Array([0x6e, 0xfa]))).toBe('nú');
    expect(decodificar(new TextEncoder().encode('nú'))).toBe('nú');
  });
});

it('sugere nomes curtos válidos', () => {
  expect(sugerirNomeCurto('Soma de dois números!')).toBe('soma_de_dois_numeros');
  expect(sugerirNomeCurto('3 porquinhos')).toBe('p_3_porquinhos');
  expect(sugerirNomeCurto('  ')).toBe('');
});
