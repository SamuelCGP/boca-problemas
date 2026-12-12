import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { decodificar, parear, sugerirNomeCurto } from '../core/nomes';
import { limitesDe, LINGUAGENS, NOMES_DAS_LINGUAGENS, type CasoDeTeste, type Limites, type Linguagem } from '../core/tipos';
import { arquivosSoltos, bytesDe, tamanho, type ArquivoSolto } from './arquivos';
import { EditorMarkdown } from './EditorMarkdown';
import type { Rascunho } from './rascunho';

interface Props {
  r: Rascunho;
  alterar: (mudanca: (r: Rascunho) => Partial<Rascunho>) => void;
}

export function Formulario({ r, alterar }: Props) {
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <Recados textos={r.recados} dispensar={() => alterar((x) => ({ recados: [], alterado: x.alterado }))} />
      <Dados r={r} alterar={alterar} />
      <Enunciado r={r} alterar={alterar} />
      <LimitesDoProblema r={r} alterar={alterar} />
      <Casos r={r} alterar={alterar} />
    </form>
  );
}

function Recados({ textos, dispensar }: { textos: string[]; dispensar: () => void }) {
  if (textos.length === 0) return null;
  return (
    <div className="recados" role="status">
      <ul>{textos.map((t, i) => <li key={i}>{t}</li>)}</ul>
      <button type="button" onClick={dispensar}>Dispensar</button>
    </div>
  );
}

function Dados({ r, alterar }: Props) {
  return (
    <section>
      <h2>Dados</h2>
      <div className="linha">
        <label className="cresce">
          Nome completo
          <input
            type="text"
            value={r.nomeCompleto}
            placeholder="Soma de dois números"
            onChange={(e) => {
              const v = e.target.value;
              alterar((x) => ({ nomeCompleto: v, ...(x.curtoEditado ? {} : { nomeCurto: sugerirNomeCurto(v) }) }));
            }}
          />
        </label>
        <label className="cresce">
          Nome curto
          <input
            type="text"
            className="mono"
            value={r.nomeCurto}
            placeholder="soma"
            spellCheck={false}
            aria-describedby="ajuda-curto"
            onChange={(e) => {
              const v = e.target.value;
              alterar(() => ({ nomeCurto: v, curtoEditado: v !== '' }));
            }}
          />
        </label>
      </div>
      <p className="ajuda" id="ajuda-curto">
        Em Java, a classe principal precisa ter o nome curto. Avise os alunos no enunciado.
      </p>
    </section>
  );
}

const MODELO_MARKDOWN = '\n\n## Entrada\n\n\n\n## Saída\n\n';

function Enunciado({ r, alterar }: Props) {
  const { enunciado } = r;
  const emMarkdown = enunciado?.tipo === 'markdown';
  const trocar = (markdown: boolean) => {
    if (markdown === emMarkdown) return;
    alterar((x) => ({
      enunciado: x.outroEnunciado ?? (markdown ? { tipo: 'markdown', texto: MODELO_MARKDOWN, imagens: {} } : null),
      outroEnunciado: x.enunciado,
    }));
  };
  return (
    <section>
      <h2>Enunciado</h2>
      <div className="opcoes" role="radiogroup" aria-label="Tipo de enunciado">
        <label><input type="radio" name="tipo-enunciado" checked={!emMarkdown} onChange={() => trocar(false)} />Anexar PDF</label>
        <label><input type="radio" name="tipo-enunciado" checked={emMarkdown} onChange={() => trocar(true)} />Escrever em Markdown</label>
      </div>
      {emMarkdown ? (
        <EditorMarkdown
          r={r}
          enunciado={enunciado}
          aoMudar={(m) => alterar((x) => (x.enunciado?.tipo === 'markdown' ? { enunciado: { ...x.enunciado, ...m(x.enunciado) } } : {}))}
        />
      ) : (
        <AnexoPdf enunciado={enunciado} alterar={alterar} />
      )}
    </section>
  );
}

