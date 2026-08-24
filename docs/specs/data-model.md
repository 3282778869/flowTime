# 时光里概念数据模型

> 文档版本：v1.1-draft  
> 对应主 PRD：`product.md` v0.5  
> 日期规则依赖：`date-rules.md` v1.1-draft  
> 更新时间：2026-08-19  
> 状态：开发前评审稿

## 1. 文档目标

本文档定义时光里的业务实体、数据所有权、关系、隐私等级、同步语义和关键约束。它用于让产品、客户端、服务端、安全、测试和数据导出对同一概念达成一致。

本文档是逻辑模型，不选择关系型、文档型、键值型或其他具体数据库，也不规定 ORM、后端语言和网络协议。实现可以拆表、合表或建立读模型，但不得改变本文定义的业务语义与约束。

### 1.1 模型覆盖范围

- 游客、本地账号容器、正式账号、登录身份和设备。
- 事件时间联合类型、重复、发生实例、覆盖、里程碑、节日、节气和提醒。
- 生命资料、重要的人和个人关系。
- 周期、每日健康记录、特殊健康状态和预测快照。
- 情侣共享空间、授权、所有权、解绑和副本。
- 用户同意、隐私授权和撤回证据。
- 本地优先同步、outbox、修订、游标、冲突、删除账本和恢复。
- 备份、导入导出、媒体、商品、订单和权益。

### 1.2 不在本文档中决定

- 服务端加密的具体实现细节；首次云端版本的可见性承诺以 `privacy.md` 为准，逻辑模型保持对未来端到端加密演进的兼容。
- 具体字段物理类型、索引、分片和缓存产品。
- UI 页面结构和视觉样式。
- 健康预测的最终医学公式。

无论最终采用哪种加密和存储方案，本文的容器隔离、权限、同意、删除和同步边界都必须成立。

---

## 2. 建模约定

### 2.1 标识符

- 所有可离线创建并同步的实体使用客户端可生成、全局高概率唯一的**不透明稳定 ID**。
- ID 不包含手机号、生日、日期、用户序号或其他可推断信息。
- 第三方账号 subject、平台订单号、推送 token 和文件路径不得充当业务实体 ID。
- 同一实体在本地、服务端、导出和恢复中保持同一 ID；复制为个人副本时必须生成新 ID 并保存 lineage。

本文不强制 UUID、ULID 或其他具体编码。

### 2.2 时间与日期基础类型

- `Instant`：UTC 绝对时刻，按 ISO 8601 表达。
- `LocalDate`：不含时区的公历日期。
- `LocalTime`：不含日期和时区的墙钟时间。
- `IanaZoneId`：IANA 时区标识。
- `Duration`：绝对秒/分钟时长。
- `CalendarPeriod`：自然日、月或年数量。

业务事件的 `floating_date`、`zoned_datetime`、`instant` 和 `time_precision` 必须遵守 `date-rules.md`，不得退化成单一 `event_date_time`。

### 2.3 通用实体信封

需要持久化和同步的业务实体原则上具有：

| 字段 | 含义 |
| --- | --- |
| `id` | 稳定不透明 ID |
| `owner_principal_id` | 数据所有者；可指本地游客主体或云端 User |
| `created_at` | 首次创建的 UTC 时刻 |
| `updated_at` | 最近业务修改的 UTC 时刻 |
| `entity_revision` | 单实体单调递增修订号或等价修订标识 |
| `created_by_device_id` | 创建设备；用于审计，不用于授权 |
| `last_operation_id` | 最近应用的幂等操作标识 |
| `data_classification` | 数据敏感等级 |
| `schema_version` | 实体载荷结构版本 |

`container_id` 是本地隔离信息，不应作为云端所有权依据；`server_revision` 是同步顺序，不等同于业务 `entity_revision`。

### 2.4 软删除不是一个万能字段

模型将以下概念分开：

- `archived`：仍存在，只是不默认展示。
- `TrashEntry`：用户可恢复的短期回收站项目。
- `DeletionTombstone`：防止旧设备复活数据的同步删除账本。
- `purged`：正文与媒体已按策略物理清除，仅可能保留最小法定或反复活证据。

实体可以有方便查询的删除投影，但不得只靠一个 30 天 `deleted_at` 同时承担这四种语义。

### 2.5 不可变和可变数据

- 身份状态、Event、Reminder 等通过修订更新。
- ConsentEvidence、订单验证、节日规则版本、SolarTermOccurrence、同步操作和 Tombstone 原则上追加且不可原地改写。
- 纠错通过新 revision 或 superseding record 完成，并保留旧版本引用。

---

## 3. 数据分类与同步域

### 3.1 隐私等级

| 等级 | 示例 | 默认要求 |
| --- | --- | --- |
| `public_content` | 节气名称、公开节日规则 | 可缓存，不含用户身份 |
| `private` | 普通纪念日、偏好、标签 | 默认仅本人；分享需授权 |
| `sensitive` | 精确生日、出生地点、关系备注、私人照片 | 加密、日志脱敏、导出二次确认 |
| `health_sensitive` | 经期、流量、症状、怀孕/产后状态、预测 | 独立容器域与独立同步同意，禁止广告定向 |
| `security_restricted` | 登录 token、密钥引用、验证码风控信息 | 仅安全组件访问，不进入普通导出 |
| `regulated_transaction` | 订单、退款、税务留存记录 | 与业务内容隔离，按法定期限保存 |

### 3.2 同步域 `SyncScope`

统一域：

- `core`：普通 Event、Reminder 和不含精确出生时地的普通人生节点。
- `life_precise`：完整出生日期、出生时间、出生地点、历史时区及其敏感派生结果；独立授权且默认关闭。
- `health`：Cycle、CycleDailyLog、HealthState、预测设置。
- `media`：原图、缩略图及其云端资源。
- `preferences`：日历、通知、主题和模块偏好。
- `shared_space`：用户明确加入 RelationshipSpace 的项目。
- `commerce`：权益投影；订单事实由平台验证驱动，不接受普通客户端覆盖。

每个域单独维护同步状态。总同步开关不能自动开启 `life_precise`、`health` 或 `media`；三者默认关闭，媒体还需独立确认空间与流量。

---

## 4. 主体、账号与本地隔离

### 4.1 `Principal`：所有权抽象

`Principal` 不是必然的云端表，而是所有权联合引用：

- `local_guest`：只存在于一个独立本地容器的游客主体。
- `user`：云端 User，对应一个或多个登录 Identity。

所有用户内容必须有唯一 owner principal。共享只授予访问权，不把 owner 改为空间或对方。

### 4.2 `User`

表示云端内部账号，不代表某个登录供应商。

建议字段：

- `id`。
- `status`：`active`、`deletion_pending`、`suspended`、`deleted`。
- `nickname`、`avatar_media_id`；均可为空。
- `locale`、`default_zone_id`、`week_start_day`。
- `age_gate_status`：`unknown`、`adult_confirmed`、`minor_restricted`、`guardian_flow_required`。
- `created_at`、`status_changed_at`。
- `deletion_effective_at`、`legal_hold_flags`。

约束：

- 昵称、头像不是身份凭据。
- 删除后不得复用同一 User ID 给另一个人。
- `age_gate_status` 只保存合规所需最小结论；除非业务和法律明确需要，不保存完整证件信息。

### 4.3 `Identity`

表示一个经过验证的登录身份。

建议字段：

- `id`、`user_id`。
- `provider`：`phone`、`apple`、`wechat`、`email` 等。
- `provider_subject_digest`：安全映射，不在普通业务表存明文第三方 subject。
- `display_hint`：脱敏手机号或邮箱，仅用于用户识别。
- `verified_at`、`bound_at`、`unbound_at`。
- `status`：`active`、`revoked`、`recovery_pending`。
- `assurance_level`、`last_verified_at`。

关键约束：

- 同一 `provider + provider_subject` 同时最多绑定一个有效 User。
- 一个 User 可绑定多个 Identity。
- 绑定、解绑、账号合并必须二次验证并形成 SecurityAuditEvent。
- access token、refresh token 和验证码不属于 Identity 业务载荷，必须放在安全凭据存储中。

### 4.4 `Device`

表示某次受控设备注册，而不是自然人。

建议字段：

- `id`、`user_id`（游客时可为空）。
- `installation_id`：应用安装实例标识。
- `platform`、`app_version`、`os_version`。
- `device_name`：用户可识别名称，默认最小化。
- `last_seen_at`、`registered_at`、`revoked_at`。
- `trusted_state`、`session_generation`。
- `push_endpoint_ref`：指向独立安全记录，不保存通知正文。
- `supported_schema_versions`、`last_tzdb_version`。

约束：远程退出或注销后提升 `session_generation` 并撤销该设备会话与共享访问；Device ID 不授予数据访问权。

### 4.5 `DeviceSession`

