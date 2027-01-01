// SPDX-License-Identifier: GPL-3.0-or-later
/* B31 Dual-SIM UIM provisioning & DSD DDS controller on QRTR node 3.
 * Wire layout follows libqmi data/qmi-service-uim.json & qmi-service-dsd.json. */
#include <endian.h>
#include <errno.h>
#include <fcntl.h>
#include <linux/qrtr.h>
#include <poll.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/file.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>

#define SERVICE_UIM 11
#define SERVICE_DSD 42
#define GET_CURRENT_DDS     0x004f
#define SWITCH_DDS          0x004e
#define BIND_SUBSCRIPTION   0x0027
#define GET_CARD_STATUS     0x002f
#define CHANGE_PROVISIONING 0x0038
#define UNASSIGNED          0xffff
#define MODEM_NODE          3

enum slot { EXTERNAL = 0, INTERNAL = 1 };
static const char *const names[] = { "external", "internal" };

struct app {
    bool     valid;
    unsigned index;
    unsigned aid_len;
    unsigned app_state;
    uint8_t  aid[255];
};

struct status {
    uint16_t   gw[2];
    uint8_t    card_state[2];
    struct app chosen[2];
    bool       unexpected;
};

struct modem {
    int                  fd;
    struct sockaddr_qrtr addr;
    uint16_t             txn;
};

struct bytes {
    const uint8_t *p;
    size_t         n;
};

static unsigned le16(const uint8_t *p) { return p[0] | ((unsigned)p[1] << 8); }
static void put16(uint8_t *p, unsigned x) { p[0] = (uint8_t)x; p[1] = (uint8_t)(x >> 8); }

static const uint8_t *take(struct bytes *b, size_t n)
{
    if (n > b->n) return NULL;
    const uint8_t *p = b->p;
    b->n -= n;
    b->p += n;
    return p;
}

/* GW indexes are zero-based card:app. Activation uses a one-based slot and
 * the live AID. An already provisioned app disambiguates multi-app cards. */
static bool parse_status(struct bytes b, struct status *s)
{
    const uint8_t *head = take(&b, 9);
    if (!head) return false;
    memset(s, 0, sizeof(*s));
    s->gw[0] = (uint16_t)le16(head);
    s->gw[1] = (uint16_t)le16(head + 4);
    for (unsigned slot = 0; slot < head[8]; ++slot) {
        const uint8_t *card = take(&b, 6);
        if (!card) return false;
        if (slot <= INTERNAL) s->card_state[slot] = card[0];
        unsigned matches = 0;
        for (unsigned i = 0; i < card[5]; ++i) {
            const uint8_t *app = take(&b, 7);
            if (!app) return false;
            unsigned len = app[6];
            const uint8_t *aid = take(&b, len);
            if (!aid || !take(&b, 7)) return false;
            if (slot > INTERNAL || card[0] != 1 || (app[0] != 1 && app[0] != 2)) continue;
            /* A classic SIM may have no AID; a USIM needs its actual AID. */
            if (app[0] == 2 && !len) continue;
            if (s->gw[slot] != UNASSIGNED && s->gw[slot] != ((slot << 8) | i)) continue;
            struct app *choice = &s->chosen[slot];
            choice->valid = (++matches == 1);
            choice->index = i;
            choice->aid_len = len;
            choice->app_state = app[1];
            memcpy(choice->aid, aid, len);
        }
    }
    for (unsigned i = 0; i < 2; ++i) {
        if (s->gw[i] != UNASSIGNED && !s->chosen[i].valid &&
            !((s->gw[i] >> 8) == i && s->card_state[i] != 1))
            s->unexpected = true;
    }
    return !b.n;
}

static const char *state(const struct status *s)
{
    if (s->unexpected) return "unknown";
    bool ext_on = (s->gw[0] != UNASSIGNED && s->chosen[0].valid);
    bool int_on = (s->gw[1] != UNASSIGNED && s->chosen[1].valid);
    if (ext_on) return int_on ? "both" : "external";
    return int_on ? "internal" : "none";
}

static int64_t now_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (int64_t)t.tv_sec * 1000 + t.tv_nsec / 1000000;
}

