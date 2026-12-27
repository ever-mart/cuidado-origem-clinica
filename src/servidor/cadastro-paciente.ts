/**
 * cadastro-paciente.ts — o cadastro completo do paciente na página dele
 * (pedido do Everson em 27/12/2026; migração 20270310120000 do Cuidado em Dia).
 *
 * São os mesmos campos do app (regras/cadastros/pessoas). Os dados de saúde só
 * vêm para quem vê os registros (o administrativo não). Quem muda: o
 * responsável técnico e os coordenadores de cuidados da equipe do paciente,
 * com o contrato em andamento; o banco confere. O CPF não muda por aqui.
 */
import { lerDadosPessoa, pessoaParaSalvar, type DadosPessoa } from '@/regras/cadastros/pessoas';
import { chamar } from '@/servidor/cliente';

export type CadastroDoPaciente = { nome: string; dados: DadosPessoa; veSaude: boolean; podeMudar: boolean };

export async function lerCadastroDoPaciente(contrato: string): Promise<CadastroDoPaciente> {
  const o = (await chamar<Record<string, unknown>>('clinica_cadastro_paciente', { p_contrato: contrato })) ?? {};
  return { nome: typeof o.nome === 'string' ? o.nome : '', dados: lerDadosPessoa(o), veSaude: o.ve_saude === true, podeMudar: o.pode_mudar === true };
}

/** Sem os dados de saúde quando a pessoa não os vê (o banco mantém os que já estão lá). */
export async function salvarCadastroDoPaciente(contrato: string, nome: string, dados: DadosPessoa, comSaude: boolean): Promise<void> {
  const tudo = pessoaParaSalvar(dados);
  const { cpf: _cpf, ...semCpf } = tudo;
  void _cpf;
  const enviar = comSaude
    ? semCpf
    : { nascimento: semCpf.nascimento, genero: semCpf.genero, telefone: semCpf.telefone, endereco: semCpf.endereco };
  await chamar('clinica_salvar_cadastro_paciente', { p_contrato: contrato, p_nome: nome.trim().replace(/\s+/g, ' '), p_dados: enviar });
}
