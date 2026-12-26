/**
 * pacientes/index.tsx — pacientes da clínica (técnico e administrativo).
 * Filtros por situação do contrato (inclusive os convites não aceitos), busca
 * pelo nome e tabela; tocar num paciente abre a página dele. Paciente novo
 * entra só pelo menu Contratos ("Novo contrato", do administrativo). O filtro pode vir no endereço
 * (/pacientes?filtro=ativos, usado pelos cartões do Início).
 */
import { useBuscaPorCpf } from '@/componentes/busca-por-cpf';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Faixa } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import { useContratosAoVivo } from '@/servidor/ao-vivo';
import type { MinhaClinica } from '@/servidor/clinica';
import { estoqueBaixoDeVarios } from '@/servidor/estoque-paciente';
import {
  conviteNaoAceito,
  encerradoPorRescisao,
  idade,
  listarPacientes,
  nomeDoPaciente,
  NOMES_SITUACAO_FAMILIAR,
  pedidoRecusado,
  rotuloDoEstado,
  tomDoEstado,
  type Paciente,
} from '@/servidor/pacientes';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp, fonte } from '@/tema/tokens';

type Filtro = 'todos' | 'ativos' | 'aguardando' | 'nao_aceitos' | 'aviso' | 'encerrados';
const FILTROS: Filtro[] = ['todos', 'ativos', 'aguardando', 'nao_aceitos', 'aviso', 'encerrados'];

// "Todos" não inclui os encerrados pela rescisão (ficam no filtro próprio, só leitura).
const passa = (p: Paciente, f: Filtro) =>
  (f === 'todos' && !encerradoPorRescisao(p)) ||
  (f === 'encerrados' && encerradoPorRescisao(p)) ||
  (f === 'ativos' && p.estado === 'ativo') ||
  (f === 'aviso' && p.estado === 'em_aviso') ||
  (f === 'aguardando' && p.estado.startsWith('aguardando') && !conviteNaoAceito(p)) ||
  (f === 'nao_aceitos' && conviteNaoAceito(p));

const dataCurta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

/** Bolinha vermelha ao lado do nome: algum medicamento no estoque mínimo ou abaixo. */
function AlertaDoEstoque({ n }: { n: number }) {
  const c = useCores();
  const texto = n === 1 ? '1 medicamento no estoque mínimo' : `${n} medicamentos no estoque mínimo`;
  return (
    <View
      accessibilityLabel={texto}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: c.perigo }}>
      <Icone nome="remedio" cor="#FFFFFF" tamanho={12} />
      <Text style={{ color: '#FFFFFF', fontFamily: fonte.textoForte, fontSize: 11 }}>{n}</Text>
    </View>
  );
}

function NomeComAvatar({ p, abaixo }: { p: Paciente; abaixo: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
      <Avatar nome={nomeDoPaciente(p)} chave={p.contrato} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
          <Texto peso="forte" linhas={1} estilo={{ flexShrink: 1 }}>
            {nomeDoPaciente(p)}
          </Texto>
          {abaixo > 0 ? <AlertaDoEstoque n={abaixo} /> : null}
        </View>
        <Texto suave pequeno>
          {encerradoPorRescisao(p)
            ? `Contrato encerrado em ${dataCurta(p.fimEm)}`
            : p.nome
              ? (idade(p.nascimento) ?? '—')
              : pedidoRecusado(p)
                ? 'Pedido recusado pelo titular'
                : 'Pedido ao titular'}
        </Texto>
      </View>
    </View>
  );
}

