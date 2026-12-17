#pragma once

#include "ShaderProgram.hpp"

#include <GL/glew.h>
#include <glm/vec3.hpp>
#include <string>

class FullscreenRenderer {
public:
    FullscreenRenderer(
        const std::string& vertexShaderPath,
        const std::string& fragmentShaderPath
    );

    ~FullscreenRenderer();

    FullscreenRenderer(const FullscreenRenderer&) = delete;

    FullscreenRenderer& operator=(const FullscreenRenderer&) = delete;

    void draw(
        int width,
        int height,
        float schwarzschildRadius,
        const glm::vec3& cameraPosition,
        float fieldOfViewDegrees,
        float elapsedTimeSeconds
    );

private:
    ShaderProgram shader_;
    GLuint vao_ = 0;
};
