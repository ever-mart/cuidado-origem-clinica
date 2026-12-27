/**
 * planilha-equipe.ts — modelo (.xlsx) e leitura da planilha da Equipe
 * (pedido de 16/12/2026).
 *
 * Sem biblioteca nova: o modelo é montado aqui (um .xlsx é um zip com XML) e a
 * leitura usa o DecompressionStream do navegador. Nada sai do navegador além
 * do que a importação manda para a função de contas (CPF, dados, função).
 *
 * Colunas: CPF, nome, e-mail, celular, função, vínculo, conselho (sigla, UF,
 * número) e endereço (CEP, rua, número, complemento, bairro, cidade, UF).
 * A checagem aqui é a de formato (dígitos do CPF, CPF repetido na planilha,
 * campos obrigatórios); a de CPF já cadastrado é feita no servidor.
 */
import type { Endereco } from '@/regras/campos/mascaras';
import type { FuncaoNaClinica, PessoaDaEquipeNova } from '@/servidor/contas';

export const MAX_LINHAS_DA_PLANILHA = 500;

type Coluna = { titulo: string; largura: number; ajuda: string; texto?: boolean };

/** Ordem das colunas do modelo (a leitura procura pelo título, não pela posição). */
export const COLUNAS = {
  cpf: { titulo: 'CPF', largura: 16, ajuda: 'Obrigatório. Com ou sem pontos.', texto: true },
  nome: { titulo: 'Nome completo', largura: 32, ajuda: 'Obrigatório.' },
  email: { titulo: 'E-mail', largura: 30, ajuda: 'Obrigatório. Para onde vão os dados de acesso.' },
  celular: { titulo: 'Celular com DDD', largura: 18, ajuda: 'Obrigatório. Ex.: (11) 91234-5678', texto: true },
  funcao: { titulo: 'Função', largura: 24, ajuda: 'Obrigatório: Cuidador, Coordenador de Cuidados ou As duas.' },
  vinculo: { titulo: 'Vínculo', largura: 10, ajuda: 'Obrigatório: CLT ou PJ.' },
  conselho: { titulo: 'Conselho', largura: 11, ajuda: 'Só para Coordenador de Cuidados. Ex.: COREN, CRM.' },
  conselhoUf: { titulo: 'UF do conselho', largura: 10, ajuda: 'Ex.: SP' },
  registro: { titulo: 'Nº do registro', largura: 14, ajuda: 'Opcional.', texto: true },
  cep: { titulo: 'CEP', largura: 11, ajuda: 'Endereço é opcional.', texto: true },
  rua: { titulo: 'Rua', largura: 28, ajuda: '' },
  numero: { titulo: 'Número', largura: 9, ajuda: '', texto: true },
  complemento: { titulo: 'Complemento', largura: 14, ajuda: '' },
  bairro: { titulo: 'Bairro', largura: 16, ajuda: '' },
  cidade: { titulo: 'Cidade', largura: 18, ajuda: '' },
  uf: { titulo: 'UF', largura: 6, ajuda: '' },
} satisfies Record<string, Coluna>;

type Chave = keyof typeof COLUNAS;
const CHAVES = Object.keys(COLUNAS) as Chave[];

// ------------------------------------------------------------------ CPF

const soDigitos = (v: string) => v.replace(/\D/g, '');

