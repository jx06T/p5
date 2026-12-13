(() => {

// ========================================
// 基本設定
// ========================================

const NUM_LAYERS = 4;
const CANVAS_WIDTH = 1024;
const CANVAS_HEIGHT = 768;

const settings = { windSpeed: 0.24, shadowOpacity: 215 };
let clockStart;
let pausedAt;
const BLUR_AMOUNT = 8;

let lightMaskLayers = [];

let groundTexture;
let finalProjection;

// 預先計算的透視座標
let worldXTable;

// ========================================
// 初始化
// ========================================

window.setup = () => {
    const canvas = createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT).elt;
    pixelDensity(1);
    frameRate(60);

    // 建立地面紋理
    groundTexture = createGraphics(width, height);
    groundTexture.pixelDensity(1);

    // 建立最終投影緩衝區
    finalProjection = createGraphics(width, height);
    finalProjection.pixelDensity(1);

    // 預先計算透視座標
    buildProjectionTable();

    // 預先生成多層光線遮罩
    for (let i = 0; i < NUM_LAYERS; i++) {
        const layer = createGraphics(
            Math.floor(width * 1.5),
            Math.floor(height * 1.5)
        );

        layer.pixelDensity(1);

        generateLightMask(layer, i);

        // 柔化光斑邊緣
        layer.filter(BLUR, BLUR_AMOUNT);

        // 只在初始化時讀取像素
        layer.loadPixels();

        lightMaskLayers.push({
            graphics: layer,
            pixels: layer.pixels,
            w: layer.width,
            h: layer.height
        });
    }

    P5Hub.mount({
        canvas, settings, reset, setPaused,
        integers: ['shadowOpacity'],
        groups: {
            '光影': [
                ['windSpeed', '風動速率', 0, 1, .01],
                ['shadowOpacity', '陰影濃度（0–255）', 0, 255, 1]
            ]
        }
    });
};

function reset(seed) {
    randomSeed(seed);
    createLitGroundTexture();
    clockStart = millis();
    if (pausedAt !== undefined) pausedAt = clockStart;
}

function setPaused(paused) {
    if (paused) {
        pausedAt = millis();
        noLoop();
    } else {
        clockStart += millis() - pausedAt;
        pausedAt = undefined;
        loop();
    }
}

// ========================================
// 主動畫
// ========================================

window.draw = () => {
    // 更新光影投影
    updateProjection();

    // 繪製背景與地面
    background(10, 15, 20);

    blendMode(BLEND);

    drawGround();

    // 疊加整體陰影
    noStroke();
    fill(0, 0, 0, settings.shadowOpacity);
    rect(0, 0, width, height);

    // 將光影疊加回場景
    blendMode(ADD);
    image(finalProjection, 0, 0);

    // 恢復預設混合模式
    blendMode(BLEND);
};

// ========================================
// 預先計算反向透視座標
// ========================================

function buildProjectionTable() {
    worldXTable = new Float32Array(width * height);

    const cx = width / 2;

    for (let y = 0; y < height; y++) {
        // 遠處較窄，近處較寬
        const perspectiveScale =
            0.2 + 0.9 * y / height;

        const invScale = 1 / perspectiveScale;

        for (let x = 0; x < width; x++) {
            const index = x + y * width;

            worldXTable[index] =
                (x - cx) * invScale + cx;
        }
    }
}

// ========================================
// 核心：計算光影投影
// ========================================

function updateProjection() {
    // 使用實際時間而非 frameCount
    const time = ((pausedAt ?? millis()) - clockStart) / 1000 * settings.windSpeed;

    // 每個圖層每幀只計算一次風力
    for (let i = 0; i < lightMaskLayers.length; i++) {
        const layer = lightMaskLayers[i];

        const windStrength = 60 + i * 20;

        layer.dx =
            (noise(time + i * 10) - 0.5)
            * windStrength;

        layer.dy =
            (noise(time + i * 20) - 0.5)
            * windStrength * 0.5;
    }

    finalProjection.loadPixels();

    const output = finalProjection.pixels;

    // 逐像素計算光線亮度
    for (let y = 0; y < height; y++) {
        const rowIndex = y * width;

        for (let x = 0; x < width; x++) {
            const pixelIndex = rowIndex + x;

            // 直接取得預先計算好的透視座標
            const worldX = worldXTable[pixelIndex];

            let brightness = 0;

            for (let i = 0; i < lightMaskLayers.length; i++) {
                const layer = lightMaskLayers[i];

                const sx = Math.floor(
                    worldX + layer.dx
                );

                const sy = Math.floor(
                    y + layer.dy
                );

                // 避免讀取超出遮罩範圍的像素
                if (
                    sx < 0 ||
                    sx >= layer.w ||
                    sy < 0 ||
                    sy >= layer.h
                ) {
                    continue;
                }

                // 直接讀取像素陣列
                const sampleIndex =
                    (sx + sy * layer.w) * 4;

                brightness +=
                    layer.pixels[sampleIndex];
            }

            brightness = Math.min(255, brightness);

            const index = pixelIndex * 4;

            output[index] = brightness;
            output[index + 1] = brightness;
            output[index + 2] = brightness;
            output[index + 3] = 255;
        }
    }

    finalProjection.updatePixels();
}

// ========================================
// 地面繪製
// ========================================

function drawGround() {
    image(groundTexture, 0, 0);
}

// ========================================
// 地面紋理生成
// ========================================

function createLitGroundTexture() {
    groundTexture.background(100, 95, 90);

    groundTexture.strokeWeight(1.5);

    // 隨機粗糙紋理
    for (let i = 0; i < 80000; i++) {
        const x = random(groundTexture.width);
        const y = random(groundTexture.height);

        const c = random(110, 140);

        groundTexture.stroke(c, 200);
        groundTexture.point(x, y);
    }

    // 大氣透視：遠處較暗，近處較亮
    groundTexture.noStroke();

    for (let y = 0; y < groundTexture.height; y++) {
        const darkness = map(
            y,
            0,
            groundTexture.height,
            100,
            0
        );

        groundTexture.fill(0, darkness);

        groundTexture.rect(
            0,
            y,
            groundTexture.width,
            1
        );
    }
}

// ========================================
// 生成光線遮罩
// ========================================

function generateLightMask(graphics, seed) {
    graphics.background(0);

    randomSeed(seed * 100);

    recursiveLightSpots(
        graphics,
        graphics.width / 2,
        graphics.height,
        -PI / 2,
        graphics.height * 0.6,
        7
    );
}

// ========================================
// 遞迴生成樹葉光斑
// ========================================

function recursiveLightSpots(
    g,
    x,
    y,
    angle,
    length,
    depth
) {
    if (depth <= 0 || length < 10) {
        return;
    }

    const endX =
        x + cos(angle) * length;

    const endY =
        y + sin(angle) * length;

    g.noStroke();
    g.fill(255);

    const lightSpots = depth * 3;

    // 在枝幹附近生成不規則光斑
    for (let i = 0; i < lightSpots; i++) {
        const lerpAmount = random();

        const currentX =
            lerp(x, endX, lerpAmount)
            + random(
                -length * 0.6,
                length * 0.6
            );

        const currentY =
            lerp(y, endY, lerpAmount)
            + random(
                -length * 0.6,
                length * 0.6
            );

        g.ellipse(
            currentX,
            currentY,
            random(5, 40),
            random(5, 40)
        );
    }

    // 隨機產生分枝
    const branches = floor(random(1, 4));

    for (let i = 0; i < branches; i++) {
        const newAngle =
            angle + random(
                -PI / 3.5,
                PI / 3.5
            );

        const newLength =
            length * random(0.7, 0.85);

        recursiveLightSpots(
            g,
            endX,
            endY,
            newAngle,
            newLength,
            depth - 1
        );
    }
}
})();
