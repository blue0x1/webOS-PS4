/* Test tool: a fake controller through /dev/uinput that presses the buttons named on the
 * command line, one after another (tr = R1, tl = L1, ps = PS, east = Circle, south = Cross).
 * D-pad: dr dl du dd (held hold: dr4 = 0.4 s ... add a digit for tenths of a second).
 * Stick pushes: rr rl ru rd (right stick), lr ll lu ld (left stick, held 0.4 s).
 *   fakebtn ps        fakebtn tr tr tl      fakebtn rr rr south */
#include <fcntl.h>
#include <linux/uinput.h>
#include <stdio.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>
static int fd;
static void ev(int type, int code, int value) {
    struct input_event e[2];
    memset(e, 0, sizeof e);
    e[0].type = type; e[0].code = code; e[0].value = value; e[1].type = EV_SYN;
    if (write(fd, e, sizeof e) < 0) perror("write");
}
static int code(const char *n) {
    if (!strcmp(n, "tr")) return BTN_TR;
    if (!strcmp(n, "tl")) return BTN_TL;
    if (!strcmp(n, "ps")) return BTN_MODE;
    if (!strcmp(n, "east")) return BTN_EAST;
    if (!strcmp(n, "south")) return BTN_SOUTH;
    return -1;
}
int main(int argc, char **argv) {
    fd = open("/dev/uinput", O_WRONLY | O_NONBLOCK);
    if (fd < 0) { perror("uinput"); return 1; }
    ioctl(fd, UI_SET_EVBIT, EV_KEY); ioctl(fd, UI_SET_EVBIT, EV_ABS); ioctl(fd, UI_SET_EVBIT, EV_SYN);
    int all[] = { BTN_SOUTH, BTN_EAST, BTN_TL, BTN_TR, BTN_MODE };
    for (unsigned k = 0; k < sizeof all / sizeof all[0]; k++) ioctl(fd, UI_SET_KEYBIT, all[k]);
    int axes[] = { ABS_X, ABS_Y, ABS_RX, ABS_RY };
    for (int k = 0; k < 4; k++) { int c = axes[k];
        struct uinput_abs_setup a; memset(&a, 0, sizeof a);
        a.code = c; a.absinfo.maximum = 255; a.absinfo.value = 128; ioctl(fd, UI_ABS_SETUP, &a);
    }
    for (int c = ABS_HAT0X; c <= ABS_HAT0Y; c++) {
        struct uinput_abs_setup a; memset(&a, 0, sizeof a);
        a.code = c; a.absinfo.minimum = -1; a.absinfo.maximum = 1; ioctl(fd, UI_ABS_SETUP, &a);
    }
    struct uinput_setup s; memset(&s, 0, sizeof s);
    s.id.bustype = BUS_VIRTUAL; s.id.vendor = 0x1234; s.id.product = 3; strcpy(s.name, "Test controller");
    if (ioctl(fd, UI_DEV_SETUP, &s) < 0 || ioctl(fd, UI_DEV_CREATE) < 0) { perror("setup"); return 1; }
    for (int k = 0; k < 4; k++) ev(EV_ABS, axes[k], 128);
    sleep(4);                                   /* ps4-input looks for new devices every 2 s */
    for (int i = 1; i < argc; i++) {
        const char *n = argv[i];
        if (strlen(n) == 2 && (n[0] == 'r' || n[0] == 'l') && strchr("rlud", n[1])) {
            int ax = n[0] == 'r' ? (strchr("rl", n[1]) ? ABS_RX : ABS_RY) : (strchr("rl", n[1]) ? ABS_X : ABS_Y);
            int v = strchr("rd", n[1]) ? 255 : 0;
            ev(EV_ABS, ax, v); usleep(n[0] == 'r' ? 150000 : 400000); ev(EV_ABS, ax, 128); usleep(600000);
            continue;
        }
        if (n[0] == 'd' && n[1] && strchr("rlud", n[1])) {
            int ax = strchr("rl", n[1]) ? ABS_HAT0X : ABS_HAT0Y, v = strchr("rd", n[1]) ? 1 : -1;
            int tenths = n[2] ? n[2] - '0' : 1;
            ev(EV_ABS, ax, v); usleep(tenths * 100000); ev(EV_ABS, ax, 0); usleep(600000);
            continue;
        }
        int c = code(argv[i]);
        if (c < 0) { fprintf(stderr, "unknown button %s\n", argv[i]); continue; }
        ev(EV_KEY, c, 1); usleep(80000); ev(EV_KEY, c, 0); usleep(600000);
    }
    usleep(500000);
    return 0;
}
