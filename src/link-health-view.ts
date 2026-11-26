/**
 * 标题链接健康度（右侧栏视图）。
 *
 * 为什么是「视图」而不是「模态」：用户在处理过程中要反复点条目跳到源笔记核对，
 * 模态一关就没了，回来还得重新扫描、重新翻到上次处理的位置。侧边栏视图常驻，
 * 扫描结果、勾选状态、滚动位置都在，跳转回来接着处理即可。
 *
 * 布局重点（此前模态的最大问题：抓不住重点）：
 *   1. 每条卡片的主体是「旧锚点 → 新标题」，新标题是**要改成什么**，用强调色突出；
 *   2. 源笔记/行号是次要信息（可点，跳过去核对），字号略小、弱化；
 *   3. 状态用彩色徽章分组，先看「可修复 / 需选择 / 未找到」三类；
 *   4. 顶部「状态」下拉可一键筛选（带各类计数），「未找到」项也给出目标笔记标题下拉，避免死胡同。
 *
 * 所有文本用 createEl({text}) 写入，不用 innerHTML。
 */
import { ItemView, WorkspaceLeaf, TFile, MarkdownView, Notice } from "obsidian";
import { HeadingLite } from "./link-health";
import { LinkIssue, ScanResult, scanHeadingLinks, applyLinkFixes } from "./link-health-scan";
import { ConfirmModal } from "./confirm-modal";
import { makeKeyboardActivatable, enableListArrowNav } from "./utils";
import { buildHeaderCard, isHeadCollapsed, setHeadCollapsed } from "./header-card";

export const LINK_HEALTH_VIEW_TYPE = "link-health-view";

type StatusKey = LinkIssue["status"];
type StatusFilter = StatusKey | "all";

interface GroupDef {
    status: StatusKey;
    title: string;
    hint: string;
    /** 能否整组批量勾选（只有「疑似改名」默认可自动修） */
    bulkSelectable: boolean;
}

const GROUPS: GroupDef[] = [
    { status: "renamed", title: "疑似改名", hint: "标题变了，可一键修复", bulkSelectable: true },
    { status: "ambiguous", title: "多个候选", hint: "有多个相似，请选一个", bulkSelectable: false },
    { status: "lost", title: "未找到候选", hint: "目标笔记里没有相近标题", bulkSelectable: false },
];

/** 「未找到候选」手动指认时最多列出的目标标题数（目标笔记可能很大） */
const MAX_MANUAL_OPTIONS = 300;

/** 去掉目录与 .md 后缀，只留可读的文件名 */
function basename(p: string): string {
    const name = p.split("/").pop() ?? p;
    return name.replace(/\.md$/i, "");
}

interface ManualOption {
    value: string;
    label: string;
    heading: string;
}

export class LinkHealthView extends ItemView {
    private plugin: any;
    private result: ScanResult | null = null;
    private scanning = false;
    private filterText = "";
    private statusFilter: StatusFilter = "all";
    /** 用户折叠状态；默认折叠 ambiguous / lost（先露出最有价值的"疑似改名"），筛选态强制展开 */
    private collapsed = new Set<StatusKey>(["ambiguous", "lost"]);
    /** B: 点了"显示全部 N 条"的组（渲染全部，不再截断到 LIMIT） */
    private expandedAll = new Set<StatusKey>();
    /** A: lost 卡点开"手动指认"的条目，按 源文件:行:锚点 唯一 */
    private expandedManual = new Set<string>();
    private searchEl: HTMLInputElement | null = null;
    private applyBtn: HTMLButtonElement | null = null;
    /** 重绘前记录滚动位置，重绘后还原（避免每次勾选都跳回顶部） */
    private scrollTop = 0;

    constructor(leaf: WorkspaceLeaf, plugin: any) {
        super(leaf);
        this.plugin = plugin;
    }

    getViewType(): string {
        return LINK_HEALTH_VIEW_TYPE;
    }

    getDisplayText(): string {
        return "标题链接健康度";
    }

    getIcon(): string {
        return "link-2";
    }

    async onOpen(): Promise<void> {
        enableListArrowNav(this.contentEl);
        this.render();
        this.ensureScanned();
    }

