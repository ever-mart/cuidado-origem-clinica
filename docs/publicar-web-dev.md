# Ambiente de testes: nexxiva.com.br/aplicativos/dev/clinica

Cópia do painel para testes, separada da produção:

| | Produção | Testes (desenvolvimento) |
|---|---|---|
| Endereço | `nexxiva.com.br/aplicativos/web/clinica/` | `nexxiva.com.br/aplicativos/dev/clinica/` |
| Banco (Supabase) | `dukqjhbfwezdzpfstudg` | `gcgqozvtnazefrzmwpvo` (dados de teste) |
| Configuração | `.env.production` | variáveis no Amplify (no computador: `.env.desenvolvimento`) |
| Amplify | `cuidado-origem-clinica-web` | `cuidado-origem-clinica-dev` (app próprio) |
| Como publica | envio manual do `.zip` | **automático**: cada push na branch `desenvolvimento` do GitHub |

O banco de testes é o mesmo **desenvolvimento** do Cuidado em Dia (o painel não tem banco próprio: o dono do
banco é o repositório `ever-mart/cuidado-em-dia`). Migrações e funções novas entram primeiro nele.

O pacote de testes mostra a faixa "Desenvolvimento" no topo. Como os dois ambientes ficam no mesmo domínio, o
login, o código do aparelho, a clínica escolhida e o tema do ambiente de testes ficam em chaves próprias do
navegador (com `.dev` no fim): entrar em um não mexe no outro.

## 1. Como uma versão chega ao ambiente de testes

Junte a branch de trabalho na `desenvolvimento` e faça o push. O Amplify vê o push, roda o `amplify.yml` da raiz
do repositório e publica sozinho (uns 5 minutos). O `amplify.yml`:

1. baixa o submódulo `vendor/cuidado-em-dia` (privado) com o token de leitura;
2. instala as dependências (`npm ci`);
3. roda `node scripts/gerar-web.mjs desenvolvimento --pasta`, que exporta com o endereço `/aplicativos/dev/clinica`
   e **confere** que o pacote tem o banco de testes e não o da produção. Se algo estiver errado, o build falha e
   a versão que está no ar continua a mesma.

O ambiente está fixo como `desenvolvimento` no `amplify.yml`: este caminho nunca publica a produção.

Pacote à mão (sem o Amplify), no **PowerShell**: `node scripts\gerar-web.mjs desenvolvimento` grava
`G:\Meu Drive\Nexxiva\cuidado-origem-clinica-web-DESENVOLVIMENTO.zip` (lê `.env.desenvolvimento`).

## 2. Amplify do ambiente de testes ligado ao GitHub (primeira vez)

### 2.1 Token de leitura do submódulo

O repositório do painel é público, mas o `vendor/cuidado-em-dia` aponta para o `ever-mart/cuidado-em-dia`,
que é privado. O build precisa de um token **só de leitura** desse repositório:

1. GitHub → foto → **Settings → Developer settings → Personal access tokens → Fine-grained tokens →
   Generate new token**.
2. Nome `amplify-clinica-dev-submodulo`; *Expiration*: 1 ano (anote para renovar).
3. *Repository access* → **Only select repositories** → `ever-mart/cuidado-em-dia`.
4. *Permissions* → *Repository permissions* → **Contents: Read-only** (e nada mais).
5. *Generate token* e copie (começa com `github_pat_`). Ele só aparece uma vez.

### 2.2 Criar o app

1. AWS Console → **Amplify** → *Create new app* → **GitHub** → *Next*. Na janela do GitHub, autorize o
   *AWS Amplify* e dê acesso ao repositório **`ever-mart/cuidado-origem-clinica`** (só ele basta).
2. Repositório `ever-mart/cuidado-origem-clinica`, branch **`desenvolvimento`** → *Next*.
3. *App name*: `cuidado-origem-clinica-dev`. Em *Build settings* o Amplify mostra que achou o `amplify.yml`
   do repositório: deixe como está.
4. Abra **Advanced settings** → *Environment variables* e acrescente as três:

   | Variável | Valor |
   |---|---|
   | `EXPO_PUBLIC_SUPABASE_URL` | `https://gcgqozvtnazefrzmwpvo.supabase.co` |
   | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | a chave pública do desenvolvimento (a mesma do `.env.desenvolvimento`) |
   | `GITHUB_TOKEN_CUIDADO_EM_DIA` | o token do passo 2.1 |

   Deixe **desligada** a opção de pré-visualização de pull requests (*Previews*) e a detecção automática de
   branches: só a `desenvolvimento` publica.
5. *Next* → *Save and deploy*. Acompanhe o build (Provision → Build → Deploy). Se falhar, copie o log do
   **Build** e mande para o Claude.
6. Anote o endereço em *Overview* (ex.: `desenvolvimento.d3xyz.amplifyapp.com`): é o `<TESTES>`.
7. **Hosting → Custom headers → Edit** → apague tudo e cole:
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
8. **Hosting → Rewrites and redirects → Edit → editor de texto (JSON)** → apague tudo e cole:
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
9. Confira: `https://<TESTES>.amplifyapp.com/aplicativos/dev/clinica/` mostra a tela "Entrar no painel" com a
   faixa "Desenvolvimento". (O login só funciona pelo endereço `nexxiva.com.br`: a função `contas` aceita só esse
   domínio.)

Versões novas: push na `desenvolvimento`. Para republicar sem mudar nada: app → branch `desenvolvimento` →
**Redeploy this version**.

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
