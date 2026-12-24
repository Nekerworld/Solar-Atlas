// 은하 장면의 중력 계산을 화면과 따로 돌린다. 식은 메인 스레드와 같은 모듈을 쓰므로 결과도 같다.
import { integrateGse } from "./gseSim";
import { createMergerSim } from "./galaxyMerger";

onmessage = ({ data }) => {
  if (data.type === "gse") {
    const out = integrateGse(data.n, data.seed, data.opt);
    postMessage({ id: data.id, value: out }, [out.frames.buffer]);
  } else if (data.type === "merger") {
    const sim = createMergerSim(data.gals, data.opt);
    for (let k = 1; k * data.opt.every <= data.opt.steps; k++) {
      sim.computeAhead(Infinity, k * data.opt.every);
      const c = sim.checkpoint(k);
      postMessage({ id: data.id, value: c, more: (k + 1) * data.opt.every <= data.opt.steps }, [c.pos.buffer, c.vel.buffer, c.c.buffer]);
    }
  }
};
