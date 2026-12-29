/**
 * roteiro-da-clinica.tsx — Configurações › Roteiro da visita de supervisão
 * (protótipo aprovado em 29/12/2026, variante B).
 *
 * Começa fechado (recolhido), como todo item novo de Configurações (preferência
 * do Everson). Aberto: o roteiro em quatro seções fixas (as do modelo Nexxiva).
 * Dentro de cada seção, o responsável técnico acrescenta, tira e reordena itens,
 * muda o texto, o tipo de resposta, se é obrigatório e se vai para a família.
 * "Salvar como versão N" grava uma versão nova; as visitas já feitas guardam o
 * roteiro da época. Itens de um paciente só ficam no plano de cuidados dele.
 * Os outros perfis veem o roteiro sem mudar.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao, BotaoIcone } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Icone } from '@/componentes/ui/icone';
import { SelecaoDigitavel } from '@/componentes/ui/selecao-digitavel';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { dataHora } from '@/regras/chat/pdf';
import {
  idNovo,
  NOMES_DOS_TIPOS,
  ORDEM_DOS_TIPOS,
  roteiroDaClinica,
  salvarRoteiroDaClinica,
  SECOES,
  type ItemDoRoteiro,
  type RoteiroDaClinica,
  type TipoDeResposta,
} from '@/servidor/visitas';
import { useCores } from '@/tema/tema';
import { esp, raio } from '@/tema/tokens';

/** Caixinha de marcar (Obrigatório, Vai para a família). */
export function Marcar({ rotulo, marcado, aoMudar, desabilitado }: { rotulo: string; marcado: boolean; aoMudar: () => void; desabilitado?: boolean }) {
  const c = useCores();
  return (
    <Pressable
      role="checkbox"
      aria-checked={marcado}
      accessibilityLabel={rotulo}
      disabled={desabilitado}
      onPress={aoMudar}
      style={{ flexDirection: 'row', alignItems: 'center', gap: esp[1] + 2, opacity: desabilitado ? 0.5 : 1 }}>
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 5,
          borderWidth: 1.5,
          borderColor: marcado ? c.destaque : c.borda,
          backgroundColor: marcado ? c.destaque : c.superficie,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {marcado ? <Icone nome="ok" cor={c.destaqueTexto} tamanho={13} /> : null}
      </View>
      <Texto pequeno>{rotulo}</Texto>
    </Pressable>
  );
}

const OPCOES_DE_TIPO = ORDEM_DOS_TIPOS.map((t) => ({ rotulo: NOMES_DOS_TIPOS[t], valor: t }));

/** Uma linha do editor. */
function LinhaDoItem({
  item,
  primeiro,
  ultimo,
  mudar,
  mover,
  tirar,
}: {
  item: ItemDoRoteiro;
  primeiro: boolean;
  ultimo: boolean;
  mudar: (m: Partial<ItemDoRoteiro>) => void;
  mover: (dir: -1 | 1) => void;
  tirar: () => void;
}) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[2], paddingVertical: esp[2], borderTopWidth: 1, borderTopColor: c.borda }}>
      <View style={{ flexDirection: 'row' }}>
        {primeiro ? <View style={{ width: 32 }} /> : <BotaoIcone icone="acima" rotulo="Subir" onPress={() => mover(-1)} />}
        {ultimo ? <View style={{ width: 32 }} /> : <BotaoIcone icone="abaixo" rotulo="Descer" onPress={() => mover(1)} />}
      </View>
      <View style={{ flexGrow: 1, flexBasis: 240, minWidth: 200 }}>
        <Campo value={item.texto} onChangeText={(texto) => mudar({ texto })} maxLength={120} accessibilityLabel="Texto do item" />
      </View>
      <SelecaoDigitavel<TipoDeResposta> rotulo="Tipo de resposta" opcoes={OPCOES_DE_TIPO} valor={item.tipo} aoEscolher={(tipo) => mudar({ tipo })} largura={190} />
      {item.tipo === 'numero' ? (
        <View style={{ width: 120 }}>
          <Campo value={item.unidade ?? ''} onChangeText={(unidade) => mudar({ unidade })} placeholder="Unidade" maxLength={30} accessibilityLabel="Unidade" />
        </View>
      ) : null}
      <Marcar rotulo="Obrigatório" marcado={item.obrigatorio} aoMudar={() => mudar({ obrigatorio: !item.obrigatorio })} />
      <Marcar rotulo="Vai para a família" marcado={item.tipo !== 'foto' && item.familia} desabilitado={item.tipo === 'foto'} aoMudar={() => mudar({ familia: !item.familia })} />
      <Etiqueta texto={item.modelo ? 'Do modelo Nexxiva' : 'Item da clínica'} tom={item.modelo ? 'neutra' : 'info'} icone={null} pequena />
      <BotaoIcone icone="lixeira" rotulo="Tirar do roteiro" onPress={tirar} />
    </View>
  );
}

