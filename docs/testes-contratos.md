# Testes do menu Contratos (16/12/2026)

Antes: banco com a migração `20270125120000_clinicas_menu_contratos.sql` e a função `contas` nova publicadas no
ambiente de desenvolvimento. Entrar no painel como o responsável administrativo de uma clínica ativa.

1. O menu mostra **Contratos** logo abaixo de Pacientes. Entrando como técnico, o menu não aparece.
2. **Contratos** → lista dos vigentes com Nº, paciente, responsável, telefone do responsável e status. **Encerrados**
   mostra só os que acabaram. A busca acha pelo nome ou pelo número.
3. **Novo contrato** → CPF de uma pessoa nova → **Continuar**. Preencher nome e nascimento do paciente, a gestão, o
   familiar indicado (CPF sem conta: nome, e-mail, celular, senha inicial) e mais um familiar com CPF de quem já tem conta
   (aparece o primeiro nome com asteriscos). Aviso prévio: 45 dias. **Criar o contrato**.
   - Aparece "Contrato Nº …" e os dados de acesso só do familiar com conta nova. **Copiar os dados de acesso** copia o
     texto. Depois de fechar, a senha não aparece mais em lugar nenhum.
   - No app, o familiar indicado entra com o CPF e a senha inicial, o app pede uma senha nova, e o convite da clínica
     aparece. Ao aceitar, o contrato fica **Ativo**.
4. Repetir um CPF entre os familiares (ou usar o CPF do paciente): aparece o aviso e o botão fica desligado.
5. **Novo contrato** com o CPF de quem já usa o app → pedido ao titular, sem familiares. Na lista, o paciente aparece com o
   primeiro nome e asteriscos e o status "Aguardando o titular".
6. Abrir um contrato → número, status, gestão, aviso prévio combinado, datas, responsável e **Pessoas do contrato**.
   **Adicionar familiar** com CPF novo → a conta é criada e os dados de acesso aparecem uma vez.
7. Página do paciente → aba **Família** → **Adicionar familiar**. A pessoa aparece também em Contratos → o contrato →
   Pessoas do contrato.
8. Página do paciente → aba **Contrato**: mostra o número do contrato (não mais o aviso prévio) e **Abrir o contrato**.
9. **Pacientes** não tem mais o botão "Novo paciente". O atalho do Início agora é **Novo contrato**.
