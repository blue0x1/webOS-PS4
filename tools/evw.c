/* Test tool: writes events into an input device, as if it had sent them.
 * evw /dev/input/eventN [TYPE CODE VALUE | s MILLISECONDS]...   (a SYN report follows every event) */
#include <fcntl.h>
#include <linux/input.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
int main(int argc, char **argv) {
    if (argc < 2) return 1;
    int fd = open(argv[1], O_WRONLY);
    if (fd < 0) { perror(argv[1]); return 1; }
    for (int i = 2; i < argc; ) {
        if (!strcmp(argv[i], "s") && i + 1 < argc) { usleep(atoi(argv[i + 1]) * 1000); i += 2; continue; }
        if (i + 2 >= argc) break;
        struct input_event e[2];
        memset(e, 0, sizeof e);
        e[0].type = atoi(argv[i]); e[0].code = atoi(argv[i + 1]); e[0].value = atoi(argv[i + 2]);
        e[1].type = EV_SYN;
        if (write(fd, e, sizeof e) != sizeof e) perror("write");
        i += 3;
    }
    return 0;
}
