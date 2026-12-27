# Cuidado Origem - Clínica — Desenho técnico

Versão 0.4 · 05/12/2026 · Em revisão

Este documento diz **como** construir o MVP decidido no documento de visão de produto
("Cuidado Origem - Clínica — Visão de Produto"). Quando os dois discordarem, vale a visão de
produto, e este documento deve ser corrigido.

Ele foi escrito depois de ler o banco real do Cuidado em Dia (`ever-mart/cuidado-em-dia`,
`supabase/migrations/` até `20261221120000_relatos_ignorados.sql`). Os nomes de tabelas e funções
citados como "existentes" são os de lá.

---

## 1. Resumo

- **Três peças, um banco.** O painel web da clínica (este repositório), o app Cuidado em Dia
  (cuidadores e famílias) e o Nexxiva Console (equipe Nexxiva) usam o mesmo Supabase.
- **O banco tem um único dono:** o repositório do Cuidado em Dia. Todas as migrações deste
  desenho são escritas lá.
- **A clínica entra como organização.** Uma tabela nova de organizações, os membros da
  clínica e os contratos entre a clínica e cada pessoa cuidada.
- **O profissional da clínica entra na equipe da pessoa cuidada pelo vínculo que já existe**
  (`vinculos`), marcado com a clínica de onde veio. Assim o app, o chat, os eventos e quase todas as
  regras de acesso continuam funcionando sem mudança.
- **Durante o contrato, a pessoa cuidada não tem titular individual.** A situação do plano vem do
  contrato (Plano Clínica). Na rescisão, o familiar responsável vira o titular.
- **O painel é só online.** Nenhum dado de saúde fica guardado no navegador.

```mermaid
flowchart LR
  subgraph Clientes
    P["Painel da clínica<br/>(este repositório, Expo web)"]
    A["App Cuidado em Dia<br/>(cuidadores e famílias)"]
    C["Nexxiva Console<br/>(equipe Nexxiva)"]
  end
  subgraph Supabase["Supabase (dono: repositório cuidado-em-dia)"]
    F["Edge Function contas<br/>(login por CPF)"]
    R["Funções RPC + RLS"]
    T["Tarefa diária<br/>(rescisões, avisos)"]
    D[("Tabelas")]
  end
  P --> F
  A --> F
  P --> R
  A --> R
  C --> R
  R --> D
  T --> D
```

---

## 2. O que já existe e como a clínica se encaixa

| Peça existente | Como funciona hoje | Uso pela clínica |
|---|---|---|
| `vinculos` (papel `responsavel` / `cuidador` / `familiar`, coluna `titular`) | Liga uma conta a uma pessoa cuidada. Corresponsável = `responsavel` com `titular = false`. No máximo um titular por pessoa. | Profissionais e cuidadores da clínica entram como vínculos comuns, com a coluna nova `organizacao_id`. |
| "Pessoa sem titular" (`tem_titular`) | Os Corresponsáveis continuam administrando; quem assinar vira titular. | É exatamente o estado da pessoa durante o contrato: a clínica administra, ninguém é titular. |
| `eventos` (somente acréscimo, edição cria nova versão com `referencia_evento_id`) | Todos os registros do dia a dia e os cadastros de cuidados e turnos são eventos. Ninguém altera nem apaga. | Atende o princípio "registros não se apagam; correção entra como adendo" sem nada novo. |
| `cuido_de`, `meu_papel`, política "ver eventos de quem cuido" | Quem tem vínculo vê e registra. | O responsável e os cuidadores da clínica, por terem vínculo, já veem e registram. |
| `assinaturas` + `situacao_da_pessoa` → `situacao_assinatura(titular)` | O plano da pessoa é o do titular. | Muda: com contrato ativo, a situação vem do contrato (seção 5). |
| `uso_do_plano` / `pessoas_do_titular` | Os limites somam as pessoas de que a conta é titular. | Sem titular durante o contrato, a pessoa já não entra na soma de ninguém. |
| `retencao_meses_da_pessoa` | Lê a assinatura do titular **direto da tabela**. Sem titular, cai no Gratuito (3 meses). | Precisa mudar: com contrato ativo, 24 meses (seção 5); registros do período de contrato ficam fora da retenção (seção 6.5). |
| `trava_convite` | Gratuito não convida; confere limites do titular. | Precisa reconhecer o contrato (seção 5). |
| `contas` (Edge Function) + `contas.cpf_hmac` | Login e busca de contas por CPF, com o CPF cifrado. | O painel usa o mesmo login. Convites da clínica usam `cpf_hmac`. |
| `convites_cpf` | Convite por CPF para uma pessoa cuidada, aceito no app. | Continua sendo o caminho para **familiares** (o aceite vale como consentimento). |
| `auditoria` (5 anos, imutável) e `auditoria_admin` | Quem, quando e o tipo da ação, sem dados de saúde. | Ganha os tipos de ação da clínica (seção 9). |
| `equipe_nexxiva` / Console | O Console administra contas e não vê dados clínicos. | Ganha cadastro, validação e situação das clínicas. |

---

## 3. Modelo de dados novo

Esboço para a migração no repositório do Cuidado em Dia. Os nomes seguem o estilo de lá
(português, sem acento, snake_case). Todas as tabelas com RLS ligado e **sem acesso direto**: leitura
e escrita só por funções `security definer`, como já é feito com `contas` e `convites_cpf`.

### 3.1 Organizações (clínicas)

