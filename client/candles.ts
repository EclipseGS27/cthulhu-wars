// The lights of the ritual table: wax candles standing around the board, plus the mood presets that drive every light in the scene.
import * as THREE from 'three';

export type Mood = 'candle' | 'ritual' | 'moon' | 'abyss' | 'bright';
interface Preset { name: string; key: [string, number]; rim: [string, number]; sky: [string, string, number]; flame: string; glow: number; mist: string; figures: string; /** 0 to 1: how much the light moves and changes with the game */ life: number }
export const MOODS: Record<Mood, Preset> = {
  candle: { name: 'Candlelight', key: ['#ffe6c4', 1.6], rim: ['#4d8f90', 0.6], sky: ['#8fa3c4', '#1a1208', 0.7], flame: '#ff9d45', glow: 40, mist: '#c8b48e', figures: '#fff3e4', life: 1 },
  ritual: { name: 'Blood ritual', key: ['#ffcdb8', 1.35], rim: ['#a3242b', 1.0], sky: ['#a08088', '#1a0505', 0.7], flame: '#ff5a30', glow: 30, mist: '#c05a48', figures: '#ffe0d6', life: 1 },
  moon: { name: 'Moonlight', key: ['#a9c4ff', 1.6], rim: ['#6f8cff', 0.9], sky: ['#8fa9dc', '#0a0f1c', 0.75], flame: '#ffc48a', glow: 24, mist: '#a9c2f0', figures: '#e2eaff', life: 1 },
  abyss: { name: 'Abyssal glow', key: ['#d2ecdf', 1.35], rim: ['#2fe0a8', 0.9], sky: ['#86aca2', '#04140f', 0.75], flame: '#58ffb4', glow: 24, mist: '#6fe0bc', figures: '#dcf5ea', life: 1 },
  bright: { name: 'Bright table', key: ['#ffe8c8', 3.3], rim: ['#57aeae', 0.9], sky: ['#bcc8dc', '#3a2e20', 1.7], flame: '#ffb36b', glow: 26, mist: '#9fd6c8', figures: '#ffffff', life: .3 },
};

// x, z on the table, then each candle: offset x, offset z, height, radius
const CLUSTERS: [number, number, [number, number, number, number][]][] = [
  [-18.6, -4.6, [[0, 0, 1.9, .3], [.72, .42, 1.15, .27], [-.55, .62, .7, .32]]],
  [-18.3, 4.0, [[0, 0, 1.25, .32], [-.75, .35, 1.8, .27]]],
  [18.5, -4.8, [[0, 0, 1.55, .3], [-.6, .6, .85, .33], [.62, .5, 2.1, .26]]],
  [18.2, 3.6, [[0, 0, 1.7, .3], [.75, .3, .95, .3]]],
];

const flameShader = {
  vertexShader: `varying vec2 v; void main(){ v=uv;
    vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); vec2 s=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
    c.xy+=position.xy*s; gl_Position=projectionMatrix*c; }`,
  fragmentShader: `varying vec2 v; uniform vec3 tint; uniform float time, seed, power, gust;
    void main(){
      vec2 p=vec2(v.x*2.-1., v.y);
      float sway=(sin(time*3.1+seed)+.5*sin(time*7.7+seed*2.))*.10*p.y*p.y + gust*(.55 + .3*sin(time*23.+seed))*p.y*p.y;
      p.x+=sway;
      float h=(.66+.05*sin(time*9.+seed*3.))*(.45+.55*min(power,1.))*(1.-.35*gust);
      float y=(p.y-.16)/h;
      float w=.27*sqrt(max(y,0.))*pow(max(1.-y,0.),.72)*1.75;
      float body=smoothstep(w,w*.35,abs(p.x))*step(0.,y)*step(y,1.);
      float core=smoothstep(w*.62,0.,abs(p.x))*smoothstep(.0,.25,y)*smoothstep(.85,.2,y);
      float halo=exp(-7.*length(vec2(p.x,(p.y-.42)*1.25)))*1.1;
      vec3 c=tint*(body*1.25+halo*.75)+vec3(1.,.93,.78)*core*.95+vec3(.1,.22,.6)*body*smoothstep(.22,.0,y);
      gl_FragColor=vec4(c*power,1.);
      #include <colorspace_fragment>
    }`,
};

/** A wax pillar with a melted lip and drips. */
function pillar(h: number, r: number, seed: number) {
  const pts: THREE.Vector2[] = [[r * 1.9, 0], [r * 1.75, .05], [r * 1.22, .11], [r * 1.06, .3], [r, h * .6], [r * 1.03, h - .1], [r * 1.05, h - .03], [r * .93, h], [r * .74, h - .05], [r * .4, h - .11], [0, h - .12]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 40), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), up = y / h;
    const drip = Math.pow(Math.max(0, Math.sin(a * 3 + seed) * .6 + Math.sin(a * 7 + seed * 2.3) * .4), 3) * (1 - Math.abs(up - .55) * 1.1);
    const pool = y < .12 ? .34 * Math.sin(a * 4 + seed) + .2 * Math.sin(a * 7 + seed) : 0;
    const k = 1 + .2 * Math.max(0, drip) + .035 * Math.sin(a * 2 + y * 5 + seed) + pool;
    p.setXYZ(i, x * k, y - (y > h - .13 ? .05 * Math.max(0, Math.sin(a * 2 + seed)) : 0), z * k);
  }
  g.computeVertexNormals();
  return g;
}

