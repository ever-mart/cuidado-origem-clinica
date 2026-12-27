/**
 * paciente-clinico.ts — etapa 5: equipe do paciente, registros e plano de
 * cuidados (migração 20261230120000_clinicas_equipe_e_registros.sql do Cuidado em Dia).
 *
 * O plano de cuidados é montado a partir dos eventos de cadastro (cuidado_salvo
 * e turno_salvo) com as MESMAS regras do app (submódulo vendor/cuidado-em-dia,
 * fixado numa tag — decisão D2): a fotografia de cada cuidado/turno e a escolha
 * da versão que vale (a que chegou por último ao servidor).
 */
import { escolherVersaoVigente } from '@/regras/cadastros/versao';
import { lerFotografiaCuidado, lerFotografiaTurno, type FotografiaCuidado, type FotografiaTurno } from '@/regras/cadastros/fotografia';
import {
  ESTOQUE_MINIMO_PADRAO,
  lerControleDeEstoque,
  situacaoDoEstoque,
  type ControleDoMedicamento,
  type SituacaoDoEstoque,
} from '@/regras/cuidados/estoque';
import { descricaoDoEvento } from '@/regras/eventos/descricao';
import type { TipoEvento } from '@/regras/eventos/tipos';
import type { CategoriaCuidado } from '@/regras/cuidados/tipos';
import * as Crypto from 'expo-crypto';

import { lerTelefone, type Telefone } from '@/componentes/ui/telefone';
import { chamar, mensagemDoErro, servidor } from '@/servidor/cliente';

const txt = (v: unknown) => (typeof v === 'string' ? v : '');
const objetos = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

// ---------------------------------------------------------------- equipe

export type Conselho = { sigla: string; uf: string; numero: string } | null;
export type PessoaDaEquipe = {
  usuarioId: string;
  nome: string;
  /** 'responsavel' = profissional (Corresponsável); 'cuidador' = cuidador. */
  papel: 'responsavel' | 'cuidador';
  conselho: Conselho;
  vinculoTrabalho: 'clt' | 'pj' | null;
  /** Celular da conta (só para quem está na equipe). */
  telefone: Telefone | null;
  /** Desde quando está na equipe do paciente (só na equipe; null nos disponíveis). */
  desde: string | null;
  /**
   * Nos disponíveis (migração 20270126120000): 'membro' já é da clínica;
   * 'cadastrado' recebe o convite ao entrar na equipe; 'convidado' já tem
   * convite em aberto (para outro paciente) e só ganha este. Nos dois últimos,
   * conviteId vem preenchido e usuarioId vazio.
   */
  situacao: 'membro' | 'cadastrado' | 'convidado';
  conviteId: string | null;
};

/** Convite enviado para este paciente, ainda sem resposta. */
export type ConvitePendente = {
  conviteId: string;
  nome: string;
  papel: 'responsavel' | 'cuidador';
  conselho: Conselho;
  vinculoTrabalho: 'clt' | 'pj' | null;
  expiraEm: string;
};

export type EquipeDoPaciente = { podeMudar: boolean; equipe: PessoaDaEquipe[]; disponiveis: PessoaDaEquipe[]; pendentes: ConvitePendente[] };

function pessoaDe(o: Record<string, unknown>): PessoaDaEquipe {
  const c = o.conselho && typeof o.conselho === 'object' ? (o.conselho as Record<string, unknown>) : null;
  return {
    usuarioId: txt(o.usuario_id),
    nome: txt(o.nome) || '(sem nome)',
    papel: o.papel === 'responsavel' ? 'responsavel' : 'cuidador',
    conselho: c ? { sigla: txt(c.sigla), uf: txt(c.uf), numero: txt(c.numero) } : null,
    vinculoTrabalho: o.vinculo_trabalho === 'clt' || o.vinculo_trabalho === 'pj' ? o.vinculo_trabalho : null,
    telefone: lerTelefone(o.telefone),
    desde: txt(o.desde) || null,
    situacao: o.situacao === 'cadastrado' || o.situacao === 'convidado' ? o.situacao : 'membro',
    conviteId: txt(o.convite_id) || null,
  };
}

