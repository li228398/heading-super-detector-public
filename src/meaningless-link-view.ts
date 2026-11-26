/**
 * 无意义链接体检（右侧栏视图）。
 *
 * 为什么单独一个视图而不是塞进「标题链接健康度」：
 * - 两类问题扫描口径、修复动作、撤销需求都不同（一个改锚点、一个去链接语法）；
 * - link-health 已被大量使用且经过验证，混进来任何字段改动都有连带风险。
 * 但入口不新增第二个"体检"概念：本视图头部有一颗按钮跳去「标题链接健康度」。
 *
 * 交互设计（针对用户原话「一个个去弄很麻烦」）：
 * - 死链 / 页码引用**默认全勾**，进来直接点「应用修复」就是批量；
 * - 但应用前弹**预览**（改 N 处 / M 篇 + 前 5 条前后对照），不盲改；
 * - 改前自动整篇备份，底部常驻「撤销上一批」。
 *
 * 复用 link-health 的 `lh-*` 样式类（同一套卡片/分组骨架），只补 `ml-*` 少量差异。
 */
import { ItemView, WorkspaceLeaf, TFile, MarkdownView, Modal, Notice, Setting } from "obsidian";
import { App } from "obsidian";
import { KIND_META, MeaningKind, MlIssue, isHarmlessKind } from "./meaningless-links";
import { MlIgnoreStore, mlIgnoreKey } from "./meaningless-link-ignores";
import {
    MlScanResult,
    BackupIndex,
    applyMeaninglessFixes,
    listBackups,
    scanMeaninglessLinks,
    undoBatch,
} from "./meaningless-links-scan";
import { ConfirmModal } from "./confirm-modal";
import { makeKeyboardActivatable, enableListArrowNav } from "./utils";
import { buildHeaderCard, isHeadCollapsed, setHeadCollapsed } from "./header-card";

export const MEANINGLESS_LINK_VIEW_TYPE = "meaningless-link-view";

/** 分组顺序：先最能批量清的，再需要人判断的；[[wiki]] 断链放最后（只列不修） */
const ORDER: MeaningKind[] = ["deadlink", "pageref", "suspect", "emptylabel", "wikilink"];

const GROUP_LIMIT = 20;
/** 预览里最多列几条前后对照 */
const PREVIEW_LINES = 5;

function basename(p: string): string {
    const name = p.split("/").pop() ?? p;
    return name.replace(/\.md$/i, "");
}

const keyOf = (i: MlIssue): string => `${i.path}:${i.start}`;

/** 应用前的预览确认：把"改什么、改几处、能不能撤"讲清楚 */
class ApplyPreviewModal extends Modal {
    constructor(
        app: App,
        private items: MlIssue[],
        private fileCount: number,
        private onConfirm: () => void
    ) {
        super(app);
    }

