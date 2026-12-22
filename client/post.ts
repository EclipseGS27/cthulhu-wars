// What the lens does: bloom on anything brighter than white, air shocks that bend the picture, and the two frames of a heavy hit.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Vfx } from './vfx';

export class Lens {
  private composer: EffectComposer; private last: ShaderPass; private bloom: UnrealBloomPass; private slow = 0; private seen = 0; on = true;
  constructor(private r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, t); this.composer.addPass(new RenderPass(scene, camera)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .6, 1.1); this.composer.addPass(this.bloom);
    this.last = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, rip: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, wide: { value: 1 }, hit: { value: 0 }, trauma: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform vec4 rip[4]; uniform float wide, hit, trauma;
        void main(){ vec2 off = vec2(0.); float split = .0016*trauma*trauma; for (int i = 0; i < 4; i++) { vec4 q = rip[i]; if (q.w == 0.) continue; vec2 d = (u - q.xy)*vec2(wide, 1.); float r = length(d), x = (r - q.z)/(.16*q.z + .02); float s = x*exp(-x*x*1.6)*q.w; off -= d/max(r, .001)*s/vec2(wide, 1.); split += abs(s)*.12; }
          split = min(split, .004); vec2 p = u + off, e = (u - .5)*split*4.; vec3 c = vec3(texture2D(tDiffuse, p + e).r, texture2D(tDiffuse, p).g, texture2D(tDiffuse, p - e).b);
          if (hit > .01) { float l = dot(c, vec3(.3, .59, .11)); c = mix(c, vec3(smoothstep(.1, .95, l)*.8)*vec3(1., .97, .92), hit*.6); }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.composer.addPass(this.last);
  }
  size(w: number, h: number) { this.composer.setPixelRatio(this.r.getPixelRatio()); this.composer.setSize(w, h); this.last.uniforms.wide.value = w / Math.max(1, h); }
  /** True when it drew the frame. A machine that cannot keep up gets the plain picture back. */
  draw(dt: number, v: Vfx, camera: THREE.Camera) {
    if (!this.on) return false;
    if (document.visibilityState === 'visible' && this.seen++ > 90) { this.slow += dt > .045 ? 1 : this.slow > 0 ? -1 : 0; if (this.slow > 150 && !new URLSearchParams(location.search).has('film')) { this.on = false; return false; } }
    const u = this.last.uniforms, rip = u.rip.value as THREE.Vector4[], p = new THREE.Vector3(), e = new THREE.Vector3();
    rip.forEach((q, i) => { const r = v.ripples[i]; if (!r) return void (q.w = 0); const k = r.t / r.life; p.copy(r.p).project(camera); e.set(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(r.size).add(r.p).project(camera); q.set(p.x / 2 + .5, p.y / 2 + .5, Math.max(.004, Math.abs(e.x - p.x) / 2 * u.wide.value * (1 - (1 - k) ** 2.4)), .055 * r.power * (1 - k) ** 1.5); });
    u.hit.value = v.impact; u.trauma.value = v.trauma; this.composer.render(dt); return true;
  }
}