```sql
create table public.organizacoes (
  id               uuid primary key default gen_random_uuid(),
  tipo             text not null default 'clinica' check (tipo in ('clinica')),  -- futuro: 'escola'
  cnpj             text not null unique check (cnpj ~ '^[0-9]{14}$'),
  razao_social     text not null,
  nome_fantasia    text,
  cnae_home_care   boolean not null default false,   -- tem 8712-3/00? (só sinaliza)
  cnes             text,
  situacao         text not null default 'pendente'
                   check (situacao in ('pendente', 'em_analise', 'ativa', 'suspensa')),
  cobranca         text not null default 'em_dia'
                   check (cobranca in ('piloto', 'em_dia', 'atrasada', 'somente_leitura')),
  piloto_ate       date,
  ativada_em       timestamptz,
  criado_em        timestamptz not null default now(),
  criado_por       uuid references auth.users (id)    -- membro da equipe_nexxiva
);
```

- `tipo` já prevê a escola formadora do Portal B2B, para não prender o modelo à clínica.
- `situacao` é a validação feita no Console. Só `ativa` permite operar.
- `cobranca` é separada da validação: `somente_leitura` é a inadimplência acima de 30 dias.

### 3.2 Documentos da validação

```sql
create table public.organizacao_documentos (
  id              uuid primary key default gen_random_uuid(),
  organizacao_id  uuid not null references public.organizacoes (id) on delete cascade,
  tipo            text not null check (tipo in ('alvara_sanitario', 'registro_conselho_rt', 'outro')),
  arquivo         text not null,          -- caminho no Storage (bucket privado)
  valido_ate      date,                   -- alvará
  conferido_em    timestamptz,
  conferido_por   uuid references auth.users (id),
  enviado_em      timestamptz not null default now()
);
```

- Arquivos num bucket privado do Storage, lidos só pela equipe Nexxiva e pela própria clínica.
- O registro do responsável técnico guarda também conselho, UF e número (em `organizacao_membros`).

### 3.3 Membros da clínica

```sql
create table public.organizacao_membros (
  organizacao_id  uuid not null references public.organizacoes (id) on delete cascade,
  usuario_id      uuid not null references auth.users (id) on delete cascade,
  tecnico         boolean not null default false,  -- responsável técnico (1 por clínica)
  administrativo  boolean not null default false,  -- responsável administrativo (1 por clínica)
  profissional    boolean not null default false,  -- pode ser responsável/corresponsável de pacientes
  cuidador        boolean not null default false,  -- pode ser cuidador de pacientes
  vinculo_trabalho text check (vinculo_trabalho in ('clt', 'pj')),
  conselho        jsonb,                           -- {sigla, uf, numero} — RT e profissionais
  entrou_em       timestamptz not null default now(),
  desligado_em    timestamptz,
  primary key (organizacao_id, usuario_id)
);
create unique index um_tecnico_por_clinica
  on public.organizacao_membros (organizacao_id) where tecnico and desligado_em is null;
create unique index um_administrativo_por_clinica
  on public.organizacao_membros (organizacao_id) where administrativo and desligado_em is null;
```

- Colunas booleanas, e não um único papel, porque **a mesma pessoa pode acumular** técnico,
  administrativo e profissional (decisão da visão).
- `desligado_em` em vez de apagar: a autoria dos registros e a auditoria continuam com a pessoa.
- Técnico e administrativo só mudam pelo Console (função de equipe Nexxiva).

### 3.4 Convites da clínica

```sql
create table public.convites_organizacao (
  id              uuid primary key default gen_random_uuid(),
  organizacao_id  uuid not null references public.organizacoes (id) on delete cascade,
  cpf_hmac        text not null check (cpf_hmac ~ '^[0-9a-f]{64}$'),
  rotulo          text not null,                    -- "Maria ****", como em convites_cpf
  funcoes         text[] not null,                  -- {'profissional'} | {'cuidador'} | ambos
  vinculo_trabalho text check (vinculo_trabalho in ('clt', 'pj')),
  criado_por      uuid not null references auth.users (id),
  criado_em       timestamptz not null default now(),
  expira_em       timestamptz not null,
  respondido_em   timestamptz,
  aceito          boolean,
  cancelado_em    timestamptz
);
```

- O administrativo convida pelo CPF. CPF que já tem conta no Cuidado em Dia recebe o convite no
  app e no painel; CPF novo cria a conta no primeiro acesso (mesmo fluxo da Edge Function `contas`).
- Aceitar cria a linha em `organizacao_membros`.
- **Familiares não passam por aqui:** continuam em `convites_cpf`, ligados à pessoa cuidada.

### 3.5 Contratos

```sql
create table public.contratos (
  id                    uuid primary key default gen_random_uuid(),
  organizacao_id        uuid not null references public.organizacoes (id),
  pessoa_cuidada_id     uuid not null references public.pessoas_cuidadas (id),
  aviso_previo_dias     int  not null check (aviso_previo_dias >= 7),
  familiar_indicado_id  uuid references auth.users (id),   -- preenchido quando aceita o convite
  familiar_convite_id   uuid references public.convites_cpf (id),
  estado                text not null default 'aguardando_familiar'
                        check (estado in ('aguardando_familiar', 'ativo', 'em_aviso', 'encerrado')),
  inicio_em             timestamptz,
  aviso_pedido_em       timestamptz,
  aviso_pedido_por      uuid references auth.users (id),
  aviso_pedido_lado     text check (aviso_pedido_lado in ('clinica', 'familia')),
  encerra_em            timestamptz,                 -- aviso_pedido_em + aviso_previo_dias
  sucessor_confirmado_por uuid references auth.users (id),  -- quem assume na rescisão
  caminho               text check (caminho in ('nova_clinica', 'plano_proprio', 'gratuito')),
  nova_organizacao_id   uuid references public.organizacoes (id),
  fim_em                timestamptz,
  criado_por            uuid not null references auth.users (id),
  criado_em             timestamptz not null default now()
);
-- No máximo um contrato vivo por pessoa cuidada.
create unique index um_contrato_vivo
  on public.contratos (pessoa_cuidada_id) where estado in ('aguardando_familiar', 'ativo', 'em_aviso');
```