- `id`、`device_id`、`user_id`。
- `issued_at`、`expires_at`、`revoked_at`。
- `auth_strength`、`last_reauthenticated_at`。
- `session_generation`。

敏感操作检查最近二次验证时间。会话正文与业务同步数据分开存放。

### 4.6 `LocalDataContainer`

每位游客或登录账号在设备上拥有独立加密容器，避免退出后由下一位使用者看到前一账号内容。

建议本地字段：

- `id`。
- `principal_type`、`principal_id`；未绑定游客使用本地 principal。
- `state`：`active`、`locked`、`migration_pending`、`pending_local_deletion`、`destroyed`。
- `key_reference`：指向系统安全存储，不保存原始密钥。
- `created_at`、`last_opened_at`、`locked_at`。
- `schema_version`、`local_revision`。
- `system_backup_policy = excluded`：首版固定排除系统 iCloud / Android / D2D 业务数据备份。
- `manual_app_backup_enabled`、`cloud_app_backup_state`：分别表示用户主动创建的应用内加密备份和后续云备份状态，不能与系统备份混为一谈。
- 各 SyncScope 的本地状态引用。

强制约束：

1. 本地数据库、媒体原件、缩略图、搜索索引和 outbox 都必须归属一个 container。
2. 查询必须带当前 `container_id`；不得在应用层先读全库再过滤。
3. 退出登录只锁定账号容器，不把它改成公共游客容器。
4. 退出后若继续游客使用，创建新的游客容器。
5. 销毁容器时同时销毁 key reference、缓存、缩略图、搜索索引、通知计划和临时导出。
6. 首版容器、业务数据和密钥必须排除系统设备备份；换机恢复只通过用户主动创建的应用内加密备份，或后续单独授权的应用云同步 / 云备份。

### 4.7 `ContainerTransferPlan`

登录不等于同步，也不自动合并本地数据。游客数据转入账号必须先创建可预览的转移计划：

- `id`、`source_container_id`、`target_principal_id`。
- 各 SyncScope 的 `selected` 与记录/媒体数量。
- 潜在重复和冲突摘要。
- `consent_evidence_id`。
- `status`：`draft`、`approved`、`running`、`completed`、`rolled_back`、`failed`。
- 恢复点、开始/完成时间和错误摘要。

账号登录只建立 DeviceSession；只有用户批准 TransferPlan 后才改变数据所有权或上传。健康数据必须单独勾选，默认不选。

---

## 5. 人物、关系与生命资料

### 5.1 `ImportantPerson`

用于复用“重要的人”的生日、昵称和关系，避免为同一人重复创建事件。

建议字段：

- `id`、`owner_principal_id`。
- `display_name`、`relationship_label`、`pronoun_preference`。
- `avatar_media_id`。
- `primary_birthday_event_id`。
- `status`：`active`、`archived`。
- `note`；敏感级别至少为 `sensitive`。

它不是通讯录联系人，不需要系统联系人权限；未来导入时仅保存用户确认选择的最小字段。

### 5.2 `PersonalRelationship`

表示用户对一段关系的私人记录，不等于在线共享空间。

- `id`、`owner_principal_id`、`important_person_id`。
- `type`：伴侣、配偶、家人、朋友、宠物、自定义。
- `custom_label`。
- `status`：`ongoing`、`ended`、`archived`。
- `start_event_id`、`ended_on`（可空）。
- `is_primary_partner_relationship`。

结束或归档不得自动删除 Event、Media 或 Reminder。一个用户首版同时最多有一个 `ongoing + is_primary_partner_relationship`，历史关系不限。

### 5.3 `LifeProfile`

- `id`、`owner_principal_id`。
- `birth_time_value`：出生时间的唯一持久化事实。它是专用于出生资料的 tagged union：`BirthDateOnly(date, time_precision=date|unknown_time)`；`BirthLocalTimeUnresolved(local_date, local_time, time_precision=minute|second, resolution_status=missing_zone, optional_place_input)`；或已解析的第 6.2 节 `ZonedDateTimeValue`。
- `life_day_basis_zone_id`：用户明确确认的生命自然日基准 IANA 时区。它是生命计时口径，不等同于出生事件的 `zone_id`，也不随 `displayZone` 自动变化；所有三种 birth union 都共用这一字段。
- `birth_place_id`（可空）。
- `birthday_occurrence_policy`：仅用于 2 月 29 日生日的年度 occurrence 和提醒，允许 `feb_28 | mar_01 | leap_year_only`。
- `source`：`user_entered`、`imported`。

约束：不得再以独立 `birth_zone_id`、`time_precision` 或第二份日期字段复制 `birth_time_value` 中的事实；`life_day_basis_zone_id` 是独立的计时偏好，不是出生时区副本。查询需要的拆列只能是可重建投影。`BirthLocalTimeUnresolved` 不得保存伪造 zone、offset 或 UTC，也不得生成小时/分钟/秒级生命时长；若尚未确认 `life_day_basis_zone_id`，只能保存输入并返回 `MISSING_TIMEZONE`，不得偷用显示时区。用户选择城市或 IANA 时区后才迁移为 `ZonedDateTimeValue`。出生时间未知时不得保存伪造的 `00:00`；精确出生地点、时间属于 sensitive，V1.1 首个共享版本禁止作为可授权资源。`birthday_occurrence_policy` 不参与日历年龄计算；Alpha 日历年龄固定使用日期规则中的 `calendar_age_rollover_policy=feb_28`。

### 5.4 `PlaceReference`

- `id`、标准化名称、国家/地区代码。
- 可选粗粒度坐标、IANA 时区和解析来源版本。
- `user_input_text` 与标准化结果分开。

坐标不是生命计时必需字段；仅为八字/星盘等明确功能需要时，经单独说明后保存。地点搜索供应商 ID 不作为永久业务主键。

---

## 6. Event 与时间联合类型

### 6.1 `Event`

表示用户确认的事实或计划，不表示每一次重复发生。

建议字段：

- 通用实体信封。
- `type`：`birthday`、`relationship_start`、`anniversary`、`life_event`、`one_time`、`custom`。
- `title`、`note`。
- `time_kind`：`floating_date`、`zoned_datetime`、`instant`。
- `time_value_id`：指向且只指向对应类型的值对象。
- `civil_anchor_zone_id`：`floating_date` 必填，用于倒数跨日边界和日期型提醒；它不把日期变成 UTC。其他 time kind 可空。
- `important_person_id`、`personal_relationship_id`（可空）。
- `birthday_subject_type`：仅 birthday 使用，`self` 或 `important_person`；后者必须有 `important_person_id`，避免把本人完整生日伪装成普通他人事件。
- `location_text`、`place_id`（可空）。
- `importance`、`status`：`active`、`archived`、`ended`。
- `default_visibility = private`。
- `source`：`manual`、`imported`、`copied_from_share`。
- `lineage_source_event_id`：复制时记录来源，不授予访问权。

关键约束：

1. Event 必须且只能有一个时间值变体。
   EventTimeValue 是 Event 独占的值对象，同一值对象最多被一个 Event 引用；共享会导致修改一个 Event 时污染另一个 Event。
2. floating Event 必须有有效 IANA `civil_anchor_zone_id`；该字段只定义民用日的跨日和提醒口径。
3. Event 不直接归 RelationshipSpace；共享通过 SharedResourceGrant。
4. Event 删除不等于删除 ImportantPerson。
5. 经期记录不得伪装成 Event 进入普通搜索或共享。
6. 系统节日和 SolarTerm 不是用户 Event；用户收藏只保存关注/提醒。
7. `birthday_subject_type=self` 且保留出生年份的 Event 属于 `life_precise`，不得进入 core 同步。用户若只想同步生日提醒，必须在预览中明确创建不含出生年份的月日副本；该副本不能反向恢复完整出生年。

### 6.2 `EventTimeValue`

逻辑联合类型：

#### `FloatingDateValue`

- `calendar_system = gregorian`。
- `date`。
- `time_precision = date`；`unknown_time` 只用于 LifeProfile 等明确表达“知道日期但时间不详”的资料输入，不作为普通 Event 的 FloatingDateValue 枚举。
- 必填 `original_year_known`：完整年月日为 true；只知道月日为 false。后者不得用伪年份补齐，也不得计算周年次数。

#### `ZonedDateTimeValue`

- `local_date`、`local_time`。
- `zone_id`。
- `time_precision`：`minute` 或 `second`。
- `tzdb_version_at_resolution`、`offset_at_resolution`。
- `resolved_instant_utc`。
- `disambiguation`：`exact | shift_forward | earlier | later`，语义以 `date-rules.md` 为准。

#### `InstantValue`

- `instant_utc`。
- `time_precision`：仅允许 `minute` 或 `second`；当前系统生成时间与 FT-TDP 节气必须为 `second`，禁止 `date` 或 `unknown_time`。
- 可选 `source_version`。

数据库实现可以内嵌或拆分，但逻辑上必须执行 one-of 校验，禁止出现 `time_kind=floating_date` 却同时带 UTC 的状态。

