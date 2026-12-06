"use strict";
console.clear();

class Stage {
    constructor() {
        this.viewSize = 30;
        this.baseCamera = { x: 2, y: 2, z: 2 };
        this.lookAtTarget = new THREE.Vector3(0, 0, 0);
        this.mouseOffset = { x: 0, y: 0 };
        this.mouseTarget = { x: 0, y: 0 };

        this.container = document.getElementById('game');
        // renderer with transparent background so CSS gradients show through
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x000000, 0);
        this.container.appendChild(this.renderer.domElement);

        // scene
        this.scene = new THREE.Scene();

        // camera
        let aspect = window.innerWidth / window.innerHeight;
        let d = 20;
        this.camera = new THREE.OrthographicCamera(-d * aspect, d * aspect, d, -d, -100, 1000);
        this.camera.position.set(this.baseCamera.x, this.baseCamera.y, this.baseCamera.z);
        this.camera.lookAt(this.lookAtTarget);

        // light
        this.light = new THREE.DirectionalLight(0xffffff, 0.55);
        this.light.position.set(0, 499, 0);
        this.scene.add(this.light);
        this.softLight = new THREE.AmbientLight(0xffffff, 0.45);
        this.scene.add(this.softLight);

        window.addEventListener('resize', () => this.onResize());
        this.onResize();
    }

    render() {
        // Smoothly interpolate camera parallax from mouse hover
        this.mouseOffset.x += (this.mouseTarget.x - this.mouseOffset.x) * 0.08;
        this.mouseOffset.y += (this.mouseTarget.y - this.mouseOffset.y) * 0.08;

        this.camera.position.x = this.baseCamera.x + this.mouseOffset.x;
        this.camera.position.z = this.baseCamera.z - this.mouseOffset.x * 0.8;
        this.camera.position.y = this.baseCamera.y + this.mouseOffset.y;
        this.camera.lookAt(this.lookAtTarget);

        this.renderer.render(this.scene, this.camera);
    }

    add(elem) {
        this.scene.add(elem);
    }

    remove(elem) {
        this.scene.remove(elem);
    }

    setMouseParallax(nx, ny) {
        this.mouseTarget.x = nx * 1.1;
        this.mouseTarget.y = ny * 0.7;
    }

    setCamera(y, speed = 0.3) {
        TweenLite.to(this.baseCamera, speed, { y: y + 4, ease: Power1.easeInOut });
        TweenLite.to(this.lookAtTarget, speed, { y: y, ease: Power1.easeInOut });
    }

    setZoom(targetViewSize, speed = 0.6) {
        TweenLite.to(this, speed, {
            viewSize: targetViewSize,
            ease: Power2.easeInOut,
            onUpdate: () => this.updateProjection()
        });
    }

    updateProjection() {
        let responsiveScale = Math.max(0.48, Math.min(1, window.innerWidth / 640));
        let effectiveViewSize = this.viewSize * responsiveScale;
        this.camera.left = window.innerWidth / -effectiveViewSize;
        this.camera.right = window.innerWidth / effectiveViewSize;
        this.camera.top = window.innerHeight / effectiveViewSize;
        this.camera.bottom = window.innerHeight / -effectiveViewSize;
        this.camera.updateProjectionMatrix();
    }

    onResize() {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.updateProjection();
    }
}

