# Testes: criar conta direto no painel

Ambiente de testes: nexxiva.com.br/aplicativos/dev/clinica. Não precisa de migração nem de publicar a função "contas": o painel usa a ação "criar" que o app já usa.

1. **CPF sem conta e sem convite.** Em Entrar, clique em "Criar conta", preencha nome completo, CPF, e-mail, celular e senha. Esperado: tela "Conta criada" com o aviso de que é preciso receber um convite da Nexxiva (ou da clínica, para profissionais). Nenhuma função do painel abre. Entrar com esse CPF mostra o mesmo aviso (em amarelo).
2. **CPF sem conta, com convite de RT/ADM.** No Console, convide um CPF novo como responsável técnico ou administrativo. No painel, crie a conta com esse CPF. Esperado: o painel abre direto no Início com o convite (Aceitar / Recusar). Ao aceitar, o menu aparece com as funções do convite.
3. **CPF sem conta, com convite de PR.** A clínica convida um CPF novo como profissional de saúde. Mesmo resultado do teste 2, com as telas do profissional.
4. **CPF que já tem conta.** Esperado: "Este CPF já tem conta no Cuidado em Dia. Volte e entre com o CPF e a senha".
5. **E-mail já usado por outra conta.** Esperado: "Este e-mail já é usado por outra conta".
6. **Validações.** Nome sem sobrenome, CPF inválido, celular incompleto, senhas diferentes: cada campo mostra o erro, como no app.
7. **Depois, no app.** Entrar no Cuidado em Dia com a conta criada no painel: o app pede o aceite dos termos (como em qualquer 1º acesso) e o endereço fica em branco no Perfil.
