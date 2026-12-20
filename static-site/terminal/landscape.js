// A small perspective renderer. Coordinates are in board units, Y is up.
// Each block is one solid mesh with its own procedural window pattern.
const districts = [
    ['Mainframe', 'Provenance', 0, 0, '#4af7ff', ['Provenance', 'Emulator Content Server']],
    ['Twin reactors', 'iCube + iFly', -5, -4, '#ba9dff', ['iCube', 'iFly']],
    ['Cartridge row', 'Atari Jaguar', 1, -6, '#ff8675', ['Virtual Jaguar', 'Jaguar 240p Test Suite']],
    [
        'Vault',
        'Storage drivers',
        6,
        -2,
        '#ffca65',
        ['DriveManager', 'Drobo DriverKit', 'USBSmart', 'DriveLink'],
    ],
    ['Exchange', 'Career', 5, 4, '#70ffa8', [], ['Wayfair · Cameo · News Corp', '/#experience']],
    ['Archive', 'Patents', -1, 6, '#ff91d5', [], ['Research and recognition', '/#press']],
    [
        'Sublevel',
        'MIDI lab',
        -6,
        2,
        '#75adff',
        ['BassStationIIMaxForLive', 'Hawk800_Max4Live', 'Max4Live'],
    ],
];
const vertex = `
attribute vec3 pos, tint;
attribute vec2 uv;
uniform vec4 view;
uniform vec3 lens;
varying vec3 tone;
varying vec2 tile;
varying float dist;
void main(){
    float x=pos.x-view.z, z=pos.z-view.w;
    float depth=x*view.x+z*view.y;
    float h=pos.y-1.6;
    float w=lens.x-depth*.8660254-h*.5;
    gl_Position=vec4((x*view.y-z*view.x)*lens.y,(h*.8660254-depth*.5)*lens.z+w*.055,w*.995-.5,w);
    tone=tint;
    tile=uv;
    dist=w;
}`;
const fragment = `
precision highp float;
varying vec3 tone;
varying vec2 tile;
varying float dist;
uniform float tick;
void main(){
    vec3 c=tone;
    if(tile.x>=0.){
        vec2 p=tile*vec2(8.,12.);
        vec2 f=fract(p);
        float seed=fract(sin(dot(floor(p),vec2(12.98,78.23)))*4375.5);
        float lit=step(.64,seed)*step(.27,f.x)*step(.50,f.y);
        float band=step(.95,fract(p.y*.14-tick*.11));
        c=vec3(.012,.025,.07)+tone*(.10+lit*(.16+.5*seed)+band*.28);
    }
    gl_FragColor=vec4(mix(c,vec3(.024,.057,.12),smoothstep(26.,52.,dist)),1.);
}`;

function renderer(canvas, signal) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, code] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
    ]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [name, size, offset] of [
        ['pos', 3, 0],
        ['tint', 3, 3],
        ['uv', 2, 6],
    ]) {
        const loc = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, offset * 4);
    }
    const uniform = (n) => gl.getUniformLocation(program, n);
    const view = uniform('view'),
        lens = uniform('lens'),
        tick = uniform('tick');
    let count;
    signal.addEventListener('abort', () => {
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
    });
    return {
        upload(values) {
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
            count = values.length / 8;
        },
        draw(s, c, x, z, d, fx, fy, t) {
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clearColor(0.012, 0.025, 0.07, 1);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniform4f(view, s, c, x, z);
            gl.uniform3f(lens, d, fx, fy);
            gl.uniform1f(tick, t);
            gl.drawArrays(gl.TRIANGLES, 0, count);
        },
    };
}

