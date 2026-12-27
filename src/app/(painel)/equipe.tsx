/**
 * equipe.tsx — membros da clínica e convites (ajustes de 09/12/2026).
 *
 * Técnico e administrativo veem a equipe, com filtro por função e a lista
 * separada por função. Clicar numa pessoa abre o cadastro dela (o
 * administrativo troca a função, o vínculo e o conselho, e desliga). Só o
 * administrativo adiciona membros, um a um (pelo CPF) ou por planilha.
 * Adicionar agora é só cadastrar (16/12/2026): quem não tem conta ganha a
 * conta com senha inicial, e o convite sai quando o responsável técnico põe a
 * pessoa na equipe de um paciente. Até lá, ela fica em "Cadastrados". Técnico e
 * administrativo são trocados só pela Nexxiva. Desligar não apaga nada.
 * Acesso no cadastro (migração 20270209120000): cuidador e profissional já
 * entram na clínica no cadastro, sem convite e sem senha no painel; cada
 * pessoa mostra a situação do acesso ao app (link enviado, link vencido, já
 * entrou, sem o app no celular). O filtro "Sem acesso ao app" junta quem
 * ainda não entrou; o link é reenviado pela ficha da pessoa.
 * Busca por nome, CPF ou especialidade (27/12/2026, migração 20270311120000):
 * nome e especialidade são filtrados na tela, sem diferença de acento; o CPF é
 * procurado no servidor.
 */
import { useBuscaPorCpf } from '@/componentes/busca-por-cpf';
import { Campo } from '@/componentes/ui/campo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { CadastroDeMembro } from '@/componentes/equipe/cadastro-de-membro';
import { FichaDoMembro } from '@/componentes/equipe/ficha-do-membro';
import { ImportarPlanilha } from '@/componentes/equipe/importar-planilha';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { Pagina } from '@/componentes/ui/pagina';
import { normalizar } from '@/componentes/ui/selecao-digitavel';
import { Texto } from '@/componentes/ui/texto';
import {
  acessosDaEquipe,
  cancelarConvite,
  equipeDaClinica,
  type AcessoDaPessoa,
  NOMES_FUNCAO,
  type CadastroNaEquipe,
  type ConviteDaClinica,
  type Membro,
  type MinhaClinica,
} from '@/servidor/clinica';
import { especialidadesDaEquipe, SEM_ESPECIALIDADES, type EspecialidadesDaEquipe } from '@/servidor/especialidades';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Visao = 'ativos' | 'sem_acesso' | 'cadastros' | 'convites' | 'desligados';
type Funcao = 'cuidador' | 'profissional' | 'tecnico' | 'administrativo';
const ORDEM: Funcao[] = ['tecnico', 'administrativo', 'profissional', 'cuidador'];
const ROTULO: Record<Funcao, string> = {
  cuidador: 'Cuidadores',
  profissional: 'Coordenadores de Cuidados',
  tecnico: 'Responsável técnico',
  administrativo: 'Responsável administrativo',
};
const NOME_CURTO: Record<string, string> = { ...NOMES_FUNCAO, profissional: 'Coordenador de Cuidados' };

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

/** Ainda não entrou no app: link pendente (conta da clínica) ou sem o app no celular. */
const semAcesso = (a: AcessoDaPessoa | undefined) => !!a && (a.situacao !== 'pronto' || !a.temApp);

/** A etiqueta do acesso ao app (migração 20270209120000). */
function etiquetaDoAcesso(a: AcessoDaPessoa): { texto: string; tom: 'sucesso' | 'info' | 'atencao' | 'perigo' | 'neutra' } {
  if (a.situacao === 'link_enviado') {
    const quando = a.emailEnviadoEm ?? a.linkCriadoEm;
    return { texto: `Link enviado${quando ? ` em ${data(quando)}` : ''}`, tom: 'info' };
  }
  if (a.situacao === 'link_vencido') return { texto: 'Link venceu', tom: 'perigo' };
  if (a.situacao === 'sem_link') return { texto: 'Sem link de acesso', tom: 'atencao' };
  return a.temApp ? { texto: 'Já entrou no app', tom: 'sucesso' } : { texto: 'Sem o app no celular', tom: 'neutra' };
}