- O contrato **só fica ativo quando o familiar responsável aceita** o convite (decisão da visão: o
  familiar responsável na rescisão é definido e aceito na contratação).
- `fim_em` + `organizacao_id` guardam o período de cada clínica, usado para a cópia só de leitura
  da clínica que saiu (seção 6).

### 3.6 Coluna nova em `vinculos`

```sql
alter table public.vinculos add column organizacao_id uuid references public.organizacoes (id);
```

- Preenchida nos vínculos criados pela clínica (responsável, corresponsável, cuidador).
- `null` nos vínculos da família. Na rescisão e no desligamento, a clínica remove os vínculos
  **dela** pela coluna, sem tocar nos da família.

---

## 4. Papéis e permissões

| Ação | Técnico | Administrativo | Profissional (no paciente) | Cuidador da clínica | Familiar | Nexxiva (Console) |
|---|---|---|---|---|---|---|
| Cadastrar a clínica, definir técnico e administrativo | — | — | — | — | — | ✓ |
| Conferir documentos, mudar situação da clínica | — | — | — | — | — | ✓ |
| Convidar membros da clínica (CPF) | — | ✓ | — | — | — | — |
| Desligar membros | — | ✓ | — | — | — | — |
| Cadastrar pessoa cuidada e vincular familiares | — | ✓ | — | — | — | — |
| Criar contrato, pedir rescisão pela clínica | — | ✓ | — | — | — | — |
| Montar a equipe do paciente | ✓ | — | — | — | — | — |
| Plano de cuidados (cuidados, medicamentos, turnos) | — | — | ✓ | — | — | — |
| Registrar cuidados, plantões, ocorrências | — | — | ✓ | ✓ | — | — |
| Ver registros do paciente | ✓ (todos da clínica) | — | ✓ | ✓ | ✓ | — |
| Pedir rescisão pela família / confirmar sucessão | — | — | — | — | familiar responsável | — |

- As colunas "Profissional" e "Cuidador" são o vínculo do paciente (`vinculos`), com as regras que já
  existem para Responsável/Corresponsável e Cuidador.
- **Quem entra no painel (decidido em 12/12/2026):** só técnico, administrativo e profissional (ou quem tem
  convite aberto de clínica para uma dessas funções). **Cuidadores e familiares usam só o app**: a função
  `contas` recusa a entrada com o aparelho "painel" (`sem_acesso_painel`), o painel confere `posso_usar_painel()`
  a cada 5 minutos, `minhas_clinicas` não lista a clínica de quem é só cuidador e as funções do painel não
  respondem para o cuidador. Migração `20270107120000_clinicas_painel_sem_cuidador_e_familia.sql`.
- **O profissional da clínica entra como Corresponsável** (`papel = 'responsavel'`, `titular = false`).
  Como a pessoa não tem titular durante o contrato, ele faz o que hoje é do titular, pela regra já
  existente de "pessoa sem titular".
- Funções novas de checagem (todas `security definer`, `search_path = ''`):
  - `sou_tecnico(p_org)`, `sou_administrativo(p_org)`, `sou_membro(p_org)`;
  - `clinica_da_pessoa(p_pessoa)` → organização do contrato vivo, ou `null`;
  - `exigir_clinica_operando(p_org)` → erro se a clínica não está `ativa` (validação).
- **Acesso aos registros (decidido em 05/12/2026):** o responsável técnico vê os registros de todos
  os pacientes da clínica, sem precisar de vínculo em cada um (política de leitura de `eventos` com
  `sou_tecnico(clinica_da_pessoa(pessoa_cuidada_id))`), e não registra nada sem vínculo. O
  administrativo vê cadastro, equipe e contrato, mas **não** vê registros clínicos.

---

## 5. Plano Clínica

### 5.1 Situação da pessoa

`situacao_da_pessoa(p_pessoa)` passa a olhar o contrato **antes** do titular:

```sql
-- contrato ativo ou em aviso → Plano Clínica
if v_contrato is not null then
  return jsonb_build_object(
    'plano', 'master',                 -- compatibilidade: apps já instalados conhecem 'master'
    'estado', 'ativa',
    'origem', 'clinica',               -- apps novos mostram "Plano Clínica, fornecido por …"
    'organizacao', v_nome_da_clinica,
    'valido_ate', null);
end if;
-- sem contrato: igual a hoje (titular)
```

- **Por que `plano = 'master'` e não `'clinica'`:** o app tem a tabela de planos repetida em
  `src/regras/assinatura/situacao.ts`. Um valor novo faria os apps já instalados mostrarem plano
  desconhecido (ou Gratuito). Com `master` + `origem = 'clinica'`, os apps antigos mostram Master
  (limites certos) e os novos mostram o selo da clínica.
- O Plano Clínica **não passa por `assinaturas`**, não aparece na tela de planos e não tem compra.

### 5.2 Ajustes nas funções que leem o plano

| Função existente | Ajuste |
|---|---|
| `situacao_da_pessoa` | Contrato vivo primeiro (acima). |
| `retencao_meses_da_pessoa` | Hoje lê `assinaturas` direto: com contrato vivo, devolver 24 meses. Depois da rescisão, os registros do período de contrato ficam fora da retenção por plano (seção 6.5). |
| `trava_convite` | Com contrato vivo, não conferir limites de titular (não há titular). Convites de familiar continuam livres. |
| `uso_do_plano` / `pessoas_do_titular` | Nada: sem titular durante o contrato, a pessoa não entra na conta de ninguém. |
| `exigir_cadastro_liberado` | Acrescentar a inadimplência da clínica (seção 7). |
| `retencao_estado` e bloqueio por excedente | "Pessoa sem titular nunca é bloqueada" já cobre o período do contrato. |

