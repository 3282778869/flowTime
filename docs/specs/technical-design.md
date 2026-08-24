# 时光里（FlowTime）技术架构设计

> 文档版本：v0.2  
> 更新时间：2026-08-19  
> 状态：G0 技术决策已冻结，真机证据、健康签署与实名 DRI 待关闭  
> 适用范围：MVP Alpha、MVP Public、V1.1、V2.0

## 1. 目标与依据

本文把现有产品、流程、日期、数据和隐私约束落实为可实施的技术架构。范围归属以 `roadmap.md` 为准；时间算法以 `date-rules.md` 为准；实体、同步和删除语义以 `data-model.md` 为准；数据处理边界以 `privacy.md` 为准；异常交互以 `user-flow.md` 为准。

架构优先保证：

1. 不登录、无网络仍可完成“创建重要日期 -> 日历查看 -> 设置提醒”。
2. 日期计算只有一个领域实现，结果可解释、可版本化、可回归。
3. 本地容器、密钥、通知、缓存和导出均遵循同一数据隔离边界。
4. 登录不触发上传；同步按 `SyncScope` 独立授权、独立撤回。
5. 删除、备份和恢复可验证，不依赖“同步副本就是备份”的假设。
6. Alpha 不为未来服务端复杂度买单，但数据模型可以平滑演进。

## 2. 当前文档结论

### 2.1 已冻结约束

- 移动端优先，长期支持 iOS 与 Android，核心规则跨平台一致。
- 本地优先，UI 只读取本地投影；服务端不可成为打开首页的依赖。
- 时间值必须区分 `floating_date`、`zoned_datetime` 和 `instant`。
- 每位游客和账号拥有独立加密 `LocalDataContainer`，所有查询在存储层带 `container_id`。
- 周期、精确出生资料、媒体分别属于独立同步域，默认关闭。
- `Occurrence`、周期预测、受控版本的阶段估算和日历聚合是可重建派生数据，不是主要同步事实。
- Alpha 必须提供版本化加密备份、恢复预览、事务回滚和通知重建。
- Public 的账号与同步是否阻塞发布由 G1 决定；V1.1 共享前必须具备身份和最小同步底座。
- 首次云端版本使用服务端可解密的应用层信封加密，不宣称端到端加密。

### 2.2 当前缺口

- G0 技术路线已经冻结，但 SQLCipher、通知、时区和恢复仍须按 T0.2 在目标真机形成验证证据；验证失败只能通过新 ADR 改变方案。
- 团队实名 DRI、首批邀请用户设备覆盖表和维护责任尚未补齐，因此 G0 整体仍未关闭。
- 周期预测及六阶段估算公式、误差边界和内容尚缺健康顾问签署；阶段能力在独立门禁通过前必须关闭。
- 二十四节气权威数据源、支持年份、误差和许可证尚未冻结。
- G1 前无法确定 Public 是否需要生产服务端。
- 分析事件字典、SLO、容量预算和灾备 RPO/RTO 尚无独立文档。

已冻结决策见 4.3 和第 16 章；尚未满足的外部门禁继续保持关闭，不能在业务代码中隐式绕过。

## 3. 总体架构

```mermaid
flowchart LR
    UI[React Native UI] --> APP[Application Use Cases]
    APP --> DOMAIN[Domain Modules]
    APP --> PORTS[Infrastructure Ports]
    DOMAIN --> TIME[Time Engine]
    DOMAIN --> CYCLE[Cycle Engine]
    PORTS --> DB[(Encrypted Local DB)]
    PORTS --> SECURE[Keychain / Keystore]
    PORTS --> NOTIFY[Local Notifications]
    PORTS --> FILES[Encrypted Files / Backup]
    PORTS -. G1 后可选 .-> SYNC[Sync Client]
    SYNC <--> API[Backend API]
    API --> PG[(PostgreSQL)]
    API --> KMS[KMS / Secrets]
    API -.->|V1.1+| OBJECT[(Object Storage)]
    API --> OPS[Admin and Operations]
```

