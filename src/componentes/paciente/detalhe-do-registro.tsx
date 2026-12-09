/**
 * detalhe-do-registro.tsx — Registros → clicar num registro: gaveta SÓ DE
 * LEITURA com os detalhes (pedido de 09/12/2026). Mostra o que o app gravou:
 * o tipo, o cuidado, quem registrou, quando aconteceu e quando chegou ao
 * servidor, os dados (dose, valor, motivo, comentário…) e os adendos
 * (correções) ligados a ele. Nada é editável no painel.
 */
import { View } from 'react-native';

import { Botao } from '@/componentes/ui/botao';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto } from '@/componentes/ui/texto';
import { NOMES_CATEGORIAS, type CategoriaCuidado } from '@/regras/cuidados/tipos';
import { NOMES_TIPOS_EVENTO } from '@/regras/eventos/tipos';
import type { Registro } from '@/servidor/paciente-clinico';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

const dataHora = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** "2026-12-08T08:00" → "08:00 de 08/12/2026". */
function marca(v: string): string {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})T(.+)$/);
  if (!m) return v;
  return m[4] === '--:--' ? `sem horário, ${m[3]}/${m[2]}/${m[1]}` : `${m[4]} de ${m[3]}/${m[2]}/${m[1]}`;
}

const SITUACAO: Record<string, string> = { abaixo: 'abaixo da referência', acima: 'acima da referência', dentro: 'dentro da referência', sem_referencia: 'sem referência', pendente: 'pendente', atendida: 'atendida' };

/** Os campos que interessam, com nomes em português e na ordem de leitura. */
const CAMPOS: [chave: string, rotulo: string, formatar?: (v: unknown, p: Record<string, unknown>) => string | null][] = [
  ['titulo', 'Cuidado / título'],
  ['categoria', 'Tipo de cuidado', (v) => NOMES_CATEGORIAS[v as CategoriaCuidado] ?? String(v)],
  ['horario_previsto', 'Horário previsto', (v) => marca(String(v))],
  ['dose', 'Dose'],
  ['quantidade', 'Quantidade', (v, p) => `${v}${typeof p.unidade === 'string' && p.unidade ? ` ${p.unidade}` : ''}`],
  ['estoque_consumido', 'Saiu do estoque', (v, p) => `${v}${typeof p.unidade_estoque === 'string' ? ` ${p.unidade_estoque}` : ''}`],
  ['valor', 'Valor', (v, p) => `${v}${typeof p.valor_diastolica === 'number' ? `/${p.valor_diastolica}` : ''}${typeof p.unidade === 'string' && p.unidade ? ` ${p.unidade}` : ''}`],
  ['situacao', 'Situação', (v) => SITUACAO[String(v)] ?? String(v)],
  ['situacao_diastolica', 'Diastólica', (v) => SITUACAO[String(v)] ?? String(v)],
  ['referencia_minima', 'Referência', (v, p) => `${v ?? '—'} a ${p.referencia_maxima ?? '—'}`],
  ['momento', 'Momento'],
  ['motivo', 'Motivo'],
  ['fica_pendente', 'Fica pendente para o próximo turno', (v) => (v === true ? 'sim' : null)],
  ['descricao', 'Descrição'],
  ['aconteceu_em', 'Aconteceu em', (v) => dataHora(String(v))],
  ['medidas', 'Medidas tomadas'],
  ['procedimento', 'Procedimento adotado'],
  ['turno_rotulo', 'Turno'],
  ['hora_inicio_turno', 'Início do turno'],
  ['dia', 'Dia do turno', (v) => String(v).split('-').reverse().join('/')],
  ['iniciado_em', 'Início do plantão', (v) => dataHora(String(v))],
  ['fim', 'Fim do plantão', (v) => dataHora(String(v))],
  ['justificativa_forcada', 'Justificativa da abertura'],
  ['recomendacoes', 'Recomendações'],
  ['observacoes', 'Observações'],
  ['comentario', 'Comentário'],
];

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  const c = useCores();
  return (
    <View style={{ gap: 2, paddingVertical: esp[2], borderTopWidth: 1, borderTopColor: c.borda }}>
      <Texto suave pequeno>
        {rotulo}
      </Texto>
      <Texto>{valor}</Texto>
    </View>
  );
}

export function DetalheDoRegistro({ registro: r, todos, aoFechar, aoAbrir }: { registro: Registro; todos: Registro[]; aoFechar: () => void; aoAbrir: (r: Registro) => void }) {
  const nomeTipo = NOMES_TIPOS_EVENTO[r.tipo] ?? r.tipo;
  const ehCadastro = r.tipo === 'cuidado_salvo' || r.tipo === 'turno_salvo' || r.tipo === 'ajustes_salvos';
  const linhas = ehCadastro
    ? []
    : CAMPOS.flatMap(([chave, rotulo, formatar]) => {
        const v = r.payload[chave];
        if (v === undefined || v === null || v === '' || v === false) return [];
        const texto = formatar ? formatar(v, r.payload) : typeof v === 'object' ? null : String(v);
        return texto ? [{ rotulo, texto }] : [];
      });
  const adendos = todos.filter((x) => x.referencia === r.id);
  const original = r.referencia ? todos.find((x) => x.id === r.referencia) : null;

  return (
    <Gaveta aberta titulo={nomeTipo} subtitulo="Só leitura: registros não se alteram no painel." aoFechar={aoFechar} rodape={<Botao titulo="Fechar" variante="discreto" onPress={aoFechar} />}>
      {r.descricao && r.descricao !== nomeTipo ? <Texto peso="forte">{r.descricao}</Texto> : null}
      <View>
        <Linha rotulo="Registrado por" valor={r.autor} />
        <Linha rotulo="Quando aconteceu" valor={dataHora(r.ocorridoEm)} />
        {r.recebidoEm ? <Linha rotulo="Chegou ao servidor" valor={dataHora(r.recebidoEm)} /> : null}
        {linhas.map((l) => (
          <Linha key={l.rotulo} rotulo={l.rotulo} valor={l.texto} />
        ))}
      </View>
      {ehCadastro ? <Texto suave pequeno>Mudança no plano de cuidados. O histórico completo do item fica no Plano de cuidados (clique no item).</Texto> : null}
      {r.referencia ? (
        <View style={{ gap: esp[2] }}>
          <Etiqueta texto="Adendo a um registro anterior" tom="info" />
          {original ? <Botao titulo={`Ver o registro original (${original.autor}, ${dataHora(original.ocorridoEm)})`} variante="secundario" pequeno onPress={() => aoAbrir(original)} /> : <Texto suave pequeno>O registro original é de antes do período escolhido.</Texto>}
        </View>
      ) : null}
      {adendos.length ? (
        <View style={{ gap: esp[2] }}>
          <Etiqueta texto={adendos.length === 1 ? 'Tem 1 adendo' : `Tem ${adendos.length} adendos`} tom="atencao" />
          {adendos.map((a) => (
            <Botao key={a.id} titulo={`${a.descricao || NOMES_TIPOS_EVENTO[a.tipo]} · ${a.autor}, ${dataHora(a.ocorridoEm)}`} variante="secundario" pequeno onPress={() => aoAbrir(a)} />
          ))}
        </View>
      ) : null}
    </Gaveta>
  );
}
