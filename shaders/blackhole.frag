#version 330 core

in vec2 screenUv;

uniform float screenWidth;
uniform float screenHeight;
uniform float schwarzschildRadius;
uniform vec3 cameraPosition;
uniform float fieldOfViewDegrees;
uniform float elapsedTimeSeconds;

out vec4 FragColor;

const float PI = 3.14159265358979323846;
const float TWO_PI = 2.0 * PI;
const float PHI_STEP = 0.035;
const int MAX_STEPS = 480;
const float DISK_INNER_RADIUS_RS = 3.0;
const float DISK_OUTER_RADIUS_RS = 9.0;

float acceleration(float u, float rs) {
    return -u + 1.5 * rs * u * u;
}

void rk4Step(inout float u, inout float v, float rs, float h) {
    float k1u = v;
    float k1v = acceleration(u, rs);

    float k2u = v + 0.5 * h * k1v;
    float k2v = acceleration(u + 0.5 * h * k1u, rs);

    float k3u = v + 0.5 * h * k2v;
    float k3v = acceleration(u + 0.5 * h * k2u, rs);

    float k4u = v + h * k3v;
    float k4v = acceleration(u + h * k3u, rs);

    u += h / 6.0 * (k1u + 2.0 * k2u + 2.0 * k3u + k4u);
    v += h / 6.0 * (k1v + 2.0 * k2v + 2.0 * k3v + k4v);
}

float hash21(vec2 value) {
    value = fract(value * vec2(123.34, 456.21));
    value += dot(value, value + 45.32);
    return fract(value.x * value.y);
}

float noise21(vec2 value) {
    vec2 cell = floor(value);
    vec2 local = fract(value);
    local = local * local * (3.0 - 2.0 * local);

    float bottomLeft = hash21(cell);
    float bottomRight = hash21(cell + vec2(1.0, 0.0));
    float topLeft = hash21(cell + vec2(0.0, 1.0));
    float topRight = hash21(cell + vec2(1.0, 1.0));

    return mix(
        mix(bottomLeft, bottomRight, local.x),
        mix(topLeft, topRight, local.x),
        local.y
    );
}

// Distances are in r_s, coordinate times in r_s / c.
const float TIME_SCALE = 2.4;

float orbitalRate(float r) {
    return inversesqrt(2.0 * r * r * r);
}

// Two overlapping lifetimes keep differential rotation from stretching
// a single noise field into arbitrarily fine stripes after a long run.
vec2 orbit(vec2 p, float angle) {
    return mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * p;
}

float filaments(vec2 flow, float r) {
    float eddy = noise21(flow * 1.45);
    float warp = r + 0.125 * (eddy - 0.5) + 0.04 * noise21(flow * 3.2);
    float bands = noise21(vec2(warp * 4.7, flow.x * 0.65));
    float strands = noise21(vec2(warp * 10.0, flow.y * 1.65));
    float grain = noise21(flow * 11.0);
    return 0.39 * eddy + 0.31 * bands + 0.18 * strands + 0.12 * grain;
}

float diskPattern(vec2 p, float r, float time) {
    float phase = fract(time / 32.0);
    float ageA = phase - 0.5;
    float ageB = fract(phase + 0.5) - 0.5;
    float shear = 32.0 * (orbitalRate(r) - 0.055);
    float a = filaments(orbit(p, 0.055 * time + shear * ageA), r);
    float b = filaments(orbit(p, 0.055 * time + shear * ageB + 2.4), r);
    return mix(a, b, smoothstep(0.0, 0.5, abs(ageA)));
}

// Frequency ratio for a circular emitter and a static camera.
// axialImpact is L_y/E for the photon travelling *towards* the observer.
float frequencyShift(float r, float axialImpact, float observerLapse) {
    return sqrt(1.0 - 1.5 / r) / (observerLapse * (1.0 - orbitalRate(r) * axialImpact));
}