采用两级模块化单体：

- **移动端模块化单体**：Alpha 的完整产品。单进程、单本地库，通过领域模块和端口隔离平台能力。
- **服务端模块化单体**：仅在 G1 或 V1.1 需要时上线。一个部署单元承载身份、同步、共享和数据权利，先保持事务一致性；媒体处理和异步作业可独立为 worker。

当前阶段不采用微服务。账号、授权、同步游标、删除账本和共享许可具有强事务关系，拆分会增加一致性与运维成本，尚无容量证据支持。

## 4. 已选技术基线

### 4.1 移动端

| 层面 | 已选方案 | 原因 |
| --- | --- | --- |
| 客户端 | React Native + TypeScript strict | 长期双端复用业务规则；仍可为通知、加密和组件编写原生适配 |
| 工程形态 | bare 原生工程 + New Architecture | 需要 SQLCipher、系统密钥、通知和后续组件能力，不依赖受限托管运行时 |
| 导航 | React Navigation | 固定四栏底部导航和模块内栈清晰映射 |
| 本地存储 | OP-SQLite/SQLCipher 候选 + Repository 适配层 | 支持事务、迁移、索引、离线查询和数据库级加密，同时允许预研失败后替换驱动 |
| 状态管理 | 数据库响应式查询 + 轻量 UI 状态 | 避免把业务事实复制到全局内存 store |
| 日期基础 | Temporal polyfill + 版本化 `TzdbProvider` + 自有领域规则 | 明确区分日期、当地时间和绝对时刻；不直接依赖 `Date` 承载业务语义 |
| Schema | TypeScript 类型 + Zod 运行时校验 | 约束备份、同步和远程配置边界，拒绝未知或非法载荷 |
| 测试 | 单元/性质测试 + SQLCipher 集成 + RNTL + Maestro + 真机门禁 | 日期规则、迁移、恢复和生命周期需要不同层级证据 |

Public 双端目标已经冻结，因此 Alpha 即使只发布 iOS 17+，也必须保持共享领域包的纯 TypeScript 边界，避免首版写成不可迁移的平台业务代码。若未来正式变更为长期单平台，必须通过范围变更记录后再评估 Swift/Kotlin 原生方案。

### 4.2 服务端

| 层面 | 推荐 | 原因 |
| --- | --- | --- |
| API | TypeScript 模块化服务（Fastify/NestJS 二选一） | 可共享协议 schema，团队容易以模块单体起步 |
| 主库 | PostgreSQL | 事务、约束、JSON 扩展字段和审计查询成熟 |
| 缓存/队列 | 初期不设常驻依赖；达到需求后引入 Redis/托管队列 | 避免在同步主链路引入无证据复杂度 |
| 对象存储 | S3 兼容存储，V1.1 媒体或云备份启用 | 支持生命周期、版本、服务端加密和删除任务 |
| 密钥 | 云 KMS + 信封加密 | 每用户/数据域数据密钥可轮换，主密钥不进入应用数据库 |
| 部署 | 单区域多可用区、无状态 API、独立 worker | 满足早期可靠性并保留异步扩展点 |

框架最终选择记录为 ADR；领域协议不得绑定框架装饰器或 ORM 实体。

### 4.3 已冻结的 Alpha 技术决策

以下结论由 2026-08-16 的技术决策形成。它们允许 T0.2 开始验证，不代表真机预研已经通过，也不关闭健康与人员门禁。

