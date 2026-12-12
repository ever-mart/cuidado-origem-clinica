/**
 * novo-paciente.tsx — "Novo paciente" (gaveta), como no protótipo aprovado:
 *  1. CPF da pessoa cuidada → o painel pergunta se ela já usa o Cuidado em Dia;
 *  2a. pessoa nova: nome, nascimento, familiar indicado (CPF e nome) e aviso
 *      prévio (padrão 30) → cadastra e envia o convite ao familiar;
 *  2b. pessoa que já usa o app: só o primeiro nome com asteriscos → envia o
 *      pedido ao titular.
 * No CPF do familiar, o painel mostra o primeiro nome se ele já tiver conta.
 * Nos dois casos o administrativo escolhe quem faz a gestão dos cuidados
 * (migração 20270109120000): a clínica ou a família.
 */
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { CpfDoFamiliar, familiarCompleto, type ContaDoFamiliar } from '@/componentes/cpf-do-familiar';
import { Faixa } from '@/componentes/ui/avisos';
import { Filtros } from '@/componentes/ui/filtros';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Icone } from '@/componentes/ui/icone';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { dataDoFormulario } from '@/servidor/clinica';
import { cadastrarPaciente, verificarCpfDoPaciente, type ResultadoDoCadastro } from '@/servidor/contas';
import { definirGestao, DESCRICAO_GESTAO, NOMES_GESTAO, type Gestao } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Passo = 'cpf' | 'novo' | 'existente';

const OPCOES_GESTAO: { valor: Gestao; rotulo: string }[] = [
  { valor: 'clinica', rotulo: NOMES_GESTAO.clinica },
  { valor: 'familia', rotulo: NOMES_GESTAO.familia },
];

const SE_APROVAR: Record<Gestao, string[]> = {
  clinica: [
    'o contrato começa e a família passa ao Plano Clínica;',
    'o titular vira o familiar indicado;',
    'quem é Responsável na família passa a só acompanhar: os cuidados ficam com a clínica;',
    'o histórico da pessoa continua com a família.',
  ],
  familia: [
    'o contrato começa e a família passa ao Plano Clínica;',
    'a família continua fazendo a gestão dos cuidados: ninguém perde o papel;',
    'a equipe da clínica entra como Cuidador e a clínica ajusta os turnos;',
    'o histórico da pessoa continua com a família.',
  ],
};

/** Quem faz a gestão dos cuidados (escolha do administrativo). */
function EscolhaDaGestao({ valor, aoEscolher }: { valor: Gestao; aoEscolher: (g: Gestao) => void }) {
  return (
    <>
      <Titulo nivel={3}>Quem faz a gestão dos cuidados</Titulo>
      <Filtros opcoes={OPCOES_GESTAO} valor={valor} aoEscolher={aoEscolher} />
      <Texto suave pequeno>
        {DESCRICAO_GESTAO[valor]}
      </Texto>
    </>
  );
}

