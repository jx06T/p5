'use strict';

(() => {
  const style = (id, title, description, seed, values = {}) => ({
    id, key: 'built-in:' + id, name: id + ' ' + title, description, seed, values
  });
  const bands = (bg, core, early, inner, middle, outer, late, rim) =>
    ({ bg, core, early, inner, middle, outer, late, rim });
  const mineral = {
    bg:'#142b31', face:'#a8c3bf', person:'#1e424b', shardShape:'chips', shardPalette:'mineral',
    count:850, minSize:3, maxSize:8, discRadius:10, deposition:'bands', depositHeight:.7, depositSpread:.30
  };
  const turnover = {
    ...mineral, cleaningMode:'turnover', returnTime:.8, ballRadius:26, returnContactRadius:26,
    cycleSeconds:22, rotationPeriod:24, alignSeconds:1.8, flipSeconds:3.5, dropSeconds:2.4,
    turnoverSweepTop:.46, turnoverSweepBottom:.86, gravity:82, depositHeight:.68,
    depositSpread:.36, sideRetention:.13, returnShare:18, pushSpeed:525, transferSpeed:113
  };
  const warmPrint = {
    duration:24, startRate:2.5, endRate:12, grid:5, novelty:.95, pressure:2.6, loss:.88,
    minRes:42, printVariation:.6, convergeBy:'color', paletteMode:'varied', baseColor:'#ba816b',
    targetColor:'#a4503c', colorCurve:.6, lateNovelty:.77, toneCollapse:.8, detailCollapse:.8,
    detailDelay:.48, overlap:.13, jitter:.18, scatter:.88, sizeVariation:.42, rotation:25, motion:.32
  };
  const amberRings = {
    ...bands('#1a1615','#ffd4a5','#e3b873','#b7804c','#996044','#c3955c','#805744','#e0b074'),
    duration:12, speedRatio:17, compression:10, years:90, asymmetry:1.6, drift:2.4, roughness:.24,
    variation:.6, texture:230, radius:420, textureStyle:'grain', textureStrength:1.35,
    bandOpacity:.34, lineWeight:1
  };
  const slateCoast = {
    duration:18, speedRatio:2.4, grid:440, islands:20, size:4.5, spread:.6, spacing:11,
    largeIslands:2, largeScale:1.85, roughness:1, heightVariation:.6, landPercent:18, remainPercent:1.2,
    softness:.019, traces:30, opacity:.31, lineWidth:.5, majorEvery:6, majorStrength:2,
    contourStyle:'solid', traceSpacing:'height', paperGrain:0, mapGrid:false,
    sea:'#35485f', land:'#ccc5d0', landAccent:'#a2bfa6', landVariation:.44, trace:'#a9bfc1', major:'#f0e3cc'
  };
  const siltCoast = {
    ...slateCoast, terrainPrint:'terraces', printStrength:.95, sea:'#eee5d6', land:'#ad5d4e',
    landAccent:'#cf996c', trace:'#d49c84', major:'#8b554d', traces:12, opacity:.34
  };
  const denseSilt = {
    ...siltCoast, traces:56, lineWidth:.4, opacity:.43, majorEvery:8, majorStrength:1.6,
    outerFade:.87, whitening:1, whiteningStart:.57
  };
  const turnoverAppear = { ...turnover, turnoverArrival:'appear', turnoverAppearSeconds:.8, turnoverFrontSlowdown:35 };
  const fineRings = { ...amberRings, coreDefinition:.78, ringHierarchy:.8, grainFlow:.84 };
  const emberRings = {
    ...fineRings, ...bands('#151316','#ffe2ae','#d1834d','#a94f3f','#784042','#c78951','#905545','#efb963'),
    speedRatio:21, ringHierarchy:.95, bandOpacity:.5, lineWeight:1.15
  };
  const galleryLoop = { loopMode:'new', loopHold:2.5 };
  const matteCube = { ...turnoverAppear, studioFinish:true, studioLight:.86, studioShadow:.55, studioEdge:.9, person:'#142f37' };
  const ceramicCube = { ...matteCube, markerSize:12, shardRelief:.77, discRelief:.9, releaseSpread:.9, studioLight:.95,
    studioEdge:.65, studioShadow:.68, face:'#acc6bf', bg:'#11292e', person:'#2c555b', soundtrack:true, liveScore:.85 };

  window.P5ArtStyles = {
    'shape-of-popularity': [
      style('01A', '原作・流行複製', '從自由拼貼走向整面同一張印刷品。', 123),
      style('01B', '單色印刷室', '開場就是暖棕同色系，統一的是逐漸壟斷的圖樣。', 71264,
        { paletteMode:'restricted', baseColor:'#ae6750', convergeBy:'image', scatter:.94, overlap:.24, rotation:20 }),
      style('01C', '褪入靛藍', '清晰的多彩圖像最後收成相近明度的靛藍色塊。', 438,
        { convergeBy:'color', targetColor:'#344b87', colorCurve:1.15, lateNovelty:.87, grid:6, pressure:1.5, duration:20, detailDelay:.44, toneCollapse:.96, detailCollapse:.88 }),
      style('01D', '鐵銹染版', '暖灰、赭色與冷色最後縮成幾乎同深淺的紅銅色。', 40208,
        { convergeBy:'color', targetColor:'#a4503c', colorCurve:.7, lateNovelty:.77, printVariation:.48, grid:5, rotation:25, duration:26, detailDelay:.48, toneCollapse:.98, detailCollapse:.92 }),
      style('01E', '青黛壟斷', '色彩和圖樣都逐步收斂，最後是一面相同的深青印刷品。', 912,
        { convergeBy:'both', targetColor:'#146665', colorCurve:1.4, duration:19, grid:7, endRate:17, loss:.81 }),
      style('01F', '冷白標準版', '先讓畫面像一場冷色版畫展，最後排成冷灰的複製版面。', 87004,
        { paletteMode:'restricted', baseColor:'#547d98', convergeBy:'both', targetColor:'#7f9d98', scatter:.56, sizeVariation:.31, grid:4, pressure:3.1, minRes:55 }),
      style('01G', '海報牆', '大印張、強偏移與高套印微差，後段急速吞沒舊作。', 123,
        { grid:4, overlap:.37, scatter:1, sizeVariation:.65, rotation:30, printVariation:.85, duration:18, startRate:2, endRate:18, motion:.45 }),
      style('01H', '微調貼貼', '多彩拼貼逐步收成暖赭色，後段的明暗與細節一起減少。', 40208, warmPrint),
      style('01I', '暖赭套印', '霧面紙張與清楚的主筆觸，最後收成三階相近的赭色墨面。', 40208,
        { ...warmPrint, paperFinish:.82, inkBands:3 }),
      style('01J', '剪紙色票', '挖空的幾何色紙彼此壓疊，最後只剩朱紅色票裡若隱若現的孔洞。', 40208,
        { ...warmPrint, motifStyle:'cut', targetColor:'#ab493a', toneCollapse:.94, detailCollapse:.88 }),
      style('01K', '無聲譜頁', '零散的長短節拍逐張排齊，密密的譜記沉入一面石墨藍。', 40208,
        { ...warmPrint, motifStyle:'score', targetColor:'#46546a', colorCurve:.85, toneCollapse:.94 }),
      style('01L', '葉影標本', '朝向各異的葉片如標本散落，反覆翻印後，葉脈與輪廓一起淡入灰綠。', 40208,
        { ...warmPrint, motifStyle:'frond', targetColor:'#67765d', toneCollapse:.95, detailCollapse:.9 }),
      style('01M', '散貼收尾', '色彩與細節逐漸收斂，最後仍以歪斜、錯位的方式彼此覆蓋。', 40208,
        { ...warmPrint, lateDisorder:.72 }),
      style('01N', '精選版畫', '用波紋、輪花和葉影作主圖，減少干擾主圖的底紋與疊印。', 40208,
        { ...warmPrint, motifStyle:'curated', paperFinish:.35, minRes:66, detailDelay:.54 }),
      style('01O', '散貼循環', '粗糙的赭色印張疊滿一輪後，淡回深色底板，再用新種子開始。', 40208,
        { ...warmPrint, lateDisorder:.72, loopMode:'new', soundtrack:true }),
      style('01P', '最後一張原作', '雙色版畫沿著母版擴散，亮色逐漸讓位給赭墨。最後一張覆上最初的原作，紙聲也收回正中。', 40208,
        { ...warmPrint, motifStyle:'intaglio', lateDisorder:.68, localSpread:.88, lastPrint:true,
          pressure:3.3, lateNovelty:.15, colorCurve:1.2, detailCollapse:.92, toneCollapse:.91,
          printVariation:.42, paperFinish:.7, overlap:.24, rotation:21, motion:.36, loopMode:'new',
          loopHold:1.65, soundtrack:true, liveScore:.75 }),
      style('01Q', '第一代版本', '幾何套印、葉脈、網紋與線刻併存，留住更大塊原作，最後一張稍晚才蓋上。', 40208,
        { ...warmPrint, motifStyle:'folio', lateDisorder:.68, localSpread:.78, lastPrint:true,
          pressure:3.3, novelty:.99, lateNovelty:.24, colorCurve:1.2, detailCollapse:.92, toneCollapse:.91,
          printVariation:.42, paperFinish:.7, overlap:.24, rotation:21, motion:.36, loopMode:'new',
          survivorWindow:.36, finalDelay:1.12, finalSoundLead:.23, loopHold:1.65, soundtrack:true, liveScore:.75 })
    ],
    'scale-of-time': [
      style('02A', '原作・時間切片', '由疏至密的七色色帶與細纖維，保留原始節奏。', 2207),
      style('02B', '琥珀木切片', '棕黑底上的樹脂暖色與木刻紋，突出偏心生長。', 811,
        { ...bands('#1a1615','#faebc3','#e3b873','#b7804c','#996044','#c3955c','#805744','#e0b074'), textureStyle:'grain', texture:230, textureStrength:1.35, bandOpacity:.34, years:86, compression:2.7, asymmetry:1.12, drift:2.3, duration:13.2, speedRatio:17 }),
      style('02C', '冰河切片', '深藍至冰白的細雕線，前段留時間看內圈變形。', 73291,
        { ...bands('#10212f','#e3f1dd','#9cd7db','#6babc5','#4f85a0','#7ccad4','#aeccdc','#e0eef3'), textureStyle:'engraved', texture:170, textureStrength:1.22, years:115, speedRatio:32, roughness:.31, radius:415 }),
      style('02D', '細胞絲線', '酒紅核心穿向粉灰和冷紫，斜向絲線讓切面像薄膜。', 546,
        { ...bands('#211624','#f4c6b5','#eb93a1','#bc5c82','#955c99','#87618f','#bea3b8','#eed4ca'), textureStyle:'silk', texture:300, lineWeight:1.1, bandOpacity:.34, years:72, drift:2.9, roughness:.36, asymmetry:.95, duration:13.1, speedRatio:18 }),
      style('02E', '紙上墨刻', '淺紙底上的褐黑輪廓放大，保留稀薄的色帶。', 3202,
        { ...bands('#e8daca','#51483d','#735749','#9b7760','#836e53','#4c4c48','#6e6257','#292e2b'), textureStyle:'engraved', texture:115, bandOpacity:.12, lineWeight:.85, radius:408, years:58, roughness:.48, asymmetry:2.1, duration:13.5, speedRatio:16 }),
      style('02F', '靜水翡翠', '淡金核心與深綠外緣，成長較平均，像礦石截面。', 5517,
        { ...bands('#102421','#f0db91','#a5ba73','#619b74','#3e8066','#609989','#94b69c','#cbd6a5'), textureStyle:'fiber', texture:135, bandOpacity:.28, years:100, speedRatio:4, compression:5.5, roughness:.16, asymmetry:1.5 }),
      style('02G', '壓縮實驗', '較寬的早期年輪與高速末段，讓時間壓縮一眼可見。', 88931,
        { ...bands('#241c29','#edc88d','#d9ac8a','#b285a4','#786b9f','#878cc3','#b2afd2','#e7dceb'), textureStyle:'silk', texture:92, lineWeight:.65, years:130, speedRatio:48, compression:1.1, duration:18, drift:4.6 }),
      style('02H', '微請勿⋯⋯⋯⋯數三', '杏色核心向琥珀色外圈偏心生長，年輪在後段密集出現。', 2748773507, amberRings),
      style('02I', '琥珀細輪', '杏色核心更清楚，沿年輪的細纖維襯出少數較亮的輪廓。', 2748773507,
        fineRings),
      style('02J', '炭火金輪', '深炭底上，焦紅的木紋逐圈轉金。後段加速，幾圈明亮輪廓留住生長的節拍。', 2748773507,
        emberRings),
      style('02K', '瓷紙墨輪', '暖白底上用細雕線留下藍黑輪廓。淡色帶留出紙白，偏心的窄圈在外緣逐一擠密。', 2748773507,
        { ...fineRings, ...bands('#f2ede2','#273743','#475769','#808c91','#40566c','#9aaca7','#596c78','#23394b'),
          textureStyle:'engraved', bandOpacity:.12, grainFlow:.4, ringHierarchy:.95, lineWeight:.85, speedRatio:15 }),
      style('02L', '夜紫蠶絲', '杏白色的髓心長出紫灰與藕粉交替的絲紋，細線順著彎曲的年輪鋪展。', 2748773507,
        { ...fineRings, ...bands('#221e32','#ffe6c6','#cca8ac','#9480ae','#725e96','#c29ab2','#8c81a5','#e5c5bb'),
          textureStyle:'silk', grainFlow:1, textureStrength:1.7, ringHierarchy:.6, bandOpacity:.42, duration:13 }),
      style('02M', '炭火金輪循環', '炭火金輪長成後停留兩秒半，再淡回深炭底色並開始下一輪。', 2748773507,
        { ...emberRings, ...galleryLoop, soundtrack:true }),
      style('02N', '樹心的記憶', '細密木射線穿過金色年輪，三次局部受阻留在木理裡。生長前緣隨時間加快，最後一圈留下泛音。', 2748773507,
        { ...emberRings, ...galleryLoop, speedRatio:15, scarDepth:.85, rayStrength:.42, livingEdge:.8,
          texture:275, radius:439, coreDefinition:.88, bandOpacity:.58, grainFlow:.72,
          soundtrack:true, liveScore:.8 }),
      style('02O', '第一代版本', '金色早材和焦褐晚材分層，受阻的年輪在外緣留下凹陷與深淺痕跡。', 2748773507,
        { ...emberRings, ...galleryLoop, speedRatio:15, scarDepth:.96, rayStrength:.48, livingEdge:.8,
          texture:275, radius:439, coreDefinition:.8, bandOpacity:.67, grainFlow:.72, lineWeight:1.25,
          annualContrast:.88, scarMemory:.85, soundtrack:true, liveScore:.8 })
    ],
    'one-centimeter': [
      style('03A', '原作・海平版畫', '保留藍灰與淡綠，加入兩座大島與細薄的淹沒痕跡。', 1209,
        { grid:440, largeIslands:2, largeScale:1.82, lineWidth:.53, landVariation:.38 }),
      style('03B', '朱砂測繪', '暖紙底的朱紅島群，用斷續刻線與稀疏座標格保留舊岸。', 532,
        { sea:'#e9dfca', land:'#a9453a', trace:'#9c6752', major:'#59362e', contourStyle:'engraved', paperGrain:.48, mapGrid:true, islands:23, spacing:12, lineWidth:.8, opacity:.40 }),
      style('03C', '螢光浮游', '近黑海面上殘留青色點刻，少數連續線勾住群島。', 42420,
        { sea:'#111c2b', land:'#aadbc1', trace:'#5dc3b8', major:'#e1ef9d', contourStyle:'stipple', paperGrain:.24, traces:64, majorEvery:9, opacity:.57, lineWidth:.82, landPercent:14 }),
      style('03D', '暮紫珍珠', '兩層暈邊留下柔亮歷史輪廓，島群彼此分散。', 48776,
        { sea:'#25223c', land:'#dfc3db', trace:'#a48cc7', major:'#f4d3aa', contourStyle:'ribbon', paperGrain:.36, traces:48, opacity:.43, lineWidth:.82, islands:26, spacing:13 }),
      style('03E', '潮線年鑑', '以固定陸地面積差留下痕跡，和等水位取樣並排比較。', 1209,
        { contourStyle:'solid', traceSpacing:'area', sea:'#253d4a', land:'#f5d39a', trace:'#b3c5c1', major:'#f6ddae', traces:46, majorEvery:7, opacity:.38, speedRatio:2.7 }),
      style('03F', '黑海金脈', '高對比金色刻線和大幅深色留白，像金屬版刻。', 6021,
        { sea:'#171b1b', land:'#d1bc7b', trace:'#a98b53', major:'#efd594', contourStyle:'ribbon', islands:17, size:5.9, landPercent:19, traces:52, majorEvery:5, opacity:.44, lineWidth:.75 }),
      style('03G', '遠洋碎群', '大量小核心形成星散群島，等高線像退潮後的碎紙。', 17528,
        { sea:'#163a46', land:'#d7dcc3', trace:'#81b4ad', major:'#ffddbd', contourStyle:'engraved', traceSpacing:'area', paperGrain:.35, islands:39, size:3.3, spread:.68, spacing:9, landPercent:12, traces:57, majorEvery:8, opacity:.46, largeIslands:0 }),
      style('03H', '深潮青綠', '保留原作的連續細線，青綠海上有兩座偏大的暖綠島。', 1209,
        { sea:'#1a4047', land:'#c3cfab', landAccent:'#779775', landVariation:.44, trace:'#85b3a7', major:'#eee0b8', lineWidth:.51, opacity:.33, largeIslands:2, largeScale:1.92 }),
      style('03I', '北霧石灰', '冷灰海、微暖的石灰島與細灰藍輪廓，保留原作節奏。', 1209,
        { sea:'#354752', land:'#dfddd0', landAccent:'#a2b5a6', landVariation:.44, trace:'#a9bfc1', major:'#f0e3cc', lineWidth:.50, opacity:.31, largeIslands:2, largeScale:1.82 }),
      style('03J', '赭金餘島', '炭褐色水面與淡赭金群島，一座主島隨水位上升逐漸解體。', 8721,
        { sea:'#352e33', land:'#dec091', landAccent:'#bd815e', landVariation:.47, trace:'#b7a38e', major:'#f1d9ae', lineWidth:.53, opacity:.33, largeIslands:1, largeScale:2.12, islands:20 }),
      style('03K', '微調i3', '灰藍海上浮著淡紫與灰綠的島嶼，淹沒後留下稀疏的細線。', 1335841377, slateCoast),
      style('03L', '霧海留痕', '灰藍海保留大面留白，淡紫礁島沒入後露出深淺分明的岸內細線。', 1335841377,
        { ...slateCoast, coastSampling:1.5, contourStyle:'inset', opacity:.46, majorStrength:2.2, lineWidth:.58 }),
      style('03M', '玄青石膏', '側光勾出石膏島上的山脊；島沉進玄青水面，海底還留著坡向的陰影。', 1335841377,
        { ...slateCoast, terrainPrint:'relief', printStrength:.85, sea:'#254347', land:'#d7cdb7',
          landAccent:'#83a399', trace:'#547b7a', major:'#dbcba7', traces:20, opacity:.36 }),
      style('03N', '粉砂潮階', '暖白海面吞過陶土色群島，曾經露出的土地留下六層粉砂色階。', 1335841377,
        siltCoast),
      style('03O', '潮汐織紋', '深靛海裡的淡青陸塊逐步讓位給水平細紋，紋路延續到原本的岸線為止。', 1335841377,
        { ...slateCoast, terrainPrint:'waterlines', printStrength:.95, sea:'#222c4b', land:'#c9dfce',
          landAccent:'#acd1d4', trace:'#80b3bf', major:'#d8dfbd', traces:10, opacity:.35 }),
      style('03P', '粉砂細潮', '粉砂色階疊上更密的等高線。最外圈淡去，末期海面轉白。', 1335841377,
        denseSilt),
      style('03Q', '白紙潮線', '曾被淹過的地形只留下細灰線，線與線之間透出白底。', 1335841377,
        { ...denseSilt, terrainPrint:'flat', trace:'#696560', major:'#696560',
          lineWidth:.52, opacity:.6, majorStrength:1.15 }),
      style('03R', '灰藍退白', '灰藍海與淡紫群島沿用微調 i3。水位升至末段，海面逐漸漂白。', 1335841377,
        { ...slateCoast, whitening:1, whiteningStart:.57 }),
      style('03S', '粉砂白岸', '從細線開始記錄潮位，暖白海面維持底色，淡淡的主線每隔四道出現。', 1335841377,
        { ...slateCoast, sea:siltCoast.sea, land:siltCoast.land, landAccent:siltCoast.landAccent,
          trace:siltCoast.trace, major:siltCoast.major, thinOuterContour:true,
          traces:28, majorEvery:4, majorStrength:1.35, ...galleryLoop, loopHold:2.1, soundtrack:true }),
      style('03T', '陸橋以下', '兩座大島的低地先沉入暖白海面，粉砂細線留住逐次退縮的岸。陸地愈少，遠處的泛音愈低。', 1926890838,
        { ...slateCoast, ...galleryLoop, sea:siltCoast.sea, land:'#a84e3b', landAccent:'#df995e',
          trace:'#bc7b61', major:'#804838', channels:.95, coastline:.76, roughness:1.05, largeScale:2.1,
          coastSampling:1.5, paperGrain:.35, landVariation:.54, traces:30, majorEvery:4, majorStrength:1.4,
          thinOuterContour:true, lineWidth:.6, opacity:.46, outerFade:.47, loopHold:2.1, soundtrack:true, liveScore:.8 }),
      style('03U', '第一代版本', '保留雙峰與陸橋，減少細碎島群及海岸顆粒，讓弧形輪廓更抽象。', 1926890838,
        { ...slateCoast, ...galleryLoop, sea:siltCoast.sea, land:'#a84e3b', landAccent:'#df995e',
          trace:'#bc7b61', major:'#804838', channels:.95, coastline:.38, coastDetail:.25, roughness:.85,
          islands:18, largeScale:2.1, coastSampling:1.5, paperGrain:.2, landVariation:.44,
          traces:30, majorEvery:4, majorStrength:1.4, thinOuterContour:true, lineWidth:.6, opacity:.46,
          outerFade:.47, loopHold:2.1, soundtrack:true, liveScore:.8 })
    ],
    'nowhere-away': [
      style('04A', '原作・清理立方', '素色立方體上的幾何碎片，清理固定從正面開始。', 123),
      style('04B', '兩面輪班', '礦物配色。小圓盤經過側面抵達背面，兩面輪流清掃。', 607,
        { ...mineral, cleaningMode:'alternate', cycleSeconds:13, travelSeconds:2.8, rotationPeriod:31.6, sideRetention:.18 }),
      style('04C', '警戒標記', '橘紅尖片像安全標記，反覆穿越淺炭色表面。', 841,
        { bg:'#222a2b', face:'#a6aaa1', person:'#17243b', shardShape:'chips', shardPalette:'signal', count:670, rotationPeriod:19, transferSpeed:113, returnShare:35 }),
      style('04D', '礦物沉積', '維持淡青礦物色。背面堆積為主，兩側留下小堆。', 2384,
        { ...mineral, gravity:64, rotationPeriod:31, sideRetention:.16, returnShare:31 }),
      style('04E', '微塑膠顆粒', '細小彩珠讓正面的移動與背面堆積有不同質感。', 75230,
        { bg:'#181c29', face:'#ded9df', person:'#403052', shardShape:'beads', shardPalette:'plastic', count:990, minSize:2.5, maxSize:6.4, discRadius:18, rotationPeriod:23, collisionPasses:3 }),
      style('04F', '庫房紙屑', '米白表面上的短紙片，節奏慢，回流碎片較容易追視。', 44318,
        { bg:'#30281e', face:'#d6c5a7', person:'#613f39', shardShape:'paper', shardPalette:'classic', count:585, minSize:5, maxSize:10, returnShare:39, returnSpeed:29, rotationPeriod:33, sweepTime:1.75 }),
      style('04G', '交換負擔', '兩面快速交替，圓盤經側面換班，碎片再被送回另一面。', 4044,
        { cleaningMode:'alternate', cycleSeconds:9, travelSeconds:2.4, rotationPeriod:22.8, bg:'#292537', face:'#beb6d2', person:'#3d3b58', shardShape:'beads', shardPalette:'plastic', transferSpeed:125, returnShare:21 }),
      style('04M', '四面微堆', '礦物配色。保留較多側面碎片，前後兩面仍是主要活動區。', 2384,
        { ...mineral, sideRetention:.36, depositHeight:.65, depositSpread:.43, gravity:47, returnShare:36, transferSpeed:83, rotationPeriod:31 }),
      style('04N', '沿邊換班', '礦物配色。換面時慢慢沿側面滑過，堆積分散在不同高度。', 2384,
        { ...mineral, cleaningMode:'alternate', cycleSeconds:14, travelSeconds:4.1, rotationPeriod:36.2, sideRetention:.27, depositHeight:.65, depositSpread:.36, gravity:52, returnShare:32 }),
      style('04O', '翻轉回聚', '礦物配色。每輪垂直翻一圈，把沉積碎片帶回面中央。', 2384,
        { ...mineral, cleaningMode:'flip', cycleSeconds:15, flipSeconds:4.6, flipGather:2.55, flipRecovery:4.2, sideRetention:.19, depositHeight:.72, depositSpread:.33, rotationPeriod:30 }),
      style('04P', '半圈翻面交班', '圓盤快速沿側面滑行，接班後從中下段開始清掃。', 2384,
        { ...turnover, travelSeconds:1.2 }),
      style('04Q', '定點浮現', '翻到背面後，圓盤從清掃起點一邊長大、一邊推開碎片。', 2384, turnoverAppear),
      style('04R', '微調M', '小圓盤固定清掃正面，回程輕擠碎片，兩側保留礦物碎屑堆。', 2384,
        { ...mineral, frontShare:85, sweepTime:1.25, returnTime:.8, returnNudge:.55, returnContactRadius:0,
          sweepWidth:112, ballRadius:26, pushSpeed:440, lanes:5, cleaningMode:'front', cycleSeconds:18,
          travelSeconds:2.8, flipSeconds:4, flipGather:2.2, flipRecovery:3.5, alignSeconds:1.8, dropSeconds:2.4,
          turnoverArrival:'glide', turnoverAppearSeconds:.8, turnoverSweepTop:.46, turnoverSweepBottom:.86,
          returnShare:36, returnSpeed:38, transferSpeed:83, gravity:47, depositHeight:.65, depositSpread:.43,
          sideRetention:.36, collisionPasses:4, rotationPeriod:31, turnoverFrontSlowdown:0, tilt:-16, zoom:1.1,
          autoRotate:true, planetLand:'#94ae84', planetHalo:'#639aae' }),
      style('04S', '霧面立方', '柔和側光、細邊與底影襯出礦物碎屑；小圓盤在翻面後定點浮現。', 2384,
        { ...matteCube, soundtrack:true }),
      style('04T', '鈷藍碎瓷', '暖灰展台襯出骨白立方體，深淺鈷藍的碎瓷被推開，翻面後重新落成一堆。', 2384,
        { ...matteCube, bg:'#b8b2a7', face:'#e3e0d5', person:'#253858', shardPalette:'cobalt', studioLight:.7, studioShadow:.4 }),
      style('04U', '炭紙庫房', '鏽褐底上的沙色紙面承接炭黑與黃銅色薄片，回程輕擠時可以看見紙屑轉向。', 2384,
        { ...matteCube, bg:'#483631', face:'#d3b897', person:'#49323a', shardShape:'paper', shardPalette:'carbon',
          studioLight:.6, studioShadow:.65, studioEdge:.55 }),
      style('04V', '夜礦珠砂', '墨藍立方體上的銀灰與蜜金珠粒，在清掃面聚散，翻面後如一串散珠落下。', 2384,
        { ...matteCube, bg:'#101b26', face:'#45566a', person:'#f4d599', shardShape:'beads', shardPalette:'moonstone',
          studioLight:1, studioShadow:.65, studioEdge:.65 }),
      style('04W', '再次相遇', '追著朱紅、琥珀與群青三枚礦片越過稜線。翻面時碎片先後滑落，掃過空地和堆積處的聲音也隨之改變。', 2384,
        { ...matteCube, markerSize:12, shardRelief:.77, releaseSpread:.9, studioLight:.95,
          studioEdge:.65, studioShadow:.68, face:'#acc6bf', bg:'#11292e', soundtrack:true, liveScore:.85 }),
      style('04X', '再次相遇・陶質圓盤', '深青圓盤具有薄厚度、倒角與霧面側光，和礦物碎片一起沿表面清掃。', 2384,
        ceramicCube),
      style('04Y', '第一代版本', '深青色的平整薄片，窄邊和接觸陰影提供細微厚度。', 2384,
        { ...ceramicCube, discStyle:'slab', discRelief:.4, person:'#23464e' }),
      style('04Z', '暖白陶片', '暖米白的平面與細邊，讓清理圓盤看起來像小型陶片。', 2384,
        { ...ceramicCube, discStyle:'porcelain', discRelief:.52, person:'#d4c6a5' }),
      style('04AA', '中空環片', '薄環中央可以看見立方體，邊緣有克制的光線和深淺。', 2384,
        { ...ceramicCube, discStyle:'ring', discRelief:.6, person:'#34515b' }),
      style('04AB', '八角礦片', '低矮的八角圓盤，平整切面呼應礦物碎屑的幾何造型。', 2384,
        { ...ceramicCube, discStyle:'facet', discRelief:.7, person:'#53656e' })
    ],
    'nowhere-away-globe': [
      style('04H', '人造海岸', '太空中旋轉的虛構地球，沿用原作碎片轉移。', 123),
      style('04I', '軌道上的珠粒', '深藍海、淡青陸和亮色微粒，從遠處辨認堆積輪廓。', 3706,
        { face:'#224369', planetLand:'#94bcb3', planetHalo:'#679cd7', person:'#efe9c6', shardShape:'beads', shardPalette:'plastic', count:900, minSize:2.5, maxSize:6.9 }),
      style('04J', '褐色行星', '乾燥赭色海陸，黑色紙片留下沉積陰影。', 811,
        { bg:'#271b22', face:'#6b3e3c', planetLand:'#b58a67', planetHalo:'#d29d6c', person:'#ffdc9e', shardShape:'paper', shardPalette:'carbon', rotationPeriod:31, gravity:67, count:820 }),
      style('04K', '半球輪班', '每半圈改清理另一半球，已經堆積的碎片會再被推往別處。', 8725,
        { cleaningMode:'alternate', cycleSeconds:12, travelSeconds:2.8, rotationPeriod:29.6, face:'#315964', planetLand:'#a6b17c', planetHalo:'#c3d0a2', person:'#fcf1ce', shardShape:'chips', shardPalette:'signal', transferSpeed:112 }),
      style('04L', '夜航地圖', '冷藍海與灰白陸，較慢旋轉，讓觀者有時間追蹤碎片。', 11812,
        { bg:'#101721', face:'#243d65', planetLand:'#879ab3', planetHalo:'#86abd7', person:'#f4cd80', shardShape:'mixed', shardPalette:'mineral', rotationPeriod:41, tilt:-23, count:600, returnShare:38 })
    ]
  };
})();
