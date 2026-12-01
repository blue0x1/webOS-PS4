/* ps4-input: the controller, a USB keyboard and a USB mouse as a TV remote for webOS.
 *
 * webOS OSE's home screen is made for a touch screen: it has no focus highlight to move with
 * arrow keys, and its screen program (the emulator build) only follows pointing devices that
 * report an absolute position. So this service makes a virtual mouse and a virtual
 * keyboard through /dev/uinput, and turns the real devices into "move the cursor, press OK":
 *
 *   DualShock 4   left stick: move the cursor                Cross: OK (click)      Circle: Back (Escape)
 *                 D-pad, right stick: arrow keys (move the highlight); Cross then presses the highlighted item
 *                 Triangle: Enter key    touchpad press: OK
 *                 Circle twice quickly: asks "Close <app>?" (runs /usr/sbin/ps4-close-prompt)
 *                 R1: Page Down   L1: Page Up   PS button: home screen
 *   Cursor        pushed into the top-right corner: shows the status bar
 *   Keyboard      arrows: move the cursor                Enter: OK (click)      Escape: Back
 *                 keypad Enter: the real Enter key       every other key: as typed
 *   Mouse         movement and left button
 *
 * The real keyboard, mouse and touchpad are grabbed, so the screen program gets them only through
 * the virtual devices. The controller's motion sensor is grabbed too and ignored: webOS takes it
 * for a touch screen (/dev/input/touchscreen0), which gave clicks at a wrong height and crashed
 * the screen program when the controller reconnected.
 *
 * Two virtual devices:
 *   PS4 cursor   a plain mouse: movement and the OK button. Only Qt's mouse plugin reads it
 *                (QT_QPA_GENERIC_PLUGINS=evdevmouse:/dev/input/ps4-cursor in
 *                /var/systemd/system/env/surface-manager.env; this service makes that link), and
 *                it draws the cursor. A udev rule (70-ps4-cursor.rules) takes the "mouse" tag off
 *                it, so webOS's own handler leaves it alone: that handler turned each press into
 *                a touch as well, and the screen program then sent a second click half a screen
 *                higher.
 *   PS4 keys     the keyboard.
 * Start this service before the screen program: it opens the cursor device once, when it starts.
 */
#include <errno.h>
#include <fcntl.h>
#include <linux/uinput.h>
#include <math.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#define SLOTS 32
#define VENDOR 0x054c
#define P_POINTER 0x7001
#define P_KEYS 0x7002
#define P_CURSOR 0x7003
#define CURSOR_LINK "/dev/input/ps4-cursor"
#define DEADZONE 0.18
#define STICK_SPEED 1300.0      /* pixels per second with the stick fully pushed */
#define STEP 36.0               /* pixels for one press of a direction */
#define HOLD_DELAY 0.28         /* seconds before a held direction starts to glide */
#define HOLD_SPEED 620.0        /* pixels per second while it glides */
#define MOUSE_SCALE 1.6
#define DOUBLE_PRESS 0.45       /* seconds between two Circle presses that ask to close the app */
#define CLOSE_PROMPT "/usr/sbin/ps4-close-prompt"
#define SCREEN_W 1920
#define SCREEN_H 1080
#define CORNER 28               /* pixels: size of the top-right corner that shows the status bar */
#define CONF "/run/ps4-input.conf" /* written by ps4-prefs from the Settings app */

/* Settings that the Settings app can change (see read_conf). */
static double stick_speed = STICK_SPEED, mouse_scale = MOUSE_SCALE;
static int double_close = 1, corner_bar = 1;

enum { NONE, PAD, MOUSE, TOUCHPAD, KEYBOARD, SENSOR };
enum { LEFT, RIGHT, UP, DOWN };

