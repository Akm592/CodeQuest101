// Class colours for the SVM page: −1 is teal, +1 is amber.

import { C } from "../colors";

export const labelColor = (label: number) => (label > 0 ? C.amber : C.teal);