static ssize_t receive(int fd, uint8_t *buf, size_t cap, struct sockaddr_qrtr *from, int64_t deadline)
{
    for (;;) {
        int64_t left = deadline - now_ms();
        struct pollfd p = { .fd = fd, .events = POLLIN };
        int rc = left > 0 ? poll(&p, 1, (int)left) : 0;
        if (!rc) { errno = ETIMEDOUT; return -1; }
        if (rc < 0) { if (errno == EINTR) continue; return -1; }
        socklen_t len = sizeof(*from);
        ssize_t n = recvfrom(fd, buf, cap, MSG_TRUNC, (struct sockaddr *)from, &len);
        if (n < 0 && errno == EINTR) continue;
        if (n >= 0 && ((size_t)n > cap || len != sizeof(*from))) { errno = EMSGSIZE; return -1; }
        return n;
    }
}

static int discover(struct modem *m, unsigned service)
{
    struct sockaddr_qrtr ctrl = {0}, from;
    struct qrtr_ctrl_pkt lookup = { .cmd = htole32(QRTR_TYPE_NEW_LOOKUP) };
    socklen_t len = sizeof(ctrl);
    m->fd = socket(AF_QIPCRTR, SOCK_DGRAM | SOCK_CLOEXEC, 0);
    if (m->fd < 0 || getsockname(m->fd, (struct sockaddr *)&ctrl, &len) < 0) return -1;
    ctrl.sq_port = QRTR_PORT_CTRL;
    lookup.server.service = htole32(service);
    if (sendto(m->fd, &lookup, sizeof(lookup), 0, (struct sockaddr *)&ctrl, len) < 0) return -1;
    int64_t deadline = now_ms() + 3000;
    for (;;) {
        struct qrtr_ctrl_pkt msg;
        ssize_t n = receive(m->fd, (uint8_t *)&msg, sizeof(msg), &from, deadline);
        if (n < 0) return -1;
        if (n != sizeof(msg) || from.sq_port != QRTR_PORT_CTRL || from.sq_node != ctrl.sq_node ||
            le32toh(msg.cmd) != QRTR_TYPE_NEW_SERVER || le32toh(msg.server.service) != service ||
            le32toh(msg.server.node) != MODEM_NODE || !msg.server.port) continue;
        /* Match the default service instance, as libqrtr does for qrtr://3. */
        if ((le32toh(msg.server.instance) >> 8) != 0) continue;
        m->addr = (struct sockaddr_qrtr){
            .sq_family = AF_QIPCRTR,
            .sq_node   = MODEM_NODE,
            .sq_port   = le32toh(msg.server.port)
        };
        return 0;
    }
}

/* Returns 0 on confirmed success, 1 on an explicit QMI rejection, -1 when
 * the outcome is uncertain. No non-idempotent message is retransmitted. */
static int request_result(struct modem *m, unsigned id, const uint8_t *payload, size_t len,
                          struct status *s, uint32_t *dds)
{
    uint8_t tx[300] = {0}, rx[16384];
    put16(tx + 1, ++m->txn);
    put16(tx + 3, id);
    put16(tx + 5, (unsigned)len);
    if (len) memcpy(tx + 7, payload, len);
    if (sendto(m->fd, tx, len + 7, 0, (struct sockaddr *)&m->addr, sizeof(m->addr)) < 0) goto fail;
    int64_t deadline = now_ms() + 5000;
    for (;;) {
        struct sockaddr_qrtr from;
        ssize_t n = receive(m->fd, rx, sizeof(rx), &from, deadline);
        if (n < 0) goto fail;
        if (from.sq_node != m->addr.sq_node || from.sq_port != m->addr.sq_port || n < 7 ||
            rx[0] != 2 || le16(rx + 1) != m->txn || le16(rx + 3) != id) continue;
        if (le16(rx + 5) != (unsigned)n - 7) break;
        struct bytes b = { rx + 7, (size_t)n - 7 };
        bool result = false, have_value = false;
        while (b.n) {
            const uint8_t *tlv = take(&b, 3);
            if (!tlv) goto malformed;
            unsigned size = le16(tlv + 1);
            const uint8_t *v = take(&b, size);
            if (!v) goto malformed;
            if (*tlv == 2) {
                if (result || size != 4) goto malformed;
                if (le16(v)) {
                    fprintf(stderr, "u60-sim: QMI message 0x%04x rejected (QMI error 0x%04x)\n", id, le16(v + 2));
                    return 1;
                }
                result = true;
            } else if (s && *tlv == 0x10) {
                if (have_value || !parse_status((struct bytes){ v, size }, s)) goto malformed;
                have_value = true;
            } else if (dds && *tlv == 0x10) {
                if (have_value || size != 4) goto malformed;
                *dds = le16(v) | ((uint32_t)le16(v + 2) << 16);
                have_value = true;
            }
        }
        if (result && ((!s && !dds) || have_value)) return 0;
        break;
    }
malformed:
    errno = EPROTO;
fail:
    fprintf(stderr, "u60-sim: QMI message 0x%04x: %s\n", id, strerror(errno));
    return -1;
}

