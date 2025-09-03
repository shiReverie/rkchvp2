(function () {
    let character = null;
    let characterState = {
        x: 0,
        y: 0,
        groundTarget: { x: 0, y: 0 }
    };

    
    let mode = "walk"; 
    const WALK_SPEED = 50; 

   
    let isJumping = false;
    let jumpStart = { x: 0, y: 0 };
    let jumpEnd = { x: 0, y: 0 };
    let jumpStartTime = 0;
    let jumpDuration = 1000; 
    let jumpHeight = 100;
    let jumpLandingCallback = null;

    let lastUpdateTime = null;
    let running = true;

    
    let idleUntil = 0;
    const IDLE_PROBABILITY = 0.05; 
    const MIN_IDLE_TIME = 1000;
    const MAX_IDLE_TIME = 3000;

    
    const JUMP_PROBABILITY = 0.02; 

    
    let carriedItem = null;
    let lastPickupTime = 0;
    const pickupCooldown = 100; 
    const PICKUP_PROBABILITY = 0.7; 

   
    const homePosition = {
        x: window.innerWidth / 2 - 30,
        y: window.innerHeight / 2 - 50
    };

    
    function createCharacter() {
        character = document.createElement("img");
        character.src = chrome.runtime.getURL("analet_stand.gif");
        character.id = "Analet";
        character.style.position = "fixed";
        character.style.width = "60px";
        character.style.height = "100px";
        character.style.zIndex = "9999";

        
        characterState.x = homePosition.x;
        characterState.y = homePosition.y;
        characterState.groundTarget.x = characterState.x;
        characterState.groundTarget.y = characterState.y;
        character.style.left = characterState.x + "px";
        character.style.top = characterState.y + "px";
        character.style.transition = "none";
        document.body.appendChild(character);

        
        character.addEventListener("click", function (e) {
            if (carriedItem) {
                dropCarriedItem();
                e.stopPropagation();
            }
        });
    }

    
    function updateCharacterAnimation(direction) {
        if (direction === "right") {
            character.src = chrome.runtime.getURL("analet_walk.gif"); 
            character.style.transform = "scaleX(1)"; 
        } else if (direction === "left") {
            character.src = chrome.runtime.getURL("analet_walk.gif"); 
            character.style.transform = "scaleX(-1)"; 
        } else if (direction === "idle") {
            character.src = chrome.runtime.getURL("analet_stand.gif"); 
            character.style.transform = "scaleX(1)"; 
        }
    }

    
    function updateCharacterPosition() {
        if (!character) return;
        character.style.left = characterState.x + "px";
        character.style.top = characterState.y + "px";

        if (carriedItem) {
            carriedItem.element.style.left = (characterState.x + 10) + "px";
            carriedItem.element.style.top = (characterState.y - 50) + "px";
        }
    }

    
    function update(timestamp) {
        if (!running) return;
        if (!lastUpdateTime) lastUpdateTime = timestamp;
        let deltaTime = (timestamp - lastUpdateTime) / 1000;
        lastUpdateTime = timestamp;

        if (mode === "jump") {
            let t = (timestamp - jumpStartTime) / jumpDuration;
            if (t > 1) t = 1;
            let newX = jumpStart.x + (jumpEnd.x - jumpStart.x) * t;
            let newY = jumpStart.y + (jumpEnd.y - jumpStart.y) * t - jumpHeight * 4 * t * (1 - t);
            characterState.x = newX;
            characterState.y = newY;
            updateCharacterPosition();

            if (t >= 1) {
                mode = "walk";
                characterState.groundTarget = chooseNewGroundTarget();
                if (typeof jumpLandingCallback === "function") {
                    jumpLandingCallback();
                    jumpLandingCallback = null;
                }
            }
        } else if (mode === "idle") {
            if (timestamp >= idleUntil) {
                mode = "walk";
                characterState.groundTarget = chooseNewGroundTarget();
            }
            checkForPickupTrigger();
        } else if (mode === "walk") {
            processWalkMovement(deltaTime);

            let rnd = Math.random();
            if (rnd < JUMP_PROBABILITY) {
                mode = "jump";
                updateCharacterAnimation("idle");
                let target = decideJumpTarget();
                jumpTo(target.x, target.y, 1000, 100);
            } else if (rnd < JUMP_PROBABILITY + IDLE_PROBABILITY) {
                mode = "idle";
                idleUntil = timestamp + (Math.random() * (MAX_IDLE_TIME - MIN_IDLE_TIME) + MIN_IDLE_TIME);
                updateCharacterAnimation("idle");
            }
        }

        checkForPickupTrigger();

        requestAnimationFrame(update);
    }

    
    function processWalkMovement(deltaTime) {
        let dx = characterState.groundTarget.x - characterState.x;
        let dy = characterState.groundTarget.y - characterState.y;
        let dist = Math.hypot(dx, dy);
        if (dist < 5) {
            characterState.groundTarget = chooseNewGroundTarget();
        } else {
            let moveDist = WALK_SPEED * deltaTime;
            let ratio = moveDist / dist;
            if (ratio > 1) ratio = 1;
            let prevX = characterState.x;
            characterState.x += dx * ratio;
            characterState.y += dy * ratio;
            updateCharacterPosition();

            if (characterState.x > prevX) {
                updateCharacterAnimation("right");
            } else if (characterState.x < prevX) {
                updateCharacterAnimation("left");
            }
        }
    }

    
    function jumpTo(destX, destY, duration = 1000, height = 100, callback = null) {
        isJumping = true;
        jumpStart = { x: characterState.x, y: characterState.y };
        jumpEnd = { x: destX, y: destY };
        jumpDuration = duration;
        jumpHeight = height;
        jumpStartTime = performance.now();
        jumpLandingCallback = callback;
    }

    
    function chooseNewGroundTarget() {
        let divs = Array.from(document.querySelectorAll("div")).filter(div => {
            let rect = div.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight;
        });
        if (divs.length === 0) {
            return {
                x: Math.random() * (window.innerWidth - 40) + 20,
                y: Math.random() * (window.innerHeight - 80) + 20
            };
        }
        let randomDiv = divs[Math.floor(Math.random() * divs.length)];
        let rect = randomDiv.getBoundingClientRect();
        let yBoundary = (Math.random() < 0.5) ? rect.top : rect.bottom;
        let xBoundary = rect.left + Math.random() * rect.width;
        yBoundary = Math.min(window.innerHeight - 50, Math.max(0, yBoundary));
        return { x: xBoundary, y: yBoundary };
    }

    function decideJumpTarget() {
        if (Math.random() < 0.3) {
            return homePosition;
        } else {
            return chooseNewGroundTarget();
        }
    }

    
    function checkForPickupTrigger() {
        if (carriedItem) return;
        let now = performance.now();
        if (now - lastPickupTime > pickupCooldown && Math.random() < PICKUP_PROBABILITY) {
            let elements = Array.from(document.body.getElementsByTagName("*")).filter(el => {
                let tag = el.tagName.toLowerCase();
                return el.id !== "Analet" &&
                    el.id !== "inventoryPanel" &&
                    tag !== "script" &&
                    tag !== "style" &&
                    !el.contains(character);
            });
            if (elements.length === 0) return;
            let randomElement = elements[Math.floor(Math.random() * elements.length)];
            let rect = randomElement.getBoundingClientRect();
            carriedItem = {
                element: randomElement,
                originalParent: randomElement.parentNode,
                originalNextSibling: randomElement.nextSibling,
                originalStyle: randomElement.getAttribute("style") || "",
                originalRect: rect
            };
            randomElement.style.position = "fixed";
            randomElement.style.left = (characterState.x + 10) + "px";
            randomElement.style.top = (characterState.y - 50) + "px";
            randomElement.style.zIndex = "10000";
            lastPickupTime = now;
        }
    }

    
    function dropCarriedItem() {
        if (!carriedItem) return;
        let item = carriedItem.element;
        item.style.position = "";
        item.style.left = "";
        item.style.top = "";
        item.style.zIndex = "";
        if (carriedItem.originalNextSibling) {
            carriedItem.originalParent.insertBefore(item, carriedItem.originalNextSibling);
        } else {
            carriedItem.originalParent.appendChild(item);
        }
        item.setAttribute("style", carriedItem.originalStyle);
        carriedItem = null;
    }

    
    function stopExtension() {
        running = false;
        if (character) {
            character.remove();
            character = null;
        }
        let invPanel = document.getElementById("inventoryPanel");
        if (invPanel) {
            invPanel.remove();
        }
        if (carriedItem) {
            dropCarriedItem();
        }
    }

    
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === "startCharacter" && !character) {
            running = true;
            createCharacter();
            requestAnimationFrame(update);
        }
        if (request.action === "stopCharacter") {
            stopExtension();
        }
    });
})();
