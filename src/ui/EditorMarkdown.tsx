import { useEffect, useRef, useState } from 'react';
import { nomeLivreParaImagem, tipoDaImagem } from '../core/markdown';
import type { Enunciado } from '../core/tipos';
import { bytesDe } from './arquivos';
import { renderizarEnunciado } from './pdf';
import type { Rascunho } from './rascunho';

type Markdown = Extract<Enunciado, { tipo: 'markdown' }>;

interface Props {
  r: Rascunho;
  enunciado: Markdown;
  aoMudar: (mudanca: (e: Markdown) => Partial<Markdown>) => void;
}

export function EditorMarkdown({ r, enunciado, aoMudar }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState('');

  const adicionarImagens = async (arquivos: File[]) => {
    const novas: Record<string, Uint8Array> = {};
    const recusadas: string[] = [];
    for (const a of arquivos) {
      const bytes = await bytesDe(a);
      if (tipoDaImagem(bytes)) novas[nomeLivreParaImagem(a.name, [...Object.keys(enunciado.imagens), ...Object.keys(novas)])] = bytes;
      else recusadas.push(a.name);
    }
    setErro(recusadas.length > 0 ? `Só imagens PNG e JPEG são aceitas: ${recusadas.join(', ')}.` : '');
    const nomes = Object.keys(novas);
    if (nomes.length === 0) return;
    const posicao = area.current?.selectionStart ?? enunciado.texto.length;
    const marcas = nomes.map((n) => `![](${n})`).join('\n\n');
    aoMudar((e) => ({
      texto: `${e.texto.slice(0, posicao)}\n\n${marcas}\n\n${e.texto.slice(posicao)}`,
      imagens: { ...e.imagens, ...novas },
    }));
  };

  return (
    <div className="markdown">
      <div>
        <div className="barra">
          <label htmlFor="texto-markdown">Texto</label>
          <button type="button" onClick={() => campo.current!.click()}>Adicionar imagem</button>
          <input
            ref={campo}
            id="imagens-markdown"
            type="file"
            accept="image/png,image/jpeg"
            multiple
            hidden
            onChange={async (e) => {
              const arquivos = [...e.target.files!];
              e.target.value = '';
              await adicionarImagens(arquivos);
            }}
          />
        </div>
        <textarea ref={area} id="texto-markdown" value={enunciado.texto} onChange={(e) => { const texto = e.target.value; aoMudar(() => ({ texto })); }} />
        <p className="ajuda">
          O título, os limites e os casos marcados como exemplo entram sozinhos. Para expoente e índice, use{' '}
          <code>10&lt;sup&gt;5&lt;/sup&gt;</code> e <code>a&lt;sub&gt;i&lt;/sub&gt;</code>.
        </p>
        {erro && <p className="erro" role="alert">{erro}</p>}
      </div>
      <Previa r={r} />
    </div>
  );
}

function Previa({ r }: { r: Rascunho }) {
  const [url, setUrl] = useState('');
  const [erro, setErro] = useState('');
  const { nomeCompleto, nomeCurto, enunciado, limites, limitesPorLinguagem, casos } = r;
  // Só os exemplos aparecem no PDF; editar os outros casos não precisa refazer a prévia.
  const exemplos = JSON.stringify(casos.filter((c) => c.exemplo));

  useEffect(() => {
    let cancelado = false;
    const espera = setTimeout(async () => {
      try {
        const pdf = await renderizarEnunciado({
          nomeCompleto, nomeCurto, enunciado, limites, limitesPorLinguagem, casos: JSON.parse(exemplos), aceitarDiferencaDeEspacos: false,
        });
        if (cancelado) return;
        setUrl(URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' })));
        setErro('');
      } catch (e) {
        if (!cancelado) setErro(`Não foi possível gerar a prévia: ${e instanceof Error ? e.message : String(e)}`);
      }
    }, 700);
    return () => {
      cancelado = true;
      clearTimeout(espera);
    };
  }, [nomeCompleto, nomeCurto, enunciado, limites, limitesPorLinguagem, exemplos]);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  return (
    <div className="previa">
      <div className="barra">
        <span>Prévia do PDF</span>
        {url && <a href={url} target="_blank" rel="noreferrer">Abrir em outra aba</a>}
      </div>
      {url ? <iframe title="Prévia do PDF" src={`${url}#toolbar=0&navpanes=0&view=FitH`} /> : <p className="vazia">{erro ? '' : 'Gerando a prévia…'}</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
    </div>
  );
}
