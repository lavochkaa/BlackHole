#pragma once

#include <GL/glew.h>
#include <string>

class ShaderProgram {
public:
    ShaderProgram(
        const std::string& vertexPath,
        const std::string& fragmentPath
    );

    ~ShaderProgram();

    ShaderProgram(const ShaderProgram&) = delete;
    ShaderProgram& operator=(const ShaderProgram&) = delete;

    void use() const;

    void setInt(const char* name, int value) const;
    void setVec2(const char* name, float x, float y) const;

    void setFloat(
        const char* name,
        float value
    ) const;

    void setVec3(
        const char* name,
        float x,
        float y,
        float z
    ) const;

private:
    GLuint id_ = 0;

    static std::string readFile(
        const std::string& path
    );

    static GLuint compileShader(
        GLenum type,
        const std::string& source
    );
};
