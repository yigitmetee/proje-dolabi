// PAKETAT - çizgi roman / anime görünümü
// 1) Işık kademeli (toon) olur: aydınlık, yarı gölge ve gölge net renk bantlarına ayrılır.
// 2) Ekran filtresi: derinlik ve renk farkından mürekkep konturlar çizer, renkleri pastel
//    tonlara çeker, gölgeleri soğuk renge kaydırır ve hafif kâğıt dokusu ekler.
'use strict';

const Toon = (() => {
  const SC = THREE.ShaderChunk;

  // --- kademeli ışık: tüm Lambert ve Phong malzemeleri tek yerden değişir ---
  SC.lights_pars_begin = 'float toonSh = 1.0;\n' + SC.lights_pars_begin;
  SC.lights_fragment_begin = SC.lights_fragment_begin.replace(
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap',
    'toonSh = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap');
  const TOON_DIRECT = `float toonLit = dotNL * toonSh;
	float toonBand = smoothstep( 0.06, 0.13, toonLit ) * 0.8 + smoothstep( 0.45, 0.6, toonLit ) * 0.2;
	vec3 irradiance = toonBand * directLight.color;`;
  for (const k of ['lights_lambert_pars_fragment', 'lights_phong_pars_fragment']) {
    SC[k] = SC[k].replace('vec3 irradiance = dotNL * directLight.color;', TOON_DIRECT);
  }
  // Phong parlaması: yumuşak değil, net bir beyaz leke
  SC.lights_phong_pars_fragment = SC.lights_phong_pars_fragment.replace(
    'reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;',
    'reflectedLight.directSpecular += irradiance * smoothstep( 0.35, 0.45, length( BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) ) ) * material.specularColor * 1.6 * material.specularStrength;');

  // --- el boyaması doku: yüzeylerde suluboya lekeleri ve sokak seviyesinde eskime ---
  // nesne uzayında hesaplanır, böylece hareket eden araçların üzerinde kaymaz
  const PAINT_GUARD = '#if defined( LAMBERT ) || defined( PHONG )';
  SC.common += `
${PAINT_GUARD}
varying vec3 vToonP;
float toonHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float toonNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( toonHash( i ), toonHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( toonHash( i + vec2( 0.0, 1.0 ) ), toonHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
#endif
`;
  SC.project_vertex += `
${PAINT_GUARD}
vToonP = transformed;
#endif
`;
  // --- dünya eğriliği: kameradan uzaklaştıkça zemin hafifçe aşağı kıvrılır (küçük gezegen hissi) ---
  // yalnız perspektif kamerada uygulanır; güneşin gölge kamerası (ortografik) eğilmemiş dünyayı görür
  SC.project_vertex += `
if ( ! isOrthographic ) {
  vec3 tUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float tH = dot( mvPosition.xyz, tUp );
  float tD2 = max( dot( mvPosition.xyz, mvPosition.xyz ) - tH * tH, 0.0 );
  mvPosition.xyz -= tUp * tD2 * TOON_CURVE;
  gl_Position = projectionMatrix * mvPosition;
}
`;
  SC.common = '#define TOON_CURVE 0.00028\n' + SC.common;
  SC.color_fragment += `
${PAINT_GUARD}
{
  vec3 tp = vToonP;
  float tn = toonNoise( tp.xz * 0.21 + tp.y * 0.17 ) * 0.5 + toonNoise( tp.zy * 0.75 + tp.x * 0.63 + 13.0 ) * 0.32 + toonNoise( tp.xy * 2.3 + tp.z * 1.7 + 7.0 ) * 0.18;
  diffuseColor.rgb *= 0.93 + 0.12 * tn;
  float grime = smoothstep( 0.04, 0.3, tp.y ) * ( 1.0 - smoothstep( 0.3, 2.2, tp.y ) );
  diffuseColor.rgb *= 1.0 - grime * ( 0.04 + 0.04 * tn );
}
#endif
`;

  // --- ekran filtresi ---
  const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const frag = `
    uniform sampler2D tColor; uniform sampler2D tDepth;
    uniform vec2 res; uniform float cNear, cFar, time, lineW, inkFar, dbg;
    varying vec2 vUv;
    float linZ(vec2 uv){ float d = texture2D(tDepth, uv).x; float z = d * 2.0 - 1.0; return 2.0 * cNear * cFar / (cFar + cNear - z * (cFar - cNear)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    void main(){
      vec2 uv = vUv;
      vec2 px = 1.0 / res;
      // el çizimi titremesi: çizgiler hafif dalgalı ve saniyede birkaç kez "kaynar"
      float tq = 0.0;   // çizgiler sabit: kıpırdama göz yorar
      vec2 g = uv * res / (26.0 * lineW);
      vec2 wob = vec2(vnoise(g + tq * 7.13), vnoise(g + 41.0 + tq * 3.71)) - 0.5;
      vec2 e = uv + wob * px * 1.1 * lineW;
      vec2 o = px * lineW;

      float z0 = linZ(e);
      // 1/z ekranda düzlem boyunca doğrusaldır: Laplace ~0 düz yüzeyde, kenar ve kırışıklıkta büyük
      float w0 = 1.0 / z0;
      float wl = 1.0 / linZ(e - vec2(o.x, 0.0)), wr = 1.0 / linZ(e + vec2(o.x, 0.0));
      float wu = 1.0 / linZ(e + vec2(0.0, o.y)), wd = 1.0 / linZ(e - vec2(0.0, o.y));
      // çaprazlar: çizgiyi kalınlaştırır ve köşeleri kapatır
      float w1 = 1.0 / linZ(e + o), w2 = 1.0 / linZ(e - o), w3 = 1.0 / linZ(e + vec2(o.x, -o.y)), w4 = 1.0 / linZ(e + vec2(-o.x, o.y));
      float lap = max(abs(wl + wr + wu + wd - 4.0 * w0), abs(w1 + w2 + w3 + w4 - 4.0 * w0) * 0.5) / w0;
      float jump = max(max(max(abs(wl - w0), abs(wr - w0)), max(abs(wu - w0), abs(wd - w0))), max(max(abs(w1 - w0), abs(w2 - w0)), max(abs(w3 - w0), abs(w4 - w0)))) / w0;
      float dk = 1.0 + z0 * 0.05;   // uzakta eşik büyür: ufukta karalama olmaz
      float depthEdge = max(smoothstep(0.012 * dk, 0.03 * dk, lap), smoothstep(0.06 * dk, 0.12 * dk, jump));

      vec3 c0 = texture2D(tColor, uv).rgb;
      vec3 cl = texture2D(tColor, e - vec2(o.x, 0.0)).rgb, cr = texture2D(tColor, e + vec2(o.x, 0.0)).rgb;
      vec3 cu = texture2D(tColor, e + vec2(0.0, o.y)).rgb, cd = texture2D(tColor, e - vec2(0.0, o.y)).rgb;
      float l0 = lum(c0);
      float cdiff = max(max(abs(lum(cl) - lum(cr)), abs(lum(cu) - lum(cd))), 0.0) / (l0 + 0.18);
      float colEdge = smoothstep(0.5, 0.9, cdiff) * 0.55;

      float fade = 1.0 - smoothstep(inkFar * 0.45, inkFar, z0);
      float edge = clamp(max(depthEdge, colEdge), 0.0, 1.0) * fade;
      // mürekkep: siyah değil, yüzey renginin koyu ve soğuk hali
      vec3 ink = mix(c0 * 0.15, vec3(0.03, 0.05, 0.065), 0.7);
      if (dbg > 0.5) { gl_FragColor = vec4(vec3(1.0 - edge), 1.0); return; }

      gl_FragColor = vec4(c0, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>

      // renk düzenleme (ekran renk uzayında)
      vec3 c = gl_FragColor.rgb;
      float L = lum(c);
      c = mix(vec3(L), c, 0.93);                                        // hafif pastel
      c = mix(c * vec3(0.9, 0.98, 1.02) + vec3(0.01, 0.025, 0.03), c, smoothstep(0.25, 0.6, L)); // serin gölgeler
      c = mix(c, c * vec3(1.03, 1.0, 0.95), smoothstep(0.55, 0.95, L));  // sıcak ışık
      c = c * 0.93 + 0.055;                                              // siyahları kaldır (baskı hissi)
      // kâğıt dokusu
      float paper = vnoise(uv * res / 2.2) * 0.6 + vnoise(uv * res / 9.0) * 0.4;
      float blot = vnoise(uv * vec2(5.0, 3.5));
      c *= 0.985 + paper * 0.02 + (blot - 0.5) * 0.015;
      // hafif vinyet
      vec2 q = uv - 0.5;
      c *= 1.0 - dot(q, q) * 0.08;
      // mürekkep en son: ekran renginde koyu, yüzey renginden türeyen kontur
      c = mix(c, c * 0.3 + vec3(0.11, 0.15, 0.16), edge * 0.9);
      gl_FragColor.rgb = c;
    }`;

  let rt = null, mat = null, quad = null, qScene = null, qCam = null;
  const size = new THREE.Vector2();
  let enabled = true;

  function init(renderer, samples) {
    rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: samples || 0 });
    rt.depthTexture = new THREE.DepthTexture(4, 4);
    rt.depthTexture.type = THREE.UnsignedIntType;
    mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: rt.texture }, tDepth: { value: rt.depthTexture }, res: { value: new THREE.Vector2(4, 4) },
        cNear: { value: 0.3 }, cFar: { value: 600 }, time: { value: 0 }, lineW: { value: 1 }, inkFar: { value: 220 }, dbg: { value: 0 },
      },
      vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false,
    });
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    qScene = new THREE.Scene(); qScene.add(quad);
    qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  function setSamples(n) { if (rt && rt.samples !== n) { rt.samples = n; rt.dispose(); } }

  function render(renderer, scene, camera, t) {
    if (!enabled || !rt) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    renderer.getDrawingBufferSize(size);
    if (rt.width !== size.x || rt.height !== size.y) { rt.setSize(size.x, size.y); }
    const u = mat.uniforms;
    u.res.value.copy(size);
    u.cNear.value = camera.near; u.cFar.value = camera.far;
    u.time.value = t || 0;
    u.lineW.value = Math.max(1.15, size.y / 640);
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(qScene, qCam);
  }

  return { get mat() { return mat; }, init, render, setSamples, set enabled(v) { enabled = v; }, get enabled() { return enabled; } };
})();
