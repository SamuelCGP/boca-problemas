export interface ArquivoSolto {
  caminho: string;
  arquivo: File;
}

async function percorrer(entrada: FileSystemEntry, saida: ArquivoSolto[]): Promise<void> {
  if (entrada.isFile) {
    const arquivo = await new Promise<File>((ok, erro) => (entrada as FileSystemFileEntry).file(ok, erro));
    saida.push({ caminho: entrada.fullPath.replace(/^\//, ''), arquivo });
    return;
  }
  const leitor = (entrada as FileSystemDirectoryEntry).createReader();
  for (;;) {
    // readEntries devolve a pasta em partes; a lista vazia marca o fim.
    const parte = await new Promise<FileSystemEntry[]>((ok, erro) => leitor.readEntries(ok, erro));
    if (parte.length === 0) return;
    for (const e of parte) await percorrer(e, saida);
  }
}

/** Arquivos soltos na página, entrando nas pastas. */
export async function arquivosSoltos(dados: DataTransfer): Promise<ArquivoSolto[]> {
  // Lidas antes de qualquer await: depois do evento, o navegador as descarta.
  const entradas = [...dados.items].map((i) => i.webkitGetAsEntry?.()).filter((e) => e != null);
  if (entradas.length === 0) return [...dados.files].map((arquivo) => ({ caminho: arquivo.name, arquivo }));
  const saida: ArquivoSolto[] = [];
  for (const e of entradas) await percorrer(e, saida);
  return saida;
}

export const bytesDe = async (a: Blob): Promise<Uint8Array> => new Uint8Array(await a.arrayBuffer());

export function baixar(nome: string, conteudo: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([conteudo as BlobPart], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function tamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  const [n, unidade] = kb < 1024 ? [kb, 'KB'] : [kb / 1024, 'MB'];
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${unidade}`;
}
