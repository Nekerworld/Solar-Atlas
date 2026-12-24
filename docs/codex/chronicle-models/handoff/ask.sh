#!/bin/bash
# ask.sh <이름> <질문 파일> [그림…] : queue.sh로 끝낸 묶음의 같은 대화에 검수 의견을 이어서 보낸다(Git Bash).
# 답은 out/<이름>.r1.md, r2.md … 에 남는다.
H="$(cd "$(dirname "$0")" && pwd)"; R="$(cd "$H/../../../.." && pwd)"; O="${CODEX_OUT:-$HOME/.solar-atlas-codex}"
win() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
n=$1; msg=$(win "$(realpath "$2")"); shift 2; img=(); for f in "$@"; do img+=("--image=$(win "$(realpath "$f")")"); done
id=$(grep -m1 -oE '"thread_id":"[^"]+"' "$O/$n.jsonl" | cut -d'"' -f4); [ -z "$id" ] && { echo "$n 의 대화를 찾지 못함"; exit 1; }
k=1; while [ -e "$O/$n.r$k.jsonl" ]; do k=$((k+1)); done
cd "$R" && codex exec resume -c approval_policy='"never"' -c sandbox_mode='"workspace-write"' -m gpt-6.2-sol -c model_reasoning_effort='"medium"' \
  --json -o "$(win "$O/$n.r$k.md")" "${img[@]}" "$id" - < "$msg" > "$O/$n.r$k.jsonl" 2> "$O/$n.r$k.err"
echo "$(date +%T) $n 답변 $k 종료 코드 $?"; cat "$O/$n.r$k.md"
