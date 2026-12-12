import JSZip from 'jszip';
import { useEffect, useRef, useState } from 'react';
import { importarPacote } from '../core/importar';
import { gerarPacote } from '../core/pacote';
import { arquivosSoltos, baixar, bytesDe } from './arquivos';
import { Formulario } from './Formulario';
import { renderizarEnunciado } from './pdf';
import { conferir, letra, novoRascunho, type Rascunho } from './rascunho';

interface Mensagem {
  erro: boolean;
  texto: string;
}

export function App() {
  const [lista, setLista] = useState<Rascunho[]>(() => [novoRascunho()]);
  const [ativoId, setAtivoId] = useState(() => lista[0]!.id);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const campoZip = useRef<HTMLInputElement>(null);

  const ativo = lista.find((r) => r.id === ativoId) ?? lista[0]!;
  const haAlteracoes = lista.some((r) => r.alterado);

  useEffect(() => {
    if (!haAlteracoes) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [haAlteracoes]);

  // Um arquivo solto fora das áreas certas faria o navegador sair da página.
  useEffect(() => {
    const impedir = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragover', impedir);
    window.addEventListener('drop', impedir);
    return () => {
      window.removeEventListener('dragover', impedir);
      window.removeEventListener('drop', impedir);
    };
  }, []);

  const alterar = (id: number, mudanca: (r: Rascunho) => Partial<Rascunho>) => {
    setMensagem(null);
    setLista((l) => l.map((r) => (r.id === id ? { ...r, alterado: true, ...mudanca(r) } : r)));
  };

  const adicionar = () => {
    const r = novoRascunho();
    setLista((l) => [...l, r]);
    setAtivoId(r.id);
    setMensagem(null);
  };

  const remover = (r: Rascunho) => {
    const pergunta = `Remover "${r.nomeCompleto || 'Sem nome'}" da lista? As alterações não baixadas serão perdidas.`;
    if (r.alterado && !confirm(pergunta)) return;
    const posicao = lista.indexOf(r);
    const resto = lista.filter((o) => o.id !== r.id);
    const nova = resto.length > 0 ? resto : [novoRascunho()];
    setLista(nova);
    if (ativo.id === r.id) setAtivoId(nova[Math.min(posicao, nova.length - 1)]!.id);
    setMensagem(null);
  };

  const abrirZips = async (arquivos: File[]) => {
    const novos: Rascunho[] = [];
    const falhas: string[] = [];
    for (const a of arquivos) {
      try {
        const { problema, avisos } = await importarPacote(await bytesDe(a));
        novos.push(novoRascunho(problema, avisos));
      } catch (e) {
        falhas.push(`${a.name}: ${e instanceof Error ? e.message : 'não foi possível abrir.'}`);
      }
    }
    if (novos.length > 0) {
      // O problema em branco do início não precisa continuar na lista.
      setLista((l) => [...l.filter((r) => l.length > 1 || r.alterado || r.nomeCurto !== ''), ...novos]);
      setAtivoId(novos[0]!.id);
    }
    setMensagem(falhas.length > 0 ? { erro: true, texto: falhas.join('\n') } : null);
  };

  const gerar = async (alvos: Rascunho[], acao: (pacotes: Uint8Array[]) => Promise<string> | string) => {
    const comErro = alvos.filter((r) => conferir(r, lista).erros.length > 0);
    if (comErro.length > 0) {
      if (!comErro.some((r) => r.id === ativo.id)) setAtivoId(comErro[0]!.id);
      const nomes = comErro.map((r) => `${letra(lista.indexOf(r))} (${r.nomeCompleto || 'sem nome'})`);
      setMensagem({ erro: true, texto: `Corrija antes de baixar: ${nomes.join(', ')}.` });
      return;
    }
    setOcupado(true);
    try {
      const pacotes: Uint8Array[] = [];
      for (const r of alvos) pacotes.push(await gerarPacote(r, renderizarEnunciado));
      const texto = await acao(pacotes);
      // Só marca como baixado o que não mudou enquanto o ZIP era gerado.
      setLista((l) => l.map((r) => (alvos.includes(r) ? { ...r, alterado: false } : r)));
      setMensagem({ erro: false, texto });
    } catch (e) {
      setMensagem({ erro: true, texto: `Não foi possível gerar o ZIP: ${e instanceof Error ? e.message : String(e)}` });
    } finally {
      setOcupado(false);
    }
  };

  const baixarUm = () => gerar([ativo], ([zip]) => {
    baixar(`${ativo.nomeCurto}.zip`, zip!);
    return `${ativo.nomeCurto}.zip gerado.`;
  });

  const baixarTodos = () => gerar(lista, async (pacotes) => {
    const tudo = new JSZip();
    lista.forEach((r, i) => tudo.file(`${letra(i)}_${r.nomeCurto}.zip`, pacotes[i]!));
    baixar('problemas.zip', await tudo.generateAsync({ type: 'uint8array' }));
    return 'problemas.zip gerado. Extraia-o e cadastre no BOCA cada ZIP que está dentro dele.';
  });

  return (
    <div className="pagina">
      <aside
        className="lateral"
        onDrop={async (e) => {
          e.preventDefault();
          const soltos = await arquivosSoltos(e.dataTransfer);
          if (soltos.length > 0) await abrirZips(soltos.map((s) => s.arquivo));
        }}
      >
        <h1>Problemas para o BOCA</h1>
        <nav aria-label="Problemas">
          <ol>
            {lista.map((r, i) => (
              <li key={r.id} className={r.id === ativo.id ? 'ativo' : ''}>
                <button
                  type="button"
                  className="item"
                  aria-current={r.id === ativo.id ? 'true' : undefined}
                  onClick={() => { setAtivoId(r.id); setMensagem(null); }}
                >
                  <span className="letra">{letra(i)}</span>
                  <span className="rotulo">
                    <span className="nome">{r.nomeCompleto || 'Sem nome'}</span>
                    <small>
                      {conferir(r, lista).erros.length > 0 ? 'Incompleto' : r.alterado ? 'Pronto para baixar' : 'Sem alterações'}
                    </small>
                  </span>
                </button>
                <button type="button" className="fechar" aria-label={`Remover ${r.nomeCompleto || 'problema sem nome'}`} onClick={() => remover(r)}>
                  ×
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div className="acoes-lista">
          <button type="button" onClick={adicionar}>Novo problema</button>
          <button type="button" onClick={() => campoZip.current!.click()}>Abrir ZIP</button>
          <input
            ref={campoZip}
            id="abrir-zip"
            type="file"
            accept=".zip"
            multiple
            hidden
            onChange={async (e) => {
              const arquivos = [...e.target.files!];
              e.target.value = '';
              await abrirZips(arquivos);
            }}
          />
          {lista.length > 1 && <button type="button" disabled={ocupado} onClick={baixarTodos}>Baixar todos</button>}
        </div>
        <p className="nota">Nada é enviado nem salvo. Para continuar outro dia, baixe o ZIP e abra-o aqui de novo.</p>
      </aside>

      <main>
        <Formulario key={ativo.id} r={ativo} alterar={(m) => alterar(ativo.id, m)} />
        <Rodape resultado={conferir(ativo, lista)} mensagem={mensagem} ocupado={ocupado} baixar={baixarUm} />
      </main>
    </div>
  );
}

function Rodape({ resultado: { erros, avisos }, mensagem, ocupado, baixar }: {
  resultado: { erros: string[]; avisos: string[] };
  mensagem: Mensagem | null;
  ocupado: boolean;
  baixar: () => void;
}) {
  return (
    <section className="rodape" aria-label="Conferência e download">
      <div className="conferencia">
        <p role="status" className={mensagem?.erro ? 'mensagem erro' : 'mensagem'}>{mensagem?.texto}</p>
        {erros.length > 0 && <><h2>Falta corrigir</h2><ul>{erros.map((e) => <li key={e}>{e}</li>)}</ul></>}
        {avisos.length > 0 && <><h2>Vale conferir</h2><ul>{avisos.map((a) => <li key={a}>{a}</li>)}</ul></>}
        {erros.length === 0 && avisos.length === 0 && !mensagem && <p>Tudo certo para baixar.</p>}
      </div>
      <button type="button" className="principal" disabled={ocupado} onClick={baixar}>
        {ocupado ? 'Gerando…' : 'Baixar ZIP'}
      </button>
    </section>
  );
}
