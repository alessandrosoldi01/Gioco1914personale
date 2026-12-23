import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibre } from 'maplibre-gl';

/** Above this zoom the layer is invisible and costs nothing. */
const GONE = 5.5;
const FULL = 3;
const COLUMNS = 128;
const ROWS = 96;

const VERTEX = `
in vec2 a_position;
out vec2 v_mercator;
void main() {
  v_mercator = a_position;
  gl_Position = projectTile(a_position);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_mercator;
out vec4 color;
uniform sampler2D u_sky;
uniform vec3 u_sun;
uniform vec3 u_eye;
uniform float u_strength;
const float PI = 3.141592653589793;

vec2 place(float lon, float lat) { return vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI); }
float cloudAt(vec2 p) { return texture(u_sky, vec2(p.x, clamp(p.y, 0.002, 0.998) * 0.5)).r; }
float seaAt(vec2 p) { return texture(u_sky, vec2(p.x, 0.5 + clamp(p.y, 0.002, 0.998) * 0.5)).r; }

void main() {
  float lon = (v_mercator.x - 0.5) * 2.0 * PI;
  float lat = atan(sinh(PI * (1.0 - 2.0 * v_mercator.y)));
  vec3 n = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat));
  vec3 east = vec3(-sin(lon), cos(lon), 0.0);
  vec3 north = cross(n, east);
  vec2 at = place(lon, lat);

  // Clouds, and their shadow on the side away from the sun.
  float cloud = cloudAt(at);
  vec2 toSun = vec2(dot(u_sun, east) / max(cos(lat), 0.2), dot(u_sun, north)) * 0.014;
  float shadow = cloudAt(place(lon + toSun.x, lat + toSun.y));

  // Sunlight on open water: a wide sheen with a brighter core.
  vec3 view = normalize(u_eye - n);
  float mirror = max(dot(n, normalize(u_sun + view)), 0.0);
  float glint = seaAt(at) * (0.30 * pow(mirror, 22.0) + 0.34 * pow(mirror, 140.0)) * (1.0 - cloud);

  float day = smoothstep(-0.25, 0.75, dot(n, u_sun));
  float dark = max((1.0 - day) * 0.62, shadow * 0.34 * (1.0 - cloud));
  float cover = cloud * 0.86;
  vec3 light = vec3(0.97, 0.98, 1.0) * cover * mix(0.30, 1.0, day) + vec3(1.0, 0.93, 0.80) * glint * day;
  float alpha = cover + dark * (1.0 - cover);
  color = vec4(light, alpha) * u_strength;
}`;

type Vec3 = [number, number, number];

const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};

/** Sun over the viewer's left shoulder, and the camera, in globe-radius units. */
export function lighting(lng: number, lat: number, distance: number): { sun: Vec3; eye: Vec3 } {
  const [a, b] = [(lng * Math.PI) / 180, (lat * Math.PI) / 180];
  const up: Vec3 = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
  const east: Vec3 = [-Math.sin(a), Math.cos(a), 0];
  const north: Vec3 = [-Math.sin(b) * Math.cos(a), -Math.sin(b) * Math.sin(a), Math.cos(b)];
  const sun = up.map((_, i) => up[i]! * 0.68 - east[i]! * 0.6 + north[i]! * 0.42) as Vec3;
  return { sun: unit(sun), eye: up.map((v) => v * distance) as Vec3 };
}

interface Program {
  program: WebGLProgram;
  uniform(name: string): WebGLUniformLocation | null;
}

/** Clouds, their shadows, sunlight on the sea and the night side, in a single pass. */
export function createSkyLayer(url: string): CustomLayerInterface {
  let map: MapLibre;
  let texture: WebGLTexture | null = null;
  let mesh: WebGLVertexArrayObject | null = null;
  let buffers: WebGLBuffer[] = [];
  let count = 0;
  let removed = false;
  const programs = new Map<string, Program>();

  function programFor(gl: WebGL2RenderingContext, { shaderData }: CustomRenderMethodInput): Program {
    const known = programs.get(shaderData.variantName);
    if (known) return known;
    const program = gl.createProgram();
    const vertex = `#version 300 es\n${shaderData.vertexShaderPrelude}\n${shaderData.define}\n${VERTEX}`;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, 'a_position');
    gl.linkProgram(program);
    const entry = { program, uniform: (name: string) => gl.getUniformLocation(program, name) };
    programs.set(shaderData.variantName, entry);
    return entry;
  }

  function buildMesh(gl: WebGL2RenderingContext) {
    const points = new Float32Array((COLUMNS + 1) * (ROWS + 1) * 2);
    for (let y = 0, i = 0; y <= ROWS; y++) {
      for (let x = 0; x <= COLUMNS; x++) {
        points[i++] = x / COLUMNS;
        points[i++] = y / ROWS;
      }
    }
    const faces: number[] = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLUMNS; x++) {
        const a = y * (COLUMNS + 1) + x;
        const b = a + COLUMNS + 1;
        faces.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    count = faces.length;
    mesh = gl.createVertexArray();
    gl.bindVertexArray(mesh);
    buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]!);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]!);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(faces), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  async function loadTexture(gl: WebGL2RenderingContext) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`sky: ${response.status}`);
    const image = await createImageBitmap(await response.blob());
    if (removed) return;
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    image.close();
    map.triggerRepaint();
  }

  return {
    id: 'sky-and-sea',
    type: 'custom',
    renderingMode: '2d',
    onAdd(owner, context) {
      const gl = context as WebGL2RenderingContext;
      map = owner;
      buildMesh(gl);
      loadTexture(gl).catch(console.warn); // the globe is still usable without clouds
    },
    render(context, input) {
      const zoom = map.getZoom();
      if (!texture || zoom >= GONE) return;
      const gl = context as WebGL2RenderingContext;
      const { program, uniform } = programFor(gl, input);
      const projection = input.defaultProjectionData;
      const { lng, lat } = map.getCenter();
      // Field of view and globe size give the camera height in radii.
      const radius = (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos((lat * Math.PI) / 180);
      const height = map.getContainer().clientHeight / 2 / Math.tan(input.fov / 2);
      const { sun, eye } = lighting(lng, lat, 1 + height / radius);

      gl.useProgram(program);
      gl.uniformMatrix4fv(uniform('u_projection_matrix'), false, projection.mainMatrix as Float32Array);
      gl.uniformMatrix4fv(uniform('u_projection_fallback_matrix'), false, projection.fallbackMatrix as Float32Array);
      gl.uniform4f(uniform('u_projection_tile_mercator_coords'), ...projection.tileMercatorCoords);
      gl.uniform4f(uniform('u_projection_clipping_plane'), ...projection.clippingPlane);
      gl.uniform1f(uniform('u_projection_transition'), projection.projectionTransition);
      gl.uniform3f(uniform('u_sun'), ...sun);
      gl.uniform3f(uniform('u_eye'), ...eye);
      gl.uniform1f(uniform('u_strength'), Math.min(1, (GONE - zoom) / (GONE - FULL)));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(uniform('u_sky'), 0);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(mesh);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
    },
    onRemove(_, context) {
      removed = true;
      const gl = context as WebGL2RenderingContext;
      for (const { program } of programs.values()) gl.deleteProgram(program);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
      gl.deleteVertexArray(mesh);
      gl.deleteTexture(texture);
    },
  };
}
