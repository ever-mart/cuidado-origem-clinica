/**
 * detalhe-da-visita.tsx — o que foi registrado numa visita de supervisão
 * (respostas do roteiro, fotos, observações, orientações para o cuidador e o
 * resumo enviado à família). Só para quem vê os registros do paciente (RT e
 * equipe) e para quem visitou; o banco confere.
 */
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';

import { Faixa } from '@/componentes/ui/avisos';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { dataHora } from '@/regras/chat/pdf';
import { dataBr, dataEHora, lerVisita, linkDaFotoDaVisita, respostaEmTexto, SECOES, type VisitaCompleta } from '@/servidor/visitas';
import { useCores } from '@/tema/tema';
import { esp, raio, type Tom } from '@/tema/tokens';

const TOM_DO_STATUS: Record<string, Tom> = { ok: 'sucesso', atencao: 'atencao', problema: 'perigo' };

function Foto({ caminho, legenda }: { caminho: string; legenda?: string }) {
  const c = useCores();
  const [link, setLink] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    linkDaFotoDaVisita(caminho)
      .then((l) => vivo && setLink(l))
      .catch(() => vivo && setLink(null));
    return () => {
      vivo = false;
    };
  }, [caminho]);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={legenda ? `Foto: ${legenda}. Abrir` : 'Abrir foto'}
      disabled={!link}
      onPress={() => link && void Linking.openURL(link)}
      style={{ width: 120, gap: 4 }}>
      <View style={{ width: 120, height: 90, borderRadius: raio.m, overflow: 'hidden', borderWidth: 1, borderColor: c.borda, backgroundColor: c.superficie2, alignItems: 'center', justifyContent: 'center' }}>
        {link ? (
          <Image source={{ uri: link }} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
        ) : (
          <Texto suave pequeno>
            {link === null ? 'Sem acesso' : 'Carregando…'}
          </Texto>
        )}
      </View>
      {legenda ? (
        <Texto suave pequeno linhas={2}>
          {legenda}
        </Texto>
      ) : null}
    </Pressable>
  );
}

