import negrito from 'dejavu-fonts-ttf/ttf/DejaVuSansCondensed-Bold.ttf?url';
import negritoItalico from 'dejavu-fonts-ttf/ttf/DejaVuSansCondensed-BoldOblique.ttf?url';
import italico from 'dejavu-fonts-ttf/ttf/DejaVuSansCondensed-Oblique.ttf?url';
import normal from 'dejavu-fonts-ttf/ttf/DejaVuSansCondensed.ttf?url';
import mono from 'dejavu-fonts-ttf/ttf/DejaVuSansMono.ttf?url';
import type { Fontes } from '../core/pdf';
import type { Problema } from '../core/tipos';

async function preparar() {
  const baixar = async (url: string) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error('não foi possível carregar as fontes do PDF. Verifique a conexão.');
    return new Uint8Array(await r.arrayBuffer());
  };
  const [{ gerarPdf }, ...f] = await Promise.all([
    import('../core/pdf'), baixar(normal), baixar(negrito), baixar(italico), baixar(negritoItalico), baixar(mono),
  ]);
  const fontes: Fontes = { normal: f[0]!, negrito: f[1]!, italico: f[2]!, negritoItalico: f[3]!, mono: f[4]! };
  return (p: Problema) => gerarPdf(p, fontes);
}

let pronto: ReturnType<typeof preparar> | null = null;

/** O gerador e as fontes (cerca de 4 MB) só são carregados por quem usa Markdown. */
export async function renderizarEnunciado(p: Problema): Promise<Uint8Array> {
  pronto ??= preparar();
  try {
    return await (await pronto)(p);
  } catch (e) {
    pronto = null; // permite tentar de novo se a falha foi de rede
    throw e;
  }
}
