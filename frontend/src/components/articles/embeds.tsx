import type { EmbedId } from "../../lib/articles/types";
import ComplexityMap from "../ml/pnp/ComplexityMap";
import FactoringRace from "./FactoringRace";
import RsaToy from "./RsaToy";

/** Interactive pieces an article can place between paragraphs. */
export const EMBEDS: Record<EmbedId, React.ReactNode> = {
  rsaToy: <RsaToy />,
  factoringRace: <FactoringRace />,
  complexityMap: <ComplexityMap initialStage={4} />,
};