### 6.3 `LunarInputValue`

从 V1.1 起，任何由农历录入的 Event 都保存一个原始输入伴随值；它不是第四种时间语义，Event 的发生结果仍是 `FloatingDateValue`：

- `id`、`owner_principal_id`、可空 `event_id`。转换成功并生成 Event 后同一 Event 最多一个有效值；未解析时只作为 owner 的草稿输入存在。
- `calendar_system = chinese_lunar`。
- `original_lunar_year`（用户知道时）、`lunar_month`、`lunar_day`、`is_leap_month`。
- `conversion_basis = china_standard_cultural_calendar`。
- `time_data_version_at_input`、`calculation_engine_version`、原始结构化输入。
- `converted_floating_date_value_id`、`conversion_status`：`resolved`、`out_of_range`、`invalid`。
- `draft_state`：`editing`、`waiting_for_data`、`resolved`、`discarded`；未 resolved 时不得创建 Reminder、Occurrence 或日历标记。

即使 `frequency_type=none`，该值也必须保留，以便导出、编辑和算法升级后解释原始输入；不能只保存一次转换得到的公历日期。resolved 后它与 Event 同 owner、同 SyncScope、同删除生命周期；未 resolved 草稿属于 owner 的普通私密数据，可删除但不参与事件同步派生，不进入普通分析或共享推断。

### 6.4 `Tag` 与 `EventTag`

- Tag 归 owner principal，名称在同一 owner 下按标准化规则唯一。
- EventTag 是多对多关联，继承 Event 的访问边界。
- 标签名称不得进入未脱敏分析事件。

---

## 7. 重复、发生实例与里程碑

### 7.1 `RecurrenceRule`

- `id`：某一条不可变 rule revision 记录的 ID；`rule_id`：同一规则链跨 revision 保持稳定的 ID；`event_id`。
- `schema_version`、`rule_revision`。
- `frequency_type`：由自身 `schema_version` 约束；schema v1 只允许 `none`、`gregorian_yearly`，V1.1 schema v2 才增加月、周、农历和结构化自定义能力，具体枚举以 `date-rules.md` 第 7.1 节为准。
- 结构化规则载荷：月份、日期、历法、无效日期策略、结束条件等；2 月 29 日年度规则使用 `occurrence_leap_day_policy`，不得使用可与年龄/满年滚转混淆的通用 `leap_day_policy` 字段名。
- `effective_from`、`effective_until`。
- `supersedes_rule_record_id`、`superseded_at`。
- `calculation_engine_version`。

约束：

- 规则载荷不得只保存自由文本或未限制的 RRULE。
- Event 同一时刻最多有一个生效主规则。
- 改变发生日期的修改创建新 rule revision；历史 revision 保留。
- `rule_revision` 在同一 `rule_id` 内从 1 单调递增且永不复用；唯一键为 `rule_id + rule_revision`。一个 Event 可以先后拥有多个规则链，因此不能只靠 revision 数字定位规则。

#### 7.1.1 `LunarRecurrencePayload`

农历输入从 V1.1 起作为 `RecurrenceRule` 的结构化载荷保存，不能只留下转换后的公历日期：

- `lunar_input_value_id`：引用第 6.3 节不可变原始农历输入。
- `leap_month_recurrence_policy`：仅闰月、无闰月时用同序普通月、普通月和闰月各一次。
- `missing_day_policy`：农历小月没有三十时跳过、提前到二十九或顺延；必须由用户选择。
- `calculation_engine_version` 和展开使用的 FT-TDP 版本策略。

Event 的 `FloatingDateValue.date` 可以保存用户首次录入对应的公历展示锚点，但后续年度 occurrence 必须由 `LunarInputValue`、上述重复策略和指定 FT-TDP 版本生成。超出认证年份时保留原始载荷并标记不可计算，不得用公历锚点猜测重复结果。

### 7.2 `Occurrence`

Occurrence 是可重建读模型，不是默认同步事实。

- `source_type`、`source_id`。
- `rule_id`、`rule_revision`。
- `occurrence_key`。
- 结果时间联合类型。
- `ordinal`。
- `display_date_by_zone` 可作为短期缓存，不作事实。
- 计算引擎、FT-TDP、tzdb 版本。
- `override_id`、`state`：`active`、`cancelled`、`superseded`。

逻辑唯一键为 `source_id + rule_id + rule_revision + occurrence_key`。缓存删除后必须能从源事实、规则版本和覆盖完全重建。

### 7.3 `OccurrenceOverride`

- `id`、`source_event_id`。
- `rule_id`、`rule_revision`、`occurrence_key`。
- `action`：`modify`、`cancel`。
- 可选覆盖字段：标题、时间值、备注、Reminder 绑定。
- `migration_state`：规则变更后 `mapped`、`orphaned`、`user_review_required`。

Override 只影响一次发生；取消一次不创建 Event Tombstone。

版本约束：Alpha / Public 的 schema v1 只创建 `action=cancel` 的单次例外；覆盖标题、时间、Reminder 以及“本次及以后”的规则分割从 V1.1 schema v2 开放。模型预留字段不等于早期客户端可以展示入口。

### 7.4 `MilestoneRule`

- `id`、`owner_principal_id`。
- `base_resource` 是 one-of：普通关系/事件节点使用 `base_event_id`；生命节点使用 `base_life_profile_id`。必须且只能设置一个，不能为了复用事件算法而复制出生事实创建伪 Event。
- `type`：`nth_inclusive_day`、`elapsed_day_count`、`calendar_month_count`、`calendar_year_count`、`holiday_ordinal`、`custom_date`。
- `target_value` 和单位。
- 月末和起始日计入策略；`calendar_year_count` 另存 `year_rollover_policy`，只允许 `feb_28 | mar_01`，不得接受 occurrence 专用的 `leap_year_only`。
- 可选 `holiday_definition_id`。
- `enabled`、`system_template_code`。
- `rule_revision`、`calculation_engine_version`。

系统模板和用户自定义规则可以同日，但 ID 与所有权保持独立。派生 `MilestoneOccurrence` 可缓存，提醒引用 MilestoneRule 与稳定 occurrence key。

---

## 8. 节日、法定安排和节气

### 8.1 `HolidayDefinition`

表示节日概念，例如 520、七夕、清明；不表示某年日期。

- `id`、稳定 `holiday_code`。
- `category`：文化节日、关系节日、纪念日等。
- `region_scope`、`culture_scope`。
- `default_enabled`。
- `current_rule_revision_id`。
- 本地化内容通过独立 HolidayContentRevision 管理。

### 8.2 `HolidayRuleRevision`

- `id`、`holiday_definition_id`、`revision`。
- `rule_type`：固定公历、固定农历、星期规则、节气引用、年度配置。
- 结构化规则载荷。
- `valid_from_year`、`valid_to_year`。
- `source_name`、`source_uri`、`verified_at`、`verified_by_role`。
- `status`：`draft`、`verified`、`active`、`retired`。
- `supersedes_revision_id`。

已激活 revision 不原地修改。规则内容与展示文案分别版本化。

### 8.3 `HolidayOccurrence`

可由规则生成或由官方年度配置提供：

- `id`、`holiday_definition_id`、`rule_revision_id`。
- `local_date`、文化计算口径。
- `cultural_year`、`occurrence_key`。
- `generation_type`：`calculated`、`official_config`。
- `time_data_version`。

按算法可重建的发生可缓存；官方年度配置属于事实数据，应持久化并版本化。

### 8.4 `StatutoryDayArrangement`

- `id`、`region_code`、`local_date`。
- `day_type`：`day_off`、`adjusted_workday`、`normal_day`。
- `announcement_revision_id`。
- 可选关联 `holiday_occurrence_id`。
- `source_uri`、`announced_at`、`verified_at`。

它与 HolidayOccurrence 是可选关联，不以是否有节日推导放假或补班。

### 8.5 `TimeDataPackage`

表示 `date-rules.md` 定义的 FT-TDP 清单：

- `id`、`source_version`。
- `algorithm_version`、`generator_version`。
- `supported_year_start`、`supported_year_end`。
- `generated_at`、`verified_at`、`activated_at`、`retired_at`。
- `content_digest`、`signature_ref`。
- `tzdb_version`、参考样本清单和校验结果摘要。
- `status`：`built`、`verification_failed`、`verified`、`active`、`retired`。

同一生产环境的 active 数据包支持年份范围不得发生任何重叠；任一公历年份只能被一个 active version 覆盖。激活和回退形成审计事件。

### 8.6 `SolarTermDefinition`

公共静态定义：

- `term_code`、文化顺序号、目标太阳黄经。
- 本地化名称和说明通过内容 revision 管理。

名称修订不改变天文定义和 occurrence ID。

### 8.7 `SolarTermOccurrence`

