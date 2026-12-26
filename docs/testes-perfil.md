# Testes: Perfil (clicar no próprio nome, no canto superior direito)

Ambiente de testes: nexxiva.com.br/aplicativos/dev/clinica. Não precisa de migração. A troca de senha precisa da função "contas" publicada com a ação `trocar_senha` (cuidado-em-dia, branch `ajuste/menu-perfil`); o resto usa o que o app já usa.

1. **Abrir.** Clique no seu nome (no celular, no círculo com as iniciais). Esperado: abre a tela Perfil com os seus dados. Vale para todas as funções (RT, ADM e PR).
2. **Endereço.** Digite um CEP. Esperado: rua, bairro, cidade e estado se preenchem. Salve, recarregue a página e confira. Os mesmos dados aparecem no app, em Perfil › Dados cadastrais.
3. **Nome.** Mude o nome e salve. Esperado: o nome no topo muda na hora. O CPF não pode ser alterado.
4. **E-mail.** Com a senha errada: "A senha atual não confere". Com a certa: o e-mail muda, e os próximos códigos vão para ele.
5. **Senha.** Troque a senha. Esperado: o painel continua aberto. Saia e entre com a senha nova, no painel e no app.
