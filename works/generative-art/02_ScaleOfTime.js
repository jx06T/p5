
// 時間的尺度 v0.4
// p5.js Global Mode

(() => {
    const SIZE = 960;
    const POINTS = 480;
    const TAU = Math.PI * 2;

    const colorKeys = ['core', 'early', 'inner', 'middle', 'outer', 'late', 'rim'];
    const textures = {
        fiber: { lean: 0, width: .55, contour: 1 },
        grain: { lean: 2, width: .8, contour: .9 },
        engraved: { lean: 5, width: .49, contour: 1.2 },
        silk: { lean: 13, width: .65, contour: .55 }
    };

    // =====================================
    // 預設參數（亦可透過網頁面板修改）
    // =====================================

    const cfg = {
        duration: 15,
        speedRatio: 12,
        compression: 4,
        years: 80,

        asymmetry: 1.3,
        drift: 2.8,
        roughness: 0.25,
        variation: 0.55,

        texture: 160,
        radius: 420,
        textureStyle: 'fiber',
        textureStrength: 1,
        bandOpacity: .26,
        lineWeight: 1,
        coreDefinition: 0,
        ringHierarchy: 0,
        grainFlow: 0,
        bg: '#14242b',
        core: '#efd09a',
        early: '#bba974',
        inner: '#83b3a0',
        middle: '#5e939d',
        outer: '#8295bc',
        late: '#b596bb',
        rim: '#d6a5a0'
    };

    let ctx, paper, pc;

    let rings, means, colors, fibers, palette;

    let elapsed = 0;
    let painted = 0;
    let paused = false;

    const cs = Array.from(
        { length: POINTS },
        (_, j) => Math.cos(TAU * j / POINTS)
    );

    const sn = Array.from(
        { length: POINTS },
        (_, j) => Math.sin(TAU * j / POINTS)
    );

    // =====================================
    // 隨機數
    // =====================================

    function rng(s) {
        return () => {
            s = (
                Math.imul(s, 1664525)
                + 1013904223
            ) >>> 0;

            return s / 4294967296;
        };
    }

    // =====================================
    // 顏色插值
    // =====================================

    function colorAt(t) {
        const z =
            (t - 1) /
            Math.max(1, cfg.years - 1) *
            (palette.length - 1);

        const i = Math.floor(z);
        const f = z - i;

        const a = parseInt(
            palette[i].slice(1), 16
        );

        const b = parseInt(
            palette[
                Math.min(
                    i + 1,
                    palette.length - 1
                )
            ].slice(1), 16
        );

        return [16, 8, 0].map(k =>
            Math.round(
                ((a >> k) & 255) * (1 - f) +
                ((b >> k) & 255) * f
            )
        ).join(',');
    }

    // =====================================
    // 生成所有年輪輪廓
    // =====================================

    function rebuild(seed) {
        palette = colorKeys.map(key => cfg[key]);
        const rand = rng(seed);
        const Y = cfg.years;

        const phase = Array.from(
            { length: 8 },
            () => rand() * TAU
        );

        // 每一年具有不同生長幅度
        const yearWeight = Array.from(
            { length: Y },
            () => Math.exp(
                (rand() * 2 - 1) *
                cfg.variation
            )
        );

        rings = Array.from(
            { length: Y + 1 },
            () => new Float32Array(POINTS)
        );

        means = new Float64Array(Y + 1);

        const outlineShape =
            new Float64Array(POINTS);

        let maxShape = 0;

        // ---------------------------------
        // 1. 建立不規則的最外圈輪廓
        // ---------------------------------

        for (let j = 0; j < POINTS; j++) {
            const a = TAU * j / POINTS;

            outlineShape[j] = Math.exp(
                0.16 * Math.cos(a + phase[4]) +

                cfg.roughness * (
                    0.8 * Math.sin(3 * a + phase[5]) +
                    0.4 * Math.cos(5 * a + phase[6]) +
                    0.18 * Math.sin(11 * a + phase[7])
                )
            );

            maxShape = Math.max(
                maxShape,
                outlineShape[j]
            );
        }

        // ---------------------------------
        // 2. 計算不同方向的生長厚度
        // ---------------------------------

        for (let j = 0; j < POINTS; j++) {
            const a = TAU * j / POINTS;

            const weights =
                new Float64Array(Y);

            let sum = 0;

            for (let t = 1; t <= Y; t++) {
                const q = t / Y;

                // 對數壓縮
                const base = Math.log1p(
                    1 / (cfg.compression + t - 1)
                );

                // 生長方向隨年份改變
                const direction =
                    phase[0] + q * cfg.drift;

                // 不同方向的厚薄差異
                const asym = cfg.asymmetry * (

                    (
                        0.75 +
                        0.25 * Math.sin(
                            TAU * q + phase[1]
                        )
                    ) * Math.cos(a - direction)

                    + 0.35 * Math.cos(
                        2 * a + phase[2] - q * 4
                    )
                );

                // 局部不規則細節
                const detail = cfg.roughness * (

                    0.9 * Math.sin(
                        5 * a + phase[3] + q * 7
                    )

                    + 0.45 * Math.cos(
                        13 * a + phase[4] - q * 5
                    )
                );

                // 保證厚度永遠為正值
                weights[t - 1] =
                    base *
                    yearWeight[t - 1] *
                    Math.exp(asym + detail);

                sum += weights[t - 1];
            }

            const outer =
                cfg.radius *
                outlineShape[j] /
                maxShape;

            let acc = 0;

            rings[0][j] = 3;

            // 累加厚度，避免相鄰年輪交叉
            for (let t = 1; t <= Y; t++) {
                acc += weights[t - 1];

                rings[t][j] =
                    3 +
                    (outer - 3) *
                    acc / sum;

                means[t] +=
                    rings[t][j] / POINTS;
            }
        }

        means[0] = 3;

        // ---------------------------------
        // 3. 預先生成色彩與纖維紋理
        // ---------------------------------

        colors = Array.from(
            { length: Y + 1 },
            (_, t) => colorAt(Math.max(1, t))
        );

        fibers = Array.from(
            { length: Y + 1 },
            (_, t) => {
                const r = rng(
                    seed ^ Math.imul(t, 73856093)
                );

                return Array.from(
                    { length: cfg.texture },
                    () => {
                        const j = Math.floor(
                            r() * POINTS
                        );

                        const start = r();

                        return {
                            j,

                            start,

                            end: Math.min(
                                1,
                                start + 0.06 + r() * 0.4
                            ),

                            alpha: 0.12 + r() * 0.32
                        };
                    }
                );
            }
        );

        // ---------------------------------
        // 4. 清除舊畫面
        // ---------------------------------

        drawCore(pc);
        elapsed = 0;
        painted = 0;
        paused = false;
    }

    function drawCore(target) {
        target.fillStyle = cfg.bg;
        target.fillRect(0, 0, SIZE, SIZE);

        target.fillStyle = palette[0];
        target.beginPath();
        target.arc(
            SIZE / 2,
            SIZE / 2,
            3,
            0,
            TAU
        );

        target.fill();
    }

    // =====================================
    // 繪圖工具
    // =====================================

    function point(c, j, r, move = false) {
        const x = SIZE / 2 + cs[j] * r;
        const y = SIZE / 2 + sn[j] * r;

        if (move) {
            c.moveTo(x, y);
        } else {
            c.lineTo(x, y);
        }
    }

    function outline(c, inner, outer, f) {
        for (let j = 0; j < POINTS; j++) {

            const r =
                inner[j] +
                (outer[j] - inner[j]) * f;

            point(c, j, r, j === 0);
        }

        c.closePath();
    }

    // =====================================
    // 繪製單一年輪
    // f = 0~1，控制目前生長進度
    // =====================================

    function band(c, t, f) {
        if (f <= 0) return;

        const inner = rings[t - 1];
        const outer = rings[t];
        const rgb = colors[t];
        const detail = textures[cfg.textureStyle];
        const core = cfg.coreDefinition * Math.max(0, 1 - (t - 1) / (cfg.years * .34));
        const milestone = t === cfg.years || t % Math.max(1, Math.round(cfg.years / 6)) === 0;

        // 外側輪廓
        c.beginPath();

        outline(c, inner, outer, f);

        // 內側輪廓
        for (let j = POINTS - 1; j >= 0; j--) {
            point(
                c,
                j,
                inner[j],
                j === POINTS - 1
            );
        }

        c.closePath();

        // 年輪色帶
        c.fillStyle =
            `rgba(${rgb},${Math.min(1, cfg.bandOpacity + (t % 3) * 0.055 + core * .25)})`;

        c.fill('evenodd');

        // ---------------------------------
        // 紋理隨年輪同步生長
        // ---------------------------------

        c.lineWidth = detail.width * cfg.lineWeight * (1 + core * .25);

        for (const p of fibers[t]) {
            if (p.start >= f) continue;

            const i = p.j;

            const d = outer[i] - inner[i];
            const tip = Math.min(p.end, f);
            const span = tip - p.start;
            const along = (4 + 14 * (p.end - p.start)) * span / (p.end - p.start);
            const lean = Math.round((detail.lean * span * (1 - cfg.grainFlow) + along * cfg.grainFlow) * (i % 2 ? 1 : -1));
            const next = (i + lean + POINTS) % POINTS;
            const end = tip - span * cfg.grainFlow * .86;

            c.strokeStyle =
                `rgba(${rgb},${Math.min(1, p.alpha * cfg.textureStrength * (1 + .3 * core - .55 * cfg.ringHierarchy))})`;

            c.beginPath();

            point(
                c,
                i,
                inner[i] + d * p.start,
                true
            );

            if (cfg.grainFlow && Math.abs(lean) >= 2) {
                const middle = (i + Math.round(lean / 2) + POINTS) % POINTS;
                point(c, middle, inner[middle] + (outer[middle] - inner[middle]) * (p.start + (end - p.start) / 2));
            }
            point(
                c,
                next,
                inner[next] + (outer[next] - inner[next]) * end
            );

            c.stroke();
        }

        // 最外側年輪線
        c.beginPath();

        outline(c, inner, outer, f);

        const traditionalAlpha = t % 5 === 0 ? .81 : .55;
        const traditionalWidth = t % 5 === 0 ? 1.25 : .7;
        const alpha = traditionalAlpha + ((milestone ? .95 : .28) - traditionalAlpha) * cfg.ringHierarchy;
        const width = traditionalWidth + ((milestone ? 1.7 : .57) - traditionalWidth) * cfg.ringHierarchy;
        c.strokeStyle = `rgba(${rgb},${Math.min(1, alpha + core * .42)})`;
        c.lineWidth = width * cfg.lineWeight * detail.contour * (1 + core * .55);

        c.stroke();
    }

    // =====================================
    // 核心：獨立控制視覺加速度
    // =====================================

    function growth(u) {
        const k = Math.log(cfg.speedRatio);

        // 倍率為 1 時，等速生長
        if (Math.abs(k) < 1e-8) {
            return u;
        }

        return (
            Math.expm1(k * u) /
            Math.expm1(k)
        );
    }

    // 依照實際平均半徑反推年齡
    function currentAge() {

        const u = Math.min(
            1,
            elapsed / cfg.duration
        );

        if (u >= 1) return cfg.years;

        const target =
            means[0] +
            (
                means[cfg.years] - means[0]
            ) * growth(u);

        // 二分搜尋目前正在生成的年輪
        let lo = 0;
        let hi = cfg.years;

        while (hi - lo > 1) {
            const mid = Math.floor(
                (lo + hi) / 2
            );

            if (means[mid] <= target) {
                lo = mid;
            } else {
                hi = mid;
            }
        }

        return lo +

            (
                target - means[lo]
            ) /

            (
                means[hi] - means[lo]
            );
    }

    // =====================================
    // 畫面渲染
    // =====================================

    function render() {

        const age = currentAge();
        const whole = Math.floor(age);

        // 已完成的年輪只繪製一次
        while (painted < whole) {
            band(pc, ++painted, 1);
        }

        // 顯示已經完成的畫布
        ctx.drawImage(paper, 0, 0);

        // 平滑繪製目前正在生長的年輪
        if (whole < cfg.years) {
            band(
                ctx,
                whole + 1,
                age - whole
            );
        }

        P5Hub.report(
            `年齡 ${age.toFixed(1)} / ${cfg.years} ｜ ${elapsed.toFixed(1)} 秒`
        );
    }

    function drawSnapshot(target) {
        const age = currentAge();
        const whole = Math.floor(age);
        drawCore(target);
        for (let ring = 1; ring <= whole; ring++) band(target, ring, 1);
        if (whole < cfg.years) band(target, whole + 1, age - whole);
    }

    const groups = {
        '節奏': [
            ['duration', '動畫時間（秒）', 3, 90, 1],
            ['speedRatio', '末期／初期速度比', 1, 100, 1]
        ],
        '年輪': [
            ['compression', '厚度壓縮', 0.5, 40, 0.5],
            ['years', '年輪數量', 10, 180, 1],
            ['asymmetry', '方向厚薄差異', 0, 3, 0.1],
            ['drift', '生長方向轉移（弧度）', 0, 12, 0.2],
            ['roughness', '輪廓不規則度', 0, 0.8, 0.05],
            ['variation', '年度差異', 0, 1.5, 0.05],
            ['radius', '最大半徑（px）', 150, 440, 10]
        ],
        '紋理': [
            ['textureStyle', '筆觸', [['fiber', '細纖維'], ['grain', '木刻'], ['engraved', '雕線'], ['silk', '絲線']]],
            ['texture', '每圈纖維數量', 0, 400, 10],
            ['textureStrength', '紋理濃淡', 0, 2, .05],
            ['bandOpacity', '年輪色帶濃淡', .04, .8, .02],
            ['lineWeight', '輪廓線粗細倍率', .3, 2, .05],
            ['coreDefinition', '核心清晰度', 0, 1, .05],
            ['ringHierarchy', '主要與次要年輪對比', 0, 1, .05],
            ['grainFlow', '纖維沿年輪方向', 0, 1, .05]
        ],
        '配色': [
            ['bg', '背景'], ['core', '核心'], ['early', '第一色帶'], ['inner', '第二色帶'],
            ['middle', '第三色帶'], ['outer', '第四色帶'], ['late', '第五色帶'], ['rim', '最外色帶']
        ]
    };

    function finish() {
        elapsed = cfg.duration;
        render();
        P5Hub.pause(true);
    }

    // =====================================
    // p5.js 初始化
    // =====================================

    window.setup = () => {

        const canvas = createCanvas(SIZE, SIZE).elt;

        pixelDensity(1);
        frameRate(60);

        ctx = drawingContext;

        paper = document.createElement('canvas');

        paper.width = SIZE;
        paper.height = SIZE;

        pc = paper.getContext('2d');

        P5Hub.mount({
            canvas, settings: cfg, groups, reset: rebuild, loop: true, score: true, drawSnapshot,
            integers: ['years', 'texture'],
            setPaused: value => { paused = value; },
            actions: [{ id: 'finish', label: '完成', run: finish }]
        });
    };

    // =====================================
    // 動畫主迴圈
    // =====================================

    window.draw = () => {
        const seconds = Math.min(P5Hub.frameMillis(), 100) / 1000;

        if (!paused) {

            elapsed = Math.min(
                cfg.duration,

                elapsed + seconds
            );
        }

        render();
        P5Hub.score(elapsed, elapsed / cfg.duration, elapsed >= cfg.duration ? 'hold' : '');
        P5Hub.cycle(elapsed >= cfg.duration, seconds, cfg.bg);
    };

})();