- `id`：某个数据包版本内的不可变记录 ID。
- `logical_occurrence_id`：独立于数据包版本的稳定逻辑 ID，由 `term_code + cultural_gregorian_year` 确定。
- `term_code`、`time_data_package_id`。
- `instant_utc`。
- `beijing_standard_datetime` 校验投影。
- `cultural_gregorian_year`。
- `precision_seconds`。
- `verification_status`、`verified_at`。

版本内唯一键为 `time_data_package_id + logical_occurrence_id`。同一 active 数据包中每年恰有 24 个不同 term code。数据包纠错产生新记录 ID，但保留同一 `logical_occurrence_id`；Reminder 订阅指向逻辑 ID 或 term code 规则，并在激活新包时重新解析和调度，不能继续绑定已退役记录。客户端和业务服务不得另存另一份“修正时刻”。

### 8.8 `SolarTermReminderSubscription`

表示用户对未来节气的持续提醒意图，不直接绑定某一版数据包中的 occurrence：

- `id`、`owner_principal_id`、`enabled`、`rule_revision`。
- `selection_mode`：`all_terms` 或 `selected_terms`；后者保存稳定 `term_codes` 集合。
- `reminder_mode`：`exact_instant`、`before_exact_instant` 或 `local_morning`。
- `offset_value`、`offset_unit`；仅提前交节时使用分钟或小时。
- `local_time`；当地早晨模式必填，默认建议 08:00。
- `zone_policy`：`follow_calendar_display_zone` 或 `fixed_zone`；固定时区时保存 IANA `fixed_zone_id`。
- `last_resolved_time_data_package_id`、`last_resolved_at`。

订阅按当前 active FT-TDP 展开为有限调度窗口内的 Reminder / NotificationInstance。稳定调度键为 `subscription_id + logical_occurrence_id + rule_revision`。激活新数据包、切换显示时区、修改订阅或数据纠错时，必须先按旧键精确取消未来实例，再用同一逻辑 occurrence 重新解析；不得让已退役数据包留下重复通知。

### 8.9 `CalendarPreference`

- `owner_principal_id`。
- `display_zone_id`、`week_start_day`。
- `visible_categories`。
- `show_lunar_date`、`show_solar_term_time`。
- `holiday_region_codes`。
- `solar_term_sort_mode`：文化环或公历年时序。

这里只保存可安全跨设备同步的普通显示偏好。自动设备时区不得从一台设备覆盖另一台设备；同步的是 `auto_device` 或固定 IANA zone 的策略，而不是设备当前解析值。

### 8.10 `DevicePrivacyPreference`

- `local_container_id`、`device_id`。
- `show_cycle_in_main_calendar = false`。
- `show_sensitive_notification_detail = false`。
- `show_sensitive_widget_content = false`。
- `blur_task_switcher_preview = true`。
- `updated_at`。

该实体只存在当前设备的敏感容器中，不进入普通 `preferences` 同步域。新设备、新容器和新账号全部使用安全默认值。共享空间和分享导出不得继承这些开关。

---

## 9. Reminder 与通知实例

### 9.1 `Reminder`

- 通用实体信封。
- `target_id`：指向 ReminderTarget。
- `enabled`。
- `offset_value`、`offset_unit`、`offset_direction`。
- `anchor_type`：遵守 `date-rules.md`。
- `local_time`（日期型提醒需要）。
- `zone_policy`：`event_zone`、`follow_device_zone`、`fixed_zone`。
- `fixed_zone_id`（需要时）。
- `channel_policy`：本地、服务端或组合策略。
- `privacy_template`：锁屏中性、完整、仅应用内。
- `quiet_hours_behavior`。
- `style`：简洁、温暖、俏皮；不保存生成后的敏感正文到推送供应商。

### 9.2 `ReminderTarget`

逻辑联合类型，必须且只能有一个引用：

- `event_id`。
- `event_id + rule_id + rule_revision + occurrence_key`；不得省略 rule ID，因为同一 Event 的不同规则链可以复用 revision 数字。
- `milestone_rule_id + milestone_rule_revision + occurrence_key`；规则修订后未来 Reminder 必须显式迁移或重建。
- `holiday_occurrence_id`。
- `solar_term_occurrence_id`；由 `SolarTermReminderSubscription` 展开时同时保存 subscription ID 和稳定 logical occurrence ID，不把版本内记录 ID 当长期订阅身份。
- `cycle_prediction_snapshot_id + boundary_type`。

普通 Reminder 不能跨到 health 目标；health Reminder 必须位于 health SyncScope，并采用中性隐私模板。

### 9.3 `NotificationInstance`

表示一次计算和提交尝试：

- `id`、`reminder_id`、目标 occurrence key。
- `scheduled_instant_utc`、`anchor_zone_id`、`calculated_at`。
- `calculation_versions`。
- `delivery_dedupe_key`。
- `channel`、`device_id`（本地时）。
- `state`：`planned`、`submitted`、`displayed_if_known`、`cancel_pending`、`cancelled`、`failed`、`unknown_delivery`。`cancel_pending` 是本地持久化取消已提交、平台调用尚未完成的内部状态，不得在 UI 作为仍有效的提醒展示。
- 错误码和重试计数，不保存敏感通知正文。

唯一去重范围为用户、语义目标、计划时刻和通知类别。重新安装、推送重试与 outbox 重放不得绕过去重。

### 9.4 `NotificationPreference`

- owner、模块、渠道、是否启用。
- 免打扰时间与解释时区。
- 临时暂停截止时刻。
- 节气精确提醒是否绕过免打扰。
- 各设备本地提醒开关。

营销同意不在此表替代 ConsentEvidence；偏好只能在已有同意范围内工作。

---

## 10. 周期与健康数据

健康实体全部标为 `health_sensitive`，默认仅本地、仅本人可见，不进入全局搜索、情侣空间、普通分享卡片或广告画像。

### 10.1 `Cycle`

表示一次以可信经期开始日为锚点的周期，而不是把所有每日症状塞进一条记录。

- 通用实体信封，SyncScope=`health`。
- `start_date`：floating LocalDate。
- `end_date`：用户确认的本次经期结束日，可空；不等于下个周期前一天。
- `start_certainty`、`end_certainty`。
- `status`：`open`、`completed`、`pending_confirmation`、`excluded_from_prediction`、`deleted`。
- `exclusion_reason`：误记、点滴出血、特殊状态、用户选择等。
- `recording_basis_zone_id`。
- `source`：手动、经用户授权的导入。

约束：

- `end_date >= start_date`。
- 新周期的开始早于上一周期开始时必须提示，不静默排序或合并。
- 重叠 Cycle 进入 `pending_confirmation`，不能自动纠正，也不得参与预测样本。
- “完整周期”由相邻可信 start_date 派生，不通过本条 end_date 判断。
- 一个“完整周期样本”是相邻两个可信 start_date 之间的一个区间；因此 2 个样本至少需要 3 个可信开始日。预测快照的 `sample_count` 统计区间样本，不统计 Cycle 行数；UI 必须使用同一口径。
- `deleted` 是跨版本逻辑状态，不授权 Alpha 保留健康软删除行；Alpha 本地永久删除必须 purge 当前行、revision 与派生数据。

### 10.2 `CycleDailyLog`

表示某自然日的详细记录：

- 通用实体信封，SyncScope=`health`。
- `local_date`、`recording_basis_zone_id`。
- 可选 `cycle_id`；周期外症状或点滴可为空。
- `bleeding_state`：无、点滴、经期、未知。
- `flow_level`：无、少、中、多、未记录。
- `symptom_codes`、`mood_codes`。
- `pain_level` 等用户主动记录的结构化强度。
- `note`。
- `source`、`confirmed_by_user`。

同一 owner、同一 local_date 默认只有一个有效 DailyLog，通过修订累积编辑；列表值允许多选。Cycle 删除时，需让用户选择是否同时删除仍可能独立有意义的 DailyLog，不做级联猜测。

### 10.3 `HealthState`

表示会影响预测的时间区间：

- `id`、owner、SyncScope=`health`。
- `type`：`pregnancy`、`postpartum`、`breastfeeding`、`pregnancy_loss_recovery`、`hormonal_medication`、`perimenopause`、`prediction_paused`、`custom`。
- `start_date`、可选 `end_date`。
- `prediction_effect`：`pause`、`exclude_interval`、`advisory_only`。
- `user_confirmed`、`note`。

不同 HealthState 可以重叠，例如产后与哺乳；实现不得用全局“区间不能重叠”约束。是否允许某两个 type 重叠由规则矩阵判断。

版本约束：Alpha / Public UI 只创建 `prediction_paused`，且不要求用户说明原因。其他结构化健康状态只是演进预留，在健康、隐私和首发地区合规专项评审通过前不得展示入口或采集。

### 10.4 `CyclePredictionPreference`

表示用户确认的预测民用日和提醒墙钟基准；它是健康域用户事实，不是设备显示偏好：

