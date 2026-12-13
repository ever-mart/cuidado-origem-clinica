/**
 * relatorios/semanal/[contrato].tsx — revisão do relatório semanal de um paciente.
 *
 * À esquerda a página como a família vai ver (montada agora com os registros da
 * semana); à direita o recado e os botões. "Salvar rascunho" guarda só o recado;
 * "Enviar à família" guarda a página revisada e avisa a família no celular.
 * Enviado: mostra a página guardada (não muda mais).
 */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { svgDoRelatorio } from '@/componentes/paciente/relatorio/grafico';
import { imprimirRelatorio } from '@/componentes/paciente/relatorio/pdf';
import { htmlDoSemanal } from '@/componentes/semanal/html';
import { PreviaDoSemanal } from '@/componentes/semanal/previa';
import { Faixa } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { DuasColunas, Pagina } from '@/componentes/ui/pagina';
import { Texto } from '@/componentes/ui/texto';
import { dataHora } from '@/regras/chat/pdf';
import type { MinhaClinica } from '@/servidor/clinica';
import { logoParaRelatorio, logoPequeno, type LogoDaClinica } from '@/servidor/marca-clinica';
import {
  carregarSemanal,
  montarSemanal,
  salvarSemanal,
  semanaDe,
  semanalSalvo,
  type ConteudoSemanal,
  type DadosDoSemanal,
  type SemanalSalvo,
} from '@/servidor/semanal';
import { ComClinica } from '@/sessao/guarda';

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function Revisao({ clinica }: { clinica: MinhaClinica }) {
  const p = useLocalSearchParams<{ contrato: string; semana: string; paciente?: string }>();
  const contrato = String(p.contrato ?? '');
  const segunda = String(p.semana ?? '');
  const paciente = String(p.paciente ?? 'Paciente');
  const [salvo, setSalvo] = useState<SemanalSalvo | null | undefined>(undefined);
  const [dados, setDados] = useState<DadosDoSemanal | null>(null);
  const [recado, setRecado] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<'rascunho' | 'enviar' | null>(null);
  const [logo, setLogo] = useState<LogoDaClinica | undefined>(undefined);

  useEffect(() => {
    let vivo = true;
    logoParaRelatorio(clinica.id)
      .then((l) => logoPequeno(l))
      .then((l) => vivo && setLogo(l), () => vivo && setLogo(null));
    return () => {
      vivo = false;
    };
  }, [clinica.id]);

  useEffect(() => {
    let vivo = true;
    semanalSalvo(contrato, segunda)
      .then((s) => {
        if (!vivo) return;
        setSalvo(s);
        setRecado(s?.recado ?? '');
        if (s?.situacao !== 'enviado') return carregarSemanal(contrato, segunda, new Date()).then((d) => vivo && setDados(d));
      })
      .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, [contrato, segunda]);

  const enviado = salvo?.situacao === 'enviado' ? salvo : null;
  const conteudo: ConteudoSemanal | null = useMemo(() => {
    if (enviado?.conteudo) return enviado.conteudo;
    if (!dados || logo === undefined) return null;
    const base = montarSemanal(dados, { paciente, clinica: clinica.nome, recado, segunda }, (s) => svgDoRelatorio(s, 720, 200));
    return { ...base, html: htmlDoSemanal(base, new Date(), logo) };
  }, [enviado, dados, logo, paciente, clinica.nome, recado, segunda]);

  async function salvar(enviar: boolean) {
    setErro(null);
    setOk(null);
    setOcupado(enviar ? 'enviar' : 'rascunho');
    try {
      const r = await salvarSemanal(contrato, segunda, recado, enviar ? conteudo : null, enviar);
      if (enviar) {
        setSalvo({ situacao: 'enviado', recado, conteudo, salvo_em: new Date().toISOString(), enviado_em: r.enviado_em, enviado_por: '' });
        setOk(r.avisados ? `Enviado. ${r.avisados} ${r.avisados === 1 ? 'pessoa da família foi avisada' : 'pessoas da família foram avisadas'} no celular.` : 'Enviado. A família vê no app, em Relatórios da clínica.');
      } else {
        setOk('Rascunho salvo.');
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(null);
    }
  }

  const semana = segunda ? semanaDe(segunda) : null;
  return (
    <Pagina titulo={paciente} subtitulo={semana ? `Semanal para a família · semana de ${ddmm(semana.de)} a ${ddmm(semana.ate)}` : undefined}>
      <View style={{ flexDirection: 'row' }}>
        <Botao titulo="Voltar para a lista" icone="seta" variante="secundario" pequeno onPress={() => router.navigate('/relatorios/semanal' as Href)} />
      </View>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {ok ? <Faixa tom="sucesso" texto={ok} /> : null}
      <DuasColunas
        principal={conteudo ? <PreviaDoSemanal html={conteudo.html} titulo={`Relatório da semana de ${paciente}`} /> : <Cartao>{erro ? <Texto suave>Não foi possível montar o relatório.</Texto> : <Esqueleto linhas={10} />}</Cartao>}
        lateral={
          <Cartao titulo={enviado ? 'Enviado à família' : 'Revisão'} acao={<Etiqueta texto={enviado ? 'Enviado' : salvo ? 'Rascunho' : 'Para revisar'} tom={enviado ? 'sucesso' : salvo ? 'info' : 'atencao'} />}>
            {enviado ? (
              <Texto suave>{`Enviado em ${enviado.enviado_em ? dataHora(enviado.enviado_em) : '—'}${enviado.enviado_por ? ` por ${enviado.enviado_por}` : ''}. Depois de enviado, o relatório não muda mais.`}</Texto>
            ) : (
              <>
                <Campo
                  rotulo="Recado da equipe (opcional)"
                  value={recado}
                  onChangeText={(v) => setRecado(v.slice(0, 2000))}
                  multiline
                  numberOfLines={6}
                  placeholder="Ex.: Semana tranquila. Na quinta, a pressão subiu à tarde e o profissional de saúde foi avisado."
                  ajuda="Aparece no topo do relatório."
                />
                <Texto suave pequeno>Confira a página ao lado: é exatamente o que a família vai receber no app, com aviso no celular.</Texto>
                <Botao titulo="Enviar à família" icone="mandar" largo ocupado={ocupado === 'enviar'} desabilitado={!conteudo || !!ocupado} onPress={() => void salvar(true)} />
                <Botao titulo="Salvar rascunho" variante="secundario" largo ocupado={ocupado === 'rascunho'} desabilitado={!!ocupado} onPress={() => void salvar(false)} />
              </>
            )}
            <Botao titulo="Gerar PDF" icone="arquivo" variante="secundario" largo desabilitado={!conteudo} onPress={() => conteudo && imprimirRelatorio(conteudo.html)} />
          </Cartao>
        }
      />
    </Pagina>
  );
}

export default function TelaRevisaoSemanal() {
  return <ComClinica>{(clinica) => <Revisao clinica={clinica} />}</ComClinica>;
}
