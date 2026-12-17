#include "FullscreenRenderer.hpp"
#include "OrbitCamera.hpp"

#include <GL/glew.h>
#include <GLFW/glfw3.h>

#include <exception>
#include <iostream>

int main() {
    if (!glfwInit()) {
        std::cerr << "Failed to init GLFW\n";
        return -1;
    }

    glfwWindowHint(
        GLFW_CONTEXT_VERSION_MAJOR,
        3
    );

    glfwWindowHint(
        GLFW_CONTEXT_VERSION_MINOR,
        3
    );

    glfwWindowHint(
        GLFW_OPENGL_PROFILE,
        GLFW_OPENGL_CORE_PROFILE
    );

    glfwWindowHint(
        GLFW_OPENGL_FORWARD_COMPAT,
        GL_TRUE
    );

    GLFWwindow* window = glfwCreateWindow(
        800,
        600,
        "Black Hole",
        nullptr,
        nullptr
    );

    if (window == nullptr) {
        std::cerr << "Failed to create GLFW window\n";
        glfwTerminate();
        return -1;
    }

    glfwMakeContextCurrent(window);
    glfwSwapInterval(1);

    glewExperimental = GL_TRUE;

    if (glewInit() != GLEW_OK) {
        std::cerr << "Failed to initialize GLEW\n";

        glfwDestroyWindow(window);
        glfwTerminate();

        return -1;
    }

    int result = 0;

    try {
        FullscreenRenderer renderer(
            "shaders/fullscreen.vert",
            "shaders/blackhole.frag"
        );

        constexpr float schwarzschildRadius = 1.0f;
        OrbitCamera camera;
        double previousTime = glfwGetTime();

        std::cout
            << "Controls: drag with left mouse or use WASD/arrows to orbit, "
            << "Q/E to zoom, R to reset, Esc to exit.\n";

        while (!glfwWindowShouldClose(window)) {
            if (glfwGetKey(window, GLFW_KEY_ESCAPE) == GLFW_PRESS) {
                glfwSetWindowShouldClose(window, GLFW_TRUE);
            }

            int width = 0;
            int height = 0;

            glfwGetFramebufferSize(
                window,
                &width,
                &height
            );

            glViewport(0, 0, width, height);

            glClearColor(
                0.0f,
                0.0f,
                0.0f,
                1.0f
            );

            glClear(GL_COLOR_BUFFER_BIT);

            const double currentTime = glfwGetTime();
            const float deltaTime = static_cast<float>(
                currentTime - previousTime
            );
            previousTime = currentTime;

            camera.update(window, deltaTime);

            renderer.draw(
                width,
                height,
                schwarzschildRadius,
                camera.position(),
                camera.fieldOfViewDegrees(),
                static_cast<float>(currentTime)
            );

            glfwSwapBuffers(window);
            glfwPollEvents();
        }
    }

    catch (const std::exception& error) {
        std::cerr
            << "Application error: "
            << error.what()
            << '\n';

        result = -1;
    }

    glfwDestroyWindow(window);
    glfwTerminate();

    return result;
}
