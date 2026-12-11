/**
 * ambientes.cjs — os dois ambientes publicados do painel da clínica.
 *
 * Usado pelo app.config.js (endereço base do pacote web) e pelos scripts de
 * publicação (qual .env ler, qual banco conferir e o nome do .zip).
 *
 *  - producao:        nexxiva.com.br/aplicativos/web/clinica  → Supabase de produção
 *  - desenvolvimento: nexxiva.com.br/aplicativos/dev/clinica  → Supabase de desenvolvimento (testes)
 */
const AMBIENTES = {
  producao: {
    base: '/aplicativos/web/clinica',
    arquivoEnv: '.env.production',
    projetoSupabase: 'dukqjhbfwezdzpfstudg',
    zip: 'cuidado-origem-clinica-web.zip',
  },
  desenvolvimento: {
    base: '/aplicativos/dev/clinica',
    arquivoEnv: '.env.desenvolvimento',
    projetoSupabase: 'gcgqozvtnazefrzmwpvo',
    zip: 'cuidado-origem-clinica-web-DESENVOLVIMENTO.zip',
  },
};

/** CLINICA_AMBIENTE=desenvolvimento|producao (padrão: producao). */
function ambienteAtual() {
  const nome = (process.env.CLINICA_AMBIENTE || 'producao').trim();
  if (!AMBIENTES[nome]) {
    throw new Error(`CLINICA_AMBIENTE inválido: "${nome}". Use: ${Object.keys(AMBIENTES).join(' ou ')}.`);
  }
  return { nome, ...AMBIENTES[nome] };
}

module.exports = { AMBIENTES, ambienteAtual };
