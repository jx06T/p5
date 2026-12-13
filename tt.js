let mode = 2
// 0:morning | 1:sunset | 2:night

let canvaWidth = 660
let canvaHeight = 440

let trainCount = 0;
let waveCount = 0;
let tide = true;

let sandColor = ["#ECE3D9", "#B56051", "#0F1443"];
let sandBgColor;
let trackShadowColor = ["#BAB3A9", "#D4725F", "#323981"];

let trainColor = ["#BE594B", "#365D74", "#1B162B"];
let trainShadowColor = ["#A65045", "#2D5167", "#2B254B"];
let roadColor = ["#8E8A88", "#A69990", "#1B162B"];
let trackColor = ["#797877", "#D0C3BA", "#918EAD"];

let seaColorDark = ["#1584a1", "#EE9969", "#0941B1"];
let seaColorLight = ["#76aabf", "#F2CF74", "#4CC8F4"];
let seaColorBubble = ["#fff", "#fff", "#B7E0EC"];

let outlineColor = "#fff"

function setup() {
	pixelDensity(5);
	sandBgColor = [color(236, 227, 217, 30), color(181, 96, 81, 30), color(15, 20, 67, 30)]
	
	createCanvas(canvaWidth, canvaHeight);
	
	trainGraphics = createGraphics(width, height)
	trainGraphics.translate(205, -400)
	
	beachGraphics = createGraphics(width, height)
	groundGraphics = createGraphics(width, height)
	
	background(trainColor[mode]);
	frameRate(8)
	
	groundGraphics.push()
	track()
	groundGraphics.pop()
}

// Main
function draw() {
	fill(sandColor[mode])
	rect(0, 0, width, height)
	
	trainGraphics.clear();
	// beachGraphics.clear();
	
	trainGraphics.push()
	train()
	trainGraphics.pop()
	
	beachGraphics.push()
	beach()
	beachGraphics.pop()
	
	image(beachGraphics,0,0)
	image(groundGraphics,0,0)
	image(trainGraphics,0,0)
	
	// Canva Outline
	push()
	noFill()
	strokeWeight(30)
	stroke(outlineColor)
	rect(80, 0, width-80, height)
	fill(outlineColor)
	rect(0, 0, 80, height)
	pop()
}

// Train
function train() {
	trainGraphics.noStroke();
  let span = 16;
	let startY = 30*trainCount
	let y;

	for(let l=0;l<5;l++) {
		let particleR = random(2)
		y = startY+80*l
		trainGraphics.fill(trainColor[mode])
		trainGraphics.rect(0, y, span, 80, 4)

		for (let i=0;i<300;i++) {
			trainGraphics.fill(trainShadowColor[mode])
			trainGraphics.rect(random(0,span-2), y-random()*random()*random(0,-80), particleR, particleR);
		}
	}
	trainCount = trainCount + 1;
	if(y > random([1300,1500,1700,1900])) { trainCount = 0 }
}

// Beach
function beach() {
	beachGraphics.fill(sandBgColor[mode])
	beachGraphics.rect(0,0,width,height)
	
	beachGraphics.noStroke()
	beachGraphics.rotate(0.5*PI)
	let span = 3
	let xNoiseFactor = 320
	let yNoiseFactor = 200
	let noiseAmp = 360
	let startY = -680
	let y = waveCount*span
	
	if (y>height*0.23) { 
		tide = false 
	} else if (y<height*0.1) {
		tide = true
	}
	if (!tide) {
		waveCount = waveCount-1 
	} else {
		waveCount = waveCount+1
	}
	
	for(let x=-1000;x<width;x+=span) {
		beachGraphics.push()
		let yDelta = noise(x/xNoiseFactor, y/yNoiseFactor)*noiseAmp
		let moveY = y + yDelta + (x/width)*(height*0.4);
		
		beachGraphics.translate(x, moveY+startY)
		let particleR = random(2)

		for(let i=0;i<50;i++) {
			if(i<40) {
				beachGraphics.fill(seaColorDark[mode])
				beachGraphics.rect(random(0,span), 1-random()*random(0,400), particleR, particleR)
			}
			if(25<i<30) {
				beachGraphics.fill(seaColorLight[mode])
				beachGraphics.rect(random(0,span), 1-random()*random()*random()*random(0,400), particleR, particleR)
			}
			beachGraphics.fill(seaColorBubble[mode])
			beachGraphics.rect(random(0,span), 1-random()*random()*random()*random(0,100), particleR, particleR)
			beachGraphics.rect(random(0,span), 1-random()*random()*random()*random(0,random(-20,-10)), particleR, particleR)
		}
		beachGraphics.pop()
	}
}

// Road & Track
function track() {
	groundGraphics.noStroke()
	let trackWidth = 5;  // 設定鐵軌的寬度和高度
  let trackHeight = 26;
  let startPoint = { x: 200, y: 0 };  // 設定鐵軌的起點和終點
  let endPoint = { x: width, y: height };
	
	groundGraphics.fill(roadColor[mode])
	groundGraphics.rect(80, 0, 100, height)
	
	groundGraphics.fill(255)
	groundGraphics.rect(170, 0, 4, height)
	for(let i=0;i<height;i+=70) {
		groundGraphics.rect(120, i, 4, 40)
		groundGraphics.rect(128, i, 4, 40)
	}
	
  groundGraphics.push();
  groundGraphics.translate(startPoint.x, startPoint.y);
	
	let particleR = 1
	for (let pY=0;pY<height;pY++) {
		for (let i=0;i<50;i++) {
			groundGraphics.fill(trackShadowColor[mode])
			groundGraphics.rect(1-random()*random()*random(0,150)+11, pY, particleR, particleR);
			groundGraphics.rect(1-random()*random(0,-120)+11, pY, particleR, particleR);
		}
	}

  for (let i=0;i<width*1.5;i+=trackWidth) {
    groundGraphics.fill(trackColor[mode]);
		groundGraphics.rect(0, i, trackHeight, trackWidth*0.2);
		groundGraphics.rect(trackHeight*0.1, i, trackWidth*0.2, trackWidth);
		groundGraphics.rect(trackHeight-(trackHeight*0.1*1.5), i, trackWidth*0.2, trackWidth);
		groundGraphics.rect(trackHeight*0.1-8, i, trackWidth*0.2, trackWidth);
		groundGraphics.rect(trackHeight-(trackHeight*0.1*1.5)+8, i, trackWidth*0.2, trackWidth);
		for(let j=0;j<height;j+=80) {
			if(mode == 2){  // && j%160==80) {
				groundGraphics.push()
				groundGraphics.fill("#9F8556")
				for(let k=0;k<48;k+=12) {
					groundGraphics.rect(trackHeight*0.1-8 + random()*random(-k,7), j+random()*random(-k,k), particleR)
					groundGraphics.rect(trackHeight-(trackHeight*0.1*1.5)+8 + random()*random(-7,k), j+random()*random(-k,k), particleR)
				}
				groundGraphics.pop()
			}
			groundGraphics.circle(trackHeight*0.1-8, j, 4)
			groundGraphics.circle(trackHeight-(trackHeight*0.1*1.5)+8, j, 4)
		}
  }
  groundGraphics.pop();
}

// function mousePressed() {
// 	save("312462010-黃慧蓮-The_Coastal_Railway-.png");
// }