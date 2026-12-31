#!/bin/sh
# Once, on a new Ubuntu server:  sudo sh setup.sh
set -eu
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq docker.io docker-compose-v2 unattended-upgrades fail2ban
# security fixes by themselves, with a restart at night (India time) when one needs it
cat > /etc/apt/apt.conf.d/52hackzy <<'A'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "22:30";
A
# emergency memory, so a busy minute slows things down instead of stopping them
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
printf 'PasswordAuthentication no\nPermitRootLogin no\n' > /etc/ssh/sshd_config.d/00-hackzy.conf
sshd -t && systemctl reload ssh
systemctl enable --now docker fail2ban
usermod -aG docker ubuntu
install -d -o ubuntu -g ubuntu -m 750 /opt/hackzy
echo ready