    async onClose(): Promise<void> {
        this.applyBtn = null;
        this.searchEl = null;
    }

    /** 已有扫描结果 → 外部（视图开关）再次打开时不重复扫描，保留勾选与位置 */
    hasResult(): boolean {
        return !!this.result;
    }

    private ensureScanned(): void {
        if (!this.result && !this.scanning) void this.scan();
    }

    /** 重新扫描全库（命令入口每次都会触发，保证数据最新） */
    async scan(): Promise<void> {
        if (this.scanning) return;
        this.scanning = true;
        this.render();
        // 先让「正在扫描…」绘制出来，再跑同步扫描，避免大库瞬间看起来卡死
        await new Promise((r) => setTimeout(r, 0));
        try {
            this.result = scanHeadingLinks(this.app, this.plugin?.settings?.similarityThreshold);
        } catch (e) {
            console.error("[link-health] 扫描失败:", e);
            new Notice("标题链接健康度扫描失败，详情见控制台。");
        }
        this.scanning = false;
        this.render();
    }

    // ============================================================
    // 渲染
    // ============================================================

    private render(): void {
        const root = this.contentEl;
        // 记下当前滚动位置，重绘后还原（滚动发生在整个视图上，工具栏/底栏是 sticky 的）
        this.scrollTop = root.scrollTop;

        root.empty();
        root.addClass("lh-root");

        this.renderToolbar(root);

        const body = root.createDiv({ cls: "lh-body" });

        if (this.scanning && !this.result) {
            body.createDiv({ cls: "lh-hint", text: "正在扫描全库标题链接…" });
            root.scrollTop = this.scrollTop;
            return;
        }
        if (!this.result) {
            body.createDiv({
                cls: "lh-hint",
                text: "尚未扫描。点上方「重新扫描」，检测全库 [[笔记#标题]] 链接是否还能对上目标标题。",
            });
            root.scrollTop = this.scrollTop;
            return;
        }

        if (this.result.issues.length === 0) {
            body.createDiv({
                cls: "lh-clean",
                text: "✓ 所有带标题的链接都能对上目标笔记的标题。",
            });
            this.renderFooter(root);
            root.scrollTop = this.scrollTop;
            return;
        }

        const issues = this.visibleIssues();
        if (issues.length === 0) {
            body.createDiv({ cls: "lh-hint", text: "没有符合当前筛选的问题项。" });
            this.renderFooter(root);
            root.scrollTop = 0;
            return;
        }

        for (const g of GROUPS) {
            const items = issues.filter((i) => i.status === g.status);
            if (items.length === 0) continue;
            this.renderGroup(body, g, items);
        }

        root.scrollTop = this.scrollTop;
        this.renderFooter(root);
    }

    /**
     * 头部「人话说明 + 三条规则」（2026-11-15 OD-10 ②③）。
     *
     * 用户原话：「这个视图是干什么的我看不懂，我没法审查」。所以这里不解释算法，
     * 只回答两个问题：它查什么、它凭什么叫「疑似改名 / 多个候选 / 完全丢失」。
     * 三条规则压成一行 chip，点 hover 才展开细节，不再堆三行正文。
     */
    private buildExplain(parent: HTMLElement): void {
        const box = parent.createDiv({ cls: "lh-explain" });
        box.createDiv({
            cls: "lh-desc",
            text: "查全库 [[笔记#标题]] 里的标题锚点还能不能对上目标笔记的真实标题。只读，不改任何笔记。",
        });
        const rules = box.createDiv({ cls: "lh-explain-rules" });
        const rule = (label: string, tip: string): void => {
            const chip = rules.createSpan({ cls: "lh-rule", text: label });
            chip.setAttribute("aria-label", tip);
            chip.setAttribute("title", tip);
        };
        rule(
            "改标点后唯一 → 疑似改名",
            "去掉标点 / 全半角 / 空白 / 大小写后整篇只有 1 个标题对得上，且相似度 ≥ 92%、长度差 ≤ 1.6 倍 → 判定为改名，可一键批量修"
        );
        rule(
            "多个或不够自信 → 多个候选",
            "同名标题重复、有多个都挺像、相似度没到 92%、或长度差超过 1.6 倍 → 一律交你指定，插件不替你决定"
        );
        rule(
            "一个都不像 → 完全丢失",
            "目标笔记里没有相似度 ≥ 85% 的标题；锚点短于 4 字时不做模糊匹配（短串必然误配），也归到这里"
        );
    }