### 5.3 Família que já assina na Play

A assinatura é da conta, não da pessoa. Ao contratar a clínica, o titular atual deixa de ser titular
daquela pessoa (vira familiar). A assinatura dele continua valendo para as outras pessoas de que é
titular. O app mostra o aviso e o atalho para a página de assinaturas da Play (decisão da visão).

---

## 6. Contrato e rescisão

```mermaid
stateDiagram-v2
  [*] --> aguardando_familiar: administrativo cria o contrato
  aguardando_familiar --> ativo: familiar responsável aceita o convite
  aguardando_familiar --> encerrado: cancelado antes de começar
  ativo --> em_aviso: clínica ou família pede rescisão
  em_aviso --> encerrado: chega encerra_em (tarefa diária)
  encerrado --> [*]
```

### 6.1 Início (`ativo`)

Numa única transação, quando o familiar responsável aceita:

1. `contratos.estado = 'ativo'`, `inicio_em = now()`.
2. Se a pessoa tinha titular (família que já usava o app), ele perde o título e fica como familiar.
3. Auditoria: `contrato_iniciado`.

### 6.2 Pedido de rescisão (`em_aviso`)

- Função `pedir_rescisao(p_contrato)`: administrativo da clínica ou familiar responsável.
- `encerra_em = now() + aviso_previo_dias`. Avisos (push pela função `notificar`, que já existe)
  para todos os familiares, com a contagem regressiva no app.
- Função `confirmar_sucessao(p_contrato, p_caminho, p_nova_org)`: o familiar responsável confirma que
  assume e escolhe o caminho. Se não puder, outro familiar do grupo confirma e passa a ser o indicado.
- Lembretes de 7 dias e 1 dia antes, se ninguém confirmou.

### 6.3 Encerramento (tarefa diária)

Rodando junto com as tarefas diárias que já existem (retenção, eliminação), para cada contrato com
`encerra_em <= now()`:

1. Remove os vínculos com `organizacao_id` = clínica do contrato. A equipe da clínica perde o acesso.
2. Conforme o caminho:
   - **Nova clínica:** cria o contrato novo (`ativo`), já com o mesmo familiar responsável.
   - **Plano próprio:** o sucessor vira titular (`papel = 'responsavel'`, `titular = true`) e
     ganha 30 dias de cortesia do plano pago em `assinaturas` (`origem = 'cortesia'`), **só se ele
     não tiver assinatura ativa**.
   - **Gratuito:** o sucessor vira titular, sem cortesia.
   - **Ninguém confirmou:** o familiar responsável vira titular no Gratuito e a pessoa fica
     **congelada** (coluna nova `pessoas_cuidadas.congelada_em`): só leitura, sem novos registros,
     até ele abrir o app e confirmar. Isso reativa a pessoa.
3. `contratos.estado = 'encerrado'`, `fim_em = now()`. Auditoria: `contrato_encerrado`.

### 6.4 Histórico depois da rescisão

- **Família:** continua vendo tudo pelo vínculo, inclusive no Gratuito (seção 6.5).
- **Nova clínica:** vê todo o histórico pelo vínculo novo. Não altera registros antigos: editar é
  criar nova versão, e a regra de edição já exige ser o autor da versão anterior.
- **Clínica que saiu:** cópia só de leitura do período dela. A política de leitura de `eventos`
  ganha uma segunda condição:

```sql
-- além de cuido_de(pessoa_cuidada_id):
or public.minha_clinica_atendeu(pessoa_cuidada_id, ocorrido_em_utc)
-- verdadeiro se sou técnico ou profissional de uma clínica que teve contrato
-- com a pessoa e o registro está entre inicio_em e fim_em desse contrato
```

Escrita continua exigindo `cuido_de`, então a clínica que saiu não registra nada.

### 6.5 Registros do período de contrato fora da retenção por plano

Decidido em 05/12/2026: registros feitos durante um contrato de clínica **não seguem a retenção por
plano** (ocultar após os meses do plano, bloquear e eliminar após 5 anos). Eles seguem uma regra
própria de guarda, a definir com apoio jurídico (D8).

- Um registro é "do período de contrato" quando `ocorrido_em_utc` está entre `inicio_em` e `fim_em`
  de um contrato da pessoa cuidada. Função nova: `registro_de_contrato(p_pessoa, p_quando)`.
- A política de leitura de `eventos` (que hoje oculta o que passou da retenção) passa a liberar
  esses registros, qualquer que seja o plano do titular.
- A conferência de excedentes (`retencao_estado`) e a eliminação automática
  (`eliminar_excedentes`) passam a ignorar esses registros. Assim eles não geram aviso nem bloqueio
  para a família.
- Os registros de antes e de depois do contrato continuam com a retenção do plano, como hoje.

---

## 7. Inadimplência

- `organizacoes.cobranca` vira `somente_leitura` após 30 dias de atraso (pelo Console no piloto;
  depois, pelo retorno do gateway de pagamento).
- Em `somente_leitura`, `exigir_cadastro_liberado` recusa **cadastros** (cuidados, turnos, equipe,
  contrato novo) feitos por membros da clínica. Os eventos de registro do dia a dia (doses,
  medições, plantões, ocorrências) continuam aceitos: a inadimplência nunca afeta a segurança do
  paciente. A família continua acompanhando.
- O Plano Clínica dos pacientes continua valendo enquanto o contrato existir.

---

## 8. Painel web (este repositório)

### 8.1 Tecnologia