    onOpen(): void {
        const { contentEl, titleEl } = this;
        this.modalEl.addClass("hd-modal-root");
        titleEl.setText("应用修复预览");
        contentEl.createEl("p", {
            text: `将改写 ${this.items.length} 处链接，涉及 ${this.fileCount} 篇笔记。`,
        });

        const samples = this.items.slice(0, PREVIEW_LINES);
        const box = contentEl.createDiv({ cls: "ml-preview" });
        for (const s of samples) {
            const row = box.createDiv({ cls: "ml-preview-row" });
            row.createDiv({ cls: "ml-preview-before", text: s.original });
            row.createDiv({ cls: "ml-preview-after", text: `→ ${s.suggestion ?? ""}` });
        }
        if (this.items.length > samples.length) {
            box.createDiv({
                cls: "ml-preview-more",
                text: `……另有 ${this.items.length - samples.length} 处同类型改动`,
            });
        }

        contentEl.createEl("p", {
            cls: "ml-preview-note",
            text: "改前会把每篇笔记原样备份到插件目录，可用底部「撤销上一批」整批还原。",
        });

        new Setting(contentEl)
            .addButton((btn) => {
                btn.setButtonText(`修复 ${this.items.length} 处`);
                btn.buttonEl.addClass("mod-cta");
                btn.onClick(() => {
                    this.close();
                    this.onConfirm();
                });
            })
            .addButton((btn) => {
                btn.setButtonText("取消");
                btn.onClick(() => this.close());
            });
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

export class MeaninglessLinkView extends ItemView {
    private plugin: any;
    private result: MlScanResult | null = null;
    private scanning = false;
    private applying = false;
    private chosen = new Set<string>();
    private collapsed = new Set<MeaningKind>(["suspect", "emptylabel"]);
    private expandedAll = new Set<MeaningKind>();
    private filterText = "";
    private scrollTop = 0;
    private searchEl: HTMLInputElement | null = null;
    private applyBtn: HTMLButtonElement | null = null;
    private undoBtn: HTMLButtonElement | null = null;
    private backups: BackupIndex[] = [];
    /** 忽略清单（2026-11-15 OD-11）：用户手工豁免的条目，跨会话保留 */
    private ignores: MlIgnoreStore | null = null;
    /** 是否显示「无害项」（页码引用等，默认不列） */
    private showHarmless = false;

    constructor(leaf: WorkspaceLeaf, plugin: any) {
        super(leaf);
        this.plugin = plugin;
    }

    getViewType(): string {
        return MEANINGLESS_LINK_VIEW_TYPE;
    }

    getDisplayText(): string {
        return "无意义链接体检";
    }

    getIcon(): string {
        return "unlink";
    }

    async onOpen(): Promise<void> {
        enableListArrowNav(this.contentEl);
        // 忽略清单是用户资产（他手工判断过哪些条目可以不管），先读回来再渲染
        try {
            this.ignores = new MlIgnoreStore(this.app, this.plugin.manifest);
            await this.ignores.load();
        } catch (e) {
            console.error("[meaningless-links] 忽略清单初始化失败:", e);
            this.ignores = null;
        }
        this.render();
        void this.refreshBackups();
        if (!this.result && !this.scanning) void this.scan();
    }

    async onClose(): Promise<void> {
        this.applyBtn = null;
        this.undoBtn = null;
        this.searchEl = null;
    }

    hasResult(): boolean {
        return !!this.result;
    }

    private get pluginId(): string {
        return this.plugin?.manifest?.id ?? "heading-duplicate-detector";
    }

    async scan(): Promise<void> {
        if (this.scanning) return;
        this.scanning = true;
        this.render();
        await new Promise((r) => setTimeout(r, 0));
        try {
            const res = await scanMeaninglessLinks(this.app);
            this.result = res;
            // 扫描后重设默认勾选：可批量的类型全勾，需要人判断的不勾。
            // 2026-11-15 OD-11：**无害项（页码引用）不默认勾** —— 旧口径把它们也默认勾上，
            // 用户一点「应用修复」就会把摘录里成百上千处 [15](P.159) 全改写。
            this.chosen.clear();
            for (const i of res.issues) {
                if (i.suggestion !== null && !isHarmlessKind(i.kind)) this.chosen.add(keyOf(i));
            }
        } catch (e) {
            console.error("[meaningless-links] 扫描失败:", e);
            new Notice("无意义链接扫描失败，详情见控制台。");
        }
        this.scanning = false;
        this.render();
        void this.refreshBackups();
    }

    private async refreshBackups(): Promise<void> {
        try {
            this.backups = await listBackups(this.app, this.pluginId);
        } catch {
            this.backups = [];
        }
        this.refreshFooter();
    }

    // ============================================================
    // 渲染
    // ============================================================

    private render(): void {
        const root = this.contentEl;
        this.scrollTop = root.scrollTop;
        root.empty();
        root.addClass("lh-root");
        root.addClass("ml-root");

        const body = root.createDiv({ cls: "lh-body" });

        if (this.scanning && !this.result) {
            this.renderHeader(root, "正在扫描…");
            body.createDiv({ cls: "lh-hint", text: "正在扫描全库链接…" });
            root.scrollTop = this.scrollTop;
            return;
        }
        if (!this.result) {
            this.renderHeader(root, "尚未扫描");
            body.createDiv({
                cls: "lh-hint",
                text: "点上方「重新扫描」，检查全库 [文字](目标) 里有没有死链（javascript: 等）与页码引用。",
            });
            root.scrollTop = this.scrollTop;
            return;
        }

        const res = this.result;
        // 2026-11-15 OD-11：口径拆成「需修 / 无害 / 已忽略」三个数。
        // 旧版把所有类型糊成一个「问题 N 个」，摘录里的页码引用会把真实问题淹掉。
        const live = res.issues.filter((i) => !this.isIgnored(i));
        const harmless = live.filter((i) => isHarmlessKind(i.kind)).length;
        const needFix = live.length - harmless;
        const ignoredCount = res.issues.length - live.length;
        const summaryParts = [`扫描 ${res.fileCount} 篇`, `需修 ${needFix}`, `无害 ${harmless}`];
        if (ignoredCount > 0) summaryParts.push(`已忽略 ${ignoredCount}`);
        summaryParts.push(`用时 ${(res.ms / 1000).toFixed(1)}s`);
        this.renderHeader(root, summaryParts.join(" · "));

        const visibleKinds = ORDER.filter((k) => this.showHarmless || !isHarmlessKind(k));
        const hasVisible = visibleKinds.some((k) => this.visibleIssues(k).length > 0);
        if (!hasVisible) {
            body.createDiv({
                cls: "lh-clean",
                text:
                    needFix === 0
                        ? `✓ 没有需要修的链接${
                              harmless > 0
                                  ? `（另有 ${harmless} 处页码等无害项，可在「⋯」里打开显示）`
                                  : ""
                          }。`
                        : "当前筛选条件下没有条目。",
            });
            this.renderFooter(root);
            root.scrollTop = this.scrollTop;
            return;
        }

        for (const kind of visibleKinds) {
            const items = this.visibleIssues(kind);
            if (items.length === 0) continue;
            this.renderGroup(body, kind, items);
        }

        root.scrollTop = this.scrollTop;
        this.renderFooter(root);
    }

    private renderHeader(root: HTMLElement, summary: string): void {
        const bar = document.createElement("div");
        bar.className = "lh-headbody-inner";

        const desc = bar.createDiv({ cls: "lh-desc" });
        desc.setText(
            "检查 [文字](目标) 里目标无效的链接。页码 / 卷次引用多为摘录时复制残留，默认算「无害项」、不计入需修。"
        );

        if (this.result && this.result.issues.length > 0) {
            const row = bar.createDiv({ cls: "lh-status-row" });
            const search = row.createEl("input", {
                cls: "lh-filter",
                type: "text",
                placeholder: "筛选：笔记名 / 链接文字 / 目标…",
            }) as HTMLInputElement;
            search.value = this.filterText;
            this.searchEl = search;
            search.addEventListener("input", () => {
                this.filterText = search.value.trim().toLowerCase();
                this.render();
                const el = this.searchEl;
                if (el) {
                    el.focus();
                    el.setSelectionRange(el.value.length, el.value.length);
                }
            });
        }

        buildHeaderCard(root, {
            cls: "lh-headcard",
            icon: "unlink",
            title: "无意义链接",
            summary: { text: summary, title: "死链 / 页码引用 / 空文字链接体检" },
            buttons: [
                {
                    label: this.scanning ? "扫描中…" : "重新扫描",
                    icon: "refresh-cw",
                    disabled: this.scanning,
                    title: "重新扫描全库链接",
                    onClick: () => void this.scan(),
                },
                {
                    label: "标题锚点",
                    icon: "link-2",
                    title: "打开「标题链接健康度」（[[笔记#标题]] 锚点体检）",
                    onClick: () => void this.plugin?.activateLinkHealthView?.(),
                },
            ],
            more: [
                {
                    label: "显示页码等无害项",
                    checked: this.showHarmless,
                    group: "显示",
                    onClick: () => {
                        this.showHarmless = !this.showHarmless;
                        this.render();
                    },
                },
                {
                    label: `管理已忽略（${this.ignores?.size ?? 0}）`,
                    group: "忽略",
                    onClick: () => this.openIgnoreManager(),
                },
            ],
            collapsed: isHeadCollapsed(this.plugin, "meaninglessLink"),
            onToggleCollapsed: (c) => setHeadCollapsed(this.plugin, "meaninglessLink", c),
            bodyCls: "lh-headbody",
            buildBody: (b) => {
                while (bar.firstChild) b.appendChild(bar.firstChild);
            },
        });
    }

    private renderGroup(parent: HTMLElement, kind: MeaningKind, items: MlIssue[]): void {
        const meta = KIND_META[kind];
        const collapsed = this.collapsed.has(kind);
        const sec = parent.createDiv({ cls: `lh-group is-${kind}` });

        const head = sec.createDiv({ cls: "lh-group-head" });
        makeKeyboardActivatable(head, `${collapsed ? "展开" : "折叠"}「${meta.title}」`);
        head.addEventListener("click", () => {
            if (collapsed) this.collapsed.delete(kind);
            else this.collapsed.add(kind);
            this.render();
        });
        head.createSpan({ cls: "lh-caret", text: collapsed ? "▸" : "▾" });
        head.createSpan({ cls: `lh-group-title is-${kind}`, text: meta.title });
        head.createSpan({ cls: "lh-group-hint", text: meta.hint });
        head.createSpan({ cls: "lh-group-count", text: String(items.length) });

        if (meta.bulk) {
            const allOn = items.every((i) => this.chosen.has(keyOf(i)));
            const bulk = head.createEl("button", {
                cls: "lh-group-bulk",
                text: allOn ? "全不选" : "全选",
            });
            bulk.addEventListener("click", (e) => {
                e.stopPropagation();
                for (const i of items) {
                    if (allOn) this.chosen.delete(keyOf(i));
                    else if (i.suggestion !== null) this.chosen.add(keyOf(i));
                }
                this.render();
            });
        }

        if (collapsed) return;

        const list = sec.createDiv({ cls: "lh-group-body" });
        const showAll = this.expandedAll.has(kind);
        const shown = showAll ? items : items.slice(0, GROUP_LIMIT);
        for (const it of shown) this.renderCard(list, it, meta.bulk);

        if (!showAll && items.length > GROUP_LIMIT) {
            const more = list.createEl("button", {
                cls: "lh-more",
                text: `显示全部 ${items.length} 条`,
            });
            more.addEventListener("click", () => {
                this.expandedAll.add(kind);
                this.render();
            });
        }
    }

    private renderCard(parent: HTMLElement, issue: MlIssue, bulk: boolean): void {
        const card = parent.createDiv({ cls: `lh-card is-${issue.kind}` });
        card.title = issue.reason;

        const head = card.createDiv({ cls: "lh-card-head" });
        const loc = head.createDiv({ cls: "lh-loc" });
        // [[wiki]] 断链来自 metadataCache，没有位置信息 → 行号 -1，只做"打开笔记"
        const hasLine = issue.line >= 0;
        loc.title = hasLine
            ? `打开 ${issue.path} 第 ${issue.line + 1} 行`
            : `打开 ${issue.path}`;
        loc.createSpan({ cls: "lh-loc-name", text: basename(issue.path) });
        if (hasLine) loc.createSpan({ cls: "lh-loc-line", text: `· 第 ${issue.line + 1} 行` });
        makeKeyboardActivatable(
            loc,
            hasLine ? `打开 ${basename(issue.path)} 第 ${issue.line + 1} 行` : `打开 ${basename(issue.path)}`
        );
        loc.addEventListener("click", () => void this.jumpToLine(issue.path, issue.line));

        if (issue.suggestion !== null) {
            const label = head.createEl("label", { cls: "lh-check" });
            const cb = label.createEl("input", { type: "checkbox" }) as HTMLInputElement;
            cb.checked = this.chosen.has(keyOf(issue));
            label.createSpan({ cls: "lh-check-text", text: "修复" });
            cb.addEventListener("change", () => {
                if (cb.checked) this.chosen.add(keyOf(issue));
                else this.chosen.delete(keyOf(issue));
                this.refreshFooter();
            });
        } else if (bulk) {
            head.createSpan({ cls: "lh-group-hint", text: "需人工" });
        }

        // 忽略（2026-11-15 OD-11）：批量清不掉的误报、或"这处我认了"的条目，点一下不再出现。
        // 键含原文片段 —— 同一行换了一条链接不会连坐。
        const skip = head.createEl("button", { cls: "lh-card-ignore", text: "忽略" });
        skip.title = "不再提示这一处（可撤销：头部「⋯ → 管理已忽略」）";
        skip.addEventListener("click", (e) => {
            e.stopPropagation();
            this.ignores?.add(issue.path, issue.line, issue.original);
            this.chosen.delete(keyOf(issue));
            this.render();
        });

        const body = card.createDiv({ cls: "lh-card-body" });

        const nowRow = body.createDiv({ cls: "lh-row" });
        nowRow.createSpan({ cls: "lh-tag", text: "现在" });
        nowRow.createSpan({ cls: "lh-old", text: issue.original, attr: { title: issue.original } });

        const nextRow = body.createDiv({ cls: "lh-row" });
        nextRow.createSpan({ cls: "lh-tag", text: "改成" });
        if (issue.suggestion !== null) {
            nextRow.createSpan({ cls: "lh-new", text: issue.suggestion });
        } else {
            nextRow.createSpan({
                cls: "lh-new is-none",
                text: issue.kind === "emptylabel" ? "需要人工补文字" : "需要人工判断目标",
            });
        }
    }

    /** 忽略清单管理：列出已忽略的条目，逐条撤销（2026-11-15 OD-11） */
    private openIgnoreManager(): void {
        const store = this.ignores;
        if (!store) {
            new Notice("忽略清单尚未就绪，请重新打开本视图");
            return;
        }
        new MlIgnoreManagerModal(this.app, store, () => this.render()).open();
    }

    private renderFooter(root: HTMLElement): void {
        const bar = root.createDiv({ cls: "lh-footer" });
        const apply = bar.createEl("button", { cls: "lh-apply mod-cta" });
        this.applyBtn = apply;
        apply.addEventListener("click", () => this.requestApply());

        const undo = bar.createEl("button", { cls: "ml-undo", text: "撤销上一批" });
        this.undoBtn = undo;
        undo.addEventListener("click", () => this.requestUndo());

        bar.createSpan({
            cls: "lh-footer-hint",
            text: "改前自动备份，可整批撤销",
        });
        this.refreshFooter();
    }

    // ============================================================
    // 数据 / 动作
    // ============================================================

    /** 这条是否已被用户忽略（键 = 文件 + 行号 + 原文片段，见 ML_IGNORE_FILE 注释） */
    private isIgnored(i: MlIssue): boolean {
        if (!this.ignores) return false;
        return this.ignores.has(mlIgnoreKey(i.path, i.line, i.original));
    }

    private visibleIssues(kind: MeaningKind): MlIssue[] {
        if (!this.result) return [];
        const q = this.filterText;
        return this.result.issues.filter((i) => {
            if (this.isIgnored(i)) return false;
            if (i.kind !== kind) return false;
            if (!q) return true;
            return `${i.path}\n${i.text}\n${i.dest}\n${i.original}`.toLowerCase().includes(q);
        });
    }

    private chosenIssues(): MlIssue[] {
        if (!this.result) return [];
        return this.result.issues.filter(
            (i) => i.suggestion !== null && this.chosen.has(keyOf(i))
        );
    }

    private refreshFooter(): void {
        if (this.applyBtn) {
            const n = this.chosenIssues().length;
            this.applyBtn.textContent = this.applying ? "修复中…" : `应用修复 (${n})`;
            this.applyBtn.disabled = n === 0 || this.applying;
        }
        if (this.undoBtn) {
            const available = this.backups.some((b) => !b.undone);
            this.undoBtn.disabled = !available || this.applying;
            this.undoBtn.title = available
                ? `撤销最近一批（${this.backups.find((b) => !b.undone)?.createdAt ?? ""}）`
                : "暂无可撤销的批次";
        }
    }

    private requestApply(): void {
        const items = this.chosenIssues();
        if (items.length === 0) {
            new Notice("没有勾选任何要修复的链接。");
            return;
        }
        const fileCount = new Set(items.map((i) => i.path)).size;
        new ApplyPreviewModal(this.app, items, fileCount, () => void this.doApply(items)).open();
    }

    private async doApply(items: MlIssue[]): Promise<void> {
        if (this.applying) return;
        this.applying = true;
        this.refreshFooter();
        try {
            const res = await applyMeaninglessFixes(this.app, this.pluginId, items);
            if (res.error) {
                new Notice(res.error);
                return;
            }
            if (res.count === 0) {
                new Notice("没有实际改动（可能刚被手工改过），已刷新列表。");
            } else {
                new Notice(`已修复 ${res.count} 处链接，涉及 ${res.files} 篇笔记。可点「撤销上一批」还原。`);
            }
            await this.scan();
        } catch (e) {
            console.error("[meaningless-links] 应用修复失败:", e);
            new Notice("应用修复失败，详情见控制台。");
        } finally {
            this.applying = false;
            this.refreshFooter();
        }
    }

    private requestUndo(): void {
        const last = this.backups.find((b) => !b.undone);
        if (!last) {
            new Notice("暂无可撤销的批次。");
            return;
        }
        new ConfirmModal(
            this.app,
            "撤销本批修复",
            `将把 ${last.files.length} 篇笔记还原为 ${last.createdAt} 备份的内容（共 ${last.total} 处链接改动）。\n还原后本轮修复即作废，不能再来一次「重做」。`,
            "撤销",
            false,
            () => void this.doUndo(last.stamp)
        ).open();
    }

    private async doUndo(stamp: string): Promise<void> {
        try {
            const res = await undoBatch(this.app, this.pluginId, stamp);
            if (res.error) {
                new Notice(res.error);
                return;
            }
            new Notice(`已还原 ${res.files} 篇笔记。`);
            await this.scan();
        } catch (e) {
            console.error("[meaningless-links] 撤销失败:", e);
            new Notice("撤销失败，详情见控制台。");
        }
    }

    /**
     * 跳到指定行。不能用 getLeaf(false)/getMostRecentLeaf()：焦点在本视图时
     * 它们会返回本叶子，openFile 会把面板自己替换掉（同 link-health 的踩坑记录）。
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
            // line === -1 表示"只知道文件、不知道位置"（[[wiki]] 断链）→ 只打开不定位
            if (view?.editor && line >= 0) {
                view.editor.setCursor({ line, ch: 0 });
                view.editor.scrollIntoView({ from: { line, ch: 0 }, to: { line, ch: 0 } }, true);
            }
        } catch (e) {
            console.warn("[meaningless-links] 跳转失败:", e);
        }
    }
}

/** 已忽略条目管理（2026-11-15 OD-11）：逐条撤销，撤销后立刻回到体检列表 */
class MlIgnoreManagerModal extends Modal {
    constructor(
        app: App,
        private store: MlIgnoreStore,
        private onChanged: () => void
    ) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.addClass("hd-modal-root ml-ignore-modal");
        contentEl.createEl("h3", { text: "已忽略的无意义链接" });

        const items = this.store.list();
        if (items.length === 0) {
            contentEl.createEl("p", { cls: "lh-hint", text: "还没有忽略任何条目。" });
            return;
        }
        contentEl.createEl("p", {
            cls: "lh-hint",
            text: "按「文件 + 行号 + 原文」记录，撤销后立刻回到列表。上方插入/删除行会让旧记录失效，重新点一次「忽略」即可。",
        });

        const list = contentEl.createDiv({ cls: "hd-bke-ignore-list" });
        for (const it of items) {
            const row = list.createDiv({ cls: "hd-bke-ignore-row" });
            row.createSpan({
                cls: "hd-bke-ignore-path",
                text: `${basename(it.filePath)}${it.line >= 0 ? ` · 第 ${it.line + 1} 行` : ""}`,
            });
            row.createSpan({ cls: "hd-bke-ignore-title", text: it.text });
            const undo = row.createEl("button", { cls: "hdbm-select-btn", text: "撤销" });
            undo.addEventListener("click", () => {
                this.store.remove(it.key);
                this.onChanged();
                // 就地重绘弹窗，不关不开（避免焦点/滚动位置丢失）
                this.contentEl.empty();
                this.onOpen();
            });
        }
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