static int fds[SLOTS], kind[SLOTS];
static struct input_absinfo ax[SLOTS][4];       /* ABS_X, ABS_Y, ABS_RX, ABS_RY of a pad */
static double stick[SLOTS][4];
static int hat_x[SLOTS], hat_y[SLOTS];
static int dir_count[4];                        /* how many buttons and keys hold each direction */
static double dir_since[4];
static int clicks;                              /* how many buttons and keys hold OK */
static int keys = -1, cursor = -1;
static double px, py;      /* movement not sent yet, in pixels */
/* Where the cursor is. The screen program only gets relative movement and stops the cursor at the
 * screen's edges, so doing the same here keeps this in step once the cursor has touched an edge. */
static double cx = SCREEN_W / 2, cy = SCREEN_H / 2;
static int in_corner;
static int scroll_x[SLOTS], scroll_y[SLOTS];    /* arrow key held by the right stick: -1, 0, 1 */
/* 1 after the right stick moved the highlight: OK then sends Enter (press what is highlighted)
 * instead of clicking at the cursor. Moving the cursor sets it back to 0. */
static int ok_is_enter;

static int bit(const unsigned long *b, int n) { return (b[n / (8 * sizeof(long))] >> (n % (8 * sizeof(long)))) & 1; }

static double now(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return t.tv_sec + t.tv_nsec / 1e9;
}

static void emit(int fd, int type, int code, int value) {
    struct input_event e;
    memset(&e, 0, sizeof e);
    e.type = type; e.code = code; e.value = value;
    if (write(fd, &e, sizeof e) < 0) { /* nothing to do about it */ }
}

static void key(int code, int value) { emit(keys, EV_KEY, code, value); emit(keys, EV_SYN, SYN_REPORT, 0); }

/* Opens an app (or brings it to the front) in its own process, so input never waits. */
static void launch(const char *app) {
    if (fork() == 0) {
        char params[200];
        snprintf(params, sizeof params, "{\"id\":\"%s\",\"params\":{\"displayAffinity\":0}}", app);
        setsid();
        execl("/usr/bin/luna-send", "luna-send", "-n", "1",
              "luna://com.webos.service.applicationmanager/launch", params, (char *)NULL);
        _exit(127);
    }
}

/* Sends the whole pixels of the pending movement; the fraction waits for the next call. */
static void move_pointer(void) {
    int dx = (int)px, dy = (int)py;
    if (!dx && !dy) return;
    px -= dx; py -= dy;
    if (dx) emit(cursor, EV_REL, REL_X, dx);
    if (dy) emit(cursor, EV_REL, REL_Y, dy);
    emit(cursor, EV_SYN, SYN_REPORT, 0);
    if (ok_is_enter) fprintf(stderr, "ps4-input: cursor moved (%d,%d), OK clicks again\n", dx, dy);
    ok_is_enter = 0;

    cx = fmin(fmax(cx + dx, 0), SCREEN_W - 1);
    cy = fmin(fmax(cy + dy, 0), SCREEN_H - 1);
    int corner = cx >= SCREEN_W - CORNER && cy < CORNER;
    if (corner && !in_corner && corner_bar) launch("com.webos.app.statusbar");
    in_corner = corner;
}

/* OK: pressed while at least one button or key holds it. */
static void ok(int down) {
    int before = clicks;
    clicks += down ? 1 : -1;
    if (clicks < 0) clicks = 0;
    if ((before > 0) == (clicks > 0)) return;
    static int as_enter;
    if (clicks > 0) { as_enter = ok_is_enter; fprintf(stderr, "ps4-input: OK as %s\n", as_enter ? "Enter" : "click"); }
    if (as_enter) { key(KEY_ENTER, clicks > 0); return; }
    move_pointer();
    emit(cursor, EV_KEY, BTN_LEFT, clicks > 0);
    emit(cursor, EV_SYN, SYN_REPORT, 0);
}

/* A direction of the D-pad or the arrow keys: one step now, then a glide while it is held. */
static void direction(int d, int down) {
    if (down) {
        if (dir_count[d]++ == 0) {
            dir_since[d] = now();
            if (d == LEFT) px -= STEP;
            else if (d == RIGHT) px += STEP;
            else if (d == UP) py -= STEP;
            else py += STEP;
            move_pointer();
        }
    } else if (dir_count[d] > 0) {
        dir_count[d]--;
    }
}

