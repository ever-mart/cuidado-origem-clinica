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
| Banco de dados (migrações, funções, regras de acesso) | Repositório **`ever-mart/cuidado-em-dia`**, pasta `supabase/` |
| Administração da Nexxiva (cadastro e validação das clínicas) | Repositório **`ever-mart/nexxiva-console`** |

> **Regra de ouro:** este repositório **não cria migrações**. Tudo o que muda o banco é feito no
> repositório do Cuidado em Dia, que é o único dono do banco.

## Situação

Em desenho técnico (dezembro de 2026). O código do painel ainda não foi iniciado.
