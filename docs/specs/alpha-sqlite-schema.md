# MVP Alpha SQLite 物理 Schema 设计稿

> 状态：开发实现基线（T0.2 真机验证前）
> 版本：v0.4
> 适用范围：MVP Alpha 本地优先移动端
> 权威依赖：`data-model.md`、`date-rules.md`、`technical-design.md`、`privacy.md`

## 1. 边界与存储拓扑

Alpha 使用**每个本地容器一个 SQLCipher 数据库文件**。数据库文件、WAL/journal、索引和临时文件都在同一个容器清理边界内。

```text
平台安全存储 / ContainerRegistry
  container_id -> db_file_ref + key_reference + lifecycle_state
                         |
                         v
                 一个 SQLCipher database
                 (container_meta + 业务表)
```

`ContainerRegistry` 不是业务 SQLite 表：它只保存打开容器所需的非正文元数据和 Keychain/Keystore 引用，不能保存原始数据库密钥、标题、日期或周期事实。其文件和安全存储项目同样必须排除 iCloud、Android 云备份和设备迁移。

逻辑模型中的 `LocalDataContainer` 在物理上拆为外部 `ContainerRegistry` 加数据库内 `container_meta`：后者保存业务 schema 版本和容器状态，但不重复保存 `key_reference`。恢复使用新临时数据库文件，校验和预览通过后才原子替换当前文件。

Alpha 不创建账号、服务端、云同步、关系共享、媒体、支付或商业化物理表。G1/G3/G4 后只能通过独立 migration 增加。ConsentDefinition 作为 D0 版本化定义（或随包配置）存在，业务库只追加 ConsentEvidence。

## 2. SQLite/SQLCipher 约定

### 2.1 连接初始化

每次打开数据库必须按顺序执行并记录非敏感结果码：

```sql
PRAGMA foreign_keys = ON;
PRAGMA recursive_triggers = ON;
PRAGMA journal_mode = WAL;
PRAGMA secure_delete = ON;
PRAGMA trusted_schema = OFF;
PRAGMA user_version;
```

SQLCipher 的 `cipher_integrity_check`、WAL 加密、密钥失效和 `quick_check` 必须在 T0.2 真机验证；不兼容的 pragma 由 adapter 记录替代方案，不能静默跳过安全检查。

### 2.2 类型与标识

- ID 使用客户端生成的不透明 `TEXT`（UUID/ULID）；不能编码日期、生日或用户序号。
- SQLite rowid 表的普通 `PRIMARY KEY` 不可靠地隐含 `NOT NULL`；全部主键列、复合唯一键列和必需外键列必须显式 `NOT NULL`，适合的纯关联/审计表优先使用 `WITHOUT ROWID`。迁移测试必须实际尝试插入 NULL，不能只检查建表 SQL 文本。
- UTC 时刻使用 canonical ISO-8601 `TEXT`，必须带 `Z`；公历日期使用 `YYYY-MM-DD`；当地时间使用 `HH:MM[:SS]`。
- 布尔为 `INTEGER NOT NULL CHECK (value IN (0, 1))`。
- 枚举为 `TEXT NOT NULL CHECK (...)`，不接受任意字符串。
- JSON 只保存版本化载荷，载荷必须带 `schema_version` 并在 repository 边界通过 Zod 校验。
- 所有事实实体包含 `entity_revision`、`schema_version`、`created_at`、`updated_at`；派生实体包含 `source_revision` 或 `input_revision_set_digest` 与 `engine_version`。
- 应用层长度限制（例如标题最大长度）由版本化输入 schema 定义；SQLite 只阻止空标题，不在物理层擅自冻结未评审的产品上限。

### 2.3 容器隔离与外键

每张业务表（容器元数据和只读 D0 参考表除外）包含 `container_id`。推荐使用复合主键和复合外键，使 SQLite 也能拒绝跨容器引用：

```sql
PRIMARY KEY (container_id, id)
FOREIGN KEY (container_id, parent_id)
  REFERENCES parent(container_id, id)
```

所有 repository 查询必须先绑定当前 `container_id`；禁止读全库后在 UI 过滤。所有写入必须在应用用例事务中带 operation ID 并校验 owner。

下文的简写字段表为了可读性可能把通用字段折叠掉，但实现不得省略它们：除 `schema_migration`、`container_meta`、外部注册元数据和只读 D0 参考表外，每张表都必须有 `container_id`；有实体身份的表还必须有 `id`、`entity_revision`、`schema_version`、`created_at`、`updated_at`、`last_operation_id`，以及适用时的 `owner_principal_id`、`created_by_device_id` 和 `data_classification`。独立派生表必须有 `source_revision` 或 `input_revision_set_digest`，以及明确的 `engine_version`；`cycle_prediction_input/sample` 这类不可变子审计表可通过复合 FK 继承父 snapshot 的版本，不重复一份可漂移字段。运行表至少保存 `operation_id`。若某表不适用，migration 契约必须逐表写出例外理由。

## 3. 基础表与 migration 元数据

### 3.1 `schema_migration`

```sql
CREATE TABLE schema_migration (
  version       INTEGER NOT NULL PRIMARY KEY CHECK (version > 0),
  name          TEXT NOT NULL,
  checksum      TEXT NOT NULL,
  applied_at    TEXT NOT NULL,
  duration_ms   INTEGER NOT NULL CHECK (duration_ms >= 0)
) WITHOUT ROWID;
```

`PRAGMA user_version` 与该表必须一致；迁移开始前校验前置版本，完成后校验表/索引/触发器清单。

### 3.2 `container_meta`

