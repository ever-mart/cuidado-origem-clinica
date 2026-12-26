/**
 * plantoes-agora.tsx — cards "De plantão agora" e "Plantões não iniciados" do
 * Início (técnico e administrativo; pedido de 18/12/2026). As contas estão em
 * src/servidor/plantoes-agora.ts.
 *
 * Novo Início (aprovado pelo Everson em 19/12/2026): "Plantões não iniciados"
 * é uma tabela (paciente, quem está escalado para o turno com o WhatsApp,
 * início previsto, atraso). Desde 20/12/2026 a coluna mostra o cuidador da
 * ESCALA (tela Escalas), no lugar do último cuidador do turno. Ajuste de 19/12/2026: as duas listas usam a largura
 * toda, "Plantões não iniciados" em cima e "De plantão agora" embaixo, as
 * duas no mesmo formato de lista.
 * Em espaço estreito a tabela vira lista, para nunca precisar de rolagem
 * para o lado. Sem botão "Ver paciente": o nome do paciente já abre a tela
 * dele; o cuidador escalado mostra telefone e WhatsApp.
 *
 * Atualiza sozinho: a cada minuto (o atraso cresce) e quando chega registro
 * novo de algum paciente (canal ao vivo). Sem a função no banco, os cards não
 * aparecem.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';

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
export function horario(d: Date, agora: Date): string {
  return d.toDateString() === agora.toDateString() ? hora(d) : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${hora(d)}`;
}

export function tempo(min: number): string {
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

/** Nome do cuidador, telefone e WhatsApp (quando ele ainda é da clínica e tem telefone). */
function NomeComWhatsApp({ cuidador }: { cuidador: CuidadorDoPlantao }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap', minWidth: 0 }}>
      <Texto estilo={{ flexShrink: 1 }}>{cuidador.nome}</Texto>
      {cuidador.telefone ? <TelefoneComWhatsApp telefone={cuidador.telefone} /> : null}
    </View>
  );
}

export function LinkDoPaciente({ contrato, paciente }: { contrato: string; paciente: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => irParaPaciente(contrato)} style={{ alignSelf: 'flex-start', flexShrink: 1 }}>
      <Texto peso="forte" estilo={{ textDecorationLine: 'underline' }}>
        {paciente}
      </Texto>
    </Pressable>
  );
}

export type PlantoesDeAgora = { emAndamento: PlantaoEmAndamento[]; naoIniciados: PlantaoNaoIniciado[]; agora: Date; versao: number } | null;

/** Dose ou medição não muda os plantões; mesmo assim confere de tempos em tempos (telefone ou escala mudados em outro computador). */
const CONFERIR_DE_NOVO_MS = 5 * 60_000;

/**
 * Lê os plantões da clínica quando chega plantão ou turno novo e recalcula a cada minuto.
 * `contratos`: os pacientes ativos (para o canal ao vivo).
 * Devolve `undefined` quando a função do banco não está disponível.
 */
