# Checks waiting for bw

What only bw can confirm: the feel of the app on a real iPhone, real AI answers, and figures about bw's own log. It is one list, in the order a person walks through the app, so everything is checked in one sitting. Steps an e2e or unit test already proves are not here.

How to use it: do part 1 in one go (about 20 minutes, estimated), let part 2 happen by itself, and do part 3 at the computer. Report by number: "all fine except 4b, 7c", with a screenshot where it helps. A failure becomes an issue; a passed step is deleted from this file, and the tasks it closes are ticked in [ROADMAP.md](ROADMAP.md).

Adding a check: put it in the stop of its page, merged into an existing step when one is close. If a test can prove it, write the test instead.

## Part 1: one walk on the iPhone (about 20 minutes)

Before starting: the prod app opened from the Home Screen icon (if it is not installed: open the prod URL in Safari, Share → Add to Home Screen), signed in with the account in the group `ai`, sound on, and one meal in reach to photograph.

**1. Open without a signal (2 min)**
- 1a. Turn on airplane mode, close the app fully and open it again: the splash screen shows, the app fills the screen, and the status bar has the page's colour.
- 1b. Still in airplane mode: 饮食 → 拍照, photograph the meal. It is listed as waiting. Turn airplane mode off. (M3-03)
- 1c. In light mode, go to the Home Screen and come back a few times: is there a flash, and is it white or black?

**2. 今天 (1 min)**
- 2a. Tap through the three tabs quickly, in light and in dark: the capsule moves smoothly, and the old screen turns into the new one without an empty moment. The same when you go back from 设置 or 进度 with 返回, and with a swipe from the left edge. Then scroll down in 进度, open a lift and come back both ways: the page is where you left it, without showing its top first. (M7-38, M7-41, M7-45)
- 2b. The cards read well with your data: nothing cut off, and the energy, protein and weight figures are right.

**3. 今天 → 设置 (3 min)**
- 3a. 锁屏通知 → turn on → Allow → 发一条测试通知, then lock the phone: it arrives, and a tap opens 设置.
- 3b. 数据和备份 → 导出全部数据（JSON） → save to Files. Then 从文件导入: the file can be picked, and the sheet says the records are already here.
- 3c. 诊断 (last row): is there an error in the list? If so, 复制 and send it.

**4. 饮食 (3 min)**
- 4a. The photo from 1b now asks for confirmation: the foods and grams are close, and saving logs it at the time it was taken. (M3-03, M3-05, M3-06)
- 4b. 写一句话来记: describe a meal in one sentence: the estimate is close, and its questions can be answered or skipped. Delete it afterwards if you did not eat it. (M3-10)

**5. 训练: a short test workout (5 min)**

Start a blank workout with two exercises you do not normally train, so your records stay clean. It is deleted in 6b.
- 5a. Tap the weight and type two digits: they replace the old number instead of being added behind it. With the keyboard still open, tap 完成: the set is done at once, with that weight. (M1-23)
- 5b. Complete a set, tap 少休息 until about 30 seconds are left, and stay on the page (do the same in the steps below): the sound comes at the end, and the countdown in the set panel turns blue. During the rest its pill and the ⋯ beside it are easy to hit. (M1-30)
- 5c. Complete a set and lock the phone: "休息结束" arrives within about a second of the end and names the next set, and a tap opens the workout. (M5-02)
- 5d. Complete a set, tap 多休息 once, switch to 今天 and wait: the notification comes at the new time, and the screen stays on.
- 5e. Complete a set, open another app until the rest is over, and come back: one beep. Complete one more on the page: the sound still plays.
- 5f. Finish: the summary reads well.

**6. 训练: history and library (2 min)**
- 6a. 训练历史: open a workout far down and go back, once by 返回 and once by a swipe from the left edge: the list is where you left it, and the card you tapped is at its full size as the page slides in. (M1-20, M1-29)
- 6b. Open the test workout, tap a set and delete it in its sheet (从这次训练删除这一组), then delete the workout. (M1-27)
- 6c. 训练历史 → 补记一次训练: the plan day picked for yesterday is the one that was due, and the weights are those of your last time. Close it without logging. (M1-34)
- 6d. 动作库: search "double track row pull back", tap 让 AI 查一下: it offers 器械划船. Then search "seal row": the form is filled in sensibly, and no field hides behind the keyboard. Close it without saving. (M1-16)
- 6e. 训练计划 → your plan → 每周训练量: the days a week are yours, and what it calls 偏少 makes sense. (M9-14)

**7. 今天 → 进度 (3 min)**
- 7a. 体重: slide a finger along the chart: the line stays under the finger without stutter. (M4-17)
- 7b. 今天 → 进度 → 围度 → 记围度: type a number and tap 记下 while the keyboard is open: the number is saved. (M4-18)
- 7c. 杠铃卧推, 杠铃深蹲 or 传统硬拉 → 和力量举选手比: the group (sex, body weight, age) is yours, and the note under 怎么比的 is clear. The rows under 和力量举选手比 in the strength card on 进度 show the same percentage, or the same distance (还差 … kg) while the lift is under 5%. (ticks M8-03)
- 7d. 从第一天起: the opening animation is smooth, the figures match your log, and 换个说法 → 换一个 gives facts that are true for you.
- 7e. 进度 → 它对你的了解 (last row): each fact is true. Open 维持体重: the full days and the energy are believable. On 开练时间, 不对，我来改 opens the iOS time wheel; 用回推算的 puts it back.