| 决策 | 冻结结论 | 强制验证 / 替代条件 |
| --- | --- | --- |
| ADR-001 平台 | Alpha 首发 iOS，最低 iOS 17；Public 目标保持 iOS + Android。后续 Android 基线暂定 API 29，Public 立项时复核 | 首批邀请设备若 iOS 17 覆盖不足，必须以设备覆盖表重开 ADR-001；不得静默降低版本 |
| ADR-002 客户端 | React Native + TypeScript strict，使用 bare 原生工程；启用 React Native New Architecture；monorepo 使用 pnpm workspace | 在 iOS 17 真机完成冷启动、前后台、杀进程恢复和发布构建；关键原生依赖不兼容时重开 ADR |
| ADR-002 导航/UI | React Navigation；页面状态局部管理；业务事实以 Repository 查询为准，不引入承载事实的大型全局 Store | 四栏 Tab、模块 Stack、深链、安全区、动态字体和键盘避让通过 UI/E2E |
| ADR-003 数据库 | `@op-engineering/op-sqlite` 作为 SQLite 适配候选并启用 SQLCipher；Repository 与驱动隔离；WAL、迁移和备份只能经 `data-local` | T0.2 必须验证 SQLCipher 构建、WAL 无明文、事务、迁移、进程死亡、密钥失效和数据库快照；任一阻塞则替换驱动但不改变端口 |
| ADR-003 密钥 | 数据库使用随机 256-bit 容器密钥；密钥引用存 iOS Keychain，`ThisDeviceOnly` 且设备解锁后可用；生物识别只门控应用访问，不作为密钥材料 | 验证重启、密码/生物识别变化、Keychain 项丢失和不可恢复提示 |
| ADR-004 时间 | 领域层使用自有 `floating_date` / `zoned_datetime` / `instant` 类型；计算使用 `@js-temporal/polyfill`；时区通过 `TzdbProvider` 注入并记录版本，不允许直接以 JS `Date` 表示业务语义 | 固定 tzdb 数据版本必须通过全部冻结向量；更新 tzdb 需新数据版本、差异报告和回归 |
| ADR-004 Schema | TypeScript 类型配合 Zod 运行时校验；备份、配置和未来同步协议全部带 `schema_version` | 非法、未知版本载荷在写入前拒绝；领域实体不得依赖 Zod 或 UI schema |
| 通知 | Notifee 仅作为 iOS 通知适配候选；领域生成稳定通知意图，本地持久化 job 负责调度、取消、补排和去重 | 真机覆盖权限拒绝、系统上限、重启、升级、时区变化和长期未打开；候选库失败时替换 adapter，不改领域协议 |
| ADR-009 备份 | 备份使用用户口令；Argon2id 派生 256-bit 密钥，采用分块 AES-256-GCM；每包使用随机 salt，每块使用唯一 nonce 并认证 header、块序号和 manifest；数据库 Keychain 密钥不得直接作为跨设备备份密钥 | 在最低支持设备校准 KDF 时延和内存；错误口令、块交换、篡改、截断、取消、低空间和干净安装恢复必须通过 |
| 测试 | Domain 使用快速单元/性质测试；数据库使用真实 SQLCipher 集成测试；UI 使用 React Native Testing Library；关键移动流程使用 Maestro；通知与恢复保留真机门禁 | 日期关键向量、迁移和备份兼容测试阻塞合并；真机通知和干净安装恢复阻塞 Alpha 发布 |
| 服务端 | Alpha 不创建 API、账号、同步、远程推送或云备份工程；只保留内层拥有的端口 | 仅 G1 正式结论可授权创建服务端与 sync adapter |

依赖包不在本文冻结具体补丁版本。T0.2 开始时选择当日受维护、与 React Native 稳定版兼容的精确版本，并提交 lockfile 与 SBOM；升级必须通过相同门禁。这里的“不冻结补丁版本”不允许使用浮动版本范围进入发布构建。

## 5. 仓库与依赖方向

建议采用 monorepo，服务端未立项时只创建客户端需要的包：

```text
apps/
  mobile/                 React Native 壳层、页面、平台适配
  api/                    G1 后服务端 API
  worker/                 G1 后异步删除、备份、媒体任务
packages/
  domain-time/            时间联合类型、重复、Occurrence、里程碑
  domain-events/          Event、Reminder 和应用用例
  domain-life/            LifeProfile 与生命计时
  domain-cycle/           Cycle、预测/阶段快照和健康边界
  contracts/              备份、同步、配置的版本化 schema
  data-local/             SQLite schema、repository、migration
  platform-ports/         通知、密钥、文件、网络、生物识别接口
  test-vectors/           日期、备份、同步的冻结向量
docs/                     ADR、威胁模型、运行手册
```

