# PS4: let the web engine draw with the PS4's graphics chip (amdgpu) instead of the CPU.
# webapp-mgr.sh loads this file just before starting the engine. Delete it to go back to stock.
WAM_SWITCHES=$(echo "$WAM_SWITCHES" | sed \
    -e 's/--disable-gpu-rasterization//' \
    -e 's/--disable-gpu-vsync//' \
    -e 's/--num-raster-threads=[0-9]*/--num-raster-threads=4/' \
    -e 's/--force-gpu-mem-available-mb=[0-9]*/--force-gpu-mem-available-mb=512/')
WAM_EXTRA_FLAGS="$WAM_EXTRA_FLAGS --enable-gpu-rasterization --enable-zero-copy --enable-oop-rasterization"
export WAM_SWITCHES WAM_EXTRA_FLAGS
