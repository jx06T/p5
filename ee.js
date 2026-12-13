// original color set: https://coolors.co/e4572e-29335c-f3a712-a8c686-669bbc
let bg = '#fceac5';
let c1 = ['#161C31', '#a8c686', '#749948', '#546f34', '#ffffff', '#e4572e', '#d4e3ec', '#f3a712'];
let c2 = ['#322517', '#a8c686', '#749948', '#546f34', '#ffffff', '#d4e3ec', '#E1C5F9', '#e4572e'];
let c3 = ['#1D2A11', '#a8c686', '#749948', '#546f34', '#ffffff', '#f3a712', '#E1C5F9', '#e4572e'];
let c4 = ['#26152D', '#a8c686', '#749948', '#546f34', '#f3a712', '#d4e3ec', '#E1C5F9', '#ffffff'];
let cs = [c1, c2, c3, c4];

// length : gridsize = 600 : 50 => 12:1
let l, gridSize, c;

function setup()
{
	l = 0.9 * min(windowWidth, windowHeight);
	createCanvas(l, l);
	gridSize = l / 12;

	frameRate(8);

	paperTexture = createGraphics(width, height);
	paperTextureSetting_setup(paperTexture);
	
	bgSetup();
	c = random(cs); // choose color set
}

function draw() 
{
	if (frameCount % 60 == 0) 
	{
		bgSetup();
		c = random(cs); // choose color set
	}
	
	if (frameCount % 60 > 0 && frameCount % 60 < 26) 
	{
		bgSetup();
		fill(c[0]);
		stroke(c[0]);
		
		square(gridSize, gridSize, 10 * gridSize);
		for (let i = gridSize; i <= 11 * gridSize; i += 0.05) 
		{
			let t = int(random(1000));
			let nscl = random(0.02, 0.01);
			strokeWeight((noise(gridSize * nscl, i * nscl, t) * 8) - 2);
			
			point(gridSize, i);
			point(i, gridSize);
			point(11 * gridSize, i);
			point(i, 11 * gridSize);
		}
	}
	
	if (frameCount % 60 > 5 && frameCount % 60 < 26) 
	{
		fill(255);
		stroke(255);
		strokeWeight(0.2);
		
		push();
		drawingContextSetup()

		for (let i = 1.5; i <= 10.5; i++) 
		{
			for (let o = 1.5; o <= 10.5; o++) 
			{
				push();

				let x = i * gridSize, y = o * gridSize;
				let n = min(map((frameCount % 60), 6, 15, 0, 1) * 15, 15);
				
				// random leaf
				for (let i = 0; i < n; i++) 
				{
					push();
					fill(random([c[1], c[1], c[2], c[3]]));
					translate(x + random(-gridSize / 2, gridSize / 2), y + random(-gridSize / 2, gridSize / 2));
					rotate(random() * 2 * PI);
					scale(random(0.5, 1)*(l/600));
					component();
					pop();
				}
				
				pop();
			}
		}
		pop();
	}
	
	if (frameCount % 60 > 15 && frameCount % 60 < 26) 
	{
		push();
		drawingContextSetup();
		for (let i = 1.5; i <= 10.5; i++) 
		{
			for (let o = 1.5; o <= 10.5; o++) 
			{
				let x = i * gridSize, y = o * gridSize;
				let n = map((frameCount % 60), 16, 25, 0, 1);
				let r = min(random(0, 5) * n, 5);
				
				// random flower
				for (let fn = 0; fn < r; fn++) 
				{
					let dx = random(-gridSize / 2, gridSize / 2), dy = random(-gridSize / 2, gridSize / 2);

					fill(random([c[4], c[5], c[6]]));
					for (let i = 0; i < 20; i++) 
					{
						push();
						translate(x + dx, y + dy);
						rotate(random() * 2 * PI);
						scale(random(0.5, 1)*(l/600));
						component();
						pop();
					}
					fill(c[7]);
					circle(x + dx, y + dy, 3*(l/600));
				}
			}
		}
		pop()
	}
}

function component() 
{
	beginShape();
	curveVertex(0, 0);
	curveVertex(0, 0);
	curveVertex(2, 6);
	curveVertex(6, 12);
	curveVertex(12, 12);
	curveVertex(12, 6);
	curveVertex(6, 2);
	curveVertex(0, 0);
	curveVertex(0, 0);
	endShape();
}

// paper texture
function paperTextureSetting_setup(overAllTexture) 
{
	for (var i = 0; i < width; i += 3) 
	{
		for (var o = 0; o < height; o += 3) 
		{
			overAllTexture.push();
			overAllTexture.stroke(255, random(20));
			overAllTexture.translate(i, o);
			overAllTexture.rotate(noise(i, o) * random(2 * PI));
			overAllTexture.line(0, 0, 100 * 1.5, 0);
			overAllTexture.pop();
		}
	}
}

function textureSetting_draw(overAllTexture) 
{
	push();
	blendMode(HARD_LIGHT);
	image(overAllTexture, 0, 0);
	pop();
}

function bgSetup()
{
	background(bg);
	textureSetting_draw(paperTexture);
}

function drawingContextSetup()
{
	drawingContext.shadowColor = '#000000';
	drawingContext.shadowOffsetX = 2;
	drawingContext.shadowOffsetY = 2;
	drawingContext.shadowBlur = 0;
}