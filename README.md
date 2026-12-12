# boca-problemas

Gera pacotes de problemas (ZIP) para o [BOCA](https://github.com/cassiopc/boca), sem precisar
montar pastas e scripts à mão. Tudo roda no navegador; nada é enviado a um servidor.

Já dá para montar vários problemas, anexar o enunciado em PDF, adicionar casos de teste em lote e
reabrir ZIPs prontos. Falta escrever o enunciado em Markdown e publicar no Firebase Hosting.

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

## Origem dos scripts

Os arquivos de `src/core/templates` vêm de `doc/problemexamples/problemtemplate` do BOCA, sem
alterações. Por isso este projeto usa a mesma licença, GPLv3 (veja `LICENSE`).
