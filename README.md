# boca-problemas

Gera pacotes de problemas (ZIP) para o [BOCA](https://github.com/cassiopc/boca), sem precisar
montar pastas e scripts à mão. Tudo roda no navegador; nada é enviado a um servidor.

Dá para montar vários problemas, anexar o enunciado em PDF ou escrevê-lo em Markdown, adicionar
casos de teste em lote e reabrir ZIPs prontos.

No ar em <https://boca-problemas.web.app>.

```bash
npm install
npm run dev        # abre o app em http://localhost:5173
npm run build      # gera dist/
npm test           # testes do gerador
npm run typecheck
npm run exemplo    # cria saida/soma.zip
```

## Testar o pacote em um BOCA

1. Em uma prova de teste, cadastre `saida/soma.zip` na tela **Problems** do admin.
2. Como time, envie as soluções de `exemplos/soma/certas` (esperado: YES) e de
   `exemplos/soma/erradas` (esperado: Wrong answer, 1 de 5 testes no BOCA-CM).

## Publicar

```bash
firebase deploy --only hosting
```

O comando roda os testes, gera `dist/` e publica. O projeto usado fica em `.firebaserc`. O
`firebase.json` também define uma política de segurança que impede a página de se conectar a
outros sites; se um dia o app precisar disso, ajuste o `Content-Security-Policy`.

## Enunciado em Markdown

O app converte o texto em PDF e guarda o original no ZIP (`description/*.md`, `imagens/` e
`boca-problemas.json`), para poder reabri-lo. O BOCA ignora esses arquivos extras. Fórmulas em
LaTeX não são suportadas. As fontes do PDF são as DejaVu, que podem ser redistribuídas.

## Origem dos scripts

Os arquivos de `src/core/templates` vêm de `doc/problemexamples/problemtemplate` do BOCA, sem
alterações. Por isso este projeto usa a mesma licença, GPLv3 (veja `LICENSE`).
