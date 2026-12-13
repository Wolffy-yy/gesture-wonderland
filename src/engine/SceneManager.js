import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ParticleEngine, STATES } from './ParticleEngine.js';
import { StarField } from './StarField.js';
import { EntranceComet } from './EntranceComet.js';
import { GradeShader } from './GradeShader.js';
import { clamp } from './random.js';

export class SceneManager {
  constructor(canvas, {preview=false} = {}) {
    this.preview = preview;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(37, 1, .1, 120);
    this.camera.position.set(0, preview ? 1.7 : 1.25, preview ? 10.35 : 11.2);
    this.camera.lookAt(0, .02, 0);
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.composer = new EffectComposer(this.renderer);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), preview ? .41 : .45, .31, .64);
    this.grade = new ShaderPass(GradeShader);
    this.output = new OutputPass();
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.grade);
    this.composer.addPass(this.output);
    this.stars = new StarField();
    this.scene.add(this.stars.object);
    // 轻微的室内反射，让金属饰品不再像塑料。
    const generator = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environmentMap = generator.fromScene(room, .04);
    this.scene.environment = this.environmentMap.texture;
    this.scene.environmentIntensity = .42;
    room.dispose();
    generator.dispose();
    const fill = new THREE.HemisphereLight('#ffe9dc', '#52709c');
    const key = new THREE.DirectionalLight('#ffe9cd');
    key.position.set(-4, 7, 4);
    const rim = new THREE.DirectionalLight('#9abbff');
    rim.position.set(5, 3, -6);
    // 底部补光：只给圣诞树用，把礼物和树干下部从黑里拉出来。
    const under = new THREE.DirectionalLight('#8fb4e0');
    under.position.set(-1, -5, 3);
    under.intensity = 0;
    this.lights = { fill, key, rim, under };
    this.scene.add(fill, key, rim, under);
    this.subject = new THREE.Group();
    this.scene.add(this.subject);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.quality = 1;
    this.qualityAdjusted = -Infinity;
    this.rotation = 0;
    this.spin = 0;
    this.zoom = 1;
    this.time = 0;
    this.frameAverage = 16.7;
    this.last = performance.now();
    this.lastDraw = this.last;
    this.running = true;
    this.resize();
    this.renderer.setAnimationLoop(now => this.tick(now));
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.renderer.domElement;
    if (!width || !height) return;
    const pixelRatio = Math.min(devicePixelRatio, this.preview ? 1.15 : 1.6) * this.quality;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.fov = !this.preview && width / height < .9
      ? Math.max(58, THREE.MathUtils.radToDeg(2 * Math.atan(.282 / this.camera.aspect)))
      : 37;
    this.camera.updateProjectionMatrix();
    this.pointSize = Math.max(this.preview ? 8 : 7.6, Math.min(width, height * 1.14) * .0128) * pixelRatio;
  }

  setTheme(theme, preview = false) {
    this.clearTheme();
    this.theme = theme;
    this.themeStarted = this.settledAt = performance.now();
    this.moving = false;
    this.rotation = this.spin = 0;
    this.zoom = 1;
    this.subject.rotation.set(0, 0, 0);
    this.subject.scale.setScalar(1);
    if (!theme) return;
    const warm = theme.id === 'birthday';
    this.lights.fill.intensity = warm ? .62 : .55;
    this.lights.key.intensity = warm ? 1.46 : 2.05;
    this.lights.rim.intensity = warm ? .83 : 1.6;
    this.lights.under.intensity = warm ? 0 : .32;
    // 圣诞：抬高泛光阈值，只让灯泡、树顶星和金属高光溢出，树体不再糊成一层雾。
    this.bloom.threshold = warm ? .98 : 1.0;
    this.bloom.strength = warm ? .34 : (preview ? .38 : .42);
    this.bloom.radius = warm ? .28 : .45;
    this.scene.environmentIntensity = warm ? .42 : .48;
    this.grade.uniforms.uVignette.value = warm ? 0 : .24;
    this.grade.uniforms.uGrain.value = warm ? 0 : .013;
    this.grade.uniforms.uContrast.value = warm ? 1 : 1.035;
    this.grade.uniforms.uSaturation.value = warm ? 1 : 1.08;
    this.grade.uniforms.uSplit.value = warm ? 0 : .5;
    const count = preview ? 6400 : (innerWidth < 700 ? 13500 : 24000);
    this.engine = new ParticleEngine(theme.sample, count, preview ? STATES.ASSEMBLE : STATES.IDLE, warm);
    // 圣诞场景的爱心叠了更强的星光，整体略微压暗；生日蛋糕保持原亮度。
    if (!warm) this.engine.setHeartGain(.70);
    this.subject.add(this.engine.object);
    this.decor = theme.decorate?.();
    if (this.decor) this.subject.add(this.decor.object);
    this.environment = theme.environment?.(preview);
    if (this.environment) this.scene.add(this.environment.object);
    this.warmupShaders();
  }

  // 装饰、拖尾与粒子星在第一次聚合时才会首次绘制，着色器与实例缓冲
  // 都集中在那一刻创建，点击聚合就会卡一下。这里在进入主题后稍等片刻，
  // 先离屏渲染一帧（装饰缩放为 0，不会出现在画面上），把它们提前准备好。
  warmupShaders() {
    this.cancelWarmup();
    const run = () => {
      this.warmupHandle = undefined;
      const decor = this.decor;
      if (!decor) return;
      const wasVisible = decor.object.visible;
      const restored = [];
      decor.object.traverse(child => {
        restored.push([child, child.visible]);
        child.visible = true;
      });
      decor.object.visible = true;
      this.renderer.compile(this.scene, this.camera);
      // 渲染到 32×32 的线性缓冲：着色器与实例缓冲按正常路径初始化，
      // 但几乎不产生像素开销，也不会让装饰或星星闪现在画面上。
      const target = this.warmTarget ??= new THREE.WebGLRenderTarget(32, 32, { colorSpace: THREE.LinearSRGBColorSpace });
      const previous = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.scene, this.camera);
      this.renderer.setRenderTarget(previous);
      decor.object.visible = wasVisible;
      for (const [child, value] of restored) child.visible = value;
    };
    // 进入主题的过场开始后再预热，避免和首帧的粒子上传抢在同一帧。
    this.warmupHandle = setTimeout(run, 120);
  }

  // 聚合、爆散、比心的过渡期间不做降分辨率调整，避免打断动画。
  tweening() {
    const weight = this.engine?.weights;
    if (!weight) return false;
    return [weight.x, weight.y, weight.z, weight.w].some(value => value > .001 && value < .999);
  }

  cancelWarmup() {
    if (this.warmupHandle === undefined) return;
    clearTimeout(this.warmupHandle);
    this.warmupHandle = undefined;
  }

  // 出场：先让一小簇粒子划弧，再从上到下构建圣诞树。返回是否走完。
  playEntrance(onBuild) {
    if (!this.engine || this.theme?.id !== 'christmas') return Promise.resolve(false);
    const engine = this.engine;
    engine.object.visible = false;
    this.comet ??= new EntranceComet();
    if (!this.comet.object.parent) this.scene.add(this.comet.object);
    return this.comet.play(2.4).then(started => {
      const same = this.engine === engine;
      if (same) engine.object.visible = true;
      if (!started || !same) return false;
      // 玩家在弧线阶段已经手动操作，就让位给正常的状态切换。
      if (engine.state !== STATES.IDLE || engine.weights.y > .02 || engine.weights.z > .02) {
        this.comet.stop();
        return false;
      }
      this.comet.fadeOut(.75);
      onBuild?.();
      return engine.buildIn(3.3);
    });
  }

  clearTheme() {
    this.comet?.stop();
    this.engine?.dispose();
    this.decor?.dispose();
    if (this.environment) {
      this.scene.remove(this.environment.object);
      this.environment.dispose();
    }
    this.subject.clear();
    this.engine = this.decor = this.environment = null;
  }

  move(delta) {
    this.rotation += delta;
    this.spin = clamp(delta * 13, -2.7, 2.7);
  }

  scale(value) { this.zoom = clamp(value, .68, 1.4); }

  setPalette(key) {
    this.theme?.setPalette?.(key);
    if (this.engine) this.engine.recolor(this.theme.sample);
  }

  tick(now) {
    const elapsed = now - this.last;
    this.last = now;
    if (!this.running || document.hidden) return;
    this.frameAverage += (Math.min(140, elapsed) - this.frameAverage) * .055;
    const delta = Math.min(.095, elapsed / 1000);
    this.time += Math.min(.6, elapsed / 1000);
    if (this.preview && now - this.lastDraw < 32) return;
    this.lastDraw = now;
    const moving = this.tweening();
    if (this.moving && !moving) this.settledAt = now;
    this.moving = moving;
    // 只在主题稳定后降分辨率：避开进入过场和聚合/爆散动画，
    // 否则调整渲染尺寸本身会造成一次明显卡顿。
    if (!this.preview && this.engine && now-this.themeStarted>900 && now-this.settledAt>1400 &&
      now-this.qualityAdjusted>2600 && this.frameAverage>30 && this.quality>.58 && !moving) {
      this.quality = Math.max(.58,this.quality-(this.frameAverage>55?.22:.14));
      this.qualityAdjusted=now;
      this.resize();
    }
    this.stars.tick(this.time, this.renderer.getPixelRatio());
    this.grade.uniforms.uTime.value = this.time;
    this.spin *= Math.exp(-delta * 5);
    this.rotation += this.spin * delta;
    this.subject.rotation.y = this.preview ? .24 + Math.sin(this.time*.45)*.29 : THREE.MathUtils.damp(this.subject.rotation.y, this.rotation, 8, delta);
    if (this.preview) this.subject.position.y = Math.sin(this.time*.9)*.055;
    const scale = THREE.MathUtils.damp(this.subject.scale.x, this.zoom, 6, delta);
    this.subject.scale.setScalar(scale);
    if (this.engine) {
      this.engine.tick(this.time, this.pointSize, this.subject.rotation.y);
      this.decor?.tick(this.time, this.engine.weights.y);
      this.environment?.tick(this.time, this.camera, this.renderer.getPixelRatio(), this.engine?.weights.y ?? 1);
    }
    if (this.comet?.active && this.engine && this.engine.state !== STATES.IDLE) this.comet.stop();
    this.comet?.update(this.time);
    this.onFrame?.(this.time, delta);
    if (this.engine) this.composer.render(delta);
    else this.renderer.render(this.scene, this.camera);
    this.onAfterRender?.();
  }

  dispose() {
    this.cancelWarmup();
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.clearTheme();
    this.comet?.dispose();
    this.stars.dispose();
    this.environmentMap?.dispose();
    this.warmTarget?.dispose();
    this.bloom.dispose();
    this.output.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
