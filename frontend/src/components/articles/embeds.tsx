import type { EmbedId } from "../../lib/articles/types";
import ComplexityMap from "../ml/pnp/ComplexityMap";
import RetryStorm from "../systemDesign/upi/RetryStorm";
import CertChainCheck from "./CertChainCheck";
import CryptoTimeline from "./CryptoTimeline";
import FactoringRace from "./FactoringRace";
import LatticeToy from "./LatticeToy";
import LethalTrifecta from "./LethalTrifecta";
import RsaToy from "./RsaToy";
import SpeedGap from "./SpeedGap";
import TspBudgetSearch from "./TspBudgetSearch";
import TspTwoClaims from "./TspTwoClaims";
import UpiBreakIt from "./UpiBreakIt";

/** Interactive pieces an article can place between paragraphs. */
export const EMBEDS: Record<EmbedId, React.ReactNode> = {
  rsaToy: <RsaToy />,
  factoringRace: <FactoringRace />,
  complexityMap: <ComplexityMap initialStage={4} />,
  speedGap: <SpeedGap />,
  lethalTrifecta: <LethalTrifecta />,
  upiBreakIt: <UpiBreakIt />,
  certChainCheck: <CertChainCheck />,
  cryptoTimeline: <CryptoTimeline />,
  latticeToy: <LatticeToy />,
  tspTwoClaims: <TspTwoClaims />,
  tspBudgetSearch: <TspBudgetSearch />,
  upiRetryStorm: (
    <div className="my-8">
      <RetryStorm />
    </div>
  ),
};
