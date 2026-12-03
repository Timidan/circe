import { createHash } from "node:crypto";

// A Merkle tree over the squad fingerprints of one round. The root is what gets published.
// Leaves are sorted, so the same set of squads always gives the same root.

const pair = (a: string, b: string) => createHash("sha256").update(Buffer.from(a + b, "hex")).digest("hex");

function levels(leaves: string[]): string[][] {
  const out = [[...leaves].sort()];
  while (out[out.length - 1].length > 1) {
    const prev = out[out.length - 1];
    const next: string[] = [];
    // An unpaired last node moves up unchanged.
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? pair(prev[i], prev[i + 1]) : prev[i]);
    out.push(next);
  }
  return out;
}

export const merkleRoot = (leaves: string[]): string | null => (leaves.length ? levels(leaves).at(-1)![0] : null);

export type Step = { hash: string; left: boolean };

/** The sibling hashes that lead from one leaf up to the root, or null if the leaf is not in the set. */
export function merkleProof(leaves: string[], leaf: string): Step[] | null {
  const tree = levels(leaves);
  let i = tree[0].indexOf(leaf);
  if (i < 0) return null;
  const path: Step[] = [];
  for (const level of tree.slice(0, -1)) {
    const sibling = i % 2 ? i - 1 : i + 1;
    if (sibling < level.length) path.push({ hash: level[sibling], left: sibling < i });
    i = Math.floor(i / 2);
  }
  return path;
}

export const verifyProof = (leaf: string, path: Step[], root: string) =>
  path.reduce((acc, step) => (step.left ? pair(step.hash, acc) : pair(acc, step.hash)), leaf) === root;