    private renderToolbar(root: HTMLElement): void {
        // ===== 头部（2026-11-02 头部卡片化）=====
        // 原来是「扫描摘要 + 重新扫描 + 一句说明 + 状态下拉 + 筛选框」平铺四五段，
        // 没标题、没边界、也收不起来。现在：卡头 = 标题 + 扫描摘要 + 重新扫描 + 收起；
        // 卡体 = 用途说明 + 状态筛选 + 筛选框。
        const bar = document.createElement("div");
        bar.className = "lh-headbody-inner";

        // 一句话说明这视图是干什么的（用户原话：打开不知道这是什么）
        this.buildExplain(bar);

        const res = this.result;
        if (res && res.issues.length > 0) {
            // 状态筛选（v2.0.76）：原先是 4 个带计数的胶囊，手机上必折成两行、还占掉半屏。
            // 收成一个下拉后一行放得下，计数仍写在选项里（「疑似改名（3）」），信息不丢。
            const statusRow = bar.createDiv({ cls: "lh-status-row" });
            statusRow.createEl("label", { cls: "lh-status-label", text: "状态" });
            const statusSel = statusRow.createEl("select", {
                // 必须带 `dropdown`：箭头图标来自 app.css 的 .dropdown 背景图
                cls: "dropdown lh-status-select",
                attr: { "aria-label": "按状态筛选" },
            }) as HTMLSelectElement;
            const entries: Array<[StatusFilter, string, number]> = [
                ["all", "全部", res.issues.length],
            ];
            for (const g of GROUPS) {
                entries.push([
                    g.status,
                    g.title,
                    res.issues.filter((i) => i.status === g.status).length,
                ]);
            }
            for (const [value, label, n] of entries) {
                statusSel.createEl("option", { text: `${label}（${n}）`, value });
            }
            statusSel.value = this.statusFilter;
            statusSel.addEventListener("change", () => {
                this.statusFilter = statusSel.value as StatusFilter;
                this.scrollTop = 0;
                this.render();
            });

            const search = bar.createEl("input", {
                cls: "lh-filter",
                type: "text",
                placeholder: "筛选：笔记名 / 锚点 / 新标题…",
            }) as HTMLInputElement;
            search.value = this.filterText;
            this.searchEl = search;
            search.addEventListener("input", () => {
                this.filterText = search.value.trim().toLowerCase();
                this.render();
                // 重绘会重建搜索框 → 把焦点与光标还回去
                const el = this.searchEl;
                if (el) {
                    el.focus();
                    el.setSelectionRange(el.value.length, el.value.length);
                }
            });
        }

        const summaryText = res
            ? `扫描 ${res.fileCount} 篇 · 锚点 ${res.anchorLinkCount} 条 · 问题 ${res.issues.length} 个`
            : this.scanning
                ? "正在扫描…"
                : "尚未扫描";

        buildHeaderCard(root, {
            cls: "lh-headcard",
            icon: "link",
            title: "链接健康",
            summary: {
                text: summaryText,
                title: "检查全库 [[笔记#标题]] 链接是否还能对上目标笔记的真实标题",
            },
            buttons: [
                {
                    label: this.scanning ? "扫描中…" : "重新扫描",
                    icon: "refresh-cw",
                    disabled: this.scanning,
                    title: "重新扫描全库锚点链接",
                    onClick: () => void this.scan(),
                },
            ],
            collapsed: isHeadCollapsed(this.plugin, "linkHealth"),
            onToggleCollapsed: (c) => setHeadCollapsed(this.plugin, "linkHealth", c),
            bodyCls: "lh-headbody",
            buildBody: (b) => {
                while (bar.firstChild) b.appendChild(bar.firstChild);
            },
        });
    }

    /** 每组默认最多先渲染这么多条，超出给"显示全部 N 条"按钮（规范：长列表要节流） */
    private static readonly GROUP_LIMIT = 20;

