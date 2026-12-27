/**
 * sessao.tsx — quem está no painel e em qual clínica.
 *
 * - Sem login: as telas mandam para /entrar.
 * - Com login: carrega as clínicas de que a pessoa faz parte. Se for mais de
 *   uma, ela escolhe (a escolha fica neste navegador).
 * - A cada 5 minutos e ao voltar para a aba, confere se este navegador ainda
 *   vale (entrar no painel em outro navegador desconecta este) e se a pessoa
 *   ainda pode usar o painel (cuidadores e familiares não podem).
 */
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { chaveDoNavegador } from '@/servidor/ambiente';
import { dadosDoAparelho } from '@/servidor/aparelho';
import { servidor } from '@/servidor/cliente';
import { minhasClinicas, possoUsarPainel, sessaoAindaVale, type MinhaClinica } from '@/servidor/clinica';
import { MSG_SEM_ACESSO_PAINEL } from '@/servidor/contas';

const CHAVE_CLINICA = chaveDoNavegador('cuidado-origem-clinica.clinica');

type Estado = {
  /** undefined = ainda carregando. */
  sessao: Session | null | undefined;
  /** Nome de quem está no painel (perfil do Cuidado em Dia). */
  nome: string | null;
  clinicas: MinhaClinica[] | undefined;
  /** A clínica em uso (null = nenhuma escolhida ou nenhuma disponível). */
  clinica: MinhaClinica | null;
  /** Aviso para a tela de entrada (ex.: desconectado por outro navegador). */
  aviso: string | null;
  erro: string | null;
  escolherClinica: (id: string | null) => void;
  /** O nome mudou no Perfil: atualiza o topo da tela na hora. */
  mudarNome: (nome: string) => void;
  recarregarClinicas: () => Promise<void>;
  sair: (aviso?: string) => Promise<void>;
};

const Contexto = createContext<Estado | null>(null);

function lerEscolha(): string | null {
  try {
    return globalThis.localStorage?.getItem(CHAVE_CLINICA) ?? null;
  } catch {
    return null;
  }
}

function gravarEscolha(id: string | null) {
  try {
    if (id) globalThis.localStorage?.setItem(CHAVE_CLINICA, id);
    else globalThis.localStorage?.removeItem(CHAVE_CLINICA);
  } catch {
    // sem localStorage: a escolha vale só nesta aba
  }
}

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined);
  // A lista vale só para a conta que a carregou (trocar de conta = carregar de novo).
  const [carregadas, setCarregadas] = useState<{ dono: string; lista: MinhaClinica[] } | null>(null);
  const [escolhida, setEscolhida] = useState<string | null>(lerEscolha);
  const [perfil, setPerfil] = useState<{ dono: string; nome: string } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const auth = servidor().auth;
    void auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = auth.onAuthStateChange((_evento, nova) => setSessao(nova));
    return () => data.subscription.unsubscribe();
  }, []);

  const usuarioId = sessao?.user.id ?? null;

  const clinicas = usuarioId && carregadas?.dono === usuarioId ? carregadas.lista : undefined;
  const nome = usuarioId && perfil?.dono === usuarioId ? perfil.nome : null;

  useEffect(() => {
    if (!usuarioId) return;
    let vivo = true;
    void servidor()
      .from('perfis')
      .select('nome')
      .eq('id', usuarioId)
      .maybeSingle()
      .then(({ data }) => {
        const n = typeof data?.nome === 'string' ? data.nome.trim() : '';
        if (vivo && n) setPerfil({ dono: usuarioId, nome: n });
      });
    return () => {
      vivo = false;
    };
  }, [usuarioId]);

  const recarregarClinicas = useCallback(async () => {
    if (!usuarioId) return;
    try {
      const lista = await minhasClinicas();
      setCarregadas({ dono: usuarioId, lista });
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setCarregadas({ dono: usuarioId, lista: [] });
    }
  }, [usuarioId]);

  useEffect(() => {
    if (!usuarioId) return;
    let vivo = true;
    minhasClinicas().then(
      (lista) => {
        if (!vivo) return;
        setCarregadas({ dono: usuarioId, lista });
        setErro(null);
      },
      (e: unknown) => {
        if (!vivo) return;
        setErro(e instanceof Error ? e.message : String(e));
        setCarregadas({ dono: usuarioId, lista: [] });
      }
    );
    return () => {
      vivo = false;
    };
  }, [usuarioId]);

  const sair = useCallback(async (motivo?: string) => {
    setAviso(motivo ?? null);
    setCarregadas(null);
    await servidor().auth.signOut({ scope: 'local' }).catch(() => undefined);
  }, []);

  // Este navegador ainda vale? (ao voltar para a aba e a cada 5 minutos)
  useEffect(() => {
    if (!usuarioId) return;
    let vivo = true;
    async function conferir() {
      try {
        if (vivo && !(await sessaoAindaVale(dadosDoAparelho().codigo))) {
          await sair('O painel foi aberto com a sua conta em outro navegador. Entre de novo para continuar aqui.');
          return;
        }
        // Cuidador e familiar não usam o painel (ex.: a função mudou para só cuidador).
        if (vivo && !(await possoUsarPainel())) await sair(MSG_SEM_ACESSO_PAINEL);
      } catch {
        // sem internet: confere na próxima vez
      }
    }
    void conferir();
    const intervalo = setInterval(() => void conferir(), 5 * 60 * 1000);
    const aoVoltar = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') void conferir();
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      vivo = false;
      clearInterval(intervalo);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [usuarioId, sair]);

  const mudarNome = useCallback(
    (novo: string) => {
      if (usuarioId) setPerfil({ dono: usuarioId, nome: novo });
    },
    [usuarioId]
  );

  const escolherClinica = useCallback((id: string | null) => {
    gravarEscolha(id);
    setEscolhida(id);
  }, []);

  const clinica = useMemo(() => {
    if (!clinicas || clinicas.length === 0) return null;
    if (clinicas.length === 1) return clinicas[0];
    return clinicas.find((c) => c.id === escolhida) ?? null;
  }, [clinicas, escolhida]);

  const valor = useMemo<Estado>(
    () => ({ sessao, nome, clinicas, clinica, aviso, erro, escolherClinica, mudarNome, recarregarClinicas, sair }),
    [sessao, nome, clinicas, clinica, aviso, erro, escolherClinica, mudarNome, recarregarClinicas, sair]
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSessao(): Estado {
  const v = useContext(Contexto);
  if (!v) throw new Error('useSessao fora do SessaoProvider');
  return v;
}