export async function equipeDoPaciente(contrato: string): Promise<EquipeDoPaciente> {
  const o = (await chamar<Record<string, unknown>>('clinica_equipe_paciente', { p_contrato: contrato })) ?? {};
  return {
    podeMudar: o.pode_mudar === true,
    equipe: objetos(o.equipe).map(pessoaDe),
    disponiveis: objetos(o.disponiveis).map(pessoaDe),
    pendentes: objetos(o.pendentes).map((p) => {
      const x = pessoaDe(p);
      return { conviteId: txt(p.convite_id), nome: x.nome, papel: x.papel, conselho: x.conselho, vinculoTrabalho: x.vinculoTrabalho, expiraEm: txt(p.expira_em) };
    }),
  };
}

/**
 * Põe na equipe do paciente quem está cadastrado ou convidado: o convite sai
 * agora (cadastro) ou só ganha este paciente (convite já enviado). Ao aceitar,
 * a pessoa entra na equipe. Devolve quantos convites saíram agora.
 */
export async function convidarParaOPaciente(contrato: string, convites: string[]): Promise<{ enviados: number; somados: number }> {
  const r = (await chamar<Record<string, unknown>>('clinica_convidar_para_paciente', { p_contrato: contrato, p_convites: convites })) ?? {};
  return { enviados: Number(r.enviados) || 0, somados: Number(r.somados) || 0 };
}

/** Tira um convite pendente da equipe do paciente (o convite segue valendo para a clínica). */
export async function tirarConviteDoPaciente(contrato: string, convite: string): Promise<void> {
  await chamar('clinica_tirar_convite_do_paciente', { p_contrato: contrato, p_convite: convite });
}

export async function adicionarAEquipe(contrato: string, usuarios: string[]): Promise<number> {
  return Number(await chamar('clinica_adicionar_a_equipe', { p_contrato: contrato, p_usuarios: usuarios })) || 0;
}

export async function tirarDaEquipe(contrato: string, usuario: string): Promise<void> {
  await chamar('clinica_tirar_da_equipe', { p_contrato: contrato, p_usuario: usuario });
}

export const NOME_DO_PAPEL = { responsavel: 'Coordenador de Cuidados', cuidador: 'Cuidador' } as const;

/**
 * Especialidade de cada membro da clínica ("Fisioterapeuta", "Enfermeira"...),
 * por id da conta (migração 20270109120000). Banco sem a migração: vazio.
 */
export async function especialidadesDaClinica(org: string): Promise<Record<string, string>> {
  try {
    const o = await chamar<Record<string, unknown>>('clinica_especialidades', { p_org: org });
    const r: Record<string, string> = {};
    for (const [k, v] of Object.entries(o ?? {})) if (typeof v === 'string' && v) r[k] = v;
    return r;
  } catch {
    return {};
  }
}

/** O administrativo define a especialidade de um membro (vazio apaga). */
export async function definirEspecialidade(org: string, usuario: string, especialidade: string): Promise<void> {
  await chamar('clinica_definir_especialidade', { p_org: org, p_usuario: usuario, p_especialidade: especialidade.trim() || null });
}

