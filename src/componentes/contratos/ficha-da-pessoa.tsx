/**
 * ficha-da-pessoa.tsx — Contratos → um contrato → clicar numa pessoa: ver e
 * corrigir os dados cadastrais dela (pedido do Everson, 24/12/2026).
 *
 * O limite é o aceite do convite (decisão dele; quem confere é o banco, migração
 * 20270224120000 do Cuidado em Dia):
 *  - conta criada pela clínica, antes do aceite: nome, e-mail, celular, endereço
 *    e uma nova senha inicial. "Salvar e enviar de novo" cria outra senha, renova
 *    o convite por 30 dias, manda por e-mail (link para criar a senha) e mostra
 *    os dados de acesso para mandar também por WhatsApp;
 *  - depois do aceite, ou conta da própria pessoa: nada (ela muda no app);
 *  - convite em aberto de quem não tem conta, ou tem conta própria: corrigir o
 *    CPF ou o nome do convite e reenviar.
 *
 * A senha inicial atual não fica guardada, então não dá para vê-la: por isso
 * enviar de novo sempre cria outra.
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { emailValido, senhaValida } from '@/componentes/contratos/familiar-do-contrato';
import { DadosDeAcesso, ENDERECO_VAZIO } from '@/componentes/equipe/cadastro-de-membro';
import { CampoTelefone, CamposEndereco } from '@/componentes/paciente/aba-contatos';
import { EditorDoConvite } from '@/componentes/paciente/convite-do-familiar';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Esqueleto } from '@/componentes/ui/estados';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto } from '@/componentes/ui/texto';
import type { Endereco, Telefone } from '@/regras/campos/mascaras';
import { fraseDoEnvio, gerarSenhaInicial, reenviarConviteDoFamiliarEditado } from '@/servidor/contas';
import { salvarPessoaDoContrato, verPessoaDoContrato, type FichaDaPessoa, type PessoaDoContrato } from '@/servidor/contratos';
import { esp } from '@/tema/tokens';

type Formulario = {
  nome: string;
  email: string;
  telefone: Telefone;
  endereco: Endereco;
  /** null = a senha inicial não muda. */
  senha: string | null;
};

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Texto suave pequeno>
        {rotulo}
      </Texto>
      <Texto peso="medio">{valor}</Texto>
    </View>
  );
}

