import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

console.log("viewer loaded");

// HTML referansları
const fileInput = document.getElementById("fileInput");
const loadDefault = document.getElementById("loadDefault");
const treeContainer = document.getElementById("treeContainer");
const viewport = document.getElementById("viewport");

// Three.js sahnesi
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111111);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(3, 3, 3);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth - 250, window.innerHeight);
viewport.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2);
scene.add(hemi);

const dir = new THREE.DirectionalLight(0xffffff, 1);
dir.position.set(5, 5, 5);
scene.add(dir);

let currentModel = null;

// Render döngüsü
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

const loader = new GLTFLoader();

// ---------- MODEL YÜKLEME ----------
fileInput.addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;

  const url = URL.createObjectURL(file);
  loadModel(url);
});

// ---------- VARSAYILAN MODEL ----------
loadDefault.addEventListener("click", () => {
  loadModel("./models/default.glb");
});

// ---------- MODEL YÜKLEME ----------
function loadModel(url) {
  loader.load(url, gltf => {
    if (currentModel) scene.remove(currentModel);

    currentModel = gltf.scene;
    scene.add(currentModel);

    fitCamera(currentModel);
    buildTree(currentModel);
  });
}

// ---------- KAMERA ÇERÇEVELE ----------
function fitCamera(model) {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  model.position.sub(center);

  const maxDim = Math.max(size.x, size.y, size.z);
  const dist = maxDim * 1.8;

  camera.position.set(dist, dist, dist);
  controls.target.set(0, 0, 0);
  controls.update();
}

// ---------- MODEL TREE ----------
function buildTree(root) {
  treeContainer.innerHTML = "";

  function addNode(obj, level=0) {
    const el = document.createElement("div");
    el.style.paddingLeft = (level * 12) + "px";
    el.innerText = obj.name || obj.type;
    treeContainer.appendChild(el);

    obj.children.forEach(child => addNode(child, level+1));
  }

  addNode(root);
}