- Expo web + Expo Router + TypeScript, no mesmo major do `expo` do Cuidado em Dia (hoje SDK 58).
- Supabase JS com a mesma chave pública; login por CPF pela Edge Function `contas`.
- **Só online:** sem SQLite e sem cache persistente de dados de saúde. Sem wa-sqlite, o painel não
  precisa dos cabeçalhos COEP/COOP que o app web exige.
- Publicado no Amplify, por exemplo em `nexxiva.com.br/aplicativos/web/clinica` (ver D7).

### 8.2 Leitura dos dados

- Pessoas, equipe e contratos: funções RPC novas (`painel_resumo`, `painel_pessoa`, `painel_equipe`).
- Registros: leitura de `eventos` pela mesma política do app (o profissional tem vínculo).
- Atualização ao vivo, sem recarregar a página: ver 8.5.
- A **projeção dos eventos** (agenda do dia, doses atrasadas, plano de cuidados vigente) é feita
  com as regras puras do app (`src/regras/` do Cuidado em Dia, que não importam Expo nem React Native),
  usadas por uma versão fixada (ver D2). Assim o painel calcula "medicação atrasada" exatamente como
  o app.

### 8.3 Telas do MVP

| Rota | Quem vê | Conteúdo |
|---|---|---|
| `/entrar` | todos | Login por CPF e senha; escolha da clínica se a pessoa estiver em mais de uma |
| `/` | membros | Visão geral: pacientes com alertas básicos (medicação atrasada, ocorrência aberta) |
| `/pacientes` | adm., técnico | Lista de pessoas cuidadas e situação do contrato |
| `/contratos` | adm. | Menu Contratos (16/12/2026): contratos vigentes ou encerrados, com número, paciente, responsável, telefone e status; "Novo contrato" é o único jeito de entrar paciente novo (seção 16) |
| `/contratos/[id]` | adm. | Um contrato: dados, aviso prévio combinado e as pessoas do contrato |
| `/pacientes/[id]` | profissional, técnico | Registros, ocorrências, relatórios, plano de cuidados |
| `/pacientes/[id]/equipe` | técnico | Montar a equipe (profissionais e cuidadores) |
| `/pacientes/[id]/familia` | adm. | Familiares vinculados e convites |
| `/pacientes/[id]/contrato` | adm. | Contrato, aviso prévio, rescisão e acompanhamento da transição |
| `/equipe` | adm. | Membros da clínica, convites por CPF, desligamento |
| `/clinica` | técnico, adm. | Dados da clínica, documentos e situação da validação |

### 8.4 Escrita

- Cadastros de cuidados, medicamentos e turnos são gravados como **eventos**
  (`cuidado_salvo`, `turno_salvo`) pela função `enviar_eventos` que já existe, com o mesmo formato
  de `payload` do app. O formato vem das regras compartilhadas (D2), para não divergir.
- Todo o resto (convites, equipe, contratos) por funções RPC novas.

### 8.5 Atualização ao vivo (pré-requisito do banco)

O painel se atualiza sozinho quando o cuidador registra algo no app, sem recarregar a página
(pedido de 11/12/2026). Isso é um **pré-requisito do banco de dados**: se um dia o Supabase for
trocado, o banco novo (ou um serviço junto dele) precisa oferecer o mesmo recurso.

O que o banco precisa garantir:

1. **Aviso na hora a cada registro novo.** Ao gravar uma linha em `eventos`, o banco avisa os
   navegadores abertos, por um canal por contrato (`clinica-registros:<contrato>`), em poucos
   segundos. Hoje: Supabase Realtime, modo *broadcast*, enviado por um gatilho no banco
   (`eventos_avisar_painel_da_clinica`, migração `20270105120000_clinicas_painel_ao_vivo.sql` do
   Cuidado em Dia). O app usa o mesmo canal ao vivo, em outro modo (*postgres_changes* na tabela
   `eventos`, migração `20261118120000_tempo_real.sql`).
2. **Permissão no próprio canal.** Só ouve o canal de um contrato quem pode ver os registros desse
   paciente no painel (técnico ou equipe do paciente; o administrativo não, D3), com o navegador não
   desconectado. A regra fica no banco (`clinica_posso_ouvir_registros`, política em
   `realtime.messages`), nunca só no navegador.
3. **Aviso sem dado de saúde.** O aviso leva só o id do contrato. O navegador busca a novidade pelas
   funções de sempre (`clinica_registros` etc.), que conferem a permissão de novo.
4. **O registro nunca falha por causa do aviso.** Se o aviso não sair, o registro é gravado do mesmo
   jeito.

No painel (`src/servidor/ao-vivo.ts`): as telas Registros e Plano do paciente e o painel do
profissional ouvem os canais dos seus contratos enquanto estão abertas. Para nada se perder se a
conexão cair, a tela também busca de novo ao voltar para a aba do navegador e ao reconectar o canal.

---

## 9. Segurança, LGPD e auditoria

- RLS ligado em todas as tabelas novas, sem acesso direto (só funções).
- CPF nunca em texto puro nas tabelas novas: `cpf_hmac`, como já é feito.
- O Console vê dados da clínica (CNPJ, documentos, situação, contagem de pacientes) e **não vê dados
  clínicos**, como hoje.
- Novos tipos de ação na `auditoria`: `clinica_membro_entrou`, `clinica_membro_desligado`,
  `equipe_paciente_alterada`, `contrato_iniciado`, `rescisao_pedida`, `sucessao_confirmada`,
  `contrato_encerrado`, `pessoa_congelada`, `pessoa_reativada`.
- Acordo de tratamento de dados com cada clínica (a Nexxiva como operadora).

---

## 10. Mudanças nos outros repositórios

**`ever-mart/cuidado-em-dia` (banco e app)**

