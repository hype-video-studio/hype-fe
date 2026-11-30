#!/usr/bin/env bash
set -euo pipefail

revision=${SSH_ORIGINAL_COMMAND:-}
if [[ ! $revision =~ ^[a-f0-9]{40}$ ]]; then
  echo 'Expected a Git commit SHA' >&2
  exit 1
fi

cd /opt/hype-fe
exec 9<>.release.lock
flock 9
export HYPE_FE_IMAGE="hype-fe:$revision"

container=$(docker compose ps -aq hype-fe)
previous_image=''
if [[ -n $container ]]; then
  previous_image=$(docker inspect --format '{{.Config.Image}}' "$container")
fi

docker load --quiet
docker image inspect "$HYPE_FE_IMAGE" >/dev/null

if ! docker compose up -d --no-deps --pull never --wait --wait-timeout 60 hype-fe; then
  docker compose logs --tail 60 hype-fe >&2
  if [[ -n $previous_image ]]; then
    HYPE_FE_IMAGE="$previous_image" docker compose up -d --no-deps --pull never --wait --wait-timeout 60 hype-fe
  fi
  exit 1
fi

while read -r tag; do
  image="hype-fe:$tag"
  if [[ $tag =~ ^[a-f0-9]{40}$ && $image != "$HYPE_FE_IMAGE" && $image != "$previous_image" ]]; then
    docker image rm "$image" >/dev/null || true
  fi
done < <(docker image ls hype-fe --format '{{.Tag}}')