```sql
CREATE TABLE container_meta (
  container_id          TEXT NOT NULL PRIMARY KEY,
  singleton_key         INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK (singleton_key = 1),
  principal_type        TEXT NOT NULL CHECK (principal_type = 'local_guest'),
  principal_id          TEXT NOT NULL,
  lifecycle_state       TEXT NOT NULL CHECK (
    lifecycle_state IN ('active','locked','migration_pending',
                        'pending_local_deletion','destroyed')
  ),
  schema_version        INTEGER NOT NULL,
  local_revision        INTEGER NOT NULL DEFAULT 0 CHECK (local_revision >= 0),
  health_revision       INTEGER NOT NULL DEFAULT 0 CHECK (health_revision >= 0),
  created_at            TEXT NOT NULL,
  last_opened_at        TEXT
);
CREATE UNIQUE INDEX uq_container_principal
  ON container_meta(container_id, principal_id);
```

`key_reference` 只在外部 `ContainerRegistry` 中存在。每次打开、迁移恢复或原子替换前，adapter 必须在业务查询之前验证 `container_meta` 恰好一行、`singleton_key=1`，且该行 `container_id` 与外部 Registry 预期 ID 完全相同；0 行、多行或不匹配均 fail closed 并进入恢复流程。`singleton_key` 防止稳定状态出现多行，打开校验负责不能由行级约束表达的“至少一行”。销毁容器必须先使安全存储引用失效，再清理数据库、WAL、缓存、通知和临时文件。

### 3.3 本机偏好与审计

| 表 | 主要字段 | 约束 |
|---|---|---|
| `device_privacy_preference` | `container_id`、应用锁、任务预览遮罩、锁屏详情 | PK=`container_id`；不进入普通同步域 |
| `calendar_preference` | `container_id`、display_zone_id、week_start_day、filters_json、health_overlay_enabled | PK=`container_id`；周期叠加默认 0 且属于敏感偏好 |
| `notification_preference` | `container_id`、免打扰、频控、权限提示状态 | PK=`container_id`；时间带解释时区 |
| `security_audit_event` | `id`、action、result、object_id、created_at、metadata_json | 追加写；metadata 不得含业务正文或健康事实 |
| `consent_evidence` | `id`、container_id、principal_id、consent_definition_id/purpose_code、decision、decided_at/effective_at、notice_revision、ui_locale、interaction_source、device_id、sync_scope、application_version、region_code、data_scope_json、supersedes_evidence_id | 追加且不可改写；撤回写新的 `decision=withdrawn` 行，不更新旧行或使用可变 `withdrawn_at`；不得含正文；健康/生命精度/备份分类独立记录 |

### 3.4 `consent_evidence` 追加事件约束

ConsentEvidence 是通用实体信封的明确例外：它没有可变 `updated_at`/`entity_revision`，纠错与撤回只能追加新事件。D0 的 ConsentDefinition 与业务库分离，因此 repository 在写入前校验 definition、purpose 和 notice revision；库内至少执行以下形状、同主体 supersedes 和不可改写约束：

```sql
CREATE TABLE consent_evidence (
  container_id             TEXT NOT NULL,
  id                       TEXT NOT NULL,
  principal_id             TEXT NOT NULL,
  consent_definition_id    TEXT NOT NULL,
  purpose_code             TEXT NOT NULL,
  decision                 TEXT NOT NULL CHECK (
    decision IN ('granted','denied','withdrawn')
  ),
  decided_at               TEXT NOT NULL,
  effective_at             TEXT NOT NULL,
  notice_revision          TEXT NOT NULL,
  ui_locale                TEXT NOT NULL,
  interaction_source       TEXT NOT NULL,
  device_id                TEXT NOT NULL,
  sync_scope               TEXT CHECK (
    sync_scope IS NULL OR sync_scope IN ('core','life_precise','health','media')
  ),
  application_version      TEXT NOT NULL,
  region_code              TEXT NOT NULL,
  data_scope_json          TEXT NOT NULL,
  data_scope_schema_version INTEGER NOT NULL CHECK (data_scope_schema_version > 0),
  supersedes_evidence_id   TEXT,
  schema_version           INTEGER NOT NULL CHECK (schema_version > 0),
  last_operation_id        TEXT NOT NULL,
  created_at               TEXT NOT NULL,
  PRIMARY KEY (container_id, id),
  UNIQUE (container_id, id, principal_id, purpose_code),
  FOREIGN KEY (container_id, principal_id)
    REFERENCES container_meta(container_id, principal_id),
  FOREIGN KEY (
    container_id, supersedes_evidence_id, principal_id, purpose_code
  ) REFERENCES consent_evidence(
    container_id, id, principal_id, purpose_code
  ),
  CHECK (supersedes_evidence_id IS NULL OR supersedes_evidence_id <> id),
  CHECK (decision <> 'withdrawn' OR supersedes_evidence_id IS NOT NULL)
) WITHOUT ROWID;

CREATE TRIGGER consent_evidence_withdraws_grant
BEFORE INSERT ON consent_evidence
WHEN NEW.decision = 'withdrawn' AND NOT EXISTS (
  SELECT 1
  FROM consent_evidence AS prior
  WHERE prior.container_id = NEW.container_id
    AND prior.id = NEW.supersedes_evidence_id
    AND prior.principal_id = NEW.principal_id
    AND prior.purpose_code = NEW.purpose_code
    AND prior.decision = 'granted'
)
BEGIN
  SELECT RAISE(ABORT, 'withdrawal must supersede a grant');
END;

CREATE TRIGGER consent_evidence_no_replace
BEFORE INSERT ON consent_evidence
WHEN EXISTS (
  SELECT 1
  FROM consent_evidence AS existing
  WHERE existing.container_id = NEW.container_id
    AND existing.id = NEW.id
)
BEGIN
  SELECT RAISE(ABORT, 'consent evidence id already exists');
END;

CREATE TRIGGER consent_evidence_no_update
BEFORE UPDATE ON consent_evidence
BEGIN
  SELECT RAISE(ABORT, 'consent evidence is append-only');
END;

CREATE TRIGGER consent_evidence_no_delete
BEFORE DELETE ON consent_evidence
BEGIN
  SELECT RAISE(ABORT, 'consent evidence is append-only');
END;
```

