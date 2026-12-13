#!/bin/sh
# 手机和电脑共享同一份静态构建。只增加私有网络地址，不监听所有接口。
set -eu
cd "$(dirname "$0")/.."
LAN_IP=${LAN_IP:-$(ipconfig getifaddr en0 2>/dev/null || true)}
export LAN_IP
export ARENA_PORT=${ARENA_PORT:-8090}
node --input-type=module -e '
  import { networkInterfaces } from "node:os"
  const ip=process.env.LAN_IP
  const local=Object.values(networkInterfaces()).flat().some(n=>n.address===ip&&n.family==="IPv4")
  if(!local||! /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip)){
    console.error("请用 LAN_IP 指定本机 Wi-Fi 的私有 IPv4 地址")
    process.exit(1)
  }
'
docker compose -p gods-arena-mobile -f docker-compose.yml -f docker-compose.lan.yml up --build -d --wait
printf '同一局域网下打开 http://%s:%s/\n' "$LAN_IP" "$ARENA_PORT"
