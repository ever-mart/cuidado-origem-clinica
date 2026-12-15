/**
 * gerar-web.mjs — gera o pacote web (.zip para o Amplify) de UM ambiente, sem
 * precisar trocar o .env à mão.
 *
 *   node scripts/gerar-web.mjs desenvolvimento [saida.zip]   → nexxiva.com.br/aplicativos/dev/clinica
 *   node scripts/gerar-web.mjs producao        [saida.zip]   → nexxiva.com.br/aplicativos/web/clinica
 *
 * 1. Lê o .env do ambiente (.env.desenvolvimento ou .env.production) e passa os
 *    valores direto para o Expo (EXPO_NO_DOTENV=1: nenhum outro .env entra).
 * 2. npx expo export --platform web --clear, com CLINICA_AMBIENTE definido
 *    (o app.config.js põe o endereço base certo).
 * 3. Confere o pacote: banco do ambiente presente, banco do outro ausente,
 *    endereço base certo no index.html. Se algo estiver errado, para sem gerar o .zip.
 * 4. Monta o .zip (scripts/empacotar-web.mjs).
 *
 * Rode no PowerShell (o tar do Git Bash não serve).
 * Saída padrão: G:\Meu Drive\Nexxiva\<nome do zip do ambiente>.
 */
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { AMBIENTES } = require('./ambientes.cjs');

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argumentos = process.argv.slice(2);
// --pasta: em vez do .zip, deixa o pacote em .pacote-web/ (é o que o build do Amplify publica).
const soPasta = argumentos.includes('--pasta');
const [nome, saidaPedida] = argumentos.filter((a) => a !== '--pasta');
if (!AMBIENTES[nome]) {
  console.error(`Uso: node scripts/gerar-web.mjs <${Object.keys(AMBIENTES).join('|')}> [saida.zip | --pasta]`);
  process.exit(1);
}
const ambiente = AMBIENTES[nome];
const pastaPadrao = 'G:\\Meu Drive\\Nexxiva';
const saida = saidaPedida ?? (existsSync(pastaPadrao) ? join(pastaPadrao, ambiente.zip) : join(raiz, '..', ambiente.zip));

// 1. .env do ambiente. Sem o arquivo (build do Amplify), usa as variáveis do
//    próprio processo (Amplify → Hosting → Environment variables).
const arquivoEnv = join(raiz, ambiente.arquivoEnv);
const valores = {};
let origemDosValores = ambiente.arquivoEnv;
if (existsSync(arquivoEnv)) {
  for (const linha of readFileSync(arquivoEnv, 'utf8').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) valores[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} else if (process.env.EXPO_PUBLIC_SUPABASE_URL) {
  origemDosValores = 'variáveis de ambiente';
  valores.EXPO_PUBLIC_SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
  valores.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
} else {
  console.error(`Falta ${ambiente.arquivoEnv} (modelo em .env.example).`);
  process.exit(1);
}
const url = valores.EXPO_PUBLIC_SUPABASE_URL ?? '';
if (!url.includes(ambiente.projetoSupabase) || !valores.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
  console.error(`${origemDosValores}: não aponta para o Supabase ${ambiente.projetoSupabase} ou está sem a chave pública.`);
  process.exit(1);
}

// 2. Exportar
console.log(`Ambiente: ${nome} → ${ambiente.base}/ (Supabase ${ambiente.projetoSupabase})`);
const env = {
  ...process.env,
  EXPO_NO_DOTENV: '1',
  CLINICA_AMBIENTE: nome,
  EXPO_PUBLIC_SUPABASE_URL: url,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: valores.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
};
execSync('npx expo export --platform web --clear', { cwd: raiz, env, stdio: 'inherit' });

// 3. Conferir
const dist = join(raiz, 'dist');
function arquivosJs(pasta) {
  return readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    return statSync(c).isDirectory() ? arquivosJs(c) : c.endsWith('.js') ? [c] : [];
  });
}
const js = arquivosJs(join(dist, '_expo')).map((a) => readFileSync(a, 'utf8')).join('\n');
const outro = Object.entries(AMBIENTES).find(([n]) => n !== nome)[1];
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const problemas = [];
// Endereço completo: o código do projeto de desenvolvimento aparece sozinho em src/servidor/ambiente.ts
// (EM_DESENVOLVIMENTO), em qualquer pacote; o que importa é o endereço do servidor.
const enderecoSupabase = (projeto) => `https://${projeto}.supabase.co`;
if (!js.includes(enderecoSupabase(ambiente.projetoSupabase))) problemas.push(`o pacote não tem o Supabase ${enderecoSupabase(ambiente.projetoSupabase)}`);
if (js.includes(enderecoSupabase(outro.projetoSupabase))) problemas.push(`o pacote tem o Supabase do outro ambiente (${enderecoSupabase(outro.projetoSupabase)})`);
if (!html.includes(`${ambiente.base}/`)) problemas.push(`o index.html não usa o endereço ${ambiente.base}/`);
if (html.includes(`${outro.base}/`)) problemas.push(`o index.html usa o endereço do outro ambiente (${outro.base}/)`);
if (problemas.length) {
  console.error(`\nPacote ERRADO, .zip não gerado:\n - ${problemas.join('\n - ')}`);
  process.exit(1);
}
console.log(`Conferido: Supabase ${ambiente.projetoSupabase} e endereço ${ambiente.base}/.`);

// 4. Empacotar
execFileSync(process.execPath, [join(raiz, 'scripts', 'empacotar-web.mjs'), soPasta ? '--pasta' : saida], {
  cwd: raiz,
  env: { ...process.env, CLINICA_AMBIENTE: nome },
  stdio: 'inherit',
});