function AnexoPdf({ enunciado, alterar }: { enunciado: Extract<Rascunho['enunciado'], { tipo: 'arquivo' }> | null; alterar: Props['alterar'] }) {
  const campo = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState('');
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (enunciado?.extensao !== 'pdf') {
      setUrl('');
      return;
    }
    const u = URL.createObjectURL(new Blob([enunciado.conteudo as BlobPart], { type: 'application/pdf' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [enunciado]);

  const usar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    const conteudo = await bytesDe(arquivo);
    if (decodificar(conteudo.slice(0, 5)) !== '%PDF-') {
      setErro(`${arquivo.name} não é um PDF.`);
      return;
    }
    setErro('');
    alterar(() => ({ enunciado: { tipo: 'arquivo', extensao: 'pdf', conteudo } }));
  };

  return (
    <>
      <Solta aoSoltar={(a) => usar(a[0]?.arquivo)}>
        {enunciado ? (
          <span>
            {enunciado.extensao.toUpperCase()} anexado, {tamanho(enunciado.conteudo.length)}.{' '}
            {url && <a href={url} target="_blank" rel="noreferrer">Ver PDF</a>}
          </span>
        ) : (
          <span>Arraste o PDF para cá ou escolha o arquivo.</span>
        )}
        <span className="botoes">
          <button type="button" onClick={() => campo.current!.click()}>{enunciado ? 'Trocar PDF' : 'Escolher PDF'}</button>
          {enunciado && <button type="button" onClick={() => alterar(() => ({ enunciado: null }))}>Remover</button>}
        </span>
        <input
          ref={campo}
          id="anexar-pdf"
          type="file"
          accept=".pdf,application/pdf"
          hidden
          onChange={async (e) => {
            const arquivo = e.target.files![0];
            await usar(arquivo);
            if (campo.current) campo.current.value = '';
          }}
        />
      </Solta>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </>
  );
}

function CampoNumero({ valor, aoMudar, rotulo, sugestao, oculto }: {
  valor: number | undefined;
  aoMudar: (v: number | undefined) => void;
  rotulo: string;
  sugestao?: number;
  oculto?: boolean;
}) {
  return (
    <label>
      {oculto ? <span className="so-leitor">{rotulo}</span> : rotulo}
      <input
        type="number"
        min={1}
        step={1}
        value={valor === undefined || Number.isNaN(valor) ? '' : valor}
        placeholder={sugestao?.toString()}
        onChange={(e) => aoMudar(e.target.value === '' ? undefined : e.target.valueAsNumber)}
      />
    </label>
  );
}

function LimitesDoProblema({ r, alterar }: Props) {
  const geral = (campo: keyof Limites) => (v: number | undefined) =>
    alterar((x) => ({ limites: { ...x.limites, [campo]: v ?? NaN } }));

  const daLinguagem = (l: Linguagem, campo: keyof Limites) => (v: number | undefined) =>
    alterar((x) => {
      const proprio: Partial<Limites> = { ...x.limitesPorLinguagem?.[l] };
      if (v === undefined) delete proprio[campo];
      else proprio[campo] = v;
      const todos = { ...x.limitesPorLinguagem };
      if (Object.keys(proprio).length > 0) todos[l] = proprio;
      else delete todos[l];
      return { limitesPorLinguagem: todos };
    });

  const ajustadas = LINGUAGENS.filter((l) => r.limitesPorLinguagem?.[l]);
  const [aberto, setAberto] = useState(ajustadas.length > 0);
  // Python 2 segue o Python 3; só aparece se veio de um ZIP com valor próprio.
  const visiveis = LINGUAGENS.filter((l) => l !== 'py2' || r.limitesPorLinguagem?.py2);
  const numero = (n: number) => (Number.isNaN(n) ? undefined : n);

  return (
    <section>
      <h2>Limites</h2>
      <div className="linha">
        <CampoNumero rotulo="Tempo (segundos)" valor={r.limites.tempo} aoMudar={geral('tempo')} />
        <CampoNumero rotulo="Memória (MB)" valor={r.limites.memoria} aoMudar={geral('memoria')} />
      </div>
      <details open={aberto} onToggle={(e) => setAberto(e.currentTarget.open)}>
        <summary>
          Ajustar por linguagem{ajustadas.length > 0 && ` (${ajustadas.map((l) => NOMES_DAS_LINGUAGENS[l]).join(', ')})`}
        </summary>
        <table>
          <thead>
            <tr><th scope="col">Linguagem</th><th scope="col">Tempo (segundos)</th><th scope="col">Memória (MB)</th></tr>
          </thead>
          <tbody>
            {visiveis.map((l) => {
              const nome = NOMES_DAS_LINGUAGENS[l];
              const proprio = r.limitesPorLinguagem?.[l];
              const herdado = limitesDe({ limites: r.limites, limitesPorLinguagem: { ...r.limitesPorLinguagem, [l]: undefined } }, l);
              return (
                <tr key={l}>
                  <th scope="row">{nome}</th>
                  <td><CampoNumero oculto rotulo={`Tempo de ${nome}`} sugestao={numero(herdado.tempo)} valor={proprio?.tempo} aoMudar={daLinguagem(l, 'tempo')} /></td>
                  <td><CampoNumero oculto rotulo={`Memória de ${nome}`} sugestao={numero(herdado.memoria)} valor={proprio?.memoria} aoMudar={daLinguagem(l, 'memoria')} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="ajuda">Deixe em branco para usar o limite geral.</p>
      </details>
    </section>
  );
}

const emBranco = (c: CasoDeTeste) => c.entrada === '' && c.saida === '';

function Casos({ r, alterar }: Props) {
  const campo = useRef<HTMLInputElement>(null);

  const adicionarArquivos = async (soltos: ArquivoSolto[]) => {
    if (soltos.length === 0) return;
    const textos = await Promise.all(
      soltos.map(async (s) => ({ caminho: s.caminho, texto: decodificar(await bytesDe(s.arquivo)) })),
    );
    const { casos, problemas } = parear(textos);
    const recado = casos.length === 1 ? '1 caso adicionado.' : `${casos.length} casos adicionados.`;
    alterar((x) => ({
      casos: casos.length > 0 ? [...x.casos.filter((c) => !emBranco(c)), ...casos] : x.casos,
      recadosDosCasos: [recado, ...problemas],
      alterado: x.alterado || casos.length > 0,
    }));
  };

  const mudar = (i: number, m: Partial<CasoDeTeste>) =>
    alterar((x) => ({ casos: x.casos.map((c, j) => (j === i ? { ...c, ...m } : c)) }));

  return (
    <section>
      <h2>Casos de teste <span className="contagem">{r.casos.length}</span></h2>
      <Solta aoSoltar={adicionarArquivos}>
        <span>
          Arraste arquivos ou pastas com as entradas e saídas. Os pares são ligados pelo nome: <code>1.in</code> e{' '}
          <code>1.out</code>, <code>entrada1.txt</code> e <code>saida1.txt</code>, ou pastas <code>input</code> e <code>output</code>.
        </span>
        <span className="botoes">
          <button type="button" onClick={() => campo.current!.click()}>Escolher arquivos</button>
        </span>
        <input
          ref={campo}
          id="arquivos-casos"
          type="file"
          multiple
          hidden
          onChange={async (e) => {
            const arquivos = [...e.target.files!];
            e.target.value = '';
            await adicionarArquivos(arquivos.map((arquivo) => ({ caminho: arquivo.name, arquivo })));
          }}
        />
      </Solta>
      <Recados textos={r.recadosDosCasos} dispensar={() => alterar((x) => ({ recadosDosCasos: [], alterado: x.alterado }))} />
      <label className="marcar">
        <input
          type="checkbox"
          checked={r.aceitarDiferencaDeEspacos}
          onChange={(e) => {
            const v = e.target.checked;
            alterar(() => ({ aceitarDiferencaDeEspacos: v }));
          }}
        />
        Aceitar espaços e linhas em branco a mais
      </label>
      <p className="ajuda">Desmarcado, essa diferença recebe “Presentation error”.</p>
      <ol className="casos">
        {r.casos.map((c, i) => (
          <li key={i}>
            <div className="cabecalho-caso">
              <h3>Caso {i + 1}</h3>
              {r.enunciado?.tipo === 'markdown' && (
                <label>
                  <input
                    type="checkbox"
                    checked={c.exemplo ?? false}
                    aria-label={`Mostrar o caso ${i + 1} no enunciado`}
                    onChange={(e) => mudar(i, { exemplo: e.target.checked })}
                  />
                  Mostrar no enunciado
                </label>
              )}
              <button
                type="button"
                aria-label={`Remover caso ${i + 1}`}
                onClick={() => alterar((x) => ({ casos: x.casos.filter((_, j) => j !== i) }))}
              >
                Remover
              </button>
            </div>
            <div className="par">
              <Texto rotulo="Entrada" descricao={`Entrada do caso ${i + 1}`} valor={c.entrada} aoMudar={(v) => mudar(i, { entrada: v })} />
              <Texto rotulo="Saída" descricao={`Saída do caso ${i + 1}`} valor={c.saida} aoMudar={(v) => mudar(i, { saida: v })} />
            </div>
          </li>
        ))}
      </ol>
      <button type="button" onClick={() => alterar((x) => ({ casos: [...x.casos, { entrada: '', saida: '' }] }))}>
        Adicionar caso
      </button>
    </section>
  );
}

const TEXTO_GRANDE = 50_000;

function Texto({ rotulo, descricao, valor, aoMudar }: {
  rotulo: string;
  descricao: string;
  valor: string;
  aoMudar: (v: string) => void;
}) {
  // Textos enormes travam a página se ficarem em um campo editável.
  if (valor.length > TEXTO_GRANDE) {
    return (
      <div className="campo-texto">
        {rotulo}: {tamanho(new Blob([valor]).size)}, só o começo aparece aqui
        <pre tabIndex={0} aria-label={descricao}>{valor.slice(0, 1000)}…</pre>
      </div>
    );
  }
  return (
    <label className="campo-texto">
      {rotulo}
      <textarea
        aria-label={descricao}
        rows={Math.min(12, Math.max(3, valor.split('\n').length))}
        value={valor}
        spellCheck={false}
        wrap="off"
        onChange={(e) => aoMudar(e.target.value)}
      />
    </label>
  );
}

function Solta({ aoSoltar, children }: { aoSoltar: (a: ArquivoSolto[]) => void | Promise<void>; children: ReactNode }) {
  const [sobre, setSobre] = useState(false);
  return (
    <div
      className={sobre ? 'solta sobre' : 'solta'}
      onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
      onDragLeave={(e: DragEvent<HTMLDivElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(false);
      }}
      onDrop={async (e) => {
        e.preventDefault();
        setSobre(false);
        await aoSoltar(await arquivosSoltos(e.dataTransfer));
      }}
    >
      {children}
    </div>
  );
}
