import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { buildGraph, columnLayout } from "../../src/utils/chronicleGraph";

describe("chronicle graph", () => {
  it("gives every mission a unique, time-ordered column", () => {
    const { anchors } = columnLayout(missions);
    expect(new Set(anchors.map(a => a.x)).size).toBe(missions.length);
    for (let i = 1; i < anchors.length; i++) expect(anchors[i].x).toBeGreaterThan(anchors[i - 1].x);
  });

  it("places joint missions on one lane and merges the others", () => {
    const graph = buildGraph(missions, "country");
    const cassini = graph.nodes.find(node => node.id === "cassini-huygens");
    expect(cassini.extraLanes).toHaveLength(1);
    expect(graph.edges.some(edge => edge.kind === "merge" && edge.to === "cassini-huygens")).toBe(true);
  });

  it("links heritage across lanes and keeps every mission staged", () => {
    const graph = buildGraph(missions, "program");
    expect(graph.edges.some(edge => edge.kind === "heritage" && edge.from === "voyager-2" && edge.to === "voyager-1")).toBe(true);
    for (const mission of missions) {
      expect(mission.stage, mission.id).toBeTruthy();
      expect(mission.lineage, mission.id).toBeTruthy();
    }
    expect(graph.nodes.find(node => node.id === "voyager-1").ongoing).toBe(true);
  });
});