- 通用实体信封，SyncScope=`health`；每个 owner 最多一条当前记录。
- `prediction_basis_zone_id`：用户明确确认的 IANA 时区。
- `confirmed_at`、`confirmation_source=user_confirmed`、`entity_revision`。

首次进入设置时可以把当前设备 IANA 时区作为表单建议值，但只有用户确认保存后才创建事实。记录缺失表示“尚未确认”，不得用 `displayZone`、最新一条 Cycle 的记录时区或设备当前时区兜底。每次修改都产生新 revision，并在同一事务中提升 health aggregate revision、使旧快照失效、把旧未来通知置为 `cancel_pending`，再安排重建。快照必须记录使用的 preference ID + revision；健康资料永久删除时当前记录和历史 revision 一并 purge。

### 10.5 `CyclePredictionSnapshot`

预测是可重建输出，不是用户事实：

- `id`、owner。
- `generated_at`。
- `as_of_instant`：本次语义计算所对应的注入参考时刻。
- `algorithm_version`、`content_guidance_version`。
- `engine_version`、`tzdb_version`、`prediction_preference_id`、`prediction_preference_revision`、`prediction_basis_zone_id`。偏好事实存在时后三者必须同时存在，并以 ID + revision 精确引用对应偏好修订且 zone 与该修订一致；偏好缺失时三者同时为空且快照只能为 `insufficient`。由于空范围原因有固定优先级，暂停或策略关闭可能先于 `missing_prediction_basis_zone` 被选中。
- `input_revision_set_digest`。
- `sample_count`：相邻可信开始日形成的区间样本数，不是 Cycle 行数。
- 使用的 cycle IDs/revisions 和实体级排除理由；每个纳入或排除 pair 使用 `(from_cycle_id, from_revision, to_cycle_id, to_revision)` 作为稳定复合身份并保存理由。
- `predicted_start_range_from`、`predicted_start_range_to`。当 `confidence_level = insufficient` 时二者必须同时为空，表示“当前无可用预测”而不是日期预测；`low` 或 `regular` 时二者必须同时存在且 from 不晚于 to。
- `confidence_level`：`insufficient`、`low`、`regular`。`insufficient` 必须配合 `explanation_code` 区分 `prediction_paused`、`strategy_disabled`、`missing_prediction_basis_zone`、`insufficient_samples` 或其他已评审原因，UI 不得把暂停、关闭或缺少时区误报为数据不足。
- `valid_until`、`superseded_by_id`。
- 方法与局限性内容版本。

新增、修改、删除 Cycle、HealthState 或 CyclePredictionPreference 后旧 snapshot 立即失效。单条 Cycle 永久删除时，必须物理清除引用该 Cycle/revision 的快照、pair 审计、通知、任务载荷和缓存，再用剩余事实重建；删除全部健康事实时，偏好、预测快照和缓存一并删除。MVP 不存储或输出“安全期”结论。

受控后续版本如开放阶段估算，结果必须作为可重建的 `CyclePhaseEstimate` 投影或快照输出，包含 `phase_type`（`menstruation`、`follicular`、`fertile_window`、`predicted_ovulation`、`luteal`、`next_menstruation`）、起止范围、置信度、算法/内容版本、输入 revision 和免责声明。除用户确认的经期外均不得写回事实层；schema 禁止 `safe_period` 或避孕保证字段。

关怀周期月历是只读敏感投影，不新增健康事实类型。投影仅可由 `Cycle`、当前有效 `CyclePredictionSnapshot`、通过门禁的 `CyclePhaseEstimate`、当前日期和设备级显示偏好生成；预测格不得写回 `Cycle`。投影随源 revision 或 snapshot 失效而重建，并与 health 域一同清理；不得生成“安全期”标签或以空白暗示低风险。

### 10.6 `CycleReminderRule`

表示用户持续开启的周期预测提醒意图；它属于 `health` scope，不复用普通事件提醒：

- `id`、owner、`enabled`、`rule_revision`；每个 owner 最多一条当前规则。
- `anchor_boundary = predicted_start_range_from`；这是 MVP 唯一锚点，界面必须表述为“预计范围开始”，不得写成确定的经期开始日。
- `offset_days_before[]`：去重的非负整数集合；`0` 表示起始日提醒，正数表示提前 N 个自然日。至少包含一个值，允许同时保存提前提醒和起始日提醒。
- `local_time`。规则不保存第二份基准时区；调度始终使用当前有效 snapshot 的 `prediction_basis_zone_id`。
- `privacy_template = neutral`，以及设备级锁屏详情选择。
- `active_snapshot_id`（可空，仅设备本地派生投影，不同步）、`last_rescheduled_at`。

当产生新 snapshot 时，在同一事务或可恢复 job 流程中取消所有绑定旧 snapshot 的未来 NotificationInstance，再为每个 offset 以 `snapshot_id + range_start + rule_id + rule_revision + offset_days_before` 生成去重键并重排。每个周期 schedule job 必须同时携带生成 snapshot 时的 `expected_source_revision`（Alpha 为 `container_meta.health_revision`）以及创建任务时的 `expected_rule_id + expected_rule_revision`；执行开始及提交平台通知前必须同时匹配当前健康 revision、当前规则身份及其 `active_revision`，并确认绑定 snapshot 仍有效，任一不匹配都作为 stale 丢弃且不得调度。cancel job 必须继续按旧实例键幂等执行，不能因 revision 已变化而跳过。snapshot 因数据修改、删除、特殊状态或暂停预测而失效时，必须取消旧提醒；少于两个完整周期样本、预测暂停、缺少已确认基准时区或没有有效范围时不得调度。恢复旧备份也必须先重新计算有效 snapshot，不能照搬其中的旧计划时刻。

`CycleReminderRule` 只有在用户开启 health 同步时才随该域同步；新设备或恢复备份后始终清空 `active_snapshot_id`，以本机有效健康事实和当前算法重新计算 snapshot 后再绑定。即使未来决定不同步 PredictionSnapshot，也不会出现跨设备悬空引用；设备级锁屏详情选择仍不随规则同步。

### 10.7 `HealthContentRevision`

- 内容 code、正文版本、来源。
- 审核人角色、审核日期、复审日期。
- 适用地区、禁用条件和状态。

健康提示必须能追溯到内容版本；免责声明不能替代审核和算法说明。

---

## 11. 同意、隐私选择与审计证据

### 11.1 `ConsentDefinition`

定义一个具体目的，而不是总括“同意隐私政策”：

- `purpose_code`：账号服务、core 同步、health 同步、媒体上传、情侣共享、营销、第三方健康导入、命理分析等。
- `data_categories`、`processing_actions`、`recipient_categories`。
- `required_or_optional`。
- `minimum_age_rule`、适用地区。
- `notice_revision_id`。

### 11.2 `ConsentEvidence`

追加且不可改写：

- `id`、`principal_id`、`consent_definition_id`。
- `decision`：`granted`、`denied`、`withdrawn`。
- `decided_at`、`effective_at`。
- `notice_revision`、界面语言、交互来源。
- `device_id`、适用 SyncScope。
- 监护人流程需要时的合规结果引用；不把证件原文放入普通业务数据。
- `supersedes_evidence_id`。

约束：

- 同意撤回不删除历史证据，但必须停止未来处理并触发对应停同步、撤共享或删除选择流程。
- `health`、媒体、情侣共享和营销不得依赖一个总开关代替单独同意。
- 同意记录不接受普通“最后写入优先”；以服务端接收的有效追加事件和地区规则判定当前状态。

### 11.3 `SecurityAuditEvent`

记录登录身份变更、设备撤销、账号合并、导出、注销、共享授权变更、数据包激活等高风险动作。

只保存必要操作者、动作、对象 ID、结果、时间和风险元数据，不保存事件正文、健康数据或完整认证秘密。审计日志与产品分析日志分离。

---

## 12. 共享空间、授权与内容所有权

### 12.1 `RelationshipSpace`

- `id`、`status`：`pending`、`active`、`unbinding`、`closed`、`blocked`。
- `created_by_user_id`、`created_at`、`closed_at`。
- `space_key_version`：若采用端到端或空间级加密时使用。
- `policy_revision`。

首版业务规则最多两名 active 成员；逻辑模型保留成员关联，不把 `user_a/user_b` 写死，以支持历史、邀请和安全状态。

### 12.2 `SpaceMember`

- `id`、`space_id`、`user_id`。
- `role`、`status`：`invited`、`active`、`left`、`removed`、`blocked`。
- `joined_at`、`left_at`。
- 当前权限 revision、设备密钥包引用（如适用）。

同一用户首版最多加入一个 active 主要伴侣空间。退出后不删除历史成员事实，但立即失去授权。

### 12.3 `SpaceInvite`

- `id`、`space_id`、发起 user。
- 一次性 token 的安全摘要，不保存可直接使用的明文 token。
- `expires_at`、`max_uses = 1`。
- `status`：`active`、`accepted`、`revoked`、`expired`。
- 接收前展示的共享范围 revision。

