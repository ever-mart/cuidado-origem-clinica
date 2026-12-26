/**
 * contratos/index.tsx — menu Contratos (só o administrativo). Mostra primeiro os
 * contratos vigentes: número, paciente, responsável (o familiar responsável),
 * telefone do responsável e situação. "Encerrados" mostra os que acabaram.
 *
 * É aqui que entra paciente novo: "Novo contrato" cadastra o paciente, o
 * familiar responsável e os outros familiares (com as contas e a senha inicial)
 * e o aviso prévio, de uma vez.
 */
import { useBuscaPorCpf } from '@/componentes/busca-por-cpf';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { NovoContrato } from '@/componentes/contratos/novo-contrato';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Pagina } from '@/componentes/ui/pagina';
import { Tabela } from '@/componentes/ui/tabela';
import { LinkTelefone } from '@/componentes/ui/telefone';
import { Texto } from '@/componentes/ui/texto';
import { useContratosAoVivo } from '@/servidor/ao-vivo';
import type { MinhaClinica } from '@/servidor/clinica';
import {
  listarContratos,
  numeroDoContrato,
  pacienteDoContrato,
  situacaoDoContrato,
  tomDoContrato,
  type ContratoNaLista,
} from '@/servidor/contratos';
import { NOMES_SITUACAO_FAMILIAR } from '@/servidor/pacientes';
import { ComClinica } from '@/sessao/guarda';
import { esp } from '@/tema/tokens';

type Filtro = 'vigentes' | 'encerrados';

function Responsavel({ c }: { c: ContratoNaLista }) {
  if (!c.responsavel) {
    return (
      <Texto suave linhas={1}>
        {c.estado === 'aguardando_titular' ? 'o titular, se aprovar' : '—'}
      </Texto>
    );
  }
  return (
    <View style={{ minWidth: 0 }}>
      <Texto linhas={1}>{c.responsavel.nome}</Texto>
      {c.responsavel.situacao !== 'aceito' ? (
        <Texto suave pequeno>
          {NOMES_SITUACAO_FAMILIAR[c.responsavel.situacao]}
        </Texto>
      ) : null}
    </View>
  );
}

function TelefoneDoResponsavel({ c }: { c: ContratoNaLista }) {
  if (c.responsavel?.telefone) return <LinkTelefone telefone={c.responsavel.telefone} />;
  return (
    <Texto suave pequeno>
      {c.responsavel && c.responsavel.situacao !== 'aceito' ? 'aparece depois do aceite' : '—'}
    </Texto>
  );
}