export function descricaoDaPessoa(p: PessoaDaEquipe): string {
  return [
    p.conselho?.sigla ? `${p.conselho.sigla}-${p.conselho.uf} ${p.conselho.numero}`.trim() : null,
    p.vinculoTrabalho ? p.vinculoTrabalho.toUpperCase() : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// ---------------------------------------------------------------- registros

export type Registro = {
  id: string;
  tipo: TipoEvento;
  autorId: string;
  autor: string;
  payload: Record<string, unknown>;
  ocorridoEm: string;
  referencia: string | null;
  recebidoEm: string | null;
  /** O texto do registro, igual ao do app. */
  descricao: string;
};

export function registroDe(o: Record<string, unknown>): Registro {
  const tipo = txt(o.tipo) as TipoEvento;
  const payload = o.payload && typeof o.payload === 'object' ? (o.payload as Record<string, unknown>) : {};
  let descricao: string;
  try {
    if (tipo === 'cuidado_salvo') {
      const f = lerFotografiaCuidado(payload);
      descricao = f ? `${f.cuidado.titulo}${f.cuidado.ativo ? '' : ' (suspenso)'}` : '';
    } else if (tipo === 'turno_salvo') {
      const f = lerFotografiaTurno(payload);
      descricao = f ? `turno das ${f.turno.horaInicio}, ${f.turno.duracaoHoras} h${f.turno.excluido ? ' (excluído)' : ''}` : '';
    } else {
      descricao = descricaoDoEvento({ tipo, payload });
    }
  } catch {
    descricao = '';
  }
  return {
    id: txt(o.id),
    tipo,
    autorId: txt(o.autor_id),
    autor: txt(o.autor) || '(sem nome)',
    payload,
    ocorridoEm: txt(o.ocorrido_em_utc),
    referencia: txt(o.referencia_evento_id) || null,
    recebidoEm: txt(o.recebido_no_servidor_em) || null,
    descricao,
  };
}

export async function registrosDoPaciente(contrato: string, filtro: { desde?: Date | null; ate?: Date | null; tipos?: string[] }): Promise<Registro[]> {
  const lista = await chamar<unknown>('clinica_registros', {
    p_contrato: contrato,
    p_desde: filtro.desde ? filtro.desde.toISOString() : null,
    p_ate: filtro.ate ? filtro.ate.toISOString() : null,
    p_tipos: filtro.tipos && filtro.tipos.length ? filtro.tipos : null,
  });
  return objetos(lista).map(registroDe);
}

/** O máximo de registros que o servidor devolve por chamada. */
export const LIMITE_DE_REGISTROS = 1000;

/**
 * Os registros que CHEGARAM ao servidor desde `recebidosDesde` (vem também o que
 * foi feito sem internet e enviado depois). null = o servidor ainda não tem a
 * função (migração 20270219120000 do Cuidado em Dia) ou há novidade demais para
 * uma chamada: quem chama lê tudo de novo.
 */
export async function registrosNovos(contrato: string, recebidosDesde: Date): Promise<Registro[] | null> {
  let lista: unknown;
  try {
    lista = await chamar<unknown>('clinica_registros_novos', { p_contrato: contrato, p_recebidos_desde: recebidosDesde.toISOString() });
  } catch (e) {
    if (e instanceof Error && /clinica_registros_novos/.test(e.message)) return null;
    throw e;
  }
  const novos = objetos(lista).map(registroDe);
  return novos.length >= LIMITE_DE_REGISTROS ? null : novos;
}

/**
 * Grupos de filtro da aba Registros, com os nomes do menu Cuidados do app.
 * Atividades, procedimentos e consultas são o mesmo tipo de evento
 * ("cuidado_realizado"), assim como o "não foi possível executar" de todos os
 * cuidados: a categoria vem do registro (ou do cuidado no plano).
 */
export type GrupoDeRegistro = { valor: string; rotulo: string; tipos: TipoEvento[]; categoria?: CategoriaCuidado };
const FEITO_OU_NAO: TipoEvento[] = ['cuidado_realizado', 'dose_nao_administrada'];
export const GRUPOS_DE_REGISTRO: GrupoDeRegistro[] = [
  { valor: 'todos', rotulo: 'Todos', tipos: [] },
  { valor: 'medicamentos', rotulo: 'Medicamentos', tipos: ['medicamento_administrado', 'dose_nao_administrada'], categoria: 'medicamento' },
  { valor: 'medicoes', rotulo: 'Medições', tipos: ['medicao_registrada', 'dose_nao_administrada'], categoria: 'medicao' },
  { valor: 'controles', rotulo: 'Controles diários', tipos: ['controle_registrado'], categoria: 'controle_diario' },
  { valor: 'atividades', rotulo: 'Atividades', tipos: FEITO_OU_NAO, categoria: 'atividade' },
  { valor: 'procedimentos', rotulo: 'Procedimentos', tipos: FEITO_OU_NAO, categoria: 'procedimento' },
  { valor: 'consultas', rotulo: 'Consultas', tipos: FEITO_OU_NAO, categoria: 'consulta' },
  { valor: 'ocorrencias', rotulo: 'Ocorrências', tipos: ['ocorrencia_registrada', 'ocorrencia_atendida', 'pendencia_criada', 'pendencia_resolvida'] },
  { valor: 'plantoes', rotulo: 'Plantões', tipos: ['plantao_iniciado', 'plantao_encerrando', 'plantao_retomado', 'plantao_encerrado'] },
  { valor: 'agenda', rotulo: 'Agenda', tipos: ['cuidado_salvo', 'turno_salvo', 'ajustes_salvos'] },
];

/** Os registros do paciente de um grupo do filtro (com a categoria certa de cada cuidado). */
export async function registrosDoGrupo(contrato: string, grupo: GrupoDeRegistro, desde: Date | null): Promise<Registro[]> {
  const lista = await registrosDoPaciente(contrato, { desde, tipos: grupo.tipos });
  if (!grupo.categoria) return lista;
  const precisaDoPlano = lista.some((r) => typeof r.payload.categoria !== 'string' && (r.tipo === 'dose_nao_administrada' || r.tipo === 'cuidado_realizado'));
  const categorias = new Map<string, CategoriaCuidado>();
  if (precisaDoPlano) {
    const plano = montarPlano(await registrosDoPaciente(contrato, { tipos: ['cuidado_salvo'] }));
    for (const c of plano.cuidados) categorias.set(c.registroId, c.categoria);
  }
  const fixos: Partial<Record<TipoEvento, CategoriaCuidado>> = { medicamento_administrado: 'medicamento', medicao_registrada: 'medicao', controle_registrado: 'controle_diario' };
  return lista.filter((r) => {
    const cat = fixos[r.tipo] ?? (typeof r.payload.categoria === 'string' ? r.payload.categoria : categorias.get(String(r.payload.cuidado_id ?? '')));
    return cat === grupo.categoria;
  });
}

// ---------------------------------------------------------------- plano de cuidados

export type CuidadoDoPlano = FotografiaCuidado & { registroId: string; alteradoPor: string; alteradoEm: string };
export type TurnoDoPlano = FotografiaTurno & { registroId: string; alteradoPor: string; alteradoEm: string };
export type PlanoDeCuidados = { cuidados: CuidadoDoPlano[]; turnos: TurnoDoPlano[] };

/** A versão que vale de cada cuidado e turno (mesma regra do app: a que chegou por último ao servidor). */
export function montarPlano(eventos: Registro[]): PlanoDeCuidados {
  const cuidados = new Map<string, { r: Registro; c: FotografiaCuidado }[]>();
  const turnos = new Map<string, { r: Registro; t: FotografiaTurno }[]>();
  for (const r of eventos) {
    if (r.tipo === 'cuidado_salvo') {
      const f = lerFotografiaCuidado(r.payload);
      if (f) cuidados.set(f.registroId, [...(cuidados.get(f.registroId) ?? []), { r, c: f.cuidado }]);
    } else if (r.tipo === 'turno_salvo') {
      const f = lerFotografiaTurno(r.payload);
      if (f) turnos.set(f.registroId, [...(turnos.get(f.registroId) ?? []), { r, t: f.turno }]);
    }
  }
  const vigente = <T extends { r: Registro }>(lista: T[]) =>
    escolherVersaoVigente(lista.map((x, i) => ({ ...x, eventoId: x.r.id, recebidoNoServidorEm: x.r.recebidoEm, ordemLocal: i })));
  return {
    cuidados: [...cuidados.entries()]
      .map(([registroId, lista]) => {
        const v = vigente(lista);
        return v ? { ...v.c, registroId, alteradoPor: v.r.autor, alteradoEm: v.r.ocorridoEm } : null;
      })
      .filter((x): x is CuidadoDoPlano => x !== null)
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')),
    turnos: [...turnos.entries()]
      .map(([registroId, lista]) => {
        const v = vigente(lista);
        return v && !v.t.excluido ? { ...v.t, registroId, alteradoPor: v.r.autor, alteradoEm: v.r.ocorridoEm } : null;
      })
      .filter((x): x is TurnoDoPlano => x !== null)
      .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio)),
  };
}