依赖只能由外向内：

```text
UI -> Application -> Domain
Infrastructure -> Domain ports
Domain -X-> React Native / SQLite / HTTP / platform SDK
```

领域包不得读取系统当前时间、时区或随机数，必须由调用方注入 `Clock`、`ZoneProvider` 和 `IdGenerator`，保证冻结测试可复现。

## 6. 客户端模块设计

### 6.1 Presentation

- 负责四栏导航、页面状态、无障碍、隐私遮罩和错误呈现。
- ViewModel/Controller 调用应用用例，不直接拼 SQL、计算日期或调度通知。
- 页面展示只消费与当前容器匹配的本地查询结果。
- 通知深链先解析当前容器，再检查对象存在性和权限，不能只凭通知中的 ID 打开页面。

### 6.2 Application

一个用例负责一个完整事务，例如 `CreateEvent`、`UpdateCycle`、`RestoreBackup`：

1. 校验输入和当前容器权限。
2. 在数据库事务中写事实数据、修订号和 outbox（同步开启时）。
3. 提交后触发派生数据失效和通知重排。
4. 将可恢复错误转换为稳定错误码，交给 UI 显示。

禁止页面分别执行“保存事件”和“创建提醒”，否则崩溃时可能留下半完成状态。

### 6.3 Domain

| 模块 | 职责 | 不负责 |
| --- | --- | --- |
| Time Engine | 时间值、重复展开、里程碑、节日、节气解释、提醒锚点 | 系统通知 API、页面格式 |
| Event | 事件、人物、关系、本地可见性和编辑语义 | 共享授权校验 |
| Life | 出生资料精度传播、独立的年龄滚转与生日 occurrence、生命时长和人生节点 | 用未知时间推算精确瞬间 |
| Cycle | 周期事实、预测基准时区偏好、有效周期筛选、预测快照、可信度 | 诊断、排卵和易孕判断 |
| Sharing | 空间、成员、grant、解绑和个人副本 lineage | 直接共享周期域 |
| Data Rights | 导出、删除、备份和恢复策略 | 把可读导出当完整备份 |

### 6.4 Infrastructure

- `ContainerStore`：打开/锁定/销毁容器，并强制仓储查询绑定 `container_id`；业务查询前核对数据库内恰好一条 `container_meta` 且 ID 与外部 Registry 一致，不匹配时 fail closed。
- `SecureKeyStore`：保存数据库和备份密钥引用，使用 Keychain/Keystore，支持生物识别门控但不把生物特征作为密钥材料。
- `NotificationScheduler`：将领域 `NotificationInstance` 投影到平台通知，维护平台 ID 映射和调度结果。
- `BackupGateway`：流式生成加密包、校验 manifest、创建恢复点并原子切换。
- `SyncGateway`：G1 后实现增量 push/pull；关闭时不初始化上传任务。
- `Telemetry`：只接受 allowlist 事件和错误码，不接受业务实体或自由文本。

## 7. 本地数据架构

### 7.1 数据分层

1. **事实表**：Event、RecurrenceRule revision、Reminder、Cycle、ConsentEvidence 等。
2. **派生表**：Occurrence、日历日聚合、CyclePredictionSnapshot、CyclePhaseEstimate、搜索索引。
3. **运行表**：notification mapping、outbox、sync cursor、migration state、job checkpoint。
4. **文件区**：备份临时文件、导出、V1.1 媒体，全部归属容器。

#### 7.1.1 Alpha 容器文件拓扑

