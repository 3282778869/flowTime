# MVP Alpha 核心计算方法设计稿

> 状态：开发实现基线；周期预测公式仍受 ADR-005 健康门禁控制
> 版本：v0.5
> 适用范围：MVP Alpha
> 权威规则：`date-rules.md`、`data-model.md`
> 物理存储：`alpha-sqlite-schema.md`

## 1. 目的与优先级

本文把权威产品规则翻译为可实现的领域接口和计算步骤，不另行定义产品语义。发生冲突时：

1. 日期、重复、里程碑和提醒以 `date-rules.md` 为准。
2. 周期实体、快照、所有权和删除以 `data-model.md` 为准。
3. 周期预测公式、排除规则和置信度参数以健康顾问签署的 ADR-005 为准；签署前预测开关保持关闭。

所有计算位于纯领域包。UI、SQLite repository、通知 adapter 和分享模块只能消费结果，不得复制算法。

## 2. 通用计算契约

```ts
type CalculationContext = {
  nowInstant: Instant
  displayZone: IanaZoneId
  tzdbVersion: string
  engineVersion: string
}

type CalculationMetadata = {
  engineVersion: string
  ruleSchemaVersion: number
  tzdbVersion: string
  timeDataVersion?: string
  inputRevisionDigest: string
  calculatedAt: Instant
  precision: "date" | "minute" | "second"
}

type CalculationOutcome<T> =
  | { ok: true; value: T; metadata: CalculationMetadata }
  | {
      ok: false
      code:
        | "OUT_OF_SUPPORTED_RANGE"
        | "MISSING_TIMEZONE"
        | "INVALID_LOCAL_TIME"
        | "MISSING_RULE_VERSION"
        | "TIME_DATA_UNAVAILABLE"
        | "INVALID_RECURRENCE"
        | "INVALID_RULE"
        | "INVALID_INPUT"
        | "STALE_SOURCE_REVISION"
        | "STALE_RULE_REVISION"
    }

type OptionalDerivedValue<T, R extends string> =
  | { status: "available"; value: T }
  | { status: "unavailable"; reason: R }
```

- Clock、ZoneProvider、tzdb 和版本号由调用方注入。
- 领域层不得读取系统当前时间、默认时区或随机数。
- 多输入计算使用 revision set 的稳定摘要，不用单个 revision 冒充完整输入版本。
- 依赖缺失时返回结构化失败，不能猜日期或回退到固定值。
- Alpha `LocalDate` 闭区间为 `1900-01-01..2100-12-31`。所有事实输入和派生日期在进入 `day_index`、Temporal 或策略前先校验；越界返回 `OUT_OF_SUPPORTED_RANGE`，不得 clamp。
- 只有月日而无年份的输入先校验 MonthDay；展开成具体日期后再执行 LocalDate 范围校验。纯 Instant 不直接套用该边界，但其日期投影越界时返回 `OUT_OF_SUPPORTED_RANGE`。

## 3. 自然日、正数与倒数

日期型计算先把公历日期映射为连续自然日序号 `day_index(date)`，不经过 UTC 或 24 小时时长。

```text
elapsedCalendarDays(start, reference)
  = max(0, day_index(reference) - day_index(start))

inclusiveDayNumber(start, reference)
  = day_index(reference) - day_index(start) + 1

remainingCalendarDays(reference, target)
  = day_index(target) - day_index(reference)
```

- `inclusiveDayNumber` 只在 `reference >= start` 时有值；未来开始日改为显示 `remainingCalendarDays`。
- `remainingCalendarDays > 0` 表示未来，`= 0` 表示今天，`< 0` 表示已经过去。
- `floating_date` 的 reference date 使用事件的 `civil_anchor_zone_id`：`today(nowInstant, civilAnchorZone)`。
- 月视图“今天”仍使用 `displayZone`，不能反过来改变事件倒数口径。

## 4. 事件、年度重复与周年

### 4.1 时间联合类型

- `floating_date`：始终保持原民用日期；不生成 UTC 时刻。
- `zoned_datetime`：已保存的 `resolved_instant_utc`、`disambiguation`、解析时 offset 和 tzdb 版本共同构成事实。历史实例不得在读取时按新 tzdb 静默重解。
- `instant`：按绝对时刻排序和计算，显示时再映射到 `displayZone`。

