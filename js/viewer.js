// js/viewer.js
// Import Maps sayesinde tüm modüller CDN'den sorunsuz çekilir.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { TWEEN } from 'three/addons/libs/tween.module.min.js'; // Animasyon için

// ===============================================
// GENEL DEĞİŞKENLER VE DOM REFERANSLARI
// ===============================================

const container = document.getElementById('viewer-container');
const treeList = document.getElementById('model-tree-list');
const addStepBtn = document.getElementById('add-step-btn');
const stepList = document.getElementById('step-list');
const recordPositionBtn = document.getElementById('record-position-btn');
const viewStepBtn = document.getElementById('view-step-btn');
const exportJsonBtn = document.getElementById('export-json-btn');
const stepTitle = document.querySelector('#step-controls h4');

let scene, camera, renderer, controls, transformControls, modelRoot;
let selectedPart = null;
let originalMaterials = new Map(); // Parça -> Orijinal Materyal
let originalMatrices = new Map();  // Parça UUID -> Montajlı haldeki orijinal Matris (Start Matrix için)

const assemblySteps = [];
let currentStepIndex = -1;

const highlightMaterial = new THREE.MeshPhongMaterial({ color: 0xff0000, transparent: true, opacity: 0.5, side: THREE.DoubleSide });


// ===============================================
// 3D SAHNE KURULUMU (Aşama 1.1)
// ===============================================

function init() {
    // Sahne, Kamera, Renderer
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcccccc);
    camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    // Işıklar
    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const directionalLight = new THREE.DirectionalLight(0xffffff, 3);
    directionalLight.position.set(5, 10, 7.5);
    scene.add(directionalLight);

    // Kontroller
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    // TransformControls (Aşama 2.1)
    transformControls = new TransformControls(camera, renderer.domElement);
    scene.add(transformControls);
    transformControls.addEventListener('dragging-changed', (event) => {
        controls.enabled = !event.value; // Parça hareket ederken kamerayı kilitle
    });
    window.addEventListener('keydown', (event) => {
        if (event.key === 't') transformControls.setMode('translate');
        if (event.key === 'r') transformControls.setMode('rotate');
    });

    // Olay Dinleyicileri
    window.addEventListener('resize', onWindowResize);
    addStepBtn.addEventListener('click', addStep);
    recordPositionBtn.addEventListener('click', recordPosition);
    viewStepBtn.addEventListener('click', () => playAssemblyStep(assemblySteps[currentStepIndex]));
    exportJsonBtn.addEventListener('click', exportJson);

    loadModel();
    animate();
}

// ===============================================
// MODEL YÜKLEME VE HİYERARŞİ (Aşama 1.2 & 1.3)
// ===============================================

function loadModel() {
    const loader = new GLTFLoader();
    const modelPath = 'assets/model.glb';

    loader.load(modelPath, (gltf) => {
        modelRoot = gltf.scene;
        scene.add(modelRoot);

        modelRoot.traverse((object) => {
            if (object.isMesh && object.name) {
                // AŞAMA 2.2: Start Matrix'i kaydet (Montajlı pozisyon)
                originalMatrices.set(object.uuid, object.matrix.clone());
            }
        });
        
        populateHierarchy(modelRoot);
        centerCamera(modelRoot);
    }, undefined, (error) => {
        console.error('GLB yüklenirken hata oluştu:', error);
    });
}

function centerCamera(object) {
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    camera.position.set(center.x + maxDim * 1.5, center.y + maxDim * 1.5, center.z + maxDim * 1.5);
    camera.lookAt(center);
    controls.target.copy(center);
    controls.update();
}

function populateHierarchy(root) {
    root.traverse((object) => {
        if (object.isMesh && object.name) {
            const listItem = document.createElement('li');
            listItem.textContent = object.name;
            listItem.style.cursor = 'pointer';
            listItem.dataset.uuid = object.uuid;
            listItem.addEventListener('click', () => selectPart(object));
            treeList.appendChild(listItem);
            originalMaterials.set(object, object.material);
        }
    });
}

// ===============================================
// PARÇA SEÇME (Aşama 1.4)
// ===============================================

