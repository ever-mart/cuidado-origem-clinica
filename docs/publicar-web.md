# Publicar o painel em nexxiva.com.br/aplicativos/web/clinica

Mesmo esquema do Nexxiva Console (`F:\nexxiva\nexxiva-console\docs\publicar-web.md`): o domínio continua
ligado só ao Amplify do **site**; o site encaminha o caminho do painel para um Amplify **próprio do painel**.

```
navegador ──► nexxiva.com.br (Amplify do SITE)
                 └─ /aplicativos/web/clinica/… ──regra 200──► https://<PAINEL>.amplifyapp.com/aplicativos/web/clinica/…
```

O painel não usa SQLite no navegador: **não** precisa dos cabeçalhos COEP/COOP do Cuidado em Dia web.

## 1. Gerar o pacote (a cada versão nova)

1. Conferir `F:\nexxiva\cuidado-origem-clinica\.env`: para a produção,
   `EXPO_PUBLIC_SUPABASE_URL=https://dukqjhbfwezdzpfstudg.supabase.co` e a chave pública da produção
   (ver `F:\nexxiva\cuidado-origem-clinica\.env.example`).
2. No **PowerShell** (o `tar` do Git Bash não serve):
   ```
   cd F:\nexxiva\cuidado-origem-clinica
   npx expo export --platform web --clear
   node scripts\empacotar-web.mjs "G:\Meu Drive\Nexxiva\cuidado-origem-clinica-web.zip"
   ```
3. Antes de enviar, conferir no pacote que o endereço é o da produção (o Claude faz essa conferência).

## 2. Amplify do painel (primeira vez)

1. AWS Console → **Amplify** → *Create new app* → **Deploy without Git** → nome `cuidado-origem-clinica-web`
   → ambiente `main` → envie o `.zip` → *Save and deploy*.
2. Anote o endereço em *Overview* (ex.: `main.d3xyz.amplifyapp.com`): é o `<PAINEL>`.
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
       "target": "/aplicativos/web/clinica/"
     },
     {
       "source": "</^\\/aplicativos\\/web\\/clinica(\\/[^.]*)?$/>",
       "status": "200",
       "target": "/aplicativos/web/clinica/index.html"
     }
   ]
   ```
   (Só estas duas. As regras de proxy vão **só** no app do site; colar as do site aqui cria um ciclo.)
5. Confira: `https://<PAINEL>.amplifyapp.com/aplicativos/web/clinica/` mostra a tela "Entrar no painel".

Versões novas: abra o app → **Deploy updates** → envie o novo `.zip`.

## 3. Amplify do SITE (uma vez)

No app do **site** → **Hosting → Rewrites and redirects → Edit → editor de texto (JSON)**. **Não apague** as regras
existentes: acrescente estas duas **no começo** da lista (junto das do Cuidado em Dia e do Console), trocando `<PAINEL>`:

```json
  {
    "source": "/aplicativos/web/clinica",
    "status": "200",
    "target": "https://<PAINEL>.amplifyapp.com/aplicativos/web/clinica/"
  },
  {
    "source": "/aplicativos/web/clinica/<*>",
    "status": "200",
    "target": "https://<PAINEL>.amplifyapp.com/aplicativos/web/clinica/<*>"
  },
```

Elas precisam ficar **antes** da regra padrão `/<*>` → `/index.html` do site.

Confira: `https://nexxiva.com.br/aplicativos/web/clinica/`.

## No computador (desenvolvimento)

`npx expo start --web` abre em `http://localhost:8081/aplicativos/web/clinica/` (com o `.env` do desenvolvimento).