static int request(struct modem *m, unsigned id, const uint8_t *payload, size_t len, struct status *s)
{
    return request_result(m, id, payload, len, s, NULL);
}

/* UIM provisioning alone does not update the modem's default data
 * subscription.  Bind the DSD client and switch DDS to the newly selected
 * slot, otherwise the first WDS Start Network ends in CallFailed (14). */
static int switch_dds(enum slot target)
{
    struct modem dsd = { .fd = -1 };
    uint8_t payload[7] = { 0x01, 0x04, 0, 0, 0, 0, 0 };
    uint8_t bind_payload[7] = { 0x01, 0x04, 0, 0, 0, 0, 0 };
    uint32_t want = target == EXTERNAL ? 1 : 2;
    uint32_t got = 0;
    int rc = -1;
    payload[3] = (uint8_t)want;
    bind_payload[3] = (uint8_t)want;
    if (discover(&dsd, SERVICE_DSD)) {
        perror("u60-sim: QRTR DSD lookup on node 3");
        goto out;
    }
    if (!request_result(&dsd, GET_CURRENT_DDS, NULL, 0, NULL, &got) && got == want) {
        rc = 0;
        goto out;
    }
    if (request_result(&dsd, BIND_SUBSCRIPTION, bind_payload, sizeof(bind_payload), NULL, NULL))
        fprintf(stderr, "u60-sim: DSD bind subscription %u failed (continuing)\n", want);
    if (request_result(&dsd, SWITCH_DDS, payload, sizeof(payload), NULL, NULL)) goto out;
    for (int i = 0; i < 30; ++i) {
        usleep(100000);
        if (!request_result(&dsd, GET_CURRENT_DDS, NULL, 0, NULL, &got) && got == want) {
            rc = 0;
            break;
        }
    }
    if (rc) fprintf(stderr, "u60-sim: DSD DDS did not switch to %s (last DDS=%u)\n", names[target], got);
out:
    if (dsd.fd >= 0) close(dsd.fd);
    return rc;
}

static int read_active_wds_sub(void)
{
    static const char *const paths[] = { "/tmp/run/u60-5g.env", "/tmp/u60-5g.state" };
    for (size_t i = 0; i < 2; ++i) {
        FILE *fp = fopen(paths[i], "r");
        if (!fp) continue;
        bool ready = false;
        int wds = 0;
        char line[256];
        while (fgets(line, sizeof(line), fp)) {
            if (!strncmp(line, "READY=1", 7) &&
                (line[7] == '\0' || line[7] == '\n' || line[7] == '\r'))
                ready = true;
            else if (!strncmp(line, "WDS_SUBSCRIPTION=1", 18) &&
                     (line[18] == '\0' || line[18] == '\n' || line[18] == '\r'))
                wds = 1;
            else if (!strncmp(line, "WDS_SUBSCRIPTION=2", 18) &&
                     (line[18] == '\0' || line[18] == '\n' || line[18] == '\r'))
                wds = 2;
        }
        fclose(fp);
        if (ready && (wds == 1 || wds == 2))
            return wds;
    }
    return 0;
}