- Migração `organizacoes_e_contratos` (seção 3).
- Migração `plano_clinica` (seção 5).
- Migração `rescisao_e_tarefa_diaria` (seção 6).
- Migração `clinica_inadimplencia` (seção 7).
- App: selo "Plano Clínica, fornecido por …" quando `origem = 'clinica'`; aviso para quem assina na
  Play; tela da rescisão (contagem regressiva, confirmação do sucessor, escolha do caminho); estado
  "congelada".
- Tag de versão para fixar as regras compartilhadas (D2).

**`ever-mart/nexxiva-console`**

- Clínicas: cadastro por CNPJ, técnico e administrativo por CPF, documentos, situação, cobrança,
  piloto e contagem mensal de pacientes ativos.

---

## 11. Etapas

Andamento (05/12/2026), tudo na branch `ajuste/clinicas`, pronto para teste no desenvolvimento:

- **Etapa 1** no `ever-mart/cuidado-em-dia`: migração `20261222120000_clinicas_e_contratos.sql`, roteiro
  `testar-clinicas.sql`, ações novas da função `contas` e CPF obrigatório no app. Testes do servidor
  passando inteiros (junto com a v1.4.2 da `desenvolvimento`).
- **Etapa 2** no `ever-mart/nexxiva-console`: tela Clínicas (cadastro, responsáveis, documentos, situação,
  cobrança, pacientes do mês, CPF das pessoas cuidadas). Roteiro: `docs/clinicas-etapa-2-testes.md` do
  Cuidado em Dia. O aceite dos convites e o envio de documentos ainda são simulados por SQL (painel, etapa 3).
- **Etapa 3** neste repositório, branch `ajuste/painel` (06/12/2026): estrutura (Expo web SDK 58, a mesma base do
  Console), login por CPF pela função `contas`, convites recebidos, dados e documentos da clínica, equipe
  (convidar pelo CPF, cancelar convite, desligar). No banco (`ajuste/clinicas` do Cuidado em Dia), migração
  `20261224120000_painel_da_clinica.sql`: o painel é um **tipo de aparelho próprio** (`painel`, 1 por conta), que
  não derruba o celular nem a web do app, pede o código do e-mail em navegador novo e não começa plantão; a
  versão mínima do app não vale para ele. Testes: `docs/testes-etapa-3.md`.
- **Etapa 4** (07/12/2026), branches `ajuste/clinicas` (banco e app 1.6.0) e `ajuste/painel`: migração
  `20261226120000_clinicas_pacientes_e_contratos.sql` (paciente novo sem titular com familiar responsável; pedido ao titular
  para quem já usa o app; Plano Clínica; decisão D9; o administrativo convida a família); painel com Pacientes, Novo
  paciente, Contrato e Família; app com o selo, o pedido de contrato e o convite da clínica. Testes: `docs/testes-etapa-4.md`.
- **Etapa 5** (08/12/2026), branches `ajuste/clinicas-etapa-5` (banco) e `ajuste/etapa-5` (painel): migração
  `20261230120000_clinicas_equipe_e_registros.sql` (equipe do paciente montada pelo técnico; profissional entra como
  Corresponsável e cuidador como Cuidador, com `vinculos.organizacao_id`; quem é da equipe vê os seus pacientes no painel;
  registros pela função `clinica_registros`, com a retenção do app; o administrativo não vê registros). Painel com as abas
  Registros, Plano de cuidados (**edição no painel**, decidida em 08/12) e Equipe, usando as regras do app pelo submódulo
  `vendor/cuidado-em-dia` fixado na tag `v1.6.0` (D2). "Registrar adendo" e "Gerar relatório" ficam para a etapa 7.
  Testes: `docs/testes-etapa-5.md`.
- **Etapa 6** (09/12/2026), branches `ajuste/clinicas-etapa-6` (banco e app 1.7.0) e `ajuste/etapa-6` (painel): migração
  `20270103120000_clinicas_rescisao.sql` (pedir e desistir da rescisão — só quem pediu desiste; escolha do caminho pelo
  familiar responsável ou por quem assumir a indicação; tarefa diária com lembretes de 7 e 1 dia e o fim do contrato;
  plano próprio com 30 dias de cortesia; "outra clínica" = o indicado vira titular e a nova clínica manda o pedido pela
  etapa 4; sem escolha, pessoa congelada até o titular confirmar; leitura do período pela clínica que saiu, pelas funções
  do painel; D1 na retenção). App: faixa do aviso prévio, tela "Contrato com a clínica" e o push "contrato".
  Testes: `docs/testes-etapa-6.md`.

1. **Banco: organizações, membros, convites e contratos; CPF da pessoa cuidada** (`cpf_hmac`, rotina de preenchimento). App: CPF obrigatório no cadastro e pedido do CPF para quem não tem. Testes em SQL
   no estilo de `supabase/roteiros/` do Cuidado em Dia.
2. **Console: cadastro e validação das clínicas.**
3. **Painel: estrutura, login por CPF, equipe da clínica e convites.**
4. **Banco + painel: pessoa cuidada, familiares e contrato; Plano Clínica** (aqui o app passa a ver o
   efeito; publicar a versão do app com o selo antes).
5. **Painel: equipe do paciente, plano de cuidados e registros.**
6. **Rescisão completa** (banco, tarefa diária, app e painel).
7. **Visão geral com alertas e inadimplência.**
8. Piloto com a primeira clínica.

---

## 12. Decisões pendentes

