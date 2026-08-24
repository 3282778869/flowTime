(() => {
  'use strict';

  const icon = (name, className = '') => `<svg class="icon ${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

  const CONCEPTS = {
    rings: {
      index: 'A',
      name: '柔光时光簿',
      description: '先完整展开最近一件重要日期，再把后续事件收紧为轻量目录，让用户一眼得到答案，也能连续浏览。',
      motif: '焦点首条 · 轻量目录 · 连续白页',
      tradeoff: '推荐默认方案：首页不放名称搜索；完整计算只服务当前焦点，后续行以主倒数换取更好的扫读密度。',
      tone: '温和 / 清楚 / 私密',
      density: '紧凑但有呼吸感',
      typography: '系统无衬线',
      fit: 'Alpha 默认候选'
    },
    almanac: {
      index: 'B',
      name: '纸上手帐',
      description: '把日期像私人年鉴一样编排：温暖纸色、克制刻线与衬线数字，让每次记录都具有被认真保存的感觉。',
      motif: '纸面刻线 · 日期印记 · 章节节奏',
      tradeoff: '情感温度最高；需控制复古感，避免削弱备份、删除等严肃页面的可信度。',
      tone: '温暖 / 熟悉 / 纪念',
      density: '适中',
      typography: '衬线数字 + 无衬线正文',
      fit: '纪念场景优先'
    },
    coordinates: {
      index: 'C',
      name: '晨昏坐标',
      description: '用纵向时间坐标、精确网格与暖陶色焦点呈现计算依据，像一件可靠但不冰冷的私人时间仪器。',
      motif: '纵向坐标 · 精确刻度 · 强排版',
      tradeoff: '信息效率和工程落地最强；关怀与纪念场景需要依靠温和文案降低工具感。',
      tone: '理性 / 清晰 / 准确',
      density: '紧凑',
      typography: '无衬线 + 等宽数字',
      fit: '核心竖切优先'
    }
  };

  const CATEGORIES = [
    ['all', '全部'],
    ['global', '启动与全局'],
    ['time', '时光与事件'],
    ['reminder', '提醒'],
    ['life', '生命'],
    ['care', '关怀'],
    ['me', '我的'],
    ['data', '数据权利']
  ];

  const s = (id, title, category, summary, primary, route, states, template, extra = {}) => ({
    id, title, category, summary, primary, route, states, template, target: 'MVP Alpha', status: 'Design Ready · Synthetic fixture', notes: [], ...extra
  });

  const SCREENS = [
    s('G-01', '启动与容器检查', 'global', '安全打开本地加密容器，在内容出现前完成密钥、迁移与应用锁检查。', '自动检查并安全路由', 'launch/ContainerGateScreen', ['Initial', 'Checking', 'Migration', 'Locked', 'Error'], 'launch', { ft: 'FT-FND-001 · FT-FND-002', notes: ['启动阶段不闪现任何上次浏览的敏感内容。', '失败必须区分容器、密钥与迁移原因。'] }),
    s('G-02', '首次使用介绍', 'global', '解释产品的本地优先价值，并引导用户记录第一条重要日期。', '先记录一个重要日期', 'onboarding/IntroScreen', ['Content', 'Skip', 'Offline'], 'intro', { ft: 'FT-ACC-001 · FT-MOB-001', notes: ['首次启动不请求通知、照片、定位、日历或健康权限。', '跳过后进入空首页，不循环催促。'] }),
    s('G-03', '18+ 资格确认', 'global', '在邀请阶段完成最小年龄资格确认，并提供不符合条件的受限说明。', '确认年满 18 周岁', 'onboarding/AgeEligibilityScreen', ['Unconfirmed', 'Eligible', 'Restricted'], 'age', { ft: 'FT-ACC-001', status: 'Copy pending DEC-002', notes: ['确认机制仍待 G0 正式冻结。', '不得由出生资料静默替代独立资格确认。'] }),
    s('G-04', '应用锁验证', 'global', '在前台恢复、敏感深链或用户主动锁定后验证设备凭据。', '验证并继续', 'security/AppLockScreen', ['Waiting', 'Success', 'Cancelled', 'Failed', 'Unavailable'], 'lock', { ft: 'FT-FND-002', notes: ['验证前完全遮罩目标页面。', '取消与失败均停留在安全遮罩，不回退展示内容。'] }),
    s('G-05', '全局错误与恢复', 'global', '容器、迁移或密钥发生故障时，给出不破坏原数据的恢复路径。', '重试安全检查', 'recovery/GlobalRecoveryScreen', ['Container error', 'Migration error', 'Key unavailable', 'Read-only'], 'global-error', { ft: 'FT-FND-001 · FT-DATA-003', notes: ['错误文案说明影响范围与数据是否仍安全。', '恢复失败不能改变当前可用容器。'] }),

    s('T-01', '关键时间首页', 'time', '首页围绕“下一件是什么、还有多久”展开；名称搜索下沉到全部事件，避免低频工具挤占首屏。', '打开下一件事件', 'time/KeyTimeHomeScreen', ['Initial', 'Empty', 'Content', 'Partial', 'Error'], 'time-home', {
      ft: 'FT-MOB-001 · FT-CAL-001 · FT-EVT-004',
      notes: ['所有事件整行进入详情，箭头只补充可进入语义。', '首条双时间块始终带文字标签；普通行的完整计算进入详情。', '首页不出现名称搜索、人物目录、农历、聊天或健康信息。'],
      uxNotes: [
        ['先看内容，再决定操作', '标题、月历和添加放在同一视线层；用户进入首页就知道位置与两个核心动作。'],
        ['首页不承担名称搜索', 'Alpha 的首要任务是看近期日期；类型与提醒筛选足够，完整搜索下沉到“全部事件”。'],
        ['下一件事必须最先回答', '首条以“下一件”和左侧细标记建立焦点，不再用整行彩色渐变制造噪声。'],
        ['完整计算只给当前焦点', '淡紫说明已经，杏橙说明距离；两块都保留文字标签，不要求用户记颜色。'],
        ['后续日期一次多看几件', '普通行只显示日期、提醒和主倒数；完整正数进入详情，长名称也有足够空间。'],
        ['四个目的地保持稳定', '底栏沿用 FlowTime 的时光、生命、关怀、我的，不复制参考图的人物与对话结构。']
      ]
    }),
    s('T-02', '时光月历', 'time', '在稳定七列公历网格中查看事件分布、选中日期与筛选结果。', '选择日期', 'time/CalendarMonthScreen', ['Empty month', 'Content', 'Dense day', 'Filtered empty'], 'calendar', { ft: 'FT-CAL-001 · FT-CAL-002', notes: ['普通月历默认不显示周期叠加。', '今天、选中与有事件同时采用形状和文字语义。'] }),
    s('T-03', '当天详情', 'time', '展示选中日期的全部事件和可直接添加的上下文。', '打开事件', 'time/DayDetailScreen', ['Empty day', 'Single', 'Multiple', 'Partial'], 'day-detail', { ft: 'FT-CAL-001', notes: ['空日提供“在这一天添加”主操作。', '多事件时保留完整标题和类型。'] }),
    s('T-04', '事件列表与筛选结果', 'time', '以可扫描列表呈现全部重要日期或当前筛选结果。', '打开事件', 'time/EventListScreen', ['Empty', 'Filtered empty', 'Content', 'Loading', 'Error'], 'event-list', { ft: 'FT-EVT-001 · FT-CAL-002', notes: ['始终显示当前筛选与结果数量。', '筛选为空时提供清除条件。'] }),
    s('T-05', '搜索与筛选', 'time', '从全部事件或月历进入时可按名称、类型和提醒状态组合筛选；从首页进入时仅显示类型与提醒筛选。', '应用筛选', 'time/EventFilterSheet', ['Full search', 'Home filter-only', 'Active filters', 'No result', 'Invalid'], 'filter', { ft: 'FT-CAL-002', notes: ['T-01 来源必须隐藏名称搜索字段。', 'Sheet 关闭后焦点返回触发入口。', 'Alpha 不提供传统节日、农历或关系空间筛选。'] }),
    s('E-01', '创建事件', 'time', '按名称、类型、时间语义、重复与提醒建立一条本地事件。', '保存重要日期', 'events/EventCreateScreen', ['Pristine', 'Editing', 'Validation error', 'Saving', 'Failure'], 'event-form', { ft: 'FT-EVT-001 · FT-EVT-002', notes: ['仅日期与具体当地时间必须显式互斥。', '保存前预览下一次发生结果。'] }),
    s('E-02', '事件详情', 'time', '解释正倒数、周年、下一次发生和提醒状态，并提供编辑与隐私分享。', '管理提醒', 'events/EventDetailScreen', ['Content', 'No reminder', 'Schedule failed', 'Partial calculation'], 'event-detail', { ft: 'FT-EVT-003 · FT-EVT-004 · FT-REM-001', notes: ['不显示超出输入精度的小时或秒。', '通知失败不得回滚已保存事件。'] }),
    s('E-03', '编辑事件', 'time', '编辑事件事实并预览重算影响，失败时保留全部输入。', '保存修改', 'events/EventEditScreen', ['Pristine', 'Dirty', 'Validation error', 'Saving', 'Schedule partial'], 'event-edit', { ft: 'FT-EVT-001 · FT-REM-003', notes: ['标题必须明确为“编辑”，不得复用“添加”。', '未保存返回触发明确确认。'] }),
    s('E-04', '发生实例操作', 'time', '针对一个年度发生实例选择仅取消本次、编辑整组或删除整组。', '选择操作范围', 'events/OccurrenceActionSheet', ['Available', 'Stale instance', 'Danger confirm'], 'occurrence-sheet', { ft: 'FT-EVT-003', notes: ['Alpha 不出现“本次及以后”。', '破坏性操作与普通操作分区。'] }),
    s('E-05', '计算说明', 'time', '解释当前结果使用的日期语义、计入规则、时区和精度。', '关闭说明', 'events/CalculationExplainerSheet', ['Countdown', 'Anniversary', 'Milestone', 'Unavailable'], 'calculation-sheet', { ft: 'FT-EVT-004', notes: ['UI 只展示领域结果与依据，不重新计算。', '规则版本应可追溯但不干扰普通阅读。'] }),

    s('R-01', '提醒编辑', 'reminder', '为事件、生命节点或有效预测范围配置本地提醒规则。', '保存提醒', 'reminders/ReminderEditorScreen', ['Empty', 'Editing', 'Source stale', 'Saving', 'Schedule failed'], 'reminder-edit', { ft: 'FT-REM-001 · FT-CYC-006', notes: ['周期提醒只能锚定预计范围开始。', '来源失效时禁用保存并解释原因。'] }),
    s('R-02', '通知价值与权限预览', 'reminder', '在首次系统权限请求前展示真实提醒时间与中性锁屏文案。', '继续请求系统权限', 'reminders/PermissionPreviewScreen', ['Not asked', 'Allowed', 'Denied'], 'permission', { ft: 'FT-REM-002', notes: ['拒绝权限不阻塞事件或周期事实保存。', '不得承诺通知必达。'] }),
    s('R-03', '提醒排程与失败状态', 'reminder', '展示已计划、部分成功、系统限制与需要修复的真实状态。', '修复排程', 'reminders/ScheduleStatusScreen', ['Empty', 'Scheduled', 'Partial', 'Failed', 'System off', 'Rebuilding'], 'schedule-status', { ft: 'FT-REM-003', notes: ['失败状态必须持久呈现，不能只用 Toast。', '平台上限、拒绝与系统关闭需区分。'] }),
    s('R-04', '免打扰与锁屏偏好', 'reminder', '设置免打扰时间和默认隐私化锁屏正文。', '保存通知偏好', 'reminders/QuietHoursScreen', ['Default', 'Editing', 'Time error', 'Saved', 'Failure'], 'quiet-hours', { ft: 'FT-REM-002', notes: ['中性文案默认开启。', '开始/结束时间相同时给出字段级说明。'] }),

    s('L-01', '生命首页', 'life', '按用户提供的真实精度展示已出生自然日或精确时长与近期节点。', '查看生命计时', 'life/LifeHomeScreen', ['Empty', 'Date only', 'Precise', 'Timezone unresolved', 'Error'], 'life-home', { ft: 'FT-LIFE-001 · FT-LIFE-002', notes: ['未知出生时间绝不补 00:00。', '默认不展示死亡倒计时或焦虑文案。'] }),
    s('L-02', '出生资料编辑', 'life', '保存出生日期、可选时间及地点/时区，并诚实处理未知与未解析。', '保存出生资料', 'life/BirthProfileEditorScreen', ['Date only', 'Known time', 'Unresolved zone', 'Validation error'], 'birth-form', { ft: 'FT-LIFE-001', notes: ['出生日期必填，时间和地点/时区可选。', '时区未解析时只允许日期级结果。'] }),
    s('L-03', '生命计时详情', 'life', '展示自然日龄、合法精度下的时长和计算依据。', '查看人生节点', 'life/LifeDurationScreen', ['Date precision', 'Exact precision', 'Degraded', 'Locked'], 'life-detail', { ft: 'FT-LIFE-002', notes: ['精度标签持续可见。', '显示区切换不得改变已经冻结的出生事实。'] }),
    s('L-04', '人生节点列表', 'life', '浏览 10,000 天等节点并为有效节点设置提醒或生成隐私分享。', '选择人生节点', 'life/MilestoneListScreen', ['No profile', 'No upcoming', 'Content', 'Reminder status'], 'milestones', { ft: 'FT-LIFE-002', notes: ['节点与提醒使用统一日期引擎。', '列表不暗示寿命上限。'] }),
    s('L-05', '精度与时区说明', 'life', '解释仅日期、具体时间和时区未解析时系统分别能展示什么。', '关闭说明', 'life/PrecisionExplainerSheet', ['Unknown time', 'Exact time', 'Unresolved zone'], 'precision-sheet', { ft: 'FT-LIFE-001', notes: ['说明使用用户能理解的结果例子。', '不得用“系统自动猜测”隐藏精度缺口。'] }),

    s('C-01', '关怀未开启', 'care', '在不预填健康信息的情况下说明用途、隐私边界和能力限制。', '了解并开启关怀', 'care/CareIntroScreen', ['Not enabled', 'Age restricted', 'Cancelled'], 'care-intro', { ft: 'FT-CYC-001', notes: ['不要求性别身份、登录或同步。', '取消后保持未开启，不循环提示。'] }),
    s('C-02', '周期边界与隐私确认', 'care', '独立确认周期数据仅保存在本机以及 Alpha 的能力边界。', '确认并开启', 'care/CareConsentScreen', ['Unchecked', 'Enabled', 'Cancelled'], 'care-consent', { ft: 'FT-CYC-001', status: 'Copy pending health review', notes: ['同意不得与普通功能或未来同步捆绑。', '确认前主按钮保持禁用并说明原因。'] }),
    s('C-03', '关怀首页与周期月历', 'care', '显示经期事实；只有健康门禁通过后才显示下次经期开始范围。', '记录本次经期', 'care/CareCalendarScreen', ['No record', 'Strategy off', 'Missing zone', 'Insufficient', 'Low confidence', 'Regular', 'Paused', 'Rebuilding'], 'care-home', { ft: 'FT-CYC-001 · FT-CYC-002', status: 'Default fixture: strategy disabled', notes: ['默认演示态遵循当前 ADR-005 未签署事实。', 'Alpha 禁止卵泡期、易孕窗口、预测排卵与黄体期。'] }),
    s('C-04', '周期记录编辑', 'care', '只记录开始日、可选结束日、误记与暂停，不诱导采集额外健康事实。', '保存周期记录', 'care/CycleRecordEditorScreen', ['Editing', 'Validation error', 'Overlap confirm', 'Saving', 'Delete confirm'], 'cycle-form', { ft: 'FT-CYC-001', notes: ['Alpha 不采集症状、情绪、用药或性行为。', '删除时说明旧预测和相关提醒立即失效。'] }),
    s('C-05', '周期历史', 'care', '回顾用户确认的周期事实、待确认记录与已排除记录。', '打开周期记录', 'care/CycleHistoryScreen', ['Empty', 'Content', 'Pending', 'Excluded', 'Delete failed'], 'cycle-history', { ft: 'FT-CYC-001', notes: ['事实状态不能只靠颜色表达。', '重复开始日不得静默合并。'] }),
    s('C-06', '预测详情', 'care', '在门禁通过且预测有效时，解释下次经期开始范围、可信度、样本数和更新时间。', '设置范围提醒', 'care/PredictionDetailScreen', ['Low confidence', 'Regular', 'Snapshot stale', 'Locked'], 'prediction-detail', { ft: 'FT-CYC-002 · FT-CYC-006', status: 'Gated by unsigned ADR-005', notes: ['只展示范围，不表达确定日期。', '固定显示“不能用于避孕、诊断或治疗”。'] }),
    s('C-07', '无可用预测', 'care', '按唯一真实原因提供恢复操作，而不是把所有空范围写成数据不足。', '按原因恢复', 'care/PredictionUnavailableScreen', ['Paused', 'Strategy off', 'Missing zone', 'Insufficient'], 'prediction-empty', { ft: 'FT-CYC-002', notes: ['原因优先级：暂停 → 策略关闭 → 缺时区 → 样本不足。', '无有效范围时不出现提醒入口。'] }),
    s('C-08', '周期隐私显示设置', 'care', '控制当前设备的周期叠加、后台遮罩与中性锁屏文案。', '保存隐私设置', 'care/CarePrivacyScreen', ['Default off', 'Preview', 'Enabled', 'Failure'], 'care-privacy', { ft: 'FT-FND-002 · FT-CYC-001', notes: ['周期叠加每设备默认关闭。', '设置不进入普通同步域。'] }),
    s('C-09', '周期预测设置', 'care', '确认独立预测基准时区，并暂停、恢复或重新建立预测。', '确认预测设置', 'care/PredictionSettingsScreen', ['Missing zone', 'Confirmed', 'Zone changed', 'Paused', 'Strategy off'], 'prediction-settings', { ft: 'FT-CYC-002 · FT-CYC-006', notes: ['不能偷用显示时区或设备当前时区兜底。', '时区变化使旧预测与未来提醒失效。'] }),

    s('M-01', '我的', 'me', '展示本机空间状态，并进入通知、隐私、数据权利与支持。', '选择设置类别', 'settings/SettingsHomeScreen', ['Local guest', 'Restricted', 'Content'], 'settings-home', { ft: 'FT-ACC-001 · FT-FND-002', notes: ['Alpha 不显示登录、同步或云备份空入口。', '持续说明数据只保存在本机的风险。'] }),
    s('M-02', '通知设置', 'me', '聚合系统权限、各模块提醒与失败状态，并进入排程修复。', '管理提醒状态', 'settings/NotificationSettingsScreen', ['Not asked', 'Allowed', 'Denied', 'System off', 'Partial'], 'notification-settings', { ft: 'FT-REM-002 · FT-REM-003', notes: ['显示系统真实权限，不维护影子开关。', '模块开关不能掩盖排程失败。'] }),
    s('M-03', '隐私与应用锁', 'me', '管理应用锁、任务预览遮罩和敏感页面保护。', '保存隐私偏好', 'settings/PrivacySecurityScreen', ['Lock off', 'Lock on', 'Unavailable', 'Saving failed'], 'privacy-settings', { ft: 'FT-FND-002', notes: ['生物识别只门控访问，不作为密钥材料。', '敏感页面进入后台立即遮罩。'] }),
    s('M-04', '数据与备份', 'me', '把可读导出、加密备份、恢复和永久删除作为四条独立路径。', '选择数据操作', 'data/DataHubScreen', ['Counts loading', 'Content', 'Job running', 'Error'], 'data-hub', { ft: 'FT-DATA-001 · FT-DATA-002 · FT-DATA-003', notes: ['可读导出不等于备份。', '系统备份与设备迁移不能恢复业务数据。'] }),
    s('M-05', '关于、协议与反馈', 'me', '展示版本、Alpha 说明、隐私边界与可用反馈渠道。', '提交反馈', 'settings/AboutFeedbackScreen', ['Content', 'Offline feedback', 'Send failure'], 'about', { ft: 'FT-ACC-001 · FT-OPS-001', notes: ['反馈不得默认附带业务正文或精确日期。', 'Alpha 数据处理说明需在邀请前冻结。'] }),

    s('S-01', '分享隐私预览', 'data', '在调用系统分享前预览最终图片与默认隐藏的敏感信息。', '确认并系统分享', 'sharing/SharePrivacyPreviewScreen', ['Default redacted', 'Custom', 'Exact risk', 'Generating', 'Failure'], 'share', { ft: 'FT-SHR-001', notes: ['默认隐藏完整日期、地点、备注和周期。', '结果只在本地生成，取消或完成后清理临时文件。'] }),
    s('D-01', '导出范围选择', 'data', '选择可读 JSON/CSV 的数据范围，生命和周期默认不选。', '继续生成导出', 'data/ExportScopeScreen', ['No data', 'Default', 'Sensitive selected'], 'export-scope', { ft: 'FT-DATA-001', notes: ['产品文案明确“可读导出不能完整恢复”。', '敏感分类需要独立确认。'] }),
    s('D-02', '敏感数据确认', 'data', '重新确认将生命或周期资料放入可读导出的风险。', '认证并确认', 'data/ExportSensitiveConfirmScreen', ['Unchecked', 'Authenticating', 'Cancelled', 'Failed'], 'sensitive-confirm', { ft: 'FT-DATA-001', notes: ['D3 数据默认进入加密归档。', '取消认证返回修改范围，不丢选择。'] }),
    s('D-03', '导出进度与结果', 'data', '生成、保存并清理可读导出临时文件，持续说明它不是备份。', '保存导出文件', 'data/ExportProgressScreen', ['Running', 'Cancelled', 'Success', 'Failure'], 'export-progress', { ft: 'FT-DATA-001', notes: ['失败和取消都必须清理临时文件。', '系统分享后数据脱离本应用控制。'] }),
    s('B-01', '备份范围选择', 'data', '选择加密备份包含的事实范围，生命和周期默认不选。', '继续设置备份口令', 'backup/BackupScopeScreen', ['No data', 'Default', 'Sensitive selected'], 'backup-scope', { ft: 'FT-DATA-003', notes: ['Alpha 不显示照片范围占位。', '备份与同步完全独立。'] }),
    s('B-02', '备份认证与口令', 'data', '通过设备认证并设置只由用户掌握的备份口令。', '验证并创建备份', 'backup/BackupCredentialScreen', ['Authenticating', 'Weak password', 'Mismatch', 'Ready'], 'backup-password', { ft: 'FT-DATA-003', status: 'Final copy pending T0.2 UX validation', notes: ['明确口令丢失无法由平台找回。', '允许粘贴并提供可见性控制。'] }),
    s('B-03', '备份进度与结果', 'data', '生成版本化加密包，完成完整性校验后交给用户保存。', '保存备份文件', 'backup/BackupProgressScreen', ['Running', 'Cancelled', 'Low space', 'Success', 'Failure'], 'backup-progress', { ft: 'FT-DATA-003', notes: ['成功状态展示版本、范围与校验结果。', '失败不得留下明文或半成品。'] }),
    s('B-04', '选择备份文件', 'data', '从系统文件选择器或文件深链接收 FlowTime 加密备份。', '选择并初检文件', 'backup/BackupFilePickerScreen', ['Empty', 'Permission failure', 'Unsupported', 'Selected'], 'backup-file', { ft: 'FT-DATA-003', notes: ['选择前不改变当前容器。', '拒绝任意 JSON/CSV 进入完整恢复路径。'] }),
    s('B-05', '恢复校验与预览', 'data', '认证备份、校验 schema 与完整性，并预览新增、重复、冲突和跳过。', '确认恢复', 'backup/RestorePreviewScreen', ['Checking', 'Wrong password', 'Tampered', 'Incompatible', 'Valid'], 'restore-preview', { ft: 'FT-DATA-003', notes: ['任何写入前完成错误口令、篡改和版本校验。', 'dry-run 数量与恢复后结果可核对。'] }),
    s('B-06', '恢复进度与结果', 'data', '导入临时容器并原子切换；失败时回滚并保持原容器可用。', '完成并回到时光', 'backup/RestoreProgressScreen', ['Running', 'Rebuilding', 'Success', 'Rollback', 'Failure'], 'restore-progress', { ft: 'FT-DATA-003', notes: ['成功后重建日历、预测和通知。', '不恢复已经过期的计划时间。'] }),
    s('Z-01', '删除范围选择', 'data', '选择普通内容、生命资料、周期资料或全部本机数据的清理范围。', '查看删除影响', 'data/DeleteScopeScreen', ['Empty', 'Counts loading', 'Selected', 'Error'], 'delete-scope', { ft: 'FT-DATA-002', notes: ['周期与精确出生资料显著提供立即永久删除。', '普通内容回收与永久删除清楚区分。'] }),
    s('Z-02', '删除影响确认', 'data', '明确列出事实、派生数据、提醒、缓存、临时文件和密钥引用的影响。', '永久删除', 'data/DeleteConfirmScreen', ['Impact preview', 'Confirm word', 'Running', 'Success', 'Partial failure'], 'delete-confirm', { ft: 'FT-DATA-002', notes: ['删除全部必须输入确认词。', '部分清理失败展示真实状态和重试入口。'] })
  ];

  const CATEGORY_LABEL = Object.fromEntries(CATEGORIES);
  const ROOT_TABS = new Map([['T-01', 'time'], ['L-01', 'life'], ['C-01', 'care'], ['C-03', 'care'], ['M-01', 'me']]);
  const SCREEN_BY_ID = new Map(SCREENS.map(screen => [screen.id, screen]));

  const backHeader = (title, action = '') => `
    <header class="phone-header">
      <span class="icon-button" aria-hidden="true">${icon('back')}</span>
      <h3>${title}</h3>
      ${action || '<span></span>'}
    </header>`;

  const rootHeader = (title, actionIcon = 'plus') => `
    <header class="phone-header root">
      <h3>${title}</h3>
      <span class="icon-button" aria-hidden="true">${icon(actionIcon)}</span>
    </header>`;

  const actionText = (text) => `<span class="header-action">${text}</span>`;
  const btn = (text, variant = '', iconName = '') => `<span class="button ${variant}">${iconName ? icon(iconName) : ''}${text}</span>`;
  const notice = (title, copy, type = '') => `<div class="notice ${type}">${icon(type === 'is-danger' ? 'alert' : type === 'is-warning' ? 'alert' : type === 'is-sensitive' ? 'shield' : 'info')}<div><strong>${title}</strong><span>${copy}</span></div></div>`;
  const field = (label, value, help = '', state = '') => `<label class="field-group"><span class="field-label">${label}${help ? `<span>${help}</span>` : ''}</span><span class="field-control ${state}">${value}</span>${state ? '<span class="field-error">请检查此项后再保存</span>' : ''}</label>`;
  const check = (title, copy = '', checked = true) => `<div class="check-row"><span class="check-box ${checked ? 'is-checked' : ''}">${checked ? icon('check') : ''}</span><div class="check-copy"><strong>${title}</strong>${copy ? `<span>${copy}</span>` : ''}</div></div>`;
  const setting = (title, copy = '', startIcon = 'arrow', end = 'arrow') => `<div class="settings-row">${icon(startIcon)}<div class="setting-copy"><strong>${title}</strong>${copy ? `<span>${copy}</span>` : ''}</div>${end === 'switch-on' ? '<span class="switch is-on" aria-hidden="true"></span>' : end === 'switch-off' ? '<span class="switch" aria-hidden="true"></span>' : icon(end)}</div>`;

  function phoneTabs(active) {
    const items = [
      ['time', 'calendar', '时光'],
      ['life', 'leaf', '生命'],
      ['care', 'heart', '关怀'],
      ['me', 'user', '我的']
    ];
    return `<nav class="phone-tabs" aria-label="底部导航预览">${active === 'time' ? '<span class="prototype-anchor anchor-6" aria-hidden="true">6</span>' : ''}${items.map(([key, iconName, label]) => `<span class="phone-tab ${active === key ? 'is-active' : ''}" data-preview-tab="${key}">${icon(iconName)}<span>${label}</span></span>`).join('')}</nav>`;
  }

  function calendarMarkup({ care = false } = {}) {
    const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
    const days = [27, 28, 29, 30, 31, ...Array.from({ length: 31 }, (_, i) => i + 1), 1, 2];
    return `
      <div class="calendar-head"><span>${icon('back')}</span><strong>2026 年 8 月</strong><span style="transform:rotate(180deg)">${icon('back')}</span></div>
      <div class="calendar-grid" aria-hidden="true">
        ${weekdays.map(day => `<span class="calendar-cell is-weekday">${day}</span>`).join('')}
        ${days.map((day, index) => {
          const dim = index < 5 || index > 35;
          const classes = ['calendar-cell'];
          if (dim) classes.push('is-dim');
          if (!dim && day === 16) classes.push('is-today');
          if (!dim && [6, 16, 28].includes(day) && !care) classes.push('has-event');
          if (!dim && day === 22 && !care) classes.push('is-selected');
          if (!dim && care && day >= 2 && day <= 6) classes.push('cycle-fact');
          return `<span class="${classes.join(' ')}"><span>${day}</span></span>`;
        }).join('')}
      </div>`;
  }

  function eventRows() {
    return `<div class="event-list">
      <div class="event-row"><div class="date-block"><span>八月</span><strong>28</strong></div><div class="event-copy"><strong>我们在一起</strong><span>每年重复 · 提前 3 天提醒</span></div><b class="delta">12 天</b></div>
      <div class="event-row"><div class="date-block"><span>九月</span><strong>06</strong></div><div class="event-copy"><strong>妈妈的生日</strong><span>仅日期 · 每年重复</span></div><b class="delta">21 天</b></div>
      <div class="event-row"><div class="date-block"><span>十月</span><strong>01</strong></div><div class="event-copy"><strong>第一次旅行</strong><span>2024 年 10 月 1 日</span></div><b class="delta">46 天</b></div>
    </div>`;
  }

  function keyTimeRows(limit = 4, includeLife = false) {
    const rows = [
      { iconName: 'heart', type: 'is-love', title: '我们在一起', kind: '纪念日', date: '2023-08-28', displayDate: '8 月 28 日', meta: '始于 2023 年 · 每年重复 · 已设提醒', elapsed: '1,084', upcomingLabel: '距离周年', upcoming: '12' },
      { iconName: 'cake', type: 'is-birthday', title: '妈妈的生日', kind: '生日', date: '1968-09-06', displayDate: '9 月 6 日', meta: '每年重复 · 当天 09:00 提醒', upcoming: '21' },
      { iconName: 'house', type: 'is-home', title: '搬进新家的那天', kind: '重要日期', date: '2022-09-30', displayDate: '9 月 30 日', meta: '每年重复 · 未设置提醒', upcoming: '45' },
      { iconName: 'map', type: 'is-travel', title: '第一次旅行', kind: '纪念日', date: '2024-10-01', displayDate: '10 月 1 日', meta: '每年重复 · 未设置提醒', upcoming: '46' }
    ];

    const eventMarkup = rows.slice(0, limit).map((row, index) => index === 0 ? `<div class="memory-row is-featured">
      <span class="memory-row-head"><span class="memory-identity"><span class="memory-mark ${row.type}">${icon(row.iconName)}</span><span class="memory-title"><strong>${row.title}</strong><span class="memory-nearest">下一件</span></span></span><span class="memory-kind">${row.kind}${icon('arrow')}</span></span>
      <span class="memory-date"><time datetime="${row.date}">${row.displayDate}</time><small>${row.meta}</small></span>
      <span class="memory-metrics"><span class="time-chip is-elapsed is-long"><span>已经相伴</span><strong>${row.elapsed}</strong><small>天</small></span><span class="time-chip is-upcoming"><span>${row.upcomingLabel}</span><strong>${row.upcoming}</strong><small>天</small></span><span class="prototype-anchor anchor-4" aria-hidden="true">4</span></span>
      <span class="prototype-anchor anchor-3" aria-hidden="true">3</span>
    </div>` : `<div class="memory-row is-compact">
      <span class="memory-row-head"><span class="memory-identity"><span class="memory-mark ${row.type}">${icon(row.iconName)}</span><span class="memory-title"><strong>${row.title}</strong></span></span><span class="memory-kind">${row.kind}${icon('arrow')}</span></span>
      <span class="memory-date"><time datetime="${row.date}">${row.displayDate}</time><small>${row.meta}</small></span>
      <span class="compact-countdown"><span>还有</span><strong>${row.upcoming}</strong><small>天</small>${index === 1 ? '<span class="prototype-anchor anchor-5" aria-hidden="true">5</span>' : ''}</span>
    </div>`).join('');

    const lifeMarkup = includeLife ? `<div class="memory-subhead"><strong>人生节点</strong><span>来自你的生命资料</span></div><div class="memory-row is-compact is-life">
      <span class="memory-row-head"><span class="memory-identity"><span class="memory-mark is-life">${icon('leaf')}</span><span class="memory-title"><strong>第 11,000 天</strong></span></span><span class="memory-kind">人生节点${icon('arrow')}</span></span>
      <span class="memory-date"><time datetime="2028-05-27">2028 年 5 月 27 日</time><small>仅日期精度</small></span>
      <span class="compact-countdown"><span>距离节点</span><strong>650</strong><small>天</small></span>
    </div>` : '';

    return `<div class="memory-list">${eventMarkup}${lifeMarkup}</div>`;
  }

  function renderScreenBody(screen) {
    switch (screen.template) {
      case 'launch':
        return `<div class="state-panel"><div class="state-visual">${icon('logo')}</div><h4>正在安全打开时光里</h4><p>检查本机加密空间、数据版本与隐私锁…</p><div style="width:100%;max-width:210px"><div class="progress-track"><i style="--progress:72%"></i></div><div class="progress-meta"><span>本地容器检查</span><span>3 / 4</span></div></div></div>`;
      case 'intro':
        return `${rootHeader('时光里', 'logo')}<div class="metric-hero"><span class="eyebrow">不登录，也能认真保存</span><strong class="metric-small">把重要时间<br>留在自己手中</strong><p>创建日期、查看计算、设置本地提醒。核心功能无需账号和网络。</p></div><div class="plain-list">${setting('记录重要日期', '倒数、正数、周年与里程碑', 'calendar')}${setting('数据只在本机', '可随时导出、备份与永久删除', 'shield')}</div><div class="spacer-16"></div>${btn('先记录一个重要日期', 'is-full', 'plus')}<div class="section-row"><span></span><span class="text-action">稍后再说</span></div>`;
      case 'age':
        return `${backHeader('资格确认')}<div class="state-panel" style="min-height:340px"><div class="state-visual">${icon('shield')}</div><h4>此邀请测试仅面向 18 岁以上用户</h4><p>年龄确认不会自动创建账号，也不会开启任何同步或健康权限。</p></div>${check('我已年满 18 周岁', '实现方式与最终文案待 G0 / DEC-002 确认', false)}<div class="spacer-12"></div>${btn('确认并继续', 'is-full is-disabled')}`;
      case 'lock':
        return `<div class="privacy-mask">${icon('lock')}<strong>时光里已锁定</strong><p>验证设备凭据后返回刚才的页面。敏感内容在验证前不会显示。</p>${btn('验证并继续', 'is-secondary', 'shield')}<span class="text-action">取消</span></div>`;
      case 'global-error':
        return `${backHeader('安全恢复')}<div class="state-panel"><div class="state-visual" style="color:var(--danger);background:var(--danger-soft)">${icon('alert')}</div><h4>暂时无法打开本机数据</h4><p>加密空间没有被修改。你可以重试检查，或从已有加密备份恢复。</p>${btn('重新检查', 'is-full')}<div class="spacer-8"></div>${btn('从加密备份恢复', 'is-full is-secondary')}</div>${notice('需要帮助？', '错误代码 FT-LOCAL-OPEN-03，可复制代码反馈；不会附带业务内容。')}`;

      case 'time-home':
        return `<div class="key-time-home"><header class="key-time-hero"><div class="key-time-heading"><h3>时光</h3><span>今天 · 8 月 16 日</span></div><div class="key-time-actions"><span class="key-time-action">${icon('calendar')}</span><span class="key-time-action key-time-add">${icon('plus')}</span><span class="prototype-anchor anchor-1" aria-hidden="true">1</span></div></header><div class="key-time-overview"><span class="key-time-overview-copy"><strong>接下来</strong><span>4 个重要时刻</span></span><span class="key-time-filter">${icon('filter')}<span>筛选</span></span><span class="prototype-anchor anchor-2" aria-hidden="true">2</span></div>${keyTimeRows(4, true)}</div>`;
      case 'calendar':
        return `${backHeader('时光月历', `<span class="icon-button">${icon('filter')}</span>`)}${calendarMarkup()}<div class="spacer-12"></div><div class="chip-row"><span class="chip is-active">全部 3</span><span class="chip">生日</span><span class="chip">纪念日</span><span class="chip">一次性</span></div><div class="spacer-12"></div>${notice('周期叠加已关闭', '普通月历默认不显示健康信息。', 'is-sensitive')}`;
      case 'day-detail':
        return `${backHeader('8 月 28 日', actionText('添加'))}<span class="eyebrow">星期五 · 2 个结果</span><div class="spacer-8"></div><div class="plain-list"><div class="event-row"><div class="date-block"><span>纪念</span><strong>03</strong></div><div class="event-copy"><strong>我们在一起</strong><span>第 3 个周年 · 已设提醒</span></div>${icon('arrow')}</div><div class="event-row"><div class="date-block"><span>节点</span><strong>1k</strong></div><div class="event-copy"><strong>相伴第 1,096 天</strong><span>自然日口径 · 可查看依据</span></div>${icon('arrow')}</div></div><div class="spacer-16"></div>${btn('在这一天添加重要日期', 'is-full is-secondary', 'plus')}`;
      case 'event-list':
        return `${backHeader('所有重要日期', `<span class="icon-button">${icon('filter')}</span>`)}<div class="chip-row"><span class="chip is-active">全部 · 12</span><span class="chip">未来 30 天</span><span class="chip">有提醒</span></div><div class="spacer-12"></div>${eventRows()}${eventRows()}`;
      case 'filter':
        return `${backHeader('搜索与筛选', actionText('清空'))}<div class="form-stack">${field('搜索名称', '输入事件名称')}${field('事件类型', '生日、纪念日、一次性')}${field('提醒状态', '全部状态')}</div><div class="spacer-16"></div><span class="eyebrow">当前筛选</span><div class="spacer-8"></div><div class="chip-row"><span class="chip is-active">纪念日 ×</span><span class="chip is-active">有提醒 ×</span></div><div class="sheet-preview"><div class="sheet-handle"></div><p>预计找到 4 条重要日期</p>${btn('应用筛选', 'is-full')}</div>`;
      case 'event-form':
        return `${backHeader('添加重要日期', actionText('保存'))}<div class="form-stack">${field('名称 *', '我们在一起')}${field('类型', '纪念日')}<div><span class="field-label">时间语义</span><div class="segmented"><span class="segment is-active">仅日期</span><span class="segment">具体时间</span></div></div>${field('日期', '2023 年 8 月 28 日')}${field('重复', '每年')}${field('提醒', '提前 3 天 · 09:00')}</div><div class="spacer-12"></div>${notice('下次发生预览', '2026 年 8 月 28 日，星期五 · 还有 12 天')}`;
      case 'event-detail':
        return `${backHeader('事件详情', actionText('编辑'))}<span class="eyebrow">纪念日 · 仅日期</span><div class="metric-hero"><strong>还有 12 天</strong><p>我们在一起 · 第 3 个周年<br>下次发生：2026 年 8 月 28 日</p></div><div class="data-grid"><div class="data-cell"><strong>1,084</strong><span>已相伴天数</span></div><div class="data-cell"><strong>03</strong><span>周年次数</span></div><div class="data-cell"><strong>09:00</strong><span>提醒时间</span></div></div><div class="spacer-12"></div>${setting('本地提醒', '提前 3 天 · 排程正常', 'bell')}${setting('计算依据', '自然日口径 · 规则 v1', 'info')}${setting('分享隐私预览', '默认隐藏原始日期', 'share')}`;
      case 'event-edit':
        return `${backHeader('编辑重要日期', actionText('保存'))}${notice('修改后会重新计算', '发生实例、里程碑和未来提醒将基于新日期重建。', 'is-warning')}<div class="spacer-12"></div><div class="form-stack">${field('名称 *', '我们在一起')}${field('类型', '纪念日')}${field('日期', '2023 年 8 月 28 日')}${field('重复', '每年')}${field('提醒', '提前 3 天 · 09:00')}</div>`;
      case 'occurrence-sheet':
        return `${backHeader('2026 年周年实例')}<div class="metric-hero"><span class="eyebrow">发生实例</span><strong class="metric-small">8 月 28 日</strong><p>本次操作不会改变其他年份，除非选择编辑或删除整组。</p></div><div class="sheet-preview"><div class="sheet-handle"></div>${setting('仅取消本次', '保留事件与其他年份', 'calendar')}${setting('编辑整组', '修改源事件并重新计算', 'info')}${setting('删除整组', '删除事件和所有未来提醒', 'trash', 'alert')}<div class="spacer-8"></div>${btn('取消', 'is-full is-secondary')}</div>`;
      case 'calculation-sheet':
        return `${backHeader('为什么是 12 天？')}<div class="metric-hero"><span class="eyebrow">倒数结果</span><strong>12 个自然日</strong><p>从今天 2026-08-16 到下次发生 2026-08-28。</p></div><div class="step-list"><div class="step-row is-done"><span class="step-dot">1</span><div><strong>保留仅日期语义</strong><span>不转换为 UTC 时间戳</span></div><small>floating</small></div><div class="step-row is-done"><span class="step-dot">2</span><div><strong>展开年度实例</strong><span>闰日与周年规则 v1</span></div><small>2026</small></div><div class="step-row is-done"><span class="step-dot">3</span><div><strong>计算自然日差</strong><span>今天不重复计入</span></div><small>12</small></div></div>`;

      case 'reminder-edit':
        return `${backHeader('提醒设置', actionText('保存'))}<div class="form-stack">${field('提醒目标', '我们在一起 · 2026 周年')}${field('提前时间', '提前 3 天')}${field('当地时间', '09:00')}</div><div class="spacer-12"></div>${check('同时在当天提醒', '与提前提醒使用独立去重标识', true)}${check('使用中性锁屏文案', '锁屏显示“你的时光提醒到了”', true)}<div class="spacer-12"></div>${notice('尽力送达', '提醒受系统权限、调度限制、重启和长期未打开影响。')}`;
      case 'permission':
        return `${backHeader('允许本地通知')}<div class="state-panel"><div class="state-visual">${icon('bell')}</div><h4>在重要时间到来前提醒你</h4><p>“我们在一起”将在 2026 年 8 月 25 日 09:00 提醒。拒绝不会影响事件保存。</p></div>${notice('默认锁屏文案', '“你的时光提醒到了”不会显示事件名称。', 'is-sensitive')}<div class="spacer-12"></div>${btn('继续请求系统权限', 'is-full')}<div class="section-row"><span></span><span class="text-action">暂不允许</span></div>`;
      case 'schedule-status':
        return `${backHeader('提醒状态')}<div class="metric-hero"><span class="eyebrow">本机排程</span><strong class="metric-small">9 项正常</strong><p>1 项需要修复 · 最后检查于今天 09:41</p></div>${notice('1 项未能排程', '系统调度数量已接近上限，事件仍已保存。', 'is-warning')}<div class="spacer-8"></div>${setting('我们在一起', '8 月 25 日 09:00 · 正常', 'bell', 'check')}${setting('第 11,000 天', '等待重建 · 可重试', 'bell', 'alert')}<div class="spacer-12"></div>${btn('修复提醒排程', 'is-full')}`;
      case 'quiet-hours':
        return `${backHeader('通知偏好', actionText('保存'))}${setting('中性锁屏正文', '隐藏事件与健康内容', 'shield', 'switch-on')}<div class="spacer-12"></div><span class="eyebrow">免打扰</span><div class="spacer-8"></div>${setting('启用免打扰', '在设定时段外延后提醒', 'moon', 'switch-on')}<div class="form-stack">${field('开始时间', '22:00')}${field('结束时间', '08:00')}</div><div class="spacer-12"></div>${notice('系统限制', '免打扰会调整本应用计划；系统仍可能因权限或平台规则延迟通知。')}`;

      case 'life-home':
        return `${rootHeader('生命', 'user')}<span class="eyebrow">已出生 · 仅日期精度</span><div class="metric-hero"><strong>10,350 天</strong><p>出生时间未知，因此不展示小时、分钟或秒。</p></div><div class="section-row"><strong>即将到来的人生节点</strong><span class="text-action">查看全部</span></div><div class="event-list"><div class="event-row"><div class="date-block"><span>节点</span><strong>11k</strong></div><div class="event-copy"><strong>第 11,000 天</strong><span>2028 年 5 月 27 日</span></div><b class="delta">650 天</b></div><div class="event-row"><div class="date-block"><span>生日</span><strong>29</strong></div><div class="event-copy"><strong>29 周岁</strong><span>2027 年 4 月 12 日</span></div><b class="delta">239 天</b></div></div><div class="spacer-12"></div>${notice('精度与输入一致', '如果以后补充出生时间与时区，结果才会升级。')}`;
      case 'birth-form':
        return `${backHeader('出生资料', actionText('保存'))}<div class="form-stack">${field('出生日期 *', '1998 年 4 月 12 日')}${check('出生时间不详', '不会补成 00:00', true)}${field('出生地点 / 时区', '未填写 · 可选')}${field('生命日口径时区', 'Asia/Shanghai · 待用户确认')}</div><div class="spacer-12"></div>${notice('精度说明', '当前只展示自然日与日历年龄，不展示小时、分钟或秒。', 'is-sensitive')}`;
      case 'life-detail':
        return `${backHeader('生命计时', `<span class="icon-button">${icon('share')}</span>`)}<div class="metric-hero"><span class="eyebrow">仅日期精度</span><strong>10,350 天</strong><p>约 1,478 周 · 28 年 4 个月<br>出生日期 1998 年 4 月 12 日</p></div><div class="data-grid"><div class="data-cell"><strong>28</strong><span>周岁</span></div><div class="data-cell"><strong>340</strong><span>完整月</span></div><div class="data-cell"><strong>1,478</strong><span>完整周</span></div></div><div class="spacer-12"></div>${setting('人生节点', '下一个：第 11,000 天', 'calendar')}${setting('精度与时区', '为什么没有小时或秒', 'info')}`;
      case 'milestones':
        return `${backHeader('人生节点')}<span class="eyebrow">未来 3 年 · 4 个节点</span><div class="spacer-8"></div><div class="event-list"><div class="event-row"><div class="date-block"><span>天数</span><strong>11k</strong></div><div class="event-copy"><strong>第 11,000 天</strong><span>2028 年 5 月 27 日 · 可提醒</span></div><b class="delta">650 天</b></div><div class="event-row"><div class="date-block"><span>生日</span><strong>30</strong></div><div class="event-copy"><strong>30 周岁</strong><span>2028 年 4 月 12 日</span></div>${icon('arrow')}</div><div class="event-row"><div class="date-block"><span>天数</span><strong>12k</strong></div><div class="event-copy"><strong>第 12,000 天</strong><span>2031 年 2 月 20 日</span></div>${icon('arrow')}</div></div>`;
      case 'precision-sheet':
        return `${backHeader('精度与时区')}<div class="step-list"><div class="step-row is-done"><span class="step-dot">1</span><div><strong>仅知道出生日期</strong><span>可展示自然日、日历年龄与节点</span></div><small>当前</small></div><div class="step-row"><span class="step-dot">2</span><div><strong>知道出生时间</strong><span>仍需出生时区才能计算精确时长</span></div><small>可选</small></div><div class="step-row"><span class="step-dot">3</span><div><strong>确认出生时区</strong><span>才展示小时、分钟或秒</span></div><small>可选</small></div></div><div class="spacer-12"></div>${notice('不会自动猜测', '未知时间不会写成 00:00；未解析时区不会偷用当前设备时区。', 'is-sensitive')}`;

      case 'care-intro':
        return `${rootHeader('关怀', 'shield')}<div class="state-panel"><div class="state-visual">${icon('heart')}</div><h4>为自己的周期留下一份私密记录</h4><p>Alpha 只记录经期事实，并在健康门禁通过后估算下次经期开始范围。</p></div>${notice('仅保存在本机', '不会进入普通月历、搜索、分享或远程分析。', 'is-sensitive')}<div class="spacer-12"></div>${btn('了解并开启关怀', 'is-full')}`;
      case 'care-consent':
        return `${backHeader('开启关怀')}<span class="eyebrow">请先了解边界</span><div class="spacer-8"></div>${notice('健康信息', '经期记录属于敏感信息，仅在本机加密保存。', 'is-sensitive')}<div class="spacer-8"></div>${notice('能力边界', '不能用于避孕、诊断或治疗；预测可能随新记录改变.', 'is-warning')}<div class="spacer-8"></div>${check('我已阅读并主动开启', '不要求登录、同步或填写性别身份', false)}<div class="spacer-16"></div>${btn('确认并开启', 'is-full is-disabled')}`;
      case 'care-home':
        return `${rootHeader('关怀', 'shield')}<div class="metric-hero"><span class="eyebrow">当前状态 · 仅显示事实</span><strong class="metric-small">预测尚未开放</strong><p>健康与算法评审完成前，你仍可以安全记录经期事实。</p></div>${calendarMarkup({ care: true })}<div class="legend-row"><span><i class="legend-sample"></i>经期记录 · 用户确认</span></div><div class="spacer-10"></div>${notice('预测策略尚未放行', '当前不会绘制下次开始范围，也不会提供预测提醒入口。', 'is-sensitive')}<div class="spacer-12"></div>${btn('记录本次经期', 'is-full', 'plus')}`;
      case 'cycle-form':
        return `${backHeader('记录经期', actionText('保存'))}<div class="form-stack">${field('开始日 *', '2026 年 8 月 2 日')}${field('结束日', '2026 年 8 月 6 日 · 可选')}${check('这条记录可能是误记', '误记不会进入预测样本', false)}${check('保存后暂停预测', '保留历史事实，取消未来预测提醒', false)}</div><div class="spacer-12"></div>${notice('保存后的变化', '旧预测与相关未来提醒会先失效，再按有效事实重建。')}`;
      case 'cycle-history':
        return `${backHeader('周期历史', actionText('记录'))}<span class="eyebrow">4 条用户确认记录</span><div class="spacer-8"></div><div class="plain-list">${setting('8 月 2–6 日', '用户确认 · 5 天', 'calendar')}${setting('7 月 5–9 日', '用户确认 · 5 天', 'calendar')}${setting('6 月 8 日', '结束日未记录', 'calendar')}${setting('5 月 10 日', '已标记误记 · 不进入样本', 'alert')}</div><div class="spacer-12"></div>${notice('事实与预测分开', '编辑或删除记录会使旧预测立即失效。', 'is-sensitive')}`;
      case 'prediction-detail':
        return `${backHeader('预测详情', actionText('设置'))}<span class="eyebrow">门禁通过后的验收状态 · 合成数据</span><div class="metric-hero"><span class="eyebrow">下次经期开始范围 · 估算</span><strong class="metric-small">8 月 22–26 日</strong><p>基于 N 个完整周期样本 · 可信度：常规<br>更新时间：8 月 16 日 09:41</p></div><div class="data-grid"><div class="data-cell"><strong>N</strong><span>完整样本</span></div><div class="data-cell"><strong>5 天</strong><span>范围宽度</span></div><div class="data-cell"><strong>v0.x</strong><span>算法版本</span></div></div><div class="spacer-12"></div>${notice('估算边界', '预测可能随新记录改变，不能用于避孕、诊断或治疗。', 'is-sensitive')}${setting('设置预测提醒', '锚定预计范围开始', 'bell')}`;
      case 'prediction-empty':
        return `${backHeader('暂时没有预测')}<div class="state-panel"><div class="state-visual">${icon('shield')}</div><h4>预测策略尚未开放</h4><p>健康顾问、算法与隐私评审完成前，系统只保存你确认的经期事实。</p>${btn('继续记录经期', 'is-full')}</div>${notice('为什么不是“数据不足”？', '当前唯一原因是 strategy_disabled；不会显示错误的恢复操作。', 'is-sensitive')}`;
      case 'care-privacy':
        return `${backHeader('关怀隐私', actionText('保存'))}${setting('任务预览遮罩', '进入后台立即隐藏关怀内容', 'shield', 'switch-on')}${setting('时光月历周期叠加', '仅当前设备、仅本人可见', 'calendar', 'switch-off')}${setting('中性锁屏正文', '显示“你的关怀提醒到了”', 'bell', 'switch-on')}<div class="spacer-12"></div>${notice('默认关闭叠加', '关怀信息不会自动进入时光首页、普通搜索或分享。', 'is-sensitive')}`;
      case 'prediction-settings':
        return `${backHeader('周期预测设置', actionText('保存'))}${notice('策略尚未开放', '可以先确认基准时区；预测与提醒入口仍保持关闭。', 'is-sensitive')}<div class="spacer-12"></div><div class="form-stack">${field('预测基准时区', '未确认')}${check('暂停未来预测', '保留历史事实，并取消旧预测提醒', false)}</div><div class="spacer-12"></div>${btn('确认 Asia/Shanghai', 'is-full is-secondary')}${setting('预测提醒', '有效范围产生后才可设置', 'bell', 'alert')}`;

      case 'settings-home':
        return `${rootHeader('我的', 'user')}<div class="metric-hero"><span class="eyebrow">本机空间</span><strong class="metric-small">无需账号</strong><p>数据只保存在这台设备。卸载、清除数据或设备损坏可能导致丢失。</p></div><div class="plain-list">${setting('通知设置', '权限、排程与免打扰', 'bell')}${setting('隐私与应用锁', '任务预览与敏感内容保护', 'shield')}${setting('数据与备份', '导出、备份、恢复和删除', 'archive')}${setting('关于与反馈', 'Alpha 说明 · v0.1', 'info')}</div>`;
      case 'notification-settings':
        return `${backHeader('通知设置')}<div class="metric-hero"><span class="eyebrow">系统权限</span><strong class="metric-small">已允许</strong><p>9 项正常 · 1 项需要修复</p></div>${setting('提醒排程状态', '查看失败并重建', 'bell')}${setting('事件提醒', '6 项已计划', 'calendar', 'switch-on')}${setting('人生节点提醒', '3 项已计划', 'leaf', 'switch-on')}${setting('关怀预测提醒', '预测策略未开放', 'heart', 'switch-off')}${setting('免打扰与锁屏', '22:00–08:00 · 中性正文', 'moon')}`;
      case 'privacy-settings':
        return `${backHeader('隐私与应用锁', actionText('保存'))}${setting('应用锁', '进入应用与敏感深链前验证', 'lock', 'switch-on')}${setting('任务预览遮罩', '后台隐藏页面内容', 'eye', 'switch-on')}${setting('中性通知正文', '默认隐藏事件与健康内容', 'bell', 'switch-on')}${setting('关怀显示设置', '当前设备独立保存', 'heart')}<div class="spacer-12"></div>${notice('本地加密', '应用锁不能替代数据库与文件静态加密。', 'is-sensitive')}`;
      case 'data-hub':
        return `${backHeader('数据与备份')}<div class="metric-hero"><span class="eyebrow">当前本机空间</span><strong class="metric-small">12 条记录</strong><p>4 个提醒 · 1 份生命资料 · 4 条周期事实</p></div><div class="plain-list">${setting('可读导出', 'JSON / CSV · 不能完整恢复', 'download')}${setting('创建加密备份', '版本化校验 · 用于恢复', 'archive')}${setting('从备份恢复', '先校验、预览，再原子切换', 'upload')}${setting('永久删除数据', '分类或全部清理', 'trash', 'alert')}</div><div class="spacer-12"></div>${notice('系统备份不可恢复', 'iCloud / Google 设备备份不包含业务容器与密钥。', 'is-warning')}`;
      case 'about':
        return `${backHeader('关于时光里')}<div class="metric-hero"><span class="eyebrow">MVP Alpha · 邀请测试</span><strong class="metric-small">FlowTime v0.1</strong><p>本地优先的重要日期、生命节点与私密周期记录工具。</p></div><div class="plain-list">${setting('Alpha 知情说明', '适用范围与已知限制', 'info')}${setting('隐私与数据处理', '本地加密、导出与删除', 'shield')}${setting('开源许可', '第三方依赖与版本', 'code')}${setting('提交反馈', '不会自动附带业务正文', 'share')}</div>`;

      case 'share':
        return `${backHeader('分享隐私预览', actionText('生成'))}<div class="metric-hero"><span class="eyebrow">本地分享卡片</span><strong class="metric-small">一起走过<br>一千多个日子</strong><p>默认隐藏原始日期、地点、备注和精确天数。</p></div>${check('显示事件名称', '“我们在一起”', true)}${check('显示精确天数', '可能反推出原始日期', false)}${check('包含生成日期', '可用于识别最近活动', false)}<div class="spacer-12"></div>${btn('确认并调用系统分享', 'is-full', 'share')}`;
      case 'export-scope':
        return `${backHeader('选择导出范围', actionText('继续'))}${notice('可读导出不是备份', 'JSON / CSV 用于查看或分析，不能完整恢复应用状态。', 'is-warning')}<div class="spacer-8"></div>${check('重要日期与提醒', '12 条事件 · 4 条提醒', true)}${check('生命资料', '敏感 · 默认不选', false)}${check('周期资料', '健康敏感 · 独立确认', false)}<div class="spacer-8"></div>${field('格式', 'JSON + CSV')}`;
      case 'sensitive-confirm':
        return `${backHeader('确认敏感数据')}<div class="state-panel"><div class="state-visual">${icon('shield')}</div><h4>导出包含健康敏感资料</h4><p>导出文件离开应用后可能被其他应用、云盘或共享对象读取。</p></div>${check('我理解并仍要包含周期资料', '默认生成加密归档', false)}<div class="spacer-12"></div>${btn('设备认证并继续', 'is-full is-disabled', 'lock')}`;
      case 'export-progress':
        return `${backHeader('正在生成导出')}<div class="state-panel"><div class="state-visual">${icon('download')}</div><h4>整理 12 条记录</h4><p>正在写入版本与时间语义，并检查临时目录没有明文残留。</p><div style="width:100%;max-width:220px"><div class="progress-track"><i style="--progress:68%"></i></div><div class="progress-meta"><span>生成 JSON / CSV</span><span>68%</span></div></div></div>${notice('完成后仍不是备份', '该文件不能用于完整恢复通知、投影或应用设置。', 'is-warning')}`;
      case 'backup-scope':
        return `${backHeader('选择备份范围', actionText('继续'))}${notice('加密备份用于恢复', '包含版本、完整性校验、导入预览与通知重建信息。', 'is-sensitive')}<div class="spacer-8"></div>${check('重要日期与提醒', '12 条事件 · 4 条提醒', true)}${check('生命资料', '敏感 · 默认不选', false)}${check('周期资料', '健康敏感 · 默认不选', false)}<div class="spacer-8"></div><span class="eyebrow">预计大小 · 184 KB</span>`;
      case 'backup-password':
        return `${backHeader('设置备份口令')}<div class="form-stack">${field('备份口令 *', '••••••••••••', '至少 10 个字符')}${field('再次输入 *', '••••••••••••')}${check('显示口令', '只在当前页面临时显示', false)}</div><div class="spacer-12"></div>${notice('口令无法找回', '口令不会上传。丢失口令将无法恢复这份备份。', 'is-warning')}<div class="spacer-12"></div>${btn('设备认证并创建', 'is-full', 'lock')}`;
      case 'backup-progress':
        return `${backHeader('创建加密备份')}<div class="state-panel"><div class="state-visual">${icon('archive')}</div><h4>加密与完整性校验</h4><p>正在写入版本化 manifest，并验证每个加密块。</p><div style="width:100%;max-width:220px"><div class="progress-track"><i style="--progress:84%"></i></div><div class="progress-meta"><span>第 21 / 25 块</span><span>84%</span></div></div></div><div class="step-list"><div class="step-row is-done"><span class="step-dot">✓</span><div><strong>设备认证</strong><span>已完成</span></div></div><div class="step-row is-done"><span class="step-dot">✓</span><div><strong>生成 manifest</strong><span>已完成</span></div></div><div class="step-row"><span class="step-dot">3</span><div><strong>校验与保存</strong><span>进行中</span></div></div></div>`;
      case 'backup-file':
        return `${backHeader('选择备份文件')}<div class="state-panel"><div class="state-visual">${icon('upload')}</div><h4>选择 .flowtime-backup 文件</h4><p>系统会先检查格式、权限和文件头。确认恢复前不会改变当前本机空间。</p>${btn('打开系统文件选择器', 'is-full', 'archive')}</div>${notice('不能选择 JSON / CSV', '可读导出不具备完整恢复所需的信息。', 'is-warning')}`;
      case 'restore-preview':
        return `${backHeader('恢复预览', actionText('取消'))}<div class="metric-hero"><span class="eyebrow">校验通过 · schema v4</span><strong class="metric-small">可安全预览</strong><p>备份创建于 2026 年 8 月 18 日<br>当前数据尚未发生任何改变。</p></div><div class="data-grid"><div class="data-cell"><strong>9</strong><span>新增</span></div><div class="data-cell"><strong>3</strong><span>重复</span></div><div class="data-cell"><strong>1</strong><span>需确认</span></div></div><div class="spacer-12"></div>${notice('恢复范围', '将导入临时容器；失败时原容器保持可用。', 'is-sensitive')}<div class="spacer-12"></div>${btn('确认开始恢复', 'is-full')}`;
      case 'restore-progress':
        return `${backHeader('正在恢复数据')}<div class="state-panel"><div class="state-visual">${icon('upload')}</div><h4>重建日历与通知</h4><p>事实已导入临时容器，正在校验日期结果并重新排程有效提醒。</p><div style="width:100%;max-width:220px"><div class="progress-track"><i style="--progress:76%"></i></div><div class="progress-meta"><span>恢复后检查</span><span>76%</span></div></div></div>${notice('请保持应用打开', '取消或失败会回滚到原容器，不会留下半恢复状态。')}`;
      case 'delete-scope':
        return `${backHeader('选择删除范围', actionText('继续'))}${notice('敏感资料可立即永久删除', '周期、精确出生资料不会被强制放入普通回收站。', 'is-danger')}<div class="spacer-8"></div>${check('普通重要日期', '12 条事件 · 可选回收或永久删除', false)}${check('精确出生资料', '立即永久删除', false)}${check('周期资料', '4 条事实及全部派生预测', true)}${check('全部本机数据', '销毁当前容器密钥并创建空空间', false)}`;
      case 'delete-confirm':
        return `${backHeader('确认永久删除')}<div class="state-panel" style="min-height:210px"><div class="state-visual" style="color:var(--danger);background:var(--danger-soft)">${icon('trash')}</div><h4>永久删除周期资料？</h4><p>4 条周期事实、派生预测、未来提醒、缓存与相关临时文件将立即清理。</p></div>${notice('此操作不能撤销', 'Alpha 本机删除不依赖服务器或同步 outbox。', 'is-danger')}<div class="spacer-12"></div>${field('输入“永久删除”确认', '永久删除')}<div class="spacer-12"></div><div class="button-row">${btn('取消', 'is-secondary')}${btn('永久删除', 'is-danger', 'trash')}</div>`;
      default:
        return `${backHeader(screen.title)}<div class="state-panel"><div class="state-visual">${icon('info')}</div><h4>${screen.title}</h4><p>${screen.summary}</p></div>`;
    }
  }

  function renderPhone(screen, size = 'mini', annotated = false) {
    const activeTab = ROOT_TABS.get(screen.id);
    const hasTabs = Boolean(activeTab);
    const sizeClass = size === 'hero' ? 'is-hero' : size === 'full' ? '' : 'is-mini';
    return `<article class="device-preview ${sizeClass} ${annotated ? 'is-annotated' : ''}" role="img" aria-label="${screen.id} ${screen.title}${annotated ? '带用户视角标注的' : ''}设计预览">
      <div class="phone-status"><span>9:41</span><span>5G · 100%</span></div>
      <div class="phone-shell ${hasTabs ? 'has-tabs' : ''}">
        <div class="phone-page"><div class="phone-content is-scroll">${renderScreenBody(screen)}</div></div>
        ${hasTabs ? phoneTabs(activeTab) : ''}
      </div>
    </article>`;
  }

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  let activeCategory = 'all';
  let lastDialogTrigger = null;
  let toastTimer = null;

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
  }

  function safeStorageGet(key) {
    try { return window.localStorage.getItem(key); } catch (_) { return null; }
  }

  function safeStorageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (_) { /* file previews may block storage */ }
  }

  function renderOverview() {
    const heroIds = ['T-01', 'C-03', 'M-04'];
    const labels = ['核心主路径', '敏感模块边界', '数据权利入口'];
    $('#hero-screen-grid').innerHTML = heroIds.map((id, index) => {
      const screen = SCREEN_BY_ID.get(id);
      return `<article class="hero-screen-item"><header><div><strong>${screen.id} · ${screen.title}</strong><span>${screen.primary}</span></div><b>${labels[index]}</b></header>${renderPhone(screen, 'hero')}</article>`;
    }).join('');
  }

  function renderFilters() {
    $('#category-filters').innerHTML = CATEGORIES.map(([key, label]) => {
      const count = key === 'all' ? SCREENS.length : SCREENS.filter(screen => screen.category === key).length;
      return `<button type="button" data-category="${key}" aria-pressed="${key === activeCategory}">${label} ${count}</button>`;
    }).join('');
  }

  function renderScreens() {
    const query = $('#screen-search').value.trim().toLowerCase();
    const visible = SCREENS.filter(screen => {
      const matchesCategory = activeCategory === 'all' || screen.category === activeCategory;
      const haystack = [screen.id, screen.title, screen.summary, screen.primary, screen.route, screen.ft, screen.states.join(' ')].join(' ').toLowerCase();
      return matchesCategory && (!query || haystack.includes(query));
    });

    $('#visible-screen-count').textContent = String(visible.length);
    $('#filtered-empty').hidden = visible.length !== 0;
    $('#screen-grid').innerHTML = visible.map(screen => `
      <article class="screen-card" data-screen-card="${screen.id}">
        <header><span class="screen-id">${screen.id}</span><div><strong>${screen.title}</strong><span>${CATEGORY_LABEL[screen.category]} · ${screen.target}</span></div>${icon('arrow')}</header>
        <div class="screen-card-preview">${renderPhone(screen, 'mini')}</div>
        <footer><span>${screen.primary}</span><button class="open-screen" type="button" data-open-screen="${screen.id}">${icon('eye')}查看大图与标注</button></footer>
      </article>`).join('');
  }

  function renderComponentBoard() {
    $('#component-board').innerHTML = `
      <article class="component-panel span-4"><header><strong>Button</strong><code>44–48pt target</code></header><div class="component-surface"><div class="component-stack"><div class="component-inline"><button class="button" type="button">保存重要日期</button><button class="button is-secondary" type="button">取消</button></div><div class="component-inline"><button class="button is-ghost" type="button">查看计算依据</button><button class="button is-danger" type="button">永久删除</button></div><div class="component-inline"><button class="button" type="button" disabled>条件未满足</button><button class="button" type="button" aria-busy="true">正在保存…</button></div></div></div></article>
      <article class="component-panel span-4"><header><strong>Form controls</strong><code>label always visible</code></header><div class="component-surface"><label class="field-group"><span class="field-label">事件名称 *</span><input class="field-control" value="我们在一起" /></label><div class="spacer-8"></div><label class="field-group"><span class="field-label">日期 *</span><input class="field-control is-error" value="2026-02-30" aria-invalid="true" aria-describedby="component-date-error" /></label><span class="field-error" id="component-date-error">请输入有效公历日期</span></div></article>
      <article class="component-panel span-4"><header><strong>Selection</strong><code>not color only</code></header><div class="component-surface"><div class="segmented" role="group" aria-label="时间语义"><button class="segment is-active" type="button" aria-pressed="true">仅日期</button><button class="segment" type="button" aria-pressed="false">具体时间</button></div><div class="spacer-12"></div><button class="settings-row" type="button" style="width:100%;color:inherit;border:0;background:transparent;text-align:left"><div class="setting-copy"><strong>任务预览遮罩</strong><span>进入后台立即隐藏敏感内容</span></div><span class="switch is-on" aria-hidden="true"></span></button><div class="chip-row"><button class="chip is-active" type="button" aria-pressed="true">全部 12</button><button class="chip" type="button" aria-pressed="false">纪念日</button><button class="chip" type="button" aria-pressed="false">有提醒</button></div></div></article>
      <article class="component-panel span-6"><header><strong>Key-time row & navigation</strong><code>labels + non-color semantics</code></header><div class="component-surface">${keyTimeRows(1)}<div class="spacer-12"></div><nav class="phone-tabs" aria-label="底部导航组件示例">${[['time','calendar','时光'],['life','leaf','生命'],['care','heart','关怀'],['me','user','我的']].map(([key, iconName, label]) => `<button class="phone-tab ${key === 'time' ? 'is-active' : ''}" type="button">${icon(iconName)}<span>${label}</span></button>`).join('')}</nav></div></article>
      <article class="component-panel span-6"><header><strong>Notice</strong><code>icon + title + text</code></header><div class="component-surface"><div class="component-stack">${notice('本地保存', '核心功能无需账号和网络。')}${notice('隐私边界', '周期不会进入普通月历、搜索或分享。', 'is-sensitive')}${notice('需要修复', '事件已保存，但系统未能排程提醒。', 'is-warning')}${notice('永久删除', '此操作会清理事实、预测、提醒和缓存。', 'is-danger')}</div></div></article>
      <article class="component-panel span-8"><header><strong>Calendar grid</strong><code>shape + text + pattern</code></header><div class="component-surface">${calendarMarkup()}<div class="legend-row"><span><i class="legend-sample"></i>用户确认事实</span><span><i class="legend-sample is-estimate"></i>系统估算范围</span></div></div></article>
      <article class="component-panel span-4"><header><strong>Bottom Sheet</strong><code>focused decision</code></header><div class="component-surface" style="display:grid;align-items:end"><div class="sheet-preview" style="margin:0"><div class="sheet-handle"></div><h4>放弃未保存的修改？</h4><p>事件名称和提醒时间仍未保存。</p><div class="button-row"><button class="button is-secondary" type="button">继续编辑</button><button class="button is-danger" type="button">放弃修改</button></div></div></div></article>`;

    $$('.segmented button', $('#component-board')).forEach(button => button.addEventListener('click', () => {
      const group = button.closest('.segmented');
      $$('button', group).forEach(item => { item.classList.toggle('is-active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
    }));
    $$('.chip', $('#component-board')).forEach(button => button.addEventListener('click', () => {
      button.classList.toggle('is-active');
      button.setAttribute('aria-pressed', String(button.classList.contains('is-active')));
    }));
  }

  function renderStateBoard() {
    const states = [
      ['Initial', 'Initial', '正在安全检查', '先建立稳定骨架，不闪现上次的敏感内容。', 'logo'],
      ['Empty', 'Empty', '还没有重要日期', '说明当前为空，并给出“添加重要日期”主操作。', 'calendar'],
      ['Loading', 'Loading', '正在重建月历', '保持页面尺寸，并在长任务中展示可取消进度。', 'archive'],
      ['Content', 'Content', '内容可用', '主结果、来源和下一操作的层级清楚。', 'check'],
      ['Partial', 'Partial', '事件已保存', '提醒排程失败；保留事件并提供修复入口。', 'alert'],
      ['Error', 'Error', '暂时无法完成', '说明原因、影响、数据是否安全和如何重试。', 'alert'],
      ['Offline', 'Offline', '当前没有网络', '本地创建、查看和提醒继续可用，不制造阻塞。', 'shield'],
      ['Locked', 'Locked', '敏感内容已遮罩', '认证成功后返回原目标；遮罩中不泄露任何摘要。', 'lock']
    ];
    $('#state-board').innerHTML = states.map(([label, code, title, copy, iconName]) => `
      <article class="state-card"><header><strong>${label}</strong><code>${code}</code></header><div class="state-panel"><div class="state-visual">${icon(iconName)}</div><h4>${title}</h4><p>${copy}</p>${label === 'Empty' ? '<button class="button" type="button">添加重要日期</button>' : label === 'Error' || label === 'Partial' ? '<button class="button is-secondary" type="button">查看并修复</button>' : ''}</div></article>`).join('');
  }

  function currentTokenValues() {
    const style = getComputedStyle(document.documentElement);
    const names = ['--app-bg', '--app-surface-2', '--app-ink', '--app-muted', '--app-line-strong', '--brand', '--brand-soft', '--brand-wash', '--time-brand', '--time-brand-soft', '--time-brand-ink', '--time-elapsed', '--time-elapsed-soft', '--time-upcoming', '--time-upcoming-soft', '--primary', '--danger', '--success', '--warning'];
    return Object.fromEntries(names.map(name => [name, style.getPropertyValue(name).trim()]));
  }

  function textColorFor(cssColor) {
    const values = (cssColor.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    if (values.length < 3) return 'var(--app-ink)';
    const luminance = (0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2]) / 255;
    return luminance > .58 ? '#17201a' : '#ffffff';
  }

  function renderTokens() {
    const tokens = currentTokenValues();
    const tokenLabels = {
      '--app-bg': 'background.primary', '--app-surface-2': 'background.secondary', '--app-ink': 'text.primary', '--app-muted': 'text.secondary', '--app-line-strong': 'border.strong', '--brand': 'theme.strong', '--brand-soft': 'theme.soft', '--brand-wash': 'theme.wash', '--time-brand': 'time.action.strong', '--time-brand-soft': 'time.action.soft', '--time-brand-ink': 'time.action.onStrong', '--time-elapsed': 'time.elapsed.foreground', '--time-elapsed-soft': 'time.elapsed.background', '--time-upcoming': 'time.upcoming.foreground', '--time-upcoming-soft': 'time.upcoming.background', '--primary': 'action.primary', '--danger': 'state.danger', '--success': 'state.success', '--warning': 'state.warning'
    };
    $('#token-swatches').innerHTML = Object.entries(tokens).map(([name, value]) => `<div class="token-swatch" style="--swatch:${value};--swatch-text:${textColorFor(value)}"><span>${tokenLabels[name]}</span><code>${name}<br>${value}</code></div>`).join('');
    $('#type-specimen').innerHTML = `
      <div class="type-row"><strong style="--type-size:38px;--type-font:var(--metric-font)">10,350 天</strong><code>display.metric · 38/42 · 700</code></div>
      <div class="type-row"><strong style="--type-size:24px">关键时间首页</strong><code>title.page · 24/32 · 700</code></div>
      <div class="type-row"><strong style="--type-size:15px">时间值得被认真保存</strong><code>body.primary · 15/23 · 400</code></div>
      <div class="type-row"><strong style="--type-size:12px;color:var(--review-muted)">预测可能随新记录改变</strong><code>caption · 11/16 · 400</code></div>`;
    $('#spacing-specimen').innerHTML = `<div class="spacing-row">${[4,8,12,16,24,32].map(value => `<span class="spacing-chip"><i style="--space:${value}px"></i>${value}</span>`).join('')}</div><div class="shape-row"><span class="shape-sample" style="--shape:var(--control-radius)">Control</span><span class="shape-sample" style="--shape:var(--panel-radius)">Panel</span><span class="shape-sample" style="--shape:99px">Pill</span></div>`;
    const concept = document.documentElement.dataset.concept;
    const mode = document.documentElement.dataset.mode;
    const code = `/* FlowTime · ${CONCEPTS[concept].name} · ${mode} */\n:root {\n${Object.entries(tokens).map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n  --space-1: 4px;\n  --space-2: 8px;\n  --space-3: 12px;\n  --space-4: 16px;\n  --space-6: 24px;\n  --space-8: 32px;\n  --touch-min: 44px;\n  --touch-default: 48px;\n}`;
    $('#token-code').textContent = code;
  }

  function renderRouteTable() {
    $('#route-table-body').innerHTML = SCREENS.map(screen => `<tr><td>${screen.id}</td><td>${screen.title}</td><td><code>${screen.route}</code></td><td>${screen.primary}</td><td>${screen.states.join(' · ')}</td></tr>`).join('');
  }

  function openScreenDialog(id, trigger) {
    const screen = SCREEN_BY_ID.get(id);
    if (!screen) return;
    lastDialogTrigger = trigger || document.activeElement;
    $('#dialog-screen-id').textContent = screen.id;
    $('#dialog-screen-title').textContent = screen.title;
    $('#dialog-preview').innerHTML = renderPhone(screen, 'full', Boolean(screen.uxNotes));
    $('#dialog-notes').innerHTML = `
      <section><h3>页面职责</h3><p>${screen.summary}</p></section>
      ${screen.uxNotes ? `<section><h3>用户视角布局依据</h3><ol class="ux-rationale-list">${screen.uxNotes.map((note, index) => `<li><b>${index + 1}</b><div><strong>${note[0]}</strong><span>${note[1]}</span></div></li>`).join('')}</ol></section>` : ''}
      <section><h3>交付信息</h3><dl><div><dt>目标版本 / 状态</dt><dd>${screen.target}<br>${screen.status}</dd></div><div><dt>功能追溯</dt><dd>${screen.ft}</dd></div><div><dt>建议前端模块</dt><dd><code>${screen.route}</code></dd></div><div><dt>主操作</dt><dd>${screen.primary}</dd></div></dl></section>
      <section><h3>必要状态</h3><div class="state-tags">${screen.states.map(state => `<span>${state}</span>`).join('')}</div></section>
      <section><h3>实现标注</h3><ul class="note-list">${screen.notes.map(note => `<li>${note}</li>`).join('')}<li>所有查询必须限定当前 <code>container_id</code>；页面不得自行重算日期、预测或备份语义。</li><li>设计基线 375pt；至少验证 320 / 390 / 430pt、深色与 200% 动态字体。</li></ul></section>`;
    const dialog = $('#screen-dialog');
    if (!dialog.open) dialog.showModal();
    dialog.focus();
  }

  function closeScreenDialog() {
    const dialog = $('#screen-dialog');
    if (dialog.open) dialog.close();
    if (lastDialogTrigger instanceof HTMLElement) lastDialogTrigger.focus();
  }

  function setConcept(concept, announce = true) {
    if (!CONCEPTS[concept]) return;
    const meta = CONCEPTS[concept];
    document.documentElement.dataset.concept = concept;
    safeStorageSet('flowtime-design-concept', concept);
    $('#concept-number').textContent = meta.index;
    $('#concept-name').textContent = meta.name;
    $('#concept-description').textContent = meta.description;
    $('#concept-motif').textContent = meta.motif;
    $('#concept-tradeoff').textContent = meta.tradeoff;
    $('#direction-meta').innerHTML = `<div><span>气质</span><strong>${meta.tone}</strong></div><div><span>信息密度</span><strong>${meta.density}</strong></div><div><span>字体策略</span><strong>${meta.typography}</strong></div><div><span>适用</span><strong>${meta.fit}</strong></div>`;
    $$('[data-set-concept]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.setConcept === concept)));
    $$('[data-concept-card]').forEach(card => card.classList.toggle('is-current', card.dataset.conceptCard === concept));
    renderOverview();
    renderScreens();
    renderComponentBoard();
    renderStateBoard();
    requestAnimationFrame(renderTokens);
    if (announce) showToast(`已切换到方案 ${meta.index} · ${meta.name}`);
  }

  function setMode(mode, announce = true) {
    document.documentElement.dataset.mode = mode;
    safeStorageSet('flowtime-design-mode', mode);
    const button = $('[data-toggle-mode]');
    button.setAttribute('aria-pressed', String(mode === 'dark'));
    button.setAttribute('aria-label', mode === 'dark' ? '切换浅色模式' : '切换深色模式');
    requestAnimationFrame(renderTokens);
    if (announce) showToast(mode === 'dark' ? '已切换深色设计稿' : '已切换浅色设计稿');
  }

  function setupScrollSpy() {
    const links = $$('.section-nav a');
    const sections = links.map(link => $(link.getAttribute('href'))).filter(Boolean);
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      links.forEach(link => link.classList.toggle('is-active', link.getAttribute('href') === `#${visible.target.id}`));
      const activeLink = links.find(link => link.classList.contains('is-active'));
      if (activeLink) $('#current-section').textContent = activeLink.textContent.replace(/\d+/g, '').trim();
    }, { rootMargin: '-20% 0px -65% 0px', threshold: [0, .1, .5] });
    sections.forEach(section => observer.observe(section));
  }

  function setupEvents() {
    document.addEventListener('click', event => {
      const conceptButton = event.target.closest('[data-set-concept]');
      if (conceptButton) setConcept(conceptButton.dataset.setConcept);

      const filterButton = event.target.closest('[data-category]');
      if (filterButton) {
        activeCategory = filterButton.dataset.category;
        $$('[data-category]').forEach(button => button.setAttribute('aria-pressed', String(button === filterButton)));
        renderScreens();
      }

      const openButton = event.target.closest('[data-open-screen]');
      if (openButton) openScreenDialog(openButton.dataset.openScreen, openButton);
      if (event.target.closest('[data-close-dialog]')) closeScreenDialog();

      if (event.target.closest('[data-clear-filter]')) {
        activeCategory = 'all';
        $('#screen-search').value = '';
        renderFilters();
        renderScreens();
      }

      if (event.target.closest('[data-toggle-mode]')) setMode(document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark');

      const mobileNav = event.target.closest('.mobile-nav-button');
      if (mobileNav) {
        const isOpen = document.body.classList.toggle('nav-open');
        mobileNav.setAttribute('aria-expanded', String(isOpen));
      }

      const sectionLink = event.target.closest('.section-nav a');
      if (sectionLink) {
        document.body.classList.remove('nav-open');
        $('.mobile-nav-button').setAttribute('aria-expanded', 'false');
      }

      const switchButton = event.target.closest('button.settings-row');
      if (switchButton) {
        const visualSwitch = $('.switch', switchButton);
        if (visualSwitch) {
          visualSwitch.classList.toggle('is-on');
          showToast(visualSwitch.classList.contains('is-on') ? '设置已开启（设计稿演示）' : '设置已关闭（设计稿演示）');
        }
      }
    });

    $('#screen-search').addEventListener('input', renderScreens);
    $('[data-copy-tokens]').addEventListener('click', async () => {
      const value = $('#token-code').textContent;
      try {
        await navigator.clipboard.writeText(value);
        showToast('当前 CSS Tokens 已复制');
      } catch (_) {
        const range = document.createRange();
        range.selectNodeContents($('#token-code'));
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(range);
        showToast('已选中 Token 代码，请手动复制');
      }
    });

    $('#screen-dialog').addEventListener('click', event => {
      if (event.target === $('#screen-dialog')) closeScreenDialog();
    });
    $('#screen-dialog').addEventListener('close', () => {
      if (lastDialogTrigger instanceof HTMLElement) lastDialogTrigger.focus();
    });
  }

  function init() {
    renderFilters();
    renderRouteTable();
    setupEvents();
    setupScrollSpy();
    const params = new URLSearchParams(window.location.search);
    const requestedConcept = params.get('concept');
    const requestedMode = params.get('mode');
    const savedConcept = safeStorageGet('flowtime-design-concept');
    const savedMode = safeStorageGet('flowtime-design-mode');
    const initialConcept = CONCEPTS[requestedConcept] ? requestedConcept : CONCEPTS[savedConcept] ? savedConcept : 'rings';
    const initialMode = requestedMode === 'dark' || requestedMode === 'light' ? requestedMode : savedMode === 'dark' || savedMode === 'light' ? savedMode : 'light';
    setMode(initialMode, false);
    setConcept(initialConcept, false);
    const requestedScreen = params.get('screen');
    if (SCREEN_BY_ID.has(requestedScreen)) window.requestAnimationFrame(() => openScreenDialog(requestedScreen));
    const requestedSection = params.get('section') || window.location.hash.slice(1);
    if (requestedSection) {
      const scrollToSection = () => {
        const target = document.getElementById(requestedSection);
        if (!target) return;
        const root = document.documentElement;
        const previousScrollBehavior = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        window.scrollTo(0, Math.max(0, target.getBoundingClientRect().top + window.scrollY - 76));
        root.style.scrollBehavior = previousScrollBehavior;
      };
      window.requestAnimationFrame(() => window.requestAnimationFrame(scrollToSection));
      window.setTimeout(scrollToSection, 180);
    }
  }

  init();
})();
