/**
 * 超级大纲：错误与运行日志面板（只读列表 + 级别筛选 + 复制 / 清空）。
 *
 * 数据层在 `error-log.ts`（独立文件 error-log.json），这里只负责展示与交互，
 * 与更好的仓库「core/log 纯逻辑 + ui/error-log-panel 展示」的分层保持一致。
 */
import { App, Modal, Notice } from "obsidian";
import { getErrorLog, type ErrorLogEntry, type ErrorLogLevel } from "./error-log";

const LEVEL_ICON: Record<ErrorLogLevel, string> = { error: "❌", warn: "⚠️", info: "ℹ️" };
const LEVEL_LABEL: Record<ErrorLogLevel, string> = { error: "错误", warn: "警告", info: "信息" };

type Filter = ErrorLogLevel | "all";

const FILTERS: Array<{ key: Filter; label: string }> = [
    { key: "all", label: "全部" },
    { key: "error", label: "错误" },
    { key: "warn", label: "警告" },
    { key: "info", label: "信息" },
];

export class ErrorLogModal extends Modal {
    private filter: Filter = "all";
    private bodyEl!: HTMLElement;
    private countEl!: HTMLElement;
    private chips = new Map<Filter, HTMLElement>();
    private unsubscribe: (() => void) | null = null;

    constructor(app: App) {
        super(app);
    }

    onOpen(): void {
        this.render();
        // 面板打开期间若有新日志（例如后台扫描报错）实时刷新
        this.unsubscribe = getErrorLog()?.onDidChange(() => this.refresh()) ?? null;
    }

    onClose(): void {
        this.unsubscribe?.();
        this.unsubscribe = null;
        this.contentEl.empty();
    }

    private render(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass("hd-elog-content");
        this.modalEl.addClass("hd-elog-modal");

        const shell = contentEl.createDiv({ cls: "hd-elog-shell" });

        // ── 标题栏 ──
        const head = shell.createDiv({ cls: "hd-elog-head" });
        head.createEl("div", { text: "错误与运行日志", cls: "hd-elog-title" });
        this.countEl = head.createEl("span", { cls: "hd-elog-count" });

        // ── 工具条：级别筛选 + 复制全部 + 清空 ──
        const bar = shell.createDiv({ cls: "hd-elog-bar" });
        const filters = bar.createDiv({ cls: "hd-elog-filters" });
        for (const f of FILTERS) {
            const chip = filters.createEl("button", { cls: "hd-elog-chip", text: f.label });
            chip.type = "button";
            chip.addEventListener("click", () => {
                this.filter = f.key;
                this.refresh();
            });
            this.chips.set(f.key, chip);
        }

        const actions = bar.createDiv({ cls: "hd-elog-actions" });
        const copyAll = actions.createEl("button", { cls: "hd-elog-btn", text: "复制全部" });
        copyAll.type = "button";
        copyAll.addEventListener("click", () => {
            const list = this.visible();
            if (list.length === 0) {
                new Notice("当前没有可复制的日志");
                return;
            }
            void copyText(list.map(formatEntry).join("\n---\n"));
        });

        const clear = actions.createEl("button", { cls: "hd-elog-btn", text: "清空" });
        clear.type = "button";
        clear.title = "清空日志（磁盘上的 error-log.json 内容一并清掉）";
        clear.addEventListener("click", () => {
            const s = getErrorLog();
            if (!s || s.getCount() === 0) {
                new Notice("日志已经是空的");
                return;
            }
            s.clear();
            new Notice("日志已清空");
        });

        // ── 列表 ──
        this.bodyEl = shell.createDiv({ cls: "hd-elog-list" });
        this.refresh();
    }

    /** 按当前级别筛选得到可见条目。 */
    private visible(): ErrorLogEntry[] {
        const all = getErrorLog()?.getAll() ?? [];
        return this.filter === "all" ? all : all.filter((e) => e.level === this.filter);
    }

    /** 局部刷新（切筛选 / 新日志到达都走这里，不重建整个弹窗）。 */
    private refresh(): void {
        const total = getErrorLog()?.getCount() ?? 0;
        this.countEl.textContent = total ? `共 ${total} 条` : "暂无日志";
        for (const [key, chip] of this.chips) {
            chip.classList.toggle("hd-elog-chip-on", key === this.filter);
        }
        this.renderList();
    }

    private renderList(): void {
        const list = this.bodyEl;
        list.empty();
        const entries = this.visible();

        if (entries.length === 0) {
            list.createDiv({
                cls: "hd-elog-empty",
                text: (getErrorLog()?.getCount() ?? 0) === 0
                    ? "✅ 暂无日志，一切正常"
                    : "当前筛选下没有条目，换个级别看看",
            });
            return;
        }

        for (const e of entries) {
            const row = list.createDiv({ cls: `hd-elog-row hd-elog-level-${e.level}` });

            const meta = row.createDiv({ cls: "hd-elog-meta" });
            meta.createSpan({ cls: `hd-elog-icon hd-elog-icon-${e.level}`, text: LEVEL_ICON[e.level] });
            meta.createSpan({ cls: "hd-elog-time", text: e.time });

            const main = row.createDiv({ cls: "hd-elog-main" });
            main.createDiv({ cls: "hd-elog-msg", text: e.message });

            if (e.detail) {
                const details = main.createEl("details", { cls: "hd-elog-details" });
                details.createEl("summary", { text: "查看详情" });
                const pre = details.createEl("pre", { cls: "hd-elog-detail-text", text: e.detail });
                pre.addEventListener("click", () => void copyText(e.detail ?? ""));
            }

            const copy = row.createEl("button", { cls: "hd-elog-btn hd-elog-btn-sm", text: "复制" });
            copy.type = "button";
            copy.addEventListener("click", () => void copyText(formatEntry(e)));
        }
    }
}

function formatEntry(e: ErrorLogEntry): string {
    const head = `${e.time} [${LEVEL_LABEL[e.level]}] ${e.message}`;
    return e.detail ? `${head}\n${e.detail}` : head;
}

/** 复制到剪贴板；非安全上下文退回 textarea 兜底（与更好的仓库面板同款）。 */
async function copyText(text: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(text);
        new Notice("已复制到剪贴板");
    } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand("copy");
            new Notice("已复制到剪贴板");
        } catch {
            new Notice("复制失败，请手动选择文本");
        }
        document.body.removeChild(ta);
    }
}
