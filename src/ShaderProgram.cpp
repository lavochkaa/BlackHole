#include "ShaderProgram.hpp"

#include <fstream>
#include <sstream>
#include <stdexcept>

std::string ShaderProgram::readFile(
    const std::string& path
) {
    std::ifstream file(path);

    if (!file.is_open()) {
        throw std::runtime_error("Failed to open shader file: " + path);
    }

    std::ostringstream buffer;
    buffer << file.rdbuf();

    return buffer.str();
}

GLuint ShaderProgram::compileShader(
    GLenum type,
    const std::string& source
) {
    GLuint shader = glCreateShader(type);

    const char* sourcePointer = source.c_str();

    glShaderSource(
        shader,
        1,
        &sourcePointer,
        nullptr
    );

    glCompileShader(shader);

    GLint success = GL_FALSE;

    glGetShaderiv(
        shader,
        GL_COMPILE_STATUS,
        &success
    );

    if (success == GL_FALSE) {
        GLint logLength = 0;

        glGetShaderiv(
            shader,
            GL_INFO_LOG_LENGTH,
            &logLength
        );

        std::string log(
            static_cast<std::size_t>(logLength),
            '\0'
        );

        glGetShaderInfoLog(
            shader,
            logLength,
            nullptr,
            log.data()
        );

        glDeleteShader(shader);

        throw std::runtime_error(
            "Shader compilation failed:\n" + log
        );
    }

    return shader;
}

ShaderProgram::ShaderProgram(
    const std::string& vertexPath,
    const std::string& fragmentPath
) {
    const std::string vertexSource =
        readFile(vertexPath);

    const std::string fragmentSource =
        readFile(fragmentPath);

    GLuint vertexShader = 0;
    GLuint fragmentShader = 0;

    try {
        vertexShader = compileShader(
            GL_VERTEX_SHADER,
            vertexSource
        );

        fragmentShader = compileShader(
            GL_FRAGMENT_SHADER,
            fragmentSource
        );

        id_ = glCreateProgram();

        glAttachShader(id_, vertexShader);
        glAttachShader(id_, fragmentShader);

        glLinkProgram(id_);

        GLint success = GL_FALSE;

        glGetProgramiv(
            id_,
            GL_LINK_STATUS,
            &success
        );

        if (success == GL_FALSE) {
            GLint logLength = 0;

            glGetProgramiv(
                id_,
                GL_INFO_LOG_LENGTH,
                &logLength
            );

            std::string log(
                static_cast<std::size_t>(logLength),
                '\0'
            );

            glGetProgramInfoLog(
                id_,
                logLength,
                nullptr,
                log.data()
            );

            throw std::runtime_error(
                "Shader program linking failed:\n" + log
            );
        }
    }
    catch (...) {
        if (vertexShader != 0) {
            glDeleteShader(vertexShader);
        }

        if (fragmentShader != 0) {
            glDeleteShader(fragmentShader);
        }

        if (id_ != 0) {
            glDeleteProgram(id_);
            id_ = 0;
        }

        throw;
    }

    glDeleteShader(vertexShader);
    glDeleteShader(fragmentShader);
}

ShaderProgram::~ShaderProgram() {
    if (id_ != 0) {
        glDeleteProgram(id_);
    }
}

void ShaderProgram::use() const {
    glUseProgram(id_);
}

void ShaderProgram::setInt(const char* name, int value) const {
    glUniform1i(glGetUniformLocation(id_, name), value);
}

void ShaderProgram::setVec2(const char* name, float x, float y) const {
    glUniform2f(glGetUniformLocation(id_, name), x, y);
}

void ShaderProgram::setFloat(
    const char* name,
    float value
) const {
    GLint location = glGetUniformLocation(
        id_,
        name
    );

    glUniform1f(location, value);
}

void ShaderProgram::setVec3(
    const char* name,
    float x,
    float y,
    float z
) const {
    GLint location = glGetUniformLocation(
        id_,
        name
    );

    glUniform3f(
        location,
        x,
        y,
        z
    );
}