Alpha 默认每个 `LocalDataContainer` 使用一个独立的 SQLCipher 数据库文件和独立数据密钥。用于打开数据库的 `db_file_ref`、生命周期状态和 `key_reference` 保存在 `ContainerStore` 管理的外部注册元数据中，并由 Keychain/Keystore 保护；它们不写入待打开的业务数据库，避免出现“必须先打开数据库才能读取数据库密钥”的循环。

数据库内部只保存 `container_meta`、业务事实、派生数据和运行任务的非密钥元数据。数据库文件、WAL/journal、索引、缓存、导出临时文件和外部容器注册元数据均排除 iOS/Android 系统备份和设备迁移。备份恢复先创建新的临时容器文件，完成认证、schema 校验、dry-run 和通知重建后再原子替换当前容器。

所有表仍保留 `container_id`，并在 repository 和复合外键层执行容器隔离；独立文件不是取消查询隔离要求的理由。若 T0.2 证明驱动不支持该拓扑，必须通过 ADR 记录替代方案，不能在实现中静默改为共享明文库。

派生表包含 `engine_version`、`source_revision` 和数据包版本。版本不一致时标记失效并后台分批重建，UI 可临时按事实实时计算当前可见窗口。

### 7.2 事务边界

- 事实修改、实体修订和需要时的 outbox 追加在同一 SQLite 事务完成；Alpha 不创建同步 outbox，只写本地 notification job 和删除编排记录。
- 通知系统调用不放在数据库事务中；事务提交后由持久化 job 执行，保证可重试。
- 删除先写本地删除意图/清理记录，再清除派生数据、通知和文件；Alpha 不依赖同步 outbox 或服务端 tombstone。
- 恢复先导入临时容器，完成 schema、校验和预览后再原子切换；失败保留原容器。
- 派生重建和通知 job 必须携带 expected source revision；开始和提交前都比较当前 revision，过期 job 丢弃，不能用旧结果覆盖新事实。取消旧平台通知的 job 是例外：它必须按旧实例键幂等执行，不能因 source revision 已推进而跳过。
- Alpha 周期域使用 `container_meta.health_revision` 作为 aggregate revision：任何 Cycle、HealthState 或 CyclePredictionPreference 事实变更在同一事务中递增它，周期 snapshot 和通知 job 的 `expected_source_revision` 与该值比较。不得用会被无关 Event 写入推进的全容器 revision 代替健康域 revision。周期提醒 schedule job 还必须携带 `expected_rule_id + expected_rule_revision`；开始和每次提交平台通知前，同时校验 health revision、当前规则身份及其 `active_revision` 和绑定 snapshot，任一不匹配即丢弃为 stale。提醒规则修订不是健康预测事实变更，不能只靠伪增 `health_revision` 代替这项独立校验。

### 7.3 数据库迁移

- 迁移只前进，每个版本包含前置校验、事务脚本和完成校验。
- 大表迁移使用影子表或分批 checkpoint，避免启动时长时间阻塞。
- 迁移前创建本地恢复点；失败锁定容器并提供恢复/导出路径，不继续写入未知 schema。
- Schema 版本与业务载荷 `schema_version` 分开管理。

## 8. 日期与提醒架构

### 8.1 Time Engine 输出

Time Engine 输入结构化值和显式上下文，输出结构化结果：

```text
Input: source facts + recurrence revision + display zone + now + engine/data versions
Output: occurrence key + typed time + precision + ordinal + explanation metadata
```

任何 API 和 UI 都不能只传递模糊日期字符串。格式化在展示层完成，计算层保留 IANA zone、offset、tzdb、引擎和 FT-TDP 版本。

### 8.2 Occurrence 展开

- 按可见窗口惰性展开，例如过去 1 个月至未来 18 个月；窗口由性能测试调整。
- 唯一键遵守 `source_id + rule_id + rule_revision + occurrence_key`。
- 修改规则创建新 revision，旧 occurrence 标记 superseded，不能复用 ordinal 充当身份。
- 节气使用稳定 logical occurrence，在数据包换版后取消旧通知并去重重排。

### 8.3 通知调度