function LinhaDoMembro({ m, acesso, especialidades, aoAbrir }: { m: Membro; acesso?: AcessoDaPessoa; especialidades: string[]; aoAbrir: () => void }) {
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
        {especialidades.length > 0 ? <Texto pequeno>{especialidades.join(' · ')}</Texto> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
        {funcoes.map((f) => (
          <Etiqueta key={f} texto={NOME_CURTO[f]} tom={f === 'tecnico' || f === 'administrativo' ? 'info' : 'neutra'} icone={null} />
        ))}
        {m.vinculoTrabalho ? <Etiqueta texto={m.vinculoTrabalho.toUpperCase()} tom="neutra" icone={null} /> : null}
        {acesso && !m.desligadoEm ? <Etiqueta texto={etiquetaDoAcesso(acesso).texto} tom={etiquetaDoAcesso(acesso).tom} icone={null} /> : null}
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
          {v.pacientes > 0 ? ` · ${v.pacientes === 1 ? '1 paciente' : `${v.pacientes} pacientes`} esperando` : ''}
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

function LinhaDoCadastro({ v, podeCancelar, aoCancelar }: { v: CadastroNaEquipe; podeCancelar: boolean; aoCancelar: () => void }) {
  const c = useCores();
  const [confirmando, setConfirmando] = useState(false);
  return (
    <View style={{ paddingVertical: esp[3], paddingHorizontal: esp[5], borderTopWidth: 1, borderTopColor: c.borda, gap: esp[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
        <Avatar nome={v.nome} chave={v.id} />
        <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
          <Texto peso="forte">{v.nome}</Texto>
          <Texto suave pequeno>
            Cadastrado em {data(v.criadoEm)}
            {v.conselho?.numero ? ` · ${v.conselho.sigla}-${v.conselho.uf} ${v.conselho.numero}` : ''}
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
          {v.funcoes.map((f) => (
            <Etiqueta key={f} texto={NOME_CURTO[f] ?? f} tom="neutra" icone={null} />
          ))}
          {v.vinculoTrabalho ? <Etiqueta texto={v.vinculoTrabalho.toUpperCase()} tom="neutra" icone={null} /> : null}
          <Etiqueta texto="Aguardando paciente" tom="info" />
        </View>
        {podeCancelar && !confirmando ? <Botao titulo="Cancelar cadastro" variante="discreto" pequeno onPress={() => setConfirmando(true)} /> : null}
      </View>
      {confirmando ? (
        <Faixa tom="atencao" texto={`Cancelar o cadastro de ${v.nome} na equipe? A conta no Cuidado em Dia continua existindo; só deixa de aparecer para a clínica.`}>
          <View style={{ flexDirection: 'row', gap: esp[2] }}>
            <Botao titulo="Voltar" variante="secundario" pequeno onPress={() => setConfirmando(false)} />
            <Botao titulo="Cancelar cadastro" variante="perigo" pequeno onPress={aoCancelar} />
          </View>
        </Faixa>
      ) : null}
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
  const [cadastros, setCadastros] = useState<CadastroNaEquipe[]>([]);
  const [acessos, setAcessos] = useState<Map<string, AcessoDaPessoa>>(new Map());
  const [especialidades, setEspecialidades] = useState<EspecialidadesDaEquipe>(SEM_ESPECIALIDADES);
  const [importando, setImportando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [visao, setVisao] = useState<Visao>('ativos');
  const [funcao, setFuncao] = useState<'todas' | Funcao>('todas');
  // Busca por nome ou especialidade (na tela) ou por CPF (o servidor diz quem tem o CPF).
  const [busca, setBusca] = useState('');
  const peloCpf = useBuscaPorCpf(clinica.id, busca);

  const carregar = useCallback(async () => {
    try {
      const [r, a, e] = await Promise.all([
        equipeDaClinica(clinica.id),
        // Servidor sem a migração 20270209120000: a lista aparece sem a situação do acesso.
        acessosDaEquipe(clinica.id).catch(() => new Map<string, AcessoDaPessoa>()),
        // Servidor sem a migração 20270311120000: a lista aparece sem as especialidades.
        especialidadesDaEquipe(clinica.id).catch(() => SEM_ESPECIALIDADES),
      ]);
      setMembros(r.membros);
      setConvites(r.convites);
      setCadastros(r.cadastros);
      setAcessos(a);
      setEspecialidades(e);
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

  const termo = normalizar(busca);
  const passaBusca = (nome: string, ids: { usuario?: string; convite?: string }) =>
    !termo ||
    (peloCpf.ehCpf
      ? !!peloCpf.achados && ((!!ids.usuario && peloCpf.achados.usuarios.includes(ids.usuario)) || (!!ids.convite && peloCpf.achados.convites.includes(ids.convite)))
      : [nome, ...(ids.usuario ? (especialidades.membros[ids.usuario] ?? []) : [])].some((t) => normalizar(t).includes(termo)));
  const achados = (membros ?? []).filter((m) => passaBusca(m.nome, { usuario: m.usuarioId }));
  const ativos = achados.filter((m) => !m.desligadoEm);
  const desligados = achados.filter((m) => m.desligadoEm);
  const convitesAchados = convites.filter((v) => passaBusca(v.rotulo, { convite: v.id }));
  const cadastrosAchados = cadastros.filter((v) => passaBusca(v.nome, { convite: v.id }));
  const pendentes = ativos.filter((m) => semAcesso(acessos.get(m.usuarioId)));
  const daVisao = visao === 'ativos' ? ativos : visao === 'sem_acesso' ? pendentes : desligados;
  const temFuncao = (m: Membro, f: Funcao) => m[f];
  const convitesVisiveis = convitesAchados.filter((v) => funcao === 'todas' || v.funcoes.includes(funcao));
  const cadastrosVisiveis = cadastrosAchados.filter((v) => funcao === 'todas' || v.funcoes.includes(funcao));
  const contarLista = (l: { funcoes: string[] }[], f: 'todas' | Funcao) => (f === 'todas' ? l.length : l.filter((v) => v.funcoes.includes(f)).length);
  const contar = (f: 'todas' | Funcao) =>
    visao === 'convites'
      ? contarLista(convitesAchados, f)
      : visao === 'cadastros'
        ? contarLista(cadastrosAchados, f)
        : f === 'todas'
          ? daVisao.length
          : daVisao.filter((m) => temFuncao(m, f)).length;
  const cancelar = (id: string, msg: string) =>
    void cancelarConvite(id).then(
      () => {
        avisar(msg);
        return carregar();
      },
      (e: unknown) => avisar(e instanceof Error ? e.message : String(e), 'erro')
    );
  // Cada pessoa aparece no grupo de cada função que ela tem.
  const grupos = ORDEM.filter((f) => funcao === 'todas' || funcao === f)
    .map((f) => ({ f, lista: daVisao.filter((m) => temFuncao(m, f)) }))
    .filter((g) => g.lista.length > 0);
  const podeAdicionar = adm && clinica.situacao === 'ativa' && clinica.cobranca !== 'somente_leitura';

  return (
    <Pagina
      titulo="Equipe da clínica"
      subtitulo={
        adm
          ? 'Cadastre coordenadores de cuidados e cuidadores pelo CPF ou por planilha. Eles já entram na clínica e recebem por e-mail o link para criar a senha do app.'
          : 'Clique numa pessoa para ver o cadastro e reenviar o link de acesso ao app. Quem cuida de quem é a tela Escalas.'
      }
      acoes={
        podeAdicionar ? (
          <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
            <Botao titulo="Importar planilha" icone="enviar" variante="secundario" onPress={() => setImportando(true)} />
            <Botao titulo="Adicionar membro" icone="mais" onPress={() => setAdicionando(true)} />
          </View>
        ) : null
      }>
      {adm && clinica.situacao !== 'ativa' ? <Faixa tom="info" texto="Adicionar membros fica liberado quando a Nexxiva ativar a clínica." /> : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Cartao semRespiro gap={0}>
        <View style={{ padding: esp[4], paddingHorizontal: esp[5], gap: esp[3] }}>
          <Filtros
            opcoes={[
              { rotulo: 'Ativos', valor: 'ativos' as const, contagem: ativos.length },
              ...(acessos.size > 0 ? [{ rotulo: 'Sem acesso ao app', valor: 'sem_acesso' as const, contagem: pendentes.length }] : []),
              // Desde a migração 20270209120000 ninguém novo fica aqui; a aba some quando esvazia.
              ...(cadastros.length > 0 ? [{ rotulo: 'Cadastrados (aguardando paciente)', valor: 'cadastros' as const, contagem: cadastrosAchados.length }] : []),
              { rotulo: 'Convites enviados', valor: 'convites' as const, contagem: convitesAchados.length },
              { rotulo: 'Desligados', valor: 'desligados' as const, contagem: desligados.length },
            ]}
            valor={visao}
            aoEscolher={setVisao}
          />
          <Filtros
            opcoes={[
              { rotulo: 'Todas as funções', valor: 'todas' as const, contagem: contar('todas') },
              { rotulo: 'Cuidador', valor: 'cuidador' as const, contagem: contar('cuidador') },
              { rotulo: 'Coordenador de Cuidados', valor: 'profissional' as const, contagem: contar('profissional') },
              { rotulo: 'Responsável técnico', valor: 'tecnico' as const, contagem: contar('tecnico') },
              { rotulo: 'Administrativo', valor: 'administrativo' as const, contagem: contar('administrativo') },
            ]}
            valor={funcao}
            aoEscolher={setFuncao}
          />
          <View style={{ maxWidth: 360 }}>
            <Campo
              icone="busca"
              placeholder="Buscar por nome, CPF ou especialidade"
              value={busca}
              onChangeText={setBusca}
              ajuda={peloCpf.carregando ? 'Buscando o CPF...' : (peloCpf.aviso ?? undefined)}
            />
          </View>
        </View>
        {membros === null ? (
          <View style={{ padding: esp[5] }}>
            <Esqueleto linhas={4} />
          </View>
        ) : visao === 'cadastros' ? (
          cadastrosVisiveis.length === 0 ? (
            <EstadoVazio
              icone="pessoas"
              titulo="Ninguém aguardando paciente"
              texto={podeAdicionar ? 'Use "Adicionar membro" ou "Importar planilha" para cadastrar coordenadores de cuidados e cuidadores.' : undefined}
            />
          ) : (
            cadastrosVisiveis.map((v) => <LinhaDoCadastro key={v.id} v={v} podeCancelar={adm} aoCancelar={() => cancelar(v.id, 'Cadastro cancelado.')} />)
          )
        ) : visao === 'convites' ? (
          convitesVisiveis.length === 0 ? (
            <EstadoVazio icone="convite" titulo="Nenhum convite enviado em aberto" texto="Cuidadores e coordenadores de cuidados entram sem convite. Convite só existe para o responsável técnico e o administrativo (feitos pela Nexxiva)." />
          ) : (
            convitesVisiveis.map((v) => <LinhaDoConvite key={v.id} v={v} podeCancelar={adm} aoCancelar={() => cancelar(v.id, 'Convite cancelado.')} />)
          )
        ) : grupos.length === 0 ? (
          <EstadoVazio
            icone="pessoas"
            titulo={termo ? 'Ninguém encontrado nesta busca' : visao === 'ativos' ? 'Ninguém com esta função' : visao === 'sem_acesso' ? 'Todos já entraram no app' : 'Ninguém desligado'}
          />
        ) : (
          grupos.map((g) => (
            <Grupo key={g.f} titulo={ROTULO[g.f]} quantos={g.lista.length}>
              {g.lista.map((m) => (
                <LinhaDoMembro key={`${g.f}-${m.usuarioId}`} m={m} acesso={acessos.get(m.usuarioId)} especialidades={especialidades.membros[m.usuarioId] ?? []} aoAbrir={() => setAberto(m.usuarioId)} />
              ))}
            </Grupo>
          ))
        )}
      </Cartao>

      <CadastroDeMembro
        clinica={clinica.id}
        nomeDaClinica={clinica.nome}
        especialidadesDaClinica={especialidades.lista}
        aberta={adicionando}
        aoFechar={() => setAdicionando(false)}
        aoMudar={carregar}
        aoAbrirMembro={(id) => setAberto(id)}
      />
      <ImportarPlanilha clinica={clinica.id} nomeDaClinica={clinica.nome} aberta={importando} aoFechar={() => setImportando(false)} aoMudar={carregar} />
      <FichaDoMembro clinica={clinica.id} nomeDaClinica={clinica.nome} usuarioId={aberto} adm={adm} podeMudarContato={adm || clinica.tecnico} aoFechar={() => setAberto(null)} aoMudar={carregar} />
    </Pagina>
  );
}

export default function TelaDaEquipe() {
  return <ComClinica>{(clinica) => <Equipe clinica={clinica} />}</ComClinica>;
}