/* what: 0 keyboard, 2 cursor (a mouse). */
static int make_device(const char *name, int what) {
    int is_pointer = what != 0;
    int fd = open("/dev/uinput", O_WRONLY | O_NONBLOCK);
    if (fd < 0) { perror("/dev/uinput"); exit(1); }
    ioctl(fd, UI_SET_EVBIT, EV_KEY);
    ioctl(fd, UI_SET_EVBIT, EV_SYN);
    if (is_pointer) {
        ioctl(fd, UI_SET_EVBIT, EV_REL);
        ioctl(fd, UI_SET_RELBIT, REL_X);
        ioctl(fd, UI_SET_RELBIT, REL_Y);
        ioctl(fd, UI_SET_KEYBIT, BTN_LEFT);
        ioctl(fd, UI_SET_KEYBIT, BTN_RIGHT);
    } else {
        for (int k = 1; k < 249; k++) ioctl(fd, UI_SET_KEYBIT, k);
    }
    struct uinput_setup s;
    memset(&s, 0, sizeof s);
    s.id.bustype = BUS_VIRTUAL; s.id.vendor = VENDOR; s.id.product = what == 2 ? P_CURSOR : P_KEYS;
    snprintf(s.name, sizeof s.name, "%s", name);
    if (ioctl(fd, UI_DEV_SETUP, &s) < 0 || ioctl(fd, UI_DEV_CREATE) < 0) { perror("uinput"); exit(1); }
    return fd;
}

/* Links CURSOR_LINK to the cursor device's event node (the mouse plugin is given that path). */
static void link_cursor(void) {
    char sys[64] = "", dir[160], node[64] = "";
    if (ioctl(cursor, UI_GET_SYSNAME(sizeof sys), sys) < 0) { perror("UI_GET_SYSNAME"); return; }
    snprintf(dir, sizeof dir, "/sys/devices/virtual/input/%s", sys);
    for (int i = 0; i < 64 && !node[0]; i++) {
        char p[200];
        snprintf(p, sizeof p, "%s/event%d", dir, i);
        if (access(p, F_OK) == 0) snprintf(node, sizeof node, "event%d", i);
    }
    if (!node[0]) { fprintf(stderr, "ps4-input: no event node for the cursor device\n"); return; }
    unlink(CURSOR_LINK);
    if (symlink(node, CURSOR_LINK) < 0) perror(CURSOR_LINK);
    else fprintf(stderr, "ps4-input: %s -> %s\n", CURSOR_LINK, node);
}

static void arrow(int d, int down);

/* Let go of everything a device was holding (it was unplugged or went to sleep). */
static void drop(int i) {
    if (kind[i] == PAD) {
        if (hat_x[i]) arrow(hat_x[i] < 0 ? LEFT : RIGHT, 0);
        if (hat_y[i]) arrow(hat_y[i] < 0 ? UP : DOWN, 0);
        if (scroll_x[i]) arrow(scroll_x[i] < 0 ? LEFT : RIGHT, 0);
        if (scroll_y[i]) arrow(scroll_y[i] < 0 ? UP : DOWN, 0);
    }
    if (kind[i] != NONE) {
        memset(dir_count, 0, sizeof dir_count);
        if (clicks > 0) { clicks = 1; ok(0); }
    }
    close(fds[i]); fds[i] = -1; kind[i] = NONE;
    memset(stick[i], 0, sizeof stick[i]);
    hat_x[i] = hat_y[i] = scroll_x[i] = scroll_y[i] = 0;
}