export function cpfComDigitosOk(cpf: string): boolean {
  const d = soDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export const formatarCpf = (cpf: string) => {
  const d = soDigitos(cpf);
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf;
};

// ------------------------------------------------------------------ zip mínimo

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABELA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Zip sem compressão (o Excel e o LibreOffice abrem normalmente). */
function zipar(arquivos: { nome: string; conteudo: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let pos = 0;
  for (const a of arquivos) {
    const nome = enc.encode(a.nome);
    const dados = enc.encode(a.conteudo);
    const crc = crc32(dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true);
    local.setUint32(22, dados.length, true);
    local.setUint16(26, nome.length, true);
    partes.push(new Uint8Array(local.buffer), nome, dados);
    const cab = new DataView(new ArrayBuffer(46));
    cab.setUint32(0, 0x02014b50, true);
    cab.setUint16(4, 20, true);
    cab.setUint16(6, 20, true);
    cab.setUint16(8, 0x0800, true);
    cab.setUint32(16, crc, true);
    cab.setUint32(20, dados.length, true);
    cab.setUint32(24, dados.length, true);
    cab.setUint16(28, nome.length, true);
    cab.setUint32(42, pos, true);
    central.push(new Uint8Array(cab.buffer), nome);
    pos += 30 + nome.length + dados.length;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamCentral, true);
  fim.setUint32(16, pos, true);
  const tudo = [...partes, ...central, new Uint8Array(fim.buffer)];
  const saida = new Uint8Array(tudo.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of tudo) {
    saida.set(p, o);
    o += p.length;
  }
  return saida;
}

async function inflar(dados: Uint8Array): Promise<Uint8Array> {
  const fluxo = new Blob([dados as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

/** Lê os arquivos de um zip (só os que interessam: XML). */
async function deszipar(buf: ArrayBuffer): Promise<Map<string, string>> {
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error('O arquivo não é uma planilha .xlsx. Salve no formato Pasta de Trabalho do Excel (.xlsx) e tente de novo.');
  const total = v.getUint16(fim + 10, true);
  let p = v.getUint32(fim + 16, true);
  const dec = new TextDecoder();
  const saida = new Map<string, string>();
  for (let n = 0; n < total; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const metodo = v.getUint16(p + 10, true);
    const tamComp = v.getUint32(p + 20, true);
    const tamNome = v.getUint16(p + 28, true);
    const tamExtra = v.getUint16(p + 30, true);
    const tamComent = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nome = dec.decode(bytes.subarray(p + 46, p + 46 + tamNome));
    p += 46 + tamNome + tamExtra + tamComent;
    if (!nome.endsWith('.xml') && !nome.endsWith('.rels')) continue;
    const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const comp = bytes.subarray(inicio, inicio + tamComp);
    if (metodo === 0) saida.set(nome, dec.decode(comp));
    else if (metodo === 8) saida.set(nome, dec.decode(await inflar(comp)));
  }
  return saida;
}

// ------------------------------------------------------------------ modelo

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letra = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)));

function celulaTexto(ref: string, texto: string, estilo: number) {
  return `<c r="${ref}" t="inlineStr" s="${estilo}"><is><t xml:space="preserve">${xml(texto)}</t></is></c>`;
}

/** O modelo para baixar: aba "Equipe" (títulos, listas de Função e Vínculo, colunas de texto) e aba "Instruções". */
export function modeloDaPlanilha(nomeDaClinica: string): Uint8Array {
  const n = CHAVES.length;
  const ultima = letra(n - 1);
  const ate = MAX_LINHAS_DA_PLANILHA + 1;
  const cols = CHAVES.map((k, i) => `<col min="${i + 1}" max="${i + 1}" width="${COLUNAS[k].largura}" customWidth="1" style="${'texto' in COLUNAS[k] ? 2 : 0}"/>`).join('');
  const titulos = CHAVES.map((k, i) => celulaTexto(`${letra(i)}1`, COLUNAS[k].titulo, 1)).join('');
  const col = (k: Chave) => letra(CHAVES.indexOf(k));
  const lista = (k: Chave, itens: string) =>
    `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(COLUNAS[k].titulo)}" error="${xml(COLUNAS[k].ajuda)}" sqref="${col(k)}2:${col(k)}${ate}"><formula1>"${itens}"</formula1></dataValidation>`;
  const equipe =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<dimension ref="A1:${ultima}1"/>` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols>` +
    `<sheetData><row r="1">${titulos}</row></sheetData>` +
    `<dataValidations count="2">${lista('funcao', 'Cuidador,Coordenador de Cuidados,As duas')}${lista('vinculo', 'CLT,PJ')}</dataValidations>` +
    `</worksheet>`;
  const linhasInstr = [
    `Modelo de importação da equipe — ${nomeDaClinica}`,
    '',
    'Preencha uma pessoa por linha na aba Equipe, a partir da linha 2. Não mude os títulos da linha 1.',
    `Até ${MAX_LINHAS_DA_PLANILHA} pessoas por planilha.`,
    '',
    ...CHAVES.filter((k) => COLUNAS[k].ajuda).map((k) => `${COLUNAS[k].titulo}: ${COLUNAS[k].ajuda}`),
    '',
    'Ao enviar, o painel confere os CPFs (dígitos, repetidos na planilha e já cadastrados na clínica) e mostra a lista antes de importar.',
    'Quem ainda não tem conta no Cuidado em Dia ganha a conta e recebe por e-mail um link para criar a senha (vale 7 dias).',
    'Quem já tem conta mantém os próprios dados e a senha; só entra na equipe da clínica.',
    'Não há convite: todos entram na clínica na importação. Quando a pessoa entra na escala de um paciente, o app avisa.',
  ];
  const instrucoes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="110" customWidth="1"/></cols><sheetData>` +
    linhasInstr.map((t, i) => `<row r="${i + 1}">${t ? celulaTexto(`A${i + 1}`, t, i === 0 ? 1 : 0) : ''}</row>`).join('') +
    `</sheetData></worksheet>`;
  return zipar([
    {
      nome: '[Content_Types].xml',
      conteudo:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    },
    {
      nome: '_rels/.rels',
      conteudo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      nome: 'xl/workbook.xml',
      conteudo:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets><sheet name="Equipe" sheetId="1" r:id="rId1"/><sheet name="Instruções" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    },
    {
      nome: 'xl/_rels/workbook.xml.rels',
      conteudo:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>` +
        `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      nome: 'xl/styles.xml',
      conteudo:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
        `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill></fills>` +
        `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
        `<xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/>` +
        `<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>` +
        `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    },
    { nome: 'xl/worksheets/sheet1.xml', conteudo: equipe },
    { nome: 'xl/worksheets/sheet2.xml', conteudo: instrucoes },
  ]);
}

// ------------------------------------------------------------------ leitura

const desxml = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** Texto de um <si> ou <is>: junta os <t> (inclusive os de texto com formatação). */
const textoDe = (trecho: string) => Array.from(trecho.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g), (m) => desxml(m[1])).join('');

const colunaDaRef = (ref: string) => {
  const letras = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** As linhas da primeira aba da planilha, como texto (célula vazia = ''). */
export async function lerPlanilha(buf: ArrayBuffer): Promise<string[][]> {
  const arq = await deszipar(buf);
  const comuns = Array.from((arq.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g), (m) => textoDe(m[1]));
  const livro = arq.get('xl/workbook.xml') ?? '';
  const primeira = /<sheet\b[^>]*?r:id="([^"]+)"/.exec(livro)?.[1];
  const rels = arq.get('xl/_rels/workbook.xml.rels') ?? '';
  let alvo = 'worksheets/sheet1.xml';
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    if (primeira && new RegExp(`Id="${primeira}"`).test(m[1])) alvo = /Target="([^"]+)"/.exec(m[1])?.[1] ?? alvo;
  }
  const caminho = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, '')}`;
  const folha = arq.get(caminho);
  if (!folha) throw new Error('Não achei a aba da planilha. Use o modelo baixado aqui.');
  const linhas: string[][] = [];
  for (const r of folha.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const linha: string[] = [];
    let proxima = 0;
    for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const atr = c[1];
      const ref = /\br="([A-Z]+\d+)"/.exec(atr)?.[1];
      const i = ref ? colunaDaRef(ref) : proxima;
      proxima = i + 1;
      const tipo = /\bt="([^"]+)"/.exec(atr)?.[1];
      const corpo = c[2] ?? '';
      const v = /<v>([\s\S]*?)<\/v>/.exec(corpo)?.[1];
      let valor = '';
      if (tipo === 's') valor = comuns[Number(v)] ?? '';
      else if (tipo === 'inlineStr') valor = textoDe(corpo);
      else if (v !== undefined) valor = desxml(v);
      while (linha.length < i) linha.push('');
      linha[i] = valor.trim();
    }
    linhas.push(linha);
  }
  return linhas;
}

