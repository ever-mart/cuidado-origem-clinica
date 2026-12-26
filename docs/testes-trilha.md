# Testes da trilha do paciente (assistente, fase 1)

Proposta aprovada pelo Everson em 26/12/2026 ("Assistente do Clínicas: proposta").
Precisa da migração `20270304120000_clinicas_trilha_do_paciente.sql` do Cuidado em Dia.

## O que é

- **Página do paciente:** acima das abas, o cartão "Preparação do paciente" com 6 etapas
  (contrato, equipe da clínica, aceite da família, equipe do paciente, plano e turnos, escala),
  quem faz cada uma e o botão "Continuar" na etapa que é de quem está logado.
- **Início (técnico e administrativo):** o cartão "Pacientes em preparação", primeiro o que é
  "Com você", depois o que está com outra pessoa.
- O paciente sai da preparação quando todas as vagas dos próximos 7 dias têm cuidador.
  A trilha some sozinha.

- **Ícone de lista na barra de cima:** abre o assistente. O primeiro passo é "1. Criar o contrato"
  (paciente novo): para o administrativo, "Criar contrato" abre o Novo contrato no menu Contratos.
  Abaixo, os pacientes em preparação.

## Roteiro

0. Como **administrativo**, abra o assistente pelo ícone da barra de cima e toque em "Criar contrato":
   o Novo contrato abre direto. Com outro perfil, o passo aparece sem botão, dizendo que é do administrativo.

1. Numa clínica sem cuidadores, crie o contrato.
   - Início: o paciente aparece com "Cadastrar a equipe da clínica", com você.
   - Página do paciente: "Continuar" abre o menu Equipe.
2. Cadastre um cuidador. A etapa 1 fica feita; a atual vira "Aceite da família", com a Família
   (sem botão). Se o convite vencer, a etapa volta para o administrativo.
3. O familiar aceita no app. Entre como **técnico**: "Montar a equipe do paciente", com você.
   "Continuar" abre a aba Equipe. O administrativo vê a mesma linha como "Com: Responsável técnico".
4. Ponha um coordenador de cuidados (profissional da clínica) na equipe. A etapa vira "Plano de
   cuidados e turnos", com o coordenador. Entre como esse **coordenador de cuidados**: na página do paciente, "Continuar" abre o Plano de cuidados.
5. Cadastre um turno. A etapa vira "Montar a escala", com o técnico, mostrando as vagas sem cuidador
   dos próximos 7 dias.
6. Escale cuidadores em todas as vagas. A trilha some da página e o paciente sai do Início.
7. Entre com uma conta que é **técnico e administrativo** ao mesmo tempo: as etapas 1, 2, 4 e 6
   aparecem como "Com você", sem aviso de passagem entre as duas funções.
8. Gestão pela família: na etapa 5 o texto diz que a família monta os cuidados no app e o
   coordenador de cuidados cadastra os turnos.

O coordenador de cuidados não vê a tela Escalas: para ele a etapa da escala fica sem número, e a trilha some
quando o plano tem turnos.