static const char *current_card(const struct status *s)
{
    const char *selected = state(s);
    if (strcmp(selected, "both")) return selected;

    int wds = read_active_wds_sub();
    if (wds == 1) return names[EXTERNAL];
    if (wds == 2) return names[INTERNAL];

    struct modem dsd = { .fd = -1 };
    uint32_t dds = 0;
    selected = "unknown";
    if (discover(&dsd, SERVICE_DSD)) {
        perror("u60-sim: QRTR DSD lookup on node 3");
    } else if (!request_result(&dsd, GET_CURRENT_DDS, NULL, 0, NULL, &dds)) {
        if (dds == 1) selected = names[EXTERNAL];
        if (dds == 2) selected = names[INTERNAL];
    }
    if (dsd.fd >= 0) close(dsd.fd);
    return selected;
}

static int change(struct modem *m, enum slot slot, const struct app *activate)
{
    uint8_t payload[265] = { 1, 2, 0, slot == EXTERNAL ? 0 : 2, activate != NULL };
    size_t len = 5;
    if (activate) {
        payload[5] = 0x10;
        put16(payload + 6, activate->aid_len + 2);
        payload[8] = (uint8_t)(slot + 1);
        payload[9] = (uint8_t)activate->aid_len;
        memcpy(payload + 10, activate->aid, activate->aid_len);
        len += 5 + activate->aid_len;
    }
    return request(m, CHANGE_PROVISIONING, payload, len, NULL);
}

/* Read back asynchronous UIM changes. Never advance on a stale snapshot. */
static bool observe(struct modem *m, struct status *s, enum slot slot, uint16_t index)
{
    for (int i = 0; i < 8; ++i) {
        if (i) usleep(250000);
        if (request(m, GET_CARD_STATUS, NULL, 0, s)) return false;
        if (!s->unexpected && s->gw[slot] == index) return true;
    }
    fprintf(stderr, "u60-sim: %s session did not reach requested state (live: %s)\n", names[slot], state(s));
    return false;
}

static bool same_app(const struct app *a, const struct app *b)
{
    return a->valid && b->valid && a->index == b->index && a->aid_len == b->aid_len &&
           !memcmp(a->aid, b->aid, a->aid_len);
}

static int select_slot(struct modem *m, struct status *s, enum slot target)
{
    enum slot old = target == EXTERNAL ? INTERNAL : EXTERNAL;
    struct app wanted = s->chosen[target], previous = s->chosen[old];
    bool removed = s->gw[old] != UNASSIGNED;
    if (s->unexpected || !wanted.valid) {
        fprintf(stderr, "u60-sim: unsupported session mapping or no unambiguous SIM/USIM on %s slot\n", names[target]);
        return 1;
    }
    if (removed) {
        if (change(m, old, NULL) || !observe(m, s, old, UNASSIGNED)) return 1;
    }
    if (!same_app(&wanted, &s->chosen[target])) {
        fprintf(stderr, "u60-sim: target application changed during switch\n");
        goto restore;
    }
    if (s->gw[target] == UNASSIGNED) {
        int rc = change(m, target, &wanted);
        if (rc > 0) goto restore;
        if (rc < 0) return 1; /* A timed-out activation may still complete. */
        if (!observe(m, s, target, (uint16_t)((target << 8) | wanted.index))) return 1;
    }
    if (s->gw[old] != UNASSIGNED || !same_app(&wanted, &s->chosen[target])) {
        fprintf(stderr, "u60-sim: final session verification failed\n");
        return 1;
    }
    if (switch_dds(target)) return 1;
    puts(names[target]);
    return 0;
restore:
    if (removed && !request(m, GET_CARD_STATUS, NULL, 0, s) && !strcmp(state(s), "none") &&
        same_app(&previous, &s->chosen[old])) {
        fprintf(stderr, "u60-sim: attempting to restore %s session\n", names[old]);
        if (!change(m, old, &previous)) observe(m, s, old, (uint16_t)((old << 8) | previous.index));
    }
    return 1;
}

