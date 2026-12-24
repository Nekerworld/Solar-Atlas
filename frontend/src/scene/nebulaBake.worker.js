import { bakeNebulaTexels } from "./nebulaVolume";

self.onmessage = ({ data: model }) => {
  const texels = bakeNebulaTexels(model);
  self.postMessage({ model, texels }, [texels.buffer]);
};
