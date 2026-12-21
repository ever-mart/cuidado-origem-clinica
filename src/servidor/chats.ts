/**
 * chats.ts — os chats das clínicas no painel (protótipo aprovado em 10/12/2026).
 * Funções do banco: migração 20270104120000_clinicas_chats.sql do Cuidado em Dia.
 *
 *  - Chat do paciente: o mesmo Chat do app (registros "mensagem_chat").
 *  - Chat da equipe com a clínica: uma conversa com cada profissional/cuidador.
 *  - Suporte Nexxiva da clínica: uma conversa da clínica (técnico e administrativo).
 */
import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';

import { chamar, servidor } from '@/servidor/cliente';

const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const objetos = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

// ---------------------------------------------------------------- chat do paciente

export type MensagemDoPaciente = {
  id: string;
  autorId: string;
  autor: string;
  /** 'responsavel' | 'cuidador' | 'familiar' | 'clinica' */
  papel: string;
  daClinica: boolean;
  texto: string;
  sobre: string | null;
  em: string;
};
export type ChatDoPaciente = { podeEscrever: boolean; clinica: string; mensagens: MensagemDoPaciente[] };

export async function chatDoPaciente(contrato: string): Promise<ChatDoPaciente> {
  const o = (await chamar<Record<string, unknown>>('clinica_chat_paciente', { p_contrato: contrato })) ?? {};
  return {
    podeEscrever: o.pode_escrever === true,
    clinica: txt(o.clinica),
    mensagens: objetos(o.mensagens).map((m) => ({
      id: txt(m.id),
      autorId: txt(m.autor_id),
      autor: txt(m.autor) || '(sem nome)',
      papel: txt(m.papel),
      daClinica: m.da_clinica === true,
      texto: txt(m.texto),
      sobre: txt(m.sobre) || null,
      em: txt(m.em),
    })),
  };
}

export async function escreverNoChatDoPaciente(contrato: string, texto: string): Promise<void> {
  await chamar('clinica_enviar_mensagem_chat', { p_contrato: contrato, p_id: Crypto.randomUUID(), p_texto: texto });
}

// ---------------------------------------------------------------- chat da equipe com a clínica

export type ConversaDaEquipe = {
  membroId: string;
  nome: string;
  profissional: boolean;
  cuidador: boolean;
  ultimaEm: string | null;
  previa: string | null;
  naoLidas: number;
};
export type MensagemDaEquipe = { id: string; daClinica: boolean; texto: string; em: string; autor: string | null };

export async function conversasDaEquipe(org: string): Promise<ConversaDaEquipe[]> {
  return objetos(await chamar('clinica_chat_equipe', { p_org: org })).map((o) => ({
    membroId: txt(o.membro_id),
    nome: txt(o.nome) || '(sem nome)',
    profissional: o.profissional === true,
    cuidador: o.cuidador === true,
    ultimaEm: txt(o.ultima_em) || null,
    previa: txt(o.previa) || null,
    naoLidas: Number(o.nao_lidas) || 0,
  }));
}

const mensagemDaEquipe = (m: Record<string, unknown>): MensagemDaEquipe => ({
  id: txt(m.id),
  daClinica: m.da_clinica === true,
  texto: txt(m.texto),
  em: txt(m.em),
  autor: txt(m.autor) || null,
});

export async function conversaComMembro(org: string, membro: string): Promise<MensagemDaEquipe[]> {
  return objetos(await chamar('clinica_chat_equipe_conversa', { p_org: org, p_membro: membro })).map(mensagemDaEquipe);
}

export async function responderMembro(org: string, membro: string, texto: string): Promise<void> {
  await chamar('clinica_chat_equipe_enviar', { p_org: org, p_membro: membro, p_id: Crypto.randomUUID(), p_texto: texto });
}

// ---------------------------------------------------------------- suporte Nexxiva da clínica

export type MensagemDoSuporte = { id: string; deSuporte: boolean; automatica: boolean; texto: string; foto: string | null; em: string; autor: string | null };