// ------------------------------------------------------------------ conferência

/** Uma linha da planilha, pronta para importar (pessoa) ou com problemas. */
export type LinhaDaPlanilha = {
  numero: number; // linha no Excel
  cpf: string;
  nome: string;
  pessoa: PessoaDaEquipeNova | null;
  problemas: string[];
  /** CPF com dígitos inválidos ou repetido na planilha (o servidor nem é consultado). */
  cpfLocal: 'invalido' | 'repetido' | null;
};

const sem = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const FUNCOES_DA_PLANILHA: Record<string, FuncaoNaClinica[]> = {
  cuidador: ['cuidador'],
  profissional: ['profissional'],
  profissionalresponsavel: ['profissional'],
  // Nome da função desde 26/12/2026; os nomes antigos continuam valendo nas planilhas já baixadas.
  coordenadordecuidados: ['profissional'],
  coordenador: ['profissional'],
  asduas: ['profissional', 'cuidador'],
  ambas: ['profissional', 'cuidador'],
  ambos: ['profissional', 'cuidador'],
};

/** CPF lido de célula numérica perde os zeros da frente: completa até 11 dígitos. */
function cpfDaCelula(v: string): string {
  const d = /^\d+(\.0+)?$/.test(v) ? v.replace(/\.0+$/, '') : soDigitos(v);
  return d.length > 0 && d.length < 11 ? d.padStart(11, '0') : d;
}