struct Ray {
    float axialImpact;
    float observerLapse;
    float time;
};

// gas.rgb stores emitted light, gas.a is the remaining transmittance.
void integrateHaze(vec3 start, vec3 end, Ray ray, inout vec4 gas) {
    vec3 p = 0.5 * (start + end);
    float r = length(p.xz);
    if (r < 2.55 || r > 10.0 || abs(p.y) > 2.0) return;

    float envelope = smoothstep(2.55, 3.6, r) * (1.0 - smoothstep(7.4, 10.0, r));
    vec2 flow = orbit(p.xz, 0.055 * ray.time);
    float eddy = noise21(flow * 0.95 + p.y * vec2(0.7, -1.5));
    float wisp = noise21(flow * 2.3 + vec2(eddy, 3.2 * p.y));
    float height = abs(p.y) / (0.075 + 0.012 * r);
    float core = exp(-height * height);
    float veil = exp(-height * (1.10 - 0.45 * eddy - 0.22 * wisp));
    float density = envelope * (0.68 * core + 0.32 * veil) *
                    (0.15 + 2.0 * eddy * wisp) * (1.0 - smoothstep(1.6, 2.0, abs(p.y)));
    float opacity = 1.0 - exp(-0.19 * density * length(end - start));
    vec3 glow = mix(vec3(1.0, 0.48, 0.18), vec3(0.37, 0.097, 0.032),
                    smoothstep(3.0, 9.5, r));
    float shift = frequencyShift(max(r, DISK_INNER_RADIUS_RS), ray.axialImpact, ray.observerLapse);
    gas.rgb += gas.a * opacity * glow * shift * shift * shift;
    gas.a *= 1.0 - opacity;
}

// Cells follow latitude, with fewer stars per row near the poles.
vec3 stars(vec2 uv, float rows, float probability) {
    float row = floor(uv.y * rows);
    float columns = max(1.0, floor(2.0 * rows * sin(PI * (row + 0.5) / rows)));
    vec2 grid = vec2(uv.x * columns, uv.y * rows);
    vec2 cell = floor(grid);
    float seed = hash21(cell);
    if (seed >= probability) return vec3(0.0);

    vec2 center = 0.25 + 0.5 * vec2(hash21(cell + 17.0), hash21(cell + 39.0));
    vec2 delta = fract(grid) - center;
    float power = pow(1.0 - seed / probability, 6.0);
    float d2 = dot(delta, delta);
    float profile = exp(-d2 / (0.004 + 0.006 * power)) + 0.025 * power * exp(-30.0 * d2);
    vec3 tint = mix(vec3(0.53, 0.72, 1.0), vec3(1.0, 0.74, 0.48), hash21(cell - 9.0));
    return tint * profile * (0.07 + 2.5 * power);
}

float cloudNoise(vec2 p) {
    float value = 0.0;
    float weight = 0.5;
    for (int octave = 0; octave < 6; ++octave) {
        value += weight * noise21(p);
        p = mat2(1.6, 1.25, -1.25, 1.6) * p + 7.3;
        weight *= 0.5;
    }
    return value;
}

vec3 proceduralSky(vec3 direction) {
    vec2 uv = vec2(atan(direction.z, direction.x) / TWO_PI,
                   asin(clamp(direction.y, -1.0, 1.0)) / PI) + 0.5;
    vec3 normal = normalize(vec3(0.5, 0.83, -0.10));
    float latitude = dot(direction, normal);
    vec2 plane = vec2(dot(direction, normalize(cross(normal, vec3(0, 0, 1)))),
                      latitude);
    vec2 p = plane * vec2(5.5, 13.0) + direction.z * vec2(1.5, 0.9);
    float cloud = cloudNoise(p);
    float dust = cloudNoise(2.8 * p + cloud * 3.0);
    float band = exp(-abs(latitude + 0.12 * (cloud - 0.5)) * 10.0);
    float lane = smoothstep(0.0, 0.055, abs(latitude + 0.14 * (dust - 0.5)));
    vec3 color = vec3(0.00024, 0.00050, 0.00125);
    color += mix(vec3(0.003, 0.009, 0.024), vec3(0.034, 0.037, 0.048), dust)
        * band * cloud * cloud * (0.18 + lane);
    color += stars(uv, 260.0, 0.009) + stars(uv, 570.0, 0.035 + 0.07 * band) * 0.28;
    return color;
}