    private renderGroup(parent: HTMLElement, g: GroupDef, items: LinkIssue[]): void {
        // 筛选态下强制展开：否则点了某状态 chip 却看不到对应组，反直觉
        const forcedOpen = this.statusFilter !== "all";
        const collapsed = this.collapsed.has(g.status);
        const isCollapsed = collapsed && !forcedOpen;
        const sec = parent.createDiv({ cls: `lh-group is-${g.status}` });

        const head = sec.createDiv({ cls: "lh-group-head" });
        makeKeyboardActivatable(head, `${isCollapsed ? "展开" : "折叠"}「${g.title}」`);
        head.addEventListener("click", () => {
            if (forcedOpen) return;
            if (collapsed) this.collapsed.delete(g.status);
            else this.collapsed.add(g.status);
            this.render();
        });

        head.createSpan({ cls: "lh-caret", text: isCollapsed ? "▸" : "▾" });
        head.createSpan({ cls: `lh-group-title is-${g.status}`, text: g.title });
        head.createSpan({ cls: "lh-group-hint", text: g.hint });
        head.createSpan({ cls: "lh-group-count", text: String(items.length) });

        if (g.bulkSelectable) {
            const allOn = items.every((i) => !!i.chosen);
            const bulk = head.createEl("button", {
                cls: "lh-group-bulk",
                text: allOn ? "全不选" : "全选修复",
            });
            bulk.addEventListener("click", (e) => {
                e.stopPropagation();
                for (const i of items) {
                    i.chosen = allOn ? null : (i.candidates[0]?.heading ?? null);
                }
                this.render();
            });
        }

        if (isCollapsed) return;

        const list = sec.createDiv({ cls: "lh-group-body" });
        const showAll = this.expandedAll.has(g.status) || forcedOpen;
        const shown = showAll ? items : items.slice(0, LinkHealthView.GROUP_LIMIT);
        for (const it of shown) this.renderCard(list, it);

        if (!showAll && items.length > LinkHealthView.GROUP_LIMIT) {
            const more = list.createEl("button", {
                cls: "lh-more",
                text: `显示全部 ${items.length} 条`,
            });
            more.addEventListener("click", () => {
                this.expandedAll.add(g.status);
                this.render();
            });
        }
    }

    /**
     * 渲染一条问题卡片。
     *
     * 视觉分工（本次打磨的重点）：状态色**只出现在分组头**，卡片本身保持中性。
     * 原先同一个状态被上色 5 遍——徽章、卡片左边框、分组标题、分组左边框、统计 chip，
     * 一整屏看下来满眼红黄绿，正是"眼花缭乱、视觉压力大"的来源。
     * 卡片内只留"新标题"一个强调色：它是唯一需要用户做决定的东西。
     */
    private renderCard(parent: HTMLElement, issue: LinkIssue): void {
        const card = parent.createDiv({ cls: `lh-card is-${issue.status}` });
        // 悬停看完整链接原文（正文里太长，不占用卡片空间）
        card.title = issue.original;

        // —— 头部：源位置（可点跳转）+ 操作控件 ——
        const head = card.createDiv({ cls: "lh-card-head" });

        // 源位置：纯文本 + 键盘可达（不再是大灰条 <button>，主题是灰条观感的主因）
        const loc = head.createDiv({ cls: "lh-loc" });
        loc.title = `打开源笔记并定位到第 ${issue.line + 1} 行：${issue.sourcePath}`;
        loc.createSpan({ cls: "lh-loc-name", text: basename(issue.sourcePath) });
        loc.createSpan({ cls: "lh-loc-line", text: `· 第 ${issue.line + 1} 行` });
        makeKeyboardActivatable(loc, `打开 ${basename(issue.sourcePath)} 第 ${issue.line + 1} 行`);
        loc.addEventListener("click", () => {
            void this.jumpToLine(issue.sourcePath, issue.line);
        });

        this.renderControl(head, issue);

        // 防御性兜底：扫描已跳过收藏备份文件（isBookmarkBackupCache），正常不会走到这里；
        // 万一未来扫描口径放开（如允许扫备份），这条标记仍能把备份断链和普通断链区分开。
        if (issue.sourcePath === this.plugin?.settings?.bookmarkBackupPath) {
            head.createSpan({ cls: "lh-backup-badge", text: "📑 来自收藏备份" });
        }

        // —— 主体：旧锚点 / 新标题，竖排两行，各自带真实小标签（不再用 ::before 塞字）——
        const body = card.createDiv({ cls: "lh-card-body" });
        const oldRow = body.createDiv({ cls: "lh-row" });
        oldRow.createSpan({ cls: "lh-tag", text: "旧" });
        oldRow.createSpan({
            cls: "lh-old",
            text: issue.anchor,
            attr: { title: "当前链接里的标题锚点" },
        });

        if (issue.status === "lost") {
            const newRow = body.createDiv({ cls: "lh-row" });
            newRow.createSpan({ cls: "lh-tag", text: "新" });
            newRow.createSpan({ cls: "lh-new is-none", text: "未找到相近标题" });
        } else {
            const cand = issue.candidates[0];
            const newRow = body.createDiv({ cls: "lh-row" });
            newRow.createSpan({ cls: "lh-tag", text: "新" });
            const newEl = newRow.createDiv({ cls: "lh-new", text: cand?.heading ?? "(未知)" });
            if (cand) {
                makeKeyboardActivatable(newEl, `跳转到新标题 ${cand.heading}`);
                newEl.title = `点击跳转到目标笔记的该标题（${basename(issue.targetPath)}）`;
                newEl.addEventListener("click", () => {
                    void this.jumpToLine(issue.targetPath, cand.line);
                });
            }
        }

        // —— 判据行（OD-10 ②）：告诉他"为什么被归到这一类"，可自己复核 ——
        const why = card.createDiv({ cls: "lh-reason" });
        why.createSpan({ cls: "lh-reason-tag", text: "判据" });
        why.createSpan({ cls: "lh-reason-text", text: issue.reason || "（旧缓存，重新扫描后可见判据）" });
    }

