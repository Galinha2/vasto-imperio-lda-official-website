import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { rackModel } from './rack-3d-model.mjs';
import { createRackGeometry } from './rack-3d-geometry.mjs';

// Customer-facing exports start from the front-left corner of the shelving,
// reading naturally from left to right. The restrained angle and long lens
// keep a clean, product-style perspective instead of an exaggerated render.
export const CLIENT_VIEW_DIRECTION = new THREE.Vector3(-.82, .5, 1.6).normalize();

// Fit the complete configuration, including long rows, in the client perspective.
export function frameDiagonalView(camera, bounds, aspect) {
  const center = bounds.getCenter(new THREE.Vector3());
  const radius = Math.max(bounds.getSize(new THREE.Vector3()).length() / 2, .1);
  const corners = [];
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    corners.push(new THREE.Vector3(x, y, z));
  }
  camera.aspect = aspect;
  let distance = radius * 3.2;
  const targetExtent = .86;
  // Scale distance from the projected corners, so the same composition works
  // for a single bay, a tall rack, and a complete space plan.
  for (let pass = 0; pass < 6; pass += 1) {
    camera.position.copy(center).addScaledVector(CLIENT_VIEW_DIRECTION, distance);
    camera.near = Math.max(.01, distance - radius * 2.2);
    camera.far = distance + radius * 3 + 10;
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const extent = Math.max(...corners.map(corner => {
      const point = corner.clone().project(camera);
      return Math.max(Math.abs(point.x), Math.abs(point.y));
    }));
    // Refit in both directions so a long 8 m configuration fills the image.
    if (Math.abs(extent - targetExtent) <= .012) break;
    distance *= Math.min(2, Math.max(.4, extent / targetExtent));
  }
}

function addDimension(scene, start, end, label, size, vertical = false) {
  const length = start.distanceTo(end);
  const tick = Math.min(.07, size * .025);
  const cross = vertical ? new THREE.Vector3(tick, 0, 0) : new THREE.Vector3(0, tick, 0);
  const points = [start, end, start.clone().sub(cross), start.clone().add(cross), end.clone().sub(cross), end.clone().add(cross)];
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const line = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x52667b }));
  line.renderOrder = 2;
  scene.add(line);

  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 160;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.fillStyle = 'rgba(255,255,255,.94)';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = '600 66px Arial';
  context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillStyle = '#34495e'; context.fillText(label, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.position.copy(start).add(end).multiplyScalar(.5);
  sprite.position.y += Math.max(.08, size * .025);
  const width = Math.max(.55, Math.min(1.25, length * .34));
  sprite.scale.set(width, width * canvas.height / canvas.width, 1);
  sprite.renderOrder = 3;
  scene.add(sprite);
}

function addRackDimensions(scene, bounds, english) {
  const size = bounds.getSize(new THREE.Vector3());
  const min = bounds.min, max = bounds.max;
  const offset = Math.max(.14, size.y * .06);
  const format = value => `${value.toLocaleString(english ? 'en-IE' : 'pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;
  addDimension(scene,
    new THREE.Vector3(min.x, min.y - offset, max.z + offset),
    new THREE.Vector3(max.x, min.y - offset, max.z + offset),
    `${english ? 'Length' : 'Comprimento'} · ${format(size.x)}`, size.y);
  addDimension(scene,
    new THREE.Vector3(min.x - offset, min.y, max.z + offset),
    new THREE.Vector3(min.x - offset, max.y, max.z + offset),
    `${english ? 'Height' : 'Altura'} · ${format(size.y)}`, size.y, true);
  addDimension(scene,
    new THREE.Vector3(max.x + offset, min.y - offset, min.z),
    new THREE.Vector3(max.x + offset, min.y - offset, max.z),
    `${english ? 'Depth' : 'Profundidade'} · ${format(size.z)}`, size.y);
}

export async function capture3dDrawing(entries, { english = false } = {}) {
  if (!entries?.length || entries.some(entry => !entry.preview3d?.length)) {
    throw new Error(english ? 'Edit and save older cart configurations to prepare their 3D drawings.' : 'Edite e guarde as configurações antigas do carrinho para preparar os desenhos 3D.');
  }
  await document.fonts?.ready;
  const width = 2200, panelHeight = 1200;
  const sheet = document.createElement('canvas');
  sheet.width = width; sheet.height = panelHeight * entries.length;
  const context = sheet.getContext('2d');
  if (!context) throw new Error('Não foi possível preparar a imagem 3D.');
  context.fillStyle = '#ffffff'; context.fillRect(0, 0, sheet.width, sheet.height);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(1); renderer.setSize(width, panelHeight - 100);
    renderer.setClearColor(0xf5f7fa, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, .04);
    room.dispose(); pmrem.dispose();
    try {
      for (const [index, entry] of entries.entries()) {
        const scene = new THREE.Scene();
        scene.environment = environment.texture; scene.environmentIntensity = .65;
        scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c6d5, 1.2));
        const light = new THREE.DirectionalLight(0xfff6e9, 2);
        light.position.set(-3, 7, 5); scene.add(light);
        const fill = new THREE.DirectionalLight(0xddeeff, .7);
        fill.position.set(4, 3, -5); scene.add(fill);
        const configuration = new THREE.Group(); scene.add(configuration);
        const resources = [];
        try {
          for (const props of entry.preview3d) {
            const model = rackModel(props);
            if (!model) throw new Error('A configuração não permite gerar o desenho 3D.');
            const rack = createRackGeometry(model); resources.push(rack);
            // Geometry has its own centering offset; position a wrapper instead.
            const wrapper = new THREE.Group(); wrapper.add(rack.group);
            if (props.position) wrapper.position.fromArray(props.position);
            wrapper.rotation.y = props.rotation || 0;
            configuration.add(wrapper);
          }
          const camera = new THREE.PerspectiveCamera(32, width / (panelHeight - 100), .01, 500);
          const bounds = new THREE.Box3().setFromObject(configuration);
          addRackDimensions(scene, bounds, english);
          const dimensionMargin = Math.max(.14, bounds.getSize(new THREE.Vector3()).y * .06) * 1.5;
          frameDiagonalView(camera, bounds.clone().expandByScalar(dimensionMargin), width / (panelHeight - 100));
          renderer.render(scene, camera);
          context.drawImage(renderer.domElement, 0, index * panelHeight + 85);
          context.fillStyle = '#1d1d1f'; context.font = '600 40px Arial';
          context.fillText(`${index + 1}. ${entry.label || (english ? 'Configuration' : 'Configuração')} · 3D`, 64, index * panelHeight + 55, width - 128);
          context.fillStyle = '#6e6e73'; context.font = '28px Arial';
          const rows = entry.quantity || entry.rowCount;
          const quantity = rows ? (english ? `${rows} row(s) / unit(s) · ` : `${rows} fila(s) / unidade(s) · `) : '';
          context.fillText(english ? `Low front-left perspective · ${quantity}Illustrative drawing` : `Perspetiva frontal esquerda · ${quantity}Desenho ilustrativo`, 64, index * panelHeight + 100);
        } finally { resources.forEach(resource => resource.dispose()); }
      }
    } finally { environment.dispose(); }
    return sheet.toDataURL('image/jpeg', .96);
  } finally { renderer?.dispose(); renderer?.forceContextLoss(); }
}
