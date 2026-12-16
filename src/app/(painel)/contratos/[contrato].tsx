/**
 * contratos/[contrato].tsx — um contrato (só o administrativo): número,
 * situação, paciente, gestão, aviso prévio combinado, datas e as pessoas do
 * contrato (a família no app e os convites em aberto).
 *
 * As pessoas são as mesmas da aba Família do paciente: quem é adicionado lá
 * aparece aqui, e quem é adicionado aqui aparece lá.
 */
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { AdicionarFamiliar } from '@/componentes/contratos/adicionar-familiar';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { DuasColunas, Pagina } from '@/componentes/ui/pagina';
import { LinkTelefone } from '@/componentes/ui/telefone';
import { Texto } from '@/componentes/ui/texto';
import type { MinhaClinica } from '@/servidor/clinica';
import {
  numeroDoContrato,
  pacienteDoContrato,
  situacaoDoContrato,
  tomDoContrato,
  verContrato,
  type ContratoDetalhado,
  type PessoaDoContrato,
} from '@/servidor/contratos';
import { NOMES_GESTAO, NOMES_SITUACAO_FAMILIAR } from '@/servidor/pacientes';
import { ComClinica } from '@/sessao/guarda';
import { esp } from '@/tema/tokens';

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

function Pessoa({ p }: { p: PessoaDoContrato }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
      <Avatar nome={p.nome} chave={p.chave} />
      <View style={{ flex: 1, minWidth: 180 }}>
        <Texto peso="forte">{p.nome}</Texto>
        <Texto suave pequeno>
          {p.tipo === 'familia'
            ? papelDe(p)
            : `${NOMES_SITUACAO_FAMILIAR[p.situacao]}${p.situacao === 'aguardando' && p.expiraEm ? ` · vale até ${data(p.expiraEm)}` : ''}${p.temConta ? '' : ' · ainda sem conta'}`}
        </Texto>
      </View>
      {p.telefone ? <LinkTelefone telefone={p.telefone} /> : null}
      {p.indicado ? <Etiqueta texto="Indicado" tom="info" icone={null} /> : null}
    </View>
  );
}

function PaginaDoContrato({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const { contrato } = useLocalSearchParams<{ contrato: string }>();
  const [c, setC] = useState<ContratoDetalhado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setC(await verContrato(contrato));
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
                <Texto>O contrato começa quando {c.responsavel?.nome ?? 'o familiar indicado'} aceitar o convite no app.</Texto>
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
                  aoAdicionar={(criada) => {
                    avisar(criada ? 'Conta criada e convite enviado.' : 'Convite enviado. A pessoa aceita no app.');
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
                c.pessoas.map((p) => <Pessoa key={`${p.tipo}-${p.chave}`} p={p} />)
              )}
            </Cartao>
          </>
        }
        lateral={
          <Cartao titulo="Responsável" gap={esp[2]}>
            {c.responsavel ? (
              <>
                <Texto peso="forte">{c.responsavel.nome}</Texto>
                <Texto suave pequeno>
                  Familiar indicado · {NOMES_SITUACAO_FAMILIAR[c.responsavel.situacao].toLowerCase()}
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
              <Texto suave>{c.estado === 'aguardando_titular' ? 'O titular vira o familiar indicado se aprovar o pedido.' : '—'}</Texto>
            )}
          </Cartao>
        }
      />
    </Pagina>
  );
}

export default function TelaDoContrato() {
  return <ComClinica>{(clinica) => <PaginaDoContrato clinica={clinica} />}</ComClinica>;
}
