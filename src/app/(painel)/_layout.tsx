/**
 * (painel)/_layout.tsx — telas com login, dentro da Moldura (menu lateral e
 * barra superior). O menu mostra só o que a função da pessoa pode usar.
 */
import { Redirect, router, Slot, usePathname, type Href } from 'expo-router';
import { useState } from 'react';

import { TelaSenhaInicial } from '@/componentes/senha-inicial';
import { GavetaDoAssistente } from '@/componentes/trilha/gaveta-do-assistente';
import { Moldura, type ItemDoMenu } from '@/componentes/ui/moldura';
import { Pagina } from '@/componentes/ui/pagina';
import { Esqueleto } from '@/componentes/ui/estados';
import { useCanalDosContratos } from '@/servidor/ao-vivo';
import { NOMES_FUNCAO, NOMES_SITUACAO, type MinhaClinica } from '@/servidor/clinica';
import { useMensagensNaoLidas } from '@/servidor/chats';
import { useSessao } from '@/sessao/sessao';

function funcoesDe(m: MinhaClinica | null): string {
  if (!m) return 'Sem clínica';
  return (['tecnico', 'administrativo', 'profissional', 'cuidador'] as const)
    .filter((f) => m[f])
    .map((f) => NOMES_FUNCAO[f])
    .join(' · ');
}

export default function LayoutDoPainel() {
  const { sessao, nome, clinica, sair } = useSessao();
  const caminho = usePathname();
  // Mensagens não lidas (equipe + Suporte): técnico e administrativo; o profissional só tem o Suporte.
  // Relê ao trocar de tela, para o número sumir depois de abrir a conversa.
  const naoLidas = useMensagensNaoLidas(sessao && clinica && (clinica.tecnico || clinica.administrativo || clinica.profissional) ? clinica.id : null, caminho);
  // Contratos e convites da família ao vivo: um canal só, para todas as telas.
  useCanalDosContratos(sessao && clinica ? clinica.id : null);
  // Assistente de passo a passo (ícone da barra de cima, 26/12/2026).
  const [assistenteAberto, setAssistenteAberto] = useState(false);
  if (sessao === undefined) {
    return (
      <Pagina estreita>
        <Esqueleto linhas={4} />
      </Pagina>
    );
  }
  if (!sessao) return <Redirect href="/entrar" />;
  // 1º acesso com a senha inicial (cadastro feito pela clínica ou pelo Suporte): primeiro, a senha nova.
  if (sessao.user.app_metadata?.senha_inicial === true) return <TelaSenhaInicial aoSair={() => void sair().then(() => router.replace('/entrar'))} />;

  const responsavel = !!clinica && (clinica.tecnico || clinica.administrativo);
  const itens: ItemDoMenu[] = [{ rotulo: 'Início', icone: 'caixa', href: '/' }];
  // Etapa 5: profissionais veem os pacientes de que são da equipe (cuidadores não usam o painel).
  if (clinica) itens.push({ rotulo: 'Pacientes', icone: 'paciente', href: '/pacientes' });
  // Escalas de cuidadores por turno: técnico e administrativo (20/12/2026).
  if (responsavel) itens.push({ rotulo: 'Escalas', icone: 'calendario', href: '/escalas' as Href });
  // Visitas de supervisão (29/12/2026): a agenda completa de visitas da clínica (RT, administrativo e coordenadores).
  if (clinica && (clinica.tecnico || clinica.administrativo || clinica.profissional)) itens.push({ rotulo: 'Visitas de supervisão', icone: 'visita', href: '/visitas' as Href });
  // Contratos: só o administrativo (cria o contrato e cadastra o paciente e a família).
  if (clinica?.administrativo) itens.push({ rotulo: 'Contratos', icone: 'arquivo', href: '/contratos' as Href });
  // Financeiro: só o administrativo (faturas, pagamento e notas da clínica com a Nexxiva, 23/12/2026).
  if (clinica?.administrativo) itens.push({ rotulo: 'Financeiro', icone: 'dinheiro', href: '/financeiro' as Href });
  if (responsavel) {
    // Mensagens abre Equipe e Suporte Nexxiva no menu, como Relatórios (19/12/2026: antes eram abas).
    itens.push({
      rotulo: 'Mensagens',
      icone: 'convite',
      href: '/mensagens' as Href,
      contador: naoLidas ? naoLidas.equipe + naoLidas.suporte : undefined,
      subitens: [
        { rotulo: 'Equipe', href: '/mensagens/equipe' as Href, contador: naoLidas?.equipe },
        { rotulo: 'Suporte Nexxiva', href: '/mensagens/suporte' as Href, contador: naoLidas?.suporte },
      ],
    });
    itens.push({ rotulo: 'Equipe', icone: 'pessoas', href: '/equipe' });
    itens.push({ rotulo: 'Clínica', icone: 'predio', href: '/clinica' });
  } else if (clinica?.profissional) {
    // O profissional fala com o Suporte Nexxiva pela clínica (19/12/2026); as mensagens da equipe não são dele.
    itens.push({
      rotulo: 'Mensagens',
      icone: 'convite',
      href: '/mensagens' as Href,
      contador: naoLidas?.suporte || undefined,
      subitens: [{ rotulo: 'Suporte Nexxiva', href: '/mensagens/suporte' as Href, contador: naoLidas?.suporte }],
    });
  }
  // Relatórios: horas (técnico e administrativo) e eficiência (técnico e profissional).
  const relatorios: { rotulo: string; href: Href }[] = [];
  if (responsavel) relatorios.push({ rotulo: 'Horas trabalhadas', href: '/relatorios/horas' as Href });
  if (clinica && (clinica.tecnico || clinica.profissional)) relatorios.push({ rotulo: 'Eficiência', href: '/relatorios/eficiencia' as Href });
  if (clinica && (clinica.tecnico || clinica.profissional)) relatorios.push({ rotulo: 'Semanal para a família', href: '/relatorios/semanal' as Href });
  if (relatorios.length) itens.splice(responsavel ? itens.length - 1 : itens.length, 0, { rotulo: 'Relatórios', icone: 'arquivo', href: '/relatorios' as Href, subitens: relatorios });
  itens.push({ rotulo: 'Convites recebidos', icone: 'convite', href: '/convites' });
  itens.push({ rotulo: 'Configurações', icone: 'configuracoes', href: '/configuracoes' });

  return (
    <Moldura
      itens={itens}
      clinica={
        clinica
          ? { nome: clinica.nome, situacao: NOMES_SITUACAO[clinica.situacao], tom: clinica.situacao === 'ativa' ? 'sucesso' : clinica.situacao === 'suspensa' ? 'perigo' : 'atencao' }
          : null
      }
      pessoa={{ nome: nome ?? 'Você', detalhe: funcoesDe(clinica) }}
      aoSair={() => void sair().then(() => router.replace('/entrar'))}
      aoAbrirAssistente={clinica ? () => setAssistenteAberto(true) : undefined}>
      <Slot />
      {clinica ? <GavetaDoAssistente clinica={clinica} aberta={assistenteAberto} aoFechar={() => setAssistenteAberto(false)} /> : null}
    </Moldura>
  );
}
