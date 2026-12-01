/* Test tool: a fake controller through /dev/uinput, to test ps4-input without touching the real one.
 * Moves the pointer to the bottom left corner, then onto the apps button, and presses Cross. */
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
int main(void) {
    fd = open("/dev/uinput", O_WRONLY | O_NONBLOCK);
    if (fd < 0) { perror("uinput"); return 1; }
    ioctl(fd, UI_SET_EVBIT, EV_KEY); ioctl(fd, UI_SET_EVBIT, EV_ABS); ioctl(fd, UI_SET_EVBIT, EV_SYN);
    ioctl(fd, UI_SET_KEYBIT, BTN_SOUTH); ioctl(fd, UI_SET_KEYBIT, BTN_EAST);
    for (int c = ABS_X; c <= ABS_Y; c++) {
        struct uinput_abs_setup a; memset(&a, 0, sizeof a);
        a.code = c; a.absinfo.maximum = 255; a.absinfo.value = 128; ioctl(fd, UI_ABS_SETUP, &a);
    }
    struct uinput_setup s; memset(&s, 0, sizeof s);
    s.id.bustype = BUS_VIRTUAL; s.id.vendor = 0x1234; s.id.product = 1; strcpy(s.name, "Test controller");
    if (ioctl(fd, UI_DEV_SETUP, &s) < 0 || ioctl(fd, UI_DEV_CREATE) < 0) { perror("setup"); return 1; }
    ev(EV_ABS, ABS_X, 128); ev(EV_ABS, ABS_Y, 128);
    sleep(4);                                       /* ps4-input looks for new devices every 2 s */
    ev(EV_ABS, ABS_X, 0); ev(EV_ABS, ABS_Y, 255); usleep(2500000);      /* to the bottom left corner */
    ev(EV_ABS, ABS_X, 191); ev(EV_ABS, ABS_Y, 64); usleep(600000);      /* about 120 px right and up */
    ev(EV_ABS, ABS_X, 128); ev(EV_ABS, ABS_Y, 128); usleep(400000);
    ev(EV_KEY, BTN_SOUTH, 1); usleep(90000); ev(EV_KEY, BTN_SOUTH, 0);
    usleep(500000);
    return 0;
}
