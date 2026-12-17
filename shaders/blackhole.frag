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

// Distort the gas in its own orbital plane so the wisps follow the disk.
vec2 flowCoordinates(vec2 p, float speed) {
    float a = speed * elapsedTimeSeconds;
    return mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
}

// gas.rgb stores emitted light, gas.a is the remaining transmittance.
void integrateHaze(vec3 start, vec3 end, inout vec4 gas) {
    vec3 p = 0.5 * (start + end); // in Schwarzschild radii
    float r = length(p.xz);
    if (r < 2.4 || r > 10.0 || abs(p.y) > 2.0) return;

    float envelope = smoothstep(2.4, 3.35, r) * (1.0 - smoothstep(7.4, 10.0, r));
    vec2 flow = flowCoordinates(p.xz, 0.12);
    float eddy = noise21(flow * 0.95 + p.y * vec2(0.7, -1.5));
    float wisp = noise21(flow * 2.3 + vec2(eddy, 3.2 * p.y));
    float height = abs(p.y) / (0.085 + 0.014 * r);
    // Keep a narrow bright core with a fainter, uneven atmosphere above it.
    float core = exp(-height * height);
    float veil = exp(-height * (1.10 - 0.45 * eddy - 0.22 * wisp));
    float density = envelope * (0.65 * core + 0.35 * veil) *
                    (0.15 + 2.0 * eddy * wisp) * (1.0 - smoothstep(1.6, 2.0, abs(p.y)));
    float opacity = 1.0 - exp(-0.17 * density * length(end - start));
    vec3 glow = mix(vec3(1.0, 0.45, 0.15), vec3(0.37, 0.097, 0.032),
                    smoothstep(3.0, 9.5, r));
    gas.rgb += gas.a * opacity * glow;
    gas.a *= 1.0 - opacity;
}

vec2 directionToSkyUv(vec3 direction) {
    float longitude = atan(direction.z, direction.x) / TWO_PI + 0.5;
    float latitude = asin(clamp(direction.y, -1.0, 1.0)) / PI + 0.5;
    return vec2(longitude, latitude);
}

vec3 proceduralSky(vec3 direction) {
    vec2 uv = directionToSkyUv(direction);

    float verticalGradient = 0.5 + 0.5 * direction.y;
    vec3 color = mix(
        vec3(0.0004, 0.00065, 0.0014),
        vec3(0.0016, 0.0024, 0.005),
        verticalGradient
    );

    vec3 galacticNormal = normalize(vec3(0.18, 0.92, 0.35));
    float galacticBand = pow(
        max(0.0, 1.0 - abs(dot(direction, galacticNormal))),
        9.0
    );
    float galacticCloud = noise21(uv * vec2(18.0, 9.0));
    color += galacticBand * mix(0.45, 1.25, galacticCloud) *
        vec3(0.005, 0.004, 0.008);

    vec2 starCoordinate = uv * vec2(720.0, 360.0);
    vec2 starCell = floor(starCoordinate);
    vec2 starLocal = fract(starCoordinate) - 0.5;
    float starSeed = hash21(starCell);
    float star = step(0.993, starSeed) *
                 (1.0 - smoothstep(0.0, 0.16, length(starLocal)));

    float starTemperature = hash21(starCell + 17.0);
    vec3 starColor = mix(
        vec3(0.55, 0.72, 1.0),
        vec3(1.0, 0.78, 0.48),
        starTemperature
    );
    color += star * starColor * mix(0.7, 2.2, starSeed);

    return color;
}

vec3 approximateBlackbody(float temperatureKelvin) {
    float temperature = clamp(
        (temperatureKelvin - 1200.0) / 9800.0,
        0.0,
        1.0
    );

    vec3 warm = vec3(1.0, 0.055, 0.004);
    vec3 neutral = vec3(1.0, 0.88, 0.68);
    vec3 hot = vec3(0.66, 0.82, 1.0);

    if (temperature < 0.55) {
        return mix(
            warm,
            neutral,
            smoothstep(0.0, 0.55, temperature)
        );
    }

    return mix(
        neutral,
        hot,
        smoothstep(0.55, 1.0, temperature)
    );
}

