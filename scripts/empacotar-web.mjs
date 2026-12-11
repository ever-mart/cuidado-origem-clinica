/**
 * empacotar-web.mjs — monta o .zip da versão web para o AWS Amplify (envio manual).
 *
 * O painel da clínica roda em nexxiva.com.br/aplicativos/web/clinica (produção) e
 * nexxiva.com.br/aplicativos/dev/clinica (desenvolvimento/testes), conforme
 * CLINICA_AMBIENTE (scripts/ambientes.cjs). O .zip guarda o conteúdo de `dist`
 * DENTRO desse caminho: assim o endereço do Amplify do painel
 * (https://...amplifyapp.com/aplicativos/.../clinica/) é igual ao do domínio, e o
 * site da Nexxiva só precisa encaminhar esse caminho para ele.
 *
 * Prefira scripts/gerar-web.mjs, que exporta, confere e chama este script.
 *
 * Usa o `tar` do Windows/Linux/macOS, que grava os caminhos com "/" (o
 * compactador do Windows e o Compress-Archive gravam "\" e o Amplify não acha
 * as pastas).
 *
 * Uso (depois de `npx expo export --platform web` do mesmo ambiente):
 *   CLINICA_AMBIENTE=desenvolvimento|producao node scripts/empacotar-web.mjs [saida.zip]
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { ambienteAtual } = createRequire(import.meta.url)('./ambientes.cjs');
const ambiente = ambienteAtual();
const base = ambiente.base.replace(/^\/+|\/+$/g, '');
const dist = join(raiz, 'dist');
// --pasta: só monta .pacote-web/ (build do Amplify ligado ao GitHub), sem .zip.
const soPasta = process.argv[2] === '--pasta';
const saida = resolve(soPasta ? '.' : (process.argv[2] ?? join(raiz, '..', ambiente.zip)));

if (!existsSync(join(dist, 'index.html'))) {
  console.error('Falta a pasta dist. Rode antes: npx expo export --platform web');
  process.exit(1);
}

const pacote = join(raiz, '.pacote-web');
rmSync(pacote, { recursive: true, force: true });
const destino = base ? join(pacote, ...base.split('/')) : pacote;
mkdirSync(destino, { recursive: true });
cpSync(dist, destino, { recursive: true });

if (soPasta) {
  console.log(`Pronto: ${pacote} (conteúdo em /${base}/)`);
  process.exit(0);
}

rmSync(saida, { force: true });
const primeiraPasta = base ? base.split('/')[0] : '.';
execFileSync('tar', ['-a', '-c', '-f', saida, '-C', pacote, primeiraPasta === '.' ? '*' : primeiraPasta], { stdio: 'inherit', shell: primeiraPasta === '.' });
rmSync(pacote, { recursive: true, force: true });

console.log(`Pronto: ${saida}`);
console.log(base ? `Conteúdo em /${base}/ (abra https://<app>.amplifyapp.com/${base}/)` : 'Conteúdo na raiz do site.');
