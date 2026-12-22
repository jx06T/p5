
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
        scarDepth: 0,
        rayStrength: 0,
        livingEdge: 0,
        annualContrast: 0,
        scarMemory: 0,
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

    let rings, means, colors, fibers, palette, scars, rays;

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
        const history = rng(seed ^ 0x48f5a62d);
        scars = [.18, .43, .68].map(year => ({
            year: Math.round(Y * (year + history() * .09)),
            angle: history() * TAU,
            width: .08 + history() * .12
        }));
        rays = Array.from({ length: 155 }, () => ({
            j: Math.floor(history() * POINTS),
            start: .03 + history() * .7,
            length: .08 + history() * .32,
            light: history() > .42
        }));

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
            if (cfg.scarMemory) {
                let indentation = 0;
                for (const mark of scars) {
                    const width = mark.width * 1.8;
                    indentation += Math.exp(-(1 - Math.cos(a - mark.angle - .25)) / width ** 2);
                }
                outlineShape[j] *= Math.exp(-cfg.scarMemory * .21 * indentation);
            }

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

                // A narrow sector grows slowly after an injury and recovers over several years.
                let scar = 0;
                if (cfg.scarDepth) {
                    for (const mark of scars) {
                        const age = (t - mark.year) / Y;
                        if (age < 0 || age > .23) continue;
                        const offset = a - mark.angle - .48 * age;
                        const width = mark.width * (1 + cfg.scarMemory * .85) + age * .4;
                        const distance = (1 - Math.cos(offset)) / width ** 2;
                        scar += Math.exp(-distance - age * (15 - 6 * cfg.scarMemory));
                    }
                }
                weights[t - 1] =
                    base *
                    yearWeight[t - 1] *
                    Math.exp(asym + detail - 3.2 * cfg.scarDepth * scar);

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

        if (cfg.annualContrast) {
            // Dark latewood accumulates on the outside of each growing ring.
            const late = .60 + .09 * Math.sin(t * 1.68);
            if (f > late) {
                c.beginPath();
                outline(c, inner, outer, f);
                for (let j = POINTS - 1; j >= 0; j--) {
                    point(c, j, inner[j] + (outer[j] - inner[j]) * late, j === POINTS - 1);
                }
                c.closePath();
                c.fillStyle = cfg.bg;
                c.globalAlpha = cfg.annualContrast * (.32 + .20 * Math.sin(t * 1.77) ** 2);
                c.fill('evenodd');
                c.globalAlpha = 1;
            }
            c.beginPath();
            outline(c, inner, outer, Math.min(f, .27));
            c.strokeStyle = cfg.core;
            c.globalAlpha = cfg.annualContrast * (.29 + .16 * Math.sin(t * 2.24) ** 2);
            c.lineWidth = .72;
            c.stroke();
            c.globalAlpha = 1;
        }

        if (cfg.rayStrength) {
            c.save();
            c.clip('evenodd');
            for (const light of [false, true]) {
                c.beginPath();
                for (const ray of rays) {
                    if (ray.light !== light || t / cfg.years < ray.start || t / cfg.years > ray.start + ray.length) continue;
                    point(c, ray.j, inner[ray.j] - 1, true);
                    point(c, ray.j, outer[ray.j] + 1);
                }
                c.lineWidth = light ? .68 : .5;
                c.strokeStyle = light ? cfg.core : cfg.bg;
                c.globalAlpha = cfg.rayStrength * (light ? .33 : .49);
                c.stroke();
            }
            c.restore();
        }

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
        if (cfg.scarDepth) {
            for (const mark of scars) {
                const age = (t - mark.year) / cfg.years;
                if (age < 0 || age > .12 + .10 * cfg.scarMemory) continue;
                c.save();
                c.strokeStyle = t === mark.year ? cfg.bg : cfg.rim;
                c.lineCap = 'round';
                c.globalAlpha = cfg.scarDepth * (t === mark.year ? .7 : .36 + .26 * cfg.scarMemory) *
                    Math.exp(-age * (22 - 12 * cfg.scarMemory));
                c.lineWidth = (t === mark.year ? 1.8 : .9) * (1 + cfg.scarMemory);
                c.beginPath();
                const center = Math.round((mark.angle + .48 * age) * POINTS / TAU);
                const span = Math.round(mark.width * POINTS / TAU * (1 + cfg.scarMemory) *
                    Math.max(.1, 1 - age * (6 - 2 * cfg.scarMemory)));
                for (let k = -span; k <= span; k++) {
                    const j = (center + k + POINTS) % POINTS;
                    point(c, j, inner[j] + (outer[j] - inner[j]) * f, k === -span);
                }
                c.stroke();
                c.restore();
            }
        }
    }

    function drawFront(c, age) {
        const whole = Math.floor(age);
        if (whole >= cfg.years) return;
        const f = age - whole;
        band(c, whole + 1, f);
        if (!cfg.livingEdge) return;
        c.save();
        c.beginPath();
        outline(c, rings[whole], rings[whole + 1], f);
        c.strokeStyle = cfg.core;
        const glow = cfg.livingEdge * Math.min(1, (cfg.years - age) / 5);
        for (const [width, strength] of [[6, .07], [3, .14], [1.2, .8]]) {
            c.lineWidth = width;
            c.globalAlpha = strength * glow;
            c.stroke();
        }
        c.restore();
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
    let markedAge, selectedRing, uniform = false;

    function currentAge() {
        if (uniform) return cfg.years * Math.min(1, elapsed / cfg.duration);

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
        if (painted > whole) {
            drawCore(pc);
            painted = 0;
        }
        while (painted < whole) {
            band(pc, ++painted, 1);
        }

        // 顯示已經完成的畫布
        ctx.drawImage(paper, 0, 0);

        // 平滑繪製目前正在生長的年輪
        drawFront(ctx, age);
        if (selectedRing) {
            ctx.save();
            ctx.beginPath();
            const i = Math.min(cfg.years - 1, Math.floor(selectedRing));
            outline(ctx, rings[i], rings[i+1], selectedRing - i);
            ctx.shadowColor = '#f5ae47';
            ctx.shadowBlur = 9;
            ctx.strokeStyle = '#ffe4a0';
            ctx.lineWidth = 2.35;
            ctx.stroke();
            ctx.beginPath();
            const r = rings[i][0] + (rings[i+1][0] - rings[i][0]) * (selectedRing - i);
            ctx.arc(SIZE/2 + r * cs[0], SIZE/2 + r * sn[0], 5, 0, TAU);
            ctx.fillStyle = '#fff2bb';
            ctx.fill();
            ctx.restore();
        }
        if (markedAge) {
            ctx.save();
            ctx.beginPath();
            outline(ctx, rings[markedAge - 1], rings[markedAge], 1);
            ctx.strokeStyle = '#fff0c9';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([7, 5]);
            ctx.stroke();
            ctx.restore();
        }

        P5Hub.report(
            `年齡 ${age.toFixed(1)} / ${cfg.years} ｜ ${elapsed.toFixed(1)} 秒`
        );
        return age;
    }

    function drawSnapshot(target) {
        const age = currentAge();
        const whole = Math.floor(age);
        drawCore(target);
        for (let ring = 1; ring <= whole; ring++) band(target, ring, 1);
        drawFront(target, age);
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
            ['grainFlow', '纖維沿年輪方向', 0, 1, .05],
            ['scarDepth', '生長傷痕深度', 0, 1, .05],
            ['rayStrength', '放射木理', 0, 1, .05],
            ['livingEdge', '生長邊緣亮度', 0, 1, .05],
            ['annualContrast', '早材與晚材明暗差', 0, 1, .05],
            ['scarMemory', '生長傷痕延伸與外緣凹陷', 0, 1, .05]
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
            scene(action) {
                if (action === 'mark') selectedRing = currentAge();
                if (action === 'compare') selectedRing = undefined;
            },
            customView: () => Boolean(markedAge),
            explore(action, value) {
                if (action === 'close') {
                    markedAge = undefined;
                    uniform = false;
                }
                if (action === 'age') markedAge = value;
                if (action === 'uniform') uniform = value;
                if (action === 'read') {
                    const span = Math.min(10, cfg.years);
                    const width = i => means[i + span] - means[i];
                    return { age: currentAge(), ratio: width(0) / width(cfg.years - span),
                        radius: (means[markedAge] - means[0]) / (means[cfg.years] - means[0]) };
                }
            },
            canvas, settings: cfg, groups, reset: rebuild, loop: true, score: true, drawSnapshot,
            compareSeek: seconds => { elapsed = Math.min(cfg.duration, seconds); },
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

        const age = render();
        const event = scars.filter(mark => age >= mark.year).length;
        P5Hub.score(elapsed, elapsed / cfg.duration, elapsed >= cfg.duration ? 'hold' : '', undefined,
            { event, age: age / cfg.years, pan: event ? Math.cos(scars[event - 1].angle) * .63 : 0 });
        P5Hub.cycle(elapsed >= cfg.duration, seconds, cfg.bg);
    };

})();
