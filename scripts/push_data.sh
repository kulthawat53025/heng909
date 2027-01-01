#!/usr/bin/env bash
# commit ไฟล์ข้อมูลที่งานนี้สร้าง แล้ว push ขึ้น main
# ใช้: bash scripts/push_data.sh "ข้อความ commit" ไฟล์หรือโฟลเดอร์...
# ถ้างานอื่น push แทรกไปก่อน จะเริ่มจากของล่าสุดแล้ววางไฟล์ของงานนี้ทับทั้งไฟล์
# ไม่ใช้ rebase เพราะไฟล์ JSON ที่สองงานเขียนพร้อมกันจะชนกันและข้อมูลทั้งรอบจะหาย
set -euo pipefail
msg=$1; shift
git config user.name "set100-bot"
git config user.email "set100-bot@users.noreply.github.com"
git add -- "$@"
if git diff --cached --quiet; then echo "no changes"; exit 0; fi
git commit -qm "$msg"
mine=$(git rev-parse HEAD)
git diff --name-only --diff-filter=d -z "$mine^" "$mine" > "$RUNNER_TEMP/files"
for i in 1 2 3 4 5; do
  git push -q origin HEAD:main && exit 0
  sleep $((i * 3))
  git fetch -q origin main || continue
  git reset -q --hard FETCH_HEAD
  git checkout -q "$mine" --pathspec-from-file="$RUNNER_TEMP/files" --pathspec-file-nul
  git diff --cached --quiet && { echo "already up to date"; exit 0; }
  git commit -qm "$msg"
done
exit 1
