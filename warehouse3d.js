import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

class Warehouse3D {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.drones = new Map();
    this.droneTrails = new Map();
    this.showTrails = true;
    this.ws = null;
    this.isConnected = false;
    this.config = null;
    this.frameCount = 0;
    this.lastFpsUpdate = 0;
    this.currentFps = 0;
    this.latency = 0;

    this.init();
    this.createWarehouse();
    this.setupControls();
    this.setupUI();
    this.connectWebSocket();
    this.animate();
  }

  init() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0e1a);
    this.scene.fog = new THREE.Fog(0x0a0e1a, 100, 300);

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    this.camera.position.set(80, 60, 80);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.container.appendChild(this.renderer.domElement);

    this.setupLighting();

    window.addEventListener('resize', () => this.onWindowResize());
  }

  setupLighting() {
    const ambientLight = new THREE.AmbientLight(0x404060, 0.6);
    this.scene.add(ambientLight);

    const mainLight = new THREE.DirectionalLight(0xffffff, 1.0);
    mainLight.position.set(50, 100, 50);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.width = 2048;
    mainLight.shadow.mapSize.height = 2048;
    mainLight.shadow.camera.near = 0.5;
    mainLight.shadow.camera.far = 500;
    mainLight.shadow.camera.left = -100;
    mainLight.shadow.camera.right = 100;
    mainLight.shadow.camera.top = 100;
    mainLight.shadow.camera.bottom = -100;
    this.scene.add(mainLight);

    const fillLight = new THREE.DirectionalLight(0x4a9eff, 0.4);
    fillLight.position.set(-50, 30, -50);
    this.scene.add(fillLight);

    const warehouseLight = new THREE.PointLight(0x00d4ff, 0.8, 150);
    warehouseLight.position.set(0, 25, 0);
    this.scene.add(warehouseLight);

    const hemiLight = new THREE.HemisphereLight(0x4a9eff, 0x1a1f2e, 0.4);
    this.scene.add(hemiLight);
  }

  createWarehouse() {
    const config = {
      width: 80,
      height: 20,
      depth: 60,
      shelfRows: 6,
      shelfCols: 8,
      shelfHeight: 16,
      aisleWidth: 6
    };
    this.config = config;

    this.createGround(config);
    this.createWalls(config);
    this.createShelves(config);
    this.createGrid(config);
    this.createAxisHelper(config);
  }

  createGround(config) {
    const groundGeo = new THREE.PlaneGeometry(config.width + 10, config.depth + 10);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x2c3e50,
      roughness: 0.9,
      metalness: 0.1
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const floorMarkersGeo = new THREE.PlaneGeometry(config.width, config.depth);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1a2530';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#2a4a6a';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      const x = (i / 8) * 512;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let i = 0; i <= 6; i++) {
      const y = (i / 6) * 512;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    const floorTex = new THREE.CanvasTexture(canvas);
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    const floorMarkersMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      transparent: true,
      opacity: 0.6
    });
    const floorMarkers = new THREE.Mesh(floorMarkersGeo, floorMarkersMat);
    floorMarkers.rotation.x = -Math.PI / 2;
    floorMarkers.position.y = 0.01;
    this.scene.add(floorMarkers);
  }

  createWalls(config) {
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x7f8c8d,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide
    });

    const wallThickness = 0.3;

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(config.width, config.height, wallThickness),
      wallMat
    );
    backWall.position.set(0, config.height / 2, -config.depth / 2);
    this.scene.add(backWall);

    const frontWall = new THREE.Mesh(
      new THREE.BoxGeometry(config.width, config.height, wallThickness),
      wallMat
    );
    frontWall.position.set(0, config.height / 2, config.depth / 2);
    this.scene.add(frontWall);

    const leftWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickness, config.height, config.depth),
      wallMat
    );
    leftWall.position.set(-config.width / 2, config.height / 2, 0);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickness, config.height, config.depth),
      wallMat
    );
    rightWall.position.set(config.width / 2, config.height / 2, 0);
    this.scene.add(rightWall);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(config.width, wallThickness, config.depth),
      wallMat
    );
    roof.position.set(0, config.height, 0);
    this.scene.add(roof);

    const frameMat = new THREE.LineBasicMaterial({ color: 0x4a9eff, transparent: true, opacity: 0.4 });
    const framePoints = [
      new THREE.Vector3(-config.width/2, 0, -config.depth/2),
      new THREE.Vector3(config.width/2, 0, -config.depth/2),
      new THREE.Vector3(config.width/2, 0, config.depth/2),
      new THREE.Vector3(-config.width/2, 0, config.depth/2),
      new THREE.Vector3(-config.width/2, 0, -config.depth/2),
      new THREE.Vector3(-config.width/2, config.height, -config.depth/2),
      new THREE.Vector3(config.width/2, config.height, -config.depth/2),
      new THREE.Vector3(config.width/2, 0, -config.depth/2),
      new THREE.Vector3(config.width/2, config.height, -config.depth/2),
      new THREE.Vector3(config.width/2, config.height, config.depth/2),
      new THREE.Vector3(config.width/2, 0, config.depth/2),
      new THREE.Vector3(config.width/2, config.height, config.depth/2),
      new THREE.Vector3(-config.width/2, config.height, config.depth/2),
      new THREE.Vector3(-config.width/2, 0, config.depth/2),
      new THREE.Vector3(-config.width/2, config.height, config.depth/2),
      new THREE.Vector3(-config.width/2, config.height, -config.depth/2),
    ];
    const frameGeo = new THREE.BufferGeometry().setFromPoints(framePoints);
    const frameLine = new THREE.Line(frameGeo, frameMat);
    this.scene.add(frameLine);
  }

  createShelves(config) {
    this.shelvesGroup = new THREE.Group();
    this.scene.add(this.shelvesGroup);

    const shelfWidth = 4;
    const shelfDepth = 3;
    const shelfLevels = 5;
    const levelHeight = config.shelfHeight / shelfLevels;

    const totalShelfWidth = config.shelfCols * shelfWidth + (config.shelfCols - 1) * 1;
    const totalShelfDepth = config.shelfRows * (shelfDepth + config.aisleWidth);

    const startX = -totalShelfWidth / 2 + shelfWidth / 2;
    const startZ = -totalShelfDepth / 2 + shelfDepth / 2;

    const shelfFrameMat = new THREE.MeshStandardMaterial({
      color: 0x4a6fa5,
      metalness: 0.6,
      roughness: 0.3
    });

    const shelfBoardMat = new THREE.MeshStandardMaterial({
      color: 0x5d7aa8,
      metalness: 0.3,
      roughness: 0.5
    });

    const goodsColors = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf39c12, 0x9b59b6, 0x1abc9c];

    for (let row = 0; row < config.shelfRows; row++) {
      for (let col = 0; col < config.shelfCols; col++) {
        const x = startX + col * (shelfWidth + 1);
        const z = startZ + row * (shelfDepth + config.aisleWidth);

        const shelfGroup = new THREE.Group();
        shelfGroup.position.set(x, 0, z);

        const legGeo = new THREE.BoxGeometry(0.3, config.shelfHeight, 0.3);
        const legPositions = [
          [-shelfWidth/2 + 0.15, 0, -shelfDepth/2 + 0.15],
          [shelfWidth/2 - 0.15, 0, -shelfDepth/2 + 0.15],
          [-shelfWidth/2 + 0.15, 0, shelfDepth/2 - 0.15],
          [shelfWidth/2 - 0.15, 0, shelfDepth/2 - 0.15]
        ];

        legPositions.forEach(pos => {
          const leg = new THREE.Mesh(legGeo, shelfFrameMat);
          leg.position.set(pos[0], config.shelfHeight / 2, pos[2]);
          leg.castShadow = true;
          leg.receiveShadow = true;
          shelfGroup.add(leg);
        });

        for (let level = 0; level <= shelfLevels; level++) {
          const y = level * levelHeight;
          const board = new THREE.Mesh(
            new THREE.BoxGeometry(shelfWidth, 0.15, shelfDepth),
            shelfBoardMat
          );
          board.position.set(0, y, 0);
          board.castShadow = true;
          board.receiveShadow = true;
          shelfGroup.add(board);

          if (level < shelfLevels) {
            const goodsCount = Math.floor(Math.random() * 3) + 2;
            for (let g = 0; g < goodsCount; g++) {
              const goodsColor = goodsColors[Math.floor(Math.random() * goodsColors.length)];
              const goodsW = 0.6 + Math.random() * 0.8;
              const goodsH = 0.8 + Math.random() * 1.0;
              const goodsD = 0.6 + Math.random() * 0.8;
              const goods = new THREE.Mesh(
                new THREE.BoxGeometry(goodsW, goodsH, goodsD),
                new THREE.MeshStandardMaterial({
                  color: goodsColor,
                  roughness: 0.7,
                  metalness: 0.1
                })
              );
              goods.position.set(
                (Math.random() - 0.5) * (shelfWidth - goodsW - 0.5),
                y + goodsH / 2 + 0.1,
                (Math.random() - 0.5) * (shelfDepth - goodsD - 0.5)
              );
              goods.castShadow = true;
              goods.receiveShadow = true;
              shelfGroup.add(goods);
            }
          }
        }

        this.shelvesGroup.add(shelfGroup);
      }
    }
  }

  createGrid(config) {
    const gridHelper = new THREE.GridHelper(
      Math.max(config.width, config.depth) + 20,
      30,
      0x2a4a6a,
      0x1a2a3a
    );
    gridHelper.position.y = 0.02;
    this.scene.add(gridHelper);
  }

  createAxisHelper(config) {
    const axisLength = Math.max(config.width, config.depth, config.height) / 2;
    const axisGroup = new THREE.Group();
    axisGroup.position.set(-config.width/2 - 5, 0.5, -config.depth/2 - 5);

    const xGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(axisLength, 0, 0)
    ]);
    const xMat = new THREE.LineBasicMaterial({ color: 0xff6b6b, linewidth: 2 });
    const xLine = new THREE.Line(xGeo, xMat);
    axisGroup.add(xLine);

    const yGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, axisLength, 0)
    ]);
    const yMat = new THREE.LineBasicMaterial({ color: 0x4ecdc4, linewidth: 2 });
    const yLine = new THREE.Line(yGeo, yMat);
    axisGroup.add(yLine);

    const zGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, axisLength)
    ]);
    const zMat = new THREE.LineBasicMaterial({ color: 0xffe66d, linewidth: 2 });
    const zLine = new THREE.Line(zGeo, zMat);
    axisGroup.add(zLine);

    this.scene.add(axisGroup);
  }

  createDrone(droneConfig) {
    if (this.drones.has(droneConfig.id)) return;

    const droneGroup = new THREE.Group();

    const bodyGeo = new THREE.BoxGeometry(1.5, 0.6, 1.5);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(droneConfig.color),
      emissive: new THREE.Color(droneConfig.color),
      emissiveIntensity: 0.3,
      metalness: 0.8,
      roughness: 0.2
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    droneGroup.add(body);

    const armLength = 1.2;
    const armGeo = new THREE.BoxGeometry(0.15, 0.1, armLength);
    const armMat = new THREE.MeshStandardMaterial({
      color: 0x333333,
      metalness: 0.9,
      roughness: 0.1
    });

    const armPositions = [
      [0.8, 0.2, 0.8],
      [-0.8, 0.2, 0.8],
      [0.8, 0.2, -0.8],
      [-0.8, 0.2, -0.8]
    ];

    const rotations = [Math.PI / 4, -Math.PI / 4, -Math.PI / 4, Math.PI / 4];

    armPositions.forEach((pos, i) => {
      const arm = new THREE.Mesh(armGeo, armMat);
      arm.position.set(pos[0], pos[1], pos[2]);
      arm.rotation.y = rotations[i];
      droneGroup.add(arm);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(
        pos[0] + Math.cos(rotations[i]) * armLength / 2,
        pos[1] + 0.1,
        pos[2] + Math.sin(rotations[i]) * armLength / 2
      );

      const rotorGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.05, 8);
      const rotorMat = new THREE.MeshStandardMaterial({
        color: 0x222222,
        metalness: 0.8,
        roughness: 0.3
      });
      const rotor = new THREE.Mesh(rotorGeo, rotorMat);
      rotorGroup.add(rotor);

      const bladeGeo = new THREE.BoxGeometry(0.9, 0.02, 0.08);
      const bladeMat = new THREE.MeshStandardMaterial({
        color: 0x444444,
        metalness: 0.6,
        roughness: 0.4
      });
      const blade1 = new THREE.Mesh(bladeGeo, bladeMat);
      const blade2 = new THREE.Mesh(bladeGeo, bladeMat);
      blade2.rotation.y = Math.PI / 2;
      rotorGroup.add(blade1);
      rotorGroup.add(blade2);

      droneGroup.add(rotorGroup);
      if (!droneGroup.rotors) droneGroup.rotors = [];
      droneGroup.rotors.push(rotorGroup);
    });

    const lightGeo = new THREE.SphereGeometry(0.2, 16, 16);
    const lightMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(droneConfig.color)
    });
    const bottomLight = new THREE.Mesh(lightGeo, lightMat);
    bottomLight.position.set(0, -0.4, 0);
    droneGroup.add(bottomLight);

    const pointLight = new THREE.PointLight(
      new THREE.Color(droneConfig.color),
      0.8,
      15
    );
    pointLight.position.set(0, -0.5, 0);
    droneGroup.add(pointLight);

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 128;
    labelCanvas.height = 32;
    const labelCtx = labelCanvas.getContext('2d');
    labelCtx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    labelCtx.fillRect(0, 0, 128, 32);
    labelCtx.strokeStyle = droneConfig.color;
    labelCtx.lineWidth = 2;
    labelCtx.strokeRect(1, 1, 126, 30);
    labelCtx.fillStyle = '#ffffff';
    labelCtx.font = 'bold 14px Arial';
    labelCtx.textAlign = 'center';
    labelCtx.textBaseline = 'middle';
    labelCtx.fillText(droneConfig.id, 64, 16);

    const labelTex = new THREE.CanvasTexture(labelCanvas);
    const labelMat = new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true
    });
    const label = new THREE.Sprite(labelMat);
    label.position.set(0, 1.2, 0);
    label.scale.set(3, 0.75, 1);
    droneGroup.add(label);

    const trailGeo = new THREE.BufferGeometry();
    const trailPositions = new Float32Array(200 * 3);
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(droneConfig.color),
      transparent: true,
      opacity: 0.6
    });
    const trail = new THREE.Line(trailGeo, trailMat);
    trail.visible = this.showTrails;
    this.scene.add(trail);

    this.droneTrails.set(droneConfig.id, {
      line: trail,
      positions: [],
      maxPoints: 200
    });

    droneGroup.position.set(0, 10, 0);
    this.scene.add(droneGroup);
    this.drones.set(droneConfig.id, {
      group: droneGroup,
      color: droneConfig.color,
      targetPosition: new THREE.Vector3(0, 10, 0),
      currentPosition: new THREE.Vector3(0, 10, 0)
    });

    this.updateDronesListUI();
  }

  updateDrone(droneData) {
    const drone = this.drones.get(droneData.id);
    if (!drone) return;

    drone.targetPosition.set(droneData.x, droneData.y, droneData.z);
  }

  updateTrail(droneId, position) {
    const trailData = this.droneTrails.get(droneId);
    if (!trailData) return;

    trailData.positions.push(position.x, position.y, position.z);
    if (trailData.positions.length > trailData.maxPoints * 3) {
      trailData.positions.splice(0, 3);
    }

    const positions = trailData.line.geometry.attributes.position.array;
    for (let i = 0; i < trailData.positions.length; i++) {
      positions[i] = trailData.positions[i];
    }
    trailData.line.geometry.attributes.position.needsUpdate = true;
    trailData.line.geometry.setDrawRange(0, trailData.positions.length / 3);
  }

  setupControls() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 200;
    this.controls.maxPolarAngle = Math.PI / 2.1;
    this.controls.target.set(0, 5, 0);
  }

  setupUI() {
    document.getElementById('btn-reconnect').addEventListener('click', () => {
      this.connectWebSocket();
    });

    document.getElementById('btn-reset-view').addEventListener('click', () => {
      this.camera.position.set(80, 60, 80);
      this.controls.target.set(0, 5, 0);
      this.controls.update();
    });

    document.getElementById('btn-toggle-trails').addEventListener('click', () => {
      this.showTrails = !this.showTrails;
      this.droneTrails.forEach(trail => {
        trail.line.visible = this.showTrails;
      });
    });
  }

  connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;

    this.setConnectionStatus(false);

    try {
      if (this.ws) {
        this.ws.close();
      }

      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log('WebSocket 连接已建立');
        this.setConnectionStatus(true);
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleMessage(data);
        } catch (e) {
          console.error('解析消息失败:', e);
        }
      };

      this.ws.onclose = () => {
        console.log('WebSocket 连接已关闭');
        this.setConnectionStatus(false);
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket 错误:', error);
        this.setConnectionStatus(false);
      };
    } catch (e) {
      console.error('连接失败:', e);
    }
  }

  handleMessage(data) {
    if (data.type === 'config') {
      data.drones.forEach(d => this.createDrone(d));
      this.updateHUDConfig(data.warehouse);
    } else if (data.type === 'drones') {
      const now = Date.now();
      this.latency = now - data.timestamp;
      data.drones.forEach(d => this.updateDrone(d));
      this.updateDroneUI(data.drones);
    }
  }

  setConnectionStatus(connected) {
    this.isConnected = connected;
    const dot = document.getElementById('status-dot');
    const text = document.getElementById('connection-text');
    const status = document.getElementById('connection-status');

    if (connected) {
      dot.classList.add('connected');
      text.textContent = '已连接';
      status.classList.add('connected');
    } else {
      dot.classList.remove('connected');
      text.textContent = '未连接';
      status.classList.remove('connected');
    }
  }

  updateHUDConfig(config) {
    document.getElementById('hud-dimensions').textContent =
      `${config.width} × ${config.height} × ${config.depth} m`;
    document.getElementById('hud-shelves').textContent =
      `${config.shelfRows}排 × ${config.shelfCols}列`;
  }

  updateDronesListUI() {
    document.getElementById('hud-drones').textContent = this.drones.size;
  }

  updateDroneUI(dronesData) {
    const container = document.getElementById('drones-list');
    container.innerHTML = '';

    dronesData.forEach(drone => {
      const card = document.createElement('div');
      card.className = 'drone-card';
      card.innerHTML = `
        <div class="drone-header">
          <div class="drone-id">
            <span class="drone-color-dot" style="background: ${drone.color}; color: ${drone.color};"></span>
            ${drone.id}
          </div>
        </div>
        <div class="drone-coords">
          <div class="coord-item x">
            <div class="label">X</div>
            <div class="value">${drone.x.toFixed(2)}</div>
          </div>
          <div class="coord-item y">
            <div class="label">Y</div>
            <div class="value">${drone.y.toFixed(2)}</div>
          </div>
          <div class="coord-item z">
            <div class="label">Z</div>
            <div class="value">${drone.z.toFixed(2)}</div>
          </div>
        </div>
      `;
      container.appendChild(card);
    });

    document.getElementById('hud-latency').textContent = `${this.latency} ms`;
  }

  onWindowResize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsUpdate >= 1000) {
      this.currentFps = this.frameCount;
      this.frameCount = 0;
      this.lastFpsUpdate = now;
      document.getElementById('fps').textContent = this.currentFps;
      document.getElementById('frame-count').textContent =
        parseInt(document.getElementById('frame-count').textContent || '0') + this.currentFps;
    }

    const lerpFactor = 0.15;
    this.drones.forEach((drone, id) => {
      drone.currentPosition.lerp(drone.targetPosition, lerpFactor);
      drone.group.position.copy(drone.currentPosition);

      if (drone.group.rotors) {
        drone.group.rotors.forEach(rotor => {
          rotor.rotation.y += 0.5;
        });
      }

      this.updateTrail(id, drone.currentPosition);
    });

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Warehouse3D();
});
