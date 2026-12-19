#!/usr/bin/env bash
# Shared exact-revision CPU avatar dependency setup. No model weights or media.
# Avoid partial clone's lazy object fetch during checkout (12/19 setup exit 124).
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?RUNNER_TEMP is required}"
revision=887c7fc0581cd58ec68ab5f3951722befa861109
upstream=https://github.com/Ampixa/talkinghead.git
venv="$RUNNER_TEMP/face"
if [[ -e "$venv" ]]; then
  echo "REFUSE_EXISTING_FACE_ENV" >&2
  exit 1
fi
src="$(mktemp -d "$RUNNER_TEMP/face-source.XXXXXX")"
trap 'rm -rf -- "$src"' EXIT
# Fetch all objects of the exact shallow revision BEFORE checkout: no partial
# clone, no mutable tag, no unbounded checkout download. Refuse a different SHA.
git -C "$src" init --quiet
git -C "$src" remote add origin "$upstream"
timeout 300s env GIT_TERMINAL_PROMPT=0 git -C "$src" -c http.lowSpeedLimit=1024 -c http.lowSpeedTime=60 fetch --quiet --depth=1 --no-tags origin "$revision"
test "$(git -C "$src" rev-parse FETCH_HEAD)" = "$revision"
timeout 90s git -C "$src" fsck --connectivity-only --no-dangling
timeout 90s env GIT_NO_LAZY_FETCH=1 GIT_TERMINAL_PROMPT=0 git -C "$src" checkout --quiet --detach "$revision"
test "$(git -C "$src" rev-parse HEAD)" = "$revision"
test -z "$(git -C "$src" status --porcelain)"
echo "FACE_PINNED_SOURCE_VERIFIED $revision"
python -m venv "$venv"
source "$venv/bin/activate"
timeout 120s python -m pip install --no-cache-dir --index-url https://pypi.org/simple 'pip==25.3' 'filelock==3.20.0' 'typing-extensions==4.12.2' 'networkx==3.4.2' 'jinja2==3.1.6' 'fsspec==2025.10.0' 'sympy==1.13.1'
timeout 240s python -m pip install --no-cache-dir --no-deps 'torch==2.5.1+cpu' --index-url https://download.pytorch.org/whl/cpu
# Keep the previously used source revision and Pillow/Torch versions.
# This is only dependency installation, never a render retry.
timeout 600s python -m pip install --no-cache-dir --disable-pip-version-check --retries 2 --timeout 60 --index-url https://pypi.org/simple "$src" 'Pillow==11.3.0'
python -c "import torch,onnxruntime,ampixa_talkinghead; assert torch.version.cuda is None and 'CPUExecutionProvider' in onnxruntime.get_available_providers() and ampixa_talkinghead.__version__ == '0.1.0'; print('FACE_CPU_BACKENDS_READY',torch.__version__,onnxruntime.__version__,ampixa_talkinghead.__version__)"
