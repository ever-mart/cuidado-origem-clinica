/**
 * app.config.js — completa o app.json com o endereço base do ambiente.
 *
 * Sem nada: produção (/aplicativos/web/clinica, o que está no app.json).
 * CLINICA_AMBIENTE=desenvolvimento: ambiente de testes (/aplicativos/dev/clinica).
 * Quem define isso na publicação é o scripts/gerar-web.mjs.
 *
 * No app.json, "asyncRoutes": false é de propósito (28/12/2026): o padrão do Expo
 * separa cada tela num arquivo, baixado só quando ela abre. Com o painel aberto
 * durante uma publicação, esses arquivos deixavam de existir e a tela ficava em
 * branco depois de "Entrar". Com false, o painel inteiro vem de uma vez.
 */
const { ambienteAtual } = require('./scripts/ambientes.cjs');

module.exports = ({ config }) => {
  const ambiente = ambienteAtual();
  return {
    ...config,
    experiments: { ...config.experiments, baseUrl: ambiente.base },
  };
};
