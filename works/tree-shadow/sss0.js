// 存儲樹的線段資料
let treeSegments = [];
// 存儲光斑（葉子）位置的數據
let leafPositions = [];

// 離屏畫布，用於繪製地面紋理
let groundTexture;

// 模擬風的變數
let windX = 0;
let windY = 0;

function setup() {
  createCanvas(1024, 768);
  frameRate(30);

  // --- 1. 創建地面紋理 (一次性繪製) ---
  groundTexture = createGraphics(width, height);
  createGroundTexture();

  // --- 2. 生成樹的結構數據 ---
  generateTree(width / 2, height, -PI / 2, 200, 7);
}

function draw() {
  background(20, 30, 40); // 環境色

  // --- 1. 更新風的數據 ---
  let windSpeed = 0.008;
  let windStrength = 50;
  // *** 錯誤修正：將 speed 改為 windSpeed ***
  windX = (noise(frameCount * windSpeed) - 0.5) * windStrength;
  windY = (noise(frameCount * windSpeed + 1000) - 0.5) * windStrength * 0.5;

  // --- 2. 繪製帶有透視感的地面 ---
  drawGroundWithPerspective();

  // --- 3. 繪製樹影和光斑 ---
  noFill();
  for (const seg of treeSegments) {
    const worldX1 = seg.startX + windX * seg.windFactor;
    const worldY1 = seg.startY + windY * seg.windFactor;
    const worldX2 = seg.endX + windX * seg.windFactor;
    const worldY2 = seg.endY + windY * seg.windFactor * 0;
    
    const screenP1 = worldToScreen(worldX1, worldY1);
    const screenP2 = worldToScreen(worldX2, worldY2);

    strokeWeight(seg.weight * screenP1.scale * 1.5);
    stroke('rgba(0, 0, 0, 0.4)');
    line(screenP1.x, screenP1.y, screenP2.x, screenP2.y);
  }

  drawingContext.shadowBlur = 35;
  drawingContext.shadowColor = 'rgba(255, 255, 220, 0.7)';
  
  noStroke();
  for (const leaf of leafPositions) {
    const worldX = leaf.x + windX * leaf.windFactor;
    const worldY = leaf.y + windY * leaf.windFactor * 0.5;

    const screenP = worldToScreen(worldX, worldY);
    fill(255, 255, 240, 200);
    let size = leaf.size * screenP.scale;
    ellipse(screenP.x, screenP.y, size, size);
  }
  
  drawingContext.shadowBlur = 0;
}


/**
 * 將世界座標轉換為帶透視的螢幕座標
 * @param {number} worldX 邏輯上的X座標
 * @param {number} worldY 邏輯上的Y座標（也代表深度）
 * @returns {{x: number, y: number, scale: number}} 包含螢幕座標和縮放因子的物件
 */
function worldToScreen(worldX, worldY) {
  const scale = map(worldY, 0, height, 0.2, 1.1);
  const screenX = width / 2 + (worldX - width / 2) * scale;
  const screenY = worldY;
  return { x: screenX, y: screenY, scale: scale };
}

/**
 * 創建地面紋理
 */
function createGroundTexture() {
  groundTexture.background(80, 75, 70);
  groundTexture.strokeWeight(1);
  for (let i = 0; i < 50000; i++) {
    let x = random(groundTexture.width);
    let y = random(groundTexture.height);
    let c = random(90, 120);
    groundTexture.stroke(c);
    groundTexture.point(x, y);
  }
}

/**
 * 將地面紋理以偽3D透視效果繪製出來（純2D方法）
 */
function drawGroundWithPerspective() {
  for (let y = 0; y < height; y++) {
    const scale = map(y, 0, height, 0.2, 1.1);
    const perspectiveProgress = pow(y / height, 2);
    const textureY = floor(perspectiveProgress * groundTexture.height);
    const sliceWidth = width * scale;
    const sliceX = (width - sliceWidth) / 2;

    image(
      groundTexture,
      sliceX, y, sliceWidth, 1,
      0, textureY, groundTexture.width, 1
    );
  }
}

/**
 * 遞迴生成樹的數據（樹枝和光斑）
 * @param {number} x - 起點 X
 * @param {number} y - 起點 Y (在我們的世界座標中，樹根在底部，所以Y值大)
 * @param {number} angle - 當前角度
 * @param {number} length - 當前長度
 * @param {number} depth - 遞迴深度
 */
function generateTree(x, y, angle, length, depth) {
  if (depth <= 0) return;

  const endX = x + cos(angle) * length;
  const endY = y + sin(angle) * length;

  treeSegments.push({
    startX: x,
    startY: y,
    endX: endX,
    endY: endY,
    weight: depth * 0.8,
    windFactor: map(depth, 7, 1, 0.4, 1.2)
  });

  if (depth < 5) {
     for (let i = 0; i < random(3, 8); i++) {
      leafPositions.push({
        x: endX + random(-40, 40),
        y: endY + random(-40, 40),
        size: random(15, 45),
        windFactor: map(length, 20, 200, 1.2, 0.8)
      });
    }
  }

  const branches = floor(random(1, 4));
  for (let i = 0; i < branches; i++) {
    let newAngle = angle + random(-PI / 5, PI / 5);
    let newLength = length * random(0.7, 0.85);
    if (newLength > 10) {
      generateTree(endX, endY, newAngle, newLength, depth - 1);
    }
  }
}