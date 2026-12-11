// =============================
// ==      OPENGL - SHIT      ==
// =============================

#include <GL/glew.h>
#include <GLFW/glfw3.h>
#include <iostream>
#include <cmath>
#include <vector>
#include <glm/glm.hpp>
#include <glm/geometric.hpp>

unsigned int compileShader(unsigned int type, const char *src) {
    unsigned int shader = glCreateShader(type);
    glShaderSource(shader, 1, &src, nullptr);
    glCompileShader(shader);

    int success;
    glGetShaderiv(shader, GL_COMPILE_STATUS, &success);
    if (!success) {
        char log[512];
        glGetShaderInfoLog(shader, 512, nullptr, log);
        std::cerr << "Shader compile error: " << log << "\n";
    }
    return shader;
}

const char *fragmentShaderSrc = R"(
#version 330 core

uniform vec3 objectColor;
out vec4 FragColor;

void main() {
    FragColor = vec4(objectColor, 1.0);
}
)";

const char *vertexShaderSrc = R"(
#version 330 core
layout (location = 0) in vec2 aPos;
void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
}
)";


GLuint rayVAO, rayVBO;

void InitRayBuffers() {
    glGenVertexArrays(1, &rayVAO);
    glGenBuffers(1, &rayVBO);

    glBindVertexArray(rayVAO);
    glBindBuffer(GL_ARRAY_BUFFER, rayVBO);

    glBufferData(GL_ARRAY_BUFFER, sizeof(float) * 6, nullptr, GL_DYNAMIC_DRAW);

    glVertexAttribPointer(0, 3, GL_FLOAT, GL_FALSE, 3 * sizeof(float), (void*)0);
    glEnableVertexAttribArray(0);

    glBindBuffer(GL_ARRAY_BUFFER, 0);
    glBindVertexArray(0);
}

struct Ray {
    glm::vec3 origin;
    glm::vec3 duration;
    float currentLength = 0.0f;
    float maxLength = 10.0f;
    float speed = 1.0f;
    bool active = false;

    void startRay(glm::vec3 startPos, glm::vec3 dir) {
        origin = startPos;
        duration = glm::normalize(dir);
        currentLength = 0.0f;
        active = true;
    };

    void updateRay(float dt) {
        if (!active) return;

        currentLength += speed * dt;
        if (currentLength >= maxLength) currentLength = maxLength;
    }
};

void DrawRay (const Ray& ray, GLuint shaderProgram) {
    if (!ray.active) return;

    glm::vec3 currentEnd = ray.origin + ray.duration * ray.currentLength;

    float vertices[6] = {
        ray.origin.x, ray.origin.y, ray.origin.z,
        currentEnd.x, currentEnd.y, currentEnd.z
    };

    glBindVertexArray(rayVAO);
    glBindBuffer(GL_ARRAY_BUFFER, rayVBO);

    glBufferSubData(
        GL_ARRAY_BUFFER,
        0,
        sizeof(vertices),
        vertices
    );

    glUseProgram(shaderProgram);
    glUniform3f(
        glGetUniformLocation(shaderProgram, "objectColor"),
        1.0f, 0.0f, 0.0f
    );
    glDrawArrays(GL_LINES, 0, 2);

    glBindVertexArray(0);
}

std::vector<float> generateCircleVertices(
    float centerX,
    float centerY,
    float radius,
    int segments,
    float aspectRatio)
{
    constexpr float pi = 3.14159265358979323846f;

    std::vector<float> vertices;
    vertices.reserve((segments + 2) * 2);

    vertices.push_back(centerX);
    vertices.push_back(centerY);

    for (int i = 0; i <= segments; ++i) {
        const float angle = 2.0f * pi * static_cast<float>(i) / static_cast<float>(segments);

        const float x = centerX + (radius * std::cos(angle)) / aspectRatio;
        const float y = centerY + radius * std::sin(angle);

        vertices.push_back(x);
        vertices.push_back(y);
    };

    return vertices;
};

