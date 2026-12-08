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
4. **Equipe da clínica:** como Camila (administrativa) → Equipe → convidar a conta do **profissional** (função
   Profissional) e a do **cuidador** (função Cuidador); cada um aceita no painel (Convites recebidos).

## Testes

### A. Equipe do paciente (técnico)
1. Ricardo → Pacientes → Dona Teste Clínica → aba **Equipe** → **Adicionar** → marcar o profissional e o cuidador →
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
