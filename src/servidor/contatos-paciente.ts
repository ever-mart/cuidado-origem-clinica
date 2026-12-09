/**
 * contatos-paciente.ts — médicos e contatos de suporte do paciente (pedido de
 * 09/12/2026), os mesmos do app Cuidado em Dia (Pessoas → Médicos e Contatos
 * de suporte). Quem vê o paciente no painel lê (clinica_contatos_paciente);
 * quem grava é o profissional da equipe do paciente (Corresponsável), pelas
 * mesmas funções que o app usa (salvar_medico, salvar_contato_suporte...).
 */
import {
  contatoSuporteParaSalvar,
  lerDadosContatoSuporte,
  lerDadosMedico,
  medicoParaSalvar,
  type DadosContatoSuporte,
  type DadosMedico,
} from '@/regras/cadastros/pessoas';
import { chamar } from '@/servidor/cliente';

export type MedicoDoPaciente = { id: string; dados: DadosMedico };
export type ContatoDoPaciente = { id: string; dados: DadosContatoSuporte };
export type ContatosDoPaciente = { podeMudar: boolean; medicos: MedicoDoPaciente[]; contatos: ContatoDoPaciente[] };

const objetos = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

export async function contatosDoPaciente(contrato: string): Promise<ContatosDoPaciente> {
  const o = (await chamar<Record<string, unknown>>('clinica_contatos_paciente', { p_contrato: contrato })) ?? {};
  const medicos = objetos(o.medicos).map((m) => ({ id: String(m.id), dados: lerDadosMedico(m.dados) }));
  // O principal primeiro, depois pelo nome (como no app).
  medicos.sort((a, b) => Number(b.dados.principal) - Number(a.dados.principal) || a.dados.nome.localeCompare(b.dados.nome, 'pt-BR'));
  const contatos = objetos(o.contatos)
    .map((m) => ({ id: String(m.id), dados: lerDadosContatoSuporte(m.dados) }))
    .sort((a, b) => a.dados.nome.localeCompare(b.dados.nome, 'pt-BR'));
  return { podeMudar: o.pode_mudar === true, medicos, contatos };
}

/** Salva o médico; com "principal", os outros deixam de ser (só um principal, como no app). */
export async function salvarMedico(pessoa: string, id: string | null, dados: DadosMedico, todos: MedicoDoPaciente[]): Promise<void> {
  const salvo = await chamar<string>('salvar_medico', { p_pessoa: pessoa, p_medico: id, p_dados: medicoParaSalvar(dados) });
  if (dados.principal) {
    for (const m of todos.filter((x) => x.dados.principal && x.id !== (id ?? salvo))) {
      await chamar('salvar_medico', { p_pessoa: pessoa, p_medico: m.id, p_dados: medicoParaSalvar({ ...m.dados, principal: false }) });
    }
  }
}

export async function removerMedico(id: string): Promise<void> {
  await chamar('remover_medico', { p_medico: id });
}

export async function salvarContato(pessoa: string, id: string | null, dados: DadosContatoSuporte): Promise<void> {
  await chamar('salvar_contato_suporte', { p_pessoa: pessoa, p_contato: id, p_dados: contatoSuporteParaSalvar(dados) });
}

export async function removerContato(id: string): Promise<void> {
  await chamar('remover_contato_suporte', { p_contato: id });
}
