#version 330 core

in vec2 screenUv;

uniform sampler2D sceneTexture;
uniform sampler2D narrowBloomTexture;
uniform sampler2D wideBloomTexture;

out vec4 FragColor;

void main() {
    vec3 scene = texture(sceneTexture, screenUv).rgb;
    vec3 narrowBloom = texture(narrowBloomTexture, screenUv).rgb;
    vec3 wideBloom = texture(wideBloomTexture, screenUv).rgb;

    vec3 color = scene + 0.095 * narrowBloom + 0.055 * wideBloom;
    // Keep detail in the bright, approaching side of the disk.
    color *= vec3(1.6, 1.18, 1.0);
    color = color / (1.0 + color);
    color = pow(color, vec3(1.0 / 2.2));

    FragColor = vec4(color, 1.0);
}
