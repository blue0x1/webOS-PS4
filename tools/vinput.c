/* Test tool: a virtual absolute pointer and a virtual keyboard through /dev/uinput.
 * vinput [m X Y | c | k KEYCODE | s MILLISECONDS]...   (m move, c left click, k key press, s sleep) */
#include <fcntl.h>
#include <linux/uinput.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>

static void emit(int fd, int type, int code, int value) {
    struct input_event e;
    memset(&e, 0, sizeof e);
    e.type = type; e.code = code; e.value = value;
    if (write(fd, &e, sizeof e) != sizeof e) perror("write");
}

static int make(const char *name, int pointer) {
    int fd = open("/dev/uinput", O_WRONLY | O_NONBLOCK);
    if (fd < 0) { perror("/dev/uinput"); exit(1); }
    ioctl(fd, UI_SET_EVBIT, EV_KEY);
    ioctl(fd, UI_SET_EVBIT, EV_SYN);
    if (pointer) {
        struct uinput_abs_setup a;
        ioctl(fd, UI_SET_EVBIT, EV_ABS);
        ioctl(fd, UI_SET_KEYBIT, BTN_LEFT);
        ioctl(fd, UI_SET_KEYBIT, BTN_RIGHT);
        memset(&a, 0, sizeof a); a.code = ABS_X; a.absinfo.maximum = 1919; ioctl(fd, UI_ABS_SETUP, &a);
        memset(&a, 0, sizeof a); a.code = ABS_Y; a.absinfo.maximum = 1079; ioctl(fd, UI_ABS_SETUP, &a);
    } else {
        for (int k = 1; k < 249; k++) ioctl(fd, UI_SET_KEYBIT, k);
    }
    struct uinput_setup s;
    memset(&s, 0, sizeof s);
    s.id.bustype = BUS_VIRTUAL; s.id.vendor = 0x054c; s.id.product = pointer ? 0x7001 : 0x7002;
    snprintf(s.name, sizeof s.name, "%s", name);
    if (ioctl(fd, UI_DEV_SETUP, &s) < 0 || ioctl(fd, UI_DEV_CREATE) < 0) { perror("uinput setup"); exit(1); }
    return fd;
}

int main(int argc, char **argv) {
    int p = make("PS4 pointer", 1), k = make("PS4 keys", 0);
    usleep(2500000);    /* time for the screen program to find the new devices */
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "m") && i + 2 < argc) {
            emit(p, EV_ABS, ABS_X, atoi(argv[i + 1])); emit(p, EV_ABS, ABS_Y, atoi(argv[i + 2]));
            emit(p, EV_SYN, SYN_REPORT, 0); i += 2;
        } else if (!strcmp(argv[i], "c")) {
            emit(p, EV_KEY, BTN_LEFT, 1); emit(p, EV_SYN, SYN_REPORT, 0); usleep(80000);
            emit(p, EV_KEY, BTN_LEFT, 0); emit(p, EV_SYN, SYN_REPORT, 0);
        } else if (!strcmp(argv[i], "k") && i + 1 < argc) {
            int c = atoi(argv[++i]);
            emit(k, EV_KEY, c, 1); emit(k, EV_SYN, SYN_REPORT, 0); usleep(80000);
            emit(k, EV_KEY, c, 0); emit(k, EV_SYN, SYN_REPORT, 0);
        } else if (!strcmp(argv[i], "s") && i + 1 < argc) {
            usleep(atoi(argv[++i]) * 1000);
        }
    }
    usleep(300000);
    return 0;
}
