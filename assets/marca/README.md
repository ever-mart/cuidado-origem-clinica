# Marca — Cuidado Origem - Clínica

Opção **N** aprovada em 07/12/2026: coração verde-água com um selo coral e uma cruz branca no
centro, sobre um quadrado azul-marinho de cantos arredondados. As cores são as do Cuidado em Dia.

## Arquivos

| Arquivo | Uso |
|---|---|
| `icone.svg` | Original do ícone (vetor). Use este para gerar qualquer outro tamanho. |
| `icone-pequeno.svg` | Versão para 16 px: selo e cruz mais grossos, para continuarem visíveis. |
| `icone-mascaravel.svg` | Ícone de app web (PWA) "maskable": fundo cheio, desenho dentro da área segura. |
| `favicon.ico` | Aba do navegador (16, 32 e 48 px). |
| `icone-16.png` · `icone-32.png` · `icone-48.png` | Favicons em PNG. |
| `apple-touch-icon.png` | Atalho na tela inicial do iPhone/iPad (180 px). |
| `icone-192.png` · `icone-512.png` | Manifesto do app web. |
| `icone-mascaravel-512.png` | Manifesto do app web, `"purpose": "maskable"`. |
| `icone-1024.png` | Materiais e apresentações. |

## Cores

| Cor | Hex | Onde |
|---|---|---|
| Azul-marinho | `#0B3672` | Fundo do ícone, "Cuidado Origem" |
| Verde-água (ícone) | `#20C9BD` | Coração |
| Verde-água (texto) | `#0E9C96` | "CLÍNICA · HOME CARE" sobre fundo claro |
| Coral | `#FF7461` | Selo |
| Branco | `#FFFFFF` | Cruz; textos sobre fundo escuro |

## Logo horizontal

Ícone à esquerda e, à direita, em duas linhas:

- **Cuidado Origem**: peso 800, azul-marinho (branco sobre fundo escuro);
- **CLÍNICA · HOME CARE**: peso 800, cerca de metade do tamanho, espaçamento entre letras largo,
  verde-água `#0E9C96` (`#20C9BD` sobre fundo escuro).

No painel, o logo horizontal é montado com o `icone.svg` e texto em HTML, na fonte de títulos do
painel (**Sora** 700, a mesma do Cuidado em Dia). O canvas das opções usou Nunito só como
rascunho. A versão em arquivo (SVG com o texto convertido em curvas, para materiais fora do painel)
ainda falta: precisa do arquivo da fonte escolhida.

O favicon do painel está ligado em `app.json` (`expo.web.favicon`).
