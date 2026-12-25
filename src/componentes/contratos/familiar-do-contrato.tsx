/**
 * familiar-do-contrato.tsx — um familiar no contrato (menu Contratos).
 *
 * Começa pelo CPF. O painel pergunta se ele já tem conta no Cuidado em Dia:
 *  - com conta: mostra só o primeiro nome com asteriscos; a pessoa entra com a
 *    senha dela e aceita o convite no app;
 *  - sem conta: o administrativo preenche os dados cadastrais (nome, e-mail,
 *    celular e endereço) e a senha inicial. A conta é criada junto com o
 *    contrato, e o app pede uma senha nova no primeiro acesso.
 *
 * A senha inicial fica só na memória da tela: vai para a função "contas" e
 * aparece uma vez em "Dados de acesso", depois de criar. Nada é guardado.
 */
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { cpfValido } from '@/componentes/cpf-do-familiar';
import { CampoTelefone, CamposEndereco } from '@/componentes/paciente/aba-contatos';
import { useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Icone } from '@/componentes/ui/icone';
import { Texto, Titulo } from '@/componentes/ui/texto';
import type { Telefone } from '@/regras/campos/mascaras';
import { gerarSenhaInicial, nomeDaConta, type EnvioDoConvite } from '@/servidor/contas';
import type { EnderecoDoFamiliar, FamiliarParaEnviar } from '@/servidor/contratos';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

export type FamiliarNoFormulario = {
  /** Só para a lista da tela (React). */
  chave: string;
  cpf: string;
  /** Resultado da consulta do CPF (null enquanto não conferiu). */
  conta: { cpf: string; existe: boolean; nome: string | null; erro?: string } | null;
  nome: string;
  email: string;
  telefone: Telefone;
  endereco: EnderecoDoFamiliar;
  senha: string;
};

