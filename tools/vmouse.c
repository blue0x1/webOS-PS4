/* Test tool: a virtual relative mouse through /dev/uinput.
 * vmouse [r DX DY | c | s MILLISECONDS]...   (r relative move, c left click, s sleep) */
#include <fcntl.h>
#include <linux/uinput.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>
static int fd;
static void ev(int type, int code, int value) {
    struct input_event e; memset(&e, 0, sizeof e);
    e.type = type; e.code = code; e.value = value;
    if (write(fd, &e, sizeof e) < 0) perror("write");
}
int main(int argc, char **argv) {
    fd = open("/dev/uinput", O_WRONLY | O_NONBLOCK);
    if (fd < 0) { perror("uinput"); return 1; }
    ioctl(fd, UI_SET_EVBIT, EV_KEY); ioctl(fd, UI_SET_EVBIT, EV_REL); ioctl(fd, UI_SET_EVBIT, EV_SYN);
    ioctl(fd, UI_SET_KEYBIT, BTN_LEFT); ioctl(fd, UI_SET_KEYBIT, BTN_RIGHT);
    ioctl(fd, UI_SET_RELBIT, REL_X); ioctl(fd, UI_SET_RELBIT, REL_Y); ioctl(fd, UI_SET_RELBIT, REL_WHEEL);
    struct uinput_setup s; memset(&s, 0, sizeof s);
    s.id.bustype = BUS_VIRTUAL; s.id.vendor = 0x1234; s.id.product = 2; strcpy(s.name, "Test mouse");
    if (ioctl(fd, UI_DEV_SETUP, &s) < 0 || ioctl(fd, UI_DEV_CREATE) < 0) { perror("setup"); return 1; }
    usleep(2500000);
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "r") && i + 2 < argc) { ev(EV_REL, REL_X, atoi(argv[i + 1])); ev(EV_REL, REL_Y, atoi(argv[i + 2])); ev(EV_SYN, 0, 0); i += 2; }
        else if (!strcmp(argv[i], "c")) { ev(EV_KEY, BTN_LEFT, 1); ev(EV_SYN, 0, 0); usleep(90000); ev(EV_KEY, BTN_LEFT, 0); ev(EV_SYN, 0, 0); }
        else if (!strcmp(argv[i], "s") && i + 1 < argc) usleep(atoi(argv[++i]) * 1000);
    }
    usleep(300000);
    return 0;
}
