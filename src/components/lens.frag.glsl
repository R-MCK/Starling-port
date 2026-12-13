#version 300 es
precision highp float;
uniform sampler2D layer;
uniform vec2 spread;
in vec2 uv;
out vec4 color;

void main() {
  // Two staggered rings of samples approximate a circular aperture.
  color = texture(layer, uv) * .12;
  for(int i = 0; i < 6; i++) {
    float a = float(i) * 1.04719755;
    color += texture(layer, uv + spread * vec2(cos(a), sin(a)) * .49) * .08;
    color += texture(layer, uv + spread * vec2(cos(a+.524), sin(a+.524))) / 15.;
  }
}
