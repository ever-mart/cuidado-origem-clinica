/**
 * plantoes-agora.tsx — cards "De plantão agora" e "Plantões não iniciados" do
 * Início (técnico e administrativo; pedido de 18/12/2026). As contas estão em
 * src/servidor/plantoes-agora.ts.
 *
 * Novo Início (aprovado pelo Everson em 19/12/2026): "Plantões não iniciados"
 * é uma tabela (paciente, último cuidador do turno com o WhatsApp, início
 * previsto, atraso) e "De plantão agora" fica compacto na coluna da direita.
 * Em espaço estreito a tabela vira lista, para nunca precisar de rolagem
 * para o lado.
 *
 * Atualiza sozinho: a cada minuto (o atraso cresce) e quando chega registro
 * novo de algum paciente (canal ao vivo). Sem a função no banco, os cards não
 * aparecem.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';

import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Icone } from '@/componentes/ui/icone';
import { linkLigar, linkWhatsApp, mascararTelefone, type Telefone } from '@/regras/campos/mascaras';
import { Texto } from '@/componentes/ui/texto';
import { useAoVivo } from '@/servidor/ao-vivo';
import {
  calcularPlantoesAgora,
  lerPlantoesDaClinica,
  TOLERANCIA_DO_PLANTAO_MIN,
  type CuidadorDoPlantao,
  type DadosDosPlantoes,
  type PlantaoEmAndamento,
  type PlantaoNaoIniciado,
} from '@/servidor/plantoes-agora';
import { useCores } from '@/tema/tema';
import { esp, fonte } from '@/tema/tokens';

const hora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** "07:00" hoje; "ontem, 19:00" para o turno que começou ontem. */
function horario(d: Date, agora: Date): string {
  return d.toDateString() === agora.toDateString() ? hora(d) : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${hora(d)}`;
}

function tempo(min: number): string {
  if (min < 60) return min === 1 ? '1 minuto' : `${min} minutos`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h} h${m ? ` ${m} min` : ''}`;
}

function irParaPaciente(contrato: string) {
  router.push({ pathname: '/pacientes/[contrato]', params: { contrato } });
}

/** O número (abre a ligação) e o ícone do WhatsApp (abre a conversa). */
function TelefoneComWhatsApp({ telefone }: { telefone: Telefone }) {
  const c = useCores();
  const numero = mascararTelefone(telefone.numero, telefone.ddi);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Ligar para ${numero}`} onPress={() => void Linking.openURL(linkLigar(telefone))}>
        <Text style={{ fontFamily: fonte.textoMedio, fontSize: 13, color: c.destaque, textDecorationLine: 'underline' }}>{numero}</Text>
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel={`Abrir ${numero} no WhatsApp`} onPress={() => void Linking.openURL(linkWhatsApp(telefone))} hitSlop={6}>
        <Icone nome="whatsapp" cor={c.sucesso} tamanho={17} />
      </Pressable>
    </View>
  );
}

/** Ícone do WhatsApp ao lado do nome do cuidador (abre a conversa). */
function BotaoWhatsApp({ telefone, nome }: { telefone: Telefone; nome: string }) {
  const c = useCores();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Chamar ${nome} no WhatsApp`}
      onPress={() => void Linking.openURL(linkWhatsApp(telefone))}
      hitSlop={6}
      style={{ width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.borda }}>
      <Icone nome="whatsapp" cor={c.sucesso} tamanho={17} />
    </Pressable>
  );
}

/** Nome do cuidador + WhatsApp (quando ele ainda é da clínica e tem telefone). */
function NomeComWhatsApp({ cuidador }: { cuidador: CuidadorDoPlantao | null }) {
  if (!cuidador) return <Texto suave>—</Texto>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap', minWidth: 0 }}>
      <Texto estilo={{ flexShrink: 1 }}>{cuidador.nome}</Texto>
      {cuidador.telefone ? <BotaoWhatsApp telefone={cuidador.telefone} nome={cuidador.nome} /> : null}
    </View>
  );
}

function LinkDoPaciente({ contrato, paciente }: { contrato: string; paciente: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => irParaPaciente(contrato)} style={{ alignSelf: 'flex-start', flexShrink: 1 }}>
      <Texto peso="forte" estilo={{ textDecorationLine: 'underline' }}>
        {paciente}
      </Texto>
    </Pressable>
  );
}

export type PlantoesDeAgora = { emAndamento: PlantaoEmAndamento[]; naoIniciados: PlantaoNaoIniciado[]; agora: Date } | null;

/**
 * Lê os plantões da clínica e recalcula a cada minuto e a cada registro novo.
 * `contratos`: os pacientes ativos (para o canal ao vivo).
 * Devolve `undefined` quando a função do banco não está disponível.
 */
export function usePlantoesAgora(org: string, contratos: string[]): PlantoesDeAgora | undefined {
  const [dados, setDados] = useState<DadosDosPlantoes | null>(null);
  const [indisponivel, setIndisponivel] = useState(false);
  const [agora, setAgora] = useState(() => new Date());

  const busca = useRef(0);
  const carregar = useCallback(() => {
    const n = ++busca.current;
    lerPlantoesDaClinica(org).then(
      (d) => n === busca.current && (setDados(d), setIndisponivel(false), setAgora(new Date())),
      () => n === busca.current && setIndisponivel(true)
    );
  }, [org]);

  useFocusEffect(
    useCallback(() => {
      carregar();
      return () => {
        busca.current++;
      };
    }, [carregar])
  );
  useAoVivo(contratos, carregar);
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const r = useMemo(() => (dados ? { ...calcularPlantoesAgora(dados, agora), agora } : null), [dados, agora]);
  if (indisponivel && !dados) return undefined;
  return r;
}

