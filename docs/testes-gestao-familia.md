# Contrato com gestão pela família — testes

Pedido de 12/12/2026. Um novo tipo de contrato: a **família continua fazendo a gestão dos cuidados**
(titular e Corresponsáveis seguem como estão) e a **clínica cuida dos cuidadores e dos atendimentos de
especialistas** (fisioterapeuta, fonoaudiólogo, enfermeiro etc.). O tipo antigo continua igual
("gestão pela clínica").

Tudo no **desenvolvimento**.

## Branches

| Repositório | Branch | O que tem |
|---|---|---|
| `cuidado-em-dia` | `ajuste/contrato-gestao-familia` | Migrações `20270109120000_clinicas_gestao_pela_familia` e `20270110120000_dados_de_teste_gestao_familia`, app 1.9.0, função `console-dados-teste`. Já traz a rescisão, os chats e os dados de teste parametrizados (PR 1). |
| `cuidado-origem-clinica` | `ajuste/contrato-gestao-familia` | Painel: escolha do tipo, aba Contrato, Plano (só turnos), Equipe (especialidade). |
| `nexxiva-console` | `ajuste/dados-teste-gestao-familia` | Dados de teste: "Quem faz a gestão dos cuidados". |

## Preparar (uma vez)

1. **Banco:** aplicar as migrações da branch do `cuidado-em-dia` (`node scripts\montar-ambiente-dev.mjs --so-migracoes`).
2. **SQL Editor do desenvolvimento** (opcional): colar `supabase/roteiros/testar-clinicas-gestao-familia.sql` →
   "TODOS OS TESTES DA GESTAO PELA FAMILIA PASSARAM".
3. **Funções:** publicar `console-dados-teste` no desenvolvimento.
4. **Painel** e **Console** nas branches acima.

## Testes

### Dados de teste (Console)

1. Plataforma → Dados de teste → Cuidado em Dia + Clínicas → "Quem faz a gestão dos cuidados": **A família**.
   Aparece o contador "Responsáveis da família". Gerar 1 pessoa, 1 Responsável, 1 Familiar, 2 Cuidadores.
2. No painel, o paciente aparece com a etiqueta **Gestão pela família**. No app, o RF é o titular e vê a faixa
   "A família faz a gestão dos cuidados; a clínica cuida dos cuidadores e dos atendimentos de especialistas".

### Paciente novo (painel → app)

3. Pacientes → Novo paciente → CPF novo → "Quem faz a gestão dos cuidados": **Gestão pela família**. O texto do
   familiar responsável muda ("vira o Responsável titular").
4. Aba Contrato: cartão "Gestão dos cuidados" com a escolha (dá para trocar enquanto aguarda o familiar).
5. O familiar aceita no app: o convite já explica que ele vira o titular. Depois de aceitar, ele é **Responsável
   titular** e consegue mudar cuidados e turnos. No painel, a aba Contrato não deixa mais trocar o tipo.

### Pessoa que já usa o app

6. Novo paciente → CPF de quem já usa o app → escolher **Gestão pela família**. A lista "Se o titular aprovar" muda.
7. No app do titular, o pedido mostra "a família continua fazendo a gestão dos cuidados". Aprovar: ninguém da família
   perde o papel (titular e Corresponsáveis continuam).

### Equipe e plano

8. Equipe (menu) → abrir um profissional → **Especialidade** (ex.: Fisioterapeuta) → Salvar. Na aba Equipe do paciente,
   a especialidade aparece ao lado do nome.
9. Técnico monta a equipe do paciente com um profissional: ele entra como **Cuidador** (não como Profissional).
10. O profissional abre o paciente → Plano de cuidados: **Novo turno** e **Editar** turno funcionam; os cuidados ficam
    só para ver. No app, o turno novo aparece para a família.
11. No app, a família (Responsável) tenta tirar da equipe ou trocar o papel de quem veio da clínica: aparece
    "Esta pessoa veio da clínica: só a clínica muda a equipe dela."

### Rescisão

12. No app, o titular abre Pessoas → Contrato com a clínica: texto da gestão pela família; **Pedir rescisão** funciona
    (o titular também pede, não só o familiar responsável). Não aparece "Como você quer continuar?".
13. No painel, a aba Contrato mostra "A família continua como está" no andamento.
14. No fim do aviso (ou forçando `encerra_em` no SQL e rodando `select public.rescisoes_do_dia();`): só a equipe da
    clínica sai; a família continua com o titular e nada fica "somente leitura".

### Plano (anotado para depois)

- Por enquanto vale o **Plano Clínica** nos dois tipos (a clínica paga). Um plano mais barato para a gestão pela
  família fica para depois.
