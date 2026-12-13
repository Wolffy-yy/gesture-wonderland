// 轻量调色：暗角 + 轻微颗粒 + 对比度/饱和度 + 冷阴影/暖高光的分离色调。
// 只做一次全屏采样，成本远低于景深或体积光，但能把画面从“网页特效”拉成“影像”。
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uContrast: { value: 1 },
    uSaturation: { value: 1 },
    uSplit: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime,uVignette,uGrain,uContrast,uSaturation,uSplit;
    varying vec2 vUv;
    void main(){
      vec4 tex=texture2D(tDiffuse,vUv);
      vec3 color=tex.rgb;
      float l=dot(color,vec3(.2126,.7152,.0722));
      color=(color-.5)*uContrast+.5;
      color=mix(vec3(l),color,uSaturation);
      float high=smoothstep(.55,1.05,l);
      float low=1.-smoothstep(0.,.42,l);
      color+=vec3(.05,.026,-.012)*high*uSplit;
      color+=vec3(-.012,.004,.036)*low*uSplit;
      float d=distance(vUv,vec2(.5));
      color*=1.-uVignette*smoothstep(.42,.94,d*1.18);
      float n=fract(sin(dot(vUv*vec2(941.3,733.7)+uTime,vec2(12.9898,78.233)))*43758.5453);
      color+=(n-.5)*uGrain;
      gl_FragColor=vec4(max(color,0.),tex.a);
    }`,
};
