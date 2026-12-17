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
const float PHI_STEP = 0.02;
const int MAX_STEPS = 480;
const int MATERIAL_SKY = 0;
const int MATERIAL_HORIZON = 1;
const int MATERIAL_DISK = 2;
const float DISK_INNER_RADIUS_RS = 3.0;
const float DISK_OUTER_RADIUS_RS = 9.0;

float acceleration(float u, float rs) {
    return -u + 1.5 * rs * u * u;
}

void rk4Step(inout float u, inout float v, float rs) {
    float k1u = v;
    float k1v = acceleration(u, rs);

    float k2u = v + 0.5 * PHI_STEP * k1v;
    float k2v = acceleration(u + 0.5 * PHI_STEP * k1u, rs);

    float k3u = v + 0.5 * PHI_STEP * k2v;
    float k3v = acceleration(u + 0.5 * PHI_STEP * k2u, rs);

    float k4u = v + PHI_STEP * k3v;
    float k4v = acceleration(u + PHI_STEP * k3u, rs);

    u += PHI_STEP / 6.0 * (k1u + 2.0 * k2u + 2.0 * k3u + k4u);
    v += PHI_STEP / 6.0 * (k1v + 2.0 * k2v + 2.0 * k3v + k4v);
}

vec3 accretionHazeEmission(vec3 position, float rs) {
    float sphericalRadius = length(position);
    float cylindricalRadius = length(position.xz);
    float height = abs(position.y);

    float innerFade = smoothstep(
        1.35 * rs,
        2.4 * rs,
        sphericalRadius
    );
    float outerFade = 1.0 - smoothstep(
        8.0 * rs,
        12.5 * rs,
        cylindricalRadius
    );
    float scaleHeight = 0.55 * rs +
        0.045 * cylindricalRadius;
    float verticalDensity = exp(-height / scaleHeight);
    float radialDensity = exp(
        -0.11 * max(cylindricalRadius / rs - 2.0, 0.0)
    );

    float density = innerFade * outerFade *
        verticalDensity * radialDensity;
    float radialMix = clamp(
        (cylindricalRadius / rs - 2.0) / 9.0,
        0.0,
        1.0
    );
    vec3 emissionColor = mix(
        vec3(1.0, 0.52, 0.16),
        vec3(0.52, 0.045, 0.008),
        radialMix
    );

    return density * emissionColor;
}