export function usePlantoesAgora(org: string, contratos: string[]): PlantoesDeAgora | undefined {
  const [dados, setDados] = useState<DadosDosPlantoes | null>(null);
  const [indisponivel, setIndisponivel] = useState(false);
  const [agora, setAgora] = useState(() => new Date());
  /** Sobe a cada leitura: avisa quem depende dos plantões (não encerrados). */
  const [versao, setVersao] = useState(0);

  const busca = useRef(0);
  const lidoEm = useRef(0);
  const carregar = useCallback(() => {
    const n = ++busca.current;
    lerPlantoesDaClinica(org).then(
      (d) => {
        if (n !== busca.current) return;
        lidoEm.current = Date.now();
        setDados(d);
        setVersao(n);
        setIndisponivel(false);
        setAgora(new Date());
      },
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
  useAoVivo(contratos, (_, tevePlantao) => {
    if (tevePlantao || Date.now() - lidoEm.current > CONFERIR_DE_NOVO_MS) carregar();
  });
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const r = useMemo(() => (dados ? { ...calcularPlantoesAgora(dados, agora), agora, versao } : null), [dados, agora, versao]);
  if (indisponivel && !dados) return undefined;
  return r;
}

const contagem = (n: number) => (n === 1 ? '1 plantão' : `${n} plantões`);

/** Abaixo desta largura (do card) a tabela vira lista, sem rolagem para o lado. */
const LARGURA_DA_TABELA = 640;

type Coluna = { titulo: string; flex: number };

/**
 * Tabela de linhas (mede a própria largura): no espaço largo, colunas lado a
 * lado; no estreito, cada linha vira um bloco empilhado. Nunca rola para o lado.
 */
export function TabelaOuLista<T extends { chave: string }>({
  colunas,
  linhas,
  celulas,
  pilha,
}: {
  colunas: Coluna[];
  linhas: T[];
  /** Uma célula por coluna, na mesma ordem. */
  celulas: (l: T) => ReactNode[];
  /** A linha no modo lista (estreito). */
  pilha: (l: T) => ReactNode;
}) {
  const c = useCores();
  const [largura, setLargura] = useState(0);
  const tabela = largura >= LARGURA_DA_TABELA;
  const aoMedir = (e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width);
  return (
    <View onLayout={aoMedir} style={{ minWidth: 0 }}>
      {tabela ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingTop: esp[3], paddingBottom: esp[2], borderBottomWidth: 1, borderBottomColor: c.borda }}>
            {colunas.map((col) => (
              <Text key={col.titulo} style={{ flex: col.flex, minWidth: 0, fontFamily: fonte.textoMedio, fontSize: 12, color: c.textoSuave }}>
                {col.titulo}
              </Text>
            ))}
          </View>
          {linhas.map((l, i) => (
            <View key={l.chave} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingVertical: esp[3], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.borda }}>
              {celulas(l).map((cel, j) => (
                <View key={colunas[j].titulo} style={{ flex: colunas[j].flex, minWidth: 0, alignItems: 'flex-start' }}>
                  {cel}
                </View>
              ))}
            </View>
          ))}
        </>
      ) : (
        linhas.map((l, i) => (
          <View key={l.chave} style={{ gap: esp[1], paddingVertical: esp[3], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.borda }}>
            {pilha(l)}
          </View>
        ))
      )}
    </View>
  );
}

function LinhaVazia({ texto }: { texto: string }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingTop: esp[2] }}>
      <Icone nome="relogio" cor={c.textoSuave} tamanho={16} />
      <Texto suave estilo={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  );
}

/**
 * "De plantão agora" em lista, na largura toda, abaixo dos não iniciados (19/12/2026).
 * `fora`: chaves dos plantões que já estão em "Plantões não encerrados".
 */
export function CartaoDePlantaoAgora({ r, fora }: { r: PlantoesDeAgora; fora: string[] }) {
  const linhas = r?.emAndamento.filter((p) => !fora.includes(p.chave)) ?? [];
  const n = linhas.length;
  return (
    <Cartao titulo="De plantão agora" acao={n > 0 ? <Texto suave>{contagem(n)}</Texto> : null} gap={0}>
      {!r ? (
        <Esqueleto linhas={2} />
      ) : n === 0 ? (
        <LinhaVazia texto="Nenhum plantão aberto agora" />
      ) : (
        <TabelaOuLista
          colunas={[
            { titulo: 'Cuidador', flex: 1.6 },
            { titulo: 'Paciente', flex: 1.3 },
            { titulo: 'Início previsto', flex: 0.9 },
            { titulo: 'Iniciado', flex: 1.2 },
          ]}
          linhas={linhas}
          celulas={(p) => [
            <CuidadorComTelefone key="c" cuidador={p.cuidador} />,
            <LinkDoPaciente key="p" contrato={p.contrato} paciente={p.paciente} />,
            <Texto key="i">{horario(p.previsto, r.agora)}</Texto>,
            <View key="s" style={{ gap: esp[1], alignItems: 'flex-start' }}>
              <Texto>{horario(p.iniciado, r.agora)}</Texto>
              {p.atraso > TOLERANCIA_DO_PLANTAO_MIN ? <Etiqueta texto={`atraso de ${tempo(p.atraso)}`} tom="atencao" /> : null}
            </View>,
          ]}
          pilha={(p) => (
            <>
              <CuidadorComTelefone cuidador={p.cuidador} />
              <LinkDoPaciente contrato={p.contrato} paciente={p.paciente} />
              <Texto suave pequeno>{`Início previsto: ${horario(p.previsto, r.agora)} · Iniciado: ${horario(p.iniciado, r.agora)}`}</Texto>
              {p.atraso > TOLERANCIA_DO_PLANTAO_MIN ? <Etiqueta texto={`Iniciado com atraso de ${tempo(p.atraso)}`} tom="atencao" /> : null}
            </>
          )}
        />
      )}
    </Cartao>
  );
}

