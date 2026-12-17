#include "FullscreenRenderer.hpp"

FullscreenRenderer::FullscreenRenderer(
    const std::string& vertexShaderPath,
    const std::string& fragmentShaderPath
)
    : shader_(
        vertexShaderPath,
        fragmentShaderPath
    )
{
    glGenVertexArrays(1, &vao_);
}

FullscreenRenderer::~FullscreenRenderer() {
    if (vao_ != 0) {
        glDeleteVertexArrays(1, &vao_);
    }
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

    shader_.use();

    shader_.setFloat(
        "screenWidth",
        static_cast<float>(width)
    );

    shader_.setFloat(
        "screenHeight",
        static_cast<float>(height)
    );

    shader_.setFloat(
        "schwarzschildRadius",
        schwarzschildRadius
    );

    shader_.setVec3(
        "cameraPosition",
        cameraPosition.x,
        cameraPosition.y,
        cameraPosition.z
    );

    shader_.setFloat(
        "fieldOfViewDegrees",
        fieldOfViewDegrees
    );

    shader_.setFloat(
        "elapsedTimeSeconds",
        elapsedTimeSeconds
    );

    glBindVertexArray(vao_);

    glDrawArrays(
        GL_TRIANGLES,
        0,
        3
    );

    glBindVertexArray(0);
}