int traceGeodesic(
    vec3 rayDirection,
    float rs,
    out vec3 exitDirection,
    out vec3 diskPosition,
    out vec3 diskPhotonDirection,
    out vec3 hazeColor,
    out float hazeOpacity,
    out float closestRadius
) {
    float cameraRadius = length(cameraPosition);
    vec3 radialBasis = cameraPosition / cameraRadius;

    float radialComponent = dot(rayDirection, radialBasis);
    vec3 tangentVector = rayDirection - radialComponent * radialBasis;
    float tangentialComponent = length(tangentVector);

    closestRadius = cameraRadius;
    diskPosition = vec3(0.0);
    diskPhotonDirection = vec3(0.0);
    hazeColor = vec3(0.0);
    hazeOpacity = 0.0;

    if (tangentialComponent < 0.00001) {
        exitDirection = rayDirection;
        return radialComponent < 0.0
            ? MATERIAL_HORIZON
            : MATERIAL_SKY;
    }

    vec3 tangentBasis = tangentVector / tangentialComponent;

    float u = 1.0 / cameraRadius;
    float lapse = max(1.0 - rs / cameraRadius, 0.000001);
    float impactParameter =
        cameraRadius * tangentialComponent / sqrt(lapse);

    float initialSlopeSquared =
        1.0 / (impactParameter * impactParameter) -
        u * u +
        rs * u * u * u;

    float v = sqrt(max(initialSlopeSquared, 0.0));
    if (radialComponent > 0.0) {
        v = -v;
    }

    float phi = 0.0;
    vec3 previousPosition = cameraPosition;

    for (int step = 0; step < MAX_STEPS; ++step) {
        float previousU = u;
        float previousPhi = phi;

        rk4Step(u, v, rs);
        phi += PHI_STEP;

        if (u <= 0.0) {
            float denominator = max(previousU - u, 0.000001);
            float fraction = clamp(previousU / denominator, 0.0, 1.0);
            float escapePhi = mix(previousPhi, phi, fraction);

            exitDirection = normalize(
                cos(escapePhi) * radialBasis +
                sin(escapePhi) * tangentBasis
            );
            return MATERIAL_SKY;
        }

        if (u > 10000.0 || abs(v) > 10000.0) {
            return MATERIAL_HORIZON;
        }

        float radius = 1.0 / u;
        closestRadius = min(closestRadius, radius);

        vec3 positionDirection =
            cos(phi) * radialBasis +
            sin(phi) * tangentBasis;
        vec3 currentPosition = radius * positionDirection;

        float segmentLength = min(
            length(currentPosition - previousPosition),
            0.45 * rs
        );
        vec3 localEmission = accretionHazeEmission(
            0.5 * (previousPosition + currentPosition),
            rs
        );
        float localDensity = max(
            max(localEmission.r, localEmission.g),
            localEmission.b
        );
        float stepOpacity = 1.0 - exp(
            -0.075 * localDensity * segmentLength / rs
        );
        float remainingLight = 1.0 - hazeOpacity;

        hazeColor += remainingLight * localEmission *
            stepOpacity * 0.58;
        hazeOpacity += remainingLight * stepOpacity;

        bool crossesDisk =
            (previousPosition.y > 0.0 && currentPosition.y <= 0.0) ||
            (previousPosition.y < 0.0 && currentPosition.y >= 0.0);

        if (crossesDisk) {
            float heightDifference =
                previousPosition.y - currentPosition.y;
            float fraction = clamp(
                previousPosition.y / heightDifference,
                0.0,
                1.0
            );

            vec3 hitPosition = mix(
                previousPosition,
                currentPosition,
                fraction
            );
            float diskRadius = length(hitPosition.xz);
            // For a Schwarzschild black hole the innermost stable circular
            // orbit (ISCO) is at 3 Schwarzschild radii.
            float innerRadius = DISK_INNER_RADIUS_RS * rs;
            float outerRadius = DISK_OUTER_RADIUS_RS * rs;

            if (diskRadius >= innerRadius &&
                diskRadius <= outerRadius) {
                diskPosition = hitPosition;
                diskPhotonDirection = normalize(
                    previousPosition - currentPosition
                );
                return MATERIAL_DISK;
            }
        }

        if (radius <= rs) {
            return MATERIAL_HORIZON;
        }

        previousPosition = currentPosition;
    }

    return MATERIAL_HORIZON;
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

vec2 directionToSkyUv(vec3 direction) {
    float longitude = atan(direction.z, direction.x) / TWO_PI + 0.5;
    float latitude = asin(clamp(direction.y, -1.0, 1.0)) / PI + 0.5;
    return vec2(longitude, latitude);
}

vec3 proceduralSky(vec3 direction) {
    vec2 uv = directionToSkyUv(direction);

    float verticalGradient = 0.5 + 0.5 * direction.y;
    vec3 color = mix(
        vec3(0.004, 0.006, 0.018),
        vec3(0.018, 0.035, 0.085),
        verticalGradient
    );

    vec3 galacticNormal = normalize(vec3(0.18, 0.92, 0.35));
    float galacticBand = pow(
        max(0.0, 1.0 - abs(dot(direction, galacticNormal))),
        9.0
    );
    float galacticCloud = noise21(uv * vec2(18.0, 9.0));
    color += galacticBand * mix(0.45, 1.25, galacticCloud) *
        vec3(0.07, 0.045, 0.11);

    vec2 starCoordinate = uv * vec2(720.0, 360.0);
    vec2 starCell = floor(starCoordinate);
    vec2 starLocal = fract(starCoordinate) - 0.5;
    float starSeed = hash21(starCell);
    float star = step(0.993, starSeed) *
                 smoothstep(0.11, 0.0, length(starLocal));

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

    float azimuth = atan(position.z, position.x);
    float flowAngle = 0.16 * elapsedTimeSeconds;
    mat2 flowRotation = mat2(
        cos(flowAngle), -sin(flowAngle),
        sin(flowAngle), cos(flowAngle)
    );
    vec2 flowPosition = flowRotation * position.xz / rs;
    float broadNoise = noise21(flowPosition * 1.45);
    float fineNoise = noise21(
        flowPosition * 4.8 + vec2(7.3, 2.1)
    );
    float turbulence =
        0.55 +
        0.30 * broadNoise +
        0.15 * fineNoise;

    float innerFade = smoothstep(
        innerRadius,
        innerRadius + 0.25 * rs,
        radius
    );
    float outerFade = 1.0 - smoothstep(
        outerRadius - 0.9 * rs,
        outerRadius,
        radius
    );
    float spiral = sin(
        7.0 * azimuth +
        9.5 * radius / rs -
        0.75 * elapsedTimeSeconds
    );
    float ringStructure = 0.78 +
        0.13 * sin(10.0 * radius / rs) +
        0.09 * spiral;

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
        10500.0,
        heat * heat
    );
    vec3 color = approximateBlackbody(
        emittedTemperature * observedShift
    );

    float emissivity = mix(0.45, 2.8, heat * heat);
    float observedBrightness = pow(
        clamp(observedShift, 0.2, 2.2),
        3.0
    );

    color *= emissivity * observedBrightness;
    color *= innerFade * outerFade * ringStructure * turbulence;

    return color;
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

    vec3 exitDirection = rayDirection;
    vec3 diskPosition = vec3(0.0);
    vec3 diskPhotonDirection = vec3(0.0);
    vec3 hazeColor = vec3(0.0);
    float hazeOpacity = 0.0;
    float closestRadius = length(cameraPosition);
    int material = traceGeodesic(
        rayDirection,
        schwarzschildRadius,
        exitDirection,
        diskPosition,
        diskPhotonDirection,
        hazeColor,
        hazeOpacity,
        closestRadius
    );

    vec3 color = vec3(0.0);

    if (material == MATERIAL_SKY) {
        color = proceduralSky(exitDirection);
    } else if (material == MATERIAL_DISK) {
        color = accretionDisk(
            diskPosition,
            diskPhotonDirection,
            schwarzschildRadius
        );
    }

    color *= 1.0 - 0.42 * hazeOpacity;
    color += hazeColor;

    float vignette = 1.0 - 0.16 * dot(ndc, ndc);
    color *= max(vignette, 0.65);

    color = vec3(1.0) - exp(-1.25 * color);
    color = pow(color, vec3(1.0 / 2.2));

    FragColor = vec4(color, 1.0);
}