function Editor({ org, inicial, aoSalvar }: { org: string; inicial: RoteiroDaClinica; aoSalvar: (r: RoteiroDaClinica) => void }) {
  const c = useCores();
  const avisar = useAvisos();
  const [itens, setItens] = useState<ItemDoRoteiro[]>(inicial.itens);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const mudou = JSON.stringify(itens) !== JSON.stringify(inicial.itens);
  const pode = inicial.podeMudar;

  const mudarItem = (id: string, m: Partial<ItemDoRoteiro>) => setItens((l) => l.map((x) => (x.id === id ? { ...x, ...m } : x)));
  const mover = (id: string, dir: -1 | 1) =>
    setItens((l) => {
      const i = l.findIndex((x) => x.id === id);
      let j = i + dir;
      while (j >= 0 && j < l.length && l[j].secao !== l[i].secao) j += dir;
      if (j < 0 || j >= l.length) return l;
      const novo = l.slice();
      [novo[i], novo[j]] = [novo[j], novo[i]];
      return novo;
    });
  const adicionar = (secao: number) =>
    setItens((l) => {
      const novo: ItemDoRoteiro = { id: idNovo(), secao, texto: '', tipo: 'status', obrigatorio: false, familia: false, modelo: false };
      const ultimoDaSecao = l.map((x) => x.secao).lastIndexOf(secao);
      const pos = ultimoDaSecao >= 0 ? ultimoDaSecao + 1 : l.filter((x) => x.secao < secao).length;
      return [...l.slice(0, pos), novo, ...l.slice(pos)];
    });

  const foraDeUso = inicial.modelo.filter((m) => !itens.some((x) => x.id === m.id)).length;

  async function salvar() {
    setErro(null);
    if (itens.some((x) => x.texto.trim().length < 2)) {
      setErro('Cada item precisa de um texto (pelo menos 2 letras).');
      return;
    }
    setSalvando(true);
    try {
      const r = await salvarRoteiroDaClinica(org, itens);
      setItens(r.itens);
      aoSalvar({ ...inicial, versao: r.versao, itens: r.itens, criadoEm: new Date().toISOString() });
      avisar(r.versao === inicial.versao ? 'Nada mudou no roteiro.' : `Roteiro salvo como versão ${r.versao}.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={{ gap: esp[3] }}>
      <Texto suave>
        Começa pelo modelo da Nexxiva. As quatro seções ficam fixas, e dentro delas a clínica adiciona, tira e reordena itens, escolhe o tipo de resposta e o que
        aparece para a família. Itens de um paciente só, como um curativo, entram no plano de cuidados dele.
      </Texto>
      <Texto suave pequeno>
        {inicial.versao === 0
          ? 'Em uso: o modelo da Nexxiva (a clínica ainda não salvou uma versão própria).'
          : `Versão ${inicial.versao} em uso${inicial.criadoEm ? ` desde ${dataHora(inicial.criadoEm)}` : ''}${inicial.criadoPor ? `, salva por ${inicial.criadoPor}` : ''}. As visitas já feitas guardam o roteiro da época.`}
      </Texto>
      {pode ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[2] }}>
          <Botao titulo="Restaurar modelo Nexxiva" variante="secundario" pequeno desabilitado={salvando} onPress={() => setItens(inicial.modelo)} />
          {mudou ? <Botao titulo="Desfazer mudanças" variante="discreto" pequeno desabilitado={salvando} onPress={() => setItens(inicial.itens)} /> : null}
          <Botao titulo={`Salvar como versão ${inicial.versao + 1}`} pequeno ocupado={salvando} desabilitado={!mudou} onPress={() => void salvar()} />
        </View>
      ) : (
        <Faixa tom="info" texto="Você vê o roteiro. Quem muda é o responsável técnico." />
      )}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {SECOES.map((nome, si) => {
        const doGrupo = itens.filter((x) => x.secao === si);
        return (
          <View key={nome} style={{ borderWidth: 1, borderColor: c.borda, borderRadius: raio.m, paddingHorizontal: esp[3], paddingTop: esp[3], paddingBottom: pode ? esp[2] : esp[3], gap: esp[1] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], paddingBottom: esp[2] }}>
              <Titulo nivel={3}>{nome}</Titulo>
              <Texto suave pequeno>
                Seção do modelo Nexxiva
              </Texto>
            </View>
            {doGrupo.length === 0 ? (
              <Texto suave pequeno>
                Nenhum item nesta seção.
              </Texto>
            ) : pode ? (
              doGrupo.map((x, k) => (
                <LinhaDoItem
                  key={x.id}
                  item={x}
                  primeiro={k === 0}
                  ultimo={k === doGrupo.length - 1}
                  mudar={(m) => mudarItem(x.id, m)}
                  mover={(d) => mover(x.id, d)}
                  tirar={() => setItens((l) => l.filter((y) => y.id !== x.id))}
                />
              ))
            ) : (
              doGrupo.map((x) => (
                <View key={x.id} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp[2], paddingVertical: esp[1] + 2, borderTopWidth: 1, borderTopColor: c.borda }}>
                  <Texto estilo={{ flexGrow: 1, flexBasis: 220 }}>{x.texto}</Texto>
                  <Texto suave pequeno>
                    {NOMES_DOS_TIPOS[x.tipo]}
                    {x.obrigatorio ? ' · obrigatório' : ''}
                    {x.familia ? ' · vai para a família' : ''}
                  </Texto>
                </View>
              ))
            )}
            {pode ? (
              <View style={{ alignItems: 'flex-start' }}>
                <Botao titulo={`Adicionar item em ${nome}`} icone="mais" variante="discreto" pequeno onPress={() => adicionar(si)} />
              </View>
            ) : null}
          </View>
        );
      })}
      <Texto suave pequeno>
        {foraDeUso > 0
          ? `${foraDeUso} ${foraDeUso === 1 ? 'item do modelo Nexxiva não está' : 'itens do modelo Nexxiva não estão'} em uso. "Restaurar modelo Nexxiva" traz todos de volta.`
          : 'Todos os itens do modelo Nexxiva estão em uso.'}
      </Texto>
    </View>
  );
}

/** O cartão de Configurações, recolhido por padrão. */
export function RoteiroDaVisitaNasConfiguracoes({ org }: { org: string }) {
  const c = useCores();
  const [aberto, setAberto] = useState(false);
  const [roteiro, setRoteiro] = useState<RoteiroDaClinica | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setRoteiro(await roteiroDaClinica(org));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [org]);

  useEffect(() => {
    if (aberto && !roteiro) void carregar();
  }, [aberto, roteiro, carregar]);

  const resumo = useMemo(() => (roteiro ? `${roteiro.itens.length} itens · ${roteiro.versao === 0 ? 'modelo Nexxiva' : `versão ${roteiro.versao}`}` : null), [roteiro]);

  return (
    <View style={{ backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, borderRadius: raio.g, overflow: 'hidden' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        accessibilityLabel={`Roteiro da visita de supervisão, ${aberto ? 'aberto' : 'fechado'}`}
        onPress={() => setAberto((v) => !v)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: esp[3], paddingHorizontal: esp[5], paddingVertical: esp[4] }}>
        <Icone nome={aberto ? 'acima' : 'abaixo'} cor={c.textoSuave} tamanho={20} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
            <Titulo nivel={2}>Roteiro da visita de supervisão</Titulo>
            <Etiqueta texto="Novo" tom="info" icone={null} pequena />
            {resumo ? <Etiqueta texto={resumo} tom="neutra" icone={null} pequena /> : null}
          </View>
          <Texto suave pequeno>
            O que quem visita preenche no Cuidado em Dia e o que vai para a família
          </Texto>
        </View>
      </Pressable>
      {aberto ? (
        <View style={{ paddingHorizontal: esp[5], paddingBottom: esp[4] }}>
          {erro ? <Faixa tom="perigo" texto={erro} /> : !roteiro ? <Esqueleto linhas={6} /> : <Editor key={roteiro.versao} org={org} inicial={roteiro} aoSalvar={setRoteiro} />}
        </View>
      ) : null}
    </View>
  );
}