未来 zoned occurrence 因 tzdb 更新而变化超过 60 秒时，按 `date-rules.md` 创建新计算结果并重排，不覆盖历史发生实例。

### 4.2 Alpha 重复规则

Alpha 的 Recurrence schema v1 只支持：

```text
none
gregorian_yearly
```

2 月 29 日年度规则必须持久化用户选择：

```text
feb_28 | mar_01 | leap_year_only
```

界面可以推荐 `feb_28`，但不得隐藏其他选项或在新数据中静默代选。

允许组合固定为：floating 可用 `none/yearly`，zoned 可用 `none/yearly`，instant 只允许 `none`。`instant + gregorian_yearly` 返回 `INVALID_RECURRENCE`。zoned 年度规则保留原始 local month/day/time/zone，并持久化 `dstGapPolicy="shift_forward"` 与 `dstOverlapPolicy="earlier" | "later"`；每个目标年按当年 tzdb 重解并保存实际 disambiguation。

### 4.3 稳定 occurrence 身份

`occurrence_key` 的值严格为：

```text
单次事件：once
公历年度重复：目标公历年，例如 2026
```

完整唯一身份为：

```text
source_id + rule_id + rule_revision + occurrence_key
```

标题、颜色、显示时区和备注变化不得改变 key。

### 4.4 查找下一次发生

查询必须先按联合类型建立 reference，不能把同一天的所有精确时刻都视为未发生：

```text
1. floating 以 today(nowInstant, civilAnchorZone) 为 referenceDate；
   zoned 以 nowInstant 映射到 eventZone 后的年份为 referenceYear；
   instant + none 直接比较 targetInstant 与 nowInstant。
2. 年度规则从 max(referenceYear, effectiveFrom.year) 开始逐年展开。
3. 应用闰日、DST 策略和包含端点的规则有效期。
4. floating 排除 occurrenceDate < referenceDate；
   zoned 排除 resolvedOccurrenceInstant < nowInstant。
5. 排除对应 revision 下被 cancel override 的实例。
6. 返回第一个有效实例；超过 effectiveUntil 或支持范围则没有可返回实例/结构化失败。
```

`leap_year_only` 应跳到下一个闰年，不得回退到 2 月 28 日或 3 月 1 日。精确实例等于 `nowInstant` 时尚未过去；zoned 同日但已经过点必须继续找下一年。`displayZone` 不参与候选选择。

### 4.5 周年标签与发生次数

只有原始年份已知时才能显示“第 N 周年”。周年数字描述经过的目标公历年，不是该重复规则实际发出了多少个 occurrence：

```text
anniversaryNumber(startYear, occurrenceYear) = occurrenceYear - startYear
```

- 开始当天为 0，不显示“第 1 周年”；下一公历年的 occurrence 标签为第 1 周年。
- `2024-02-29` 使用 `leap_year_only` 时，2028 occurrence 的标签为第 4 周年，不得因 2025～2027 未发生而显示第 1 周年。
- 原始年份未知时 occurrence 仍按月日正常展开，整个 `CalculationOutcome` 保持 `ok=true`；其周年标签为 `OptionalDerivedValue<number, "ANNIVERSARY_YEAR_UNKNOWN">` 的 unavailable 分支，不得猜周年数字。
- 若未来确需统计实际发出的 occurrence 数，必须另命名为 `completedOccurrenceCount`；不得将它展示为周年数或日历年龄。

## 5. 第 N 天、里程碑与特殊日

### 5.1 两种日数语义

```text
nth_inclusive_day(S, N) = S + (N - 1) 个自然日，N >= 1
elapsed_day_count(S, N) = S + N 个自然日，N >= 0
```

Alpha 关系里程碑 `100/365/520/1000 天` 使用 `nth_inclusive_day`。例如开始日 `2025-05-10` 的第 100 天是 `2025-08-17`，不是 8 月 18 日。

