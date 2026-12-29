/**
 * repeticao.tsx — como a visita de supervisão se repete (migração
 * 20270327120000). Usado no plano de cuidados do paciente e no "Agendar
 * visita" da agenda.
 *
 * Dois jeitos de contar:
 *  - contando da última visita: semanal, quinzenal, mensal ou a cada N dias,
 *    a partir do dia em que a visita foi feita;
 *  - datas fixas (visita recorrente): toda semana, a cada 2 semanas, todo mês
 *    (no mesmo dia) ou a cada N dias, a partir de uma data, até uma data ou sem fim.
 */
import { View } from 'react-native';

import { Campo } from '@/componentes/ui/campo';
import { Filtros } from '@/componentes/ui/filtros';
import { Texto } from '@/componentes/ui/texto';
import { isoDeDataBr, type ModoDaVisita, type RegraDaVisita, type VisitaDoPaciente } from '@/servidor/visitas';
import { esp } from '@/tema/tokens';

export type Repetir = 'nao' | '7' | '14' | 'mensal' | 'dias';
export type EscolhaDeRepeticao = { repetir: Repetir; dias: string; fim: string };

const ROTULOS: Record<ModoDaVisita, Record<Exclude<Repetir, 'nao'>, string>> = {
  apos_visita: { '7': 'Semanal', '14': 'Quinzenal', mensal: 'Mensal', dias: 'A cada N dias' },
  datas_fixas: { '7': 'Toda semana', '14': 'A cada 2 semanas', mensal: 'Todo mês', dias: 'A cada N dias' },
};

/** A escolha que corresponde à regra gravada do paciente. */
export function escolhaDaVisita(v: Pick<VisitaDoPaciente, 'frequenciaDias' | 'regra' | 'modo' | 'fim'>): EscolhaDeRepeticao {
  const f = v.frequenciaDias;
  const fim = v.fim ? v.fim.split('-').reverse().join('/') : '';
  if (!f) return { repetir: '14', dias: '10', fim };
  if (v.regra === 'mensal' || (f === 30 && v.modo === 'apos_visita')) return { repetir: 'mensal', dias: '30', fim };
  if (f === 7 || f === 14) return { repetir: String(f) as Repetir, dias: String(f), fim };
  return { repetir: 'dias', dias: String(f), fim };
}

/** Para gravar: a regra e a frequência (null = não repete), ou o erro para mostrar. */
export function regraDaEscolha(e: EscolhaDeRepeticao, modo: ModoDaVisita): { regra: RegraDaVisita; frequenciaDias: number | null; fim: string | null } | { erro: string } | null {
  if (e.repetir === 'nao') return null;
  let fim: string | null = null;
  if (modo === 'datas_fixas' && e.fim.trim()) {
    fim = isoDeDataBr(e.fim);
    if (!fim) return { erro: 'Data final inválida (DD/MM/AAAA).' };
  }
  if (e.repetir === 'mensal') return modo === 'datas_fixas' ? { regra: 'mensal', frequenciaDias: null, fim } : { regra: 'dias', frequenciaDias: 30, fim: null };
  const dias = e.repetir === 'dias' ? Number(e.dias) : Number(e.repetir);
  if (!Number.isInteger(dias) || dias < 1 || dias > 180) return { erro: 'A repetição vai de 1 a 180 dias.' };
  return { regra: 'dias', frequenciaDias: dias, fim };
}

export function CamposDaRepeticao({
  valor,
  aoMudar,
  modo,
  comNao,
  rotulo = 'Repetir',
}: {
  valor: EscolhaDeRepeticao;
  aoMudar: (e: EscolhaDeRepeticao) => void;
  modo: ModoDaVisita;
  /** Mostra "Não repete" (visita uma vez só). */
  comNao?: boolean;
  rotulo?: string;
}) {
  const r = ROTULOS[modo];
  const opcoes: { rotulo: string; valor: Repetir }[] = [
    ...(comNao ? [{ rotulo: 'Não repete', valor: 'nao' as Repetir }] : []),
    { rotulo: r['7'], valor: '7' },
    { rotulo: r['14'], valor: '14' },
    { rotulo: r.mensal, valor: 'mensal' },
    { rotulo: r.dias, valor: 'dias' },
  ];
  const n = Number(valor.dias);
  return (
    <View style={{ gap: esp[2] }}>
      <Texto peso="forte" pequeno>
        {rotulo}
      </Texto>
      <Filtros opcoes={opcoes} valor={valor.repetir} aoEscolher={(repetir) => aoMudar({ ...valor, repetir })} />
      {valor.repetir === 'dias' ? (
        <View style={{ width: 160 }}>
          <Campo rotulo="Número de dias" mascara="numero" value={valor.dias} onChangeText={(dias) => aoMudar({ ...valor, dias })} maxLength={3} />
        </View>
      ) : null}
      {valor.repetir !== 'nao' && modo === 'datas_fixas' ? (
        <View style={{ width: 200 }}>
          <Campo rotulo="Até (opcional)" mascara="data" placeholder="DD/MM/AAAA" value={valor.fim} onChangeText={(fim) => aoMudar({ ...valor, fim })} ajuda="Sem data, repete sem fim." />
        </View>
      ) : null}
      <Texto suave pequeno>
        {valor.repetir === 'nao'
          ? 'Uma visita só, nesta data.'
          : modo === 'datas_fixas'
            ? valor.repetir === 'mensal'
              ? 'Todo mês, no mesmo dia da primeira visita. As datas não andam se uma visita atrasar.'
              : `Nas mesmas datas do calendário, de ${valor.repetir === 'dias' ? (n > 0 ? n : 'N') : valor.repetir} em ${valor.repetir === 'dias' ? (n > 0 ? n : 'N') : valor.repetir} dias. As datas não andam se uma visita atrasar.`
            : `Cada visita fica para ${valor.repetir === 'mensal' ? 30 : valor.repetir === 'dias' ? (n > 0 ? n : 'N') : valor.repetir} dias depois do dia em que a anterior foi feita.`}
      </Texto>
    </View>
  );
}
