// SPDX-License-Identifier: GPL-3.0-or-later
/* Offline on Linux: cc -D_GNU_SOURCE -std=c11 -O2 tests/u60-sim-test.c -o /tmp/u60-sim-test && /tmp/u60-sim-test */
#include <sys/socket.h>
#include <poll.h>
#undef NDEBUG
#include <assert.h>
#define sendto mock_sendto
#define recvfrom mock_recvfrom
#define poll mock_poll
#define socket mock_socket
#define getsockname mock_getsockname
#define main u60_sim_main
static ssize_t mock_sendto(int, const void *, size_t, int, const struct sockaddr *, socklen_t);
static ssize_t mock_recvfrom(int, void *, size_t, int, struct sockaddr *, socklen_t *);
static int mock_poll(struct pollfd *, nfds_t, int);
static int mock_socket(int, int, int);
static int mock_getsockname(int, struct sockaddr *, socklen_t *);
#include "../src/u60-sim.c"
#undef main

/* Two present cards, one USIM each, independent synthetic AIDs. */
static unsigned char cards[] = {
    0,0, 255,255, 255,255, 255,255, 2,
    1,0,0,0,0,1, 2,7,0,0,0,0,3, 0xa0,0,1, 0,0,0,0,0,0,0,
    1,0,0,0,0,1, 2,7,0,0,0,0,3, 0xa0,0,2, 0,0,0,0,0,0,0
};
static unsigned char reply[128];
static size_t reply_len;
static int changes[8], count, reject_activation, dds_switches;
static uint32_t mock_dds, reply_node = 3, reply_port = 42;

static int mock_socket(int domain, int type, int protocol)
{
    (void)type; (void)protocol;
    assert(domain == AF_QIPCRTR);
    return 997;
}
static int mock_getsockname(int fd, struct sockaddr *sa, socklen_t *len)
{
    (void)fd;
    assert(*len >= sizeof(struct sockaddr_qrtr));
    *(struct sockaddr_qrtr *)sa = (struct sockaddr_qrtr){
        .sq_family = AF_QIPCRTR, .sq_node = 2, .sq_port = 0 };
    *len = sizeof(struct sockaddr_qrtr);
    return 0;
}
static ssize_t mock_sendto(int fd, const void *data, size_t len, int flags, const struct sockaddr *dst, socklen_t dstlen)
{
    (void)fd; (void)flags; (void)dstlen;
    const uint8_t *p = data;
    if (len == sizeof(struct qrtr_ctrl_pkt)) {
        const struct qrtr_ctrl_pkt *q = data;
        if (le32toh(q->cmd) == QRTR_TYPE_NEW_LOOKUP) {
            struct qrtr_ctrl_pkt *r = (struct qrtr_ctrl_pkt *)reply;
            memset(r, 0, sizeof(*r));
            r->cmd = htole32(QRTR_TYPE_NEW_SERVER);
            r->server.service = q->server.service;
            r->server.instance = htole32(1);
            r->server.node = htole32(MODEM_NODE);
            r->server.port = htole32(le32toh(q->server.service) == SERVICE_DSD ? 93 : 80);
            reply_len = sizeof(*r);
            reply_node = ((const struct sockaddr_qrtr *)dst)->sq_node;
            reply_port = QRTR_PORT_CTRL;
            return (ssize_t)len;
        }
    }
    assert(len >= 7 && p[0] == 0 && le16(p+5) == len-7);
    reply_node = 3;
    reply_port = ((const struct sockaddr_qrtr *)dst)->sq_port;
    memcpy(reply,p,7); reply[0] = 2;
    memcpy(reply+7,(uint8_t[]){2,4,0,0,0,0,0},7);
    reply_len = 14;
    if (le16(p+3) == GET_CARD_STATUS) {
        assert(len == 7);
        reply[14] = 0x10; put16(reply+15,sizeof(cards));
        memcpy(reply+17,cards,sizeof(cards)); reply_len = 17+sizeof(cards);
    } else if (le16(p+3) == BIND_SUBSCRIPTION || le16(p+3) == SWITCH_DDS) {
        assert(len == 14);
        assert(p[7]==0x01 && le16(p+8)==4);       /* TLV 1: 4-byte subscription */
        uint32_t sub=le16(p+10) | ((uint32_t)le16(p+12)<<16);
        assert(sub==1 || sub==2);
        if (le16(p+3) == SWITCH_DDS) { mock_dds=sub; dds_switches++; }
    } else if (le16(p+3) == GET_CURRENT_DDS) {
        assert(len == 7);
        reply[14]=0x10; put16(reply+15,4);
        memcpy(reply+17,&mock_dds,4); reply_len=21;
    } else {
        assert(le16(p+3) == CHANGE_PROVISIONING && len >= 12);
        assert(p[7]==1 && le16(p+8)==2 && (p[10]==0 || p[10]==2));
        unsigned slot=p[10]/2, act=p[11];
        assert(act<=1 && count<8);
        changes[count++]=(int)(slot*2+act);
        if (act) {
            assert(len==20 && p[12]==0x10 && le16(p+13)==5 && p[15]==slot+1 && p[16]==3);
            assert(p[17]==0xa0 && p[18]==0 && p[19]==slot+1);
        } else assert(len==12);
        if (act && reject_activation) { reject_activation=0; reply[10]=1; reply[12]=3; }
        else put16(cards+slot*4,act ? slot<<8 : UNASSIGNED);
    }
    put16(reply+5,reply_len-7);
    return (ssize_t)len;
}
static ssize_t mock_recvfrom(int fd, void *data, size_t len, int flags, struct sockaddr *from, socklen_t *fromlen)
{
    (void)fd; (void)flags;
    assert(*fromlen==sizeof(struct sockaddr_qrtr) && len>=reply_len);
    *(struct sockaddr_qrtr *)from=(struct sockaddr_qrtr){.sq_node=reply_node,.sq_port=reply_port};
    memcpy(data,reply,reply_len); return (ssize_t)reply_len;
}
static int mock_poll(struct pollfd *p, nfds_t n, int t) { (void)p; (void)n; (void)t; return 1; }