若文案是“已经相伴 N 个完整自然日”，必须改用 `elapsed_day_count`。两种规则具有不同的 `type` 和稳定 ID，不得只靠文案区分。

### 5.2 月与年

- 满 N 个月：每次从原始锚点计算，使用 `clamp_to_month_end`，不能从上一次截断结果链式相加。
- 满 N 年：从原始月日直接计算，使用 MilestoneRule 保存的 `year_rollover_policy`，只允许 `feb_28 | mar_01`；传入 occurrence 专用的 `leap_year_only` 返回 `INVALID_RULE`。

### 5.3 固定公历特殊日序号

“在一起后的第几个 520”等计算按真实 Holiday occurrence 递增：

```text
1. 使用对应 HolidayRuleRevision 生成实际发生日期。
2. 第一个 occurrenceDate >= relationshipStartDate 的实例序号为 1。
3. 开始日与特殊日同日时默认计为第 1 个。
4. 后续按有效 occurrence 数递增，不能用年份直接相减。
5. 历史结果保存规则版本，规则更新只影响未来实例。
```

## 6. 生命计时与人生节点

### 6.1 输入状态

```text
BirthDateOnly
BirthLocalTimeUnresolved
ZonedDateTimeValue
```

- `BirthDateOnly` 和 `BirthLocalTimeUnresolved` 都只能进行日期级计算。
- 未解析的当地出生时间不得伪造 zone、offset、instant 或 `00:00`。
- 出生日期或解析后的出生 instant 晚于当前值时返回 `INVALID_INPUT`。

### 6.2 总自然日

生命总自然日使用 `LifeProfile.life_day_basis_zone_id`，不是当前日历显示时区，也不默认等于已解析出生值的 `zone_id`：

```text
lifeToday = today(nowInstant, lifeProfile.lifeDayBasisZoneId)
elapsedNaturalDays = day_index(lifeToday) - day_index(birthDate)
inclusiveLifeDay = elapsedNaturalDays + 1
```

若 `life_day_basis_zone_id` 尚未确认，返回 `MISSING_TIMEZONE`，只能保留输入或展示不依赖该口径的日期事实；不得偷用 `displayZone`。页面切换 `displayZone` 不得改变这两个结果。修改生命基准时区属于显式用户操作，会使相关投影和提醒失效重建。

### 6.3 日历年龄

日历年龄是日期级指标，使用出生 union 的原始 `local_date` 与第 6.2 节的 `lifeToday`。Alpha 引擎 schema v1 固定 `calendarAgeRolloverPolicy=feb_28`，不读取 `birthday_occurrence_policy`：

```text
years      = 最大 y，使 addYearsAnchored(birthDate, y, feb_28) <= lifeToday
yearAnchor = addYearsAnchored(birthDate, years, feb_28)
months     = 最大 m，使 0 <= m < 12 且
             addMonths(yearAnchor, m, clamp_to_month_end) <= lifeToday
monthAnchor = addMonths(yearAnchor, months, clamp_to_month_end)
days       = day_index(lifeToday) - day_index(monthAnchor)
```

`addYearsAnchored` 每次都从原始 birthDate 求目标年份，不得从上一年被截断的日期链式相加。输出为 `{ years, months, days }` 并在 metadata 保存 age engine/schema 版本；用户把生日 occurrence 从 `feb_28` 改为 `mar_01` 或 `leap_year_only` 不会改变年龄。精确出生 instant 只进入第 6.4 节的绝对时长，不改变此结果。

### 6.4 精确生命时长

只有出生时刻和 IANA 时区已解析时才计算：

```text
elapsedDuration = nowInstant - birthInstant
```

- minute 精度只输出完整分钟及以上单位，向下截断，不显示秒。
- second 精度可输出完整秒。
- 跨 DST 使用绝对时长；自然日计数仍按生命基准时区。

### 6.5 人生节点

MilestoneRule 的 base resource 指向 `LifeProfile`，不得复制出生事实创建伪 Event：

```text
来到世界第 N 天       = birthDate + (N - 1) 个自然日
已经出生 N 个完整日   = birthDate + N 个自然日
精确存活 N x 24 小时 = birthInstant + Duration(N * 24h)
```

