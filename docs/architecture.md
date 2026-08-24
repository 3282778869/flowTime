# 时光里（FlowTime）技术架构

> 状态：G0 技术路线已冻结，真机证据与非技术门禁待关闭  
> 整合日期：2026-08-19  
> 原则：为 MVP Alpha 设计，保留演进能力，不提前建设服务端

## 1. 架构目标

- 无账号、无网络完成创建事件、日历查看和本地提醒。
- 时间计算只有一个可测试、可版本化的领域实现。
- 用户事实、派生数据、运行状态和文件使用同一容器隔离边界。
- 保存、删除、备份和恢复具备事务性或明确补偿机制。
- 平台 API、数据库和 UI 不承载重复的业务规则。
- Alpha 架构可演进到双端、可选同步和关系共享，但不为未验证范围增加运行复杂度。

## 2. 技术基线

| 领域 | 已选方案 | G0/预研要求 |
| --- | --- | --- |
| 首发平台 | iOS 17+ 单平台 Alpha；Public 保持 iOS + Android 目标 | 用首批邀请设备覆盖表复核；覆盖不足则重开 ADR-001 |
| 移动端 | React Native bare + TypeScript strict + New Architecture | iOS 17 真机验证原生依赖、生命周期与发布构建 |
| 导航 | React Navigation | 四栏底部导航 + 模块内 Stack |
| 本地数据库 | OP-SQLite/SQLCipher 候选，经 Repository 端口隔离 | 验证迁移、WAL 无明文、性能、备份和密钥失效行为 |
| 时间基础 | Temporal API/polyfill + 固定版本 IANA tzdb | 通过 `docs/specs/date-rules.md` 冻结向量，不使用 JS `Date` 表示所有语义 |
| Schema | TypeScript 类型 + Zod 运行时校验 | 所有备份、配置和未来同步载荷必须版本化并拒绝非法输入 |
| 状态 | 数据库响应式查询 + 页面局部状态 | 业务事实不复制到大型全局 store |
| 通知 | Notifee iOS adapter 候选 + 本地持久化调度 job | 真机验证权限、上限、重启、升级、时区变化、取消和去重 |
| 备份密码学 | 用户口令 + Argon2id + 分块 AES-256-GCM | 唯一块 nonce 并认证 header/序号/manifest；最低设备校准 KDF；干净安装恢复与失败矩阵通过 |
| 测试 | 单元/性质/SQLCipher 集成/RNTL/Maestro/真机矩阵 | 日期、迁移和备份测试进入每次合并门禁 |

服务端在 Alpha 不建设。若 G1 决定 Public 上线账号与同步，采用 TypeScript 模块化单体（Fastify/NestJS 由 ADR 决定）+ PostgreSQL + KMS 信封加密；V1.1 媒体需要时再引入 S3 兼容对象存储和 worker。初期不默认引入微服务、Redis 或常驻队列。

## 3. 总体结构

```text
React Native UI
    |
Application Use Cases
    |
Domain Modules -------------------------------+
    |                                         |
    +-- Time / Event / Life / Cycle / Rights  |
                                              |
Infrastructure adapters implement ports ------+
    +-- encrypted local database
    +-- secure key store
    +-- local notification scheduler
    +-- encrypted backup / readable export
    +-- telemetry allowlist
    +-- optional sync client (G1 后)
```

依赖规则为 `UI -> Application -> Domain`，基础设施实现 Domain/Application 定义的端口。Domain 不依赖 React Native、SQLite、HTTP 或平台 SDK；当前时间、时区、ID 和随机数通过 `Clock`、`ZoneProvider`、`IdGenerator` 注入。

## 4. 客户端分层

### Presentation

- 页面、导航、表单状态、格式化、无障碍、隐私遮罩和错误呈现。
- 时光首页读取关键时间聚合投影，完整月历按需读取月份投影；关怀周期月历只读取 health 域的事实与当前有效预测快照，不在 UI 层推导阶段。
- 只能调用用例和读取当前容器的查询投影，不直接写 SQL、算日期或调通知。
- 通知深链必须校验当前容器、对象存在性和权限。