`data_scope_json` 必须包含自身 schema version 并在 repository 边界解析；上表单独保留整数版本用于在解析前 fail closed。`consent_evidence_no_replace` 是拒绝同 ID 的 `INSERT OR REPLACE`、UPSERT 和其他冲突写法的主约束，`recursive_triggers=ON` 是纵深保护；两者都必须由 Migration 001 完成校验。除销毁整个本地容器外，不得绕过 trigger 逐行删除证据。

## 4. Alpha 用户事实表

### 4.1 人物、关系和地点

| 表 | Alpha 字段契约 |
|---|---|
| `important_person` | `id`、owner、display_name、relationship_label、status、primary_birthday_event_id、revision、timestamps；Alpha 不启用 V1.1 标签/自由备注 |
| `personal_relationship` | `id`、owner、important_person_id、type/custom_label、status、start_event_id、ended_on、is_primary_partner_relationship、revision |
| `place_reference` | `id`、owner、normalized_name、country_code、iana_zone_id、source_version、user_input_text；不保存不必要精确坐标 |

所有外键使用同一 `container_id` 复合引用。`Event` 删除不得级联删除 `ImportantPerson`。

### 4.2 `event`

以下 SQL 是约束契约而非执行顺序；实际 migration 必须先创建 event_time_value 和 recurrence_rule 及其复合唯一键，再创建 event。

```sql
CREATE TABLE event (
  container_id             TEXT NOT NULL,
  id                       TEXT NOT NULL,
  owner_principal_id       TEXT NOT NULL,
  type                     TEXT NOT NULL CHECK (
    type IN ('birthday','relationship_start','anniversary',
             'life_event','one_time','custom')
  ),
  title                    TEXT NOT NULL CHECK (length(title) > 0),
  note                     TEXT,
  time_kind                TEXT NOT NULL CHECK (
    time_kind IN ('floating_date','zoned_datetime','instant')
  ),
  time_value_id            TEXT NOT NULL,
  civil_anchor_zone_id     TEXT,
  important_person_id      TEXT,
  personal_relationship_id TEXT,
  birthday_subject_type    TEXT CHECK (birthday_subject_type IN ('self','important_person')),
  location_text            TEXT,
  place_id                 TEXT,
  importance                INTEGER NOT NULL DEFAULT 0,
  status                   TEXT NOT NULL CHECK (status IN ('active','archived','ended')),
  source                   TEXT NOT NULL CHECK (source IN ('manual','imported')),
  default_visibility       TEXT NOT NULL DEFAULT 'private' CHECK (default_visibility = 'private'),
  data_classification      TEXT NOT NULL CHECK (data_classification IN ('private','sensitive','life_precise')),
  active_rule_id           TEXT NOT NULL,
  entity_revision          INTEGER NOT NULL CHECK (entity_revision > 0),
  schema_version           INTEGER NOT NULL,
  created_by_device_id     TEXT NOT NULL,
  last_operation_id        TEXT NOT NULL,
  created_at               TEXT NOT NULL,
  updated_at               TEXT NOT NULL,
  PRIMARY KEY (container_id, id),
  UNIQUE (container_id, id, time_kind),
  UNIQUE (container_id, time_value_id),
  FOREIGN KEY (container_id, important_person_id)
    REFERENCES important_person(container_id, id),
  FOREIGN KEY (container_id, personal_relationship_id)
    REFERENCES personal_relationship(container_id, id),
  FOREIGN KEY (container_id, place_id)
    REFERENCES place_reference(container_id, id),
  FOREIGN KEY (container_id, owner_principal_id)
    REFERENCES container_meta(container_id, principal_id),
  FOREIGN KEY (container_id, time_value_id, time_kind)
    REFERENCES event_time_value(container_id, id, time_kind),
  FOREIGN KEY (container_id, active_rule_id, id)
    REFERENCES recurrence_rule(container_id, id, event_id)
    DEFERRABLE INITIALLY DEFERRED,
  CHECK (
    (time_kind = 'floating_date' AND civil_anchor_zone_id IS NOT NULL)
    OR time_kind <> 'floating_date'
  ),
  CHECK (
    birthday_subject_type IS NULL
    OR type = 'birthday'
  ),
  CHECK (
    type <> 'birthday' OR birthday_subject_type IS NOT NULL
  ),
  CHECK (
    (birthday_subject_type = 'self' AND important_person_id IS NULL)
    OR birthday_subject_type <> 'self'
  ),
  CHECK (
    (birthday_subject_type = 'important_person' AND important_person_id IS NOT NULL)
    OR birthday_subject_type <> 'important_person'
  )
);
```

`status` 不承担回收站和物理删除语义。普通内容使用 `trash_entry`；敏感资料可直接 purge。跨表约束由事务校验或 trigger 强制：`birthday_subject_type='self'` 且时间值含年份（zoned/instant，或 floating 的 `original_year_known=1`）时，`data_classification` 必须为 `life_precise`；只有用户明确创建的无年份 floating 月日副本才能进入普通事件分类，不能借 Event 绕过出生资料边界。标题、备注和地点不进入日志、分析或通知正文。

