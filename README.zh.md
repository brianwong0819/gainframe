# 积肌 Gainframe

[English](README.md) · 简体中文

**[打开在线演示](https://gainframe.pages.dev/about)**：点一下就载入 8 周示例数据，不用注册。

<a href="https://gainframe.pages.dev/about/film.mp4"><img src="docs/media/film-poster.jpg" width="820" alt="播放 49 秒介绍片：Gainframe 的名字，旁边的手机上是今天页"></a>

介绍片（49 秒，英文，有声音）跟着一条线走：从一直不动的体重，到终于上升的体重。

积肌（Gainframe）是一个离线优先的网页应用，给吃不胖、练不大的人用。它把训练和饮食放在一起，算出今天还差多少蛋白质、哪个动作卡住了、下一步改什么。可以添加到手机主屏幕，支持中文和英文、浅色和深色。

<table>
  <tr>
    <td width="33%" valign="top" rowspan="2">
      <img src="docs/media/workout-zh.gif" width="260" alt="完成一组杠铃深蹲，休息计时随即开始"><br>
      <b>点一下记好一组。</b>上次的重量已经填好，休息计时自动开始。
    </td>
    <td width="33%" valign="top">
      <img src="docs/media/protein-zh.gif" width="260" alt="加上常吃的午餐，今天还差的蛋白质随即更新"><br>
      <b>知道今天还差多少。</b>常吃的那几餐，点一下就记好。
    </td>
    <td width="33%" valign="top">
      <img src="docs/media/muscles-zh.gif" width="260" alt="人体图显示每个肌群 7 天内的组数"><br>
      <b>看到漏练了哪里。</b>人体图显示每个肌群最近 7 天的组数。
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/media/journey-zh.gif" width="260" alt="一张用自己的记录算出来的趣味数据卡片，点一下换一个"><br>
      <b>回头看看。</b>用自己的记录算出来的趣味数据，看到走了多远。
    </td>
  </tr>
</table>

动图里是示例数据。

- **训练**：按天轮转的计划、超级组、计时和有氧记录，做满目标次数后建议加重量。
- **饮食**：内置马来西亚食物和常见食物的营养表，目标按记录的饮食和体重调整，也可以用一张照片或一句话估算。
- **进度**：体重和力量趋势，停滞检测（给出原因和一个改法），每周报告。
- **教练**：根据用户自己的记录回答训练和营养问题，其他话题一律婉拒。

调用 AI 模型的功能（食物估算、文字分析、教练、查动作）只对允许名单里的账号开放，因为每次调用都要花钱。记录、趋势和建议不用账号就能用；备份和锁屏通知需要一个免费账号。示例数据里的 AI 内容是预先存好的。

## 架构

```mermaid
flowchart TB
  subgraph device["手机或浏览器"]
    ui["Next.js 静态导出<br/>可安装的 PWA"]
    db[("IndexedDB<br/>设备上的数据以它为准")]
    sync["同步引擎<br/>outbox、推送和拉取"]
    ui <--> db
    db <--> sync
  end

  subgraph aws["AWS ap-southeast-1，由 Terraform 管理"]
    cdn["CloudFront"]
    s3["S3<br/>静态网站"]
    api["Lambda：API<br/>Hono"]
    coach["Lambda：教练<br/>流式回答"]
    jobs["Lambda：后台任务<br/>提醒、报告、分析"]
    cron["EventBridge Scheduler"]
    auth["Cognito<br/>邮箱或 Google 登录"]
  end

  pg[("Neon<br/>Postgres")]
  claude["Claude API"]
  push["Web Push 服务"]

  ui -->|"页面和 API 请求"| cdn
  sync -->|"/api/sync"| cdn
  ui -->|"登录"| auth
  cdn -->|"/*"| s3
  cdn -->|"/api/*"| api
  cdn -->|"/api/coach"| coach
  api -->|"启动"| jobs
  cron --> jobs
  api --> pg
  coach --> pg
  jobs --> pg
  api --> claude
  coach --> claude
  jobs --> claude
  jobs --> push
```

网页端用 TypeScript、React、Next.js、Tailwind CSS、Motion、Dexie 和 Serwist，API 用 Hono 和 Drizzle，两边共用一个包，里面是 Zod schema 和业务规则。系统的现状见 [docs/architecture.md](docs/architecture.md)。仓库里的其他文档是英文。

## 工程决策

1. **数据以设备为准**。健身房常常没信号，所以每次写入都在同一个事务里存进 IndexedDB 和 outbox，之后再同步。冲突按行处理，以最后的修改为准。拉取依据每个用户的版本计数，不依据时钟，所以不会漏掉提交较慢的事务。有一个[端到端测试](apps/web/e2e/offline.spec.ts)会关掉服务器再记录一次训练。[ADR-0003](docs/adr/0003-data-model-and-sync.md)

2. **先用规则，再用 AI**。加重量、停滞、目标和提醒都是[纯函数](packages/shared/src/domain)，在设备上运行：免费、离线可用、有单元测试。只有看照片、读一句话、回答问题或写文字时才调用模型。在每周报告和停滞分析里，模型不能自己写数字：它只写事实的名字，数值由代码填入。[什么时候用 AI](docs/ai.md#when-to-use-ai)

3. **AI 功能都配评测**。食物估算、每周报告和教练各有一个[放在仓库里的评测程序](apps/api/evals)，用固定的题目比较不同模型和提示词版本，同时列出质量指标和每次调用的成本。提示词是带版本号的文件，每条保存的结果都记下它用的版本。[评测](docs/ai.md#evals-the-ai-part-of-the-portfolio)

4. **每次合并自动部署，有风险才停下**。GitHub Actions 通过 OIDC 登录 AWS，不保存任何 AWS 密钥。合并后先部署 dev 并做冒烟测试，再部署 prod。如果部署计划会删除或替换资源，或者数据库迁移不是只做新增，就等人批准；prod 部署失败会自动回滚到上一个版本。[ADR-0009](docs/adr/0009-automatic-prod-deploy.md)

5. **iPhone 锁屏后仍然有效的休息计时**。锁屏后 iOS 会暂停网页应用，所以计时分三层：页面本身、回到应用时显示正确的状态、休息结束时由一个等待中的 Lambda 函数发出推送通知。[ADR-0005](docs/adr/0005-ios-rest-timer.md)、[ADR-0011](docs/adr/0011-rest-alarm-job.md)

6. **运行成本从设计上就接近零**。没有任何按小时计费的东西：不用 NAT 网关、负载均衡、容器或一直运行的数据库，每个 AWS 服务在这个规模下要么一直免费，要么按请求付费。AI 开销由允许名单、每人每天的次数上限和预付余额控制。[成本监控](docs/infra.md#cost-watch)

所有决策和当时比较过的选项都在[架构决策记录](docs/adr/README.md)里。

## 实测结果

### AI 评测

2026 年 12 月 27 日用 Claude Haiku 5.5 运行。两项评测用的都是固定的虚构案例，测的是模型和提示词，不代表真实使用情况。成本按官方定价计算。

| 评测 | 题目 | 结果 | 成本 |
|---|---|---|---|
| 教练 | 58 个判断该回答还是婉拒的问题，加 16 个关于一位虚构用户记录的问题，每题 3 次 | 离题问题 100% 婉拒，该回答的问题没有一个被拒，数据题有 98% 的运行通过检查（调用了正确的工具、引用了预期数字、没有编造记录以外的日期） | 每个回答 USD 0.00028 |
| 每周报告 | 9 个虚构的周，每个 3 次 | 27 次通过 26 次，全部第一次就返回有效结果。没通过的那次说训练量偏低，但没给出组数 | 每次调用约 USD 0.002 |

每周报告到第三次评测才通过。第一次 27 次过 0 次：2,048 token 的上限把模型的思考也算在内，几乎每条回复都被截断，所以线上的周报很可能只有数字、没有文字（[#480](https://github.com/brianwong0819/gainframe/pull/480)）。第二次 27 次过 4 次：名称填进去之后超出了文字长度上限，单位也重复出现（[#486](https://github.com/brianwong0819/gainframe/pull/486)）。完整经过写成了一篇[文章](docs/blog/2026-12-28-weekly-report-eval.md)（英文）。照片估算的准确度还没有测。

### 生产环境

dev 和 prod 是两套独立的环境，用同一份 Terraform 创建。Pull request 会收到[以评论形式贴出的部署计划](https://github.com/brianwong0819/gainframe/pull/469#issuecomment-8065126363)，合并后自动[部署](https://github.com/brianwong0819/gainframe/actions/runs/52105850769)：先 dev，做冒烟测试，再 prod。

prod API 截至 2026 年 12 月 27 日的一周：404 次调用，0 错误，0 限流。这是个人应用，请求量很小，其中还包括每次部署时做的检查。

<img src="docs/media/aws-api-week.png" width="820" alt="prod API 函数一周的 CloudWatch 指标：404 次调用，没有错误，没有限流">

同一天两个环境的 10 个 CloudWatch 告警，全部正常。它们监控函数错误、限流和错误日志，出事时发邮件。

<img src="docs/media/aws-alarms.png" width="820" alt="dev 和 prod 的 10 个 CloudWatch 告警列表，状态都是 OK">

## 本地开发

需要 Node 24、pnpm（通过 Corepack）和 Docker Desktop。

```
pnpm install
pnpm --filter web dev                     # 网页端 http://localhost:3000，不需要 API

cp apps/api/.env.example apps/api/.env    # Windows：copy apps\api\.env.example apps\api\.env
pnpm db:up                                # 在 Docker 里启动 Postgres 18，等到就绪
pnpm --filter api dev                     # http://localhost:8787/api/health
pnpm db:down                              # 停止数据库（数据保留在 Docker volume 里）
```

`pnpm check` 运行 lint、类型检查和单元测试。`pnpm test:integration` 运行需要数据库的测试（先 `pnpm db:up`）。`pnpm test:e2e` 对构建好的网站运行 Playwright 测试（先 `pnpm build`）。CI（`.github/workflows/ci.yml`）会运行以上全部，每次合并后在四种 iPhone 尺寸（WebKit）和两种 Android 尺寸（Chromium）上测试，并用 gitleaks 扫描 git 历史里的密钥。

## 文档

| 文档 | 内容 |
|---|---|
| [架构](docs/architecture.md) | 系统现状：数据模型、同步、安全响应头、可观测性 |
| [决策记录](docs/adr/README.md) | 每个结构性决策和它的备选方案 |
| [AI 功能](docs/ai.md) | 模型、提示词、成本、评测 |
| [基础设施](docs/infra.md) | Terraform、CI/CD、成本 |
| [安全](docs/security.md) | 安全审查和已接受的风险 |
| [设计系统](docs/design-system.md) | 设计变量、动效、易用性规则 |
| [经验教训](docs/archive/lessons.md) | 犯过的错、根本原因，以及防止再犯的检查 |