### Application

- 一个用例覆盖一个用户意图，例如 `CreateEvent`、`UpdateCycle`、`DeleteAllData`、`RestoreBackup`。
- 先校验输入和容器，再在同一事务写事实和 revision；提交后通过持久化 job 重建派生数据与通知。
- 对用户可恢复错误使用稳定错误码；保存失败保留表单内容，重试复用 operation ID。

### Domain

| 模块 | 职责 |
| --- | --- |
| `domain-time` | 时间联合类型、重复展开、Occurrence、里程碑、提醒锚点和解释元数据 |
| `domain-events` | Event、Reminder、人物关联和编辑/删除语义 |
| `domain-life` | 出生信息精度传播、独立的年龄滚转/生日 occurrence、生命时长和人生节点 |
| `domain-cycle` | 周期事实、用户确认的预测基准时区、有效样本筛选、预测快照和可信度；受控版本的阶段估算必须版本化、可降级且不得输出安全期或避孕保证 |
| `data-rights` | 可读导出、删除、加密备份和恢复规则 |

### Infrastructure

- `ContainerStore`：创建、打开、锁定和销毁本地容器；所有查询强制绑定 `container_id`，打开时校验数据库唯一 container meta 与外部 Registry ID 一致。
- `SecureKeyStore`：通过 Keychain/Keystore 包装数据库和备份密钥，不保存生物特征。
- `NotificationScheduler`：将领域通知实例映射为平台通知，持久化平台 ID、幂等键和结果。
- `BackupGateway`：流式生成加密包、验证 manifest、在临时容器 dry-run 并原子切换。
- `Telemetry`：只接受 allowlist 技术事件和错误码，拒绝业务正文、精确日期和周期事实。

业务数据库、密钥、媒体、搜索索引、导出文件和敏感偏好必须排除 iOS/Android 系统备份与设备迁移。跨设备恢复只能依赖用户主动保存的应用内加密备份，或后续经授权的云同步；设备绑定容器不能因系统迁移而在新设备直接解密。

## 5. 时间与数据模型

时间值必须是联合类型：

- `floating_date`：生日、周年等民用日期，不随时区换日。
- `zoned_datetime`：某 IANA 时区中的当地时间，保存消歧、解析 instant 和 tzdb 版本。
- `instant`：全球唯一时刻，Alpha 主要用于系统运行时间；Public 节气使用它。

`Occurrence`、关键时间首页聚合、普通日历月聚合、关怀周期月历投影、生命节点和 `CyclePredictionSnapshot` 是可重建派生数据。事实修改后以 `engine_version + source_revision` 失效并重建；关怀投影只能引用当前有效快照，不产生排卵/易孕推断；派生缓存不能成为删除或备份的唯一依据。

本地数据分为：

1. 事实表：Event、RecurrenceRule、Reminder、LifeProfile、Cycle、Consent 等。
2. 派生表：Occurrence、日历聚合、预测快照、搜索索引。
3. 运行表：通知映射、job checkpoint、migration state；未来包含 outbox/cursor。
4. 容器文件：备份临时文件、导出和未来媒体。

## 6. 一致性与关键流程

### 写入

事实、实体 revision 和本地 job 在同一数据库事务提交。系统通知调用不放进数据库事务；后台 job 在提交后执行并可幂等重试，因此通知失败不回滚已保存事件。

### 通知

```text
事实/设置改变 -> 旧实例失效 -> 生成候选 -> 应用免打扰与平台上限
             -> 提交系统通知 -> 持久化平台 ID/结果
```

应用启动、回到前台、设备重启、时区显著变化和规则版本更新时补排。周期提醒仅引用当前预测快照并使用其预测基准时区；一条规则可有多个去重 offset，快照失效即取消旧计划。

### 备份恢复

加密包至少包含格式/KDF/密码元数据、manifest、数据库快照、校验和与认证标签。恢复顺序为认证 -> 兼容性检查 -> 临时容器导入 -> dry-run 预览 -> 用户确认 -> 原子切换 -> 重建派生数据和通知。任何失败都不得破坏当前容器。