function Contratos({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const [filtro, setFiltro] = useState<Filtro>('vigentes');
  const [lista, setLista] = useState<ContratoNaLista[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [novo, setNovo] = useState(false);
  const peloCpf = useBuscaPorCpf(clinica.id, busca, true);
  // O assistente de passo a passo abre o "Novo contrato" direto (?novo=1, 26/12/2026).
  const { novo: abrirNovo } = useLocalSearchParams<{ novo?: string }>();
  const pedidoDoAssistente = abrirNovo === '1' && clinica.administrativo && clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';

  const carregar = useCallback(async () => {
    try {
      setLista(await listarContratos(clinica.id, filtro === 'encerrados'));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [clinica.id, filtro]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );
  // O familiar aceitou ou recusou o convite no app: atualiza sozinho.
  useContratosAoVivo(() => void carregar());

  if (!clinica.administrativo) {
    return (
      <Pagina titulo="Contratos">
        <Cartao>
          <EstadoVazio icone="arquivo" titulo="Só o responsável administrativo vê os contratos" />
        </Cartao>
      </Pagina>
    );
  }

  const podeCriar = clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';
  const termo = busca.trim().toLowerCase().replace(/^n[ºo°]?\s*/, '');
  const todos = lista ?? [];
  const visiveis = todos.filter(
    (c) =>
      !termo ||
      (peloCpf.ehCpf
        ? !!peloCpf.achados?.contratos.includes(c.contrato)
        : pacienteDoContrato(c).toLowerCase().includes(termo) ||
      (c.responsavel?.nome ?? '').toLowerCase().includes(termo) ||
          String(c.numero) === termo.replace(/^0+/, ''))
  );

  return (
    <Pagina
      titulo="Contratos"
      subtitulo="Contratos da clínica com as famílias. Paciente novo entra por aqui."
      acoes={podeCriar ? <Botao titulo="Novo contrato" icone="mais" onPress={() => setNovo(true)} /> : null}>
      {clinica.situacao !== 'ativa' ? <Faixa tom="info" texto="Os contratos ficam liberados quando a Nexxiva ativar a clínica." /> : null}
      {clinica.cobranca === 'somente_leitura' ? <Faixa tom="perigo" texto="Acesso somente leitura por pagamento em atraso: novos contratos estão bloqueados." /> : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Cartao semRespiro gap={0}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[3], alignItems: 'center', justifyContent: 'space-between', padding: esp[4], paddingHorizontal: esp[5] }}>
          <Filtros
            opcoes={[
              { rotulo: 'Vigentes', valor: 'vigentes' as const },
              { rotulo: 'Encerrados', valor: 'encerrados' as const },
            ]}
            valor={filtro}
            aoEscolher={(f) => {
              setLista(null);
              setFiltro(f);
            }}
          />
          <View style={{ minWidth: 220, flexGrow: 1, maxWidth: 320 }}>
            <Campo
              icone="busca"
              placeholder="Buscar por nome, CPF ou número"
              value={busca}
              onChangeText={setBusca}
              ajuda={peloCpf.carregando ? 'Buscando o CPF...' : peloCpf.ehCpf ? (peloCpf.aviso ?? undefined) : undefined}
            />
          </View>
        </View>
        {lista === null ? (
          <View style={{ padding: esp[5] }}>
            <Esqueleto linhas={5} />
          </View>
        ) : visiveis.length === 0 ? (
          <EstadoVazio
            icone="arquivo"
            titulo={todos.length > 0 ? 'Nada encontrado' : filtro === 'vigentes' ? 'Nenhum contrato vigente' : 'Nenhum contrato encerrado'}
            texto={todos.length === 0 && filtro === 'vigentes' && podeCriar ? 'Use "Novo contrato" para cadastrar o primeiro paciente.' : undefined}
            acao={todos.length === 0 && filtro === 'vigentes' && podeCriar ? <Botao titulo="Novo contrato" icone="mais" onPress={() => setNovo(true)} /> : undefined}
          />
        ) : (
          <Tabela
            colunas={[
              { titulo: 'Nº', peso: 0.7, celula: (c) => <Texto peso="forte">{numeroDoContrato(c.numero)}</Texto> },
              {
                titulo: 'Paciente',
                peso: 1.8,
                celula: (c) => (
                  <Texto peso="medio" linhas={1}>
                    {pacienteDoContrato(c)}
                  </Texto>
                ),
              },
              { titulo: 'Responsável', peso: 1.6, prioridade: 2, celula: (c) => <Responsavel c={c} /> },
              { titulo: 'Telefone do responsável', peso: 1.4, prioridade: 3, celula: (c) => <TelefoneDoResponsavel c={c} /> },
              { titulo: 'Status', peso: 1.2, celula: (c) => <Etiqueta texto={situacaoDoContrato(c)} tom={tomDoContrato(c)} /> },
            ]}
            linhas={visiveis}
            chave={(c) => c.contrato}
            aoEscolher={(c) => router.push({ pathname: '/contratos/[contrato]', params: { contrato: c.contrato } })}
          />
        )}
      </Cartao>

      <NovoContrato
        clinica={clinica.id}
        nomeDaClinica={clinica.nome}
        aberta={novo || pedidoDoAssistente}
        aoFechar={() => {
          setNovo(false);
          if (pedidoDoAssistente) router.setParams({ novo: undefined });
        }}
        aoCriar={(r) => {
          avisar(r.tipo === 'pedido' ? 'Pedido enviado ao titular. Ele aprova no app.' : r.emails.every((e) => e === 'enviado') ? 'Contrato criado e convites enviados por e-mail.' : 'Contrato criado, mas nem todos os e-mails saíram.');
          if (filtro === 'vigentes') void carregar();
        }}
      />
    </Pagina>
  );
}

export default function TelaDeContratos() {
  return <ComClinica>{(clinica) => <Contratos clinica={clinica} />}</ComClinica>;
}