let contador = 0;
export function familiarVazio(): FamiliarNoFormulario {
  contador += 1;
  return {
    chave: `f${contador}`,
    cpf: '',
    conta: null,
    nome: '',
    email: '',
    telefone: { ddi: '55', numero: '', whatsapp: true },
    endereco: { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' },
    senha: gerarSenhaInicial(),
  };
}

const soDigitos = (v: string) => v.replace(/\D/g, '');
export const emailValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
export const senhaValida = (v: string) => v.length >= 8 && v.length <= 72 && /[A-Za-z]/.test(v) && /\d/.test(v);

/** O CPF já foi conferido e tem conta. */
export const temConta = (f: FamiliarNoFormulario) => f.conta?.cpf === soDigitos(f.cpf) && f.conta.existe;

/** O que falta preencher (null = pronto). */
export function faltaNoFamiliar(f: FamiliarNoFormulario): string | null {
  const cpf = soDigitos(f.cpf);
  if (!cpfValido(cpf)) return 'CPF';
  if (f.conta?.cpf !== cpf) return 'conferir o CPF';
  if (f.conta.existe) return null;
  if (f.nome.trim().length < 3) return 'nome completo';
  if (!emailValido(f.email)) return 'e-mail';
  if (f.telefone.numero.length < 10) return 'celular com DDD';
  if (!senhaValida(f.senha)) return 'senha inicial';
  return null;
}

export function paraEnviar(f: FamiliarNoFormulario): FamiliarParaEnviar {
  const cpf = soDigitos(f.cpf);
  if (temConta(f)) return { cpf };
  return { cpf, nome: f.nome.trim().replace(/\s+/g, ' '), email: f.email.trim().toLowerCase(), telefone: f.telefone, endereco: f.endereco, senha: f.senha };
}

/** Os dados de um familiar: CPF primeiro; sem conta, os dados cadastrais e a senha inicial. */
export function FormularioDoFamiliar(props: {
  clinica: string;
  valor: FamiliarNoFormulario;
  aoMudar: (f: FamiliarNoFormulario) => void;
  titulo: string;
  explicacao?: string;
  aoRemover?: () => void;
}) {
  const c = useCores();
  const { clinica, valor, aoMudar } = props;
  const digitos = soDigitos(valor.cpf);
  const valido = cpfValido(digitos);
  const conferido = valor.conta?.cpf === digitos ? valor.conta : null;
  const m = (p: Partial<FamiliarNoFormulario>) => aoMudar({ ...valor, ...p });

  // Confere o CPF assim que fica completo e válido (conta no limite de consultas de CPF da clínica).
  useEffect(() => {
    if (!valido || conferido) return;
    let vivo = true;
    nomeDaConta(clinica, digitos).then(
      (r) => vivo && aoMudar({ ...valor, conta: { cpf: digitos, existe: r.existe, nome: r.nome } }),
      (e: unknown) => vivo && aoMudar({ ...valor, conta: { cpf: digitos, existe: false, nome: null, erro: e instanceof Error ? e.message : String(e) } })
    );
    return () => {
      vivo = false;
    };
    // Só quando o CPF muda: o resto do familiar não muda a consulta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinica, digitos, valido]);

  return (
    <Cartao gap={esp[3]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: esp[2] }}>
        <Titulo nivel={3}>{props.titulo}</Titulo>
        {props.aoRemover ? <Botao titulo="Remover" variante="discreto" pequeno onPress={props.aoRemover} /> : null}
      </View>
      {props.explicacao ? <Texto suave>{props.explicacao}</Texto> : null}
      <Campo
        rotulo="CPF"
        mascara="cpf"
        placeholder="000.000.000-00"
        value={valor.cpf}
        onChangeText={(cpf) => m({ cpf })}
        erro={digitos.length === 11 && !valido ? 'CPF inválido. Confira os números.' : null}
      />
      {valido && !conferido ? (
        <Texto suave pequeno>
          Conferindo o CPF…
        </Texto>
      ) : null}
      {conferido?.erro ? (
        <Texto pequeno estilo={{ color: c.perigo }}>
          {conferido.erro}
        </Texto>
      ) : null}
      {conferido?.existe ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: esp[2] }}>
          <Icone nome="ok" cor={c.sucesso} tamanho={17} />
          <Texto estilo={{ flex: 1 }}>
            Já usa o Cuidado em Dia: <Texto peso="forte">{conferido.nome ?? '****'}</Texto>. Entra com a senha dele(a) e aceita o convite no app.
          </Texto>
        </View>
      ) : null}
      {conferido && !conferido.existe && !conferido.erro ? (
        <>
          <Texto suave pequeno>
            Este CPF ainda não tem conta. Preencha os dados: a conta é criada com a senha inicial junto com o contrato.
          </Texto>
          <Campo rotulo="Nome completo" value={valor.nome} onChangeText={(nome) => m({ nome })} autoComplete="name" />
          <Campo
            rotulo="E-mail"
            value={valor.email}
            onChangeText={(email) => m({ email })}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            ajuda="Para os códigos de segurança e para recuperar a senha."
            erro={valor.email.trim() && !emailValido(valor.email) ? 'E-mail inválido.' : null}
          />
          <CampoTelefone rotulo="Celular com DDD" valor={valor.telefone} aoMudar={(telefone) => m({ telefone })} />
          <CamposEndereco titulo="Endereço (opcional)" valor={valor.endereco} aoMudar={(endereco) => m({ endereco })} />
          <View style={{ flexDirection: 'row', gap: esp[2], alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Campo
                rotulo="Senha inicial"
                value={valor.senha}
                onChangeText={(senha) => m({ senha })}
                autoCapitalize="none"
                autoCorrect={false}
                ajuda="8 ou mais, com letras e números. O app pede uma senha nova no 1º acesso."
                erro={valor.senha && !senhaValida(valor.senha) ? 'Use 8 ou mais, com letras e números.' : null}
              />
            </View>
            <Botao titulo="Gerar outra" variante="secundario" pequeno onPress={() => m({ senha: gerarSenhaInicial() })} />
          </View>
        </>
      ) : null}
    </Cartao>
  );
}

/** Familiar cuja conta foi criada agora, para mostrar os dados de acesso uma vez. */
export type AcessoCriado = { nome: string; cpf: string; email: string; senha: string; envio: EnvioDoConvite };

/**
 * Os dados de acesso ao app Cuidado em Dia dos familiares com conta nova.
 * A senha inicial só aparece aqui, uma vez: depois de fechar, não dá para ver
 * de novo. Antes do aceite do convite, o administrativo cria outra em Contratos →
 * a pessoa.
 */
export function AcessosDosFamiliares({ acessos, nomeDaClinica }: { acessos: AcessoCriado[]; nomeDaClinica: string }) {
  const avisar = useAvisos();
  if (acessos.length === 0) return null;
  return (
    <View style={{ gap: esp[3] }}>
      <Titulo nivel={3}>Dados de acesso ao app</Titulo>
      {acessos.map((a) => {
        const cpf = a.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
        const texto =
          `Olá, ${a.nome.split(' ')[0]}! A ${nomeDaClinica} criou a sua conta no app Cuidado em Dia.\n\n` +
          `Usuário: ${cpf}\nSenha inicial: ${a.senha}\n\n` +
          'Baixe o app Cuidado em Dia, entre com o CPF e a senha inicial e escolha a sua senha. O convite da clínica aparece no app.';
        return (
          <Cartao key={a.cpf} gap={esp[2]}>
            <Texto peso="forte">{a.nome}</Texto>
            <Texto>Usuário: {cpf}</Texto>
            <Texto>Senha inicial: {a.senha}</Texto>
            <Texto suave pequeno>
              {a.envio === 'enviado' ? `Convite enviado para ${a.email}.` : `O e-mail para ${a.email} não saiu: mande os dados de acesso por outro canal.`}
            </Texto>
            <Botao
              titulo="Copiar os dados de acesso"
              variante="secundario"
              pequeno
              onPress={() => {
                if (Platform.OS !== 'web') return;
                void globalThis.navigator?.clipboard?.writeText(texto).then(
                  () => avisar(`Dados de acesso de ${a.nome.split(' ')[0]} copiados.`),
                  () => avisar('Não foi possível copiar. Selecione e copie os dados acima.', 'erro')
                );
              }}
            />
          </Cartao>
        );
      })}
      <Texto suave pequeno>
        O e-mail do convite leva um link para a pessoa criar a própria senha (vale 7 dias). A senha inicial é a alternativa para quem não receber o e-mail: entregue por um canal seguro. Ela deixa de valer
        quando a pessoa cria a senha dela e só aparece agora: depois de fechar, não dá para ver de novo.
      </Texto>
    </View>
  );
}
