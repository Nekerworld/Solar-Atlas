import { G, SOFTENING } from "../../data/sandbox/presets";
import { createPhysics } from "./physics";

export async function compareGpuAcceleration(bodies) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  const buffers = [];
  try {
    const packed = Float32Array.from(bodies.flatMap(body => [...body.position, body.mass]));
    if (!packed.length) return { rmsRelativeError: 0, milliseconds: 0 };
    const storage = globalThis.GPUBufferUsage;
    const allocate = usage => {
      const buffer = device.createBuffer({ size: packed.byteLength, usage });
      buffers.push(buffer);
      return buffer;
    };
    const input = allocate(storage.STORAGE | storage.COPY_DST);
    const output = allocate(storage.STORAGE | storage.COPY_SRC);
    const read = allocate(storage.MAP_READ | storage.COPY_DST);
    device.queue.writeBuffer(input, 0, packed);
    const shader = device.createShaderModule({ code: `
      @group(0) @binding(0) var<storage, read> bodies: array<vec4<f32>>;
      @group(0) @binding(1) var<storage, read_write> result: array<vec4<f32>>;
      @compute @workgroup_size(64)
      fn main(@builtin(global_invocation_id) tid: vec3<u32>) {
        let i = tid.x;
        if (i >= arrayLength(&bodies)) { return; }
        var acceleration = vec3<f32>(0.0);
        for (var j = 0u; j < arrayLength(&bodies); j++) {
          let displacement = bodies[j].xyz - bodies[i].xyz;
          let softened = dot(displacement, displacement) + ${SOFTENING ** 2};
          let inverse = inverseSqrt(softened);
          acceleration += displacement * (${G} * bodies[j].w * inverse * inverse * inverse);
        }
        result[i] = vec4<f32>(acceleration, 0.0);
      }
    ` });
    const pipeline = await device.createComputePipelineAsync({ layout: "auto", compute: { module: shader, entryPoint: "main" } });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [
      { binding: 0, resource: { buffer: input } }, { binding: 1, resource: { buffer: output } },
    ] });
    const started = performance.now();
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil(bodies.length / 64));
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, packed.byteLength);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(globalThis.GPUMapMode.READ);
    const milliseconds = performance.now() - started;
    const result = new Float32Array(read.getMappedRange());
    const reference = createPhysics(bodies);
    let squareError = 0;
    let squareSignal = 0;
    for (const [index, body] of bodies.entries()) {
      const acceleration = reference.accelerationOf(body.id);
      for (let axis = 0; axis < 3; axis++) {
        squareError += (result[index * 4 + axis] - acceleration[axis]) ** 2;
        squareSignal += acceleration[axis] ** 2;
      }
    }
    return { rmsRelativeError: Math.sqrt(squareError / (squareSignal || 1)), milliseconds };
  } finally {
    for (const buffer of buffers) buffer.destroy();
    device.destroy();
  }
}
