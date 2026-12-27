/**
 * etapas.ts — as etapas da trilha do paciente, do cadastro da equipe à escala
 * (assistente do Clínicas, fase 1; proposta aprovada pelo Everson em 26/12/2026).
 *
 * Em linguagem simples: para cada paciente com contrato vivo, diz em que etapa
 * ele está, quem faz cada uma e se ela é "com você" para quem está logado.
 *
 *  1. Criar o contrato (administrativo): o primeiro passo (pedido do Everson
 *     em 26/12/2026). Paciente novo começa no assistente, pelo "Criar contrato"
 *  2. Cadastrar a equipe da clínica (administrativo; pode ser antes ou depois)
 *  3. Aceite da família (familiar responsável ou titular, no app; se o convite
 *     venceu ou foi recusado, volta para o administrativo)
 *  4. Equipe do paciente (responsável técnico)
 *  5. Plano de cuidados (responsável técnico ou coordenador de cuidados da
 *     equipe do paciente; na gestão pela família, a família monta no app)
 *  6. Turnos (responsável técnico ou coordenador de cuidados; separados do
 *     plano a pedido do Everson em 26/12/2026, com aba própria)
 *  7. Escala (responsável técnico; o coordenador de cuidados entra na fase 2)
 *
 * "Coordenador de cuidados" é o nome escolhido pelo Everson em 26/12/2026 para
 * o profissional da equipe do paciente (no banco continua "profissional").
 *
 * O paciente sai da preparação quando todas as vagas dos próximos 7 dias têm
 * cuidador (decisão de 26/12/2026). Os dias que já passaram não entram na conta
 * porque a escala deles não muda mais.
 *
 * Funções puras: nenhuma chamada ao servidor aqui.
 */
import type { Paciente } from '@/servidor/pacientes';
import type { NumerosDoContrato } from '@/servidor/trilha';

export type ChaveDaEtapa = 'equipe_clinica' | 'contrato' | 'aceite' | 'equipe_paciente' | 'plano' | 'turnos' | 'escala';
export type Dono = 'administrativo' | 'familia' | 'tecnico' | 'profissional';
export type EstadoDaEtapa = 'feito' | 'agora' | 'depois';
export type AbaDaTrilha = 'contrato' | 'equipe' | 'plano' | 'turnos' | 'escala';
export type Destino = { tipo: 'aba'; aba: AbaDaTrilha } | { tipo: 'menu_equipe' };

export type Etapa = {
  chave: ChaveDaEtapa;
  titulo: string;
  detalhe: string;
  estado: EstadoDaEtapa;
  dono: Dono;
  /** A etapa está em andamento e quem está logado é quem faz. */
  comigo: boolean;
  destino: Destino | null;
  /** O painel não tem como contar (escala, para quem não vê a tela Escalas). */
  semConta?: boolean;
};

export const NOMES_DONO: Record<Dono, string> = {
  administrativo: 'Administrativo',
  familia: 'Família',
  tecnico: 'Responsável técnico',
  profissional: 'Coordenador de Cuidados',
};

export type PerfilNaTrilha = { tecnico: boolean; administrativo: boolean };

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