接受邀请需要登录和明确确认。解绑、拉黑或发起人撤销后，所有 active invite 立即失效。

### 12.4 `SharedResourceGrant`

把用户拥有的资源加入空间，只授予访问权：

- `id`、`space_id`。
- `resource_type`、`resource_id`。
- `owner_user_id`。
- `permission`：`view`、`comment`、`edit`。
- `granted_at`、`revoked_at`。
- `granted_by_user_id`、`consent_evidence_id`。
- `share_revision`。

强制规则：

- owner 永远是创建者，space 不是所有者。
- Cycle、CycleDailyLog、HealthState、精确出生时间与地点不得作为首版可授权资源类型。
- 对方编辑生成实体修订并记录 contributor，但不改变 owner。
- owner 撤销 grant 后对方立即失去在线访问；此前合法复制的个人副本按 lineage 独立存在。

### 12.5 `SharedCacheLease`

定义某台设备对共享资源离线缓存的短期读取资格：

- `id`、`space_id`、`resource_type`、`resource_id`。
- `device_id`、`member_id`、`grant_revision`。
- `issued_at`、`expires_at`、`revoked_at`。
- `wrapped_cache_key_ref`、`lease_policy_version`。

首个共享版本租约最长 24 小时。服务端撤权后不再续租；客户端在线收到撤权时立即销毁缓存密钥，离线到期且无法验证时保持缓存加密锁定。该机制不能删除用户此前合法导出或截图的副本。

### 12.6 `ResourceContribution`

- `resource_type`、`resource_id`、`entity_revision`。
- `contributor_user_id`、修改时间、修改字段摘要。

用于共同编辑历史和短期撤销。摘要不得在通知或分析中泄露敏感正文。

### 12.7 `PersonalCopyLineage`

- `source_resource_type/id`。
- `source_owner_user_id`。
- `copied_resource_type/id`、`copy_owner_user_id`。
- `copied_at`、授权依据。
- 媒体复制策略与原资源可访问状态。

副本有新 ID，之后不自动同步源内容。解绑清单依靠 grant 和 lineage 计算，不能靠猜测事件标题。

### 12.8 `BlockRelationship`

- blocking user、blocked user、时间、范围和状态。

拉黑立即关闭邀请、撤销共享会话并阻止新邀请。对方只获得必要的通用失败信息，不暴露拉黑原因。

---

## 13. 本地优先同步模型

### 13.1 同步原则

1. 核心写操作先提交当前 LocalDataContainer，再进入 outbox。
2. 登录只建立身份；只有 SyncScope 已授权且开启时才产生上传。
3. 每个操作有幂等 ID；网络重试不能重复创建实体。
4. 服务端 revision 是事实顺序，客户端 `updated_at` 不能单独决定冲突胜负。
5. 删除账本优先于旧 upsert；旧备份和长期离线设备不得复活数据。
6. health、media、shared_space 各自独立游标和权限。

### 13.2 `SyncScopeState`

- `container_id`、`principal_id`、`scope`。
- `enabled_local`、`consent_evidence_id`。
- `state`：`off`、`starting`、`active`、`paused`、`error`、`revoked`。
- `last_success_at`、`pending_operation_count`、`last_error_code`。
- `cursor_id`、`snapshot_generation`。

关闭同步后仍可本地写入，但不上传。云端副本保留或删除由单独操作和同意决定，不能由 `enabled=false` 隐式删除。

### 13.3 `OutboxOperation`

本地追加日志：

- `operation_id`。
- `container_id`、`principal_id`、`sync_scope`。
- `entity_type`、`entity_id`。
- `operation_type`：`create`、`update`、`delete`、`restore`、`grant`、`revoke`。
- `base_server_revision`、`local_entity_revision`。
- `payload_or_patch`；按安全方案加密。
- `created_at`、`attempt_count`、`next_attempt_at`。
- `state`：`pending`、`in_flight`、`acked`、`rejected`、`blocked_by_consent`。
- `idempotency_key = operation_id`。

outbox 项不得跨 LocalDataContainer 搬运；ContainerTransferPlan 需要生成有明确授权的新所有权操作。

### 13.4 `ServerChangeRevision`

服务端每次接受的业务变化形成：

- `server_revision`：在确定的用户/空间和 SyncScope 中单调递增。
- `operation_id`。
- `entity_type/id`、新 entity revision。
- `change_type`、发生时间。
- `actor_principal_id`、授权依据。
- 可返回载荷、补丁或 tombstone 引用。

不要求所有用户共享一个全局序号。客户端不得用墙钟时间替代 revision 排序。

### 13.5 `SyncCursor`

- `id`、`device_id`、`principal_id`、`sync_scope`。
- `last_server_revision`。
- `snapshot_generation`。
- `updated_at`、`expires_at`。

游标过期或 generation 不匹配时，客户端必须执行全量 rebootstrap，不能从本地旧状态继续增量上传。

### 13.6 `DeletionTombstone`

最小删除账本：

- `id`、`principal_id`、`sync_scope`。
- `entity_type`、`entity_id`。
- `deletion_server_revision`、`deletion_operation_id`。
- `deleted_at`、`purge_status`。
- `minimum_retention_until`、`eligible_for_compaction_at`。
- `snapshot_generation`。
- 可选 legal retention reason；不得保留实体正文。

关键约束：

- Tombstone 与 30 天用户回收站分离。
- 所有活跃设备都越过删除 revision 且旧游标失效前，不得删除反复活证据。
- 接收到 base revision 早于 tombstone 的 update 必须拒绝并返回 `ENTITY_DELETED`。
- 从备份恢复时先应用当前 snapshot 和 tombstone，再接受恢复数据。
- Tombstone 压缩后通过提升 snapshot generation 阻止旧设备继续使用过期游标。

### 13.7 `TrashEntry`

- 资源类型/ID、owner。
- 放入回收站时间、可恢复截止时间。
- 原位置和关联摘要。
- `state`：`recoverable`、`restored`、`expired`。

恢复会产生新的 restore operation；如果 Tombstone 已进入不可恢复阶段，只能从用户明确选择的备份导入为新 ID，不能撤销旧删除账本。

### 13.8 `ConflictRecord`

- entity、scope、相关 operation 和 revision。
- `conflict_type`：并发字段修改、删除对修改、重复候选、权限撤销等。
- 双方字段摘要或加密快照引用。
- `resolution`：服务端胜、客户端胜、字段合并、保留两份、用户决定。
- `resolved_at`、resolver、历史保留截止。

首版可对普通字段最后有效修订优先，但删除、所有权、Consent、订单和权限不能使用普通 LWW。冲突历史默认短期保留且遵守数据删除要求。

### 13.9 `SyncSnapshotManifest`

- `principal_id`、scope、`snapshot_generation`。
- 截止 server revision、生成时间、内容摘要。
- 分块清单、schema versions、tombstone watermark。

用于新设备和过期游标重建。快照不绕过当前同意和权限；health scope 未授权时不得下载其 manifest。

---

## 14. 备份、恢复、导出与导入

### 14.1 `BackupManifest`

- `id`、owner principal、`backup_scope_selection`。本地应用内备份使用独立、版本化的 `BackupDataCategory` 选择，不以是否开启云同步作为前提。
- `created_at`、`backup_type`：自动、用户手动、合并前恢复点。
- `schema_versions`、`time_data_version`、`snapshot_generation`。
- 加密方案版本、密钥包装引用、内容摘要。
- 分块和媒体清单。
- `retention_until`、`verified_restore_at`、`status`。

health 与普通数据必须能在清单中分域。本地应用内加密备份由用户在每次创建前独立勾选并确认敏感范围，即使 Alpha 没有账号或同步也可以包含用户主动选择的周期资料；时光里云备份才必须受对应 SyncScope 的有效同步同意约束。备份成功不等于可恢复；生产必须记录周期性恢复演练结果。

### 14.2 `LocalRestorePoint`

- `id`、`container_id`。
- 触发原因：账号合并、导入、大版本迁移等。
- 创建时间、到期时间、加密快照引用。
- `restore_state`。

LocalRestorePoint 不默认上传，过期时安全清除。

### 14.3 `ExportJob`

- `id`、requesting user、选择的 SyncScope 和日期范围。
- `format`：结构化 JSON、CSV、媒体包等。
- `health_export_confirmed`、`consent_evidence_id`。
- `password_protection_selected`、加密版本。
- `status`、创建/完成/过期时间。
- `manifest_id`、下载次数、下载 token 摘要。
- 二次验证证据和 SecurityAuditEvent。

导出默认不含登录凭据、密钥、内部风控、其他用户私人资源和已撤销 grant。下载链接短期有效、可撤销，临时文件到期清除。

### 14.4 `ExportManifest`

