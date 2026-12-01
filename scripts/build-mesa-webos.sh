#!/usr/bin/env bash
# Builds out/ps4-mesa-webos.tar.xz: Mesa patched for the PS4 GPU (the PS4 Multiboot patches),
# built for webOS OSE: no X11, no libglvnd (webOS loads libEGL.so.1 and libGLESv2.so.2
# directly), installed under /opt/ps4-mesa with its own libdrm and LLVM.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PATCHES="${PATCHES:-$HOME/Desktop/PS4-Multiboot/patches/mesa}"
MESA_VER=26.2.5
DRM_VER=2.4.134
IMAGE=ps4-mesa-webos-builder
PREFIX=/opt/ps4-mesa
W="$ROOT/build/mesa"

docker image inspect "$IMAGE" >/dev/null 2>&1 \
    || docker build -t "$IMAGE" -f "$ROOT/docker/mesa-webos.Dockerfile" "$ROOT/docker"

rm -rf "$W/stage"
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -v "$W:/w" -v "$PATCHES:/patches:ro" \
    -e MESA_VER="$MESA_VER" -e DRM_VER="$DRM_VER" -e PREFIX="$PREFIX" \
    "$IMAGE" bash -euo pipefail -c '
        cd /w
        export CC=gcc-13 CXX=g++-13
        rm -rf "libdrm-$DRM_VER" "mesa-$MESA_VER" b-drm b-mesa
        tar -xf "src/libdrm-$DRM_VER.tar.xz"
        tar -xf "src/mesa-$MESA_VER.tar.xz"

        printf "9920,\t00,\tAMD Liverpool (PlayStation 4)\n9922,\t00,\tAMD Liverpool (PlayStation 4)\n9923,\t00,\tAMD Liverpool (PlayStation 4)\n9924,\t11,\tAMD Gladius (PlayStation 4 Pro)\n" \
            >> "libdrm-$DRM_VER/data/amdgpu.ids"
        meson setup b-drm "libdrm-$DRM_VER" --prefix="$PREFIX" --libdir=lib --buildtype=release \
            -Damdgpu=enabled -Dradeon=enabled -Dintel=disabled -Dnouveau=disabled \
            -Dvmwgfx=disabled -Dfreedreno=disabled -Dvc4=disabled -Detnaviv=disabled \
            -Dexynos=disabled -Domap=disabled -Dtegra=disabled \
            -Dtests=false -Dman-pages=disabled -Dvalgrind=disabled -Dcairo-tests=disabled
        ninja -C b-drm
        DESTDIR=/w/stage ninja -C b-drm install

        for p in /patches/0*.patch; do patch -d "mesa-$MESA_VER" -p1 < "$p"; done
        export PKG_CONFIG_PATH=/w/stage$PREFIX/lib/pkgconfig
        sed -i "s|^prefix=.*|prefix=/w/stage$PREFIX|" /w/stage$PREFIX/lib/pkgconfig/*.pc
        meson setup b-mesa "mesa-$MESA_VER" --prefix="$PREFIX" --libdir=lib --buildtype=release \
            -Db_ndebug=true -Dstrip=true \
            -Dgallium-drivers=radeonsi,llvmpipe -Dvulkan-drivers= \
            -Dplatforms=wayland -Dglx=disabled -Degl=enabled -Dgbm=enabled -Dglvnd=disabled \
            -Dgles1=disabled -Dgles2=enabled -Dopengl=true -Dlegacy-wayland=bind-wayland-display \
            -Dllvm=enabled -Dshared-llvm=enabled \
            -Dgallium-va=disabled -Dvideo-codecs= \
            -Dvalgrind=disabled -Dlibunwind=disabled -Dlmsensors=disabled -Dbuild-tests=false
        ninja -C b-mesa
        DESTDIR=/w/stage ninja -C b-mesa install

        # Bundle what webOS does not have (LLVM and what it needs) in lib/private.
        L=/w/stage$PREFIX/lib
        mkdir -p $L/private
        for lib in $(LD_LIBRARY_PATH=$L ldd $L/libgallium-*.so | awk "/=> \\// {print \$3}" | sort -u); do
            case "$(basename "$lib")" in
                libc.so*|libm.so*|libdl.so*|libpthread.so*|librt.so*|ld-linux*) ;;
                libgcc_s.so*|libstdc++.so*|libz.so*|libzstd.so*|libexpat.so*|liblzma.so*) ;;
                libffi.so*|libelf.so*|libudev.so*|libwayland*) ;;
                *) [ "$(dirname "$lib")" = "$L" ] || cp -nL "$lib" $L/private/ ;;
            esac
        done
        rm -f $L/private/libcap.so*
        for f in $L/*.so*; do [ -L "$f" ] || patchelf --set-rpath "\$ORIGIN:\$ORIGIN/private" "$f"; done
        for f in $L/private/*; do patchelf --set-rpath "\$ORIGIN" "$f"; done
        for f in $L/dri/*.so $L/gbm/*.so; do [ -e "$f" ] && [ ! -L "$f" ] && patchelf --set-rpath "\$ORIGIN/..:\$ORIGIN/../private" "$f"; done
        rm -rf /w/stage$PREFIX/include $L/pkgconfig
    '
mkdir -p "$ROOT/out"
tar -C "$W/stage" -cf - --owner=0 --group=0 opt | xz -T0 -6 > "$ROOT/out/ps4-mesa-webos.tar.xz"
echo "DONE: $ROOT/out/ps4-mesa-webos.tar.xz ($(du -h "$ROOT/out/ps4-mesa-webos.tar.xz" | cut -f1))"
