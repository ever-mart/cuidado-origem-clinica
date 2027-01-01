# Testes: menu Financeiro (23/12/2026)

Antes: migração `20270217120000_clinica_ve_faturas_e_notas.sql` do Cuidado em Dia
(depende da 20270215120000 e da 20270216120000).

1. Entrar como **administrativo**: aparece o menu **Financeiro**, com as faturas
   aprovadas, o que está em aberto e os preços combinados.
2. Fatura **em revisão** no Console não aparece. Depois de aprovada, aparece.
3. Abrir uma fatura a pagar e tocar em **Pagar**: abre a página do Asaas.
4. Depois de paga, a situação vira **Paga**, com data e forma de pagamento.
5. Nota emitida: aparecem o número e, quando o Asaas envia, o PDF.
6. Desconto: aparece o valor, sem o motivo escrito no Console.
7. **Previsto no mês atual**: aparece no topo, com o valor até ontem. Tocar mostra os
   dias já contados e a previsão até o fim do mês. Contrato novo ou encerrado muda a
   previsão (migração `20270218120000_clinica_mes_atual_previsto.sql`).
8. **Cálculo por faixa** (27/12/2026): no fim de "ver como foi calculado", o quadro mostra
   preço, pacientes e valor de cada faixa, e a soma é igual ao previsto no mês. Se a
   quantidade mudou no mês, a coluna de pacientes mostra a média, com um aviso.
   **Por contrato** (28/12/2026, migração `20270320120000_financeiro_previsao_por_paciente.sql`):
   sem fração de paciente. Quem conta o mês todo aparece em número inteiro na faixa dele;
   cada contrato que não cobre o mês todo (termina ou começa no meio do mês) vira uma linha
   própria, na faixa mais alta, com "Contrato Nº 0013 · Nome" e embaixo "01/12 a 27/12 ·
   27 de 31 dias". Faixas sem ninguém somem. A soma continua igual ao previsto no mês.
   A gaveta fica mais larga (620). Sem a migração, aparece o quadro antigo, com a média.
   Conta automática da divisão: `npm run test:previsto`.
9. **Reajuste** (31/12/2026, migração `20270404120000_clinica_financeiro_proximo_reajuste.sql`): no quadro
   **Preços combinados** aparece "Reajuste: pelo IPCA, a cada 12 meses" e, se a clínica tem início do
   contrato no Console, "Próximo reajuste previsto: dd/mm/aaaa" (12 meses depois do início do contrato ou do
   último reajuste). Reajuste já marcado no Console: "Próximo reajuste marcado para". Passou a data e o
   reajuste não foi aplicado: "Reajuste previsto desde". Sem início do contrato, ou sem a migração, só a
   linha do IPCA aparece.
10. Entrar como **técnico** ou **profissional**: não há menu Financeiro e o endereço
   `/financeiro` mostra só um aviso.