export class Candles {
  group = new THREE.Group();
  mood: Mood = 'candle';
  private flames: { m: THREE.ShaderMaterial; group: number }[] = []; private stand: THREE.Vector3[] = []; private burn = CLUSTERS.map(() => 1);
  /** How high they burn, set by the phase. */ high = 1;
  /** 0 to 1: the air a heavy blow pushes across the table. It dies down by itself. */ gust = 0;
  private lights: THREE.PointLight[] = [];
  private wax = new THREE.MeshStandardMaterial({ color: '#2c2628', roughness: .42, emissive: '#ff9d45', emissiveIntensity: .05 });
  private now = new THREE.Color(MOODS.candle.flame);
  private flareColor = new THREE.Color();
  private flareT = -1;
  private hold = 3.6; private shift = new THREE.Vector3();
  /** 0 to 1: how far the flames have turned to the flare colour. The scene dims its other lights by it. */
  blaze = 0;
  /** The colour the flames have now. */ get tint() { return this.now; }

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, .34, 0);
    let seed = 1;
    for (const [cx, cz, list] of CLUSTERS) {
      for (const [dx, dz, h, r] of list) {
        seed += 1.7;
        const c = new THREE.Mesh(pillar(h, r, seed), this.wax);
        c.position.set(cx + dx, -.07, cz + dz); c.castShadow = c.receiveShadow = true; this.group.add(c);
        const wick = new THREE.Mesh(new THREE.CylinderGeometry(.018, .022, .16, 5), new THREE.MeshBasicMaterial({ color: '#0b0705' }));
        wick.position.set(cx + dx, h - .12, cz + dz); this.group.add(wick);
        const m = new THREE.ShaderMaterial({ ...flameShader, uniforms: { tint: { value: this.now.clone() }, time: { value: 0 }, seed: { value: seed * 5.1 }, power: { value: 1 }, gust: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const f = new THREE.Mesh(quad, m); f.position.set(cx + dx, h - .12, cz + dz); f.scale.set(1.05, 1.25, 1); this.group.add(f);
        this.flames.push({ m, group: this.lights.length });
      }
      const l = new THREE.PointLight(this.now, 0, 30, 1.45);
      l.position.set(cx * .94, 2.9, cz); this.stand.push(l.position.clone()); this.group.add(l); this.lights.push(l);
    }
  }
  /** Turn every flame to a colour, burn high, then fall back to the mood. */
  flare(color: string, hold = 3.6) { this.flareColor.set(color); this.flareT = 0; this.hold = hold; }

  /** Let a held flare die down. */
  rest() { if (this.flareT >= 0 && this.hold > 1e3) { this.hold = this.flareT; } }

  tick(dt: number, t: number, calm: boolean) {
    const base = MOODS[this.mood];
    if (this.flareT >= 0) {
      this.flareT += dt;
      const up = Math.min(1, this.flareT / .55), down = Math.min(1, Math.max(0, (this.flareT - this.hold) / 1.8));
      this.blaze = up * up * (3 - 2 * up) * (1 - down * down * (3 - 2 * down));
      if (down >= 1) { this.flareT = -1; this.blaze = 0; }
    }
    this.now.set(base.flame).lerp(this.flareColor, this.blaze);
    // each group burns on its own: a slow breath, a quick tremble, and now and then a flame that nearly goes out
    this.gust = Math.max(0, this.gust - dt * 1.3); const wave = (x: number, s: number) => Math.sin(x + s) * .5 + Math.sin(x * 2.17 + s * 3.1) * .3 + Math.sin(x * 4.63 + s * 1.7) * .2;
    this.burn = this.burn.map((_, i) => { if (calm) return 1; const dip = THREE.MathUtils.smoothstep(wave(t * .55, i * 11), .62, .9); return (1 + .1 * wave(t * 1.1, i * 7) + .09 * wave(t * 6.1, i * 5)) * (1 - .38 * dip * (.7 + .3 * Math.sin(t * 31))) * (1 - .45 * this.gust); });
    for (const { m, group } of this.flames) {
      const s = m.uniforms.seed.value;
      m.uniforms.tint.value.copy(this.now); if (!calm) m.uniforms.time.value = t * (1 + .5 * this.blaze);
      m.uniforms.power.value = (calm ? 1 : .96 + .06 * Math.sin(t * 8.3 + s) * Math.sin(t * 3.7 + s)) * this.burn[group] * (.7 + .3 * this.high) * (1 + .8 * this.blaze); m.uniforms.gust.value = calm ? 0 : this.gust;
    }
    this.lights.forEach((l, i) => {
      l.color.copy(this.now);
      if (!calm) l.position.copy(this.stand[i]).add(this.shift.set(wave(t * 2.3, i * 3) * .3, wave(t * 1.7, i * 4) * .18, wave(t * 2.9, i * 9) * .3)); // the highlights wander with the flame
      l.intensity = (base.glow * this.high + 48 * this.blaze) * this.burn[i];
    });
    this.wax.emissive.copy(this.now); this.wax.emissiveIntensity = .05 + .16 * this.blaze;
  }
}