- 导出格式版本、产品版本。
- 每类实体数量、schema version、校验摘要。
- 时间口径、IANA zone、FT-TDP 版本。
- 排除项、媒体缺失项和错误清单。

它让用户和未来导入器知道日期如何解释，避免把 floating date 当 UTC。

### 14.5 `ImportJob`

- `id`、目标 container/principal。
- 输入 manifest、校验结果。
- 新增、更新、重复候选、冲突、跳过和不支持数量。
- 用户选择的处理策略。
- 恢复点 ID、状态、错误清单。
- ID 映射和 lineage 摘要。

导入先预览再提交；不得覆盖 Consent、订单、共享权限、服务端 Tombstone 和安全实体。外部导入项目默认生成新 ID，除非签名的时光里导出证明其原 ID 与 owner。

应用内加密备份跨 principal 恢复时遵守以下所有权规则：

- manifest 中的源 principal 只作来源证明，不能在目标设备上直接获得账号或共享权限。
- 只有能加密证明为同一云端 principal 的恢复才保留业务实体 ID；容器 ID 改为当前设备容器。
- 旧游客备份导入新游客、游客导入账号或不同账号之间导入时，为业务实体生成新 ID、把 owner 重绑定为目标 principal，并保存不可用于授权的 lineage 和持久化 import ID mapping；再次导入同一备份按该 mapping 去重。
- 跨 principal 只恢复源 principal 本人拥有的内容，以及备份创建时 grant 明确允许复制且已由用户主动生成的合法个人副本。仅查看、仅编辑或已撤销 grant 的对方内容、共享缓存和空间对象全部跳过，不能借恢复变成目标用户所有；邀请、成员、grant、离线租约、Consent、订单、会话、同步游标和 Tombstone 不随之恢复。
- 目标 principal、重绑定数量、将变为私人副本的数量必须在 dry-run 中展示；失败回滚不得改变源备份或目标原数据。

---

## 15. 媒体模型

### 15.1 `MediaAsset`

- 通用实体信封，SyncScope=`media`。
- `media_type`、MIME、字节大小、像素尺寸、时长。
- `content_digest`。
- `local_resource_ref`、`cloud_object_ref`；均为内部引用，不暴露供应商永久 URL。
- `encryption_version`、`key_ref`。
- `upload_state`、`download_state`。
- `exif_state`：`not_checked`、`contains_sensitive_metadata`、`stripped_for_share`。
- `original_filename` 可选且敏感。
- `purge_state`。

### 15.2 `MediaAttachment`

- `id`、`media_asset_id`。
- `resource_type/id`：Event、ImportantPerson、共享内容、报告等。
- `owner_user_id`、排序、说明文字。
- `shared_grant_id`（共享时）。

一个 MediaAsset 可被多个资源引用；删除一个附件不应在仍有合法引用时删除原 asset。引用计数只是投影，实际删除需权限与引用检查。

### 15.3 `MediaDerivative`

- 原 asset、用途：缩略图、压缩预览、分享图。
- 尺寸/编码配置版本、digest。
- EXIF 清理状态、生成时间和到期时间。

分享图必须是清理元数据后的 derivative。撤销共享后清除对方未固定保存的缓存；已合法导出的文件无法远程销毁，产品需预先提示。

### 15.4 媒体删除

- owner 删除 asset 时创建 TrashEntry 和 Tombstone。
- 云对象、CDN 缓存、缩略图、本地缓存和备份按各自保留策略追踪 purge 状态。
- 媒体上传失败不回滚 Event 文本写入；Attachment 可处于 pending 状态。
- 内容 digest 用于完整性和重复候选，不得用于跨用户推断相同私人照片。

---

## 16. 商品、订单与权益

### 16.1 `ProductDefinition`

- `id`、内部 product code。
- 类型：订阅、永久权益、单次报告、存储扩展。
- 平台商品映射、适用地区、上架状态。
- 权益模板 revision、展示内容 revision。

价格和货币以平台/渠道当次有效数据为准，不硬编码到历史 ProductDefinition。

### 16.2 `PurchaseTransaction`

- `id`、`user_id`、`product_definition_id`。
- `platform`、`environment`。
- `platform_transaction_ref_digest`、可选 original transaction ref digest。
- `status`：`pending_verification`、`verified`、`failed`、`refunded`、`revoked`、`expired`。
- 购买、验证、退款、撤销时间。
- 金额、货币、税务摘要（仅必要范围）。
- `verification_record_id`。

强制约束：

- 平台交易引用在同一平台与环境内幂等唯一。
- 客户端“购买成功”不能直接授予永久权益，必须经可信验证。
- 不保存银行卡号、安全码或支付密码。
- 交易事实按法定期限与业务内容隔离保存；账号注销不伪造删除依法需留存的交易事实。

### 16.3 `PurchaseVerificationRecord`

追加记录验证来源、响应摘要、签名/凭据引用、验证时间和结果。原始回执如需保留，应加密、限权并设置最短必要期限，不进入普通导出和日志。

### 16.4 `Entitlement`

- `id`、`user_id`、权益 code。
- `source_transaction_id` 或运营补偿依据。
- `starts_at`、`ends_at`；永久权益 ends_at 为空但受产品承诺约束。
- `status`：`active`、`grace_period`、`expired`、`revoked`。
- `quantity_limit`、`consumed_quantity`（适用时）。
- `entitlement_revision`。

会员过期不得删除用户 Event 或 Media。不可新增高级资源时仍需允许查看和导出已有内容，具体只读边界由权益模板定义。

### 16.5 `ReportPurchase` 与 `GeneratedReport`

- ReportPurchase 关联单次商品和 Entitlement。
- GeneratedReport 保存输入摘要、算法/内容版本、生成时间、可见期限和媒体引用。
- 命理报告不得直接读取 Cycle、CycleDailyLog 或 HealthState。
- 用户删除出生资料后，需明确选择是否同时删除报告；重新生成必须遵守原购买规则和当前数据同意。

---

## 17. 内容、分享与分析边界

### 17.1 `ContentRevision`

适用于节气说明、健康提示、通知模板、命理免责声明：

- content code、语言、地区、revision。
- 正文、来源、作者/审核角色。
- 生效和复审时间、状态。

天文时刻、日期规则与内容文案分开版本化，避免改一句文案重算日历。

### 17.2 `ShareArtifact`

MVP 只生成本地分享文件：

- `id`、owner、模板 revision。
- 来源资源及 entity revision 列表。
- 隐私选项：昵称、头像、具体日期、相伴天数、模糊日期。
- `media_derivative_id`、生成时间、自动清除时间。
- `contains_sensitive_fields` 扫描结果、EXIF 清理状态。

“已出生 9000 天”可能反推出生日，必须把相伴/生命天数视为可推断敏感信息并在预览说明。ShareArtifact 不创建永久公开链接。

### 17.3 分析事件不是业务实体副本

分析系统只接收预定义事件 code、粗粒度模块和非敏感结果，不发送 Event 标题、日期、备注、对象姓名、Cycle 字段、出生地点或完整 User ID。分析同意与业务同步同意分开。

---

## 18. 实体关系摘要

| 主体 | 关系 | 目标 | 关键规则 |
| --- | --- | --- | --- |
| User | 1 对多 | Identity | 同一外部身份只绑定一个有效 User |
| User | 1 对多 | Device / DeviceSession | 撤销会话不删除设备历史 |
| Principal | 1 对多 | Event / Cycle / Media | 每个内容只有一个 owner |
| LocalDataContainer | 1 对多 | 本地业务实体与 outbox | 查询与密钥严格隔离 |
| Event | 0 或 1 | LunarInputValue | 农历录入即使不重复也保留原始值 |
| Event | 0 或 1 | RecurrenceRule 当前 revision | 历史 revisions 保留 |
| Event + Rule | 1 对多派生 | Occurrence | 默认不作为普通事实保存 |
| Occurrence | 0 或 1 | OccurrenceOverride | 按稳定 key 绑定 |
| Event | 0 对多 | MilestoneRule | 派生未来里程碑 |
| Reminder | 恰好 1 | ReminderTarget 变体 | one-of 约束 |
| Cycle | 0 对多 | CycleDailyLog | 日志也可独立于 Cycle |
| Principal | 0 对多 | HealthState | 可重叠，按类型矩阵判断 |
| Principal | 0 或 1 | CyclePredictionPreference | 用户确认的健康预测基准时区事实 |
| CycleReminderRule | 0 或 1 本地派生 | CyclePredictionSnapshot | 新设备与恢复后重算再绑定 |
| RelationshipSpace | 最多 2 个 active（首版） | SpaceMember | 任一方可退出 |
| 用户资源 | 0 对多 | SharedResourceGrant | grant 不转移所有权 |
| MediaAsset | 1 对多 | MediaAttachment | 无合法引用后才可清除 |
| SyncScope | 1 对 1/多设备 | SyncCursor | 每域独立游标 |
| 删除操作 | 1 对 1 | DeletionTombstone | 与用户回收站分离 |
| PurchaseTransaction | 0 对多 | Entitlement | 验证后授予、退款可撤销 |

