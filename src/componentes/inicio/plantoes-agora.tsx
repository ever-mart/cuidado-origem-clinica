/**
 * plantoes-agora.tsx — cards "De plantão agora" e "Plantões não iniciados" do
 * Início (técnico e administrativo; pedido de 18/12/2026). As contas estão em
 * src/servidor/plantoes-agora.ts.
 *
 * Atualiza sozinho: a cada minuto (o atraso cresce) e quando chega registro
 * novo de algum paciente (canal ao vivo). Sem a função no banco, os cards não
 * aparecem.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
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

function Linha({ primeira, contrato, paciente, cuidador, detalhe, etiqueta }: {
  primeira: boolean;
  contrato: string;
  paciente: string;
  /** null: plantão não iniciado (o turno não diz qual cuidador está escalado). */
  cuidador: CuidadorDoPlantao | null;
  detalhe: string;
  etiqueta?: { texto: string; tom: 'atencao' | 'perigo' } | null;
}) {
  const c = useCores();
  return (
    <View style={{ gap: esp[1], paddingVertical: esp[3], borderTopWidth: primeira ? 0 : 1, borderTopColor: c.borda }}>
      {cuidador ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
          <Texto peso="forte">{cuidador.nome}</Texto>
          {cuidador.telefone ? <TelefoneComWhatsApp telefone={cuidador.telefone} /> : null}
        </View>
      ) : null}
      <Pressable accessibilityRole="link" onPress={() => irParaPaciente(contrato)} style={{ alignSelf: 'flex-start' }}>
        <Texto suave={!!cuidador} peso={cuidador ? undefined : 'forte'}>
          Paciente: <Texto peso={cuidador ? undefined : 'forte'} estilo={{ textDecorationLine: 'underline' }}>{paciente}</Texto>
        </Texto>
      </Pressable>
      <Texto suave pequeno>
        {detalhe}
      </Texto>
      {etiqueta ? <Etiqueta texto={etiqueta.texto} tom={etiqueta.tom} /> : null}
    </View>
  );
}

/** Os dois cards. `contratos`: os pacientes ativos (para o canal ao vivo). */
export function PlantoesAgora({ org, contratos }: { org: string; contratos: string[] }) {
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

  const r = useMemo(() => (dados ? calcularPlantoesAgora(dados, agora) : null), [dados, agora]);
  if (indisponivel && !dados) return null;

  return (
    <>
      <Cartao titulo="De plantão agora" acao={r ? <Texto suave>{r.emAndamento.length === 1 ? '1 plantão' : `${r.emAndamento.length} plantões`}</Texto> : null} gap={0}>
        {!r ? (
          <Esqueleto linhas={3} />
        ) : r.emAndamento.length === 0 ? (
          <EstadoVazio icone="relogio" titulo="Nenhum plantão aberto agora" texto="Quando um cuidador abrir o plantão no app, ele aparece aqui." />
        ) : (
          r.emAndamento.map((p, i) => (
            <Linha
              key={p.chave}
              primeira={i === 0}
              contrato={p.contrato}
              paciente={p.paciente}
              cuidador={p.cuidador}
              detalhe={`Início previsto: ${horario(p.previsto, agora)} · Iniciado: ${horario(p.iniciado, agora)}`}
              etiqueta={p.atraso > TOLERANCIA_DO_PLANTAO_MIN ? { texto: `Iniciado com atraso de ${tempo(p.atraso)}`, tom: 'atencao' } : null}
            />
          ))
        )}
      </Cartao>
      {r && r.naoIniciados.length > 0 ? (
        <Cartao titulo="Plantões não iniciados" acao={<Texto suave>{r.naoIniciados.length === 1 ? '1 plantão' : `${r.naoIniciados.length} plantões`}</Texto>} gap={0}>
          {r.naoIniciados.map((p, i) => (
            <Linha
              key={p.chave}
              primeira={i === 0}
              contrato={p.contrato}
              paciente={p.paciente}
              cuidador={null}
              detalhe={`Início previsto: ${horario(p.previsto, agora)}${p.faltam > 1 ? ` · faltam ${p.faltam} cuidadores` : ''}`}
              etiqueta={{ texto: `Atraso de ${tempo(p.atraso)}`, tom: 'perigo' }}
            />
          ))}
        </Cartao>
      ) : null}
    </>
  );
}