// Sample Planck radiance at 650, 550 and 450 nm, white-balanced at 7400 K.
// The observed temperature includes the frequency shift, so no additional
// Doppler brightness multiplier is needed.
vec3 thermalLight(float kelvin) {
    const vec3 hck = vec3(22135.0, 26160.0, 31973.0);
    return (exp(hck / 7400.0) - 1.0) / (exp(hck / max(kelvin, 600.0)) - 1.0);
}

vec3 accretionDisk(vec2 position, Ray ray) {
    float r = length(position);
    float x = min(DISK_INNER_RADIUS_RS / r, 1.0);
    // Thin disk with zero torque at the inner edge. Peak at 49/36 r_in.
    float flux = x * x * x * (1.0 - sqrt(x)) / 0.056653;
    float textureFlux = exp2(4.6 * (diskPattern(position, r, ray.time) - 0.5));
    // Fade the supply of hot gas toward the finite outer edge of the model.
    float taper = 1.0 - 0.77 * smoothstep(5.5, DISK_OUTER_RADIUS_RS + 0.4, r);
    float temperature = 4800.0 * pow(flux * textureFlux * taper, 0.25);
    float shift = frequencyShift(r, ray.axialImpact, ray.observerLapse);
    return 10.0 * thermalLight(temperature * shift);
}

vec3 traceGeodesic(vec3 rayDirection, float rs) {
    float cameraRadius = length(cameraPosition);
    vec3 radial = cameraPosition / cameraRadius;
    float radialComponent = dot(rayDirection, radial);
    vec3 tangent = rayDirection - radialComponent * radial;
    float tangentialComponent = length(tangent);
    vec4 gas = vec4(0.0, 0.0, 0.0, 1.0);

    float lapse = sqrt(1.0 - rs / cameraRadius);
    float impact = cameraRadius * tangentialComponent / (rs * lapse);
    float axialImpact = -cameraRadius * cross(radial, rayDirection).y / (rs * lapse);
    Ray ray = Ray(axialImpact, lapse, elapsedTimeSeconds * TIME_SCALE);

    // The central ray has no orbital angle. Sample its foreground gas directly.
    if (tangentialComponent < 0.00001) {
        float r = min(cameraRadius / rs, 11.0);
        for (; r > 2.5; r -= 0.25) {
            // Radial Schwarzschild light-travel time.
            ray.time = elapsedTimeSeconds * TIME_SCALE - (cameraRadius / rs - r)
                - log((cameraRadius / rs - 1.0) / (r - 1.0));
            integrateHaze(r * radial, (r - 0.25) * radial, ray, gas);
        }
        return gas.rgb;
    }

    tangent /= tangentialComponent;
    float u = 1.0 / cameraRadius;
    // Initial du/dphi for a static observer at cameraRadius.
    float v = -radialComponent * sqrt(1.0 - rs * u) * u / tangentialComponent;
    float phi = 0.0;
    vec3 previous = cameraPosition / rs;

    for (int step = 0; step < MAX_STEPS; ++step) {
        // Limit radial travel through the gas, even for near-radial rays.
        float du = max(0.0025, 0.28 * rs * rs * u * u) / rs;
        float h = min(PHI_STEP, du / max(abs(v), 1e-6));
        float previousU = u;
        rk4Step(u, v, rs, h);
        if (u <= 0.0) {
            float exitPhi = phi + h * previousU / (previousU - u);
            vec3 direction = normalize(cos(exitPhi) * radial + sin(exitPhi) * tangent);
            return gas.rgb + gas.a * proceduralSky(direction);
        }

        // Integrate dt/dphi = r^2 / (b (1 - 1/r)) to the emitting point.
        // Inside the photon sphere an inward ray cannot return to the disk.
        if (u * rs >= 2.0 / 3.0) break;
        float midR = 2.0 / (rs * (previousU + u));
        float travel = h * midR * midR / (impact * (1.0 - 1.0 / midR));
        float startTime = ray.time;
        ray.time -= 0.5 * travel;
        phi += h;
        vec3 current = (cos(phi) * radial + sin(phi) * tangent) / (rs * u);
        if ((previous.y > 0.0 && current.y <= 0.0) ||
            (previous.y < 0.0 && current.y >= 0.0)) {
            float fraction = previous.y / (previous.y - current.y);
            vec3 hit = mix(previous, current, fraction);
            float r = length(hit.xz);
            if (r >= DISK_INNER_RADIUS_RS && r <= DISK_OUTER_RADIUS_RS) {
                ray.time = startTime - travel * (0.5 * fraction);
                integrateHaze(previous, hit, ray, gas);
                float coverage = smoothstep(DISK_INNER_RADIUS_RS, DISK_INNER_RADIUS_RS + 0.12, r)
                    * (1.0 - smoothstep(DISK_OUTER_RADIUS_RS - 0.45, DISK_OUTER_RADIUS_RS, r));
                ray.time = startTime - travel * fraction;
                vec3 light = accretionDisk(hit.xz, ray);
                gas.rgb += gas.a * coverage * light;
                gas.a *= 1.0 - coverage;
                if (gas.a < 0.001) return gas.rgb;
                ray.time = startTime - 0.5 * travel * (fraction + 1.0);
                previous = hit;
            }
        }
        integrateHaze(previous, current, ray, gas);
        ray.time = startTime - travel;
        previous = current;
    }
    return gas.rgb;
}