    /** 每条的操作控件：
     *  - 疑似改名：勾选框（默认已勾）；
     *  - 多个候选 / 未找到：下拉选新标题；未找到默认收起，点"手动指认"才展开（A）。 */
    private renderControl(parent: HTMLElement, issue: LinkIssue): void {
        if (issue.status === "renamed") {
            const label = parent.createEl("label", { cls: "lh-check" });
            const cb = label.createEl("input", { type: "checkbox" }) as HTMLInputElement;
            cb.checked = !!issue.chosen;
            label.createSpan({ cls: "lh-check-text", text: "修复" });
            cb.addEventListener("change", () => {
                issue.chosen = cb.checked ? (issue.candidates[0]?.heading ?? null) : null;
                this.refreshApplyLabel();
            });
            return;
        }

        const opts = this.optionsFor(issue);
        // 未找到候选：下拉默认收起，避免 147 个下拉刷屏；点开才加载
        const key = `${issue.sourcePath}:${issue.line}:${issue.anchor}`;
        if (issue.status === "lost" && !this.expandedManual.has(key)) {
            const btn = parent.createEl("button", {
                cls: "lh-manual",
                text: "手动指认目标标题 ▸",
            });
            btn.addEventListener("click", () => {
                this.expandedManual.add(key);
                this.render();
            });
            return;
        }

        const select = parent.createEl("select", { cls: "lh-select dropdown" }) as HTMLSelectElement;
        select.createEl("option", { value: "", text: "不修复（保持原样）" });
        for (const o of opts) {
            select.createEl("option", { value: o.value, text: o.label });
        }
        select.value = "";
        select.setAttribute("aria-label", "选择一个新标题");
        select.addEventListener("change", () => {
            const idx = select.value;
            issue.chosen = idx === "" ? null : (opts[Number(idx)]?.heading ?? null);
            this.refreshApplyLabel();
        });
    }

    private optionsFor(issue: LinkIssue): ManualOption[] {
        if (issue.status === "ambiguous") {
            return issue.candidates.map((c, idx) => ({
                value: String(idx),
                label: `${"#".repeat(Math.min(c.level, 6))} ${c.heading}`,
                heading: c.heading,
            }));
        }
        // lost：目标笔记里一个相近的都没有 → 列出它的全部标题供手动指认
        return this.targetHeadings(issue.targetPath)
            .slice(0, MAX_MANUAL_OPTIONS)
            .map((h, idx) => ({
                value: String(idx),
                label: `${"#".repeat(Math.min(h.level, 6))} ${h.heading}`,
                heading: h.heading,
            }));
    }

