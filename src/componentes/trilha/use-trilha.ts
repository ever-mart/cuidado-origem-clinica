/**
 * use-trilha.ts — carrega a trilha dos pacientes (assistente do Clínicas, fase 1).
 *
 * Junta os números do banco (clinica_trilha) com as vagas sem cuidador dos
 * próximos 7 dias, contadas como na tela Escalas (mesma leitura e mesma conta).
 * A escala só é lida para o técnico e o administrativo, que veem a tela Escalas;
 * para o profissional a etapa da escala fica sem número.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { contarSemana, resumirSemana } from '@/componentes/escalas/semana';
import { emPreparacao, montarEtapas, type Etapa } from '@/componentes/trilha/etapas';
import { chaveDoDia, somarDias } from '@/regras/agenda/dia';
import type { MinhaClinica } from '@/servidor/clinica';
import { lerEscala, type DadosDaEscala } from '@/servidor/escalas';
import type { Paciente } from '@/servidor/pacientes';
import { lerTrilha, type NumerosDaTrilha } from '@/servidor/trilha';

export type TrilhaDoPaciente = { etapas: Etapa[]; emPreparacao: boolean };

/** `versao`: quem usa sobe o número quando algo da trilha muda na própria tela (equipe, plano, escala). */
export function useTrilha(clinica: MinhaClinica, pacientes: Paciente[], versao = 0): Map<string, TrilhaDoPaciente> {
  const [numeros, setNumeros] = useState<NumerosDaTrilha | null>(null);
  const [vagas, setVagas] = useState<Map<string, number> | null>(null);
  const veEscala = clinica.tecnico || clinica.administrativo;
  // Recarrega quando muda o estado de algum contrato (o familiar aceitou, por exemplo).
  const chave = pacientes.map((p) => `${p.contrato}:${p.estado}`).join(',');
  const busca = useRef(0);

  const carregar = useCallback(() => {
    const n = ++busca.current;
    const hoje = chaveDoDia(new Date());
    const dias = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i));
    Promise.all([lerTrilha(clinica.id), veEscala ? lerEscala(clinica.id, dias[0], dias[6]) : Promise.resolve(null as DadosDaEscala | null)]).then(
      ([t, e]) => {
        if (n !== busca.current) return;
        setNumeros(t);
        if (!e) {
          setVagas(null);
          return;
        }
        const contas = contarSemana(e, dias);
        setVagas(new Map(e.pacientes.map((p) => [p.contrato, resumirSemana(contas, p.contrato).semCuidador])));
      },
      // A trilha só ajuda: se não carregar, a tela segue sem ela.
      () => n === busca.current && setNumeros(null)
    );
    // `chave` entra para recarregar quando um contrato muda de estado; `versao`, quando a tela avisa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinica.id, veEscala, chave, versao]);

  useEffect(carregar, [carregar]);
  useFocusEffect(carregar);

  return useMemo(() => {
    const r = new Map<string, TrilhaDoPaciente>();
    // Para quem vê a escala, espera as vagas chegarem: sem elas a etapa pareceria pronta.
    if (!numeros || (veEscala && !vagas)) return r;
    for (const p of pacientes) {
      const n = numeros.contratos.get(p.contrato);
      if (!n) continue;
      const etapas = montarEtapas(p, n, numeros.cuidadoresCadastrados, vagas ? (vagas.get(p.contrato) ?? 0) : null, clinica);
      r.set(p.contrato, { etapas, emPreparacao: emPreparacao(p, etapas) });
    }
    return r;
  }, [numeros, vagas, pacientes, veEscala, clinica]);
}