/** As versões salvas de um cuidado ou turno, da mais nova para a mais antiga (histórico de alterações). */
export type VersaoDoPlano = { autor: string; em: string; descricao: string };

/** O plano, o histórico de cada item, o estoque dos medicamentos e o mínimo das Configurações do app. */
export type PlanoCompleto = PlanoDeCuidados & {
  historico: Map<string, VersaoDoPlano[]>;
  estoque: Map<string, SituacaoDoEstoque>;
  estoqueMinimo: number;
};

/** Quanto foi gasto desde a contagem: o total e quantas doses vieram sem quantidade (valem a dose cadastrada). */
export type Consumo = { total: number; semQuantidade: number };
export type ResumoDoEstoque = { contrato: string; minimo: number | null; medicamentos: { payload: unknown; total: number; sem_quantidade: number }[] };

/**
 * O estoque de vários pacientes, com as doses já somadas no banco pela mesma conta
 * do app (clinica_estoque_resumo). null = servidor ainda sem a função.
 */
export async function resumoDoEstoque(contratos: string[]): Promise<ResumoDoEstoque[] | null> {
  try {
    return (await chamar<ResumoDoEstoque[] | null>('clinica_estoque_resumo', { p_contratos: contratos })) ?? [];
  } catch (e) {
    if (e instanceof Error && /clinica_estoque_resumo/.test(e.message)) return null;
    throw e;
  }
}

