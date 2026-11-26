// similarity-metrics.ts
var DEFAULT_SIMILARITY_THRESHOLD = 0.85;
var STRUCTURAL_DIFF_THRESHOLD = 0.88;
var BLOCK_MATCH_RATE_THRESHOLD = 0.8;
var BLOCK_SIMILARITY_THRESHOLD = 0.85;

// tests/sim/_obsidian_stub.ts
var TFile = class {
  constructor() {
    this.path = "";
    this.name = "";
    this.extension = "md";
    this.stat = { ctime: 0, mtime: 0, size: 0 };
  }
};
var Notice = class {
  constructor(_msg, _timeout) {
  }
};

// domain-heading.ts
var DOMAIN_MARKER_PREFIX = "%%hd-domain:";
function parseDomainMarkerLine(line) {
  const s = (line ?? "").trim();
  if (!s.startsWith(DOMAIN_MARKER_PREFIX) || !s.endsWith("%%"))
    return null;
  const id = s.slice(DOMAIN_MARKER_PREFIX.length, -2).trim();
  return /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}
function collectDomainH1s(lines) {
  const out = [];
  const arr = lines ?? [];
  for (let i = 0; i < arr.length; i++) {
    if (!/^#[ \t]/.test(arr[i]))
      continue;
    for (let k = 1; k <= 2; k++) {
      const l = arr[i + k];
      if (l === void 0)
        break;
      if (l.trim() === "")
        continue;
      const id = parseDomainMarkerLine(l);
      if (id)
        out.push({ line: i, id });
      break;
    }
  }
  return out;
}

// section-score-markup.ts
var MARK_RE = /[（(]\s*★\s*([1-6])\s*[）)]\s*$/;
var EXCLUDE_RE = /[（(]\s*★\s*[×xX]\s*[）)]\s*$/;
function stripScoreMark(text) {
  let out = text.replace(MARK_RE, "").replace(EXCLUDE_RE, "");
  if (MARK_RE.test(out) || EXCLUDE_RE.test(out))
    out = stripScoreMark(out);
  return out.replace(/\s+$/, "");
}

// word-count-core.ts
function countChineseChars(text) {
  const matches = text.match(/[\u4e00-\u9fa5]/g);
  return matches ? matches.length : 0;
}
function countEnglishWords(text) {
  const matches = text.match(/\b\w+\b/g);
  return matches ? matches.length : 0;
}

// utils.ts
function normalize(heading) {
  let result = fullwidthToHalfwidth(stripScoreMark(heading));
  result = result.replace(/[\p{P}\p{S}]/gu, " ");
  result = result.toLowerCase();
  result = result.replace(/\s+/g, " ").trim();
  return result;
}
function fullwidthToHalfwidth(str) {
  let result = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 65281 && code <= 65374) {
      result += String.fromCharCode(code - 65248);
    } else if (code === 12288) {
      result += " ";
    } else {
      result += str.charAt(i);
    }
  }
  return result;
}
function cleanTitle(normalized, separators) {
  const parts = normalized.split(new RegExp(`[${escapeRegex(separators)}]+`));
  let longest = parts[0] || "";
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.length > longest.length) {
      longest = trimmed;
    }
  }
  return longest.trim();
}
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function getBigrams(s) {
  const bigrams = /* @__PURE__ */ new Set();
  for (let i = 0; i < s.length - 1; i++) {
    bigrams.add(s.substring(i, i + 2));
  }
  return bigrams;
}
function diceCoefficient(a, b) {
  if (a === b)
    return 1;
  if (a.length < 2 || b.length < 2)
    return a === b ? 1 : 0;
  const bigramsA = getBigrams(a);
  const bigramsB = getBigrams(b);
  let intersection = 0;
  for (const bg of bigramsA) {
    if (bigramsB.has(bg))
      intersection++;
  }
  const total = bigramsA.size + bigramsB.size;
  if (total === 0)
    return 0;
  return 2 * intersection / total;
}
var MODIFIER_PREFIXES = [
  "\u4EBA\u6C11\u7F51\u8BC4",
  "\u4EBA\u6C11\u65F6\u8BC4",
  "\u4EBA\u6C11\u9510\u8BC4",
  "\u592E\u89C6\u7F51\u8BC4",
  "\u65B0\u534E\u7F51\u8BC4",
  "\u65B0\u534E\u65F6\u8BC4",
  "\u5149\u660E\u7F51\u8BC4",
  "\u6F8E\u6E43\u8BC4",
  "\u6F8E\u6E43\u65B0\u95FB",
  "\u534A\u6708\u8C08",
  "\u4FA0\u5BA2\u5C9B",
  "\u7389\u6E0A\u8C2D\u5929",
  "\u592E\u89C6\u8BC4\u8BBA",
  "\u7279\u7EA6\u8BC4\u8BBA\u5458",
  "\u7F16\u8005\u6309",
  "\u5BFC\u8BED",
  "\u8350\u8BFB",
  "\u5BFC\u8BFB",
  "\u539F\u521B",
  "\u8F6C\u8F7D",
  "\u8F6C",
  "\u8350",
  "\u91CD\u78C5",
  "\u72EC\u5BB6",
  "\u6DF1\u5EA6",
  "\u70ED\u70B9",
  "\u3010\u539F\u521B\u3011",
  "\u3010\u8F6C\u8F7D\u3011",
  "\u3010\u8350\u8BFB\u3011",
  "\u3010\u6DF1\u5EA6\u3011",
  "\u3010\u70ED\u70B9\u3011",
  "\u{1F4CC}",
  "\u{1F525}",
  "\u2757",
  "\u203C",
  "\u26A0",
  "[\u8F6C]",
  "(\u8F6C)",
  "\uFF08\u8F6C\uFF09"
];
var MODIFIER_SUFFIXES = [
  "\uFF08\u8F6C\uFF09",
  "\uFF08\u8F6C\u8F7D\uFF09",
  "\uFF08\u5DF2\u6536\u5F55\uFF09",
  "(\u8F6C)",
  "(\u8F6C\u8F7D)",
  "(\u5DF2\u6536\u5F55)",
  "\uFF08\u5B8C\uFF09",
  "\uFF08\u5F85\u7EED\uFF09",
  "\uFF08\u5168\u6587\uFF09",
  "\uFF08\u4E0A\uFF09",
  "\uFF08\u4E0B\uFF09",
  "\uFF08\u4E2D\uFF09",
  "\u3010\u5B8C\u3011",
  "\u3010\u5168\u6587\u3011",
  "\u3010\u4E0A\u3011",
  "\u3010\u4E0B\u3011",
  "\uFF5C\u5DF2\u6536\u5F55",
  "|\u5DF2\u6536\u5F55"
];
function computeAliasKeys(original, normalized, autoClean, separators) {
  const aliases = /* @__PURE__ */ new Set();
  if (normalized)
    aliases.add(normalized);
  let stripped = normalized;
  for (const p of MODIFIER_PREFIXES) {
    const pk = normalize(p);
    if (!pk)
      continue;
    const patterns = [
      new RegExp("^" + escapeRegex(pk) + "[\uFF1A:\uFF1A\xB7\\s\\-\u2014\u2013]+"),
      new RegExp("^" + escapeRegex(pk) + "\\s*")
    ];
    for (const re of patterns) {
      const m = stripped.replace(re, "").trim();
      if (m && m.length >= 2 && m !== stripped) {
        stripped = m;
        break;
      }
    }
  }
  if (stripped && stripped !== normalized)
    aliases.add(stripped);
  let strippedSuffix = normalized;
  for (const s of MODIFIER_SUFFIXES) {
    const sk = normalize(s);
    if (!sk)
      continue;
    const re = new RegExp(escapeRegex(sk) + "\\s*$");
    const m = strippedSuffix.replace(re, "").trim();
    if (m && m.length >= 2 && m !== strippedSuffix) {
      strippedSuffix = m;
    }
  }
  if (strippedSuffix && strippedSuffix !== normalized)
    aliases.add(strippedSuffix);
  const both = strippedSuffix.replace(/^[：:：·\s\-—–]+/, "").trim();
  if (both && both !== normalized && both.length >= 2)
    aliases.add(both);
  if (autoClean && separators) {
    const parts = normalized.split(new RegExp(`[${escapeRegex(separators)}]+`));
    for (const part of parts) {
      const p = part.trim();
      if (p && p.length >= 2)
        aliases.add(p);
    }
  }
  const emojiStripped = normalized.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}]/gu, " ").replace(/\s+/g, " ").trim();
  if (emojiStripped && emojiStripped !== normalized && emojiStripped.length >= 2) {
    aliases.add(emojiStripped);
  }
  aliases.delete("");
  return Array.from(aliases);
}
function normalizeReadState(value) {
  return value === "unread" || value === "reading" || value === "done" ? value : void 0;
}
function normalizeProgress(value) {
  const n = Number(value);
  if (!Number.isFinite(n))
    return void 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

// heading-index-codec.ts
function encodeHeadingTuple(info, fp) {
  const cr = info.contentRange;
  return [
    info.original,
    fp,
    info.level,
    info.position.startLine,
    info.position.endLine,
    cr ? cr.startLine : null,
    cr ? cr.endLine : null,
    info.from === "frontmatter" ? 1 : 0
  ];
}
function decodeHeadingTuple(tuple, coreTitle, filePath) {
  const original = tuple[0];
  const cStart = tuple[5];
  return {
    original,
    normalized: normalize(original),
    coreTitle,
    level: tuple[2],
    filePath,
    position: {
      startLine: tuple[3],
      endLine: tuple[4],
      // 与旧格式一致：startCol/endCol 运行时不用，重建时补 0
      startCol: 0,
      endCol: 0
    },
    contentRange: cStart === null || cStart === void 0 ? void 0 : { startLine: cStart, endLine: tuple[6] },
    from: tuple[7] ? "frontmatter" : void 0
  };
}

// regex-safety.ts
function isDangerousRegex(src) {
  if (!src)
    return false;
  const groupRe = /\(([^()]*)\)\s*(?:[+*]|\{\d+,?\d*\})/g;
  let m;
  while ((m = groupRe.exec(src)) !== null) {
    const inner = m[1] ?? "";
    if (/[+*]|\{\d+,?\d*\}/.test(inner))
      return true;
    if (inner.includes("|"))
      return true;
  }
  if (/[+*]\s*[+*]/.test(src))
    return true;
  if (src.length > 500)
    return true;
  return false;
}
function safeCompileUserRegex(src, flags = "i") {
  const trimmed = (src ?? "").trim();
  if (!trimmed)
    return null;
  if (isDangerousRegex(trimmed))
    return null;
  try {
    return new RegExp(trimmed, flags);
  } catch {
    return null;
  }
}

// backup-md.ts
var BACKUP_FILE_MARKER = "outline-bookmark-backup";
function isBookmarkBackupCache(cache) {
  const fm = cache?.frontmatter;
  if (!fm)
    return false;
  const v = fm[BACKUP_FILE_MARKER];
  return v === true || v === "true";
}
function escapeAnchorForWikilink(heading) {
  return heading.replace(/\|/g, "\uFF5C");
}
function serializeBackup(entries) {
  const L = [];
  L.push("---");
  L.push(`${BACKUP_FILE_MARKER}: true`);
  L.push("---");
  L.push("");
  L.push("# \u5927\u7EB2\u6536\u85CF\u5907\u4EFD");
  L.push("");
  L.push(
    "> \u672C\u6587\u4EF6\u7531\u300C\u8D85\u7EA7\u5927\u7EB2\u300D\u63D2\u4EF6\u81EA\u52A8\u7EF4\u62A4\uFF0C**\u4EC5\u4F9B\u6536\u85CF\u4E22\u5931\u65F6\u6062\u590D\u4F7F\u7528**\uFF0C\u4E0D\u53C2\u4E0E\u6536\u85CF\u903B\u8F91\u3002"
  );
  L.push(
    "> \u5176\u4E2D `[[\u7B14\u8BB0#\u6807\u9898]]` \u94FE\u63A5\u53D8\u7EA2 = \u5BF9\u5E94\u6536\u85CF\u53EF\u80FD\u5DF2\u5931\u6548\uFF08\u6807\u9898\u6539\u540D/\u5220\u9664\uFF09\uFF0C\u53EF\u5728\u300C\u6807\u9898\u94FE\u63A5\u5065\u5EB7\u5EA6\u300D\u4E2D\u67E5\u770B\u3002"
  );
  L.push("");
  const groups = /* @__PURE__ */ new Map();
  for (const e of entries) {
    const key = e.groupPath.join(" / ");
    const arr = groups.get(key) ?? [];
    arr.push(e);
    groups.set(key, arr);
  }
  const writeList = (list) => {
    for (const e of list) {
      const link = e.heading ? `[[${e.filePath}#${escapeAnchorForWikilink(e.heading)}]]` : `[[${e.filePath}]]`;
      L.push(`- ${link}`);
    }
  };
  const top = groups.get("");
  if (top && top.length) {
    writeList(top);
    L.push("");
  }
  for (const [key, list] of groups) {
    if (key === "")
      continue;
    L.push(`## ${key}`);
    L.push("");
    writeList(list);
    L.push("");
  }
  L.push("---");
  L.push(
    `*\u6700\u540E\u66F4\u65B0\uFF1A${(/* @__PURE__ */ new Date()).toLocaleString("zh-CN")} \xB7 \u5171 ${entries.length} \u6761\u6536\u85CF*`
  );
  return L.join("\n");
}

// health/health-report.ts
var HEALTH_REPORT_MARK = "health-report";
function isHealthReportCache(cache) {
  return cache?.frontmatter?.[HEALTH_REPORT_MARK] === true;
}

// index-limits.ts
var DEFAULT_MAX_ENTRIES_PER_TITLE = 2e3;
var MIN_MAX_ENTRIES_PER_TITLE = 50;
var MAX_MAX_ENTRIES_PER_TITLE = 2e4;
function normalizeMaxEntriesPerTitle(raw) {
  let n;
  if (typeof raw === "number") {
    n = raw;
  } else if (typeof raw === "string") {
    const s = raw.trim();
    if (!s)
      return DEFAULT_MAX_ENTRIES_PER_TITLE;
    n = Number(s);
  } else {
    return DEFAULT_MAX_ENTRIES_PER_TITLE;
  }
  if (!Number.isFinite(n))
    return DEFAULT_MAX_ENTRIES_PER_TITLE;
  const rounded = Math.round(n);
  if (rounded < MIN_MAX_ENTRIES_PER_TITLE)
    return MIN_MAX_ENTRIES_PER_TITLE;
  if (rounded > MAX_MAX_ENTRIES_PER_TITLE)
    return MAX_MAX_ENTRIES_PER_TITLE;
  return rounded;
}

// heading-index.ts
var CACHE_FORMAT_VERSION = 3;
var HeadingIndex = class _HeadingIndex {
  constructor(app2) {
    this.exactMap = /* @__PURE__ */ new Map();
    this.similarGroups = [];
    /** S5：领域容器 H1（filePath → [{line,id}]）。派生信息，不落盘缓存；缓存恢复后由 refreshDomainH1s() 补扫。 */
    this.domainH1ByFile = /* @__PURE__ */ new Map();
    /* title → group index in similarGroups; rebuilt together with similarGroups */
    this.titleToSimilarGroupIndex = /* @__PURE__ */ new Map();
    this.coreToInfos = /* @__PURE__ */ new Map();
    this.dirtyFlag = false;
    this.excludePatterns = [];
    this.allHeadings = [];
    this.fileHeadings = /* @__PURE__ */ new Map();
    this.similarTitlesCache = /* @__PURE__ */ new Set();
    this.excludeSet = /* @__PURE__ */ new Set();
    this.ignoredTitles = /* @__PURE__ */ new Set();
    this.similarityThreshold = DEFAULT_SIMILARITY_THRESHOLD;
    this.enableSimilarity = true;
    this.enableAutoClean = false;
    /** 索引版本号：每次索引内容结构性变更（重建/增量更新/加载缓存/忽略变更）时递增，
     *  供高亮器检测是否需要重新装饰编辑器。 */
    this.indexVersion = 0;
    this.cleanSeparators = "| - \u2014\u2014 \u2013 \xB7";
    this.maxClusteringItems = 5e4;
    /**
     * 单个标题在缓存里最多保留多少条记录（超出部分被裁掉）。
     * v2026.11.03：旧实现硬编码 50，真实库实测「摘要」出现 768 次 → 缓存只剩 50 条
     * → 重启后重复浏览器只显示 50 处，**漏报 718 处**且用户毫无察觉。
     * 现改为可设置项，默认 2000（见 index-limits.ts）。
     */
    this.maxEntriesPerTitle = DEFAULT_MAX_ENTRIES_PER_TITLE;
    /**
     * 被上限裁掉的标题 → 裁**前**的总条数。
     * 由 CacheManager.optimize() 在写盘时回填；用于在 UI 上标「已截断」，
     * 杜绝"静默漏报"（用户以为查干净了，其实漏了一大片）。
     */
    this.truncatedTitles = /* @__PURE__ */ new Map();
    this.minTitleLength = 5;
    /** 默认检测 H1~H3（# / ## / ###），与 DEFAULT_SETTINGS 保持一致 */
    this.minHeadingLevel = 1;
    this.maxHeadingLevel = 3;
    /** 排除同一文档内的重复/相似（如网页导出导致同文档 H1/H2 相同） */
    this.excludeSameFile = false;
    /** v2.0.51：是否检测同一文档内的重复标题（复制同一文档多个相同标题时标记）。
     *  与 excludeSameFile 解耦：excludeSameFile 控制"跨文档重复是否排除自身文件"，
     *  本开关单独控制"本文件内重复是否也算重复"。 */
    this.detectSameFileDuplicates = true;
    this.excludeRegexPatterns = [];
    this.statusCallback = null;
    /** v2.0.47 ready 由 false 转 true 时回调，用于通知视图强制刷新（修复"缓存加载后索引长期未就绪"） */
    this.readyListeners = [];
    /** 忽略规则：文件夹/文件名模式 */
    this.ignoreFolderPatterns = [];
    this.ignoreFilePatterns = [];
    this.ignoreTitleRegex = [];
    this.ignoreTitlePatternsSrc = [];
    /** 是否把日期型标题（如 `2026-09-05 星期六`、`2026年9月5日`）排除出重复检测 */
    this.ignoreDateHeadings = false;
    /** 被忽略的标题前缀列表（标题以其中任一开头则排除），如"文章"、"卡片" */
    this.ignoreTitlePrefixes = [];
    this.ignorePrefixSet = /* @__PURE__ */ new Set();
    /**
     * 别名核心键 -> 规范 coreTitle 集合（缺口 C）。
     * 例如 "人民网评：xxx" 与 "xxx" 归一后不同，但二者别名都含 "xxx"，
     * 通过 aliasMap 把二者桥接为同一规范键，避免"以为没收录其实已收录"。
     * 仅用于跨文档 exact 兜底匹配，不参与相似聚类。
     */
    this.aliasMap = /* @__PURE__ */ new Map();
    /** 缺口 C：别名桥接匹配总开关（对应设置 aliasMatching） */
    this.aliasMatching = true;
    /** #1 frontmatter title 识别总开关（对应设置 frontmatterTitle） */
    this.frontmatterTitle = false;
    /** S7 正文级查重总开关（对应设置 bodyDuplicateCheck） */
    this.enableBodyCheck = true;
    /** 索引是否已构建完成（供外部查询，如状态栏/粘贴判定） */
    this.ready = false;
    /** 缓存来源标记：本次启动是从缓存加载 / 全量重建 / 无缓存，供状态栏面板展示 */
    this.cacheLoadedFrom = "none";
    /** 上次缓存写盘时间戳（ms），供状态栏面板展示 */
    this.cacheSavedAt = 0;
    // ===== #11 可观测性埋点 =====
    /** 上次全量重建的耗时（ms），未重建过为 0 */
    this.lastRebuildDurationMs = 0;
    /** 上次缓存加载的耗时（ms），未加载过为 0 */
    this.lastCacheLoadDurationMs = 0;
    /** 累计全量重建次数（启动期内） */
    this.rebuildCount = 0;
    /** P3-4：重建进行中守卫，避免并发/重复触发导致主线程被多次占满 */
    this.rebuildPromise = null;
    /** 累计缓存命中次数（启动期内） */
    this.cacheHitCount = 0;
    /** 累计缓存未命中（需重建）次数（启动期内） */
    this.cacheMissCount = 0;
    /**
     * 上一次正文级查重的读盘失败计数（默认 0）。
     * 存在的意义：worker 里读文件失败历来是 `catch { continue }` 静默吞掉——
     * 仿真桩缺 API 时整套正文查重会「不报错、恒不出组」，名存实亡（2026-10-24 踩过）。
     * 计数器让这种腐烂变聋：仿真/诊断断言它为 0。
     */
    this.bodyScanReadFailures = 0;
    this.app = app2;
  }
  static {
    /** S7 单次正文分析最多读取的文件数（命中过多时截断，避免搜索卡顿） */
    this.MAX_BODY_SCAN_FILES = 12;
  }
  static {
    /** S7 正文分析读盘并发上限 */
    this.BODY_SCAN_CONCURRENCY = 8;
  }
  setStatusCallback(cb) {
    this.statusCallback = cb;
  }
  /**
   * v2.0.47：手动将索引标记为"已就绪"。
   *
   * 用途：缓存反序列化（deserialize）只会填充数据结构，但历史上没有置 ready，
   * 导致 isReady() 长期返回 false，从而搜索模态/字数视图/状态栏「本文 N 处已收录」/
   * 粘贴提示全部短路为"未就绪"。此方法由 cache-manager.load() 在反序列化
   * 成功后调用，统一把 ready 标志归位，并通知已注册的视图刷新回调。
   */
  markReady() {
    const wasReady = this.ready;
    this.ready = true;
    this.indexVersion++;
    if (!wasReady) {
      for (const cb of this.readyListeners) {
        try {
          cb();
        } catch (e) {
          console.warn("ready listener error:", e);
        }
      }
    }
  }
  /**
   * v2.0.47：注册 ready 边沿回调（false→true 时触发一次）。
   * 多次注册会按序调用，全部先注册再一次性触发。
   */
  onReadyChange(cb) {
    this.readyListeners.push(cb);
    if (this.ready) {
      try {
        cb();
      } catch (e) {
        console.warn("ready listener error:", e);
      }
    }
  }
  updateSettings(settings) {
    this.similarityThreshold = settings.similarityThreshold;
    this.enableSimilarity = settings.enableSimilarityDetection;
    if (!this.enableSimilarity) {
      this.similarTitlesCache.clear();
      this.titleToSimilarGroupIndex.clear();
    }
    this.enableAutoClean = settings.enableAutoClean;
    this.cleanSeparators = settings.cleanSeparators;
    this.maxClusteringItems = settings.maxClusteringItems;
    this.maxEntriesPerTitle = normalizeMaxEntriesPerTitle(
      settings.maxEntriesPerTitle ?? DEFAULT_MAX_ENTRIES_PER_TITLE
    );
    this.minTitleLength = settings.minTitleLength ?? 5;
    this.minHeadingLevel = settings.minHeadingLevel ?? 1;
    this.maxHeadingLevel = settings.maxHeadingLevel ?? 3;
    this.excludeSameFile = settings.excludeSameFile ?? false;
    this.detectSameFileDuplicates = settings.detectSameFileDuplicates ?? true;
    this.aliasMatching = settings.aliasMatching ?? true;
    this.frontmatterTitle = settings.frontmatterTitle ?? false;
    this.enableBodyCheck = settings.bodyDuplicateCheck ?? true;
    this.excludePatterns = settings.excludePatterns.map((p) => {
      if (p.startsWith("/") && p.endsWith("/") && p.length > 2) {
        return safeCompileUserRegex(p.slice(1, -1), "");
      }
      const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp("^" + escaped.replace(/\\\*/g, ".*") + "$", "i");
    }).filter((r) => r !== null);
    this.excludeRegexPatterns = (settings.excludeRegexPatterns ?? []).map((p) => safeCompileUserRegex(p, "i")).filter((r) => r !== null);
    this.ignoreFolderPatterns = this.compileGlobPatterns(settings.ignoreFolderPatterns ?? []);
    this.ignoreFilePatterns = this.compileGlobPatterns(settings.ignoreFilePatterns ?? []);
    this.ignoreTitlePatternsSrc = settings.ignoreTitlePatterns ?? [];
    this.ignoreTitleRegex = this.ignoreTitlePatternsSrc.map((p) => safeCompileUserRegex(p, "i")).filter((r) => r !== null);
    this.ignoreDateHeadings = settings.ignoreDateHeadings ?? false;
    this.ignoreTitlePrefixes = settings.ignoreTitlePrefixes ?? [];
    this.ignorePrefixSet = new Set(
      this.ignoreTitlePrefixes.map((p) => p.trim()).filter(Boolean)
    );
  }
  /** 将通配符模式编译为正则 */
  compileGlobPatterns(patterns) {
    return patterns.map((p) => {
      const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(escaped.replace(/\\\*/g, ".*"), "i");
    });
  }
  /** 检查文件路径是否应被忽略（按文件夹/文件名模式） */
  isFileIgnored(filePath) {
    if (this.ignoreFolderPatterns.some((re) => re.test(filePath)))
      return true;
    if (this.ignoreFilePatterns.some((re) => re.test(filePath)))
      return true;
    return false;
  }
  isExcluded(heading) {
    return this.excludePatterns.some((re) => re.test(heading));
  }
  /** 检查标题是否匹配正则排除规则 */
  isExcludedByRegex(heading) {
    return this.excludeRegexPatterns.some((re) => re.test(heading));
  }
  /** 检查标题长度是否不足 */
  isTooShort(heading) {
    if (this.minTitleLength <= 0)
      return false;
    const stripped = heading.trim();
    if (!stripped)
      return true;
    return [...stripped].length < this.minTitleLength;
  }
  /**
   * 判断标题是否为"日期型"：整行基本就是一个日期，可能带星期/分隔符/空白。
   * 用于把"文件系统层级用标题表达"时的日期分组维度（如 `# 2026-09-05 星期六`）排除出重复检测。
   */
  isDateHeading(heading) {
    const s = heading.trim();
    if (!s)
      return false;
    const datePart = "\\d{4}\\s*[-/.\u5E74]\\s*\\d{1,2}\\s*[-/.\u6708]\\s*\\d{1,2}\\s*[\u65E5\u53F7]?";
    const re = new RegExp(
      "^" + datePart + "(?:\\s*(?:\u5468[\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u65E5\u5929]|\u661F\u671F[\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u65E5\u5929]))?(?:\\s*[-\u2013\u2014\xB7:|].*)?\\s*$"
    );
    return re.test(s);
  }
  /** 判断标题是否以被忽略的前缀开头（覆盖卡片/模板固定开头的标题） */
  startsWithIgnorePrefix(heading) {
    if (this.ignorePrefixSet.size === 0)
      return false;
    const s = heading.trim();
    for (const p of this.ignorePrefixSet) {
      if (s.startsWith(p))
        return true;
    }
    return false;
  }
  /**
   * Full rebuild of the heading index from all markdown files.
   */
  async buildFull() {
    if (this.rebuildPromise)
      return this.rebuildPromise;
    this.rebuildPromise = this.doBuildFull();
    try {
      return await this.rebuildPromise;
    } finally {
      this.rebuildPromise = null;
    }
  }
  /**
   * 是否正处于全量重建中（coreToInfos 已清空、正在逐文件重填）。
   * 缓存保存必须避开这个窗口：此刻序列化会把**半个索引**写盘，
   * 而那份缓存版本/指纹都合法，下次启动会被当完好缓存加载 → 静默遗漏大部分标题
   * （2026-10-24 实测事故）。CacheManager.save() 靠此方法做守卫。
   */
  isBuilding() {
    return this.rebuildPromise !== null;
  }
  /**
   * 估算「本应进索引」的文件数：有标题、未被忽略、非收藏备份的 md。
   * 供缓存加载时的饥饿判定用（缓存覆盖的文件数远低于它 → 缓存不可信）。
   * 口径与 indexFile 的准入口径一致，过滤逻辑只此一处，避免两处漂移。
   */
  countCandidateFiles() {
    const files = this.app.vault.getMarkdownFiles();
    let n = 0;
    for (const file of files) {
      if (this.isFileIgnored(file.path))
        continue;
      const cache = this.app.metadataCache.getFileCache(file);
      if (!cache?.headings?.length)
        continue;
      if (isBookmarkBackupCache(cache))
        continue;
      if (isHealthReportCache(cache))
        continue;
      n++;
    }
    return n;
  }
  /**
   * 缓存与全库「对账」：把「有标题但不在索引里」的文件补进来，返回补录文件数。
   *
   * 为什么必须有这一步（2026-10-25 实测事故）：插件停用 / Obsidian 关闭期间整个目录被
   * 拷入库，不会产生任何 create 事件；下次启动只会 load 缓存，**从不与真实文件集合对账**。
   * 测试库实测：缓存覆盖 313 个文件，库里有可索引标题的文件 484 个（差 171 个 / 715 条标题），
   * 而饥饿比例 313/518 = 0.604 高于 0.5 阈值 → 判为「完好缓存」直接加载，
   * 重复检测静默漏掉约 29% 标题，用户只看到「明明重复却不显示」。
   *
   * 与 countCandidateFiles 的区别：那个只数个数（给饥饿判定用），这里要逐文件路径去补录。
   * 准入判断与 indexFile 保持一致（忽略规则 / 收藏备份 / 是否有标题或 frontmatter title）。
   */
  async indexMissingCandidateFiles() {
    if (this.isBuilding())
      return 0;
    const files = this.app.vault.getMarkdownFiles();
    let added = 0;
    for (const file of files) {
      if (this.isFileIgnored(file.path))
        continue;
      if (this.fileHeadings.has(file.path))
        continue;
      const cache = this.app.metadataCache.getFileCache(file);
      if (isBookmarkBackupCache(cache))
        continue;
      if (isHealthReportCache(cache))
        continue;
      const fmTitle = cache?.frontmatter && typeof cache.frontmatter.title === "string" ? cache.frontmatter.title.trim() : "";
      if (!cache?.headings?.length && !fmTitle)
        continue;
      await this.indexFile(file);
      if (this.fileHeadings.has(file.path))
        added++;
    }
    return added;
  }
  async doBuildFull() {
    const start = performance.now();
    this.indexVersion++;
    this.statusCallback?.("Indexing headings...", 0);
    this.exactMap.clear();
    this.coreToInfos.clear();
    this.aliasMap.clear();
    this.similarGroups = [];
    this.titleToSimilarGroupIndex.clear();
    this.allHeadings = [];
    this.fileHeadings.clear();
    this.excludeSet.clear();
    this.truncatedTitles.clear();
    const files = this.app.vault.getMarkdownFiles();
    const totalFiles = files.length;
    let processed = 0;
    const batchSize = 50;
    for (let i = 0; i < files.length; i += batchSize) {
      const batch = files.slice(i, i + batchSize);
      for (const file of batch) {
        await this.indexFile(file);
        processed++;
      }
      const progress = Math.min(100, Math.round(processed / totalFiles * 50));
      this.statusCallback?.(`Indexing headings ${processed}/${totalFiles}...`, progress);
      await this.yieldToUI();
    }
    this.statusCallback?.("Building exact match index...", 50);
    await this.yieldToUI();
    if (this.enableSimilarity) {
      this.statusCallback?.("Clustering similar headings...", 55);
      await this.buildSimilarGroups();
    }
    this.statusCallback?.("Indexing complete!", 100);
    this.dirtyFlag = false;
    this.ready = true;
    this.lastRebuildDurationMs = Math.round(performance.now() - start);
    this.rebuildCount++;
    this.cacheLoadedFrom = "rebuild";
  }
  /**
   * P3-4：后台空闲重建——在浏览器空闲时段分块执行，最大化降低对 UI 的抢占。
   * 内部仍走 buildFull 的并发守卫，重复调用会被合并。适合设置变更后非紧急的重建。
   */
  rebuildInBackground() {
    const idle = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 200));
    idle(() => {
      this.buildFull().catch((e) => console.warn("background rebuild error:", e));
    });
  }
  /** 将单个标题增量加入 exactMap / coreToInfos / aliasMap */
  addHeadingToMaps(info) {
    const key = info.coreTitle;
    let arr = this.exactMap.get(key);
    if (!arr) {
      arr = [];
      this.exactMap.set(key, arr);
    }
    arr.push(info);
    let c = this.coreToInfos.get(key);
    if (!c) {
      c = [];
      this.coreToInfos.set(key, c);
    }
    c.push(info);
    this.registerAliases(info);
  }
  /** 将单个标题的别名键登记到 aliasMap（缺口 C：桥接"人民网评：xxx" 与 "xxx"） */
  registerAliases(info) {
    this.registerAliasesInto(this.aliasMap, info);
  }
  /**
   * 把一条标题的别名键登记到**指定** aliasMap。
   * 反序列化需要构建到局部 map（构建成功后再一次性提交），故抽出可指定目标的底层实现，
   * 保证"从缓存加载"与"增量登记"两条路径的别名口径完全一致。
   *
   * 注意：normalized 在序列化时可能因与 coreTitle 相同而被省略，此处必须兜底，
   * 否则 computeAliasKeys 拿到 undefined 会直接抛错、拖垮整个缓存加载。
   */
  registerAliasesInto(aliasMap, info) {
    const aliases = computeAliasKeys(
      info.original ?? info.coreTitle,
      info.normalized || info.coreTitle,
      this.enableAutoClean,
      this.cleanSeparators
    );
    for (const a of aliases) {
      if (a === info.coreTitle)
        continue;
      let set = aliasMap.get(a);
      if (!set) {
        set = /* @__PURE__ */ new Set();
        aliasMap.set(a, set);
      }
      set.add(info.coreTitle);
    }
  }
  /** 将单个标题从 exactMap / coreToInfos / aliasMap 中移除 */
  removeHeadingFromMaps(info) {
    const key = info.coreTitle;
    const arr = this.exactMap.get(key);
    if (arr) {
      const idx = arr.indexOf(info);
      if (idx >= 0)
        arr.splice(idx, 1);
      if (arr.length === 0)
        this.exactMap.delete(key);
    }
    const c = this.coreToInfos.get(key);
    if (c) {
      const idx = c.indexOf(info);
      if (idx >= 0)
        c.splice(idx, 1);
      if (c.length === 0)
        this.coreToInfos.delete(key);
    }
    this.unregisterAliases(info);
  }
  /** 从 aliasMap 移除单个标题登记的别名（引用计数式：仅当无其他标题使用才删键） */
  unregisterAliases(info) {
    const aliases = computeAliasKeys(
      info.original,
      info.normalized,
      this.enableAutoClean,
      this.cleanSeparators
    );
    for (const a of aliases) {
      if (a === info.coreTitle)
        continue;
      const set = this.aliasMap.get(a);
      if (!set)
        continue;
      set.delete(info.coreTitle);
      if (set.size === 0)
        this.aliasMap.delete(a);
    }
  }
  /**
   * Index a single file's headings.
   */
  async indexFile(file) {
    if (this.isFileIgnored(file.path))
      return;
    const cache = this.app.metadataCache.getFileCache(file);
    if (isBookmarkBackupCache(cache))
      return;
    if (isHealthReportCache(cache))
      return;
    const fmTitle = cache?.frontmatter && typeof cache.frontmatter.title === "string" ? cache.frontmatter.title.trim() : "";
    if (!cache?.headings?.length && !fmTitle)
      return;
    const headings = cache?.headings ?? [];
    if (headings.some((h) => h.level === 1)) {
      try {
        const text = await this.app.vault.cachedRead(file);
        const ds = collectDomainH1s(text.split(/\r?\n/));
        if (ds.length)
          this.domainH1ByFile.set(file.path, ds);
        else
          this.domainH1ByFile.delete(file.path);
      } catch {
        this.domainH1ByFile.delete(file.path);
      }
    } else {
      this.domainH1ByFile.delete(file.path);
    }
    for (let i = 0; i < headings.length; i++) {
      const h = headings[i];
      const original = h.heading;
      if (this.isExcluded(original)) {
        this.excludeSet.add(`${file.path}::${original}`);
        continue;
      }
      if (this.isExcludedByRegex(original)) {
        this.excludeSet.add(`${file.path}::${original}`);
        continue;
      }
      if (this.isTooShort(original)) {
        continue;
      }
      if (this.ignoreTitleRegex.some((re) => re.test(original))) {
        continue;
      }
      if (this.ignoreDateHeadings && this.isDateHeading(original)) {
        continue;
      }
      if (this.startsWithIgnorePrefix(original)) {
        continue;
      }
      if (h.level < this.minHeadingLevel || h.level > this.maxHeadingLevel) {
        continue;
      }
      const normalized = normalize(original);
      let coreTitle;
      if (this.enableAutoClean) {
        coreTitle = cleanTitle(normalized, this.cleanSeparators);
      } else {
        coreTitle = normalized;
      }
      const contentRange = this.calculateContentRange(headings, i);
      const info = {
        original,
        normalized,
        coreTitle,
        level: h.level,
        filePath: file.path,
        position: {
          startLine: h.position.start.line,
          startCol: h.position.start.col,
          endLine: h.position.end.line,
          endCol: h.position.end.col
        },
        contentRange
      };
      this.allHeadings.push(info);
      this.addHeadingToMaps(info);
      let fh = this.fileHeadings.get(file.path);
      if (!fh) {
        fh = [];
        this.fileHeadings.set(file.path, fh);
      }
      fh.push(info);
    }
    if (fmTitle && this.frontmatterTitle && !this.isTooShort(fmTitle) && !this.ignoreTitleRegex.some((re) => re.test(fmTitle)) && !(this.ignoreDateHeadings && this.isDateHeading(fmTitle)) && !this.startsWithIgnorePrefix(fmTitle) && !this.isFileIgnored(file.path)) {
      const normalized = normalize(fmTitle);
      const coreTitle = this.enableAutoClean ? cleanTitle(normalized, this.cleanSeparators) : normalized;
      const info = {
        original: fmTitle,
        normalized,
        coreTitle,
        level: 1,
        filePath: file.path,
        position: { startLine: 0, startCol: 0, endLine: 0, endCol: 0 },
        from: "frontmatter"
      };
      this.allHeadings.push(info);
      this.addHeadingToMaps(info);
      let fh = this.fileHeadings.get(file.path);
      if (!fh) {
        fh = [];
        this.fileHeadings.set(file.path, fh);
      }
      fh.push(info);
    }
  }
  /**
   * Calculate the content range (start/end lines) for a heading.
   */
  calculateContentRange(headings, currentIndex) {
    const currentHeading = headings[currentIndex];
    const currentLevel = currentHeading.level;
    const currentStartLine = currentHeading.position.start.line;
    for (let j = currentIndex + 1; j < headings.length; j++) {
      const next = headings[j];
      if (next.level <= currentLevel) {
        return {
          startLine: currentStartLine + 1,
          endLine: next.position.start.line - 1
        };
      }
    }
    return {
      startLine: currentStartLine + 1,
      endLine: -1
    };
  }
  /**
   * Build similar groups using bucketed Dice coefficient clustering.
   */
  async buildSimilarGroups() {
    this.indexVersion++;
    this.similarGroups = [];
    this.titleToSimilarGroupIndex.clear();
    const uniqueCoreTitles = /* @__PURE__ */ new Map();
    for (const [key, infos] of this.coreToInfos) {
      const active = infos.filter((i) => !this.isDomainContainer(i.filePath, i.position.startLine));
      if (active.length > 0) {
        uniqueCoreTitles.set(key, active);
      }
    }
    const titles = Array.from(uniqueCoreTitles.keys());
    if (titles.length === 0)
      return;
    if (titles.length > this.maxClusteringItems) {
      console.warn(`Heading Duplicate Detector: Too many unique titles (${titles.length}), skipping similarity clustering`);
      return;
    }
    const buckets = /* @__PURE__ */ new Map();
    for (const title of titles) {
      const len = title.length;
      let bucketKey;
      if (len <= 5)
        bucketKey = "1-5";
      else if (len <= 10)
        bucketKey = "6-10";
      else if (len <= 20)
        bucketKey = "11-20";
      else if (len <= 40)
        bucketKey = "21-40";
      else if (len <= 80)
        bucketKey = "41-80";
      else
        bucketKey = "81+";
      if (!buckets.has(bucketKey))
        buckets.set(bucketKey, []);
      buckets.get(bucketKey).push(title);
    }
    const finalBuckets = [];
    for (const bucket of buckets.values()) {
      if (bucket.length <= 200) {
        finalBuckets.push(bucket);
      } else {
        const subBuckets = /* @__PURE__ */ new Map();
        for (const title of bucket) {
          const firstChar = title.charAt(0);
          if (!subBuckets.has(firstChar))
            subBuckets.set(firstChar, []);
          subBuckets.get(firstChar).push(title);
        }
        for (const sub of subBuckets.values()) {
          if (sub.length > 0)
            finalBuckets.push(sub);
        }
      }
    }
    const parent = /* @__PURE__ */ new Map();
    const find = (x) => {
      if (!parent.has(x))
        parent.set(x, x);
      let r = x;
      while (parent.get(r) !== void 0 && parent.get(r) !== r) {
        r = parent.get(r);
      }
      let cur = x;
      while (parent.get(cur) !== void 0 && parent.get(cur) !== cur && parent.get(cur) !== r) {
        const nxt = parent.get(cur);
        parent.set(cur, r);
        cur = nxt;
      }
      return r;
    };
    const union = (a, b) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb)
        parent.set(ra, rb);
    };
    let comparisons = 0;
    let batchComparisons = 0;
    const YIELD_INTERVAL = 5e3;
    const totalBuckets = finalBuckets.length || 1;
    for (let bi = 0; bi < finalBuckets.length; bi++) {
      const bucket = finalBuckets[bi];
      const n = bucket.length;
      if (n > 1) {
        const candidates = this.buildCandidatePairs(bucket);
        for (const [a, partners] of candidates) {
          for (const b of partners) {
            if (a >= b)
              continue;
            const coeff = diceCoefficient(a, b);
            if (coeff >= this.similarityThreshold)
              union(a, b);
            comparisons++;
            batchComparisons++;
          }
          if (batchComparisons >= YIELD_INTERVAL) {
            batchComparisons = 0;
            await this.yieldToUI();
          }
        }
      }
      const progress = 55 + Math.round((bi + 1) / totalBuckets * 40);
      this.statusCallback?.(`Clustering similar headings...`, progress);
      await this.yieldToUI();
    }
    const groupMap = /* @__PURE__ */ new Map();
    for (const title of titles) {
      const root = find(title);
      if (!groupMap.has(root))
        groupMap.set(root, /* @__PURE__ */ new Set());
      groupMap.get(root).add(title);
    }
    this.similarGroups = Array.from(groupMap.values()).filter((group) => group.size > 1);
    this.titleToSimilarGroupIndex.clear();
    for (let gi = 0; gi < this.similarGroups.length; gi++) {
      for (const title of this.similarGroups[gi]) {
        this.titleToSimilarGroupIndex.set(title, gi);
      }
    }
    this.similarTitlesCache = /* @__PURE__ */ new Set();
    for (const group of this.similarGroups) {
      for (const title of group)
        this.similarTitlesCache.add(title);
    }
    this.statusCallback?.(`Found ${this.similarGroups.length} similar groups`, 95);
  }
  /**
   * B2 修复：基于 token 倒排索引生成候选相似对。
   * 把每个标题规范化为「词 token + 字符 bigram」集合，token→titles 倒排，
   * 再为每个标题收集"共享任一 token"的其它标题。这样只需对真正可能相似的
   * 候选对做 dice 比较，整体比较次数从 O(n²) 降到 O(n·k)。
   */
  buildCandidatePairs(bucket) {
    const tokenToTitles = /* @__PURE__ */ new Map();
    for (const t of bucket) {
      for (const tok of _HeadingIndex.tokensOf(t)) {
        let arr = tokenToTitles.get(tok);
        if (!arr) {
          arr = [];
          tokenToTitles.set(tok, arr);
        }
        arr.push(t);
      }
    }
    const result = /* @__PURE__ */ new Map();
    for (const t of bucket) {
      const cands = /* @__PURE__ */ new Set();
      for (const tok of _HeadingIndex.tokensOf(t)) {
        for (const other of tokenToTitles.get(tok) ?? []) {
          if (other !== t)
            cands.add(other);
        }
      }
      result.set(t, cands);
    }
    return result;
  }
  /** 标题 → token 集合：词（按非词字符切分）+ 字符 bigram（覆盖 CJK 复合词） */
  static tokensOf(t) {
    const norm = t.toLowerCase();
    const out = /* @__PURE__ */ new Set();
    const words = norm.split(/[^一-龥a-z0-9]+/i).filter((w) => w.length > 0);
    for (const w of words)
      out.add(w);
    for (let i = 0; i + 1 < norm.length; i++)
      out.add(norm.slice(i, i + 2));
    return Array.from(out);
  }
  // ===== Query Methods =====
  /** S5：按文件 + 行号判定，绝不按标题文本 —— 真有一篇叫《联邦司法》的文章不能被误伤。 */
  isDomainContainer(filePath, line) {
    const ds = this.domainH1ByFile.get(filePath);
    return !!ds && ds.some((d) => d.line === line);
  }
  /** S5：某文件的领域容器 H1（作者汇总「按领域分组」用）。 */
  getDomainH1s(filePath) {
    return this.domainH1ByFile.get(filePath) ?? [];
  }
  /** S5：全库领域容器 H1，扁平化成带 filePath 的数组。 */
  getAllDomainH1s() {
    const out = [];
    for (const [filePath, ds] of this.domainH1ByFile) {
      for (const d of ds)
        out.push({ ...d, filePath });
    }
    return out;
  }
  /**
   * S5：从缓存恢复后补扫领域标记（缓存里不存这个派生信息，故不改缓存格式、不 bump 版本）。
   * 后台执行，每 40 篇让出一次事件循环；读失败只降级，不影响其它功能。
   */
  async refreshDomainH1s() {
    const paths = /* @__PURE__ */ new Set();
    for (const h of this.allHeadings) {
      if (h.level === 1)
        paths.add(h.filePath);
    }
    let n = 0;
    for (const p of paths) {
      const f = this.app.vault.getAbstractFileByPath(p);
      if (!f)
        continue;
      try {
        const text = await this.app.vault.cachedRead(f);
        const ds = collectDomainH1s(text.split(/\r?\n/));
        if (ds.length)
          this.domainH1ByFile.set(p, ds);
        else
          this.domainH1ByFile.delete(p);
      } catch {
        this.domainH1ByFile.delete(p);
      }
      if (++n % 40 === 0)
        await this.yieldToUI();
    }
  }
  getExactDuplicates(coreTitle) {
    const arr = this.exactMap.get(coreTitle) ?? [];
    if (!this.domainH1ByFile.size)
      return arr;
    return arr.filter((i) => !this.isDomainContainer(i.filePath, i.position.startLine));
  }
  /**
   * v2.0.51：本文件内重复检测。返回与给定标题 coreTitle 相同、且同属 filePath 的
   * 其它标题位置（排除调用者传入的自身行号），用于"复制同一文档内多个相同标题"时
   * 仍能标记为重复。与 excludeSameFile（跨文档是否排除自身）解耦：无论跨文档如何配置，
   * 本文件内重复都可单独开关（见 detectSameFileDuplicates）。
   *
   * @param filePath 当前文件
   * @param coreTitle 归一后的 coreTitle
   * @param excludeLine 自身行号（0-based），用于排除自己
   */
  sameFileDuplicates(filePath, coreTitle, excludeLine) {
    return (this.exactMap.get(coreTitle) ?? []).filter(
      (i) => i.filePath === filePath && i.position.startLine !== excludeLine
    );
  }
  /** v2.0.51：读取"同文档重复检测"开关状态（供字数视图判定用） */
  detectSameFileDuplicatesEnabled() {
    return this.detectSameFileDuplicates;
  }
  /**
   * 公开查询：给定一个"原始标题"，返回它在库内的完整命中情况。
   * 统一走归一化 → autoClean → 精确/别名兜底链路，供搜索模态等外部入口复用，
   * 避免调用方自行猜测 coreTitle 的归一规则。
   *
   * @param original 用户输入的原始标题（未归一化）
   * @param excludePath 可选，排除该路径下的命中（如查"当前文件之外"的重复）
   * @returns kind: "exact" | "similar" | "alias" | null；hits 为命中的 HeadingInfo（已排除 excludePath）
   */
  searchTitle(original, excludePath) {
    const normalized = normalize(original);
    const coreTitle = this.enableAutoClean ? cleanTitle(normalized, this.cleanSeparators) : normalized;
    const filter = (arr) => excludePath ? arr.filter((i) => i.filePath !== excludePath) : arr;
    const exact = filter(this.getExactDuplicates(coreTitle));
    if (exact.length > 0) {
      return { kind: "exact", hits: exact };
    }
    if (this.aliasMatching) {
      const canonicalKeys = /* @__PURE__ */ new Set();
      const direct = this.aliasMap.get(coreTitle);
      if (direct)
        for (const k of direct)
          canonicalKeys.add(k);
      const aliases = computeAliasKeys(original, normalized, this.enableAutoClean, this.cleanSeparators);
      for (const a of aliases) {
        const set = this.aliasMap.get(a);
        if (set)
          for (const k of set)
            canonicalKeys.add(k);
      }
      for (const k of canonicalKeys) {
        if (k === coreTitle)
          continue;
        const r = filter(this.exactMap.get(k) ?? []);
        if (r.length > 0)
          return { kind: "alias", hits: r };
      }
    }
    if (this.enableSimilarity) {
      const similar = filter(this.getSimilarGroup(coreTitle));
      if (similar.length > 0) {
        return { kind: "similar", hits: similar };
      }
    }
    if (coreTitle.length >= 2) {
      const subHits = [];
      const seen = /* @__PURE__ */ new Set();
      const MAX_SUB = 200;
      outer:
        for (const key of this.coreToInfos.keys()) {
          if (!(key.includes(coreTitle) || coreTitle.includes(key)))
            continue;
          const arr = this.coreToInfos.get(key) ?? [];
          for (const info of arr) {
            if (excludePath && info.filePath === excludePath)
              continue;
            const k = `${info.filePath}::${info.position.startLine}`;
            if (seen.has(k))
              continue;
            seen.add(k);
            subHits.push(info);
            if (subHits.length >= MAX_SUB)
              break outer;
          }
        }
      if (subHits.length > 0)
        return { kind: "substring", hits: subHits };
    }
    return { kind: null, hits: [] };
  }
  /**
   * S7 正文级查重：给定某 coreTitle，读取其精确/相似命中的全部标题所在文件正文，
   * 计算正文指纹并按指纹分组，找出「标题不同、但正文内容高度一致」的摘录组
   * （典型场景：同一段微信摘录被不同人起了不同标题分别保存）。
   * 仅对 enableBodyCheck 开启且命中 ≥ 2 才工作，避免无谓读盘。
   * @returns 正文重复组（每组 ≥ 2 条且 coreTitle 不完全相同）
   */
  async getBodyDuplicateAnalysis(coreTitle) {
    this.bodyScanReadFailures = 0;
    if (!this.enableBodyCheck)
      return [];
    const related = [...this.getExactDuplicates(coreTitle)];
    if (this.enableSimilarity)
      related.push(...this.getSimilarGroup(coreTitle));
    const seen = /* @__PURE__ */ new Set();
    const unique = related.filter((i) => {
      const k = `${i.filePath}::${i.position.startLine}`;
      if (seen.has(k))
        return false;
      seen.add(k);
      return true;
    });
    if (unique.length < 2) {
      this.bodyScanReadFailures = 0;
      return [];
    }
    const scanList = unique.slice(0, _HeadingIndex.MAX_BODY_SCAN_FILES);
    const entries = [];
    let cursor = 0;
    const worker = async () => {
      while (cursor < scanList.length) {
        const info = scanList[cursor++];
        const file = this.app.vault.getAbstractFileByPath(info.filePath);
        if (!(file instanceof TFile))
          continue;
        let content;
        try {
          content = await this.app.vault.cachedRead(file);
        } catch {
          this.bodyScanReadFailures++;
          continue;
        }
        const fp = this.bodyFingerprint(this.extractBodyText(content, info));
        if (!fp)
          continue;
        entries.push({ info, fp });
      }
    };
    const workerCount = Math.min(_HeadingIndex.BODY_SCAN_CONCURRENCY, scanList.length);
    const workers = [];
    for (let i = 0; i < workerCount; i++)
      workers.push(worker());
    await Promise.all(workers);
    const byFp = /* @__PURE__ */ new Map();
    for (const e of entries) {
      const arr = byFp.get(e.fp);
      if (arr)
        arr.push(e.info);
      else
        byFp.set(e.fp, [e.info]);
    }
    const groups = [];
    for (const arr of byFp.values()) {
      if (arr.length < 2)
        continue;
      const distinctTitles = new Set(arr.map((i) => i.coreTitle));
      if (distinctTitles.size >= 2)
        groups.push(arr);
    }
    return groups;
  }
  /** 抽取某标题章节的正文文本（基于 contentRange，兜底到标题下一行到文件末） */
  extractBodyText(content, info) {
    const lines = content.split("\n");
    const from = info.contentRange?.startLine ?? info.position.startLine + 1;
    let to = info.contentRange?.endLine ?? -1;
    if (to < 0 || to >= lines.length)
      to = lines.length - 1;
    if (from > to || from < 0)
      return "";
    return lines.slice(from, to + 1).join("\n");
  }
  /** 正文指纹：去除空白+小写后做 djb2 哈希，并附长度分桶，降低"前缀不同但整体相近"的漏判 */
  bodyFingerprint(body) {
    const norm = body.replace(/\s+/g, "").toLowerCase();
    if (norm.length < 20)
      return "";
    let h = 5381;
    for (let i = 0; i < norm.length; i++) {
      h = (Math.imul(h, 33) ^ norm.charCodeAt(i)) >>> 0;
    }
    const lenBucket = Math.floor(norm.length / 200);
    return `${lenBucket}:${(h >>> 0).toString(16)}`;
  }
  getSimilarGroup(coreTitle) {
    if (!this.enableSimilarity)
      return [];
    const idx = this.titleToSimilarGroupIndex.get(coreTitle);
    if (idx === void 0)
      return [];
    const group = this.similarGroups[idx];
    const result = [];
    for (const title of group) {
      const infos = this.coreToInfos.get(title);
      if (infos)
        result.push(...infos);
    }
    return result;
  }
  /** 返回与指定标题相似的其他标题（用于合并导出；merge-exporter 依赖此方法） */
  getSimilarTitles(coreTitle) {
    if (!this.enableSimilarity)
      return [];
    const idx = this.titleToSimilarGroupIndex.get(coreTitle);
    if (idx === void 0)
      return [];
    const res = [];
    for (const t of this.similarGroups[idx]) {
      if (t !== coreTitle)
        res.push(t);
    }
    return res;
  }
  /**
   * Get all headings related to the given heading.
   * Priority: exact duplicates > similar group > empty.
   * Deduplicates by (filePath, startLine) to avoid returning the same heading twice
   * when it appears in both exactMap and similarGroup.
   */
  getAllRelated(coreTitle) {
    const seen = /* @__PURE__ */ new Set();
    const result = [];
    const addUnique = (infos) => {
      for (const info of infos) {
        const key = `${info.filePath}::${info.position.startLine}`;
        if (!seen.has(key)) {
          seen.add(key);
          result.push(info);
        }
      }
    };
    const exact = this.getExactDuplicates(coreTitle);
    addUnique(exact);
    if (exact.length <= 1 && this.enableSimilarity) {
      const similar = this.getSimilarGroup(coreTitle);
      addUnique(similar);
    }
    return result;
  }
  isExactDuplicate(coreTitle) {
    const infos = this.exactMap.get(coreTitle);
    return infos !== void 0 && infos.length > 1;
  }
  isSimilarDuplicate(coreTitle) {
    if (!this.enableSimilarity)
      return false;
    if (this.isExactDuplicate(coreTitle))
      return false;
    return this.similarTitlesCache.has(coreTitle);
  }
  getDuplicateStatus(coreTitle) {
    if (this.isExactDuplicate(coreTitle))
      return "exact";
    if (this.isSimilarDuplicate(coreTitle))
      return "similar";
    return "none";
  }
  /**
   * 返回某 coreTitle 被判为重复的人类可读「判定依据」，供 UI tooltip 展示，
   * 让用户看懂为什么标红：是完全重复（同名跨 N 文件），还是相似标题（最高相似度多少、阈值多少）。
   * 仅 exact / similar 两种；别名桥接是内部匹配细节，不在此暴露。
   */
  getDuplicateReason(coreTitle) {
    if (!this.ready)
      return { kind: "none", text: "" };
    if (this.isExactDuplicate(coreTitle)) {
      const all = this.exactMap.get(coreTitle) ?? [];
      const files = new Set(all.map((i) => i.filePath));
      return {
        kind: "exact",
        text: `\u5B8C\u5168\u91CD\u590D\uFF1A\u5E93\u5185 ${all.length} \u5904\u540C\u540D\uFF0C\u8DE8 ${files.size} \u4E2A\u6587\u4EF6\uFF08\u6807\u9898\u6587\u672C\u5F52\u4E00\u540E\u5B8C\u5168\u4E00\u81F4\uFF09`
      };
    }
    if (this.isSimilarDuplicate(coreTitle)) {
      const group = this.getSimilarGroup(coreTitle);
      let maxCoeff = 0;
      for (const other of group) {
        if (other.coreTitle === coreTitle)
          continue;
        const c = this.getSimilarity(coreTitle, other.coreTitle);
        if (c > maxCoeff)
          maxCoeff = c;
      }
      const pct = Math.round(maxCoeff * 100);
      const thr = Math.round(this.similarityThreshold * 100);
      return {
        kind: "similar",
        text: `\u76F8\u4F3C\u6807\u9898\uFF1A\u4E0E\u540C\u7EC4\u5176\u4ED6\u6807\u9898\u6700\u9AD8\u76F8\u4F3C\u5EA6\u7EA6 ${pct}%\uFF08\u5224\u5B9A\u9608\u503C ${thr}%\uFF09\uFF0C\u5E76\u975E\u5B8C\u5168\u540C\u540D`
      };
    }
    return { kind: "none", text: "" };
  }
  /**
   * 判断某个标题是否在「其它文件」中存在重复/相似（跨文档）。
   * 与高亮器 cross 判定一致：要求存在不同于 currentPath 的文件出现该标题。
   * @returns "exact" | "similar" 表示跨库重复类型，否则 null
   */
  getCrossDuplicate(currentPath, coreTitle) {
    const exact = this.getExactDuplicates(coreTitle);
    if (exact.length > 0) {
      const otherFiles = new Set(
        exact.filter((i) => i.filePath !== currentPath).map((i) => i.filePath)
      );
      if (otherFiles.size >= 1)
        return "exact";
    }
    if (this.enableSimilarity) {
      const similar = this.getSimilarGroup(coreTitle);
      if (similar.length > 0) {
        const otherFiles = new Set(
          similar.filter((i) => i.filePath !== currentPath).map((i) => i.filePath)
        );
        if (otherFiles.size >= 1)
          return "similar";
      }
    }
    return this.resolveCrossViaAlias(currentPath, coreTitle);
  }
  /**
   * 缺口 C：通过别名桥接查找跨文档精确重复。
   * 当标题的主 coreTitle 在库里没有直接跨文件命中时，用其别名键去 aliasMap
   * 找"规范键"，再检查该规范键是否有其它文件的精确重复。
   * 仅用于 exact 兜底，不引入相似匹配，避免误报扩散。
   */
  /** 计算某标题文本对应的 coreTitle（与索引时一致），供外部构造 HeadingInfo 用 */
  computeCoreTitle(text) {
    const normalized = normalize(text);
    return this.enableAutoClean ? cleanTitle(normalized, this.cleanSeparators) : normalized;
  }
  resolveCrossViaAlias(currentPath, coreTitle) {
    if (!this.aliasMatching)
      return null;
    const aliasHits = this.aliasMap.get(coreTitle);
    const canonicalKeys = /* @__PURE__ */ new Set();
    if (aliasHits)
      for (const k of aliasHits)
        canonicalKeys.add(k);
    const aliases = computeAliasKeys(coreTitle, coreTitle, this.enableAutoClean, this.cleanSeparators);
    for (const a of aliases) {
      const set = this.aliasMap.get(a);
      if (set)
        for (const k of set)
          canonicalKeys.add(k);
    }
    for (const k of canonicalKeys) {
      if (k === coreTitle)
        continue;
      const infos = this.exactMap.get(k);
      if (infos && infos.length > 1) {
        const otherFiles = new Set(
          infos.filter((i) => i.filePath !== currentPath).map((i) => i.filePath)
        );
        if (otherFiles.size >= 1)
          return "exact";
      }
    }
    return null;
  }
  /**
   * 缺口 E 辅助：给定一个"未归一化的原始标题"，返回它在库里所有跨文档重复的
   * 规范标题信息（含别名桥接）。用于粘贴/输入时的主动"已收录"提示。
   * @returns 命中的 HeadingInfo 数组（来自库里其它文件），为空表示未收录
   */
  findCollectedElsewhere(currentPath, originalTitle) {
    if (!this.aliasMatching) {
      const coreTitle2 = this.enableAutoClean ? cleanTitle(normalize(originalTitle), this.cleanSeparators) : normalize(originalTitle);
      return (this.exactMap.get(coreTitle2) ?? []).filter(
        (i) => i.filePath !== currentPath
      );
    }
    const normalized = normalize(originalTitle);
    const coreTitle = this.enableAutoClean ? cleanTitle(normalized, this.cleanSeparators) : normalized;
    const collect = (key) => {
      const infos = this.exactMap.get(key);
      if (!infos)
        return [];
      return infos.filter((i) => i.filePath !== currentPath);
    };
    const result = collect(coreTitle);
    if (result.length > 0)
      return result;
    const canonicalKeys = /* @__PURE__ */ new Set();
    const direct = this.aliasMap.get(coreTitle);
    if (direct)
      for (const k of direct)
        canonicalKeys.add(k);
    const aliases = computeAliasKeys(originalTitle, normalized, this.enableAutoClean, this.cleanSeparators);
    for (const a of aliases) {
      const set = this.aliasMap.get(a);
      if (set)
        for (const k of set)
          canonicalKeys.add(k);
    }
    for (const k of canonicalKeys) {
      if (k === coreTitle)
        continue;
      const r = collect(k);
      if (r.length > 0)
        return r;
    }
    return [];
  }
  isHeadingExcluded(filePath, heading) {
    return this.excludeSet.has(`${filePath}::${heading}`);
  }
  getExactGroups() {
    const groups = /* @__PURE__ */ new Map();
    for (const [key, infos] of this.exactMap) {
      if (infos.length > 1) {
        groups.set(key, infos);
      }
    }
    return groups;
  }
  getSimilarGroups() {
    return this.similarGroups;
  }
  getSimilarity(a, b) {
    return diceCoefficient(a, b);
  }
  getFileHeadings(filePath) {
    return this.fileHeadings.get(filePath) ?? [];
  }
  /** 索引是否已就绪（供状态栏/粘贴判定等外部查询） */
  isReady() {
    return this.ready;
  }
  // ===== Incremental Update =====
  /**
   * Remove all entries for a file from the index.
   */
  removeFile(filePath) {
    this.indexVersion++;
    const removed = this.fileHeadings.get(filePath);
    if (removed) {
      for (const info of removed)
        this.removeHeadingFromMaps(info);
      this.fileHeadings.delete(filePath);
    }
    this.domainH1ByFile.delete(filePath);
    this.allHeadings = this.allHeadings.filter((h) => h.filePath !== filePath);
    this.dirtyFlag = true;
  }
  /**
   * Update a file in the index (remove old + re-index).
   */
  async updateFile(file) {
    this.indexVersion++;
    const beforeTitles = new Set((this.fileHeadings.get(file.path) ?? []).map((h) => h.coreTitle));
    const wasDirty = this.dirtyFlag;
    this.removeFile(file.path);
    await this.indexFile(file);
    const afterTitles = new Set((this.fileHeadings.get(file.path) ?? []).map((h) => h.coreTitle));
    let sameTitles = beforeTitles.size === afterTitles.size;
    if (sameTitles) {
      for (const t of beforeTitles) {
        if (!afterTitles.has(t)) {
          sameTitles = false;
          break;
        }
      }
    }
    this.dirtyFlag = wasDirty || !sameTitles;
  }
  /**
   * Rebuild similar groups if dirty flag is set.
   * @returns 是否真的执行了重建（false 表示无需重建，可直接跳过缓存写入）
   */
  async rebuildIfDirty() {
    if (this.dirtyFlag && this.enableSimilarity) {
      await this.buildSimilarGroups();
      this.dirtyFlag = false;
      return true;
    }
    return false;
  }
  /**
   * 仅重算相似组（复用已有 exactMap，跳过全文件重扫）。
   * 供「相似度阈值 / 相似检测开关」变更后即时刷新——这两类设置不影响 exact 索引（coreTitle 不变），
   * 没必要像 rebuildIndex() 那样重新扫描全库 metadataCache。忽略 dirtyFlag 强制重算。
   */
  async rebuildSimilarGroupsOnly() {
    if (!this.ready)
      return false;
    if (!this.enableSimilarity) {
      this.similarGroups = [];
      this.similarTitlesCache.clear();
      this.titleToSimilarGroupIndex.clear();
      return true;
    }
    await this.buildSimilarGroups();
    return true;
  }
  // ===== 「单标题条数上限」相关（v2026.11.03）=====
  /**
   * 记录本次写盘时被上限裁掉的标题（标题 → 裁前总条数）。
   * 由 CacheManager.optimize() 在裁剪后回填；空表示没裁过任何标题。
   */
  setTruncatedTitles(map) {
    const next = /* @__PURE__ */ new Map();
    const entries = map instanceof Map ? map.entries() : Object.entries(map);
    for (const [k, v] of entries) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0)
        next.set(k, n);
    }
    this.truncatedTitles = next;
  }
  /** 某标题被上限裁掉了多少条（0 = 没裁过 / 全部保留）。 */
  getTruncatedCount(title) {
    return this.truncatedTitles.get(title) ?? 0;
  }
  /** 全部被裁标题 → 裁前总条数（副本，调用方改不动内部状态）。 */
  getTruncatedTitles() {
    return new Map(this.truncatedTitles);
  }
  /** 当前生效的单标题条数上限（供设置面板与诊断显示）。 */
  getMaxEntriesPerTitle() {
    return this.maxEntriesPerTitle;
  }
  // ===== Serialization =====
  /**
   * H2 修复：索引设置指纹。凡影响"哪些标题会被收进索引"以及"coreTitle 如何归一化"
   * 的配置项都纳入指纹；任一项变化都会让旧缓存失效并触发全量重建。
   * 解决历史问题：缓存结构合法但口径已变（例如 minTitleLength/maxHeadingLevel/cleanSeparators
   * 改动后旧缓存仍含应被排除的标题），上层按 length>0 判定"缓存有效"→ 长期漏报。
   */
  settingsFingerprint() {
    return JSON.stringify([
      CACHE_FORMAT_VERSION,
      this.minTitleLength,
      this.minHeadingLevel,
      this.maxHeadingLevel,
      this.excludeSameFile,
      this.detectSameFileDuplicates,
      this.similarityThreshold,
      this.enableSimilarity,
      this.enableAutoClean,
      this.cleanSeparators,
      this.maxClusteringItems,
      // v2026.11.03：单标题条数上限也进指纹 —— 改了它，旧的（可能被裁过的）缓存必须作废重建，
      // 否则"上次裁掉了 718 条"这件事会一直留在缓存里，用户改大设置也看不到那些条目。
      this.maxEntriesPerTitle,
      this.aliasMatching,
      this.frontmatterTitle,
      this.ignoreTitlePatternsSrc,
      this.ignoreDateHeadings,
      this.ignoreTitlePrefixes,
      this.excludePatterns.map(String),
      this.excludeRegexPatterns.map(String),
      this.ignoreFolderPatterns.map(String),
      this.ignoreFilePatterns.map(String)
    ]);
  }
  serialize() {
    const pool = /* @__PURE__ */ new Map();
    const fpOf = (filePath) => {
      let idx = pool.get(filePath);
      if (idx === void 0) {
        idx = pool.size;
        pool.set(filePath, idx);
      }
      return idx;
    };
    const similarGroups = this.similarGroups.map((g) => Array.from(g));
    const coreToInfos = {};
    for (const [key, infos] of this.coreToInfos) {
      coreToInfos[key] = infos.map((info) => encodeHeadingTuple(info, fpOf(info.filePath)));
    }
    return {
      // H2 修复：写入缓存头（格式版本 + 设置指纹），供加载时校验
      version: CACHE_FORMAT_VERSION,
      settingsFingerprint: this.settingsFingerprint(),
      stringPool: Array.from(pool.keys()),
      similarGroups,
      coreToInfos,
      ignoredTitles: Array.from(this.ignoredTitles),
      lastUpdate: Date.now(),
      // v2026.11.03：被裁掉的标题留痕（标题 → 裁前条数）。
      // 注意：写盘时 CacheManager.optimize() 会用**本次实际裁剪结果**覆盖这一项，
      // 所以这里落的是"当前已知"值，optimize 落的是"本次真值"。
      truncatedTitles: Object.fromEntries(this.truncatedTitles)
    };
  }
  /**
   * H2 修复：反序列化。
   * 关键改进：
   *  1) 加载前先做缓存头 + 结构校验，任何一项不通过直接抛错 → 由 CacheManager 捕获并 reset，
   *     避免"非空但残缺"的索引被上层误判为有效 → 永不重建（历史长期漏报根因）。
   *  2) 全部构建到局部变量，成功后再一次性提交，中途抛错不会留下半吊子状态。
   *  3) 重建 titleToSimilarGroupIndex 反向索引，修复"从缓存加载后相似组查询恒为空"
   *     （getSimilarGroup/getSimilarTitles 一直返回 []，相似重复不显示，直到改动文件触发重建）。
   */
  deserialize(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("\u7F13\u5B58\u6570\u636E\u4E3A\u7A7A\u6216\u683C\u5F0F\u975E\u6CD5");
    }
    if (data.version !== CACHE_FORMAT_VERSION) {
      throw new Error(
        `\u7F13\u5B58\u683C\u5F0F\u7248\u672C\u4E0D\u5339\u914D\uFF08${data.version} \u2260 ${CACHE_FORMAT_VERSION}\uFF09\uFF0C\u9700\u5168\u91CF\u91CD\u5EFA`
      );
    }
    const fp = this.settingsFingerprint();
    if (typeof data.settingsFingerprint === "string" && data.settingsFingerprint !== fp) {
      throw new Error("\u7F13\u5B58\u4E0E\u5F53\u524D\u7D22\u5F15\u8BBE\u7F6E\u4E0D\u5339\u914D\uFF08\u8BBE\u7F6E\u53E3\u5F84\u5DF2\u53D8\u66F4\uFF09\uFF0C\u9700\u5168\u91CF\u91CD\u5EFA");
    }
    if (!data.coreToInfos || typeof data.coreToInfos !== "object") {
      throw new Error("\u7F13\u5B58 coreToInfos \u7F3A\u5931\u6216\u683C\u5F0F\u975E\u6CD5");
    }
    if (!Array.isArray(data.similarGroups)) {
      throw new Error("\u7F13\u5B58 similarGroups \u7F3A\u5931\u6216\u683C\u5F0F\u975E\u6CD5");
    }
    if (!Array.isArray(data.stringPool)) {
      throw new Error("\u7F13\u5B58 stringPool \u7F3A\u5931\u6216\u683C\u5F0F\u975E\u6CD5\uFF08v3 \u8D77\u5FC5\u586B\uFF09");
    }
    this.truncatedTitles = /* @__PURE__ */ new Map();
    if (data.truncatedTitles && typeof data.truncatedTitles === "object") {
      for (const [k, v] of Object.entries(data.truncatedTitles)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0)
          this.truncatedTitles.set(k, n);
      }
    }
    const pool = data.stringPool;
    const coreToInfos = /* @__PURE__ */ new Map();
    for (const [k, v] of Object.entries(data.coreToInfos)) {
      if (!Array.isArray(v))
        throw new Error(`\u7F13\u5B58\u6761\u76EE\u683C\u5F0F\u975E\u6CD5: ${k}`);
      coreToInfos.set(
        k,
        v.map((t) => decodeHeadingTuple(t, k, pool[t[1]] ?? ""))
      );
    }
    const exactMap = new Map(Array.from(coreToInfos, ([k, v]) => [k, v.slice()]));
    const similarGroups = data.similarGroups.map((g) => new Set(g)).filter((g) => g.size > 1);
    const similarTitlesCache = /* @__PURE__ */ new Set();
    for (const group of similarGroups) {
      for (const title of group)
        similarTitlesCache.add(title);
    }
    const allHeadings = [];
    const fileHeadings = /* @__PURE__ */ new Map();
    const aliasMap = /* @__PURE__ */ new Map();
    for (const [k, infos] of coreToInfos) {
      const seenOriginals = /* @__PURE__ */ new Set();
      for (const info of infos) {
        allHeadings.push(info);
        const originalKey = info.original ?? k;
        if (!seenOriginals.has(originalKey)) {
          seenOriginals.add(originalKey);
          if (seenOriginals.size <= 5) {
            this.registerAliasesInto(aliasMap, {
              ...info,
              normalized: info.normalized || info.coreTitle
            });
          }
        }
        let fh = fileHeadings.get(info.filePath);
        if (!fh) {
          fh = [];
          fileHeadings.set(info.filePath, fh);
        }
        fh.push(info);
      }
    }
    const titleToSimilarGroupIndex = /* @__PURE__ */ new Map();
    for (let gi = 0; gi < similarGroups.length; gi++) {
      for (const title of similarGroups[gi]) {
        titleToSimilarGroupIndex.set(title, gi);
      }
    }
    this.coreToInfos = coreToInfos;
    this.exactMap = exactMap;
    this.aliasMap = aliasMap;
    this.similarGroups = similarGroups;
    this.similarTitlesCache = similarTitlesCache;
    this.titleToSimilarGroupIndex = titleToSimilarGroupIndex;
    this.allHeadings = allHeadings;
    this.fileHeadings = fileHeadings;
    this.ignoredTitles = new Set(data.ignoredTitles ?? []);
    this.dirtyFlag = false;
    this.markReady();
  }
  /**
   * H2 修复：把索引清空到"未初始化"状态。
   * 反序列化失败（版本不符 / 设置指纹不符 / 数据损坏）时调用，
   * 确保 getAllHeadings() 为空 → 上层触发全量重建，而不是带着残缺数据继续运行。
   */
  reset() {
    this.coreToInfos = /* @__PURE__ */ new Map();
    this.exactMap = /* @__PURE__ */ new Map();
    this.similarGroups = [];
    this.similarTitlesCache = /* @__PURE__ */ new Set();
    this.titleToSimilarGroupIndex = /* @__PURE__ */ new Map();
    this.allHeadings = [];
    this.fileHeadings = /* @__PURE__ */ new Map();
    this.ignoredTitles = /* @__PURE__ */ new Set();
    this.aliasMap = /* @__PURE__ */ new Map();
    this.domainH1ByFile = /* @__PURE__ */ new Map();
    this.dirtyFlag = false;
    this.ready = false;
  }
  /**
   * 返回能桥接到该 coreTitle 的"别名短称"候选（供收藏显示名做半自动建议）。
   * 例如标题 "人民网评：xxx" 会登记别名 "xxx"，则对 "人民网评：xxx" 取候选可得 ["xxx"]，
   * 用户可一键把收藏显示名设为更短更顺眼的 "xxx"。
   * 不参与定位，仅作展示建议。
   */
  getAliasCandidates(coreTitle) {
    const out = [];
    for (const [alias, set] of this.aliasMap) {
      if (alias !== coreTitle && set.has(coreTitle))
        out.push(alias);
    }
    return out;
  }
  // ===== Cursor / Editor Helpers =====
  /**
   * Get the heading that contains or is at the given cursor line.
   * - If cursor is exactly on a heading line, return that heading.
   * - If cursor is in content under a heading, return the parent heading.
   * Returns the innermost heading (deepest level) that contains the line.
   */
  getHeadingAtCursor(filePath, line) {
    const fileHeadings = this.fileHeadings.get(filePath) ?? [];
    if (fileHeadings.length === 0)
      return null;
    const sorted = [...fileHeadings].sort((a, b) => a.position.startLine - b.position.startLine);
    for (const h of sorted) {
      if (h.position.startLine === line) {
        return h;
      }
    }
    let bestMatch = null;
    for (const h of sorted) {
      const startLine = h.position.startLine;
      const endLine = h.contentRange?.endLine;
      const effectiveEnd = endLine === void 0 || endLine === -1 ? Infinity : endLine;
      if (line > startLine && line <= effectiveEnd) {
        if (!bestMatch || h.position.startLine > bestMatch.position.startLine) {
          bestMatch = h;
        }
      }
    }
    return bestMatch;
  }
  /**
   * 【收藏专用】未经检测规则过滤的大纲定位（直接读 metadataCache）。
   *
   * 背景（v2.0.60 实测踩坑）：fileHeadings 存的是【重复检测口径】的标题，会按
   * min/max 层级、最短标题长度、排除/忽略规则逐条过滤。而收藏有独立的
   * bookmarkMaxLevel（默认 6），不该被重复检测口径连坐。
   * 只要标题被上述任一规则滤掉，即使光标正停在 H1 上，getHeadingAtCursor 也返回 null，
   * 表现为"不论光标放标题行还是正文，都提示不是大纲标题"。
   */
  getHeadingAtCursorUnfiltered(filePath, line) {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile))
      return null;
    const headings = this.app.metadataCache.getFileCache(file)?.headings ?? [];
    if (headings.length === 0)
      return null;
    for (const h of headings) {
      if (h.position.start.line === line)
        return this.headingCacheToInfo(filePath, h, headings);
    }
    let best = null;
    for (const h of headings) {
      const start = h.position.start.line;
      if (line > start && (!best || start > best.position.start.line))
        best = h;
    }
    return best ? this.headingCacheToInfo(filePath, best, headings) : null;
  }
  headingCacheToInfo(filePath, h, all, idx = all.indexOf(h)) {
    const startLine = h.position.start.line;
    let endLine = h.position.end.line;
    for (let i = idx + 1; i < all.length; i++) {
      if (all[i].level <= h.level) {
        endLine = all[i].position.start.line - 1;
        break;
      }
    }
    return {
      original: h.heading,
      normalized: normalize(h.heading),
      coreTitle: this.computeCoreTitle(h.heading),
      level: h.level,
      filePath,
      position: {
        startLine,
        startCol: h.position.start.col,
        endLine: h.position.end.line,
        endCol: h.position.end.col
      },
      contentRange: { startLine, endLine }
    };
  }
  /** 收藏 / 右键统一入口：先查索引（信息更全），查不到再用未过滤的 metadataCache 兜底 */
  getHeadingAtCursorForBookmark(filePath, line) {
    return this.getHeadingAtCursor(filePath, line) ?? this.getHeadingAtCursorUnfiltered(filePath, line);
  }
  /**
   * 收藏用：该文件【全部】大纲（未过滤），返回完整 HeadingInfo。
   * 与 getFileHeadings 的唯一区别是不受重复检测规则（层级/最短长度/忽略）影响——
   * 收藏的文档内标记、重锚定、导入定位都必须用它，否则 H4+ 或短标题的收藏会
   * "收藏成功但文档里没有标记 / 重锚定失败"。（重复检测场景仍用 getFileHeadings）
   */
  getFileHeadingsUnfiltered(filePath) {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile))
      return [];
    const headings = this.app.metadataCache.getFileCache(file)?.headings ?? [];
    return headings.map((h, i) => this.headingCacheToInfo(filePath, h, headings, i));
  }
  /** 收藏用：该文件【全部】大纲的精简列表（未过滤），供祖先链与同名出现次序计算 */
  getFileHeadingsLiteUnfiltered(filePath) {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile))
      return [];
    const headings = this.app.metadataCache.getFileCache(file)?.headings ?? [];
    return headings.map((h) => ({
      level: h.level,
      original: h.heading,
      coreTitle: this.computeCoreTitle(h.heading),
      position: { startLine: h.position.start.line }
    }));
  }
  // ===== Accessors =====
  getExactMap() {
    return this.exactMap;
  }
  getAllHeadings() {
    return this.allHeadings;
  }
  /** 返回索引统计信息，供状态栏缓存面板展示 */
  getStats() {
    let exactDupGroups = 0;
    let crossDocTitles = 0;
    for (const [key, infos] of this.exactMap) {
      const active = infos.filter((i) => !this.isDomainContainer(i.filePath, i.position.startLine));
      if (active.length > 1) {
        exactDupGroups++;
        const files = new Set(infos.map((i) => i.filePath));
        if (files.size > 1)
          crossDocTitles++;
      }
    }
    return {
      totalHeadings: this.allHeadings.length,
      exactDupGroups,
      similarGroups: this.similarGroups.length,
      crossDocTitles
    };
  }
  // ===== Utility =====
  yieldToUI() {
    return new Promise((resolve) => {
      if (typeof requestIdleCallback !== "undefined") {
        requestIdleCallback(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });
  }
  // ===== 忽略管理 =====
  setIgnoredTitles(titles) {
    this.ignoredTitles = new Set(titles);
  }
  /** 从 IgnoredHeading[] 同步忽略集（优先使用 coreTitle，回退到 target） */
  setIgnoredTitlesFromHeadings(headings) {
    this.ignoredTitles = new Set(headings.map((h) => h.coreTitle || h.target));
  }
  ignoreTitle(coreTitle) {
    this.ignoredTitles.add(coreTitle);
    this.indexVersion++;
  }
  unignoreTitle(coreTitle) {
    this.ignoredTitles.delete(coreTitle);
    this.indexVersion++;
  }
  isIgnored(coreTitle) {
    if (this.ignoredTitles.has(coreTitle))
      return true;
    return this.ignoreTitleRegex.some((re) => re.test(coreTitle));
  }
  getIgnoredCount() {
    return this.ignoredTitles.size;
  }
  /** 返回所有已忽略标题的 coreTitle 列表（用于浏览器视图展示与管理） */
  getIgnoredTitles() {
    return Array.from(this.ignoredTitles);
  }
  /** 当前索引版本号，供高亮器等订阅者判断索引是否已变更 */
  getIndexVersion() {
    return this.indexVersion;
  }
  clearIgnored() {
    this.ignoredTitles.clear();
  }
  getDisplayGroups(options) {
    const rawExact = this.getExactGroups();
    const rawSimilar = this.getSimilarGroups();
    let exactGroups = new Map(rawExact);
    let similarGroups = [...rawSimilar];
    if (!options?.showIgnored && this.ignoredTitles.size > 0) {
      const filtered = /* @__PURE__ */ new Map();
      for (const [title, infos] of exactGroups) {
        if (!this.ignoredTitles.has(title)) {
          filtered.set(title, infos);
        }
      }
      exactGroups = filtered;
      similarGroups = similarGroups.map((group) => {
        const filtered2 = /* @__PURE__ */ new Set();
        for (const title of group) {
          if (!this.ignoredTitles.has(title))
            filtered2.add(title);
        }
        return filtered2;
      }).filter((group) => group.size > 1);
    }
    if (this.excludeSameFile) {
      const allSameFile = (infos) => infos.length > 0 && infos.every((i) => i.filePath === infos[0].filePath);
      const filteredExact = /* @__PURE__ */ new Map();
      for (const [title, infos] of exactGroups) {
        if (!allSameFile(infos))
          filteredExact.set(title, infos);
      }
      exactGroups = filteredExact;
      similarGroups = similarGroups.filter((group) => {
        const all = [];
        for (const title of group) {
          all.push(...this.getExactDuplicates(title));
        }
        return !allSameFile(all);
      });
    }
    if (options?.filter) {
      const q = options.filter.toLowerCase();
      const filtered = /* @__PURE__ */ new Map();
      for (const [title, infos] of exactGroups) {
        if (title.toLowerCase().includes(q)) {
          filtered.set(title, infos);
        }
      }
      exactGroups = filtered;
      similarGroups = similarGroups.filter((group) => {
        for (const title of group) {
          if (title.toLowerCase().includes(q))
            return true;
        }
        return false;
      });
    }
    const filteredExactCount = exactGroups.size;
    const filteredSimilarCount = similarGroups.length;
    if (options?.sortBy === "count") {
      const sortedExact = new Map([...exactGroups.entries()].sort((a, b) => b[1].length - a[1].length));
      exactGroups = sortedExact;
      similarGroups.sort((a, b) => b.size - a.size);
    }
    if (options?.maxGroups && options.maxGroups > 0) {
      const limited = /* @__PURE__ */ new Map();
      let i = 0;
      for (const [title, infos] of exactGroups) {
        if (i++ >= options.maxGroups)
          break;
        limited.set(title, infos);
      }
      exactGroups = limited;
      similarGroups = similarGroups.slice(0, options.maxGroups);
    }
    return { exactGroups, similarGroups, filteredExactCount, filteredSimilarCount };
  }
};

// node_modules/diff/lib/index.mjs
function Diff() {
}
Diff.prototype = {
  diff: function diff(oldString, newString) {
    var _options$timeout;
    var options = arguments.length > 2 && arguments[2] !== void 0 ? arguments[2] : {};
    var callback = options.callback;
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    this.options = options;
    var self = this;
    function done(value) {
      if (callback) {
        setTimeout(function() {
          callback(void 0, value);
        }, 0);
        return true;
      } else {
        return value;
      }
    }
    oldString = this.castInput(oldString);
    newString = this.castInput(newString);
    oldString = this.removeEmpty(this.tokenize(oldString));
    newString = this.removeEmpty(this.tokenize(newString));
    var newLen = newString.length, oldLen = oldString.length;
    var editLength = 1;
    var maxEditLength = newLen + oldLen;
    if (options.maxEditLength) {
      maxEditLength = Math.min(maxEditLength, options.maxEditLength);
    }
    var maxExecutionTime = (_options$timeout = options.timeout) !== null && _options$timeout !== void 0 ? _options$timeout : Infinity;
    var abortAfterTimestamp = Date.now() + maxExecutionTime;
    var bestPath = [{
      oldPos: -1,
      lastComponent: void 0
    }];
    var newPos = this.extractCommon(bestPath[0], newString, oldString, 0);
    if (bestPath[0].oldPos + 1 >= oldLen && newPos + 1 >= newLen) {
      return done([{
        value: this.join(newString),
        count: newString.length
      }]);
    }
    var minDiagonalToConsider = -Infinity, maxDiagonalToConsider = Infinity;
    function execEditLength() {
      for (var diagonalPath = Math.max(minDiagonalToConsider, -editLength); diagonalPath <= Math.min(maxDiagonalToConsider, editLength); diagonalPath += 2) {
        var basePath = void 0;
        var removePath = bestPath[diagonalPath - 1], addPath = bestPath[diagonalPath + 1];
        if (removePath) {
          bestPath[diagonalPath - 1] = void 0;
        }
        var canAdd = false;
        if (addPath) {
          var addPathNewPos = addPath.oldPos - diagonalPath;
          canAdd = addPath && 0 <= addPathNewPos && addPathNewPos < newLen;
        }
        var canRemove = removePath && removePath.oldPos + 1 < oldLen;
        if (!canAdd && !canRemove) {
          bestPath[diagonalPath] = void 0;
          continue;
        }
        if (!canRemove || canAdd && removePath.oldPos + 1 < addPath.oldPos) {
          basePath = self.addToPath(addPath, true, void 0, 0);
        } else {
          basePath = self.addToPath(removePath, void 0, true, 1);
        }
        newPos = self.extractCommon(basePath, newString, oldString, diagonalPath);
        if (basePath.oldPos + 1 >= oldLen && newPos + 1 >= newLen) {
          return done(buildValues(self, basePath.lastComponent, newString, oldString, self.useLongestToken));
        } else {
          bestPath[diagonalPath] = basePath;
          if (basePath.oldPos + 1 >= oldLen) {
            maxDiagonalToConsider = Math.min(maxDiagonalToConsider, diagonalPath - 1);
          }
          if (newPos + 1 >= newLen) {
            minDiagonalToConsider = Math.max(minDiagonalToConsider, diagonalPath + 1);
          }
        }
      }
      editLength++;
    }
    if (callback) {
      (function exec() {
        setTimeout(function() {
          if (editLength > maxEditLength || Date.now() > abortAfterTimestamp) {
            return callback();
          }
          if (!execEditLength()) {
            exec();
          }
        }, 0);
      })();
    } else {
      while (editLength <= maxEditLength && Date.now() <= abortAfterTimestamp) {
        var ret = execEditLength();
        if (ret) {
          return ret;
        }
      }
    }
  },
  addToPath: function addToPath(path, added, removed, oldPosInc) {
    var last = path.lastComponent;
    if (last && last.added === added && last.removed === removed) {
      return {
        oldPos: path.oldPos + oldPosInc,
        lastComponent: {
          count: last.count + 1,
          added,
          removed,
          previousComponent: last.previousComponent
        }
      };
    } else {
      return {
        oldPos: path.oldPos + oldPosInc,
        lastComponent: {
          count: 1,
          added,
          removed,
          previousComponent: last
        }
      };
    }
  },
  extractCommon: function extractCommon(basePath, newString, oldString, diagonalPath) {
    var newLen = newString.length, oldLen = oldString.length, oldPos = basePath.oldPos, newPos = oldPos - diagonalPath, commonCount = 0;
    while (newPos + 1 < newLen && oldPos + 1 < oldLen && this.equals(newString[newPos + 1], oldString[oldPos + 1])) {
      newPos++;
      oldPos++;
      commonCount++;
    }
    if (commonCount) {
      basePath.lastComponent = {
        count: commonCount,
        previousComponent: basePath.lastComponent
      };
    }
    basePath.oldPos = oldPos;
    return newPos;
  },
  equals: function equals(left, right) {
    if (this.options.comparator) {
      return this.options.comparator(left, right);
    } else {
      return left === right || this.options.ignoreCase && left.toLowerCase() === right.toLowerCase();
    }
  },
  removeEmpty: function removeEmpty(array) {
    var ret = [];
    for (var i = 0; i < array.length; i++) {
      if (array[i]) {
        ret.push(array[i]);
      }
    }
    return ret;
  },
  castInput: function castInput(value) {
    return value;
  },
  tokenize: function tokenize(value) {
    return value.split("");
  },
  join: function join(chars) {
    return chars.join("");
  }
};
function buildValues(diff2, lastComponent, newString, oldString, useLongestToken) {
  var components = [];
  var nextComponent;
  while (lastComponent) {
    components.push(lastComponent);
    nextComponent = lastComponent.previousComponent;
    delete lastComponent.previousComponent;
    lastComponent = nextComponent;
  }
  components.reverse();
  var componentPos = 0, componentLen = components.length, newPos = 0, oldPos = 0;
  for (; componentPos < componentLen; componentPos++) {
    var component = components[componentPos];
    if (!component.removed) {
      if (!component.added && useLongestToken) {
        var value = newString.slice(newPos, newPos + component.count);
        value = value.map(function(value2, i) {
          var oldValue = oldString[oldPos + i];
          return oldValue.length > value2.length ? oldValue : value2;
        });
        component.value = diff2.join(value);
      } else {
        component.value = diff2.join(newString.slice(newPos, newPos + component.count));
      }
      newPos += component.count;
      if (!component.added) {
        oldPos += component.count;
      }
    } else {
      component.value = diff2.join(oldString.slice(oldPos, oldPos + component.count));
      oldPos += component.count;
      if (componentPos && components[componentPos - 1].added) {
        var tmp = components[componentPos - 1];
        components[componentPos - 1] = components[componentPos];
        components[componentPos] = tmp;
      }
    }
  }
  var finalComponent = components[componentLen - 1];
  if (componentLen > 1 && typeof finalComponent.value === "string" && (finalComponent.added || finalComponent.removed) && diff2.equals("", finalComponent.value)) {
    components[componentLen - 2].value += finalComponent.value;
    components.pop();
  }
  return components;
}
var characterDiff = new Diff();
function diffChars(oldStr, newStr, options) {
  return characterDiff.diff(oldStr, newStr, options);
}
var extendedWordChars = /^[A-Za-z\xC0-\u02C6\u02C8-\u02D7\u02DE-\u02FF\u1E00-\u1EFF]+$/;
var reWhitespace = /\S/;
var wordDiff = new Diff();
wordDiff.equals = function(left, right) {
  if (this.options.ignoreCase) {
    left = left.toLowerCase();
    right = right.toLowerCase();
  }
  return left === right || this.options.ignoreWhitespace && !reWhitespace.test(left) && !reWhitespace.test(right);
};
wordDiff.tokenize = function(value) {
  var tokens = value.split(/([^\S\r\n]+|[()[\]{}'"\r\n]|\b)/);
  for (var i = 0; i < tokens.length - 1; i++) {
    if (!tokens[i + 1] && tokens[i + 2] && extendedWordChars.test(tokens[i]) && extendedWordChars.test(tokens[i + 2])) {
      tokens[i] += tokens[i + 2];
      tokens.splice(i + 1, 2);
      i--;
    }
  }
  return tokens;
};
var lineDiff = new Diff();
lineDiff.tokenize = function(value) {
  if (this.options.stripTrailingCr) {
    value = value.replace(/\r\n/g, "\n");
  }
  var retLines = [], linesAndNewlines = value.split(/(\n|\r\n)/);
  if (!linesAndNewlines[linesAndNewlines.length - 1]) {
    linesAndNewlines.pop();
  }
  for (var i = 0; i < linesAndNewlines.length; i++) {
    var line = linesAndNewlines[i];
    if (i % 2 && !this.options.newlineIsToken) {
      retLines[retLines.length - 1] += line;
    } else {
      if (this.options.ignoreWhitespace) {
        line = line.trim();
      }
      retLines.push(line);
    }
  }
  return retLines;
};
function diffLines(oldStr, newStr, callback) {
  return lineDiff.diff(oldStr, newStr, callback);
}
var sentenceDiff = new Diff();
sentenceDiff.tokenize = function(value) {
  return value.split(/(\S.+?[.!?])(?=\s+|$)/);
};
var cssDiff = new Diff();
cssDiff.tokenize = function(value) {
  return value.split(/([{}:;,]|\s+)/);
};
function _typeof(obj) {
  "@babel/helpers - typeof";
  if (typeof Symbol === "function" && typeof Symbol.iterator === "symbol") {
    _typeof = function(obj2) {
      return typeof obj2;
    };
  } else {
    _typeof = function(obj2) {
      return obj2 && typeof Symbol === "function" && obj2.constructor === Symbol && obj2 !== Symbol.prototype ? "symbol" : typeof obj2;
    };
  }
  return _typeof(obj);
}
var objectPrototypeToString = Object.prototype.toString;
var jsonDiff = new Diff();
jsonDiff.useLongestToken = true;
jsonDiff.tokenize = lineDiff.tokenize;
jsonDiff.castInput = function(value) {
  var _this$options = this.options, undefinedReplacement = _this$options.undefinedReplacement, _this$options$stringi = _this$options.stringifyReplacer, stringifyReplacer = _this$options$stringi === void 0 ? function(k, v) {
    return typeof v === "undefined" ? undefinedReplacement : v;
  } : _this$options$stringi;
  return typeof value === "string" ? value : JSON.stringify(canonicalize(value, null, null, stringifyReplacer), stringifyReplacer, "  ");
};
jsonDiff.equals = function(left, right) {
  return Diff.prototype.equals.call(jsonDiff, left.replace(/,([\r\n])/g, "$1"), right.replace(/,([\r\n])/g, "$1"));
};
function canonicalize(obj, stack, replacementStack, replacer, key) {
  stack = stack || [];
  replacementStack = replacementStack || [];
  if (replacer) {
    obj = replacer(key, obj);
  }
  var i;
  for (i = 0; i < stack.length; i += 1) {
    if (stack[i] === obj) {
      return replacementStack[i];
    }
  }
  var canonicalizedObj;
  if ("[object Array]" === objectPrototypeToString.call(obj)) {
    stack.push(obj);
    canonicalizedObj = new Array(obj.length);
    replacementStack.push(canonicalizedObj);
    for (i = 0; i < obj.length; i += 1) {
      canonicalizedObj[i] = canonicalize(obj[i], stack, replacementStack, replacer, key);
    }
    stack.pop();
    replacementStack.pop();
    return canonicalizedObj;
  }
  if (obj && obj.toJSON) {
    obj = obj.toJSON();
  }
  if (_typeof(obj) === "object" && obj !== null) {
    stack.push(obj);
    canonicalizedObj = {};
    replacementStack.push(canonicalizedObj);
    var sortedKeys = [], _key;
    for (_key in obj) {
      if (obj.hasOwnProperty(_key)) {
        sortedKeys.push(_key);
      }
    }
    sortedKeys.sort();
    for (i = 0; i < sortedKeys.length; i += 1) {
      _key = sortedKeys[i];
      canonicalizedObj[_key] = canonicalize(obj[_key], stack, replacementStack, replacer, _key);
    }
    stack.pop();
    replacementStack.pop();
  } else {
    canonicalizedObj = obj;
  }
  return canonicalizedObj;
}
var arrayDiff = new Diff();
arrayDiff.tokenize = function(value) {
  return value.slice();
};
arrayDiff.join = arrayDiff.removeEmpty = function(value) {
  return value;
};

// diff-engine.ts
var MAX_FLAT_CHARS = 2e4;
function normalizeTextForCompare(text) {
  let lower = text.toLowerCase();
  lower = lower.replace(/　/g, " ");
  lower = lower.replace(/[\p{P}\p{S}]+/gu, " ");
  lower = lower.replace(/[\s]+/g, " ").trim();
  return lower;
}
function buildCleanMapping(content, ignoreWhitespace) {
  const cleanArr = [];
  const map = [];
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (ch === "\n" || ch === "\r")
      continue;
    if (ignoreWhitespace && (ch === " " || ch === "	" || ch === "\u3000"))
      continue;
    cleanArr.push(ch);
    map.push(i);
  }
  return { clean: cleanArr.join(""), map };
}
function splitRangeToLines(content, start, end) {
  const out = [];
  if (start >= end)
    return out;
  let lineNum = content.slice(0, start).split("\n").length;
  let segStart = start;
  for (let p = start; p <= end; p++) {
    if (p === end || content[p] === "\n") {
      out.push({ text: content.slice(segStart, p), lineNum });
      segStart = p + 1;
      lineNum++;
    }
  }
  return out;
}
function computeNormalizedSimilarity(leftNorm, rightNorm) {
  const changes = diffChars(leftNorm, rightNorm);
  let common = 0;
  const total = Math.max(leftNorm.length, rightNorm.length);
  for (const part of changes) {
    if (!part.added && !part.removed) {
      common += part.value.length;
    }
  }
  const normalizedSimilarity = total === 0 ? 1 : common / total;
  const structuralDiff = normalizedSimilarity >= STRUCTURAL_DIFF_THRESHOLD;
  return { normalizedSimilarity, structuralDiff };
}
function rowHasCharDiff(row) {
  const l = row.left;
  const r = row.right;
  if (l.type === "removed" && r.type === "added") {
    const lc = l.chunks ?? [];
    const rc = r.chunks ?? [];
    for (const c of lc)
      if (c.type !== "unchanged")
        return true;
    for (const c of rc)
      if (c.type !== "unchanged")
        return true;
    return false;
  }
  if (l.type === "removed" || r.type === "added")
    return true;
  if (l.type === "unchanged" && r.type === "unchanged") {
    const lc = l.chunks ?? [];
    const rc = r.chunks ?? [];
    for (const c of lc)
      if (c.type !== "unchanged")
        return true;
    for (const c of rc)
      if (c.type !== "unchanged")
        return true;
    return l.content !== r.content;
  }
  return false;
}
function collapseBlankRunRows(rows) {
  if (rows.length < 2)
    return;
  const isBlankRow = (r) => {
    const lEmpty = (r.left.type === "unchanged" || r.left.type === "empty") && (r.left.content ?? "").trim() === "";
    const rEmpty = (r.right.type === "unchanged" || r.right.type === "empty") && (r.right.content ?? "").trim() === "";
    return lEmpty && rEmpty && (r.left.content ?? "") === "" && (r.right.content ?? "") === "";
  };
  const out = [];
  let i = 0;
  while (i < rows.length) {
    if (!isBlankRow(rows[i])) {
      out.push(rows[i]);
      i++;
      continue;
    }
    let j = i;
    while (j < rows.length && isBlankRow(rows[j]))
      j++;
    out.push(rows[i]);
    i = j;
  }
  rows.length = 0;
  rows.push(...out);
}
function collapsePurePunctuationDiff(rows) {
  let i = 0;
  while (i < rows.length) {
    if (rows[i].left.type === "removed" && rows[i].right.type === "empty") {
      let j = i;
      while (j < rows.length && rows[j].left.type === "removed" && rows[j].right.type === "empty")
        j++;
      const removedEnd = j;
      let k = j;
      while (k < rows.length && rows[k].left.type === "empty" && rows[k].right.type === "added")
        k++;
      const addedEnd = k;
      const rCount = removedEnd - i;
      const aCount = addedEnd - j;
      const n = Math.min(rCount, aCount);
      const collapsedAddedRows = [];
      for (let p = 0; p < n; p++) {
        const rRow = rows[i + p];
        const aRow = rows[j + p];
        const lNorm = normalizeTextForCompare(rRow.left.content ?? "");
        const rNorm = normalizeTextForCompare(aRow.right.content ?? "");
        if (lNorm === rNorm) {
          rRow.left.type = "unchanged";
          rRow.left.chunks = rRow.left.content ? [{ type: "unchanged", content: rRow.left.content }] : [];
          rRow.right = {
            type: rRow.left.content === "" ? "empty" : "unchanged",
            content: rRow.left.content,
            rightLineNum: aRow.right.rightLineNum,
            chunks: rRow.left.content ? [{ type: "unchanged", content: rRow.left.content }] : []
          };
          collapsedAddedRows.push(j + p);
        }
      }
      if (collapsedAddedRows.length > 0) {
        for (let t = collapsedAddedRows.length - 1; t >= 0; t--) {
          rows.splice(collapsedAddedRows[t], 1);
        }
      }
      i = addedEnd - collapsedAddedRows.length;
      continue;
    }
    i++;
  }
}
function addInlineCharDiffs(rows) {
  let i = 0;
  while (i < rows.length) {
    if (rows[i].left.type === "removed") {
      let j = i;
      while (j < rows.length && rows[j].left.type === "removed")
        j++;
      const removedEnd = j;
      let k = j;
      while (k < rows.length && rows[k].right.type === "added")
        k++;
      const addedEnd = k;
      const rCount = removedEnd - i;
      const aCount = addedEnd - j;
      const n = Math.min(rCount, aCount);
      for (let p = 0; p < n; p++) {
        const rRow = rows[i + p];
        const aRow = rows[j + p];
        const rText = rRow.left.content ?? "";
        const aText = aRow.right.content ?? "";
        const charChanges = diffChars(rText, aText);
        const rChunks = [];
        const aChunks = [];
        for (const c of charChanges) {
          if (!c.added && !c.removed) {
            rChunks.push({ type: "unchanged", content: c.value });
            aChunks.push({ type: "unchanged", content: c.value });
          } else if (c.removed) {
            rChunks.push({ type: "removed", content: c.value });
          } else if (c.added) {
            aChunks.push({ type: "added", content: c.value });
          }
        }
        rRow.left.chunks = rChunks;
        aRow.right.chunks = aChunks;
      }
      i = k;
    } else {
      i++;
    }
  }
}
function markFoldableBlocks(rows, structuralDiff) {
  const minRun = structuralDiff ? 1 : 3;
  let blockStart = -1;
  for (let i = 0; i < rows.length; i++) {
    const isUnchanged = rows[i].left.type === "unchanged" && rows[i].right.type === "unchanged" && !rowHasCharDiff(rows[i]);
    if (isUnchanged) {
      if (blockStart === -1)
        blockStart = i;
    } else {
      if (blockStart !== -1) {
        const size = i - blockStart;
        if (size > minRun) {
          for (let x = blockStart + 1; x < i - 1; x++) {
            rows[x].left.foldable = true;
            rows[x].right.foldable = true;
            if (structuralDiff) {
              rows[x].left.paragraphFoldable = true;
              rows[x].right.paragraphFoldable = true;
            }
          }
        }
        blockStart = -1;
      }
    }
  }
  if (blockStart !== -1) {
    const size = rows.length - blockStart;
    if (size > minRun) {
      for (let x = blockStart + 1; x < rows.length - 1; x++) {
        rows[x].left.foldable = true;
        rows[x].right.foldable = true;
      }
    }
  }
}
var DiffEngine = class _DiffEngine {
  /** 从完整文件正文中抽取某个标题的章节内容 */
  static extractHeadingContent(content, headingInfo) {
    return _DiffEngine.extractHeadingWithSegments(content, headingInfo).rawContent;
  }
  /** 抽取标题章节内容，并按空行切分为段落片段 */
  static extractHeadingWithSegments(content, headingInfo) {
    const lines = content.split("\n");
    const fromLine = headingInfo.contentRange?.startLine ?? headingInfo.position.startLine + 1;
    let toLine = headingInfo.contentRange?.endLine ?? -1;
    if (toLine < 0 || toLine >= lines.length)
      toLine = lines.length - 1;
    if (fromLine > toLine || fromLine < 0) {
      return { rawContent: "", segments: [] };
    }
    const contentLines = lines.slice(fromLine, toLine + 1);
    const segments = [];
    let currentBuf = "";
    let startLine = fromLine;
    for (let i = 0; i < contentLines.length; i++) {
      const line = contentLines[i];
      if (line.trim() === "") {
        if (currentBuf.trim() !== "") {
          segments.push({
            rawText: currentBuf.trim(),
            normalizedText: normalizeTextForCompare(currentBuf),
            startLine,
            endLine: fromLine + i - 1
          });
          currentBuf = "";
        }
        startLine = fromLine + i + 1;
      } else {
        currentBuf += (currentBuf ? "\n" : "") + line;
      }
    }
    if (currentBuf.trim() !== "") {
      segments.push({
        rawText: currentBuf.trim(),
        normalizedText: normalizeTextForCompare(currentBuf),
        startLine,
        endLine: toLine
      });
    }
    return { rawContent: contentLines.join("\n"), segments };
  }
  /**
   * 计算两段标题正文内容的差异（扁平化双向映射版）。
   * 返回 { result, summary }，供 diff-modal 渲染。
   */
  static computeDiff(leftContent, rightContent, leftFile, rightFile, leftHeading, rightHeading, similarity, opts, leftOffset = 0, rightOffset = 0) {
    const ignoreWs = opts?.ignoreWhitespace ?? false;
    const leftClean = buildCleanMapping(leftContent, ignoreWs);
    const rightClean = buildCleanMapping(rightContent, ignoreWs);
    if (leftClean.clean.length > MAX_FLAT_CHARS || rightClean.clean.length > MAX_FLAT_CHARS) {
      return _DiffEngine.computeDiffLineBased(
        leftContent,
        rightContent,
        leftFile,
        rightFile,
        leftHeading,
        rightHeading,
        similarity,
        leftOffset,
        rightOffset
      );
    }
    const leftNorm = normalizeTextForCompare(leftContent);
    const rightNorm = normalizeTextForCompare(rightContent);
    const { normalizedSimilarity, structuralDiff } = computeNormalizedSimilarity(
      leftNorm,
      rightNorm
    );
    const blockResult = _DiffEngine.tryBlockBasedDiff(
      leftContent,
      rightContent,
      leftFile,
      rightFile,
      leftHeading,
      rightHeading,
      similarity,
      normalizedSimilarity,
      leftOffset,
      rightOffset
    );
    if (blockResult)
      return blockResult;
    const changes = diffChars(leftClean.clean, rightClean.clean);
    const rows = [];
    let lp = 0;
    let rp = 0;
    for (const c of changes) {
      const len = c.value.length;
      if (!c.added && !c.removed) {
        if (len > 0) {
          const Ls = leftClean.map[lp];
          const Le = leftClean.map[lp + len - 1] + 1;
          const Rs = rightClean.map[rp];
          const Re = rightClean.map[rp + len - 1] + 1;
          const L = splitRangeToLines(leftContent, Ls, Le);
          const R = splitRangeToLines(rightContent, Rs, Re);
          const n = Math.max(L.length, R.length);
          for (let k = 0; k < n; k++) {
            const lt = k < L.length ? L[k].text : "";
            const ln = k < L.length ? L[k].lineNum + leftOffset : void 0;
            const rt = k < R.length ? R[k].text : "";
            const rn = k < R.length ? R[k].lineNum + rightOffset : void 0;
            rows.push({
              left: {
                type: lt === "" ? "empty" : "unchanged",
                content: lt,
                leftLineNum: ln,
                chunks: lt ? [{ type: "unchanged", content: lt }] : [],
                paragraphFoldable: structuralDiff
              },
              right: {
                type: rt === "" ? "empty" : "unchanged",
                content: rt,
                rightLineNum: rn,
                chunks: rt ? [{ type: "unchanged", content: rt }] : [],
                paragraphFoldable: structuralDiff
              }
            });
          }
        }
        lp += len;
        rp += len;
      } else if (c.removed) {
        if (len > 0) {
          const Ls = leftClean.map[lp];
          const Le = leftClean.map[lp + len - 1] + 1;
          for (const ln of splitRangeToLines(leftContent, Ls, Le)) {
            rows.push({
              left: {
                type: "removed",
                content: ln.text,
                leftLineNum: ln.lineNum + leftOffset,
                chunks: [{ type: "removed", content: ln.text }]
              },
              right: { type: "empty", content: "" }
            });
          }
        }
        lp += len;
      } else {
        if (len > 0) {
          const Rs = rightClean.map[rp];
          const Re = rightClean.map[rp + len - 1] + 1;
          for (const rn of splitRangeToLines(rightContent, Rs, Re)) {
            rows.push({
              left: { type: "empty", content: "" },
              right: {
                type: "added",
                content: rn.text,
                rightLineNum: rn.lineNum + rightOffset,
                chunks: [{ type: "added", content: rn.text }]
              }
            });
          }
        }
        rp += len;
      }
    }
    collapseBlankRunRows(rows);
    collapsePurePunctuationDiff(rows);
    addInlineCharDiffs(rows);
    markFoldableBlocks(rows, structuralDiff);
    return _DiffEngine.assembleResult(
      rows,
      leftContent.split("\n").length,
      rightContent.split("\n").length,
      { leftFile, rightFile, leftHeading, rightHeading, similarity, normalizedSimilarity, structuralDiff, leftOffset, rightOffset }
    );
  }
  /* ============================================================
     乱序兼容（受控版）：段落块级乱序匹配
     ------------------------------------------------------------
     当两端文字几乎一致、但段落顺序被打乱时，字符级 diff 会把
     "整段移动" 误判为大量增删。此处改为按段落（空行切分）做
     乱序一一配对：能配对上的段落视为 unchanged（按左端顺序对齐），
     左端独有段落标 removed、右端独有段落标 added。
     触发条件保守（高相似度 + 高段落匹配率），普通文档完全走原路径。
     ============================================================ */
  /** 按空行将正文切分为段落片段（丢弃纯空行，startLine 为内容内 0-based） */
  static splitIntoSegments(content) {
    const lines = content.split("\n");
    const segments = [];
    let currentBuf = "";
    let startLine = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.trim() === "") {
        if (currentBuf.trim() !== "") {
          segments.push({
            rawText: currentBuf.trim(),
            normalizedText: normalizeTextForCompare(currentBuf),
            startLine,
            endLine: i - 1
          });
          currentBuf = "";
        }
        startLine = i + 1;
      } else {
        currentBuf += (currentBuf ? "\n" : "") + line;
      }
    }
    if (currentBuf.trim() !== "") {
      segments.push({
        rawText: currentBuf.trim(),
        normalizedText: normalizeTextForCompare(currentBuf),
        startLine,
        endLine: lines.length - 1
      });
    }
    return segments;
  }
  /** 段落乱序配对：按 left 顺序返回 {l,r} 索引对（每对 normalized 相同，优先 raw 也相同） */
  static pairSegments(leftSegs, rightSegs) {
    const rUsed = new Array(rightSegs.length).fill(false);
    const pairs = [];
    for (let i = 0; i < leftSegs.length; i++) {
      let best = -1;
      for (let j = 0; j < rightSegs.length; j++) {
        if (rUsed[j])
          continue;
        if (rightSegs[j].normalizedText === leftSegs[i].normalizedText) {
          if (best === -1)
            best = j;
          else if (rightSegs[j].rawText === leftSegs[i].rawText)
            best = j;
        }
      }
      if (best !== -1) {
        rUsed[best] = true;
        pairs.push({ l: i, r: best });
      }
    }
    return pairs;
  }
  /**
   * 尝试块级乱序匹配；不满足触发条件时返回 null（调用方继续走原字符流路径）。
   */
  static tryBlockBasedDiff(leftContent, rightContent, leftFile, rightFile, leftHeading, rightHeading, similarity, normalizedSimilarity, leftOffset, rightOffset) {
    const leftSegs = _DiffEngine.splitIntoSegments(leftContent);
    const rightSegs = _DiffEngine.splitIntoSegments(rightContent);
    if (leftSegs.length < 2 || rightSegs.length < 2)
      return null;
    const pairs = _DiffEngine.pairSegments(leftSegs, rightSegs);
    const matched = pairs.length;
    const total = Math.max(leftSegs.length, rightSegs.length);
    const matchRate = total === 0 ? 0 : matched / total;
    const pure = matched === leftSegs.length && matched === rightSegs.length;
    const exactMatches = pairs.filter(
      (p) => leftSegs[p.l].normalizedText === rightSegs[p.r].normalizedText
    );
    const matchedRawChars = exactMatches.reduce(
      (sum, p) => sum + leftSegs[p.l].rawText.length,
      0
    );
    const hasPartialOverlap = exactMatches.length >= 2 && matchedRawChars >= 200;
    if (!pure && !(matchRate >= BLOCK_MATCH_RATE_THRESHOLD && normalizedSimilarity >= BLOCK_SIMILARITY_THRESHOLD) && !hasPartialOverlap) {
      return null;
    }
    const usedR = new Set(pairs.map((p) => p.r));
    const rows = [];
    for (const p of pairs) {
      const lSeg = leftSegs[p.l];
      const rSeg = rightSegs[p.r];
      const lLins = lSeg.rawText.split("\n");
      const rLins = rSeg.rawText.split("\n");
      const n = Math.max(lLins.length, rLins.length);
      for (let k = 0; k < n; k++) {
        const lt = k < lLins.length ? lLins[k] : "";
        const rt = k < rLins.length ? rLins[k] : "";
        rows.push({
          left: {
            type: lt === "" ? "empty" : "unchanged",
            content: lt,
            // H6 修复：seg.startLine 已是"整篇文档内 0-based 行索引"
            // （extractHeadingWithSegments 基于整篇 content 切片），再叠加 leftOffset
            // 属于双重计数，偏移量随标题在文件中的位置线性放大。
            // 统一改为 +1 转 1-based 显示行号，与字符流路径 (li + 1 + leftOffset) 一致。
            leftLineNum: k < lLins.length ? lSeg.startLine + 1 + k : void 0,
            chunks: lt ? [{ type: "unchanged", content: lt }] : []
          },
          right: {
            type: rt === "" ? "empty" : "unchanged",
            content: rt,
            rightLineNum: k < rLins.length ? rSeg.startLine + 1 + k : void 0,
            chunks: rt ? [{ type: "unchanged", content: rt }] : []
          }
        });
      }
    }
    for (let i = 0; i < leftSegs.length; i++) {
      if (pairs.some((p) => p.l === i))
        continue;
      const seg = leftSegs[i];
      const lLins = seg.rawText.split("\n");
      for (let m = 0; m < lLins.length; m++) {
        const lt = lLins[m];
        rows.push({
          left: {
            type: "removed",
            content: lt,
            leftLineNum: seg.startLine + 1 + m,
            chunks: [{ type: "removed", content: lt }]
          },
          right: { type: "empty", content: "" }
        });
      }
    }
    for (let j = 0; j < rightSegs.length; j++) {
      if (usedR.has(j))
        continue;
      const seg = rightSegs[j];
      const rLins = seg.rawText.split("\n");
      for (let m = 0; m < rLins.length; m++) {
        const rt = rLins[m];
        rows.push({
          left: { type: "empty", content: "" },
          right: {
            type: "added",
            content: rt,
            rightLineNum: seg.startLine + 1 + m,
            chunks: [{ type: "added", content: rt }]
          }
        });
      }
    }
    const structuralDiff = true;
    markFoldableBlocks(rows, structuralDiff);
    return _DiffEngine.assembleResult(
      rows,
      leftContent.split("\n").length,
      rightContent.split("\n").length,
      {
        leftFile,
        rightFile,
        leftHeading,
        rightHeading,
        similarity,
        normalizedSimilarity,
        structuralDiff,
        leftOffset,
        rightOffset
      }
    );
  }
  /** 统一收尾：统计并构造 DiffResult / DiffSummary（字符流、行级回退、块级共用） */
  static assembleResult(rows, leftLineCount, rightLineCount, ctx) {
    let addedLines = 0;
    let removedLines = 0;
    let unchangedLines = 0;
    let modifiedCount = 0;
    for (const row of rows) {
      if (row.left.type === "removed")
        removedLines++;
      else if (row.right.type === "added")
        addedLines++;
      else
        unchangedLines++;
      if (rowHasCharDiff(row))
        modifiedCount++;
    }
    const result = {
      rows,
      structuralDiff: ctx.structuralDiff,
      similarity: ctx.similarity,
      normalizedSimilarity: ctx.normalizedSimilarity,
      leftFile: ctx.leftFile,
      rightFile: ctx.rightFile,
      leftHeading: ctx.leftHeading,
      rightHeading: ctx.rightHeading,
      leftContentOffset: ctx.leftOffset,
      rightContentOffset: ctx.rightOffset
    };
    const summary = {
      totalLeftLines: leftLineCount,
      totalRightLines: rightLineCount,
      addedLines,
      removedLines,
      unchangedLines,
      modifiedLines: modifiedCount,
      normalizedSimilarity: ctx.normalizedSimilarity,
      structuralDiff: ctx.structuralDiff
    };
    return { result, summary };
  }
  /**
   * 行级对齐回退实现（超大文本时调用，保留旧有行为）。
   */
  static computeDiffLineBased(leftContent, rightContent, leftFile, rightFile, leftHeading, rightHeading, similarity, leftOffset = 0, rightOffset = 0) {
    const leftLines = leftContent.split("\n");
    const rightLines = rightContent.split("\n");
    const leftNorm = normalizeTextForCompare(leftContent);
    const rightNorm = normalizeTextForCompare(rightContent);
    const { normalizedSimilarity, structuralDiff } = computeNormalizedSimilarity(
      leftNorm,
      rightNorm
    );
    const lineChanges = diffLines(leftContent, rightContent);
    const rows = [];
    let li = 0;
    let ri = 0;
    const splitLinesKeeping = (value) => {
      let t = value;
      if (t.endsWith("\n"))
        t = t.slice(0, -1);
      return t.split("\n");
    };
    for (const change of lineChanges) {
      const parts = splitLinesKeeping(change.value);
      if (change.added) {
        for (const l of parts) {
          rows.push({
            left: { type: "empty", content: "" },
            right: {
              type: "added",
              content: l,
              rightLineNum: ri + 1 + rightOffset,
              chunks: [{ type: "added", content: l }]
            }
          });
          ri++;
        }
      } else if (change.removed) {
        for (const l of parts) {
          rows.push({
            left: {
              type: "removed",
              content: l,
              leftLineNum: li + 1 + leftOffset,
              chunks: [{ type: "removed", content: l }]
            },
            right: { type: "empty", content: "" }
          });
          li++;
        }
      } else {
        for (const l of parts) {
          rows.push({
            left: { type: "unchanged", content: l, leftLineNum: li + 1 + leftOffset },
            right: {
              type: "unchanged",
              content: l,
              rightLineNum: ri + 1 + rightOffset
            }
          });
          li++;
          ri++;
        }
      }
    }
    addInlineCharDiffs(rows);
    markFoldableBlocks(rows, structuralDiff);
    return _DiffEngine.assembleResult(
      rows,
      leftLines.length,
      rightLines.length,
      { leftFile, rightFile, leftHeading, rightHeading, similarity, normalizedSimilarity, structuralDiff, leftOffset, rightOffset }
    );
  }
  /**
   * 生成合并预览：以左侧内容为基准，将右侧独有（added）行插入对应位置。
   * 已改用扁平化双向映射，可正确处理跨段落的重复内容。
   */
  static generateMergedPreview(leftContent, rightContent, _leftFile, _rightFile, opts, leftOffset = 0, rightOffset = 0) {
    const ignoreWs = opts?.ignoreWhitespace ?? false;
    const a = buildCleanMapping(leftContent, ignoreWs);
    const b = buildCleanMapping(rightContent, ignoreWs);
    if (a.clean.length > MAX_FLAT_CHARS || b.clean.length > MAX_FLAT_CHARS) {
      return _DiffEngine.generateMergedPreviewLineBased(
        leftContent,
        rightContent,
        leftOffset,
        rightOffset
      );
    }
    const changes = diffChars(a.clean, b.clean);
    const lines = [];
    let lp = 0;
    let rp = 0;
    for (const c of changes) {
      const len = c.value.length;
      if (!c.added && !c.removed) {
        if (len > 0) {
          const Ls = a.map[lp];
          const Le = a.map[lp + len - 1] + 1;
          for (const ln of splitRangeToLines(leftContent, Ls, Le)) {
            lines.push({
              type: "same",
              text: ln.text,
              sourceLineNum: ln.lineNum + leftOffset,
              sourceSide: "left"
            });
          }
        }
        lp += len;
        rp += len;
      } else if (c.removed) {
        if (len > 0) {
          const Ls = a.map[lp];
          const Le = a.map[lp + len - 1] + 1;
          for (const ln of splitRangeToLines(leftContent, Ls, Le)) {
            lines.push({
              type: "same",
              text: ln.text,
              sourceLineNum: ln.lineNum + leftOffset,
              sourceSide: "left"
            });
          }
        }
        lp += len;
      } else {
        if (len > 0) {
          const Rs = b.map[rp];
          const Re = b.map[rp + len - 1] + 1;
          for (const rn of splitRangeToLines(rightContent, Rs, Re)) {
            lines.push({
              type: "added",
              text: rn.text,
              sourceLineNum: rn.lineNum + rightOffset,
              sourceSide: "right"
            });
          }
        }
        rp += len;
      }
    }
    {
      const drop = /* @__PURE__ */ new Set();
      for (let idx = 0; idx < lines.length; idx++) {
        const l = lines[idx];
        if (l.type !== "added")
          continue;
        const lNorm = normalizeTextForCompare(l.text);
        if (lNorm === "")
          continue;
        for (let s = Math.max(0, idx - 2); s <= Math.min(lines.length - 1, idx + 2); s++) {
          const cand = lines[s];
          if (s !== idx && !drop.has(s) && (cand.type === "same" || cand.type === "removed") && cand.sourceSide === "left" && normalizeTextForCompare(cand.text) === lNorm) {
            drop.add(idx);
            break;
          }
        }
      }
      if (drop.size > 0) {
        const kept = lines.filter((_, i) => !drop.has(i));
        lines.length = 0;
        lines.push(...kept);
      }
    }
    if (lines.length > 2) {
      const merged = [];
      let i = 0;
      while (i < lines.length) {
        const cur = lines[i];
        if (cur.type === "same" && cur.text === "") {
          let j = i;
          while (j < lines.length && lines[j].type === "same" && lines[j].text === "")
            j++;
          merged.push(cur);
          i = j;
        } else {
          merged.push(cur);
          i++;
        }
      }
      lines.length = 0;
      lines.push(...merged);
    }
    let addedCount = 0;
    let removedCount = 0;
    let sameCount = 0;
    for (const l of lines) {
      if (l.type === "added")
        addedCount++;
      else if (l.type === "removed")
        removedCount++;
      else
        sameCount++;
    }
    const leftNorm = normalizeTextForCompare(leftContent);
    const rightNorm = normalizeTextForCompare(rightContent);
    const { normalizedSimilarity } = computeNormalizedSimilarity(
      leftNorm,
      rightNorm
    );
    return {
      lines,
      stats: {
        addedCount,
        removedCount,
        sameCount,
        similarity: normalizedSimilarity
      }
    };
  }
  /** 合并预览的行级回退实现 */
  static generateMergedPreviewLineBased(leftContent, rightContent, leftOffset = 0, rightOffset = 0) {
    const changes = diffLines(leftContent, rightContent);
    const lines = [];
    let li = 0;
    let ri = 0;
    const splitLinesKeeping = (value) => {
      let t = value;
      if (t.endsWith("\n"))
        t = t.slice(0, -1);
      return t.split("\n");
    };
    for (const change of changes) {
      const parts = splitLinesKeeping(change.value);
      if (change.added) {
        for (const l of parts) {
          lines.push({
            type: "added",
            text: l,
            sourceLineNum: ri + 1 + rightOffset,
            sourceSide: "right"
          });
          ri++;
        }
      } else if (change.removed) {
        for (const l of parts) {
          lines.push({
            type: "same",
            text: l,
            sourceLineNum: li + 1 + leftOffset,
            sourceSide: "left"
          });
          li++;
        }
      } else {
        for (const l of parts) {
          lines.push({
            type: "same",
            text: l,
            sourceLineNum: li + 1 + leftOffset,
            sourceSide: "left"
          });
          li++;
          ri++;
        }
      }
    }
    {
      const drop = /* @__PURE__ */ new Set();
      for (let idx = 0; idx < lines.length; idx++) {
        const l = lines[idx];
        if (l.type !== "added")
          continue;
        const lNorm = normalizeTextForCompare(l.text);
        if (lNorm === "")
          continue;
        for (let s = Math.max(0, idx - 2); s <= Math.min(lines.length - 1, idx + 2); s++) {
          const cand = lines[s];
          if (s !== idx && !drop.has(s) && (cand.type === "same" || cand.type === "removed") && cand.sourceSide === "left" && normalizeTextForCompare(cand.text) === lNorm) {
            drop.add(idx);
            break;
          }
        }
      }
      if (drop.size > 0) {
        const kept = lines.filter((_, i) => !drop.has(i));
        lines.length = 0;
        lines.push(...kept);
      }
    }
    if (lines.length > 2) {
      const merged = [];
      let i = 0;
      while (i < lines.length) {
        const cur = lines[i];
        if (cur.type === "same" && cur.text === "") {
          let j = i;
          while (j < lines.length && lines[j].type === "same" && lines[j].text === "")
            j++;
          merged.push(cur);
          i = j;
        } else {
          merged.push(cur);
          i++;
        }
      }
      lines.length = 0;
      lines.push(...merged);
    }
    let addedCount = 0;
    let removedCount = 0;
    let sameCount = 0;
    for (const l of lines) {
      if (l.type === "added")
        addedCount++;
      else if (l.type === "removed")
        removedCount++;
      else
        sameCount++;
    }
    const leftNorm = normalizeTextForCompare(leftContent);
    const rightNorm = normalizeTextForCompare(rightContent);
    const { normalizedSimilarity } = computeNormalizedSimilarity(
      leftNorm,
      rightNorm
    );
    return {
      lines,
      stats: {
        addedCount,
        removedCount,
        sameCount,
        similarity: normalizedSimilarity
      }
    };
  }
  /**
   * [渲染层 API] 计算两段文本的内容重叠区间（原始文本绝对偏移，闭开区间 [start, end)）。
   * 可直接用于编辑器 setDecorations / offsetToPos 做"保留排版的重复高亮"。
   * 返回的 leftRanges / rightRanges 为扁平匹配块，已自动跨段落（忽略换行）。
   */
  static computeContentOverlap(left, right, opts) {
    const ignoreWs = opts?.ignoreWhitespace ?? false;
    const a = buildCleanMapping(left, ignoreWs);
    const b = buildCleanMapping(right, ignoreWs);
    const leftRanges = [];
    const rightRanges = [];
    if (a.clean.length === 0 || b.clean.length === 0) {
      return { leftRanges, rightRanges };
    }
    const changes = diffChars(a.clean, b.clean);
    let lp = 0;
    let rp = 0;
    for (const c of changes) {
      const len = c.value.length;
      if (!c.added && !c.removed) {
        if (len > 0) {
          leftRanges.push([a.map[lp], a.map[lp + len - 1] + 1]);
          rightRanges.push([b.map[rp], b.map[rp + len - 1] + 1]);
        }
        lp += len;
        rp += len;
      } else if (c.removed) {
        lp += len;
      } else {
        rp += len;
      }
    }
    return { leftRanges, rightRanges };
  }
};

// merge-engine.ts
var MergeEngine = class _MergeEngine {
  static {
    /** 近似归并（buildFuzzyCanon）参与比较的唯一行数上限，超过则退化为精确匹配（P1：防长时间卡死） */
    this.MAX_FUZZY_KEYS = 1e3;
  }
  /**
   * Multi-way merge:
   * 1. Use base source as skeleton
   * 2. For each base line, check if it's common to ALL sources (公共行)
   * 3. Collect unique lines per source and insert them as blocks
   * 4. Remaining unique lines appended at end
   */
  /**
   * 多路合并（基于"锚点对齐"的贪心算法，复杂度 O(总行数)）：
   *  1. 以 base 来源为骨架逐行输出；
   *  2. 任意来源共有的"锚点行"只由 base 输出一次，其余来源对齐跳过；
   *  3. 某来源独有的行，就近插入到对应锚点之后，保持原有顺序；
   *  4. 多来源共享但 base 没有的行，只由最小下标来源输出一次（去重）。
   */
  static merge(sources, options) {
    return _MergeEngine.mergeSegments(sources, options).segments.map((s) => s.text).join("\n");
  }
  /**
   * 多路合并，返回带"来源 / 类型"标注的分段（供预览高亮与导出复用，同一算法）。
   * #5 智能合并：支持 autoPickBase 自动选行数最多的来源为基准，并返回合并摘要。
   */
  static mergeSegments(sources, options) {
    const n = sources.length;
    if (n === 0)
      return { segments: [], summary: { totalSources: 0, baseIndex: 0, consensusLines: 0, uniqueLinesBySource: [], conflictBlocks: 0, pendingLines: 0, nearDupLines: 0 } };
    if (n === 1) {
      return {
        segments: sources[0].contentLines.map((t) => ({ text: t, source: 0, kind: "consensus" })),
        summary: { totalSources: 1, baseIndex: 0, consensusLines: sources[0].contentLines.length, uniqueLinesBySource: [0], conflictBlocks: 0, pendingLines: 0, nearDupLines: 0 }
      };
    }
    let baseIndex = options.baseIndex;
    if (options.autoPickBase) {
      let best = baseIndex;
      let bestLen = sources[baseIndex].contentLines.length;
      for (let i = 0; i < n; i++) {
        const len = sources[i].contentLines.length;
        if (len > bestLen) {
          bestLen = len;
          best = i;
        }
      }
      baseIndex = best;
    }
    const lines = sources.map((s) => s.contentLines);
    const norm = lines.map((ls) => ls.map((l) => normalizeTextForCompare(l)));
    const useFuzzy = options.paragraphDedup === true;
    const fuzzyThreshold = options.paragraphDedupThreshold ?? 0.9;
    const fuzzyCanon = useFuzzy ? _MergeEngine.buildFuzzyCanon(norm, fuzzyThreshold) : /* @__PURE__ */ new Map();
    const canonOf = (key) => useFuzzy ? fuzzyCanon.get(key) ?? key : key;
    const nearDupVariantSources = /* @__PURE__ */ new Map();
    let nearDupAbsorbed = 0;
    const occ = /* @__PURE__ */ new Map();
    for (let si = 0; si < n; si++) {
      for (let k = 0; k < norm[si].length; k++) {
        const key = norm[si][k];
        if (key === "")
          continue;
        const canon = canonOf(key);
        if (canon !== key) {
          nearDupAbsorbed++;
          if (!nearDupVariantSources.has(canon)) {
            nearDupVariantSources.set(canon, /* @__PURE__ */ new Set());
          }
          nearDupVariantSources.get(canon).add(si);
        }
        if (!occ.has(canon))
          occ.set(canon, /* @__PURE__ */ new Set());
        occ.get(canon).add(si);
      }
    }
    const ownersOf = (key) => {
      const s = occ.get(canonOf(key));
      return s ? [...s] : [];
    };
    const pointers = new Array(n).fill(0);
    const out = [];
    const pendingRaw = [];
    const markNearDup = (canonKey, si) => {
      if (!useFuzzy)
        return false;
      const vs = nearDupVariantSources.get(canonKey);
      if (!vs)
        return false;
      for (const s of vs)
        if (s !== si)
          return true;
      return false;
    };
    const settleCollected = (collected) => {
      if (collected.length === 0)
        return;
      const conflictSources = new Set(collected.map((p) => p.si));
      if (conflictSources.size < 2) {
        for (const p of collected) {
          out.push({
            text: p.text,
            source: p.si,
            kind: "unique",
            nearDup: markNearDup(canonOf(p.key), p.si)
          });
        }
        return;
      }
      const countBy = /* @__PURE__ */ new Map();
      for (const p of collected)
        countBy.set(p.si, (countBy.get(p.si) ?? 0) + 1);
      let best = -1;
      let bestN = -1;
      for (const [si, cnt] of countBy) {
        if (cnt > bestN || cnt === bestN && (best < 0 || si < best)) {
          best = si;
          bestN = cnt;
        }
      }
      for (const p of collected) {
        if (p.si === best) {
          out.push({
            text: p.text,
            source: p.si,
            kind: "conflict",
            nearDup: markNearDup(canonOf(p.key), p.si)
          });
        } else {
          pendingRaw.push(p);
        }
      }
    };
    const flushPending = (currentBaseKey) => {
      const collected = [];
      const advance = [];
      for (let si = 0; si < n; si++) {
        if (si === baseIndex)
          continue;
        const local = [];
        let advanced = 0;
        while (pointers[si] < norm[si].length) {
          const key = norm[si][pointers[si]];
          if (key === "") {
            pointers[si]++;
            advanced++;
            continue;
          }
          const owners = ownersOf(key);
          if (owners.includes(baseIndex)) {
            if (key === currentBaseKey) {
              pointers[si]++;
              advanced++;
              continue;
            }
            break;
          }
          const emit = owners.length === 1 || owners.length >= 2 && !owners.includes(baseIndex) && si === Math.min(...owners);
          if (emit) {
            local.push({ si, key, text: lines[si][pointers[si]] });
          }
          pointers[si]++;
          advanced++;
        }
        collected.push(...local);
        advance.push(() => {
        });
      }
      settleCollected(collected);
    };
    for (let bi = 0; bi < norm[baseIndex].length; bi++) {
      const key = norm[baseIndex][bi];
      const owners = ownersOf(key);
      const isConsensus = key === "" || owners.length === n;
      out.push({
        text: lines[baseIndex][bi],
        source: baseIndex,
        kind: isConsensus ? "consensus" : "unique",
        nearDup: markNearDup(canonOf(key), baseIndex)
      });
      flushPending(key);
    }
    const tailCollected = [];
    for (let si = 0; si < n; si++) {
      if (si === baseIndex)
        continue;
      while (pointers[si] < norm[si].length) {
        const key = norm[si][pointers[si]];
        if (key === "") {
          pointers[si]++;
          continue;
        }
        const owners = ownersOf(key);
        const emit = owners.length === 1 || owners.length >= 2 && !owners.includes(baseIndex) && si === Math.min(...owners);
        if (emit) {
          tailCollected.push({ si, key, text: lines[si][pointers[si]] });
        }
        pointers[si]++;
      }
    }
    settleCollected(tailCollected);
    const useLabels = options.autoIncludeSourceLabel;
    const result = [];
    let openLabelSource = null;
    const closeLabel = () => {
      if (openLabelSource !== null) {
        result.push({ text: "", source: -1, kind: "label" });
        openLabelSource = null;
      }
    };
    for (const seg of out) {
      if (useLabels && seg.kind === "unique" && seg.source !== baseIndex) {
        if (openLabelSource !== seg.source) {
          closeLabel();
          result.push({
            text: _MergeEngine.makeSourceLabel(sources[seg.source], options.commentStyle),
            source: seg.source,
            kind: "label"
          });
          openLabelSource = seg.source;
        }
        result.push({ text: seg.text, source: seg.source, kind: "unique", nearDup: seg.nearDup });
      } else {
        closeLabel();
        result.push({ text: seg.text, source: seg.source, kind: seg.kind, nearDup: seg.nearDup });
      }
    }
    closeLabel();
    if (pendingRaw.length > 0) {
      result.push({ text: "", source: -1, kind: "label" });
      result.push({
        text: `### \u5F85\u88C1\u51B3\u51B2\u7A81\uFF08${pendingRaw.length} \u884C\uFF09`,
        source: -1,
        kind: "label"
      });
      result.push({
        text: "> \u4EE5\u4E0B\u53D8\u4F53\u4E0E\u6B63\u6587\u4FDD\u7559\u7684\u7248\u672C\u51B2\u7A81\uFF0C\u5DF2\u9694\u79BB\u5F85\u4F60\u786E\u8BA4\uFF0C\u786E\u8BA4\u540E\u53EF\u5220\u9664\u3002",
        source: -1,
        kind: "label"
      });
      let lastSource = -2;
      for (const p of pendingRaw) {
        if (p.si !== lastSource) {
          result.push({
            text: `> \u6765\u6E90\uFF1A[[${sources[p.si].filePath}#${sources[p.si].heading}]]`,
            source: -1,
            kind: "label"
          });
          lastSource = p.si;
        }
        result.push({ text: p.text, source: p.si, kind: "pending" });
      }
    }
    const uniqueLinesBySource = new Array(n).fill(0);
    let consensusLines = 0;
    let conflictBlocks = 0;
    let prevConflict = false;
    for (const seg of out) {
      if (seg.kind === "consensus") {
        consensusLines++;
        prevConflict = false;
      } else if (seg.kind === "conflict") {
        uniqueLinesBySource[seg.source]++;
        if (!prevConflict) {
          conflictBlocks++;
          prevConflict = true;
        }
      } else {
        uniqueLinesBySource[seg.source]++;
        prevConflict = false;
      }
    }
    const summary = {
      totalSources: n,
      baseIndex,
      consensusLines,
      uniqueLinesBySource,
      conflictBlocks,
      pendingLines: pendingRaw.length,
      nearDupLines: nearDupAbsorbed
    };
    return { segments: result, summary };
  }
  static makeSourceLabel(source, style) {
    const ref = `[[${source.filePath}#${source.heading}]]`;
    const label = `\u4EE5\u4E0B\u5185\u5BB9\u4EC5\u6765\u81EA ${ref}`;
    if (style === "hidden") {
      return `%% ${label} %%`;
    } else {
      return `> [!source]+ \u6765\u81EA ${ref}
> \u4EE5\u4E0B\u5185\u5BB9\u4EC5\u6765\u81EA\u6B64\u6765\u6E90`;
    }
  }
  /**
   * 任务3 段落级近似去重：把所有"相似但不等同"的行归并到同一个代表行。
   * 返回「归一化行 -> 代表行」映射；簇内保留最完整（最长）的变体作为代表。
   */
  static buildFuzzyCanon(norm, threshold) {
    const keys = /* @__PURE__ */ new Set();
    for (const ls of norm) {
      for (const k of ls)
        if (k !== "")
          keys.add(k);
    }
    const list = [...keys];
    if (list.length === 0 || list.length > _MergeEngine.MAX_FUZZY_KEYS) {
      return /* @__PURE__ */ new Map();
    }
    const parent = /* @__PURE__ */ new Map();
    for (const k of list)
      parent.set(k, k);
    const find = (x) => {
      let r = x;
      while (parent.get(r) !== void 0 && parent.get(r) !== r) {
        r = parent.get(r);
      }
      let cur = x;
      while (parent.get(cur) !== void 0 && parent.get(cur) !== cur && parent.get(cur) !== r) {
        const nxt = parent.get(cur);
        parent.set(cur, r);
        cur = nxt;
      }
      return r;
    };
    const sorted = [...list].sort((a, b) => a.length - b.length);
    const minRatio = Math.max(threshold, 0.01);
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      for (let j = i + 1; j < sorted.length; j++) {
        const b = sorted[j];
        if (b.length > a.length / minRatio)
          break;
        if (_MergeEngine.lineSimilarity(a, b) >= threshold) {
          const ra = find(a);
          const rb = find(b);
          if (ra !== rb) {
            const keep = ra.length >= rb.length ? ra : rb;
            parent.set(keep === ra ? rb : ra, keep);
          }
        }
      }
    }
    const canon = /* @__PURE__ */ new Map();
    for (const k of list)
      canon.set(k, find(k));
    return canon;
  }
  /** 行级相似度：字符二元组 Jaccard（中英文均适用，0~1） */
  static lineSimilarity(a, b) {
    if (a === b)
      return 1;
    if (!a || !b)
      return 0;
    const maxLen = Math.max(a.length, b.length);
    if (Math.min(a.length, b.length) / maxLen < 0.3)
      return 0;
    const ba = _MergeEngine.bigrams(a);
    const bb = _MergeEngine.bigrams(b);
    if (ba.size === 0 || bb.size === 0)
      return 0;
    const [small, large] = ba.size <= bb.size ? [ba, bb] : [bb, ba];
    let inter = 0;
    for (const g of small)
      if (large.has(g))
        inter++;
    return inter / (ba.size + bb.size - inter);
  }
  static bigrams(s) {
    const set = /* @__PURE__ */ new Set();
    if (s.length === 1)
      set.add(s);
    for (let i = 0; i + 1 < s.length; i++)
      set.add(s.slice(i, i + 2));
    return set;
  }
  /**
   * Generate YAML front matter for the merged file.
   */
  static generateFrontMatter(sources) {
    const lines = ["---"];
    lines.push("merged_headings:");
    for (const src of sources) {
      lines.push(`  - file: "${src.filePath}"`);
      lines.push(`    original: "${src.heading.replace(/"/g, '\\"')}"`);
    }
    lines.push("merged_at: " + (/* @__PURE__ */ new Date()).toISOString());
    lines.push("---");
    lines.push("");
    return lines.join("\n");
  }
};