export async function suporteDaClinica(org: string): Promise<MensagemDoSuporte[]> {
  return objetos(await chamar('suporte_da_clinica', { p_org: org })).map((m) => ({
    id: txt(m.id),
    deSuporte: m.de_suporte === true,
    automatica: m.automatica === true,
    texto: txt(m.texto),
    foto: txt(m.foto) || null,
    em: txt(m.em),
    autor: txt(m.autor) || null,
  }));
}

/** Chamado aberto para atendimento humano (migração 20270130120000 do app): só número e situação. */
export type ChamadoDoSuporte = { numero: number; status: 'aberto' | 'em_atendimento' };

function lerChamado(v: unknown): ChamadoDoSuporte | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const numero = Number(o.numero);
  if (!numero) return null;
  return { numero, status: o.status === 'em_atendimento' ? 'em_atendimento' : 'aberto' };
}

/** O chamado aberto da clínica (null = a conversa está com o assistente). */
export async function chamadoDaClinica(org: string): Promise<ChamadoDoSuporte | null> {
  return lerChamado(await chamar('chamado_da_clinica', { p_org: org }));
}

/** Botão "Falar com uma pessoa": abre um chamado (ou devolve o que já está aberto). */
export async function pedirAtendimento(org: string): Promise<ChamadoDoSuporte | null> {
  return lerChamado(await chamar('pedir_atendimento_clinica', { p_org: org }));
}

/** Envia o print para a pasta da clínica no Storage (balde "suporte") e devolve o caminho. */
export async function enviarPrint(org: string, arquivo: Blob, tipo: string): Promise<string> {
  if (arquivo.size > 5 * 1024 * 1024) throw new Error('Imagem maior que 5 MB. Use um print menor.');
  const png = tipo === 'image/png';
  if (!png && tipo !== 'image/jpeg') throw new Error('Use uma imagem PNG ou JPG.');
  const caminho = `clinica-${org}/${Crypto.randomUUID()}.${png ? 'png' : 'jpg'}`;
  const { error } = await servidor().storage.from('suporte').upload(caminho, arquivo, { contentType: tipo });
  if (error) throw new Error(`Não foi possível enviar a imagem: ${error.message}`);
  return caminho;
}

export async function escreverAoSuporte(org: string, texto: string, foto: string | null): Promise<void> {
  await chamar('enviar_suporte_clinica', { p_org: org, p_id: Crypto.randomUUID(), p_texto: texto, p_foto: foto });
}

export async function linkDoPrint(caminho: string): Promise<string | null> {
  const { data } = await servidor().storage.from('suporte').createSignedUrl(caminho, 3600);
  return data?.signedUrl ?? null;
}

// ---------------------------------------------------------------- não lidas (menu)

export type ResumoDasMensagens = { equipe: number; suporte: number };

export async function resumoDasMensagens(org: string): Promise<ResumoDasMensagens> {
  const o = (await chamar<Record<string, unknown>>('clinica_mensagens_resumo', { p_org: org })) ?? {};
  return { equipe: Number(o.equipe) || 0, suporte: Number(o.suporte) || 0 };
}

/**
 * Não lidas da clínica (equipe + suporte), atualizado a cada minuto e sempre
 * que `gatilho` muda (ex.: a tela atual). null = não é técnico/administrativo.
 */
export function useMensagensNaoLidas(org: string | null, gatilho?: string): ResumoDasMensagens | null {
  const [r, setR] = useState<ResumoDasMensagens | null>(null);
  useEffect(() => {
    if (!org) return;
    let vivo = true;
    const ler = () =>
      resumoDasMensagens(org).then(
        (x) => vivo && setR(x),
        () => undefined
      );
    void ler();
    const t = setInterval(() => void ler(), 60_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [org, gatilho]);
  return org ? r : null;
}

// ---------------------------------------------------------------- limpar (só no painel)
// Migração 20270201120000 do Cuidado em Dia: some só no painel da clínica, até `ate`.

export async function limparConversaComMembro(org: string, membro: string, ate: string): Promise<void> {
  await chamar('clinica_chat_equipe_limpar', { p_org: org, p_membro: membro, p_ate: ate });
}

export async function limparSuporteDaClinica(org: string, ate: string): Promise<void> {
  await chamar('suporte_clinica_limpar', { p_org: org, p_ate: ate });
}
