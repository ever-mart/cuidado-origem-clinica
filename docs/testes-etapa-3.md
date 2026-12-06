# Etapa 3 — painel: login, convites, documentos e equipe — testes

Tudo no **desenvolvimento** (`gcgqozvtnazefrzmwpvo`). Contas de teste (senha `Teste@2026`):
Ricardo `922.347.719-00`, Camila `365.792.048-00`, Jorge `545.463.888-96`.

## Preparar (uma vez)

1. **Banco** (PowerShell), na pasta `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas` (branch
   `ajuste/clinicas` do Cuidado em Dia):
   ```powershell
   $env:URL_PROD = '...'   # Session pooler da produção (só leitura)
   $env:URL_DEV  = '...'   # Session pooler do desenvolvimento
   node scripts\montar-ambiente-dev.mjs --so-migracoes
   ```
   Aplica `20261222120000_clinicas_e_contratos` e `20261224120000_painel_da_clinica`.
2. **Função `contas`** no desenvolvimento: publicar a da mesma pasta
   (`supabase/functions/contas/index.ts`). Sem ela, o painel entra como celular e os convites falham.
3. **Console de desenvolvimento** da branch `ajuste/clinicas` (`F:\nexxiva\nexxiva-console-clinicas`,
   `npx expo start --web`):
   - Configurações → desligar **"Limitar os aparelhos por conta?"** (o e-mail com o código não sai no
     desenvolvimento; ligue de novo no passo 9);
   - Clínicas → cadastrar `11.222.333/0001-81` com CNES `1234567`;
   - convidar Ricardo como **técnico** (COREN-SP 123456) e Camila como **administrativa**.
4. **Painel**, nesta pasta: `.env` com o desenvolvimento (ver `.env.example`) e `npx expo start --web`.
   Abrir o endereço que o Expo mostrar (termina em `/aplicativos/web/clinica`).

## Testes

1. **Entrada:** CPF errado → "CPF ou senha incorretos…"; Ricardo certo → início "Bem-vindo", com o
   convite da clínica. **Aceitar** → início da clínica: etiqueta *Pendente*, "Você é: Responsável
   técnico", "Falta: alvará sanitário conferido…, registro do técnico…".
2. **Dados e documentos** (Ricardo): enviar um PDF como *Alvará sanitário* sem validade → botão
   desligado; com `31/12/2027` → "enviado. A Nexxiva vai conferir"; enviar outro como *Registro do
   responsável técnico*. Os dois aparecem "Em conferência". Um arquivo .docx → "Envie um PDF, JPG ou PNG".
3. **Console:** a clínica mostra "2 documentos para conferir"; **Abrir o documento** abre o PDF enviado;
   recusar o alvará com motivo → no painel aparece *Recusado* e o motivo; enviar de novo e aprovar os
   dois; **Ativar** a clínica.
4. **Camila** (outro navegador ou aba anônima): aceitar o convite → *Responsável administrativo*;
   etiqueta *Ativa*.
5. **Equipe** (Camila): convidar Jorge (`545.463.888-96`) como *Cuidador*, CLT → "Convite enviado. A
   pessoa já tem conta…"; aparece em "Convites em aberto"; **Cancelar o convite**; convidar de novo.
   Convidar um CPF sem conta (`529.982.247-25`, nome "Fulano Teste") → "…ainda não tem conta…".
6. **Jorge**: entrar → aceitar → início mostra "Você é: Cuidador" e o aviso de que as telas dos
   pacientes chegam nas próximas versões; **não** aparecem "Dados e documentos" nem "Equipe".
7. **Ricardo** (técnico) → Equipe: vê os membros e convites, **sem** convidar nem desligar.
8. **Desligar** (Camila): Jorge → "Desligar da clínica" → confirmar → vai para "Ver os desligados".
   Técnico e administrativo não têm o botão. Jorge recarrega o painel → volta ao "Bem-vindo" sem clínica.
9. **Um painel por conta:** ligar de novo "Limitar os aparelhos por conta?" no Console. Ricardo entra
   no painel num segundo navegador → no primeiro, ao voltar para a aba (ou em até 5 minutos), aparece
   "O painel foi aberto com a sua conta em outro navegador…". O Cuidado em Dia do Ricardo (celular e
   web) **continua** conectado. Console → Contas → Ricardo → Aparelhos mostra "Painel da clínica".
10. **Plantão:** não há como iniciar plantão pelo painel (o banco recusa; coberto pelo roteiro
    `testar-aparelhos.sql`, passo 8b).

## Limpar depois

No SQL Editor do desenvolvimento:
```sql
delete from public.organizacoes where cnpj = '11222333000181';
```
E apagar a pasta da clínica no bucket `clinicas` (Storage).
