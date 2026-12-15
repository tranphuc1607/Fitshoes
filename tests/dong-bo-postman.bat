@echo off
REM Bam doi file nay: keo collection moi nhat tu Postman ve repo, commit va push len GitHub.
REM Can dat bien moi truong POSTMAN_API_KEY mot lan (xem tests\README.md).
cd /d "%~dp0"
echo === 1/3 Keo collection tu Postman ===
call node sync-from-postman.js
if errorlevel 1 (
  echo.
  echo Dong bo that bai. Xem loi o tren.
  pause
  exit /b 1
)
cd /d "%~dp0.."
echo.
echo === 2/3 Kiem tra thay doi ===
git status --short tests/postman
git diff --quiet -- tests/postman
if not errorlevel 1 (
  echo Khong co thay doi nao de commit.
  pause
  exit /b 0
)
echo.
echo === 3/3 Commit va push ===
git add tests/postman
git commit -m "Cap nhat collection Postman"
git push
echo.
echo Xong. Vao tab Actions tren GitHub de xem ket qua kiem thu.
pause
