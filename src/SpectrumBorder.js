import * as THREE from 'three';

export class SpectrumBorder {
    constructor(camera) {
        this.camera = camera;

        // Create a fullscreen quad attached to the camera
        // We use a plane that fills the view at a specific depth
        // For a perspective camera, we need to calculate the size based on FOV and depth

        const dist = 1.0; // Distance from camera (near plane is usually 0.1)
        const vFOV = THREE.MathUtils.degToRad(camera.fov);
        const height = 2 * Math.tan(vFOV / 2) * dist;
        const width = height * camera.aspect;

        const geometry = new THREE.PlaneGeometry(width, height);

        // Data Texture for Waveform
        this.waveData = new Float32Array(256);
        this.waveTexture = new THREE.DataTexture(
            this.waveData,
            256,
            1,
            THREE.RedFormat,
            THREE.FloatType
        );
        this.waveTexture.needsUpdate = true;

        const vertexShader = `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `;

        const fragmentShader = `
            varying vec2 vUv;
            uniform float uTime;
            uniform float uBass;
            uniform float uHigh;
            uniform sampler2D uWaveform;
            
            // HSL to RGB helper
            vec3 hsl2rgb(vec3 c) {
                vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
                return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
            }

            void main() {
                // Calculate distance from center (0.5, 0.5)
                vec2 center = vUv - 0.5;
                
                // Calculate distance from edge (box distance)
                vec2 dist = abs(center);
                float edgeDist = max(dist.x, dist.y); // 0 at center, 0.5 at edge
                
                // Sample waveform
                // Map UV perimeter to waveform index
                float angle = atan(center.y, center.x);
                float waveIndex = fract(angle / 6.28318 + uTime * 0.1);
                float waveVal = texture2D(uWaveform, vec2(waveIndex, 0.0)).r;
                
                // Border Thickness Logic
                // Base thickness + Audio reaction
                float thickness = 0.45; // Starts near edge (0.5)
                thickness -= abs(waveVal) * (0.05 + uBass * 0.1); // Grow inwards on beat
                
                // Soft edge
                float border = smoothstep(thickness, thickness + 0.02, edgeDist);
                
                // Color Logic
                float hue = uTime * 0.2 + edgeDist + uBass;
                vec3 color = hsl2rgb(vec3(fract(hue), 1.0, 0.6));
                
                // Add "Electric" sparks
                float spark = step(0.98, fract(angle * 10.0 + uTime * 5.0));
                color += vec3(1.0) * spark * uHigh;
                
                // Final alpha
                // Only show border
                float alpha = border;
                
                gl_FragColor = vec4(color, alpha);
            }
        `;

        this.uniforms = {
            uTime: { value: 0 },
            uBass: { value: 0 },
            uHigh: { value: 0 },
            uWaveform: { value: this.waveTexture }
        };

        const material = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: vertexShader,
            fragmentShader: fragmentShader,
            transparent: true,
            depthTest: false, // Always on top
            depthWrite: false
        });

        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.z = -dist; // In front of camera

        // Add to camera so it stays fixed
        camera.add(this.mesh);
    }

    update(time, audioData) {
        this.uniforms.uTime.value = time;
        this.uniforms.uBass.value = audioData.bass;
        this.uniforms.uHigh.value = audioData.high;

        if (audioData.waveform) {
            for (let i = 0; i < 256; i++) {
                this.waveData[i] = audioData.waveform[i];
            }
            this.waveTexture.needsUpdate = true;
        }
    }
}
