import confetti from 'canvas-confetti';

const generateBtn = document.getElementById('generate-btn');
const loader = document.getElementById('loader');
const resultsSection = document.getElementById('results');

// Input elements
const characterConceptEl = document.getElementById('character-concept');
const pixelStyleEl = document.getElementById('pixel-style');
const animationCheckboxes = document.querySelectorAll('input[name="animation"]');

// Output elements
const tPoseCanvas = document.getElementById('t-pose-canvas');
const commentaryText = document.getElementById('commentary-text');
const jsonOutput = document.getElementById('json-output');
const animationContainer = document.getElementById('animation-container');

let animationIntervals = [];

generateBtn.addEventListener('click', async () => {
    const concept = characterConceptEl.value;
    const style = pixelStyleEl.value;
    const selectedAnimations = Array.from(animationCheckboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.value);

    if (!concept) {
        alert("Please provide a character concept!");
        return;
    }

    // Start loading
    loader.classList.remove('hidden');
    resultsSection.classList.add('hidden');
    animationIntervals.forEach(clearInterval);
    animationIntervals = [];
    animationContainer.innerHTML = '';


    try {
        // --- 1. Generate T-Pose Character ---
        const tPosePrompt = `A ${style} pixel art character of a ${concept}. Full body, symmetrical, in a T-pose, facing front. Clean outlines. For a video game.`;
        const tPoseResult = await websim.imageGen({
            prompt: tPosePrompt,
            transparent: true,
            aspect_ratio: "1:1",
        });
        const tPoseImageUrl = tPoseResult.url;
        
        const tPoseImage = await loadImage(tPoseImageUrl);
        drawToCanvas(tPoseCanvas, tPoseImage);
        resultsSection.classList.remove('hidden');
        
        const tPoseDataUrl = tPoseCanvas.toDataURL();

        // --- 2. Start parallel AI tasks ---
        const promises = [];

        // Task A: Get Artist Commentary
        promises.push(getArtistCommentary(tPoseDataUrl));
        
        // Task B: Get Body Part Analysis
        promises.push(getBodyPartAnalysis(tPoseDataUrl, tPoseImage.width, tPoseImage.height));

        // Task C: Generate Animations
        for (const anim of selectedAnimations) {
            promises.push(generateAnimation(concept, style, anim));
        }

        const [commentary, bodyParts, ...animations] = await Promise.all(promises);

        // --- 3. Display results ---
        commentaryText.textContent = commentary;
        jsonOutput.textContent = JSON.stringify(bodyParts, null, 2);

        animations.forEach((animResult, index) => {
            if (animResult) {
                setupAnimation(animResult.image, animResult.name, 8);
            }
        });

        confetti({
            particleCount: 150,
            spread: 90,
            origin: { y: 0.6 }
        });

    } catch (error) {
        console.error("An error occurred during generation:", error);
        alert("Something went wrong! Please check the console for details.");
    } finally {
        // Stop loading
        loader.classList.add('hidden');
    }
});

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "Anonymous";
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });
}

function drawToCanvas(canvas, image) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
}

async function getArtistCommentary(imageDataUrl) {
    const completion = await websim.chat.completions.create({
        messages: [{
            role: 'system',
            content: 'You are a seasoned game artist, an expert in pixel art. Your tone is helpful, insightful, and a little bit quirky. Respond in 2-3 sentences.'
        }, {
            role: 'user',
            content: [{
                type: 'text',
                text: 'Briefly critique this T-pose sprite. What makes it good for animation? What artistic choices do you notice?'
            }, {
                type: 'image_url',
                image_url: { url: imageDataUrl },
            }, ],
        }, ],
    });
    return completion.content;
}

async function getBodyPartAnalysis(imageDataUrl, width, height) {
    try {
        const completion = await websim.chat.completions.create({
            messages: [{
                role: 'system',
                content: `You are a sprite analysis tool. Analyze the provided character sprite to identify key body parts. The image is ${width}x${height} pixels. "Left" and "Right" refer to the character's perspective (e.g., the character's left arm is on the right side of the image for the viewer). Respond with ONLY a valid JSON object, with no other text. The JSON should map body parts to their bounding box, represented as an object with {x, y, width, height}. The parts are "Head", "Torso", "Left Arm", "Right Arm", "Left Leg", "Right Leg". The origin (0,0) is the top-left corner. If a part is not visible, omit it from the JSON.`
            }, {
                role: 'user',
                content: [{
                    type: 'text',
                    text: 'Analyze this sprite and return the JSON.'
                }, {
                    type: 'image_url',
                    image_url: { url: imageDataUrl },
                }, ],
            }, ],
            json: true,
        });
        return JSON.parse(completion.content);
    } catch (e) {
        console.error("Failed to parse body part JSON:", e);
        return { error: "The AI failed to produce valid JSON for body part analysis. This is an experimental feature and may not always work." };
    }
}


async function generateAnimation(concept, style, animName) {
    const prompt = `An 8-frame ${animName} animation cycle for a ${style} pixel art ${concept}. The character should be moving to the right. The output must be a single sprite sheet image with 8 frames arranged in a horizontal row. Maintain the exact same style, colors, and design. Transparent background.`;
    const result = await websim.imageGen({
        prompt,
        transparent: true,
        width: 1024,
        height: 128,
    });
    const image = await loadImage(result.url);
    return { image, name: animName };
}

function setupAnimation(spriteSheet, name, frameCount) {
    const wrapper = document.createElement('div');
    wrapper.className = 'animation-wrapper';
    
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    
    const title = document.createElement('p');
    title.textContent = name;
    
    wrapper.appendChild(canvas);
    wrapper.appendChild(title);
    animationContainer.appendChild(wrapper);

    const ctx = canvas.getContext('2d');
    const frameWidth = spriteSheet.width / frameCount;
    const frameHeight = spriteSheet.height;
    let currentFrame = 0;

    const interval = setInterval(() => {
        currentFrame = (currentFrame + 1) % frameCount;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(
            spriteSheet,
            currentFrame * frameWidth,
            0,
            frameWidth,
            frameHeight,
            (canvas.width - canvas.height) / 2, // center the sprite
            0,
            canvas.height, // draw as square
            canvas.height
        );
    }, 120);
    animationIntervals.push(interval);
}