### 删除

删除任务依次撤销通知、删除事实及派生数据、删除文件/缓存、销毁相应密钥引用，并保存不含内容的验证结果。普通资源可进入加密回收站；经期、精确出生资料和照片必须显著提供“立即永久删除”。只有同步能力上线后才创建 outbox 和服务端 tombstone，Alpha 的纯本地删除不得依赖不存在的服务端。删除全部数据后，不得在数据库、通知、导出临时文件或可清理日志中检索到原内容。

## 7. 推荐项目目录

```text
FlowTime/
├── apps/
│   ├── mobile/                    # React Native 应用壳与原生工程
│   │   ├── src/
│   │   │   ├── app/              # 启动、导航、依赖注入、主题
│   │   │   ├── features/         # time、life、care、settings 页面与控制器
│   │   │   ├── components/       # 跨功能 UI 组件
│   │   │   └── platform/         # RN/原生端口适配器
│   │   ├── ios/
│   │   ├── android/
│   │   └── e2e/
│   ├── api/                       # G1 后创建：身份、同步、数据权利、共享
│   └── worker/                    # G1/V1.1 后创建：异步删除、备份、媒体
├── packages/
│   ├── domain-time/
│   ├── domain-events/
│   ├── domain-life/
│   ├── domain-cycle/
│   ├── data-rights/
│   ├── contracts/                # 版本化备份/配置/未来同步 schema
│   ├── data-local/               # SQL schema、repository、migration、queries
│   ├── platform-ports/           # 通知、密钥、文件、Clock 等接口
│   ├── test-vectors/             # 日期与恢复冻结向量
│   ├── ui/                       # 稳定后抽取的设计系统组件
│   ├── config-eslint/
│   └── config-typescript/
├── docs/
│   ├── product.md
│   ├── architecture.md
│   ├── tasks.md
│   ├── adr/
│   ├── threat-model/
│   └── runbooks/
├── tooling/                       # 代码生成、schema 校验和质量脚本
├── AGENTS.md
├── package.json
└── pnpm-workspace.yaml
```

Alpha 只创建实际使用的 `mobile` 和共享 packages；`api`、`worker`、云配置目录不得以空壳方式提前出现。功能内部可按 `screens / application / queries` 组织，但核心业务规则必须留在领域包。

## 8. 测试与质量门禁

- 领域：冻结样例 + 性质测试覆盖闰日、月末、跨年、DST、时区、精度传播和重复键稳定性。
- 存储：容器隔离、事务、迁移、加密打开失败、杀进程一致性和空间不足。
- 平台：真机通知权限、拒绝、上限、重启、时区变化、后台限制和文件分享。
- 备份：跨 schema、错误口令、截断/篡改、取消、空间不足和失败回滚。
- E2E：首次记录、日历、提醒、生命精度、周期状态、导出、删除和恢复。
- 安全：依赖与静态扫描、敏感日志测试、任务预览遮罩、导出临时文件清理。

## 9. 架构决策记录（ADR）

Alpha 平台、客户端栈、SQLCipher 候选、Temporal/tzdb 策略和备份密码学已经冻结，下一步必须补齐 T0.1/T0.2 证据。周期算法仍须健康顾问签署；该项未完成时只开发记录能力。Public 开发前再冻结节气数据源；G1 通过后才冻结服务端框架、云区域、KMS、同步保留期和 SLO。

## 10. 架构验收

- 无账号、无网时主路径和数据权利路径可运行。
- 仓库中不存在第二套业务日期算法，Domain 不直接调用系统时间或平台 SDK。
- 任一本地业务查询无法越过当前 `container_id`。
- 修改或删除事实后，派生实例和通知最终一致且无重复。
- 备份恢复失败不会改变当前可用容器。
- 锁屏、日志、分析、分享和临时文件不出现禁止字段。
- Alpha 构建不依赖服务端，且没有不可用的登录/同步占位入口。
