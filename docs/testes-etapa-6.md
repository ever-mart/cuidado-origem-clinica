# Testes da etapa 6 — rescisão do contrato

Protótipo aprovado em 09/12/2026 (`G:\Meu Drive\Nexxiva\Sugestões\etapa-6-rescisao-prototipo.png`).
Decisões: "Outra clínica" = o familiar responsável vira titular e a nova clínica manda o pedido de contrato
(fluxo da etapa 4); só quem pediu a rescisão desiste, enquanto o aviso prévio corre.

## Preparar (uma vez)

1. **Banco**, na pasta `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas` (branch `ajuste/clinicas-etapa-6`):
   ```powershell
   $env:URL_PROD = '...'   # Session pooler da produção (só leitura)
   $env:URL_DEV  = '...'   # Session pooler do desenvolvimento
   node scripts\montar-ambiente-dev.mjs --so-migracoes
   ```
   Aplica `20270103120000_clinicas_rescisao` (e a `20270102120000_clinicas_contatos_e_celular`, se ainda faltar).
2. **SQL Editor do desenvolvimento** (opcional): colar
   `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas\supabase\roteiros\testar-clinicas-rescisao.sql` →
   "TODOS OS TESTES DA RESCISAO PASSARAM".
3. **Função `notificar`** no desenvolvimento: publicar de novo
   `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas\supabase\functions\notificar\index.ts` (tipo novo "contrato").
   Sem isso tudo funciona, só não chega o aviso no celular.
4. **Painel:** ZIP `G:\Meu Drive\Nexxiva\cuidado-origem-clinica-web-DESENVOLVIMENTO.zip` (branch `ajuste/etapa-6`).
5. **App:** versão 1.7.0 (tela "Contrato com a clínica", faixa na tela Hoje e o aviso "contrato"). Precisa de um APK de
   desenvolvimento novo.

## Testes

Use um paciente com contrato **ativo**, equipe montada e pelo menos dois familiares no app (um é o indicado).

### A. Pedido pela clínica (painel, administrativo)
1. Paciente → Contrato → **Pedir rescisão**: escolher o motivo, observação → Confirmar. A data do fim = hoje + aviso prévio.
2. O contrato fica **Em aviso prévio**, com a contagem e o **Andamento da rescisão**.
3. No app, toda a família vê na tela Hoje "O contrato com … termina em N dias" (A1). Tocar abre "Contrato com a clínica".
4. Painel → Início do administrativo: "em aviso prévio" com a data.
5. **Desistir da rescisão** (painel): volta a ativo; a faixa some do app depois de sincronizar.

### B. Pedido pela família (app, familiar responsável)
1. Pessoas → Contrato com a clínica → **Pedir rescisão** (A3).
2. Painel: o Início mostra "a família pediu a rescisão"; na aba Contrato, o administrativo **não** tem "Desistir".
3. App (indicado): "Desistir da rescisão" aparece e funciona.

### C. Escolha de como continuar (app)
1. O indicado escolhe Plano próprio / Gratuito / Outra clínica → Confirmar (A2). Dá para mudar até o fim.
2. Outro familiar: vê "Aguardando … escolher" e **Assumir como familiar responsável** (só enquanto ninguém escolheu).
3. Painel: o andamento mostra quem escolheu e o caminho.

### D. Fim do contrato (sem esperar o aviso)
No SQL Editor do **desenvolvimento**, para o contrato do teste:
```sql
update public.contratos set encerra_em = now() - interval '1 minute' where id = 'ID-DO-CONTRATO';
select public.rescisoes_do_dia();
```
- Com escolha: o indicado vira **titular**; no plano próprio, sem assinatura, ganha 30 dias de cortesia; a equipe da
  clínica não vê mais a pessoa no app.
- Sem escolha: o indicado vira titular no Gratuito e a pessoa fica **somente leitura** (A4): faixa vermelha, e
  registrar dá a mensagem do contrato. Pessoas → Contrato com a clínica → **Continuar como titular** libera.
- Painel: Pacientes → filtro **Encerrados**; abrir mostra só Registros (todo o período do contrato) e Contrato
  ("Como terminou"). O técnico e quem era da equipe veem os registros; o administrativo não.

### E. Lembretes
Contrato em aviso sem escolha com o fim daqui a 5 dias → `select public.rescisoes_do_dia();` → chega o aviso no
celular do indicado (e não repete no dia seguinte). No último dia, chega o segundo.

### F. Retenção (D1)
Registros do período do contrato não entram como "excedentes" mesmo no Gratuito depois do fim (não aparecem no aviso de
dados além do período do plano).
