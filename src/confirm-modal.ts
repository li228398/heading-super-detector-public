import { App, Modal, Setting } from "obsidian";

/**
 * 破坏性操作的统一二次确认弹窗。
 *
 * M8 修复：原先「清除所有忽略」「清空全部任务」等批量删除操作要么完全没有确认，
 * 要么依赖 `window.confirm`（在 Obsidian 内样式割裂、且移动端不可用）。
 * 忽略列表与任务记录都是长期积累的资产，误点即毁且不可撤销，必须显式确认。
 */
export class ConfirmModal extends Modal {
    private modalTitle: string;
    private message: string;
    private okText: string;
    private danger: boolean;
    private onConfirm: () => void;
    /** 取消回调（可选）。关闭但未点确认时触发，供 `await` 等待确认结果的调用方收尾，
     *  否则 Promise 永远不 settle，后续流程会卡死。 */
    private onCancel?: () => void;
    /**
     * 可撤销操作的说明（可选）。
     *
     * 为什么加：默认那句「此操作不可撤销。」是为删除类操作写的；忽略清单这类
     * **能撤销**的动作照抄那句会当场自相矛盾（提示说可撤销、下面写不可撤销）。
     * 传了这里就用它替换默认警告行。
     */
    private undoableNote?: string;
    /** 是否已点确认：用于区分"确认后关闭"与"取消/直接关闭" */
    private confirmed = false;

    constructor(
        app: App,
        modalTitle: string,
        message: string,
        okText: string,
        danger: boolean,
        onConfirm: () => void,
        onCancel?: () => void,
        undoableNote?: string
    ) {
        super(app);
        this.modalTitle = modalTitle;
        this.message = message;
        this.okText = okText;
        this.danger = danger;
        this.onConfirm = onConfirm;
        this.onCancel = onCancel;
        this.undoableNote = undoableNote;
    }

    onOpen(): void {
        const { contentEl, titleEl } = this;
        this.modalEl.addClass("hd-modal-root");
        titleEl.setText(this.modalTitle);
        contentEl.createEl("p", { text: this.message });
        contentEl.createEl("p", {
            text: this.undoableNote ?? "此操作不可撤销。",
            cls: this.undoableNote ? "setting-item-description" : "mod-warning",
        });

        new Setting(contentEl)
            .addButton(btn => {
                btn.setButtonText(this.okText);
                // 直接加 class 而非 setWarning()/setCta()，兼容 minAppVersion 1.0.0
                btn.buttonEl.addClass(this.danger ? "mod-warning" : "mod-cta");
                btn.onClick(() => {
                    // 必须先置位再 close：close() 会同步触发 onClose，
                    // 若此时 confirmed 仍为 false 会被误判成"取消"。
                    this.confirmed = true;
                    this.close();
                    this.onConfirm();
                });
            })
            .addButton(btn => {
                btn.setButtonText("取消");
                btn.onClick(() => this.close());
            });
    }

    onClose(): void {
        this.contentEl.empty();
        // 未点确认就关闭（取消按钮 / Esc / 点击遮罩）→ 视为取消
        if (!this.confirmed) this.onCancel?.();
    }
}
