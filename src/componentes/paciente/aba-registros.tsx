/**
 * aba-registros.tsx — página do paciente → Registros (etapa 5).
 *
 * A linha do tempo do paciente, com os mesmos textos do app (regras do
 * submódulo vendor/cuidado-em-dia). Filtros por tipo, período e pessoa da
 * equipe. O técnico vê os registros de todos os pacientes; quem é da equipe vê
 * os do paciente; o administrativo não vê (D3). Registros não se apagam:
 * correções entram como adendo (no app). Clicar num registro abre os detalhes,
 * só de leitura (detalhe-do-registro.tsx). A lista se atualiza sozinha quando
 * chega registro novo (ao-vivo.ts).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { DetalheDoRegistro } from '@/componentes/paciente/detalhe-do-registro';

import { Faixa } from '@/componentes/ui/avisos';
import { Cartao } from '@/componentes/ui/cartao';
import { Campo } from '@/componentes/ui/campo';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone, type NomeDoIcone } from '@/componentes/ui/icone';
import { Texto } from '@/componentes/ui/texto';
import { NOMES_TIPOS_EVENTO } from '@/regras/eventos/tipos';
import { useAoVivo } from '@/servidor/ao-vivo';
import { GRUPOS_DE_REGISTRO, registrosDoGrupo, type Registro } from '@/servidor/paciente-clinico';
import { useCores } from '@/tema/tema';
import { corDoTom, esp, type Tom } from '@/tema/tokens';

type Periodo = 'hoje' | '7' | '30' | '90' | 'tudo';
const PERIODOS: { rotulo: string; valor: Periodo }[] = [
  { rotulo: 'Hoje', valor: 'hoje' },
  { rotulo: '7 dias', valor: '7' },
  { rotulo: '30 dias', valor: '30' },
  { rotulo: '90 dias', valor: '90' },
];

function desdeDo(p: Periodo): Date | null {
  if (p === 'tudo') return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (p !== 'hoje') d.setDate(d.getDate() - (Number(p) - 1));
  return d;
}

function aparencia(tipo: string): { tom: Tom; icone: NomeDoIcone } {
  if (tipo === 'medicamento_administrado' || tipo === 'cuidado_realizado' || tipo === 'pendencia_resolvida' || tipo === 'ocorrencia_atendida')
    return { tom: 'sucesso', icone: 'ok' };
  if (tipo === 'dose_nao_administrada' || tipo === 'ocorrencia_registrada') return { tom: 'atencao', icone: 'alerta' };
  if (tipo === 'medicao_registrada' || tipo === 'controle_registrado') return { tom: 'info', icone: 'paciente' };
  if (tipo.startsWith('plantao_')) return { tom: 'neutra', icone: 'relogio' };
  if (tipo === 'cuidado_salvo' || tipo === 'turno_salvo' || tipo === 'ajustes_salvos') return { tom: 'neutra', icone: 'arquivo' };
  return { tom: 'neutra', icone: 'arquivo' };
}

const quando = (iso: string) => {
  const d = new Date(iso);
  const hoje = new Date();
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === hoje.toDateString() ? `hoje, ${hora}` : `${d.toLocaleDateString('pt-BR')}, ${hora}`;
};

/** `encerrado`: contrato terminado pela rescisão — o servidor devolve só o período do contrato. */
export function AbaRegistros({ contrato, encerrado }: { contrato: string; encerrado?: boolean }) {
  const c = useCores();
  const [grupo, setGrupo] = useState('todos');
  const [periodo, setPeriodo] = useState<Periodo>(encerrado ? 'tudo' : '7');
  const [pessoa, setPessoa] = useState('');
  const [lista, setLista] = useState<Registro[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<Registro | null>(null);

  /** `silencioso`: atualização ao vivo — mantém a lista na tela enquanto busca. */
  const carregar = useCallback(async (silencioso = false) => {
    if (!silencioso) setLista(null);
    try {
      setLista(await registrosDoGrupo(contrato, GRUPOS_DE_REGISTRO.find((g) => g.valor === grupo) ?? GRUPOS_DE_REGISTRO[0], desdeDo(periodo)));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [contrato, grupo, periodo]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );
  const aoVivo = useAoVivo([contrato], () => void carregar(true));

  const termo = pessoa.trim().toLowerCase();
  const visiveis = (lista ?? []).filter((r) => !termo || r.autor.toLowerCase().includes(termo));
  const corrigidos = new Set((lista ?? []).map((r) => r.referencia).filter(Boolean));

  return (
    <Cartao titulo="Registros" gap={esp[4]}>
      <Filtros opcoes={GRUPOS_DE_REGISTRO.map((g) => ({ rotulo: g.rotulo, valor: g.valor }))} valor={grupo} aoEscolher={setGrupo} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3], alignItems: 'center', justifyContent: 'space-between' }}>
        {encerrado ? (
          <Texto suave pequeno>
            Todo o período do contrato
          </Texto>
        ) : (
          <Filtros opcoes={PERIODOS} valor={periodo} aoEscolher={setPeriodo} />
        )}
        <View style={{ minWidth: 220, flexGrow: 1, maxWidth: 320 }}>
          <Campo icone="busca" placeholder="Filtrar por pessoa da equipe" value={pessoa} onChangeText={setPessoa} />
        </View>
      </View>
      {encerrado ? null : (
        <Etiqueta
          tom={aoVivo.estado === 'ao_vivo' ? 'sucesso' : aoVivo.estado === 'falhou' ? 'atencao' : 'neutra'}
          texto={
            aoVivo.estado === 'ao_vivo'
              ? 'Ao vivo: atualiza sozinho'
              : aoVivo.estado === 'falhou'
                ? `Sem atualização ao vivo (${aoVivo.detalhe})`
                : 'Conectando ao vivo…'
          }
        />
      )}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {lista === null && !erro ? <Esqueleto linhas={5} /> : null}
      {lista !== null && visiveis.length === 0 ? (
        <EstadoVazio icone="caixa" titulo="Nenhum registro" texto="Nada registrado neste período com estes filtros." />
      ) : null}
      <View>
        {visiveis.map((r, i) => {
          const a = aparencia(r.tipo);
          const cor = corDoTom(c, a.tom).cor;
          return (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              accessibilityHint="Abre os detalhes do registro"
              onPress={() => setAberto(r)}
              style={(e: { hovered?: boolean }) => ({ flexDirection: 'row', gap: esp[3], borderRadius: 8, backgroundColor: e.hovered ? c.superficie2 : 'transparent' })}>
              <View style={{ alignItems: 'center', width: 22 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: cor, alignItems: 'center', justifyContent: 'center', backgroundColor: c.superficie }}>
                  <Icone nome={a.icone} cor={cor} tamanho={12} />
                </View>
                {i < visiveis.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: c.borda }} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: esp[4], gap: 2 }}>
                <Texto peso="forte">
                  {NOMES_TIPOS_EVENTO[r.tipo] ?? r.tipo}
                  {r.descricao && r.descricao !== (NOMES_TIPOS_EVENTO[r.tipo] ?? r.tipo) ? ` — ${r.descricao}` : ''}
                </Texto>
                <Texto suave pequeno>
                  {r.autor} · {quando(r.ocorridoEm)}
                  {r.referencia ? ' · adendo a um registro anterior' : ''}
                  {corrigidos.has(r.id) ? ' · tem adendo' : ''}
                </Texto>
              </View>
              <View style={{ paddingTop: 2 }}>
                <Icone nome="seta" cor={c.textoSuave} tamanho={16} />
              </View>
            </Pressable>
          );
        })}
      </View>
      {lista && lista.length >= 1000 ? <Texto suave pequeno>Mostrando os 1.000 mais recentes. Escolha um período menor.</Texto> : null}
      {aberto ? <DetalheDoRegistro registro={aberto} todos={lista ?? []} aoFechar={() => setAberto(null)} aoAbrir={setAberto} /> : null}
      <Texto suave pequeno>
        Clique num registro para ver os detalhes. Registros não se apagam: correções entram como adendo, com quem fez e quando. O técnico vê os registros de todos os pacientes da clínica; o administrativo
        não vê registros.
      </Texto>
    </Cartao>
  );
}