/** Nome do cuidador em destaque, com o telefone e o WhatsApp. */
export function CuidadorComTelefone({ cuidador }: { cuidador: CuidadorDoPlantao }) {
  return (
    <View style={{ gap: esp[1], minWidth: 0 }}>
      <Texto peso="forte">{cuidador.nome}</Texto>
      {cuidador.telefone ? <TelefoneComWhatsApp telefone={cuidador.telefone} /> : null}
    </View>
  );
}

/** Quem está escalado e não abriu o plantão; sem ninguém, o link para a tela Escalas. */
function Escalados({ p }: { p: PlantaoNaoIniciado }) {
  const c = useCores();
  if (p.escalados.length === 0) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
        <Texto suave>Ninguém escalado</Texto>
        <Pressable accessibilityRole="link" onPress={() => router.push('/escalas')}>
          <Text style={{ fontFamily: fonte.textoMedio, fontSize: 13, color: c.destaque, textDecorationLine: 'underline' }}>Escalar</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ gap: esp[1], minWidth: 0 }}>
      {p.escalados.map((e) => (
        <NomeComWhatsApp key={e.id} cuidador={e} />
      ))}
    </View>
  );
}

/** "Plantões não iniciados" como tabela, do mais atrasado para o menos. */
export function CartaoPlantoesNaoIniciados({ r }: { r: PlantoesDeAgora }) {
  const n = r?.naoIniciados.length ?? 0;
  return (
    <Cartao titulo="Plantões não iniciados" acao={n > 0 ? <Etiqueta texto={String(n)} tom="perigo" /> : null} gap={0}>
      {!r ? (
        <Esqueleto linhas={3} />
      ) : n === 0 ? (
        <LinhaVazia texto="Todos os plantões deste horário foram iniciados" />
      ) : (
        <TabelaOuLista
          colunas={[
            { titulo: 'Paciente', flex: 1.3 },
            { titulo: 'Escalado para o turno', flex: 1.6 },
            { titulo: 'Início previsto', flex: 0.9 },
            { titulo: 'Atraso', flex: 1.2 },
          ]}
          linhas={r.naoIniciados}
          celulas={(p) => [
            <View key="p" style={{ minWidth: 0 }}>
              <LinkDoPaciente contrato={p.contrato} paciente={p.paciente} />
              {p.faltam > 1 ? <Texto suave pequeno>{`faltam ${p.faltam} cuidadores`}</Texto> : null}
            </View>,
            <Escalados key="c" p={p} />,
            <Texto key="i">{horario(p.previsto, r.agora)}</Texto>,
            <Etiqueta key="a" texto={tempo(p.atraso)} tom="perigo" />,
          ]}
          pilha={(p) => (
            <>
              <LinkDoPaciente contrato={p.contrato} paciente={p.paciente} />
              <Texto suave pequeno>{`Início previsto: ${horario(p.previsto, r.agora)}${p.faltam > 1 ? ` · faltam ${p.faltam} cuidadores` : ''}`}</Texto>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
                <Texto suave pequeno>
                  Escalado:
                </Texto>
                <Escalados p={p} />
              </View>
              <Etiqueta texto={`Atraso de ${tempo(p.atraso)}`} tom="perigo" />
            </>
          )}
        />
      )}
    </Cartao>
  );
}
