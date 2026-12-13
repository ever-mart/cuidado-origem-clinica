/**
 * aba-equipe.tsx — página do paciente → Equipe (etapa 5, protótipo aprovado em 08/12/2026).
 *
 * Todos que abrem o paciente veem a equipe; só o responsável técnico muda.
 * Profissional entra como Corresponsável (monta o plano e registra); cuidador
 * entra como Cuidador (registra). Tirar da equipe não apaga nada do que a
 * pessoa registrou.
 * Gestão pela família (migração 20270109120000): o profissional entra como
 * Cuidador (registra; ajusta só os turnos) e a família segue com o plano.
 */
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Avatar } from '@/componentes/ui/avatar';
import { cpfValido } from '@/componentes/cpf-do-familiar';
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
  descricaoDaPessoa,
  equipeDoPaciente,
  especialidadesDaClinica,
  NOME_DO_PAPEL,
  tirarDaEquipe,
  type EquipeDoPaciente,
  type PessoaDaEquipe,
} from '@/servidor/paciente-clinico';
import { pessoaNaClinica } from '@/servidor/contas';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { nomeDoPaciente } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';
import { useFocusEffect } from 'expo-router';

function Linha({ p, acao, especialidade, gestaoFamilia }: { p: PessoaDaEquipe; acao?: React.ReactNode; especialidade?: string; gestaoFamilia?: boolean }) {
  const detalhe = [especialidade, descricaoDaPessoa(p)].filter(Boolean).join(' · ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], flexWrap: 'wrap' }}>
      <Avatar nome={p.nome} chave={p.usuarioId} />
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
        {p.telefone ? <LinkTelefone telefone={p.telefone} /> : null}
      </View>
      <Etiqueta texto={NOME_DO_PAPEL[p.papel]} tom={p.papel === 'responsavel' ? 'info' : 'neutra'} icone={null} />
      {acao}
    </View>
  );
}

export function AbaEquipe({ p, clinica }: { p: PacienteDetalhado; clinica: string }) {
  const c = useCores();
  const avisar = useAvisos();
  const [dados, setDados] = useState<EquipeDoPaciente | null>(null);
  const [especialidades, setEspecialidades] = useState<Record<string, string>>({});
  const gestaoFamilia = p.gestao === 'familia';
  const [erro, setErro] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [tirando, setTirando] = useState<PessoaDaEquipe | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Busca na lista de quem pode entrar: pelo nome (na tela) ou pelo CPF (o servidor diz quem é).
  const [busca, setBusca] = useState('');
  const [peloCpf, setPeloCpf] = useState<{ cpf: string; usuarioId: string | null; aviso: string | null } | null>(null);

  async function buscarCpf(texto: string) {
    const d = texto.replace(/\D/g, '');
    try {
      const r = await pessoaNaClinica(clinica, d);
      setPeloCpf(
        r.existe && r.membro
          ? { cpf: d, usuarioId: r.usuarioId, aviso: null }
          : { cpf: d, usuarioId: null, aviso: r.existe ? 'Este CPF não é da clínica. O administrativo adiciona em Equipe (menu).' : 'Nenhuma conta com este CPF.' }
      );
    } catch (e) {
      setPeloCpf({ cpf: d, usuarioId: null, aviso: e instanceof Error ? e.message : String(e) });
    }
  }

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
      const n = await adicionarAEquipe(p.contrato, escolhidos);
      setAdicionando(false);
      setEscolhidos([]);
      avisar(n === 1 ? '1 pessoa entrou na equipe do paciente.' : `${n} pessoas entraram na equipe do paciente.`);
      await carregar();
    });

  const tirar = (x: PessoaDaEquipe) =>
    executar(async () => {
      await tirarDaEquipe(p.contrato, x.usuarioId);
      setTirando(null);
      avisar(`${x.nome} saiu da equipe. Os registros dela continuam.`);
      await carregar();
    });

  if (!dados) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={4} />}</Cartao>;
  const termo = busca.trim().toLowerCase();
  const visiveis = dados.disponiveis.filter((x) =>
    peloCpf ? x.usuarioId === peloCpf.usuarioId : !termo || /^[\d.\-\s]+$/.test(termo) || x.nome.toLowerCase().includes(termo)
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
            {comecou && dados.equipe.length === 0 ? (
              <EstadoVazio
                icone="pessoas"
                titulo="Ninguém da clínica na equipe ainda"
                texto={dados.podeMudar ? 'Use "Adicionar" para escolher os profissionais e cuidadores que vão atender.' : 'O responsável técnico monta a equipe.'}
              />
            ) : null}
            {dados.equipe.map((x) =>
              tirando?.usuarioId === x.usuarioId ? (
                <Faixa key={x.usuarioId} tom="atencao" texto={`Tirar ${x.nome} da equipe? Ela deixa de ver o paciente no app. Nada do que registrou é apagado.`}>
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
              'Todos usam o app Cuidado em Dia no celular, como hoje.',
              'Tirar da equipe não apaga nada do que a pessoa registrou.',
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
          setPeloCpf(null);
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
        <Texto suave>Membros ativos da clínica (profissionais e cuidadores) que ainda não estão na equipe deste paciente.</Texto>
        <Campo
          icone="busca"
          placeholder="Buscar por nome ou CPF"
          value={busca}
          onChangeText={(v) => {
            setBusca(v);
            const d = v.replace(/\D/g, '');
            if (d.length === 11 && /^[\d.\-\s]+$/.test(v) && cpfValido(d)) void buscarCpf(d);
            else setPeloCpf(null);
          }}
        />
        {peloCpf?.aviso ? <Faixa tom="info" texto={peloCpf.aviso} /> : null}
        {dados.disponiveis.length === 0 ? (
          <EstadoVazio
            icone="pessoas"
            titulo="Ninguém disponível"
            texto="Aqui aparecem só os membros ativos da clínica com a função Profissional ou Cuidador que ainda não estão na equipe deste paciente. O administrativo convida em Equipe (menu), escolhendo a função; a pessoa aceita em Convites recebidos."
          />
        ) : null}
        {visiveis.length === 0 && busca.trim() && !peloCpf?.aviso ? (
          <Texto suave>
            {peloCpf?.usuarioId && dados.equipe.some((x) => x.usuarioId === peloCpf.usuarioId) ? 'Esta pessoa já está na equipe do paciente.' : 'Ninguém disponível com esta busca.'}
          </Texto>
        ) : null}
        {visiveis.map((x) => {
          const marcado = escolhidos.includes(x.usuarioId);
          return (
            <Pressable
              key={x.usuarioId}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: marcado }}
              onPress={() => setEscolhidos((l) => (marcado ? l.filter((i) => i !== x.usuarioId) : [...l, x.usuarioId]))}
              style={{
                borderWidth: 1,
                borderColor: marcado ? c.destaque : c.borda,
                backgroundColor: marcado ? c.destaqueSuave : c.superficie,
                borderRadius: raio.m,
                padding: esp[3],
              }}>
              <Linha p={x} especialidade={especialidades[x.usuarioId]} acao={<Icone nome={marcado ? 'ok' : 'mais'} cor={marcado ? c.destaque : c.textoSuave} />} />
            </Pressable>
          );
        })}
        <Texto suave pequeno>
          A pessoa vê o paciente no app na próxima vez que abrir. O papel vem da função dela na clínica.
        </Texto>
      </Gaveta>
    </>
  );
}
