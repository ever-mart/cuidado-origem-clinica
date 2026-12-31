# Testes do menu Contratos (16/12/2026)

Antes: banco com a migração `20270127120000_clinicas_menu_contratos.sql` e a função `contas` nova publicadas no
ambiente de desenvolvimento. Entrar no painel como o responsável administrativo de uma clínica ativa.

1. O menu mostra **Contratos** logo abaixo de Pacientes. Entrando como técnico, o menu não aparece.
2. **Contratos** → lista dos vigentes com Nº, paciente, responsável, telefone do responsável e status. **Encerrados**
   mostra só os que acabaram. A busca acha pelo nome ou pelo número.
3. **Novo contrato** → CPF de uma pessoa nova → **Continuar**. Preencher nome e nascimento do paciente, a gestão, o
   familiar responsável (CPF sem conta: nome, e-mail, celular, senha inicial) e mais um familiar com CPF de quem já tem conta
   (aparece o primeiro nome com asteriscos). Aviso prévio: 45 dias. **Criar o contrato**.
   - Aparece "Contrato Nº …" e os dados de acesso só do familiar com conta nova. **Copiar os dados de acesso** copia o
     texto. Depois de fechar, a senha não aparece mais em lugar nenhum.
   - No app, o familiar responsável entra com o CPF e a senha inicial, o app pede uma senha nova, e o convite da clínica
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

## Editar as pessoas do contrato (24/12/2026)

Antes: migração `20270224120000_clinicas_editar_pessoas_do_contrato.sql` aplicada e a função `contas` nova publicada.

10. Contrato → **Pessoas do contrato** → clicar no nome de um familiar com conta criada pela clínica que ainda não aceitou o
    convite. Corrigir o e-mail e **Salvar e enviar de novo**: aparecem os dados de acesso com uma senha nova, para mandar por
    WhatsApp ou e-mail, e o convite passa a valer 30 dias. No app, a senha antiga não entra mais; a nova entra e o app pede
    para escolher outra.
11. **Só salvar** muda os dados sem mexer na senha nem no convite.
12. A pessoa entra no app, mas não responde ao convite: a clínica ainda corrige os dados. Depois que ela aceita, a ficha
    avisa que só ela muda.
13. Clicar em quem já tinha conta própria: a ficha explica que só a pessoa muda os dados. Num convite sem conta, dá para
    corrigir o CPF ou o nome e reenviar.
14. Digitar um e-mail que já é de outra conta: aparece "Este e-mail já é usado por outra conta" e nada muda.

## Atualização automática (25/12/2026)

Antes: migração `20270228120000_clinicas_contratos_ao_vivo.sql` aplicada.

15. Deixar **Pacientes** aberto no computador, com um paciente em "Aguardando o familiar", e aceitar o convite no app. Em
    poucos segundos, sem recarregar, o contrato passa para **Ativo** e os números dos filtros mudam.
16. Repetir com o **Início**, **Contratos**, a página do contrato e a página do paciente (aba **Família**) abertos. Na página
    do paciente aparecem as abas novas, mas a aba aberta continua a mesma.
17. Recusar um convite no app também atualiza a tela.

## Pedir rescisão pelo contrato (27/12/2026)

18. **Contratos** → abrir um contrato **Ativo**: abaixo de **Responsável** aparece o cartão **Ações** com **Pedir rescisão**,
    igual ao da aba **Contrato** do paciente. Confirmar: a situação muda para **Em aviso prévio**, com a data do fim.
19. No mesmo contrato, em aviso, aparece **Desistir da rescisão** quando foi a clínica que pediu. Se foi a família, aparece a
    explicação de que só ela desiste.
20. Contrato que ainda não começou ou já encerrado: o cartão **Ações** não aparece.
