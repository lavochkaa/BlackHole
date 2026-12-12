#version 330 core

in vec2 screenUv;

uniform float screenWidth;
uniform float screenHeight;
uniform float schwarzschildRadius;

out vec4 FragColor;

void main() {
    vec2 position = screenUv * 2.0 - 1.0;

    float aspectRatio =
        screenWidth / screenHeight;

    position.x *= aspectRatio;

    vec2 cell = floor(position * 10.0);

    float checker = mod(
        cell.x + cell.y,
        2.0
    );

    vec3 darkColor = vec3(
        0.03,
        0.04,
        0.08
    );

    vec3 lightColor = vec3(
        0.12,
        0.18,
        0.32
    );

    vec3 color = mix(
        darkColor,
        lightColor,
        checker
    );

    float distanceToCenter =
        length(position);

    float pixelSize =
        2.0 / min(screenWidth, screenHeight);

    float shadow = 1.0 - smoothstep(
        schwarzschildRadius,
        schwarzschildRadius + pixelSize * 2.0,
        distanceToCenter
    );

    color = mix(
        color,
        vec3(0.0),
        shadow
    );

    FragColor = vec4(color, 1.0);
}