| # | Assunto | Por que importa | Proposta |
|---|---|---|---|
| D12 | Plano da gestão pela família | A clínica paga, mas num plano mais barato que o Plano Clínica (12/12/2026). | Definir o preço; até lá vale o Plano Clínica. |
| D8 | Prazo de guarda dos registros do período de contrato | Eles ficam fora da retenção por plano (6.5), mas precisam de um prazo e de uma regra de eliminação. | Definir com apoio jurídico, considerando as regras de guarda de prontuário. |

### Decididas

| # | Decisão | Data |
|---|---|---|
| D1 | Registros feitos durante um contrato ficam fora da retenção por plano, com regra própria de guarda (seção 6.5). | 05/12/2026 |
| D3 | O técnico vê os registros de todos os pacientes da clínica; o administrativo vê só cadastro, equipe e contrato (seção 4). | 05/12/2026 |
| D2 | Regras puras do app usadas pelo painel por submódulo git do Cuidado em Dia, fixado numa tag (só `src/regras/` e `src/tipos/`). Pacote privado no futuro. | 05/12/2026 |
| D4 | Familiar responsável sem conta: convite por CPF; ele cria a conta no primeiro acesso e aceita. | 05/12/2026 |
| D6 | Piloto sem gateway; o Console conta os pacientes ativos desde o início para faturar manualmente depois. | 05/12/2026 |
| D7 | Painel em `nexxiva.com.br/aplicativos/web/clinica` no piloto; domínio próprio depois. | 05/12/2026 |
| D5 | CPF da pessoa cuidada obrigatório em cadastros novos, com código pesquisável (`cpf_hmac`); pessoa que já existe só entra em contrato com aprovação do titular no app (seção 13). | 05/12/2026 |
| D9 | Quando o contrato começa, todos os Responsáveis da família (titular e Corresponsáveis) viram Familiares: acompanham tudo, mas não mexem nos cuidados, que ficam com a clínica. | 07/12/2026 |

---

## 13. CPF da pessoa cuidada e pessoa que já existe (D5, decidida)

### Como é hoje

- `salvar_pessoa_cuidada` cria a pessoa e, na mesma transação, cria o vínculo de quem cadastrou como
  Responsável titular. Os demais membros entram só por convite (`convites_cpf`), pelo CPF **da conta**
  de quem é convidado.
- O CPF da pessoa cuidada é opcional (`DadosPessoa.cpf` em `src/regras/cadastros/pessoas.ts`) e fica
  dentro de `pessoas_cuidadas.dados`, cifrado. Não existe código do CPF (HMAC) da pessoa cuidada, e
  a chave do HMAC mora só na Edge Function `contas`.

### Decisão

1. **CPF da pessoa cuidada obrigatório** em todo cadastro novo, no app e no painel.
2. **Coluna nova `pessoas_cuidadas.cpf_hmac`**, calculada pela Edge Function `contas` (mesma chave
   dos CPFs das contas), com índice único quando preenchida. O CPF continua também em `dados`, cifrado.
3. **Pessoas que já existem sem CPF** continuam funcionando. O app pede o CPF na próxima edição do
   cadastro, e ele é exigido antes de qualquer contrato com clínica.
4. **Pessoas que já existem com CPF:** uma rotina única (Edge Function, rodada pelo Console) decifra,
   calcula o código e preenche a coluna. CPFs repetidos não entram no índice e viram uma lista no
   Console para tratar caso a caso.
5. **Clínica cadastrando um paciente:** o administrativo digita o CPF.
   - Não existe: o painel cria a pessoa **sem titular**, com o contrato em `aguardando_familiar`
     (função nova; `salvar_pessoa_cuidada` não serve porque faz de quem cadastra o titular).
   - Já existe: o painel não mostra nenhum dado da pessoa. Cria um **pedido de contrato** que o
     titular (ou, sem titular, os Responsáveis) aprova no app. Aprovado, segue o fluxo da seção 6.1.
   - As buscas por CPF da clínica entram no limite de buscas, como `buscas_cpf` já faz para contas.

---

## 14. Domínio próprio da clínica (proposta, 11/12/2026)

A clínica pode acessar o painel pelo domínio dela (por exemplo, `painel.clinicax.com.br`) sem
cópia da aplicação: o mesmo site atende todos os domínios, e o painel reconhece a clínica pelo
endereço.

### Hospedagem

| Fase | Como | Limite |
|---|---|---|
| Piloto e primeiras clínicas | Domínio personalizado no próprio app do Amplify; a clínica cria um CNAME | 5 domínios por app (cota ajustável com pedido à AWS) |
| Escala | CloudFront SaaS Manager: uma distribuição multi-tenant na frente do mesmo painel; cada clínica é um tenant com o domínio dela e certificado ACM emitido, validado e renovado automaticamente | Pensado para muitos domínios |

- Recomendar **subdomínio** (`painel.` ou `cuidado.`), que funciona com CNAME simples em qualquer
  provedor de DNS; o domínio principal da clínica continua no site institucional dela.

### Banco (migração no `cuidado-em-dia`)

```sql
create table public.organizacao_dominios (
  dominio         text primary key check (dominio ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  organizacao_id  uuid not null references public.organizacoes (id) on delete cascade,
  situacao        text not null default 'pendente' check (situacao in ('pendente', 'ativo', 'erro')),
  criado_em       timestamptz not null default now()
);
```

- Cadastro e situação pelo Nexxiva Console (`console_dominio_clinica`).
- Função pública `clinica_do_dominio(p_dominio)` devolve só o nome e o logo da clínica, para a tela
  de entrada (nada além disso antes do login).

### Painel

- Na abertura, lê o endereço (`window.location.hostname`): domínio de clínica → tela de entrada com
  nome e logo da clínica, e a sessão fica presa a ela (quem trabalha em duas clínicas usa o endereço
  de cada uma ou o endereço geral da Nexxiva).
- Endereço geral (`nexxiva.com.br/aplicativos/web/clinica`) continua funcionando para todos.

