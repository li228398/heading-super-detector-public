/**
 * 全库大纲看板（标签页视图）。
 *
 * 定位：第一个「全库质量总览」视图。已有视图分别盯当前文档 / 当前文件夹 /
 * 重复项 / 链接 / 作者 / 书籍条目，没有一处回答「全库大纲整体怎么样」。
 *
 * 数据：`metadataCache` 的 headings（原始 H1–H6，零额外读盘）+
 * `headingIndex.getAllDomainH1s()`（领域容器，缓存里已有，不必再读文件）。
 * 评分直接从标题原文的「（★N）」解析，不依赖任何评分存储。
 *
 * 布局（2026-11-11 用户要求）：**模块卡一律竖排，一行一张**，不做两列并排；
 * 顶部四张是「数据卡 / 统计格」，单行不换行、窄了横向滚动 —— 与模块卡不是一回事。
 * 数字独占一行、★5–6 档位单独做角标，避免「★5–6 0」被扫成「6 0」。
 * 字数分布 / 年代分布**不做**（要读正文或新开缓存，与本视图「零额外 IO」的前提冲突）。
 * 结构体检也只报「光看大纲结构就能确定」的四类问题，不做单篇深度体检（那个要读正文）。
 *
 * 已知取舍：领域名依赖 `.repo-dashboard/domains.json`，读不到时按 id 显示，
 * 绝不把「未归领域」误标成已停用（与 author-summary-view 一致）。
 */
import { ItemView, Menu, WorkspaceLeaf, TFile } from "obsidian";
import { domainNameOf, loadDomainRegistry, type RegistryMap } from "./domain-registry";
import {
    STRUCTURE_LABELS,
    buildBoardStats,
    buildDocHighlights,
    buildStructureStats,
    fileLabel,
    rankLinkIssues,
    scoreCoveragePct,
    searchHeadings,
    summarizeLinkIssues,
    type BoardHeading,
    type BoardStats,
    type DocHighlight,
    type DomainBreakdown,
    type LinkHealthSummary,
    type StructureIssue,
    type StructureStats,
} from "./outline-board-data";
import { setHeadCollapsed } from "./header-card";
import { HEALTH_CENTER_VIEW_TYPE } from "./health-center-view";
import { LINK_HEALTH_VIEW_TYPE } from "./link-health-view";
import { scanHeadingLinks, type LinkIssue } from "./link-health-scan";
import { isExcludedMark, parseScoreMark, stripScoreMark } from "./section-score-markup";
import { swallow } from './swallow'

export const OUTLINE_BOARD_VIEW_TYPE = "outline-board-view";

/** 索引落盘 + 元数据解析有延迟，防抖覆盖它，避免每敲一字重算 */
const REFRESH_DEBOUNCE_MS = 800;
const LEVEL_OPTIONS: Array<{ level: number; label: string }> = [
    { level: 1, label: "H1" },
    { level: 2, label: "H2" },
    { level: 3, label: "H3" },
    { level: 4, label: "H4+" },
];
/** 卡片里最多列这么多条，避免一次渲染几千个 DOM */
const LIST_LIMIT = 40;
/** 高分文档最多列几篇（只展示高分，不刷屏） */
const DOC_LIMIT = 12;

/**
 * 模块卡注册表（2026-11-15 OD-14 增强）。
 *
 * 为什么要一张表：卡片有了「折叠记忆 + 顺序可调 + 空卡不渲染」三件事之后，
 * 顺序、默认折叠态、能否折叠都变成数据，散在各处必然漂移。
 * `key` 同时是 DOM 上的 `data-board-key`（数据卡跳转用）和落盘键（`board:<key>`）。
 */
const BOARD_CARDS: Array<{ key: string; defaultCollapsed: boolean; collapsible: boolean }> = [
    { key: "score", defaultCollapsed: false, collapsible: true },
    { key: "docs", defaultCollapsed: false, collapsible: true },
    { key: "high", defaultCollapsed: true, collapsible: true },
    { key: "low", defaultCollapsed: true, collapsible: true },
    { key: "structure", defaultCollapsed: true, collapsible: true },
    { key: "links", defaultCollapsed: true, collapsible: true },
    { key: "levels", defaultCollapsed: true, collapsible: true },
    { key: "domain", defaultCollapsed: true, collapsible: true },
    { key: "domain-rank", defaultCollapsed: true, collapsible: true },
    // 下钻结果卡：点条形才出现，默认展开（它本身就是「我刚点出来的东西」）
    { key: "drill", defaultCollapsed: false, collapsible: true },
    { key: "unscored", defaultCollapsed: true, collapsible: true },
    // 检索是工具不是数据：永远展开、不可折叠，也排在最后
    { key: "search", defaultCollapsed: false, collapsible: false },
];

/** 条形下钻的目标（2026-11-15 OD-14 ②）：点一下就看到那批章节，不用自己去筛 */
type BoardDrill =
    | { kind: "score"; score: number }
    | { kind: "unscored" }
    | { kind: "excluded" }
    | { kind: "level"; level: number };

export class OutlineBoardView extends ItemView {
    private plugin: any;
    /** H4+ 用一个哨兵值 4 表示「≥4」 */
    private levels = new Set<number>([1, 2, 3]);
    private timer: number | null = null;
    private registry: RegistryMap = new Map();
    private registryTried = false;
    /** 检索框内容：放在视图字段里，元数据刷新重绘后不至于丢 */
    private query = "";
    /** 结构明细是否展开（重绘后保留） */
    private structureOpen = false;
    /** 标题链接明细是否展开 */
    private linkOpen = false;
    /** 领域评分榜的排序口径 */
    private domainRank: "avg" | "unscored" = "avg";
    /** 标题链接扫描结果：只在元数据变化时重算，切等级筛选不重复全库扫 */
    private linkScan: { issues: LinkIssue[]; anchorLinkCount: number; fileCount: number } | null = null;
    /** 只刷新检索结果容器，避免整页重绘导致输入框失焦 */
    private searchListEl: HTMLElement | null = null;
    /** 本次重绘用的大纲快照（检索结果的局部刷新要用） */
    private currentHeadings: BoardHeading[] = [];
    /** 条形下钻（OD-14 ②）：点评分/等级条形 → 就地列出那批章节；null = 未下钻 */
    private drill: BoardDrill | null = null;

    constructor(leaf: WorkspaceLeaf, plugin: any) {
        super(leaf);
        this.plugin = plugin;
    }

    getViewType(): string {
        return OUTLINE_BOARD_VIEW_TYPE;
    }

    getDisplayText(): string {
        return "大纲看板";
    }

    getIcon(): string {
        return "layout-dashboard";
    }