vec3 accretionDisk(
    vec3 position,
    vec3 photonDirection,
    float rs
) {
    float radius = length(position.xz);
    float innerRadius = DISK_INNER_RADIUS_RS * rs;
    float outerRadius = DISK_OUTER_RADIUS_RS * rs;
    float radialPosition = clamp(
        (radius - innerRadius) /
        (outerRadius - innerRadius),
        0.0,
        1.0
    );

    // Stretch noise into fine orbiting filaments without an azimuth seam.
    float r = radius / rs;
    vec2 flow = flowCoordinates(position.xz / rs, 0.16);
    float eddy = noise21(flow * 1.6);
    float warp = r + 0.07 * (eddy - 0.5) + 0.035 * noise21(flow * 4.0);
    float bands = noise21(vec2(warp * 4.5, flow.x * 0.55));
    float strands = noise21(vec2(warp * 16.0, flow.y * 1.7));
    float grain = noise21(flow * 12.0);
    float structure = 0.26 * eddy + 0.35 * bands + 0.25 * strands + 0.14 * grain;
    float turbulence = exp2(4.5 * (structure - 0.5));

    float heat = pow(1.0 - radialPosition, 0.55);

    vec3 radialDirection = normalize(
        vec3(position.x, 0.0, position.z)
    );
    vec3 orbitalDirection = normalize(
        cross(vec3(0.0, 1.0, 0.0), radialDirection)
    );

    float orbitalSpeed = sqrt(
        rs / max(2.0 * (radius - rs), 0.001)
    );
    orbitalSpeed = clamp(orbitalSpeed, 0.0, 0.65);

    float lineOfSightSpeed = orbitalSpeed * dot(
        orbitalDirection,
        photonDirection
    );
    float dopplerFactor =
        sqrt(max(1.0 - orbitalSpeed * orbitalSpeed, 0.001)) /
        max(1.0 - lineOfSightSpeed, 0.2);
    float emitterLapse = max(1.0 - rs / radius, 0.001);
    float observerLapse = max(
        1.0 - rs / length(cameraPosition),
        0.001
    );
    float gravitationalShift = sqrt(
        emitterLapse / observerLapse
    );
    float observedShift = gravitationalShift * dopplerFactor;

    float emittedTemperature = mix(
        1800.0,
        7700.0,
        heat * heat
    );
    vec3 color = approximateBlackbody(
        emittedTemperature * observedShift
    );

    float emissivity = mix(0.135, 1.65, heat * heat);
    float observedBrightness = pow(
        clamp(observedShift, 0.2, 2.2),
        3.0
    );

    color *= emissivity * observedBrightness;
    color *= turbulence;

    return color;
}

vec3 traceGeodesic(vec3 rayDirection, float rs) {
    float cameraRadius = length(cameraPosition);
    vec3 radial = cameraPosition / cameraRadius;
    float radialComponent = dot(rayDirection, radial);
    vec3 tangent = rayDirection - radialComponent * radial;
    float tangentialComponent = length(tangent);
    vec4 gas = vec4(0.0, 0.0, 0.0, 1.0);

    // The central ray has no orbital angle. Sample its foreground gas directly.
    if (tangentialComponent < 0.00001) {
        float r = min(cameraRadius / rs, 11.0);
        for (; r > 1.0; r -= 0.25) {
            integrateHaze(r * radial, (r - 0.25) * radial, gas);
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

        phi += h;
        vec3 current = (cos(phi) * radial + sin(phi) * tangent) / (rs * u);
        if ((previous.y > 0.0 && current.y <= 0.0) ||
            (previous.y < 0.0 && current.y >= 0.0)) {
            float fraction = previous.y / (previous.y - current.y);
            vec3 hit = mix(previous, current, fraction);
            float r = length(hit.xz);
            if (r >= DISK_INNER_RADIUS_RS && r <= DISK_OUTER_RADIUS_RS) {
                integrateHaze(previous, hit, gas);
                float coverage = smoothstep(DISK_INNER_RADIUS_RS, DISK_INNER_RADIUS_RS + 0.12, r)
                    * (1.0 - smoothstep(DISK_OUTER_RADIUS_RS - 0.45, DISK_OUTER_RADIUS_RS, r));
                vec3 light = accretionDisk(hit * rs, normalize(previous - current), rs);
                gas.rgb += gas.a * coverage * light;
                gas.a *= 1.0 - coverage;
                if (gas.a < 0.001) return gas.rgb;
                previous = hit;
            }
        }
        integrateHaze(previous, current, gas);
        if (u * rs >= 1.0) break;
        previous = current;
    }
    return gas.rgb;
}

void main() {
    vec2 ndc = screenUv * 2.0 - 1.0;
    float aspectRatio = screenWidth / screenHeight;
    ndc.x *= aspectRatio;

    vec3 forward = normalize(-cameraPosition);
    vec3 referenceUp = abs(forward.y) > 0.98
        ? vec3(0.0, 0.0, 1.0)
        : vec3(0.0, 1.0, 0.0);
    vec3 right = normalize(cross(forward, referenceUp));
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
        const vec2 offsets[4] = vec2[4](
            vec2(-1.5, 0.5), vec2(0.5, 1.5), vec2(1.5, -0.5), vec2(-0.5, -1.5)
        );
        for (int i = 0; i < 4; ++i) {
            vec2 sampleNdc = ndc + offsets[i] * (0.5 / screenHeight);
            vec3 ray = normalize(forward + focalScale * (sampleNdc.x * right + sampleNdc.y * up));
            color += 0.25 * traceGeodesic(ray, schwarzschildRadius);
        }
    } else {
        color = traceGeodesic(rayDirection, schwarzschildRadius);
    }

    float vignette = 1.0 - 0.16 * dot(ndc, ndc);
    color *= max(vignette, 0.65);

    color = 1.4 * color / (1.0 + 1.4 * color);
    color = pow(color, vec3(1.0 / 2.2));

    FragColor = vec4(color, 1.0);
}
