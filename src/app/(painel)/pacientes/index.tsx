/**
 * pacientes/index.tsx — pacientes da clínica (técnico e administrativo).
 * Filtros por situação do contrato, busca pelo nome, tabela e gaveta com o
 * resumo. Só o administrativo cadastra ("Novo paciente").
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { NovoPaciente } from '@/componentes/novo-paciente';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Pagina } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import type { MinhaClinica } from '@/servidor/clinica';
import {
  idade,
  listarPacientes,
  nomeDoPaciente,
  NOMES_ESTADO,
  NOMES_SITUACAO_FAMILIAR,
  TOM_DO_ESTADO,
  type Paciente,
} from '@/servidor/pacientes';
import { ComClinica } from '@/sessao/guarda';
import { esp } from '@/tema/tokens';

type Filtro = 'todos' | 'ativos' | 'aguardando' | 'aviso';

const passa = (p: Paciente, f: Filtro) =>
  f === 'todos' || (f === 'ativos' && p.estado === 'ativo') || (f === 'aviso' && p.estado === 'em_aviso') || (f === 'aguardando' && p.estado.startsWith('aguardando'));

const dataCurta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

function NomeComAvatar({ p }: { p: Paciente }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
      <Avatar nome={nomeDoPaciente(p)} chave={p.contrato} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto peso="forte" linhas={1}>
          {nomeDoPaciente(p)}
        </Texto>
        <Texto suave pequeno>
          {p.nome ? (idade(p.nascimento) ?? '—') : 'Pedido ao titular'}
        </Texto>
      </View>
    </View>
  );
}

function Resumo({ p }: { p: Paciente }) {
  return (
    <>
      <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
        <Etiqueta texto={NOMES_ESTADO[p.estado]} tom={TOM_DO_ESTADO[p.estado]} />
        {p.estado === 'ativo' ? <Etiqueta texto="Plano Clínica" tom="info" icone="predio" /> : null}
      </View>
      <View style={{ gap: esp[3] }}>
        {[
          ['Familiar indicado', p.familiar ? `${p.familiar.nome} · ${NOMES_SITUACAO_FAMILIAR[p.familiar.situacao]}` : p.estado === 'aguardando_titular' ? 'o titular, se aprovar' : '—'],
          ['Aviso prévio', `${p.avisoPrevioDias} dias`],
          ['Início', dataCurta(p.inicioEm)],
          ['Cadastrado em', dataCurta(p.criadoEm)],
        ].map(([r, v]) => (
          <View key={r}>
            <Texto suave pequeno>
              {r}
            </Texto>
            <Texto peso="medio">{v}</Texto>
          </View>
        ))}
      </View>
      {p.estado === 'aguardando_titular' ? <Faixa tom="info" texto="Esta pessoa já usava o Cuidado em Dia. O titular recebeu o pedido no app e precisa aprovar." /> : null}
      {p.familiar && (p.familiar.situacao === 'recusado' || p.familiar.situacao === 'vencido') ? (
        <Faixa tom="atencao" texto="O familiar indicado não aceitou a tempo. Na página do paciente, convide de novo ou indique outra pessoa." />
      ) : null}
    </>
  );
}

function Pacientes({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const [lista, setLista] = useState<Paciente[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busca, setBusca] = useState('');
  const [escolhido, setEscolhido] = useState<Paciente | null>(null);
  const [novo, setNovo] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setLista(await listarPacientes(clinica.id));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [clinica.id]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );

  const todos = lista ?? [];
  const termo = busca.trim().toLowerCase();
  const visiveis = todos.filter((p) => passa(p, filtro) && (!termo || nomeDoPaciente(p).toLowerCase().includes(termo)));
  const conta = (f: Filtro) => todos.filter((p) => passa(p, f)).length;
  const podeCadastrar = clinica.administrativo && clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';

  return (
    <Pagina
      titulo="Pacientes"
      subtitulo="Pessoas cuidadas com contrato com a clínica."
      acoes={podeCadastrar ? <Botao titulo="Novo paciente" icone="mais" onPress={() => setNovo(true)} /> : null}>
      {clinica.administrativo && clinica.situacao !== 'ativa' ? <Faixa tom="info" texto="O cadastro de pacientes fica liberado quando a Nexxiva ativar a clínica." /> : null}
      {clinica.cobranca === 'somente_leitura' ? <Faixa tom="perigo" texto="Acesso somente leitura por pagamento em atraso: novos pacientes estão bloqueados." /> : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Cartao semRespiro gap={0}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3], alignItems: 'center', justifyContent: 'space-between', padding: esp[4], paddingHorizontal: esp[5] }}>
          <Filtros
            opcoes={[
              { rotulo: 'Todos', valor: 'todos' as const, contagem: conta('todos') },
              { rotulo: 'Ativos', valor: 'ativos' as const, contagem: conta('ativos') },
              { rotulo: 'Aguardando', valor: 'aguardando' as const, contagem: conta('aguardando') },
              { rotulo: 'Aviso prévio', valor: 'aviso' as const, contagem: conta('aviso') },
            ]}
            valor={filtro}
            aoEscolher={setFiltro}
          />
          <View style={{ minWidth: 220, flexGrow: 1, maxWidth: 320 }}>
            <Campo icone="busca" placeholder="Buscar pelo nome" value={busca} onChangeText={setBusca} />
          </View>
        </View>
        {lista === null ? (
          <View style={{ padding: esp[5] }}>
            <Esqueleto linhas={5} />
          </View>
        ) : visiveis.length === 0 ? (
          <EstadoVazio
            icone="pessoas"
            titulo={todos.length === 0 ? 'Nenhum paciente ainda' : 'Nada encontrado'}
            texto={todos.length === 0 ? (podeCadastrar ? 'Use "Novo paciente" para cadastrar o primeiro.' : 'Os pacientes cadastrados pelo administrativo aparecem aqui.') : undefined}
            acao={todos.length === 0 && podeCadastrar ? <Botao titulo="Novo paciente" icone="mais" onPress={() => setNovo(true)} /> : undefined}
          />
        ) : (
          <Tabela
            colunas={[
              { titulo: 'Paciente', peso: 2.2, celula: (p) => <NomeComAvatar p={p} /> },
              { titulo: 'Contrato', peso: 1.4, celula: (p) => <Etiqueta texto={NOMES_ESTADO[p.estado]} tom={TOM_DO_ESTADO[p.estado]} /> },
              {
                titulo: 'Familiar indicado',
                peso: 1.6,
                prioridade: 2,
                celula: (p) => (
                  <Texto suave linhas={1}>
                    {p.familiar ? `${p.familiar.nome} · ${NOMES_SITUACAO_FAMILIAR[p.familiar.situacao].toLowerCase()}` : '—'}
                  </Texto>
                ),
              },
              { titulo: 'Início', peso: 1, prioridade: 3, celula: (p) => <Texto suave>{dataCurta(p.inicioEm)}</Texto> },
            ]}
            linhas={visiveis}
            chave={(p) => p.contrato}
            selecionada={escolhido?.contrato ?? null}
            aoEscolher={setEscolhido}
          />
        )}
      </Cartao>

      <Gaveta
        aberta={escolhido !== null}
        titulo={escolhido ? nomeDoPaciente(escolhido) : ''}
        subtitulo={escolhido?.nome ? (idade(escolhido.nascimento) ?? undefined) : undefined}
        aoFechar={() => setEscolhido(null)}
        rodape={
          escolhido ? (
            <>
              <Botao titulo="Fechar" variante="secundario" onPress={() => setEscolhido(null)} />
              <Botao
                titulo="Abrir a página do paciente"
                onPress={() => {
                  const c = escolhido.contrato;
                  setEscolhido(null);
                  router.push({ pathname: '/pacientes/[contrato]', params: { contrato: c } });
                }}
              />
            </>
          ) : null
        }>
        {escolhido ? <Resumo p={escolhido} /> : null}
      </Gaveta>

      <NovoPaciente
        clinica={clinica.id}
        aberta={novo}
        aoFechar={() => setNovo(false)}
        aoCadastrar={(r) => {
          avisar(r.tipo === 'pedido' ? 'Pedido enviado ao titular. Ele aprova no app.' : 'Paciente cadastrado. O convite foi enviado ao familiar indicado.');
          void carregar();
        }}
      />
    </Pagina>
  );
}

export default function TelaDePacientes() {
  return <ComClinica>{(clinica) => <Pacientes clinica={clinica} />}</ComClinica>;
}
