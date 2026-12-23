// A connection: a curved line with an arrow, its settings as a short label, and
// a remove button while the line, or a block at either end, is selected.

import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import { X } from "lucide-react";
import * as React from "react";

import { C } from "../../../ml/colors";
import { SceneContext } from "./editorState";

export type FlowEdgeType = Edge<{ text?: string; removable: boolean; name: string }, "flow">;

/** The + is drawn smaller than the area that can be dragged from: start the line at what is seen. */
const INTO_PLUS = 9;

export function FlowEdge({ id, sourceX: x0, sourceY: y0, targetX, targetY, sourcePosition, targetPosition, style, markerEnd, data }: EdgeProps<FlowEdgeType>) {
  const { cut, vertical } = React.useContext(SceneContext);
  const sourceX = vertical ? x0 : x0 - INTO_PLUS;
  const sourceY = vertical ? y0 - INTO_PLUS : y0;
  const [path, x, y] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} interactionWidth={28} />
      {(data?.text || data?.removable) && (
        <EdgeLabelRenderer>
          <div className="nodrag nopan pointer-events-none absolute z-10 flex flex-col items-center" style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}>
            {data.removable && (
              <button type="button" onClick={() => cut(id)} aria-label={`Remove the connection from ${data.name}`} title="Remove this connection" className="group/cut pointer-events-auto grid h-9 w-9 place-items-center">
                <span className="grid h-6 w-6 place-items-center rounded-full border bg-card transition-transform group-hover/cut:scale-110" style={{ borderColor: C.red, color: C.redText }}>
                  <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
                </span>
              </button>
            )}
            {data.text && <span className="whitespace-nowrap rounded bg-card/90 px-1 text-[11px] text-foreground">{data.text}</span>}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
