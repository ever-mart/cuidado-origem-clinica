/**
 * cpf-do-familiar.tsx — CPF e nome de um familiar (familiar responsável do Novo
 * paciente, trocar o indicado e Convidar familiar).
 *
 * Ao completar um CPF válido, o painel pergunta se ele já tem conta no
 * Cuidado em Dia e mostra só o primeiro nome com asteriscos ("Jorge ****").
 * Com conta, o nome digitado não é usado (vale o da conta) e o campo some.
 * Cada CPF novo conta no limite de 20 consultas por hora (o mesmo do Novo contrato).
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Campo } from '@/componentes/ui/campo';
import { Icone } from '@/componentes/ui/icone';
import { Texto } from '@/componentes/ui/texto';
import { nomeDaConta } from '@/servidor/contas';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

/** CPF com os dois dígitos verificadores certos (e que não seja 111.111.111-11 etc.). */
export function cpfValido(cpf: string): boolean {
  const d = cpf.replace(/\D/g, '');
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (ate: number) => {
    let soma = 0;
    for (let i = 0; i < ate; i++) soma += Number(d[i]) * (ate + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

type Consulta = { cpf: string; existe: boolean; nome: string | null } | { cpf: string; erro: string };

/** O resultado da consulta de um CPF (para o formulário saber se o nome é preciso). */
export type ContaDoFamiliar = { cpf: string; existe: boolean };

/** O familiar está completo: CPF válido e (conta existente ou nome digitado). */
export function familiarCompleto(cpf: string, nome: string, conta: ContaDoFamiliar | null): boolean {
  const d = cpf.replace(/\D/g, '');
  if (!cpfValido(d)) return false;
  return (conta?.cpf === d && conta.existe) || nome.trim().length >= 2;
}

export function CpfDoFamiliar(props: {
  clinica: string;
  cpf: string;
  aoMudarCpf: (v: string) => void;
  nome: string;
  aoMudarNome: (v: string) => void;
  rotuloCpf?: string;
  aoConferir?: (r: ContaDoFamiliar) => void;
}) {
  const c = useCores();
  const { clinica, cpf, aoConferir } = props;
  const digitos = cpf.replace(/\D/g, '');
  const valido = cpfValido(digitos);
  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const atual = consulta && consulta.cpf === digitos ? consulta : null;

  useEffect(() => {
    if (!valido) return;
    let vivo = true;
    nomeDaConta(clinica, digitos).then(
      (r) => {
        if (!vivo) return;
        setConsulta({ cpf: digitos, ...r });
        aoConferir?.({ cpf: digitos, existe: r.existe });
      },
      (e: unknown) => {
        if (!vivo) return;
        setConsulta({ cpf: digitos, erro: e instanceof Error ? e.message : String(e) });
        aoConferir?.({ cpf: digitos, existe: false });
      }
    );
    return () => {
      vivo = false;
    };
  }, [clinica, digitos, valido, aoConferir]);

  const temConta = !!atual && 'existe' in atual && atual.existe;
  return (
    <View style={{ gap: esp[3] }}>
      <Campo
        rotulo={props.rotuloCpf ?? 'CPF'}
        mascara="cpf"
        placeholder="000.000.000-00"
        value={cpf}
        onChangeText={props.aoMudarCpf}
        erro={digitos.length === 11 && !valido ? 'CPF inválido. Confira os números.' : null}
      />
      {valido && !atual ? (
        <Texto suave pequeno>
          Conferindo o CPF…
        </Texto>
      ) : null}
      {atual && 'erro' in atual ? (
        <Texto pequeno estilo={{ color: c.perigo }}>
          {atual.erro}
        </Texto>
      ) : null}
      {temConta ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2] }}>
          <Icone nome="ok" cor={c.sucesso} tamanho={17} />
          <Texto>
            Já usa o Cuidado em Dia: <Texto peso="forte">{atual.nome ?? '****'}</Texto>
          </Texto>
        </View>
      ) : (
        <>
          {atual && 'existe' in atual ? (
            <Texto suave pequeno>
              Este CPF ainda não tem conta no Cuidado em Dia: a pessoa cria a conta com ele e aceita o convite.
            </Texto>
          ) : null}
          <Campo
            rotulo="Nome do familiar"
            ajuda="Usado enquanto a pessoa não tiver conta no Cuidado em Dia."
            value={props.nome}
            onChangeText={props.aoMudarNome}
          />
        </>
      )}
    </View>
  );
}