class Block {
    constructor(block, isNeon = false) {
        this.STATES = { ACTIVE: 'active', STOPPED: 'stopped', MISSED: 'missed' };
        this.MOVE_AMOUNT = 12;
        this.dimension = { width: 0, height: 0, depth: 0 };
        this.position = { x: 0, y: 0, z: 0 };
        this.targetBlock = block;
        this.isNeon = isNeon;
        this.index = (this.targetBlock ? this.targetBlock.index : 0) + 1;
        this.workingPlane = this.index % 2 ? 'x' : 'z';
        this.workingDimension = this.index % 2 ? 'width' : 'depth';

        this.dimension.width = this.targetBlock ? this.targetBlock.dimension.width : 10;
        this.dimension.height = this.targetBlock ? this.targetBlock.dimension.height : 2;
        this.dimension.depth = this.targetBlock ? this.targetBlock.dimension.depth : 10;
        this.position.x = this.targetBlock ? this.targetBlock.position.x : 0;
        this.position.y = this.dimension.height * this.index;
        this.position.z = this.targetBlock ? this.targetBlock.position.z : 0;
        this.colorOffset = this.targetBlock ? this.targetBlock.colorOffset : Math.round(Math.random() * 100);

        if (!this.targetBlock) {
            this.color = 0x333344;
        } else {
            let offset = this.index + this.colorOffset;
            let r = Math.sin(0.3 * offset) * 55 + 200;
            let g = Math.sin(0.3 * offset + 2) * 55 + 200;
            let b = Math.sin(0.3 * offset + 4) * 55 + 200;
            this.color = new THREE.Color(r / 255, g / 255, b / 255);
        }

        this.state = this.index > 1 ? this.STATES.ACTIVE : this.STATES.STOPPED;
        this.speed = -0.1 - (this.index * 0.005);
        if (this.speed < -4)
            this.speed = -4;
        this.direction = this.speed;

        let geometry = new THREE.BoxGeometry(this.dimension.width, this.dimension.height, this.dimension.depth);
        geometry.applyMatrix(new THREE.Matrix4().makeTranslation(this.dimension.width / 2, this.dimension.height / 2, this.dimension.depth / 2));
        this.material = new THREE.MeshToonMaterial({ color: this.color, shading: THREE.FlatShading });
        this.mesh = new THREE.Mesh(geometry, this.material);
        this.attachEdges(this.mesh, geometry, this.isNeon);

        this.mesh.position.set(this.position.x, this.position.y, this.position.z);
        if (this.state == this.STATES.ACTIVE) {
            this.position[this.workingPlane] = Math.random() > 0.5 ? -this.MOVE_AMOUNT : this.MOVE_AMOUNT;
        }
    }

    attachEdges(mesh, geometry, visible) {
        let edges = new THREE.EdgesGeometry(geometry);
        let lineMat = new THREE.LineBasicMaterial({
            color: 0x00f5d4,
            transparent: true,
            opacity: 0.85
        });
        let line = new THREE.LineSegments(edges, lineMat);
        line.visible = visible;
        line.name = 'neonEdges';
        mesh.add(line);
    }

    reverseDirection() {
        this.direction = this.direction > 0 ? this.speed : Math.abs(this.speed);
    }

    place() {
        this.state = this.STATES.STOPPED;
        let overlap = this.targetBlock.dimension[this.workingDimension] - Math.abs(this.position[this.workingPlane] - this.targetBlock.position[this.workingPlane]);
        let blocksToReturn = {
            plane: this.workingPlane,
            direction: this.direction,
            color: this.color
        };

        if (this.dimension[this.workingDimension] - overlap < 0.3) {
            overlap = this.dimension[this.workingDimension];
            blocksToReturn.bonus = true;
            this.position.x = this.targetBlock.position.x;
            this.position.z = this.targetBlock.position.z;
            this.dimension.width = this.targetBlock.dimension.width;
            this.dimension.depth = this.targetBlock.dimension.depth;
        }

        if (overlap > 0) {
            let choppedDimensions = { width: this.dimension.width, height: this.dimension.height, depth: this.dimension.depth };
            choppedDimensions[this.workingDimension] -= overlap;
            this.dimension[this.workingDimension] = overlap;

            let placedGeometry = new THREE.BoxGeometry(this.dimension.width, this.dimension.height, this.dimension.depth);
            placedGeometry.applyMatrix(new THREE.Matrix4().makeTranslation(this.dimension.width / 2, this.dimension.height / 2, this.dimension.depth / 2));
            let placedMesh = new THREE.Mesh(placedGeometry, this.material);
            this.attachEdges(placedMesh, placedGeometry, this.isNeon);

            let choppedGeometry = new THREE.BoxGeometry(choppedDimensions.width, choppedDimensions.height, choppedDimensions.depth);
            choppedGeometry.applyMatrix(new THREE.Matrix4().makeTranslation(choppedDimensions.width / 2, choppedDimensions.height / 2, choppedDimensions.depth / 2));
            let choppedMesh = new THREE.Mesh(choppedGeometry, this.material);
            this.attachEdges(choppedMesh, choppedGeometry, this.isNeon);

            let choppedPosition = {
                x: this.position.x,
                y: this.position.y,
                z: this.position.z
            };

            if (this.position[this.workingPlane] < this.targetBlock.position[this.workingPlane]) {
                this.position[this.workingPlane] = this.targetBlock.position[this.workingPlane];
            } else {
                choppedPosition[this.workingPlane] += overlap;
            }

            placedMesh.position.set(this.position.x, this.position.y, this.position.z);
            choppedMesh.position.set(choppedPosition.x, choppedPosition.y, choppedPosition.z);

            blocksToReturn.placed = placedMesh;
            blocksToReturn.placedCenter = {
                x: this.position.x + this.dimension.width / 2,
                y: this.position.y,
                z: this.position.z + this.dimension.depth / 2
            };
            blocksToReturn.width = this.dimension.width;
            blocksToReturn.depth = this.dimension.depth;

            if (!blocksToReturn.bonus)
                blocksToReturn.chopped = choppedMesh;
        } else {
            this.state = this.STATES.MISSED;
        }

        this.dimension[this.workingDimension] = overlap;
        return blocksToReturn;
    }

