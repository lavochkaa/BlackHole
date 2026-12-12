CXX := clang++
CXXFLAGS := -std=c++20 -Wall -Wextra

CPPFLAGS := $(shell pkg-config --cflags glfw3 glew glm)
LDLIBS := $(shell pkg-config --libs glfw3 glew glm) -framework OpenGL

TARGET := build/DebugRays
SOURCES := \
	src/DebugRays.cpp \
	src/ShaderProgram.cpp

all: $(TARGET)

$(TARGET): $(SOURCES)
	mkdir -p build
	$(CXX) $(CXXFLAGS) $(CPPFLAGS) $(SOURCES) -o $(TARGET) $(LDLIBS)

run: $(TARGET)
	./$(TARGET)

clean:
	rm -rf build

.PHONY: all run clean