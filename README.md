# Black Hole

An educational renderer for a non-rotating Schwarzschild black hole, built
with C++20, OpenGL 3.3, and GLSL.

![The accretion disk and gravitationally lensed star field in v2](assets/v2.png)

The fragment shader traces a ray backward from the camera through each
pixel. It uses the fourth-order Runge–Kutta method (RK4) to solve the null
geodesic equation, where primes denote derivatives with respect to the
orbital angle.

```text
u = 1 / r
u'' + u = 3 r_s u^2 / 2
```

As a ray travels toward the disk or the background stars, it picks up light
from the diffuse gas along its path. If it crosses the photon sphere on its
way inward, only the light it has already collected reaches the camera.

## How the renderer works

Start with `traceGeodesic` in [blackhole.frag](shaders/blackhole.frag).
The disk model measures distances in Schwarzschild radii (`r_s`) and time
in units of `r_s / c`.

- `rk4Step` advances the ray by a small angle. When the ray crosses the disk
  between `3r_s` and `9r_s`, the shader calculates where and when the light
  was emitted. Light that takes a longer path around the black hole shows
  the gas at an earlier time.
- `diskPattern` rotates the gas at an angular speed proportional to
  `r^(-3/2)`. The inner layers move faster than the outer ones, stretching
  patches of gas into filaments.
- `frequencyShift` accounts for the motion of the gas and the gravitational
  frequency shift between the disk and the camera. The calculation follows
  [Luminet’s model](https://articles.adsabs.harvard.edu/pdf/1979A%26A....75..228L#page=6).
  `thermalLight` uses the resulting temperature shift and Planck’s law at
  three wavelengths to estimate color and brightness.
- [FullscreenRenderer](src/FullscreenRenderer.cpp) renders the scene in HDR,
  adds a subtle glow around bright areas, and maps the result to the
  display’s brightness range.

## Build and run on macOS

Run these commands from the project root so the app can find the shaders.

```bash
brew install glfw glew glm pkg-config
make
./build/app
```

## Controls

| Input | Action |
| --- | --- |
| Left-click and drag | Orbit the camera |
| `WASD` or arrow keys | Orbit the camera |
| `Q` / `E` | Move closer / farther away |
| `R` | Reset the camera |
| `Esc` | Quit |

## Debug rays

The original 2D view lets you follow individual light rays as they bend
around the black hole.

```bash
make debug
./build/DebugRays
```

<p align="center">
  <img src="assets/blackhole.gif" width="450" alt="Light ray trajectories in the 2D debug view"/>
</p>

## Model limitations

The black hole has no spin. The disk is geometrically thin and uses a
simplified temperature profile with zero torque at its inner edge. The
temperature scale, playback speed, and haze density are tuned for visual
clarity. The renderer generates the gas patterns procedurally and does
not simulate plasma dynamics.