// error-log.ts
var store = null;
var pending = [];
var PENDING_MAX = 100;
function record(level, message, detail) {
  if (store) {
    store.add(level, message, detail);
    return;
  }
  if (pending.length < PENDING_MAX)
    pending.push({ level, message, detail });
}
function logWarn(message, detail) {
  record("warn", message, detail);
}

// swallow.ts
var lastReportedAt = /* @__PURE__ */ new Map();
var THROTTLE_MS = 6e4;
function brief(e) {
  if (e instanceof Error)
    return e.message || e.name;
  if (typeof e === "string")
    return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}
function swallow(tag, e) {
  const text = brief(e);
  console.debug(`[HDD] \u5FFD\u7565\u5F02\u5E38 ${tag}: ${text}`);
  const now = Date.now();
  const last = lastReportedAt.get(tag) ?? 0;
  if (now - last < THROTTLE_MS)
    return;
  lastReportedAt.set(tag, now);
  logWarn(`\u5DF2\u5FFD\u7565\u5F02\u5E38 \xB7 ${tag}`, text);
}

// bookmark-store.ts
var BOOKMARK_FORMAT_VERSION = 1;
var BOOKMARK_FILE_NAME = "heading-bookmarks.json";
function isGroup(node) {
  return node.type === "group";
}
function isBookmark(node) {
  return node.type === "bookmark";
}
var BookmarkStore = class _BookmarkStore {
  constructor(app2, manifest) {
    this.app = app2;
    /** 最近一次写入/读取到的磁盘快照，用于检测外部（Sync）改动 */
    this.lastSerialized = "";
    this.saveTimer = null;
    /** 写盘串行链：所有 saveNow 依次排队，避免并发 delete/rename 互相踩踏（P0-5） */
    this.saveChain = null;
    this.listeners = /* @__PURE__ */ new Set();
    /** 仓库级 md 备份配置（由 main.ts 从设置同步，默认开、仓库根 `大纲收藏备份.md`） */
    this.backupEnabled = true;
    this.backupPath = "\u5927\u7EB2\u6536\u85CF\u5907\u4EFD.md";
    this.backupTimer = null;
    /**
     * filePath -> 该文件的收藏条目（惰性构建，收藏变更时失效）。
     *
     * 为什么需要：编辑器装饰在 `docChanged` 时**每次重建**，若继续用
     * `listAllBookmarks().filter(b => b.filePath === path)`，就是"每敲一个字符
     * 深度优先遍历整棵收藏树 + 分配一个全量数组"。收藏上千条时这是纯浪费。
     * 这里缓存按文件的分组，查询降为 O(1)，只在收藏真正变化时重建。
     */
    this.fileIndex = null;
    const dir = manifest.dir ?? `${app2.vault.configDir}/plugins/${manifest.id}`;
    this.filePath = `${dir}/${BOOKMARK_FILE_NAME}`;
    this.data = createEmptyData();
  }
  static {
    /** 墓碑数量上限（超过才按顺序裁剪，见 purgeTombstones） */
    this.MAX_TOMBSTONES = 5e3;
  }
  // ===== 生命周期 =====
  async load() {
    try {
      const exists = await this.app.vault.adapter.exists(this.filePath);
      if (!exists) {
        this.data = createEmptyData();
        this.lastSerialized = "";
        return;
      }
      const raw = await this.app.vault.adapter.read(this.filePath);
      try {
        const probe = JSON.parse(raw);
        if (!probe || !probe.root || probe.root.type !== "group") {
          throw new Error("\u6536\u85CF\u6587\u4EF6\u7ED3\u6784\u4E0D\u5408\u6CD5");
        }
        this.data = parseData(raw);
      } catch (corruptErr) {
        await this.salvageCorrupted(raw);
        new Notice(
          "\u26A0\uFE0F \u6536\u85CF\u6570\u636E\u6587\u4EF6\u5DF2\u635F\u574F\uFF0C\u5DF2\u56DE\u9000\u5230\u7A7A\u6536\u85CF\u5939\uFF1B\u539F\u6587\u4EF6\u5DF2\u53E6\u5B58\u4E3A .corrupted-*.json\uFF08\u5728\u63D2\u4EF6\u76EE\u5F55\u5185\uFF09\uFF0C\u53EF\u624B\u52A8\u627E\u56DE\u3002",
          12e3
        );
        console.error("[BookmarkStore] \u6536\u85CF\u6570\u636E\u6587\u4EF6\u635F\u574F\uFF0C\u5DF2\u62A2\u6551\u526F\u672C:", corruptErr);
        this.data = createEmptyData();
        this.lastSerialized = "";
        return;
      }
      this.lastSerialized = raw;
      if (this.backupEnabled && this.countAll() > 0)
        this.scheduleBackup();
    } catch (e) {
      console.error("[BookmarkStore] \u52A0\u8F7D\u6536\u85CF\u5931\u8D25\uFF0C\u4F7F\u7528\u7A7A\u6536\u85CF\u5939:", e);
      this.data = createEmptyData();
      this.lastSerialized = "";
    }
  }
  /** 由 main.ts 在设置加载/变更时调用：同步备份开关与路径 */
  syncBackupConfig(enabled, path) {
    this.backupEnabled = enabled;
    this.backupPath = path.trim() || "\u5927\u7EB2\u6536\u85CF\u5907\u4EFD.md";
    if (this.backupEnabled && this.countAll() > 0)
      this.scheduleBackup();
  }
  /**
   * 防抖写仓库级 md 备份（与 persist 解耦：即使备份写失败也不影响核心数据落盘）。
   * 默认 1s 合并连续变更；备份文件内容无变化则跳过写盘。
   */
  scheduleBackup() {
    if (!this.backupEnabled || !this.backupPath)
      return;
    if (this.backupTimer !== null)
      clearTimeout(this.backupTimer);
    this.backupTimer = setTimeout(() => {
      this.backupTimer = null;
      void this.writeBackup();
    }, 1e3);
  }
  /** 把当前收藏树拍平成备份条目（file + heading + 分组路径） */
  buildBackupEntries() {
    const out = [];
    const stripMd = (p) => p.replace(/\.md$/i, "");
    const walk = (nodes, path) => {
      for (const n of nodes) {
        if (isBookmark(n)) {
          out.push({ filePath: stripMd(n.filePath), heading: n.title, groupPath: path });
        } else if (isGroup(n)) {
          walk(n.children, [...path, n.title]);
        }
      }
    };
    walk(this.data.root.children, []);
    return out;
  }
  async writeBackup() {
    try {
      const md = serializeBackup(this.buildBackupEntries());
      const adapter2 = this.app.vault.adapter;
      const exists = await adapter2.exists(this.backupPath);
      if (exists) {
        const cur = await adapter2.read(this.backupPath);
        if (cur === md)
          return;
      }
      await adapter2.write(this.backupPath, md);
    } catch (e) {
      console.error("[BookmarkStore] \u5199\u5165\u6536\u85CF\u5907\u4EFD\u5931\u8D25\uFF08\u4E0D\u5F71\u54CD\u6838\u5FC3\u6570\u636E\uFF09:", e);
    }
  }
  /** 数据文件损坏时，把原文抢救到 .corrupted-<时间戳>.json，避免覆盖后永久丢失 */
  async salvageCorrupted(raw) {
    try {
      const ts = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
      const salvagePath = `${this.filePath}.corrupted-${ts}.json`;
      if (await this.app.vault.adapter.exists(salvagePath))
        return;
      await this.app.vault.adapter.write(salvagePath, raw);
    } catch (e) {
      console.error("[BookmarkStore] \u62A2\u6551\u635F\u574F\u6536\u85CF\u6587\u4EF6\u526F\u672C\u5931\u8D25:", e);
    }
  }
  /** 防抖保存（P0 命令/菜单触发的写入量很小，600ms 足够合并连续操作） */
  scheduleSave() {
    if (this.saveTimer !== null)
      clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.saveNow();
    }, 600);
  }
  /**
   * 立即落盘。
   *
   * P0-5 修复：两个 saveNow 若并发执行，旧实现存在"收藏文件整体消失"的竞态——
   * 两者共用同一个固定 tmp 名，后者的 `remove(正式文件)` 会把前者刚落盘的唯一副本删掉，
   * 后者的 rename 随即失败，磁盘上再无数据文件，下次 load() 判空 → 全量收藏丢失。
   * 这里用一条 Promise 串行链把所有写入排队，杜绝交错。
   */
  async saveNow() {
    const prev = this.saveChain;
    const current = (async () => {
      if (prev) {
        try {
          await prev;
        } catch (e) {
          swallow("bookmark-store:silent", e);
        }
      }
      await this.persist();
    })();
    this.saveChain = current;
    try {
      await current;
    } finally {
      if (this.saveChain === current)
        this.saveChain = null;
    }
  }
  /** 真正的一次写盘（始终被 saveNow 串行化调用） */
  async persist() {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const adapter2 = this.app.vault.adapter;
    const dir = this.filePath.split("/").slice(0, -1).join("/");
    const tmpPath = `${this.filePath}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.tmp`;
    const bakPath = `${this.filePath}.bak`;
    try {
      const diskRaw = await adapter2.exists(this.filePath) ? await adapter2.read(this.filePath) : null;
      if (diskRaw !== null && diskRaw !== this.lastSerialized) {
        this.data = mergeData(this.data, parseData(diskRaw));
        this.fileIndex = null;
      }
      this.purgeTombstones();
      const payload = JSON.stringify(this.data, null, 2);
      if (!await adapter2.exists(dir)) {
        await adapter2.mkdir(dir);
      }
      await adapter2.write(tmpPath, payload);
      let movedAside = false;
      if (await adapter2.exists(this.filePath)) {
        if (await adapter2.exists(bakPath)) {
          try {
            await adapter2.remove(bakPath);
          } catch (e) {
            swallow("bookmark-store:silent", e);
          }
        }
        await adapter2.rename(this.filePath, bakPath);
        movedAside = true;
      }
      try {
        await adapter2.rename(tmpPath, this.filePath);
      } catch (e) {
        if (movedAside) {
          try {
            await adapter2.rename(bakPath, this.filePath);
          } catch (e2) {
            swallow("bookmark-store:silent", e2);
          }
        }
        throw e;
      }
      try {
        if (await adapter2.exists(bakPath))
          await adapter2.remove(bakPath);
      } catch (e) {
        swallow("bookmark-store:silent", e);
      }
      this.lastSerialized = payload;
      this.scheduleBackup();
    } catch (e) {
      console.error("[BookmarkStore] \u4FDD\u5B58\u6536\u85CF\u5931\u8D25:", e);
      try {
        if (await adapter2.exists(tmpPath))
          await adapter2.remove(tmpPath);
      } catch (e2) {
        swallow("bookmark-store:silent", e2);
      }
    }
  }
  /**
   * 墓碑清理。
   *
   * P1 修复：原先按"保留 90 天"删除墓碑 —— 但墓碑的作用是防止**已删除的收藏被另一台设备
   * （或旧备份）同步回来后复活**。按时间清理意味着：离线超过 90 天的设备重新联网时，
   * 它那份含旧条目的数据会被当成"新增"合并进库，用户以为早就删掉的收藏集体复活。
   *
   * 改为**不按时间清理，只在数量超过上限时裁掉最旧的一批**，把"正确性"放在"文件体积"之前；
   * 上限取一个日常远达不到、但足以兜住无限膨胀的值。
   */
  purgeTombstones() {
    const tombs = this.data.deletedIds;
    if (!tombs)
      return;
    const entries = Object.entries(tombs);
    if (entries.length <= _BookmarkStore.MAX_TOMBSTONES)
      return;
    entries.sort((a, b) => a[1] - b[1]);
    const excess = entries.length - _BookmarkStore.MAX_TOMBSTONES;
    for (let i = 0; i < excess; i++) {
      delete tombs[entries[i][0]];
    }
  }
  /** 订阅变更，返回取消订阅函数（视图关闭时必须调用，否则监听器会随面板反复开关而堆积） */
  onDidChange(fn) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  notify() {
    this.fileIndex = null;
    for (const fn of this.listeners) {
      try {
        fn();
      } catch (e) {
        console.error("[BookmarkStore] listener error:", e);
      }
    }
  }
  /**
   * 外部直接改了书签字段后调用（如 resolver 的重定位 / 重新链接）。
   * 这些路径不经过 addBookmark 等 CRUD，需要手动通知面板刷新。
   */
  notifyChange() {
    this.notify();
    this.scheduleSave();
  }
  // ===== 读取 =====
  getRoot() {
    return this.data.root;
  }
  /** 深度优先遍历（树顺序）返回全部书签 */
  listAllBookmarks() {
    const out = [];
    const walk = (nodes) => {
      for (const n of nodes) {
        if (isBookmark(n))
          out.push(n);
        else
          walk(n.children);
      }
    };
    walk(this.data.root.children);
    return out;
  }
  /** 定位节点及其父容器与下标 */
  findNode(id) {
    if (this.data.root.id === id) {
      return null;
    }
    const search = (parent) => {
      for (let i = 0; i < parent.children.length; i++) {
        const child = parent.children[i];
        if (child.id === id)
          return { node: child, parent, index: i };
        if (isGroup(child)) {
          const r = search(child);
          if (r)
            return r;
        }
      }
      return null;
    };
    return search(this.data.root);
  }
  findBookmark(id) {
    const r = this.findNode(id);
    return r && isBookmark(r.node) ? r.node : null;
  }
  /** 精确锚点查重：同文件 + 同 coreTitle + 同 occurrence */
  findByAnchor(filePath, coreTitle, occurrence) {
    return this.listAllBookmarks().find(
      (b) => b.filePath === filePath && b.coreTitle === coreTitle && b.occurrence === occurrence
    ) ?? null;
  }
  findByCoreTitle(coreTitle) {
    return this.listAllBookmarks().filter((b) => b.coreTitle === coreTitle);
  }
  /**
   * 按"同文件 + 同 coreTitle + 行号容差"查找。
   * 用于判断"当前光标处是否已收藏"——容差能覆盖轻微的行号漂移（往前面插入几行后仍认得出）。
   */
  findByLocation(filePath, coreTitle, line, tolerance = 5) {
    const cands = this.listAllBookmarks().filter(
      (b) => b.filePath === filePath && b.coreTitle === coreTitle
    );
    let best = null;
    let bestDiff = Infinity;
    for (const b of cands) {
      const d = Math.abs(b.line - line);
      if (d <= tolerance && d < bestDiff) {
        bestDiff = d;
        best = b;
      }
    }
    return best;
  }
  /**
   * 按文件取收藏：O(1)（走惰性索引），不再每次 DFS 全库。
   * ⚠️ 返回的是**内部数组，只读**；需要改动或长期持有请用 findByFile（返回副本）。
   */
  getBookmarksOfFile(filePath) {
    return this.ensureFileIndex().get(filePath) ?? [];
  }
  /** 惰性构建"按文件"索引；任何收藏变更（notify）都会把它置空重建 */
  ensureFileIndex() {
    if (this.fileIndex)
      return this.fileIndex;
    const m = /* @__PURE__ */ new Map();
    for (const bm of this.listAllBookmarks()) {
      let arr = m.get(bm.filePath);
      if (!arr) {
        arr = [];
        m.set(bm.filePath, arr);
      }
      arr.push(bm);
    }
    this.fileIndex = m;
    return m;
  }
  /** 按文件取收藏（返回副本，可安全改动/长期持有） */
  findByFile(filePath) {
    return this.getBookmarksOfFile(filePath).slice();
  }
  countAll() {
    return this.listAllBookmarks().length;
  }
  // ===== 写入 =====
  /**
   * 新增书签。命中同锚点（filePath + coreTitle + occurrence）时拒绝，
   * 由调用方提示"已收藏在 X"并给出跳转/移动入口。
   */
  addBookmark(spec, parentId) {
    const existing = this.findByAnchor(spec.filePath, spec.coreTitle, spec.occurrence);
    if (existing) {
      return { ok: false, reason: "duplicate", existing };
    }
    const parent = parentId ? this.findNode(parentId) : null;
    if (parentId && (!parent || !isGroup(parent.node))) {
      return { ok: false, reason: "not-found" };
    }
    const now = Date.now();
    const bm = {
      id: genId(),
      type: "bookmark",
      filePath: spec.filePath,
      title: spec.title,
      originalTitle: spec.title,
      coreTitle: spec.coreTitle,
      level: spec.level,
      line: spec.line,
      ancestorTitles: spec.ancestorTitles,
      contentFingerprint: spec.contentFingerprint,
      occurrence: spec.occurrence,
      note: "",
      createdAt: now,
      updatedAt: now,
      wordCount: spec.wordCount,
      wordCountAt: now,
      status: "ok",
      lastResolvedAt: now
    };
    const target = parent ? parent.node : this.data.root;
    target.children.push(bm);
    target.updatedAt = now;
    this.notify();
    this.scheduleSave();
    return { ok: true, bookmark: bm };
  }
  /** 删除节点（书签或文件夹，文件夹递归删除），并记录墓碑用于同步合并 */
  removeNode(id) {
    const r = this.findNode(id);
    if (!r)
      return false;
    const collect = (n) => isGroup(n) ? [n.id, ...n.children.flatMap(collect)] : [n.id];
    const ids = collect(r.node);
    if (!this.data.deletedIds)
      this.data.deletedIds = {};
    const now = Date.now();
    for (const i of ids)
      this.data.deletedIds[i] = now;
    r.parent.children.splice(r.index, 1);
    r.parent.updatedAt = now;
    this.notify();
    this.scheduleSave();
    return true;
  }
  /**
   * 批量删除（2026-11-15 OD-09）。
   *
   * 语义与 `removeNode` 完全一致（墓碑 + 递归删文件夹），差别只在**只 notify / 只落盘一次** ——
   * 循环调单条会让面板重绘 N 次、写盘排队 N 次，选 20 条时肉眼可见地卡。
   * 已被父节点带走的孩子 findNode 会失败 → 自动跳过，不会重复计数。
   *
   * @returns 实际删除的顶层节点数
   */
  removeMany(ids) {
    let removed = 0;
    const now = Date.now();
    const done = /* @__PURE__ */ new Set();
    for (const id of ids) {
      if (done.has(id))
        continue;
      done.add(id);
      const r = this.findNode(id);
      if (!r)
        continue;
      const collect = (n) => isGroup(n) ? [n.id, ...n.children.flatMap(collect)] : [n.id];
      if (!this.data.deletedIds)
        this.data.deletedIds = {};
      for (const i of collect(r.node))
        this.data.deletedIds[i] = now;
      r.parent.children.splice(r.index, 1);
      r.parent.updatedAt = now;
      removed++;
    }
    if (removed > 0) {
      this.notify();
      this.scheduleSave();
    }
    return removed;
  }
  /**
   * 批量移动（2026-11-15 OD-09）：把这些节点依次挂到目标容器的**末尾**。
   *
   * 跳过三种非法/无意义情况：目标容器自身、移进自己子孙、本来就在目标容器里。
   * 同样只 notify / 落盘一次。
   *
   * @returns 实际移动的节点数
   */
  moveMany(ids, targetParentId) {
    let target = this.data.root;
    if (targetParentId) {
      const t = this.findNode(targetParentId);
      if (!t || !isGroup(t.node))
        return 0;
      target = t.node;
    }
    let moved = 0;
    const now = Date.now();
    for (const id of ids) {
      if (id === targetParentId)
        continue;
      if (targetParentId && this.isDescendant(id, targetParentId))
        continue;
      const r = this.findNode(id);
      if (!r || r.parent === target)
        continue;
      const [node] = r.parent.children.splice(r.index, 1);
      node.updatedAt = now;
      r.parent.updatedAt = now;
      target.children.push(node);
      moved++;
    }
    if (moved > 0) {
      target.updatedAt = now;
      this.notify();
      this.scheduleSave();
    }
    return moved;
  }
  createGroup(title, parentId) {
    const parent = parentId ? this.findNode(parentId) : null;
    if (parentId && (!parent || !isGroup(parent.node)))
      return null;
    const now = Date.now();
    const g = {
      id: genId(),
      type: "group",
      title,
      children: [],
      collapsed: false,
      createdAt: now,
      updatedAt: now
    };
    const target = parent ? parent.node : this.data.root;
    target.children.push(g);
    target.updatedAt = now;
    this.notify();
    this.scheduleSave();
    return g;
  }
  /**
   * 半自动归档：按名称链（如 [文档名, 父标题, 父标题]）逐级创建/复用文件夹，
   * 返回最末级文件夹 id。若某一级创建失败则返回已成功部分的最末 id。
   * 供"自动按层级归档收藏"使用，避免用户手动建文件夹 + 拖拽。
   */
  ensureFolderPath(parts) {
    let parent = this.data.root;
    let leafId = null;
    for (const raw of parts) {
      const title = (raw ?? "").trim();
      if (!title)
        continue;
      let child = parent.children.find(
        (c) => isGroup(c) && c.title === title
      );
      if (!child) {
        const created = this.createGroup(title, parent.id === this.data.root.id ? void 0 : parent.id);
        if (!created)
          break;
        child = created;
      }
      parent = child;
      leafId = child.id;
    }
    return leafId;
  }
  renameGroup(id, title) {
    const r = this.findNode(id);
    if (!r || !isGroup(r.node))
      return false;
    r.node.title = title;
    r.node.updatedAt = Date.now();
    this.notify();
    this.scheduleSave();
    return true;
  }
  setCollapsed(id, collapsed) {
    const r = this.findNode(id);
    if (!r || !isGroup(r.node))
      return false;
    r.node.collapsed = collapsed;
    r.node.updatedAt = Date.now();
    this.scheduleSave();
    return true;
  }
  /** 移动节点到目标父容器（P1 面板拖放使用）。返回 false 表示非法（如移入自身子孙） */
  moveNode(id, targetParentId, targetIndex) {
    if (id === targetParentId)
      return false;
    if (targetParentId && this.isDescendant(id, targetParentId))
      return false;
    const r = this.findNode(id);
    if (!r)
      return false;
    let target = this.data.root;
    if (targetParentId) {
      const t = this.findNode(targetParentId);
      if (!t || !isGroup(t.node))
        return false;
      target = t.node;
    }
    const sameParent = r.parent === target;
    let insertAt = Math.max(0, Math.min(targetIndex, target.children.length));
    if (sameParent && r.index < insertAt)
      insertAt--;
    const [moved] = r.parent.children.splice(r.index, 1);
    target.children.splice(insertAt, 0, moved);
    const now = Date.now();
    moved.updatedAt = now;
    r.parent.updatedAt = now;
    target.updatedAt = now;
    this.notify();
    this.scheduleSave();
    return true;
  }
  isDescendant(ancestorId, nodeId) {
    const a = this.findNode(ancestorId);
    if (!a || !isGroup(a.node))
      return false;
    const walk = (g) => {
      for (const c of g.children) {
        if (c.id === nodeId)
          return true;
        if (isGroup(c) && walk(c))
          return true;
      }
      return false;
    };
    return walk(a.node);
  }
  setNote(id, note) {
    const bm = this.findBookmark(id);
    if (!bm)
      return false;
    bm.note = note;
    bm.updatedAt = Date.now();
    this.notify();
    this.scheduleSave();
    return true;
  }
  /**
   * 设置阅读状态（v2.0.61）。
   * "未读"是默认值：切回未读时**直接删字段**而不写 `readState: "unread"`，
   * 免得每收藏一条都多存一个毫无信息量的键（也让老数据保持原样）。
   */
  setReadState(id, state) {
    const bm = this.findBookmark(id);
    if (!bm)
      return false;
    const next = normalizeReadState(state);
    if (next && next !== "unread") {
      bm.readState = next;
      bm.readAt = next === "done" ? Date.now() : Date.now();
    } else {
      delete bm.readState;
      delete bm.readAt;
    }
    bm.updatedAt = Date.now();
    this.notify();
    this.scheduleSave();
    return true;
  }
  /** 设置阅读进度 0~100；传 undefined / 非法值表示清除进度 */
  setProgress(id, progress) {
    const bm = this.findBookmark(id);
    if (!bm)
      return false;
    const p = normalizeProgress(progress);
    if (p === void 0)
      delete bm.progress;
    else
      bm.progress = p;
    bm.updatedAt = Date.now();
    this.notify();
    this.scheduleSave();
    return true;
  }
  setDisplayName(id, name) {
    const bm = this.findBookmark(id);
    if (!bm)
      return false;
    const t = name.trim();
    if (t)
      bm.displayName = t;
    else
      delete bm.displayName;
    bm.updatedAt = Date.now();
    this.notify();
    this.scheduleSave();
    return true;
  }
  /** 文件重命名/移动：唯一能 100% 精确处理的场景，由 vault rename 事件驱动 */
  updateFilePath(oldPath, newPath) {
    let n = 0;
    for (const bm of this.listAllBookmarks()) {
      if (bm.filePath === oldPath) {
        bm.filePath = newPath;
        bm.updatedAt = Date.now();
        n++;
      }
    }
    if (n > 0) {
      this.notify();
      this.scheduleSave();
    }
    return n;
  }
  /**
   * 文件内插入/删除行后，修正该文件内书签的行号。
   * 用于「写入硬锚点」后回写偏移（硬锚点会在标题下方插入一行）。
   */
  shiftLines(filePath, fromLine, delta) {
    if (delta === 0)
      return;
    let dirty = false;
    for (const bm of this.listAllBookmarks()) {
      if (bm.filePath === filePath && bm.line >= fromLine) {
        bm.line = Math.max(0, bm.line + delta);
        bm.updatedAt = Date.now();
        dirty = true;
      }
    }
    if (dirty)
      this.scheduleSave();
  }
  /**
   * 在标题行下方写入一行硬锚点注释 `%%hd-bm:<id>%%`。
   * 默认关闭（bookmarkWriteAnchor）——会改动用户笔记，仅在用户明确开启时使用。
   * @returns 是否写入成功
   */
  async writeAnchor(bm) {
    const file = this.app.vault.getAbstractFileByPath(bm.filePath);
    if (!(file instanceof TFile))
      return false;
    try {
      const content = await this.app.vault.cachedRead(file);
      const lines = content.split("\n");
      if (bm.line >= lines.length)
        return false;
      const marker = `%%hd-bm:${bm.id}%%`;
      if (lines[bm.line + 1] === marker)
        return true;
      lines.splice(bm.line + 1, 0, marker);
      await this.app.vault.modify(file, lines.join("\n"));
      this.shiftLines(bm.filePath, bm.line + 1, 1);
      return true;
    } catch (e) {
      console.error("[BookmarkStore] \u5199\u5165\u786C\u951A\u70B9\u5931\u8D25:", e);
      return false;
    }
  }
  /**
   * 统计某标题下的字数（Chinese=汉字数 / English=英文词数）。
   * 区间为：标题行之后，直到下一个同级或更高级标题之前。
   */
  async computeWordCount(filePath, startLine, level, mode) {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile))
      return 0;
    try {
      const content = await this.app.vault.cachedRead(file);
      const lines = content.split("\n");
      let end = lines.length - 1;
      for (let i = startLine + 1; i < lines.length; i++) {
        const m = /^(#{1,6})\s/.exec(lines[i]);
        if (m && m[1].length <= level) {
          end = i - 1;
          break;
        }
      }
      const seg = lines.slice(startLine + 1, end + 1).filter((l) => !/^\s*%%/.test(l)).join("\n");
      return mode === "chinese" ? countChineseChars(seg) : countEnglishWords(seg);
    } catch (e) {
      console.error("[BookmarkStore] \u7EDF\u8BA1\u5B57\u6570\u5931\u8D25:", e);
      return 0;
    }
  }
  /** 收集某标题下的直接子标题名与正文前段，供生成指纹 */
  async collectFingerprintInput(filePath, startLine, level) {
    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!(file instanceof TFile))
      return { subHeadings: [], bodyHead: "" };
    try {
      const content = await this.app.vault.cachedRead(file);
      const lines = content.split("\n");
      const subHeadings = [];
      const body = [];
      let collectingBody = true;
      for (let i = startLine + 1; i < lines.length; i++) {
        const m = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
        if (m) {
          if (m[1].length <= level)
            break;
          if (m[1].length === level + 1)
            subHeadings.push(m[2].trim());
          collectingBody = false;
          continue;
        }
        if (collectingBody)
          body.push(lines[i]);
      }
      return { subHeadings, bodyHead: body.join("\n").trim() };
    } catch (e) {
      console.error("[BookmarkStore] \u91C7\u96C6\u6307\u7EB9\u8F93\u5165\u5931\u8D25:", e);
      return { subHeadings: [], bodyHead: "" };
    }
  }
};
function genId() {
  return `bm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
function createEmptyData() {
  const now = Date.now();
  return {
    version: BOOKMARK_FORMAT_VERSION,
    root: {
      id: "root",
      type: "group",
      title: "\u6536\u85CF\u5939",
      children: [],
      collapsed: false,
      createdAt: now,
      updatedAt: now
    },
    deletedIds: {}
  };
}
function parseData(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.root || parsed.root.type !== "group")
      return createEmptyData();
    return {
      version: typeof parsed.version === "number" ? parsed.version : BOOKMARK_FORMAT_VERSION,
      root: sanitizeGroup(parsed.root),
      deletedIds: parsed.deletedIds ?? {}
    };
  } catch (e) {
    console.error("[BookmarkStore] \u6536\u85CF\u6570\u636E\u89E3\u6790\u5931\u8D25\uFF0C\u4F7F\u7528\u7A7A\u6536\u85CF\u5939:", e);
    return createEmptyData();
  }
}
function sanitizeGroup(g) {
  const children = [];
  for (const c of Array.isArray(g.children) ? g.children : []) {
    if (isGroup(c)) {
      children.push(sanitizeGroup(c));
    } else if (isBookmark(c) && typeof c.id === "string" && typeof c.filePath === "string") {
      const now = Date.now();
      children.push({
        ...c,
        type: "bookmark",
        title: typeof c.title === "string" ? c.title : typeof c.coreTitle === "string" ? c.coreTitle : "",
        originalTitle: typeof c.originalTitle === "string" ? c.originalTitle : typeof c.title === "string" ? c.title : "",
        coreTitle: typeof c.coreTitle === "string" ? c.coreTitle : "",
        level: typeof c.level === "number" ? c.level : 1,
        line: typeof c.line === "number" ? c.line : 0,
        ancestorTitles: Array.isArray(c.ancestorTitles) ? c.ancestorTitles : [],
        contentFingerprint: typeof c.contentFingerprint === "string" ? c.contentFingerprint : "",
        note: typeof c.note === "string" ? c.note : "",
        status: c.status ?? "ok",
        occurrence: typeof c.occurrence === "number" ? c.occurrence : 0,
        createdAt: typeof c.createdAt === "number" ? c.createdAt : now,
        updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : now,
        wordCount: typeof c.wordCount === "number" ? c.wordCount : 0,
        wordCountAt: typeof c.wordCountAt === "number" ? c.wordCountAt : now,
        lastResolvedAt: typeof c.lastResolvedAt === "number" ? c.lastResolvedAt : 0,
        // 阅读状态（v2.0.61）：非法值归一为 undefined，JSON 序列化时会被自动省略，
        // 老数据缺这两个字段完全不受影响。
        readState: normalizeReadState(c.readState),
        progress: normalizeProgress(c.progress)
      });
    }
  }
  return {
    id: g.id ?? "root",
    type: "group",
    title: typeof g.title === "string" ? g.title : "\u672A\u547D\u540D",
    children,
    collapsed: !!g.collapsed,
    createdAt: g.createdAt ?? Date.now(),
    updatedAt: g.updatedAt ?? Date.now()
  };
}
var DELETION_RESURRECT_TOLERANCE_MS = 2 * 60 * 1e3;
function mergeData(local, remote) {
  const localTombs = local.deletedIds ?? {};
  const remoteTombs = remote.deletedIds ?? {};
  const mergedRoot = mergeGroup(local.root, remote.root, localTombs, remoteTombs);
  const tombs = { ...remoteTombs };
  for (const [id, t] of Object.entries(localTombs)) {
    tombs[id] = Math.max(tombs[id] ?? 0, t);
  }
  return {
    version: BOOKMARK_FORMAT_VERSION,
    root: mergedRoot,
    deletedIds: tombs
  };
}
function mergeGroup(local, remote, localTombs, remoteTombs) {
  const remoteMap = /* @__PURE__ */ new Map();
  for (const c of remote.children)
    remoteMap.set(c.id, c);
  const tomb = (id, deletedIds) => {
    const t = deletedIds[id];
    return typeof t === "number" ? t : null;
  };
  const children = [];
  for (const lc of local.children) {
    const rc = remoteMap.get(lc.id);
    const remoteDeletedAt = tomb(lc.id, remoteTombs);
    if (remoteDeletedAt !== null && lc.updatedAt <= remoteDeletedAt + DELETION_RESURRECT_TOLERANCE_MS)
      continue;
    if (!rc) {
      children.push(lc);
      continue;
    }
    if (isBookmark(lc) && isBookmark(rc)) {
      children.push(lc.updatedAt >= rc.updatedAt ? lc : rc);
    } else if (isGroup(lc) && isGroup(rc)) {
      children.push(mergeGroup(lc, rc, localTombs, remoteTombs));
    } else {
      children.push(lc.updatedAt >= rc.updatedAt ? lc : rc);
    }
  }
  const localIds = new Set(local.children.map((c) => c.id));
  for (const rc of remote.children) {
    if (localIds.has(rc.id))
      continue;
    const localDeletedAt = tomb(rc.id, localTombs);
    if (localDeletedAt !== null && rc.updatedAt <= localDeletedAt + DELETION_RESURRECT_TOLERANCE_MS)
      continue;
    children.push(rc);
  }
  return {
    ...local.updatedAt >= remote.updatedAt ? local : remote,
    children
  };
}

// task-manager.ts
var TASK_FILE_NAME = "duplicate-tasks.json";
var TaskManager = class {
  constructor(app2, manifest) {
    this.app = app2;
    this.tasks = [];
    this.saveTimer = null;
    this.listeners = /* @__PURE__ */ new Set();
    const dir = manifest.dir ?? `${app2.vault.configDir}/plugins/${manifest.id}`;
    this.filePath = `${dir}/${TASK_FILE_NAME}`;
  }
  async load() {
    try {
      const adapter2 = this.app.vault.adapter;
      if (await adapter2.exists(this.filePath)) {
        const raw = await adapter2.read(this.filePath);
        const data = JSON.parse(raw);
        const list = Array.isArray(data) ? data : data?.tasks;
        if (Array.isArray(list)) {
          const now = Date.now();
          this.tasks = list.filter(
            (t) => t && typeof t === "object" && typeof t.coreTitle === "string"
          ).map((t) => ({
            ...t,
            createdAt: t.createdAt ?? now,
            updatedAt: t.updatedAt ?? t.createdAt ?? now,
            hitCount: t.hitCount ?? 0
          }));
        }
      }
    } catch (e) {
      console.error("[TaskManager] \u52A0\u8F7D\u5F85\u5904\u7406\u4EFB\u52A1\u5931\u8D25:", e);
      try {
        new Notice(
          "\u26A0\uFE0F \u5F85\u5904\u7406\u4EFB\u52A1\u6570\u636E\u8BFB\u53D6\u5931\u8D25\uFF08\u6587\u4EF6\u53EF\u80FD\u5DF2\u635F\u574F\uFF09\u3002\u539F\u6587\u4EF6\u672A\u88AB\u6539\u52A8\uFF0C\u53EF\u624B\u52A8\u68C0\u67E5\u63D2\u4EF6\u76EE\u5F55\u4E0B duplicate-tasks.json\u3002",
          1e4
        );
      } catch (e2) {
        swallow("task-manager:silent", e2);
      }
    }
  }
  /**
   * 添加或更新任务。以 coreTitle 为去重键：
   * - 已存在待处理任务 → 只更新命中信息与计数，不重复新增；
   * - 已存在已完成任务 → 自动重新打开为待处理（问题再次出现），仍不新增；
   * - 已存在已忽略任务 → 不再记录（尊重用户忽略意图）。
   * @returns true 表示本次是新建任务
   */
  addOrUpdate(input) {
    const now = Date.now();
    const existing = this.tasks.find((t) => t.coreTitle === input.coreTitle);
    if (existing) {
      if (existing.status === "ignored")
        return false;
      existing.hitCount++;
      existing.updatedAt = now;
      existing.filePath = input.filePath;
      if (input.otherFilePath)
        existing.otherFilePath = input.otherFilePath;
      if (input.otherLine !== void 0)
        existing.otherLine = input.otherLine;
      existing.source = input.source;
      existing.kind = input.kind;
      if (existing.status === "done") {
        existing.status = "pending";
        existing.resolvedAt = void 0;
      }
      this.scheduleSave();
      this.emitChange();
      return false;
    }
    const task = {
      id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      coreTitle: input.coreTitle,
      original: input.original,
      filePath: input.filePath,
      otherFilePath: input.otherFilePath,
      otherLine: input.otherLine,
      status: "pending",
      source: input.source,
      kind: input.kind,
      createdAt: now,
      updatedAt: now,
      hitCount: 1
    };
    this.tasks.unshift(task);
    this.scheduleSave();
    this.emitChange();
    return true;
  }
  markDone(id) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t || t.status === "done")
      return;
    t.status = "done";
    t.resolvedAt = Date.now();
    this.scheduleSave();
    this.emitChange();
  }
  markIgnored(id) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t || t.status === "ignored")
      return;
    t.status = "ignored";
    t.resolvedAt = Date.now();
    this.scheduleSave();
    this.emitChange();
  }
  markPending(id) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t || t.status === "pending")
      return;
    t.status = "pending";
    t.resolvedAt = void 0;
    this.scheduleSave();
    this.emitChange();
  }
  removeTask(id) {
    const before = this.tasks.length;
    this.tasks = this.tasks.filter((x) => x.id !== id);
    if (this.tasks.length !== before) {
      this.scheduleSave();
      this.emitChange();
    }
  }
  clearDone() {
    const before = this.tasks.length;
    this.tasks = this.tasks.filter((x) => x.status !== "done");
    const removed = before - this.tasks.length;
    if (removed > 0) {
      this.scheduleSave();
      this.emitChange();
    }
    return removed;
  }
  clearAll() {
    const n = this.tasks.length;
    if (n > 0) {
      this.tasks = [];
      this.scheduleSave();
      this.emitChange();
    }
    return n;
  }
  /** 设置某任务备注（用于记录忽略/完成原因） */
  setNote(id, note) {
    const t = this.tasks.find((x) => x.id === id);
    if (!t)
      return;
    const trimmed = note.trim();
    if (trimmed)
      t.note = trimmed;
    else
      delete t.note;
    this.scheduleSave();
    this.emitChange();
  }
  /**
   * 按核心标题关闭任务（标记完成）。供"合并/删除源后自动收口"联动使用：
   * 返回是否有关闭动作发生。
   */
  autoResolveByCore(coreTitle) {
    const t = this.tasks.find((x) => x.coreTitle === coreTitle && x.status === "pending");
    if (!t)
      return false;
    t.status = "done";
    t.resolvedAt = Date.now();
    this.scheduleSave();
    this.emitChange();
    return true;
  }
  getTasks() {
    return [...this.tasks];
  }
  getPendingCount() {
    let n = 0;
    for (const t of this.tasks) {
      if (t.status === "pending")
        n++;
    }
    return n;
  }
  getStats() {
    let pending2 = 0;
    let done = 0;
    let ignored = 0;
    for (const t of this.tasks) {
      if (t.status === "pending")
        pending2++;
      else if (t.status === "done")
        done++;
      else
        ignored++;
    }
    return { pending: pending2, done, ignored, total: this.tasks.length };
  }
  onDidChange(cb) {
    this.listeners.add(cb);
  }
  offDidChange(cb) {
    this.listeners.delete(cb);
  }
  emitChange() {
    for (const cb of this.listeners)
      cb();
  }
  scheduleSave() {
    if (this.saveTimer !== null)
      clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.saveNow();
    }, 800);
  }
  async saveNow() {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const adapter2 = this.app.vault.adapter;
    const dir = this.filePath.split("/").slice(0, -1).join("/");
    const tmpPath = `${this.filePath}.tmp`;
    try {
      if (!await adapter2.exists(dir)) {
        await adapter2.mkdir(dir);
      }
      await adapter2.write(
        tmpPath,
        JSON.stringify({ version: 1, tasks: this.tasks }, null, 2)
      );
      if (await adapter2.exists(this.filePath)) {
        await adapter2.remove(this.filePath);
      }
      await adapter2.rename(tmpPath, this.filePath);
    } catch (e) {
      console.error("[TaskManager] \u4FDD\u5B58\u5F85\u5904\u7406\u4EFB\u52A1\u5931\u8D25:", e);
      try {
        if (await adapter2.exists(tmpPath))
          await adapter2.remove(tmpPath);
      } catch (e2) {
        swallow("task-manager:silent", e2);
      }
    }
  }
};

// cache-integrity.ts
var CACHE_STARVATION_RATIO = 0.5;
function isStarvedCache(indexedFileCount, candidateFileCount) {
  if (!Number.isFinite(indexedFileCount) || !Number.isFinite(candidateFileCount))
    return false;
  if (indexedFileCount < 0 || candidateFileCount <= 0)
    return false;
  return indexedFileCount < candidateFileCount * CACHE_STARVATION_RATIO;
}

// cache-manager.ts
var CacheManager = class {
  constructor(plugin, headingIndex) {
    /** 缓存文件名（位于插件目录下） */
    this.cacheFileName = "heading-index-cache.json";
    /** 旧版遗留字段是否已检查过（避免每次保存都读一次 data.json） */
    this.legacyFieldChecked = false;
    this.plugin = plugin;
    this.headingIndex = headingIndex;
  }
  get dir() {
    return this.plugin.manifest.dir ?? null;
  }
  get cachePath() {
    const d = this.dir;
    return d ? `${d}/${this.cacheFileName}` : null;
  }
  /** 启动后加载缓存；返回 true 表示缓存有效已载入，false 表示需全量重建 */
  async load() {
    await this.cleanupTempFile();
    const start = performance.now();
    let cache = await this.readFile();
    if (!cache) {
      const data = await this.plugin.loadData() ?? {};
      cache = data?.headingIndexCache;
    }
    if (cache) {
      const pool = cache.stringPool;
      if (Array.isArray(pool)) {
        const candidates = this.headingIndex.countCandidateFiles();
        if (isStarvedCache(pool.length, candidates)) {
          console.warn(
            `[HDD] \u7D22\u5F15\u7F13\u5B58\u8986\u76D6\u6587\u4EF6\u8FC7\u5C11\uFF08${pool.length}/${candidates}\uFF09\uFF0C\u5224\u4E3A\u9965\u997F\u7F13\u5B58\uFF0C\u653E\u5F03\u52A0\u8F7D\u5E76\u5168\u91CF\u91CD\u5EFA`
          );
          this.headingIndex.reset();
          this.headingIndex.cacheLoadedFrom = "rebuild";
          this.headingIndex.cacheMissCount++;
          return false;
        }
      }
      try {
        this.headingIndex.deserialize(cache);
        this.headingIndex.cacheLoadedFrom = "cache";
        this.headingIndex.lastCacheLoadDurationMs = Math.round(performance.now() - start);
        this.headingIndex.cacheHitCount++;
        this.headingIndex.setIgnoredTitlesFromHeadings(
          this.plugin.settings.ignoredHeadings ?? []
        );
        const s = this.plugin.settings;
        s.ignoredTitles = (s.ignoredHeadings ?? []).map(
          (h) => h.coreTitle || h.target
        );
        this.headingIndex.markReady();
        void this.headingIndex.refreshDomainH1s();
        this.plugin.highlighter?.invalidate();
        return true;
      } catch (e) {
        console.warn("\u52A0\u8F7D\u7F13\u5B58\u7D22\u5F15\u5931\u8D25\uFF0C\u5C06\u5168\u91CF\u91CD\u5EFA:", e);
        this.headingIndex.reset();
        this.headingIndex.cacheLoadedFrom = "rebuild";
        this.headingIndex.cacheMissCount++;
        return false;
      }
    }
    this.headingIndex.cacheLoadedFrom = "none";
    this.headingIndex.cacheMissCount++;
    return false;
  }
  /** 序列化并写盘（含尺寸优化 + 清理旧 data.json 字段） */
  async save() {
    if (!this.cachePath)
      return;
    if (this.headingIndex.isBuilding()) {
      console.warn("[HDD] \u5168\u91CF\u91CD\u5EFA\u8FDB\u884C\u4E2D\uFF0C\u8DF3\u8FC7\u672C\u6B21\u7D22\u5F15\u7F13\u5B58\u4FDD\u5B58\uFF08\u907F\u514D\u5199\u5165\u534A\u4E2A\u7D22\u5F15\uFF09");
      return;
    }
    const serialized = this.headingIndex.serialize();
    const optimized = this.optimize(serialized);
    const tmpPath = `${this.cachePath}.tmp`;
    try {
      await this.plugin.app.vault.adapter.write(tmpPath, JSON.stringify(optimized));
      if (await this.plugin.app.vault.adapter.exists(this.cachePath)) {
        await this.plugin.app.vault.adapter.remove(this.cachePath);
      }
      await this.plugin.app.vault.adapter.rename(tmpPath, this.cachePath);
      this.headingIndex.cacheSavedAt = Date.now();
    } catch (e) {
      console.warn("\u5199\u5165\u7D22\u5F15\u7F13\u5B58\u6587\u4EF6\u5931\u8D25:", e);
      try {
        if (await this.plugin.app.vault.adapter.exists(tmpPath)) {
          await this.plugin.app.vault.adapter.remove(tmpPath);
        }
      } catch (e2) {
        swallow("cache-manager:silent", e2);
      }
    }
    if (!this.legacyFieldChecked) {
      this.legacyFieldChecked = true;
      try {
        const existing = await this.plugin.loadData() ?? {};
        if ("headingIndexCache" in existing) {
          const cleaned = { ...existing };
          delete cleaned.headingIndexCache;
          await this.plugin.saveData(cleaned);
        }
      } catch {
        this.legacyFieldChecked = false;
      }
    }
  }
  /** 删除磁盘上的索引缓存文件（含残留临时文件），下次重建时从零生成。
   *  用于怀疑缓存损坏/口径错乱时强制刷新（设置页「清除缓存文件并重建」按钮调用）。 */
  async clearCacheFile() {
    if (!this.cachePath)
      return;
    try {
      if (await this.plugin.app.vault.adapter.exists(this.cachePath)) {
        await this.plugin.app.vault.adapter.remove(this.cachePath);
      }
    } catch (e) {
      console.warn("\u5220\u9664\u7D22\u5F15\u7F13\u5B58\u6587\u4EF6\u5931\u8D25:", e);
    }
    await this.cleanupTempFile();
  }
  /** #11 可观测性：返回缓存文件大小（KB，未写盘返回 0） */
  async getCacheSizeKB() {
    if (!this.cachePath)
      return 0;
    try {
      if (await this.plugin.app.vault.adapter.exists(this.cachePath)) {
        const stat = await this.plugin.app.vault.adapter.stat(this.cachePath);
        return stat ? Math.round(stat.size / 1024 * 10) / 10 : 0;
      }
    } catch (e) {
      swallow("cache-manager:silent", e);
    }
    return 0;
  }
  /** 清理上次写盘中断残留的临时文件，避免下次启动读到半成品缓存 */
  async cleanupTempFile() {
    if (!this.cachePath)
      return;
    const tmpPath = `${this.cachePath}.tmp`;
    try {
      if (await this.plugin.app.vault.adapter.exists(tmpPath)) {
        await this.plugin.app.vault.adapter.remove(tmpPath);
      }
    } catch (e) {
      swallow("cache-manager:silent", e);
    }
  }
  async readFile() {
    if (!this.cachePath)
      return null;
    try {
      if (await this.plugin.app.vault.adapter.exists(this.cachePath)) {
        const raw = await this.plugin.app.vault.adapter.read(this.cachePath);
        return JSON.parse(raw);
      }
    } catch (e) {
      console.warn("\u8BFB\u53D6\u7D22\u5F15\u7F13\u5B58\u6587\u4EF6\u5931\u8D25:", e);
    }
    return null;
  }
  /**
   * 缓存尺寸优化：压缩每个标题的冗余条目数、限制相似组数量。
   * 防止缓存随仓库规模线性膨胀。
   *
   * v2026.11.03：单标题条数上限从硬编码 50 改为**可设置项**（默认 2000），
   * 并且**裁过就必须留痕**（truncatedTitles）——
   * 旧实现静默丢弃超出部分，真实库实测「摘要」出现 768 次 → 只剩 50 条 →
   * 重启后重复浏览器只显示 50 处，用户误以为"已经查干净"，实际漏报 718 处。
   * 现在：① 默认上限足以覆盖真实库；② 真裁了会在 UI 上标「已截断」，不再静默。
   */
  optimize(cache) {
    const limit = this.getMaxEntriesPerTitle();
    const MAX_SIMILAR_GROUPS = 200;
    const result = { ...cache };
    const truncated = {};
    const trim = (field) => {
      const map = result[field];
      if (map && typeof map === "object") {
        const m = map;
        for (const key of Object.keys(m)) {
          if (Array.isArray(m[key]) && m[key].length > limit) {
            truncated[key] = m[key].length;
            m[key] = m[key].slice(0, limit);
          }
        }
      }
    };
    trim("coreToInfos");
    if (Array.isArray(result.similarGroups) && result.similarGroups.length > MAX_SIMILAR_GROUPS) {
      const groups = result.similarGroups;
      groups.sort((a, b) => b.length - a.length);
      result.similarGroups = groups.slice(0, MAX_SIMILAR_GROUPS);
    }
    result.truncatedTitles = truncated;
    this.headingIndex.setTruncatedTitles(truncated);
    const nTruncated = Object.keys(truncated).length;
    if (nTruncated > 0) {
      console.warn(
        `[HDD] ${nTruncated} \u4E2A\u6807\u9898\u8D85\u8FC7\u5355\u6807\u9898\u4E0A\u9650 ${limit} \u6761\uFF0C\u5DF2\u88C1\u526A\uFF08\u91CD\u590D\u6D4F\u89C8\u5668\u4F1A\u6807\u300C\u5DF2\u622A\u65AD\u300D\uFF09`
      );
    }
    return result;
  }
  /**
   * 单标题条数上限：优先取插件设置；取不到（老 data.json / 测试桩）回落到默认值 2000。
   */
  getMaxEntriesPerTitle() {
    const raw = this.plugin?.settings?.maxEntriesPerTitle;
    return normalizeMaxEntriesPerTitle(raw ?? DEFAULT_MAX_ENTRIES_PER_TITLE);
  }
};

// floating-toc-scroll.ts
function scrollToEdge(view, edge) {
  const mode = view.getMode?.();
  const isPreview = mode === "preview";
  if (edge === "top") {
    view.editor?.scrollIntoView({ from: { line: 0, ch: 0 }, to: { line: 0, ch: 0 } }, true);
    if (isPreview) {
      const pv = view.contentEl.querySelector(".markdown-preview-view");
      if (pv)
        pv.scrollTop = 0;
    }
    return;
  }
  if (isPreview) {
    const pv = view.contentEl.querySelector(".markdown-preview-view");
    if (pv) {
      setTimeout(() => {
        pv.scrollTop = Math.max(0, pv.scrollHeight - pv.clientHeight);
      }, 50);
      return;
    }
  }
  const last = Math.max(0, (view.editor?.lineCount() ?? 1) - 1);
  view.editor?.scrollIntoView({ from: { line: last, ch: 0 }, to: { line: last, ch: 0 } }, true);
}

// tests/sim/sim.ts
var passed = 0;
var failed = 0;
var failures = [];
function check(name, cond, detail = "") {
  if (cond) {
    passed++;
    console.log(`  OK ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? " \u2014 " + detail : ""}`);
    console.log(`  FAIL ${name}${detail ? " \u2014 " + detail : ""}`);
  }
}
function section(title) {
  console.log(`