export function DetalheDaVisita({ id, hoje }: { id: string; hoje: string }) {
  const c = useCores();
  const [v, setV] = useState<VisitaCompleta | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    lerVisita(id)
      .then((x) => vivo && setV(x))
      .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, [id]);

  if (erro) return <Faixa tom="perigo" texto={erro} />;
  if (!v) return <Esqueleto linhas={8} />;

  const respondidos = v.itens.filter((it) => {
    const r = v.respostas[it.id];
    return r && (r.valor !== undefined || r.obs || r.fotos?.length);
  }).length;

  return (
    <View style={{ gap: esp[4] }}>
      <View style={{ gap: 2 }}>
        <Texto>
          {v.situacao === 'feita' && v.feitaEm ? `Feita em ${dataHora(v.feitaEm)}` : `Marcada para ${dataEHora(v.dataPrevista, v.hora)}`}
          {v.feitaPor || v.visitante ? ` por ${v.feitaPor || v.visitante}` : ''}
          {v.funcao ? `, ${v.funcao.toLowerCase()}` : ''}.
        </Texto>
        <Texto suave pequeno>
          {v.tipo === 'extra' ? 'Visita extra. ' : ''}
          {v.itens.length ? `${respondidos} de ${v.itens.length} itens respondidos` : 'Ainda não aberta no app'}
          {v.versaoDoRoteiro !== null ? ` · roteiro ${v.versaoDoRoteiro === 0 ? 'modelo Nexxiva' : `versão ${v.versaoDoRoteiro}`}` : ''}.
        </Texto>
      </View>

      {SECOES.map((nome, si) => {
        const itens = v.itens.filter((x) => x.secao === si);
        if (!itens.length) return null;
        return (
          <View key={nome} style={{ gap: esp[2] }}>
            <Titulo nivel={3}>{nome}</Titulo>
            {itens.map((it) => {
              const r = v.respostas[it.id];
              return (
                <View key={it.id} style={{ gap: esp[1], paddingVertical: esp[2], borderTopWidth: 1, borderTopColor: c.borda }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[2] }}>
                    <Texto peso="medio" estilo={{ flexGrow: 1, flexBasis: 200 }}>
                      {it.texto}
                    </Texto>
                    {it.origem === 'paciente' ? <Etiqueta texto="Só deste paciente" tom="info" icone={null} pequena /> : null}
                    {it.tipo === 'status' && typeof r?.valor === 'string' ? (
                      <Etiqueta texto={respostaEmTexto(it, r)} tom={TOM_DO_STATUS[r.valor] ?? 'neutra'} icone={null} />
                    ) : it.tipo !== 'foto' ? (
                      <Texto suave={!r || r.valor === undefined}>{respostaEmTexto(it, r)}</Texto>
                    ) : null}
                  </View>
                  {r?.obs ? <Texto suave>{r.obs}</Texto> : null}
                  {it.tipo === 'foto' ? (
                    r?.fotos?.length ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
                        {r.fotos.map((f) => (
                          <Foto key={f} caminho={f} />
                        ))}
                      </View>
                    ) : (
                      <Texto suave pequeno>
                        Sem foto.
                      </Texto>
                    )
                  ) : null}
                </View>
              );
            })}
          </View>
        );
      })}

      {v.fotos.length ? (
        <View style={{ gap: esp[2] }}>
          <Titulo nivel={3}>Fotos da visita</Titulo>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
            {v.fotos.map((f) => (
              <Foto key={f.caminho} caminho={f.caminho} legenda={f.legenda} />
            ))}
          </View>
        </View>
      ) : null}

      {v.observacoes ? (
        <View style={{ gap: esp[1] }}>
          <Titulo nivel={3}>Observações</Titulo>
          <Texto>{v.observacoes}</Texto>
        </View>
      ) : null}

      <View style={{ gap: esp[2] }}>
        <Titulo nivel={3}>Orientações para o cuidador</Titulo>
        {v.orientacoes.length === 0 ? (
          <Texto suave>Nenhuma orientação.</Texto>
        ) : (
          v.orientacoes.map((o, i) => {
            const atrasada = !o.feitaEm && o.prazo && o.prazo < hoje && v.situacao === 'feita';
            return (
              <View key={o.id ?? i} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[2], paddingVertical: esp[1] + 2, borderTopWidth: 1, borderTopColor: c.borda }}>
                <View style={{ flexGrow: 1, flexBasis: 220, gap: 2 }}>
                  <Texto>{o.texto}</Texto>
                  <Texto suave pequeno>
                    {o.prazo ? `Prazo: até ${dataBr(o.prazo)}` : 'A partir do dia da visita'}
                  </Texto>
                </View>
                {v.situacao !== 'feita' ? (
                  <Etiqueta texto="Rascunho" tom="neutra" icone={null} pequena />
                ) : o.feitaEm ? (
                  <Etiqueta texto={`Feita ${dataHora(o.feitaEm)}${o.feitaPor ? ` · ${o.feitaPor}` : ''}`} tom="sucesso" icone="ok" pequena />
                ) : (
                  <Etiqueta texto={atrasada ? 'Passou do prazo' : 'Em aberto'} tom={atrasada ? 'perigo' : 'atencao'} icone={null} pequena />
                )}
              </View>
            );
          })
        )}
      </View>

      {v.resumo ? (
        <View style={{ gap: esp[2], borderWidth: 1, borderColor: c.borda, borderRadius: raio.m, padding: esp[4], backgroundColor: c.superficie2 }}>
          <Titulo nivel={3}>Resumo enviado à família</Titulo>
          {v.resumo.blocos.length === 0 ? (
            <Texto suave>Nenhum item do roteiro estava marcado para a família.</Texto>
          ) : (
            v.resumo.blocos.map((b, i) => (
              <View key={i} style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2], alignItems: 'center' }}>
                  <Texto peso="medio">{b.titulo}</Texto>
                  {b.valor ? <Etiqueta texto={b.valor} tom={b.tom === 'ok' ? 'sucesso' : b.tom === 'atencao' ? 'atencao' : b.tom === 'problema' ? 'perigo' : 'neutra'} icone={null} pequena /> : null}
                </View>
                {b.texto ? <Texto suave>{b.texto}</Texto> : null}
              </View>
            ))
          )}
          {v.resumo.orientacoes.length ? (
            <Texto suave pequeno>
              A família também recebeu {v.resumo.orientacoes.length === 1 ? "a orientação combinada" : `as ${v.resumo.orientacoes.length} orientações combinadas`} com o cuidador.
            </Texto>
          ) : null}
          <Texto suave pequeno>
            A família vê no app Cuidado em Dia, em Relatórios. As fotos e os itens não marcados ficam só com a clínica.
          </Texto>
        </View>
      ) : null}
    </View>
  );
}
