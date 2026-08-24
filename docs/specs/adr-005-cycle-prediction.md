# ADR-005：Alpha 下次经期开始范围预测

> 状态：提案，未签署，不得开启预测功能
> 版本：v0.3-draft
> 适用范围：MVP Alpha 的 `FT-CYC-002`、`FT-CYC-006`
> 相关文档：`alpha-calculation-design.md`、`data-model.md`、`privacy.md`、`roadmap.md`

## 1. 决策范围

本 ADR 只决定是否以及如何输出“下次经期开始范围”。它不授权：

- 排卵、易孕窗口或其他阶段估算；
- “安全期”、避孕保证、诊断或治疗建议；
- 根据症状、情绪或用药作医学判断；
- 将周期数据写入普通 Event、搜索、分享、分析或通知正文。

在健康顾问、算法负责人和适用地区合规负责人签署前，运行时使用 `DisabledCyclePredictionStrategy`，只能保存周期事实、样本审计和空范围的 `insufficient` 评估。

## 2. 已冻结的输入边界

### 2.1 可用事实

- 用户确认的 `Cycle.start_date`、结束日和修订历史。
- `start_certainty`、`exclusion_reason`、`pending_confirmation` 等事实状态。
- 用户主动设置的 `HealthState(type=prediction_paused)`。
- 记录所使用的 IANA 基准时区和输入 revision。
- 用户明确确认的 `CyclePredictionPreference` ID + revision 及其 `prediction_basis_zone_id`；该事实缺失时不得从显示时区或设备时区推断。

### 2.2 样本定义

一个周期样本是相邻两个可信开始日之间的自然日区间：

```text
sample[i] = day_index(start[i + 1]) - day_index(start[i])
```

2 个样本至少需要 3 个可信开始日。`sample_count` 统计区间样本，不统计 Cycle 行数。

### 2.3 预测门槛

下表只在策略已签署/开启且当前未暂停时适用；策略关闭或暂停优先返回空范围状态。

| 合格样本数 | 允许的输出 |
|---:|---|
| 0-1 | 仅 `insufficient`，范围为空，不绘制、不提醒 |
| 2 | 低可信宽范围 |
| 3+ | 常规范围 |

“低可信”和“常规”不是医学保证，只是数据量和算法置信度标签。

## 3. 必须由评审冻结的参数

以下每一项都必须有版本号、理由、基准集和签署人；缺一项就不能把策略状态改为 enabled：

| 参数 | 待决定内容 |
|---|---|
| 历史窗口 | 使用全部样本，还是最近最多 6 个样本 |
| 基准时区 | 混合 `recording_basis_zone_id` 是否允许、如何解释；用户确认的预测基准区变更后按已冻结的失效流程重排 |
| 桥接规则 | 遇到删除、误记、排除或缺失记录时是否断开样本序列；默认不桥接 |
| 异常值 | 异常短/长周期的识别、排除和用户可解释文案 |
| 中心估计 | 中位数、截尾均值或其他经审核方法 |
| 范围扩张 | 如何把历史波动转换为开始日期范围 |
| 最小/最大范围 | 是否设上限、上限的健康依据和降级文案 |
| 可信度 | 2 与 3+ 样本的阈值、名称和说明 |
| 有效期 | 快照何时因时间流逝或新事实失效 |
| 特殊状态 | 暂停、重叠、误记和恢复后的处理矩阵 |
| 提醒 | 仅允许 `predicted_start_range_from`，何时取消和重排 |

产品草案中“最近最多 6 个样本、中心使用中位数或截尾均值、范围体现历史波动”只能作为候选方向，不能视为已批准公式。

无论最终策略如何，历史 Cycle 的 `start_date` 都保持用户记录的 LocalDate，不因旅行或切换显示时区做 UTC 换日。预测范围携带独立、用户确认的 `prediction_basis_zone_id`，用于确定参考日期、有效期和提醒墙钟口径；混合记录基准区的纳入策略必须经本 ADR 签署。

该时区事实归属 `CyclePredictionPreference`。首次进入设置时可把设备当前 IANA 时区预填为建议值，但用户确认保存前不创建事实；缺失时仍审计样本且只能返回空范围 `insufficient`，仅当 `prediction_paused` 与 `strategy_disabled` 均不成立时，`explanation_code` 才是 `missing_prediction_basis_zone`。修改偏好必须创建新 revision，在同一事务中提升 health revision、失效旧快照并取消旧未来通知。CycleReminderRule 不复制该时区，调度只读取绑定 snapshot 的 `prediction_basis_zone_id`。

## 4. 输出契约

启用后的策略必须返回：

