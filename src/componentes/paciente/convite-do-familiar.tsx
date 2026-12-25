/**
 * convite-do-familiar.tsx — "Convites em aberto" da aba Família do paciente.
 *
 * Pedido do Everson (15/12/2026): o administrativo clica num convite em aberto,
 * vê o CPF e o nome, corrige o CPF se precisar e reenvia. Reenviar APAGA o
 * convite anterior e manda um novo, com prazo de 30 dias (migração
 * 20270122120000 do Cuidado em Dia). Se era o convite do familiar indicado, o
 * novo continua sendo o do indicado.
 *
 * Convites feitos antes dessa migração não têm o CPF guardado: o painel pede
 * para digitar o CPF de novo.
 */
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { CpfDoFamiliar, familiarCompleto, type ContaDoFamiliar } from '@/componentes/cpf-do-familiar';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { aplicarMascara } from '@/componentes/ui/campo';
import { Esqueleto } from '@/componentes/ui/estados';
import { Icone } from '@/componentes/ui/icone';
import { Texto } from '@/componentes/ui/texto';
import { reenviarConviteDoFamiliarEditado } from '@/servidor/contas';
import { verConviteDoFamiliar, type ConviteDaFamilia, type ConviteDaFamiliaAberto } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

/** Uma linha de "Convites em aberto": clicar abre o convite para ver, editar e reenviar. */
export function ConviteDaFamiliaEmAberto({
  v,
  clinica,
  aberto,
  aoAbrir,
  aoFechar,
  aoReenviar,
}: {
  v: ConviteDaFamilia;
  clinica: string;
  aberto: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
  aoReenviar: () => Promise<void>;
}) {
  const c = useCores();
  return (
    <View style={{ gap: esp[3], borderRadius: raio.m, borderWidth: aberto ? 1 : 0, borderColor: c.borda, padding: aberto ? esp[3] : 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={aberto ? `Fechar o convite de ${v.rotulo}` : `Abrir o convite de ${v.rotulo}`}
        onPress={aberto ? aoFechar : aoAbrir}
        style={(s: { hovered?: boolean; pressed: boolean }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: esp[3],
          borderRadius: raio.m,
          padding: esp[2],
          backgroundColor: s.hovered || s.pressed ? c.superficie2 : 'transparent',
        })}>
        <Icone nome="convite" cor={c.info} />
        <View style={{ flex: 1 }}>
          <Texto peso="forte">{v.rotulo}</Texto>
          <Texto suave pequeno>
            {v.indicado ? 'Familiar indicado' : 'Familiar'} · vale até {data(v.expiraEm)}
          </Texto>
        </View>
        <Texto suave pequeno>
          {aberto ? 'Fechar' : 'Ver e editar'}
        </Texto>
        <Icone nome="seta" cor={c.textoSuave} />
      </Pressable>
      {aberto ? <EditorDoConvite convite={v.id} clinica={clinica} aoFechar={aoFechar} aoReenviar={aoReenviar} /> : null}
    </View>
  );
}

/** Corrigir o CPF ou o nome de um convite em aberto e reenviar (também em Contratos → a pessoa). */
export function EditorDoConvite({
  convite,
  clinica,
  aoFechar,
  aoReenviar,
}: {
  convite: string;
  clinica: string;
  aoFechar: () => void;
  aoReenviar: () => Promise<void>;
}) {
  const avisar = useAvisos();
  const [dados, setDados] = useState<ConviteDaFamiliaAberto | null>(null);
  const [erroAoAbrir, setErroAoAbrir] = useState<string | null>(null);
  const [cpf, setCpf] = useState('');
  const [nome, setNome] = useState('');
  const [conta, setConta] = useState<ContaDoFamiliar | null>(null);
  const aoConferir = useCallback((r: ContaDoFamiliar) => setConta(r), []);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    verConviteDoFamiliar(convite).then(
      (d) => {
        if (!vivo) return;
        setDados(d);
        setCpf(d.cpf ? aplicarMascara(d.cpf, 'cpf') : '');
        setNome(d.nome ?? '');
      },
      (e: unknown) => vivo && setErroAoAbrir(e instanceof Error ? e.message : String(e))
    );
    return () => {
      vivo = false;
    };
  }, [convite]);

  if (erroAoAbrir) return <Faixa tom="perigo" texto={erroAoAbrir} />;
  if (!dados) return <Esqueleto linhas={3} />;

  const mudouCpf = !!dados.cpf && cpf.replace(/\D/g, '') !== dados.cpf;
  return (
    <View style={{ gap: esp[3] }}>
      <Texto suave pequeno>
        {dados.indicado ? 'Convite do familiar indicado' : 'Convite de familiar (só acompanha)'} · enviado em {data(dados.criadoEm)} · vale até{' '}
        {data(dados.expiraEm)}
      </Texto>
      {dados.cpf ? null : (
        <Faixa tom="info" texto="Este convite foi enviado antes de o painel guardar o CPF. Digite o CPF da pessoa para reenviar." />
      )}
      <CpfDoFamiliar clinica={clinica} cpf={cpf} aoMudarCpf={setCpf} nome={nome} aoMudarNome={setNome} aoConferir={aoConferir} />
      <Faixa
        tom="atencao"
        texto={`Reenviar apaga este convite e envia um novo${mudouCpf ? ' para o CPF corrigido' : ''}, com prazo de 30 dias. O convite anterior deixa de valer.`}
      />
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
        <Botao titulo="Fechar" variante="secundario" onPress={aoFechar} />
        <Botao
          titulo="Reenviar o convite"
          icone="convite"
          ocupado={ocupado}
          desabilitado={!familiarCompleto(cpf, nome, conta)}
          onPress={() => {
            setErro(null);
            setOcupado(true);
            reenviarConviteDoFamiliarEditado(convite, cpf, nome.trim())
              .then(async (r) => {
                avisar(
                  r.temConta
                    ? 'Convite reenviado. O anterior foi apagado; a pessoa aceita no app.'
                    : 'Convite reenviado. O anterior foi apagado; a pessoa cria a conta no Cuidado em Dia com este CPF e aceita.'
                );
                await aoReenviar();
              })
              .catch((e: unknown) => {
                setErro(e instanceof Error ? e.message : String(e));
                setOcupado(false);
              });
          }}
        />
      </View>
    </View>
  );
}
