#version 330 core

in vec2 screenUv;

uniform sampler2D sourceTexture;
uniform vec2 offset;

out vec4 FragColor;

void main() {
    vec3 color = texture(sourceTexture, screenUv).rgb * 0.227027;

    color += texture(sourceTexture, screenUv + 1.384615 * offset).rgb * 0.316216;
    color += texture(sourceTexture, screenUv - 1.384615 * offset).rgb * 0.316216;
    color += texture(sourceTexture, screenUv + 3.230769 * offset).rgb * 0.070270;
    color += texture(sourceTexture, screenUv - 3.230769 * offset).rgb * 0.070270;

    FragColor = vec4(color, 1.0);
}
