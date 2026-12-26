# Etapa 4 — pacientes, familiar responsável, contrato e Plano Clínica — testes

Tudo no **desenvolvimento** (`gcgqozvtnazefrzmwpvo`). Contas de teste (senha `Teste@2026`):
Ricardo `922.347.719-00` (técnico), Camila `365.792.048-00` (administrativa), Jorge `545.463.888-96` (família).
CPFs de pessoas cuidadas de teste (válidos, não são de ninguém): `123.123.123-87` e `456.456.456-00`.

## Preparar (uma vez)

1. **Banco**, na pasta `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas` (branch `ajuste/clinicas`):
   ```powershell
   $env:URL_PROD = '...'   # Session pooler da produção (só leitura)
   $env:URL_DEV  = '...'   # Session pooler do desenvolvimento
   node scripts\montar-ambiente-dev.mjs --so-migracoes
   ```
   Aplica `20261226120000_clinicas_pacientes_e_contratos`.
2. **SQL Editor do desenvolvimento:** colar
   `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas\supabase\roteiros\testar-clinicas-pacientes.sql` →
   "TODOS OS TESTES DOS PACIENTES DA CLINICA PASSARAM".
3. **Função `contas`** no desenvolvimento: publicar
   `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas\supabase\functions\contas\index.ts`.
4. **App:** instalar `G:\Meu Drive\Nexxiva\cuidado-em-dia-DESENVOLVIMENTO.apk` (1.6.0) por cima no celular do Jorge.
5. **Painel:** `F:\nexxiva\cuidado-origem-clinica` (branch `ajuste/painel`) → `npx expo start --web`, entrar como Camila.
   A clínica de teste precisa estar **Ativa** (etapa 3).

## Testes

### A. Pessoa nova (o contrato começa quando o familiar aceita)
1. Painel (Camila) → **Pacientes** → **Novo paciente** → CPF `123.123.123-87` → **Continuar** → abre o cadastro.
2. Nome "Dona Teste Clínica", nascimento `03/04/1946`, familiar responsável Jorge (`545.463.888-96`, "Jorge"),
   aviso prévio `30` → **Cadastrar e enviar o convite** → aviso "Paciente cadastrado…". Na lista: *Aguardando o familiar*,
   "Jorge **** · convite enviado". Aviso prévio `5` → mensagem "De 7 a 365 dias".
3. Abrir o paciente → aba **Contrato**: "O contrato começa quando Jorge **** aceitar…"; **Reenviar o convite** →
   "Convite renovado". Aba **Família**: ninguém ainda; convite em aberto "Familiar responsável".
4. **Início**: "Dona Teste Clínica: aguardando o familiar responsável".
5. **App (Jorge)**, tela Hoje: "Clínica Teste convidou você para ser o familiar responsável de Dona Teste Clínica", com a
   explicação → **Aceitar**. Ao abrir a pessoa: faixa **"Plano Clínica — Fornecido por Clínica Teste…"**. Jorge é
   Familiar (não edita cuidados).
6. **Painel**: o paciente fica **Ativo**, com a etiqueta "Plano Clínica"; aba Família mostra Jorge como **Indicado**.
   Ricardo (técnico) vê a lista e o contrato, mas a aba Família diz "Só o responsável administrativo vê a família".

### B. Pessoa que já usa o app (pedido ao titular)
1. **App (Jorge)** → cadastrar a pessoa "Seu Teste Pedido" com CPF `456.456.456-00` (Jorge vira o titular).
2. **Painel (Camila)** → Novo paciente → CPF `456.456.456-00` → aparece "Esta pessoa já usa o Cuidado em Dia" (nenhum
   dado dela) → **Enviar o pedido ao titular**. Na lista: "CPF ***.456.456-** · Pedido ao titular · Aguardando o titular".
3. **App (Jorge)**, tela Hoje: cartão **Pedido de contrato** — "Clínica Teste quer começar um contrato…", o que muda
   (inclusive "quem é Responsável na família passa a só acompanhar") → **Aprovar**.
4. Jorge deixa de ser Responsável de "Seu Teste Pedido": vira Familiar (não edita cuidados) e vê o selo Plano Clínica.
5. **Painel**: o paciente mostra o nome "Seu Teste Pedido", **Ativo**, Jorge como familiar responsável.

### C. Recusar, cancelar e outros casos
1. Repetir B com outra pessoa e **Recusar** no app → o pedido some da lista da clínica; nada muda para a família.
2. Novo paciente com um CPF novo e **Cancelar o contrato** antes de o familiar aceitar → a pessoa é apagada e some da lista.
3. Novo paciente com o CPF de um paciente que já tem contrato → "Esta pessoa já tem um contrato com uma clínica…".
4. Paciente ativo → aba Família → **Convidar familiar** (CPF do Ricardo) → convite em aberto; Ricardo aceita no app e
   entra como Familiar (só acompanha).
5. Mais de 20 consultas de CPF em uma hora (passo 1 do Novo paciente) → "Muitas consultas de CPF na última hora…".

## Limpar depois

No SQL Editor do desenvolvimento, apagar as pessoas de teste (os contratos vão junto):
```sql
delete from public.pessoas_cuidadas where nome in ('Dona Teste Clínica', 'Seu Teste Pedido');
```