export const consumoTotal = (c: Consumo | undefined, controle: ControleDoMedicamento) => (c ? c.total + c.semQuantidade * controle.consumoPorDose : 0);

/** Servidor ainda sem a função: baixa todas as doses, em lotes, e soma aqui. */
async function consumoPelasDoses(contrato: string, controles: { c: CuidadoDoPlano; controle: ControleDoMedicamento }[]): Promise<Map<string, Consumo>> {
  const desde = new Date(Math.min(...controles.map((x) => new Date(x.controle.contagem.em).getTime())));
  const doses = new Map<string, Registro>();
  for (let ate: Date | null = null; ; ) {
    const lote: Registro[] = await registrosDoPaciente(contrato, { desde, ate, tipos: ['medicamento_administrado', 'correcao'] });
    const antes = doses.size;
    for (const r of lote) doses.set(r.id, r);
    if (lote.length < LIMITE_DE_REGISTROS || doses.size === antes) break;
    ate = new Date(new Date(lote[lote.length - 1].ocorridoEm).getTime() + 1);
  }
  const corrigidos = new Set([...doses.values()].map((d) => d.referencia).filter(Boolean));
  const consumo = new Map<string, Consumo>();
  for (const { c, controle } of controles) {
    const soma: Consumo = { total: 0, semQuantidade: 0 };
    const em = new Date(controle.contagem.em).getTime();
    for (const d of doses.values()) {
      if (d.tipo !== 'medicamento_administrado' || d.payload.cuidado_id !== c.registroId || new Date(d.ocorridoEm).getTime() < em || corrigidos.has(d.id)) continue;
      const v = typeof d.payload.estoque_consumido === 'number' ? d.payload.estoque_consumido : d.payload.quantidade;
      if (typeof v === 'number') soma.total += v;
      else soma.semQuantidade++;
    }
    consumo.set(c.registroId, soma);
  }
  return consumo;
}

/** O que foi lido do servidor para montar o plano (guardado para refazer as contas sem ler de novo). */
export type LeituraDoPlano = {
  cadastros: Registro[];
  /** Consumo de cada medicamento que controla estoque; null = nenhum controla. */
  consumo: Map<string, Consumo> | null;
};

const controlesDeEstoque = (plano: PlanoDeCuidados) =>
  plano.cuidados
    .map((c) => ({ c, controle: c.categoria === 'medicamento' ? lerControleDeEstoque(c.dados) : null }))
    .filter((x): x is { c: CuidadoDoPlano; controle: ControleDoMedicamento } => x.controle !== null);