### 4.3 `event_time_value`

这是 one-of 联合类型。推荐将 `time_kind` 同时存于 Event 和值表，并用复合外键及 trigger 保证一致：

```sql
CREATE TABLE event_time_value (
  container_id              TEXT NOT NULL,
  id                        TEXT NOT NULL,
  time_kind                 TEXT NOT NULL CHECK (
    time_kind IN ('floating_date','zoned_datetime','instant')
  ),
  calendar_system           TEXT,
  local_date                TEXT,
  local_time                TEXT,
  zone_id                   TEXT,
  time_precision            TEXT NOT NULL CHECK (time_precision IN ('date','minute','second')),
  resolved_instant_utc      TEXT,
  tzdb_version_at_resolution TEXT,
  offset_at_resolution      TEXT,
  disambiguation            TEXT CHECK (
    disambiguation IS NULL OR
    disambiguation IN ('exact','shift_forward','earlier','later')
  ),
  instant_utc               TEXT,
  source_version            TEXT,
  original_year_known       INTEGER CHECK (original_year_known IN (0, 1)),
  local_month               INTEGER CHECK (local_month BETWEEN 1 AND 12),
  local_day                 INTEGER CHECK (local_day BETWEEN 1 AND 31),
  PRIMARY KEY (container_id, id),
  UNIQUE (container_id, id, time_kind),
  CHECK (
    (time_kind = 'floating_date'
      AND calendar_system IS NOT NULL
      AND calendar_system = 'gregorian'
      AND original_year_known IS NOT NULL
      AND ((original_year_known = 1 AND local_date IS NOT NULL
            AND local_month IS NULL AND local_day IS NULL)
        OR (original_year_known = 0 AND local_date IS NULL
            AND local_month IS NOT NULL AND local_day IS NOT NULL))
      AND local_time IS NULL
      AND zone_id IS NULL AND instant_utc IS NULL
      AND resolved_instant_utc IS NULL
      AND tzdb_version_at_resolution IS NULL
      AND offset_at_resolution IS NULL
      AND disambiguation IS NULL
      AND source_version IS NULL
      AND time_precision = 'date')
    OR
    (time_kind = 'zoned_datetime'
      AND calendar_system IS NULL
      AND local_date IS NOT NULL AND local_time IS NOT NULL
      AND zone_id IS NOT NULL AND resolved_instant_utc IS NOT NULL
      AND original_year_known IS NULL
      AND local_month IS NULL AND local_day IS NULL
      AND tzdb_version_at_resolution IS NOT NULL
      AND offset_at_resolution IS NOT NULL
      AND disambiguation IS NOT NULL
      AND instant_utc IS NULL
      AND source_version IS NULL
      AND time_precision IN ('minute','second'))
    OR
    (time_kind = 'instant'
      AND calendar_system IS NULL
      AND instant_utc IS NOT NULL AND local_date IS NULL
      AND local_time IS NULL AND resolved_instant_utc IS NULL
      AND zone_id IS NULL
      AND tzdb_version_at_resolution IS NULL
      AND offset_at_resolution IS NULL
      AND disambiguation IS NULL
      AND original_year_known IS NULL
      AND local_month IS NULL AND local_day IS NULL
      AND time_precision IN ('minute','second'))
  )
);
```

Event 的复合外键 (container_id, time_value_id, time_kind) 必须引用 event_time_value 的唯一键 (container_id, id, time_kind)；`UNIQUE (container_id, time_value_id)` 保证值对象最多由一个 Event 拥有，禁止两个 Event 共享可变值。adapter 需在迁移中先创建值表，再创建 Event 表，或在同一 migration 中暂时延迟外键校验。

`original_year_known=0` 是“只有月日”的明确物理表示，不得用 `0000-MM-DD` 等伪日期占位；该值只能用于需要月日的年度规则，不能计算周年数量或反推出出生年份。`BirthLocalTimeUnresolved` 不放入普通 Event 值表；它使用 `life_profile` 的版本化 birth payload，不得伪造 zone、offset、UTC 或 `00:00`。数据库 CHECK 只保证形状，Temporal/领域层负责真实日期、时区和 DST 合法性。

### 4.4 重复规则

采用稳定规则链 + 不可变 revision 两层物理模型：

| 表 | 关键字段 |
|---|---|
| `recurrence_rule` | `id`、`container_id`、`event_id`、`active_revision`、created_at；UNIQUE=`(container_id,id,event_id)` |
| `recurrence_rule_revision` | `id`、`rule_id`、`revision`、`schema_version`、`frequency_type`、结构化 payload、effective_from/until、supersedes、engine_version |

约束：每个 Event 从创建起都必须有一条稳定 rule chain；“不重复”由 revision 的 `frequency_type='none'` 表示，不用 `active_rule_id=NULL` 充当隐式规则。Event 与 Rule 的循环外键使用同一事务中的 deferred FK，并确保 active rule 确实归属该 Event。Alpha schema v1 只允许 `none` 和 `gregorian_yearly`；同一 Rule chain 的 revision 单调递增且不可复用；唯一键为 `(container_id, rule_id, revision)`。规则载荷不得是自由文本或任意 RFC RRULE。

### 4.5 `occurrence_override`

```text
id, container_id, event_id, rule_id, rule_revision,
occurrence_key, action, migration_state, created_at
```

