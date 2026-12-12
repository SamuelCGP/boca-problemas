// Gera saida/soma.zip, um problema pequeno para testar o pacote em um BOCA de verdade.
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

function pdfSimples(linhas) {
  const texto = linhas.map((l) => `(${l.replace(/[\\()]/g, '\\$&')}) Tj T*`).join('\n');
  const fluxo = `BT /F1 12 Tf 18 TL 60 780 Td\n${texto}\nET`;
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const pos = objetos.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}`;
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, 'latin1'));
}

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { gerarPacote } = await vite.ssrLoadModule('/src/core/pacote.ts');
  const pares = [[2, 3], [7, 0], [-5, 5], [100, 250], [1000000000, 1000000000]];
  const zip = await gerarPacote({
    nomeCompleto: 'Soma de dois números (teste)',
    nomeCurto: 'soma',
    enunciado: {
      tipo: 'arquivo',
      extensao: 'pdf',
      conteudo: pdfSimples(['Soma de dois números (teste)', '', 'Leia dois inteiros A e B e imprima A + B.', '',
        'Entrada: 2 3', 'Saída: 5', '', 'Em Java, a classe principal deve se chamar soma.']),
    },
    limites: { tempo: 2, memoria: 512 },
    limitesPorLinguagem: { java: { tempo: 4, memoria: 512 }, kt: { tempo: 6, memoria: 1024 }, py2: { tempo: 4, memoria: 512 }, py3: { tempo: 4, memoria: 512 } },
    casos: pares.map(([a, b]) => ({ entrada: `${a} ${b}\n`, saida: `${a + b}\n` })),
    aceitarDiferencaDeEspacos: false,
  });
  await mkdir('saida', { recursive: true });
  await writeFile('saida/soma.zip', zip);
  console.log(`saida/soma.zip (${zip.length} bytes)`);
} finally {
  await vite.close();
}