const contagem = (n: number) => (n === 1 ? '1 plantão' : `${n} plantões`);

/** "De plantão agora", compacto: uma linha quando não há plantão aberto. */
export function CartaoDePlantaoAgora({ r }: { r: PlantoesDeAgora }) {
  const c = useCores();
  return (
    <Cartao titulo="De plantão agora" acao={r && r.emAndamento.length > 0 ? <Texto suave>{contagem(r.emAndamento.length)}</Texto> : null} gap={0}>
      {!r ? (
        <Esqueleto linhas={2} />
      ) : r.emAndamento.length === 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingTop: esp[2] }}>
          <Icone nome="relogio" cor={c.textoSuave} tamanho={16} />
          <Texto suave estilo={{ flex: 1 }}>
            Nenhum plantão aberto agora
          </Texto>
        </View>
      ) : (
        r.emAndamento.map((p, i) => (
          <View key={p.chave} style={{ gap: esp[1], paddingVertical: esp[3], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.borda }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
              <Texto peso="forte">{p.cuidador.nome}</Texto>
              {p.cuidador.telefone ? <TelefoneComWhatsApp telefone={p.cuidador.telefone} /> : null}
            </View>
            <Texto suave pequeno>
              {`com ${p.paciente} · desde ${horario(p.iniciado, r.agora)}`}
            </Texto>
            {p.atraso > TOLERANCIA_DO_PLANTAO_MIN ? <Etiqueta texto={`Iniciado com atraso de ${tempo(p.atraso)}`} tom="atencao" /> : null}
          </View>
        ))
      )}
    </Cartao>
  );
}

/** Abaixo desta largura (do card) a tabela vira lista, sem rolagem para o lado. */
const LARGURA_DA_TABELA = 640;

const COLUNAS = { paciente: 1.3, cuidador: 1.5, inicio: 0.9, atraso: 1 } as const;

/** "Plantões não iniciados" como tabela, do mais atrasado para o menos. */
export function CartaoPlantoesNaoIniciados({ r }: { r: PlantoesDeAgora }) {
  const c = useCores();
  const [largura, setLargura] = useState(0);
  const tabela = largura >= LARGURA_DA_TABELA;
  const aoMedir = (e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width);
  const n = r?.naoIniciados.length ?? 0;
  const cabecalho = (t: string, flex: number, direita?: boolean) => (
    <Text style={{ flex, minWidth: 0, fontFamily: fonte.textoMedio, fontSize: 12, color: c.textoSuave, textAlign: direita ? 'right' : 'left' }}>{t}</Text>
  );

  return (
    <Cartao
      titulo="Plantões não iniciados"
      acao={n > 0 ? <Etiqueta texto={String(n)} tom="perigo" /> : null}
      gap={0}>
      <View onLayout={aoMedir} style={{ minWidth: 0 }}>
        {!r ? (
          <Esqueleto linhas={3} />
        ) : n === 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingTop: esp[2] }}>
            <Icone nome="relogio" cor={c.textoSuave} tamanho={16} />
            <Texto suave estilo={{ flex: 1 }}>
              Todos os plantões deste horário foram iniciados
            </Texto>
          </View>
        ) : tabela ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingTop: esp[3], paddingBottom: esp[2], borderBottomWidth: 1, borderBottomColor: c.borda }}>
              {cabecalho('Paciente', COLUNAS.paciente)}
              {cabecalho('Último cuidador do turno', COLUNAS.cuidador)}
              {cabecalho('Início previsto', COLUNAS.inicio)}
              {cabecalho('Atraso', COLUNAS.atraso)}
              <View style={{ width: 120 }} />
            </View>
            {r.naoIniciados.map((p, i) => (
              <View
                key={p.chave}
                style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingVertical: esp[3], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.borda }}>
                <View style={{ flex: COLUNAS.paciente, minWidth: 0 }}>
                  <LinkDoPaciente contrato={p.contrato} paciente={p.paciente} />
                  {p.faltam > 1 ? <Texto suave pequeno>{`faltam ${p.faltam} cuidadores`}</Texto> : null}
                </View>
                <View style={{ flex: COLUNAS.cuidador, minWidth: 0 }}>
                  <NomeComWhatsApp cuidador={p.ultimoCuidador} />
                </View>
                <View style={{ flex: COLUNAS.inicio, minWidth: 0 }}>
                  <Texto>{horario(p.previsto, r.agora)}</Texto>
                </View>
                <View style={{ flex: COLUNAS.atraso, minWidth: 0, alignItems: 'flex-start' }}>
                  <Etiqueta texto={tempo(p.atraso)} tom="perigo" />
                </View>
                <View style={{ width: 120, alignItems: 'flex-end' }}>
                  <Botao titulo="Ver paciente" variante="secundario" pequeno onPress={() => irParaPaciente(p.contrato)} />
                </View>
              </View>
            ))}
          </>
        ) : (
          r.naoIniciados.map((p, i) => (
            <View key={p.chave} style={{ gap: esp[1], paddingVertical: esp[3], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.borda }}>
              <LinkDoPaciente contrato={p.contrato} paciente={p.paciente} />
              <Texto suave pequeno>
                {`Início previsto: ${horario(p.previsto, r.agora)}${p.faltam > 1 ? ` · faltam ${p.faltam} cuidadores` : ''}`}
              </Texto>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
                <Texto suave pequeno>
                  Último cuidador do turno:
                </Texto>
                <NomeComWhatsApp cuidador={p.ultimoCuidador} />
              </View>
              <Etiqueta texto={`Atraso de ${tempo(p.atraso)}`} tom="perigo" />
            </View>
          ))
        )}
      </View>
    </Cartao>
  );
}