Alpha/Public schema v1 的 `action` 只能是 `cancel`。`occurrence_key` 为 `once` 或目标年；不得因为取消某次 occurrence 创建 Event 删除记录。

### 4.6 `life_profile`

保存出生事实的版本化 union：

```text
id, container_id, owner_principal_id,
birth_payload_json, birth_payload_schema_version, birth_place_id,
life_day_basis_zone_id,
birthday_occurrence_policy,
entity_revision, schema_version, created_at, updated_at
```

`birth_payload_json` 只能是 BirthDateOnly、BirthLocalTimeUnresolved 或已解析 ZonedDateTimeValue，由 Zod + 领域层校验；不得同时存在第二份 birth date/time/zone/time_precision 事实列。`life_day_basis_zone_id` 是独立的、用户确认的生命自然日计时口径，不是出生 `zone_id` 的复制；三种 birth union 均使用它，未确认时按 `MISSING_TIMEZONE` 降级，绝不偷用 `displayZone`。`birthday_occurrence_policy` 只允许 `feb_28 | mar_01 | leap_year_only`，仅影响生日 occurrence/提醒；Alpha 日历年龄使用引擎固定的 `calendar_age_rollover_policy=feb_28`，不读取该列。每个 container 只保留一个当前 LifeProfile，物理上使用 `UNIQUE (container_id, owner_principal_id)`；历史修订由实体修订/审计记录保留，删除敏感资料时按永久删除流程清理。

### 4.7 `milestone_rule`

```text
id, container_id, owner_principal_id,
base_resource_type, base_event_id, base_life_profile_id,
milestone_type, target_value, unit, holiday_code,
year_rollover_policy, month_end_policy, enabled,
rule_revision, engine_version, created_at, updated_at
```

CHECK：`base_resource_type='event'` 时只能有 `base_event_id`；`'life_profile'` 时只能有 `base_life_profile_id`。`milestone_type='calendar_year_count'` 时 `year_rollover_policy` 必填且只允许 `feb_28 | mar_01`，其他类型必须为空；物理层不得接受 `leap_year_only`。逻辑模型的 `holiday_definition_id` 在 Alpha 物理层映射为 D0 中的稳定 `holiday_code`；跨数据库不能建 SQLite FK，因此 repository 必须校验 code、规则 revision 和 reference 数据版本，并把它们写入派生 occurrence。Alpha 的关系 `100/365/520/1000` 天使用 `nth_inclusive_day`；生命“第 10,000 天”同样使用该类型。

## 5. Alpha 周期健康表

### 5.1 `cycle`

```text
id, container_id, owner_principal_id,
start_date, end_date, start_certainty, end_certainty,
recording_basis_zone_id, status, exclusion_reason, source,
entity_revision, schema_version, created_at, updated_at
```

Alpha 业务表允许的持久状态为 open、completed、pending_confirmation、excluded_from_prediction；物理 CHECK 必须限制为这些值，并要求 end_date >= start_date（若存在）。逻辑模型的 `deleted` 不作为 Alpha 稳态软删除行：本地永久删除由 `deletion_record` 编排并 purge Cycle、revision 和派生数据。Cycle 必须有 `UNIQUE (container_id, id, entity_revision)`，供预测样本 pair 的复合外键引用；同一开始日只允许一条 `open/completed` 正式记录。重复或重叠输入可以先以多条 `pending_confirmation` 落库，待用户解决后再尝试转为正式状态；数据库不能在确认流程之前把第二条草稿拒绝。每个相邻可信开始日区间才算一个样本，不能按 Cycle 行数计算样本数。

Cycle 当前行更新时，旧 revision 不得被覆盖到无法复现。Alpha 同时维护不可变的 `cycle_revision` 历史表：

```text
container_id, cycle_id, entity_revision, start_date, end_date,
start_certainty, end_certainty, recording_basis_zone_id, status,
exclusion_reason, source, schema_version, created_at
PRIMARY KEY (container_id, cycle_id, entity_revision)
```

`cycle_prediction_input` 和 `cycle_prediction_sample` 的 revision 外键引用 `cycle_revision`，而不是只引用当前 `cycle` 行；健康数据永久删除时连同该历史表和所有快照审计一并 purge。

### 5.2 `health_state`

Alpha 只开放 `type='prediction_paused'`，其余结构化状态留待健康、隐私和合规评审。物理 CHECK 必须拒绝其他 type，并要求 prediction_effect=pause；若 end_date 存在，不得早于 start_date：

```text
id, container_id, owner_principal_id,
type, start_date, end_date, prediction_effect,
user_confirmed, entity_revision, schema_version,
created_at, updated_at
```

周期暂停不是某一条 Cycle 的字段；它是独立健康事实。每次写入、修改或删除 Cycle/HealthState/CyclePredictionPreference，必须在同一事务中递增 `container_meta.health_revision`；通知和重建任务的 `expected_source_revision` 比较该健康域 revision，而不是把全容器 `local_revision` 当作健康 revision。删除或修改这些事实会使预测快照和周期提醒失效。

### 5.3 `cycle_prediction_preference`

预测基准时区是独立的健康域用户事实，不属于 `calendar_preference`：

```text
cycle_prediction_preference:
  id, container_id, owner_principal_id, prediction_basis_zone_id,
  confirmation_source='user_confirmed', confirmed_at,
  entity_revision, schema_version, created_at, updated_at
  UNIQUE (container_id, owner_principal_id)

cycle_prediction_preference_revision:
  container_id, preference_id, entity_revision, owner_principal_id,
  prediction_basis_zone_id, confirmation_source, confirmed_at,
  schema_version, created_at
  PRIMARY KEY (container_id, preference_id, entity_revision)
  UNIQUE (container_id, preference_id, entity_revision,
          prediction_basis_zone_id)
```