int main() {
    if (!glfwInit()) return -1;

    glfwWindowHint(GLFW_CONTEXT_VERSION_MAJOR, 3);
    glfwWindowHint(GLFW_CONTEXT_VERSION_MINOR, 3);
    glfwWindowHint(GLFW_OPENGL_PROFILE, GLFW_OPENGL_CORE_PROFILE);
    glfwWindowHint(GLFW_OPENGL_FORWARD_COMPAT, GL_TRUE);

    GLFWwindow* window = glfwCreateWindow(800, 600, "Black Hole", nullptr, nullptr);
    if (!window) {
        glfwTerminate();
        return -1;
    }

    glfwMakeContextCurrent(window);

    // Init GLEW — for sure after MakeContextCurrent
    glewExperimental = GL_TRUE;
    if (glewInit() != GLEW_OK) {
        std::cerr << "Failed to init GLEW\n";
        return -1;
    }
    int width;
    int height;

    Ray ray;
    ray.speed = 0.3f;
    ray.maxLength = 1.8f;

    ray.startRay(
        glm::vec3(-0.9f, 0.5f, 0.0f),
        glm::vec3(1.0f, -0.3f, 0.0f)
    );
    float previousTime = glfwGetTime();

    InitRayBuffers();
    glfwGetFramebufferSize(window, &width, &height);
    glViewport(0, 0, width, height);

    const auto circleVertices = generateCircleVertices(
        0.0f,
        0.0f,
        0.5f,
        64,
        800.0f / 600.0f
    );

    // Compile shaders
    const unsigned int vertexShader = compileShader(GL_VERTEX_SHADER, vertexShaderSrc);

    const unsigned int fragmentShader = compileShader(GL_FRAGMENT_SHADER, fragmentShaderSrc);

    // Connect shaders to programm
    const unsigned int shaderProgram = glCreateProgram();

    glAttachShader(shaderProgram, vertexShader);
    glAttachShader(shaderProgram, fragmentShader);
    glLinkProgram(shaderProgram);

    glDeleteShader(vertexShader);
    glDeleteShader(fragmentShader);

    // Create buffers
    unsigned int VAO;
    unsigned int VBO;

    glGenVertexArrays(1, &VAO);
    glGenBuffers(1, &VBO);

    glBindVertexArray(VAO);
    glBindBuffer(GL_ARRAY_BUFFER, VBO);

    glBufferData(
        GL_ARRAY_BUFFER,
        circleVertices.size() * sizeof(float),
        circleVertices.data(),
        GL_STATIC_DRAW
    );

    glVertexAttribPointer(
        0,
        2,
        GL_FLOAT,
        GL_FALSE,
        2 * sizeof(float),
        nullptr
    );

    glEnableVertexAttribArray(0);

    const float aspectRatio = 800.0f / 600.0f;

    generateCircleVertices(
        0.0f,
        0.0f,
        1.0f,
        64,
        aspectRatio
    );

    while (!glfwWindowShouldClose(window)) {
        glClearColor(0.1f, 0.1f, 0.1f, 1.0f);
        glClear(GL_COLOR_BUFFER_BIT);

        // Ray prs delta time
        float currentTime = glfwGetTime();
        float dt = currentTime - previousTime;
        previousTime = currentTime;

        ray.updateRay(dt);

        // Finaly draw circle
        glUseProgram(shaderProgram);
        glUniform3f(
            glGetUniformLocation(shaderProgram, "objectColor"),
            1.0f, 1.0f, 0.0f
        );
        glBindVertexArray(VAO);
        glDrawArrays(
            GL_TRIANGLE_FAN,
            0,
            static_cast<int>(circleVertices.size() / 2)
        );
        
        // Finaly draw ray
        DrawRay(
            ray, 
            shaderProgram
        );

        glfwSwapBuffers(window);
        glfwPollEvents();
    }

    // Clear memory
    glDeleteBuffers(1, &rayVBO);
    glDeleteVertexArrays(1, &rayVAO);

    glDeleteBuffers(1, &VBO);
    glDeleteVertexArrays(1, &VAO);

    glDeleteProgram(shaderProgram);

    glfwDestroyWindow(window);
    glfwTerminate();

    return 0;
}