```mermaid
flowchart LR
    FACT[事实或设置变更] --> INVALIDATE[失效旧 NotificationInstance]
    INVALIDATE --> BUILD[生成未来调度候选]
    BUILD --> LIMIT[隐私/免打扰/平台上限排序]
    LIMIT --> OS[提交系统通知]
    OS --> RESULT[持久化平台 ID 与结果]
```

- 本地通知是 Alpha 主路径；远程推送不能替代事件提醒。
- 只调度平台允许窗口内最重要的一组通知，应用启动、前台、时区变化和显著时间变化时补排。
- 调度操作使用稳定幂等键；保存成功但调度失败时事件仍保留，并在 UI 显示可修复状态。
- 周期提醒只引用预测快照；同一规则可有多个去重的自然日 offset，wall time 统一按快照的预测基准时区解析。快照失效、暂停、基准时区未确认或数据不足时全部取消。

## 9. 备份、导出与删除

### 9.1 加密备份包

备份包建议包含：

```text
header: format_version, KDF parameters, cipher metadata
encrypted payload:
  manifest.json
  database snapshot
  optional media files
  checksums
authentication tag / signature metadata
```

- 用户提供口令时使用强 KDF 派生包装密钥；无口令方案必须明确依赖设备密钥、不可作为跨设备恢复默认方式。
- manifest 记录应用版本、schema、实体数量、SyncScope、数据包版本和校验摘要。
- 恢复先做认证、兼容性检查和分类预览，再写入临时容器。
- 可读 JSON/CSV 使用独立导出 schema，不包含密钥、令牌、内部审计和不可移植缓存。

### 9.2 删除

删除以编排任务执行：撤销通知 -> 删除事实与派生数据 -> 删除文件/缓存 -> 销毁密钥引用 -> 写入最小验证结果。云端启用后，还要追加服务端 tombstone 和对象存储删除任务；客户端展示“本机完成/云端处理中/失败待重试”等真实状态。

## 10. 同步架构（G1 后）

### 10.1 协议原则

- 每个 `SyncScope` 独立状态、游标、授权证据和错误状态。
- 客户端生成稳定实体 ID、`operation_id` 和单实体 revision。
- push 与 pull 都是幂等批次；服务端以 `server_revision` 提供每域有序增量流。
- 服务端只接受当前主体有权操作的实体，不信任客户端传入的 owner 或 grant。
- occurrence、日历聚合和预测结果默认不上传；跨端从事实重建。

### 10.2 同步循环

```text
1. 检查容器、会话和该 scope 的 consent
2. push 本地 outbox 批次，按 operation_id 幂等确认
3. pull cursor 之后的 server revisions 和 tombstones
4. 在本地事务中应用变更并推进 cursor
5. 重建受影响派生数据和通知
6. 持久化可见同步状态
```

游标过期时下载 `SyncSnapshotManifest`，先校验快照再与本地 outbox 重放；不得直接清空本地库覆盖。

### 10.3 冲突策略

| 数据 | 策略 |
| --- | --- |
| 不同实体创建 | 自动合并 |
| 同实体非重叠字段 | 基于共同 base revision 合并 |
| 同字段并发编辑 | 生成 `ConflictRecord`，保留双方版本，由用户选择 |
| 删除与编辑 | tombstone 优先阻止复活，编辑保留为可恢复冲突副本 |
| Consent/授权撤回 | 权限状态优先，拒绝撤回后的离线写入上传 |
| 订单与权益 | 服务端平台校验事实优先，客户端不可覆盖 |

不得用全局 last-write-wins 处理备注、共享授权、周期和删除。

## 11. 服务端模块

| 模块 | 核心职责 |
| --- | --- |
| Identity | 登录、令牌、设备会话、二次验证、注销 |
| Consent | 分域授权证据、撤回和政策版本 |
| Sync | operation 幂等、revision 流、snapshot、冲突和 tombstone |
| Sharing | invite、member、grant、block、解绑和副本 lineage |
| Data Rights | 导出、删除、云备份和任务状态 |
| Time Data | FT-TDP、节日/节假日配置、签名和回滚 |
| Media | V1.1+ 上传会话、衍生图、配额和删除 |
| Commerce | V2.0 平台订单校验、权益投影和退款 |
| Operations | 功能开关、内容版本、客服工单和审计 |

