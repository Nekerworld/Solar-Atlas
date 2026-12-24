import { isMajorNebula } from "./nebulaTypes";

export function isUniverseObjectVisible(body, hiddenObjects) {
  if (body?.boundNebulaId && body.boundNebulaId === body.parentId) return hiddenObjects?.[body.id] !== true;
  if (body?.kind !== "cluster" && body?.kind !== "nebula") return true;
  const hidden = hiddenObjects?.[body.id];
  if (typeof hidden === "boolean") return !hidden;
  return body.kind === "cluster" ? Boolean(body.boundNebulaId) || body.labelTier === "main"
    : Boolean(body.detailFadePc) || isMajorNebula(body.id);
}