所有主键、唯一键和 FK 列显式 `NOT NULL`，revision 表使用 `WITHOUT ROWID`。首次进入页面可把设备当前 IANA zone 预填到未保存表单，但只有用户确认后才插入当前行和 revision；没有行就是未确认，不创建隐式默认。修改时同一事务追加 revision、提升 `health_revision`、失效旧 snapshot、把旧未来通知置为 `cancel_pending` 并写重建 job。健康资料永久删除时当前行、revisions 和引用快照一并 purge。

### 5.4 `cycle_prediction_snapshot` 与输入审计

```text
id, container_id, owner_principal_id,
generated_at, as_of_instant, algorithm_version, content_guidance_version,
engine_version, tzdb_version, prediction_preference_id,
prediction_preference_revision, prediction_basis_zone_id,
input_revision_set_digest, predicted_start_range_from,
predicted_start_range_to, sample_count, confidence_level, valid_until,
superseded_by_id, status, explanation_code, schema_version, created_at, updated_at
```

物理 CHECK 必须限制 `confidence_level` 为 `insufficient`、`low`、`regular`，`status` 为 `valid`、`superseded`、`invalid`，且 `sample_count >= 0`。`insufficient` 时范围两端必须同时为空且 `explanation_code` 必填，Alpha v1 只允许 `prediction_paused`、`strategy_disabled`、`missing_prediction_basis_zone`、`insufficient_samples`；`low/regular` 时两端必须同时存在且 `from <= to`。三个 preference 字段必须全空或全有；存在时以 `(container_id, preference_id, revision, zone_id)` 复合 FK 引用不可变 preference revision，缺失时只允许 insufficient。由于原因优先级可能先返回 paused/disabled，preference 字段为空不要求 explanation 一定是 missing。`sample_count` 必须等于下方纳入的区间样本数，而不是 Cycle 行数；暂停或策略关闭时只能写空范围 `insufficient` 快照。永久删除直接物理清除，不保留带敏感日期的 `deleted` 行或长期 invalid 行。

`cycle_prediction_input` 保存每次快照涉及的单个 Cycle、revision、entity-level `included` 和 reason code，避免只留一个平均值而无法解释；from/to 角色只在 pair 表表达。另建 `cycle_prediction_sample` 保存相邻开始日之间的 pair，避免中间 Cycle 同时作为上一段的终点和下一段的起点时丢失关系：

```text
container_id, snapshot_id, sample_index,
from_cycle_id, from_cycle_revision, to_cycle_id, to_cycle_revision,
length_days, included, reason_code, schema_version, created_at
PRIMARY KEY (container_id, snapshot_id, sample_index)
UNIQUE (container_id, snapshot_id, from_cycle_id, from_cycle_revision,
        to_cycle_id, to_cycle_revision)
CHECK (included IN (0, 1))
CHECK ((included = 1 AND length_days IS NOT NULL AND length_days >= 1)
    OR (included = 0 AND reason_code IS NOT NULL))
FOREIGN KEY (container_id, snapshot_id)
  REFERENCES cycle_prediction_snapshot(container_id, id)
FOREIGN KEY (container_id, from_cycle_id, from_cycle_revision)
  REFERENCES cycle_revision(container_id, cycle_id, entity_revision)
FOREIGN KEY (container_id, to_cycle_id, to_cycle_revision)
  REFERENCES cycle_revision(container_id, cycle_id, entity_revision)
```

上述所有 PK、UNIQUE 和 FK 列均显式 `NOT NULL`；`length_days` 与 `reason_code` 按分支例外。`length_days` 对排除 pair 可为空或保留原始有符号差值；只有 `included=1` 才要求非空正数。显式 `IS NOT NULL` 是必需的，因为 SQLite 的 CHECK 表达式为 NULL 时不会拒绝行。这样重复/倒序 pair 可以保留审计理由而不会被正数约束吞掉。

`cycle_prediction_input` 的唯一键为 (container_id, snapshot_id, cycle_id, cycle_revision)，并以复合外键分别引用 snapshot 和 `cycle_revision`。`length_days` 必须由唯一日期领域实现计算，并等于 `day_index(to_start_date) - day_index(from_start_date)`；SQLite 只做正数/FK 形状保护，不复制日期算法。`cycle_prediction_sample` 的 `included=1` 行数必须等于 snapshot.sample_count；这是跨表不变量，由同一 Application 事务在提交前校验并由集成测试覆盖，不能伪装成 SQLite 行级 CHECK。开发期可只写审计输入和 insufficient 快照，不得写入未经签署的日期范围。

`superseded_by_id` 使用 `(container_id, superseded_by_id)` 复合自引用；不得跨容器指向快照。`active_snapshot_id` 则是设备级可清空派生引用，恢复后按当前事实重新绑定，不作为跨设备事实 FK。

### 5.5 `cycle_reminder_rule` 与 offsets

```text
cycle_reminder_rule:
  id, container_id, owner_principal_id, active_revision,
  active_snapshot_id, last_rescheduled_at, created_at
  UNIQUE (container_id, owner_principal_id)

cycle_reminder_rule_revision:
  container_id, rule_id, rule_revision, enabled,
  anchor_boundary='predicted_start_range_from', local_time,
  privacy_template='neutral', schema_version, created_at
  PRIMARY KEY (container_id, rule_id, rule_revision)

cycle_reminder_offset:
  container_id, rule_id, rule_revision, offset_days_before
  PRIMARY KEY (container_id, rule_id, rule_revision, offset_days_before)
  CHECK (offset_days_before >= 0)
  FOREIGN KEY (container_id, rule_id, rule_revision)
    REFERENCES cycle_reminder_rule_revision(container_id, rule_id, rule_revision)
```

