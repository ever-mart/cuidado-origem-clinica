# Ambiente de testes: nexxiva.com.br/aplicativos/dev/clinica

Cópia do painel para testes, separada da produção:

| | Produção | Testes (desenvolvimento) |
|---|---|---|
| Endereço | `nexxiva.com.br/aplicativos/web/clinica/` | `nexxiva.com.br/aplicativos/dev/clinica/` |
| Banco (Supabase) | `dukqjhbfwezdzpfstudg` | `gcgqozvtnazefrzmwpvo` (dados de teste) |
| Arquivo de configuração | `.env.production` | `.env.desenvolvimento` |
| Amplify | `cuidado-origem-clinica-web` | `cuidado-origem-clinica-dev` (app próprio) |
| Pacote | `cuidado-origem-clinica-web.zip` | `cuidado-origem-clinica-web-DESENVOLVIMENTO.zip` |

O banco de testes é o mesmo **desenvolvimento** do Cuidado em Dia (o painel não tem banco próprio: o dono do
banco é o repositório `ever-mart/cuidado-em-dia`). Migrações e funções novas entram primeiro nele.

O pacote de testes mostra a faixa "Desenvolvimento" no topo. Como os dois ambientes ficam no mesmo domínio, o
login, o código do aparelho, a clínica escolhida e o tema do ambiente de testes ficam em chaves próprias do
navegador (com `.dev` no fim): entrar em um não mexe no outro.

## 1. Gerar o pacote (a cada versão para testar)

No **PowerShell**:

```
cd F:\nexxiva\cuidado-origem-clinica
node scripts\gerar-web.mjs desenvolvimento
```

O script lê `.env.desenvolvimento`, exporta com o endereço `/aplicativos/dev/clinica`, confere que o pacote tem o
banco de testes (e não o da produção) e grava `G:\Meu Drive\Nexxiva\cuidado-origem-clinica-web-DESENVOLVIMENTO.zip`.
Se a conferência falhar, ele para sem gerar o `.zip`.

A produção usa o mesmo comando com `producao` (lê `.env.production` e confere o banco da produção).

## 2. Amplify do ambiente de testes (primeira vez)

1. AWS Console → **Amplify** → *Create new app* → **Deploy without Git** → nome `cuidado-origem-clinica-dev`
   → ambiente `main` → envie o `.zip` → *Save and deploy*.
2. Anote o endereço em *Overview* (ex.: `main.d3xyz.amplifyapp.com`): é o `<TESTES>`.
3. **Hosting → Custom headers → Edit** → apague tudo e cole:
   ```yaml
   customHeaders:
     - pattern: '**'
       headers:
         - key: 'X-Robots-Tag'
           value: 'noindex, nofollow'
         - key: 'X-Frame-Options'
           value: 'DENY'
         - key: 'X-Content-Type-Options'
           value: 'nosniff'
         - key: 'Referrer-Policy'
           value: 'strict-origin-when-cross-origin'
         - key: 'Cache-Control'
           value: 'no-cache'
   ```
4. **Hosting → Rewrites and redirects → Edit → editor de texto (JSON)** → apague tudo e cole:
   ```json
   [
     {
       "source": "/",
       "status": "302",
       "target": "/aplicativos/dev/clinica/"
     },
     {
       "source": "</^\/aplicativos\/dev\/clinica(\/[^.]*)?$/>",
       "status": "200",
       "target": "/aplicativos/dev/clinica/index.html"
     }
   ]
   ```
   (Só estas duas. As regras de proxy vão **só** no app do site; colar as do site aqui cria um ciclo.)
5. Confira: `https://<TESTES>.amplifyapp.com/aplicativos/dev/clinica/` mostra a tela "Entrar no painel" com a
   faixa "Desenvolvimento". (O login só funciona pelo endereço `nexxiva.com.br`: a função `contas` aceita só esse
   domínio.)

Versões novas: abra o app → **Deploy updates** → envie o novo `.zip`.

## 3. Amplify do SITE (uma vez)

No app do **site** (`d2451qowidgjge`) → **Hosting → Rewrites and redirects → Edit → editor de texto (JSON)**.
**Não apague** as regras existentes: acrescente estas duas **no começo** da lista (junto das do Cuidado em Dia,
do Console e do painel), trocando `<TESTES>`:

```json
  {
    "source": "/aplicativos/dev/clinica",
    "status": "200",
    "target": "https://<TESTES>.amplifyapp.com/aplicativos/dev/clinica/"
  },
  {
    "source": "/aplicativos/dev/clinica/<*>",
    "status": "200",
    "target": "https://<TESTES>.amplifyapp.com/aplicativos/dev/clinica/<*>"
  },
```

Elas precisam ficar **antes** da regra padrão `/<*>` → `/index.html` do site.

Confira: `https://nexxiva.com.br/aplicativos/dev/clinica/` → entrar com uma conta de teste do desenvolvimento
(ex.: CPF e senha das contas `@teste.nexxiva.com.br`).

## 4. Banco de testes

Nada a criar: o Supabase de desenvolvimento já existe. Antes de testar uma etapa, o banco de testes precisa estar
com as migrações e funções da mesma branch (ver o roteiro de testes da etapa).
