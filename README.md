![webOS & PS4](assets/webos.jpeg)

<h1 align="center">webOS for PS4</h1>

<p align="center">
  <a href="https://github.com/blue0x1/webOS-PS4/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/blue0x1/webOS-PS4/total?label=downloads"></a>
  <a href="https://github.com/blue0x1/webOS-PS4/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/blue0x1/webOS-PS4?style=flat"></a>
  <img alt="webOS OSE 2.28" src="https://img.shields.io/badge/webOS-OSE%202.28-a50034">
  <img alt="PS4" src="https://img.shields.io/badge/PS4-Multiboot-003791">
</p>

webOS OSE 2.28 (LG's open-source TV system) for the PS4, as a system for [PS4 Multiboot](https://github.com/blue0x1/ps4-multiboot).

![webOS home screen on the PS4](assets/home.jpg)

## Features

- **Home screen:** Home, Apps, Store and Settings tabs, a big card for the chosen app, and rows of your apps
- **Store:** installs apps from the PS4 Store and the webOS Homebrew Channel
- **Apps:** YouTube, Jellyfin, Web Browser, Media Gallery, Video Player, Camera, Video Call, 2048
- **Controller:** the DualShock 4 works as a TV remote: stick moves the cursor, D-pad moves the highlight, Cross is OK, Circle is Back, PS button goes home, Circle twice closes the app
- **Pairing:** plug the DualShock 4 in once by USB, then the PS button connects it over Bluetooth
- **Keyboard and mouse:** USB or Bluetooth
- **Settings:** Wi-Fi, Bluetooth page, stick and touchpad speed, sound output
- **Sound:** over HDMI to the TV, or the controller's headphone jack
- **Graphics:** the web engine draws on the PS4's GPU, with the PS4 Mesa from PS4 Multiboot
- **Status bar:** push the cursor into the top-right corner

## Install

1. Set up [PS4 Multiboot](https://github.com/blue0x1/ps4-multiboot) (payload, `bzImage`, `initramfs.cpio.gz`, `bootargs.txt`).
2. Download `webos-ps4-rootfs.tar.xz` from the [releases](../../releases) and copy it to `/user/home/` on the PS4 with GoldHEN's FTP. Keep its name.
3. Run the payload and pick webOS in the menu.

## Build

- `scripts/build-mesa-webos.sh`: PS4 Mesa for webOS (needs the PS4 Multiboot Mesa patches)
- `store/build.py`: the Store app
- `tools/make-image.py`: makes the rootfs image from a set-up PS4

## License

GPL-2.0. webOS OSE and the other parts keep their own licenses.
