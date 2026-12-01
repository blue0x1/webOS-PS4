# Toolchain for the PS4 Mesa built for webOS OSE 2.28 (glibc 2.39, GCC 13 C++ library).
# Ubuntu 24.04 has the same glibc; g++-13 keeps the C++ symbols at what webOS has.
FROM docker.io/library/ubuntu:24.04

RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        build-essential gcc-13 g++-13 ninja-build pkg-config cmake bison flex git \
        python3 python3-pip python3-mako python3-yaml python3-packaging \
        curl ca-certificates xz-utils patch file patchelf \
        llvm-18-dev libelf-dev libexpat1-dev zlib1g-dev libzstd-dev libudev-dev \
        libwayland-dev wayland-protocols libwayland-egl-backend-dev glslang-tools \
    && pip3 install --break-system-packages 'meson>=1.4' \
    && rm -rf /var/lib/apt/lists/*
