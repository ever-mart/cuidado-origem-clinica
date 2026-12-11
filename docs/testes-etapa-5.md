# Etapa 5 — equipe do paciente, registros e plano de cuidados — testes

Tudo no **desenvolvimento** (`gcgqozvtnazefrzmwpvo`). Contas de teste (senha `Teste@2026`):
Ricardo `922.347.719-00` (técnico), Camila `365.792.048-00` (administrativa), Jorge `545.463.888-96` (família).
Precisa também de **uma conta de profissional** e **uma de cuidador** (contas comuns do app de desenvolvimento; se não
tiver, crie no app com CPFs de teste válidos). Paciente: "Dona Teste Clínica" (etapa 4), com contrato **Ativo**.

## Preparar (uma vez)

1. **Banco**, na pasta `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas` (branch `ajuste/clinicas-etapa-5`):
   ```powershell
   $env:URL_PROD = '...'   # Session pooler da produção (só leitura)
   $env:URL_DEV  = '...'   # Session pooler do desenvolvimento
   node scripts\montar-ambiente-dev.mjs --so-migracoes
   ```
   Aplica `20261230120000_clinicas_equipe_e_registros`.
2. **SQL Editor do desenvolvimento** (opcional): colar
   `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas\supabase\roteiros\testar-clinicas-equipe.sql` →
   "TODOS OS TESTES DA EQUIPE DO PACIENTE PASSARAM".
3. **Painel:** `F:\nexxiva\cuidado-origem-clinica` (branch `ajuste/etapa-5`) → `npx expo start --web`.
   Na primeira vez depois de trocar de branch: `git submodule update --init` (traz as regras do app, pasta `vendor`).
4. **Função `contas`** no desenvolvimento: publicar
   `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas\supabase\functions\contas\index.ts` (cadastro de membros).
   O passo 1 aplica também `20261231120000_clinicas_cadastro_de_membros`, `20270101120000_clinicas_senha_do_membro`
   e `20270102120000_clinicas_contatos_e_celular` (médicos, contatos de suporte e celular da equipe).

## Testes

### Ajustes anotados de 09/12 (itens 1 a 10)

1. Equipe → Adicionar membro → CPF novo → Profissional: digitar o Conselho e o Nº do registro. A gaveta não desliza nem corta os textos.
2. Plano de cuidados → Novo procedimento: "Quando acontece" com as etapas 1, 2 e 3 fechadas e vermelhas; abrir uma fecha a outra; preenchida fica verde. Um cuidado já salvo abre com as etapas verdes.
3. Adicionar horário: digitar 2200 → 22:00; digitar 8 e sair do campo → 08:00. Vale também no "Começa às" do Turno.
4. Rolar a página até Consultas → Nova consulta: a gaveta ocupa a tela toda. No topo, "Novo cuidado" mostra os tipos (inclusive Novo turno).
5. Os cartões de tipo abrem e fecham (um por vez; Medicamentos começa aberto). Fechado mostra quantos itens tem e o alerta de estoque mínimo.
6. e 8. Aba **Contatos** do paciente: Médicos e Contatos de suporte. O profissional da equipe cadastra, edita e remove; o técnico, o administrativo e o cuidador só veem. Conferir no app (Pessoas → Médicos / Contatos de suporte) depois de sincronizar.
7. Nova consulta → Médico: escolher o médico traz telefone e endereço (dá para mudar). Conferir no app que a consulta mostra o médico.
9. Aba Equipe do paciente: o celular de cada pessoa; com WhatsApp abre o WhatsApp, sem WhatsApp abre a ligação.
10. Aba Registros: filtros Medicamentos, Medições, Controles diários, Atividades, Procedimentos, Consultas, Ocorrências, Plantões e Agenda.

### Início do Profissional Responsável (aprovado em 09/12)

Entrar com um profissional que está na equipe de pacientes ativos. No Início: Hoje / 7 dias / 30 dias e os 12 indicadores
(1 doses no horário — até 30 min do previsto, com a comparação com o período anterior; 2 doses não dadas; 3 medições fora da referência;
4 ocorrências e as sem atendimento; 5 estoque no mínimo; 6 consultas dos próximos 7 dias; 7 plantões cobertos; 8 pendências abertas;
9 pacientes que precisam de atenção, clicar abre o paciente; 10 gráfico por dia, passar o mouse mostra o dia; 11 o que falta hoje,
atrasados primeiro; 12 desde o último acesso). Conferir alguns números com o app (tela Hoje e Relatórios) do mesmo paciente.
Quem é técnico ou administrativo e também profissional vê os indicadores abaixo da parte da clínica.

