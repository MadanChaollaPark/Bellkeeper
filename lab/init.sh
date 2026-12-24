#!/bin/sh
export PATH=/usr/bin:/bin:/sbin:/usr/sbin HOME=/root
/bin/busybox --install -s
trap 'poweroff -f' EXIT
set -e
mount -t proc proc /proc
mount -t sysfs sysfs /sys
mount -t securityfs securityfs /sys/kernel/security
mount -t devtmpfs devtmpfs /dev
mkdir -p /dev/pts /dev/shm
mount -t devpts devpts /dev/pts
mount -t tmpfs tmpfs /tmp
chmod 1777 /tmp /dev/shm
chown 1000:1000 /home/sandbox /sandbox
ip link set lo up
uname -r
cat /sys/kernel/security/lsm
echo
openshell --version
openshell-sandbox --version
node --version
cd /bellkeeper
/usr/bin/node /bellkeeper/guest.mjs
echo BELLKEEPER_GUEST_OK
