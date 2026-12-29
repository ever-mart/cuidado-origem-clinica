/**
 * visita-do-paciente.tsx — Plano de cuidados do paciente › Visita de
 * supervisão (protótipo aprovado em 29/12/2026, tela "PlanoB").
 *
 * - Frequência (semanal, quinzenal, mensal ou a cada N dias), quem visita (RT
 *   ou coordenador de cuidados) e a data da próxima visita. O painel agenda as
 *   visitas e avisa quando uma atrasa (menu Visitas de supervisão).
 * - Roteiro deste paciente: o roteiro da clínica + os itens só dele. "Sugerir
 *   roteiro" propõe itens tirados do plano de cuidados dele que o roteiro da
 *   clínica ainda não tem, sempre com o motivo; nada entra sem um clique.
 * Quem muda: o responsável técnico e os coordenadores de cuidados da equipe do
 * paciente (o banco confere). Os outros veem.
 */
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { SelecaoDigitavel } from '@/componentes/ui/selecao-digitavel';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { Marcar } from '@/componentes/visitas/roteiro-da-clinica';
import { dataHora } from '@/regras/chat/pdf';
import { sugerirRoteiro, type CuidadoParaSugerir, type Sugestao } from '@/servidor/sugerir-roteiro';
import {
  dataBr,
  isoDeDataBr,
  NOMES_DOS_TIPOS,
  nomeDaFrequencia,
  salvarFrequenciaDaVisita,
  salvarItensDoPaciente,
  SECOES,
  somarDias,
  visitaDoPaciente,
  type ItemDoRoteiro,
  type VisitaDoPaciente,
} from '@/servidor/visitas';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';

type Escolha = '7' | '14' | '30' | 'outra';
const FREQUENCIAS: { rotulo: string; valor: Escolha }[] = [
  { rotulo: 'Semanal', valor: '7' },
  { rotulo: 'Quinzenal', valor: '14' },
  { rotulo: 'Mensal', valor: '30' },
  { rotulo: 'A cada N dias', valor: 'outra' },
];

const hojeEmBrasilia = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

function escolhaDe(dias: number | null): Escolha {
  return dias === 7 || dias === 14 || dias === 30 ? (String(dias) as Escolha) : dias ? 'outra' : '14';
}

/** Frequência, quem visita e a próxima visita. */
function Frequencia({ contrato, v, aoSalvar }: { contrato: string; v: VisitaDoPaciente; aoSalvar: (n: VisitaDoPaciente) => void }) {
  const avisar = useAvisos();
  const [escolha, setEscolha] = useState<Escolha>(escolhaDe(v.frequenciaDias));
  const [dias, setDias] = useState(v.frequenciaDias && escolhaDe(v.frequenciaDias) === 'outra' ? String(v.frequenciaDias) : '10');
  const [quem, setQuem] = useState<string>(v.visitanteId ?? v.visitantes[0]?.id ?? '');
  const [proxima, setProxima] = useState(dataBr(v.proxima?.data ?? hojeEmBrasilia()));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const frequencia = escolha === 'outra' ? Number(dias) : Number(escolha);
  const iso = isoDeDataBr(proxima);
  const seguintes = iso && frequencia > 0 ? [1, 2, 3].map((k) => dataBr(somarDias(iso, k * frequencia)).slice(0, 5)).join(', ') : '';

  async function salvar(parar: boolean) {
    setErro(null);
    if (!parar) {
      if (!Number.isInteger(frequencia) || frequencia < 1 || frequencia > 180) return setErro('A frequência vai de 1 a 180 dias.');
      if (!quem) return setErro('Escolha quem visita.');
      if (!iso) return setErro('Data da próxima visita inválida (DD/MM/AAAA).');
    }
    setSalvando(true);
    try {
      aoSalvar(await salvarFrequenciaDaVisita(contrato, parar ? null : frequencia, parar ? null : quem, parar ? null : iso));
      avisar(parar ? 'Visitas periódicas paradas.' : 'Visita de supervisão salva.');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={{ gap: esp[3] }}>
      <View style={{ gap: esp[2] }}>
        <Texto peso="forte">Frequência</Texto>
        <Filtros opcoes={FREQUENCIAS} valor={escolha} aoEscolher={setEscolha} />
        {escolha === 'outra' ? (
          <View style={{ width: 160 }}>
            <Campo rotulo="Número de dias" mascara="numero" value={dias} onChangeText={setDias} maxLength={3} />
          </View>
        ) : null}
        <Texto suave pequeno>
          {frequencia > 0 ? `Uma visita a cada ${frequencia} ${frequencia === 1 ? 'dia' : 'dias'}.` : 'Escolha o número de dias.'}
        </Texto>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3], alignItems: 'flex-start', zIndex: 5 }}>
        <View style={{ gap: esp[1] + 2 }}>
          <Texto peso="forte" pequeno>
            Quem visita
          </Texto>
          <SelecaoDigitavel
            rotulo="Quem visita"
            opcoes={v.visitantes.map((p) => ({ rotulo: `${p.nome} · ${p.funcao}`, valor: p.id }))}
            valor={quem}
            aoEscolher={setQuem}
            largura={320}
          />
        </View>
        <View style={{ width: 170 }}>
          <Campo rotulo="Próxima visita" mascara="data" placeholder="DD/MM/AAAA" value={proxima} onChangeText={setProxima} />
        </View>
      </View>
      {seguintes ? (
        <Texto suave pequeno>
          Depois desta: {seguintes}… (contando da data de cada visita feita).
        </Texto>
      ) : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
        <Botao titulo={v.frequenciaDias ? 'Salvar mudanças' : 'Começar as visitas'} pequeno ocupado={salvando} onPress={() => void salvar(false)} />
        {v.frequenciaDias ? <Botao titulo="Parar as visitas" variante="discreto" pequeno desabilitado={salvando} onPress={() => void salvar(true)} /> : null}
      </View>
    </View>
  );
}

