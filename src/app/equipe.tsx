/**
 * equipe.tsx — membros da clínica e convites.
 *
 * Técnico e administrativo veem a equipe. Só o administrativo convida
 * profissionais e cuidadores pelo CPF, cancela convites e desliga membros
 * (o banco confere). Técnico e administrativo são trocados só pela Nexxiva.
 * Desligar não apaga nada: a pessoa sai das equipes dos pacientes da clínica,
 * e a conta e os registros dela continuam.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Aviso, Botao, Campo, Cartao, Etiqueta, Opcoes, Tela, Texto } from '@/componentes/basicos';
import { dataHora, useCores } from '@/componentes/tema';
import {
  cancelarConvite,
  desligarMembro,
  equipeDaClinica,
  NOMES_FUNCAO,
  type ConviteDaClinica,
  type Membro,
  type MinhaClinica,
} from '@/servidor/clinica';
import { convidarParaClinica, type FuncaoNaClinica } from '@/servidor/contas';
import { ComClinica } from '@/sessao/guarda';

function formatarCpf(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
}

function funcoesDoMembro(m: Membro): string {
  return (['tecnico', 'administrativo', 'profissional', 'cuidador'] as const)
    .filter((f) => m[f])
    .map((f) => NOMES_FUNCAO[f])
    .join(', ');
}

type Escolha = 'profissional' | 'cuidador' | 'ambos';
const FUNCOES: Record<Escolha, FuncaoNaClinica[]> = { profissional: ['profissional'], cuidador: ['cuidador'], ambos: ['profissional', 'cuidador'] };

function FormularioConvite({ org, aoConvidar, aoCancelar }: { org: string; aoConvidar: (aviso: string) => Promise<void>; aoCancelar: () => void }) {
  const c = useCores();
  const [cpf, setCpf] = useState('');
  const [nome, setNome] = useState('');
  const [escolha, setEscolha] = useState<Escolha>('cuidador');
  const [vinculo, setVinculo] = useState<'clt' | 'pj'>('clt');
  const [sigla, setSigla] = useState('COREN');
  const [uf, setUf] = useState('');
  const [numero, setNumero] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const profissional = escolha !== 'cuidador';

  async function enviar() {
    setErro(null);
    setOcupado(true);
    try {
      const conselho = profissional && numero.trim() ? { sigla: sigla.trim(), uf: uf.trim(), numero: numero.trim() } : null;
      const r = await convidarParaClinica({ clinica: org, cpf, nome: nome.trim(), funcoes: FUNCOES[escolha], vinculo, conselho });
      await aoConvidar(
        r.temConta
          ? 'Convite enviado. A pessoa já tem conta no Cuidado em Dia: o convite aparece no painel (Convites recebidos).'
          : 'Convite enviado. A pessoa ainda não tem conta: ela cria a conta no Cuidado em Dia com este CPF e depois aceita no painel.'
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao>
      <Text style={{ fontSize: 16, fontWeight: '700', color: c.texto }}>Convidar para a clínica</Text>
      <Campo rotulo="CPF" value={cpf} onChangeText={(v) => setCpf(formatarCpf(v))} keyboardType="number-pad" />
      <Campo rotulo="Nome (usado se a pessoa ainda não tiver conta)" value={nome} onChangeText={setNome} />
      <Text style={{ color: c.texto, fontWeight: '600' }}>Função</Text>
      <Opcoes
        opcoes={[
          { rotulo: 'Cuidador', valor: 'cuidador' as const },
          { rotulo: 'Profissional', valor: 'profissional' as const },
          { rotulo: 'As duas', valor: 'ambos' as const },
        ]}
        valor={escolha}
        aoEscolher={setEscolha}
      />
      <Texto suave>Profissional pode ser responsável ou corresponsável de pacientes (monta o plano de cuidados). Cuidador registra os cuidados e os plantões.</Texto>
      <Text style={{ color: c.texto, fontWeight: '600' }}>Vínculo de trabalho</Text>
      <Opcoes opcoes={[{ rotulo: 'CLT', valor: 'clt' as const }, { rotulo: 'PJ', valor: 'pj' as const }]} valor={vinculo} aoEscolher={setVinculo} />
      {profissional ? (
        <>
          <Text style={{ color: c.texto, fontWeight: '600' }}>Registro no conselho (se tiver)</Text>
          <Campo rotulo="Sigla (ex.: COREN, CRM, CREFITO)" value={sigla} onChangeText={(v) => setSigla(v.toUpperCase())} />
          <Campo rotulo="UF" value={uf} onChangeText={(v) => setUf(v.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2))} />
          <Campo rotulo="Número" value={numero} onChangeText={setNumero} />
        </>
      ) : null}
      <Texto suave>O convite vale 30 dias.</Texto>
      {erro ? <Aviso tipo="erro" texto={erro} /> : null}
      <Botao titulo="Enviar convite" ocupado={ocupado} desabilitado={cpf.replace(/\D/g, '').length !== 11} onPress={() => void enviar()} />
      <Botao titulo="Cancelar" secundario onPress={aoCancelar} />
    </Cartao>
  );
}

function LinhaDoMembro({ membro, podeDesligar, aoDesligar }: { membro: Membro; podeDesligar: boolean; aoDesligar: () => Promise<void> }) {
  const c = useCores();
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const m = membro;
  const responsavel = m.tecnico || m.administrativo;

  return (
    <View style={{ gap: 4, borderTopWidth: 1, borderTopColor: c.borda, paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <Text style={{ color: c.texto, fontWeight: '600' }}>{m.nome}</Text>
        {m.desligadoEm ? <Etiqueta texto="Desligado" cor={c.textoSuave} /> : null}
        {m.vinculoTrabalho ? <Etiqueta texto={m.vinculoTrabalho.toUpperCase()} cor={c.destaque} /> : null}
      </View>
      <Texto suave>
        {m.desligadoEm ? `Desligado em ${dataHora(m.desligadoEm)}` : funcoesDoMembro(m) || 'Sem função'}
        {m.conselho?.numero ? ` · ${m.conselho.sigla}-${m.conselho.uf} ${m.conselho.numero}` : ''}
        {!m.desligadoEm ? ` · desde ${dataHora(m.entrouEm)}` : ''}
      </Texto>
      {podeDesligar && !m.desligadoEm && !responsavel ? (
        confirmando ? (
          <View style={{ gap: 6 }}>
            <Aviso tipo="pendente" texto={`${m.nome} sai das equipes de todos os pacientes da clínica. A conta e os registros feitos continuam.`} />
            <Botao
              titulo="Desligar"
              perigo
              ocupado={ocupado}
              onPress={() => {
                setOcupado(true);
                setErro(null);
                void aoDesligar()
                  .catch((e: unknown) => setErro(e instanceof Error ? e.message : String(e)))
                  .finally(() => setOcupado(false));
              }}
            />
            <Botao titulo="Cancelar" secundario onPress={() => setConfirmando(false)} />
          </View>
        ) : (
          <Botao titulo="Desligar da clínica" secundario onPress={() => setConfirmando(true)} />
        )
      ) : null}
      {erro ? <Aviso tipo="erro" texto={erro} /> : null}
    </View>
  );
}

function Equipe({ clinica }: { clinica: MinhaClinica }) {
  const c = useCores();
  const adm = clinica.administrativo;
  const [membros, setMembros] = useState<Membro[] | null>(null);
  const [convites, setConvites] = useState<ConviteDaClinica[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [convidando, setConvidando] = useState(false);
  const [mostrarDesligados, setMostrarDesligados] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const r = await equipeDaClinica(clinica.id);
      setMembros(r.membros);
      setConvites(r.convites);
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

  async function mudou(texto: string) {
    setAviso(texto);
    await carregar();
  }

  if (!clinica.tecnico && !adm) {
    return (
      <Tela>
        <Aviso tipo="pendente" texto="Só os responsáveis técnico e administrativo veem a equipe da clínica." />
      </Tela>
    );
  }

  const ativos = (membros ?? []).filter((m) => !m.desligadoEm);
  const desligados = (membros ?? []).filter((m) => m.desligadoEm);
  const podeConvidar = adm && clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';

  return (
    <Tela>
      {aviso ? <Aviso tipo="sucesso" texto={aviso} /> : null}
      {erro ? <Aviso tipo="erro" texto={erro} /> : null}
      {adm && clinica.situacao !== 'ativa' ? <Aviso tipo="pendente" texto="Os convites ficam liberados quando a Nexxiva ativar a clínica." /> : null}
      {podeConvidar && !convidando ? <Botao titulo="Convidar pelo CPF" onPress={() => setConvidando(true)} /> : null}
      {convidando ? (
        <FormularioConvite
          org={clinica.id}
          aoCancelar={() => setConvidando(false)}
          aoConvidar={async (texto) => {
            setConvidando(false);
            await mudou(texto);
          }}
        />
      ) : null}

      <Cartao>
        <Text style={{ fontSize: 16, fontWeight: '700', color: c.texto }}>Membros ({ativos.length})</Text>
        {membros === null ? <Texto suave>Carregando…</Texto> : null}
        {ativos.map((m) => (
          <LinhaDoMembro
            key={m.usuarioId}
            membro={m}
            podeDesligar={adm}
            aoDesligar={async () => {
              await desligarMembro(clinica.id, m.usuarioId);
              await mudou(`${m.nome} foi desligado da clínica.`);
            }}
          />
        ))}
        {desligados.length > 0 ? (
          <Botao
            titulo={mostrarDesligados ? 'Esconder os desligados' : `Ver os desligados (${desligados.length})`}
            secundario
            onPress={() => setMostrarDesligados((v) => !v)}
          />
        ) : null}
        {mostrarDesligados ? desligados.map((m) => <LinhaDoMembro key={m.usuarioId} membro={m} podeDesligar={false} aoDesligar={async () => undefined} />) : null}
      </Cartao>

      <Cartao>
        <Text style={{ fontSize: 16, fontWeight: '700', color: c.texto }}>Convites em aberto ({convites.length})</Text>
        {convites.length === 0 ? <Texto suave>Nenhum convite em aberto.</Texto> : null}
        {convites.map((v) => (
          <View key={v.id} style={{ gap: 4, borderTopWidth: 1, borderTopColor: c.borda, paddingTop: 8 }}>
            <Text style={{ color: c.texto, fontWeight: '600' }}>{v.rotulo}</Text>
            <Texto suave>
              {v.funcoes.map((f) => NOMES_FUNCAO[f] ?? f).join(' e ')}
              {v.vinculoTrabalho ? ` · ${v.vinculoTrabalho.toUpperCase()}` : ''} · vale até {dataHora(v.expiraEm)}
            </Texto>
            {adm ? (
              <Botao
                titulo="Cancelar o convite"
                secundario
                onPress={() =>
                  void cancelarConvite(v.id).then(
                    () => mudou('Convite cancelado.'),
                    (e: unknown) => setErro(e instanceof Error ? e.message : String(e))
                  )
                }
              />
            ) : null}
          </View>
        ))}
      </Cartao>
    </Tela>
  );
}

export default function TelaDaEquipe() {
  return <ComClinica>{(clinica) => <Equipe clinica={clinica} />}</ComClinica>;
}
