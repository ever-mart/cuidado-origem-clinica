/**
 * app.config.js — completa o app.json com o endereço base do ambiente.
 *
 * Sem nada: produção (/aplicativos/web/clinica, o que está no app.json).
 * CLINICA_AMBIENTE=desenvolvimento: ambiente de testes (/aplicativos/dev/clinica).
 * Quem define isso na publicação é o scripts/gerar-web.mjs.
 */
const { ambienteAtual } = require('./scripts/ambientes.cjs');

module.exports = ({ config }) => {
  const ambiente = ambienteAtual();
  return {
    ...config,
    experiments: { ...config.experiments, baseUrl: ambiente.base },
  };
};