/* Lines of "name=value". Read again whenever the file changes. */
static void read_conf(void) {
    static struct timespec seen;
    struct stat st;
    if (stat(CONF, &st) < 0 || (st.st_mtim.tv_sec == seen.tv_sec && st.st_mtim.tv_nsec == seen.tv_nsec)) return;
    seen = st.st_mtim;
    FILE *f = fopen(CONF, "r");
    if (!f) return;
    char name[64]; double v;
    while (fscanf(f, " %63[^=]=%lf", name, &v) == 2) {
        if (!strcmp(name, "stick_speed") && v >= 1 && v <= 10) stick_speed = STICK_SPEED * v / 6;
        else if (!strcmp(name, "mouse_speed") && v >= 1 && v <= 10) mouse_scale = MOUSE_SCALE * v / 5;
        else if (!strcmp(name, "double_close")) double_close = v != 0;
        else if (!strcmp(name, "corner_bar")) corner_bar = v != 0;
    }
    fclose(f);
    fprintf(stderr, "ps4-input: settings: stick %.0f px/s, mouse x%.2f, double Circle %s, corner bar %s\n",
            stick_speed, mouse_scale, double_close ? "on" : "off", corner_bar ? "on" : "off");
}

static void scan(void) {
    read_conf();
    for (int i = 0; i < SLOTS; i++) {
        if (fds[i] >= 0) continue;
        char path[32];
        snprintf(path, sizeof path, "/dev/input/event%d", i);
        int fd = open(path, O_RDONLY | O_NONBLOCK);
        if (fd < 0) continue;
        struct input_id id;
        unsigned long kb[KEY_MAX / (8 * sizeof(long)) + 1], rb[4], ab[4];
        memset(kb, 0, sizeof kb); memset(rb, 0, sizeof rb); memset(ab, 0, sizeof ab);
        if (ioctl(fd, EVIOCGID, &id) < 0 || (id.vendor == VENDOR && id.product >= P_POINTER && id.product <= P_CURSOR)) {
            close(fd); continue;
        }
        ioctl(fd, EVIOCGBIT(EV_KEY, sizeof kb), kb);
        ioctl(fd, EVIOCGBIT(EV_REL, sizeof rb), rb);
        ioctl(fd, EVIOCGBIT(EV_ABS, sizeof ab), ab);
        unsigned long props[1] = { 0 };
        ioctl(fd, EVIOCGPROP(sizeof props), props);
        const char *what;
        if (bit(props, INPUT_PROP_ACCELEROMETER)) {
            kind[i] = SENSOR; what = "motion sensor (ignored)";
        } else if (bit(kb, BTN_SOUTH) && bit(ab, ABS_X) && bit(ab, ABS_Y)) {
            kind[i] = PAD; what = "controller";
            static const int codes[4] = { ABS_X, ABS_Y, ABS_RX, ABS_RY };
            for (int a = 0; a < 4; a++)
                if (ioctl(fd, EVIOCGABS(codes[a]), &ax[i][a]) < 0) memset(&ax[i][a], 0, sizeof ax[i][a]);
        } else if (bit(rb, REL_X) && bit(rb, REL_Y) && bit(kb, BTN_LEFT)) {
            kind[i] = MOUSE; what = "mouse";
        } else if (bit(kb, BTN_LEFT) && bit(kb, BTN_TOUCH) && bit(ab, ABS_X)) {
            kind[i] = TOUCHPAD; what = "touchpad";
        } else if (bit(kb, KEY_A) && bit(kb, KEY_ENTER) && bit(kb, KEY_SPACE)) {
            kind[i] = KEYBOARD; what = "keyboard";
        } else {
            close(fd); continue;
        }
        fds[i] = fd;
        int grabbed = kind[i] == PAD ? 0 : ioctl(fd, EVIOCGRAB, 1);
        fprintf(stderr, "ps4-input: %s is a %s%s\n", path, what, grabbed < 0 ? " (could not grab it)" : "");
    }
}

/* A stick axis as -1..1, 0 inside the dead zone. */
static double axis(const struct input_absinfo *a, int value) {
    if (a->maximum <= a->minimum) return 0;
    double v = 2.0 * (value - a->minimum) / (a->maximum - a->minimum) - 1.0;
    double m = fabs(v);
    if (m < DEADZONE) return 0;
    m = (m - DEADZONE) / (1 - DEADZONE);
    return (v < 0 ? -1 : 1) * m * m;
}