export function NovoPaciente({ clinica, aberta, aoFechar, aoCadastrar }: { clinica: string; aberta: boolean; aoFechar: () => void; aoCadastrar: (r: ResultadoDoCadastro) => void }) {
  const c = useCores();
  const [passo, setPasso] = useState<Passo>('cpf');
  const [cpf, setCpf] = useState('');
  const [nome, setNome] = useState('');
  const [nascimento, setNascimento] = useState('');
  const [familiarCpf, setFamiliarCpf] = useState('');
  const [familiarNome, setFamiliarNome] = useState('');
  const [contaDoFamiliar, setContaDoFamiliar] = useState<ContaDoFamiliar | null>(null);
  const [nomeExistente, setNomeExistente] = useState<string | null>(null);
  const aoConferir = useCallback((r: ContaDoFamiliar) => setContaDoFamiliar(r), []);
  const [aviso, setAviso] = useState('30');
  const [gestao, setGestao] = useState<Gestao>('clinica');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  function fechar() {
    setPasso('cpf');
    setCpf('');
    setNome('');
    setNascimento('');
    setFamiliarCpf('');
    setFamiliarNome('');
    setContaDoFamiliar(null);
    setNomeExistente(null);
    setAviso('30');
    setGestao('clinica');
    setErro(null);
    aoFechar();
  }

  async function executar(f: () => Promise<void>) {
    setErro(null);
    setOcupado(true);
    try {
      await f();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const avisoDias = Number(aviso);
  const avisoOk = Number.isInteger(avisoDias) && avisoDias >= 7 && avisoDias <= 365;
  const cpfCompleto = cpf.replace(/\D/g, '').length === 11;
  const prontoNovo =
    nome.trim().length >= 3 && dataDoFormulario(nascimento) !== null && familiarCompleto(familiarCpf, familiarNome, contaDoFamiliar) && avisoOk;

  const continuar = () =>
    executar(async () => {
      const r = await verificarCpfDoPaciente(clinica, cpf);
      if (r.temContrato) throw new Error('Esta pessoa já tem um contrato com uma clínica (ou um pedido em andamento).');
      setNomeExistente(r.nome);
      setPasso(r.existe ? 'existente' : 'novo');
    });

  const cadastrar = () =>
    executar(async () => {
      const r = await cadastrarPaciente({ clinica, cpf, nome: nome.trim(), nascimento, familiarCpf, familiarNome: familiarNome.trim(), avisoDias });
      if (gestao === 'familia') {
        try {
          await definirGestao(r.contrato, gestao);
        } catch (e) {
          aoCadastrar(r);
          fechar();
          throw new Error(
            `O contrato foi criado, mas não deu para marcar a gestão pela família (${e instanceof Error ? e.message : String(e)}). Ajuste na aba Contrato do paciente.`
          );
        }
      }
      aoCadastrar(r);
      fechar();
    });

  const rodape =
    passo === 'cpf' ? (
      <>
        <Botao titulo="Cancelar" variante="secundario" onPress={fechar} />
        <Botao titulo="Continuar" ocupado={ocupado} desabilitado={!cpfCompleto} onPress={() => void continuar()} />
      </>
    ) : (
      <>
        <Botao titulo="Voltar" variante="secundario" onPress={() => setPasso('cpf')} />
        {passo === 'novo' ? (
          <Botao titulo="Cadastrar e enviar o convite" icone="convite" ocupado={ocupado} desabilitado={!prontoNovo} onPress={() => void cadastrar()} />
        ) : (
          <Botao titulo="Enviar o pedido ao titular" icone="convite" ocupado={ocupado} desabilitado={!avisoOk} onPress={() => void cadastrar()} />
        )}
      </>
    );

  return (
    <Gaveta
      aberta={aberta}
      titulo="Novo paciente"
      subtitulo={passo === 'cpf' ? 'Passo 1 de 2 · CPF' : passo === 'novo' ? 'Passo 2 de 2 · cadastro e contrato' : 'Passo 2 de 2 · pedido de contrato'}
      aoFechar={fechar}
      rodape={rodape}>
      {passo === 'cpf' ? (
        <>
          <Texto suave>Começamos pelo CPF da pessoa cuidada, para saber se ela já usa o Cuidado em Dia.</Texto>
          <Campo rotulo="CPF da pessoa cuidada" mascara="cpf" placeholder="000.000.000-00" value={cpf} onChangeText={setCpf} onSubmitEditing={() => cpfCompleto && void continuar()} />
        </>
      ) : passo === 'novo' ? (
        <>
          <Titulo nivel={3}>Pessoa cuidada</Titulo>
          <Campo rotulo="CPF" value={cpf} editable={false} />
          <Campo rotulo="Nome completo" value={nome} onChangeText={setNome} />
          <Campo
            rotulo="Data de nascimento"
            mascara="data"
            placeholder="dd/mm/aaaa"
            value={nascimento}
            onChangeText={setNascimento}
            erro={nascimento.length === 10 && !dataDoFormulario(nascimento) ? 'Data inválida.' : null}
          />
          <Texto suave pequeno>
            Alergias, dependência, endereço e o resto do cadastro ficam para depois.
          </Texto>
          <EscolhaDaGestao valor={gestao} aoEscolher={setGestao} />
          <Titulo nivel={3}>Familiar indicado</Titulo>
          <Texto suave>
            {gestao === 'familia'
              ? 'Vira o Responsável titular e faz a gestão dos cuidados no app. O contrato só começa quando essa pessoa aceitar o convite no app.'
              : 'Quem assume o paciente se o contrato acabar. O contrato só começa quando essa pessoa aceitar o convite no app.'}
          </Texto>
          <CpfDoFamiliar
            clinica={clinica}
            rotuloCpf="CPF do familiar"
            cpf={familiarCpf}
            aoMudarCpf={setFamiliarCpf}
            nome={familiarNome}
            aoMudarNome={setFamiliarNome}
            aoConferir={aoConferir}
          />
          <Titulo nivel={3}>Contrato</Titulo>
          <Campo rotulo="Aviso prévio (dias)" mascara="numero" value={aviso} onChangeText={setAviso} erro={aviso && !avisoOk ? 'De 7 a 365 dias.' : null} />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: esp[3] }}>
            <Icone nome="relogio" cor={c.info} />
            <View style={{ flex: 1, gap: esp[1] }}>
              <Texto peso="forte">Esta pessoa já usa o Cuidado em Dia{nomeExistente ? `: ${nomeExistente}` : ''}</Texto>
              <Texto suave>Por privacidade, o painel mostra só o primeiro nome. O titular da família recebe o pedido no app e decide.</Texto>
            </View>
          </View>
          <EscolhaDaGestao valor={gestao} aoEscolher={setGestao} />
          <Texto>Se o titular aprovar:</Texto>
          <View style={{ gap: esp[2] }}>
            {SE_APROVAR[gestao].map((t) => (
              <View key={t} style={{ flexDirection: 'row', gap: esp[2] }}>
                <Icone nome="ok" cor={c.sucesso} tamanho={17} />
                <Texto estilo={{ flex: 1 }}>{t}</Texto>
              </View>
            ))}
          </View>
          <Campo rotulo="Aviso prévio (dias)" mascara="numero" value={aviso} onChangeText={setAviso} erro={aviso && !avisoOk ? 'De 7 a 365 dias.' : null} />
        </>
      )}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </Gaveta>
  );
}