    private targetHeadings(path: string): HeadingLite[] {
        const f = this.app.vault.getAbstractFileByPath(path);
        if (!(f instanceof TFile)) return [];
        return (this.app.metadataCache.getFileCache(f)?.headings ?? []).map((h) => ({
            heading: h.heading,
            level: h.level,
            line: h.position.start.line,
        }));
    }

    private renderFooter(root: HTMLElement): void {
        if (!this.result) return;
        const bar = root.createDiv({ cls: "lh-footer" });
        const btn = bar.createEl("button", { cls: "lh-apply mod-cta" });
        this.applyBtn = btn;
        btn.addEventListener("click", () => this.requestApply());
        bar.createSpan({
            cls: "lh-footer-hint",
            text: "只改标题文字，路径和别名不受影响",
        });
        this.refreshApplyLabel();
    }

    // ============================================================
    // 数据 / 动作
    // ============================================================

    private visibleIssues(): LinkIssue[] {
        if (!this.result) return [];
        const q = this.filterText;
        return this.result.issues.filter((i) => {
            if (this.statusFilter !== "all" && i.status !== this.statusFilter) return false;
            if (!q) return true;
            const hay = `${i.sourcePath}\n${i.anchor}\n${i.targetPath}\n${i.candidates
                .map((c) => c.heading)
                .join("\n")}`.toLowerCase();
            return hay.includes(q);
        });
    }

    private fixableCount(): number {
        return this.result ? this.result.issues.filter((i) => !!i.chosen).length : 0;
    }

    private refreshApplyLabel(): void {
        if (!this.applyBtn) return;
        const n = this.fixableCount();
        this.applyBtn.textContent = `应用修复 (${n})`;
        this.applyBtn.disabled = n === 0;
    }

    private requestApply(): void {
        const n = this.fixableCount();
        if (n === 0) {
            new Notice("没有勾选任何要修复的链接。");
            return;
        }
        new ConfirmModal(
            this.app,
            "应用链接修复",
            `将修改笔记正文，把 ${n} 条链接的标题锚点替换为新的标题文字。\n` +
                "只替换 `#` 后面的标题部分，不会改动文件路径、别名和嵌入标记。",
            `修复 ${n} 条`,
            false,
            () => void this.doApply()
        ).open();
    }

    private async doApply(): Promise<void> {
        try {
            const { files, count } = await applyLinkFixes(this.app, this.result?.issues ?? []);
            new Notice(`已修复 ${count} 处链接，涉及 ${files} 篇笔记。`);
            // 修复后立即重扫，问题项随之消失，避免"改完了列表还留着"
            await this.scan();
        } catch (e) {
            console.error("[link-health] 应用修复失败:", e);
            new Notice("应用链接修复失败，详情见控制台。");
        }
    }

    /**
     * 跳到某篇笔记的指定行。
     * ⚠️ 不能用 `getLeaf(false)` / `getMostRecentLeaf()`：焦点在侧边栏时它会返回本视图叶子，
     * openFile 会把面板自己替换掉。先找「已在显示该文件的 markdown 叶子」，找不到才新建标签页。
     */
    private async jumpToLine(filePath: string, line: number): Promise<void> {
        try {
            const file = this.app.vault.getAbstractFileByPath(filePath);
            if (!(file instanceof TFile)) {
                new Notice(`未找到笔记：${filePath}`);
                return;
            }

            let leaf = this.app.workspace
                .getLeavesOfType("markdown")
                .find((l) => (l.view as MarkdownView).file?.path === filePath);
            if (!leaf) {
                leaf = this.app.workspace.getLeaf(true);
                await leaf.openFile(file);
            }
            this.app.workspace.setActiveLeaf(leaf, { focus: true });

            const view = leaf.view as MarkdownView;
            if (view?.editor) {
                view.editor.setCursor({ line, ch: 0 });
                view.editor.scrollIntoView({ from: { line, ch: 0 }, to: { line, ch: 0 } }, true);
            }
        } catch (e) {
            console.warn("[link-health] 跳转失败:", e);
        }
    }
}
