/**
 * marca-clinica.ts — as imagens da clínica que aparecem nos relatórios em PDF
 * (migração 20270115120000_clinicas_marca_nos_relatorios.sql do Cuidado em Dia):
 *  - LOGOTIPO: no alto, à esquerda;
 *  - IMAGEM COM O NOME DA CLÍNICA: no alto, à direita.
 * O rodapé continua com o logotipo do Cuidado em Dia.
 *
 * Os arquivos ficam no Storage (bucket privado "clinicas-marca", pasta = id da
 * clínica). Só RT e ADM enviam ou tiram (o banco confere); todo membro lê.
 * Para o PDF, as imagens são baixadas e vão DENTRO do relatório (data URI).
 */
import * as Crypto from 'expo-crypto';

import { chamar, mensagemDoErro, servidor } from '@/servidor/cliente';

export type TipoDeImagem = 'logo' | 'nome';

/** Data URIs ("data:image/png;base64,...") prontos para o relatório; null = sem imagem. */
export type MarcaDaClinica = { logo: string | null; nome: string | null };

export const NOMES_DA_IMAGEM: Record<TipoDeImagem, { titulo: string; onde: string }> = {
  logo: { titulo: 'Logotipo da clínica', onde: 'Aparece no alto, à esquerda, dos relatórios em PDF.' },
  nome: { titulo: 'Imagem com o nome da clínica', onde: 'Aparece no alto, à direita, dos relatórios em PDF.' },
};

const BALDE = 'clinicas-marca';
const EXTENSOES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };
export const TAMANHO_MAXIMO = 1024 * 1024;

const caminhoOuNulo = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);

async function caminhosDaMarca(org: string): Promise<Record<TipoDeImagem, string | null>> {
  const o = await chamar<Record<string, unknown>>('marca_da_clinica', { p_org: org });
  return { logo: caminhoOuNulo(o?.logo), nome: caminhoOuNulo(o?.nome) };
}

function comoDataUri(arquivo: Blob): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result));
    leitor.onerror = () => rejeitar(leitor.error ?? new Error('Não foi possível ler a imagem.'));
    leitor.readAsDataURL(arquivo);
  });
}

async function baixar(caminho: string | null): Promise<string | null> {
  if (!caminho) return null;
  const { data, error } = await servidor().storage.from(BALDE).download(caminho);
  if (error || !data) return null;
  const uri = await comoDataUri(data);
  return /^data:image\/(png|jpeg);base64,/.test(uri) ? uri : null;
}

/** As imagens atuais (para a tela de Configurações e para os relatórios). */
export async function marcaDaClinica(org: string): Promise<MarcaDaClinica> {
  const c = await caminhosDaMarca(org);
  const [logo, nome] = await Promise.all([baixar(c.logo), baixar(c.nome)]);
  return { logo, nome };
}

/**
 * Para o PDF: se algo falhar (sem internet, sem permissão), o relatório sai
 * assim mesmo, com o cabeçalho padrão do Cuidado em Dia.
 */
export async function marcaParaRelatorio(org: string | null | undefined): Promise<MarcaDaClinica> {
  if (!org) return { logo: null, nome: null };
  try {
    return await marcaDaClinica(org);
  } catch {
    return { logo: null, nome: null };
  }
}

async function apagarArquivo(caminho: string | null): Promise<void> {
  if (!caminho) return;
  // Se não der para apagar, só sobra um arquivo sem uso; a marca já foi trocada.
  await servidor().storage.from(BALDE).remove([caminho]).catch(() => undefined);
}

/** Envia (ou troca) uma imagem. PNG ou JPG de até 1 MB (o bucket também confere). */
export async function enviarImagemDaMarca(org: string, tipo: TipoDeImagem, arquivo: Blob): Promise<void> {
  const extensao = EXTENSOES[arquivo.type];
  if (!extensao) throw new Error('Envie uma imagem PNG ou JPG.');
  if (arquivo.size > TAMANHO_MAXIMO) throw new Error('A imagem passa de 1 MB. Diminua o tamanho e tente de novo.');
  const caminho = `${org}/${tipo}-${Crypto.randomUUID()}.${extensao}`;
  const { error } = await servidor().storage.from(BALDE).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
  if (error) throw new Error(mensagemDoErro(error));
  let antigo: string | null;
  try {
    antigo = await chamar<string | null>('definir_marca_clinica', { p_org: org, p_tipo: tipo, p_arquivo: caminho });
  } catch (e) {
    await apagarArquivo(caminho);
    throw e;
  }
  await apagarArquivo(antigo);
}

/** Tira a imagem: o relatório volta ao padrão naquela posição. */
export async function tirarImagemDaMarca(org: string, tipo: TipoDeImagem): Promise<void> {
  const antigo = await chamar<string | null>('definir_marca_clinica', { p_org: org, p_tipo: tipo, p_arquivo: null });
  await apagarArquivo(antigo);
}
