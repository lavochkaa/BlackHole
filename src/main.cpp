#include "FullscreenRenderer.hpp"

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
        std::cerr << "Failed init window\n";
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

        constexpr float schwarzschildRadius = 0.2f;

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

            renderer.draw(
                width,
                height,
                schwarzschildRadius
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