void main() {
    vec2 ndc = screenUv * 2.0 - 1.0;
    float aspectRatio = screenWidth / screenHeight;
    ndc.x *= aspectRatio;

    vec3 forward = normalize(-cameraPosition);
    // OrbitCamera clamps pitch below the poles, so world up remains stable.
    vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
    vec3 up = normalize(cross(right, forward));

    float focalScale = tan(radians(fieldOfViewDegrees) * 0.5);
    vec3 rayDirection = normalize(
        forward +
        ndc.x * focalScale * right +
        ndc.y * focalScale * up
    );

    // Resolve subpixel images close to the critical impact parameter.
    float radius = length(cameraPosition);
    float criticalSin = 1.5 * sqrt(3.0) * schwarzschildRadius
        * sqrt(1.0 - schwarzschildRadius / radius) / radius;
    float criticalNdc = criticalSin / (focalScale * sqrt(1.0 - criticalSin * criticalSin));
    vec3 color = vec3(0.0);
    if (abs(length(ndc) - criticalNdc) < 5.0 / screenHeight) {
        const vec2 offsets[8] = vec2[8](
            vec2(1, -3), vec2(-1, 3), vec2(5, 1), vec2(-3, -5),
            vec2(-5, 5), vec2(-7, -1), vec2(3, 7), vec2(7, -7)
        );
        for (int i = 0; i < 8; ++i) {
            vec2 sampleNdc = ndc + offsets[i] / (8.0 * screenHeight);
            vec3 ray = normalize(forward + focalScale * (sampleNdc.x * right + sampleNdc.y * up));
            color += 0.125 * traceGeodesic(ray, schwarzschildRadius);
        }
    } else {
        color = traceGeodesic(rayDirection, schwarzschildRadius);
    }

    float vignette = 1.0 - 0.16 * dot(ndc, ndc);
    color *= max(vignette, 0.65);

    FragColor = vec4(color, 1.0);
}