Alpha 的 `anchor_boundary` 固定为 `predicted_start_range_from`。offset 集合去重且至少一个，`0` 表示范围起始日，正整数表示提前 N 个自然日；启用规则的“至少一个 offset”是跨表事务不变量。规则不存基准时区，调度 wall time 只读取有效 snapshot 的 `prediction_basis_zone_id`。没有有效范围、没有已确认基准时区、暂停或 insufficient 时不得调度。`active_snapshot_id` 是本机派生引用，恢复后必须清空并重新绑定。revision/offset 表的 PK/FK 列显式 `NOT NULL` 并使用 `WITHOUT ROWID`。

周期提醒不写入普通 `reminder` / `reminder_target` 的 health 变体；它由 `cycle_reminder_rule` 加 `notification_instance.source_kind='cycle_prediction'`、`source_id=snapshot_id`、`boundary_type='range_start'` 表示。这样既与普通提醒 one-of 隔离，又能按 snapshot revision 精确取消；`notification_instance` 必须对该 source kind 采用中性模板和 health 数据分类。去重键包含 `snapshot_id + range_start + rule_id + rule_revision + offset_days_before`，因此提前提醒与起始日提醒不会互相覆盖。

## 6. 派生表、视图和缓存

### 6.1 必须可重建的表

| 表 | 关键字段 | 说明 |
|---|---|---|
| `occurrence` | source/rule/revision/key、typed result、ordinal、source_revision、engine/tzdb/time_data versions、state | 规则展开缓存；唯一键为 source + rule + revision + key |
| `milestone_occurrence` | rule/revision/key、result、source_revision、engine_version、tzdb_version、time_data_version、state | 里程碑缓存；固定特殊日换包时可复现 |
| `cycle_prediction_snapshot` | 见上 | 只有签署策略产生的范围才是预测 |
| `cycle_prediction_input` | snapshot、cycle、revision、included/reason | 可解释输入审计 |
| `cycle_prediction_sample` | snapshot、稳定 pair 四元组、length、included/reason | 可解释区间样本审计 |

`calendar_month_projection`、`key_time_projection`、`life_milestone_projection` 和 `health_calendar_projection` 默认实现为 repository 查询或临时视图，不在 Alpha 预先物化表；只有性能基线证明必要时，才增加带 source revision 的缓存表。

### 6.2 occurrence 结果约束

Occurrence 的结果必须保存 `result_kind` 与对应 typed value：floating 只有 `result_date`，zoned 具有 `result_instant_utc + result_zone_id`，instant 只有 `result_instant_utc`。不得用一个 `display_date` 代替事实结果。

## 7. 提醒与持久化任务

| 表 | 关键字段与规则 |
|---|---|
| `reminder` | 普通事件/里程碑提醒意图、offset、anchor、zone policy、enabled、revision；不保存生成后的敏感正文 |
| `reminder_target` | one-of：event、event occurrence、milestone occurrence；health 目标不与普通 target 混用 |
| `notification_instance` | `source_kind/source_id`、target key、planned instant、anchor zone、dedupe key、state（含 `cancel_pending`）、platform id、failure code、source revision |
| `notification_job` | `id`、job_type（cancel/schedule/reconcile）、expected_source_revision、expected_rule_id + expected_rule_revision（周期 schedule 必填）、operation_id、dedupe_key、state、attempt_count、next_attempt_at、last_error_code |

平台通知调用不在 SQLite 事务中。`notification_instance` 的唯一键为 `(container_id, delivery_dedupe_key)`；旧快照先标记 `cancel_pending`，持久化 job 先取消旧平台通知，再允许新 schedule job 执行。周期 schedule job 的 `expected_source_revision` 冻结创建 snapshot 时的 `container_meta.health_revision`，`expected_rule_id + expected_rule_revision` 冻结创建任务时的规则身份及 `active_revision`；worker 开始和每次提交平台通知前必须同时校验两者并确认 `active_snapshot_id` 仍指向该有效 snapshot。任一不匹配分别记为 `STALE_SOURCE_REVISION` 或 `STALE_RULE_REVISION`，不得提交。cancel job 不使用这些 guard 阻止清理，必须按旧实例键幂等执行。

Migration 004 初建的普通通知 CHECK 不得使用无法演进的隐式默认。Migration 006 必须以表重建方式显式加入 `source_kind='cycle_prediction'`，并执行条件约束：该 source kind 只能引用同容器 snapshot、`boundary_type='range_start'`、`data_classification='health_sensitive'`、中性模板和 snapshot 的 basis zone；普通 source kind 不得使用 range_start。任何不满足条件的旧行都必须使迁移失败并回滚，不能关闭 foreign_keys 后继续。

## 8. 数据权利与运行表

| 表 | 作用 |
|---|---|
| `backup_job` | 创建/校验加密备份的状态、范围选择、错误码和取消状态 |
| `backup_manifest` | manifest 摘要、schema/engine 版本、实体计数、校验摘要；完整 manifest 仍在加密包内 |
| `local_restore_point` | 迁移/导入前的加密回滚点引用和状态 |
| `export_job` | JSON/CSV 导出范围、健康数据二次确认、临时文件生命周期 |
| `export_manifest` | 格式版本、实体计数、时间语义、排除项和校验摘要 |
| `import_job` | dry-run 数量、冲突/重复/跳过、恢复点、状态和错误清单 |
| `trash_entry` | 仅普通内容可恢复回收站；记录原位置、截止时间和状态 |
| `deletion_record` | 本地删除编排、清理阶段、结果码和重试；不保存可恢复正文 |

