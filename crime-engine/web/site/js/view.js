// The picture: renderer, glow, film look.
import * as THREE from "three";
import { EffectComposer } from "../lib/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "../lib/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../lib/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "../lib/jsm/postprocessing/ShaderPass.js";

const FILM = {
  uniforms: {
    tDiffuse: { value: null }, exposure: { value: 1 }, balance: { value: new THREE.Vector3(1, 1, 1) }, time: { value: 0 }, tension: { value: 0 }, flash: { value: 0 }, aspect: { value: 1.6 }, blur: { value: 0 },
  },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
  fragmentShader: `
    #ifndef saturate
      #define saturate( a ) clamp( a, 0.0, 1.0 )
    #endif
    uniform sampler2D tDiffuse; uniform float exposure; uniform vec3 balance; uniform float time; uniform float tension; uniform float flash; uniform float aspect; uniform float blur;
    varying vec2 vUv;
    ${THREE.ShaderChunk.tonemapping_pars_fragment.replace("uniform float toneMappingExposure;", "const float toneMappingExposure = 1.0;")}
    float noise( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
    void main() {
      vec2 away = vUv - 0.5;
      float edge = dot( away * vec2( aspect / 1.4, 1.0 ), away * vec2( aspect / 1.4, 1.0 ) );
      vec2 split = away * edge * 0.006;
      vec3 color = vec3( texture2D( tDiffuse, vUv - split ).r, texture2D( tDiffuse, vUv ).g, texture2D( tDiffuse, vUv + split ).b );
      if ( blur > 0.0 ) {
        // Out of focus towards the edges of the picture.
        float size = blur * smoothstep( 0.02, 0.4, edge ) * 0.012;
        for ( int i = 1; i <= 16; i ++ ) {
          float angle = float( i ) * 2.39996;
          color += texture2D( tDiffuse, vUv + vec2( cos( angle ) / aspect, sin( angle ) ) * size * sqrt( float( i ) / 16.0 ) ).rgb;
        }
        color /= 17.0;
      }
      color *= balance * exposure;
      color = AgXToneMapping( color );
      color = saturate( color );
      // A little more contrast and colour, like a print.
      color = mix( color, color * color * ( 3.0 - 2.0 * color ), 0.42 );
      float gray = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
      color = mix( vec3( gray ), color, 1.1 - 0.25 * tension );
      color *= 1.0 - smoothstep( 0.12, 0.72, edge ) * ( 0.5 + 0.3 * tension );
      gl_FragColor = sRGBTransferOETF( vec4( color, 1.0 ) );
      float grain = noise( gl_FragCoord.xy + fract( time ) * 971.0 ) - 0.5;
      gl_FragColor.rgb += grain * ( 0.035 + 0.02 * tension ) * ( 1.0 - 0.6 * gray );
      gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 1.0 ), flash );
    }`,
};

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.camera = new THREE.PerspectiveCamera(62, 1.6, 0.03, 80);
    this.scene = new THREE.Scene();
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, this.target);
    this.pass = new RenderPass(this.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.6, 1);
    this.film = new ShaderPass(new THREE.ShaderMaterial({ ...FILM, uniforms: THREE.UniformsUtils.clone(FILM.uniforms) }));
    this.composer.addPass(this.pass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.film);
    this.scale = 1;
    this.slow = 0;
    this.fast = 0;
    this.fixed = false;
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  resize() {
    const width = Math.max(2, innerWidth), height = Math.max(2, innerHeight);
    const ratio = Math.min(devicePixelRatio, 1.75) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.film.uniforms.aspect.value = width / height;
  }

  /** Brightness in the units of the baked light. */
  expose(exposure, balance) {
    this.exposure = exposure;
    this.film.uniforms.exposure.value = exposure;
    this.film.uniforms.balance.value.copy(balance);
    this.bloom.threshold = 1.6 / exposure;
  }

  /** Keeps the game fluid: the picture gets coarser when frames take too long. */
  govern(delta) {
    if (this.fixed || document.hidden || delta > 0.5) return;
    this.slow = delta > 1 / 42 ? this.slow + 1 : Math.max(0, this.slow - 2);
    this.fast = delta < 1 / 57 ? this.fast + 1 : 0;
    if (this.slow > 45 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale - 0.125);
      this.slow = 0;
      this.ceiling = this.scale + 0.125;
      this.resize();
    } else if (this.fast > 900 && this.scale < 1 && this.scale + 0.125 < (this.ceiling ?? 2)) {
      this.scale += 0.125;
      this.fast = 0;
      this.resize();
    }
  }

  draw(scene, camera, seconds) {
    this.pass.scene = scene;
    this.pass.camera = camera;
    this.film.uniforms.time.value = seconds % 100;
    this.composer.render();
  }
}

/** The colour of a glowing body. */
export function warmth(kelvin) {
  const t = kelvin / 100;
  const red = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332;
  const green = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755;
  const blue = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  const color = [red, green, blue].map((c) => (Math.min(255, Math.max(1, c)) / 255) ** 2.2);
  const gray = color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722;
  return new THREE.Vector3(...color.map((c) => c / gray));
}
