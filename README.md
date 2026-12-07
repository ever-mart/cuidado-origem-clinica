# Cuidado Origem - Clínica

Painel web da Nexxiva para **clínicas de home care**. É a frente B2B do Ecossistema Cuidado em Dia.

- A clínica gerencia as pessoas cuidadas que atende, as equipes e os contratos com as famílias.
- Os cuidadores continuam usando o app **Cuidado em Dia**, e as famílias acompanham por ele.
- Usa o **mesmo banco** (Supabase) do Cuidado em Dia, com isolamento por clínica.

## Onde está cada coisa

| Assunto | Onde |
|---|---|
| Visão de produto e decisões | Documento "Cuidado Origem - Clínica — Visão de Produto" (Claude Docs) |
| Desenho técnico | [`docs/desenho-tecnico.md`](docs/desenho-tecnico.md) |
| Design system e protótipo | [`docs/design-system.md`](docs/design-system.md), [`docs/prototipo/index.html`](docs/prototipo/index.html) |
| Testes das etapas 3 e 4 | [`docs/testes-etapa-3.md`](docs/testes-etapa-3.md), [`docs/testes-etapa-4.md`](docs/testes-etapa-4.md) |
| Banco de dados (migrações, funções, regras de acesso) | Repositório **`ever-mart/cuidado-em-dia`**, pasta `supabase/` |
| Administração da Nexxiva (cadastro e validação das clínicas) | Repositório **`ever-mart/nexxiva-console`** |

> **Regra de ouro:** este repositório **não cria migrações**. Tudo o que muda o banco é feito no
> repositório do Cuidado em Dia, que é o único dono do banco.

## Situação

Etapa 3 (dezembro de 2026), na branch `ajuste/painel`: estrutura, login por CPF, convites recebidos,
dados e documentos da clínica, e equipe da clínica (convidar pelo CPF, desligar).

| Rota | Quem vê | O que faz |
|---|---|---|
| `/entrar` | todos | CPF e senha da conta do Cuidado em Dia; navegador novo pede o código do e-mail |
| `/` | com login | sem clínica: convites recebidos; várias: escolher; uma: situação e atalhos |
| `/clinica` | técnico, administrativo | dados da clínica e envio do alvará e do registro do técnico |
| `/equipe` | técnico, administrativo | membros e convites; o administrativo convida e desliga |
| `/convites` | com login | convites de outras clínicas para o meu CPF |
| `/configuracoes` | com login | tema (seguir o sistema, claro, escuro), troca de clínica, sobre |

## Como rodar

```bash
cp .env.example .env      # e preencha (desenvolvimento ou produção)
npm install
npx expo start --web
```

Pacote para o Amplify (`nexxiva.com.br/aplicativos/web/clinica`):

```bash
npx expo export --platform web
node scripts/empacotar-web.mjs "G:\Meu Drive\Nexxiva\cuidado-origem-clinica-web.zip"
```

O painel é **só online**: nenhum dado de saúde fica no navegador (só a sessão de login e o código
do aparelho, no localStorage). Antes de terminar qualquer tarefa: `npx expo lint` e `npx tsc --noEmit`.