### Liberação de endereços

- A função `contas` só aceita origens autorizadas (CORS): passa a aceitar também os domínios
  `ativo` de `organizacao_dominios`.
- Supabase Auth: incluir cada domínio na lista de URLs de redirecionamento, se o painel usar links
  por e-mail.

### Produto

- Domínio próprio como recurso das faixas maiores do plano da clínica (a decidir junto com os preços).

### Pendências

- D10: domínio próprio entra em qual faixa de preço?
- D11: quem configura o DNS (a clínica, com guia passo a passo, ou a Nexxiva, com acesso dado pela clínica)?

---

## 15. Contrato com gestão pela família (12/12/2026)

Além do contrato em que a clínica faz a gestão (seções 4 a 6), a família pode continuar fazendo a gestão
dos cuidados e contratar a clínica só para **gerir os cuidadores e os atendimentos pontuais de
especialistas** (fisioterapeuta, fonoaudiólogo, enfermeiro etc.). Migração
`20270109120000_clinicas_gestao_pela_familia.sql` do Cuidado em Dia; testes em `docs/testes-gestao-familia.md`.

| Ponto | Gestão pela clínica (`gestao = 'clinica'`) | Gestão pela família (`gestao = 'familia'`) |
|---|---|---|
| Quem escolhe | o administrativo, antes de o contrato começar (`clinica_definir_gestao`) | igual |
| Família quando começa | todos os Responsáveis viram Familiares (D9) | ninguém muda; sem titular, o familiar responsável vira o titular |
| Profissional da clínica | Corresponsável (monta o plano) | Cuidador (registra) e ajusta os **turnos** (política própria em `eventos`) |
| Plano de cuidados | a clínica | a família, pelo app |
| Quem muda a equipe da clínica | só a clínica (técnico/administrativo) | igual: a família não tira nem troca o papel de quem veio da clínica |
| Rescisão pela família | familiar responsável | familiar responsável ou titular |
| Fim do contrato | sucessor, caminho, cortesia ou congelamento | só a equipe da clínica sai |
| Plano | Plano Clínica | Plano Clínica por enquanto; plano mais barato a definir (D12) |

- A pessoa com contrato em andamento não conta nos limites do plano do titular (`pessoas_do_titular`, `trava_equipe`).
- Especialidades (27/12/2026, migrações `20270311120000` e `20270312120000`): lista **única para todas as clínicas**, em
  texto livre (`especialidades`, sem repetir por acento, maiúscula ou espaço), que o Console cadastra, corrige e exclui; e
  várias por **pessoa** (`pessoa_especialidades`, cadastro central: valem em todas as clínicas dela). O administrativo define em Equipe (cadastro e ficha), todos veem na equipe do paciente, e a
  busca da tela Equipe aceita nome, CPF ou especialidade. `organizacao_membros.especialidade` ficou sem uso.

## 16. Menu Contratos (16/12/2026)

Pedido do Everson: um menu **Contratos** no Clínicas, só do administrativo, que mostra primeiro os contratos vigentes e
é o único lugar onde entra paciente novo (o botão "Novo paciente" saiu da tela de Pacientes).

### Banco (`cuidado-em-dia`, migração `20270127120000_clinicas_menu_contratos.sql`)

- `contratos.numero`: número sequencial **por clínica**, dado na criação e que nunca muda (gatilhos). Os contratos que já
  existiam foram numerados pela data de criação. O painel mostra como "Nº 0007".
- `clinica_contratos(org, encerrados)`: a lista (vigentes = aguardando, ativo e em aviso prévio).
- `clinica_contrato(contrato)`: um contrato com as **pessoas do contrato**: a família do paciente no app e os convites da
  família em aberto. São as mesmas pessoas da aba Família do paciente, então quem é adicionado lá aparece aqui.
- `clinica_criar_contrato(...)`: paciente, gestão, familiar responsável, até 10 outros familiares e aviso prévio, tudo numa
  transação. Se a pessoa já usa o app, vira pedido ao titular, sem familiares.
- `clinica_contrato_aceita_familiar(contrato)`: confere se o administrativo pode adicionar familiar ao contrato.
- Telefone do responsável: só aparece o de quem já aceitou ser o familiar responsável ou o de quem teve a conta criada pela
  própria clínica (auditoria `clinica_conta_criada`).
- Todas conferem que quem chama é o administrativo da clínica.

### Função `contas`

- `criar_contrato_clinica`: cria as contas dos familiares sem conta (nome, CPF, e-mail, celular, endereço opcional e senha
  inicial, com `senha_inicial` para forçar a troca no 1º acesso), chama `clinica_criar_contrato` e guarda os CPFs dos
  convites cifrados. Se algo falhar, apaga as contas que acabou de criar. A senha não volta na resposta e não é guardada.
- `adicionar_familiar_clinica`: o mesmo para um familiar a mais, pela página do contrato ou pela aba Família do paciente.

### Painel

- `/contratos` e `/contratos/[id]`; gaveta "Novo contrato" (`componentes/contratos/novo-contrato.tsx`).
- A senha inicial aparece **uma vez**, na tela, com "Copiar os dados de acesso". Não vai por e-mail.
- O familiar responsável continua precisando aceitar o convite no app: o contrato começa no aceite, como antes.
- O aviso prévio é combinado no contrato e aparece na página do contrato; a aba Contrato do paciente mostra o número do
  contrato no lugar do aviso prévio, com o botão "Abrir o contrato".

### Ordem para publicar

1. Migração do RT na equipe (`20270123120000`, ainda não está em produção).
2. Migração `20270127120000_clinicas_menu_contratos.sql`.
3. Função `contas`.
4. Painel.
