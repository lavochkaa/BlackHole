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
#include <cmath>

constexpr float secondsPerStep = 0.001f;
constexpr float dPhi = -0.001f;
constexpr int rayCount = 10;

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

// without elips
const char *vertexShaderSrc = R"(
#version 330 core
layout (location = 0) in vec2 aPos;
uniform float aspectRatio;
void main() {
    gl_Position = vec4(
        aPos.x / aspectRatio,
        aPos.y,
        0.0,
        1.0
    );
}
)";


GLuint rayVAO, rayVBO;

void InitRayBuffers() {
    glGenVertexArrays(1, &rayVAO);
    glGenBuffers(1, &rayVBO);

    glBindVertexArray(rayVAO);
    glBindBuffer(GL_ARRAY_BUFFER, rayVBO);

    glVertexAttribPointer(
        0,
        2,                  // x, y
        GL_FLOAT,
        GL_FALSE,
        sizeof(glm::vec2),
        nullptr
    );

    glEnableVertexAttribArray(0);

    glBindBuffer(GL_ARRAY_BUFFER, 0);
    glBindVertexArray(0);
}

struct Ray {
    float u; // 1 / r
    float phi;
    float v; // du / dphi
    glm::vec3 color = {1.0f, 1.0f, 1.0f};
    bool active = false;

    std::vector<glm::vec2> points;

    void startRay(float startR, float startPhi, float startV) {
        u = 1.0f / startR;
        phi = startPhi;
        v = startV;

        points.clear();

        points.push_back({
            startR * std::cos(phi),
            startR * std::sin(phi)
        });

        active = true;
    };

    void step(float dphi, float rs) {
        if (!active) return;

        auto acceleration = [rs](float currentU) {
            return -currentU + 1.5f * rs * currentU * currentU;
        };
        float k1u = v;
        float k1v = acceleration(u);

        float k2u = v + 0.5f * dphi * k1v;
        float k2v = acceleration(u + 0.5f * dphi * k1u);

        float k3u = v + 0.5f * dphi * k2v;
        float k3v = acceleration(u + 0.5f * dphi * k2u);

        float k4u = v + dphi * k3v;
        float k4v = acceleration(u + dphi * k3u);

        u += dphi / 6.0f * (k1u + 2.0f * k2u + 2.0f * k3u + k4u);

        v += dphi / 6.0f * (k1v + 2.0f * k2v + 2.0f * k3v + k4v);

        phi += dphi;

        if (u <= 0.0f || !std::isfinite(u)) {
            active = false;
            color = {1.0f, 0.0f, 0.0f};
            return;
        }

        float r = 1.0f / u;
        float x = r * std::cos(phi);
        float y = r * std::sin(phi);
        points.push_back({x, y});

        if (std::abs(x) > 1.0f || std::abs(y) > 1) {
            active = false;
            color = {1.0f, 0.0f, 0.0f};
        }
        if (r <= rs) {
            active = false;
            color = {1.0f, 0.5f, 0.0f};
        }
        if (points.size() > 10000) active = false;
    }
};

void DrawRay (const Ray& ray, GLuint shaderProgram) {
    if (ray.points.size() < 2) return;

    glUseProgram(shaderProgram);
    glUniform3f(
        glGetUniformLocation(shaderProgram, "objectColor"),
        ray.color.r, ray.color.g, ray.color.b
    );

    glBindVertexArray(rayVAO);
    glBindBuffer(GL_ARRAY_BUFFER, rayVBO);

    glBufferData(
        GL_ARRAY_BUFFER,
        ray.points.size() * sizeof(glm::vec2),
        ray.points.data(),
        GL_DYNAMIC_DRAW
    );

    glDrawArrays(GL_LINE_STRIP, 0, static_cast<GLsizei>(ray.points.size()));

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

        const float x = centerX + radius * std::cos(angle);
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

    const float rs = 0.2f;
    float previousTime = glfwGetTime();
    float accumulator = 0.0f;

    std::vector<Ray> rays;
    rays.reserve(rayCount);
    for (int i = 0; i < rayCount; ++i) {
        float t = static_cast<float>(i) / static_cast<float>(rayCount - 1);
        float startV = -2.0f + t * 1.5f;

        rays.emplace_back();

        rays.back().startRay(
            0.9f,
            2.6f,
            startV
        );
    }

    InitRayBuffers();
    glfwGetFramebufferSize(window, &width, &height);
    glViewport(0, 0, width, height);

    const auto circleVertices = generateCircleVertices(
        0.0f,
        0.0f,
        rs,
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

        glUseProgram(shaderProgram);

        glUniform1f(
            glGetUniformLocation(shaderProgram, "aspectRatio"),
            static_cast<float>(width) / height
        );

        float currentTime = glfwGetTime();
        float dt = currentTime - previousTime;
        previousTime = currentTime;

        accumulator += dt;

        while (accumulator >= secondsPerStep) {
            for (Ray& ray : rays) {
                ray.step(dPhi, rs);
            }

            accumulator -= secondsPerStep;
        }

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
        for (Ray& ray : rays) {
            DrawRay(
                ray, 
                shaderProgram
            );
        };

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