模块拥有自己的应用服务和表访问层，但早期共享一个 PostgreSQL 集群。跨模块写操作通过同库事务或明确 outbox 事件完成；禁止模块绕过授权服务直接暴露共享内容。

## 12. 安全与隐私

### 12.1 本地

- 容器数据库使用随机数据密钥加密，密钥由 Keychain/Keystore 包装保存。
- 应用锁、任务切换预览遮罩和通知锁屏正文是独立偏好。
- 临时导出、数据库 WAL、缩略图和搜索索引纳入同一清理边界。
- 日志仅记录错误码、模块、版本和不可关联诊断 ID；不记录标题、日期、地点、备注和周期事实。

### 12.2 云端

- TLS 传输；数据库、对象存储、备份静态加密。
- 应用层使用 KMS 信封加密敏感字段，密文保存 `key_version` 和算法元数据。
- API 授权以服务端主体、scope 和 grant 计算，不信任客户端可见性字段。
- 生产后台使用 SSO/MFA、最小权限、字段遮罩、短时授权和不可变审计。
- 分析、推送、崩溃、客服和 AI 接入分别使用 allowlist schema，默认拒绝自由业务载荷。

正式开发云同步前必须产出威胁模型，至少覆盖：容器串读、通知深链越权、旧设备数据复活、invite 重放、对象存储越权、管理员滥用和备份口令暴力破解。

## 13. 可观测性与运行保障

客户端指标只记录非敏感技术结果：启动、数据库迁移结果、通知调度错误码、备份阶段、同步批次状态和崩溃。业务分析另由 `analytics.md` 定义 allowlist。

服务端至少定义：

- API 可用性与 p95/p99 延迟。
- 同步操作接受率、幂等命中、游标过期和冲突率。
- 删除、导出、备份任务成功率与积压。
- KMS、数据库、对象存储和推送依赖错误率。
- 越权拒绝、异常邀请和后台敏感访问告警。

Public 前冻结 SLO、告警负责人、值班流程、备份恢复 RPO/RTO 和降级开关。降级时本地核心继续可用；服务端不可用不应阻塞本地创建和本地提醒。

## 14. 测试架构

1. **领域单元与性质测试**：使用 `date-rules.md` 冻结向量，覆盖时区、DST、月末、闰日、重复稳定性、精度传播和幂等性。
2. **存储契约测试**：每个 repository 验证容器隔离、事务、迁移、删除和加密打开失败。
3. **平台集成测试**：真机验证通知上限、重启、时区变化、密钥失效、后台限制和文件分享。
4. **备份恢复矩阵**：跨 app/schema 版本、错误口令、截断文件、校验失败、空间不足和中途取消。
5. **同步模型测试**：用确定性模拟器生成多设备离线操作、乱序、重复、删除和权限撤回。
6. **端到端测试**：覆盖路线图主路径、周期独立授权、登录不上传、恢复预览和删除全部数据。
7. **安全测试**：静态扫描、依赖扫描、敏感日志检查、API 越权矩阵和备份格式审计。

日期关键向量、数据库迁移和备份兼容测试进入每次合并门禁；真机通知与恢复演练进入发布门禁。

## 15. 分阶段实施

### 15.1 Alpha

- 只建设 `mobile`、共享领域包、本地加密库、通知、备份和测试向量。
- 不创建占位登录或静默网络请求；远程能力只保留接口，不实现空壳体验。
- 优先竖切主路径，再交付 Life、Cycle 和分享卡片。
- 周期预测在健康顾问签署前由功能开关保持关闭，记录能力可独立测试；六阶段估算另设功能开关，并要求健康、算法和地区合规门禁全部通过。

### 15.2 Public