/** Transforma as linhas lidas nas pessoas da planilha e aponta o que está faltando ou errado. */
export function conferirPlanilha(linhas: string[][]): LinhaDaPlanilha[] {
  const idxTitulo = linhas.findIndex((l) => sem(l[0] ?? '') === 'cpf');
  if (idxTitulo < 0) throw new Error('Não achei a linha de títulos (a primeira coluna deve ser "CPF"). Use o modelo baixado aqui.');
  const titulos = linhas[idxTitulo].map(sem);
  const pos = {} as Record<Chave, number>;
  for (const k of CHAVES) pos[k] = titulos.indexOf(sem(COLUNAS[k].titulo));
  const faltam = (['cpf', 'nome', 'email', 'celular', 'funcao', 'vinculo'] as Chave[]).filter((k) => pos[k] < 0);
  if (faltam.length > 0) throw new Error(`Faltam colunas na planilha: ${faltam.map((k) => COLUNAS[k].titulo).join(', ')}. Use o modelo baixado aqui.`);

  const vistos = new Map<string, number>();
  const saida: LinhaDaPlanilha[] = [];
  for (let i = idxTitulo + 1; i < linhas.length; i++) {
    const l = linhas[i];
    const val = (k: Chave) => (pos[k] >= 0 ? (l[pos[k]] ?? '').trim() : '');
    if (CHAVES.every((k) => !val(k))) continue;
    if (saida.length >= MAX_LINHAS_DA_PLANILHA) throw new Error(`A planilha tem mais de ${MAX_LINHAS_DA_PLANILHA} pessoas. Divida em mais de um arquivo.`);
    const problemas: string[] = [];
    const cpf = cpfDaCelula(val('cpf'));
    let cpfLocal: LinhaDaPlanilha['cpfLocal'] = null;
    if (!cpf) {
      problemas.push('CPF em branco');
      cpfLocal = 'invalido';
    } else if (!cpfComDigitosOk(cpf)) {
      problemas.push('CPF inválido');
      cpfLocal = 'invalido';
    } else if (vistos.has(cpf)) {
      problemas.push(`CPF repetido (igual à linha ${vistos.get(cpf)})`);
      cpfLocal = 'repetido';
    } else vistos.set(cpf, i + 1);

    const nome = val('nome').replace(/\s+/g, ' ');
    if (nome.length < 3) problemas.push('Nome em branco ou curto');
    const email = val('email').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problemas.push('E-mail inválido');
    const celularDigitos = soDigitos(val('celular')).replace(/^55(?=\d{10,11}$)/, '');
    if (celularDigitos.length < 10 || celularDigitos.length > 11) problemas.push('Celular com DDD inválido');
    const funcoes = FUNCOES_DA_PLANILHA[sem(val('funcao'))];
    if (!funcoes) problemas.push('Função deve ser Cuidador, Coordenador de Cuidados ou As duas');
    const vinculo = sem(val('vinculo'));
    if (vinculo !== 'clt' && vinculo !== 'pj') problemas.push('Vínculo deve ser CLT ou PJ');

    const sigla = val('conselho').toUpperCase();
    const numeroConselho = val('registro');
    const conselho = funcoes?.includes('profissional') && numeroConselho ? { sigla, uf: val('conselhoUf').toUpperCase().slice(0, 2), numero: numeroConselho } : null;
    const endereco: Endereco = {
      cep: soDigitos(val('cep')).padStart(val('cep') ? 8 : 0, '0').slice(0, 8),
      rua: val('rua'),
      numero: val('numero'),
      complemento: val('complemento'),
      bairro: val('bairro'),
      cidade: val('cidade'),
      uf: val('uf').toUpperCase().slice(0, 2),
    };
    saida.push({
      numero: i + 1,
      cpf: formatarCpf(cpf),
      nome,
      cpfLocal,
      problemas,
      pessoa:
        problemas.length === 0 && funcoes
          ? {
              cpf: formatarCpf(cpf),
              nome,
              email,
              celular: celularDigitos,
              endereco: endereco.rua || endereco.cidade ? endereco : null,
              funcoes,
              vinculo: vinculo as 'clt' | 'pj',
              conselho,
            }
          : null,
    });
  }
  return saida;
}
