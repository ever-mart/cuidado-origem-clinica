# Testes: "Esqueci a senha" na tela de entrada

Ambiente de testes: nexxiva.com.br/aplicativos/dev/clinica. Não precisa de migração nem de publicar a função "contas": o painel usa as ações "recuperar" e "redefinir" que o app já usa.

1. **Caminho normal.** Em Entrar, digite o CPF e clique em "Esqueci a senha". O CPF já vem preenchido. Clique em "Enviar código por e-mail", digite o código que chegou e a nova senha duas vezes. Esperado: a senha muda e o painel abre. A senha nova vale também no app Cuidado em Dia.
2. **Código errado.** Esperado: "Código incorreto ou vencido", com quantas tentativas faltam. Na 5ª, o CPF fica bloqueado por 1 hora.
3. **CPF sem conta.** Esperado: a mesma mensagem de código enviado (o painel não revela se o CPF tem conta) e nenhum e-mail.
4. **Conta de cuidador ou familiar.** Esperado: a senha muda, e a tela Entrar avisa "Senha trocada!" e que essa conta usa só o app.
