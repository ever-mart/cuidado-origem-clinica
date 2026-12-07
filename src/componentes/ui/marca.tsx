/**
 * marca.tsx — o ícone e o logo horizontal do painel (assets/marca/, regras em
 * assets/marca/README.md). Use sempre estes componentes, nunca a imagem solta.
 *
 * - IconeDaMarca: o quadrado azul-marinho com o coração (menu recolhido).
 * - LogoHorizontal: ícone + "Cuidado Origem" + "CLÍNICA · HOME CARE".
 *   `negativo` = para fundo escuro (texto branco). Proporção 535 × 110.
 */
import { Image } from 'react-native';

const ICONE = require('../../../assets/marca/icone-192.png');
const LOGO = require('../../../assets/marca/logo-horizontal.png');
const LOGO_NEGATIVO = require('../../../assets/marca/logo-horizontal-negativo.png');

export function IconeDaMarca({ tamanho = 32 }: { tamanho?: number }) {
  return <Image source={ICONE} accessibilityLabel="Cuidado Origem - Clínica" style={{ width: tamanho, height: tamanho, borderRadius: tamanho * 0.22 }} />;
}

export function LogoHorizontal({ largura = 200, negativo }: { largura?: number; negativo?: boolean }) {
  return (
    <Image
      source={negativo ? LOGO_NEGATIVO : LOGO}
      accessibilityLabel="Cuidado Origem - Clínica · Home Care"
      resizeMode="contain"
      style={{ width: largura, height: Math.round((largura * 110) / 535) }}
    />
  );
}