/* Arrow keys from the D-pad and the right stick: they move the highlight. Held, they repeat. */
#define REPEAT_DELAY 0.40
#define REPEAT_EVERY 0.13
static const int arrow_code[4] = { KEY_LEFT, KEY_RIGHT, KEY_UP, KEY_DOWN };
static int arrow_count[4];
static double arrow_next[4];
static void arrow(int d, int down) {
    if (down) {
        if (arrow_count[d]++ == 0) { key(arrow_code[d], 1); arrow_next[d] = now() + REPEAT_DELAY; }
        ok_is_enter = 1;
    } else if (arrow_count[d] > 0 && --arrow_count[d] == 0) {
        key(arrow_code[d], 0);
    }
}
static void arrow_repeat(double t) {
    for (int d = 0; d < 4; d++)
        if (arrow_count[d] && t >= arrow_next[d]) { key(arrow_code[d], 2); arrow_next[d] = t + REPEAT_EVERY; }
}

/* The right stick holds an arrow key while it is pushed past half way. */
static void scroll_stick(int *held, double value, int minus, int plus) {
    int want = value < -0.25 ? -1 : value > 0.25 ? 1 : 0;      /* 0.25 after the curve is about half way */
    if (want == *held) return;
    if (*held) arrow(*held < 0 ? minus : plus, 0);
    *held = want;
    if (*held) arrow(*held < 0 ? minus : plus, 1);
}

/* Circle still works as Back on every press; a second press soon after the first also asks
 * whether to close the app in front. The prompt runs as its own process so input never waits. */
static void circle(int down) {
    static double last = -10;
    key(KEY_ESC, down);
    if (!down) return;
    double t = now();
    if (!double_close) return;
    if (t - last > DOUBLE_PRESS) { last = t; return; }
    last = -10;
    if (fork() == 0) {
        setsid();
        execl(CLOSE_PROMPT, CLOSE_PROMPT, (char *)NULL);
        _exit(127);
    }
}

static void pad_event(int i, const struct input_event *e) {
    if (e->type == EV_ABS) {
        switch (e->code) {
        case ABS_X: stick[i][0] = axis(&ax[i][0], e->value); break;
        case ABS_Y: stick[i][1] = axis(&ax[i][1], e->value); break;
        case ABS_RX: stick[i][2] = axis(&ax[i][2], e->value); scroll_stick(&scroll_x[i], stick[i][2], LEFT, RIGHT); break;
        case ABS_RY: stick[i][3] = axis(&ax[i][3], e->value); scroll_stick(&scroll_y[i], stick[i][3], UP, DOWN); break;
        case ABS_HAT0X:
            if (hat_x[i]) arrow(hat_x[i] < 0 ? LEFT : RIGHT, 0);
            hat_x[i] = e->value;
            if (hat_x[i]) arrow(hat_x[i] < 0 ? LEFT : RIGHT, 1);
            break;
        case ABS_HAT0Y:
            if (hat_y[i]) arrow(hat_y[i] < 0 ? UP : DOWN, 0);
            hat_y[i] = e->value;
            if (hat_y[i]) arrow(hat_y[i] < 0 ? UP : DOWN, 1);
            break;
        }
    } else if (e->type == EV_KEY && e->value != 2) {
        switch (e->code) {
        case BTN_SOUTH: ok(e->value); break;                    /* Cross: OK */
        case BTN_EAST: circle(e->value); break;                 /* Circle: Back; twice: close app */
        case BTN_NORTH: key(KEY_ENTER, e->value); break;        /* Triangle: the Enter key */
        case BTN_TR: key(KEY_PAGEDOWN, e->value); break;        /* R1: next page */
        case BTN_TL: key(KEY_PAGEUP, e->value); break;          /* L1: previous page */
        case BTN_MODE: if (e->value) launch("com.webos.app.home"); break;   /* PS: home */
        }
    }
}

