#!/bin/bash
# ORCA-ORIGIN: pós-instalação do deb/rpm do fork. Mesmo endurecimento do script do upstream
# (resources/linux/packaging/after-install.sh), mas só na pasta do Orca Origin e SEM criar
# /usr/bin/orca-ide: esse comando pertence ao Orca oficial.
set -e

for dir in "/opt/Orca Origin" /opt/orca-origin; do
  # Nunca endurecer através de um link simbólico: chmod seguiria o link para fora do pacote.
  if [ -d "$dir" ] && [ ! -L "$dir" ]; then
    chmod go-w "$dir" || true
    if command -v find >/dev/null 2>&1; then
      find "$dir" -xdev \( -type d -o -type f \) \( -perm -020 -o -perm -002 \) -exec chmod go-w {} \; || true
    fi
    sandbox="$dir/chrome-sandbox"
    # O sandbox do Chromium precisa de setuid onde user namespaces sem privilégio estão desligados.
    if [ -f "$sandbox" ] && [ ! -L "$sandbox" ]; then
      chmod 4755 "$sandbox" || true
    fi
  elif [ -L "$dir" ]; then
    echo "orca-origin: $dir is a symlink; skipping sandbox setup" >&2
  fi
done

exit 0