/** O consumo de agora dos medicamentos que controlam estoque (null = nenhum controla). */
export async function lerConsumo(contrato: string, cadastros: Registro[]): Promise<LeituraDoPlano['consumo']> {
  const controles = controlesDeEstoque(montarPlano(cadastros));
  if (!controles.length) return null;
  const resumo = await resumoDoEstoque([contrato]);
  if (!resumo) return consumoPelasDoses(contrato, controles);
  const consumo = new Map<string, Consumo>();
  for (const m of resumo.find((r) => r.contrato === contrato)?.medicamentos ?? []) {
    const id = (m.payload as { registro_id?: unknown } | null)?.registro_id;
    if (typeof id === 'string') consumo.set(id, { total: m.total, semQuantidade: m.sem_quantidade });
  }
  return consumo;
}

export async function lerPlano(contrato: string): Promise<LeituraDoPlano> {
  const cadastros = await registrosDoPaciente(contrato, { tipos: ['cuidado_salvo', 'turno_salvo', 'ajustes_salvos'] });
  return { cadastros, consumo: await lerConsumo(contrato, cadastros) };
}

export function montarPlanoCompleto({ cadastros, consumo }: LeituraDoPlano): PlanoCompleto {
  const plano = montarPlano(cadastros);

  const historico = new Map<string, VersaoDoPlano[]>();
  for (const r of cadastros) {
    const id = typeof r.payload.registro_id === 'string' ? r.payload.registro_id : null;
    if (!id) continue;
    historico.set(id, [...(historico.get(id) ?? []), { autor: r.autor, em: r.ocorridoEm, descricao: r.descricao }]);
  }

  const ajuste = cadastros.find((r) => r.tipo === 'ajustes_salvos' && typeof r.payload.estoque_minimo === 'number');
  const estoqueMinimo = ajuste ? (ajuste.payload.estoque_minimo as number) : ESTOQUE_MINIMO_PADRAO;

  const estoque = new Map<string, SituacaoDoEstoque>();
  for (const { c, controle } of controlesDeEstoque(plano)) {
    estoque.set(c.registroId, situacaoDoEstoque(controle, consumoTotal(consumo?.get(c.registroId), controle), estoqueMinimo));
  }
  return { ...plano, historico, estoque, estoqueMinimo };
}

export async function planoDoPaciente(contrato: string): Promise<PlanoCompleto> {
  return montarPlanoCompleto(await lerPlano(contrato));
}

// ---------------------------------------------------------------- gravar no plano

/**
 * Grava uma mudança no plano (cuidado_salvo ou turno_salvo) pela mesma função
 * do app (enviar_eventos). O banco só aceita de quem é profissional da equipe
 * (Corresponsável). O payload vem das regras do app (payloadDoCuidado/payloadDoTurno).
 */
export async function gravarNoPlano(pessoa: string, tipo: 'cuidado_salvo' | 'turno_salvo', payload: Record<string, unknown>): Promise<void> {
  const cliente = servidor();
  const eu = (await cliente.auth.getSession()).data.session?.user.id;
  if (!eu) throw new Error('Sua sessão terminou. Saia e entre de novo.');
  const agora = new Date().toISOString();
  const id = Crypto.randomUUID();
  const r = await chamar<{ resultados?: { id: string; status: string; motivo?: string }[] }>('enviar_eventos', {
    p_lote: [
      {
        id,
        tipo,
        pessoa_cuidada_id: pessoa,
        autor_id: eu,
        payload,
        ocorrido_em_utc: agora,
        fuso_horario: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
        referencia_evento_id: null,
        criado_no_aparelho_em: agora,
      },
    ],
  });
  const resultado = r?.resultados?.find((x) => x.id === id);
  if (resultado?.status !== 'aceito') {
    const motivo = resultado?.motivo ?? '';
    throw new Error(/row-level security|policy/i.test(motivo) ? 'Só os coordenadores de cuidados da equipe deste paciente mudam o plano de cuidados.' : mensagemDoErro(motivo || 'Não foi possível salvar.'));
  }
}
