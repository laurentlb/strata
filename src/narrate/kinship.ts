// Kinship label of `other` relative to `subject` ("his father", "her stepson"…).

import { Figure, History, Id } from "../core/types";

function parents(f: Figure): Id[] {
  return [f.fatherId, f.motherId].filter((x): x is Id => x !== null);
}

export function kinship(h: History, subjectId: Id, otherId: Id): string | null {
  if (subjectId === otherId) return "self";
  const s = h.figures[subjectId];
  const o = h.figures[otherId];
  const m = o.sex === "M";
  const sp = parents(s);
  const op = parents(o);
  if (sp.includes(otherId)) return m ? "father" : "mother";
  if (op.includes(subjectId)) return m ? "son" : "daughter";
  if (s.spouseIds.includes(otherId)) return m ? "husband" : "wife";
  const shared = sp.filter((p) => op.includes(p));
  if (shared.length === 2) return m ? "brother" : "sister";
  if (shared.length === 1) return m ? "half-brother" : "half-sister";
  // Step-relations: other is a spouse of a parent / child of a spouse.
  if (sp.some((p) => h.figures[p].spouseIds.includes(otherId))) return m ? "stepfather" : "stepmother";
  if (s.spouseIds.some((x) => h.figures[x].childIds.includes(otherId))) return m ? "stepson" : "stepdaughter";
  // Grandparents / grandchildren.
  if (sp.some((p) => parents(h.figures[p]).includes(otherId))) return m ? "grandfather" : "grandmother";
  if (op.some((p) => parents(h.figures[p]).includes(subjectId))) return m ? "grandson" : "granddaughter";
  // Uncles/aunts, nephews/nieces, cousins.
  const siblingsOf = (f: Figure) => {
    const ps = parents(f);
    const out = new Set<Id>();
    for (const p of ps) for (const c of h.figures[p].childIds) if (c !== f.id) out.add(c);
    return out;
  };
  if (sp.some((p) => siblingsOf(h.figures[p]).has(otherId))) return m ? "uncle" : "aunt";
  if (op.some((p) => siblingsOf(h.figures[p]).has(subjectId))) return m ? "nephew" : "niece";
  const sGrand = new Set(sp.flatMap((p) => parents(h.figures[p])));
  if (op.flatMap((p) => parents(h.figures[p])).some((g) => sGrand.has(g))) return "cousin";
  // In-laws.
  if (s.spouseIds.some((x) => parents(h.figures[x]).includes(otherId))) return m ? "father-in-law" : "mother-in-law";
  if (o.spouseIds.some((x) => parents(h.figures[x]).includes(subjectId))) return m ? "son-in-law" : "daughter-in-law";
  if (s.spouseIds.some((x) => siblingsOf(h.figures[x]).has(otherId)) || o.spouseIds.some((x) => siblingsOf(h.figures[x]).has(subjectId)))
    return m ? "brother-in-law" : "sister-in-law";
  return null;
}