    async onOpen(): Promise<void> {
        void this.loadRegistry();
        this.render();
        // R2 剩余：补头部卡（☰ 由 side-switcher 注入 lead，不再单独占一行）。
        const headCard = this.contentEl.createDiv({ cls: "hd-hcard" });
        const head = headCard.createDiv({ cls: "hd-hcard-head" });
        head.createDiv({ cls: "hd-hcard-lead" });
        head.createSpan({ cls: "hd-hcard-title", text: "大纲看板" });
        // 任一文件元数据变化 → 防抖重算（评分写了标题也会走到这里）
        this.registerEvent(this.app.metadataCache.on("changed", () => this.schedule()));
        this.registerEvent(this.app.vault.on("delete", () => this.schedule()));
        this.registerEvent(this.app.vault.on("rename", () => this.schedule()));
    }

    async onClose(): Promise<void> {
        if (this.timer !== null) window.clearTimeout(this.timer);
        this.timer = null;
        this.linkScan = null;
        this.searchListEl = null;
    }

    private async loadRegistry(): Promise<void> {
        if (this.registryTried) return;
        this.registryTried = true;
        try {
            this.registry = await loadDomainRegistry(this.app.vault.adapter);
            this.render();
        } catch (e) {
          /* 读不到词表就按 id 显示，不影响其余卡片 */
          swallow('outline-board-view:silent', e)
        }
    }

