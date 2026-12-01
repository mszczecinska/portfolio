import type { ImageMetadata } from "astro";
import akademia from "../assets/case-studies/Akademia/okładka.jpg";
import obrys from "../assets/case-studies/obrys/okładka projektu.jpg";

import miropoix from "../assets/case-studies/Miropoix/okładka.jpg";
import insightx from "../assets/case-studies/INX/hero-inx.png";

import readyset from "../assets/case-studies/readyset/readyset-cover.jpg";

import mova from "../assets/case-studies/mova/mova-cover.png";

import pureaura from "../assets/case-studies/PureAura/pureaura-cover.png";

const covers: Record<string, ImageMetadata> = {
  "akademia": akademia,
  "obrys": obrys,
  "miropoix": miropoix,
  "insightx": insightx,
  "readyset": readyset,
  "mova": mova,
  "pureaura": pureaura,
};

export function getProjectCover(slug: string): ImageMetadata | undefined {
  return covers[slug];
}
