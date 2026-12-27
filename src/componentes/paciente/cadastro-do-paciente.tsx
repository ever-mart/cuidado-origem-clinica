/**
 * cadastro-do-paciente.tsx — página do paciente → clicar no cabeçalho (nome,
 * idade e selos, com o lápis ao lado): o cadastro completo do paciente numa
 * gaveta (pedido do Everson em 27/12/2026).
 *
 * Os mesmos campos do app: dados pessoais (nome, nascimento, gênero, CPF,
 * telefone e endereço) e, para quem vê os registros, cuidados e saúde. O RT e
 * os coordenadores de cuidados da equipe do paciente mudam, com o contrato em
 * andamento (decisão dele); os outros veem. O CPF não muda por aqui.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { CampoTelefone, CamposEndereco } from '@/componentes/paciente/aba-contatos';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Esqueleto } from '@/componentes/ui/estados';
import { Filtros } from '@/componentes/ui/filtros';
import { Gaveta } from '@/componentes/ui/gaveta';
import { LinkTelefone } from '@/componentes/ui/telefone';
import { Texto } from '@/componentes/ui/texto';
import { enderecoPreenchido, NIVEIS_DEPENDENCIA, problemasNaPessoa, GENEROS, type DadosPessoa, type Problemas } from '@/regras/cadastros/pessoas';
import { formatarEndereco } from '@/regras/campos/mascaras';
import { lerCadastroDoPaciente, salvarCadastroDoPaciente, type CadastroDoPaciente } from '@/servidor/cadastro-paciente';
import { esp } from '@/tema/tokens';

const NOMES_GENERO: Record<(typeof GENEROS)[number], string> = { feminino: 'Feminino', masculino: 'Masculino', outro: 'Outro' };
const NOMES_DEPENDENCIA: Record<(typeof NIVEIS_DEPENDENCIA)[number], string> = { alto: 'Alto', medio: 'Médio', baixo: 'Baixo' };
const cpfBonito = (c: string) => (c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : c || '—');

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Texto suave pequeno>
        {rotulo}
      </Texto>
      <Texto peso="medio">{valor || '—'}</Texto>
    </View>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: esp[3] }}>
      <Texto peso="forte">{titulo}</Texto>
      {children}
    </View>
  );
}

type Props = { contrato: string; aberta: boolean; aoFechar: () => void; aoMudar: () => Promise<void> };

/** Monta o conteúdo só com a gaveta aberta: cada abertura começa do zero e lê o cadastro de novo. */
export function CadastroDoPacienteGaveta(props: Props) {
  return props.aberta ? <CadastroAberto {...props} /> : null;
}

