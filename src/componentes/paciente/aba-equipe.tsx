/**
 * aba-equipe.tsx — página do paciente → Equipe (etapa 5, protótipo aprovado em 08/12/2026).
 *
 * Todos que abrem o paciente veem a equipe; só o responsável técnico muda.
 * Profissional entra como Corresponsável (monta o plano e registra); cuidador
 * entra como Cuidador (registra). Tirar da equipe não apaga nada do que a
 * pessoa registrou.
 * Gestão pela família (migração 20270109120000): o profissional entra como
 * Cuidador (registra; ajusta só os turnos) e a família segue com o plano.
 * Cadastro sem convite (migração 20270126120000): quem está só cadastrado na
 * Equipe aparece entre os disponíveis; ao entrar na equipe do paciente, o
 * convite é enviado e a pessoa fica como "convite enviado" até aceitar.
 * Tirar da equipe também tira da escala deste paciente dali para a frente
 * (migração 20270208120000): turnos de hoje que ainda não começaram e os
 * dias seguintes ficam com a vaga vazia; o que já passou fica como estava.
 */
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { useBuscaPorCpf } from '@/componentes/busca-por-cpf';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Icone } from '@/componentes/ui/icone';
import { DuasColunas } from '@/componentes/ui/pagina';
import { LinkTelefone } from '@/componentes/ui/telefone';
import { Texto } from '@/componentes/ui/texto';
import {
  adicionarAEquipe,
  convidarParaOPaciente,
  descricaoDaPessoa,
  equipeDoPaciente,
  especialidadesDaClinica,
  NOME_DO_PAPEL,
  tirarConviteDoPaciente,
  tirarDaEquipe,
  type ConvitePendente,
  type EquipeDoPaciente,
  type PessoaDaEquipe,
} from '@/servidor/paciente-clinico';
import { DadosDeAcesso } from '@/componentes/equipe/cadastro-de-membro';
import { dadosDeAcessoDaEquipe, type DadosDeAcessoDaPessoa } from '@/servidor/contas';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { nomeDoPaciente } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';
import { useFocusEffect } from 'expo-router';

/** Chave de quem pode entrar: membro pela conta, cadastrado/convidado pelo convite. */
const chaveDe = (p: PessoaDaEquipe) => (p.conviteId ? `c:${p.conviteId}` : `u:${p.usuarioId}`);

const AVISO_DA_SITUACAO = {
  membro: null,
  cadastrado: 'Recebe o convite ao entrar na equipe',
  convidado: 'Já tem convite da clínica; entra na equipe ao aceitar',
} as const;

function Linha({ p, acao, especialidade, gestaoFamilia }: { p: PessoaDaEquipe; acao?: React.ReactNode; especialidade?: string; gestaoFamilia?: boolean }) {
  const detalhe = [especialidade, descricaoDaPessoa(p)].filter(Boolean).join(' · ');
  const aviso = AVISO_DA_SITUACAO[p.situacao];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
      <Avatar nome={p.nome} chave={chaveDe(p)} />
      <View style={{ flex: 1, minWidth: 160 }}>
        <Texto peso="forte">{p.nome}</Texto>
        <Texto suave pequeno>
          {p.papel === 'responsavel'
            ? 'Monta o plano de cuidados e registra'
            : gestaoFamilia
              ? 'Registra atendimentos, doses, medições, ocorrências e plantões'
              : 'Registra doses, medições, ocorrências e plantões'}
          {detalhe ? ` · ${detalhe}` : ''}
        </Texto>
        {aviso ? (
          <Texto suave pequeno>
            {aviso}
          </Texto>
        ) : null}
        {p.telefone ? <LinkTelefone telefone={p.telefone} /> : null}
      </View>
      <Etiqueta texto={NOME_DO_PAPEL[p.papel]} tom={p.papel === 'responsavel' ? 'info' : 'neutra'} icone={null} />
      {acao}
    </View>
  );
}

