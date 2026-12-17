#include "OrbitCamera.hpp"

#include <GLFW/glfw3.h>

#include <algorithm>
#include <cmath>

namespace {
constexpr float kKeyboardOrbitSpeed = 1.2f;
constexpr float kMouseSensitivity = 0.005f;
constexpr float kZoomSpeed = 6.0f;
constexpr float kMinimumPitch = -1.45f;
constexpr float kMaximumPitch = 1.45f;
constexpr float kMinimumDistance = 3.0f;
constexpr float kMaximumDistance = 30.0f;
constexpr float kMaximumDeltaTime = 0.1f;
constexpr float kInitialPitch = 0.15f;
constexpr float kInitialDistance = 10.0f;
}

void OrbitCamera::update(GLFWwindow* window, float deltaTime) {
    deltaTime = std::clamp(deltaTime, 0.0f, kMaximumDeltaTime);

    if (glfwGetKey(window, GLFW_KEY_R) == GLFW_PRESS) {
        yaw_ = 0.0f;
        pitch_ = kInitialPitch;
        distance_ = kInitialDistance;
        dragging_ = false;
    }

    const bool orbitLeft =
        glfwGetKey(window, GLFW_KEY_A) == GLFW_PRESS ||
        glfwGetKey(window, GLFW_KEY_LEFT) == GLFW_PRESS;
    const bool orbitRight =
        glfwGetKey(window, GLFW_KEY_D) == GLFW_PRESS ||
        glfwGetKey(window, GLFW_KEY_RIGHT) == GLFW_PRESS;
    const bool orbitUp =
        glfwGetKey(window, GLFW_KEY_W) == GLFW_PRESS ||
        glfwGetKey(window, GLFW_KEY_UP) == GLFW_PRESS;
    const bool orbitDown =
        glfwGetKey(window, GLFW_KEY_S) == GLFW_PRESS ||
        glfwGetKey(window, GLFW_KEY_DOWN) == GLFW_PRESS;

    yaw_ += static_cast<float>(orbitLeft - orbitRight) *
            kKeyboardOrbitSpeed * deltaTime;
    pitch_ += static_cast<float>(orbitUp - orbitDown) *
              kKeyboardOrbitSpeed * deltaTime;

    if (glfwGetKey(window, GLFW_KEY_Q) == GLFW_PRESS) {
        distance_ -= kZoomSpeed * deltaTime;
    }
    if (glfwGetKey(window, GLFW_KEY_E) == GLFW_PRESS) {
        distance_ += kZoomSpeed * deltaTime;
    }

    double mouseX = 0.0;
    double mouseY = 0.0;
    glfwGetCursorPos(window, &mouseX, &mouseY);

    if (glfwGetMouseButton(window, GLFW_MOUSE_BUTTON_LEFT) == GLFW_PRESS) {
        if (dragging_) {
            const double deltaX = mouseX - previousMouseX_;
            const double deltaY = mouseY - previousMouseY_;

            yaw_ -= static_cast<float>(deltaX) * kMouseSensitivity;
            pitch_ -= static_cast<float>(deltaY) * kMouseSensitivity;
        }

        dragging_ = true;
        previousMouseX_ = mouseX;
        previousMouseY_ = mouseY;
    } else {
        dragging_ = false;
    }

    pitch_ = std::clamp(pitch_, kMinimumPitch, kMaximumPitch);
    distance_ = std::clamp(distance_, kMinimumDistance, kMaximumDistance);
}

glm::vec3 OrbitCamera::position() const {
    const float cosPitch = std::cos(pitch_);

    return distance_ * glm::vec3(
        cosPitch * std::sin(yaw_),
        std::sin(pitch_),
        cosPitch * std::cos(yaw_)
    );
}

float OrbitCamera::fieldOfViewDegrees() const {
    return fieldOfViewDegrees_;
}
