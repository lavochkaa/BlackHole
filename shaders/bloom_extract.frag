#version 330 core

in vec2 screenUv;

uniform sampler2D sourceTexture;

out vec4 FragColor;

vec3 prefilter(vec3 color) {
    float brightness = max(max(color.r, color.g), color.b);
    float threshold = 0.82;
    float softKnee = 0.55;
    float soft = clamp(
        (brightness - threshold + softKnee) / (2.0 * softKnee),
        0.0,
        1.0
    );
    soft = soft * soft * (3.0 - 2.0 * soft);
    float contribution = max(brightness - threshold, 0.0) +
        soft * softKnee;
    return color * contribution / max(brightness, 0.0001);
}

void main() {
    vec2 offset = 0.5 / vec2(textureSize(sourceTexture, 0));
    vec3 color = texture(sourceTexture, screenUv + vec2(-offset.x, -offset.y)).rgb;
    color += texture(sourceTexture, screenUv + vec2(offset.x, -offset.y)).rgb;
    color += texture(sourceTexture, screenUv + vec2(-offset.x, offset.y)).rgb;
    color += texture(sourceTexture, screenUv + vec2(offset.x, offset.y)).rgb;

    FragColor = vec4(prefilter(0.25 * color), 1.0);
}
