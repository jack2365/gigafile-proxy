#!/bin/bash

IMAGE_NAME="kids-game-box"
TAG="amd64"

# 1. Prepare Game Sources Local (reuse existing logic)
echo "📥 Checking Game Sources..."
if [ ! -d "src/2048" ]; then
    echo "⬇️ Cloning 2048..."
    git clone https://github.com/gabrielecirulli/2048.git src/2048
    
    # 🌍 Localize 2048 to Chinese
    echo "🌍 Localizing 2048..."
    # Translate HTML Title & Text
    sed -i '' 's/2048/2048 (中文版)/g' src/2048/index.html
    sed -i '' 's/Join the numbers and get to the <strong>2048 tile!<\/strong>/合并数字，挑战 <strong>2048!<\/strong>/g' src/2048/index.html
    sed -i '' 's/New Game/新游戏/g' src/2048/index.html
    sed -i '' 's/Keep going/继续挑战/g' src/2048/index.html
    sed -i '' 's/Try again/再试一次/g' src/2048/index.html
    sed -i '' 's/Score/分数/g' src/2048/index.html
    sed -i '' 's/Best/最高分/g' src/2048/index.html
    
    # Translate CSS Context (Game over message is often in CSS or JS, here we patch known text in HTML usually, but sometimes it is in style/main.css content property)
    # Note: 2048 original uses a class .game-message p for "Game over!". It is dynamically set by JS.
    # Let's patch js/application.js for "Game over!" and "You win!"
    sed -i '' 's/Game over!/游戏结束!/g' src/2048/js/html_actuator.js
    sed -i '' 's/You win!/你赢了!/g' src/2048/js/html_actuator.js
else
     # Ensure localization is applied even if folder exists (idempotent check is hard with sed, but we can re-run if needed, 
     # however user likely wants to just use what is there if it exists. 
     # BUT, my previous check showed it is already localized. 
     # So I will just add the "else" block to be safe or just leave it as is if I want to match build.sh exactly?
     # build.sh only localizes on clone. 
     # But I should probably ensure it's localized if the user runs this on a fresh checkout.
     # I will stick to the logic: if not exists -> clone & localize.
     # Wait, what if it exists but is NOT localized? The user might have a raw clone. 
     # Ideally I should check. But `build.sh` only does it on clone. I will follow `build.sh` pattern for consistency,
     # but I'll add the "else" block to at least say it exists, like build.sh does.
     echo "✅ 2048 already exists."
fi

if [ ! -d "src/hextris" ]; then
    echo "⬇️ Cloning Hextris..."
    git clone https://github.com/hextris/hextris.git src/hextris
else
    echo "✅ Hextris already exists."
fi

echo "🚀 Building Docker Image (AMD64): $IMAGE_NAME:$TAG ..."
# Build with platform flag
docker build --platform linux/amd64 -t $IMAGE_NAME:$TAG .

if [ $? -eq 0 ]; then
    echo "✅ Build Successful!"
    
    echo "📦 Saving image to kids-game-box-amd64.tar (this may take a moment)..."
    docker save -o kids-game-box-amd64.tar $IMAGE_NAME:$TAG
    
    echo "🎉 Done! You can now upload 'kids-game-box-amd64.tar' to your Synology NAS (AMD64)."
else
    echo "❌ Build Failed."
fi
