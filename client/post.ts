// What the lens does: bloom on anything brighter than white, air shocks that bend the picture, and the two frames of a heavy hit.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Vfx } from './vfx';

const LAMPS = 14;
/** What lights the ground around itself: Gates and Great Old Ones. at: x, z, reach, power. */
export interface Glow { at: THREE.Vector4; hue: THREE.Color }
export interface Air { glows: Glow[]; focus: THREE.Vector4; smoke: number; dusk: number; shade: THREE.Color; time: number; half: THREE.Vector2; /** 0 while the table is torn apart */ table: number }

export class Lens {
  private composer: EffectComposer; private last: ShaderPass; private bloom: UnrealBloomPass; on = true;
  constructor(private r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }); // the depth says where in the room each point of the picture is
    this.composer = new EffectComposer(r, t); this.composer.addPass(new RenderPass(scene, camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .32, .5, 1.3); const pass = this.bloom.materialHighPassFilter;
    // The bloom works at half size. Each of its points takes in every pixel it stands for, not one of them, and none counts for more than 6: a lone highlight neither blinks as the camera moves nor flashes across the picture.
    pass.fragmentShader = `uniform sampler2D tDiffuse; uniform float luminosityThreshold, smoothWidth; varying vec2 vUv;
      void main(){ vec2 px = 1./vec2(textureSize(tDiffuse, 0)); vec3 sum = vec3(0.);
        for (int i = 0; i < 4; i++) { vec3 c = max(texture2D(tDiffuse, vUv + px*vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.)).rgb, 0.); float l = dot(c, vec3(.2126, .7152, .0722)); c *= min(1., 6./max(l, 1e-4)); sum += c*smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, l); }
        gl_FragColor = vec4(sum*.25, 1.); }`; pass.needsUpdate = true;
    this.composer.addPass(this.bloom);
    this.last = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, rip: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, wide: { value: 1 }, hit: { value: 0 }, trauma: { value: 0 }, tDepth: { value: null }, back: { value: new THREE.Matrix4() }, time: { value: 0 }, at: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, hue: { value: Array.from({ length: LAMPS }, () => new THREE.Color()) }, focus: { value: new THREE.Vector4() }, smoke: { value: 0 }, dusk: { value: 0 }, table: { value: 1 }, shade: { value: new THREE.Color() }, half_: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, crisp: { value: .5 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform vec4 rip[4]; uniform float wide, hit, trauma, time, smoke, dusk, table; uniform sampler2D tDepth; uniform mat4 back; uniform vec4 at[${LAMPS}], focus; uniform vec3 hue[${LAMPS}], shade; uniform vec2 half_, px; uniform float crisp;
        float h1(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
        float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
        vec3 lit(vec3 c, vec2 p){
          float z = texture2D(tDepth, p).r; if (z >= 1.) return c; vec4 q = back*vec4(vec3(p, z)*2. - 1., 1.); vec3 w = q.xyz/q.w; float low = exp(-max(w.y, 0.)*.5);
          // smoke passes between the light and the map
          float s = n1(w.xz*.17 + vec2(time*.045, time*.02))*.62 + n1(w.xz*.39 + vec2(-time*.03, time*.05))*.38; c *= 1. - smoke*table*smoothstep(.36, .74, s)*mix(.45, 1., low);
          // whatever stands open or awake lights the ground around it, and the light turns with it
          vec3 add = vec3(0.); for (int i = 0; i < ${LAMPS}; i++) { vec4 g = at[i]; if (g.w <= 0.) continue; vec2 d = w.xz - g.xy; float r = length(d); if (r > g.z) continue; float f = 1. - r/g.z, a = atan(d.y, d.x), ray = .78 + .22*sin(a*3. + r*2.6 - time*.8 + g.x)*sin(a*5. - time*.5 + g.y); add += hue[i]*f*f*ray*g.w*smoothstep(.3, .75, r + w.y*2.); }
          c += (c*1.15 + .022)*add*low;
          // a Battle: the rest of the table falls back
          float fd = length(w.xz - focus.xy)/focus.z; c *= mix(1., mix(1.18, .34, smoothstep(.55, 1.7, fd)), focus.w);
          // mist rolls in from the dark beyond the table
          vec2 o = max(abs(w.xz) - half_ - .8, 0.); float far = smoothstep(.5, 9., length(o)); if (far > 0.) c += shade*.05*far*smoothstep(.3, .85, n1(w.xz*.22 + vec2(time*.06, -time*.03)))*(1. - smoothstep(9., 26., length(o)));
          return c; }
        void main(){ vec2 off = vec2(0.); float split = .0016*trauma*trauma; for (int i = 0; i < 4; i++) { vec4 q = rip[i]; if (q.w == 0.) continue; vec2 d = (u - q.xy)*vec2(wide, 1.); float r = length(d), x = (r - q.z)/(.16*q.z + .02); float s = x*exp(-x*x*1.6)*q.w; off -= d/max(r, .001)*s/vec2(wide, 1.); split += abs(s)*.12; }
          split = min(split, .004); vec2 p = u + off, e = (u - .5)*split*4.; vec3 c = vec3(texture2D(tDiffuse, p + e).r, texture2D(tDiffuse, p).g, texture2D(tDiffuse, p - e).b);
          // bring the fine lines back: each point leans away from its neighbours, never past them by much, and bright light is left soft
          vec3 a1 = texture2D(tDiffuse, p + vec2(px.x, 0.)).rgb, a2 = texture2D(tDiffuse, p - vec2(px.x, 0.)).rgb, a3 = texture2D(tDiffuse, p + vec2(0., px.y)).rgb, a4 = texture2D(tDiffuse, p - vec2(0., px.y)).rgb, lo = min(c, min(min(a1, a2), min(a3, a4))), hi = max(c, max(max(a1, a2), max(a3, a4)));
          c = clamp(c + (c - (a1 + a2 + a3 + a4)*.25)*crisp/(1. + 2.*dot(hi, vec3(.3, .59, .11))), lo*.8, hi*1.15);
          c = lit(c, p);
          // the grade: shadows lean to the mood's cool side, lights stay warm, and the corners of the picture fall away
          float l0 = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l0), c, 1.1); c *= 1.22*mix(mix(vec3(.93, .98, 1.12), shade/max(.001, dot(shade, vec3(.3, .59, .11))), .07), vec3(1.05, 1.005, .93), smoothstep(.0, .2, l0));
          vec2 v = (u - vec2(.5, .54))*vec2(1.05, 1.15); c *= 1. - dusk*smoothstep(.22, .8, dot(v, v)*1.6);
          if (hit > .01) { float l = dot(c, vec3(.3, .59, .11)); c = mix(c, vec3(smoothstep(.1, .95, l)*.8)*vec3(1., .97, .92), hit*.6); }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.last.needsSwap = false; this.composer.addPass(this.last); // nothing is drawn after it, so the second full-size buffer is never made
  }
  samples(n: number) { for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) if (t.samples !== n) { t.samples = n; t.dispose(); } }
  size(w: number, h: number) { this.composer.setPixelRatio(this.r.getPixelRatio()); this.composer.setSize(w, h); this.last.uniforms.wide.value = w / Math.max(1, h); const r = this.r.getPixelRatio(); this.last.uniforms.px.value.set(1 / Math.max(1, w * r), 1 / Math.max(1, h * r)); this.last.uniforms.crisp.value = .8 + .6 * Math.max(0, 1 - r / Math.min(2, devicePixelRatio)); }
  /** True when it drew the frame. */
  draw(dt: number, v: Vfx, camera: THREE.Camera, air: Air) {
    if (!this.on) return false;
    const u = this.last.uniforms, rip = u.rip.value as THREE.Vector4[], p = new THREE.Vector3(), e = new THREE.Vector3();
    rip.forEach((q, i) => { const r = v.ripples[i]; if (!r) return void (q.w = 0); const k = r.t / r.life; p.copy(r.p).project(camera); e.set(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(r.size).add(r.p).project(camera); q.set(p.x / 2 + .5, p.y / 2 + .5, Math.max(.004, Math.abs(e.x - p.x) / 2 * u.wide.value * (1 - (1 - k) ** 2.4)), .055 * r.power * (1 - k) ** 1.5); });
    u.hit.value = v.impact; u.trauma.value = v.trauma;
    camera.updateMatrixWorld(); (u.back.value as THREE.Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.tDepth.value = this.composer.readBuffer.depthTexture; u.time.value = air.time; u.focus.value.copy(air.focus); u.smoke.value = air.smoke; u.dusk.value = air.dusk; u.table.value = air.table; u.shade.value.copy(air.shade); u.half_.value.copy(air.half);
    for (let i = 0; i < LAMPS; i++) { const g = air.glows[i], q = (u.at.value as THREE.Vector4[])[i]; if (g) { q.copy(g.at); (u.hue.value as THREE.Color[])[i].copy(g.hue); } else q.w = 0; }
    this.composer.render(dt); return true;
  }
}
