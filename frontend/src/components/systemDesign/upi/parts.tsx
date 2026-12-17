// Small shared pieces of the UPI case study.

import * as React from "react";

import { cn } from "../../../lib/utils";
import { Surface } from "../../ui/surface";

/** A plain data table in a card. The first cell of each row names it. */
export const DataTable: React.FC<{ caption: string; head: string[]; rows: React.ReactNode[][]; /** "sm": leave the last column out on phones. */ lastFrom?: "sm" }> = ({ caption, head, rows, lastFrom }) => (
  <Surface variant="card" radius="2xl" className="overflow-x-auto px-4 py-1.5 sm:px-5">
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-xs text-muted-foreground">
          {head.map((h, i) => (
            <th key={h} scope="col" className={cn("py-2.5 pr-4 font-medium last:pr-0", lastFrom && i === head.length - 1 && "hidden sm:table-cell")}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-ink/10 align-top">
            {r.map((c, j) =>
              j === 0 ? (
                <th key={j} scope="row" className="py-2.5 pr-4 font-semibold text-foreground">
                  {c}
                </th>
              ) : (
                <td key={j} className={cn("py-2.5 pr-4 text-foreground last:pr-0", lastFrom && j === r.length - 1 && "hidden sm:table-cell")}>
                  {c}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </Surface>
);

/** A titled card with a short body and an optional small tag. */
export const Note: React.FC<{ title: string; tag?: string; children: React.ReactNode }> = ({ title, tag, children }) => (
  <Surface variant="card" radius="2xl" className="space-y-1.5 p-4">
    <h3 className="font-semibold text-foreground">{title}</h3>
    <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>
    {tag && <p className="!mt-2.5 inline-block rounded-full border border-ink/20 px-2.5 py-0.5 text-xs text-muted-foreground">{tag}</p>}
  </Surface>
);