int main(int argc, char **argv)
{
    bool current  = (argc == 2 && !strcmp(argv[1], "current"));
    bool info     = (argc == 2 && !strcmp(argv[1], "info"));
    bool query    = current || info || (argc == 2 && !strcmp(argv[1], "status"));
    bool sync_dds = (argc == 3 && !strcmp(argv[1], "sync-dds") &&
                     (!strcmp(argv[2], "internal") || !strcmp(argv[2], "external")));
    if (!query && !sync_dds &&
        !(argc == 3 && !strcmp(argv[1], "set") &&
          (!strcmp(argv[2], "internal") || !strcmp(argv[2], "external")))) {
        fprintf(stderr, "usage: u60-sim status | current | info | set <internal|external> | sync-dds <internal|external>\n");
        return 2;
    }

    int lock = open("/var/lock/u60-sim.lock", O_CREAT | O_RDWR | O_CLOEXEC | O_NOFOLLOW, 0600);
    int locked = -1;
    if (lock >= 0) {
        for (int tries = 0; tries < 20; ++tries) {
            locked = flock(lock, LOCK_NB | (query ? LOCK_SH : LOCK_EX));
            if (locked == 0 || (errno != EWOULDBLOCK && errno != EAGAIN)) break;
            usleep(50000);
        }
    }
    if (lock < 0 || locked < 0) {
        perror("u60-sim: lock");
        if (current) puts("unknown");
        else if (info) puts("{\"ok\":false,\"session\":\"unknown\",\"current\":\"unknown\"}");
        if (lock >= 0) close(lock);
        return 1;
    }

    if (sync_dds) {
        int dds_rc = switch_dds(!strcmp(argv[2], "internal") ? INTERNAL : EXTERNAL) ? 1 : 0;
        close(lock);
        return dds_rc;
    }

    struct modem m = { .fd = -1 };
    struct status s;
    memset(&s, 0, sizeof(s));
    int rc = 1;
    const char *selected = "unknown";

    if (discover(&m, SERVICE_UIM)) {
        perror("u60-sim: QRTR UIM lookup on node 3");
    } else if (!request(&m, GET_CARD_STATUS, NULL, 0, &s)) {
        if (info) {
            const char *sess = state(&s);
            const char *cur  = current_card(&s);
            printf("{\"ok\":%s,\"session\":\"%s\",\"current\":\"%s\","
                   "\"has_external\":%s,\"has_internal\":%s,"
                   "\"ext_card\":%u,\"int_card\":%u,"
                   "\"ext_ready\":%s,\"int_ready\":%s}\n",
                   s.unexpected ? "false" : "true",
                   sess, cur,
                   s.chosen[EXTERNAL].valid ? "true" : "false",
                   s.chosen[INTERNAL].valid ? "true" : "false",
                   (unsigned)s.card_state[EXTERNAL],
                   (unsigned)s.card_state[INTERNAL],
                   (s.chosen[EXTERNAL].valid && s.chosen[EXTERNAL].app_state == 7) ? "true" : "false",
                   (s.chosen[INTERNAL].valid && s.chosen[INTERNAL].app_state == 7) ? "true" : "false");
            rc = s.unexpected ? 1 : 0;
        } else if (current) {
            selected = current_card(&s);
            rc = !strcmp(selected, "unknown");
        } else if (query) {
            puts(state(&s));
            rc = s.unexpected ? 1 : 0;
        } else {
            rc = select_slot(&m, &s, !strcmp(argv[2], "internal") ? INTERNAL : EXTERNAL);
        }
    } else if (info) {
        puts("{\"ok\":false,\"session\":\"unknown\",\"current\":\"unknown\"}");
    }

    if (current) puts(selected);
    if (m.fd >= 0) close(m.fd);
    close(lock);

    /* Let modemd refresh its cached SIM identity and reconnect after any
     * attempted write, including a timeout with an uncertain modem state. */
    if (!query && m.txn > 1) {
        int wake = open("/tmp/.u60-force-slow", O_CREAT | O_WRONLY | O_NONBLOCK | O_NOFOLLOW | O_CLOEXEC, 0600);
        if (wake >= 0) close(wake);
    }
    return rc;
}