**8. 今天 → 教练 (2 min)**
- 8a. Ask "我的卧推为什么停了？" (or a lift you train) and two more questions: the answer appears as it is written, names real figures from your log, and says what it read. (ticks M6-03, M6-04)

**9. As a stranger (1 min)**
- 9a. In a private Safari tab, open the prod URL with `/about`: the clips play as each comes on screen (Low Power Mode may stop them).
- 9b. 用示例数据试试 opens 今天 filled with the sample.
- 9c. In the same tab, `/about` → 加到手机桌面: the buttons it names are the ones your Safari shows. In the installed app, 设置 has no such row. (M7-40)

## Part 2: as you use the app (nothing to look for)

These need a certain day or a real workout. Train and eat as usual; say something only when one of them is wrong or never comes.

At the next real workout:
- One set takes 5 seconds or less to log with one hand.
- Only the exercise you are doing is open, the others are one row each. Going to another exercise, and back to correct a finished one, takes one tap and nothing jumps away from your thumb. (M1-22)
- Suggested weights, warm-up sets and swap suggestions suit your gym and your bar. 每边 on a barbell set names plates your gym has. (M1-18)
- A new record's plates and tag feel right and do not hold you up.

When their day comes:

| When | What should happen |
|---|---|
| Monday after 08:00 | "上周总结" arrives as the first row of the card under the weight; the figures match last week and the Chinese reads naturally |
| A day with 12 or more sets, and over a quarter of the protein still to eat | One protein notification between 18:00 and 21:00 (up to 23:00 if you usually train late) |
| Breakfast, 05:00 to 11:00 | Once your usual breakfast is known, it is offered with the right foods and portions |
| A muscle under 5 sets for two weeks | Today shows 训练量提醒, and the plan change it suggests makes sense |
| A lift stuck for three weeks or more | The amber verdict is right; after a workout, "N 周没涨" arrives with an AI reason whose numbers match the card |
| The card says 练轻一周 | 开始轻松周 halves the sets for seven days, then the full plan returns |
| Two measuring days four weeks apart | 涨的是不是肌肉 gives a verdict you believe |
| After a deploy | "有新版本" appears, and a tap updates |

## Part 3: at the computer

Each block is for Windows PowerShell and can be done on its own.

**A. Both text evals: done on 2026-12-28.** The coach eval passed. The report eval passed 34 of 36, and after a fix 11 of 12 on the four weeks it changed (M5-10). Nothing to run now; the steps stay for the next prompt change (about $0.28). Start Docker Desktop and wait until it is running, then:

```powershell
cd C:\dev\gainframe
git checkout main
git pull
pnpm install
pnpm db:up
if (-not (Test-Path apps\api\.env)) { Copy-Item apps\api\.env.example apps\api\.env }
aws login --profile gainframe
$env:ANTHROPIC_API_KEY = aws ssm get-parameter --name /gainframe/dev/anthropic-api-key --with-decryption --query Parameter.Value --output text --profile gainframe
pnpm eval:both --out C:\eval
```

If something is missing, the command says what and how to fix it before it spends anything. At the end it prints the folder with `summary-report.md` and `coach-report.md`: send both files, also when one did not pass ("exit code 1" then only means that). They hold made-up data only.

To run only the report eval (at most about $0.12, no Docker needed), use the block above without `pnpm db:up` and end it with:

```powershell
pnpm eval:summary --out C:\eval\summary-report.md
```

Add `--cases "low-back-volume,cut-on-pace"` to run only the weeks a change touches.

**B. Browser, about 5 minutes**
- Open the prod URL and sign in: the weight, the measurement from 7b and the workouts from the phone are there. If records are still only on dev: on dev, 设置 → 数据和备份 → 导出全部数据, then on prod 从文件导入.
- GitHub → Settings → Advanced Security (under "Security and quality"): turn on Dependabot alerts and Dependabot security updates.
- AWS → SNS: each alarm topic has a confirmed email subscription (`docs/debugging.md`).

**C. Photo eval data.** Copy `m01.jpg` and `labels.json` from the project's `eval-meals` folder into `C:\eval\meals`; merge the case into an existing `labels.json`. The full set is M3-09.

**D. Strix scan of dev, about USD 0.5 to 2 and 10 minutes (M7-06).** Strix needs WSL2 (Microsoft's Windows Subsystem for Linux, with Ubuntu).
1. `wsl --version`. If it is missing: `wsl --install -d Ubuntu`, restart, then Docker Desktop → Settings → Resources → WSL integration → turn on Ubuntu.
2. In Ubuntu (`wsl -d Ubuntu`): `python3 --version` (3.12 or later), `sudo apt update`, `sudo apt install -y pipx`, `pipx install strix-agent==1.8.0` (Strix, Apache-2.0, from PyPI), `pipx ensurepath`, `git clone https://github.com/brianwong0819/gainframe ~/gainframe`, `exit`.
3. In PowerShell, with the dev URL from the dev Deploy run's Apply step:

```powershell
cd C:\dev\gainframe
aws login --profile gainframe
$env:LLM_API_KEY = aws ssm get-parameter --name /gainframe/dev/anthropic-api-key --with-decryption --query Parameter.Value --output text --profile gainframe
$env:STRIX_LLM = "anthropic/claude-sonnet-5-5"
$env:WSLENV = "LLM_API_KEY:STRIX_LLM"
wsl -d Ubuntu -- bash -lc "cd ~/gainframe && git pull && strix -n -t ./ -t <dev URL> --scan-mode quick"
```

The first run pulls a 2 GB image. Send the report from `~/gainframe/strix_runs/` (it names the dev URL and no secret). Findings go into `docs/security.md`.