=== ${title} ===`);
}
var SIM_MANIFEST = {
  id: "sim",
  dir: "/plugins/sim",
  name: "sim",
  version: "0.0.0",
  author: "sim",
  minAppVersion: "0.15.0",
  description: "\u79BB\u7EBF\u4EFF\u771F\u6869 manifest"
};
var FILES = [
  {
    path: "\u7B14\u8BB0/A.md",
    body: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA\n\u8FD9\u662F\u5173\u4E8E\u4EBA\u5DE5\u667A\u80FD\u7684\u5BFC\u8BBA\u6B63\u6587\uFF0C\u7528\u4E8E\u6B63\u6587\u7EA7\u67E5\u91CD\u6D4B\u8BD5\u3002\n\u7B2C\u4E8C\u6BB5\u4E5F\u76F8\u540C\u3002\n\u7ED3\u8BBA\n\u5C0F\u7ED3\u3002\n2026-09-05 \u661F\u671F\u516D\n\u65E5\u8BB0\u6761\u76EE\u3002\n\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA\n\u7B2C\u4E09\u4E2A\u540C\u540D\u6807\u9898\u7528\u4E8E\u6D4B\u8BD5\u540C\u6838\u5FC3\u4E0D\u540C\u5C42\u7EA7\u3002",
    headings: [
      { heading: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA", level: 2, line: 0 },
      { heading: "\u7ED3\u8BBA", level: 2, line: 4 },
      { heading: "2026-09-05 \u661F\u671F\u516D", level: 1, line: 6 },
      { heading: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA", level: 3, line: 8 }
    ]
  },
  {
    path: "\u7B14\u8BB0/B.md",
    body: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA\n\u5BFC\u8BBA\u6B63\u6587\u3002\n\u4EBA\u5DE5\u667A\u80FD\n\u7B80\u4ECB\u3002\n\uFF26\uFF35\uFF2C\uFF2C\uFF37\uFF29\uFF24\uFF34\uFF28\n\u5168\u89D2\u6D4B\u8BD5\u3002",
    headings: [
      { heading: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA", level: 2, line: 0 },
      { heading: "\u4EBA\u5DE5\u667A\u80FD", level: 2, line: 2 },
      { heading: "\uFF26\uFF35\uFF2C\uFF2C\uFF37\uFF29\uFF24\uFF34\uFF28", level: 2, line: 4 }
    ]
  },
  {
    path: "\u7B14\u8BB0/C.md",
    body: "\u672C\u7AE0\u5C0F\u7ED3\u4E0E\u5C55\u671B\n\u7B2C\u4E00\u6BB5\u5C0F\u7ED3\u3002\n\u672C\u7AE0\u5C0F\u7ED3\u4E0E\u5C55\u671B\n\u7B2C\u4E8C\u6BB5\u5C0F\u7ED3\uFF08\u540C\u6587\u4EF6\u91CD\u590D\uFF09\u3002\nfullwidth\n\u534A\u89D2\u3002",
    headings: [
      { heading: "\u672C\u7AE0\u5C0F\u7ED3\u4E0E\u5C55\u671B", level: 2, line: 0 },
      { heading: "\u672C\u7AE0\u5C0F\u7ED3\u4E0E\u5C55\u671B", level: 2, line: 2 },
      { heading: "fullwidth", level: 2, line: 4 }
    ]
  },
  {
    path: "\u7B14\u8BB0/D.md",
    frontmatterTitle: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA",
    body: "frontmatter \u6807\u9898\u6587\u4EF6\uFF0C\u6B63\u6587\u4E0E A \u76F8\u540C\u7528\u4E8E\u6B63\u6587\u7EA7\u67E5\u91CD\u3002\n\u7B2C\u4E8C\u6BB5\u4E5F\u76F8\u540C\u3002",
    headings: [{ heading: "\u6B63\u6587", level: 1, line: 0 }]
  },
  {
    path: "\u7B14\u8BB0/E.md",
    body: "\u4EBA\u6C11\u7F51\u8BC4\uFF1A\u6C14\u5019\u53D8\u6696\n\u8BC4\u8BBA\u6B63\u6587\u3002\n\u{1F4CC} \u6D4B\u8BD5\u6807\u9898 \u{1F525}\n\u5E26 emoji \u7684\u6807\u9898\u3002\n\u6784\u5EFA\u9AD8\u53EF\u7528\u7684\u5206\u5E03\u5F0F\u5FAE\u670D\u52A1\u67B6\u6784\u8BBE\u8BA1\u5B9E\u8DF5\u603B\u7ED3\u62A5\u544A\u7B2C\u4E00\u7248\n\u8FD9\u662F\u4E00\u6BB5\u7528\u4E8E\u6B63\u6587\u7EA7\u67E5\u91CD\u6D4B\u8BD5\u7684\u957F\u6B63\u6587\u5185\u5BB9\u9700\u8981\u8D85\u8FC7\u4E8C\u5341\u4E2A\u5B57\u7B26\u624D\u80FD\u751F\u6210\u6709\u6548\u7684\u6307\u7EB9\u7528\u4E8E\u6BD4\u5BF9\u3002",
    headings: [
      { heading: "\u4EBA\u6C11\u7F51\u8BC4\uFF1A\u6C14\u5019\u53D8\u6696", level: 2, line: 0 },
      { heading: "\u{1F4CC} \u6D4B\u8BD5\u6807\u9898 \u{1F525}", level: 2, line: 2 },
      { heading: "\u6784\u5EFA\u9AD8\u53EF\u7528\u7684\u5206\u5E03\u5F0F\u5FAE\u670D\u52A1\u67B6\u6784\u8BBE\u8BA1\u5B9E\u8DF5\u603B\u7ED3\u62A5\u544A\u7B2C\u4E00\u7248", level: 2, line: 4 }
    ]
  },
  {
    path: "\u7B14\u8BB0/F.md",
    // 正文刻意与 E.md 完全相同，仅标题近似不同，用于验证"标题不同但正文相同"的正文级查重
    body: "\u4EBA\u6C11\u7F51\u8BC4\uFF1A\u6C14\u5019\u53D8\u6696\n\u8BC4\u8BBA\u6B63\u6587\u3002\n\u{1F4CC} \u6D4B\u8BD5\u6807\u9898 \u{1F525}\n\u5E26 emoji \u7684\u6807\u9898\u3002\n\u6784\u5EFA\u9AD8\u53EF\u7528\u7684\u5206\u5E03\u5F0F\u5FAE\u670D\u52A1\u67B6\u6784\u8BBE\u8BA1\u5B9E\u8DF5\u603B\u7ED3\u62A5\u544A\u7B2C\u4E8C\u7248\n\u8FD9\u662F\u4E00\u6BB5\u7528\u4E8E\u6B63\u6587\u7EA7\u67E5\u91CD\u6D4B\u8BD5\u7684\u957F\u6B63\u6587\u5185\u5BB9\u9700\u8981\u8D85\u8FC7\u4E8C\u5341\u4E2A\u5B57\u7B26\u624D\u80FD\u751F\u6210\u6709\u6548\u7684\u6307\u7EB9\u7528\u4E8E\u6BD4\u5BF9\u3002",
    headings: [
      { heading: "\u6784\u5EFA\u9AD8\u53EF\u7528\u7684\u5206\u5E03\u5F0F\u5FAE\u670D\u52A1\u67B6\u6784\u8BBE\u8BA1\u5B9E\u8DF5\u603B\u7ED3\u62A5\u544A\u7B2C\u4E8C\u7248", level: 2, line: 4 }
    ]
  },
  {
    // 用于测试"标题不同（相似）但正文相同"的正文级查重：
    // 标题 "人工智能导论详解" 与 "人工智能导论" 相似，但正文与 A 完全相同
    path: "\u7B14\u8BB0/G.md",
    body: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA\u8BE6\u89E3\n\u8FD9\u662F\u5173\u4E8E\u4EBA\u5DE5\u667A\u80FD\u7684\u5BFC\u8BBA\u6B63\u6587\uFF0C\u7528\u4E8E\u6B63\u6587\u7EA7\u67E5\u91CD\u6D4B\u8BD5\u3002\n\u7B2C\u4E8C\u6BB5\u4E5F\u76F8\u540C\u3002",
    headings: [{ heading: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA\u8BE6\u89E3", level: 2, line: 0 }]
  }
];
var disk = /* @__PURE__ */ new Map();
var adapter = {
  async exists(p) {
    return disk.has(p);
  },
  async read(p) {
    const v = disk.get(p);
    if (v === void 0)
      throw new Error("ENOENT: " + p);
    return v;
  },
  async write(p, content) {
    disk.set(p, content);
  },
  async mkdir() {
  },
  async rename(p, to) {
    const v = disk.get(p);
    if (v !== void 0) {
      disk.set(to, v);
      disk.delete(p);
    }
  },
  async remove(p) {
    disk.delete(p);
  }
};
var fileObjs = /* @__PURE__ */ new Map();
function getFile(path) {
  let f = fileObjs.get(path);
  if (!f) {
    f = new TFile();
    f.path = path;
    fileObjs.set(path, f);
  }
  return f;
}
var headingCacheMap = /* @__PURE__ */ new Map();
for (const f of FILES) {
  headingCacheMap.set(f.path, {
    headings: f.headings.map((h) => ({
      heading: h.heading,
      level: h.level,
      position: {
        start: { line: h.line, col: 0, offset: h.line },
        end: { line: h.line, col: h.heading.length, offset: h.line + h.heading.length }
      }
    })),
    frontmatter: f.frontmatterTitle ? { title: f.frontmatterTitle } : void 0
  });
}
function addSynFile(f) {
  FILES.push(f);
  headingCacheMap.set(f.path, {
    headings: f.headings.map((h) => ({
      heading: h.heading,
      level: h.level,
      position: {
        start: { line: h.line, col: 0, offset: h.line },
        end: { line: h.line, col: h.heading.length, offset: h.line + h.heading.length }
      }
    })),
    frontmatter: f.frontmatterTitle ? { title: f.frontmatterTitle } : void 0
  });
  getFile(f.path);
}
var app = {
  metadataCache: {
    getFileCache: (file) => headingCacheMap.get(file.path) ?? null
  },
  vault: {
    configDir: "/.obsidian",
    getMarkdownFiles: () => FILES.map((f) => getFile(f.path)),
    getAbstractFileByPath: (p) => fileObjs.has(p) ? fileObjs.get(p) : null,
    read: async (file) => FILES.find((f) => f.path === file.path)?.body ?? "",
    // 2026-10-24 补：产品代码（heading-index 正文查重）用的是 cachedRead，
    // 桩里一直没有 → 读文件全抛错又被静默吞掉 → 整套正文查重仿真名存实亡。
    cachedRead: async (file) => FILES.find((f) => f.path === file.path)?.body ?? "",
    // 2026-10-24 补：收藏重锚定写回（bookmark-store）用 vault.modify，桩同样缺过。
    modify: async (file, content) => {
      const f = FILES.find((x) => x.path === file.path);
      if (f)
        f.body = content;
    },
    adapter
  }
};
async function scenarioIndex() {
  section("1. HeadingIndex \u5168\u91CF\u6784\u5EFA + \u67E5\u8BE2");
  const idx = new HeadingIndex(app);
  idx.updateSettings({
    excludePatterns: [],
    excludeRegexPatterns: [],
    minTitleLength: 5,
    minHeadingLevel: 1,
    maxHeadingLevel: 3,
    excludeSameFile: false,
    detectSameFileDuplicates: true,
    similarityThreshold: 0.85,
    enableSimilarityDetection: true,
    enableAutoClean: false,
    cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
    maxClusteringItems: 5e4,
    aliasMatching: true,
    frontmatterTitle: true,
    bodyDuplicateCheck: true
  });
  let threw = false;
  let errMsg = "";
  try {
    await idx.buildFull();
  } catch (e) {
    threw = true;
    errMsg = e.stack || String(e);
  }
  check("buildFull \u65E0\u5F02\u5E38", !threw, errMsg);
  const exact = idx.getExactDuplicates("\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA");
  check("\u7CBE\u786E\u91CD\u590D '\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA' \u547D\u4E2D 4 \u5904\uFF08A\xD72 + B + D frontmatter\uFF09", exact.length === 4, `\u5B9E\u9645=${exact.length}`);
  check(
    "\u6240\u6709\u547D\u4E2D position \u6570\u503C\u6709\u6548\uFF08\u65E0 NaN\uFF09",
    exact.every((i) => Number.isFinite(i.position.startLine) && Number.isFinite(i.position.endLine))
  );
  const sameFile = idx.sameFileDuplicates("\u7B14\u8BB0/C.md", "\u672C\u7AE0\u5C0F\u7ED3\u4E0E\u5C55\u671B", -1);
  check("\u540C\u6587\u4EF6\u91CD\u590D '\u672C\u7AE0\u5C0F\u7ED3\u4E0E\u5C55\u671B'\uFF08C.md\uFF09\u547D\u4E2D 2 \u5904", sameFile.length === 2, `\u5B9E\u9645=${sameFile.length}`);
  const fw = idx.getExactDuplicates("fullwidth");
  check("\u5168\u89D2/\u534A\u89D2\u5F52\u4E00\u540E 'fullwidth' \u8DE8\u6587\u4EF6\u547D\u4E2D 2 \u5904", fw.length === 2, `\u5B9E\u9645=${fw.length}`);
  const aliasHit = idx.searchTitle("\u6C14\u5019\u53D8\u6696");
  check(
    "\u522B\u540D\u6865\u63A5\uFF1A\u67E5 '\u6C14\u5019\u53D8\u6696' \u547D\u4E2D '\u4EBA\u6C11\u7F51\u8BC4\uFF1A\u6C14\u5019\u53D8\u6696'\uFF08alias\uFF09",
    aliasHit.kind === "alias" && aliasHit.hits.length >= 1,
    `kind=${aliasHit.kind}, hits=${aliasHit.hits.length}`
  );
  const simGroup = idx.getSimilarGroup("\u6784\u5EFA\u9AD8\u53EF\u7528\u7684\u5206\u5E03\u5F0F\u5FAE\u670D\u52A1\u67B6\u6784\u8BBE\u8BA1\u5B9E\u8DF5\u603B\u7ED3\u62A5\u544A\u7B2C\u4E00\u7248");
  check(
    "\u76F8\u4F3C\u805A\u7C7B\uFF1A\u957F\u6807\u9898\u8FD1\u4F3C\u5BF9\u8FDB\u5165\u540C\u4E00\u76F8\u4F3C\u7EC4",
    simGroup.some((i) => i.coreTitle.includes("\u7B2C\u4E8C\u7248")),
    `\u7EC4\u5927\u5C0F=${simGroup.length}`
  );
  const dateHits = idx.getExactDuplicates(normalize("2026-09-05 \u661F\u671F\u516D"));
  check("\u65E5\u671F\u578B\u6807\u9898\u88AB\u7D22\u5F15\uFF08ignoreDateHeadings=false\uFF09", dateHits.length >= 1, `\u547D\u4E2D=${dateHits.length}`);
}
async function scenarioBody() {
  section("2. \u6B63\u6587\u7EA7\u67E5\u91CD getBodyDuplicateAnalysis");
  const idx = new HeadingIndex(app);
  idx.updateSettings({
    excludePatterns: [],
    excludeRegexPatterns: [],
    minTitleLength: 1,
    minHeadingLevel: 1,
    maxHeadingLevel: 6,
    excludeSameFile: false,
    detectSameFileDuplicates: true,
    similarityThreshold: 0.7,
    enableSimilarityDetection: true,
    enableAutoClean: false,
    cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
    maxClusteringItems: 5e4,
    aliasMatching: true,
    frontmatterTitle: true,
    bodyDuplicateCheck: true
  });
  await idx.buildFull();
  let threw = false, errMsg = "";
  let groups = [];
  try {
    groups = await idx.getBodyDuplicateAnalysis("\u6784\u5EFA\u9AD8\u53EF\u7528\u7684\u5206\u5E03\u5F0F\u5FAE\u670D\u52A1\u67B6\u6784\u8BBE\u8BA1\u5B9E\u8DF5\u603B\u7ED3\u62A5\u544A\u7B2C\u4E00\u7248");
  } catch (e) {
    threw = true;
    errMsg = e.stack || String(e);
  }
  check("getBodyDuplicateAnalysis \u65E0\u5F02\u5E38", !threw, errMsg);
  const foundBodyGroup = groups.some((g) => g.length >= 2 && new Set(g.map((i) => i.coreTitle)).size >= 2);
  check("\u6B63\u6587\u76F8\u540C\u3001\u6807\u9898\u4E0D\u540C\u7684\u6458\u5F55\u88AB\u8BC6\u522B\u4E3A\u4E00\u7EC4\uFF08E/F\uFF09", foundBodyGroup, `\u7EC4\u6570=${groups.length}`);
  check("\u6B63\u6587\u6BD4\u5BF9\u8BFB\u76D8\u96F6\u5931\u8D25\uFF08\u6869 API \u9F50\u5168\uFF0C\u9632\u9759\u9ED8\u541E\u9519\uFF09", idx.bodyScanReadFailures === 0, `\u5931\u8D25=${idx.bodyScanReadFailures}`);
}
function scenarioDiff() {
  section("3. DiffEngine.computeDiff");
  const left = "\u7B2C\u4E00\u7AE0 \u6982\u8FF0\n\u672C\u9879\u76EE\u65E8\u5728\u89E3\u51B3\u91CD\u590D\u6807\u9898\u95EE\u9898\u3002\n\u6211\u4EEC\u901A\u8FC7\u7D22\u5F15\u4E0E\u76F8\u4F3C\u5EA6\u8BA1\u7B97\u5B9E\u73B0\u3002\n\u7ED3\u5C3E\u3002";
  const right = "\u7B2C\u4E00\u7AE0 \u6982\u8FF0\n\u672C\u9879\u76EE\u7528\u4E8E\u68C0\u6D4B\u91CD\u590D\u6807\u9898\u3002\n\u6211\u4EEC\u901A\u8FC7\u76F8\u4F3C\u5EA6\u4E0E\u7D22\u5F15\u5B9E\u73B0\u3002\n\u7ED3\u5C3E\u8BF4\u660E\u3002";
  let threw = false, errMsg = "", result = null, summary = null;
  try {
    const r = DiffEngine.computeDiff(left, right, "A.md", "B.md", "\u6807\u9898", "\u6807\u9898", 0.9);
    result = r.result;
    summary = r.summary;
  } catch (e) {
    threw = true;
    errMsg = e.stack || String(e);
  }
  check("computeDiff \u65E0\u5F02\u5E38", !threw, errMsg);
  if (result) {
    check("diff \u8FD4\u56DE rows \u6570\u7EC4", Array.isArray(result.rows) && result.rows.length > 0);
    check("diff summary \u5B57\u6BB5\u5B8C\u6574", summary && typeof summary.totalLeftLines === "number" && typeof summary.normalizedSimilarity === "number");
    check(
      "similarity \u5728 [0,1] \u533A\u95F4\uFF08\u4F4D\u4E8E DiffResult \u4E0A\uFF09",
      result && result.similarity >= 0 && result.similarity <= 1,
      `similarity=${result?.similarity}`
    );
  }
  const huge = "x".repeat(2e4) + "\n" + "y".repeat(2e4);
  let threw2 = false, errMsg2 = "";
  try {
    DiffEngine.computeDiff(huge, huge + "\nz", "A.md", "B.md", "t", "t", 1);
  } catch (e) {
    threw2 = true;
    errMsg2 = e.stack || String(e);
  }
  check("\u8D85\u5927\u6587\u672C diff \u56DE\u9000\u8DEF\u5F84\u65E0\u5F02\u5E38", !threw2, errMsg2);
}
function scenarioMerge() {
  section("4. MergeEngine.merge");
  const mk = (filePath, heading, lines) => ({
    filePath,
    heading,
    contentLines: lines,
    startLine: 0,
    endLine: lines.length - 1
  });
  const s1 = [mk("A.md", "H", ["\u516C\u5171\u884C\u4E00", "A \u72EC\u6709\u884C", "\u516C\u5171\u884C\u4E8C"])];
  const s2 = [mk("B.md", "H", ["\u516C\u5171\u884C\u4E00", "B \u72EC\u6709\u884C", "\u516C\u5171\u884C\u4E8C"])];
  let threw = false, errMsg = "", out = "", summary = null;
  try {
    const r = MergeEngine.mergeSegments(s1.concat(s2), {
      baseIndex: 0,
      commentStyle: "hidden",
      autoIncludeSourceLabel: false,
      baseHeading: "H"
    });
    out = r.segments.map((s) => s.text).join("\n");
    summary = r.summary;
  } catch (e) {
    threw = true;
    errMsg = e.stack || String(e);
  }
  check("merge \u65E0\u5F02\u5E38", !threw, errMsg);
  check("merge \u8F93\u51FA\u5305\u542B\u516C\u5171\u884C", out.includes("\u516C\u5171\u884C\u4E00") && out.includes("\u516C\u5171\u884C\u4E8C"));
  check("merge \u8F93\u51FA\u5305\u542B\u4E24\u6765\u6E90\u72EC\u6709\u884C", out.includes("A \u72EC\u6709\u884C") && out.includes("B \u72EC\u6709\u884C"));
  check("merge summary \u7EDF\u8BA1\u81EA\u6D3D\uFF08consensus\u22651\uFF09", summary && summary.consensusLines >= 1, JSON.stringify(summary));
  const one = MergeEngine.merge([mk("A.md", "H", ["\u4EC5\u4E00\u884C"])], {
    baseIndex: 0,
    commentStyle: "hidden",
    autoIncludeSourceLabel: false,
    baseHeading: "H"
  });
  check("\u5355\u6765\u6E90 merge \u539F\u6837\u8F93\u51FA", one === "\u4EC5\u4E00\u884C", JSON.stringify(one));
  const empty = MergeEngine.merge([], {
    baseIndex: 0,
    commentStyle: "hidden",
    autoIncludeSourceLabel: false,
    baseHeading: "H"
  });
  check("\u7A7A\u6765\u6E90 merge \u8FD4\u56DE\u7A7A\u4E32", empty === "", JSON.stringify(empty));
  const s3 = [mk("A.md", "H", ["\u8FD9\u662F\u4E00\u6BB5\u5F88\u957F\u7684\u4ECB\u7ECD\u6587\u5B57\u7528\u4E8E\u6D4B\u8BD5\u8FD1\u4F3C\u53BB\u91CD\u529F\u80FD\u662F\u5426\u6B63\u5E38\u5DE5\u4F5C"])];
  const s4 = [mk("B.md", "H", ["\u8FD9\u662F\u4E00\u6BB5\u5F88\u957F\u7684\u4ECB\u7ECD\u6587\u5B57\u7528\u4E8E\u6D4B\u8BD5\u8FD1\u4F3C\u53BB\u91CD\u529F\u80FD\u662F\u5426\u6B63\u5E38\u5DE5\u4F5C\u3002"])];
  let threw3 = false, errMsg3 = "", out3 = "";
  try {
    const r = MergeEngine.mergeSegments(s3.concat(s4), {
      baseIndex: 0,
      commentStyle: "hidden",
      autoIncludeSourceLabel: false,
      baseHeading: "H",
      paragraphDedup: true,
      paragraphDedupThreshold: 0.9
    });
    out3 = r.segments.map((s) => s.text).join("\n");
  } catch (e) {
    threw3 = true;
    errMsg3 = e.stack || String(e);
  }
  check("\u6BB5\u843D\u7EA7\u8FD1\u4F3C\u53BB\u91CD merge \u65E0\u5F02\u5E38", !threw3, errMsg3);
  check("\u8FD1\u4F3C\u53BB\u91CD\u540E\u4E24\u6765\u6E90\u8FD1\u4F3C\u884C\u5408\u5E76\u4E3A\u4E00\u6761\uFF08\u4E0D\u91CD\u590D\uFF09", (out3.match(/介绍文字/g) || []).length === 1, out3);
}
async function scenarioBookmark() {
  section("5. BookmarkStore \u6536\u85CF + \u91CD\u951A\u5B9A");
  const store2 = new BookmarkStore(app, SIM_MANIFEST);
  await store2.load();
  const res = store2.addBookmark({
    filePath: "\u7B14\u8BB0/A.md",
    title: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA",
    coreTitle: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA",
    level: 2,
    line: 0,
    ancestorTitles: [],
    contentFingerprint: "fp1",
    occurrence: 1,
    wordCount: 10
  });
  check("addBookmark \u6210\u529F", res.ok === true);
  check("\u6309\u951A\u70B9\u53EF\u627E\u56DE\u521A\u6536\u85CF\u9879", store2.findByAnchor("\u7B14\u8BB0/A.md", "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA", 1) !== null);
  const drifted = store2.findByLocation("\u7B14\u8BB0/A.md", "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA", 3, 5);
  check("\u884C\u53F7\u6F02\u79FB \xB15 \u5BB9\u5DEE\u5185\u4ECD\u53EF\u5B9A\u4F4D", drifted !== null);
  const n = store2.updateFilePath("\u7B14\u8BB0/A.md", "\u7B14\u8BB0/A2.md");
  check("updateFilePath \u91CD\u951A\u5B9A\u540E\u65B0\u8DEF\u5F84\u53EF\u627E\u56DE", store2.findByAnchor("\u7B14\u8BB0/A2.md", "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA", 1) !== null);
  store2.shiftLines("\u7B14\u8BB0/A2.md", 0, 10);
  const shifted = store2.findByLocation("\u7B14\u8BB0/A2.md", "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA", 10, 2);
  check("shiftLines \u5E73\u79FB\u540E\u53EF\u6309\u65B0\u884C\u53F7\u5B9A\u4F4D", shifted !== null);
  let saveErr = "";
  try {
    await store2.saveNow();
  } catch (e) {
    saveErr = e.stack || String(e);
  }
  check("saveNow \u843D\u76D8\u65E0\u5F02\u5E38", saveErr === "", saveErr);
  const store22 = new BookmarkStore(app, SIM_MANIFEST);
  await store22.load();
  check(
    "\u91CD\u8F7D\u540E\u6536\u85CF\u6570\u91CF\u4E00\u81F4\uFF08\u6301\u4E45\u5316\u5F80\u8FD4\uFF09",
    store22.listAllBookmarks().length === store2.listAllBookmarks().length,
    `store=${store2.listAllBookmarks().length}, store2=${store22.listAllBookmarks().length}`
  );
}
async function scenarioTask() {
  section("6. TaskManager \u4EFB\u52A1\u751F\u547D\u5468\u671F");
  disk.delete("/plugins/sim/duplicate-tasks.json");
  const tm = new TaskManager(app, SIM_MANIFEST);
  await tm.load();
  const created = tm.addOrUpdate({
    coreTitle: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA",
    original: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA",
    filePath: "\u7B14\u8BB0/A.md",
    otherFilePath: "\u7B14\u8BB0/B.md",
    otherLine: 0,
    source: "cross",
    kind: "exact"
  });
  check("addOrUpdate \u65B0\u5EFA\u4EFB\u52A1\u8FD4\u56DE true", created === true);
  const dup = tm.addOrUpdate({
    coreTitle: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA",
    original: "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA",
    filePath: "\u7B14\u8BB0/A.md",
    otherFilePath: "\u7B14\u8BB0/C.md",
    otherLine: 0,
    source: "cross",
    kind: "exact"
  });
  check("\u540C coreTitle \u91CD\u590D addTask \u4E0D\u65B0\u5EFA", dup === false);
  check("\u4EFB\u52A1\u603B\u6570=1", tm.getTasks().length === 1, `\u5B9E\u9645=${tm.getTasks().length}`);
  check("\u547D\u4E2D\u8BA1\u6570\u7D2F\u52A0 hitCount>=2", (tm.getTasks()[0]?.hitCount ?? 0) >= 2);
  const resolved = tm.autoResolveByCore("\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA");
  check("autoResolveByCore \u89E3\u51B3\u6210\u529F", resolved === true);
  check("\u89E3\u51B3\u540E pending \u8BA1\u6570=0", tm.getPendingCount() === 0, `pending=${tm.getPendingCount()}`);
  let saveErr = "";
  try {
    await tm.saveNow();
  } catch (e) {
    saveErr = e.stack || String(e);
  }
  check("\u4EFB\u52A1 saveNow \u65E0\u5F02\u5E38", saveErr === "", saveErr);
  const tm2 = new TaskManager(app, SIM_MANIFEST);
  await tm2.load();
  check("\u4EFB\u52A1\u91CD\u8F7D\u540E\u6570\u91CF\u4E00\u81F4\uFF08\u6301\u4E45\u5316\u5F80\u8FD4\uFF09", tm2.getTasks().length === 1, `\u5B9E\u9645=${tm2.getTasks().length}`);
}
async function scenarioCacheGuards() {
  section("7. CacheManager \u4FDD\u5B58/\u52A0\u8F7D\u5B88\u536B");
  const idx = new HeadingIndex(app);
  idx.updateSettings({
    excludePatterns: [],
    excludeRegexPatterns: [],
    minTitleLength: 1,
    minHeadingLevel: 1,
    maxHeadingLevel: 6,
    excludeSameFile: false,
    detectSameFileDuplicates: true,
    similarityThreshold: 0.7,
    enableSimilarityDetection: true,
    enableAutoClean: false,
    cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
    maxClusteringItems: 5e4,
    aliasMatching: true,
    frontmatterTitle: true,
    bodyDuplicateCheck: true
  });
  const cachePath = "/plugins/sim/heading-index-cache.json";
  disk.delete(cachePath);
  const pluginStub = {
    manifest: { dir: "/plugins/sim" },
    app,
    settings: { ignoredHeadings: [] },
    loadData: async () => ({}),
    saveData: async () => {
    }
  };
  const cm = new CacheManager(pluginStub, idx);
  const building = idx.buildFull();
  check("\u91CD\u5EFA\u8FDB\u884C\u4E2D isBuilding()=true", idx.isBuilding() === true);
  await cm.save();
  check("\u91CD\u5EFA\u4E2D save() \u88AB\u8DF3\u8FC7\uFF0C\u4E0D\u5199\u76D8", !disk.has(cachePath));
  await building;
  check("\u91CD\u5EFA\u5B8C\u6210\u540E isBuilding()=false", idx.isBuilding() === false);
  await cm.save();
  check("\u91CD\u5EFA\u5B8C\u6210\u540E save() \u6B63\u5E38\u5199\u76D8", disk.has(cachePath));
  const written = JSON.parse(disk.get(cachePath));
  const total = Object.values(written.coreToInfos).reduce((n, a) => n + a.length, 0);
  check("\u5199\u51FA\u7684\u7F13\u5B58\u662F\u5B8C\u6574\u7D22\u5F15\uFF08\u226510 \u6761\uFF09", total >= 10, `\u5B9E\u9645=${total}`);
  const idx2 = new HeadingIndex(app);
  idx2.updateSettings({
    excludePatterns: [],
    excludeRegexPatterns: [],
    minTitleLength: 1,
    minHeadingLevel: 1,
    maxHeadingLevel: 6,
    excludeSameFile: false,
    detectSameFileDuplicates: true,
    similarityThreshold: 0.7,
    enableSimilarityDetection: true,
    enableAutoClean: false,
    cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
    maxClusteringItems: 5e4,
    aliasMatching: true,
    frontmatterTitle: true,
    bodyDuplicateCheck: true
  });
  const cm2 = new CacheManager(pluginStub, idx2);
  const okLoad = await cm2.load();
  check("\u5B8C\u6574\u7F13\u5B58\u6B63\u5E38\u52A0\u8F7D", okLoad === true, `\u6761\u76EE=${idx2.getAllHeadings().length}`);
  check("\u52A0\u8F7D\u540E\u7F13\u5B58\u6765\u6E90\u6807\u8BB0\u4E3A cache", idx2.cacheLoadedFrom === "cache");
  const candidates = idx2.countCandidateFiles();
  const starved = {
    version: written.version,
    settingsFingerprint: written.settingsFingerprint,
    stringPool: ["\u7B14\u8BB0/A.md"],
    similarGroups: [],
    coreToInfos: { "\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA": [["\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA", 0, 2, 0, 0, null, null, 0]] },
    ignoredTitles: [],
    lastUpdate: Date.now()
  };
  disk.set(cachePath, JSON.stringify(starved));
  const idx3 = new HeadingIndex(app);
  idx3.updateSettings({
    excludePatterns: [],
    excludeRegexPatterns: [],
    minTitleLength: 1,
    minHeadingLevel: 1,
    maxHeadingLevel: 6,
    excludeSameFile: false,
    detectSameFileDuplicates: true,
    similarityThreshold: 0.7,
    enableSimilarityDetection: true,
    enableAutoClean: false,
    cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
    maxClusteringItems: 5e4,
    aliasMatching: true,
    frontmatterTitle: true,
    bodyDuplicateCheck: true
  });
  const cm3 = new CacheManager(pluginStub, idx3);
  const okStarved = await cm3.load();
  check(`\u9965\u997F\u7F13\u5B58\uFF081 \u6587\u4EF6 vs \u5019\u9009 ${candidates}\uFF09\u88AB\u62D2\u7EDD\u52A0\u8F7D`, okStarved === false);
  check("\u62D2\u7EDD\u540E\u7D22\u5F15\u88AB\u6E05\u7A7A\uFF08\u4E0A\u5C42\u4F1A\u91CD\u5EFA\uFF09", idx3.getAllHeadings().length === 0);
}
async function scenarioCacheCorruption() {
  section("8. \u7F13\u5B58\u635F\u574F\u81EA\u6062\u590D\uFF08\u622A\u65AD/\u7248\u672C/\u6307\u7EB9/\u7ED3\u6784\uFF09");
  const idx = new HeadingIndex(app);
  idx.updateSettings({
    excludePatterns: [],
    excludeRegexPatterns: [],
    minTitleLength: 1,
    minHeadingLevel: 1,
    maxHeadingLevel: 6,
    excludeSameFile: false,
    detectSameFileDuplicates: true,
    similarityThreshold: 0.7,
    enableSimilarityDetection: true,
    enableAutoClean: false,
    cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
    maxClusteringItems: 5e4,
    aliasMatching: true,
    frontmatterTitle: true,
    bodyDuplicateCheck: true
  });
  const cachePath = "/plugins/sim/heading-index-cache.json";
  const pluginStub = {
    manifest: { dir: "/plugins/sim" },
    app,
    settings: { ignoredHeadings: [] },
    loadData: async () => ({}),
    // 无 data.json 旧字段兜底
    saveData: async () => {
    }
  };
  await idx.buildFull();
  const good = JSON.stringify(idx.serialize());
  const goodObj = JSON.parse(good);
  const tryLoad = async (name, diskContent) => {
    if (diskContent === null)
      disk.delete(cachePath);
    else
      disk.set(cachePath, diskContent);
    const fresh2 = new HeadingIndex(app);
    fresh2.updateSettings({
      excludePatterns: [],
      excludeRegexPatterns: [],
      minTitleLength: 1,
      minHeadingLevel: 1,
      maxHeadingLevel: 6,
      excludeSameFile: false,
      detectSameFileDuplicates: true,
      similarityThreshold: 0.7,
      enableSimilarityDetection: true,
      enableAutoClean: false,
      cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
      maxClusteringItems: 5e4,
      aliasMatching: true,
      frontmatterTitle: true,
      bodyDuplicateCheck: true
    });
    const cm2 = new CacheManager(pluginStub, fresh2);
    const ok2 = await cm2.load();
    check(`${name} \u2192 \u62D2\u7EDD\u52A0\u8F7D(\u8FD4\u56DE false)`, ok2 === false);
    check(`${name} \u2192 \u7D22\u5F15\u88AB\u6E05\u7A7A(\u4E0A\u5C42\u4F1A\u91CD\u5EFA)`, fresh2.getAllHeadings().length === 0);
  };
  await tryLoad("\u622A\u65AD\u7684 JSON", good.slice(0, Math.floor(good.length / 2)));
  await tryLoad("\u7248\u672C\u4E0D\u7B26", JSON.stringify({ ...goodObj, version: 999 }));
  await tryLoad("\u6307\u7EB9\u4E0D\u7B26", JSON.stringify({ ...goodObj, settingsFingerprint: "deadbeef" }));
  await tryLoad("\u7ED3\u6784\u635F\u574F(coreToInfos \u7F3A\u5931)", JSON.stringify({ ...goodObj, coreToInfos: void 0 }));
  await tryLoad("\u7F13\u5B58\u6587\u4EF6\u4E0D\u5B58\u5728", null);
  disk.set(cachePath, good);
  const fresh = new HeadingIndex(app);
  fresh.updateSettings({
    excludePatterns: [],
    excludeRegexPatterns: [],
    minTitleLength: 1,
    minHeadingLevel: 1,
    maxHeadingLevel: 6,
    excludeSameFile: false,
    detectSameFileDuplicates: true,
    similarityThreshold: 0.7,
    enableSimilarityDetection: true,
    enableAutoClean: false,
    cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
    maxClusteringItems: 5e4,
    aliasMatching: true,
    frontmatterTitle: true,
    bodyDuplicateCheck: true
  });
  const cm = new CacheManager(pluginStub, fresh);
  const ok = await cm.load();
  check("\u5BF9\u7167\u7EC4\uFF1A\u5B8C\u597D\u7F13\u5B58\u4ECD\u80FD\u52A0\u8F7D(\u8FD4\u56DE true)", ok === true, `\u6761\u76EE=${fresh.getAllHeadings().length}`);
  check("\u5BF9\u7167\u7EC4\uFF1A\u52A0\u8F7D\u540E\u67E5\u8BE2\u53EF\u7528", fresh.getExactDuplicates("\u4EBA\u5DE5\u667A\u80FD\u5BFC\u8BBA").length >= 2);
}
async function scenarioCacheReconcile() {
  section("9. \u7F13\u5B58\u4E0E\u5168\u5E93\u5BF9\u8D26\uFF08\u8865\u5F55\u7F13\u5B58\u7F3A\u5931\u7684\u6587\u4EF6\uFF09");
  const SETTINGS = {
    excludePatterns: [],
    excludeRegexPatterns: [],
    minTitleLength: 1,
    minHeadingLevel: 1,
    maxHeadingLevel: 6,
    excludeSameFile: false,
    detectSameFileDuplicates: true,
    similarityThreshold: 0.7,
    enableSimilarityDetection: true,
    enableAutoClean: false,
    cleanSeparators: "| - \u2014\u2014 \u2013 \xB7",
    maxClusteringItems: 5e4,
    aliasMatching: true,
    frontmatterTitle: true,
    bodyDuplicateCheck: true
  };
  const cachePath = "/plugins/sim/heading-index-cache.json";
  disk.delete(cachePath);
  const pluginStub = {
    manifest: { dir: "/plugins/sim" },
    app,
    settings: { ignoredHeadings: [] },
    loadData: async () => ({}),
    saveData: async () => {
    }
  };
  const idx = new HeadingIndex(app);
  idx.updateSettings(SETTINGS);
  await idx.buildFull();
  const cm = new CacheManager(pluginStub, idx);
  await cm.save();
  check("\u57FA\u51C6\u7F13\u5B58\u5DF2\u843D\u76D8", disk.has(cachePath));
  const newPath = "\u62F7\u5165/\u65B0\u7B14\u8BB0.md";
  addSynFile({
    path: newPath,
    body: "\u5BF9\u8D26\u8865\u5F55\u4E13\u7528\u6807\u9898\n\u6B63\u6587\u3002",
    headings: [{ heading: "\u5BF9\u8D26\u8865\u5F55\u4E13\u7528\u6807\u9898", level: 2, line: 0 }]
  });
  const idx2 = new HeadingIndex(app);
  idx2.updateSettings(SETTINGS);
  const cm2 = new CacheManager(pluginStub, idx2);
  const loaded = await cm2.load();
  check("\u5408\u6CD5\u7F13\u5B58\u4ECD\u80FD\u52A0\u8F7D\uFF08\u9965\u997F\u9608\u503C\u62E6\u4E0D\u4F4F 60% \u6B8B\u7F3A\u5931\uFF09", loaded === true);
  check(
    "\u52A0\u8F7D\u540E\u786E\u5B9E\u7F3A\u8FD9\u4E2A\u6587\u4EF6\uFF08\u590D\u73B0\u6F0F\u68C0\uFF09",
    !idx2.getAllHeadings().some((h) => h.filePath === newPath)
  );
  const added = await idx2.indexMissingCandidateFiles();
  check("\u5BF9\u8D26\u8865\u5F55 1 \u4E2A\u6587\u4EF6", added === 1, `\u5B9E\u9645 ${added}`);
  check(
    "\u8865\u5F55\u540E\u80FD\u67E5\u5230\u8BE5\u6587\u4EF6\u7684\u6807\u9898",
    idx2.getAllHeadings().some((h) => h.filePath === newPath)
  );
  const again = await idx2.indexMissingCandidateFiles();
  check("\u518D\u6B21\u5BF9\u8D26\u4E0D\u91CD\u590D\u8865\u5F55", again === 0, `\u5B9E\u9645 ${again}`);
  const idx3 = new HeadingIndex(app);
  idx3.updateSettings(SETTINGS);
  const building = idx3.buildFull();
  const duringBuild = await idx3.indexMissingCandidateFiles();
  check("\u91CD\u5EFA\u8FDB\u884C\u4E2D\u5BF9\u8D26\u8FD4\u56DE 0\uFF08\u4E0D\u4E0E\u5168\u91CF\u91CD\u5EFA\u91CD\u590D\u52B3\u52A8\uFF09", duringBuild === 0, `\u5B9E\u9645 ${duringBuild}`);
  await building;
}
async function scenarioScroll() {
  section("10. \u60AC\u6D6E\u5927\u7EB2 \u8DE8\u6A21\u5F0F\u6EDA\u52A8\uFF08\u56DE\u5230\u5E95\u90E8 / \u56DE\u5230\u9876\u90E8\uFF09");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function makeView(mode, pv) {
    const preview = pv ?? { scrollHeight: 5e3, clientHeight: 800, scrollTop: 0 };
    const scrolls = [];
    return {
      getMode: () => mode,
      editor: mode === "preview" ? void 0 : { scrollIntoView: (r) => scrolls.push(r), lineCount: () => 100 },
      contentEl: { querySelector: (sel) => sel === ".markdown-preview-view" ? preview : null },
      _scrolls: scrolls,
      _preview: preview
    };
  }
  {
    const v = makeView("preview");
    scrollToEdge(v, "bottom");
    await wait(90);
    check("preview \u56DE\u5230\u5E95\u90E8 \u2192 scrollTop = scrollHeight - clientHeight", v._preview.scrollTop === 4200, `\u5B9E\u9645=${v._preview.scrollTop}`);
  }
  {
    const v = makeView("live", { scrollHeight: 800, clientHeight: 800, scrollTop: 100 });
    scrollToEdge(v, "bottom");
    await wait(90);
    check("live \u56DE\u5230\u5E95\u90E8\u4E0D\u8BEF\u6539 preview.scrollTop\uFF08\u4E0D\u8DF3\u9876\uFF09", v._preview.scrollTop === 100, `\u5B9E\u9645=${v._preview.scrollTop}`);
    check("live \u56DE\u5230\u5E95\u90E8\u7F16\u8F91\u5668\u6EDA\u5230\u672B\u884C(line 99)", v._scrolls.length === 1 && v._scrolls[0].from.line === 99, JSON.stringify(v._scrolls));
  }
  {
    const v = makeView("source", { scrollHeight: 5e3, clientHeight: 800, scrollTop: 50 });
    scrollToEdge(v, "bottom");
    await wait(90);
    check("source \u56DE\u5230\u5E95\u90E8\u7F16\u8F91\u5668\u6EDA\u5230\u672B\u884C(line 99)", v._scrolls.length === 1 && v._scrolls[0].from.line === 99, JSON.stringify(v._scrolls));
    check("source \u56DE\u5230\u5E95\u90E8\u4E0D\u8BEF\u6539 preview.scrollTop", v._preview.scrollTop === 50, `\u5B9E\u9645=${v._preview.scrollTop}`);
  }
  {
    const v = makeView("preview", { scrollHeight: 5e3, clientHeight: 800, scrollTop: 3e3 });
    scrollToEdge(v, "top");
    check("preview \u56DE\u5230\u9876\u90E8 \u2192 scrollTop = 0", v._preview.scrollTop === 0, `\u5B9E\u9645=${v._preview.scrollTop}`);
  }
  {
    const v = makeView("source", { scrollHeight: 5e3, clientHeight: 800, scrollTop: 50 });
    scrollToEdge(v, "top");
    check("source \u56DE\u5230\u9876\u90E8\u7F16\u8F91\u5668\u6EDA\u9996\u884C(line 0)", v._scrolls.length === 1 && v._scrolls[0].from.line === 0, JSON.stringify(v._scrolls));
    check("source \u56DE\u5230\u9876\u90E8\u4E0D\u8BEF\u6539 preview.scrollTop", v._preview.scrollTop === 50, `\u5B9E\u9645=${v._preview.scrollTop}`);
  }
}
async function main() {
  console.log("=== Obsidian \u5927\u7EB2\u63D2\u4EF6 \u79BB\u7EBF\u4EFF\u771F ===");
  await scenarioIndex();
  await scenarioBody();
  scenarioDiff();
  scenarioMerge();
  await scenarioBookmark();
  await scenarioTask();
  await scenarioCacheGuards();
  await scenarioCacheCorruption();
  await scenarioCacheReconcile();
  await scenarioScroll();
  console.log(`
=== \u7ED3\u679C\uFF1A\u901A\u8FC7 ${passed} / \u5931\u8D25 ${failed} ===`);
  if (failed > 0) {
    console.log("\u5931\u8D25\u9879\uFF1A");
    for (const f of failures)
      console.log("  - " + f);
    process.exit(1);
  }
}
main().catch((e) => {
  console.error("\u4EFF\u771F\u5668\u81EA\u8EAB\u5D29\u6E83\uFF1A", e);
  process.exit(2);
});
