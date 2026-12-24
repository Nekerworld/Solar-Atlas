import { gseView, integrateGse } from "./gseSim";
import { createMergerSim } from "./galaxyMerger";

// 은하 장면의 중력 계산 창구. 워커에 맡기고, 워커를 쓸 수 없으면 메인 스레드에서 그대로 계산한다.
export function createSimService() {
  let worker = null, nextId = 0;
  const waiting = new Map();
  const fail = () => { const all = [...waiting.values()]; waiting.clear(); worker?.terminate(); worker = null; all.forEach(w => w.fallback()); };
  try {
    worker = new Worker(new URL("./genesisSim.worker.js", import.meta.url), { type: "module" });
    worker.onerror = fail;
    worker.onmessage = ({ data }) => { const w = waiting.get(data.id); if (!w) return; if (!data.more) waiting.delete(data.id); w.take(data.value); };
  } catch { worker = null; }
  const ask = (message, take, fallback) => {
    if (!worker) { fallback(); return; }
    const id = ++nextId;
    waiting.set(id, { take, fallback });
    worker.postMessage({ ...message, id });
  };
  return {
    // 다 되면 채워지는 자리: { view: null | gseView, ready: Promise }
    gse(n, seed, opt) {
      const slot = { view: null };
      slot.ready = new Promise(done => {
        const take = out => { slot.view = gseView(out); done(); };
        ask({ type: "gse", n, seed, opt }, take, () => take(integrateGse(n, seed, opt)));
      });
      return slot;
    },
    // 체크포인트가 만들어지는 대로 끼워 넣는다. 아직 없는 곳으로 건너뛰면 seek가 그 자리에서 계산한다
    merger(gals, opt) {
      const sim = createMergerSim(gals, opt);
      sim.remote = true;
      ask({ type: "merger", gals, opt }, c => sim.accept(c), () => { sim.remote = false; });
      return sim;
    },
    dispose() { worker?.terminate(); worker = null; waiting.clear(); },
  };
}
