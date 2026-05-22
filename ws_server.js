const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const PORT = 3000;
const BROADCAST_INTERVAL = 100;

const WAREHOUSE_CONFIG = {
  width: 80,
  height: 20,
  depth: 60,
  shelfRows: 6,
  shelfCols: 8,
  shelfHeight: 16,
  aisleWidth: 6
};

const droneConfigs = [
  { id: 'drone-001', color: '#ff4444', speed: 0.15, patrolRoute: 'horizontal' },
  { id: 'drone-002', color: '#44ff44', speed: 0.12, patrolRoute: 'vertical' },
  { id: 'drone-003', color: '#4488ff', speed: 0.18, patrolRoute: 'diagonal' },
  { id: 'drone-004', color: '#ffaa00', speed: 0.10, patrolRoute: 'perimeter' }
];

class DroneSimulator {
  constructor(config, warehouse) {
    this.id = config.id;
    this.color = config.color;
    this.speed = config.speed;
    this.patrolRoute = config.patrolRoute;
    this.warehouse = warehouse;
    this.t = Math.random() * Math.PI * 2;
    this.position = this.calculatePosition();
    this.targetPosition = { ...this.position };
  }

  calculatePosition() {
    const { width, height, depth } = this.warehouse;
    const hw = width / 2 - 2;
    const hd = depth / 2 - 2;
    const minH = 3;
    const maxH = height - 2;

    let x, y, z;

    switch (this.patrolRoute) {
      case 'horizontal':
        x = Math.sin(this.t * 0.7) * hw;
        z = Math.cos(this.t * 0.5) * hd;
        y = minH + (Math.sin(this.t * 0.3) + 1) / 2 * (maxH - minH);
        break;
      case 'vertical':
        x = Math.cos(this.t * 0.4) * hw;
        z = Math.sin(this.t * 0.8) * hd;
        y = minH + (Math.sin(this.t * 0.6) + 1) / 2 * (maxH - minH);
        break;
      case 'diagonal':
        x = Math.sin(this.t * 0.5) * hw * 0.8;
        z = Math.cos(this.t * 0.5) * hd * 0.8;
        y = minH + ((this.t * 0.1) % (maxH - minH));
        break;
      case 'perimeter':
        const radius = Math.min(hw, hd) * 0.9;
        x = Math.cos(this.t * 0.3) * radius;
        z = Math.sin(this.t * 0.3) * radius;
        y = minH + (Math.sin(this.t * 0.2) + 1) / 2 * (maxH - minH);
        break;
      default:
        x = Math.sin(this.t) * hw;
        z = Math.cos(this.t) * hd;
        y = height / 2;
    }

    return { x, y, z };
  }

  update() {
    this.t += this.speed;
    this.position = this.calculatePosition();
  }

  getStatus() {
    return {
      id: this.id,
      color: this.color,
      x: parseFloat(this.position.x.toFixed(3)),
      y: parseFloat(this.position.y.toFixed(3)),
      z: parseFloat(this.position.z.toFixed(3)),
      speed: this.speed,
      timestamp: Date.now()
    };
  }
}

const drones = droneConfigs.map(config => new DroneSimulator(config, WAREHOUSE_CONFIG));

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json'
};

const server = http.createServer((req, res) => {
  let filePath = '.' + req.url;
  if (filePath === './') {
    filePath = './index.html';
  }

  const extname = String(path.extname(filePath)).toLowerCase();
  const contentType = mimeTypes[extname] || 'application/octet-stream';

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (error.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/html' });
        res.end('<h1>404 Not Found</h1>', 'utf-8');
      } else {
        res.writeHead(500);
        res.end('Server Error: ' + error.code, 'utf-8');
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

const wss = new WebSocket.Server({ server });

wss.on('connection', (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  console.log(`[${new Date().toLocaleTimeString()}] 新客户端连接: ${clientIp}`);
  console.log(`当前连接数: ${wss.clients.size}`);

  ws.send(JSON.stringify({
    type: 'config',
    warehouse: WAREHOUSE_CONFIG,
    drones: droneConfigs.map(d => ({ id: d.id, color: d.color }))
  }));

  ws.on('message', (message) => {
    console.log(`收到客户端消息: ${message}`);
  });

  ws.on('close', () => {
    console.log(`[${new Date().toLocaleTimeString()}] 客户端断开连接: ${clientIp}`);
    console.log(`当前连接数: ${wss.clients.size}`);
  });

  ws.on('error', (error) => {
    console.error(`WebSocket 错误: ${error.message}`);
  });
});

function broadcastDronesData() {
  drones.forEach(drone => drone.update());

  const data = {
    type: 'drones',
    timestamp: Date.now(),
    drones: drones.map(d => d.getStatus())
  };

  const dataStr = JSON.stringify(data);

  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(dataStr);
    }
  });
}

setInterval(broadcastDronesData, BROADCAST_INTERVAL);

server.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('  智能仓库无人机巡检3D监控系统 - 服务端');
  console.log('='.repeat(60));
  console.log(`  HTTP 服务:   http://localhost:${PORT}`);
  console.log(`  WebSocket:  ws://localhost:${PORT}`);
  console.log(`  广播间隔:   ${BROADCAST_INTERVAL}ms`);
  console.log(`  无人机数量: ${drones.length}`);
  console.log('='.repeat(60));
  console.log('  无人机列表:');
  drones.forEach(d => {
    console.log(`    - ${d.id} [${d.color}] 路线: ${d.patrolRoute}`);
  });
  console.log('='.repeat(60));
  console.log('  按 Ctrl+C 停止服务');
  console.log('='.repeat(60));
});