周期、精确出生资料和照片必须提供立即永久删除路径。删除全部本地数据通过销毁容器密钥使内容立即不可读，并继续清理事实、派生、通知、缓存、索引和临时文件；Alpha 不依赖同步 outbox 或服务端 tombstone。

## 9. 关键约束和索引

### 9.1 唯一约束

```text
event_time_value(container_id, id)
event(container_id, time_value_id)
recurrence_rule_revision(container_id, rule_id, revision)
occurrence(container_id, source_id, rule_id, rule_revision, occurrence_key)
occurrence_override(container_id, event_id, rule_id, rule_revision, occurrence_key)
milestone_occurrence(container_id, milestone_rule_id, rule_revision, occurrence_key)
cycle(container_id, start_date) WHERE status IN ('open','completed')
cycle_prediction_preference(container_id, owner_principal_id)
notification_instance(container_id, delivery_dedupe_key)
```

### 9.2 查询索引

```text
event(container_id, status, type, updated_at)
occurrence(container_id, occurrence_date)
reminder(container_id, enabled)
notification_instance(container_id, state, scheduled_instant_utc)
notification_job(container_id, state, next_attempt_at)
cycle(container_id, start_date)
cycle_prediction_snapshot(container_id, status, generated_at)
```

索引不得把正文复制到遥测；全文搜索若 Alpha 实施，必须单独加密、同容器存放并纳入删除测试。标签和 `event_tag` 属于 V1.1，不在 Alpha 创建。

## 10. Migration 计划

| 版本 | 内容 | 关键验收 |
|---|---|---|
| `001` | `schema_migration`、`container_meta`、本机偏好、追加式 ConsentEvidence 与审计 | SQLCipher 打开；Registry/meta 恰好一行且 ID 匹配；PK NULL、容器隔离、密钥引用不入库；同意证据禁止 update/delete/replace/upsert |
| `002` | 人物、关系、地点、EventTimeValue、空的 `recurrence_rule` 链表、Event | one-of、精度、复合 FK、事务；先建 rule 链表再建 Event 外键 |
| `003` | `recurrence_rule_revision`、OccurrenceOverride | Alpha schema v1、稳定 key、闰日向量 |
| `004` | Occurrence、普通事件提醒和通知 jobs | 幂等、取消、revision guard、平台失败可恢复；不创建 health target |
| `005` | LifeProfile、MilestoneRule、MilestoneOccurrence、生命节点提醒目标 | 未知时间不补零、基准时区、精度降级、base resource 复合 FK |
| `006` | Cycle、不可变 revisions、HealthState、CyclePredictionPreference、PredictionSnapshot/input/pair、CycleReminderRule/revisions/offsets，并重建 notification source/boundary CHECK | pending 重复可暂存、正式开始日唯一、pair NULL/样本门槛、基准时区缺失降级、健康门禁、多 offset 去重、删除、health_revision |
| `007` | 备份、恢复、导出、删除运行表 | dry-run、回滚、篡改/截断、清理 |

每个 migration 必须有前置版本校验、事务脚本、完成校验、杀进程恢复和空间不足测试；失败时容器锁定，不继续写入未知 schema。表定义中的外键依赖必须按上述顺序建立；SQLite 不支持直接追加复杂外键时，使用同一 migration 内的表重建和校验，不能依赖“稍后再加”的未执行约束。

## 11. D0 固定特殊日参考数据

Alpha 的固定公历特殊日不作为用户事实写入每个容器。以签名的只读 D0 `reference.db` 或随包版本化配置提供：

```text
holiday_definition(code, name, data_version, status)
holiday_rule_revision(holiday_code, revision, rule_type, payload_json, source, valid_from, valid_until)
reference_package_manifest(package_version, schema_version, checksum, signature_algorithm,
                           signature, signer_key_id, generated_at, valid_from, valid_until)
```

打开 D0 数据前必须验证 manifest、文件 checksum、签名和 schema/version；验证失败时禁用参考数据而不是继续读取。用户的 `MilestoneRule.holiday_code` 只引用稳定 code；实际 occurrence 按当前 reference 版本展开并记录 `holiday_rule_revision` 与 `time_data_version`。参考数据缺失或超范围时返回结构化错误，不猜固定日期。Alpha 不包含农历、法定调休和节气数据。

## 12. 必须通过的验证

1. iOS 17 真机 SQLCipher 构建、冷启动、解锁、WAL 加密和密钥失效。
2. `PRAGMA foreign_keys`、复合 FK、所有 PK/FK 的 NULL 拒绝和跨容器串读测试。
3. 事务、进程死亡、迁移失败、升级和空间不足测试。
4. 日期冻结向量 100% 通过；生命基准时区、年龄/闰日 occurrence 分离和周期状态专项用例通过。
5. 健康顾问签署前，预测只能产生空范围 insufficient 状态，功能开关保持关闭。
6. 加密备份创建、错误口令、篡改、截断、预览、恢复和失败回滚。
7. 删除后事实、派生、通知、缓存、索引和临时文件均不可读且不复活。

关闭 T0.2 后才进入 `T1.3` 容器与密钥管理和 `T1.4` 本地 schema/仓储/迁移实现。T0.4/ADR-005 只阻塞日期范围预测、预测提醒和对应放行；在其关闭前仍可实现 Cycle 事实、不可变 revision、样本审计与空范围 `insufficient` 状态。
