# 时光里（FlowTime）文档索引

当前仓库处于移动端 App 产品规划阶段，只包含产品与研发前置文档，不包含应用代码、服务端实现或第三方服务接入。长期目标平台为 iOS 与 Android；Alpha 可先选择其中一个平台验证。

## 建议阅读顺序

1. [product.md](./product.md)：产品愿景、用户价值、模块规划与体验原则。
2. [roadmap.md](./docs/specs/roadmap.md)：版本范围、功能编号、发布门禁与决策记录，是版本归属的唯一事实来源。
3. [user-flow.md](./docs/specs/user-flow.md)：首次使用、事件、通知、备份、登录、同步、周期、共享和注销的成功与异常流程。
4. [date-rules.md](./docs/specs/date-rules.md)：日期、时区、重复、里程碑、节日、农历、二十四节气与提醒算法，是时间规则的唯一事实来源。
5. [data-model.md](./docs/specs/data-model.md)：实体、所有权、授权、同步、冲突、删除账本、备份、媒体和订单的概念模型。
6. [privacy.md](./docs/specs/privacy.md)：数据分类、分项授权、本地加密、系统备份、共享、导出、删除、未成年人和发布证据。
7. [technical-design.md](./docs/specs/technical-design.md)：客户端、服务端、日期引擎、存储、同步、备份、安全与分阶段实施架构。

执行层文档：

- [docs/product.md](./docs/product.md)：整合后的 MVP 产品摘要。
- [docs/architecture.md](./docs/architecture.md)：整合后的技术架构与目录建议。
- [docs/tasks.md](./docs/tasks.md)：阶段、任务与验收标准。
- [docs/business-flow.md](./docs/business-flow.md)：业务流程图。
- [docs/core-feature-flow.md](./docs/core-feature-flow.md)：MVP 核心功能流程与联动规则。
- [docs/page-flow.md](./docs/page-flow.md)：页面清单、导航和 Page Flow。
- [docs/ui-ux-design.md](./docs/ui-ux-design.md)：UI / UX 原则、Design Tokens、组件、页面状态、关怀设计和无障碍验收。
- [docs/design-handoff/index.html](./docs/design-handoff/index.html)：三套视觉方向、50 个 Alpha 页面、组件状态、Design Tokens 与前端交付标注（推荐评审入口）。
- [docs/theme-preview.html](./docs/theme-preview.html)：当前主题色、周期阶段色、明暗模式和组件样板。
- [docs/wireframe/index.html](./docs/wireframe/index.html)：可点击的 MVP 页面原型。
- [docs/specs/alpha-calculation-design.md](./docs/specs/alpha-calculation-design.md)：Alpha 核心日期、生命和周期计算的实现契约。
- [docs/specs/alpha-sqlite-schema.md](./docs/specs/alpha-sqlite-schema.md)：Alpha SQLCipher 物理表、约束、索引与 migration 设计。
- [docs/specs/adr-005-cycle-prediction.md](./docs/specs/adr-005-cycle-prediction.md)：下次经期开始范围预测的健康、算法与放行门禁（提案，未签署）。

## 文档优先级

发生冲突时按问题类型寻找唯一事实来源：

| 问题 | 唯一事实来源 |
| --- | --- |
| 为什么做、服务谁、体验原则 | `product.md` |
| 哪个版本做、是否阻塞发布 | `docs/specs/roadmap.md` |
| 用户在成功或失败时怎么走 | `docs/specs/user-flow.md` |
| 日期和提醒怎么算 | `docs/specs/date-rules.md` |
| 数据如何表示、同步和删除 | `docs/specs/data-model.md` |
| 数据能否收集、上传、共享和保留 | `docs/specs/privacy.md` |
| 系统如何分层、部署和演进 | `docs/specs/technical-design.md` |

专项文档优先于 `product.md` 中的概要描述；任何冲突都应通过更新文档解决，不由设计或研发人员自行选择较方便的口径。

## 当前冻结的核心决策

- Alpha 的首要路径是“创建重要日期 → 关键时间首页或月历查看 → 设置提醒”。
- 产品形态固定为手机 App，默认竖屏、四栏底部导航、本地优先和单手操作；完整 Web / 桌面不在当前范围。
- 核心本地功能不强制登录。
- 登录不等于同步；同步独立、默认关闭。
- 周期、精确出生资料和照片分别授权，不能由普通同步间接开启；V1.1 首个情侣空间不允许授权周期或精确出生资料。
- Alpha 提供本产品版本化加密备份与恢复，备份范围由用户独立选择且不依赖云同步；JSON / CSV 可读导出不等同于备份。
- Public 是否同时上线账号与同步，由 Alpha 退出决策门 G1 决定；最迟在 V1.1 关系共享前完成。
- Alpha 关怀月历只展示经期事实与下次经期开始预测范围；受控后续版本可在健康、算法和合规门禁通过后增加卵泡期、易孕窗口、预测排卵范围和黄体期。任何版本均不提供“安全期”、避孕保证或诊断。
- 未知出生时间不按 00:00 补齐，不展示虚假的小时、分钟和秒。
- 日期分为 `floating_date`、`zoned_datetime` 和 `instant`，不得用一个含糊时间字段表示全部事件。
- 二十四节气使用唯一、版本化的 UTC 发生实例数据源；节气订阅按稳定逻辑 ID 在数据换版后去重重排。
- Alpha 与 Public 首期只面向年满 18 周岁的用户；首发地区仍需正式法务审查。
- 首次上线账号与云同步的版本采用服务端受严格权限控制、技术上可解密的应用层信封加密，不宣传端到端加密。
- 照片附件、关系共享、农历和系统日历单向导出从 V1.1 开始。
- 八字、星座、每日娱乐运势和商业化从 V2.0 开始，且与健康数据隔离。

## 下一批待产出文档

以下文档需在相应阶段开始开发前补齐，目前不影响产品规划评审：

- `analytics.md`：指标定义、事件字典、统计窗口和 go / no-go 阈值。
- `release-checklist.md`：各平台构建、测试、商店、运营、合规与灰度操作清单。
- 健康顾问签署的周期算法与内容审核记录。
- 首发地区法务意见及用户协议、隐私政策草案。

在 `docs/specs/roadmap.md` 的 G0 决策完成前，不承诺开发工期；在对应专项发布门禁完成前，不对外承诺同步、健康准确性、数据绝不丢失或端到端加密。
