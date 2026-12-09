/**
 * ficha-do-membro.tsx — Equipe → clicar numa pessoa: o cadastro dela na
 * clínica (pedido de 09/12/2026).
 *
 * Técnico e administrativo veem nome, e-mail, CPF mascarado, celular e em
 * quantos pacientes ela está. Só o administrativo troca a função (profissional
 * e/ou cuidador), o vínculo e o conselho, e desliga. Os dados pessoais são da
 * pessoa: ela muda no app (Dados cadastrais). Técnico e administrativo são
 * definidos pela Nexxiva.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { CamposDaFuncao, escolhaDe } from '@/componentes/equipe/cadastro-de-membro';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { Botao } from '@/componentes/ui/botao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { dadosDoMembro, desligarMembro, mudarMembro, NOMES_FUNCAO, type DadosDoMembro } from '@/servidor/clinica';
import { esp } from '@/tema/tokens';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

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
  usuarioId,
  adm,
  aoFechar,
  aoMudar,
}: {
  clinica: string;
  usuarioId: string | null;
  adm: boolean;
  aoFechar: () => void;
  aoMudar: () => Promise<void>;
}) {
  const avisar = useAvisos();
  const [m, setM] = useState<DadosDoMembro | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<'cuidador' | 'profissional' | 'ambos'>('cuidador');
  const [vinculo, setVinculo] = useState<'clt' | 'pj'>('clt');
  const [conselho, setConselho] = useState({ sigla: 'COREN', uf: '', numero: '' });
  const [desligando, setDesligando] = useState(false);
  const [ocupado, setOcupado] = useState(false);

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
    return () => {
      vivo = false;
    };
  }, [clinica, usuarioId]);

  const atual = m && m.usuarioId === usuarioId ? m : null;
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
      await mudarMembro(clinica, atual.usuarioId, {
        profissional: escolha !== 'cuidador',
        cuidador: escolha !== 'profissional',
        vinculo,
        conselho: escolha !== 'cuidador' && conselho.numero.trim() ? { sigla: conselho.sigla.trim(), uf: conselho.uf.trim(), numero: conselho.numero.trim() } : null,
      });
      avisar(`Cadastro de ${atual.nome} atualizado. As equipes dos pacientes já seguem a função nova.`);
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

  const funcoes = atual ? (['tecnico', 'administrativo', 'profissional', 'cuidador'] as const).filter((f) => atual[f]) : [];

  return (
    <Gaveta
      aberta={usuarioId !== null}
      titulo={atual?.nome ?? 'Cadastro'}
      subtitulo={atual ? (atual.desligadoEm ? `Desligado em ${data(atual.desligadoEm)}` : `Na clínica desde ${data(atual.entrouEm)}`) : undefined}
      aoFechar={aoFechar}
      rodape={
        podeMudar && !soResponsavel ? (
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
                  <Etiqueta key={f} texto={f === 'profissional' ? 'Profissional (Responsável)' : NOMES_FUNCAO[f]} tom={f === 'tecnico' || f === 'administrativo' ? 'info' : 'neutra'} icone={null} />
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
          <Texto suave pequeno>
            Nome, e-mail e celular são da pessoa: ela muda no app Cuidado em Dia (Perfil → Dados cadastrais).
          </Texto>
          {soResponsavel ? (
            <Faixa tom="info" texto="Responsável técnico e administrativo são definidos pela Nexxiva (contato@nexxiva.com.br)." />
          ) : podeMudar ? (
            <CamposDaFuncao escolha={escolha} aoEscolher={setEscolha} vinculo={vinculo} aoVinculo={setVinculo} sigla={conselho.sigla} uf={conselho.uf} numero={conselho.numero} aoConselho={setConselho} />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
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