```text
algorithm_version
content_guidance_version
engine_version
tzdb_version
prediction_preference_id
prediction_preference_revision
prediction_basis_zone_id
as_of_instant
generated_at
input_revision_set_digest
included_cycle_ids_and_revisions
excluded_cycle_ids_and_reasons
included_and_excluded_pair_tuples_and_reasons
sample_count
predicted_start_range_from
predicted_start_range_to
confidence_level
valid_until
explanation_code
```

不变量：

1. `from <= to`；范围两端使用用户健康记录的日期语义，不转换成 UTC 时刻。
2. `insufficient` 时两端都为空，且 `explanation_code` 必须区分 `prediction_paused`、`strategy_disabled`、`missing_prediction_basis_zone` 与 `insufficient_samples`；界面不得把暂停、关闭或缺少时区误报为数据不足。偏好缺失时 preference ID、revision 和 `prediction_basis_zone_id` 同时为空且只能输出 insufficient；原因优先级可能使该快照显示 paused 或 disabled。
3. 输出只能是区间，不能收窄为确定单日。
4. 同一 `as_of` 时刻、输入 revision、算法版本、引擎版本、tzdb 版本和基准时区必须得到相同的语义结果；`generated_at` 等审计时间字段可以不同。
5. 结果是派生快照，不得写回 Cycle 事实。

样本输入必须按开始日严格递增，`from_start_date < to_start_date` 且 `length_days >= 1`；重复、倒序、重叠或断点 pair 只能进入排除审计。每个 pair 的稳定身份是四元组 `(from_cycle_id, from_revision, to_cycle_id, to_revision)`；规范摘要使用该四元组的 canonical array，不拼接可能歧义的自由文本 ID。

所有门禁都先完成实体与 pair 审计，`sample_count` 始终记录本次纳入的 pair 数。空范围原因按以下固定优先级选一个，不得依赖 if 语句偶然顺序：

```text
prediction_paused
  > strategy_disabled
  > missing_prediction_basis_zone
  > insufficient_samples
```

因此，存在当前有效 `prediction_paused` 时即使策略同时关闭，也返回 `insufficient/prediction_paused`；暂停不抹掉历史样本。策略关闭但未暂停时返回 `strategy_disabled`。策略开启但偏好事实缺失时返回 `missing_prediction_basis_zone`。只有前三项均不成立后才评估样本门槛。所有空范围状态均取消/不创建提醒。

## 5. 失效与删除

以下变化必须使旧快照失效：

- 新增、修改、删除或标记误记的 Cycle；
- Cycle 进入或离开 `pending_confirmation` / `excluded_from_prediction`；
- 暂停或恢复预测；
- 创建、修改或删除 CyclePredictionPreference；
- 算法、内容或时区数据版本变化；
- 导入/恢复后输入 revision 集合变化。

事实事务内标记旧快照和未来通知 `cancel_pending`，并写入带 `expected_source_revision` 的取消/重建任务。提交后先取消旧平台通知，再按 revision guard 重建；落后的任务不得覆盖新结果。周期提醒 schedule job 还必须冻结 `expected_rule_id + expected_rule_revision`，执行时同时匹配当前 `health_revision`、规则身份及其 `active_revision`；任一不匹配都不得提交新平台通知。cancel job 用于清除旧平台通知，不得因 revision 已变化而跳过。

单条 Cycle 永久删除必须清理 Cycle 当前行与 revisions、所有引用它的快照和 pair/输入审计、健康投影、通知实例、任务载荷、缓存和临时导出，再从剩余事实重建。删除全部健康资料时还必须清理 CyclePredictionPreference 当前行及 revisions。不得仅把含日期的旧快照保留为 invalid 历史。

## 6. 验证材料

签署前必须准备：

1. 合成输入基准集，覆盖 0/1/2/3+ 样本、规律和波动样本。
2. 重叠、重复开始日、误记、删除、暂停、恢复和缺失记录用例。
3. 每个样本的纳入/排除理由和可复现输入摘要。
4. 预测范围、可信度、解释文案和提醒取消/重排预期。
5. 失败、撤回、永久删除和备份恢复测试。

真实用户数据不能未经必要授权直接作为算法基准集；基准集和评审材料不得进入普通日志或分析平台。

## 7. 放行签署

| 角色 | 人员 | 结论 | 日期 |
|---|---|---|---|
| 健康顾问 | `[待定]` | `[待签署]` | `[待定]` |
| 算法负责人 | `[待定]` | `[待签署]` | `[待定]` |
| 隐私/合规负责人 | `[待定]` | `[待签署]` | `[待定]` |
| 产品负责人 | `[待定]` | `[待签署]` | `[待定]` |

只有所有签署完成、基准集通过且 `FT-CYC-002`/`FT-CYC-006` 验收证据可追溯后，才能将预测功能开关从关闭改为可测试或发布状态。