function CadastroAberto({ contrato, aberta, aoFechar, aoMudar }: Props) {
  const avisar = useAvisos();
  const [cadastro, setCadastro] = useState<CadastroDoPaciente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [d, setD] = useState<DadosPessoa | null>(null);
  const [problemas, setProblemas] = useState<Problemas>({});
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    lerCadastroDoPaciente(contrato).then(
      (c) => {
        if (!vivo) return;
        setCadastro(c);
        setNome(c.nome);
        setD(c.dados);
      },
      (e) => vivo && setErro(e instanceof Error ? e.message : String(e))
    );
    return () => {
      vivo = false;
    };
  }, [contrato]);

  const muda = !!cadastro?.podeMudar;
  const m = (p: Partial<DadosPessoa>) => d && setD({ ...d, ...p });

  const salvar = async () => {
    if (!cadastro || !d) return;
    // O CPF não muda por aqui: a conferência dele fica de fora.
    const { cpf: _cpf, ...resto } = problemasNaPessoa(nome, d);
    void _cpf;
    setProblemas(resto);
    if (Object.values(resto).some(Boolean)) return;
    setOcupado(true);
    try {
      await salvarCadastroDoPaciente(contrato, nome, d, cadastro.veSaude);
      avisar('Cadastro do paciente salvo.');
      await aoMudar();
      aoFechar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Gaveta
      aberta={aberta}
      titulo="Cadastro do paciente"
      subtitulo={cadastro?.nome}
      aoFechar={aoFechar}
      rodape={
        muda ? (
          <>
            <Botao titulo="Cancelar" variante="secundario" onPress={aoFechar} />
            <Botao titulo="Salvar" ocupado={ocupado} onPress={() => void salvar()} />
          </>
        ) : undefined
      }>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {!cadastro || !d ? (
        erro ? null : <Esqueleto linhas={6} />
      ) : muda ? (
        <View style={{ gap: esp[5] }}>
          <Secao titulo="Dados pessoais">
            <Campo rotulo="Nome completo" value={nome} onChangeText={setNome} maxLength={80} erro={problemas.nome} />
            <Campo rotulo="Data de nascimento" mascara="data" placeholder="DD/MM/AAAA" value={d.nascimento} onChangeText={(nascimento) => m({ nascimento })} erro={problemas.nascimento} />
            <View style={{ gap: esp[2] }}>
              <Texto peso="forte" pequeno>
                Gênero
              </Texto>
              <Filtros opcoes={GENEROS.map((g) => ({ rotulo: NOMES_GENERO[g], valor: g }))} valor={d.genero || ('' as never)} aoEscolher={(genero) => m({ genero })} />
            </View>
            <Campo rotulo="CPF" value={cpfBonito(d.cpf)} editable={false} ajuda="O CPF identifica o paciente e não muda por aqui." />
            <CampoTelefone rotulo="Telefone (opcional)" valor={d.telefone} aoMudar={(telefone) => m({ telefone })} erro={problemas.telefone} />
            <CamposEndereco titulo="Endereço (opcional)" valor={d.endereco} aoMudar={(endereco) => m({ endereco })} erro={problemas.endereco} />
          </Secao>
          {cadastro.veSaude ? (
            <Secao titulo="Cuidados e saúde">
              <Texto suave pequeno>
                Dados de saúde são sensíveis (LGPD): só a equipe do paciente vê.
              </Texto>
              <Campo rotulo="Alergias" placeholder="Ex.: dipirona, frutos do mar" multiline maxLength={500} value={d.alergias} onChangeText={(alergias) => m({ alergias })} erro={problemas.alergias} />
              <View style={{ gap: esp[2] }}>
                <Texto peso="forte" pequeno>
                  Nível de dependência
                </Texto>
                <Filtros
                  opcoes={NIVEIS_DEPENDENCIA.map((n) => ({ rotulo: NOMES_DEPENDENCIA[n], valor: n }))}
                  valor={d.dependencia || ('' as never)}
                  aoEscolher={(dependencia) => m({ dependencia })}
                />
              </View>
              <Campo rotulo="Mobilidade" placeholder="Ex.: anda com andador" multiline maxLength={500} value={d.mobilidade} onChangeText={(mobilidade) => m({ mobilidade })} erro={problemas.mobilidade} />
              <Campo rotulo="Higiene" placeholder="Ex.: banho de cadeira, com ajuda" multiline maxLength={500} value={d.higiene} onChangeText={(higiene) => m({ higiene })} erro={problemas.higiene} />
              <Campo rotulo="Restrições alimentares" placeholder="Ex.: dieta pastosa, sem sal" multiline maxLength={500} value={d.restricoes} onChangeText={(restricoes) => m({ restricoes })} erro={problemas.restricoes} />
              <Campo rotulo="Observações gerais" multiline maxLength={2000} value={d.observacoes} onChangeText={(observacoes) => m({ observacoes })} erro={problemas.observacoes} style={{ minHeight: 72 }} />
            </Secao>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: esp[5] }}>
          <Faixa tom="info" texto="Você vê o cadastro. Quem muda é o responsável técnico ou um Coordenador de Cuidados da equipe do paciente, com o contrato em andamento." />
          <Secao titulo="Dados pessoais">
            <Dado rotulo="Nome completo" valor={cadastro.nome} />
            <Dado rotulo="Data de nascimento" valor={d.nascimento} />
            <Dado rotulo="Gênero" valor={d.genero ? NOMES_GENERO[d.genero] : ''} />
            <Dado rotulo="CPF" valor={cpfBonito(d.cpf)} />
            {d.telefone.numero ? (
              <View style={{ gap: 2 }}>
                <Texto suave pequeno>
                  Telefone
                </Texto>
                <LinkTelefone telefone={d.telefone} />
              </View>
            ) : (
              <Dado rotulo="Telefone" valor="" />
            )}
            <Dado rotulo="Endereço" valor={enderecoPreenchido(d.endereco) ? formatarEndereco(d.endereco) : ''} />
          </Secao>
          {cadastro.veSaude ? (
            <Secao titulo="Cuidados e saúde">
              <Dado rotulo="Alergias" valor={d.alergias} />
              <Dado rotulo="Nível de dependência" valor={d.dependencia ? NOMES_DEPENDENCIA[d.dependencia] : ''} />
              <Dado rotulo="Mobilidade" valor={d.mobilidade} />
              <Dado rotulo="Higiene" valor={d.higiene} />
              <Dado rotulo="Restrições alimentares" valor={d.restricoes} />
              <Dado rotulo="Observações gerais" valor={d.observacoes} />
            </Secao>
          ) : null}
        </View>
      )}
    </Gaveta>
  );
}