    tick() {
        if (this.state == this.STATES.ACTIVE) {
            let value = this.position[this.workingPlane];
            if (value > this.MOVE_AMOUNT || value < -this.MOVE_AMOUNT)
                this.reverseDirection();
            this.position[this.workingPlane] += this.direction;
            this.mesh.position[this.workingPlane] = this.position[this.workingPlane];
        }
    }
}

class Game {
    constructor() {
        this.STATES = {
            'LOADING': 'loading',
            'PLAYING': 'playing',
            'READY': 'ready',
            'ENDED': 'ended',
            'RESETTING': 'resetting'
        };
        this.blocks = [];
        this.state = this.STATES.LOADING;
        this.isNeon = localStorage.getItem('towerTheme') === 'neon';
        this.stage = new Stage();
        this.mainContainer = document.getElementById('container');
        this.scoreContainer = document.getElementById('score');
        this.startButton = document.getElementById('start-button');
        this.instructions = document.getElementById('instructions');
        this.themeToggle = document.getElementById('theme-toggle');
        this.cursorGlow = document.getElementById('cursor-glow');

        this.scoreContainer.innerHTML = '0';
        this.newBlocks = new THREE.Group();
        this.placedBlocks = new THREE.Group();
        this.choppedBlocks = new THREE.Group();
        this.effectsGroup = new THREE.Group();
        this.stage.add(this.newBlocks);
        this.stage.add(this.placedBlocks);
        this.stage.add(this.choppedBlocks);
        this.stage.add(this.effectsGroup);

        this.applyTheme(this.isNeon);
        this.addBlock();
        this.tick();
        this.updateState(this.STATES.READY);
        this.bindEvents();
    }

