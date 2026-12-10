#!/usr/bin/env bash
# Aggiorna AGS Rapportini sulla VM 10.34.2.6 con l'immagine costruita sul PC.
# Sulla VM gira anche RMM sullo stesso disco Docker: lo script controlla lo spazio prima di copiare
# e rimuove l'immagine precedente, altrimenti ogni aggiornamento lascia ~1,5 GB sul disco.
set -euo pipefail

VM=agsmedia@10.34.2.6
SSH=(ssh -i ~/.ssh/id_ed25519_openrmm "$VM")
MIN_LIBERI_GB=5

cd "$(dirname "$0")/.."
docker compose build app

liberi=$("${SSH[@]}" 'df -BG --output=avail "$(docker info -f "{{.DockerRootDir}}")" | tail -1 | tr -dc 0-9')
if (( liberi < MIN_LIBERI_GB )); then
  echo "Sulla VM restano solo ${liberi} GB per Docker (minimo ${MIN_LIBERI_GB}): libera spazio prima di aggiornare." >&2
  exit 1
fi

vecchia=$("${SSH[@]}" 'docker image inspect -f "{{.Id}}" ags-rapportini:latest 2>/dev/null || true')
docker save ags-rapportini:latest | gzip -1 | "${SSH[@]}" 'gunzip | docker load'
"${SSH[@]}" "cd /opt/ags-rapportini && docker compose up -d
  nuova=\$(docker image inspect -f '{{.Id}}' ags-rapportini:latest)
  # Rimuove la versione precedente (fallisce senza danni se un container la usa ancora)
  if [ -n '$vecchia' ] && [ '$vecchia' != \"\$nuova\" ]; then docker rmi '$vecchia' >/dev/null 2>&1 && echo 'Immagine precedente rimossa'; fi
  sleep 10
  curl -sk -o /dev/null -w 'AGS Rapportini: %{http_code}\n' https://10.34.2.6:8444/login
  curl -sk -o /dev/null -w 'RMM: %{http_code}\n' https://10.34.2.6/
  df -h \"\$(docker info -f '{{.DockerRootDir}}')\" | tail -1"
