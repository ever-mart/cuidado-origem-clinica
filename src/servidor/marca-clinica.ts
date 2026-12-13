/**
 * marca-clinica.ts — o logotipo da clínica nos relatórios em PDF
 * (migração 20270115120000_clinicas_marca_nos_relatorios.sql do Cuidado em Dia).
 * No PDF: logotipo no alto, à esquerda; ao lado, o título e, abaixo, o nome da
 * clínica. O rodapé continua com o logotipo do Cuidado em Dia.
 *
 * O arquivo fica no Storage (bucket privado "clinicas-marca", pasta = id da
 * clínica). Só RT e ADM enviam ou tiram (o banco confere); todo membro lê.
 * Para o PDF, a imagem é baixada e vai DENTRO do relatório (data URI).
 */
import * as Crypto from 'expo-crypto';

import { chamar, mensagemDoErro, servidor } from '@/servidor/cliente';

/** Data URI ("data:image/png;base64,...") pronto para o relatório; null = sem logotipo. */
export type LogoDaClinica = string | null;

const BALDE = 'clinicas-marca';
const EXTENSOES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };
export const TAMANHO_MAXIMO = 1024 * 1024;

function comoDataUri(arquivo: Blob): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result));
    leitor.onerror = () => rejeitar(leitor.error ?? new Error('Não foi possível ler a imagem.'));
    leitor.readAsDataURL(arquivo);
  });
}

/** O logotipo atual (para a tela de Configurações e para os relatórios). */
export async function logoDaClinica(org: string): Promise<LogoDaClinica> {
  const o = await chamar<Record<string, unknown>>('marca_da_clinica', { p_org: org });
  const caminho = typeof o?.logo === 'string' && o.logo !== '' ? o.logo : null;
  if (!caminho) return null;
  const { data, error } = await servidor().storage.from(BALDE).download(caminho);
  if (error || !data) return null;
  const uri = await comoDataUri(data);
  return /^data:image\/(png|jpeg);base64,/.test(uri) ? uri : null;
}

/**
 * Para o PDF: se algo falhar (sem internet, sem permissão), o relatório sai
 * assim mesmo, com o ícone do Cuidado em Dia no lugar do logotipo.
 */
export async function logoParaRelatorio(org: string | null | undefined): Promise<LogoDaClinica> {
  if (!org) return null;
  try {
    return await logoDaClinica(org);
  } catch {
    return null;
  }
}

async function apagarArquivo(caminho: string | null): Promise<void> {
  if (!caminho) return;
  // Se não der para apagar, só sobra um arquivo sem uso; o logotipo já foi trocado.
  await servidor().storage.from(BALDE).remove([caminho]).catch(() => undefined);
}

/** Envia (ou troca) o logotipo. PNG ou JPG de até 1 MB (o bucket também confere). */
export async function enviarLogo(org: string, arquivo: Blob): Promise<void> {
  const extensao = EXTENSOES[arquivo.type];
  if (!extensao) throw new Error('Envie uma imagem PNG ou JPG.');
  if (arquivo.size > TAMANHO_MAXIMO) throw new Error('A imagem passa de 1 MB. Diminua o tamanho e tente de novo.');
  const caminho = `${org}/logo-${Crypto.randomUUID()}.${extensao}`;
  const { error } = await servidor().storage.from(BALDE).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
  if (error) throw new Error(mensagemDoErro(error));
  let antigo: string | null;
  try {
    antigo = await chamar<string | null>('definir_logo_clinica', { p_org: org, p_arquivo: caminho });
  } catch (e) {
    await apagarArquivo(caminho);
    throw e;
  }
  await apagarArquivo(antigo);
}

/** Tira o logotipo: o relatório volta ao ícone do Cuidado em Dia. */
export async function tirarLogo(org: string): Promise<void> {
  const antigo = await chamar<string | null>('definir_logo_clinica', { p_org: org, p_arquivo: null });
  await apagarArquivo(antigo);
}
