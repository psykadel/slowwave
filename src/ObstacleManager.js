
import * as THREE from 'three';

export class ObstacleManager {
    constructor(scene) {
        this.scene = scene;
        this.obstacles = [];
        this.spawnTimer = 0;
        this.speed = 0.5; // Base speed

        // Pool of geometries/materials for performance
        // Back to solid geometries for visibility ("thicker")
        this.geometries = [
            new THREE.BoxGeometry(1, 1, 1),
            new THREE.TetrahedronGeometry(0.8),
            new THREE.OctahedronGeometry(0.7),
            new THREE.IcosahedronGeometry(0.7)
        ];

        // Solid Neon Material (ULTRA HIGH emissive for prominence)
        // TRUE RED - unmissable
        this.material = new THREE.MeshStandardMaterial({
            color: 0xff0044, // True Red (not magenta)
            emissive: 0xff0044,
            emissiveIntensity: 4.0, // UNMISSABLE
            roughness: 0.1,
            metalness: 0.8
        });

        // TRUE BLUE - unmissable  
        this.materialAlt = new THREE.MeshStandardMaterial({
            color: 0x0088ff, // True Blue (not cyan)
            emissive: 0x0088ff,
            emissiveIntensity: 4.0, // UNMISSABLE
            roughness: 0.1,
            metalness: 0.8
        });
    }

    update(deltaTime, audioData, gameSpeed) {
        // Increment spawn timer
        this.spawnTimer += deltaTime;

        // Spawn logic handled by spawnObstacles method
        this.spawnObstacles(gameSpeed);

        // Move and cleanup obstacles
        for (let i = this.obstacles.length - 1; i >= 0; i--) {
            const obs = this.obstacles[i];

            // Move towards camera (positive Z)
            obs.mesh.position.z += (this.speed + gameSpeed) * 15 * deltaTime; // Faster movement

            // Rotate based on audio - Fast spin on high freq
            obs.mesh.rotation.x += deltaTime + audioData.bass * 0.5;
            obs.mesh.rotation.y += deltaTime + audioData.high * 2.0;
            obs.mesh.rotation.z += deltaTime * 0.5;

            // Pulse size with bass - Relative to base scale
            // Base scale is 0.3, pulse adds up to 50%
            const currentBase = obs.mesh.userData.baseScale || 0.3;
            const scale = currentBase * (1 + audioData.bass * 0.8);
            obs.mesh.scale.set(scale, scale, scale);

            // Remove if behind camera
            if (obs.mesh.position.z > 5) {
                this.scene.remove(obs.mesh);
                this.obstacles.splice(i, 1);
            }
        }
    }

    spawnObstacles(speed) {
        // Increased spawn rate for more challenge
        const spawnInterval = 0.6; // Reduced from 0.7 for more obstacles

        if (this.spawnTimer >= spawnInterval) {
            this.spawnTimer = 0;

            // MORE obstacles per wave for higher difficulty
            const obstaclesPerWave = Math.floor(4 + Math.random() * 3); // 4-6 obstacles (was 3-5)

            for (let i = 0; i < obstaclesPerWave; i++) {
                const angle = (Math.PI * 2 / obstaclesPerWave) * i + Math.random() * 0.4;

                // TIGHTER safe zone for harder gameplay, center (0,0) still safe
                const minRadius = 2.0; // Reduced from 2.5 - brings obstacles 20% closer
                const maxRadius = 5.0; // Outer boundary - dense coverage
                const radius = minRadius + Math.random() * (maxRadius - minRadius);

                this.spawnObstacleAt(angle, radius);
            }
        }
    }

    spawnObstacleAt(angle, radius) {
        const geometry = this.geometries[Math.floor(Math.random() * this.geometries.length)];

        // Randomly choose Cyan or Magenta
        // Blue (Cyan-ish) = High Points, Red = Medium Points
        const isBlue = Math.random() > 0.5;
        const material = isBlue ? this.materialAlt : this.material;
        const type = isBlue ? 'blue' : 'red';
        const points = isBlue ? 100 : 50;

        // Use Mesh for solid "thick" look
        const mesh = new THREE.Mesh(geometry, material);

        mesh.position.z = -100; // Spawn further back
        mesh.position.x = Math.cos(angle) * radius;
        mesh.position.y = Math.sin(angle) * radius;

        // Larger obstacles for clearer "dodge" gameplay
        const baseScale = 0.4; // Increased from 0.3
        mesh.scale.set(baseScale, baseScale, baseScale);
        mesh.userData.baseScale = baseScale;

        // Add to scene and list
        this.scene.add(mesh);
        this.obstacles.push({ mesh, active: true, type, points });
    }

    checkCollision(playerMesh, hitRadius = 1.0) {
        // PRECISE COLLISION: hitRadius defaults to 1.0 (exact geometric collision)
        // Get player's world position (accounting for scale and group hierarchy)
        const playerPos = new THREE.Vector3();
        playerMesh.getWorldPosition(playerPos);

        // Check distance to each obstacle
        for (const obs of this.obstacles) {
            if (!obs.active) continue;

            const obsPos = new THREE.Vector3();
            obs.mesh.getWorldPosition(obsPos);

            // Z-axis filtering: Only check obstacles near player depth (within ±3 units)
            const zDistance = Math.abs(obsPos.z - playerPos.z);
            if (zDistance > 3) {
                continue; // Skip obstacles too far forward or behind
            }

            // Calculate distance between player core and obstacle
            const distance = playerPos.distanceTo(obsPos);

            // Collision if distance is less than combined radii
            const playerRadius = 0.3;
            const obstacleRadius = obs.mesh.userData.baseScale || 0.3;
            const collisionThreshold = (playerRadius + obstacleRadius) * hitRadius;

            if (distance < collisionThreshold) {
                // Return the actual obstacle object so we can process it
                return obs;
            }
        }
        return null;
    }

    removeObstacle(obstacle) {
        if (!obstacle) return;

        // Mark as inactive immediately so we don't hit it again
        obstacle.active = false;

        // Remove visual mesh
        this.scene.remove(obstacle.mesh);

        // Remove from array
        const index = this.obstacles.indexOf(obstacle);
        if (index > -1) {
            this.obstacles.splice(index, 1);
        }
    }

    reset() {
        for (const obs of this.obstacles) {
            this.scene.remove(obs.mesh);
        }
        this.obstacles = [];
        this.spawnTimer = 0;
    }
}
