/**
 * contratos/[contrato].tsx — um contrato (só o administrativo): número,
 * situação, paciente, gestão, aviso prévio combinado, datas e as pessoas do
 * contrato (a família no app e os convites em aberto). Clicar numa pessoa abre
 * a ficha dela, para corrigir os dados cadastrais. O cartão "Ações" pede a
 * rescisão (ou desiste dela), o mesmo da aba Contrato do paciente.
 *
 * As pessoas são as mesmas da aba Família do paciente: quem é adicionado lá
 * aparece aqui, e quem é adicionado aqui aparece lá.
 */
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AdicionarFamiliar } from '@/componentes/contratos/adicionar-familiar';
import { FichaDaPessoaDoContrato } from '@/componentes/contratos/ficha-da-pessoa';
import { AcoesDaRescisao } from '@/componentes/paciente/rescisao';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { DuasColunas, Pagina } from '@/componentes/ui/pagina';
import { Icone } from '@/componentes/ui/icone';
import { LinkTelefone } from '@/componentes/ui/telefone';
import { Texto } from '@/componentes/ui/texto';
import { useContratosAoVivo } from '@/servidor/ao-vivo';
import type { MinhaClinica } from '@/servidor/clinica';
import { fraseDoEnvio } from '@/servidor/contas';
import {
  numeroDoContrato,
  pacienteDoContrato,
  situacaoDoContrato,
  tomDoContrato,
  verContrato,
  type ContratoDetalhado,
  type PessoaDoContrato,
} from '@/servidor/contratos';
import { NOMES_GESTAO, NOMES_SITUACAO_FAMILIAR, verPaciente, type PacienteDetalhado } from '@/servidor/pacientes';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ minWidth: 170, flex: 1, gap: 2 }}>
      <Texto suave pequeno>
        {rotulo}
      </Texto>
      <Texto peso="medio">{valor}</Texto>
    </View>
  );
}

function papelDe(p: PessoaDoContrato): string {
  if (p.titular) return 'Responsável titular';
  if (p.papel === 'responsavel') return 'Responsável';
  if (p.papel === 'familiar') return 'Familiar · acompanha pelo app';
  return p.papel || 'Familiar';
}