export function montarEtapas(
  p: Paciente,
  n: NumerosDoContrato,
  cuidadoresCadastrados: number | null,
  vagasSemCuidador: number | null,
  perfil: PerfilNaTrilha
): Etapa[] {
  const comecou = p.estado === 'ativo' || p.estado === 'em_aviso';
  const etapas: Omit<Etapa, 'comigo'>[] = [];

  // 1. Contrato: existe sempre que o paciente aparece aqui.
  etapas.push({ chave: 'contrato', titulo: 'Criar o contrato', detalhe: `Criado em ${data(p.criadoEm)}.`, estado: 'feito', dono: 'administrativo', destino: null });

  // 2. Equipe da clínica: pode ser feita antes ou depois do contrato.
  const temCuidador = cuidadoresCadastrados === null || cuidadoresCadastrados > 0;
  etapas.push({
    chave: 'equipe_clinica',
    titulo: 'Cadastrar a equipe da clínica',
    detalhe: !temCuidador
      ? 'Nenhum cuidador cadastrado ainda. Cadastre um a um ou por planilha no menu Equipe.'
      : cuidadoresCadastrados === null
        ? 'Cuidadores cadastrados pelo administrativo.'
        : `${plural(cuidadoresCadastrados, 'cuidador cadastrado', 'cuidadores cadastrados')} na clínica.`,
    estado: temCuidador ? 'feito' : 'agora',
    dono: 'administrativo',
    destino: { tipo: 'menu_equipe' },
  });

  // 3. Aceite da família.
  const problema = p.estado === 'aguardando_familiar' && !!p.familiar && ['recusado', 'vencido', 'cancelado'].includes(p.familiar.situacao);
  etapas.push({
    chave: 'aceite',
    titulo: 'Aceite da família',
    detalhe: comecou
      ? p.familiar?.nome
        ? `${p.familiar.nome} aceitou. Contrato ativo desde ${data(p.inicioEm)}.`
        : `Contrato ativo desde ${data(p.inicioEm)}.`
      : problema
        ? 'O familiar responsável não aceitou a tempo. Reenvie o convite ou indique outra pessoa.'
        : p.estado === 'aguardando_titular'
          ? 'O titular da família aprova o pedido de contrato no app.'
          : `Esperando ${p.familiar?.nome ?? 'o familiar responsável'} aceitar o convite no app.`,
    estado: comecou ? 'feito' : 'agora',
    dono: problema ? 'administrativo' : 'familia',
    destino: { tipo: 'aba', aba: 'contrato' },
  });

  // 4. Equipe do paciente: só abre com o contrato ativo. O RT e o administrativo não
  // contam: o RT vê todos os pacientes sem estar na equipe (migração 20270308120000).
  const temEquipe = n.profissionaisNaEquipe + n.cuidadoresNaEquipe > 0;
  etapas.push({
    chave: 'equipe_paciente',
    titulo: 'Montar a equipe do paciente',
    detalhe: !comecou
      ? 'Abre quando o contrato começar.'
      : temEquipe
        ? `${plural(n.profissionaisNaEquipe, 'coordenador de cuidados', 'coordenadores de cuidados')} e ${plural(n.cuidadoresNaEquipe, 'cuidador', 'cuidadores')} na equipe.`
        : 'Ponha na equipe os coordenadores de cuidados e cuidadores que vão atender.',
    estado: !comecou ? 'depois' : temEquipe ? 'feito' : 'agora',
    dono: 'tecnico',
    destino: { tipo: 'aba', aba: 'equipe' },
  });

  // 5. Plano de cuidados: abre com o contrato ativo (o RT monta mesmo sem ninguém na
  // equipe; o coordenador de cuidados, quando está na equipe). Na gestão pela família,
  // quem monta é a família, no app. Sem a migração 20270309120000 não há contagem de
  // cuidados: aí vale como feito quando já há turno, como antes da separação.
  const temTurno = n.turnosAtivos > 0;
  const familia = p.gestao === 'familia';
  const temCuidado = n.cuidadosAtivos === null ? temTurno : n.cuidadosAtivos > 0;
  etapas.push({
    chave: 'plano',
    titulo: 'Plano de cuidados',
    detalhe: !comecou
      ? 'Abre quando o contrato começar.'
      : temCuidado
        ? n.cuidadosAtivos === null
          ? 'Cuidados no plano.'
          : `${plural(n.cuidadosAtivos, 'cuidado ativo', 'cuidados ativos')} no plano.`
        : familia
          ? 'A família monta os cuidados no app.'
          : 'O responsável técnico ou o coordenador de cuidados cadastra os medicamentos, medições e demais cuidados.',
    estado: !comecou ? 'depois' : temCuidado ? 'feito' : 'agora',
    dono: familia ? 'familia' : 'profissional',
    destino: { tipo: 'aba', aba: 'plano' },
  });

  // 6. Turnos: também abrem com o contrato ativo; a escala precisa de ao menos um.
  etapas.push({
    chave: 'turnos',
    titulo: 'Turnos',
    detalhe: !comecou
      ? 'Abre quando o contrato começar.'
      : temTurno
        ? `${plural(n.turnosAtivos, 'turno ativo', 'turnos ativos')}.`
        : 'O responsável técnico ou o coordenador de cuidados cadastra os turnos. A escala precisa de ao menos um turno.',
    estado: !comecou ? 'depois' : temTurno ? 'feito' : 'agora',
    dono: 'profissional',
    destino: { tipo: 'aba', aba: 'turnos' },
  });

  // 7. Escala: vagas dos próximos 7 dias.
  const escalaAbre = comecou && temTurno;
  etapas.push({
    chave: 'escala',
    titulo: 'Montar a escala',
    detalhe: !escalaAbre
      ? 'Depois dos turnos.'
      : vagasSemCuidador === null
        ? 'O responsável técnico escala os cuidadores nos turnos.'
        : vagasSemCuidador === 0
          ? 'Todas as vagas dos próximos 7 dias têm cuidador.'
          : `${plural(vagasSemCuidador, 'vaga', 'vagas')} sem cuidador nos próximos 7 dias.`,
    estado: !escalaAbre ? 'depois' : vagasSemCuidador === 0 ? 'feito' : 'agora',
    dono: 'tecnico',
    destino: { tipo: 'aba', aba: 'escala' },
    semConta: escalaAbre && vagasSemCuidador === null,
  });

  return etapas.map((e) => ({
    ...e,
    comigo:
      e.estado === 'agora' &&
      (e.dono === 'administrativo' ? perfil.administrativo : e.dono === 'tecnico' ? perfil.tecnico : e.dono === 'profissional' ? p.minhaEquipe || perfil.tecnico : false),
  }));
}

/** Ainda em preparação: falta alguma etapa que o painel consegue conferir. */
export function emPreparacao(p: Paciente, etapas: Etapa[]): boolean {
  if (p.estado === 'encerrado') return false;
  return etapas.some((e) => e.estado !== 'feito' && !e.semConta);
}

/** A primeira etapa que falta: a que a trilha destaca. */
export function etapaAtual(etapas: Etapa[]): Etapa | null {
  return etapas.find((e) => e.estado === 'agora') ?? etapas.find((e) => e.estado !== 'feito') ?? null;
}
