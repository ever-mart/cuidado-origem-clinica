/**
 * equipe.tsx — membros da clínica e convites (ajustes de 09/12/2026).
 *
 * Técnico e administrativo veem a equipe, com filtro por função e a lista
 * separada por função. Clicar numa pessoa abre o cadastro dela (o
 * administrativo troca a função, o vínculo e o conselho, e desliga). Só o
 * administrativo adiciona membros: começa pelo CPF; quem não tem conta é
 * cadastrado com uma senha inicial e já recebe o convite. Técnico e
 * administrativo são trocados só pela Nexxiva. Desligar não apaga nada.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { CadastroDeMembro } from '@/componentes/equipe/cadastro-de-membro';
import { FichaDoMembro } from '@/componentes/equipe/ficha-do-membro';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { cancelarConvite, equipeDaClinica, NOMES_FUNCAO, type ConviteDaClinica, type Membro, type MinhaClinica } from '@/servidor/clinica';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Visao = 'ativos' | 'convites' | 'desligados';
type Funcao = 'cuidador' | 'profissional' | 'tecnico' | 'administrativo';
const ORDEM: Funcao[] = ['tecnico', 'administrativo', 'profissional', 'cuidador'];
const ROTULO: Record<Funcao, string> = {
  cuidador: 'Cuidadores',
  profissional: 'Profissionais (Responsáveis)',
  tecnico: 'Responsável técnico',
  administrativo: 'Responsável administrativo',
};
const NOME_CURTO: Record<string, string> = { ...NOMES_FUNCAO, profissional: 'Profissional (Responsável)' };

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

function LinhaDoMembro({ m, aoAbrir }: { m: Membro; aoAbrir: () => void }) {
  const c = useCores();
  const funcoes = ORDEM.filter((f) => m[f]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir o cadastro de ${m.nome}`}
      onPress={aoAbrir}
      style={(s: { hovered?: boolean; pressed: boolean }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: esp[3],
        flexWrap: 'wrap',
        paddingVertical: esp[3],
        paddingHorizontal: esp[5],
        borderTopWidth: 1,
        borderTopColor: c.borda,
        backgroundColor: s.hovered || s.pressed ? c.superficie2 : 'transparent',
      })}>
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
          <Etiqueta key={f} texto={NOME_CURTO[f]} tom={f === 'tecnico' || f === 'administrativo' ? 'info' : 'neutra'} icone={null} />
        ))}
        {m.vinculoTrabalho ? <Etiqueta texto={m.vinculoTrabalho.toUpperCase()} tom="neutra" icone={null} /> : null}
      </View>
      <Icone nome="seta" cor={c.textoSuave} />
    </Pressable>
  );
}

function LinhaDoConvite({ v, podeCancelar, aoCancelar }: { v: ConviteDaClinica; podeCancelar: boolean; aoCancelar: () => void }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap', paddingVertical: esp[3], paddingHorizontal: esp[5], borderTopWidth: 1, borderTopColor: c.borda }}>
      <Avatar nome={v.rotulo} chave={v.id} />
      <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
        <Texto peso="forte">{v.rotulo}</Texto>
        <Texto suave pequeno>
          Convidado em {data(v.criadoEm)} · vale até {data(v.expiraEm)}
        </Texto>
      </View>
      <View style={{ flexDirection: 'row', gap: esp[2] }}>
        {v.funcoes.map((f) => (
          <Etiqueta key={f} texto={NOME_CURTO[f] ?? f} tom="neutra" icone={null} />
        ))}
        <Etiqueta texto="Aguardando" tom="info" />
      </View>
      {podeCancelar ? <Botao titulo="Cancelar convite" variante="discreto" pequeno onPress={aoCancelar} /> : null}
    </View>
  );
}

function Grupo({ titulo, quantos, children }: { titulo: string; quantos: number; children: React.ReactNode }) {
  const c = useCores();
  return (
    <View>
      <View style={{ paddingHorizontal: esp[5], paddingTop: esp[4], paddingBottom: esp[2], flexDirection: 'row', gap: esp[2], alignItems: 'center', borderTopWidth: 1, borderTopColor: c.borda, backgroundColor: c.superficie2 }}>
        <Texto peso="forte">{titulo}</Texto>
        <Texto suave>{quantos}</Texto>
      </View>
      {children}
    </View>
  );
}

function Equipe({ clinica }: { clinica: MinhaClinica }) {
  const avisar = useAvisos();
  const adm = clinica.administrativo;
  const [membros, setMembros] = useState<Membro[] | null>(null);
  const [convites, setConvites] = useState<ConviteDaClinica[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [visao, setVisao] = useState<Visao>('ativos');
  const [funcao, setFuncao] = useState<'todas' | Funcao>('todas');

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
  const daVisao = visao === 'ativos' ? ativos : desligados;
  const temFuncao = (m: Membro, f: Funcao) => m[f];
  const convitesVisiveis = convites.filter((v) => funcao === 'todas' || v.funcoes.includes(funcao));
  const contar = (f: 'todas' | Funcao) =>
    visao === 'convites' ? (f === 'todas' ? convites.length : convites.filter((v) => v.funcoes.includes(f)).length) : f === 'todas' ? daVisao.length : daVisao.filter((m) => temFuncao(m, f)).length;
  // Cada pessoa aparece no grupo de cada função que ela tem.
  const grupos = ORDEM.filter((f) => funcao === 'todas' || funcao === f)
    .map((f) => ({ f, lista: daVisao.filter((m) => temFuncao(m, f)) }))
    .filter((g) => g.lista.length > 0);
  const podeAdicionar = adm && clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';

  return (
    <Pagina
      titulo="Equipe da clínica"
      subtitulo={adm ? 'Adicione profissionais e cuidadores pelo CPF. Clique numa pessoa para ver o cadastro e mudar a função.' : 'Clique numa pessoa para ver o cadastro.'}
      acoes={podeAdicionar ? <Botao titulo="Adicionar membro" icone="mais" onPress={() => setAdicionando(true)} /> : null}>
      {adm && clinica.situacao !== 'ativa' ? <Faixa tom="info" texto="Adicionar membros fica liberado quando a Nexxiva ativar a clínica." /> : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Cartao semRespiro gap={0}>
        <View style={{ padding: esp[4], paddingHorizontal: esp[5], gap: esp[3] }}>
          <Filtros
            opcoes={[
              { rotulo: 'Ativos', valor: 'ativos' as const, contagem: ativos.length },
              { rotulo: 'Convites em aberto', valor: 'convites' as const, contagem: convites.length },
              { rotulo: 'Desligados', valor: 'desligados' as const, contagem: desligados.length },
            ]}
            valor={visao}
            aoEscolher={setVisao}
          />
          <Filtros
            opcoes={[
              { rotulo: 'Todas as funções', valor: 'todas' as const, contagem: contar('todas') },
              { rotulo: 'Cuidador', valor: 'cuidador' as const, contagem: contar('cuidador') },
              { rotulo: 'Profissional (Responsável)', valor: 'profissional' as const, contagem: contar('profissional') },
              { rotulo: 'Responsável técnico', valor: 'tecnico' as const, contagem: contar('tecnico') },
              { rotulo: 'Administrativo', valor: 'administrativo' as const, contagem: contar('administrativo') },
            ]}
            valor={funcao}
            aoEscolher={setFuncao}
          />
        </View>
        {membros === null ? (
          <View style={{ padding: esp[5] }}>
            <Esqueleto linhas={4} />
          </View>
        ) : visao === 'convites' ? (
          convitesVisiveis.length === 0 ? (
            <EstadoVazio icone="convite" titulo="Nenhum convite em aberto" texto={podeAdicionar ? 'Use "Adicionar membro" para chamar profissionais e cuidadores.' : undefined} />
          ) : (
            convitesVisiveis.map((v) => (
              <LinhaDoConvite
                key={v.id}
                v={v}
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
        ) : grupos.length === 0 ? (
          <EstadoVazio icone="pessoas" titulo={visao === 'ativos' ? 'Ninguém com esta função' : 'Ninguém desligado'} />
        ) : (
          grupos.map((g) => (
            <Grupo key={g.f} titulo={ROTULO[g.f]} quantos={g.lista.length}>
              {g.lista.map((m) => (
                <LinhaDoMembro key={`${g.f}-${m.usuarioId}`} m={m} aoAbrir={() => setAberto(m.usuarioId)} />
              ))}
            </Grupo>
          ))
        )}
      </Cartao>

      <CadastroDeMembro
        clinica={clinica.id}
        nomeDaClinica={clinica.nome}
        aberta={adicionando}
        aoFechar={() => setAdicionando(false)}
        aoMudar={carregar}
        aoAbrirMembro={(id) => setAberto(id)}
      />
      <FichaDoMembro clinica={clinica.id} nomeDaClinica={clinica.nome} usuarioId={aberto} adm={adm} aoFechar={() => setAberto(null)} aoMudar={carregar} />
    </Pagina>
  );
}

export default function TelaDaEquipe() {
  return <ComClinica>{(clinica) => <Equipe clinica={clinica} />}</ComClinica>;
}
