// lib.dom includes the device interfaces but omits these WebGPU namespaces.
declare const GPUBufferUsage: {
  STORAGE: number;
  COPY_SRC: number;
  COPY_DST: number;
  MAP_READ: number;
};
declare const GPUMapMode: { READ: number };

export type GPUProbe = {
  name: string;
  fp16: boolean;
  bufferMiB: number;
  bindingMiB: number;
  elapsed: number;
};
export type Hardware = {
  memory: number | null;
  cores: number;
  mobile: boolean;
  isolated: boolean;
  cpuMs: number;
  gpu: GPUProbe | null;
  gpuReason:
    'ok' | 'unsupported' | 'software' | 'timeout' | 'failure' | 'disabled';
};

export function limits(nav: Navigator, isolated: boolean) {
  const device = nav as Navigator & {
    deviceMemory?: number;
    userAgentData?: { mobile?: boolean };
  };
  const memory = Number(device.deviceMemory);
  const mobile = Boolean(
    device.userAgentData?.mobile ||
    /Android|iPhone|iPad|iPod/i.test(nav.userAgent) ||
    (nav.maxTouchPoints > 1 && /Macintosh/.test(nav.userAgent))
  );
  return {
    memory: Number.isFinite(memory) && memory > 0 ? memory : null,
    cores: Math.max(1, Math.min(128, Math.floor(nav.hardwareConcurrency) || 1)),
    mobile,
    isolated
  };
}

// Fixed work, independent of the input text. Run in a disposable worker.
export function cpuBenchmark() {
  let a = 7;
  let b = 991;
  const samples = [];
  for (let repeat = 0; repeat < 4; repeat++) {
    const start = performance.now();
    for (let i = 0; i < 2_000_000; i++) {
      a = (Math.imul(a ^ (a >>> 9), 1664525) + b) | 0;
      b = (Math.imul(b ^ (b << 7), 1103515245) + a) | 0;
    }
    samples.push(performance.now() - start);
  }
  if (!Number.isFinite(a + b)) throw Error('CPU');
  return Math.max(0.1, samples.sort((a, b) => a - b)[1]);
}

export function isSoftware(name: string) {
  return /swiftshader|llvmpipe|lavapipe|software|basic render|warp\b/i.test(
    name
  );
}

function adapterName(info?: GPUAdapterInfo) {
  const vendor = info?.vendor?.trim() ?? '';
  const fallback = [vendor.toUpperCase(), info?.architecture]
    .filter(Boolean)
    .join(' ');
  if (info?.description) return info.description.slice(0, 120);
  // Some browsers disclose a renderer but redact the adapter description.
  // Ignore a renderer belonging to another GPU on dual-adapter systems.
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer =
      gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    if (
      vendor &&
      renderer.toLowerCase().includes(vendor.toLowerCase()) &&
      !isSoftware(renderer)
    ) {
      return renderer
        .replace(/^ANGLE \([^,]+, /i, '')
        .replace(
          /\s+\(0x[0-9a-f]+\).*|\s+Direct3D.*|, (D3D|OpenGL|Vulkan).*$/i,
          ''
        )
        .slice(0, 120);
    }
  } catch {
    // Renderer access is optional.
  }
  return fallback || 'WebGPU';
}

// A small vector workload, a warm-up and a verified readback. Buffer limits
// describe a *single binding*, never total free or installed graphics memory.
async function graphicsBenchmark(device: GPUDevice) {
  const shader = device.createShaderModule({
    code: `
      @group(0) @binding(0) var<storage,read_write> values:array<vec4<f32>>;
      @compute @workgroup_size(64)
      fn main(@builtin(global_invocation_id) id:vec3<u32>) {
        var x = values[id.x] + vec4<f32>(f32(id.x & 31u) * 0.01);
        for (var i=0u; i<256u; i++) {
          x = fma(x, vec4<f32>(0.997,0.998,0.999,0.996), vec4<f32>(0.002));
        }
        values[id.x] = x;
      }`
  });
  const pipeline = await device.createComputePipelineAsync({
    layout: 'auto',
    compute: { module: shader, entryPoint: 'main' }
  });
  const work = device.createBuffer({
    size: 4 * 1024 * 1024,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
  });
  const result = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
  });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: work } }]
  });
  const samples: number[] = [];
  for (let n = 0; n < 4; n++) {
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    for (let i = 0; i < 4; i++) pass.dispatchWorkgroups(4096);
    pass.end();
    encoder.copyBufferToBuffer(work, 0, result, 0, 16);
    const start = performance.now();
    device.queue.submit([encoder.finish()]);
    await result.mapAsync(GPUMapMode.READ);
    if (n) samples.push(performance.now() - start);
    const value = new Float32Array(result.getMappedRange())[0];
    result.unmap();
    if (!(value > 0.5 && value < 0.7)) throw Error('GPU readback');
  }
  return Math.max(0.1, samples.sort((a, b) => a - b)[1]);
}

export async function detectGraphics(): Promise<
  Pick<Hardware, 'gpu' | 'gpuReason'>
> {
  let device: GPUDevice | undefined;
  try {
    const adapter = await navigator.gpu?.requestAdapter({
      powerPreference: 'high-performance'
    });
    if (!adapter) return { gpu: null, gpuReason: 'unsupported' };
    const name = adapterName(adapter.info);
    if (
      adapter.info?.isFallbackAdapter ||
      (adapter as GPUAdapter & { isFallbackAdapter?: boolean })
        .isFallbackAdapter ||
      isSoftware(name)
    )
      return { gpu: null, gpuReason: 'software' };
    const fp16 = adapter.features.has('shader-f16');
    const bufferMiB = Math.floor(adapter.limits.maxBufferSize / 1048576);
    const bindingMiB = Math.floor(
      adapter.limits.maxStorageBufferBindingSize / 1048576
    );
    device = await adapter.requestDevice();
    const elapsed = await graphicsBenchmark(device);
    return {
      gpu: { name, fp16, bufferMiB, bindingMiB, elapsed },
      gpuReason: 'ok'
    };
  } catch {
    return { gpu: null, gpuReason: 'failure' };
  } finally {
    device?.destroy();
  }
}
