/**
 * ficha-do-membro.tsx — Equipe → clicar numa pessoa: o cadastro dela na
 * clínica (pedido de 09/12/2026).
 *
 * Técnico e administrativo veem nome, e-mail, CPF mascarado, celular e em
 * quantos pacientes ela está. Só o administrativo troca a função (profissional
 * e/ou cuidador), o vínculo e o conselho, e desliga. Os dados pessoais são da
 * pessoa: ela muda no app (Dados cadastrais). Técnico e administrativo são
 * definidos pela Nexxiva. As especialidades (várias por pessoa, inclusive do
 * técnico e do administrativo) também são do administrativo (migração 20270311120000).
 * Conta criada pela clínica (no painel, na planilha ou pelo Console para o
 * técnico e o administrativo): técnico e administrativo mudam o telefone e o
 * endereço aqui (migração 20270126120000). Nas outras, só a pessoa muda.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { CamposDaFuncao, DadosDeAcesso, ENDERECO_VAZIO, escolhaDe } from '@/componentes/equipe/cadastro-de-membro';
import { CampoEspecialidades, faltaEscolher, type EscolhaDeEspecialidades } from '@/componentes/equipe/campo-especialidades';
import { CampoTelefone, CamposEndereco } from '@/componentes/paciente/aba-contatos';
import type { Endereco, Telefone } from '@/regras/campos/mascaras';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { dadosDoMembro, desligarMembro, mudarContatoDoMembro, mudarMembro, NOMES_FUNCAO, type DadosDoMembro } from '@/servidor/clinica';
import { gerarSenhaInicial, linkDePrimeiroAcesso, novaSenhaInicialDoMembro, type LinkDePrimeiroAcesso } from '@/servidor/contas';
import { avisoDeRetirada, definirEspecialidades, especialidadesDaEquipe } from '@/servidor/especialidades';
import { esp } from '@/tema/tokens';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
const TELEFONE_VAZIO: Telefone = { ddi: '55', numero: '', whatsapp: true };

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ minWidth: 150, flex: 1, gap: 2 }}>
      <Texto suave pequeno>
        {rotulo}
      </Texto>
      <Texto peso="medio">{valor}</Texto>
    </View>
  );
}

export function FichaDoMembro({
  clinica,
  nomeDaClinica,
  usuarioId,
  adm,
  podeMudarContato,
  aoFechar,
  aoMudar,
}: {
  clinica: string;
  nomeDaClinica: string;
  usuarioId: string | null;
  adm: boolean;
  /** Técnico ou administrativo: mudam telefone e endereço de conta criada pela clínica. */
  podeMudarContato: boolean;
  aoFechar: () => void;
  aoMudar: () => Promise<void>;
}) {
  const avisar = useAvisos();
  const [m, setM] = useState<DadosDoMembro | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<'cuidador' | 'profissional' | 'ambos'>('cuidador');
  const [vinculo, setVinculo] = useState<'clt' | 'pj'>('clt');
  const [conselho, setConselho] = useState({ sigla: 'COREN', uf: '', numero: '' });
  // Especialidades de quem está aberto (guardadas com o id, para não mostrar as de outra pessoa).
  // null = ainda não carregou (ou não deu para ler): o campo não aparece e nada é gravado por cima.
  const [espec, setEspec] = useState<{ id: string; valor: EscolhaDeEspecialidades; salvas: string[]; aguardando: string[]; lista: string[] } | null>(null);
  const [desligando, setDesligando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  // Nova senha inicial (acesso bloqueado ou sem o 1º acesso): 'pedir' mostra o campo; 'pronta' mostra os dados de acesso.
  const [senha, setSenha] = useState<{ etapa: 'pedir' | 'pronta'; valor: string; de: string } | null>(null);
  // Link de primeiro acesso do cuidador (24 horas), guardado com o id de quem está aberto.
  const [link, setLink] = useState<{ de: string; dados: LinkDePrimeiroAcesso } | null>(null);
  // Edição do telefone e do endereço (conta criada pela clínica), guardada com o id de quem está aberto.
  const [contato, setContato] = useState<{ de: string; telefone: Telefone; endereco: Endereco } | null>(null);

  useEffect(() => {
    if (!usuarioId) return;
    let vivo = true;
    dadosDoMembro(clinica, usuarioId).then(
      (d) => {
        if (!vivo) return;
        setM(d);
        setErro(null);
        setEscolha(escolhaDe(d));
        setVinculo(d.vinculoTrabalho ?? 'clt');
        setConselho({ sigla: d.conselho?.sigla || 'COREN', uf: d.conselho?.uf ?? '', numero: d.conselho?.numero ?? '' });
      },
      (e: unknown) => vivo && setErro(e instanceof Error ? e.message : String(e))
    );
    especialidadesDaEquipe(clinica).then(
      (r) => {
        // Pedida a retirada, o cadastro ainda a tem: ela sai da lista e aparece como esperando o Cuidador.
        const aguardando = r.retiradas[usuarioId] ?? [];
        const salvas = (r.membros[usuarioId] ?? []).filter((n) => !aguardando.includes(n));
        if (vivo) setEspec({ id: usuarioId, valor: { escolhidas: salvas, digitando: '' }, salvas, aguardando, lista: r.lista });
      },
      () => vivo && setEspec(null)
    );
    return () => {
      vivo = false;
    };
  }, [clinica, usuarioId]);

  const atual = m && m.usuarioId === usuarioId ? m : null;
  const especAtual = espec && espec.id === usuarioId ? espec : null;
  const ativo = !!atual && !atual.desligadoEm;
  const soResponsavel = !!atual && (atual.tecnico || atual.administrativo) && !atual.profissional && !atual.cuidador;
  const podeMudar = adm && ativo;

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

  const salvar = () =>
    executar(async () => {
      if (!atual) return;
      const falta = especAtual ? faltaEscolher(especAtual.valor) : null;
      if (falta) throw new Error(falta);
      let retirada = '';
      if (especAtual && especAtual.valor.escolhidas.join('|') !== especAtual.salvas.join('|')) {
        const esperando = await definirEspecialidades(clinica, atual.usuarioId, especAtual.valor.escolhidas);
        retirada = avisoDeRetirada(esperando.filter((n) => !especAtual.aguardando.includes(n)));
      }
      // Técnico e administrativo sem outra função: só as especialidades mudam aqui.
      if (!soResponsavel) {
        await mudarMembro(clinica, atual.usuarioId, {
          profissional: escolha !== 'cuidador',
          cuidador: escolha !== 'profissional',
          vinculo,
          conselho: escolha !== 'cuidador' && conselho.numero.trim() ? { sigla: conselho.sigla.trim(), uf: conselho.uf.trim(), numero: conselho.numero.trim() } : null,
        });
      }
      avisar(`Cadastro de ${atual.nome} atualizado.${soResponsavel ? '' : ' As equipes dos pacientes já seguem a função nova.'}${retirada}`);
      await aoMudar();
      aoFechar();
    });

  const desligar = () =>
    executar(async () => {
      if (!atual) return;
      await desligarMembro(clinica, atual.usuarioId);
      avisar(`${atual.nome} foi desligado da clínica.`);
      await aoMudar();
      aoFechar();
    });

  const criarSenha = () =>
    executar(async () => {
      if (!atual || !senha) return;
      await novaSenhaInicialDoMembro(clinica, atual.usuarioId, senha.valor);
      setSenha({ ...senha, etapa: 'pronta' });
      avisar(`Nova senha inicial criada para ${atual.nome}. O bloqueio saiu.`);
      await aoMudar();
    });
  const senhaAtual = senha && atual && senha.de === atual.usuarioId ? senha : null;
  // Cuidador ou profissional com conta criada pela clínica, sem o 1º acesso: link de primeiro acesso
  // (sem convite; migrações 20270207120000 e 20270209120000).
  const daEquipe = !!atual && (atual.cuidador || atual.profissional) && !atual.tecnico && !atual.administrativo;
  const podeLink = podeMudarContato && ativo && !!atual && daEquipe && atual.contaDaClinica && atual.acesso.senhaInicial;
  const linkAtual = link && atual && link.de === atual.usuarioId ? link.dados : null;
  const gerarLink = () =>
    executar(async () => {
      if (!atual) return;
      setLink({ de: atual.usuarioId, dados: await linkDePrimeiroAcesso(clinica, atual.usuarioId) });
      avisar(`Link de primeiro acesso criado para ${atual.nome}. Vale 7 dias; o link anterior deixou de valer.`);
    });
  const podeReiniciar = adm && ativo && !!atual && !atual.tecnico && !atual.administrativo && (atual.acesso.bloqueado || (atual.acesso.senhaInicial && !podeLink));
  const hora = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');

  const contatoAtual = contato && atual && contato.de === atual.usuarioId ? contato : null;
  const podeEditarContato = podeMudarContato && ativo && !!atual?.contaDaClinica;
  const salvarContato = () =>
    executar(async () => {
      if (!atual || !contatoAtual) return;
      await mudarContatoDoMembro(clinica, atual.usuarioId, contatoAtual.telefone, contatoAtual.endereco);
      avisar(`Telefone e endereço de ${atual.nome} atualizados.`);
      setContato(null);
      setM(await dadosDoMembro(clinica, atual.usuarioId));
    });

  const funcoes = atual ? (['tecnico', 'administrativo', 'profissional', 'cuidador'] as const).filter((f) => atual[f]) : [];

  return (
    <Gaveta
      aberta={usuarioId !== null}
      titulo={atual?.nome ?? 'Cadastro'}
      subtitulo={atual ? (atual.desligadoEm ? `Desligado em ${data(atual.desligadoEm)}` : `Na clínica desde ${data(atual.entrouEm)}`) : undefined}
      aoFechar={aoFechar}
      rodape={
        podeMudar && (!soResponsavel || especAtual) ? (
          <>
            {!atual?.tecnico && !atual?.administrativo && !desligando ? <Botao titulo="Desligar" icone="desligar" variante="secundario" onPress={() => setDesligando(true)} /> : null}
            <Botao titulo="Cancelar" variante="secundario" onPress={aoFechar} />
            <Botao titulo="Salvar" ocupado={ocupado} onPress={() => void salvar()} />
          </>
        ) : (
          <Botao titulo="Fechar" variante="secundario" onPress={aoFechar} />
        )
      }>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {!atual && !erro ? <Esqueleto linhas={6} /> : null}
      {atual ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3] }}>
            <Avatar nome={atual.nome} chave={atual.usuarioId} tamanho={48} />
            <View style={{ flex: 1, gap: esp[1] }}>
              <Titulo nivel={2}>{atual.nome}</Titulo>
              <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
                {funcoes.map((f) => (
                  <Etiqueta key={f} texto={f === 'profissional' ? 'Coordenador de Cuidados' : NOMES_FUNCAO[f]} tom={f === 'tecnico' || f === 'administrativo' ? 'info' : 'neutra'} icone={null} />
                ))}
              </View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
            <Dado rotulo="E-mail" valor={atual.email ?? '—'} />
            <Dado rotulo="Celular" valor={atual.celular ?? '—'} />
            <Dado rotulo="CPF" valor={atual.cpf ?? '—'} />
            <Dado rotulo="Pacientes em que está na equipe" valor={String(atual.pacientes)} />
          </View>
          {atual.endereco && !contatoAtual ? (
            <Dado rotulo="Endereço" valor={[atual.endereco.rua, atual.endereco.numero, atual.endereco.bairro, atual.endereco.cidade, atual.endereco.uf].filter(Boolean).join(', ')} />
          ) : null}
          {podeEditarContato ? (
            contatoAtual ? (
              <View style={{ gap: esp[3] }}>
                <CampoTelefone rotulo="Celular" valor={contatoAtual.telefone} aoMudar={(telefone) => setContato({ ...contatoAtual, telefone })} />
                <CamposEndereco titulo="Endereço" valor={contatoAtual.endereco} aoMudar={(endereco) => setContato({ ...contatoAtual, endereco })} />
                <View style={{ flexDirection: 'row', gap: esp[2] }}>
                  <Botao titulo="Cancelar" variante="secundario" pequeno onPress={() => setContato(null)} />
                  <Botao titulo="Salvar telefone e endereço" pequeno ocupado={ocupado} onPress={() => void salvarContato()} />
                </View>
              </View>
            ) : (
              <>
                <Texto suave pequeno>
                  Esta conta foi criada pela clínica: o técnico e o administrativo podem mudar o telefone e o endereço aqui. Nome e e-mail a pessoa muda no app.
                </Texto>
                <Botao
                  titulo="Mudar telefone e endereço"
                  variante="secundario"
                  onPress={() => setContato({ de: atual.usuarioId, telefone: atual.telefone ?? TELEFONE_VAZIO, endereco: atual.endereco ?? ENDERECO_VAZIO })}
                />
              </>
            )
          ) : (
            <Texto suave pequeno>
              Nome, e-mail e celular são da pessoa: ela muda no app Cuidado em Dia (Perfil → Dados cadastrais).
            </Texto>
          )}
          {senhaAtual?.etapa === 'pronta' ? null : atual.acesso.bloqueado ? (
            <Faixa tom="perigo" texto={`Acesso bloqueado por 5 tentativas de senha erradas. Libera sozinho às ${hora(atual.acesso.liberadoEm)}.`} />
          ) : atual.acesso.senhaInicial ? (
            <Faixa tom="info" texto="Ainda não fez o primeiro acesso (a senha inicial não foi trocada)." />
          ) : null}
          {podeLink && !linkAtual ? (
            <Botao titulo="Reenviar link de primeiro acesso" icone="convite" variante="secundario" ocupado={ocupado} onPress={() => void gerarLink()} />
          ) : null}
          {linkAtual && atual ? (
            <DadosDeAcesso
              nome={linkAtual.nome || atual.nome}
              email={linkAtual.email ?? atual.email ?? null}
              cpf={linkAtual.cpf}
              senha={null}
              nomeDaClinica={nomeDaClinica}
              telefone={linkAtual.telefone ?? atual.telefone ?? null}
              link={{ url: linkAtual.url, expiraEm: linkAtual.expiraEm }}
              emailEnviado={linkAtual.emailEnviado}
              profissional={atual.profissional}
            />
          ) : null}
          {podeReiniciar && !senhaAtual ? (
            <Botao titulo="Criar nova senha inicial" variante="secundario" onPress={() => setSenha({ etapa: 'pedir', valor: gerarSenhaInicial(), de: atual.usuarioId })} />
          ) : null}
          {senhaAtual?.etapa === 'pedir' ? (
            <View style={{ gap: esp[2] }}>
              <View style={{ flexDirection: 'row', gap: esp[2], alignItems: 'flex-end' }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Campo rotulo="Nova senha inicial" value={senhaAtual.valor} onChangeText={(valor) => setSenha({ ...senhaAtual, valor })} autoCapitalize="none" autoCorrect={false} />
                </View>
                <Botao titulo="Gerar outra" variante="secundario" pequeno onPress={() => setSenha({ ...senhaAtual, valor: gerarSenhaInicial() })} />
              </View>
              <Texto suave pequeno>
                A senha atual deixa de valer, o bloqueio sai e a pessoa sai dos aparelhos. No próximo acesso, ela escolhe a senha dela.
              </Texto>
              <View style={{ flexDirection: 'row', gap: esp[2] }}>
                <Botao titulo="Cancelar" variante="secundario" pequeno onPress={() => setSenha(null)} />
                <Botao titulo="Criar a senha" pequeno ocupado={ocupado} onPress={() => void criarSenha()} />
              </View>
            </View>
          ) : null}
          {senhaAtual?.etapa === 'pronta' ? (
            <DadosDeAcesso nome={atual.nome} email={atual.email ?? ''} cpf={null} senha={senhaAtual.valor} nomeDaClinica={nomeDaClinica} telefone={atual.telefone ?? null} />
          ) : null}
          {soResponsavel ? <Faixa tom="info" texto="Responsável técnico e administrativo são definidos pela Nexxiva (contato@nexxiva.com.br)." /> : null}
          {podeMudar && !soResponsavel ? (
            <CamposDaFuncao escolha={escolha} aoEscolher={setEscolha} vinculo={vinculo} aoVinculo={setVinculo} sigla={conselho.sigla} uf={conselho.uf} numero={conselho.numero} aoConselho={setConselho} />
          ) : null}
          {podeMudar && especAtual ? (
            <CampoEspecialidades valor={especAtual.valor} sugestoes={especAtual.lista} aguardando={especAtual.aguardando} aoMudar={(valor) => setEspec({ ...especAtual, valor })} />
          ) : null}
          {podeMudar ? null : soResponsavel ? (
            <Dado rotulo="Especialidades" valor={[...(especAtual?.salvas ?? []), ...(especAtual?.aguardando ?? [])].join(', ') || '—'} />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
              <Dado rotulo="Especialidades" valor={[...(especAtual?.salvas ?? []), ...(especAtual?.aguardando ?? [])].join(', ') || '—'} />
              <Dado rotulo="Vínculo de trabalho" valor={atual.vinculoTrabalho?.toUpperCase() ?? '—'} />
              <Dado rotulo="Conselho" valor={atual.conselho?.numero ? `${atual.conselho.sigla}-${atual.conselho.uf} ${atual.conselho.numero}` : '—'} />
            </View>
          )}
          {podeMudar && (atual.tecnico || atual.administrativo) && !soResponsavel ? (
            <Texto suave pequeno>
              As funções de responsável técnico e administrativo não mudam aqui (só pela Nexxiva).
            </Texto>
          ) : null}
          {desligando ? (
            <Faixa tom="atencao" texto={`${atual.nome} sai das equipes de todos os pacientes da clínica. A conta e os registros feitos continuam.`}>
              <View style={{ flexDirection: 'row', gap: esp[2] }}>
                <Botao titulo="Voltar" variante="secundario" pequeno onPress={() => setDesligando(false)} />
                <Botao titulo="Desligar" variante="perigo" pequeno ocupado={ocupado} onPress={() => void desligar()} />
              </View>
            </Faixa>
          ) : null}
        </>
      ) : null}
    </Gaveta>
  );
}