export function landscape({ stage, node, btn, go, on, animate, signal, reduced }) {
    const canvas = node('canvas', 'ah-bg'),
        overlay = node('canvas', 'ah-bg');
    stage.append(canvas, overlay);
    let gl;
    try {
        gl = renderer(canvas, signal);
    } catch {
        canvas.hidden = true;
    }
    const g = overlay.getContext('2d');
    const title = node('div', 'ah-city-title');
    const caption = node('small', '', '28.8 KBPS   /   INITIALIZING');
    title.append(
        caption,
        node('h2', '', 'Silicon boroughs'),
        node('p', '', 'Drag to orbit  /  Keys 1–7 to fly'),
    );
    const info = node('div', 'ah-info');
    const controls = node('div', 'ah-flight');
    let selected = 0,
        orbit = !reduced,
        angle = 0.37,
        tx = 0,
        tz = 0,
        cx = 0,
        cz = 0,
        distance = 24,
        target = 24;
    let touring = false,
        tourTime = 0;
    const tour = btn('Tour', () => {
        setTour(!touring);
        if (touring) choose(selected, true);
    });
    function setTour(enabled) {
        touring = enabled;
        tourTime = 0;
        tour.textContent = enabled ? 'Stop' : 'Tour';
        tour.setAttribute('aria-pressed', String(enabled));
    }
    setTour(false);
    const fly = btn(orbit ? 'Pause' : 'Orbit', () => {
        orbit = !orbit;
        fly.textContent = orbit ? 'Pause' : 'Orbit';
    });
    controls.append(
        btn('←', () => choose(selected - 1)),
        fly,
        btn('→', () => choose(selected + 1)),
        btn('Map', () => {
            setTour(false);
            tx = tz = 0;
            target = 24;
        }),
        tour,
        btn('π', () => go('pi')),
    );
    controls.firstChild.setAttribute('aria-label', 'Previous district');
    controls.children[2].setAttribute('aria-label', 'Next district');
    stage.append(title, info, controls);
    const markers = districts.map(([label, , , , color], i) => {
        const b = btn(String(i + 1).padStart(2, '0'), () => choose(i), 'ah-marker');
        b.style.setProperty('--tone', color);
        b.title = label;
        b.setAttribute('aria-label', label);
        stage.append(b);
        return b;
    });
    let projects = [],
        heights = [],
        traffic = [];
    const repos = (i) => projects.filter((p) => districts[i][5].includes(p.name));
    const stars = (i) => repos(i).reduce((n, p) => n + (p.stars || 0), 0);
    function describe() {
        const [name, tag, , , color, , fallback] = districts[selected];
        info.style.setProperty('--tone', color);
        const data = repos(selected);
        info.replaceChildren(
            node(
                'small',
                '',
                name.toUpperCase() + (data.length ? ' / ★ ' + stars(selected).toLocaleString() : ''),
            ),
            node('h3', '', tag),
        );
        for (const [text, url] of data.length
            ? data.map((p) => [p.name, 'https://github.com/' + p.repo])
            : [fallback || ['Browse projects', '/#projects']]) {
            const link = node('a', '', text + ' ↗');
            link.href = url;
            link.dataset.noRoute = '';
            info.append(link);
        }
        markers.forEach((m, i) => m.setAttribute('aria-pressed', i === selected));
    }
    on(stage, 'keydown', (e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (/^[1-7]$/.test(e.key)) choose(Number(e.key) - 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            choose(selected + (e.key === 'ArrowLeft' ? -1 : 1));
        }
    });
    function choose(index, automatic = false) {
        if (!automatic) setTour(false);
        selected = (index + districts.length) % districts.length;
        tx = districts[selected][2];
        tz = districts[selected][3];
        target = 15;
        describe();
    }
    function build() {
        const mesh = [];
        const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
        function quad(a, b, c, d, tint, width, height) {
            const points = [a, b, c, d];
            const uv = width
                ? [
                      [0, 0],
                      [width, 0],
                      [width, height],
                      [0, height],
                  ]
                : Array(4).fill([-1, -1]);
            for (const i of [0, 1, 2, 0, 2, 3]) mesh.push(...points[i], ...tint, ...uv[i]);
        }
        function slab(x, y, z, w, h, tint) {
            quad([x - w, y, z - h], [x + w, y, z - h], [x + w, y, z + h], [x - w, y, z + h], tint);
        }
        function tower(x, z, w, h, color, base = 0) {
            const ring = [
                [-w, -w],
                [w, -w],
                [w, w],
                [-w, w],
            ].map(([a, b]) => [x + a, base, z + b]);
            for (let i = 0; i < 4; i++) {
                const a = ring[i],
                    b = ring[(i + 1) % 4];
                const high = (p, y) => [p[0], y, p[2]];
                quad(
                    a,
                    b,
                    high(b, h),
                    high(a, h),
                    color.map((v) => v * (i % 2 ? 0.6 : 1)),
                    2 * w,
                    h - base,
                );
                quad(high(a, h - 0.045), high(b, h - 0.045), high(b, h), high(a, h), color);
            }
            slab(
                x,
                h,
                z,
                w,
                w,
                color.map((v) => v * 0.37),
            );
            slab(x, h + 0.005, z, w * 0.86, w * 0.86, [0.02, 0.055, 0.12]);
        }
        slab(0, -0.08, 0, 48, 48, [0.008, 0.022, 0.05]);
        let seed = 471;
        function random() {
            seed = (16807 * seed) % 2147483647;
            return seed / 2147483647;
        }
        for (let i = -32; i <= 32; i++) {
            const line = [0.04, 0.14, 0.22];
            slab(i, 0, 0, 0.009, 38, line);
            slab(0, 0, i, 38, 0.009, line);
            if (i % 3 === 0) {
                slab(i + 0.08, 0.01, 0, 0.012, 30, [0.08, 0.32, 0.4]);
                slab(0, 0.01, i + 0.08, 30, 0.012, [0.1, 0.21, 0.44]);
            }
            for (let j = -24; j <= 24; j++) {
                if (Math.hypot(i, j) < 9 || random() < 0.46 || i % 3 === 0 || j % 3 === 0) continue;
                tower(
                    i + 0.5,
                    j + 0.5,
                    0.18 + random() * 0.28,
                    0.18 + random() ** 3 * 2,
                    [0.055, 0.19, 0.36],
                );
            }
        }
        districts.forEach(([, , x, z, color], i) => {
            const tint = rgb(color);
            heights[i] = 2.25 + Math.log10(1 + stars(i)) * 0.92;
            const updated = Math.max(0, ...repos(i).map((p) => Date.parse(p.updated) || 0));
            traffic[i] = updated ? 1 + 4 / (1 + Math.max(0, Date.now() - updated) / 2592000000) : 1;
            tower(x, z, 1.56, 0.28, tint);
            for (let k = 0; k < 9; k++) {
                const dx = (k % 3) - 1,
                    dz = Math.floor(k / 3) - 1;
                if (i === 1 && dz === 0) continue;
                const height = k === 4 ? heights[i] : 0.5 + random() * 1.3;
                tower(x + dx, z + dz, k === 4 ? 0.57 : 0.34, height, tint, 0.28);
                if (k === 4) tower(x, z, 0.28, height + 0.28, tint, height);
            }
            // Different silhouettes for the bus, storage stacks, archive and synth.
            if (i === 0) {
                for (let level = 0; level < 4; level++)
                    tower(
                        x,
                        z,
                        0.43 - 0.09 * level,
                        heights[i] + 0.22 * (level + 1),
                        tint,
                        heights[i] + 0.22 * level,
                    );
            }
            if (i === 2 || i === 3) {
                for (let level = 1; level < 6; level++) {
                    const y = (heights[i] * level) / 6;
                    slab(x, y, z, i === 2 ? 1.12 : 0.77, 0.76, tint);
                    slab(x, y + 0.055, z, i === 2 ? 1.12 : 0.77, 0.76, [0.04, 0.06, 0.12]);
                }
            }
            if (i === 5 || i === 6) {
                for (let k = -3; k <= 3; k++)
                    tower(
                        x + k * 0.39,
                        z + 1.25,
                        0.155,
                        0.6 + (i === 5 ? 3 - Math.abs(k) : Math.abs(Math.sin(k * 1.35)) * 2.2),
                        tint,
                        0.28,
                    );
            }
            if (i === 1)
                for (const offset of [-0.58, 0.58]) tower(x + offset, z, 0.44, heights[i], tint, 0.28);
        });
        gl?.upload(mesh);
        describe();
    }
    build();
    fetch('/catalog/repositories.json', { signal })
        .then((r) => r.json())
        .then((data) => {
            if (signal.aborted) return;
            projects = data.projects;
            build();
            caption.textContent = 'REPOSITORY MAP   /   ' + data.date;
        })
        .catch(() => {
            caption.textContent = 'OFFLINE MAP';
        });
    let width,
        height,
        drag,
        hits = [];
    on(overlay, 'pointerdown', (e) => {
        setTour(false);
        drag = { x: e.clientX, y: e.clientY, start: angle };
        overlay.setPointerCapture(e.pointerId);
    });
    on(overlay, 'pointerup', (e) => {
        if (!drag || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) return;
        const hit = hits
            .filter(
                (h) => Math.abs(h.x - e.offsetX) < h.r && e.offsetY >= h.top && e.offsetY <= h.bottom,
            )
            .sort((a, b) => b.bottom - a.bottom)[0];
        if (hit) choose(hit.i);
    });
    on(overlay, 'pointermove', (e) => {
        if (drag == null) return;
        angle = drag.start + (e.clientX - drag.x) * 0.009;
    });
    on(overlay, 'lostpointercapture', () => {
        drag = null;
    });
    on(overlay, 'pointercancel', () => {
        drag = null;
    });
    on(canvas, 'webglcontextlost', () => {
        canvas.hidden = true;
    });
    let lastFrame = -1;
    animate((time, dt) => {
        if (time - lastFrame < 1 / 40) return;
        dt = lastFrame < 0 ? 0 : time - lastFrame;
        lastFrame = time;
        if (width !== stage.clientWidth || height !== stage.clientHeight) {
            width = stage.clientWidth;
            height = stage.clientHeight;
            const ratio = Math.min(1.6, devicePixelRatio);
            for (const c of [canvas, overlay]) {
                c.width = width * ratio;
                c.height = height * ratio;
            }
            g.setTransform(ratio, 0, 0, ratio, 0, 0);
        }
        if (!height || !width) return;
        if (touring && !info.matches(':hover, :focus-within')) {
            tourTime += dt;
            if (tourTime >= 6) {
                tourTime = 0;
                choose(selected + 1, true);
            }
        }
        if (orbit && drag == null) angle += dt * 0.095;
        const speed = reduced ? 1 : 1 - Math.exp(-dt * 4);
        cx += (tx - cx) * speed;
        cz += (tz - cz) * speed;
        distance += (target - distance) * speed;
        const s = Math.sin(angle),
            c = Math.cos(angle),
            f = Math.min(width * 1.02, height * 1.15);
        const project = (x, y, z) => {
            const d = (x - cx) * s + (z - cz) * c,
                h = y - 1.6,
                w = distance - d * 0.8660254 - h * 0.5;
            return [
                width / 2 + (f * ((x - cx) * c - (z - cz) * s)) / w,
                height * 0.4725 - (f * (h * 0.8660254 - d * 0.5)) / w,
            ];
        };
        gl?.draw(s, c, cx, cz, distance, (2 * f) / width, (2 * f) / height, reduced ? 0 : time);
        g.clearRect(0, 0, width, height);
        if (!gl || canvas.hidden) {
            g.fillStyle = '#051323';
            g.fillRect(0, 0, width, height);
            g.strokeStyle = '#14354a';
            g.beginPath();
            for (let i = -10; i <= 10; i++) {
                g.moveTo(...project(i, 0, -10));
                g.lineTo(...project(i, 0, 10));
                g.moveTo(...project(-10, 0, i));
                g.lineTo(...project(10, 0, i));
            }
            g.stroke();
        }
        // A faint horizon glow and LEDs mark the top of each tower.
        const glow = g.createLinearGradient(0, 0, 0, height * 0.38);
        glow.addColorStop(0, '#060d2100');
        glow.addColorStop(0.49, '#0653a22b');
        glow.addColorStop(1, '#06162500');
        g.fillStyle = glow;
        g.fillRect(0, 0, width, height * 0.38);
        // Project the packet path in world space so its arc follows the camera.
        const home = selected || 1;
        const [, , x2, z2, accent] = districts[home];
        const hop = (t) =>
            project(
                x2 * t,
                0.45 + heights[0] * (1 - t) + heights[home] * t + 1.3 * Math.sin(t * Math.PI),
                z2 * t,
            );
        g.save();
        g.lineWidth = 1.5;
        g.strokeStyle = accent + 'a0';
        g.setLineDash([4, 5]);
        g.beginPath();
        for (let i = 0; i <= 48; i++) g.lineTo(...hop(i / 48));
        g.stroke();
        g.shadowBlur = 12;
        g.shadowColor = accent;
        for (let i = 0; i < 12; i++) {
            const t = (1 + (reduced ? 0.61 : time * 0.28) - i * 0.006) % 1;
            const [x, y] = hop(t);
            g.globalAlpha = 1 - i / 12;
            g.fillStyle = i ? '#9bfbff' : 'white';
            g.fillRect(x - 2, y - 2, 4, 4);
        }
        g.restore();
        const labels = [];
        hits = [];
        districts.forEach(([, , x, z, color], i) => {
            const [a, b] = project(x, heights[i] + 0.5, z);
            const [u, v] = project(x, 0.3, z);
            if (i === selected) {
                g.strokeStyle = color;
                g.beginPath();
                for (let k = 0; k <= 64; k++) {
                    const phase = (k * Math.PI) / 32;
                    g.lineTo(...project(x + 2.35 * Math.cos(phase), 0.33, z + 2.35 * Math.sin(phase)));
                }
                g.stroke();
            }
            const center = project(0, 0.3, 0);
            g.strokeStyle = color + '55';
            g.beginPath();
            g.moveTo(...center);
            g.lineTo(u, v);
            g.stroke();
            g.fillStyle = color;
            if (!gl || canvas.hidden) g.fillRect(a - 5, b, 10, v - b);
            for (let j = 0; j < traffic[i]; j++) {
                const q = ((reduced ? 0 : time * 0.22) + j / Math.ceil(traffic[i])) % 1;
                g.fillRect(center[0] + q * (u - center[0]), center[1] + q * (v - center[1]), 3, 3);
            }
            const halo = g.createRadialGradient(a, b, 1, a, b, 52);
            halo.addColorStop(0, color + '48');
            halo.addColorStop(1, color + '00');
            g.fillStyle = halo;
            g.fillRect(a - 52, b - 52, 104, 104);
            hits.push({ i, x: (a + u) / 2, top: b, bottom: v + 7, r: (f / distance) * 0.92 });
            const left = Math.min(width - 22, Math.max(22, a));
            let top = Math.max(45, b);
            // Separate markers when two towers line up along the view ray.
            while (labels.some(([x, y]) => Math.abs(left - x) < 40 && Math.abs(top - y) < 36)) top += 38;
            labels.push([left, top]);
            if (Math.abs(top - b) > 4) {
                g.beginPath();
                g.moveTo(a, b);
                g.lineTo(left, top);
                g.stroke();
            }
            markers[i].style.transform = 'translate(-50%,-100%) translate(' + left + 'px,' + top + 'px)';
        });
    }, true);
}