Alpha 默认“第 10,000 天”使用第一种口径。出生日期 `2000-01-01` 的第 10,000 天为 `2027-05-18`。

## 7. 经期记录与下次开始范围

> Alpha 不计算排卵、易孕期、安全期、避孕保证、诊断或治疗。下面定义数据管线和门禁，不擅自替代尚未签署的健康公式。

### 7.1 Cycle 状态与可信开始日

Cycle 状态为：

```text
open | completed | pending_confirmation | excluded_from_prediction
```

一个开始日只有同时满足以下条件才可成为候选输入：

1. Cycle 为 `open` 或 `completed`。
2. `start_certainty` 达到 ADR-005 要求。
3. 不存在 `exclusion_reason`。
4. 不处于 `pending_confirmation`。

`end_date` 只描述本次经期结束，不用于计算周期长度。重叠、重复开始日或倒序录入必须先由用户确认，算法不能静默合并或纠正。`prediction_paused` 是输出门禁，不会把已有可信开始日或历史样本改成无效；它在 7.4 节策略层产生空范围状态。

### 7.2 完整周期样本

完整周期样本由按 `start_date` 严格递增排列的相邻可信开始日产生：

```text
cycleLength[i] = day_index(start[i + 1]) - day_index(start[i])
```

每个样本必须满足 `from_start_date < to_start_date` 且 `lengthDays >= 1`；重复、倒序、重叠或无法解释的 pair 不得进入 `samples`，应进入排除审计。不得跨越断点把两段记录拼成长周期，除非已签署 ADR-005 明确允许桥接。

Cycle 的历史 `start_date` 始终按保存的 LocalDate 求差，不把各自 `recording_basis_zone_id` 转成 UTC 后重写日期。输出范围使用 `CyclePredictionPreference` 中独立、用户确认的 `predictionBasisZoneId`；输入存在多个 recording basis zone 时是否纳入由签署后的 ADR-005 决定。偏好事实缺失时仍执行样本审计，但不得自选“当前设备时区”兜底或输出日期范围。

因此：

```text
3 个可信开始日 -> 最多 2 个完整周期长度样本
4 个可信开始日 -> 最多 3 个完整周期长度样本
```

路线图中的“2 个完整周期”指 2 个合格的相邻区间样本，不是 2 条 Cycle 记录。UI 展示的样本数也使用这个定义。

是否允许跨越 `excluded_from_prediction`、删除或缺失区间桥接计算，必须由 ADR-005 明确；签署前默认不桥接并关闭预测，不能把两段拼成异常长周期。

### 7.3 预测门槛

下表只在 ADR-005 已签署、策略开关开启、当前未暂停且预测基准时区已确认时适用；其他状态返回空范围 `insufficient` 并使用专用解释码。

| 合格区间样本数 | 结果 |
|---:|---|
| 0-1 | 可以生成 `insufficient` 评估快照，但范围必须为空，不绘制预测、不提醒 |
| 2 | `low`，输出经签署公式计算的宽范围 |
| 3+ | `regular`，输出经签署公式计算的常规范围 |

### 7.4 策略接口

```ts
type CyclePairIdentity = {
  fromCycleId: string
  fromRevision: number
  toCycleId: string
  toRevision: number
}

type CycleSample = CyclePairIdentity & {
  fromStartDate: LocalDate
  toStartDate: LocalDate
  lengthDays: number
}

type ExcludedCyclePair = CyclePairIdentity & {
  fromStartDate: LocalDate
  toStartDate: LocalDate
  reasonCode: string
}

type CyclePredictionInput = {
  samples: CycleSample[]
  excludedInputs: Array<{ cycleId: string; revision: number; reasonCode: string }>
  excludedPairs: ExcludedCyclePair[]
  predictionPause?: {
    id: string
    revision: number
    type: "prediction_paused"
    isActive: boolean
    changedAtInstant: Instant
  }
  predictionPreference?: {
    id: string
    revision: number
    predictionBasisZoneId: IanaZoneId
  }
}

type CyclePredictionContext = {
  asOfInstant: Instant
  generatedAt: Instant
  engineVersion: string
  tzdbVersion: string
}

interface CyclePredictionStrategy {
  readonly mode: "disabled" | "enabled"
  readonly algorithmVersion: string
  readonly contentGuidanceVersion: string
  predict(
    input: CyclePredictionInput,
    context: CyclePredictionContext
  ): CyclePredictionSnapshot
}
```