/** Uma pessoa do contrato: clicar no nome abre a ficha (o telefone continua sendo um link à parte). */
function Pessoa({ p, aoAbrir }: { p: PessoaDoContrato; aoAbrir: () => void }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir os dados de ${p.nome}`}
        onPress={aoAbrir}
        style={(s: { hovered?: boolean; pressed: boolean }) => ({
          flex: 1,
          minWidth: 240,
          flexDirection: 'row',
          alignItems: 'center',
          gap: esp[3],
          padding: esp[2],
          borderRadius: raio.m,
          backgroundColor: s.hovered || s.pressed ? c.superficie2 : 'transparent',
        })}>
        <Avatar nome={p.nome} chave={p.chave} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto peso="forte">{p.nome}</Texto>
          <Texto suave pequeno>
            {p.tipo === 'familia'
              ? papelDe(p)
              : `${NOMES_SITUACAO_FAMILIAR[p.situacao]}${p.situacao === 'aguardando' && p.expiraEm ? ` · vale até ${data(p.expiraEm)}` : ''}${p.temConta ? '' : ' · ainda sem conta'}`}
          </Texto>
        </View>
        <Icone nome="seta" cor={c.textoSuave} />
      </Pressable>
      {/* A View centraliza o link na linha (ele se alinha ao topo sozinho). */}
      {p.telefone ? (
        <View>
          <LinkTelefone telefone={p.telefone} />
        </View>
      ) : null}
      {p.indicado ? <Etiqueta texto="Responsável" tom="info" icone={null} /> : null}
    </View>
  );
}

function PaginaDoContrato({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const { contrato } = useLocalSearchParams<{ contrato: string }>();
  const [c, setC] = useState<ContratoDetalhado | null>(null);
  // A rescisão usa os mesmos dados e as mesmas ações da página do paciente.
  const [paciente, setPaciente] = useState<PacienteDetalhado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [aberta, setAberta] = useState<PessoaDoContrato | null>(null);

  const carregar = useCallback(async () => {
    try {
      const lido = await verContrato(contrato);
      const comRescisao = lido.estado === 'ativo' || lido.estado === 'em_aviso';
      setC(lido);
      setPaciente(comRescisao ? await verPaciente(contrato) : null);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [contrato]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );
  // O familiar aceitou ou recusou o convite no app: atualiza sozinho.
  useContratosAoVivo(() => void carregar());

  const voltar = <Botao titulo="Todos os contratos" variante="secundario" onPress={() => router.push('/contratos')} />;

  if (!clinica.administrativo) {
    return (
      <Pagina titulo="Contrato">
        <Cartao>
          <EstadoVazio icone="arquivo" titulo="Só o responsável administrativo vê os contratos" />
        </Cartao>
      </Pagina>
    );
  }
  if (!c) {
    return (
      <Pagina titulo="Contrato" acoes={voltar}>
        {erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={6} />}
      </Pagina>
    );
  }

  const andamento = c.estado === 'aguardando_familiar' || c.estado === 'ativo' || c.estado === 'em_aviso';
  const podeAdicionar = andamento && clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';

  return (
    <Pagina titulo={`Contrato ${numeroDoContrato(c.numero)}`} subtitulo={pacienteDoContrato(c)} acoes={voltar}>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <DuasColunas
        principal={
          <>
            <Cartao titulo="Contrato" acao={<Etiqueta texto={situacaoDoContrato(c)} tom={tomDoContrato(c)} />}>
              {c.estado === 'aguardando_familiar' ? (
                <Texto>O contrato começa quando {c.responsavel?.nome ?? 'o familiar responsável'} aceitar o convite no app.</Texto>
              ) : c.estado === 'aguardando_titular' ? (
                <Texto>Esta pessoa já usava o Cuidado em Dia. O titular recebeu o pedido de contrato no app e precisa aprovar.</Texto>
              ) : c.estado === 'em_aviso' ? (
                <Faixa tom="atencao" texto={`Em aviso prévio: termina em ${data(c.encerraEm)}.`} />
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
                <Dado rotulo="Paciente" valor={pacienteDoContrato(c)} />
                <Dado rotulo="Nascimento" valor={c.nascimento ?? '—'} />
                <Dado rotulo="Gestão dos cuidados" valor={NOMES_GESTAO[c.gestao]} />
                <Dado rotulo="Aviso prévio combinado" valor={`${c.avisoPrevioDias} dias`} />
                <Dado rotulo="Criado em" valor={data(c.criadoEm)} />
                <Dado rotulo="Início" valor={data(c.inicioEm)} />
                {c.estado === 'em_aviso' ? <Dado rotulo="Termina em" valor={data(c.encerraEm)} /> : null}
                {c.estado === 'encerrado' ? <Dado rotulo="Fim" valor={data(c.fimEm)} /> : null}
              </View>
              {c.estado !== 'aguardando_titular' ? (
                <View style={{ flexDirection: 'row' }}>
                  <Botao
                    titulo="Abrir a página do paciente"
                    icone="paciente"
                    variante="secundario"
                    pequeno
                    onPress={() => router.push({ pathname: '/pacientes/[contrato]', params: { contrato: c.contrato } })}
                  />
                </View>
              ) : null}
            </Cartao>

            <Cartao
              titulo="Pessoas do contrato"
              acao={podeAdicionar && !adicionando ? <Botao titulo="Adicionar familiar" icone="mais" variante="secundario" pequeno onPress={() => setAdicionando(true)} /> : null}>
              {adicionando ? (
                <AdicionarFamiliar
                  clinica={clinica.id}
                  nomeDaClinica={clinica.nome}
                  contrato={c.contrato}
                  aoTerminar={() => setAdicionando(false)}
                  aoAdicionar={(criada, email) => {
                    avisar(`${criada ? 'Conta criada e convite feito.' : 'Convite feito.'} ${fraseDoEnvio(email)}`, email === 'enviado' ? undefined : 'erro');
                    void carregar();
                  }}
                />
              ) : null}
              {!andamento ? (
                <Texto suave>
                  {c.estado === 'aguardando_titular' ? 'A família é a que já está no app. As pessoas aparecem aqui depois que o titular aprovar.' : 'Contrato encerrado: a família não aparece mais aqui.'}
                </Texto>
              ) : c.pessoas.length === 0 ? (
                <Texto suave>Ninguém ainda.</Texto>
              ) : (
                c.pessoas.map((p) => <Pessoa key={`${p.tipo}-${p.chave}`} p={p} aoAbrir={() => setAberta(p)} />)
              )}
            </Cartao>
          </>
        }
        lateral={
          <>
            <Cartao titulo="Responsável" gap={esp[2]}>
              {c.responsavel ? (
                <>
                  <Texto peso="forte">{c.responsavel.nome}</Texto>
                  <Texto suave pequeno>
                    Familiar responsável · {NOMES_SITUACAO_FAMILIAR[c.responsavel.situacao].toLowerCase()}
                  </Texto>
                  {c.responsavel.telefone ? (
                    <LinkTelefone telefone={c.responsavel.telefone} />
                  ) : (
                    <Texto suave pequeno>
                      O telefone aparece quando o familiar aceitar o convite (ou se a conta foi criada pela clínica).
                    </Texto>
                  )}
                </>
              ) : (
                <Texto suave>{c.estado === 'aguardando_titular' ? 'O titular vira o familiar responsável se aprovar o pedido.' : '—'}</Texto>
              )}
            </Cartao>
            {paciente ? (
              <Cartao titulo="Ações">
                <AcoesDaRescisao p={paciente} aoMudar={carregar} />
              </Cartao>
            ) : null}
          </>
        }
      />
      {aberta ? (
        <FichaDaPessoaDoContrato
          key={aberta.chave}
          clinica={clinica.id}
          nomeDaClinica={clinica.nome}
          contrato={c.contrato}
          pessoa={aberta}
          podeMudar={podeAdicionar}
          aoFechar={() => setAberta(null)}
          aoMudar={carregar}
        />
      ) : null}
    </Pagina>
  );
}

export default function TelaDoContrato() {
  return <ComClinica>{(clinica) => <PaginaDoContrato clinica={clinica} />}</ComClinica>;
}