    private schedule(): void {
        if (this.timer !== null) window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => {
            this.timer = null;
            // 元数据变了，标题链接结果必须重算；切等级筛选则复用（链接与等级无关）
            this.linkScan = null;
            this.render();
        }, REFRESH_DEBOUNCE_MS);
    }

    /** 遍历 metadataCache，拿到原始 H1–H6（含 H4+ 与短标题） */
    private collect(): BoardHeading[] {
        const out: BoardHeading[] = [];
        for (const f of this.app.vault.getMarkdownFiles()) {
            const cache = this.app.metadataCache.getFileCache(f);
            for (const h of cache?.headings ?? []) {
                out.push({
                    filePath: f.path,
                    line: h.position.start.line,
                    level: h.level,
                    title: h.heading,
                });
            }
        }
        return out;
    }

    /** 合成口径：H4+ 那一档要匹配 4/5/6 */
    private filterLevels(headings: BoardHeading[]): BoardHeading[] {
        if (this.levels.size === 0) return headings;
        return headings.filter((h) =>
            this.levels.has(4) && h.level >= 4 ? true : this.levels.has(h.level)
        );
    }

    private render(): void {
        const root = this.contentEl;
        // 元数据刷新会整页重绘；若用户正在检索框里打字，重建后把焦点还回去
        const searchHadFocus = root.querySelector(".hdd-board-search-input") === document.activeElement;
        root.empty();
        root.addClass("hdd-board");

        const head = root.createDiv({ cls: "hdd-board-head" });
        head.createDiv({ cls: "hdd-board-title", text: "大纲看板" });

        const filters = head.createDiv({ cls: "hdd-board-filters" });
        for (const opt of LEVEL_OPTIONS) {
            const on = this.levels.has(opt.level);
            const chip = filters.createEl("button", {
                text: opt.label,
                cls: "hdd-board-chip" + (on ? " is-on" : ""),
                attr: { "aria-pressed": on ? "true" : "false" },
            });
            chip.addEventListener("click", () => {
                if (this.levels.has(opt.level)) this.levels.delete(opt.level);
                else this.levels.add(opt.level);
                this.render();
            });
        }

        const idx = this.plugin?.headingIndex;
        let headings: BoardHeading[];
        let stats: BoardStats;
        try {
            const all = this.collect();
            headings = this.filterLevels(all);
            this.currentHeadings = headings;
            stats = buildBoardStats(headings, {
                // 已经按 H4+ 合成过一遍，这里直接放开等级集合
                levels: [],
                domainH1s: idx?.getAllDomainH1s?.() ?? [],
                domainName: (id: string) => domainNameOf(id, this.registry),
            });
        } catch {
            root.createDiv({ cls: "hdd-board-empty", text: "索引尚未就绪，稍后自动刷新" });
            return;
        }

        if (stats.total === 0) {
            root.createDiv({
                cls: "hdd-board-empty",
                text: "当前等级筛选下没有大纲。试试勾选 H4+ 或放宽等级。",
            });
            return;
        }

        const structure = buildStructureStats(headings);
        const linkSum = this.ensureLinkSum();

        // B1（2026-11-21）：首屏先回答「现在该做什么」——与高亮块田野同一套规则：
        // 只给唯一主 CTA；三条都不适用时整卡不渲染，不硬凑一句废话。
        const nextStep = structure.total > 0
            ? {
                icon: "🩺",
                title: `${structure.total} 处结构问题等你收拾`,
                body: "空章节 / 标题跳级 / 层级过深会让大纲读起来断层，先看最要紧的那几篇。",
                cta: "去体检报告",
                view: HEALTH_CENTER_VIEW_TYPE,
            }
            : linkSum && linkSum.issueCount > 0
                ? {
                    icon: "🔗",
                    title: `${linkSum.issueCount} 处链接问题`,
                    body: "断链或可疑锚点会让笔记之间的联系失效，先扫一遍。",
                    cta: "去链接体检",
                    view: LINK_HEALTH_VIEW_TYPE,
                }
                : stats.high.length > 0
                    ? {
                        icon: "⭐",
                        title: `有 ${stats.high.length} 个 ★5–6 重点章节`,
                        body: "结构评分最高的章节，先读这些能最快抓住全库脉络。",
                        cta: "看重点章节",
                        view: null,
                    }
                    : null
        if (nextStep) {
            const card = root.createDiv({ cls: "hdd-board-next" });
            const main = card.createDiv({ cls: "hdd-board-next-main" });
            main.createEl("div", { cls: "hdd-board-next-title", text: `${nextStep.icon} ${nextStep.title}` });
            main.createEl("div", { cls: "hdd-board-next-body", text: nextStep.body });
            const btn = card.createEl("button", { cls: "hdd-board-next-cta", text: nextStep.cta });
            btn.addEventListener("click", () => {
                if (nextStep.view) void this.plugin?.activateViewByType?.(nextStep.view);
                else root.querySelector(".hdd-board-card--high")?.scrollIntoView({ behavior: "smooth", block: "center" });
            });
        }

        // 顶部数据卡：数字独占一行、档位标签独立成一小枚角标，
        // 杜绝「★5–6 0」被扫成「6 0」那种误读（2026-11-11 用户反馈）。
        this.renderStatTiles(root, stats, structure);

        const grid = root.createDiv({ cls: "hdd-board-grid" });
        const docs = buildDocHighlights(headings, { limit: DOC_LIMIT });

        // 每张卡「有没有内容」—— 空数据卡整张不渲染（OD-14 ④）。
        // 以前是渲染出来再写一句「还没有…」，十张卡里五张空条，一屏全是灰字。
        const has: Record<string, boolean> = {
            score: true,
            docs: docs.length > 0,
            high: stats.high.length > 0,
            low: stats.low.length > 0,
            structure: structure.total > 0,
            links: linkSum === null || linkSum.issueCount > 0,
            levels: stats.levels.length > 0,
            domain: stats.domains.length > 0,
            "domain-rank": stats.domainDetails.length > 0,
            drill: this.drill !== null,
            unscored: stats.unscored > 0,
            search: true,
        };
        const painters: Record<string, () => void> = {
            score: () => this.renderScoreCard(grid, stats),
            docs: () => this.renderDocCard(grid, docs),
            high: () =>
                this.renderListCard(
                    grid,
                    "高分章节（★5–6）",
                    stats.high,
                    `${stats.high.length} 条 · 点一条看正文`,
                    "",
                    "high"
                ),
            low: () =>
                this.renderListCard(
                    grid,
                    "待整章节（★1–2）",
                    stats.low,
                    `${stats.low.length} 条 · 点一条看正文`,
                    "",
                    "low"
                ),
            structure: () => this.renderStructureCard(grid, structure),
            links: () => this.renderLinkCard(grid, linkSum),
            levels: () => this.renderLevelCard(grid, stats),
            domain: () => this.renderDomainCard(grid, stats),
            "domain-rank": () => this.renderDomainRankCard(grid, stats),
            drill: () => this.renderDrillCard(grid, headings),
            unscored: () => this.renderUnscoredCard(grid, stats),
            search: () => this.renderSearchCard(grid, headings),
        };

        // 顺序按用户调整过的那份（OD-14 ③），没调过就是注册表默认顺序
        for (const key of this.cardOrder()) {
            if (!has[key]) continue;
            painters[key]?.();
        }

        if (searchHadFocus) {
            const input = root.querySelector<HTMLInputElement>(".hdd-board-search-input");
            if (input) {
                input.focus();
                input.setSelectionRange(input.value.length, input.value.length);
            }
        }
    }

    /** 统计格是「一行四张、永不换行」的数据卡；下面的模块卡仍严格一行一张竖排 */
    private renderStatTiles(parent: HTMLElement, stats: BoardStats, st: StructureStats): void {
        const pct = scoreCoveragePct(stats);
        const tiles: Array<{
            label: string;
            tag?: string;
            value: number;
            caption: string;
            target: string;
            tone: string;
        }> = [
            { label: "大纲总数", value: stats.total, caption: `覆盖 ${st.docCount} 篇文档`, target: "score", tone: "is-neutral" },
            { label: "已评分", value: stats.scored, caption: `覆盖率 ${pct}%`, target: "score", tone: "is-blue" },
            {
                label: "高分章节",
                tag: "★5–6",
                value: stats.high.length,
                caption: stats.scored > 0 ? `占已评 ${Math.round((stats.high.length / stats.scored) * 100)}%` : "占已评 0%",
                target: "high",
                tone: "is-green",
            },
            {
                label: "待整章节",
                tag: "★1–2",
                value: stats.low.length,
                caption: stats.scored > 0 ? `占已评 ${Math.round((stats.low.length / stats.scored) * 100)}%` : "占已评 0%",
                target: "low",
                tone: "is-orange",
            },
        ];
        const wrap = parent.createDiv({ cls: "hdd-board-stats" });
        for (const t of tiles) {
            const tile = wrap.createDiv({ cls: `hdd-stat ${t.tone}` });
            const top = tile.createDiv({ cls: "hdd-stat-top" });
            top.createSpan({ cls: "hdd-stat-label", text: t.label });
            if (t.tag) top.createSpan({ cls: "hdd-stat-tag", text: t.tag });
            tile.createDiv({ cls: "hdd-stat-num", text: String(t.value) });
            tile.createDiv({ cls: "hdd-stat-cap", text: t.caption });
            this.clickable(tile, () => this.jumpTo(t.target));
            tile.setAttribute("aria-label", `${t.label} ${t.value}，${t.caption}；点一下跳到对应模块`);
            tile.setAttribute("title", "点一下跳到对应模块");
        }
    }

    /** 点数据卡 → 滚到对应模块卡并短暂高亮（不切筛选、不改数据，纯导航） */
    private jumpTo(key: string): void {
        const el = this.contentEl.querySelector<HTMLElement>(`[data-board-key="${key}"]`);
        if (!el) return;
        el.scrollIntoView({ block: "start", behavior: "smooth" });
        el.addClass("is-flash");
        window.setTimeout(() => el.removeClass("is-flash"), 1400);
    }

    /**
     * 模块卡骨架。
     *
     * 2026-11-15 OD-14：`key` 现在同时决定三件事 ——
     *   ① 能不能折叠（检索卡不可折叠）；② 默认折叠态（只有评分分布 / 高分文档默认展开）；
     *   ③ 折叠态落盘键（`settings.headCollapsed["board:<key>"]`，与各视图头部卡共用一张表）。
     * 卡片头右端另有 `⇅` 调整位置（顺序落 `settings.boardCardOrder`）。
     */
    private card(parent: HTMLElement, title: string, hint?: string, key?: string): HTMLElement {
        const card = parent.createDiv({ cls: "hdd-board-card" });
        if (key) card.setAttr("data-board-key", key);
        const head = card.createDiv({ cls: "hdd-board-card-head" });
        head.createDiv({ cls: "hdd-board-card-title", text: title });
        // hint 既是说明也是**收起后的摘要**（所以收起时不移除它，避免收起后什么都不知道）
        if (hint) head.createDiv({ cls: "hdd-board-card-hint", text: hint });
        const body = card.createDiv({ cls: "hdd-board-card-body" });

        const def = key ? BOARD_CARDS.find((c) => c.key === key) : undefined;
        if (!key || !def?.collapsible) return body;

        const move = head.createEl("button", {
            cls: "hdd-board-card-move",
            text: "⇅",
            attr: { "aria-label": `调整「${title}」的位置`, title: "调整这张卡的位置" },
        });
        move.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this.openCardMoveMenu(move, key);
        });

        const toggle = head.createEl("button", {
            cls: "hdd-board-card-toggle",
            attr: { "aria-label": `收起或展开「${title}」`, title: "收起 / 展开" },
        });
        const apply = (collapsed: boolean): void => {
            card.toggleClass("is-collapsed", collapsed);
            body.toggleClass("is-hidden", collapsed);
            toggle.setText(collapsed ? "▸" : "▾");
            toggle.setAttribute("aria-expanded", String(!collapsed));
        };
        apply(this.isCardCollapsed(key, def.defaultCollapsed));
        toggle.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const next = !card.classList.contains("is-collapsed");
            this.setCardCollapsed(key, next);
            apply(next);
        });
        return body;
    }

    // ── 折叠记忆 / 顺序（OD-14 ①③）──

    private isCardCollapsed(key: string, dflt: boolean): boolean {
        try {
            const v = this.plugin?.settings?.headCollapsed?.[`board:${key}`];
            return typeof v === "boolean" ? v : dflt;
        } catch {
            return dflt;
        }
    }

    private setCardCollapsed(key: string, collapsed: boolean): void {
        setHeadCollapsed(this.plugin, `board:${key}`, collapsed);
    }

    /** 落盘顺序 + 补齐注册表里新增（或历史配置里缺失）的卡 */
    private cardOrder(): string[] {
        const all = BOARD_CARDS.map((c) => c.key);
        let saved: unknown;
        try {
            saved = this.plugin?.settings?.boardCardOrder;
        } catch {
            saved = undefined;
        }
        const order = Array.isArray(saved) ? saved.filter((k): k is string => all.includes(k)) : [];
        for (const k of all) if (!order.includes(k)) order.push(k);
        return order;
    }

    private saveCardOrder(order: string[]): void {
        const s = this.plugin?.settings;
        if (!s) return;
        s.boardCardOrder = order;
        void this.plugin?.saveSettings?.();
    }

    private openCardMoveMenu(anchor: HTMLElement, key: string): void {
        const order = this.cardOrder();
        const i = order.indexOf(key);
        const move = (to: number): void => {
            const next = order.slice();
            next.splice(i, 1);
            next.splice(Math.max(0, Math.min(next.length, to)), 0, key);
            this.saveCardOrder(next);
            this.render();
        };
        const menu = new Menu();
        menu.addItem((it) =>
            it.setTitle("上移一位").setIcon("arrow-up").setDisabled(i <= 0).onClick(() => move(i - 1))
        );
        menu.addItem((it) =>
            it.setTitle("下移一位")
                .setIcon("arrow-down")
                .setDisabled(i >= order.length - 1)
                .onClick(() => move(i + 1))
        );
        menu.addSeparator();
        menu.addItem((it) =>
            it.setTitle("移到最前").setIcon("arrow-up-to-line").setDisabled(i <= 0).onClick(() => move(0))
        );
        menu.addItem((it) =>
            it.setTitle("移到最后")
                .setIcon("arrow-down-to-line")
                .setDisabled(i >= order.length - 1)
                .onClick(() => move(order.length - 1))
        );
        // 与单条大纲菜单同理：键盘触发时没有鼠标坐标，用按钮矩形定位
        const r = anchor.getBoundingClientRect();
        menu.showAtPosition({ x: Math.max(8, r.left), y: r.bottom + 2 });
    }

    /** 标题链接扫描只跑一次（元数据变化才会被置空），这里只负责把结果收敛成摘要 */
    private ensureLinkSum(): LinkHealthSummary | null {
        if (!this.linkScan) {
            try {
                const scan = scanHeadingLinks(this.app, this.plugin?.settings?.similarityThreshold);
                this.linkScan = {
                    issues: scan.issues,
                    anchorLinkCount: scan.anchorLinkCount,
                    fileCount: scan.fileCount,
                };
            } catch {
                return null;
            }
        }
        const { issues, anchorLinkCount, fileCount } = this.linkScan;
        return summarizeLinkIssues(issues, anchorLinkCount, fileCount);
    }

    private renderScoreCard(parent: HTMLElement, stats: BoardStats): void {
        const body = this.card(
            parent,
            "评分分布",
            `覆盖 ${scoreCoveragePct(stats)}% · 已评 ${stats.scored} / ${stats.total} · 点条形看章节`,
            "score"
        );
        const max = Math.max(1, ...stats.scoreDist, stats.unscored);
        for (let i = 0; i < 6; i++) {
            const score = i + 1;
            const n = stats.scoreDist[i];
            this.bar(
                body,
                `★${score}`,
                n,
                max,
                score >= 5 ? "is-high" : "is-score",
                stats.scored > 0 ? `${Math.round((n / stats.scored) * 100)}%` : undefined,
                n > 0 ? () => this.drillTo({ kind: "score", score }) : undefined
            );
        }
        this.bar(
            body,
            "未评分",
            stats.unscored,
            max,
            "is-muted",
            undefined,
            stats.unscored > 0 ? () => this.drillTo({ kind: "unscored" }) : undefined
        );
        if (stats.excluded > 0) {
            this.bar(body, "不相关", stats.excluded, max, "is-muted", undefined, () =>
                this.drillTo({ kind: "excluded" })
            );
        }
    }

    private renderLevelCard(parent: HTMLElement, stats: BoardStats): void {
        const body = this.card(parent, "各等级数量", "已评均分只算打过分的章节 · 点条形看章节", "levels");
        const max = Math.max(1, ...stats.levels.map((l) => l.total));
        for (const lv of stats.levels) {
            this.bar(
                body,
                `H${lv.level}`,
                lv.total,
                max,
                "is-level",
                lv.avg === null ? `未评分 ${lv.scored}/${lv.total}` : `均分 ${lv.avg} · 已评 ${lv.scored}`,
                lv.total > 0 ? () => this.drillTo({ kind: "level", level: lv.level }) : undefined
            );
        }
    }

    private renderDomainCard(parent: HTMLElement, stats: BoardStats): void {
        const body = this.card(
            parent,
            "领域分布",
            "按「向上最近的领域 H1」归属 · 容器 H1 不计入",
            "domain"
        );
        if (stats.domains.length === 0) {
            body.createDiv({
                cls: "hdd-board-empty",
                text: "没有识别到领域容器 H1（标题下一行的 %%hd-domain:xxx%% 标记）。",
            });
            return;
        }
        const top = stats.domains.slice(0, 12);
        const max = Math.max(1, ...top.map((d) => d.total));
        for (const d of top) {
            this.bar(
                body,
                d.domain,
                d.total,
                max,
                "is-domain",
                d.avg === null ? "未评分" : `均分 ${d.avg}`
            );
        }
        if (stats.domains.length > top.length) {
            body.createDiv({
                cls: "hdd-board-empty",
                text: `还有 ${stats.domains.length - top.length} 个领域未显示（按章节数排序）。`,
            });
        }
    }

    /**
     * 高分文档：文档分＝章节加权 + 尖峰提成（与悬浮大纲顶部同一个数字），
     * 只列「文档分 ≥5.0 且至少一章 ★5/★6」的，
     * 点一行就地展开它的 ★5–★6 章节 → 再点章节看正文。
     */
    private renderDocCard(parent: HTMLElement, docs: DocHighlight[]): void {
        const body = this.card(
            parent,
            "高分文档（文档评分）",
            docs.length > 0
                ? `${docs.length} 篇 · 点一篇看 ★5–★6 章节`
                : "文档分 ≥ 5.0 且至少一章 ★5/★6",
            "docs"
        );
        if (docs.length === 0) {
            body.createDiv({
                cls: "hdd-board-empty",
                text:
                    "还没有特殊文档：4 分是正常档，不算高分。要上榜得同时满足「文档分 ≥ 5.0」和「至少一章 ★5 或 ★6」。" +
                    "文档评分不是属性、也不落盘，它由标题行尾的「（★N）」实时加权算出（与悬浮大纲顶部是同一个数字）。",
            });
            return;
        }
        const list = body.createDiv({ cls: "hdd-board-list" });
        for (const d of docs) {
            const row = list.createDiv({ cls: "hdd-board-list-item hdd-board-doc-row" });
            this.clickable(row, () => this.toggleDocSections(row, d));
            row.createSpan({ cls: "hdd-board-badge", text: d.score.toFixed(1) });
            row.createSpan({ cls: "hdd-board-list-title", text: fileLabel(d.filePath) });
            // ratedCount 是「全部已评章节」，peakCount 是「其中 ★5–★6 的章数」——
            // 别把两者写成同一个数，也别在「已评 1 章」后面又跟一句「仅 1 章」
            const note = `已评 ${d.ratedCount} 章 · ${d.peakCount} 章 ★5–★6`;
            row.createSpan({
                cls: "hdd-board-list-file",
                text: d.ratedCount < 2 ? `${note}（样本少 · 参考）` : note,
            });
            row.setAttribute("title", d.filePath);
            const open = row.createEl("button", {
                text: "↗",
                cls: "hdd-board-open",
                attr: { "aria-label": `打开 ${d.filePath}` },
            });
            open.addEventListener("click", (ev) => {
                ev.stopPropagation();
                void this.app.workspace.openLinkText(d.filePath, d.filePath, false);
            });
        }
    }

    /** 展开某篇文档的已评分章节（点章节看正文，点「打开」跳章节） */
    private toggleDocSections(row: HTMLElement, d: DocHighlight): void {
        const existed = row.nextElementSibling;
        if (existed && existed.classList.contains("hdd-board-sublist")) {
            existed.remove();
            return;
        }
        const sub = document.createElement("div");
        sub.className = "hdd-board-sublist";
        for (const s of d.sections) {
            const item: BoardHeading & { score: number } = {
                filePath: d.filePath,
                line: s.line,
                level: s.level,
                title: s.title,
                score: s.score,
            };
            const itemRow = sub.createDiv({ cls: "hdd-board-list-item" });
            this.clickable(itemRow, () => void this.togglePreview(itemRow, item));
            itemRow.createSpan({ cls: "hdd-board-badge", text: `★${s.score}` });
            itemRow.createSpan({ cls: "hdd-board-list-title", text: stripScoreMark(s.title) });
            itemRow.createSpan({ cls: "hdd-board-list-file", text: `H${s.level}` });
        }
        row.insertAdjacentElement("afterend", sub);
    }

    /**
     * 条形行。`onClick` 传了就是可下钻的（OD-14 ②）：整行可点 + 键盘可达，
     * 右侧补一个「›」提示它能点 —— 只有进度条不可点的观感是上一版的问题。
     */
    private bar(
        parent: HTMLElement,
        label: string,
        value: number,
        max: number,
        cls: string,
        note?: string,
        onClick?: () => void
    ): void {
        const row = parent.createDiv({ cls: "hdd-board-row" });
        row.createDiv({ cls: "hdd-board-row-label", text: label });
        const track = row.createDiv({ cls: "hdd-board-row-track" });
        const fill = track.createDiv({ cls: "hdd-board-row-fill " + cls });
        fill.style.width = `${Math.max(2, Math.round((value / max) * 100))}%`;
        row.createDiv({ cls: "hdd-board-row-value", text: String(value) });
        if (note) row.createDiv({ cls: "hdd-board-row-note", text: note });
        if (!onClick) return;
        row.addClass("is-clickable");
        row.setAttribute("title", `${label} ${value} 条 · 点一下列出这些章节`);
        this.clickable(row, onClick);
        row.createSpan({ cls: "hdd-board-row-go", text: "›" });
    }

    /** 下钻：记下筛选条件并滚到结果卡（同条件再点一次 = 收起，避免"点不掉"） */
    private drillTo(next: BoardDrill): void {
        const same = JSON.stringify(this.drill) === JSON.stringify(next);
        this.drill = same ? null : next;
        this.render();
        if (this.drill) this.jumpTo("drill");
    }

    /** 让一行可点也能被键盘触发（看板里所有"点一条"都走这里） */
    private clickable(el: HTMLElement, fn: () => void): void {
        el.setAttribute("tabindex", "0");
        el.setAttribute("role", "button");
        el.addEventListener("click", fn);
        el.addEventListener("keydown", (ev: KeyboardEvent) => {
            if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                fn();
            }
        });
    }

    private renderListCard(
        parent: HTMLElement,
        title: string,
        items: Array<BoardHeading & { score: number }>,
        hint: string,
        emptyText: string,
        key?: string
    ): void {
        const body = this.card(parent, title, hint, key);
        if (items.length === 0) {
            body.createDiv({ cls: "hdd-board-empty", text: emptyText });
            return;
        }
        const list = body.createDiv({ cls: "hdd-board-list" });
        for (const h of items.slice(0, LIST_LIMIT)) {
            const row = list.createDiv({ cls: "hdd-board-list-item" });
            this.clickable(row, () => void this.togglePreview(row, h));
            row.createSpan({ cls: "hdd-board-badge", text: `★${h.score}` });
            row.createSpan({ cls: "hdd-board-list-title", text: stripScoreMark(h.title) });
            row.createSpan({ cls: "hdd-board-list-file", text: `H${h.level} · ${fileLabel(h.filePath)}` });
            row.setAttribute("title", `${h.filePath}\n点一下看正文`);
            const open = row.createEl("button", {
                text: "↗",
                cls: "hdd-board-open",
                attr: { "aria-label": `打开 ${h.filePath} 的「${stripScoreMark(h.title)}」` },
            });
            open.addEventListener("click", (ev) => {
                ev.stopPropagation();
                this.openSection(h);
            });
        }
        if (items.length > LIST_LIMIT) {
            body.createDiv({
                cls: "hdd-board-empty",
                text: `还有 ${items.length - LIST_LIMIT} 条未显示（按分数排序）。`,
            });
        }
    }

    private openSection(h: BoardHeading): void {
        void this.app.workspace.openLinkText(`${h.filePath}#${h.title}`, h.filePath, false);
    }

    /** 就地展开 / 收起某章节正文（只读一篇，按需加载，不做全库预读） */
    private async togglePreview(row: HTMLElement, h: BoardHeading): Promise<void> {
        const existed = row.parentElement?.querySelector(".hdd-board-preview");
        if (existed) {
            existed.remove();
            return;
        }
        const box = document.createElement("div");
        box.className = "hdd-board-preview";
        box.textContent = "读取中…";
        row.insertAdjacentElement("afterend", box);

        const file = this.app.vault.getAbstractFileByPath(h.filePath);
        if (!(file instanceof TFile)) {
            box.textContent = "文件已不存在";
            return;
        }
        let lines: string[];
        try {
            lines = (await this.app.vault.cachedRead(file)).split("\n");
        } catch {
            box.textContent = "读取失败";
            return;
        }
        // 本节范围：到下一个同级或更高级标题之前
        let end = lines.length;
        for (let i = h.line + 1; i < lines.length; i++) {
            const m = /^(#{1,6})\s/.exec(lines[i]);
            if (m && m[1].length <= h.level) {
                end = i;
                break;
            }
        }
        const preview = lines.slice(h.line + 1, Math.min(end, h.line + 20)).join("\n").trim();
        box.empty();
        box.createDiv({
            cls: "hdd-board-preview-text",
            text: preview || "（本节没有正文）",
        });
        const foot = box.createDiv({ cls: "hdd-board-preview-foot" });
        const open = foot.createEl("button", { text: "打开章节", cls: "hdd-board-preview-btn" });
        open.addEventListener("click", () => this.openSection(h));
        foot.createSpan({
            cls: "hdd-board-preview-meta",
            text: end - h.line - 1 > 20 ? `本节共 ${end - h.line - 1} 行（只显示前 20 行）` : `本节 ${end - h.line - 1} 行`,
        });
    }

    /**
     * 结构体检（零额外读盘）：只报「光看大纲层级/行号就能确定」的四类问题。
     * 单篇深度体检（字数、占比、过长）在「章节健康度」功能里，那个必须读正文，
     * 放进全库看板会变成读 1735 个文件 —— 不做。
     */
    private renderStructureCard(parent: HTMLElement, st: StructureStats): void {
        const body = this.card(
            parent,
            "结构体检",
            `只看大纲结构 · 覆盖 ${st.docCount} 篇 · 共 ${st.total} 处 · 零额外读盘`,
            "structure"
        );
        const rows: Array<[string, number, string]> = [
            ["层级跳级", st.levelSkip, "is-level"],
            ["紧邻空节", st.adjacentEmpty, "is-muted"],
            ["同名子标题", st.duplicateSibling, "is-domain"],
            ["嵌套过深", st.tooDeep, "is-score"],
        ];
        const max = Math.max(1, ...rows.map((r) => r[1]));
        for (const [label, n, tone] of rows) this.bar(body, label, n, max, tone);

        const toggle = body.createEl("button", {
            cls: "hdd-board-more",
            text: "",
        });
        const box = body.createDiv({ cls: "hdd-board-issues" });
        const draw = (): void => {
            box.empty();
            toggle.textContent = this.structureOpen
                ? `收起明细（共 ${st.total} 处）`
                : `查看明细（共 ${st.total} 处，可点击跳转到具体章节）`;
            if (!this.structureOpen) return;
            if (st.total === 0) {
                box.createDiv({ cls: "hdd-board-empty", text: "这四类结构问题一处都没有。" });
                return;
            }
            const list = box.createDiv({ cls: "hdd-board-list" });
            for (const it of st.issues.slice(0, LIST_LIMIT)) this.structureRow(list, it);
            if (st.total > LIST_LIMIT) {
                box.createDiv({
                    cls: "hdd-board-empty",
                    text: `还有 ${st.total - LIST_LIMIT} 处未显示（先列靠前的文档）。`,
                });
            }
        };
        toggle.addEventListener("click", () => {
            this.structureOpen = !this.structureOpen;
            draw();
        });
        draw();
    }

    private structureRow(parent: HTMLElement, it: StructureIssue): void {
        const row = parent.createDiv({ cls: "hdd-board-list-item" });
        this.clickable(row, () => this.openSection(it));
        row.createSpan({ cls: "hdd-board-badge is-issue", text: STRUCTURE_LABELS[it.kind] });
        row.createSpan({ cls: "hdd-board-list-title", text: stripScoreMark(it.title) });
        row.createSpan({ cls: "hdd-board-list-file", text: `H${it.level} · ${fileLabel(it.filePath)}` });
        row.setAttribute("title", `${it.filePath}\n${it.detail}`);
    }

    /**
     * 标题链接健康：复用 `scanHeadingLinks`（现成、只读 metadataCache 的 links/embeds/headings，
     * 不读任何正文）。看板**只列不修** —— 批量改写有专门的「标题链接健康度」视图，
     * 那里带备份与二次确认，不该塞进总览卡里。
     */
    private renderLinkCard(parent: HTMLElement, sum: LinkHealthSummary | null): void {
        if (!sum || !this.linkScan) {
            const body = this.card(parent, "标题链接健康", "索引读取失败", "links");
            body.createDiv({ cls: "hdd-board-empty", text: "读取链接索引失败，其余卡片不受影响；稍后会自动重算。" });
            return;
        }
        const { issues } = this.linkScan;
        const body = this.card(
            parent,
            "标题链接健康",
            `全库 ${sum.anchorLinkCount} 个标题锚点 · 需修 ${sum.issueCount} · 只读索引不读正文`,
            "links"
        );
        const rows: Array<[string, number, string]> = [
            ["对不上目标", sum.issueCount, "is-score"],
            ["疑似改名", sum.renamed, "is-level"],
            ["多个候选", sum.ambiguous, "is-domain"],
            ["完全丢失", sum.lost, "is-muted"],
        ];
        const max = Math.max(1, sum.issueCount);
        for (const [label, n, tone] of rows) this.bar(body, label, n, max, tone);

        const toggle = body.createEl("button", { cls: "hdd-board-more", text: "" });
        const box = body.createDiv({ cls: "hdd-board-issues" });
        const draw = (): void => {
            box.empty();
            toggle.textContent = this.linkOpen
                ? `收起明细（共 ${sum.issueCount} 处）`
                : `查看明细（共 ${sum.issueCount} 处 · 点开所在笔记）`;
            if (!this.linkOpen) return;
            if (issues.length === 0) {
                box.createDiv({ cls: "hdd-board-empty", text: "全库 [[笔记#标题]] 锚点都对得上目标标题。" });
                return;
            }
            const list = box.createDiv({ cls: "hdd-board-list" });
            for (const it of rankLinkIssues(issues).slice(0, LIST_LIMIT)) {
                const row = list.createDiv({ cls: "hdd-board-list-item" });
                this.clickable(row, () => this.openNote(it.sourcePath));
                const label =
                    it.status === "renamed" ? "疑似改名" : it.status === "ambiguous" ? "多个候选" : "完全丢失";
                row.createSpan({ cls: "hdd-board-badge is-issue", text: label });
                row.createSpan({ cls: "hdd-board-list-title", text: it.anchor });
                row.createSpan({ cls: "hdd-board-list-file", text: fileLabel(it.sourcePath) });
                row.setAttribute(
                    "title",
                    `源：${it.sourcePath}（第 ${it.line + 1} 行）\n目标：${it.targetPath}\n原文：${it.original}`
                );
                const go = row.createEl("button", {
                    text: "↗",
                    cls: "hdd-board-open",
                    attr: { "aria-label": `打开目标笔记 ${it.targetPath}` },
                });
                go.addEventListener("click", (ev) => {
                    ev.stopPropagation();
                    this.openNote(it.targetPath);
                });
            }
            if (sum.issueCount > LIST_LIMIT) {
                box.createDiv({
                    cls: "hdd-board-empty",
                    text: `还有 ${sum.issueCount - LIST_LIMIT} 处未显示；要批量修复请用「标题链接健康度」视图。`,
                });
            }
        };
        toggle.addEventListener("click", () => {
            this.linkOpen = !this.linkOpen;
            draw();
        });
        draw();
    }

    private openNote(path: string): void {
        void this.app.workspace.openLinkText(path, path, false);
    }

    /** 领域评分榜 + 按领域下钻未评分：两份口径共用 stats.domainDetails，不会互相打架 */
    private renderDomainRankCard(parent: HTMLElement, stats: BoardStats): void {
        const details = stats.domainDetails;
        const body = this.card(
            parent,
            "领域评分榜 · 未评分下钻",
            "点一行展开该领域的未评分章节",
            "domain-rank"
        );
        if (details.length === 0) {
            body.createDiv({
                cls: "hdd-board-empty",
                text: "没有识别到领域容器 H1（标题下一行的 %%hd-domain:xxx%% 标记），评分榜与下钻都依赖它。",
            });
            return;
        }
        const seg = body.createDiv({ cls: "hdd-board-seg" });
        const byAvg = seg.createEl("button", { cls: "hdd-board-seg-btn", text: "按均分" });
        const byUnscored = seg.createEl("button", { cls: "hdd-board-seg-btn", text: "按未评数" });
        const box = body.createDiv({ cls: "hdd-board-domain-rank" });

        const draw = (): void => {
            box.empty();
            byAvg.classList.toggle("is-on", this.domainRank === "avg");
            byUnscored.classList.toggle("is-on", this.domainRank === "unscored");
            byAvg.setAttribute("aria-pressed", this.domainRank === "avg" ? "true" : "false");
            byUnscored.setAttribute("aria-pressed", this.domainRank === "unscored" ? "true" : "false");

            const pool = details.filter((d) =>
                this.domainRank === "avg" ? d.avg !== null : d.unscored > 0
            );
            const sorted = pool.slice().sort((a, b) =>
                this.domainRank === "avg"
                    ? (b.avg ?? 0) - (a.avg ?? 0) || b.scored - a.scored || a.domain.localeCompare(b.domain)
                    : b.unscored - a.unscored || b.total - a.total || a.domain.localeCompare(b.domain)
            );
            const top = sorted.slice(0, 12);
            if (top.length === 0) {
                box.createDiv({
                    cls: "hdd-board-empty",
                    text: this.domainRank === "avg" ? "还没有任何一个领域打过分。" : "所有领域都已评完。",
                });
                return;
            }
            for (const d of top) {
                const row = box.createDiv({ cls: "hdd-board-list-item hdd-board-domain-row" });
                this.clickable(row, () => this.toggleDomainItems(box, row, d));
                row.createSpan({
                    cls: "hdd-board-badge" + (this.domainRank === "avg" ? "" : " is-muted"),
                    text: this.domainRank === "avg" ? (d.avg ?? 0).toFixed(1) : String(d.unscored),
                });
                row.createSpan({ cls: "hdd-board-list-title", text: d.domain });
                row.createSpan({
                    cls: "hdd-board-list-file",
                    text: `已评 ${d.scored} · ★5–6 ${d.high} · 未评 ${d.unscored}`,
                });
                row.setAttribute("title", `${d.domain}：共 ${d.total} 章，点一下展开未评分章节`);
            }
            if (sorted.length > top.length) {
                box.createDiv({
                    cls: "hdd-board-empty",
                    text: `还有 ${sorted.length - top.length} 个领域未显示。`,
                });
            }
        };
        byAvg.addEventListener("click", () => {
            this.domainRank = "avg";
            draw();
        });
        byUnscored.addEventListener("click", () => {
            this.domainRank = "unscored";
            draw();
        });
        draw();
    }

    /** 手风琴：同一张卡里只展开一个领域，避免一口气铺几十行 */
    private toggleDomainItems(box: HTMLElement, row: HTMLElement, d: DomainBreakdown): void {
        const opened = box.querySelectorAll(".hdd-board-sublist");
        const next = row.nextElementSibling;
        const wasOpen = next && next.classList.contains("hdd-board-sublist");
        opened.forEach((el) => el.remove());
        if (wasOpen) return;
        if (d.unscoredItems.length === 0) {
            const empty = document.createElement("div");
            empty.className = "hdd-board-sublist hdd-board-empty";
            empty.textContent = "这个领域没有未评分章节。";
            row.insertAdjacentElement("afterend", empty);
            return;
        }
        const sub = document.createElement("div");
        sub.className = "hdd-board-sublist";
        for (const h of d.unscoredItems) {
            const item = sub.createDiv({ cls: "hdd-board-list-item" });
            this.clickable(item, () => this.openSection(h));
            item.createSpan({ cls: "hdd-board-badge is-muted", text: `H${h.level}` });
            item.createSpan({ cls: "hdd-board-list-title", text: stripScoreMark(h.title) });
            item.createSpan({ cls: "hdd-board-list-file", text: fileLabel(h.filePath) });
            item.setAttribute("title", h.filePath);
        }
        row.insertAdjacentElement("afterend", sub);
    }

    /** 全库大纲检索：本地内存过滤，输入时只重绘结果容器，输入框不会失焦 */
    private renderSearchCard(parent: HTMLElement, headings: BoardHeading[]): void {
        const body = this.card(parent, "全库大纲检索", "按当前等级筛选 · 空格可分多词 · 点结果跳转", "search");
        const bar = body.createDiv({ cls: "hdd-board-search" });
        const input = bar.createEl("input", {
            cls: "hdd-board-search-input",
            attr: {
                type: "text",
                placeholder: "输入标题或文件名，例如「方法 笔记」",
                value: this.query,
                "aria-label": "全库大纲检索",
            },
        });
        input.addEventListener("input", () => {
            this.query = input.value;
            this.refreshSearchResults(headings);
        });
        const clear = bar.createEl("button", { cls: "hdd-board-more", text: "清空" });
        clear.addEventListener("click", () => {
            this.query = "";
            input.value = "";
            input.focus();
            this.refreshSearchResults(headings);
        });
        this.searchListEl = body.createDiv({ cls: "hdd-board-search-results" });
        this.refreshSearchResults(headings);
    }

    private refreshSearchResults(headings: BoardHeading[]): void {
        const box = this.searchListEl;
        if (!box) return;
        box.empty();
        if (!this.query.trim()) {
            box.createDiv({ cls: "hdd-board-empty", text: "输入关键词开始检索全库大纲（不读正文，只搜标题与路径）。" });
            return;
        }
        const r = searchHeadings(headings, this.query, LIST_LIMIT);
        if (r.total === 0) {
            box.createDiv({ cls: "hdd-board-empty", text: "没有匹配的标题。换个词，或放宽顶部等级筛选。" });
            return;
        }
        const list = box.createDiv({ cls: "hdd-board-list" });
        for (const h of r.items) {
            const row = list.createDiv({ cls: "hdd-board-list-item" });
            this.clickable(row, () => this.openSection(h));
            const score = parseScoreMark(h.title);
            row.createSpan({
                cls: "hdd-board-badge" + (score !== null && score >= 5 ? "" : " is-muted"),
                text: score === null ? `H${h.level}` : `★${score}`,
            });
            row.createSpan({ cls: "hdd-board-list-title", text: stripScoreMark(h.title) });
            row.createSpan({ cls: "hdd-board-list-file", text: `H${h.level} · ${fileLabel(h.filePath)}` });
            row.setAttribute("title", `${h.filePath}\n点一下打开这一节`);
        }
        box.createDiv({
            cls: "hdd-board-empty",
            text: r.total > LIST_LIMIT ? `共 ${r.total} 条，显示前 ${LIST_LIMIT} 条` : `共 ${r.total} 条`,
        });
    }

    /** 按当前下钻条件取章节（等级档沿用 H4+ 的合成口径） */
    private drillItems(headings: BoardHeading[]): BoardHeading[] {
        const d = this.drill;
        if (!d) return [];
        if (d.kind === "level") {
            return headings.filter((h) => (d.level >= 4 ? h.level >= 4 : h.level === d.level));
        }
        return headings.filter((h) => {
            const s = parseScoreMark(h.title);
            if (d.kind === "score") return s === d.score;
            if (d.kind === "unscored") return s === null && !isExcludedMark(h.title);
            return s === null && isExcludedMark(h.title);
        });
    }

    /**
     * 条形下钻的结果卡（OD-14 ②）：点「★5」那根条 → 这里列出全部 ★5 章节。
     * 不做「切筛选跳别处」——看板里就地看，看完再点同一根条收起。
     */
    private renderDrillCard(parent: HTMLElement, headings: BoardHeading[]): void {
        const d = this.drill;
        if (!d) return;
        const items = this.drillItems(headings);
        const label =
            d.kind === "score"
                ? `★${d.score} 的章节`
                : d.kind === "unscored"
                  ? "未评分章节"
                  : d.kind === "excluded"
                    ? "标为不相关的章节"
                    : `H${d.level}${d.level >= 4 ? "+" : ""} 的章节`;
        const body = this.card(
            parent,
            `筛选结果：${label}`,
            `${items.length} 条 · 点一条看正文 · 再点同一根条形可收起`,
            "drill"
        );
        if (items.length === 0) {
            body.createDiv({
                cls: "hdd-board-empty",
                text: "这个筛选下没有章节（数据可能刚变，稍后会自动刷新）。",
            });
            const clear = body.createEl("button", { cls: "hdd-board-more", text: "清除筛选" });
            clear.addEventListener("click", () => {
                this.drill = null;
                this.render();
            });
            return;
        }
        const list = body.createDiv({ cls: "hdd-board-list" });
        for (const h of items.slice(0, LIST_LIMIT)) {
            const row = list.createDiv({ cls: "hdd-board-list-item" });
            this.clickable(row, () => void this.togglePreview(row, h));
            const s = parseScoreMark(h.title);
            row.createSpan({
                cls: "hdd-board-badge" + (s === null ? " is-muted" : ""),
                text: s === null ? (isExcludedMark(h.title) ? "×" : "—") : `★${s}`,
            });
            row.createSpan({ cls: "hdd-board-list-title", text: stripScoreMark(h.title) });
            row.createSpan({ cls: "hdd-board-list-file", text: `H${h.level} · ${fileLabel(h.filePath)}` });
            row.setAttribute("title", `${h.filePath}\n点一下看正文`);
            const open = row.createEl("button", {
                text: "↗",
                cls: "hdd-board-open",
                attr: { "aria-label": `打开 ${h.filePath} 的「${stripScoreMark(h.title)}」` },
            });
            open.addEventListener("click", (ev) => {
                ev.stopPropagation();
                this.openSection(h);
            });
        }
        if (items.length > LIST_LIMIT) {
            body.createDiv({
                cls: "hdd-board-empty",
                text: `还有 ${items.length - LIST_LIMIT} 条未显示（共 ${items.length} 条）。`,
            });
        }
        const clear = body.createEl("button", { cls: "hdd-board-more", text: "清除筛选" });
        clear.addEventListener("click", () => {
            this.drill = null;
            this.render();
        });
    }

    private renderUnscoredCard(parent: HTMLElement, stats: BoardStats): void {
        const body = this.card(
            parent,
            "未评分章节",
            `共 ${stats.unscored} 条，展示前 ${Math.min(stats.unscored, LIST_LIMIT)} 条`,
            "unscored"
        );
        if (stats.unscoredList.length === 0) {
            body.createDiv({ cls: "hdd-board-empty", text: "所有章节都已评分。" });
            return;
        }
        const list = body.createDiv({ cls: "hdd-board-list" });
        for (const h of stats.unscoredList.slice(0, LIST_LIMIT)) {
            const row = list.createDiv({ cls: "hdd-board-list-item" });
            this.clickable(row, () => this.openSection(h));
            row.createSpan({ cls: "hdd-board-badge is-muted", text: `H${h.level}` });
            row.createSpan({ cls: "hdd-board-list-title", text: stripScoreMark(h.title) });
            row.createSpan({ cls: "hdd-board-list-file", text: fileLabel(h.filePath) });
            row.setAttribute("title", h.filePath);
        }
    }
}