    bindEvents() {
        if (this.themeToggle) {
            ['pointerdown', 'click'].forEach(evt => {
                this.themeToggle.addEventListener(evt, e => e.stopPropagation());
            });
            this.themeToggle.addEventListener('click', () => {
                this.applyTheme(!this.isNeon);
            });
        }

        document.addEventListener('mousemove', e => {
            let nx = (e.clientX / window.innerWidth) * 2 - 1;
            let ny = -((e.clientY / window.innerHeight) * 2 - 1);
            this.stage.setMouseParallax(nx, ny);
            if (this.cursorGlow) {
                this.cursorGlow.style.opacity = '1';
                this.cursorGlow.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate3d(-50%, -50%, 0)`;
            }
        });

        document.addEventListener('mouseleave', () => {
            this.stage.setMouseParallax(0, 0);
            if (this.cursorGlow) {
                this.cursorGlow.style.opacity = '0';
            }
        });

        document.addEventListener('keydown', e => {
            if (e.keyCode == 32) {
                e.preventDefault();
                this.onAction();
            }
        });

        document.addEventListener('pointerdown', e => {
            if (e.target && e.target.closest && e.target.closest('#theme-toggle'))
                return;
            if (e.pointerType === 'mouse' && e.button !== 0)
                return;
            this.onAction();
        });
    }

    applyTheme(neon) {
        this.isNeon = neon;
        localStorage.setItem('towerTheme', neon ? 'neon' : 'day');
        if (neon) {
            this.mainContainer.classList.add('neon');
        } else {
            this.mainContainer.classList.remove('neon');
        }
        if (this.themeToggle) {
            let label = this.themeToggle.querySelector('.toggle-label');
            if (label) label.textContent = neon ? 'Daylight' : 'Neon Mode';
        }
        // Toggle neon edges on all existing blocks
        [this.newBlocks, this.placedBlocks, this.choppedBlocks].forEach(group => {
            group.traverse(obj => {
                if (obj.name === 'neonEdges') {
                    obj.visible = neon;
                }
            });
        });
        this.blocks.forEach(b => {
            b.isNeon = neon;
        });
    }

    updateState(newState) {
        for (let key in this.STATES)
            this.mainContainer.classList.remove(this.STATES[key]);
        this.mainContainer.classList.add(newState);
        this.state = newState;
    }

    onAction() {
        switch (this.state) {
            case this.STATES.READY:
                this.startGame();
                break;
            case this.STATES.PLAYING:
                this.placeBlock();
                break;
            case this.STATES.ENDED:
                this.restartGame();
                break;
        }
    }

    startGame() {
        if (this.state != this.STATES.PLAYING) {
            this.scoreContainer.innerHTML = '0';
            this.stage.setZoom(30, 0.4);
            this.updateState(this.STATES.PLAYING);
            this.addBlock();
        }
    }

    restartGame() {
        this.updateState(this.STATES.RESETTING);
        let oldBlocks = this.placedBlocks.children;
        let removeSpeed = 0.2;
        let delayAmount = 0.02;
        for (let i = 0; i < oldBlocks.length; i++) {
            TweenLite.to(oldBlocks[i].scale, removeSpeed, {
                x: 0,
                y: 0,
                z: 0,
                delay: (oldBlocks.length - i) * delayAmount,
                ease: Power1.easeIn,
                onComplete: () => this.placedBlocks.remove(oldBlocks[i])
            });
            TweenLite.to(oldBlocks[i].rotation, removeSpeed, {
                y: 0.5,
                delay: (oldBlocks.length - i) * delayAmount,
                ease: Power1.easeIn
            });
        }
        let cameraMoveSpeed = removeSpeed * 2 + (oldBlocks.length * delayAmount);
        this.stage.setCamera(2, cameraMoveSpeed);
        this.stage.setZoom(30, cameraMoveSpeed);
        let countdown = { value: this.blocks.length - 1 };
        TweenLite.to(countdown, cameraMoveSpeed, {
            value: 0,
            onUpdate: () => {
                this.scoreContainer.innerHTML = String(Math.round(countdown.value));
            }
        });
        this.blocks = this.blocks.slice(0, 1);
        setTimeout(() => {
            this.startGame();
        }, cameraMoveSpeed * 1000);
    }

    spawnParticles(center, color, count = 10) {
        let particleColor = this.isNeon ? 0x00f5d4 : color;
        for (let i = 0; i < count; i++) {
            let size = 0.25 + Math.random() * 0.25;
            let geo = new THREE.BoxGeometry(size, size, size);
            let mat = new THREE.MeshBasicMaterial({ color: particleColor, transparent: true, opacity: 0.9 });
            let particle = new THREE.Mesh(geo, mat);
            particle.position.set(center.x, center.y + 1, center.z);
            this.effectsGroup.add(particle);

            let angle = Math.random() * Math.PI * 2;
            let dist = 2 + Math.random() * 4;
            TweenLite.to(particle.position, 0.65, {
                x: center.x + Math.cos(angle) * dist,
                y: center.y + 1 + (Math.random() * 3 - 0.5),
                z: center.z + Math.sin(angle) * dist,
                ease: Power2.easeOut
            });
            TweenLite.to(particle.scale, 0.65, {
                x: 0.01,
                y: 0.01,
                z: 0.01,
                ease: Power2.easeIn,
                onComplete: () => this.effectsGroup.remove(particle)
            });
        }
    }

    spawnShockwave(center, width, depth) {
        let ringGeo = new THREE.RingGeometry(0.95, 1.08, 4);
        let ringMat = new THREE.MeshBasicMaterial({
            color: this.isNeon ? 0x00f5d4 : 0xffffff,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9
        });
        let ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.rotation.z = Math.PI / 4;
        ring.position.set(center.x, center.y + 0.1, center.z);
        ring.scale.set(width * 0.72, depth * 0.72, 1);
        this.effectsGroup.add(ring);

        TweenLite.to(ring.scale, 0.55, {
            x: width * 1.45,
            y: depth * 1.45,
            ease: Power2.easeOut
        });
        TweenLite.to(ringMat, 0.55, {
            opacity: 0,
            ease: Power2.easeOut,
            onComplete: () => this.effectsGroup.remove(ring)
        });
    }

    popScore() {
        this.scoreContainer.classList.add('pop');
        setTimeout(() => this.scoreContainer.classList.remove('pop'), 180);
    }

    placeBlock() {
        let currentBlock = this.blocks[this.blocks.length - 1];
        let newBlocks = currentBlock.place();
        this.newBlocks.remove(currentBlock.mesh);
        if (newBlocks.placed) {
            this.placedBlocks.add(newBlocks.placed);
            this.popScore();
            if (newBlocks.bonus) {
                this.spawnShockwave(newBlocks.placedCenter, newBlocks.width, newBlocks.depth);
                this.spawnParticles(newBlocks.placedCenter, newBlocks.color, 16);
            } else {
                this.spawnParticles(newBlocks.placedCenter, newBlocks.color, 8);
            }
        }
        if (newBlocks.chopped) {
            this.choppedBlocks.add(newBlocks.chopped);
            let positionParams = { y: '-=30', ease: Power1.easeIn, onComplete: () => this.choppedBlocks.remove(newBlocks.chopped) };
            let rotateRandomness = 10;
            let rotationParams = {
                delay: 0.05,
                x: newBlocks.plane == 'z' ? ((Math.random() * rotateRandomness) - (rotateRandomness / 2)) : 0.1,
                z: newBlocks.plane == 'x' ? ((Math.random() * rotateRandomness) - (rotateRandomness / 2)) : 0.1,
                y: Math.random() * 0.1,
            };
            if (newBlocks.chopped.position[newBlocks.plane] > newBlocks.placed.position[newBlocks.plane]) {
                positionParams[newBlocks.plane] = '+=' + (40 * Math.abs(newBlocks.direction));
            } else {
                positionParams[newBlocks.plane] = '-=' + (40 * Math.abs(newBlocks.direction));
            }
            TweenLite.to(newBlocks.chopped.position, 1, positionParams);
            TweenLite.to(newBlocks.chopped.rotation, 1, rotationParams);
        }
        this.addBlock();
    }

    addBlock() {
        let lastBlock = this.blocks[this.blocks.length - 1];
        if (lastBlock && lastBlock.state == lastBlock.STATES.MISSED) {
            return this.endGame();
        }
        this.scoreContainer.innerHTML = String(this.blocks.length - 1);
        let newKidOnTheBlock = new Block(lastBlock, this.isNeon);
        this.newBlocks.add(newKidOnTheBlock.mesh);
        this.blocks.push(newKidOnTheBlock);
        this.stage.setCamera(this.blocks.length * 2);
        if (this.blocks.length >= 5)
            this.instructions.classList.add('hide');
    }

    endGame() {
        this.updateState(this.STATES.ENDED);
        this.stage.setZoom(42, 0.7);
    }

    tick() {
        this.blocks[this.blocks.length - 1].tick();
        this.stage.render();
        requestAnimationFrame(() => { this.tick(); });
    }
}

let game = new Game();