function selectPart(object) {
    if (selectedPart) {
        // Önceki seçimi temizle
        selectedPart.material = originalMaterials.get(selectedPart);
        transformControls.detach();
        document.querySelector(`[data-uuid="${selectedPart.uuid}"]`).classList.remove('highlighted');
    }

    selectedPart = object;
    
    // Yeni seçimi highlight ve TransformControls'a bağla
    selectedPart.material = highlightMaterial;
    transformControls.attach(selectedPart);
    document.querySelector(`[data-uuid="${selectedPart.uuid}"]`).classList.add('highlighted');
}

// ===============================================
// AUTHORING VE KAYIT (Aşama 2.2)
// ===============================================

function addStep() {
    const newStep = {
        id: `step_${assemblySteps.length + 1}`,
        name: `Adım ${assemblySteps.length + 1}`,
        parts: new Map(), // UUID -> EndMatrix
        duration: 1.0 
    };
    assemblySteps.push(newStep);
    renderStepList();
    selectStep(assemblySteps.length - 1);
}

function renderStepList() {
    stepList.innerHTML = '';
    assemblySteps.forEach((step, index) => {
        const listItem = document.createElement('li');
        listItem.textContent = `${step.name} (${step.parts.size} parça)`;
        listItem.classList.add('step-item');
        listItem.addEventListener('click', () => selectStep(index));
        if (index === currentStepIndex) {
            listItem.style.fontWeight = 'bold';
            listItem.style.backgroundColor = '#ddd';
        }
        stepList.appendChild(listItem);
    });
}

function selectStep(index) {
    currentStepIndex = index;
    renderStepList();
    recordPositionBtn.disabled = false;
    viewStepBtn.disabled = false;
    stepTitle.textContent = `Seçili Adım: ${assemblySteps[index].name}`;
}

function recordPosition() {
    if (currentStepIndex === -1 || !selectedPart) {
        alert('Lütfen bir adım seçin ve bir parça seçili olsun.');
        return;
    }
    
    // Parçanın mevcut (TransformControls ile hareket ettirilmiş) matrisini kaydet
    const endMatrix = selectedPart.matrix.clone().toArray();

    assemblySteps[currentStepIndex].parts.set(
        selectedPart.uuid, 
        endMatrix
    );
    
    console.log(`${selectedPart.name} için EndMatrix kaydedildi.`);
    renderStepList();
}

// ===============================================
// ANİMASYON OYNATMA (Aşama 2.2)
// ===============================================

function playAssemblyStep(step) {
    if (step.parts.size === 0) return;

    step.parts.forEach((endMatrixArray, uuid) => {
        const part = scene.getObjectByProperty('uuid', uuid);
        if (!part) return;

        const startMatrix = originalMatrices.get(uuid); // Montajlı pozisyon
        const endMatrix = new THREE.Matrix4().fromArray(endMatrixArray);
        
        // Tween motorunu kullan
        const startPos = { t: 0 };
        const endPos = { t: 1 };
        
        // Başlangıçta parçayı StartMatrix pozisyonuna taşı
        part.matrix.copy(startMatrix);

        new TWEEN.Tween(startPos)
            .to(endPos, step.duration * 1500) // 1.5 saniye animasyon
            .easing(TWEEN.Easing.Quadratic.InOut)
            .onUpdate(() => {
                // İki matris arasında yumuşak geçiş (lerp)
                part.matrix.copy(startMatrix).lerp(endMatrix, startPos.t);
                part.matrixAutoUpdate = false;
                part.matrixWorldNeedsUpdate = true;
            })
            .onComplete(() => {
                part.matrix.copy(endMatrix); // Animasyon bitince kesin pozisyonu ata
            })
            .start();
    });
}


// ===============================================
// JSON DIŞA AKTARIM (Aşama 2.3)
// ===============================================

function exportJson() {
    const exportableData = assemblySteps.map(step => ({
        id: step.id,
        name: step.name,
        duration: step.duration,
        // Map objesini basit JSON objesine dönüştür
        parts: Array.from(step.parts.entries()).reduce((obj, [uuid, matrix]) => {
            obj[uuid] = matrix;
            return obj;
        }, {})
    }));

    const jsonString = JSON.stringify(exportableData, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    
    // Dosya indirme işlemini tetikle
    const a = document.createElement('a');
    a.href = url;
    a.download = 'assembly-guide.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}


// ===============================================
// RENDER DÖNGÜSÜ VE BAŞLANGIÇ
// ===============================================

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    TWEEN.update(); // Tween motorunu güncelle
    renderer.render(scene, camera);
}

function onWindowResize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
}

init();