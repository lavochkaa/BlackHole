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
    struct RenderTarget {
        GLuint framebuffer = 0;
        GLuint texture = 0;
        int width = 0;
        int height = 0;

        RenderTarget();
        ~RenderTarget();
        RenderTarget(const RenderTarget&) = delete;
        RenderTarget& operator=(const RenderTarget&) = delete;

        void resize(int newWidth, int newHeight);
        void bind() const;
    };

    void blur(const RenderTarget& input, RenderTarget& scratch, RenderTarget& output);

    ShaderProgram shader_;
    ShaderProgram bloomExtractShader_;
    ShaderProgram blurShader_;
    ShaderProgram compositeShader_;

    GLuint vao_ = 0;

    RenderTarget scene_;
    RenderTarget narrow_;
    RenderTarget narrowScratch_;
    RenderTarget wide_;
    RenderTarget wideScratch_;
};
