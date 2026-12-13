let treeSegments = []; // 儲存樹的線段資料
let flowerPositions = [];

function setup() {
  // createCanvas(windowWidth, windowHeight);
  createCanvas(1024, 1024);

  // 生成樹並儲存
  let startX = 380; // 樹幹起點 x
  let startY = height - 120; // 樹幹起點 y（底部）
  let trunkLength = 260; // 樹幹長度
  generateTree(startX, startY, -PI / 2, trunkLength, 4); // 遞迴 4 層
}

function draw() {
  // 畫漸層背景
  drawGradientBackground();

  // 重繪固定的樹
  stroke(246, 246, 246); // 白色線條
  strokeWeight(2);
  noFill();
  for (let segment of treeSegments) {
    bezier(
      segment.startX, segment.startY, // 起點
      segment.controlX, segment.controlY, // 控制點 1
      segment.controlX, segment.controlY, // 控制點 1
      segment.endX, segment.endY // 終點
    );
  }

  noStroke();
  for (let flower of flowerPositions) {
    fill(flower.color);
    // 簡單的花朵：五瓣圓形
    let biasX = cos(flower.angle) * 20
    let biasY = sin(flower.angle) * 20

    for (let i = 0; i < 6; i++) {
      let angle = (TWO_PI / 6) * i;
      let petalX = flower.x + biasX + cos(angle) * flower.size * 0.4;
      let petalY = flower.y + biasY + sin(angle) * flower.size * 0.4;
      ellipse(petalX, petalY, flower.size, flower.size);
    }
    // fill(255, 200); // 花心（白色，帶透明度）
    // ellipse(flower.x, flower.y, 5, 5); // 花心
  }

}

// 畫漸層背景
function drawGradientBackground() {
  let topColor = color('#a7c0d7'); // 藍色
  let bottomColor = color('#d1b2c4'); // 粉色

  for (let y = 0; y < height * 2; y += 1) {
    const m = 1.3;
    let inter = map(y, 0, height, 0, 1);
    let c = lerpColor(topColor, bottomColor, inter);
    stroke(c);
    line(0, y, width * m, y + width * (1 - m));
  }


  // 添加白色圓形遮罩
  noStroke(); // 移除邊框
  fill(246, 246, 246); // 白色填充
  let maskRadius = width / 2 * 1.5; // 遮罩半徑，稍微大於畫布寬度一半
  let maskThickness = width * 0.3; // 遮罩厚度
  beginShape();
  // 外圓
  for (let angle = 0; angle < TWO_PI; angle += 0.1) {
    let x = width / 2 + cos(angle) * maskRadius;
    let y = height / 2 + sin(angle) * maskRadius;
    vertex(x, y);
  }
  // 內圓（反向繞行，形成環形）
  beginContour();
  for (let angle = TWO_PI; angle > 0; angle -= 0.1) {
    let x = width / 2 + cos(angle) * (maskRadius - maskThickness);
    let y = height / 2 + sin(angle) * (maskRadius - maskThickness);
    vertex(x, y);
  }
  endContour();
  endShape(CLOSE);
}

function newFlower(x, y, angle) {
  let newFlowers = Array.from({ length: floor(random(1, 4)) }, () => {
    // let newAngle = random(TWO_PI);
    // biasX: cos(newAngle) * 10,
    // biasY: sin(newAngle) * 10,
    return {
      size: random(8, 16),
      angle: angle + random(-PI / 12, PI / 12),
      x: x,
      y: y,
      color: random(['#e4869e', '#f1a7b8'])
    };
  });

  flowerPositions.push(...newFlowers);
}

// 遞迴生成樹並儲存弧線座標
function generateTree(x, y, angle, length, depth) {
  if (depth <= 0) {
    newFlower(x, y, angle)
    return;
  }

  // let startX = x + cos(angle) * 10;
  // let startY = y + sin(angle) * 10;
  let startX = x;
  let startY = y;


  // 計算終點座標
  let endX = startX + cos(angle) * length;
  let endY = startY + sin(angle) * length;

  const r1 = random(0.2, 0.8)
  let midX = (startX * r1 + endX * (1 - r1)) + cos(angle + (cos(angle) > 0 ? (PI / 2) : (PI / -2))) * length * 0.2;
  let midY = (startY * r1 + endY * (1 - r1)) + sin(angle + PI / 2) * length * 0.2;;

  // 計算貝茲曲線的控制點，使線段呈弧形
  const r2 = random(0.2, 0.8)
  let newMidX = (midX * r2 + endX * (1 - r2));
  let newMmidY = (midY * r2 + endY * (1 - r2));


  // 儲存這段弧線
  treeSegments.push({
    startX: startX,
    startY: startY,
    controlX: midX,
    controlY: midY,
    endX: endX,
    endY: endY
  });

  const d = depth > 3 ? 0.1 : 0.6
  let fCount = 0
  if (random(1) > d) {
    let newAngle = atan2(endY - midY, endX - midX);
    generateTree(endX, endY, newAngle, length * 0.7, depth - 1);
    fCount++;
  }
  if (random(1) > d) {
    let branchAngle2 = angle - random(PI / 12, PI / 4);
    let branchL2 = random(0.6, 0.8) * length
    generateTree(newMidX + cos(angle - PI / 2) * branchL2 * 0.05, newMmidY, branchAngle2, branchL2, depth - 1);
    fCount++;
  }
  if (random(1) > d) {
    let branchAngle3 = angle + random(PI / 12, PI / 4);
    let branchL3 = random(0.6, 0.8) * length
    generateTree(newMidX + cos(angle + PI / 2) * branchL3 * 0.05, newMmidY, branchAngle3, branchL3, depth - 1);
    fCount++;
  }
  if (fCount < 2 || random() > 0.7) {
    newFlower(endX, endY, angle)
  }

}