(() => {
let treeSegments = []; // 儲存樹的線段資料
let flowerPositions = [];
let growthProgress = 0; // 生长进度 0-1
let growthDirection = 1; // 1=生长, -1=收缩
const settings = { growthSpeed: 0.01, waitTime: 120 };
let needNewTree = true; // 是否需要生成新树

let waitCounter = 0;  // 等待计数器

let waves = [];
const WAVE_COUNT = 5;  // 波浪数量

window.setup = () => {
  const canvas = createCanvas(1024, 1024).elt;
  frameRate(30);

  P5Hub.mount({
    canvas, settings, reset,
    integers: ['waitTime'],
    setPaused: paused => { if (paused) noLoop(); else loop(); },
    groups: {
      '生長': [
        ['growthSpeed', '每幀生長比例', .001, .06, .001],
        ['waitTime', '滿開停留（幀）', 1, 600, 1]
      ]
    }
  });
};

function reset(seed) {
  randomSeed(seed);
  growthProgress = 0;
  growthDirection = 1;
  waitCounter = 0;
  needNewTree = true;
  generateNewTree();
  setupWaves();
}

function setupWaves() {
  waves = [];
  const b = floor(random(1, 5))
  for (let i = 0; i < WAVE_COUNT; i++) {
    waves.push({
      amplitude: random(10, 50),  // 波浪振幅
      period: random(150, 200),   // 波浪周期
      phase: random(TWO_PI),      // 初始相位
      speed: random(0.02, 0.07),   // 波动速度
      color: ["#c1d8ef", "#b8c4ae", "#deb2c8", "#f5cabb", "#f2d8bc"][(i + b) % 5]
    });
  }
}


window.draw = () => {
  if (waitCounter <= 0) {
    growthProgress += settings.growthSpeed * growthDirection;
  }

  // 检查是否需要改变方向或生成新树
  if (growthProgress >= 1) {
    growthProgress = 1;

    // 开始等待
    if (waitCounter <= 0) {
      waitCounter = settings.waitTime; // 设置等待时间
    } else {
      waitCounter--;
      if (waitCounter <= 0) {
        growthDirection = -1; // 等待结束后开始收缩
      }
    }
  } else if (growthProgress <= 0) {
    growthProgress = 0;
    growthDirection = 1; // 开始生长

    // 当完全收缩时，生成新树
    if (needNewTree) {
      generateNewTree();
      needNewTree = false;
    } else {
      needNewTree = true; // 下次收缩后将生成新树
    }
  }

  // 绘制背景
  drawGradientBackground();

  drawWaves();
  
  drawRoundMask();

  drawTreeWithProgress();
};

function drawWaves() {
  // 波浪区域
  let waveStartX = 0;  // 从画布右侧40%开始
  let waveEndX = width;          // 到画布右侧结束

  noStroke();

  // 绘制多层波浪
  for (let i = 0; i < waves.length; i++) {
    let wave = waves[i];
    let waveStartY = height - 300 + i * 50; // 从画布底部30%开始
    let waveEndY = height;         // 到画布底部结束

    // 更新相位
    wave.phase += wave.speed;

    // 波浪颜色（粉色调，半透明）
    // fill(228, 134, 158, 40);  // 逐层增加不透明度
    fill(wave.color + "cc");

    beginShape();
    // 波浪底边连接点
    vertex(waveStartX, waveEndY);

    // 生成波浪上边缘点
    for (let x = waveStartX; x <= waveEndX; x += 40) {
      // 横向位置映射 (0-1)
      let xProgress = map(x, waveStartX, waveEndX, 0, 1);

      // 波浪高度映射
      let waveHeight = map(xProgress, 0, 1, 0, wave.amplitude);

      // 计算波浪y坐标
      let y = waveStartY + wave.amplitude + sin(xProgress * wave.period + wave.phase) * waveHeight;

      vertex(x, y);
    }

    // 波浪右下角和左下角连接点
    vertex(waveEndX, waveEndY);

    endShape(CLOSE);
  }
}

function generateNewTree() {
  // 清空旧数据
  treeSegments = [];
  flowerPositions = [];

  // 生成新树
  let startX = 380 + random(-50, 50); // 添加一些随机性
  let startY = height - 200;
  let trunkLength = 240 + random(-30, 30);
  generateTree(startX, startY, -PI / 2, trunkLength, 4);
}

function drawTreeWithProgress() {
  stroke(246, 246, 246); // 白色线条
  strokeWeight(2);
  noFill();

  // 绘制生长中的树枝
  for (let i = 0; i < treeSegments.length; i++) {
    // 计算当前应显示的段落数量
    let segmentProgress = map(growthProgress, 0, 1, 0, treeSegments.length);

    if (i < segmentProgress) {
      let segment = treeSegments[i];
      // 如果是最后一个正在生长的分支，按比例绘制
      if (i === floor(segmentProgress) && segmentProgress < treeSegments.length) {
        let partialProgress = segmentProgress - floor(segmentProgress);

        // 计算部分生长的分支终点
        let partialEndX = lerp(segment.startX, segment.endX, partialProgress);
        let partialEndY = lerp(segment.startY, segment.endY, partialProgress);
        let partialControlX = lerp(segment.startX, segment.controlX, partialProgress);
        let partialControlY = lerp(segment.startY, segment.controlY, partialProgress);

        bezier(
          segment.startX, segment.startY,
          partialControlX, partialControlY,
          partialControlX, partialControlY,
          partialEndX, partialEndY
        );
      } else {
        // 完全绘制这个分支
        bezier(
          segment.startX, segment.startY,
          segment.controlX, segment.controlY,
          segment.controlX, segment.controlY,
          segment.endX, segment.endY
        );
      }
    }
  }

  // 绘制花朵
  noStroke();
  let visibleFlowers = floor(flowerPositions.length * growthProgress);

  for (let i = 0; i < visibleFlowers; i++) {
    let flower = flowerPositions[i];

    // 如果是正在生长/消失的花，调整大小
    let flowerSize = flower.size;
    if (i === visibleFlowers - 1) {
      let partialProgress = (flowerPositions.length * growthProgress) - floor(flowerPositions.length * growthProgress);
      flowerSize *= partialProgress;
    }

    fill(flower.color);
    let biasX = cos(flower.angle) * 20;
    let biasY = sin(flower.angle) * 20;

    for (let j = 0; j < 6; j++) {
      let angle = (TWO_PI / 6) * j;
      let petalX = flower.x + biasX + cos(angle) * flowerSize * 0.4;
      let petalY = flower.y + biasY + sin(angle) * flowerSize * 0.4;
      ellipse(petalX, petalY, flowerSize, flowerSize);
    }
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

}

function drawRoundMask() {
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
    newFlower(x, y, angle);
    return;
  }

  let startX = x;
  let startY = y;

  // 计算终点坐标
  let endX = startX + cos(angle) * length;
  let endY = startY + sin(angle) * length;

  const r1 = random(0.2, 0.8);
  let midX = (startX * r1 + endX * (1 - r1)) + cos(angle + (cos(angle) > 0 ? (PI / 2) : (PI / -2))) * length * 0.2;
  let midY = (startY * r1 + endY * (1 - r1)) + sin(angle + PI / 2) * length * 0.2;

  // 计算贝兹曲线的控制点，使线段呈弧形
  const r2 = random(0.2, 0.8);
  let newMidX = (midX * r2 + endX * (1 - r2));
  let newMmidY = (midY * r2 + endY * (1 - r2));

  // 储存这段弧线
  treeSegments.push({
    startX: startX,
    startY: startY,
    controlX: midX,
    controlY: midY,
    endX: endX,
    endY: endY
  });

  const d = depth > 3 ? 0.1 : 0.6;
  let fCount = 0;
  if (random(1) > d) {
    let newAngle = atan2(endY - midY, endX - midX);
    generateTree(endX, endY, newAngle, length * 0.7, depth - 1);
    fCount++;
  }
  if (random(1) > d) {
    let branchAngle2 = angle - random(PI / 12, PI / 4);
    let branchL2 = random(0.6, 0.8) * length;
    generateTree(newMidX + cos(angle - PI / 2) * branchL2 * 0.05, newMmidY, branchAngle2, branchL2, depth - 1);
    fCount++;
  }
  if (random(1) > d) {
    let branchAngle3 = angle + random(PI / 12, PI / 4);
    let branchL3 = random(0.6, 0.8) * length;
    generateTree(newMidX + cos(angle + PI / 2) * branchL3 * 0.05, newMmidY, branchAngle3, branchL3, depth - 1);
    fCount++;
  }
  if (fCount < 2 || random() > 0.6) {
    newFlower(endX, endY, angle);
  }
}

// 可选：点击画布时切换树
window.mousePressed = () => {
  // 如果当前正在生长状态，立即开始收缩
  if (growthDirection === 1) {
    growthDirection = -1;
  }
  // 如果当前正在收缩，立即完全收缩并生成新树
  else if (growthDirection === -1) {
    growthProgress = 0;
    generateNewTree();
    growthDirection = 1;
  }
};
})();