static void keyboard_event(const struct input_event *e) {
    if (e->type != EV_KEY) return;
    switch (e->code) {
    case KEY_LEFT: if (e->value != 2) direction(LEFT, e->value); return;
    case KEY_RIGHT: if (e->value != 2) direction(RIGHT, e->value); return;
    case KEY_UP: if (e->value != 2) direction(UP, e->value); return;
    case KEY_DOWN: if (e->value != 2) direction(DOWN, e->value); return;
    case KEY_ENTER: if (e->value != 2) ok(e->value); return;
    case KEY_KPENTER: key(KEY_ENTER, e->value); return;
    }
    if (e->code < 249) key(e->code, e->value);      /* every other key as typed, repeats included */
}

static void mouse_event(const struct input_event *e) {
    if (e->type == EV_REL) {
        if (e->code == REL_X) px += e->value * mouse_scale;
        else if (e->code == REL_Y) py += e->value * mouse_scale;
    } else if (e->type == EV_KEY && e->value != 2 && e->code == BTN_LEFT) {
        ok(e->value);
    } else if (e->type == EV_SYN) {
        move_pointer();
    }
}

int main(void) {
    signal(SIGCHLD, SIG_IGN);                       /* close prompts exit on their own */
    for (int i = 0; i < SLOTS; i++) fds[i] = -1;
    cursor = make_device("PS4 cursor", 2);
    keys = make_device("PS4 keys", 0);
    link_cursor();
    double last = now(), scanned = 0;
    for (;;) {
        double t = now();
        if (t - scanned >= 2.0) { scan(); scanned = t; }

        struct pollfd p[SLOTS];
        int slot[SLOTS], n = 0;
        for (int i = 0; i < SLOTS; i++)
            if (fds[i] >= 0) { p[n].fd = fds[i]; p[n].events = POLLIN; p[n].revents = 0; slot[n++] = i; }
        poll(p, n, 16);

        for (int j = 0; j < n; j++) {
            int i = slot[j];
            if (p[j].revents & (POLLERR | POLLHUP | POLLNVAL)) { drop(i); continue; }
            if (!(p[j].revents & POLLIN)) continue;
            struct input_event ev[32];
            ssize_t r = read(fds[i], ev, sizeof ev);
            if (r < 0) { if (errno != EAGAIN && errno != EINTR) drop(i); continue; }
            for (size_t k = 0; k < r / sizeof ev[0]; k++) {
                if (kind[i] == PAD) pad_event(i, &ev[k]);
                else if (kind[i] == MOUSE) mouse_event(&ev[k]);
                else if (kind[i] == KEYBOARD) keyboard_event(&ev[k]);
                else if (kind[i] == SENSOR) continue;
                else if (ev[k].type == EV_KEY && ev[k].code == BTN_LEFT && ev[k].value != 2) ok(ev[k].value);
            }
        }

        t = now();
        arrow_repeat(t);
        double dt = t - last;
        last = t;
        if (dt > 0.1) dt = 0.1;
        double vx = 0, vy = 0;
        for (int i = 0; i < SLOTS; i++)
            if (kind[i] == PAD) {   /* the left stick moves the cursor */
                vx += stick[i][0] * stick_speed;
                vy += stick[i][1] * stick_speed;
            }
        if (dir_count[LEFT] && t - dir_since[LEFT] > HOLD_DELAY) vx -= HOLD_SPEED;
        if (dir_count[RIGHT] && t - dir_since[RIGHT] > HOLD_DELAY) vx += HOLD_SPEED;
        if (dir_count[UP] && t - dir_since[UP] > HOLD_DELAY) vy -= HOLD_SPEED;
        if (dir_count[DOWN] && t - dir_since[DOWN] > HOLD_DELAY) vy += HOLD_SPEED;
        if (vx || vy) { px += vx * dt; py += vy * dt; move_pointer(); }
    }
}