export function AbaEquipe({ p, clinica, nomeDaClinica }: { p: PacienteDetalhado; clinica: string; nomeDaClinica: string }) {
  const c = useCores();
  const avisar = useAvisos();
  const [dados, setDados] = useState<EquipeDoPaciente | null>(null);
  const [especialidades, setEspecialidades] = useState<Record<string, string>>({});
  const gestaoFamilia = p.gestao === 'familia';
  const [erro, setErro] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [tirando, setTirando] = useState<PessoaDaEquipe | null>(null);
  const [tirandoConvite, setTirandoConvite] = useState<ConvitePendente | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Depois de "Adicionar N pessoas": uma tela de convite (dados de acesso) para cada pessoa, uma de cada vez.
  const [acessos, setAcessos] = useState<{ pessoa: PessoaDaEquipe; dados: DadosDeAcessoDaPessoa | null }[]>([]);
  const [vez, setVez] = useState(0);
  // Busca na lista de quem pode entrar: pelo nome (na tela) ou pelo CPF (o servidor diz quem é).
  const [busca, setBusca] = useState('');
  const peloCpf = useBuscaPorCpf(clinica, busca);

  const carregar = useCallback(async () => {
    try {
      const [equipe, porMembro] = await Promise.all([equipeDoPaciente(p.contrato), especialidadesDaClinica(clinica)]);
      setDados(equipe);
      setEspecialidades(porMembro);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [p.contrato, clinica]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );

  async function executar(f: () => Promise<void>) {
    setOcupado(true);
    try {
      await f();
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  const adicionar = () =>
    executar(async () => {
      const pessoas = escolhidos.map((k) => dados?.disponiveis.find((x) => chaveDe(x) === k)).filter((x): x is PessoaDaEquipe => !!x);
      const membros = escolhidos.filter((k) => k.startsWith('u:')).map((k) => k.slice(2));
      const convites = escolhidos.filter((k) => k.startsWith('c:')).map((k) => k.slice(2));
      const entraram = membros.length > 0 ? await adicionarAEquipe(p.contrato, membros) : 0;
      const convidados = convites.length > 0 ? await convidarParaOPaciente(p.contrato, convites) : { enviados: 0, somados: 0 };
      setAdicionando(false);
      setEscolhidos([]);
      const partes = [
        entraram > 0 ? (entraram === 1 ? '1 pessoa entrou na equipe do paciente' : `${entraram} pessoas entraram na equipe do paciente`) : null,
        convidados.enviados > 0 ? (convidados.enviados === 1 ? '1 convite enviado' : `${convidados.enviados} convites enviados`) : null,
        convidados.somados > 0 ? (convidados.somados === 1 ? '1 pessoa já convidada entra ao aceitar' : `${convidados.somados} pessoas já convidadas entram ao aceitar`) : null,
      ].filter(Boolean);
      avisar(`${partes.join('. ')}.`);
      // Os dados de acesso de cada pessoa (com nova senha inicial para quem ainda não fez o 1º acesso).
      let lidos: (DadosDeAcessoDaPessoa | null)[] = pessoas.map(() => null);
      try {
        lidos = await dadosDeAcessoDaEquipe(
          clinica,
          p.contrato,
          pessoas.map((x) => ({ convite: x.conviteId, usuario: x.conviteId ? null : x.usuarioId }))
        );
      } catch (e) {
        avisar(`Não foi possível buscar os dados de acesso: ${e instanceof Error ? e.message : String(e)}`, 'erro');
      }
      setVez(0);
      setAcessos(pessoas.map((pessoa, i) => ({ pessoa, dados: lidos[i] ?? null })));
      await carregar();
    });

  const tirarConvite = (x: ConvitePendente) =>
    executar(async () => {
      await tirarConviteDoPaciente(p.contrato, x.conviteId);
      setTirandoConvite(null);
      avisar(`${x.nome} não entra mais na equipe deste paciente ao aceitar. O convite segue valendo para a clínica.`);
      await carregar();
    });

  const tirar = (x: PessoaDaEquipe) =>
    executar(async () => {
      await tirarDaEquipe(p.contrato, x.usuarioId);
      setTirando(null);
      avisar(`${x.nome} saiu da equipe e da escala deste paciente. Os registros dela continuam.`);
      await carregar();
    });

  if (!dados) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={4} />}</Cartao>;
  const termo = busca.trim().toLowerCase();
  const visiveis = dados.disponiveis.filter((x) =>
    !termo
      ? true
      : peloCpf.ehCpf
        ? !!peloCpf.achados && ((!!x.usuarioId && peloCpf.achados.usuarios.includes(x.usuarioId)) || (!!x.conviteId && peloCpf.achados.convites.includes(x.conviteId)))
        : x.nome.toLowerCase().includes(termo)
  );
  const comecou = p.estado === 'ativo' || p.estado === 'em_aviso';

  return (
    <>
      <DuasColunas
        principal={
          <Cartao
            titulo="Equipe do paciente"
            acao={dados.podeMudar ? <Botao titulo="Adicionar" icone="mais" variante="secundario" pequeno onPress={() => setAdicionando(true)} /> : null}>
            {!comecou ? <Faixa tom="info" texto="A equipe é montada depois que o contrato começa (quando o familiar indicado ou o titular aceita)." /> : null}
            {comecou && dados.equipe.length === 0 && dados.pendentes.length === 0 ? (
              <EstadoVazio
                icone="pessoas"
                titulo="Ninguém da clínica na equipe ainda"
                texto={dados.podeMudar ? 'Use "Adicionar" para escolher os profissionais e cuidadores que vão atender.' : 'O responsável técnico monta a equipe.'}
              />
            ) : null}
            {dados.equipe.map((x) =>
              tirando?.usuarioId === x.usuarioId ? (
                <Faixa key={x.usuarioId} tom="atencao" texto={`Tirar ${x.nome} da equipe? Ela deixa de ver o paciente no app e sai da escala dele a partir de agora (as vagas dela ficam vazias). Nada do que registrou é apagado.`}>
                  <View style={{ flexDirection: 'row', gap: esp[2] }}>
                    <Botao titulo="Voltar" variante="secundario" pequeno onPress={() => setTirando(null)} />
                    <Botao titulo="Tirar da equipe" variante="perigo" pequeno ocupado={ocupado} onPress={() => void tirar(x)} />
                  </View>
                </Faixa>
              ) : (
                <Linha
                  key={x.usuarioId}
                  p={x}
                  especialidade={especialidades[x.usuarioId]}
                  gestaoFamilia={gestaoFamilia}
                  acao={dados.podeMudar ? <Botao titulo="Tirar" variante="discreto" pequeno onPress={() => setTirando(x)} /> : undefined}
                />
              )
            )}
            {dados.pendentes.length > 0 ? (
              <>
                <Texto peso="forte">Convite enviado, aguardando aceite</Texto>
                {dados.pendentes.map((x) =>
                  tirandoConvite?.conviteId === x.conviteId ? (
                    <Faixa
                      key={x.conviteId}
                      tom="atencao"
                      texto={`Tirar ${x.nome} da equipe deste paciente? O convite da clínica continua valendo; para cancelar de vez, o administrativo usa Equipe (menu).`}>
                      <View style={{ flexDirection: 'row', gap: esp[2] }}>
                        <Botao titulo="Voltar" variante="secundario" pequeno onPress={() => setTirandoConvite(null)} />
                        <Botao titulo="Tirar da equipe" variante="perigo" pequeno ocupado={ocupado} onPress={() => void tirarConvite(x)} />
                      </View>
                    </Faixa>
                  ) : (
                    <View key={x.conviteId} style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
                      <Avatar nome={x.nome} chave={`c:${x.conviteId}`} />
                      <View style={{ flex: 1, minWidth: 160 }}>
                        <Texto peso="forte">{x.nome}</Texto>
                        <Texto suave pequeno>
                          Entra na equipe quando aceitar o convite (no app ou no painel)
                        </Texto>
                      </View>
                      <Etiqueta texto="Convite enviado" tom="atencao" icone={null} />
                      {dados.podeMudar ? <Botao titulo="Tirar" variante="discreto" pequeno onPress={() => setTirandoConvite(x)} /> : null}
                    </View>
                  )
                )}
              </>
            ) : null}
          </Cartao>
        }
        lateral={
          <Cartao titulo="Como funciona" gap={esp[2]}>
            {[
              'Quem monta a equipe é o responsável técnico.',
              ...(gestaoFamilia
                ? [
                    'Gestão pela família: a família continua montando o plano de cuidados pelo app.',
                    'Profissional entra como Cuidador: registra os atendimentos e ajusta os turnos (escala dos cuidadores).',
                    'Cuidador registra doses, medições, ocorrências e plantões.',
                  ]
                : [
                    'Profissional entra como Corresponsável: monta e muda o plano de cuidados e registra.',
                    'Cuidador registra doses, medições, ocorrências e plantões.',
                  ]),
              'Quem está só cadastrado na Equipe recebe o convite quando entra na equipe de um paciente.',
              'Todos usam o app Cuidado em Dia no celular, como hoje.',
              'Tirar da equipe tira a pessoa da escala deste paciente a partir daquele momento e não apaga nada do que ela registrou.',
            ].map((t) => (
              <View key={t} style={{ flexDirection: 'row', gap: esp[2] }}>
                <Icone nome="ok" cor={c.sucesso} tamanho={17} />
                <Texto estilo={{ flex: 1 }}>{t}</Texto>
              </View>
            ))}
          </Cartao>
        }
      />

      <Gaveta
        aberta={adicionando}
        titulo="Adicionar à equipe"
        subtitulo={nomeDoPaciente(p)}
        aoFechar={() => {
          setAdicionando(false);
          setEscolhidos([]);
          setBusca('');
        }}
        rodape={
          <>
            <Botao titulo="Cancelar" variante="secundario" onPress={() => setAdicionando(false)} />
            <Botao
              titulo={escolhidos.length === 0 ? 'Adicionar' : escolhidos.length === 1 ? 'Adicionar 1 pessoa' : `Adicionar ${escolhidos.length} pessoas`}
              ocupado={ocupado}
              desabilitado={escolhidos.length === 0}
              onPress={() => void adicionar()}
            />
          </>
        }>
        <Texto suave>
          Profissionais e cuidadores da clínica que ainda não estão na equipe deste paciente. Quem está só cadastrado recebe o convite agora.
        </Texto>
        <Campo
          icone="busca"
          placeholder="Buscar por nome ou CPF"
          value={busca}
          onChangeText={setBusca}
          ajuda={peloCpf.carregando ? 'Buscando o CPF...' : (peloCpf.aviso ?? undefined)}
        />
        {dados.disponiveis.length === 0 ? (
          <EstadoVazio
            icone="pessoas"
            titulo="Ninguém disponível"
            texto="Aqui aparecem os profissionais e cuidadores da clínica (membros e cadastrados) que ainda não estão na equipe deste paciente. O administrativo cadastra em Equipe (menu)."
          />
        ) : null}
        {visiveis.length === 0 && busca.trim() && !peloCpf.aviso && !peloCpf.carregando ? (
          <Texto suave>
            {peloCpf.achados?.usuarios.some((u) => dados.equipe.some((x) => x.usuarioId === u))
              ? 'Esta pessoa já está na equipe do paciente.'
              : peloCpf.ehCpf
                ? 'Nenhum profissional ou cuidador disponível com este CPF. O administrativo cadastra em Equipe (menu).'
                : 'Ninguém disponível com esta busca.'}
          </Texto>
        ) : null}
        {visiveis.map((x) => {
          const chave = chaveDe(x);
          const marcado = escolhidos.includes(chave);
          return (
            <Pressable
              key={chave}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: marcado }}
              onPress={() => setEscolhidos((l) => (marcado ? l.filter((i) => i !== chave) : [...l, chave]))}
              style={{
                borderWidth: 1,
                borderColor: marcado ? c.destaque : c.borda,
                backgroundColor: marcado ? c.destaqueSuave : c.superficie,
                borderRadius: raio.m,
                padding: esp[3],
              }}>
              <Linha p={x} especialidade={x.usuarioId ? especialidades[x.usuarioId] : undefined} acao={<Icone nome={marcado ? 'ok' : 'mais'} cor={marcado ? c.destaque : c.textoSuave} />} />
            </Pressable>
          );
        })}
        <Texto suave pequeno>
          Membro vê o paciente no app na próxima vez que abrir; quem recebeu convite, depois de aceitar. O papel vem da função na clínica.
        </Texto>
      </Gaveta>

      {acessos.length > 0 ? <TelaDeConvite atual={acessos[Math.min(vez, acessos.length - 1)]} vez={Math.min(vez, acessos.length - 1)} total={acessos.length} nomeDaClinica={nomeDaClinica} aoSeguir={() => (vez + 1 < acessos.length ? setVez(vez + 1) : (setAcessos([]), setVez(0)))} /> : null}
    </>
  );
}

/** A tela de convite de uma pessoa (igual à de "Adicionar membro"), com "Próxima pessoa" quando há mais de uma. */
function TelaDeConvite({
  atual,
  vez,
  total,
  nomeDaClinica,
  aoSeguir,
}: {
  atual: { pessoa: PessoaDaEquipe; dados: DadosDeAcessoDaPessoa | null };
  vez: number;
  total: number;
  nomeDaClinica: string;
  aoSeguir: () => void;
}) {
  const { pessoa, dados } = atual;
  const nome = dados?.nome || pessoa.nome;
  const ultima = vez + 1 >= total;
  const membro = pessoa.situacao === 'membro';
  return (
    <Gaveta
      aberta
      titulo={membro ? 'Entrou na equipe' : 'Convite enviado'}
      subtitulo={total > 1 ? `${nome} · ${vez + 1} de ${total}` : nome}
      aoFechar={aoSeguir}
      rodape={<Botao titulo={ultima ? 'Concluir' : 'Próxima pessoa'} onPress={aoSeguir} />}>
      <Faixa
        tom="sucesso"
        texto={
          membro
            ? `${nome} entrou na equipe do paciente. Avise a pessoa.`
            : `${nome} recebeu o convite da clínica. Ao aceitar, entra na equipe do paciente. Envie os dados de acesso.`
        }
      />
      {!dados ? (
        <Faixa tom="atencao" texto="Não foi possível buscar os dados de acesso desta pessoa. Ela pode entrar com o CPF e a senha que já tem." />
      ) : !dados.ok ? (
        <Faixa tom="atencao" texto={dados.motivo ?? 'Não foi possível buscar os dados de acesso desta pessoa.'} />
      ) : !dados.temConta ? (
        <Faixa tom="info" texto="Esta pessoa ainda não tem conta no Cuidado em Dia: ela cria a conta no app com o CPF e aceita o convite." />
      ) : (
        <DadosDeAcesso
          key={`${pessoa.conviteId ?? pessoa.usuarioId}`}
          nome={nome}
          email={dados.email}
          cpf={dados.cpf}
          senha={dados.senha}
          nomeDaClinica={nomeDaClinica}
          telefone={dados.telefone}
          momento={membro ? 'membro' : 'convite'}
        />
      )}
    </Gaveta>
  );
}