算法和内容版本由策略实现只读自报；引擎、tzdb、参考时刻和审计时刻由 Application 通过受控 provider 注入，不接受 UI 载荷。策略对规范化输入自行计算 `inputRevisionDigest`，调用方不能传入摘要或任意策略版本冒充。pair 的稳定身份就是 `(fromCycleId, fromRevision, toCycleId, toRevision)`；摘要编码为 canonical array，不用分隔符拼接不透明 ID。`predictionPause?.isActive === true` 就是当前暂停；缺失或 false 均不暂停。它是即时当前状态，不按 LocalDate 区间求“今天”，因此不依赖 prediction preference 或设备时区，也不支持预设未来暂停。快照必须包含：

```text
generated_at
as_of_instant
algorithm_version
content_guidance_version
engine_version
tzdb_version
prediction_preference_id
prediction_preference_revision
prediction_basis_zone_id
input_revision_set_digest
sample_count
纳入和排除的 cycle IDs/revisions/reason codes
纳入和排除的 pair 四元组/reason codes
predicted_start_range_from / to（insufficient 时均为空）
confidence_level
explanation_code
valid_until
superseded_by_id
```

`inputRevisionDigest` 使用版本化 `cycle-prediction-input-digest/v1` canonical JSON：固定属性顺序、UTF-8、无额外空白，实体和 pair 数组按稳定 ID/revision 元组排序，再取 SHA-256 小写十六进制。摘要必须覆盖规范化的实体/修订、纳入和排除 pair、完整 pause 对象或缺失标记、完整 preference `{id, revision, predictionBasisZoneId}` 或缺失标记、`asOfInstant`、策略/引擎/tzdb 版本；`generatedAt` 不进入语义摘要。不得只摘要 preference ID + revision 而遗漏会改变结果的基准时区。同一摘要必须对应同一语义输入。ADR-005 仍需冻结：历史窗口、可信度阈值、桥接/排除、异常值、中心估计、波动扩张、范围上下限和文案。缺少任一项时只能开发记录与 `insufficient` 状态，不能上线临时平均值预测。

所有门禁先完成实体和 pair 审计，再按固定优先级选择一个空范围原因：`prediction_paused > strategy_disabled > missing_prediction_basis_zone > insufficient_samples`。因此 active pause 与策略关闭同时成立时仍返回 `prediction_paused`；未暂停的 Disabled 策略返回 `strategy_disabled`；启用策略但 preference 缺失时 preference ID/revision/`prediction_basis_zone_id` 全部为空并返回 `missing_prediction_basis_zone`；只有前三者都不成立后才检查样本数。UI 必须按解释码展示原因，所有 insufficient 都取消/不创建提醒。`low/regular` 的范围两端必须都在 Alpha LocalDate 支持范围内且严格满足 `from < to`；相等端点会伪装成确定单日，必须拒绝且不得持久化/调度。预测策略的语义结果在同一 `asOfInstant`、输入 revision、算法、引擎、tzdb 和基准时区下必须一致；`generated_at` 等审计时间字段允许不同，不得把它们误作结果差异。

开发期可以实现一个始终关闭的 `DisabledCyclePredictionStrategy`：它只执行样本审计并返回空范围 insufficient。产品草案中“最近最多 6 个样本、使用中位数或截尾均值、按历史波动扩张范围”只能作为 ADR-005 的候选参数，不能在签署前写成发布公式。

### 7.5 失效、永久删除与并发保护

编辑事实时，在同一 SQLite 事务中：

1. 写入 Cycle/HealthState/CyclePredictionPreference 新 revision。
2. 递增 health aggregate revision。
3. 将旧 snapshot 标记为 superseded/invalid。
4. 将旧未来 NotificationInstance 标记为 `cancel_pending`。
5. 写入幂等 cancel job 和携带 `expected_source_revision` 的 rebuild job；创建周期 schedule job 时再冻结当前规则的 `expected_rule_id + expected_rule_revision`。