export function FichaDaPessoaDoContrato({
  clinica,
  nomeDaClinica,
  contrato,
  pessoa,
  podeMudar,
  aoFechar,
  aoMudar,
}: {
  clinica: string;
  nomeDaClinica: string;
  contrato: string;
  pessoa: PessoaDoContrato;
  /** Clínica ativa e sem bloqueio por pagamento. */
  podeMudar: boolean;
  aoFechar: () => void;
  aoMudar: () => Promise<void>;
}) {
  const avisar = useAvisos();
  const [ficha, setFicha] = useState<FichaDaPessoa | null>(null);
  const [f, setF] = useState<Formulario | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Depois de salvar com uma senha nova: os dados de acesso, uma vez só.
  const [acesso, setAcesso] = useState<{ nome: string; email: string; cpf: string | null; senha: string; telefone: Telefone } | null>(null);

  // O e-mail que recebeu o convite agora (null = não saiu ou não foi pedido).
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    verPessoaDoContrato(contrato, pessoa).then(
      (r) => {
        if (!vivo) return;
        setFicha(r);
        if (r.nivel === 'tudo') {
          setF({
            nome: r.nome,
            email: r.email,
            telefone: r.telefone ?? { ddi: '55', numero: '', whatsapp: true },
            endereco: r.endereco ?? ENDERECO_VAZIO,
            senha: null,
          });
        }
      },
      (e: unknown) => vivo && setErro(e instanceof Error ? e.message : String(e))
    );
    return () => {
      vivo = false;
    };
  }, [contrato, pessoa]);

  const editavel = podeMudar && f !== null && !acesso;
  const falta = !f
    ? null
    : f.nome.trim().length < 3
      ? 'nome completo'
      : !emailValido(f.email)
        ? 'e-mail'
        : f.telefone.numero.length < 10
          ? 'celular com DDD'
          : f.senha !== null && !senhaValida(f.senha)
            ? 'senha inicial'
            : null;

  async function salvar(enviarDeNovo: boolean) {
    if (!f || falta) return;
    setErro(null);
    setOcupado(true);
    try {
      const nome = f.nome.trim().replace(/\s+/g, ' ');
      const email = f.email.trim().toLowerCase();
      const senha = f.senha ?? (enviarDeNovo ? gerarSenhaInicial() : null);
      const r = await salvarPessoaDoContrato(contrato, pessoa, { nome, email, telefone: f.telefone, endereco: f.endereco, senha });
      if (senha !== null) setAcesso({ nome, email, cpf: r.cpf, senha, telefone: f.telefone });
      // Os dados e a senha já valem: se só a renovação do convite falhar, os dados de acesso continuam na tela.
      if (enviarDeNovo && pessoa.tipo === 'convite' && r.cpf) {
        await reenviarConviteDoFamiliarEditado(pessoa.chave, r.cpf, nome).then(
          ({ email: envio }) => {
            if (envio === 'enviado') setEnviadoPara(email);
            avisar(`Dados de ${nome} atualizados e convite renovado por 30 dias. ${fraseDoEnvio(envio)}`, envio === 'enviado' ? undefined : 'erro');
          },
          (e: unknown) => avisar(`Dados atualizados, mas o convite não foi renovado: ${e instanceof Error ? e.message : String(e)}`, 'erro')
        );
      } else if (ficha?.nivel === 'tudo' && email !== ficha.email.toLowerCase()) {
        avisar(`Dados de ${nome} atualizados. O link enviado ao e-mail anterior deixou de valer: use "Salvar e enviar de novo" para mandar o convite ao novo e-mail.`);
      } else avisar(`Dados de ${nome} atualizados.`);
      if (senha === null) aoFechar();
      await aoMudar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const corrigirConvite = pessoa.tipo === 'convite' && (ficha?.nivel === 'sem_conta' || ficha?.nivel === 'nada');

  return (
    <Gaveta
      aberta
      titulo={acesso?.nome ?? pessoa.nome}
      subtitulo={pessoa.indicado ? 'Familiar responsável do contrato' : 'Pessoa do contrato'}
      aoFechar={aoFechar}
      rodape={
        editavel ? (
          <>
            <Botao titulo="Cancelar" variante="secundario" onPress={aoFechar} />
            <Botao titulo="Só salvar" variante="secundario" ocupado={ocupado} desabilitado={falta !== null} onPress={() => void salvar(false)} />
            <Botao titulo="Salvar e enviar de novo" ocupado={ocupado} desabilitado={falta !== null} onPress={() => void salvar(true)} />
          </>
        ) : corrigirConvite && podeMudar ? undefined : (
          <Botao titulo="Fechar" variante="secundario" onPress={aoFechar} />
        )
      }>
      {!ficha && !erro ? <Esqueleto linhas={6} /> : null}

      {ficha?.nivel === 'aceito' ? (
        <Faixa tom="info" texto="Esta pessoa já aceitou o convite. Agora só ela muda os dados cadastrais, no app Cuidado em Dia (Perfil → Dados cadastrais)." />
      ) : null}
      {ficha?.nivel === 'nada' ? (
        <Faixa tom="info" texto="Esta conta não foi criada pela sua clínica. Nome, e-mail, celular, endereço e senha só a própria pessoa muda, no app Cuidado em Dia (Perfil → Dados cadastrais)." />
      ) : null}
      {ficha?.nivel === 'sem_conta' ? <Faixa tom="info" texto="Esta pessoa ainda não tem conta. Ela preenche os próprios dados quando criar a conta no app." /> : null}
      {corrigirConvite && podeMudar ? (
        <EditorDoConvite
          convite={pessoa.chave}
          clinica={clinica}
          aoFechar={aoFechar}
          aoReenviar={async () => {
            aoFechar();
            await aoMudar();
          }}
        />
      ) : null}

      {acesso && enviadoPara ? (
        <Faixa tom="sucesso" texto={`Convite enviado para ${enviadoPara}, com um link para a pessoa criar a própria senha (vale 7 dias). Os dados abaixo são a alternativa, se ela não receber.`} />
      ) : null}
      {acesso ? (
        <DadosDeAcesso nome={acesso.nome} email={acesso.email} cpf={acesso.cpf} senha={acesso.senha} nomeDaClinica={nomeDaClinica} telefone={acesso.telefone} />
      ) : null}

      {f && ficha && !acesso && ficha.nivel === 'tudo' ? (
        !podeMudar ? (
          <>
            <Dado rotulo="E-mail" valor={f.email || '—'} />
            <Dado rotulo="CPF" valor={ficha.cpf ?? '—'} />
            <Faixa tom="info" texto="A clínica não pode mudar dados agora (validação pendente ou acesso somente leitura)." />
          </>
        ) : (
          <>
            <Faixa tom="info" texto="Esta pessoa ainda não aceitou o convite: você pode corrigir os dados e enviar o acesso de novo. Depois do aceite, só ela muda." />
            <Campo rotulo="Nome completo" value={f.nome} onChangeText={(nome) => setF({ ...f, nome })} maxLength={80} />
            <Campo
              rotulo="E-mail"
              value={f.email}
              onChangeText={(email) => setF({ ...f, email })}
              autoCapitalize="none"
              keyboardType="email-address"
              ajuda="Para os códigos de segurança e para recuperar a senha."
              erro={f.email.trim() && !emailValido(f.email) ? 'E-mail inválido.' : null}
            />
            <Dado rotulo="CPF" valor={ficha.cpf ?? '—'} />
            <CampoTelefone rotulo="Celular com DDD" valor={f.telefone} aoMudar={(telefone) => setF({ ...f, telefone })} />
            <CamposEndereco titulo="Endereço (opcional)" valor={f.endereco} aoMudar={(endereco) => setF({ ...f, endereco })} />
            {f.senha === null ? (
              <Botao titulo="Escolher a nova senha inicial" variante="secundario" onPress={() => setF({ ...f, senha: gerarSenhaInicial() })} />
            ) : null}
            {f.senha !== null ? (
              <View style={{ gap: esp[2] }}>
                <Campo
                  rotulo="Nova senha inicial"
                  value={f.senha}
                  onChangeText={(senha) => setF({ ...f, senha })}
                  autoCapitalize="none"
                  autoCorrect={false}
                  ajuda="8 ou mais, com letras e números. A senha anterior deixa de valer quando você salvar."
                  erro={f.senha && !senhaValida(f.senha) ? 'Use 8 ou mais, com letras e números.' : null}
                />
                <View style={{ flexDirection: 'row', gap: esp[2] }}>
                  <Botao titulo="Gerar outra" variante="secundario" pequeno onPress={() => setF({ ...f, senha: gerarSenhaInicial() })} />
                  <Botao titulo="Não mudar a senha" variante="secundario" pequeno onPress={() => setF({ ...f, senha: null })} />
                </View>
              </View>
            ) : null}
            <Texto suave pequeno>
              &quot;Salvar e enviar de novo&quot; cria uma nova senha inicial (a anterior deixa de valer), renova o convite por 30 dias e manda por e-mail, com um link para criar a senha. Os dados de acesso aparecem no fim, para mandar também por WhatsApp.
            </Texto>
            {falta ? (
              <Texto suave pequeno>
                Falta: {falta}.
              </Texto>
            ) : null}
          </>
        )
      ) : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </Gaveta>
  );
}