/** Uma linha de item (do paciente ou sugerido). */
function LinhaDeItem({ item, acao, extra }: { item: ItemDoRoteiro; acao?: ReactNode; extra?: ReactNode }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[3], paddingVertical: esp[2], borderTopWidth: 1, borderTopColor: c.borda }}>
      <View style={{ flexGrow: 1, flexBasis: 260, gap: 2 }}>
        <Texto peso="medio">{item.texto}</Texto>
        <Texto suave pequeno>
          {SECOES[item.secao]} · {NOMES_DOS_TIPOS[item.tipo]}
          {item.unidade ? ` (${item.unidade})` : ''}
          {item.motivo ? ` · ${item.motivo}` : ''}
        </Texto>
      </View>
      {extra}
      {acao}
    </View>
  );
}

export function VisitaDoPacienteCartao({ contrato, nome, cuidados, emAndamento }: { contrato: string; nome: string; cuidados: CuidadoParaSugerir[]; emAndamento: boolean }) {
  const c = useCores();
  const avisar = useAvisos();
  const [v, setV] = useState<VisitaDoPaciente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sugestaoAberta, setSugestaoAberta] = useState(false);
  const [gravando, setGravando] = useState(false);

  useEffect(() => {
    let vivo = true;
    visitaDoPaciente(contrato).then(
      (x) => {
        if (!vivo) return;
        setV(x);
        setErro(null);
      },
      (e: unknown) => vivo && setErro(e instanceof Error ? e.message : String(e))
    );
    return () => {
      vivo = false;
    };
  }, [contrato]);

  const sugestoes: Sugestao[] = useMemo(
    () => (v ? sugerirRoteiro(cuidados, [...v.roteiroClinica.itens.map((x) => x.texto), ...v.itensPaciente.map((x) => x.texto)]).filter((s) => !v.itensPaciente.some((x) => x.id === s.id)) : []),
    [v, cuidados]
  );

  if (!v) return <Cartao titulo="Visita de supervisão">{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={4} />}</Cartao>;

  const pode = v.podeMudar && emAndamento;
  const primeiroNome = nome.split(' ')[0] || 'paciente';

  async function gravarItens(novos: ItemDoRoteiro[], aviso: string) {
    setGravando(true);
    setErro(null);
    try {
      setV(await salvarItensDoPaciente(contrato, novos));
      avisar(aviso);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setGravando(false);
    }
  }
  const mudarItem = (id: string, m: Partial<ItemDoRoteiro>) => void gravarItens(v.itensPaciente.map((x) => (x.id === id ? { ...x, ...m } : x)), 'Item atualizado.');

  return (
    <Cartao titulo="Visita de supervisão">
      <Texto suave>
        A clínica define de quanto em quanto tempo alguém da equipe técnica visita a casa. Quem visita registra pelo Cuidado em Dia; o painel agenda as visitas e avisa
        quando uma atrasa.
      </Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
        <Etiqueta texto={nomeDaFrequencia(v.frequenciaDias)} tom={v.frequenciaDias ? 'info' : 'neutra'} icone={null} />
        {v.proxima ? (
          <Etiqueta texto={`Próxima: ${dataBr(v.proxima.data)}${v.proxima.visitante ? ` · ${v.proxima.visitante}` : ''}`} tom="neutra" icone="calendario" />
        ) : null}
        {v.ultima ? <Etiqueta texto={`Última: ${dataHora(v.ultima.feitaEm)}${v.ultima.por ? ` · ${v.ultima.por}` : ''}`} tom="sucesso" icone="ok" /> : null}
      </View>
      {pode ? (
        <Frequencia key={`${v.frequenciaDias}-${v.proxima?.id ?? ''}`} contrato={contrato} v={v} aoSalvar={setV} />
      ) : !emAndamento ? (
        <Faixa tom="info" texto="O contrato não está em andamento: as visitas não são agendadas." />
      ) : (
        <Faixa tom="info" texto="Quem define a visita é o responsável técnico ou um coordenador de cuidados da equipe deste paciente." />
      )}

      <View style={{ gap: esp[2], borderTopWidth: 1, borderTopColor: c.borda, paddingTop: esp[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 240, gap: 2 }}>
            <Titulo nivel={3}>Roteiro da visita de {primeiroNome}</Titulo>
            <Texto suave pequeno>
              Segue o roteiro da clínica ({v.roteiroClinica.versao === 0 ? 'modelo Nexxiva' : `versão ${v.roteiroClinica.versao}`}, {v.roteiroClinica.itens.length} itens).
              Aqui entram itens só para {primeiroNome}, a partir do plano de cuidados.
            </Texto>
          </View>
          {pode ? <Botao titulo="Sugerir roteiro" icone="assistente" variante="secundario" pequeno onPress={() => setSugestaoAberta(true)} /> : null}
        </View>

        <Texto peso="forte" pequeno>
          Itens só de {primeiroNome}
        </Texto>
        {v.itensPaciente.length === 0 ? (
          <Texto suave pequeno>
            Nenhum item extra ainda.
          </Texto>
        ) : (
          v.itensPaciente.map((x) => (
            <LinhaDeItem
              key={x.id}
              item={x}
              extra={
                pode ? (
                  <View style={{ flexDirection: 'row', gap: esp[3] }}>
                    <Marcar rotulo="Obrigatório" marcado={x.obrigatorio} desabilitado={gravando} aoMudar={() => mudarItem(x.id, { obrigatorio: !x.obrigatorio })} />
                    <Marcar
                      rotulo="Vai para a família"
                      marcado={x.tipo !== 'foto' && x.familia}
                      desabilitado={gravando || x.tipo === 'foto'}
                      aoMudar={() => mudarItem(x.id, { familia: !x.familia })}
                    />
                  </View>
                ) : undefined
              }
              acao={
                pode ? (
                  <Botao
                    titulo="Tirar"
                    variante="discreto"
                    pequeno
                    desabilitado={gravando}
                    onPress={() => void gravarItens(v.itensPaciente.filter((y) => y.id !== x.id), 'Item tirado do roteiro.')}
                  />
                ) : undefined
              }
            />
          ))
        )}

        {sugestaoAberta && pode ? (
          <View style={{ gap: esp[2], borderWidth: 1, borderColor: c.destaque, backgroundColor: c.destaqueSuave, borderRadius: raio.m, padding: esp[4] }}>
            <Texto peso="forte">Sugestão a partir do plano de cuidados de {primeiroNome}</Texto>
            <Texto suave pequeno>
              Nada muda até você adicionar. Os itens que já estão no roteiro da clínica não aparecem aqui.
            </Texto>
            {sugestoes.length === 0 ? (
              <Texto suave>Nada a sugerir: o plano de cuidados não tem itens que o roteiro ainda não cobre.</Texto>
            ) : (
              sugestoes.map((s) => (
                <LinhaDeItem
                  key={s.id}
                  item={s}
                  acao={<Botao titulo="Adicionar" icone="mais" variante="secundario" pequeno desabilitado={gravando} onPress={() => void gravarItens([...v.itensPaciente, s], 'Item adicionado ao roteiro.')} />}
                />
              ))
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
              {sugestoes.length > 1 ? (
                <Botao titulo={`Adicionar todos (${sugestoes.length})`} pequeno ocupado={gravando} onPress={() => void gravarItens([...v.itensPaciente, ...sugestoes], 'Itens adicionados ao roteiro.')} />
              ) : null}
              <Botao titulo="Fechar sugestão" variante="discreto" pequeno onPress={() => setSugestaoAberta(false)} />
            </View>
          </View>
        ) : null}
        {erro ? <Faixa tom="perigo" texto={erro} /> : null}
        <View style={{ alignItems: 'flex-start' }}>
          <Botao titulo="Ver a agenda de visitas" variante="discreto" pequeno icone="calendario" onPress={() => router.push('/visitas' as Href)} />
        </View>
      </View>
    </Cartao>
  );
}