- 增加签名的 FT-TDP 数据包、版本回滚、远程非敏感配置和生产观测。
- 若 G1 顺延账号：继续纯本地架构，强化备份迁移和本机风险说明。
- 若 G1 通过账号/同步：上线 Identity、Consent、Sync、Data Rights 和最小 Operations；先灰度 `core`，再分别评审 `life_precise` 与 `health`。

### 15.3 V1.1

- 上线 Sharing、农历/节假日规则、本地媒体和组件。
- 共享只处理显式 grant 的资源；health 域在情侣空间不可选。
- 媒体云同步通过 G3 后才启用 Media 服务和对象存储链路。

### 15.4 V2.0

- 增加 Commerce 和内容版本模块。
- 报告保存输入精度、算法版本、内容版本和购买权益引用。
- AI 若通过 G4，作为隔离适配器接入，具备输入最小化、预算、审核和关闭开关。

## 16. 关键 ADR

| ADR | 最晚时点 | 建议结论 |
| --- | --- | --- |
| ADR-001 Alpha 平台与最低版本 | 已决策，T0.1 补证 | iOS 17+ 单平台 Alpha；Public 双端目标；设备覆盖不足时重开 |
| ADR-002 客户端技术栈 | 已决策，T0.2 验证 | React Native bare + TypeScript strict + New Architecture + pnpm monorepo |
| ADR-003 本地加密数据库实现 | 已决策，T0.2 验证 | OP-SQLite/SQLCipher 候选 + Repository 端口隔离 + Keychain `ThisDeviceOnly` |
| ADR-004 时间库与 tzdb 更新 | 已决策，T0.2 验证 | 自有时间联合类型 + Temporal polyfill + 注入且版本化的 tzdb provider |
| ADR-005 周期算法 | Alpha 测试前 | 健康顾问签署公式、排除规则和文案后开放 |
| ADR-006 FT-TDP 数据源 | Public 开发前 | 冻结来源、许可证、年份、误差、签名和回滚 |
| ADR-007 Public 账号同步 | G1 | 按路线图三种正式结论之一记录 |
| ADR-008 服务端云与区域 | G1 后 | 结合法务、成本、KMS 和数据驻留选择 |
| ADR-009 备份口令与密钥 UX | 已决策，T0.2/T4 验证 | 用户口令 + Argon2id + 分块 AES-256-GCM；版本化 header；真机校准 KDF |
| ADR-010 SLO 与灾备 | Public 提审前 | 用真实容量测试冻结 RPO、RTO、告警与演练周期 |

## 17. 建议实施顺序

1. 为 ADR-001 至 ADR-004 和 ADR-009 补齐 T0.1/T0.2 真机证据，并完成 ADR-005 健康签署。
2. 建立 monorepo、领域依赖约束和冻结测试向量。
3. 实现加密容器、迁移、Event/Time Engine 和日历查询。
4. 实现事务化事件编辑、Occurrence 投影和通知 job。
5. 实现 Life、Cycle 记录及经审核的预测快照。
6. 实现本地分享、可读导出、删除和加密备份恢复。
7. 完成生命周期、真机通知、迁移和恢复发布门禁。
8. Alpha 结束后以 G1 证据决定是否建设服务端。

## 18. 架构验收标准

- 无账号、无网络时主路径和数据权利路径可运行。
- 业务 UI、服务端和平台适配中不存在第二套日期算法。
- 任意本地业务查询无法越过当前 `container_id`。
- 登录后未明确开启 scope 时不存在业务数据网络上传。
- 修改/删除事实后，派生实例和通知最终一致且不重复。
- 任一备份恢复失败不会破坏当前可用容器。
- 旧设备、旧备份和乱序同步不能复活已删除数据。
- 锁屏通知、日志、分析和客服工具不出现禁止字段。
- 服务端故障时客户端本地创建、查看和提醒继续工作。
- 每个版本的架构能力与 `roadmap.md` 矩阵一致，不提前暴露不可用入口。
