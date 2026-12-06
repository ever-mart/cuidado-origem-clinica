/**
 * empacotar-web.mjs — monta o .zip da versão web para o AWS Amplify (envio manual).
 *
 * O painel da clínica roda em nexxiva.com.br/aplicativos/web/clinica (app.json →
 * experiments.baseUrl). Por isso o .zip guarda o conteúdo de `dist` DENTRO de
 * aplicativos/web/clinica/: assim o endereço do Amplify do painel
 * (https://...amplifyapp.com/aplicativos/web/clinica/) é igual ao do
 * domínio, e o site da Nexxiva só precisa encaminhar esse caminho para ele.
 *
 * Usa o `tar` do Windows/Linux/macOS, que grava os caminhos com "/" (o
 * compactador do Windows e o Compress-Archive gravam "\" e o Amplify não acha
 * as pastas).
 *
 * Uso (depois de `npx expo export --platform web`):
 *   node scripts/empacotar-web.mjs [saida.zip]
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const app = JSON.parse(readFileSync(join(raiz, 'app.json'), 'utf8')).expo;
const base = (app.experiments?.baseUrl ?? '').replace(/^\/+|\/+$/g, '');
const dist = join(raiz, 'dist');
const saida = resolve(process.argv[2] ?? join(raiz, '..', 'cuidado-origem-clinica-web.zip'));

if (!existsSync(join(dist, 'index.html'))) {
  console.error('Falta a pasta dist. Rode antes: npx expo export --platform web');
  process.exit(1);
}

const pacote = join(raiz, '.pacote-web');
rmSync(pacote, { recursive: true, force: true });
const destino = base ? join(pacote, ...base.split('/')) : pacote;
mkdirSync(destino, { recursive: true });
cpSync(dist, destino, { recursive: true });

rmSync(saida, { force: true });
const primeiraPasta = base ? base.split('/')[0] : '.';
execFileSync('tar', ['-a', '-c', '-f', saida, '-C', pacote, primeiraPasta === '.' ? '*' : primeiraPasta], { stdio: 'inherit', shell: primeiraPasta === '.' });
rmSync(pacote, { recursive: true, force: true });

console.log(`Pronto: ${saida}`);
console.log(base ? `Conteúdo em /${base}/ (abra https://<app>.amplifyapp.com/${base}/)` : 'Conteúdo na raiz do site.');
