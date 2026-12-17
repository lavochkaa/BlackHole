CXX := clang++
CXXFLAGS := -std=c++20 -Wall -Wextra

CPPFLAGS := $(shell pkg-config --cflags glfw3 glew glm)
LDLIBS := $(shell pkg-config --libs glfw3 glew glm) -framework OpenGL

BUILD_DIR := build

APP_TARGET := $(BUILD_DIR)/app
DEBUG_TARGET := $(BUILD_DIR)/DebugRays

COMMON_SOURCES := \
	src/ShaderProgram.cpp

APP_SOURCES := \
	src/main.cpp \
	src/FullscreenRenderer.cpp \
	src/OrbitCamera.cpp \
	$(COMMON_SOURCES)

DEBUG_SOURCES := \
	src/DebugRays.cpp \
	$(COMMON_SOURCES)

APP_HEADERS := \
	src/FullscreenRenderer.hpp \
	src/OrbitCamera.hpp \
	src/ShaderProgram.hpp

DEBUG_HEADERS := \
	src/ShaderProgram.hpp

all: app

app: $(APP_TARGET)

debug: $(DEBUG_TARGET)

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

$(APP_TARGET): $(APP_SOURCES) $(APP_HEADERS) | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) $(CPPFLAGS) $(APP_SOURCES) -o $(APP_TARGET) $(LDLIBS)

$(DEBUG_TARGET): $(DEBUG_SOURCES) $(DEBUG_HEADERS) | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) $(CPPFLAGS) $(DEBUG_SOURCES) -o $(DEBUG_TARGET) $(LDLIBS)

run: app
	./$(APP_TARGET)

run-debug: debug
	./$(DEBUG_TARGET)

clean:
	rm -rf $(BUILD_DIR)

.PHONY: all app debug run run-debug clean
