/**
 * index.tsx — início do painel.
 *
 * - Ainda sem clínica: mostra os convites recebidos (aceitar ou recusar).
 * - Mais de uma clínica: escolher qual usar.
 * - Clínica escolhida: situação da validação, o que falta e os atalhos que
 *   cada função pode usar.
 */
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Aviso, Cartao, Etiqueta, Tela, Texto, Titulo } from '@/componentes/basicos';
import { useCores, type Cores } from '@/componentes/tema';
import {
  dadosDaClinica,
  NOMES_FUNCAO,
  NOMES_PENDENCIA,
  NOMES_SITUACAO,
  type DadosDaClinica,
  type MinhaClinica,
  type Situacao,
} from '@/servidor/clinica';
import { ConvitesRecebidos } from '@/componentes/convites-recebidos';
import { ComLogin } from '@/sessao/guarda';
import { useSessao } from '@/sessao/sessao';

function corDaSituacao(c: Cores, s: Situacao): string {
  if (s === 'ativa') return c.sucesso;
  if (s === 'suspensa') return c.erro;
  return c.pendente;
}

function funcoesDe(m: MinhaClinica): string {
  return (['tecnico', 'administrativo', 'profissional', 'cuidador'] as const)
    .filter((f) => m[f])
    .map((f) => NOMES_FUNCAO[f])
    .join(', ');
}

function SemClinica() {
  const { recarregarClinicas } = useSessao();
  return (
    <>
      <Titulo>Bem-vindo</Titulo>
      <Texto suave>
        Sua conta ainda não faz parte de nenhuma clínica. Quando a clínica (ou a Nexxiva, no caso dos responsáveis) convidar o seu CPF, o convite aparece aqui.
      </Texto>
      <ConvitesRecebidos aoResponder={recarregarClinicas} />
    </>
  );
}

function EscolherClinica({ clinicas }: { clinicas: MinhaClinica[] }) {
  const c = useCores();
  const { escolherClinica } = useSessao();
  return (
    <>
      <Titulo>Escolha a clínica</Titulo>
      <Texto suave>Sua conta faz parte de mais de uma clínica.</Texto>
      {clinicas.map((x) => (
        <Cartao key={x.id} onPress={() => escolherClinica(x.id)}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: c.texto }}>{x.nome}</Text>
            <Etiqueta texto={NOMES_SITUACAO[x.situacao]} cor={corDaSituacao(c, x.situacao)} />
          </View>
          <Texto suave>{funcoesDe(x)}</Texto>
        </Cartao>
      ))}
    </>
  );
}

type Atalho = { titulo: string; descricao: string; ir: () => void };

function InicioDaClinica({ clinica, varias }: { clinica: MinhaClinica; varias: boolean }) {
  const c = useCores();
  const { escolherClinica } = useSessao();
  const responsavel = clinica.tecnico || clinica.administrativo;
  const [dados, setDados] = useState<DadosDaClinica | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!responsavel) return;
      dadosDaClinica(clinica.id).then(
        (d) => {
          setDados(d);
          setErro(null);
        },
        (e: unknown) => setErro(e instanceof Error ? e.message : String(e))
      );
    }, [clinica.id, responsavel])
  );

  const atalhos: Atalho[] = [];
  if (responsavel) {
    atalhos.push({ titulo: 'Dados e documentos', descricao: 'Dados da clínica, envio do alvará e do registro do responsável técnico.', ir: () => router.push('/clinica') });
    atalhos.push({
      titulo: 'Equipe da clínica',
      descricao: clinica.administrativo ? 'Profissionais e cuidadores: convidar pelo CPF e desligar.' : 'Profissionais e cuidadores da clínica.',
      ir: () => router.push('/equipe'),
    });
  }
  atalhos.push({ titulo: 'Convites recebidos', descricao: 'Convites de outras clínicas para o seu CPF.', ir: () => router.push('/convites') });

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <Titulo>{clinica.nome}</Titulo>
        <Etiqueta texto={NOMES_SITUACAO[clinica.situacao]} cor={corDaSituacao(c, clinica.situacao)} />
      </View>
      <Texto suave>Você é: {funcoesDe(clinica)}.</Texto>
      {clinica.cobranca === 'somente_leitura' ? (
        <Aviso tipo="erro" texto="Acesso somente leitura por pagamento em atraso: novos cadastros estão bloqueados. Os registros do dia a dia continuam." />
      ) : null}
      {clinica.situacao !== 'ativa' ? (
        <Aviso
          tipo="pendente"
          texto={
            clinica.situacao === 'suspensa'
              ? 'A clínica está suspensa pela Nexxiva. Fale com o suporte (contato@nexxiva.com.br).'
              : dados && dados.pendencias.length > 0
                ? `A clínica ainda não foi ativada pela Nexxiva. Falta: ${dados.pendencias.map((p) => NOMES_PENDENCIA[p] ?? p).join(', ')}.`
                : 'A clínica está em validação pela Nexxiva. Enquanto isso, não dá para convidar a equipe nem atender pacientes.'
          }
        />
      ) : null}
      {erro ? <Aviso tipo="erro" texto={erro} /> : null}
      {!responsavel ? (
        <Texto suave>As telas dos pacientes chegam nas próximas versões do painel. Por enquanto, os registros continuam no app Cuidado em Dia.</Texto>
      ) : null}
      {atalhos.map((a) => (
        <Cartao key={a.titulo} onPress={a.ir}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: c.texto }}>{a.titulo}</Text>
          <Texto suave>{a.descricao}</Texto>
        </Cartao>
      ))}
      {varias ? (
        <Cartao onPress={() => escolherClinica(null)}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: c.destaque }}>Trocar de clínica</Text>
        </Cartao>
      ) : null}
    </>
  );
}

function Inicio() {
  const c = useCores();
  const { clinicas, clinica, erro, sair } = useSessao();
  return (
    <Tela>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void sair().then(() => router.replace('/entrar'))} style={{ paddingHorizontal: 12 }}>
              <Text style={{ color: c.cabecalhoTexto, fontWeight: '600' }}>Sair</Text>
            </Pressable>
          ),
        }}
      />
      {erro ? <Aviso tipo="erro" texto={erro} /> : null}
      {clinicas === undefined ? (
        <Texto suave>Carregando…</Texto>
      ) : clinicas.length === 0 ? (
        <SemClinica />
      ) : !clinica ? (
        <EscolherClinica clinicas={clinicas} />
      ) : (
        <InicioDaClinica clinica={clinica} varias={clinicas.length > 1} />
      )}
    </Tela>
  );
}

export default function TelaInicial() {
  return (
    <ComLogin>
      <Inicio />
    </ComLogin>
  );
}
