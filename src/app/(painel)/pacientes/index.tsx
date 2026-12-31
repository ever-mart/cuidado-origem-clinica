/**
 * pacientes/index.tsx — pacientes da clínica (técnico e administrativo).
 * Filtros por situação do contrato (inclusive os convites não aceitos), letras
 * (A a Z), busca por nome ou CPF e tabela em ordem alfabética, de 10 em 10: o
 * banco filtra e manda só a página (28/12/2026, para a tela abrir mais rápido).
 * Tocar num paciente abre a página dele. Paciente novo
 * entra só pelo menu Contratos ("Novo contrato", do administrativo). O filtro pode vir no endereço
 * (/pacientes?filtro=ativos, usado pelos cartões do Início).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { useListaPorPagina } from '@/componentes/lista-por-pagina';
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
import { LetrasDaLista, Paginacao } from '@/componentes/ui/paginacao';
import { Tabela } from '@/componentes/ui/tabela';
import { Texto } from '@/componentes/ui/texto';
import type { MinhaClinica } from '@/servidor/clinica';
import { estoqueBaixoDeVarios } from '@/servidor/estoque-paciente';
import {
  encerradoPorRescisao,
  idade,
  nomeDoPaciente,
  NOMES_SITUACAO_FAMILIAR,
  paginaDePacientes,
  pedidoRecusado,
  rotuloDoEstado,
  tomDoEstado,
  type FiltroDePacientes,
  type Paciente,
} from '@/servidor/pacientes';
import { POR_PAGINA } from '@/servidor/paginas';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp, fonte } from '@/tema/tokens';

// "Todos" não inclui os encerrados pela rescisão (ficam no filtro próprio, só leitura). Quem separa é o banco.
const FILTROS: { rotulo: string; valor: FiltroDePacientes }[] = [
  { rotulo: 'Todos', valor: 'todos' },
  { rotulo: 'Ativos', valor: 'ativos' },
  { rotulo: 'Aguardando', valor: 'aguardando' },
  { rotulo: 'Não aceitos', valor: 'nao_aceitos' },
  { rotulo: 'Aviso prévio', valor: 'aviso' },
  { rotulo: 'Encerrados', valor: 'encerrados' },
];
const NOME_DO_ITEM: [string, string] = ['paciente', 'pacientes'];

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
  const c = useCores();
  const pedido = useLocalSearchParams<{ filtro?: string }>().filtro;
  const lista = useListaPorPagina(clinica.id, FILTROS.find((f) => f.valor === pedido)?.valor ?? 'todos', paginaDePacientes);
  const { dados, peloCpf } = lista;

  // Estoque de medicamentos no mínimo, só dos pacientes da página (de quem vê os registros).
  const [abaixo, setAbaixo] = useState<Record<string, number>>({});
  const pacientes = dados?.pacientes;
  useEffect(() => {
    if (!pacientes) return;
    let vivo = true;
    const contratos = pacientes.filter((p) => p.vejoRegistros && (p.estado === 'ativo' || p.estado === 'em_aviso')).map((p) => p.contrato);
    void estoqueBaixoDeVarios(contratos, (c, n) => vivo && setAbaixo((a) => (a[c] === n ? a : { ...a, [c]: n })));
    return () => {
      vivo = false;
    };
  }, [pacientes]);

  const linhas = lista.semPedido ? [] : (dados?.pacientes ?? []);
  const nenhumNaClinica = !!dados && dados.contagem.todos + dados.contagem.encerrados === 0;

  return (
    <Pagina
      titulo="Pacientes"
      subtitulo="Pessoas cuidadas com contrato com a clínica e os convites ainda não aceitos."
      acoes={clinica.administrativo ? <Botao titulo="Ver os contratos" icone="arquivo" variante="secundario" onPress={() => router.push('/contratos')} /> : null}>
      {lista.erro ? <Faixa tom="perigo" texto={lista.erro} /> : null}
      <Cartao semRespiro gap={0}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3], alignItems: 'center', justifyContent: 'space-between', padding: esp[4], paddingHorizontal: esp[5] }}>
          <Filtros
            opcoes={FILTROS.map((f) => ({ ...f, contagem: dados?.contagem[f.valor] }))}
            valor={lista.filtro}
            aoEscolher={lista.escolherFiltro}
          />
          <View style={{ minWidth: 220, flexGrow: 1, maxWidth: 320 }}>
            <Campo icone="busca" placeholder="Buscar por nome ou CPF" value={lista.busca} onChangeText={lista.mudarBusca} ajuda={peloCpf.carregando ? 'Buscando o CPF...' : (peloCpf.aviso ?? undefined)} />
          </View>
        </View>
        <View style={{ paddingBottom: esp[3], borderBottomWidth: 1, borderBottomColor: c.borda }}>
          <LetrasDaLista contagem={dados?.letras ?? {}} valor={lista.letra} nomeDoItem={NOME_DO_ITEM} aoEscolher={lista.escolherLetra} />
        </View>
        {!dados ? (
          <View style={{ padding: esp[5] }}>
            <Esqueleto linhas={5} />
          </View>
        ) : linhas.length === 0 ? (
          <EstadoVazio
            icone="pessoas"
            titulo={nenhumNaClinica ? 'Nenhum paciente ainda' : 'Nada encontrado'}
            texto={
              nenhumNaClinica
                ? clinica.administrativo
                  ? 'Paciente novo entra por um contrato: use "Novo contrato" no menu Contratos.'
                  : 'Os pacientes entram pelos contratos do administrativo e aparecem aqui.'
                : undefined
            }
            acao={nenhumNaClinica && clinica.administrativo ? <Botao titulo="Ir para Contratos" icone="arquivo" onPress={() => router.push('/contratos')} /> : undefined}
          />
        ) : (
          <View style={{ opacity: lista.buscando ? 0.6 : 1 }}>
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
              linhas={linhas}
              chave={(p) => p.contrato}
              aoEscolher={(p) => router.push({ pathname: '/pacientes/[contrato]', params: { contrato: p.contrato } })}
            />
            <Paginacao total={dados.total} pagina={dados.pagina} porPagina={POR_PAGINA} aoIr={lista.irPara} nomeDoItem={NOME_DO_ITEM} />
          </View>
        )}
      </Cartao>

    </Pagina>
  );
}

export default function TelaDePacientes() {
  return <ComClinica>{(clinica) => <Pacientes clinica={clinica} />}</ComClinica>;
}