---

## 19. 跨实体强制约束

### 19.1 所有权与授权

1. 每个用户内容只有一个 owner principal。
2. space membership 不自动授予全部内容；必须存在 SharedResourceGrant。
3. owner、grant 和 Consent 变更不使用普通最后写入优先。
4. 任何读取必须同时通过主体、容器/租户、资源授权、SyncScope 同意和资源状态检查。
5. 用户不能删除对方拥有的私人副本。

### 19.2 时间语义

1. EventTimeValue 必须 one-of。
2. floating date 不保存假 UTC。
3. zoned datetime 必须有 IANA zone、解析 instant、tzdb 版本和消歧。
4. SolarTermOccurrence 的 UTC 只来自 active FT-TDP。
5. Occurrence、Milestone 和 Prediction 必须记录计算版本与输入 revisions。

### 19.3 健康数据

1. health SyncScope 默认关闭，需单独 ConsentEvidence。
2. health 数据不进入 RelationshipSpace、普通搜索、营销或命理输入。
3. 综合日历的周期叠加只影响本人读模型，不改变共享资源。
4. 删除健康事实必须使相关预测、通知、缓存、缩略投影和导出临时文件失效。
5. 健康通知正文默认中性；推送供应商只接收最小模板标识。

### 19.4 同步与删除

1. operation ID 幂等。
2. server revision 决定同步顺序，客户端墙钟不决定权威胜负。
3. tombstone 优先于更旧的 update。
4. 过期 cursor 必须 rebootstrap。
5. 备份恢复必须重放 tombstone 和当前权限。
6. TrashEntry 到期可清正文，但 Tombstone 生命周期由设备/快照安全线决定。

### 19.5 订单

1. 交易按平台、环境和外部交易摘要幂等。
2. 客户端不能直接写 verified、refunded 或永久 Entitlement。
3. 退款、撤销和订阅过期不删除基础用户数据。
4. 订单事实与健康、关系正文分区授权。

---

## 20. 派生数据与事实数据清单

| 数据 | 类型 | 是否同步 | 重建依据 |
| --- | --- | --- | --- |
| Event | 用户事实 | 是，按 scope | 用户输入与 revisions |
| RecurrenceRule | 用户规则事实 | 是 | 规则 revisions |
| Occurrence | 派生读模型 | 默认否 | Event + Rule + Override + 时间版本 |
| MilestoneOccurrence | 派生读模型 | 默认否 | Base Event + MilestoneRule |
| SolarTermOccurrence | 公共版本事实 | 作为 FT-TDP 分发 | active TimeDataPackage |
| HolidayOccurrence | 算法或官方事实 | 公共配置 | Rule revision / official config |
| Cycle / DailyLog / HealthState | 健康事实 | 仅 health 同意后 | 用户记录 |
| CyclePredictionSnapshot | 派生、可短期同步 | health scope 内可选 | 健康事实 revisions + 算法版本 |
| NotificationInstance | 运行记录 | 必要状态同步 | Reminder + Target + 调度版本 |
| Calendar month cells | 临时投影 | 否 | 各来源 occurrence 合并 |
| ShareArtifact | 本地派生媒体 | 默认否 | 来源 revisions + 模板 |
| Entitlement | 服务端权威投影 | 是，只读下发 | 已验证交易与权益规则 |

派生缓存不能成为删除、恢复或计费的唯一事实来源。

---

## 21. 删除生命周期

### 21.1 普通资源删除

1. 用户确认删除。
2. 本地事务中隐藏资源、取消 NotificationInstance、创建 TrashEntry 和 delete OutboxOperation。
3. 服务端接受后产生 ServerChangeRevision 与 DeletionTombstone，撤销相关 grants。
4. 回收期内 restore 产生新 operation；媒体和关联按清单恢复。
5. 回收期结束后清除正文和无引用媒体，Tombstone 继续保留到同步安全线。
6. 压缩 Tombstone 时提升 snapshot generation，使旧设备强制重建。

### 21.2 注销账号

1. User 进入 `deletion_pending`，立即停止新共享、撤销邀请和高风险会话。
2. 撤销期内业务数据保持锁定，仅允许取消注销和必要导出。
3. 到期后按 owner 清理本地/云端业务数据、密钥、媒体和备份；共享资源按所有权与副本规则逐类处理。
4. 法定订单与安全记录隔离保留最小必要信息。
5. 旧设备再次联网时通过 session generation、tombstone/snapshot generation 阻止上传。

### 21.3 关闭同步

关闭只是停止该 SyncScope 传输：

- 本地事实继续存在并可编辑。
- 云端副本不自动删除。
- 用户另选“删除云端副本”时创建范围明确的删除任务和审计证据。
- 重新开启前显示本地、云端记录数与冲突预览，health 再次确认。

---

## 22. 模型级验收场景

实现至少覆盖：

1. 游客创建 Event 后登录，但未批准 TransferPlan：账号云端和账号容器看不到游客 Event。
2. 用户只开启 core 同步：Cycle、CycleDailyLog、HealthState 和 health outbox 均不上传。
3. 退出 A 账号后进入游客模式：新的游客容器无法查询 A 的 Event、搜索索引、媒体和提醒。
4. Event 使用 floating date：切换显示时区后日期字段和 occurrence key 不变。
5. ZonedDateTime 遇 DST 重叠：保存 disambiguation 后跨设备解析出同一 instant。
6. 修改年度 Event 标题：Occurrence key 不变；仅修改 2026 一次时生成 Override。
7. 删除 Event 后离线旧设备上传旧 update：服务端以 Tombstone 拒绝，不复活记录。
8. cursor 过期设备恢复：先获取新 snapshot generation，再上传仍有效的新操作。
9. 从旧备份恢复已删除 Event：当前 Tombstone 再次将其移除。
10. owner 从共享空间撤销 Event：对方立即失去在线访问，但其此前合法个人副本保留新 ID 和 lineage。
11. 删除 Cycle：相关 PredictionSnapshot 失效，普通 Event 与关系空间不受影响。
12. 清明同日具有节气、文化节日和休息安排：公共数据保持三个事实，日历读模型合并展示。
13. 媒体上传失败：Event 已同步，Attachment 保持 pending，可独立重试。
14. 同一平台交易回执重放：只有一个 PurchaseTransaction 事实和一份有效权益效果。
15. 退款到达：Entitlement 撤销，但用户基础 Event、导出权和已有普通记录不删除。

---

## 23. Schema 演进原则

- 每个实体和规则载荷都有 schema version。
- 客户端声明可读写版本；服务端不得向旧客户端下发无法安全解释且会造成数据损坏的载荷。
- 升级采用可重复、可回滚或可从备份恢复的迁移。
- 时间语义迁移必须保留原值与转换决策，例如从旧 `event_date_time` 迁移时区分 floating、zoned 和 unknown，而不能一律当 UTC。
- 不能确定的旧数据进入 `migration_review_required`，在 UI 请求用户确认。
- 数据导出始终包含 schema、时区、FT-TDP 和算法版本。
- 删除字段前先保证所有支持客户端停止写入，并完成备份/导出兼容评审。

---

## 24. 开发前必须关闭的模型决策

以下不会改变逻辑模型，但会影响安全与实现；Public 已包含的能力必须在 Public 开发前冻结，按 G1 顺延的账号与同步事项最迟在 V1.1 对应能力开发前冻结：

1. 首次上线账号与云同步的版本采用服务端在严格控制下技术上可解密的应用层信封加密；仍需冻结 KMS、密钥域、break-glass、审计和轮换细节。未来端到端加密须另行立项并设计恢复密钥、设备加入和空间密钥轮换。
2. LocalDataContainer 使用设备绑定密钥并排除系统备份；仍需冻结具体密钥生命周期、应用内加密备份格式和卸载后的用户提示。
3. 各 SyncScope 的服务端分区、最大游标离线期、Tombstone 最小保留期和 snapshot generation 策略。
4. User 注销撤销期、TrashEntry 回收期、媒体/CDN/备份清除期限与法定交易留存期限。
5. 首发 18+ 准入的确认方式、已知未成年人的处置流程和地区法务证据；监护人授权流程不进入首发范围，未来如服务未成年人必须另行立项。
6. Cycle PredictionSnapshot 是否跨设备同步；无论选择哪项，健康事实与预测都必须使用独立同意。
7. RelationshipSpace 首版共同编辑权限、短期历史保留期限和个人副本媒体复制策略。
8. FT-TDP 签名格式、发布权限、完整年份包大小和离线携带范围。

这些项目未关闭前，可以开发 Alpha 的单容器本地 Event、基础 Reminder 和不上传的周期记录；不得对外承诺“安全云同步”“只有本人可见”“永不丢失”或完整多设备恢复。
