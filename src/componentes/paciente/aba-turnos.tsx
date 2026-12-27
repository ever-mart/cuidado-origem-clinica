/**
 * aba-turnos.tsx — página do paciente → Turnos (pedido do Everson em 26/12/2026:
 * separar os turnos do Plano de cuidados, numa aba logo depois dele).
 *
 * Os turnos são os horários em que o paciente tem cuidador (dias, início, duração e
 * quantos cuidadores por vez). A escala dos cuidadores é montada em cima deles, e
 * sem turno os cuidadores não abrem o plantão no app. Os dados são os mesmos do
 * plano (turno_salvo): quem muda é quem muda o plano; na gestão pela família, os
 * coordenadores de cuidados da equipe e o responsável técnico ajustam os turnos,
 * e os cuidados ficam com a família. O banco confere de novo.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { diasDoTurno, horarioDoTurno } from '@/componentes/paciente/aba-plano';
import { EditorDeTurno } from '@/componentes/paciente/editor-plano';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Icone } from '@/componentes/ui/icone';
import { DuasColunas } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { useAoVivo } from '@/servidor/ao-vivo';
import { planoDoPaciente, type PlanoCompleto, type TurnoDoPlano } from '@/servidor/paciente-clinico';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

export function AbaTurnos({ p, aoMudar }: { p: PacienteDetalhado; aoMudar: () => Promise<void> }) {
  const c = useCores();
  const [plano, setPlano] = useState<PlanoCompleto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // undefined: editor fechado; null: turno novo.
  const [editando, setEditando] = useState<TurnoDoPlano | null | undefined>(undefined);
  const emAndamento = p.estado === 'ativo' || p.estado === 'em_aviso';
  const gestaoFamilia = p.gestao === 'familia';
  const podeEditar = emAndamento && (p.meuPapel === 'responsavel' || (gestaoFamilia && p.minhaEquipe && p.meuPapel === 'cuidador'));

  const carregar = useCallback(async () => {
    try {
      setPlano(await planoDoPaciente(p.contrato));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [p.contrato]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );
  // Ao vivo: um turno salvo no app aparece aqui. Não recarrega com o editor aberto.
  useAoVivo([p.contrato], () => {
    if (editando === undefined) void carregar();
  });

  if (!plano) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={4} />}</Cartao>;

  const aoSalvar = async () => {
    setEditando(undefined);
    await Promise.all([carregar(), aoMudar()]);
  };
  const ligados = plano.turnos.filter((x) => x.ativo).length;
  const turnos = [...plano.turnos].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.horaInicio.localeCompare(b.horaInicio));

  return (
    <>
      <DuasColunas
        principal={
          <Cartao titulo="Turnos" gap={esp[3]} acao={podeEditar ? <Botao titulo="Novo turno" icone="mais" onPress={() => setEditando(null)} /> : null}>
            {emAndamento && ligados === 0 ? (
              <Faixa
                tom="atencao"
                texto={`${plano.turnos.length === 0 ? 'Nenhum turno cadastrado.' : 'Nenhum turno ligado.'} Sem turno, não dá para montar a escala, e os cuidadores não conseguem abrir o plantão nem registrar os cuidados no app.`}
              />
            ) : plano.turnos.length === 0 ? (
              <Texto suave>Nenhum turno cadastrado.</Texto>
            ) : null}
            {turnos.map((tr) => (
              <View key={tr.registroId} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
                <Icone nome="relogio" cor={tr.ativo ? c.destaque : c.textoSuave} />
                <View style={{ flex: 1, minWidth: 180 }}>
                  <Texto peso="forte">
                    {diasDoTurno(tr.diasSemana)} · {horarioDoTurno(tr)}
                  </Texto>
                  <Texto suave pequeno>
                    {tr.qtdCuidadores === 1 ? '1 cuidador por vez' : `${tr.qtdCuidadores} cuidadores por vez`} · {tr.duracaoHoras} h
                  </Texto>
                </View>
                {tr.ativo ? null : <Etiqueta texto="Desligado" tom="neutra" icone={null} />}
                {podeEditar ? <Botao titulo="Editar" variante="discreto" pequeno onPress={() => setEditando(tr)} /> : null}
              </View>
            ))}
          </Cartao>
        }
        lateral={
          <Cartao titulo="Como funciona" gap={esp[2]}>
            {[
              'O turno diz os dias, o horário e quantos cuidadores o paciente tem por vez.',
              'Depois dos turnos, o responsável técnico monta a escala (aba Escala): quem cobre cada vaga.',
              'Sem turno ligado, os cuidadores não abrem o plantão no app.',
              gestaoFamilia
                ? 'Gestão pela família: os cuidados ficam com a família; os turnos, com o responsável técnico e os coordenadores de cuidados da equipe.'
                : 'Quem muda os turnos: o responsável técnico e os coordenadores de cuidados da equipe do paciente, aqui ou no app.',
            ].map((x) => (
              <View key={x} style={{ flexDirection: 'row', gap: esp[2] }}>
                <Icone nome="ok" cor={c.sucesso} tamanho={17} />
                <Texto estilo={{ flex: 1 }}>{x}</Texto>
              </View>
            ))}
            {emAndamento && !podeEditar ? <Faixa tom="info" texto="Você vê os turnos. Quem muda é o responsável técnico ou um coordenador de cuidados da equipe." /> : null}
          </Cartao>
        }
      />
      {editando !== undefined ? <EditorDeTurno paciente={p} turno={editando} aoFechar={() => setEditando(undefined)} aoSalvar={aoSalvar} /> : null}
    </>
  );
}
