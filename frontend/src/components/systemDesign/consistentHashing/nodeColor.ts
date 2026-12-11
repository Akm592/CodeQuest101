// One colour per server name, in the order servers join.

import { NODE_POOL } from "../../../lib/sysdesign/consistentHashing";
import { C, CLUSTER } from "../../ml/colors";

export const nodeColor = (n: string) => {
  const i = NODE_POOL.indexOf(n as (typeof NODE_POOL)[number]);
  return i < 0 ? C.muted : CLUSTER[i % CLUSTER.length];
};
