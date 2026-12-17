#include "FullscreenRenderer.hpp"

#include <algorithm>
#include <stdexcept>

namespace {
void bindTexture(int unit, GLuint texture) {
    glActiveTexture(GL_TEXTURE0 + unit);
    glBindTexture(GL_TEXTURE_2D, texture);
}
}

FullscreenRenderer::RenderTarget::RenderTarget() {
    glGenFramebuffers(1, &framebuffer);
    glGenTextures(1, &texture);
    bindTexture(0, texture);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
}

FullscreenRenderer::RenderTarget::~RenderTarget() {
    glDeleteFramebuffers(1, &framebuffer);
    glDeleteTextures(1, &texture);
}

void FullscreenRenderer::RenderTarget::resize(int newWidth, int newHeight) {
    if (newWidth == width && newHeight == height) return;

    bindTexture(0, texture);
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA16F, newWidth, newHeight,
                 0, GL_RGBA, GL_HALF_FLOAT, nullptr);
    glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
    glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, texture, 0);
    if (glCheckFramebufferStatus(GL_FRAMEBUFFER) != GL_FRAMEBUFFER_COMPLETE) {
        throw std::runtime_error("Failed to create HDR render target");
    }
    width = newWidth;
    height = newHeight;
}

void FullscreenRenderer::RenderTarget::bind() const {
    glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
    glViewport(0, 0, width, height);
}

FullscreenRenderer::FullscreenRenderer(
    const std::string& vertexShaderPath,
    const std::string& fragmentShaderPath
)
    : shader_(vertexShaderPath, fragmentShaderPath),
      bloomExtractShader_(vertexShaderPath, "shaders/bloom_extract.frag"),
      blurShader_(vertexShaderPath, "shaders/bloom_blur.frag"),
      compositeShader_(vertexShaderPath, "shaders/composite.frag")
{
    glGenVertexArrays(1, &vao_);
    bloomExtractShader_.use();
    bloomExtractShader_.setInt("sourceTexture", 0);
    blurShader_.use();
    blurShader_.setInt("sourceTexture", 0);
    compositeShader_.use();
    compositeShader_.setInt("sceneTexture", 0);
    compositeShader_.setInt("narrowBloomTexture", 1);
    compositeShader_.setInt("wideBloomTexture", 2);
}

FullscreenRenderer::~FullscreenRenderer() {
    glDeleteVertexArrays(1, &vao_);
}

void FullscreenRenderer::blur(
    const RenderTarget& input, RenderTarget& scratch, RenderTarget& output
) {
    // The horizontal pass can also downsample. Both axes use output pixels.
    blurShader_.use();
    scratch.bind();
    bindTexture(0, input.texture);
    blurShader_.setVec2("offset", 1.0f / output.width, 0.0f);
    glDrawArrays(GL_TRIANGLES, 0, 3);

    output.bind();
    bindTexture(0, scratch.texture);
    blurShader_.setVec2("offset", 0.0f, 1.0f / output.height);
    glDrawArrays(GL_TRIANGLES, 0, 3);
}

void FullscreenRenderer::draw(
    int width,
    int height,
    float schwarzschildRadius,
    const glm::vec3& cameraPosition,
    float fieldOfViewDegrees,
    float elapsedTimeSeconds
) {
    if (width <= 0 || height <= 0) {
        return;
    }

    const int halfWidth = std::max(1, width / 2);
    const int halfHeight = std::max(1, height / 2);
    const int quarterWidth = std::max(1, width / 4);
    const int quarterHeight = std::max(1, height / 4);
    scene_.resize(width, height);
    narrow_.resize(halfWidth, halfHeight);
    narrowScratch_.resize(halfWidth, halfHeight);
    wide_.resize(quarterWidth, quarterHeight);
    wideScratch_.resize(quarterWidth, quarterHeight);

    glBindVertexArray(vao_);
    scene_.bind();
    shader_.use();
    shader_.setFloat("screenWidth", static_cast<float>(width));
    shader_.setFloat("screenHeight", static_cast<float>(height));
    shader_.setFloat("schwarzschildRadius", schwarzschildRadius);
    shader_.setVec3("cameraPosition", cameraPosition.x, cameraPosition.y, cameraPosition.z);
    shader_.setFloat("fieldOfViewDegrees", fieldOfViewDegrees);
    shader_.setFloat("elapsedTimeSeconds", elapsedTimeSeconds);
    glDrawArrays(GL_TRIANGLES, 0, 3);

    narrow_.bind();
    bloomExtractShader_.use();
    bindTexture(0, scene_.texture);
    glDrawArrays(GL_TRIANGLES, 0, 3);
    blur(narrow_, narrowScratch_, narrow_);
    blur(narrow_, wideScratch_, wide_);

    glBindFramebuffer(GL_FRAMEBUFFER, 0);
    glViewport(0, 0, width, height);
    compositeShader_.use();
    bindTexture(0, scene_.texture);
    bindTexture(1, narrow_.texture);
    bindTexture(2, wide_.texture);
    glDrawArrays(GL_TRIANGLES, 0, 3);

    glBindVertexArray(0);
    glActiveTexture(GL_TEXTURE0);
}
