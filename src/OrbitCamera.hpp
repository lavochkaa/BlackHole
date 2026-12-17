#pragma once

#include <glm/vec3.hpp>

struct GLFWwindow;

class OrbitCamera {
public:
    void update(GLFWwindow* window, float deltaTime);

    [[nodiscard]] glm::vec3 position() const;
    [[nodiscard]] float fieldOfViewDegrees() const;

private:
    float yaw_ = 0.0f;
    float pitch_ = 0.15f;
    float distance_ = 10.0f;
    float fieldOfViewDegrees_ = 55.0f;

    bool dragging_ = false;
    double previousMouseX_ = 0.0;
    double previousMouseY_ = 0.0;
};