int main(void)
{
    struct modem m = {.fd=5,.addr={.sq_node=3,.sq_port=42}};
    struct status s;
    assert(!request(&m,GET_CARD_STATUS,NULL,0,&s));
    assert(!strcmp(state(&s),"external") && s.chosen[INTERNAL].valid && s.chosen[EXTERNAL].valid);
    assert(!select_slot(&m,&s,INTERNAL) && count==2 && changes[0]==0 && changes[1]==3);
    assert(mock_dds==2);
    assert(!select_slot(&m,&s,INTERNAL) && count==2);
    assert(mock_dds==2);
    count=0; reject_activation=1;
    assert(select_slot(&m,&s,EXTERNAL) && !strcmp(state(&s),"internal"));
    assert(count==3 && changes[0]==2 && changes[1]==1 && changes[2]==3);
    count=0;
    assert(!select_slot(&m,&s,EXTERNAL) && count==2 && changes[0]==2 && changes[1]==1);
    put16(cards+4,256); count=0;
    assert(!request(&m,GET_CARD_STATUS,NULL,0,&s) && !strcmp(state(&s),"both"));
    assert(!select_slot(&m,&s,EXTERNAL) && count==1 && changes[0]==2);
    cards[32]=0; count=0; /* Absent internal card */
    assert(!request(&m,GET_CARD_STATUS,NULL,0,&s) && !s.chosen[INTERNAL].valid);
    assert(select_slot(&m,&s,INTERNAL) && !count);

    /* Issue #59: both cards active, then external card (slot 0) is unplugged.
     * Even if MPSS temporarily leaves stale gw[0]=0x0000 while card_state[0]=0,
     * state/current_card must resolve cleanly to "internal" without poisoning unexpected. */
    cards[9] = 0;  /* External card absent */
    cards[32] = 1; /* Internal card present */
    put16(cards, 0x0000);
    put16(cards + 4, 0x0100);
    assert(!request(&m, GET_CARD_STATUS, NULL, 0, &s));
    assert(!s.unexpected && !strcmp(state(&s), "internal") && !strcmp(current_card(&s), "internal"));
    put16(cards, UNASSIGNED);
    assert(!request(&m, GET_CARD_STATUS, NULL, 0, &s));
    assert(!s.unexpected && !strcmp(state(&s), "internal") && !strcmp(current_card(&s), "internal"));

    /* Issue #61/#62: physical hot-unplug or cold-boot pre-dial sync-dds updates stale DDS=1 -> 2,
     * and skips redundant SWITCH_DDS writes when GET_CURRENT_DDS already matches target. */
    mock_dds = 1; dds_switches = 0;
    assert(!switch_dds(INTERNAL) && mock_dds == 2 && dds_switches == 1);
    assert(!switch_dds(INTERNAL) && mock_dds == 2 && dds_switches == 1);

    /* Cross-slot GW mapping on a present card must still flag unexpected -> "unknown". */
    cards[9] = 1;
    cards[32] = 0;
    put16(cards + 4, UNASSIGNED);
    put16(cards, 256);
    assert(!request(&m,GET_CARD_STATUS,NULL,0,&s) && !strcmp(state(&s),"unknown"));
    for (size_t i=0;i<sizeof(cards);++i) assert(!parse_status((struct bytes){cards,i},&s));
    puts("offline UIM fixtures passed");
    return 0;
}
