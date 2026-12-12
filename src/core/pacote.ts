import JSZip from 'jszip';
import { EXTENSOES, limitesDe, LINGUAGENS, type Limites, type Linguagem, type Problema } from './tipos';
import { validar } from './validar';

import compileC from './templates/compile/c.sh?raw';
import compileCpp from './templates/compile/cpp.sh?raw';
import compileJava from './templates/compile/java.sh?raw';
import compileKt from './templates/compile/kt.sh?raw';
import compilePy2 from './templates/compile/py2.sh?raw';
import compilePy3 from './templates/compile/py3.sh?raw';
import runC from './templates/run/c.sh?raw';
import runCpp from './templates/run/cpp.sh?raw';
import runJava from './templates/run/java.sh?raw';
import runKt from './templates/run/kt.sh?raw';
import runPy2 from './templates/run/py2.sh?raw';
import runPy3 from './templates/run/py3.sh?raw';
import comparePadrao from './templates/compare/padrao.sh?raw';

const COMPILE: Record<Linguagem, string> =
  { c: compileC, cpp: compileCpp, java: compileJava, kt: compileKt, py2: compilePy2, py3: compilePy3 };
const RUN: Record<Linguagem, string> =
  { c: runC, cpp: runCpp, java: runJava, kt: runKt, py2: runPy2, py3: runPy3 };

export class ProblemaInvalido extends Error {
  constructor(readonly erros: string[]) {
    super(erros.join('\n'));
    this.name = 'ProblemaInvalido';
  }
}

/** Identifica, ao reabrir um ZIP, os pacotes gerados com a opção de aceitar espaços. */
export const MARCA_ESPACOS = '# boca-problemas';

export const lf = (texto: string) => texto.replace(/\r\n?/g, '\n');

/** Quebras de linha do Linux e uma quebra no fim, como um programa normalmente imprime. */
export function normalizarTexto(texto: string): string {
  const t = lf(texto.replace(/^\uFEFF/, ''));
  return t === '' || t.endsWith('\n') ? t : t + '\n';
}

export function scriptComparacao(aceitarEspacos: boolean): string {
  const padrao = lf(comparePadrao);
  if (!aceitarEspacos) return padrao;
  const marca = 'diff -q -b "$1" "$2" >/dev/null 2>/dev/null\n';
  if (padrao.split(marca).length !== 2) throw new Error('Script de comparação do BOCA em formato inesperado.');
  return padrao.replace(marca, () =>
    `${MARCA_ESPACOS}: espaços repetidos, no fim da linha e linhas em branco não contam como erro\n` +
    'diff -q -b -B "$1" "$2" >/dev/null 2>/dev/null\n' +
    'if [ "$?" == "0" ]; then\n' +
    '  echo "Files match (differences in white spaces accepted)"\n' +
    '  exit 4\n' +
    'fi\n' + marca);
}

function scriptLimites(l: Limites, saidaKB: number): string {
  return `#!/bin/bash
# tempo limite (segundos)
echo ${l.tempo}
# numero de repeticoes
echo 1
# memoria (MB)
echo ${l.memoria}
# tamanho maximo da saida (KB)
echo ${saidaKB}
exit 0
`;
}

/** Monta o ZIP no formato de problema do BOCA. Lança ProblemaInvalido se houver erros. */
export async function gerarPacote(p: Problema): Promise<Uint8Array> {
  const { erros } = validar(p);
  if (erros.length > 0) throw new ProblemaInvalido(erros);

  const zip = new JSZip();
  const texto = (caminho: string, conteudo: string, executavel = false) =>
    zip.file(caminho, conteudo, { createFolders: false, unixPermissions: executavel ? 0o755 : 0o644 });

  const casos = p.casos.map((c) => ({ entrada: normalizarTexto(c.entrada), saida: normalizarTexto(c.saida) }));
  const maiorSaida = Math.max(...casos.map((c) => new TextEncoder().encode(c.saida).length));
  const saidaKB = Math.max(1024, Math.ceil((2 * maiorSaida) / 1024) + 10);

  const comparar = scriptComparacao(p.aceitarDiferencaDeEspacos);
  for (const l of LINGUAGENS) {
    const limites = scriptLimites(limitesDe(p, l), saidaKB);
    for (const ext of EXTENSOES[l]) {
      texto(`compile/${ext}`, lf(COMPILE[l]), true);
      texto(`run/${ext}`, lf(RUN[l]), true);
      texto(`compare/${ext}`, comparar, true);
      texto(`limits/${ext}`, limites, true);
    }
  }

  // Com aspas: sem elas, caracteres como "(" e "!" invalidam o arquivo para o PHP.
  let info = `basename="${p.nomeCurto}"\nfullname="${p.nomeCompleto.trim()}"\n`;
  if (p.enunciado) {
    const arquivo = `${p.nomeCurto}.${p.enunciado.extensao}`;
    info += `descfile="${arquivo}"\n`;
    zip.file(`description/${arquivo}`, p.enunciado.conteudo, { createFolders: false, unixPermissions: 0o644 });
  }
  texto('description/problem.info', info);

  // O BOCA ordena os casos como texto, então os números precisam de zeros à esquerda.
  const digitos = Math.max(2, String(casos.length).length);
  casos.forEach((c, i) => {
    const nome = String(i + 1).padStart(digitos, '0');
    texto(`input/${nome}`, c.entrada);
    texto(`output/${nome}`, c.saida);
  });

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', platform: 'UNIX' });
}