事务提交后，worker 先取消旧平台通知，再重建并调度新结果。重建 job 开始和提交前都必须比较当前 health revision；落后的 job 返回 `STALE_SOURCE_REVISION`，不得覆盖较新的 snapshot。周期 schedule job 在执行开始和每次提交平台通知前同时校验 `expected_source_revision == container_meta.health_revision`、`expected_rule_id == cycle_reminder_rule.id`、`expected_rule_revision == cycle_reminder_rule.active_revision`，并确认 snapshot 仍为规则绑定的有效快照；任一失败返回 `STALE_SOURCE_REVISION` 或 `STALE_RULE_REVISION` 且不得调度。cancel job 仍按旧实例键幂等执行，不能因任一 revision 已变化而跳过。

单条经期事实选择立即永久删除时，必须清理该 Cycle 当前行/revisions、所有引用它的预测快照和 pair/input 审计、健康投影、通知、任务载荷、缓存和临时导出，再用剩余事实重建；不得只长期保留 invalid 快照。删除全部健康资料时还要 purge CyclePredictionPreference 当前行及 revisions。

## 8. 通知重建顺序

```text
事实事务提交
  -> durable cancel job
  -> 平台取消旧通知并保存结果
  -> revision guard
  -> 重建 occurrence / milestone / snapshot
  -> durable schedule job（冻结 source + rule revisions）
  -> 双 revision guard
  -> 以稳定 dedupe key 提交新通知
```

- 平台 API 调用不得放进 SQLite 事务。
- 保存事实成功但通知失败时事实保留，任务可重试，UI 显示修复入口。
- 周期提醒唯一锚点为 `predicted_start_range_from`；一条规则可含多个去重的非负自然日 offset，`0` 表示范围起始日。每个实例按有效 snapshot 的 `prediction_basis_zone_id` 解释 local time；规则不保存第二份时区。insufficient、暂停、缺少基准时区或空范围不得调度。
- 备份恢复后重新计算 occurrence 和 snapshot，不恢复备份中的旧计划时刻。

## 9. Alpha 测试门禁

日期引擎必须直接执行 `date-rules.md` 的 Alpha 冻结向量：

```text
D-*
C-001..003, C-005..013
T-*
C-014..015
R-001..007, R-009..014
N-001..003, N-007..009
```

另补以下领域测试：

- 事件本年度 occurrence 已过、被取消和 `leap_year_only` 跳年。
- 原始年份未知不输出周年数字；`leap_year_only` 的 2028 occurrence 不压缩为第 1 周年。
- LocalDate 上下边界、越界输入/算术/恢复拒绝，以及 zoned local date 合法但 UTC 跨出边界日期。
- 同日 zoned occurrence 已过/未过、instant 单次已过，以及 instant 年度规则拒绝。
- 生命基准区与 display zone 分居日期变更线两侧。
- 未来出生日期、2 月 29 日年龄与 occurrence 策略分离、minute 截断和 unresolved birth time。
- revision 2/3 重建 job 乱序完成时，revision 2 结果被丢弃。
- 周期 3 个可信开始日恰好形成 2 个样本。
- pending、excluded、active/false pause、暂停与策略关闭优先级、缺少预测基准时区、单日预测范围拒绝、永久删除和恢复备份。

周期预测在 ADR-005 签署后必须增加确定性的输入序列、纳入/排除理由、预期范围、可信度和解释码基准集；通过前保持关闭。

## 10. 实施顺序

1. 实现 `day_index`、日历加法、时区解析和结构化错误。
2. 通过全部 Alpha 日期冻结向量。
3. 实现 Event、Occurrence、Milestone 和特殊日序号。
4. 实现 LifeProfile 精度传播、日历年龄和生命节点。
5. 实现 Cycle 事实校验、样本审计和 insufficient 状态。
6. 完成 ADR-005 健康签署与预测基准集。
7. 实现版本化预测策略、revision guard 和通知 job。
8. 完成 SQLCipher 集成、备份恢复和 iOS 17 真机通知验证。