function Pacientes({ clinica }: { clinica: MinhaClinica }) {
  const [lista, setLista] = useState<Paciente[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const pedido = useLocalSearchParams<{ filtro?: string }>().filtro;
  const [filtro, setFiltro] = useState<Filtro>(FILTROS.includes(pedido as Filtro) ? (pedido as Filtro) : 'todos');
  const [busca, setBusca] = useState('');
  // Estoque de medicamentos no mínimo, por paciente (só de quem vê os registros; calculado aos poucos).
  const [abaixo, setAbaixo] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!lista) return;
    let vivo = true;
    const contratos = lista.filter((p) => p.vejoRegistros && (p.estado === 'ativo' || p.estado === 'em_aviso')).map((p) => p.contrato);
    void estoqueBaixoDeVarios(contratos, (c, n) => vivo && setAbaixo((a) => (a[c] === n ? a : { ...a, [c]: n })));
    return () => {
      vivo = false;
    };
  }, [lista]);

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
  // O familiar aceitou ou recusou o convite no app: atualiza sozinho.
  useContratosAoVivo(() => void carregar());

  const todos = lista ?? [];
  const termo = busca.trim().toLowerCase();
  const peloCpf = useBuscaPorCpf(clinica.id, busca);
  const visiveis = todos.filter(
    (p) =>
      passa(p, filtro) &&
      (!termo || (peloCpf.ehCpf ? !!peloCpf.achados?.contratos.includes(p.contrato) : nomeDoPaciente(p).toLowerCase().includes(termo)))
  );
  const conta = (f: Filtro) => todos.filter((p) => passa(p, f)).length;

  return (
    <Pagina
      titulo="Pacientes"
      subtitulo="Pessoas cuidadas com contrato com a clínica e os convites ainda não aceitos."
      acoes={clinica.administrativo ? <Botao titulo="Ver os contratos" icone="arquivo" variante="secundario" onPress={() => router.push('/contratos')} /> : null}>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Cartao semRespiro gap={0}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3], alignItems: 'center', justifyContent: 'space-between', padding: esp[4], paddingHorizontal: esp[5] }}>
          <Filtros
            opcoes={[
              { rotulo: 'Todos', valor: 'todos' as const, contagem: conta('todos') },
              { rotulo: 'Ativos', valor: 'ativos' as const, contagem: conta('ativos') },
              { rotulo: 'Aguardando', valor: 'aguardando' as const, contagem: conta('aguardando') },
              { rotulo: 'Não aceitos', valor: 'nao_aceitos' as const, contagem: conta('nao_aceitos') },
              { rotulo: 'Aviso prévio', valor: 'aviso' as const, contagem: conta('aviso') },
              { rotulo: 'Encerrados', valor: 'encerrados' as const, contagem: conta('encerrados') },
            ]}
            valor={filtro}
            aoEscolher={setFiltro}
          />
          <View style={{ minWidth: 220, flexGrow: 1, maxWidth: 320 }}>
            <Campo icone="busca" placeholder="Buscar por nome ou CPF" value={busca} onChangeText={setBusca} ajuda={peloCpf.carregando ? 'Buscando o CPF...' : (peloCpf.aviso ?? undefined)} />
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
            texto={
              todos.length === 0
                ? clinica.administrativo
                  ? 'Paciente novo entra por um contrato: use "Novo contrato" no menu Contratos.'
                  : 'Os pacientes entram pelos contratos do administrativo e aparecem aqui.'
                : undefined
            }
            acao={todos.length === 0 && clinica.administrativo ? <Botao titulo="Ir para Contratos" icone="arquivo" onPress={() => router.push('/contratos')} /> : undefined}
          />
        ) : (
          <Tabela
            colunas={[
              { titulo: 'Paciente', peso: 2.2, celula: (p) => <NomeComAvatar p={p} abaixo={abaixo[p.contrato] ?? 0} /> },
              {
                titulo: 'Contrato',
                peso: 1.4,
                celula: (p) => (
                  <View style={{ gap: esp[1], alignItems: 'flex-start' }}>
                    <Etiqueta texto={rotuloDoEstado(p)} tom={tomDoEstado(p)} />
                    {p.gestao === 'familia' ? <Etiqueta texto="Gestão pela família" tom="neutra" icone="pessoas" /> : null}
                  </View>
                ),
              },
              {
                titulo: 'Familiar responsável',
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
            aoEscolher={(p) => router.push({ pathname: '/pacientes/[contrato]', params: { contrato: p.contrato } })}
          />
        )}
      </Cartao>

    </Pagina>
  );
}

export default function TelaDePacientes() {
  return <ComClinica>{(clinica) => <Pacientes clinica={clinica} />}</ComClinica>;
}