### 0. Cadastro de membros (administrativo) — ajustes de 09/12
1. Camila → **Equipe** → **Adicionar membro** → CPF de quem **não** tem conta → preencher nome, e-mail, celular, função
   **Profissional (Responsável)**, vínculo, senha inicial → **Cadastrar e convidar** → tela com os dados de acesso →
   **Enviar por e-mail** (abre o seu e-mail com a mensagem pronta) ou **Copiar**.
2. Num navegador anônimo: entrar no painel com esse CPF e a senha inicial → aparece **"Crie a sua senha"** (obrigatório) →
   depois, o convite da clínica no Início → **Aceitar**. A mesma senha nova vale no app.
3. Repetir com o CPF de alguém que **já tem** conta (ex.: Jorge): aparece "Já tem conta: Jorge ****" e o e-mail mascarado →
   escolher **Cuidador** → **Enviar o convite**; a pessoa aceita no painel com a senha dela.
4. **Equipe**: filtro por função (Cuidador, Profissional, Responsável técnico, Administrativo) e a lista separada por função.
   Clicar numa pessoa → ficha com e-mail, celular, CPF mascarado e nº de pacientes → trocar **Profissional** para
   **Cuidador** → **Salvar**: na equipe do paciente ela passa a aparecer como Cuidador (no app, deixa de mudar cuidados).

### A. Equipe do paciente (técnico)
1. Ricardo → Pacientes → Dona Teste Clínica → aba **Equipe** → **Adicionar** → (dá para **buscar por nome ou CPF**) → marcar o profissional e o cuidador →
   "2 pessoas entraram na equipe". Na lista: profissional com a etiqueta **Profissional**, cuidador com **Cuidador**.
2. Camila (administrativa) abre o mesmo paciente: vê a Equipe, mas **sem** "Adicionar" nem "Tirar"; e **não** vê as abas
   Registros e Plano de cuidados.
3. **App** (profissional): a Dona Teste Clínica aparece na lista de pessoas, como **Corresponsável** (pode mudar os
   cuidados). **App** (cuidador): aparece como **Cuidador** (registra, não muda cuidados).

### B. Plano de cuidados no painel (profissional)
1. Profissional entra no **painel** → menu **Pacientes** (só aparece a Dona Teste Clínica) → aba **Plano de cuidados**.
2. **Novo medicamento** → "Losartana 50 mg", 1 comprimido, oral, Todos os dias, 08:00, 20:00 → **Salvar**.
   Aparece na tabela com "08:00 e 20:00 · todos os dias".
3. **App** (cuidador ou profissional), depois de sincronizar: o medicamento aparece nos cuidados e na agenda de hoje.
4. No **app**, o profissional muda o horário para 09:00, 21:00 → no **painel**, recarregar: o plano mostra 09:00 e 21:00.
5. Painel → clicar no medicamento → **Suspender** → etiqueta **Suspenso**; no app ele sai da agenda.
6. **Novo cuidado** → Medição → Pressão arterial (unidade e faixa já preenchidas) → Salvar. **Novo turno** → 07:00, 12 h,
   seg. a sex. → Salvar. Editar o turno → **Excluir** → some da lista.
7. Ricardo (técnico) abre o Plano: vê tudo, **sem** os botões de criar e editar.

### C. Registros
1. No **app**, o cuidador registra uma dose do Losartana e uma medição de pressão.
2. Painel (Ricardo) → aba **Registros**: aparecem a dose e a medição com o nome do cuidador; os filtros **Doses**,
   **Medições** e **Plano** mostram só cada tipo; **Hoje / 7 / 30 / 90 dias** mudam o período; "Filtrar por pessoa"
   com o nome do cuidador mostra só os registros dele.
3. Camila (administrativa) **não** tem a aba Registros.

### D. Tirar da equipe e desligar
1. Ricardo → Equipe → **Tirar** o cuidador → confirmar → ele sai da lista; no app, a pessoa some para ele; os registros
   dele continuam na aba Registros.
2. Camila → Equipe (menu) → **desligar** o profissional → ele sai também da equipe do paciente e perde o paciente no app.

## Limpar depois
Os testes da etapa 4 já explicam como apagar a pessoa de teste (os eventos e vínculos vão junto).
