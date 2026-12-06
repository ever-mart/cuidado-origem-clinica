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
import { View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { cancelarConvite, desligarMembro, equipeDaClinica, NOMES_FUNCAO, type ConviteDaClinica, type Membro, type MinhaClinica } from '@/servidor/clinica';
import { convidarParaClinica, type FuncaoNaClinica } from '@/servidor/contas';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Escolha = 'cuidador' | 'profissional' | 'ambos';
const FUNCOES: Record<Escolha, FuncaoNaClinica[]> = { profissional: ['profissional'], cuidador: ['cuidador'], ambos: ['profissional', 'cuidador'] };
type Visao = 'ativos' | 'convites' | 'desligados';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

function FormularioConvite({ org, aoTerminar }: { org: string; aoTerminar: (convidou: boolean) => Promise<void> }) {
  const avisar = useAvisos();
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
      avisar(r.temConta ? 'Convite enviado. A pessoa já tem conta: ela aceita no painel.' : 'Convite enviado. A pessoa cria a conta no Cuidado em Dia com este CPF e aceita no painel.');
      await aoTerminar(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao titulo="Convidar para a clínica">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <Campo rotulo="CPF" mascara="cpf" placeholder="000.000.000-00" value={cpf} onChangeText={setCpf} />
        </View>
        <View style={{ flex: 2, minWidth: 260 }}>
          <Campo rotulo="Nome" ajuda="Usado se a pessoa ainda não tiver conta no Cuidado em Dia." value={nome} onChangeText={setNome} />
        </View>
      </View>
      <View style={{ gap: esp[2] }}>
        <Texto peso="forte">Função</Texto>
        <Filtros
          opcoes={[
            { rotulo: 'Cuidador', valor: 'cuidador' as const },
            { rotulo: 'Profissional', valor: 'profissional' as const },
            { rotulo: 'As duas', valor: 'ambos' as const },
          ]}
          valor={escolha}
          aoEscolher={setEscolha}
        />
        <Texto suave pequeno>
          Profissional pode ser responsável ou corresponsável de pacientes (monta o plano de cuidados). Cuidador registra os cuidados e os plantões.
        </Texto>
      </View>
      <View style={{ gap: esp[2] }}>
        <Texto peso="forte">Vínculo de trabalho</Texto>
        <Filtros opcoes={[{ rotulo: 'CLT', valor: 'clt' as const }, { rotulo: 'PJ', valor: 'pj' as const }]} valor={vinculo} aoEscolher={setVinculo} />
      </View>
      {profissional ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Campo rotulo="Conselho" value={sigla} onChangeText={(v) => setSigla(v.toUpperCase())} ajuda="Ex.: COREN, CRM, CREFITO" />
          </View>
          <View style={{ width: 90 }}>
            <Campo rotulo="UF" value={uf} onChangeText={(v) => setUf(v.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2))} />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Campo rotulo="Número do registro" value={numero} onChangeText={setNumero} ajuda="Opcional" />
          </View>
        </View>
      ) : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <View style={{ flexDirection: 'row', gap: esp[2], justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Botao titulo="Cancelar" variante="secundario" onPress={() => void aoTerminar(false)} />
        <Botao titulo="Enviar convite" icone="convite" ocupado={ocupado} desabilitado={cpf.replace(/\D/g, '').length !== 11} onPress={() => void enviar()} />
      </View>
      <Texto suave pequeno>
        O convite vale 30 dias.
      </Texto>
    </Cartao>
  );
}

function LinhaDoMembro({ m, primeira, podeDesligar, aoDesligar }: { m: Membro; primeira: boolean; podeDesligar: boolean; aoDesligar: () => Promise<void> }) {
  const c = useCores();
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const responsavel = m.tecnico || m.administrativo;
  const funcoes = (['tecnico', 'administrativo', 'profissional', 'cuidador'] as const).filter((f) => m[f]);
  return (
    <View style={{ paddingVertical: esp[3], paddingHorizontal: esp[5], borderTopWidth: primeira ? 0 : 1, borderTopColor: c.borda, gap: esp[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
        <Avatar nome={m.nome} chave={m.usuarioId} />
        <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
          <Texto peso="forte">{m.nome}</Texto>
          <Texto suave pequeno>
            {m.desligadoEm ? `Desligado em ${data(m.desligadoEm)}` : `Desde ${data(m.entrouEm)}`}
            {m.conselho?.numero ? ` · ${m.conselho.sigla}-${m.conselho.uf} ${m.conselho.numero}` : ''}
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
          {funcoes.map((f) => (
            <Etiqueta key={f} texto={NOMES_FUNCAO[f]} tom={f === 'tecnico' || f === 'administrativo' ? 'info' : 'neutra'} icone={null} />
          ))}
          {m.vinculoTrabalho ? <Etiqueta texto={m.vinculoTrabalho.toUpperCase()} tom="neutra" icone={null} /> : null}
        </View>
        {podeDesligar && !m.desligadoEm && !responsavel && !confirmando ? <Botao titulo="Desligar" icone="desligar" variante="discreto" pequeno onPress={() => setConfirmando(true)} /> : null}
      </View>
      {confirmando ? (
        <Faixa tom="atencao" texto={`${m.nome} sai das equipes de todos os pacientes da clínica. A conta e os registros feitos continuam.`}>
          <View style={{ flexDirection: 'row', gap: esp[2] }}>
            <Botao titulo="Cancelar" variante="secundario" pequeno onPress={() => setConfirmando(false)} />
            <Botao
              titulo="Desligar"
              variante="perigo"
              pequeno
              ocupado={ocupado}
              onPress={() => {
                setOcupado(true);
                void aoDesligar().finally(() => setOcupado(false));
              }}
            />
          </View>
        </Faixa>
      ) : null}
    </View>
  );
}

function LinhaDoConvite({ v, primeira, podeCancelar, aoCancelar }: { v: ConviteDaClinica; primeira: boolean; podeCancelar: boolean; aoCancelar: () => void }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap', paddingVertical: esp[3], paddingHorizontal: esp[5], borderTopWidth: primeira ? 0 : 1, borderTopColor: c.borda }}>
      <Avatar nome={v.rotulo} chave={v.id} />
      <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
        <Texto peso="forte">{v.rotulo}</Texto>
        <Texto suave pequeno>
          Convidado em {data(v.criadoEm)} · vale até {data(v.expiraEm)}
        </Texto>
      </View>
      <View style={{ flexDirection: 'row', gap: esp[2] }}>
        {v.funcoes.map((f) => (
          <Etiqueta key={f} texto={NOMES_FUNCAO[f] ?? f} tom="neutra" icone={null} />
        ))}
        <Etiqueta texto="Aguardando" tom="info" />
      </View>
      {podeCancelar ? <Botao titulo="Cancelar convite" variante="discreto" pequeno onPress={aoCancelar} /> : null}
    </View>
  );
}

function Equipe({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const adm = clinica.administrativo;
  const [membros, setMembros] = useState<Membro[] | null>(null);
  const [convites, setConvites] = useState<ConviteDaClinica[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [convidando, setConvidando] = useState(false);
  const [visao, setVisao] = useState<Visao>('ativos');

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

  if (!clinica.tecnico && !adm) {
    return (
      <Pagina titulo="Equipe">
        <Faixa tom="info" texto="Só os responsáveis técnico e administrativo veem a equipe da clínica." />
      </Pagina>
    );
  }

  const ativos = (membros ?? []).filter((m) => !m.desligadoEm);
  const desligados = (membros ?? []).filter((m) => m.desligadoEm);
  const podeConvidar = adm && clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';

  return (
    <Pagina
      titulo="Equipe da clínica"
      subtitulo={adm ? 'Convide profissionais e cuidadores pelo CPF. Técnico e administrativo são definidos pela Nexxiva.' : 'Profissionais e cuidadores da clínica.'}
      acoes={podeConvidar && !convidando ? <Botao titulo="Convidar pelo CPF" icone="mais" onPress={() => setConvidando(true)} /> : null}>
      {adm && clinica.situacao !== 'ativa' ? <Faixa tom="info" texto="Os convites ficam liberados quando a Nexxiva ativar a clínica." /> : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {convidando ? (
        <FormularioConvite
          org={clinica.id}
          aoTerminar={async (convidou) => {
            setConvidando(false);
            if (convidou) {
              setVisao('convites');
              await carregar();
            }
          }}
        />
      ) : null}
      <Cartao semRespiro gap={0}>
        <View style={{ padding: esp[4], paddingHorizontal: esp[5] }}>
          <Filtros
            opcoes={[
              { rotulo: 'Ativos', valor: 'ativos' as const, contagem: ativos.length },
              { rotulo: 'Convites em aberto', valor: 'convites' as const, contagem: convites.length },
              { rotulo: 'Desligados', valor: 'desligados' as const, contagem: desligados.length },
            ]}
            valor={visao}
            aoEscolher={setVisao}
          />
        </View>
        {membros === null ? (
          <View style={{ padding: esp[5] }}>
            <Esqueleto linhas={4} />
          </View>
        ) : visao === 'convites' ? (
          convites.length === 0 ? (
            <EstadoVazio icone="convite" titulo="Nenhum convite em aberto" texto={podeConvidar ? 'Use "Convidar pelo CPF" para chamar profissionais e cuidadores.' : undefined} />
          ) : (
            convites.map((v, i) => (
              <LinhaDoConvite
                key={v.id}
                v={v}
                primeira={i === 0}
                podeCancelar={adm}
                aoCancelar={() =>
                  void cancelarConvite(v.id).then(
                    () => {
                      avisar('Convite cancelado.');
                      return carregar();
                    },
                    (e: unknown) => avisar(e instanceof Error ? e.message : String(e), 'erro')
                  )
                }
              />
            ))
          )
        ) : (visao === 'ativos' ? ativos : desligados).length === 0 ? (
          <EstadoVazio icone="pessoas" titulo={visao === 'ativos' ? 'Ninguém na equipe ainda' : 'Ninguém desligado'} />
        ) : (
          (visao === 'ativos' ? ativos : desligados).map((m, i) => (
            <LinhaDoMembro
              key={m.usuarioId}
              m={m}
              primeira={i === 0}
              podeDesligar={adm}
              aoDesligar={async () => {
                try {
                  await desligarMembro(clinica.id, m.usuarioId);
                  avisar(`${m.nome} foi desligado da clínica.`);
                  await carregar();
                } catch (e) {
                  avisar(e instanceof Error ? e.message : String(e), 'erro');
                }
              }}
            />
          ))
        )}
      </Cartao>
    </Pagina>
  );
}

export default function TelaDaEquipe() {
  return <ComClinica>{(clinica) => <Equipe clinica={clinica} />}</ComClinica>;
}
